#!/usr/bin/env python3
"""Fast (<5s) automated verifier for a generated SEP-1865 Antigravity MCP App plugin.

Validates:
  1. plugin.json and mcp_config.json schema & cleanliness (no vibe_browser leak,
     uses ${PLUGIN_ROOT} cleanly) plus `agy plugin validate --strict` when available.
  2. Live stdio MCP JSON-RPC handshake (`initialize` -> `tools/list` -> `resources/read`).
  3. At least one tool declares `_meta.ui.resourceUri` starting with `ui://`, and
     an explicit HITL consent/approval tool exists for interactive chat round-trips.
  4. The `ui://` resource returns MIME `text/html;profile=mcp-app`, is non-empty and
     < 10 MiB, and is a true single-file HTML bundle (no dangling external scripts
     or stylesheets blocked by Antigravity's `default-src 'none'` CSP).
  5. Optional live tool call against `--backend-url` (e.g. http://127.0.0.1:8000)
     confirming `content` and `structuredContent` return cleanly.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import select
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any


MAX_UI_HTML_BYTES = 10 * 1024 * 1024  # 10 MiB Antigravity host limit
EXPECTED_MIME = "text/html;profile=mcp-app"

EXTERNAL_SCRIPT_RE = re.compile(
    r"""<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""",
    re.IGNORECASE,
)
EXTERNAL_LINK_CSS_RE = re.compile(
    r"""<link\b[^>]*\brel\s*=\s*["'][^"']*stylesheet[^"']*["'][^>]*\bhref\s*=\s*["']([^"']+)["']|<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*\brel\s*=\s*["'][^"']*stylesheet[^"']*["']""",
    re.IGNORECASE,
)
RAW_LOCALHOST_FETCH_RE = re.compile(
    r"""\bfetch\s*\(\s*[`'"]https?://(?:localhost|127\.0\.0\.1)""",
    re.IGNORECASE,
)


def validate_plugin_manifest(plugin_dir: Path) -> tuple[list[str], list[str], dict[str, Any]]:
    """Validate plugin.json and mcp_config.json statically."""
    errors: list[str] = []
    warnings: list[str] = []
    meta: dict[str, Any] = {}

    plugin_json_path = plugin_dir / "plugin.json"
    mcp_config_path = plugin_dir / "mcp_config.json"

    if not plugin_json_path.is_file():
        errors.append(f"Missing required plugin.json in {plugin_dir}")
    else:
        try:
            pdata = json.loads(plugin_json_path.read_text(encoding="utf-8"))
            if not isinstance(pdata, dict):
                errors.append("plugin.json must be a JSON object")
            else:
                meta["plugin_name"] = pdata.get("name", "")
                if not str(pdata.get("name") or "").strip():
                    errors.append("plugin.json missing non-empty 'name'")
                if not str(pdata.get("description") or "").strip():
                    errors.append("plugin.json missing non-empty 'description'")
                if not str(pdata.get("version") or "").strip():
                    errors.append("plugin.json missing 'version' (required by agy plugin validate --strict)")
                logo_rel = str(pdata.get("logo") or "").strip()
                if not logo_rel:
                    errors.append("plugin.json missing 'logo' (e.g. 'assets/logo.svg', required by agy plugin validate --strict)")
                elif not (plugin_dir / logo_rel).is_file():
                    errors.append(f"plugin.json logo file does not exist: {logo_rel}")
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Invalid plugin.json: {exc}")

    if not mcp_config_path.is_file():
        errors.append(f"Missing required mcp_config.json in {plugin_dir}")
    else:
        try:
            mdata = json.loads(mcp_config_path.read_text(encoding="utf-8"))
            servers = mdata.get("mcpServers") if isinstance(mdata, dict) else None
            if not isinstance(servers, dict) or not servers:
                errors.append("mcp_config.json must declare at least one entry in 'mcpServers'")
            else:
                if "vibe_browser" in servers:
                    errors.append("mcp_config.json must not include build-harness server 'vibe_browser'")
                meta["servers"] = list(servers.keys())
                first_name = next(iter(servers.keys()))
                srv = servers[first_name]
                if not isinstance(srv, dict) or not str(srv.get("command") or "").strip():
                    errors.append(f"mcp_config.json server '{first_name}' missing 'command'")
                else:
                    meta["server_name"] = first_name
                    meta["server_config"] = srv
                    raw_cfg = json.dumps(srv)
                    if str(plugin_dir.resolve()) in raw_cfg:
                        warnings.append(
                            "mcp_config.json hardcodes an absolute workspace path; prefer '${PLUGIN_ROOT}' for portability"
                        )
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"Invalid mcp_config.json: {exc}")

    return errors, warnings, meta


def inspect_single_file_html(
    html_text: str,
    mime_type: str = "",
    resource_meta: dict[str, Any] | None = None,
) -> tuple[list[str], list[str], dict[str, Any]]:
    """Verify SEP-1865 MIME type, size limit, and self-contained single-file bundle integrity."""
    errors: list[str] = []
    warnings: list[str] = []
    byte_len = len(html_text.encode("utf-8"))

    if mime_type and mime_type != EXPECTED_MIME:
        errors.append(f"UI resource MIME type is '{mime_type}'; Antigravity requires '{EXPECTED_MIME}'")
    if not html_text.strip():
        errors.append("UI resource returned empty HTML")
    if byte_len > MAX_UI_HTML_BYTES:
        errors.append(f"UI resource HTML is {byte_len} bytes, exceeding the 10 MiB host limit")

    external_scripts = [
        m.group(1)
        for m in EXTERNAL_SCRIPT_RE.finditer(html_text)
        if not m.group(1).strip().lower().startswith(("data:", "blob:"))
    ]
    external_css = [
        (m.group(1) or m.group(2) or "")
        for m in EXTERNAL_LINK_CSS_RE.finditer(html_text)
        if not (m.group(1) or m.group(2) or "").strip().lower().startswith(("data:", "blob:"))
    ]

    if external_scripts:
        errors.append(
            f"UI HTML references external script(s) blocked by default CSP: {external_scripts[:3]}. "
            "Bundle inline via vite-plugin-singlefile or esbuild --bundle."
        )
    if external_css:
        errors.append(
            f"UI HTML references external stylesheet(s) blocked by default CSP: {external_css[:3]}. "
            "Inline all CSS into the single HTML file."
        )

    csp = ((resource_meta or {}).get("ui") or {}).get("csp") or {}
    connect_domains = csp.get("connectDomains") or []
    if RAW_LOCALHOST_FETCH_RE.search(html_text) and not connect_domains:
        warnings.append(
            "UI HTML calls fetch('http://localhost...') without _meta.ui.csp.connectDomains; "
            "prefer app.callServerTool() so calls pass Antigravity's default-src 'none' CSP."
        )

    return errors, warnings, {
        "bytes": byte_len,
        "mime_type": mime_type,
        "external_scripts": external_scripts,
        "external_css": external_css,
    }


def _expand_plugin_vars(value: str, plugin_dir: Path) -> str:
    data_dir = Path("/tmp") / f"vibe_mcp_verify_data_{plugin_dir.name}"
    data_dir.mkdir(parents=True, exist_ok=True)
    return (
        value.replace("${PLUGIN_ROOT}", str(plugin_dir.resolve()))
        .replace("${PLUGIN_DATA}", str(data_dir))
    )


def _extract_resource_uri(tool: dict[str, Any]) -> str:
    meta = tool.get("_meta") or tool.get("meta") or {}
    if not isinstance(meta, dict):
        return ""
    ui = meta.get("ui")
    if isinstance(ui, dict) and isinstance(ui.get("resourceUri"), str):
        return ui["resourceUri"].strip()
    if isinstance(meta.get("ui/resourceUri"), str):
        return str(meta["ui/resourceUri"]).strip()
    return ""


class StdioMcpClient:
    """Minimal zero-dependency stdio JSON-RPC client for MCP server smoke tests."""

    def __init__(self, cmd: list[str], cwd: Path, env: dict[str, str], timeout_secs: float = 12.0):
        self.cmd = cmd
        self.cwd = cwd
        self.env = env
        self.timeout_secs = timeout_secs
        self.proc: subprocess.Popen[bytes] | None = None
        self._next_id = 1

    def __enter__(self) -> "StdioMcpClient":
        self.proc = subprocess.Popen(
            self.cmd,
            cwd=str(self.cwd),
            env=self.env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        return self

    def __exit__(self, *_exc: Any) -> None:
        if self.proc is not None:
            for stream in (self.proc.stdin, self.proc.stdout, self.proc.stderr):
                if stream is not None:
                    try:
                        stream.close()
                    except OSError:
                        pass
            try:
                self.proc.terminate()
                self.proc.wait(timeout=2.0)
            except Exception:
                try:
                    self.proc.kill()
                except Exception:
                    pass

    def stderr_tail(self) -> str:
        if self.proc is None or self.proc.stderr is None:
            return ""
        try:
            ready, _, _ = select.select([self.proc.stderr], [], [], 0.05)
            if ready:
                data = os.read(self.proc.stderr.fileno(), 4096)
                return data.decode("utf-8", errors="replace")[-600:]
        except Exception:
            pass
        return ""

    def _send(self, payload: dict[str, Any]) -> None:
        assert self.proc is not None and self.proc.stdin is not None
        line = (json.dumps(payload) + "\n").encode("utf-8")
        self.proc.stdin.write(line)
        self.proc.stdin.flush()

    def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        msg: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            msg["params"] = params
        self._send(msg)

    def request(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        assert self.proc is not None and self.proc.stdout is not None
        req_id = self._next_id
        self._next_id += 1
        msg: dict[str, Any] = {"jsonrpc": "2.0", "id": req_id, "method": method}
        if params is not None:
            msg["params"] = params
        self._send(msg)

        deadline = time.monotonic() + self.timeout_secs
        buf = b""
        fd = self.proc.stdout.fileno()

        while time.monotonic() < deadline:
            remaining = max(0.05, deadline - time.monotonic())
            ready, _, _ = select.select([fd], [], [], min(0.5, remaining))
            if not ready:
                if self.proc.poll() is not None:
                    raise RuntimeError(
                        f"MCP server exited prematurely (code={self.proc.returncode}): {self.stderr_tail()}"
                    )
                continue
            chunk = os.read(fd, 65536)
            if not chunk:
                if self.proc.poll() is not None:
                    raise RuntimeError(
                        f"MCP server closed stdout (code={self.proc.returncode}): {self.stderr_tail()}"
                    )
                continue
            buf += chunk

            # Parse newline-delimited JSON-RPC messages (standard MCP stdio framing)
            while b"\n" in buf:
                raw_line, buf = buf.split(b"\n", 1)
                text = raw_line.decode("utf-8", errors="replace").strip()
                if not text or not text.startswith("{"):
                    continue
                try:
                    parsed = json.loads(text)
                except json.JSONDecodeError:
                    continue
                if isinstance(parsed, dict) and parsed.get("id") == req_id:
                    return parsed

        raise TimeoutError(f"Timed out waiting for MCP response to '{method}' after {self.timeout_secs}s")


def _backend_is_reachable(backend_url: str) -> bool:
    if not backend_url:
        return False
    for path in ("/workflow-state", "/api/health"):
        try:
            with urllib.request.urlopen(backend_url.rstrip("/") + path, timeout=1.5) as resp:
                if 200 <= resp.status < 300:
                    return True
        except Exception:
            continue
    return False


def verify_mcp_plugin(
    plugin_dir: Path,
    *,
    backend_url: str = "",
    skip_runtime: bool = False,
    timeout_secs: float = 12.0,
) -> dict[str, Any]:
    """Run static, agy CLI, stdio JSON-RPC, single-file UI, and optional live tool checks."""
    plugin_dir = plugin_dir.expanduser().resolve()
    errors, warnings, meta = validate_plugin_manifest(plugin_dir)
    report: dict[str, Any] = {
        "plugin_dir": str(plugin_dir),
        "plugin_name": meta.get("plugin_name", ""),
        "agy_validate": "skipped",
        "tools": [],
        "ui_resources": [],
        "live_tool_call": "skipped",
        "errors": errors,
        "warnings": warnings,
    }

    if shutil.which("agy"):
        proc = subprocess.run(
            ["agy", "plugin", "validate", "--strict", str(plugin_dir)],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        if proc.returncode == 0:
            report["agy_validate"] = "passed"
        else:
            detail = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()[-400:]
            report["agy_validate"] = "failed"
            errors.append(f"agy plugin validate --strict failed: {detail}")
    else:
        warnings.append("agy CLI not found on PATH; skipped 'agy plugin validate --strict'")

    if skip_runtime or errors or "server_config" not in meta:
        report["passed"] = len(errors) == 0
        return report

    srv = meta["server_config"]
    cmd_bin = _expand_plugin_vars(str(srv["command"]), plugin_dir)
    cmd_args = [_expand_plugin_vars(str(a), plugin_dir) for a in (srv.get("args") or [])]
    env = os.environ.copy()
    for k, v in (srv.get("env") or {}).items():
        env[str(k)] = _expand_plugin_vars(str(v), plugin_dir)
    if backend_url:
        env["BACKEND_URL"] = backend_url

    try:
        with StdioMcpClient([cmd_bin, *cmd_args], cwd=plugin_dir, env=env, timeout_secs=timeout_secs) as client:
            init_resp = client.request(
                "initialize",
                {
                    "protocolVersion": "2025-03-26",
                    "capabilities": {},
                    "clientInfo": {"name": "vibe-mcp-verifier", "version": "1.0.0"},
                },
            )
            if "error" in init_resp:
                errors.append(f"MCP initialize error: {init_resp['error']}")
                report["passed"] = False
                return report

            client.notify("notifications/initialized", {})

            tools_resp = client.request("tools/list", {})
            if "error" in tools_resp:
                errors.append(f"MCP tools/list error: {tools_resp['error']}")
                report["passed"] = False
                return report

            tools_list = (tools_resp.get("result") or {}).get("tools") or []
            if not tools_list:
                errors.append("MCP server exposed 0 tools")

            ui_uris: list[str] = []
            tool_names: list[str] = []
            for t in tools_list:
                tname = str(t.get("name") or "")
                tool_names.append(tname)
                uri = _extract_resource_uri(t)
                if uri:
                    if not uri.startswith("ui://"):
                        errors.append(f"Tool '{tname}' resourceUri '{uri}' must start with 'ui://'")
                    elif uri not in ui_uris:
                        ui_uris.append(uri)

            report["tools"] = tool_names
            if not ui_uris:
                errors.append("No MCP tool declared a '_meta.ui.resourceUri' starting with 'ui://'")

            has_approve_tool = any(
                any(tok in tn.lower() for tok in ("approve", "consent", "confirm"))
                for tn in tool_names
            )
            if not has_approve_tool:
                warnings.append(
                    "No explicit HITL approval tool detected (expected e.g. 'approve_pending_action' for Level 5 consent round-trip)"
                )

            # Inspect each ui:// resource
            for uri in ui_uris:
                res_resp = client.request("resources/read", {"uri": uri})
                if "error" in res_resp:
                    errors.append(f"resources/read failed for '{uri}': {res_resp['error']}")
                    continue
                contents = (res_resp.get("result") or {}).get("contents") or []
                if not contents:
                    errors.append(f"resources/read returned empty contents for '{uri}'")
                    continue
                entry = contents[0]
                mime = str(entry.get("mimeType") or "")
                html_text = str(entry.get("text") or "")
                r_meta = entry.get("_meta") or entry.get("meta") or {}
                h_errs, h_warns, h_info = inspect_single_file_html(html_text, mime, r_meta)
                errors.extend(f"[{uri}] {e}" for e in h_errs)
                warnings.extend(f"[{uri}] {w}" for w in h_warns)
                report["ui_resources"].append({"uri": uri, **h_info})

            # Optional live round-trip against :8000 if backend is running
            if backend_url and _backend_is_reachable(backend_url) and tool_names:
                status_tool = next(
                    (
                        tn
                        for tn in tool_names
                        if any(tok in tn.lower() for tok in ("status", "receipt", "workflow_state"))
                    ),
                    tool_names[0],
                )
                call_resp = client.request("tools/call", {"name": status_tool, "arguments": {}})
                if "error" in call_resp:
                    errors.append(f"Live tools/call '{status_tool}' failed: {call_resp['error']}")
                    report["live_tool_call"] = "failed"
                else:
                    c_res = call_resp.get("result") or {}
                    if c_res.get("isError"):
                        errors.append(f"Live tools/call '{status_tool}' returned isError=True")
                        report["live_tool_call"] = "failed"
                    else:
                        has_structured = isinstance(c_res.get("structuredContent"), dict)
                        if not has_structured:
                            warnings.append(
                                f"Tool '{status_tool}' omitted 'structuredContent'; Antigravity ui:// apps read result.structuredContent"
                            )
                        report["live_tool_call"] = f"passed ({status_tool}, structuredContent={has_structured})"
    except Exception as exc:
        errors.append(f"MCP stdio runtime verification failed: {exc}")

    report["passed"] = len(errors) == 0
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Validate a generated SEP-1865 Antigravity MCP App plugin (manifest, stdio JSON-RPC, single-file ui:// HTML)."
    )
    parser.add_argument(
        "--plugin-dir",
        default="alberta-gov-plugin",
        help="Path to the generated AGY plugin directory (default: alberta-gov-plugin).",
    )
    parser.add_argument(
        "--backend-url",
        default=os.environ.get("BACKEND_URL", "http://127.0.0.1:8000"),
        help="Optional backend URL for live tool round-trip check (default: http://127.0.0.1:8000).",
    )
    parser.add_argument(
        "--skip-runtime",
        action="store_true",
        help="Only validate plugin.json, mcp_config.json, and agy plugin validate --strict.",
    )
    parser.add_argument("--timeout", type=float, default=12.0, help="JSON-RPC timeout in seconds.")
    parser.add_argument("--json", action="store_true", help="Emit structured JSON output.")
    args = parser.parse_args(argv)

    report = verify_mcp_plugin(
        Path(args.plugin_dir),
        backend_url=args.backend_url,
        skip_runtime=args.skip_runtime,
        timeout_secs=args.timeout,
    )

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        verdict = "PASS" if report["passed"] else "FAIL"
        print(
            f"[MCP Plugin Verify] {verdict} | plugin={report['plugin_name'] or args.plugin_dir} "
            f"| agy_validate={report['agy_validate']} | tools={report['tools']} "
            f"| live_call={report['live_tool_call']}"
        )
        for u in report["ui_resources"]:
            print(f"  UI Resource: {u['uri']} ({u['mime_type']}, {u['bytes']} bytes)")
        for w in report["warnings"]:
            print(f"  WARN: {w}")
        for e in report["errors"]:
            print(f"  ERROR: {e}", file=sys.stderr)

    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
