#!/usr/bin/env python3
"""Persistent live preview manager for Vibe Games Test-While-Building workflows.

Keeps the latest verified slice on `main` running smoothly on stable preview ports
(default frontend 5173, backend 8000) so the human competitor can click through and
test the live app uninterrupted while background agents implement the next vertical
slice. When `frontend/dist/index.html` exists, serves an isolated snapshot directory
(`frontend/.vibe-preview-dist`) via `vite preview` so mid-slice edits or builds in
`frontend/src` and `frontend/dist` never disrupt `:5173`.

Commands:
  start   Start (or restart) persistent detached preview servers and wait for readiness
  reload  Refresh snapshot dist and atomically restart preview servers after a slice lands
  status  Inspect running preview PIDs, ports, and GET /api/health status
  stop    Cleanly stop preview server process groups (with /proc + lsof port-owner fallback)
"""

from __future__ import annotations

import argparse
import hashlib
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
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def state_files_for_project(project_dir: Path) -> tuple[Path, Path]:
    """Return (workspace_state_file, tmp_state_file) so state survives sandbox /tmp boundaries."""
    resolved = project_dir.resolve()
    digest = hashlib.sha256(str(resolved).encode("utf-8")).hexdigest()[:12]
    return resolved / ".vibe-preview.json", Path("/tmp") / f"vibe_live_preview_{digest}.json"


def probe_port(port: int | None) -> bool:
    if not isinstance(port, int) or port <= 0:
        return False
    for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        sock: socket.socket | None = None
        try:
            sock = socket.socket(family, socket.SOCK_STREAM)
            sock.settimeout(0.35)
            if sock.connect_ex((host, port)) == 0:
                return True
        except OSError:
            pass
        finally:
            if sock is not None:
                try:
                    sock.close()
                except OSError:
                    pass
    return False


def is_pid_alive(pid: int | None) -> bool:
    if not isinstance(pid, int) or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False
    except PermissionError:
        return True


def kill_process_group(pid: int | None, timeout_secs: float = 4.0) -> bool:
    if not isinstance(pid, int) or pid <= 0:
        return False
    if not is_pid_alive(pid):
        return False
    signaled = False
    try:
        pgid = os.getpgid(pid)
        os.killpg(pgid, signal.SIGTERM)
        signaled = True
    except (ProcessLookupError, PermissionError, OSError):
        try:
            os.kill(pid, signal.SIGTERM)
            signaled = True
        except OSError:
            return False

    if not signaled:
        return False

    deadline = time.monotonic() + timeout_secs
    while time.monotonic() < deadline:
        if not is_pid_alive(pid):
            return True
        time.sleep(0.15)

    try:
        pgid = os.getpgid(pid)
        os.killpg(pgid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass
    time.sleep(0.1)
    return not is_pid_alive(pid)


def _pid_belongs_to_project(pid: int, project_dir: Path) -> bool:
    """Verify a PID's cwd or cmdline references project_dir so unrelated services are never killed."""
    proj_str = str(project_dir.resolve())
    proc_root = Path(f"/proc/{pid}")
    if proc_root.is_dir():
        try:
            cwd = os.readlink(proc_root / "cwd")
            if cwd == proj_str or cwd.startswith(proj_str + os.sep):
                return True
        except OSError:
            pass
        try:
            cmdline = (proc_root / "cmdline").read_bytes().replace(b"\x00", b" ").decode("utf-8", errors="replace")
            if proj_str in cmdline or ".vibe-preview-dist" in cmdline:
                return True
        except OSError:
            pass
        try:
            environ = (proc_root / "environ").read_bytes().decode("utf-8", errors="replace")
            if f"PWD={proj_str}" in environ or f"VIBE_PROJECT_DIR={proj_str}" in environ:
                return True
        except OSError:
            pass
        return False

    # macOS / BSD fallback using lsof cwd and ps command line
    if shutil.which("lsof"):
        try:
            proc = subprocess.run(
                ["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
            )
            for line in (proc.stdout or "").splitlines():
                if line.startswith("n"):
                    cwd = line[1:].strip()
                    if cwd == proj_str or cwd.startswith(proj_str + os.sep):
                        return True
        except Exception:
            pass
    if shutil.which("ps"):
        try:
            proc = subprocess.run(
                ["ps", "-p", str(pid), "-o", "command="],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
            )
            cmdline = (proc.stdout or "").strip()
            if proj_str in cmdline or ".vibe-preview-dist" in cmdline:
                return True
        except Exception:
            pass
    return False


def _find_linux_listening_pids(port: int) -> set[int]:
    """Map listening TCP socket inodes on `port` via /proc/net/tcp{,6} to owning PIDs."""
    inodes: set[str] = set()
    hex_port = f"{port:04X}"
    for net_file in (Path("/proc/net/tcp"), Path("/proc/net/tcp6")):
        if not net_file.is_file():
            continue
        try:
            for line in net_file.read_text(encoding="utf-8", errors="replace").splitlines()[1:]:
                parts = line.split()
                if len(parts) < 10:
                    continue
                local_addr, state, inode = parts[1], parts[3], parts[9]
                # 0A == TCP_LISTEN
                if state == "0A" and local_addr.upper().endswith(f":{hex_port}") and inode != "0":
                    inodes.add(inode)
        except OSError:
            continue

    if not inodes:
        return set()

    targets = {f"socket:[{ino}]" for ino in inodes}
    pids: set[int] = set()
    proc_dir = Path("/proc")
    if not proc_dir.is_dir():
        return pids

    for entry in proc_dir.iterdir():
        if not entry.name.isdigit():
            continue
        fd_dir = entry / "fd"
        try:
            for fd in fd_dir.iterdir():
                try:
                    if os.readlink(fd) in targets:
                        pids.add(int(entry.name))
                        break
                except OSError:
                    continue
        except OSError:
            continue
    return pids


def _find_lsof_listening_pids(port: int) -> set[int]:
    """Fallback port->PID lookup for macOS or systems without /proc/net/tcp."""
    if not shutil.which("lsof"):
        return set()
    try:
        proc = subprocess.run(
            ["lsof", "-nP", f"-iTCP:{port}", "-sTCP:LISTEN", "-t"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        return {int(ln.strip()) for ln in (proc.stdout or "").splitlines() if ln.strip().isdigit()}
    except Exception:
        return set()


def kill_port_owners_for_project(port: int | None, project_dir: Path) -> bool:
    """Fallback cleanup when PID state missed (e.g. cross-process reload), strictly scoped to project_dir."""
    if not isinstance(port, int) or port <= 0 or not probe_port(port):
        return False
    candidate_pids = _find_linux_listening_pids(port) | _find_lsof_listening_pids(port)
    killed_any = False
    for pid in sorted(candidate_pids):
        if pid == os.getpid():
            continue
        if not _pid_belongs_to_project(pid, project_dir):
            continue
        if kill_process_group(pid, timeout_secs=3.0):
            killed_any = True
    time.sleep(0.15)
    return killed_any and not probe_port(port)


def read_state(state_paths: tuple[Path, Path]) -> dict[str, Any]:
    for path in state_paths:
        if not path.is_file():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data:
                return data
        except (OSError, json.JSONDecodeError):
            continue
    return {}


def write_state(state_paths: tuple[Path, Path], data: dict[str, Any]) -> None:
    payload = json.dumps(data, indent=2) + "\n"
    for path in state_paths:
        try:
            tmp = path.with_suffix(f".{os.getpid()}.tmp")
            tmp.write_text(payload, encoding="utf-8")
            tmp.replace(path)
        except OSError:
            continue


def unlink_state(state_paths: tuple[Path, Path]) -> None:
    for path in state_paths:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass


def detect_python_asgi_target(backend_dir: Path) -> str:
    for rel_path, target in (
        ("main.py", "main:app"),
        ("app/fast_api_app.py", "app.fast_api_app:app"),
        ("app/main.py", "app.main:app"),
        ("src/main.py", "src.main:app"),
        ("server.py", "server:app"),
        ("app.py", "app:app"),
    ):
        if (backend_dir / rel_path).is_file():
            return target
    return "main:app"


def resolve_backend(project_dir: Path, port: int, explicit_cmd: str) -> tuple[Path | None, str]:
    backend_dir = project_dir / "backend"
    if explicit_cmd:
        return (backend_dir if backend_dir.is_dir() else project_dir), explicit_cmd

    if not backend_dir.is_dir():
        return None, ""

    has_py = (
        any(
            (backend_dir / name).is_file()
            for name in ("pyproject.toml", "uv.lock", "requirements.txt", "main.py", "server.py", "app.py")
        )
        or (backend_dir / "app" / "main.py").is_file()
        or (backend_dir / "app" / "fast_api_app.py").is_file()
    )

    if has_py:
        asgi = detect_python_asgi_target(backend_dir)
        venv_uvicorn = backend_dir / ".venv" / "bin" / "uvicorn"
        if venv_uvicorn.is_file():
            return backend_dir, f"{venv_uvicorn} {asgi} --host 127.0.0.1 --port {port}"
        if shutil.which("uv") and ((backend_dir / "pyproject.toml").is_file() or (backend_dir / "uv.lock").is_file()):
            return backend_dir, f"uv run uvicorn {asgi} --host 127.0.0.1 --port {port}"
        if shutil.which("uvicorn"):
            return backend_dir, f"uvicorn {asgi} --host 127.0.0.1 --port {port}"
        return backend_dir, f"python3 -m uvicorn {asgi} --host 127.0.0.1 --port {port}"

    if (backend_dir / "package.json").is_file():
        return backend_dir, "npm run dev"

    return None, ""


def prepare_frontend_snapshot(frontend_dir: Path) -> Path | None:
    """Copy verified frontend/dist into frontend/.vibe-preview-dist for HMR-proof static serving."""
    dist_dir = frontend_dir / "dist"
    if not (dist_dir / "index.html").is_file():
        return None
    snap_dir = frontend_dir / ".vibe-preview-dist"
    tmp_snap = frontend_dir / f".vibe-preview-dist.{os.getpid()}.tmp"
    try:
        shutil.rmtree(tmp_snap, ignore_errors=True)
        shutil.copytree(dist_dir, tmp_snap)
        shutil.rmtree(snap_dir, ignore_errors=True)
        tmp_snap.replace(snap_dir)
        return snap_dir
    except OSError:
        shutil.rmtree(tmp_snap, ignore_errors=True)
        return dist_dir if (dist_dir / "index.html").is_file() else None


def detect_is_nextjs(app_dir: Path) -> bool:
    """Return True if app_dir is a Next.js App/Pages Router project."""
    pkg_json = app_dir / "package.json"
    if pkg_json.is_file():
        try:
            data = json.loads(pkg_json.read_text(encoding="utf-8"))
            deps = {**(data.get("dependencies") or {}), **(data.get("devDependencies") or {})}
            if "next" in deps:
                return True
        except (OSError, json.JSONDecodeError):
            pass
    return any(
        (app_dir / name).is_file()
        for name in ("next.config.ts", "next.config.mjs", "next.config.js")
    )


def default_frontend_port_for_project(project_dir: Path) -> int:
    """Return 3000 for Next.js projects and 5173 for Vite projects."""
    frontend_dir = project_dir / "frontend"
    if not frontend_dir.is_dir() and (project_dir / "package.json").is_file():
        frontend_dir = project_dir
    if frontend_dir.is_dir() and detect_is_nextjs(frontend_dir):
        return 3000
    return 5173


def resolve_frontend(project_dir: Path, port: int, explicit_cmd: str) -> tuple[Path | None, str, str]:
    frontend_dir = project_dir / "frontend"
    if not frontend_dir.is_dir() and (project_dir / "package.json").is_file():
        frontend_dir = project_dir
    if not frontend_dir.is_dir() or not (frontend_dir / "package.json").is_file():
        return None, "", "none"
    if explicit_cmd:
        return frontend_dir, explicit_cmd, "custom"

    if detect_is_nextjs(frontend_dir):
        next_bin = frontend_dir / "node_modules" / ".bin" / "next"
        has_build = (frontend_dir / ".next" / "BUILD_ID").is_file()
        if has_build:
            if next_bin.is_file():
                return frontend_dir, f"{next_bin} start -H 127.0.0.1 -p {port}", "next_start"
            return frontend_dir, f"npm run start -- -H 127.0.0.1 -p {port}", "next_start"
        if next_bin.is_file():
            return frontend_dir, f"{next_bin} dev -H 127.0.0.1 -p {port}", "next_dev"
        return frontend_dir, f"npm run dev -- -H 127.0.0.1 -p {port}", "next_dev"

    snap_dir = prepare_frontend_snapshot(frontend_dir)
    vite_bin = frontend_dir / "node_modules" / ".bin" / "vite"
    if snap_dir is not None and vite_bin.is_file():
        rel_out = snap_dir.name if snap_dir.parent == frontend_dir else str(snap_dir)
        return (
            frontend_dir,
            f"{vite_bin} preview --outDir {rel_out} --host 127.0.0.1 --port {port} --strictPort",
            "static_preview",
        )
    if vite_bin.is_file():
        return frontend_dir, f"{vite_bin} --host 127.0.0.1 --port {port} --strictPort", "dev_hmr"
    return frontend_dir, f"npm run dev -- --host 127.0.0.1 --port {port} --strictPort", "dev_hmr"


def fetch_health(port: int, health_path: str) -> tuple[bool, dict[str, Any] | None, str]:
    normalized = health_path if health_path.startswith("/") else f"/{health_path}"
    url = f"http://127.0.0.1:{port}{normalized}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if 200 <= resp.status < 300:
                try:
                    parsed = json.loads(raw) if raw else {}
                except json.JSONDecodeError:
                    parsed = {"raw": raw[:200]}
                return True, parsed if isinstance(parsed, dict) else {"value": parsed}, f"HTTP {resp.status}"
            return False, None, f"HTTP {resp.status}"
    except urllib.error.HTTPError as exc:
        return False, None, f"HTTP {exc.code}"
    except OSError as exc:
        return False, None, str(exc)


def update_stage_preview_metadata(
    project_dir: Path,
    preview_status: str,
    frontend_url: str | None,
    backend_url: str | None,
) -> None:
    """Persist preview status into .vibe-stage.json if the file already exists (non-intrusive)."""
    stage_file = project_dir / ".vibe-stage.json"
    if not stage_file.is_file():
        return
    try:
        data = json.loads(stage_file.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return
        comp = data.get("competition")
        if not isinstance(comp, dict):
            comp = {}
            data["competition"] = comp
        comp["previewStatus"] = preview_status
        if frontend_url:
            comp["previewUrl"] = frontend_url
        if backend_url:
            comp["backendUrl"] = backend_url
        comp["previewUpdatedAt"] = datetime.now(timezone.utc).isoformat()
        tmp = stage_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        tmp.replace(stage_file)
    except (OSError, json.JSONDecodeError):
        pass


def read_log_tail(log_path: Path, lines: int = 30) -> str:
    if not log_path.is_file():
        return ""
    try:
        return "\n".join(log_path.read_text(encoding="utf-8", errors="replace").splitlines()[-lines:])
    except OSError:
        return ""


def start_detached(cmd: str, cwd: Path, extra_env: dict[str, str], log_path: Path) -> int:
    env = os.environ.copy()
    env.update(extra_env)
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("wb") as log_fh:
        proc = subprocess.Popen(
            cmd,
            shell=True,
            cwd=str(cwd),
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=log_fh,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            close_fds=True,
        )
    return proc.pid


def cmd_stop(
    project_dir: Path,
    state_paths: tuple[Path, Path],
    default_backend_port: int = 8000,
    default_frontend_port: int = 5173,
) -> dict[str, Any]:
    prev = read_state(state_paths)
    b_port = prev.get("backend_port") or default_backend_port
    f_port = prev.get("frontend_port") or default_frontend_port

    stopped: list[str] = []
    if kill_process_group(prev.get("frontend_pid")):
        stopped.append("frontend")
    elif kill_port_owners_for_project(f_port, project_dir):
        stopped.append("frontend(port)")

    if kill_process_group(prev.get("backend_pid")):
        stopped.append("backend")
    elif kill_port_owners_for_project(b_port, project_dir):
        stopped.append("backend(port)")

    # Second-chance port sweep if child processes survived the shell wrapper
    if probe_port(f_port) and kill_port_owners_for_project(f_port, project_dir):
        if "frontend" not in stopped and "frontend(port)" not in stopped:
            stopped.append("frontend(port)")
    if probe_port(b_port) and kill_port_owners_for_project(b_port, project_dir):
        if "backend" not in stopped and "backend(port)" not in stopped:
            stopped.append("backend(port)")

    still_bound: list[int] = []
    if probe_port(b_port):
        still_bound.append(int(b_port))
    if probe_port(f_port):
        still_bound.append(int(f_port))

    # CRITICAL: Never unlink PID state files if ports are still bound (e.g. sandboxed PID namespace)!
    if not still_bound:
        unlink_state(state_paths)
        update_stage_preview_metadata(project_dir, "stopped", None, None)
        return {
            "status": "stopped",
            "stopped": stopped,
            "project_dir": str(project_dir),
        }

    return {
        "status": "partial",
        "stopped": stopped,
        "still_bound_ports": still_bound,
        "warning": (
            f"Ports {still_bound} remain bound (likely started outside current sandbox PID namespace); "
            "preserved .vibe-preview.json state."
        ),
        "project_dir": str(project_dir),
    }


def cmd_start(
    project_dir: Path,
    state_paths: tuple[Path, Path],
    backend_port: int,
    frontend_port: int,
    health_path: str,
    timeout_secs: int,
    backend_cmd_override: str,
    frontend_cmd_override: str,
) -> tuple[int, dict[str, Any]]:
    # Stop any prior preview owned by this project first
    cmd_stop(project_dir, state_paths, backend_port, frontend_port)

    backend_dir, backend_cmd = resolve_backend(project_dir, backend_port, backend_cmd_override)
    frontend_dir, frontend_cmd, frontend_mode = resolve_frontend(project_dir, frontend_port, frontend_cmd_override)

    if backend_dir is None and frontend_dir is None:
        return 1, {
            "status": "error",
            "error": f"Neither backend/ nor frontend/ found under {project_dir}",
        }

    conflicts: list[str] = []
    if backend_dir is not None and probe_port(backend_port):
        conflicts.append(f"backend port {backend_port} already in use")
    if frontend_dir is not None and probe_port(frontend_port):
        conflicts.append(f"frontend port {frontend_port} already in use")
    if conflicts:
        return 1, {
            "status": "error",
            "error": "Port conflict: " + "; ".join(conflicts),
        }

    backend_log = Path("/tmp/vibe_preview_backend.log")
    frontend_log = Path("/tmp/vibe_preview_frontend.log")

    backend_pid: int | None = None
    frontend_pid: int | None = None
    shared_env = {
        "VIBE_PROJECT_DIR": str(project_dir.resolve()),
        "BACKEND_PORT": str(backend_port),
        "FRONTEND_PORT": str(frontend_port),
        "BACKEND_URL": f"http://127.0.0.1:{backend_port}",
    }

    if backend_dir is not None:
        backend_pid = start_detached(
            backend_cmd,
            backend_dir,
            {**shared_env, "PORT": str(backend_port)},
            backend_log,
        )
    if frontend_dir is not None:
        frontend_pid = start_detached(
            frontend_cmd,
            frontend_dir,
            {**shared_env, "PORT": str(frontend_port)},
            frontend_log,
        )

    deadline = time.monotonic() + timeout_secs
    backend_ready = backend_dir is None
    frontend_ready = frontend_dir is None
    health_payload: dict[str, Any] | None = None
    last_health_msg = "n/a"

    while time.monotonic() < deadline:
        if backend_pid is not None and not is_pid_alive(backend_pid):
            kill_process_group(frontend_pid)
            return 1, {
                "status": "error",
                "error": "Backend preview process exited prematurely",
                "backend_log_tail": read_log_tail(backend_log),
            }
        if frontend_pid is not None and not is_pid_alive(frontend_pid):
            kill_process_group(backend_pid)
            return 1, {
                "status": "error",
                "error": "Frontend preview process exited prematurely",
                "frontend_log_tail": read_log_tail(frontend_log),
            }

        if not backend_ready and probe_port(backend_port):
            ok, payload, msg = fetch_health(backend_port, health_path)
            last_health_msg = msg
            if ok:
                backend_ready = True
                health_payload = payload

        if not frontend_ready and probe_port(frontend_port):
            if backend_dir is None and health_path:
                ok_h, payload_h, _ = fetch_health(frontend_port, health_path)
                if ok_h:
                    health_payload = payload_h
                    frontend_ready = True
                else:
                    ok_root, _, _ = fetch_health(frontend_port, "/")
                    if ok_root:
                        frontend_ready = True
            else:
                frontend_ready = True

        if backend_ready and frontend_ready:
            break
        time.sleep(0.35)

    if not (backend_ready and frontend_ready):
        kill_process_group(frontend_pid)
        kill_process_group(backend_pid)
        return 1, {
            "status": "error",
            "error": (
                f"Timed out after {timeout_secs}s waiting for live preview "
                f"(backend={backend_ready}:{last_health_msg}, frontend={frontend_ready})"
            ),
            "backend_log_tail": read_log_tail(backend_log) if backend_dir else "",
            "frontend_log_tail": read_log_tail(frontend_log) if frontend_dir else "",
        }

    frontend_url = f"http://127.0.0.1:{frontend_port}" if frontend_dir is not None else None
    backend_url = f"http://127.0.0.1:{backend_port}" if backend_dir is not None else None

    state = {
        "status": "running",
        "project_dir": str(project_dir),
        "started_at": datetime.now(timezone.utc).isoformat(),
        "frontend_mode": frontend_mode,
        "backend_pid": backend_pid,
        "frontend_pid": frontend_pid,
        "backend_port": backend_port if backend_dir is not None else None,
        "frontend_port": frontend_port if frontend_dir is not None else None,
        "backend_url": backend_url,
        "frontend_url": frontend_url,
        "health_path": health_path,
        "health": health_payload,
        "backend_log": str(backend_log) if backend_dir is not None else None,
        "frontend_log": str(frontend_log) if frontend_dir is not None else None,
    }
    write_state(state_paths, state)
    update_stage_preview_metadata(project_dir, "running", frontend_url, backend_url)
    return 0, state


def cmd_status(project_dir: Path, state_paths: tuple[Path, Path], health_path: str) -> tuple[int, dict[str, Any]]:
    state = read_state(state_paths)
    if not state:
        return 0, {
            "status": "stopped",
            "project_dir": str(project_dir),
            "frontend_url": None,
            "backend_url": None,
        }

    b_pid = state.get("backend_pid")
    f_pid = state.get("frontend_pid")
    b_port = state.get("backend_port")
    f_port = state.get("frontend_port")
    b_alive = b_pid is None or is_pid_alive(b_pid) or probe_port(b_port)
    f_alive = f_pid is None or is_pid_alive(f_pid) or probe_port(f_port)

    health_ok = True
    health_payload = None
    if b_port:
        health_ok, health_payload, _ = fetch_health(int(b_port), health_path)
    elif f_port and health_path:
        ok_fh, payload_fh, _ = fetch_health(int(f_port), health_path)
        if ok_fh:
            health_payload = payload_fh

    running = bool(b_alive and f_alive and health_ok)
    report = {
        **state,
        "status": "running" if running else "degraded",
        "backend_alive": bool(b_alive),
        "frontend_alive": bool(f_alive),
        "health": health_payload,
    }
    return (0 if running else 1), report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Manage persistent live preview servers for Vibe Games Test-While-Building."
    )
    parser.add_argument(
        "action",
        choices=["start", "reload", "status", "stop"],
        help="Preview lifecycle action.",
    )
    parser.add_argument("--project-dir", default=".", help="Target app workspace directory (default: cwd).")
    parser.add_argument("--backend-port", type=int, default=int(os.environ.get("PREVIEW_BACKEND_PORT", "8000")))
    parser.add_argument(
        "--frontend-port",
        type=int,
        default=int(os.environ["PREVIEW_FRONTEND_PORT"]) if os.environ.get("PREVIEW_FRONTEND_PORT") else None,
        help="Frontend/app preview port (default: 3000 for Next.js, 5173 for Vite).",
    )
    parser.add_argument("--health-path", default=os.environ.get("HEALTH_PATH", "/api/health"))
    parser.add_argument("--timeout", type=int, default=45, help="Startup readiness timeout in seconds.")
    parser.add_argument("--backend-cmd", default=os.environ.get("BACKEND_CMD", ""))
    parser.add_argument("--frontend-cmd", default=os.environ.get("FRONTEND_CMD", ""))
    parser.add_argument("--json", action="store_true", help="Emit JSON output.")
    args = parser.parse_args(argv)

    project_dir = Path(args.project_dir).expanduser().resolve()
    frontend_port = (
        args.frontend_port
        if args.frontend_port is not None
        else default_frontend_port_for_project(project_dir)
    )
    state_paths = state_files_for_project(project_dir)

    if args.action == "stop":
        res = cmd_stop(project_dir, state_paths, args.backend_port, frontend_port)
        code = 0 if res.get("status") == "stopped" else 1
    elif args.action == "status":
        code, res = cmd_status(project_dir, state_paths, args.health_path)
    else:
        code, res = cmd_start(
            project_dir=project_dir,
            state_paths=state_paths,
            backend_port=args.backend_port,
            frontend_port=frontend_port,
            health_path=args.health_path,
            timeout_secs=args.timeout,
            backend_cmd_override=args.backend_cmd,
            frontend_cmd_override=args.frontend_cmd,
        )

    if args.json:
        print(json.dumps(res, indent=2))
    else:
        status = res.get("status", "unknown")
        if code == 0 and status == "running":
            print(
                f"[Live Preview] RUNNING ({res.get('frontend_mode', 'dev')}) "
                f"| frontend={res.get('frontend_url')} | backend={res.get('backend_url')}"
            )
            if isinstance(res.get("health"), dict):
                h = res["health"]
                print(
                    f"  Health: live_ready={h.get('live_ready')} "
                    f"provider={h.get('provider')} model={h.get('model_id', h.get('model', 'env'))}"
                )
        elif status == "stopped":
            print(f"[Live Preview] STOPPED (stopped={res.get('stopped', [])})")
        else:
            print(f"[Live Preview] {status.upper()}: {res.get('error', res.get('warning', json.dumps(res)))}", file=sys.stderr)
            if res.get("backend_log_tail"):
                print("--- backend log tail ---\n" + res["backend_log_tail"], file=sys.stderr)
            if res.get("frontend_log_tail"):
                print("--- frontend log tail ---\n" + res["frontend_log_tail"], file=sys.stderr)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
