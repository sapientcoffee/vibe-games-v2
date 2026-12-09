#!/usr/bin/env python3
"""Persistent 3-service live preview manager for Vibe Games Test-While-Building.

Keeps verified services running smoothly on stable preview ports:
  - backend/         -> :8000 (FastAPI shared state & dynamic OpenAPI hub)
  - alberta-direct/  -> :8081 (ADK 2.x interactive `adk web` + API server)
  - frontend/        -> :3000 (Citizen Portal in polyglot/Next.js mode, :5173 for legacy Vite)

Supports `--service {all,backend,adk,frontend}` with file-locked `.vibe-preview.json`
state merging so each Wave 1 parallel slice can boot or reload its own server
immediately without interrupting sibling services (e.g., reloading `:3000` never
drops `:8000` in-memory CITIZEN_STATE or `:8081` ADK trace sessions).

When `frontend/dist/index.html` exists, serves an isolated snapshot directory
(`frontend/.vibe-preview-dist`) via `vite preview` so mid-slice edits or rebuilds
in `frontend/src` and `frontend/dist` never disrupt `:3000`.

Commands:
  start   Start (or restart) persistent detached preview servers and wait for readiness
  reload  Refresh snapshot dist and atomically restart target service(s)
  status  Inspect running preview PIDs, ports, and health endpoints
  stop    Cleanly stop target preview server process groups
"""

from __future__ import annotations

import argparse
from contextlib import contextmanager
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
from typing import Any, Iterator

try:
    import fcntl
except ImportError:  # pragma: no cover - Windows fallback
    fcntl = None  # type: ignore[assignment]


VALID_SERVICES = ("all", "backend", "adk", "frontend")


def state_files_for_project(project_dir: Path) -> tuple[Path, Path]:
    """Return (workspace_state_file, tmp_state_file) so state survives sandbox /tmp boundaries."""
    resolved = project_dir.resolve()
    digest = hashlib.sha256(str(resolved).encode("utf-8")).hexdigest()[:12]
    return resolved / ".vibe-preview.json", Path("/tmp") / f"vibe_live_preview_{digest}.json"


def lock_file_for_project(project_dir: Path) -> Path:
    resolved = project_dir.resolve()
    digest = hashlib.sha256(str(resolved).encode("utf-8")).hexdigest()[:12]
    return Path("/tmp") / f"vibe_live_preview_{digest}.lock"


@contextmanager
def project_state_lock(project_dir: Path) -> Iterator[None]:
    """Serialize concurrent per-service start/reload state updates across parallel Wave 1 slices."""
    lock_path = lock_file_for_project(project_dir)
    fh = None
    try:
        lock_path.parent.mkdir(parents=True, exist_ok=True)
        fh = lock_path.open("a+", encoding="utf-8")
        if fcntl is not None:
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
        yield
    finally:
        if fh is not None:
            try:
                if fcntl is not None:
                    fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
            except OSError:
                pass
            try:
                fh.close()
            except OSError:
                pass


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


def _py_kit_bin(tool_name: str) -> Path | None:
    cache_root = Path(os.environ.get("VIBE_CACHE_DIR") or (Path.home() / ".cache" / "vibe-games-v2")).expanduser()
    candidate = cache_root / "py-kit" / ".venv" / "bin" / tool_name
    return candidate if candidate.is_file() else None


def detect_python_asgi_target(backend_dir: Path) -> str:
    for rel_path, target in (
        ("server.py", "server:app"),
        ("main.py", "main:app"),
        ("app/fast_api_app.py", "app.fast_api_app:app"),
        ("app/main.py", "app.main:app"),
        ("src/main.py", "src.main:app"),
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
        py_kit_uvicorn = _py_kit_bin("uvicorn")
        if py_kit_uvicorn is not None:
            return backend_dir, f"{py_kit_uvicorn} {asgi} --host 127.0.0.1 --port {port}"
        if shutil.which("uvicorn"):
            return backend_dir, f"uvicorn {asgi} --host 127.0.0.1 --port {port}"
        return backend_dir, f"python3 -m uvicorn {asgi} --host 127.0.0.1 --port {port}"

    if (backend_dir / "package.json").is_file():
        return backend_dir, "npm run dev"

    return None, ""


def resolve_adk(
    project_dir: Path,
    port: int,
    explicit_cmd: str,
    explicit_dir: str = "",
) -> tuple[Path | None, str, str]:
    """Resolve the ADK 2.x agent server (default: alberta-direct/ on :8081).

    Prefers interactive `adk web --host 127.0.0.1 --port <port> .` so developers get
    BOTH ADK API routes and the visual ADK Web Trace UI in their browser while testing,
    falling back cleanly to `app.fast_api_app:app` or `adk api_server`.
    """
    adk_dir = Path(explicit_dir).expanduser().resolve() if explicit_dir else (project_dir / "alberta-direct")
    if explicit_cmd:
        return (adk_dir if adk_dir.is_dir() else project_dir), explicit_cmd, "custom"

    if not adk_dir.is_dir():
        return None, "", "none"

    has_agent_pkg = (
        (adk_dir / "app" / "agent.py").is_file()
        or (adk_dir / "agent.py").is_file()
        or (adk_dir / "agents").is_dir()
    )
    has_fast_api = (adk_dir / "app" / "fast_api_app.py").is_file()
    if not has_agent_pkg and not has_fast_api:
        return None, "", "none"

    agents_arg = "agents" if (adk_dir / "agents").is_dir() else "."

    # Prefer `adk web` so both API routes and visual trace debugger work on :8081
    venv_adk = adk_dir / ".venv" / "bin" / "adk"
    if venv_adk.is_file() and has_agent_pkg:
        return adk_dir, f"{venv_adk} web --host 127.0.0.1 --port {port} {agents_arg}", "adk_web"
    if shutil.which("uv") and ((adk_dir / "pyproject.toml").is_file() or (adk_dir / "uv.lock").is_file()) and has_agent_pkg:
        return adk_dir, f"uv run adk web --host 127.0.0.1 --port {port} {agents_arg}", "adk_web"
    py_kit_adk = _py_kit_bin("adk")
    if py_kit_adk is not None and has_agent_pkg:
        return adk_dir, f"{py_kit_adk} web --host 127.0.0.1 --port {port} {agents_arg}", "adk_web"
    if shutil.which("adk") and has_agent_pkg:
        return adk_dir, f"adk web --host 127.0.0.1 --port {port} {agents_arg}", "adk_web"

    if has_fast_api:
        venv_uvicorn = adk_dir / ".venv" / "bin" / "uvicorn"
        if venv_uvicorn.is_file():
            return adk_dir, f"{venv_uvicorn} app.fast_api_app:app --host 127.0.0.1 --port {port}", "adk_fastapi"
        if shutil.which("uv") and (adk_dir / "pyproject.toml").is_file():
            return adk_dir, f"uv run uvicorn app.fast_api_app:app --host 127.0.0.1 --port {port}", "adk_fastapi"
        py_kit_uvicorn = _py_kit_bin("uvicorn")
        if py_kit_uvicorn is not None:
            return adk_dir, f"{py_kit_uvicorn} app.fast_api_app:app --host 127.0.0.1 --port {port}", "adk_fastapi"
        return adk_dir, f"python3 -m uvicorn app.fast_api_app:app --host 127.0.0.1 --port {port}", "adk_fastapi"

    return None, "", "none"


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
    """Return 3000 for Next.js and polyglot ADK+MCP projects, and 5173 for legacy standalone Vite."""
    if (project_dir / "alberta-direct").is_dir() or (project_dir / "alberta-gov-plugin").is_dir():
        return 3000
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
    if not frontend_dir.is_dir():
        return None, "", "none"
    if explicit_cmd:
        return frontend_dir, explicit_cmd, "custom"

    if not (frontend_dir / "package.json").is_file():
        # Lightweight static HTML frontend fallback (e.g., frontend/index.html)
        if (frontend_dir / "index.html").is_file():
            return frontend_dir, f"{sys.executable} -m http.server {port} --bind 127.0.0.1", "static_http"
        return None, "", "none"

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
    if snap_dir is not None:
        return (
            snap_dir,
            f"{sys.executable} -m http.server {port} --bind 127.0.0.1",
            "static_http",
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


def fetch_adk_readiness(port: int, adk_health_path: str) -> tuple[bool, dict[str, Any] | None, str]:
    """Probe ADK server readiness across /list-apps, /api/health, and /."""
    candidates = []
    for p in (adk_health_path, "/list-apps", "/api/health", "/"):
        if p and p not in candidates:
            candidates.append(p)
    last_msg = "n/a"
    for path in candidates:
        ok, payload, msg = fetch_health(port, path)
        last_msg = msg
        if ok:
            return True, payload, f"{path}:{msg}"
    return False, None, last_msg


def update_stage_preview_metadata(
    project_dir: Path,
    preview_status: str,
    frontend_url: str | None,
    backend_url: str | None,
    adk_url: str | None = None,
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
        if adk_url:
            comp["adkUrl"] = adk_url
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


_DOTENV_OVERRIDE_KEYS = frozenset(
    {
        "MODEL_ID",
        "FAST_MODEL_ID",
        "THINKING_LEVEL",
        "GOOGLE_CLOUD_LOCATION",
    }
)


def parse_dotenv_file(env_path: Path) -> dict[str, str]:
    """Parse non-empty KEY=VALUE entries from a .env file."""
    parsed: dict[str, str] = {}
    if not env_path.is_file():
        return parsed
    try:
        lines = env_path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return parsed
    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key and value != "":
            parsed[key] = value
    return parsed


def build_service_env(
    project_dir: Path,
    service_dir: Path | None,
    base_env: dict[str, str] | None = None,
) -> dict[str, str]:
    """Load .env overrides so probed Gemini 3/4 model + global Vertex location win over stale regional shell defaults."""
    host_env = os.environ if base_env is None else base_env
    merged_dotenv: dict[str, str] = {}
    candidates: list[Path] = [project_dir / ".env", project_dir / ".env.local"]
    if service_dir is not None and service_dir.resolve() != project_dir.resolve():
        candidates.append(service_dir / ".env")
    for candidate in candidates:
        merged_dotenv.update(parse_dotenv_file(candidate))

    overrides: dict[str, str] = {}
    for key, value in merged_dotenv.items():
        if key in _DOTENV_OVERRIDE_KEYS or not str(host_env.get(key, "")).strip():
            overrides[key] = value

    effective_model = str(overrides.get("MODEL_ID") or host_env.get("MODEL_ID") or "").strip().lower()
    effective_loc = str(
        overrides.get("GOOGLE_CLOUD_LOCATION") or host_env.get("GOOGLE_CLOUD_LOCATION") or ""
    ).strip()
    if effective_model.startswith(("gemini-4", "gemini-3")) and effective_loc != "global":
        overrides["GOOGLE_CLOUD_LOCATION"] = "global"
    return overrides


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


def _target_services(service: str) -> set[str]:
    if service == "all":
        return {"backend", "adk", "frontend"}
    return {service}


def _stop_single_service(
    name: str,
    pid: int | None,
    port: int | None,
    project_dir: Path,
    stopped: list[str],
) -> bool:
    if kill_process_group(pid):
        stopped.append(name)
    elif kill_port_owners_for_project(port, project_dir):
        stopped.append(f"{name}(port)")

    if probe_port(port) and kill_port_owners_for_project(port, project_dir):
        if name not in stopped and f"{name}(port)" not in stopped:
            stopped.append(f"{name}(port)")

    return bool(port and probe_port(port))


def cmd_stop(
    project_dir: Path,
    state_paths: tuple[Path, Path],
    default_backend_port: int = 8000,
    default_adk_port: int = 8081,
    default_frontend_port: int = 3000,
    service: str = "all",
) -> dict[str, Any]:
    targets = _target_services(service)
    prev = read_state(state_paths)
    b_port = prev.get("backend_port") or default_backend_port
    a_port = prev.get("adk_port") or default_adk_port
    f_port = prev.get("frontend_port") or default_frontend_port

    stopped: list[str] = []
    still_bound: list[int] = []

    if "frontend" in targets:
        if _stop_single_service("frontend", prev.get("frontend_pid"), f_port, project_dir, stopped):
            still_bound.append(int(f_port))
        else:
            prev["frontend_pid"] = None
            prev["frontend_port"] = None
            prev["frontend_url"] = None

    if "adk" in targets:
        if _stop_single_service("adk", prev.get("adk_pid"), a_port, project_dir, stopped):
            still_bound.append(int(a_port))
        else:
            prev["adk_pid"] = None
            prev["adk_port"] = None
            prev["adk_url"] = None

    if "backend" in targets:
        if _stop_single_service("backend", prev.get("backend_pid"), b_port, project_dir, stopped):
            still_bound.append(int(b_port))
        else:
            prev["backend_pid"] = None
            prev["backend_port"] = None
            prev["backend_url"] = None

    if service != "all":
        if any(prev.get(k) for k in ("backend_pid", "adk_pid", "frontend_pid")):
            write_state(state_paths, prev)
            update_stage_preview_metadata(
                project_dir,
                "running",
                prev.get("frontend_url"),
                prev.get("backend_url"),
                prev.get("adk_url"),
            )
        elif not still_bound:
            unlink_state(state_paths)
            update_stage_preview_metadata(project_dir, "stopped", None, None, None)
        return {
            "status": "stopped" if not still_bound else "partial",
            "service": service,
            "stopped": stopped,
            "still_bound_ports": still_bound,
            "project_dir": str(project_dir),
        }

    # Full stop: never unlink PID state files if ports are still bound!
    if not still_bound:
        unlink_state(state_paths)
        update_stage_preview_metadata(project_dir, "stopped", None, None, None)
        return {
            "status": "stopped",
            "service": "all",
            "stopped": stopped,
            "project_dir": str(project_dir),
        }

    return {
        "status": "partial",
        "service": "all",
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
    adk_port: int,
    frontend_port: int,
    health_path: str,
    adk_health_path: str,
    timeout_secs: int,
    backend_cmd_override: str,
    adk_cmd_override: str,
    adk_dir_override: str,
    frontend_cmd_override: str,
    service: str = "all",
) -> tuple[int, dict[str, Any]]:
    targets = _target_services(service)
    # Stop ONLY the requested service(s), keeping untouched sibling servers running!
    cmd_stop(project_dir, state_paths, backend_port, adk_port, frontend_port, service=service)
    existing = read_state(state_paths) if service != "all" else {}

    backend_dir, backend_cmd = (
        resolve_backend(project_dir, backend_port, backend_cmd_override)
        if "backend" in targets
        else (None, "")
    )
    adk_dir, adk_cmd, adk_mode = (
        resolve_adk(project_dir, adk_port, adk_cmd_override, adk_dir_override)
        if "adk" in targets
        else (None, "", existing.get("adk_mode") or "none")
    )
    frontend_dir, frontend_cmd, frontend_mode = (
        resolve_frontend(project_dir, frontend_port, frontend_cmd_override)
        if "frontend" in targets
        else (None, "", existing.get("frontend_mode") or "none")
    )

    if backend_dir is None and adk_dir is None and frontend_dir is None:
        return 1, {
            "status": "error",
            "service": service,
            "error": f"No runnable target found for service='{service}' under {project_dir}",
        }

    conflicts: list[str] = []
    if backend_dir is not None and probe_port(backend_port):
        conflicts.append(f"backend port {backend_port} already in use")
    if adk_dir is not None and probe_port(adk_port):
        conflicts.append(f"adk port {adk_port} already in use")
    if frontend_dir is not None and probe_port(frontend_port):
        conflicts.append(f"frontend port {frontend_port} already in use")
    if conflicts:
        return 1, {
            "status": "error",
            "service": service,
            "error": "Port conflict: " + "; ".join(conflicts),
        }

    backend_log = Path("/tmp/vibe_preview_backend.log")
    adk_log = Path("/tmp/vibe_preview_adk.log")
    frontend_log = Path("/tmp/vibe_preview_frontend.log")

    backend_pid: int | None = None
    adk_pid: int | None = None
    frontend_pid: int | None = None
    shared_env = {
        "VIBE_PROJECT_DIR": str(project_dir.resolve()),
        "BACKEND_PORT": str(backend_port),
        "ADK_PORT": str(adk_port),
        "FRONTEND_PORT": str(frontend_port),
        "BACKEND_URL": f"http://127.0.0.1:{backend_port}",
        "ADK_URL": f"http://127.0.0.1:{adk_port}",
    }

    if backend_dir is not None:
        backend_env = {**build_service_env(project_dir, backend_dir), **shared_env, "PORT": str(backend_port)}
        backend_pid = start_detached(
            backend_cmd,
            backend_dir,
            backend_env,
            backend_log,
        )
    if adk_dir is not None:
        adk_env = {**build_service_env(project_dir, adk_dir), **shared_env, "PORT": str(adk_port)}
        adk_pid = start_detached(
            adk_cmd,
            adk_dir,
            adk_env,
            adk_log,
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
    adk_ready = adk_dir is None
    frontend_ready = frontend_dir is None
    health_payload: dict[str, Any] | None = existing.get("health")
    adk_health_payload: dict[str, Any] | None = existing.get("adk_health")
    last_health_msg = "n/a"
    last_adk_msg = "n/a"

    def _cleanup_started() -> None:
        kill_process_group(frontend_pid)
        kill_process_group(adk_pid)
        kill_process_group(backend_pid)

    while time.monotonic() < deadline:
        if backend_pid is not None and not is_pid_alive(backend_pid):
            _cleanup_started()
            return 1, {
                "status": "error",
                "service": service,
                "error": "Backend preview process exited prematurely",
                "backend_log_tail": read_log_tail(backend_log),
            }
        if adk_pid is not None and not is_pid_alive(adk_pid):
            _cleanup_started()
            return 1, {
                "status": "error",
                "service": service,
                "error": "ADK preview process exited prematurely",
                "adk_log_tail": read_log_tail(adk_log),
            }
        if frontend_pid is not None and not is_pid_alive(frontend_pid):
            _cleanup_started()
            return 1, {
                "status": "error",
                "service": service,
                "error": "Frontend preview process exited prematurely",
                "frontend_log_tail": read_log_tail(frontend_log),
            }

        if not backend_ready and probe_port(backend_port):
            ok, payload, msg = fetch_health(backend_port, health_path)
            last_health_msg = msg
            if ok:
                backend_ready = True
                health_payload = payload

        if not adk_ready and probe_port(adk_port):
            ok_a, payload_a, msg_a = fetch_adk_readiness(adk_port, adk_health_path)
            last_adk_msg = msg_a
            if ok_a:
                adk_ready = True
                adk_health_payload = payload_a

        if not frontend_ready and probe_port(frontend_port):
            if backend_dir is None and existing.get("backend_port") is None and health_path:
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

        if backend_ready and adk_ready and frontend_ready:
            break
        time.sleep(0.35)

    if not (backend_ready and adk_ready and frontend_ready):
        _cleanup_started()
        return 1, {
            "status": "error",
            "service": service,
            "error": (
                f"Timed out after {timeout_secs}s waiting for live preview "
                f"(backend={backend_ready}:{last_health_msg}, adk={adk_ready}:{last_adk_msg}, frontend={frontend_ready})"
            ),
            "backend_log_tail": read_log_tail(backend_log) if backend_dir else "",
            "adk_log_tail": read_log_tail(adk_log) if adk_dir else "",
            "frontend_log_tail": read_log_tail(frontend_log) if frontend_dir else "",
        }

    # Merge started service(s) into preserved existing state
    final_backend_pid = backend_pid if "backend" in targets else existing.get("backend_pid")
    final_adk_pid = adk_pid if "adk" in targets else existing.get("adk_pid")
    final_frontend_pid = frontend_pid if "frontend" in targets else existing.get("frontend_pid")

    final_backend_port = (backend_port if backend_dir is not None else None) if "backend" in targets else existing.get("backend_port")
    final_adk_port = (adk_port if adk_dir is not None else None) if "adk" in targets else existing.get("adk_port")
    final_frontend_port = (frontend_port if frontend_dir is not None else None) if "frontend" in targets else existing.get("frontend_port")

    backend_url = f"http://127.0.0.1:{final_backend_port}" if final_backend_port else None
    adk_url = f"http://127.0.0.1:{final_adk_port}" if final_adk_port else None
    frontend_url = f"http://127.0.0.1:{final_frontend_port}" if final_frontend_port else None

    state = {
        "status": "running",
        "service": service,
        "project_dir": str(project_dir),
        "started_at": datetime.now(timezone.utc).isoformat(),
        "frontend_mode": frontend_mode,
        "adk_mode": adk_mode,
        "backend_pid": final_backend_pid,
        "adk_pid": final_adk_pid,
        "frontend_pid": final_frontend_pid,
        "backend_port": final_backend_port,
        "adk_port": final_adk_port,
        "frontend_port": final_frontend_port,
        "backend_url": backend_url,
        "adk_url": adk_url,
        "frontend_url": frontend_url,
        "health_path": health_path,
        "adk_health_path": adk_health_path,
        "health": health_payload,
        "adk_health": adk_health_payload,
        "backend_log": str(backend_log) if final_backend_port else None,
        "adk_log": str(adk_log) if final_adk_port else None,
        "frontend_log": str(frontend_log) if final_frontend_port else None,
    }
    write_state(state_paths, state)
    update_stage_preview_metadata(project_dir, "running", frontend_url, backend_url, adk_url)
    return 0, state


def cmd_status(
    project_dir: Path,
    state_paths: tuple[Path, Path],
    health_path: str,
    adk_health_path: str,
) -> tuple[int, dict[str, Any]]:
    state = read_state(state_paths)
    if not state:
        return 0, {
            "status": "stopped",
            "project_dir": str(project_dir),
            "frontend_url": None,
            "backend_url": None,
            "adk_url": None,
        }

    b_pid = state.get("backend_pid")
    a_pid = state.get("adk_pid")
    f_pid = state.get("frontend_pid")
    b_port = state.get("backend_port")
    a_port = state.get("adk_port")
    f_port = state.get("frontend_port")

    b_alive = b_pid is None or is_pid_alive(b_pid) or probe_port(b_port)
    a_alive = a_pid is None or is_pid_alive(a_pid) or probe_port(a_port)
    f_alive = f_pid is None or is_pid_alive(f_pid) or probe_port(f_port)

    health_ok = True
    health_payload = None
    if b_port:
        health_ok, health_payload, _ = fetch_health(int(b_port), health_path)
    elif f_port and health_path:
        ok_fh, payload_fh, _ = fetch_health(int(f_port), health_path)
        if ok_fh:
            health_payload = payload_fh

    adk_ok = True
    adk_payload = None
    if a_port:
        adk_ok, adk_payload, _ = fetch_adk_readiness(int(a_port), adk_health_path)

    running = bool(b_alive and a_alive and f_alive and health_ok and adk_ok)
    report = {
        **state,
        "status": "running" if running else "degraded",
        "backend_alive": bool(b_alive),
        "adk_alive": bool(a_alive),
        "frontend_alive": bool(f_alive),
        "health": health_payload,
        "adk_health": adk_payload,
    }
    return (0 if running else 1), report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Manage persistent 3-service live preview servers for Vibe Games Test-While-Building."
    )
    parser.add_argument(
        "action",
        choices=["start", "reload", "status", "stop"],
        help="Preview lifecycle action.",
    )
    parser.add_argument("--project-dir", default=".", help="Target app workspace directory (default: cwd).")
    parser.add_argument(
        "--service",
        choices=list(VALID_SERVICES),
        default="all",
        help="Target service to start/reload/stop (default: all). Preserves untouched sibling servers.",
    )
    parser.add_argument("--backend-port", type=int, default=int(os.environ.get("PREVIEW_BACKEND_PORT", "8000")))
    parser.add_argument("--adk-port", type=int, default=int(os.environ.get("PREVIEW_ADK_PORT", "8081")))
    parser.add_argument(
        "--frontend-port",
        type=int,
        default=int(os.environ["PREVIEW_FRONTEND_PORT"]) if os.environ.get("PREVIEW_FRONTEND_PORT") else None,
        help="Frontend/app preview port (default: 3000 for polyglot/Next.js, 5173 for legacy Vite).",
    )
    parser.add_argument("--adk-dir", default=os.environ.get("ADK_DIR", ""), help="Optional ADK app directory (default: alberta-direct).")
    parser.add_argument("--health-path", default=os.environ.get("HEALTH_PATH", "/api/health"))
    parser.add_argument("--adk-health-path", default=os.environ.get("ADK_HEALTH_PATH", "/list-apps"))
    parser.add_argument("--timeout", type=int, default=45, help="Startup readiness timeout in seconds.")
    parser.add_argument("--backend-cmd", default=os.environ.get("BACKEND_CMD", ""))
    parser.add_argument("--adk-cmd", default=os.environ.get("ADK_CMD", ""))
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

    with project_state_lock(project_dir):
        if args.action == "stop":
            res = cmd_stop(
                project_dir,
                state_paths,
                args.backend_port,
                args.adk_port,
                frontend_port,
                service=args.service,
            )
            code = 0 if res.get("status") == "stopped" else 1
        elif args.action == "status":
            code, res = cmd_status(project_dir, state_paths, args.health_path, args.adk_health_path)
        else:
            code, res = cmd_start(
                project_dir=project_dir,
                state_paths=state_paths,
                backend_port=args.backend_port,
                adk_port=args.adk_port,
                frontend_port=frontend_port,
                health_path=args.health_path,
                adk_health_path=args.adk_health_path,
                timeout_secs=args.timeout,
                backend_cmd_override=args.backend_cmd,
                adk_cmd_override=args.adk_cmd,
                adk_dir_override=args.adk_dir,
                frontend_cmd_override=args.frontend_cmd,
                service=args.service,
            )

    if args.json:
        print(json.dumps(res, indent=2))
    else:
        status = res.get("status", "unknown")
        if code == 0 and status == "running":
            print(
                f"[Live Preview] RUNNING (service={args.service}, fe={res.get('frontend_mode', 'none')}, adk={res.get('adk_mode', 'none')}) "
                f"| frontend={res.get('frontend_url')} | backend={res.get('backend_url')} | adk={res.get('adk_url')}"
            )
            if isinstance(res.get("health"), dict):
                h = res["health"]
                print(
                    f"  Health: live_ready={h.get('live_ready')} "
                    f"provider={h.get('provider')} model={h.get('model_id', h.get('model', 'env'))}"
                )
        elif status == "stopped":
            print(f"[Live Preview] STOPPED (service={args.service}, stopped={res.get('stopped', [])})")
        else:
            print(
                f"[Live Preview] {status.upper()}: {res.get('error', res.get('warning', json.dumps(res)))}",
                file=sys.stderr,
            )
            if res.get("backend_log_tail"):
                print("--- backend log tail ---\n" + res["backend_log_tail"], file=sys.stderr)
            if res.get("adk_log_tail"):
                print("--- adk log tail ---\n" + res["adk_log_tail"], file=sys.stderr)
            if res.get("frontend_log_tail"):
                print("--- frontend log tail ---\n" + res["frontend_log_tail"], file=sys.stderr)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
