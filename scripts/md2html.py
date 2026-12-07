#!/usr/bin/env python3
"""Convert a Markdown document into a self-contained single-file offline HTML page.

Pure Python 3 standard library implementation (zero external pip dependencies).

Features:
  - Responsive light/dark CSS with crisp typography
  - Syntax-styled fenced code blocks
  - Zebra-striped GFM tables with column alignment
  - GitHub Alert boxes ([!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION])
  - Automatic Base64 data-URI inlining for local images
  - Client-side Mermaid support (caches mermaid.min.js in ~/.cache/vibe-games-v2/
    unless --offline, with graceful styled <pre><code> fallback)

Usage:
  python3 scripts/md2html.py <input.md> [-o <output.html>] [--title <title>] [--offline]
"""

from __future__ import annotations

import argparse
import base64
import html
import mimetypes
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

MERMAID_CDN_URL = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"
MERMAID_CACHE_PATH = Path.home() / ".cache" / "vibe-games-v2" / "mermaid.min.js"

MIME_FALLBACKS = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".bmp": "image/bmp",
    ".avif": "image/avif",
}

ALERT_META = {
    "NOTE": ("note", "Note"),
    "TIP": ("tip", "Tip"),
    "IMPORTANT": ("important", "Important"),
    "WARNING": ("warning", "Warning"),
    "CAUTION": ("caution", "Caution"),
}

FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})\s*([A-Za-z0-9_+-]*)\s*$")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
HR_RE = re.compile(r"^\s{0,3}([-*_])(?:\s*\1){2,}\s*$")
ALERT_HEADER_RE = re.compile(r"^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$", re.IGNORECASE)
UL_RE = re.compile(r"^(\s*)([-*+])\s+(.*)$")
OL_RE = re.compile(r"^(\s*)(\d+)[.)]\s+(.*)$")
TASK_RE = re.compile(r"^\[([ xX])\]\s+(.*)$")
TABLE_SEP_CELL_RE = re.compile(r"^:?-{3,}:?$")


def slugify(text: str) -> str:
    plain = re.sub(r"<[^>]+>", "", text)
    slug = re.sub(r"[^a-z0-9\s-]", "", plain.lower())
    slug = re.sub(r"\s+", "-", slug.strip())
    slug = re.sub(r"-+", "-", slug)
    return slug or "section"


def inline_local_image(src: str, base_dir: Path) -> str:
    """Inline local image paths as Base64 data URIs; leave remote/data URLs intact."""
    cleaned = src.strip()
    if cleaned.startswith("<") and cleaned.endswith(">"):
        cleaned = cleaned[1:-1].strip()
    # Strip optional markdown image title: path "title"
    if not cleaned.startswith("data:") and " " in cleaned:
        parts = cleaned.split(None, 1)
        if parts[1].startswith(('"', "'")):
            cleaned = parts[0]

    lower = cleaned.lower()
    if lower.startswith(("http://", "https://", "data:", "//", "#")):
        return cleaned

    path_part = cleaned.split("#", 1)[0].split("?", 1)[0]
    unquoted = urllib.parse.unquote(path_part)

    candidates = [
        (base_dir / unquoted).resolve(),
        (Path.cwd() / unquoted).resolve(),
    ]
    resolved: Path | None = None
    for cand in candidates:
        if cand.is_file():
            resolved = cand
            break

    if resolved is None:
        print(f"⚠️ Warning: local image not found, keeping original path: {cleaned}", file=sys.stderr)
        return cleaned

    ext = resolved.suffix.lower()
    mime = MIME_FALLBACKS.get(ext) or mimetypes.guess_type(str(resolved))[0] or "application/octet-stream"
    try:
        encoded = base64.b64encode(resolved.read_bytes()).decode("ascii")
        return f"data:{mime};base64,{encoded}"
    except OSError as exc:
        print(f"⚠️ Warning: failed to read image {resolved}: {exc}", file=sys.stderr)
        return cleaned


def render_inline(text: str, base_dir: Path) -> str:
    """Render inline Markdown formatting into safe HTML."""
    tokens: list[str] = []

    def stash(html_fragment: str) -> str:
        idx = len(tokens)
        tokens.append(html_fragment)
        return f"\x00TOK{idx}\x00"

    # 1. Protect inline code spans first
    def repl_code(match: re.Match[str]) -> str:
        code_text = html.escape(match.group(1), quote=False)
        return stash(f"<code>{code_text}</code>")

    work = re.sub(r"`([^`\n]+)`", repl_code, text)

    # 2. Images: ![alt](src)
    def repl_img(match: re.Match[str]) -> str:
        alt_text = html.escape(match.group(1), quote=True)
        raw_src = match.group(2).strip()
        inlined_src = html.escape(inline_local_image(raw_src, base_dir), quote=True)
        return stash(f'<img src="{inlined_src}" alt="{alt_text}" loading="lazy" />')

    work = re.sub(r"!\[([^\]]*)\]\(([^)\n]+)\)", repl_img, work)

    # 3. Links: [label](href)
    def repl_link(match: re.Match[str]) -> str:
        label_raw = match.group(1)
        href_raw = match.group(2).strip()
        if href_raw.startswith("<") and href_raw.endswith(">"):
            href_raw = href_raw[1:-1].strip()
        label_html = render_inline_formatting_only(html.escape(label_raw, quote=False))
        href_esc = html.escape(href_raw, quote=True)
        return stash(f'<a href="{href_esc}">{label_html}</a>')

    work = re.sub(r"\[([^\]]+)\]\(([^)\n]+)\)", repl_link, work)

    # 4. Autolinks: <https://...>
    def repl_autolink(match: re.Match[str]) -> str:
        url = match.group(1)
        esc_url = html.escape(url, quote=True)
        return stash(f'<a href="{esc_url}">{html.escape(url, quote=False)}</a>')

    work = re.sub(r"<(https?://[^>\s]+)>", repl_autolink, work)

    # 5. Escape remaining raw HTML and apply emphasis formatting
    escaped = html.escape(work, quote=False)
    formatted = render_inline_formatting_only(escaped)

    # 6. Restore stashed HTML tokens
    def restore(match: re.Match[str]) -> str:
        return tokens[int(match.group(1))]

    return re.sub(r"\x00TOK(\d+)\x00", restore, formatted)


def render_inline_formatting_only(escaped_text: str) -> str:
    out = escaped_text
    out = re.sub(r"\*\*\*(.+?)\*\*\*", r"<strong><em>\1</em></strong>", out)
    out = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", out)
    out = re.sub(r"__(.+?)__", r"<strong>\1</strong>", out)
    out = re.sub(r"~~(.+?)~~", r"<del>\1</del>", out)
    out = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", out)
    out = re.sub(r"(?<!\w)_([^_\n]+)_(?!\w)", r"<em>\1</em>", out)
    return out


def split_table_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    cells: list[str] = []
    buf: list[str] = []
    escaped = False
    for ch in stripped:
        if escaped:
            buf.append(ch)
            escaped = False
        elif ch == "\\":
            escaped = True
        elif ch == "|":
            cells.append("".join(buf).strip())
            buf = []
        else:
            buf.append(ch)
    cells.append("".join(buf).strip())
    return cells


def parse_table_alignment(sep_line: str) -> list[str] | None:
    if "|" not in sep_line:
        return None
    cells = split_table_row(sep_line)
    if not cells:
        return None
    aligns: list[str] = []
    for cell in cells:
        c = cell.strip()
        if not TABLE_SEP_CELL_RE.match(c):
            return None
        left = c.startswith(":")
        right = c.endswith(":")
        if left and right:
            aligns.append("center")
        elif right:
            aligns.append("right")
        else:
            aligns.append("left")
    return aligns


def load_mermaid_js(offline: bool) -> str | None:
    """Return cached or freshly downloaded mermaid.min.js, or None if unavailable."""
    try:
        if MERMAID_CACHE_PATH.is_file() and MERMAID_CACHE_PATH.stat().st_size > 1000:
            return MERMAID_CACHE_PATH.read_text(encoding="utf-8")
    except OSError:
        pass

    if offline:
        return None

    try:
        req = urllib.request.Request(
            MERMAID_CDN_URL,
            headers={"User-Agent": "vibe-games-v2-md2html/1.0"},
        )
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            raw = resp.read().decode("utf-8")
        if len(raw) > 1000:
            try:
                MERMAID_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
                tmp_path = MERMAID_CACHE_PATH.with_suffix(".js.tmp")
                tmp_path.write_text(raw, encoding="utf-8")
                tmp_path.replace(MERMAID_CACHE_PATH)
            except OSError:
                pass
            return raw
    except Exception as exc:
        print(f"ℹ️ Info: Mermaid JS unavailable offline/network ({exc}); using styled code fallback.", file=sys.stderr)
    return None


class MarkdownRenderer:
    def __init__(self, base_dir: Path, mermaid_available: bool) -> None:
        self.base_dir = base_dir
        self.mermaid_available = mermaid_available
        self.has_mermaid = False
        self.first_h1: str | None = None
        self.seen_slugs: dict[str, int] = {}

    def unique_slug(self, heading_text: str) -> str:
        base = slugify(heading_text)
        count = self.seen_slugs.get(base, 0)
        self.seen_slugs[base] = count + 1
        return base if count == 0 else f"{base}-{count}"

    def render(self, markdown_text: str) -> str:
        lines = markdown_text.splitlines()
        out: list[str] = []
        i = 0
        n = len(lines)

        while i < n:
            line = lines[i]

            if not line.strip():
                i += 1
                continue

            # 1. Fenced code block
            fence_match = FENCE_RE.match(line)
            if fence_match:
                fence_marker = fence_match.group(1)
                fence_char = fence_marker[0]
                fence_len = len(fence_marker)
                lang = fence_match.group(2).strip().lower()
                i += 1
                code_lines: list[str] = []
                close_re = re.compile(rf"^\s*{re.escape(fence_char)}{{{fence_len},}}\s*$")
                while i < n and not close_re.match(lines[i]):
                    code_lines.append(lines[i])
                    i += 1
                if i < n:
                    i += 1  # consume closing fence
                code_body = "\n".join(code_lines)
                out.append(self.render_code_block(code_body, lang))
                continue

            # 2. Headings
            h_match = HEADING_RE.match(line)
            if h_match:
                level = len(h_match.group(1))
                raw_heading = h_match.group(2).strip()
                if level == 1 and self.first_h1 is None:
                    self.first_h1 = raw_heading
                slug = self.unique_slug(raw_heading)
                inner = render_inline(raw_heading, self.base_dir)
                out.append(f'<h{level} id="{slug}">{inner}</h{level}>')
                i += 1
                continue

            # 3. Horizontal rule
            if HR_RE.match(line):
                out.append("<hr />")
                i += 1
                continue

            # 4. Blockquote / GitHub Alert box
            if line.lstrip().startswith(">"):
                bq_lines: list[str] = []
                while i < n and lines[i].lstrip().startswith(">"):
                    stripped = lines[i].lstrip()[1:]
                    if stripped.startswith(" "):
                        stripped = stripped[1:]
                    bq_lines.append(stripped)
                    i += 1
                out.append(self.render_blockquote_or_alert(bq_lines))
                continue

            # 5. GFM Pipe Table
            if "|" in line and i + 1 < n:
                aligns = parse_table_alignment(lines[i + 1])
                if aligns is not None:
                    header_cells = split_table_row(line)
                    i += 2
                    body_rows: list[list[str]] = []
                    while i < n and lines[i].strip() and "|" in lines[i]:
                        body_rows.append(split_table_row(lines[i]))
                        i += 1
                    out.append(self.render_table(header_cells, aligns, body_rows))
                    continue

            # 6. Lists (unordered or ordered)
            if UL_RE.match(line) or OL_RE.match(line):
                list_html, i = self.parse_list(lines, i)
                out.append(list_html)
                continue

            # 7. Paragraph
            para_lines: list[str] = []
            while i < n:
                cur = lines[i]
                if not cur.strip():
                    break
                if (
                    FENCE_RE.match(cur)
                    or HEADING_RE.match(cur)
                    or HR_RE.match(cur)
                    or cur.lstrip().startswith(">")
                    or UL_RE.match(cur)
                    or OL_RE.match(cur)
                ):
                    break
                if "|" in cur and i + 1 < n and parse_table_alignment(lines[i + 1]) is not None:
                    break
                para_lines.append(cur.strip())
                i += 1
            joined = " ".join(para_lines)
            out.append(f"<p>{render_inline(joined, self.base_dir)}</p>")

        return "\n".join(out)

    def render_code_block(self, code_body: str, lang: str) -> str:
        escaped = html.escape(code_body, quote=False)
        if lang == "mermaid":
            self.has_mermaid = True
            if self.mermaid_available:
                return f'<div class="mermaid-wrap"><div class="mermaid">\n{escaped}\n</div></div>'
            return (
                '<div class="code-block mermaid-fallback">'
                '<div class="code-lang">mermaid (source fallback)</div>'
                f'<pre><code class="language-mermaid">{escaped}</code></pre>'
                "</div>"
            )
        lang_badge = f'<div class="code-lang">{html.escape(lang, quote=False)}</div>' if lang else ""
        cls = f' class="language-{html.escape(lang, quote=True)}"' if lang else ""
        return f'<div class="code-block">{lang_badge}<pre><code{cls}>{escaped}</code></pre></div>'

    def render_blockquote_or_alert(self, bq_lines: list[str]) -> str:
        if bq_lines:
            alert_match = ALERT_HEADER_RE.match(bq_lines[0].strip())
            if alert_match:
                key = alert_match.group(1).upper()
                css_cls, label = ALERT_META[key]
                body_md = "\n".join(bq_lines[1:]).strip()
                sub = MarkdownRenderer(self.base_dir, self.mermaid_available)
                body_html = sub.render(body_md) if body_md else ""
                if sub.has_mermaid:
                    self.has_mermaid = True
                return (
                    f'<aside class="gh-alert gh-alert-{css_cls}" role="note">'
                    f'<div class="gh-alert-title">{label}</div>'
                    f'<div class="gh-alert-body">{body_html}</div>'
                    "</aside>"
                )
        sub = MarkdownRenderer(self.base_dir, self.mermaid_available)
        inner_html = sub.render("\n".join(bq_lines))
        if sub.has_mermaid:
            self.has_mermaid = True
        return f"<blockquote>{inner_html}</blockquote>"

    def render_table(
        self,
        headers: list[str],
        aligns: list[str],
        rows: list[list[str]],
    ) -> str:
        col_count = max(len(headers), len(aligns))
        padded_aligns = aligns + ["left"] * max(0, col_count - len(aligns))

        th_parts: list[str] = []
        for idx in range(col_count):
            cell = headers[idx] if idx < len(headers) else ""
            align = padded_aligns[idx]
            th_parts.append(f'<th style="text-align:{align}">{render_inline(cell, self.base_dir)}</th>')

        row_parts: list[str] = []
        for row in rows:
            td_parts: list[str] = []
            for idx in range(col_count):
                cell = row[idx] if idx < len(row) else ""
                align = padded_aligns[idx]
                td_parts.append(f'<td style="text-align:{align}">{render_inline(cell, self.base_dir)}</td>')
            row_parts.append("<tr>" + "".join(td_parts) + "</tr>")

        return (
            '<div class="table-wrap"><table>'
            f'<thead><tr>{"".join(th_parts)}</tr></thead>'
            f'<tbody>{"".join(row_parts)}</tbody>'
            "</table></div>"
        )

    def parse_list(self, lines: list[str], start: int) -> tuple[str, int]:
        n = len(lines)
        first_ul = UL_RE.match(lines[start])
        first_ol = OL_RE.match(lines[start])
        is_ordered = first_ol is not None and first_ul is None
        base_indent = len((first_ol or first_ul).group(1))  # type: ignore[union-attr]
        tag = "ol" if is_ordered else "ul"
        items: list[str] = []
        i = start

        while i < n:
            line = lines[i]
            if not line.strip():
                # Look ahead to see if list continues at same/greater indent
                j = i + 1
                while j < n and not lines[j].strip():
                    j += 1
                if j < n and (UL_RE.match(lines[j]) or OL_RE.match(lines[j])):
                    next_m = UL_RE.match(lines[j]) or OL_RE.match(lines[j])
                    if next_m and len(next_m.group(1)) >= base_indent:
                        i = j
                        continue
                break

            m_ul = UL_RE.match(line)
            m_ol = OL_RE.match(line)
            m = m_ol if is_ordered else m_ul
            other = m_ul if is_ordered else m_ol

            if m and len(m.group(1)) == base_indent:
                content = m.group(3).strip()
                i += 1
                # Collect continuation lines or nested sub-lists
                extra_parts: list[str] = []
                while i < n:
                    nxt = lines[i]
                    if not nxt.strip():
                        break
                    sub_ul = UL_RE.match(nxt)
                    sub_ol = OL_RE.match(nxt)
                    if sub_ul or sub_ol:
                        sub_indent = len((sub_ul or sub_ol).group(1))  # type: ignore[union-attr]
                        if sub_indent > base_indent:
                            nested_html, i = self.parse_list(lines, i)
                            extra_parts.append(nested_html)
                            continue
                        break
                    leading_spaces = len(nxt) - len(nxt.lstrip(" "))
                    if leading_spaces > base_indent:
                        content += " " + nxt.strip()
                        i += 1
                        continue
                    break

                task_m = TASK_RE.match(content)
                if task_m:
                    checked = " checked" if task_m.group(1).lower() == "x" else ""
                    item_html = (
                        f'<input type="checkbox" disabled{checked} class="task-box" /> '
                        f"{render_inline(task_m.group(2), self.base_dir)}"
                    )
                    cls_attr = ' class="task-item"'
                else:
                    item_html = render_inline(content, self.base_dir)
                    cls_attr = ""

                items.append(f"<li{cls_attr}>{item_html}{''.join(extra_parts)}</li>")
            elif other and len(other.group(1)) == base_indent:
                break
            else:
                break

        return f"<{tag}>{''.join(items)}</{tag}>", i


CSS_STYLES = """
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --surface: #f6f8fa;
  --surface-alt: #f0f3f7;
  --border: #d0d7de;
  --text: #1f2328;
  --muted: #59636e;
  --accent: #0969da;
  --code-bg: #f3f5f8;
  --code-border: #dce2e8;
  --note-color: #0969da;
  --note-bg: #eef6ff;
  --tip-color: #1a7f37;
  --tip-bg: #eefaf1;
  --important-color: #8250df;
  --important-bg: #f6f1ff;
  --warning-color: #9a6700;
  --warning-bg: #fff8e6;
  --caution-color: #cf222e;
  --caution-bg: #ffeff0;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0d1117;
    --surface: #161b22;
    --surface-alt: #1b222c;
    --border: #30363d;
    --text: #e6edf3;
    --muted: #8b949e;
    --accent: #58a6ff;
    --code-bg: #161b22;
    --code-border: #2c333d;
    --note-color: #58a6ff;
    --note-bg: #102033;
    --tip-color: #3fb950;
    --tip-bg: #0f2518;
    --important-color: #a371f7;
    --important-bg: #1e1633;
    --warning-color: #d29922;
    --warning-bg: #29200e;
    --caution-color: #f85149;
    --caution-bg: #2e1214;
  }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  padding: 2rem 1.25rem 4rem;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 16px;
  line-height: 1.65;
}

main.doc-container {
  max-width: 960px;
  margin: 0 auto;
}

h1, h2, h3, h4, h5, h6 {
  margin-top: 1.8em;
  margin-bottom: 0.6em;
  line-height: 1.25;
  font-weight: 700;
  letter-spacing: -0.015em;
}

h1 { font-size: 2rem; border-bottom: 1px solid var(--border); padding-bottom: 0.35em; margin-top: 0.2em; }
h2 { font-size: 1.5rem; border-bottom: 1px solid var(--border); padding-bottom: 0.25em; }
h3 { font-size: 1.25rem; }

p { margin: 0 0 1rem; }

a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }

hr {
  border: 0;
  border-top: 1px solid var(--border);
  margin: 2rem 0;
}

img {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  border: 1px solid var(--border);
  display: block;
  margin: 1rem 0;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 0.88em;
  background: var(--code-bg);
  border: 1px solid var(--code-border);
  border-radius: 5px;
  padding: 0.14em 0.38em;
}

.code-block {
  position: relative;
  margin: 1.15rem 0;
  background: var(--code-bg);
  border: 1px solid var(--code-border);
  border-radius: 8px;
  overflow: hidden;
}

.code-lang {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  background: var(--surface-alt);
  border-bottom: 1px solid var(--code-border);
  padding: 0.3rem 0.85rem;
}

.code-block pre {
  margin: 0;
  padding: 0.95rem 1.05rem;
  overflow-x: auto;
  line-height: 1.5;
}

.code-block pre code {
  border: 0;
  padding: 0;
  background: transparent;
  font-size: 0.875rem;
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
  margin: 1.25rem 0;
  border: 1px solid var(--border);
  border-radius: 8px;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.94rem;
}

thead th {
  background: var(--surface-alt);
  font-weight: 600;
  padding: 0.65rem 0.9rem;
  border-bottom: 2px solid var(--border);
}

tbody td {
  padding: 0.6rem 0.9rem;
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}

tbody tr:nth-child(even) {
  background: var(--surface);
}

tbody tr:last-child td {
  border-bottom: 0;
}

blockquote {
  margin: 1.1rem 0;
  padding: 0.5rem 1rem;
  border-left: 4px solid var(--border);
  background: var(--surface);
  color: var(--muted);
  border-radius: 0 6px 6px 0;
}

blockquote > :last-child { margin-bottom: 0; }

.gh-alert {
  margin: 1.2rem 0;
  padding: 0.85rem 1.1rem;
  border-left: 4px solid var(--note-color);
  border-radius: 0 8px 8px 0;
  background: var(--note-bg);
}

.gh-alert-title {
  font-weight: 700;
  font-size: 0.85rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin-bottom: 0.35rem;
  color: var(--note-color);
}

.gh-alert-body > :last-child { margin-bottom: 0; }

.gh-alert-note { border-left-color: var(--note-color); background: var(--note-bg); }
.gh-alert-note .gh-alert-title { color: var(--note-color); }

.gh-alert-tip { border-left-color: var(--tip-color); background: var(--tip-bg); }
.gh-alert-tip .gh-alert-title { color: var(--tip-color); }

.gh-alert-important { border-left-color: var(--important-color); background: var(--important-bg); }
.gh-alert-important .gh-alert-title { color: var(--important-color); }

.gh-alert-warning { border-left-color: var(--warning-color); background: var(--warning-bg); }
.gh-alert-warning .gh-alert-title { color: var(--warning-color); }

.gh-alert-caution { border-left-color: var(--caution-color); background: var(--caution-bg); }
.gh-alert-caution .gh-alert-title { color: var(--caution-color); }

ul, ol { margin: 0 0 1rem; padding-left: 1.6rem; }
li { margin: 0.25rem 0; }
li.task-item { list-style: none; margin-left: -1.2rem; }
.task-box { vertical-align: middle; margin-right: 0.35rem; }

.mermaid-wrap {
  margin: 1.25rem 0;
  padding: 1rem;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow-x: auto;
  text-align: center;
}

@media print {
  body { padding: 0; font-size: 11pt; }
  .code-block, .table-wrap, .gh-alert { break-inside: avoid; }
}
"""


def build_html_document(title: str, body_html: str, mermaid_js: str | None) -> str:
    safe_title = html.escape(title, quote=False)
    mermaid_scripts = ""
    if mermaid_js:
        safe_js = mermaid_js.replace("</script>", "<\\/script>")
        mermaid_scripts = (
            f"<script>{safe_js}</script>\n"
            "<script>\n"
            "  (function () {\n"
            "    if (!window.mermaid) return;\n"
            "    var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;\n"
            "    window.mermaid.initialize({ startOnLoad: true, theme: dark ? 'dark' : 'default' });\n"
            "  })();\n"
            "</script>\n"
        )

    return (
        "<!DOCTYPE html>\n"
        '<html lang="en">\n'
        "<head>\n"
        '  <meta charset="utf-8" />\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1" />\n'
        f"  <title>{safe_title}</title>\n"
        f"  <style>{CSS_STYLES}</style>\n"
        "</head>\n"
        "<body>\n"
        '  <main class="doc-container">\n'
        f"{body_html}\n"
        "  </main>\n"
        f"{mermaid_scripts}"
        "</body>\n"
        "</html>\n"
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert a Markdown file to a self-contained single-file offline HTML document."
    )
    parser.add_argument("input", help="Path to the input Markdown (.md) file")
    parser.add_argument("-o", "--output", help="Path to the output HTML file (default: <input-stem>.html)")
    parser.add_argument("--title", help="Override HTML document <title>")
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Skip downloading Mermaid JS if not already cached locally",
    )
    args = parser.parse_args(argv)

    input_path = Path(args.input).resolve()
    if not input_path.is_file():
        print(f"❌ Error: input file not found: {input_path}", file=sys.stderr)
        return 1

    output_path = Path(args.output).resolve() if args.output else input_path.with_suffix(".html")
    md_text = input_path.read_text(encoding="utf-8")

    # Only check/load Mermaid JS if the markdown actually contains a mermaid fence
    needs_mermaid = bool(re.search(r"^\s*(`{3,}|~{3,})\s*mermaid\s*$", md_text, re.IGNORECASE | re.MULTILINE))
    mermaid_js = load_mermaid_js(offline=args.offline) if needs_mermaid else None

    renderer = MarkdownRenderer(base_dir=input_path.parent, mermaid_available=mermaid_js is not None)
    body_html = renderer.render(md_text)

    doc_title = args.title or renderer.first_h1 or input_path.stem
    full_html = build_html_document(doc_title, body_html, mermaid_js if renderer.has_mermaid else None)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(full_html, encoding="utf-8")
    print(f"✅ Wrote {output_path} ({len(full_html)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
