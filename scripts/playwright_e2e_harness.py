"""Reusable headless Playwright E2E harness for Vibe Games verification.

Provides the ``VibeE2EHarness`` context manager built on ``playwright.sync_api``:
- Launches headless Chromium at 1280x720 with video recording in /tmp/vibe_e2e_video/
- Captures browser console errors, uncaught pageerror exceptions, and HTTP >= 500 responses
- Exposes concise helpers: snap(), record_ac(), check_health(), measure_stream(),
  check_a11y(), assert_clean(), finalize()
- Automatically trims the leading 0.8s blank hydration frame when raw video duration > 3.0s
  while transcoding to H.264 yuv420p at docs/evidence/demo.mp4, cleans up /tmp/vibe_e2e_video/,
  and prints a JSON scorecard summary.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


_TIME_RE = re.compile(r"time=(\d+):(\d+):(\d+(?:\.\d+)?)")
_DURATION_RE = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")


def _hms_to_seconds(hours: str, minutes: str, seconds: str) -> float:
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def probe_video_duration(video_path: Path) -> float | None:
    """Return video duration in seconds using ffprobe with ffmpeg fallback."""
    if not video_path.is_file():
        return None

    ffprobe_bin = shutil.which("ffprobe")
    if ffprobe_bin:
        try:
            res = subprocess.run(
                [
                    ffprobe_bin,
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=noprint_wrappers=1:nokey=1",
                    str(video_path),
                ],
                capture_output=True,
                text=True,
                timeout=15,
                check=False,
            )
            raw = (res.stdout or "").strip()
            if raw and raw.upper() != "N/A":
                val = float(raw)
                if val > 0:
                    return val
        except (OSError, ValueError, subprocess.TimeoutExpired):
            pass

    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        try:
            # Playwright WebM files often omit container duration headers; decoding to null
            # reliably reports the final timestamp in stderr.
            res = subprocess.run(
                [ffmpeg_bin, "-v", "info", "-i", str(video_path), "-f", "null", "-"],
                capture_output=True,
                text=True,
                timeout=30,
                check=False,
            )
            stderr = res.stderr or ""
            dur_match = _DURATION_RE.search(stderr)
            if dur_match:
                val = _hms_to_seconds(*dur_match.groups())
                if val > 0:
                    return val
            time_matches = _TIME_RE.findall(stderr)
            if time_matches:
                val = _hms_to_seconds(*time_matches[-1])
                if val > 0:
                    return val
        except (OSError, ValueError, subprocess.TimeoutExpired):
            pass

    return None


def transcode_demo_video(
    webm_path: Path,
    mp4_path: Path,
    trim_leading_secs: float = 0.8,
    min_duration_for_trim: float = 3.0,
) -> dict[str, Any]:
    """Transcode a recorded .webm into H.264 yuv420p .mp4, trimming blank leading hydration frames."""
    ffmpeg_bin = shutil.which("ffmpeg")
    if not ffmpeg_bin:
        raise RuntimeError("ffmpeg is required to transcode recorded video to H.264 demo.mp4")

    mp4_path.parent.mkdir(parents=True, exist_ok=True)
    raw_duration = probe_video_duration(webm_path)
    should_trim = raw_duration is not None and raw_duration > min_duration_for_trim

    cmd = [ffmpeg_bin, "-y", "-i", str(webm_path)]
    if should_trim:
        cmd.extend(["-ss", f"{trim_leading_secs:.2f}"])
    cmd.extend(
        [
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-an",
            str(mp4_path),
        ]
    )

    res = subprocess.run(cmd, capture_output=True, text=True, timeout=120, check=False)
    if res.returncode != 0 or not mp4_path.is_file():
        raise RuntimeError(
            f"ffmpeg transcoding failed (exit {res.returncode}): {(res.stderr or '')[-500:]}"
        )

    final_duration = probe_video_duration(mp4_path)
    return {
        "video_path": str(mp4_path),
        "raw_duration_secs": round(raw_duration, 2) if raw_duration is not None else None,
        "trimmed_leading_secs": trim_leading_secs if should_trim else 0.0,
        "final_duration_secs": round(final_duration, 2) if final_duration is not None else None,
    }


class VibeE2EHarness:
    """Context manager wrapping Playwright Chromium E2E capture and zero-error assertions."""

    def __init__(
        self,
        evidence_dir: str | Path = "docs/evidence",
        video_tmp_dir: str | Path = "/tmp/vibe_e2e_video",
        video_name: str = "demo.mp4",
        viewport: tuple[int, int] = (1280, 720),
        trim_leading_secs: float = 0.8,
        min_duration_for_trim: float = 3.0,
        frontend_url: str | None = None,
        backend_url: str | None = None,
    ) -> None:
        self.evidence_dir = Path(evidence_dir)
        self.video_tmp_dir = Path(video_tmp_dir)
        self.video_name = video_name
        self.viewport = viewport
        self.trim_leading_secs = trim_leading_secs
        self.min_duration_for_trim = min_duration_for_trim
        self.frontend_url = (
            frontend_url or os.environ.get("FRONTEND_URL") or "http://127.0.0.1:5173"
        ).rstrip("/")
        self.backend_url = (
            backend_url or os.environ.get("BACKEND_URL") or "http://127.0.0.1:8000"
        ).rstrip("/")

        self.console_errors: list[str] = []
        self.page_errors: list[str] = []
        self.http_5xx: list[str] = []
        self.screenshots: list[str] = []
        self.ac_results: list[dict[str, Any]] = []
        self.stream_telemetry: list[dict[str, Any]] = []
        self.a11y_checks: list[dict[str, Any]] = []

        self._pw_cm: Any = None
        self._pw: Any = None
        self.browser: Any = None
        self.context: Any = None
        self.page: Any = None
        self._finalized = False
        self.scorecard: dict[str, Any] | None = None

    def __enter__(self) -> VibeE2EHarness:
        from playwright.sync_api import sync_playwright

        self.evidence_dir.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(self.video_tmp_dir, ignore_errors=True)
        self.video_tmp_dir.mkdir(parents=True, exist_ok=True)

        width, height = self.viewport
        self._pw_cm = sync_playwright()
        self._pw = self._pw_cm.__enter__()
        self.browser = self._pw.chromium.launch(headless=True)
        self.context = self.browser.new_context(
            viewport={"width": width, "height": height},
            record_video_dir=str(self.video_tmp_dir),
            record_video_size={"width": width, "height": height},
        )
        self.page = self.context.new_page()

        def on_console(msg: Any) -> None:
            if getattr(msg, "type", "") == "error":
                text = getattr(msg, "text", str(msg))
                self.console_errors.append(f"[console.error] {text}")

        def on_pageerror(exc: Any) -> None:
            self.page_errors.append(f"[pageerror] {exc}")

        def on_response(resp: Any) -> None:
            status = getattr(resp, "status", 0)
            if isinstance(status, int) and status >= 500:
                resp_url = getattr(resp, "url", "")
                self.http_5xx.append(f"HTTP {status} {resp_url}")

        self.page.on("console", on_console)
        self.page.on("pageerror", on_pageerror)
        self.page.on("response", on_response)
        return self

    def check_health(self, health_path: str = "/api/health", timeout: float = 5.0) -> dict[str, Any]:
        """Fetch GET {backend_url}{health_path} and return parsed JSON."""
        normalized = health_path if health_path.startswith("/") else f"/{health_path}"
        url = f"{self.backend_url}{normalized}"
        req = urllib.request.Request(url, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                body = resp.read().decode("utf-8", errors="replace")
                return json.loads(body) if body else {}
        except (urllib.error.URLError, json.JSONDecodeError, OSError) as exc:
            raise RuntimeError(f"Health check failed for {url}: {exc}") from exc

    def snap(self, name: str, full_page: bool = False) -> Path:
        """Save a 1280x720 screenshot to docs/evidence/{name}.png."""
        if self.page is None:
            raise RuntimeError("VibeE2EHarness page is not initialized")
        filename = name if name.endswith(".png") else f"{name}.png"
        out_path = self.evidence_dir / filename
        out_path.parent.mkdir(parents=True, exist_ok=True)
        self.page.screenshot(path=str(out_path), full_page=full_page)
        rel_str = str(out_path)
        self.screenshots.append(rel_str)
        return out_path

    def record_ac(self, ac_id: str, passed: bool, evidence: str = "") -> None:
        """Record an acceptance criterion result for the final JSON scorecard."""
        self.ac_results.append(
            {
                "ac_id": str(ac_id),
                "passed": bool(passed),
                "evidence": str(evidence),
            }
        )

    def wait_for_text_stable(
        self,
        selector: str,
        timeout_ms: int = 30000,
        stable_ticks_required: int = 2,
        interval_ms: int = 500,
    ) -> str:
        """Wait for a locator's visible text to stabilize across consecutive ticks."""
        if self.page is None:
            raise RuntimeError("VibeE2EHarness page is not initialized")
        locator = self.page.locator(selector).first
        locator.wait_for(state="visible", timeout=timeout_ms)
        deadline = time.monotonic() + (timeout_ms / 1000.0)
        last_text = ""
        stable_ticks = 0
        while time.monotonic() < deadline:
            current = (locator.inner_text() or "").strip()
            if current and current == last_text:
                stable_ticks += 1
                if stable_ticks >= stable_ticks_required:
                    return current
            else:
                last_text = current
                stable_ticks = 0
            time.sleep(interval_ms / 1000.0)
        if last_text:
            return last_text
        raise TimeoutError(f"Locator {selector!r} text did not stabilize within {timeout_ms}ms")

    def measure_stream(
        self,
        trigger_fn: Any,
        first_event_selector: str,
        complete_selector: str,
        *,
        label: str = "live_stream",
        timeout_ms: int = 60000,
        stable_ticks_required: int = 2,
        interval_ms: int = 500,
        max_ttfe_ratio: float = 0.85,
        min_total_ms_for_ratio: int = 1500,
        require_progressive: bool = False,
    ) -> dict[str, Any]:
        """Measure Time-to-First-Event (TTFE) vs total stream duration to catch buffered SSE.

        Calls ``trigger_fn()``, waits for ``first_event_selector`` to become visible, then waits
        for ``complete_selector`` text to stabilize. When total duration >= ``min_total_ms_for_ratio``,
        marks ``progressive`` False if ``ttfe_ms / total_ms > max_ttfe_ratio`` (buffer-then-replay).
        """
        if self.page is None:
            raise RuntimeError("VibeE2EHarness page is not initialized")

        t0 = time.monotonic()
        trigger_fn()
        self.page.locator(first_event_selector).first.wait_for(state="visible", timeout=timeout_ms)
        ttfe_ms = round((time.monotonic() - t0) * 1000)

        remaining_ms = max(2000, timeout_ms - ttfe_ms)
        final_text = self.wait_for_text_stable(
            complete_selector,
            timeout_ms=remaining_ms,
            stable_ticks_required=stable_ticks_required,
            interval_ms=interval_ms,
        )
        total_ms = round((time.monotonic() - t0) * 1000)
        ttfe_ratio = round(ttfe_ms / max(1, total_ms), 3)
        progressive = (total_ms < min_total_ms_for_ratio) or (ttfe_ratio <= max_ttfe_ratio)

        entry = {
            "label": label,
            "ttfe_ms": ttfe_ms,
            "total_ms": total_ms,
            "ttfe_ratio": ttfe_ratio,
            "progressive": progressive,
            "final_text_len": len(final_text),
        }
        self.stream_telemetry.append(entry)
        if require_progressive and not progressive:
            raise AssertionError(
                f"Stream {label!r} appears buffered (TTFE {ttfe_ms}ms / total {total_ms}ms, "
                f"ratio {ttfe_ratio} > {max_ttfe_ratio})"
            )
        return entry

    def check_a11y(
        self,
        label: str = "default",
        *,
        fail_on_serious: bool = False,
        axe_script_path: str | Path | None = None,
    ) -> dict[str, Any]:
        """Run an offline DOM accessibility and keyboard-primitive check (plus axe-core if provided)."""
        if self.page is None:
            raise RuntimeError("VibeE2EHarness page is not initialized")

        if axe_script_path is not None and Path(axe_script_path).is_file():
            self.page.add_script_tag(path=str(axe_script_path))

        report: dict[str, Any] = self.page.evaluate(
            r"""async () => {
              const issues = [];
              const isVisible = (el) => {
                if (!el) return false;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0;
              };
              const hasName = (el) => {
                if ((el.getAttribute('aria-label') || '').trim()) return true;
                const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
                if (labelledBy && labelledBy.split(/\s+/).some((id) => document.getElementById(id))) return true;
                if ((el.getAttribute('title') || '').trim()) return true;
                if ((el.innerText || el.textContent || '').trim()) return true;
                if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return true;
                if (el.closest('label')) return true;
                if (el.tagName === 'INPUT' && (el.getAttribute('placeholder') || '').trim()) return true;
                return false;
              };

              // 1. Landmarks
              if (!document.querySelector('main, [role="main"]')) {
                issues.push({ severity: 'moderate', rule: 'landmark-main', detail: 'Missing <main> landmark' });
              }
              if (!document.querySelector('h1')) {
                issues.push({ severity: 'moderate', rule: 'page-has-heading-one', detail: 'Missing <h1> heading' });
              }

              // 2. Interactive controls must have accessible names
              const interactive = Array.from(document.querySelectorAll(
                'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="radio"]'
              ));
              let unnamedControls = 0;
              for (const el of interactive) {
                if (!isVisible(el) || el.getAttribute('aria-hidden') === 'true') continue;
                if (!hasName(el)) unnamedControls += 1;
              }
              if (unnamedControls > 0) {
                issues.push({
                  severity: 'serious',
                  rule: 'accessible-name',
                  detail: `${unnamedControls} visible interactive control(s) missing accessible name`,
                });
              }

              // 3. Images missing alt text
              let missingAlt = 0;
              for (const img of Array.from(document.querySelectorAll('img'))) {
                if (!isVisible(img)) continue;
                if (img.getAttribute('aria-hidden') === 'true' || img.getAttribute('role') === 'presentation') continue;
                if (!img.hasAttribute('alt')) missingAlt += 1;
              }
              if (missingAlt > 0) {
                issues.push({ severity: 'serious', rule: 'image-alt', detail: `${missingAlt} visible <img> missing alt attribute` });
              }

              // 4. Open dialogs must have accessible name and focusable content
              const openDialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]')).filter(isVisible);
              for (const dlg of openDialogs) {
                const labelled = Boolean((dlg.getAttribute('aria-label') || '').trim() || (dlg.getAttribute('aria-labelledby') || '').trim());
                if (!labelled) {
                  issues.push({ severity: 'serious', rule: 'dialog-name', detail: 'Open dialog missing aria-label or aria-labelledby' });
                }
                const focusable = dlg.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                if (!focusable) {
                  issues.push({ severity: 'serious', rule: 'dialog-focusable', detail: 'Open dialog contains no focusable element' });
                }
              }

              // 5. Custom radiogroups without native inputs should expose aria-checked and roving tabindex
              for (const rg of Array.from(document.querySelectorAll('[role="radiogroup"]')).filter(isVisible)) {
                if (rg.querySelector('input[type="radio"]')) continue;
                const radios = Array.from(rg.querySelectorAll('[role="radio"]')).filter(isVisible);
                const missingChecked = radios.some((r) => !r.hasAttribute('aria-checked'));
                const hasZeroTab = radios.some((r) => r.tabIndex === 0);
                if (radios.length > 0 && (missingChecked || !hasZeroTab)) {
                  issues.push({
                    severity: 'moderate',
                    rule: 'radiogroup-keyboard',
                    detail: 'Custom [role="radiogroup"] missing aria-checked or roving tabindex=0 (prefer native <input type="radio">)',
                  });
                }
              }

              // 6. Optional axe-core integration if injected on window
              let axeViolations = 0;
              if (typeof window.axe !== 'undefined' && typeof window.axe.run === 'function') {
                const res = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
                for (const v of (res.violations || [])) {
                  if (v.impact === 'critical' || v.impact === 'serious') {
                    axeViolations += 1;
                    issues.push({
                      severity: v.impact,
                      rule: `axe:${v.id}`,
                      detail: `${v.help} (${(v.nodes || []).length} node(s))`,
                    });
                  }
                }
              }

              const seriousCount = issues.filter((i) => i.severity === 'critical' || i.severity === 'serious').length;
              return { issues, serious_count: seriousCount, axe_violations: axeViolations };
            }"""
        )

        entry = {
            "label": label,
            "passed": report.get("serious_count", 0) == 0,
            "serious_count": report.get("serious_count", 0),
            "issue_count": len(report.get("issues", [])),
            "issues": report.get("issues", []),
        }
        self.a11y_checks.append(entry)
        if fail_on_serious and not entry["passed"]:
            details = "; ".join(
                f"[{i['severity']}] {i['rule']}: {i['detail']}"
                for i in entry["issues"]
                if i.get("severity") in {"critical", "serious"}
            )
            raise AssertionError(f"Accessibility check {label!r} failed: {details}")
        return entry

    def assert_clean(self) -> None:
        """Assert zero browser console errors, zero uncaught page errors, and zero HTTP 5xx responses."""
        problems: list[str] = []
        if self.console_errors:
            problems.append(
                f"{len(self.console_errors)} console error(s): " + "; ".join(self.console_errors)
            )
        if self.page_errors:
            problems.append(
                f"{len(self.page_errors)} page error(s): " + "; ".join(self.page_errors)
            )
        if self.http_5xx:
            problems.append(
                f"{len(self.http_5xx)} HTTP 5xx response(s): " + "; ".join(self.http_5xx)
            )
        if problems:
            raise AssertionError("Zero-error E2E gate failed: " + " | ".join(problems))

    def finalize(self) -> dict[str, Any]:
        """Close browser/context, transcode trimmed demo.mp4, remove temp video dir, and print JSON scorecard."""
        if self._finalized and self.scorecard is not None:
            return self.scorecard
        self._finalized = True

        webm_path: Path | None = None
        video_obj = getattr(self.page, "video", None) if self.page is not None else None

        try:
            if self.context is not None:
                self.context.close()
            if video_obj is not None:
                try:
                    webm_path = Path(video_obj.path())
                except Exception:
                    webm_path = None
        finally:
            if self.browser is not None:
                try:
                    self.browser.close()
                except Exception:
                    pass
            if self._pw_cm is not None:
                try:
                    self._pw_cm.__exit__(None, None, None)
                except Exception:
                    pass
            self.page = None
            self.context = None
            self.browser = None
            self._pw = None
            self._pw_cm = None

        video_info: dict[str, Any] = {
            "video_path": None,
            "raw_duration_secs": None,
            "trimmed_leading_secs": 0.0,
            "final_duration_secs": None,
        }
        try:
            if webm_path is None or not webm_path.is_file():
                candidates = sorted(self.video_tmp_dir.glob("*.webm"))
                webm_path = candidates[0] if candidates else None
            if webm_path is not None and webm_path.is_file():
                mp4_path = self.evidence_dir / self.video_name
                video_info = transcode_demo_video(
                    webm_path=webm_path,
                    mp4_path=mp4_path,
                    trim_leading_secs=self.trim_leading_secs,
                    min_duration_for_trim=self.min_duration_for_trim,
                )
        finally:
            shutil.rmtree(self.video_tmp_dir, ignore_errors=True)

        ac_passed = sum(1 for item in self.ac_results if item["passed"])
        ac_total = len(self.ac_results)
        clean = not (self.console_errors or self.page_errors or self.http_5xx)
        all_ac_passed = (ac_total == 0) or (ac_passed == ac_total)

        self.scorecard = {
            "passed": bool(clean and all_ac_passed),
            "ac_passed": ac_passed,
            "ac_total": ac_total,
            "ac_results": self.ac_results,
            "console_errors": self.console_errors,
            "page_errors": self.page_errors,
            "http_5xx": self.http_5xx,
            "stream_telemetry": self.stream_telemetry,
            "a11y_checks": self.a11y_checks,
            "screenshots": self.screenshots,
            "video": video_info,
        }
        print(json.dumps(self.scorecard, indent=2))
        return self.scorecard

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> bool:
        if not self._finalized:
            self.finalize()
        return False
