#!/usr/bin/env python3
"""Playwright UI visual capture and deterministic DOM anti-slop scanner.

Captures rendered screenshots of the live frontend (1280x720 desktop Light/Dark,
optional Audit Drawer open, and 390x844 mobile) plus deterministic DOM layout
and anti-slop telemetry into an output directory (default: /tmp/vibe-ui-audit).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from typing import Any


DOM_AUDIT_JS = r"""
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const horizontalOverflowPx = Math.max(0, Math.round(docEl.scrollWidth - vw));

  const header = document.querySelector('header');
  let headerHeightPx = 0;
  let headerWrapped = false;
  if (header) {
    const hRect = header.getBoundingClientRect();
    headerHeightPx = Math.round(hRect.height);
    headerWrapped = headerHeightPx > 68;
  }

  // Detect raw Unicode emojis used as UI chrome icons inside interactive/heading landmarks
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const chromeNodes = Array.from(document.querySelectorAll('header, nav, button, h1, h2, h3, [role="tab"]'));
  const emojiChromeHits = [];
  for (const el of chromeNodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const text = (el.innerText || '').trim();
    if (text && emojiRe.test(text)) {
      emojiChromeHits.push({
        tag: el.tagName.toLowerCase(),
        text: text.slice(0, 48),
      });
    }
  }

  // Check GoA sentence-case rule on major headings (flag ALL-CAPS phrases > 4 letters)
  const allCapsHeadings = [];
  for (const h of Array.from(document.querySelectorAll('h1, h2, h3'))) {
    const rect = h.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const text = (h.innerText || '').trim();
    const letters = text.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 5 && letters === letters.toUpperCase()) {
      allCapsHeadings.push(text.slice(0, 60));
    }
  }

  // Detect "Cardocalypse": bordered/rounded/shadowed boxes nested >= 2 levels deep
  const isCardLike = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName.toLowerCase();
    if (['html', 'body', 'header', 'nav', 'table', 'thead', 'tbody', 'tr', 'button', 'input', 'select', 'textarea'].includes(tag)) {
      return false;
    }
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 48) return false;
    const borderTopW = parseFloat(style.borderTopWidth) || 0;
    const borderLeftW = parseFloat(style.borderLeftWidth) || 0;
    const borderRightW = parseFloat(style.borderRightWidth) || 0;
    const borderBottomW = parseFloat(style.borderBottomWidth) || 0;
    const fullBorder = borderTopW > 0 && borderLeftW > 0 && borderRightW > 0 && borderBottomW > 0;
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    const hasShadow = style.boxShadow && style.boxShadow !== 'none';
    return (fullBorder && radius >= 6) || (hasShadow && radius >= 6);
  };

  let nestedCardCount = 0;
  const allBlocks = Array.from(document.querySelectorAll('main div, main section, main article, aside div, aside section, aside article'));
  for (const el of allBlocks) {
    if (!isCardLike(el)) continue;
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      if (isCardLike(parent)) {
        nestedCardCount += 1;
        break;
      }
      parent = parent.parentElement;
    }
  }

  // Check raw <pre> JSON/code area ratio on default landing view (catches permanent debug console)
  let rawPreArea = 0;
  for (const pre of Array.from(document.querySelectorAll('pre'))) {
    const rect = pre.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.top < vh && rect.left < vw) {
      rawPreArea += Math.min(rect.width, vw) * Math.min(rect.height, vh);
    }
  }
  const rawPreViewportRatio = Number((rawPreArea / Math.max(1, vw * vh)).toFixed(3));

  // Count visible tiny text nodes (< 12px)
  let tinyTextNodes = 0;
  const textCandidates = Array.from(document.querySelectorAll('main p, main span, main td, main th, main li, main button, main label'));
  for (const el of textCandidates) {
    if (el.children.length > 0) continue;
    const text = (el.textContent || '').trim();
    if (text.length < 3) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const fontSize = parseFloat(window.getComputedStyle(el).fontSize) || 14;
    if (fontSize < 11.5) tinyTextNodes += 1;
  }

  // Above-the-fold outcome presence in <main>
  const mainEl = document.querySelector('main') || document.body;
  const mainRect = mainEl.getBoundingClientRect();
  const mainText = (mainEl.innerText || '').trim();
  const buttonsAboveFold = Array.from(mainEl.querySelectorAll('button, a[href], input, select')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= vh + 24;
  }).length;

  // Detect generic purple/indigo gradient slop on primary surfaces
  let purpleGradientHits = 0;
  for (const el of Array.from(document.querySelectorAll('header, main, section, button')).slice(0, 80)) {
    const bg = window.getComputedStyle(el).backgroundImage || '';
    if (bg.includes('gradient') && /(139,\s*92,\s*246|99,\s*102,\s*241|124,\s*58,\s*237|147,\s*51,\s*234|79,\s*70,\s*229)/i.test(bg)) {
      purpleGradientHits += 1;
    }
  }

  const rootFontSizePx = Number(
    (parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16).toFixed(1)
  );
  const bodyFontSizePx = Number(
    (parseFloat(window.getComputedStyle(mainEl).fontSize) || parseFloat(window.getComputedStyle(document.body).fontSize) || 14).toFixed(1)
  );
  const receiptsToggleVisible = Boolean(
    document.querySelector('[data-testid="audit-drawer-toggle"], [data-testid="receipts-drawer-toggle"]')
  );

  return {
    viewport: { width: vw, height: vh },
    horizontal_overflow_px: horizontalOverflowPx,
    header_height_px: headerHeightPx,
    header_wrapped: headerWrapped,
    nested_card_count: nestedCardCount,
    emoji_chrome_hits: emojiChromeHits.slice(0, 12),
    all_caps_headings: allCapsHeadings.slice(0, 8),
    raw_pre_viewport_ratio: rawPreViewportRatio,
    tiny_text_nodes: tinyTextNodes,
    purple_gradient_hits: purpleGradientHits,
    root_font_size_px: rootFontSizePx,
    body_font_size_px: bodyFontSizePx,
    receipts_toggle_visible: receiptsToggleVisible,
    above_fold_main_top_px: Math.round(mainRect.top),
    above_fold_text_chars: mainText.length,
    interactive_controls_above_fold: buttonsAboveFold,
  };
}
"""


def build_slop_flags(desktop: dict[str, Any], mobile: dict[str, Any] | None, stage_mode: bool = False) -> list[str]:
    flags: list[str] = []
    if desktop.get("horizontal_overflow_px", 0) > 2:
        flags.append(f"Desktop horizontal overflow detected ({desktop['horizontal_overflow_px']}px at 1280x720)")
    if desktop.get("header_height_px", 0) > 68:
        flags.append(f"Header exceeds single-row target ({desktop['header_height_px']}px > 68px)")
    if desktop.get("nested_card_count", 0) > 0:
        flags.append(f"Cardocalypse risk: {desktop['nested_card_count']} nested bordered/shadowed card container(s)")
    if desktop.get("emoji_chrome_hits"):
        flags.append(f"Raw emoji used in UI chrome ({len(desktop['emoji_chrome_hits'])} hit(s)); replace with lucide-react icons")
    if desktop.get("all_caps_headings"):
        flags.append(f"ALL-CAPS heading(s) violate GoA sentence-case rule: {desktop['all_caps_headings'][:3]}")
    if desktop.get("raw_pre_viewport_ratio", 0.0) > 0.12:
        flags.append(
            f"Raw <pre>/JSON occupies {desktop['raw_pre_viewport_ratio'] * 100:.1f}% of default landing viewport; tuck into Audit/Receipts drawer"
        )
    tiny_threshold = 0 if stage_mode else 3
    if desktop.get("tiny_text_nodes", 0) > tiny_threshold:
        flags.append(
            f"{desktop['tiny_text_nodes']} visible text node(s) render below 12px "
            "(disallow text-[11px]/sub-12px classes and keep html font-size at 16px)"
        )
    if stage_mode and desktop.get("root_font_size_px", 16) < 15.5:
        flags.append(
            f"Root html font-size shrunk to {desktop.get('root_font_size_px')}px "
            "(enforce html {{ font-size: 16px }} with body {{ font-size: 15px }} so rem utilities stay true)"
        )
    if stage_mode and desktop.get("body_font_size_px", 15) < 14.5:
        flags.append(
            f"Projector legibility risk: body font size is {desktop.get('body_font_size_px')}px (target >= 15px for live stage)"
        )
    if desktop.get("purple_gradient_hits", 0) > 0:
        flags.append("Generic purple/indigo gradient detected; use Alberta Civic solid/tonal surfaces")
    if desktop.get("above_fold_text_chars", 0) < 60:
        flags.append("Sparse/blank initial landing state; preload realistic Scenario #1 outcome above the fold")
    if mobile and mobile.get("horizontal_overflow_px", 0) > 4:
        flags.append(f"Mobile horizontal overflow detected ({mobile['horizontal_overflow_px']}px at 390x844)")
    return flags


def run_capture(url: str, out_dir: Path, mode: str, wait_ms: int, stage_mode: bool = False) -> dict[str, Any]:
    from playwright.sync_api import sync_playwright

    out_dir.mkdir(parents=True, exist_ok=True)
    screenshots: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    http_5xx: list[str] = []

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        page = context.new_page()

        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda exc: page_errors.append(str(exc)))
        page.on(
            "response",
            lambda r: http_5xx.append(f"HTTP {r.status} {r.url}") if isinstance(r.status, int) and r.status >= 500 else None,
        )

        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        time.sleep(max(0.5, wait_ms / 1000.0))

        # 1. Desktop Light landing (1280x720)
        p1 = out_dir / "01_desktop_light.png"
        page.screenshot(path=str(p1), full_page=False)
        screenshots.append(str(p1))

        desktop_metrics = page.evaluate(DOM_AUDIT_JS)

        # 2. Trigger Home chat -> dynamic 40/60 Split expansion (or Active Cases / preset) to capture active state
        preset_clicked = False
        for selector in [
            '[data-testid="proactive-launch-cta"]',
            '[data-testid="proactive-trigger-btn"]',
            '[data-testid="preset-2"]',
            '[data-testid="preset-1"]',
            '[data-testid="nav-active-cases"]',
            '[data-testid="nav-active-case"]',
            '[data-testid="scenario-1"]',
            '[data-testid="preset-chip"]',
            '[data-testid="scenario-chip"]',
        ]:
            loc = page.locator(selector)
            if loc.count() > 0 and loc.first.is_visible():
                try:
                    loc.first.click(timeout=2000)
                    time.sleep(0.8)
                    preset_clicked = True
                    break
                except Exception:
                    pass

        p2 = out_dir / "02_active_outcome.png"
        page.screenshot(path=str(p2), full_page=False)
        screenshots.append(str(p2))

        mobile_metrics: dict[str, Any] | None = None

        if mode == "full":
            # 3. Open Receipts / Audit Inspector Drawer (if toggle exists)
            drawer_toggle = page.locator('[data-testid="audit-drawer-toggle"], [data-testid="receipts-drawer-toggle"]')
            if drawer_toggle.count() > 0 and drawer_toggle.first.is_visible():
                try:
                    drawer_toggle.first.click(timeout=2000)
                    time.sleep(0.4)
                    p3 = out_dir / "03_audit_drawer.png"
                    page.screenshot(path=str(p3), full_page=False)
                    screenshots.append(str(p3))
                    close_btn = page.locator('[data-testid="audit-drawer-close"], [data-testid="receipts-drawer-close"]')
                    if close_btn.count() > 0 and close_btn.first.is_visible():
                        close_btn.first.click(timeout=1500)
                    else:
                        drawer_toggle.first.click(timeout=1500)
                    time.sleep(0.25)
                except Exception:
                    pass

            # 4. Toggle Dark Theme
            theme_toggle = page.locator('[data-testid="theme-toggle"]')
            if theme_toggle.count() > 0 and theme_toggle.first.is_visible():
                try:
                    theme_toggle.first.click(timeout=2000)
                    time.sleep(0.4)
                    p4 = out_dir / "04_desktop_dark.png"
                    page.screenshot(path=str(p4), full_page=False)
                    screenshots.append(str(p4))
                    theme_toggle.first.click(timeout=1500)
                    time.sleep(0.2)
                except Exception:
                    pass

            # 5. Narrow / Mobile viewport (390x844)
            page.set_viewport_size({"width": 390, "height": 844})
            time.sleep(0.4)
            mobile_metrics = page.evaluate(DOM_AUDIT_JS)
            p5 = out_dir / "05_mobile_390.png"
            page.screenshot(path=str(p5), full_page=False)
            screenshots.append(str(p5))

        context.close()
        browser.close()

    slop_flags = build_slop_flags(desktop_metrics, mobile_metrics, stage_mode=stage_mode)
    report = {
        "url": url,
        "mode": mode,
        "preset_clicked": preset_clicked,
        "screenshots": screenshots,
        "desktop_metrics": desktop_metrics,
        "mobile_metrics": mobile_metrics,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "http_5xx": http_5xx,
        "slop_flags": slop_flags,
        "clean_runtime": not (console_errors or page_errors or http_5xx),
    }

    metrics_path = out_dir / "dom_metrics.json"
    metrics_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    report["metrics_file"] = str(metrics_path)
    return report


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Capture rendered UI views and deterministic DOM anti-slop telemetry."
    )
    parser.add_argument("--url", default="http://127.0.0.1:5173", help="Target frontend URL")
    parser.add_argument("--out-dir", default="/tmp/vibe-ui-audit", help="Output directory for PNGs and dom_metrics.json")
    parser.add_argument("--mode", choices=["quick", "full"], default="full", help="quick=2 views (Slice 1); full=up to 5 views")
    parser.add_argument("--wait-ms", type=int, default=1200, help="Initial settle wait in milliseconds")
    parser.add_argument("--stage", action="store_true", help="Enable live stage projector legibility checks")
    args = parser.parse_args()

    try:
        report = run_capture(args.url, Path(args.out_dir), args.mode, args.wait_ms, stage_mode=args.stage)
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, indent=2))
        return 1

    print(json.dumps({"ok": True, **report}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
