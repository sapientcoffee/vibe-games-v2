#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright>=1.40"]
# ///
"""Boot local backend and frontend servers, verify via headless Chromium, and capture evidence.

CLI options:
  --pre-cmd CMD            Optional pre-flight build/test command (repeatable, runs before server boot)
  --e2e-cmd CMD            Optional custom E2E command to run once servers are healthy (replaces built-in Playwright check)

Configuration environment variables (with defaults):
  BACKEND_DIR=backend
  BACKEND_PORT=8000
  BACKEND_CMD=""           Auto-detects uvicorn / uv run / npm run dev when empty
  FRONTEND_DIR=frontend
  FRONTEND_PORT=5173
  FRONTEND_CMD=""          Auto-detects `npm run dev -- --host 127.0.0.1 --port <port>`
  HEALTH_PATH=/api/health
  QUERY_SELECTOR=""        Optional input locator for interactive CUJ flow
  SUBMIT_SELECTOR=""       Optional submit button locator (falls back to Enter)
  SAMPLE_QUERY=""          Optional query text to type into QUERY_SELECTOR
  RESULT_SELECTOR=""       Optional result container locator to wait for stability
  OUT_DIR=docs/evidence
  BACKEND_LOG=/tmp/vibe_e2e_backend.log
  FRONTEND_LOG=/tmp/vibe_e2e_frontend.log
  SHOT_PREFIX=shot
  RECORD_VIDEO=0
  BOOT_TIMEOUT_SECS=60
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import IO


def env_str(name: str, default: str) -> str:
    val = os.environ.get(name)
    return default if val is None else val.strip()


def env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError:
        print(f"❌ Error: environment variable {name} must be an integer, got {raw!r}", file=sys.stderr)
        sys.exit(2)


def probe_loopback_port(port: int) -> list[str]:
    """Return list of loopback hosts (127.0.0.1 / ::1) currently accepting connections on port."""
    listeners: list[str] = []
    targets = [
        (socket.AF_INET, "127.0.0.1"),
        (socket.AF_INET6, "::1"),
    ]
    for family, host in targets:
        sock: socket.socket | None = None
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            sock.settimeout(0.35)
            rc = sock.connect_ex((host, port))
            if rc == 0:
                listeners.append(host)
        except OSError:
            # IPv6 may be disabled or unreachable on this host; treat as not listening.
            pass
        finally:
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass
    return listeners


def detect_python_asgi_target(backend_dir: Path) -> str:
    """Guess ASGI import target inside backend_dir."""
    candidates = [
        ("main.py", "main:app"),
        ("app/fast_api_app.py", "app.fast_api_app:app"),
        ("app/main.py", "app.main:app"),
        ("src/main.py", "src.main:app"),
        ("server.py", "server:app"),
        ("app.py", "app:app"),
    ]
    for rel_path, target in candidates:
        if (backend_dir / rel_path).is_file():
            return target
    return "main:app"


def resolve_backend_cmd(backend_dir: Path, port: int, explicit_cmd: str) -> str:
    if explicit_cmd:
        return explicit_cmd

    has_py_project = (
        (backend_dir / "pyproject.toml").is_file()
        or (backend_dir / "uv.lock").is_file()
        or (backend_dir / "requirements.txt").is_file()
        or (backend_dir / "main.py").is_file()
        or (backend_dir / "server.py").is_file()
        or (backend_dir / "app" / "fast_api_app.py").is_file()
        or (backend_dir / "app" / "main.py").is_file()
    )
    if has_py_project:
        asgi_target = detect_python_asgi_target(backend_dir)
        if shutil.which("uv") and ((backend_dir / "pyproject.toml").is_file() or (backend_dir / "uv.lock").is_file()):
            return f"uv run uvicorn {asgi_target} --host 127.0.0.1 --port {port}"
        if shutil.which("uvicorn"):
            return f"uvicorn {asgi_target} --host 127.0.0.1 --port {port}"
        return f"python3 -m uvicorn {asgi_target} --host 127.0.0.1 --port {port}"

    if (backend_dir / "package.json").is_file():
        return "npm run dev"

    return f"uvicorn main:app --host 127.0.0.1 --port {port}"


def detect_is_nextjs(frontend_dir: Path) -> bool:
    pkg_json = frontend_dir / "package.json"
    if pkg_json.is_file():
        try:
            data = json.loads(pkg_json.read_text(encoding="utf-8"))
            deps = {**(data.get("dependencies") or {}), **(data.get("devDependencies") or {})}
            if "next" in deps:
                return True
        except (OSError, json.JSONDecodeError):
            pass
    return any(
        (frontend_dir / name).is_file()
        for name in ("next.config.ts", "next.config.mjs", "next.config.js")
    )


def resolve_frontend_cmd(frontend_dir: Path, port: int, explicit_cmd: str) -> str:
    if explicit_cmd:
        return explicit_cmd
    if detect_is_nextjs(frontend_dir):
        next_bin = frontend_dir / "node_modules" / ".bin" / "next"
        has_build = (frontend_dir / ".next" / "BUILD_ID").is_file()
        if has_build:
            if next_bin.is_file():
                return f"{next_bin} start -H 127.0.0.1 -p {port}"
            return f"npm run start -- -H 127.0.0.1 -p {port}"
        if next_bin.is_file():
            return f"{next_bin} dev -H 127.0.0.1 -p {port}"
        return f"npm run dev -- -H 127.0.0.1 -p {port}"
    return f"npm run dev -- --host 127.0.0.1 --port {port}"


def read_log_tail(log_path: Path, max_lines: int = 40) -> str:
    try:
        text = log_path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""
    lines = text.splitlines()
    return "\n".join(lines[-max_lines:])


def start_process_group(
    name: str,
    cmd: str,
    cwd: Path,
    extra_env: dict[str, str],
    log_path: Path,
) -> tuple[subprocess.Popen[bytes], IO[bytes]]:
    if not cwd.is_dir():
        raise RuntimeError(
            f"{name} directory does not exist: {cwd} "
            f"(set {name.upper()}_DIR or {name.upper()}_CMD appropriately)"
        )
    env = os.environ.copy()
    env.update(extra_env)
    log_path.parent.mkdir(parents=True, exist_ok=True)
    log_file = log_path.open("wb")
    print(f"🚀 [boot] {name}: ({cwd}) {cmd} (log: {log_path})")
    proc = subprocess.Popen(
        cmd,
        shell=True,
        cwd=str(cwd),
        env=env,
        stdout=log_file,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    return proc, log_file


def check_health_endpoint(port: int, health_path: str) -> tuple[bool, str]:
    if not health_path:
        return True, "skipped"
    normalized = health_path if health_path.startswith("/") else f"/{health_path}"
    url = f"http://127.0.0.1:{port}{normalized}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            status = resp.status
            if 200 <= status < 300:
                return True, f"HTTP {status}"
            return False, f"HTTP {status}"
    except urllib.error.HTTPError as exc:
        return False, f"HTTP {exc.code}"
    except OSError as exc:
        return False, str(exc)


def wait_for_servers(
    backend_proc: subprocess.Popen[bytes] | None,
    backend_port: int,
    backend_log: Path | None,
    frontend_proc: subprocess.Popen[bytes],
    frontend_port: int,
    frontend_log: Path,
    health_path: str,
    timeout_secs: int,
) -> None:
    deadline = time.monotonic() + timeout_secs
    backend_ready = backend_proc is None
    frontend_ready = False
    last_health_msg = "skipped" if backend_proc is None else "pending"

    while time.monotonic() < deadline:
        if backend_proc is not None and backend_proc.poll() is not None:
            tail = read_log_tail(backend_log) if backend_log is not None else ""
            raise RuntimeError(
                f"Backend process exited prematurely with code {backend_proc.returncode}.\n"
                f"--- backend log tail ({backend_log}) ---\n{tail}"
            )
        if frontend_proc.poll() is not None:
            tail = read_log_tail(frontend_log)
            raise RuntimeError(
                f"Frontend process exited prematurely with code {frontend_proc.returncode}.\n"
                f"--- frontend log tail ({frontend_log}) ---\n{tail}"
            )

        if not backend_ready and probe_loopback_port(backend_port):
            ok, msg = check_health_endpoint(backend_port, health_path)
            last_health_msg = msg
            if ok:
                backend_ready = True
                print(f"✅ [ready] backend listening on port {backend_port} (health {health_path or 'none'}: {msg})")

        if not frontend_ready and probe_loopback_port(frontend_port):
            if backend_proc is None:
                ok_root, _ = check_health_endpoint(frontend_port, "/")
                if ok_root:
                    frontend_ready = True
                    print(f"✅ [ready] app server listening on port {frontend_port}")
            else:
                frontend_ready = True
                print(f"✅ [ready] frontend listening on port {frontend_port}")

        if backend_ready and frontend_ready:
            return

        time.sleep(0.5)

    missing = []
    if not backend_ready:
        missing.append(f"backend:{backend_port} (health: {last_health_msg})")
    if not frontend_ready:
        missing.append(f"frontend:{frontend_port}")
    log_sections: list[str] = []
    if backend_log is not None:
        b_tail = read_log_tail(backend_log)
        log_sections.append(f"--- backend log tail ({backend_log}) ---\n{b_tail}")
    f_tail = read_log_tail(frontend_log)
    log_sections.append(f"--- frontend log tail ({frontend_log}) ---\n{f_tail}")
    raise TimeoutError(
        f"Timed out after {timeout_secs}s waiting for: {', '.join(missing)}\n"
        + "\n".join(log_sections)
    )


def wait_for_stable_result(page: object, selector: str, timeout_ms: int = 30000) -> str:
    """Wait until selector is visible with non-empty text that stabilizes across ticks."""
    locator = page.locator(selector).first  # type: ignore[attr-defined]
    locator.wait_for(state="visible", timeout=timeout_ms)

    deadline = time.monotonic() + (timeout_ms / 1000.0)
    last_text = ""
    stable_ticks = 0

    while time.monotonic() < deadline:
        current = (locator.inner_text() or "").strip()
        if current and current == last_text:
            stable_ticks += 1
            if stable_ticks >= 3:
                return current
        else:
            last_text = current
            stable_ticks = 0
        time.sleep(0.4)

    if last_text:
        return last_text
    raise TimeoutError(f"Result locator {selector!r} remained empty after {timeout_ms}ms")


def terminate_process_group(name: str, proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None:
        return
    if proc.poll() is not None:
        return
    try:
        os.killpg(proc.pid, signal.SIGTERM)
    except ProcessLookupError:
        return
    except OSError:
        try:
            proc.terminate()
        except OSError:
            pass

    deadline = time.monotonic() + 5.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            print(f"🛑 [stop] {name} terminated cleanly")
            return
        time.sleep(0.15)

    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except ProcessLookupError:
        return
    except OSError:
        try:
            proc.kill()
        except OSError:
            pass
    try:
        proc.wait(timeout=2.0)
    except subprocess.TimeoutExpired:
        pass
    print(f"⚠️ [stop] {name} force-killed after SIGTERM timeout")


def run_browser_checks(
    frontend_port: int,
    out_dir: Path,
    shot_prefix: str,
    record_video: bool,
    query_selector: str,
    submit_selector: str,
    sample_query: str,
    result_selector: str,
) -> tuple[list[str], list[str], list[str], Path | None]:
    from playwright.sync_api import sync_playwright

    console_errors: list[str] = []
    http_5xx: list[str] = []
    screenshots: list[str] = []
    recorded_video_path: Path | None = None

    url = f"http://localhost:{frontend_port}"

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context_kwargs: dict[str, object] = {
            "viewport": {"width": 1280, "height": 720},
        }
        if record_video:
            context_kwargs["record_video_dir"] = str(out_dir)
            context_kwargs["record_video_size"] = {"width": 1280, "height": 720}

        context = browser.new_context(**context_kwargs)  # type: ignore[arg-type]
        page = context.new_page()

        def on_console(msg: object) -> None:
            msg_type = getattr(msg, "type", "")
            if msg_type == "error":
                text = getattr(msg, "text", str(msg))
                console_errors.append(f"[console.error] {text}")

        def on_pageerror(exc: object) -> None:
            console_errors.append(f"[pageerror] {exc}")

        def on_response(resp: object) -> None:
            status = getattr(resp, "status", 0)
            if isinstance(status, int) and status >= 500:
                resp_url = getattr(resp, "url", "")
                http_5xx.append(f"HTTP {status} {resp_url}")

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)

        print(f"🧪 [e2e] loading {url} at 1280x720")
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        page.locator("body").wait_for(state="visible", timeout=15000)
        page.wait_for_timeout(800)

        landing_shot = out_dir / f"{shot_prefix}_01_landing.png"
        page.screenshot(path=str(landing_shot))
        screenshots.append(str(landing_shot))
        print(f"📸 [e2e] saved {landing_shot}")

        if query_selector and sample_query:
            print(f"🧪 [e2e] running interactive query on {query_selector!r}")
            input_loc = page.locator(query_selector).first
            input_loc.wait_for(state="visible", timeout=15000)
            input_loc.fill(sample_query)

            if submit_selector:
                btn_loc = page.locator(submit_selector).first
                btn_loc.wait_for(state="visible", timeout=15000)
                btn_loc.click()
            else:
                input_loc.press("Enter")

            if result_selector:
                wait_for_stable_result(page, result_selector, timeout_ms=30000)
            else:
                page.wait_for_timeout(1500)

            result_shot = out_dir / f"{shot_prefix}_02_result.png"
            page.screenshot(path=str(result_shot))
            screenshots.append(str(result_shot))
            print(f"📸 [e2e] saved {result_shot}")

        video_obj = page.video if record_video else None
        context.close()
        if video_obj is not None:
            try:
                recorded_video_path = Path(video_obj.path())
            except Exception:
                recorded_video_path = None
        browser.close()

    return screenshots, console_errors, http_5xx, recorded_video_path


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Boot local backend/frontend servers, run E2E checks, and tear down cleanly."
    )
    parser.add_argument(
        "--pre-cmd",
        action="append",
        default=[],
        help="Optional build or test command to run before booting servers (repeatable).",
    )
    parser.add_argument(
        "--e2e-cmd",
        default="",
        help="Optional single E2E command to execute once servers pass health checks.",
    )
    parser.add_argument(
        "--backend-port",
        type=int,
        default=None,
        help="Override backend port (default: BACKEND_PORT env or 8000). Use isolated ports like 18000 when live preview owns 8000.",
    )
    parser.add_argument(
        "--frontend-port",
        type=int,
        default=None,
        help="Override frontend port (default: FRONTEND_PORT env or 5173). Use isolated ports like 15173 when live preview owns 5173.",
    )
    return parser.parse_args(argv)


def run_shell_step(label: str, cmd: str, extra_env: dict[str, str] | None = None) -> int:
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)
    print(f"▶️ [{label}] {cmd}")
    proc = subprocess.run(cmd, shell=True, env=env)
    status_icon = "✅" if proc.returncode == 0 else "❌"
    print(f"{status_icon} [{label}] exited with code {proc.returncode}")
    return proc.returncode


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    for idx, pre_cmd in enumerate(args.pre_cmd, start=1):
        rc = run_shell_step(f"pre-{idx}", pre_cmd)
        if rc != 0:
            print(f"❌ Error: pre-flight command failed with exit code {rc}: {pre_cmd}", file=sys.stderr)
            return rc

    raw_backend_dir = os.environ.get("BACKEND_DIR")
    explicit_backend_cmd = env_str("BACKEND_CMD", "")
    backend_port = args.backend_port if args.backend_port is not None else env_int("BACKEND_PORT", 8000)

    run_backend = True
    backend_dir: Path | None = None
    backend_cmd = ""
    if raw_backend_dir is not None and not raw_backend_dir.strip():
        run_backend = False
        print("⏭️ [skip] no separate backend directory detected (BACKEND_DIR is empty)")
    else:
        candidate_backend = Path(
            raw_backend_dir.strip() if raw_backend_dir is not None else "backend"
        ).resolve()
        if raw_backend_dir is None and not candidate_backend.is_dir() and not explicit_backend_cmd:
            run_backend = False
            print("⏭️ [skip] no separate backend directory detected")
        else:
            backend_dir = candidate_backend
            backend_cmd = resolve_backend_cmd(backend_dir, backend_port, explicit_backend_cmd)

    raw_frontend_dir = os.environ.get("FRONTEND_DIR")
    if raw_frontend_dir is None:
        default_frontend = Path("frontend").resolve()
        if not default_frontend.is_dir() and Path("package.json").is_file():
            frontend_dir = Path(".").resolve()
        else:
            frontend_dir = default_frontend
    else:
        frontend_dir = Path(raw_frontend_dir.strip()).resolve()
    is_nextjs = detect_is_nextjs(frontend_dir)
    default_fe_port = 3000 if is_nextjs else 5173
    isolated_fe_port = 13000 if is_nextjs else 15173
    frontend_port = args.frontend_port if args.frontend_port is not None else env_int("FRONTEND_PORT", default_fe_port)
    frontend_cmd = resolve_frontend_cmd(frontend_dir, frontend_port, env_str("FRONTEND_CMD", ""))

    health_path = env_str("HEALTH_PATH", "/api/health")
    query_selector = env_str("QUERY_SELECTOR", "")
    submit_selector = env_str("SUBMIT_SELECTOR", "")
    sample_query = env_str("SAMPLE_QUERY", "")
    result_selector = env_str("RESULT_SELECTOR", "")

    out_dir = Path(env_str("OUT_DIR", "docs/evidence")).resolve()
    shot_prefix = env_str("SHOT_PREFIX", "shot")
    record_video = env_str("RECORD_VIDEO", "0") in {"1", "true", "TRUE", "yes"}
    boot_timeout = env_int("BOOT_TIMEOUT_SECS", 60)

    # Pre-flight IPv4 (127.0.0.1) and IPv6 (::1) port conflict checks
    ports_pinned = (
        args.backend_port is not None
        or args.frontend_port is not None
        or os.environ.get("BACKEND_PORT") is not None
        or os.environ.get("FRONTEND_PORT") is not None
    )

    def _has_conflict(b_port: int, f_port: int) -> list[str]:
        checks: list[tuple[str, int]] = []
        if run_backend:
            checks.append(("backend", b_port))
        checks.append(("frontend", f_port))
        found: list[str] = []
        for label, port in checks:
            active_hosts = probe_loopback_port(port)
            if active_hosts:
                hosts_str = ", ".join(active_hosts)
                found.append(
                    f"  - {label} port {port} is already in use on {hosts_str}. "
                    f"Stop the existing listener (e.g. `lsof -i :{port}` or `ss -ltnp`) "
                    f"or override {label.upper()}_PORT."
                )
        return found

    conflicts = _has_conflict(backend_port, frontend_port)
    if conflicts and not ports_pinned:
        # Best-effort stop of project-owned live_preview first, then auto-shift to isolated E2E ports (18000/15173)
        live_preview_py = Path(__file__).resolve().parent / "live_preview.py"
        if live_preview_py.is_file():
            subprocess.run(
                [sys.executable, str(live_preview_py), "stop", "--project-dir", "."],
                capture_output=True,
                timeout=10,
                check=False,
            )
            conflicts = _has_conflict(backend_port, frontend_port)

        if conflicts and not _has_conflict(18000, isolated_fe_port):
            print(
                f"ℹ️  Default ports ({backend_port}/{frontend_port}) are busy; "
                f"auto-switching E2E run to isolated ports 18000/{isolated_fe_port}."
            )
            backend_port = 18000
            frontend_port = isolated_fe_port
            if run_backend and backend_dir is not None:
                backend_cmd = resolve_backend_cmd(backend_dir, backend_port, explicit_backend_cmd)
            frontend_cmd = resolve_frontend_cmd(frontend_dir, frontend_port, env_str("FRONTEND_CMD", ""))
            conflicts = []

    if conflicts:
        print("❌ Error: loopback port conflict detected before launching servers:", file=sys.stderr)
        for line in conflicts:
            print(line, file=sys.stderr)
        return 1

    out_dir.mkdir(parents=True, exist_ok=True)
    backend_log = (
        Path(env_str("BACKEND_LOG", "/tmp/vibe_e2e_backend.log")) if run_backend else None
    )
    frontend_log = Path(env_str("FRONTEND_LOG", "/tmp/vibe_e2e_frontend.log"))

    backend_proc: subprocess.Popen[bytes] | None = None
    frontend_proc: subprocess.Popen[bytes] | None = None
    backend_log_fh: IO[bytes] | None = None
    frontend_log_fh: IO[bytes] | None = None
    shared_server_env = {
        "BACKEND_PORT": str(backend_port),
        "FRONTEND_PORT": str(frontend_port),
        "BACKEND_URL": f"http://127.0.0.1:{backend_port}",
        "FRONTEND_URL": f"http://127.0.0.1:{frontend_port}",
    }

    try:
        if run_backend and backend_dir is not None and backend_log is not None:
            backend_proc, backend_log_fh = start_process_group(
                "backend",
                backend_cmd,
                backend_dir,
                {**shared_server_env, "PORT": str(backend_port)},
                backend_log,
            )
        frontend_proc, frontend_log_fh = start_process_group(
            "frontend",
            frontend_cmd,
            frontend_dir,
            {**shared_server_env, "PORT": str(frontend_port)},
            frontend_log,
        )

        wait_for_servers(
            backend_proc=backend_proc,
            backend_port=backend_port,
            backend_log=backend_log,
            frontend_proc=frontend_proc,
            frontend_port=frontend_port,
            frontend_log=frontend_log,
            health_path=health_path,
            timeout_secs=boot_timeout,
        )

        e2e_cmd = (args.e2e_cmd or env_str("E2E_CMD", "")).strip()
        if e2e_cmd:
            e2e_env = {
                "BACKEND_PORT": str(backend_port),
                "FRONTEND_PORT": str(frontend_port),
                "BACKEND_URL": f"http://127.0.0.1:{backend_port}",
                "FRONTEND_URL": f"http://127.0.0.1:{frontend_port}",
                "HEALTH_PATH": health_path,
                "OUT_DIR": str(out_dir),
            }
            return run_shell_step("e2e-cmd", e2e_cmd, extra_env=e2e_env)

        screenshots, console_errors, http_5xx, video_path = run_browser_checks(
            frontend_port=frontend_port,
            out_dir=out_dir,
            shot_prefix=shot_prefix,
            record_video=record_video,
            query_selector=query_selector,
            submit_selector=submit_selector,
            sample_query=sample_query,
            result_selector=result_selector,
        )

        print("\n📊 === Local E2E Verification Summary ===")
        print(f"📸 Screenshots:    {len(screenshots)}")
        for shot in screenshots:
            print(f"  - {shot}")
        if video_path is not None:
            print(f"🎬 Video:          {video_path}")
        print(f"💬 Console errors: {len(console_errors)}")
        for err in console_errors:
            print(f"  - {err}")
        print(f"🌐 HTTP 5xx:       {len(http_5xx)}")
        for resp_err in http_5xx:
            print(f"  - {resp_err}")

        if console_errors or http_5xx:
            print("\n❌ FAIL: strict zero-error gate violated.", file=sys.stderr)
            return 1

        print("\n✅ PASS: 0 browser console errors and 0 HTTP 5xx responses.")
        return 0

    except Exception as exc:
        print(f"❌ Error: {exc}", file=sys.stderr)
        return 1
    finally:
        terminate_process_group("frontend", frontend_proc)
        terminate_process_group("backend", backend_proc)
        for fh in (frontend_log_fh, backend_log_fh):
            if fh is not None:
                try:
                    fh.close()
                except OSError:
                    pass


if __name__ == "__main__":
    sys.exit(main())
