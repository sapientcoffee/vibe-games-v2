"""Streamlined Fast-Demo Vibe Games orchestrator for Antigravity run_workflow.

Executed by AGY's native `run_workflow` tool with top-level await.
Focused strictly on the 4-slice `polyglot_adk_mcp` stack:
  - Slice 1: backend/           (:8000 FastAPI shared state & mocked ministry APIs)
  - Slice 2: alberta-direct/    (:8081 ADK 2.x Workflow + OpenAPIToolset, toggleable via include_adk)
  - Slice 3: frontend/          (:3000 GoA Citizen Portal with explicit Demo Mode + Live Mode)
  - Slice 4: alberta-gov-plugin/ (Deliverable SEP-1865 AGY MCP App stdio + ui://)

Lifecycle:
  Phase 1 - CUJ Discovery (docs/CUJ_BLUEPRINT.md via cuj-researcher, skipped if already present)
            + Lean Contract Lock (docs/SPEC.md + docs/STATE_CONTRACT.json) -> HITL Plan Review Gate
  Phase 2 - Fixed 4-Way Parallel Build + Progressive Per-Service Live Boot + 3s DOM Check
            -> Interactive Testing Checkpoint (interactive_checkpoint=True default)
  Phase 3 - On-Demand FEEDBACK.md Targeted Polish (resume_from="polish", zero auto visual audit)
  Phase 4 - Fast Verification (skips LLM demo verifier when all checks are green)
  Phase 5 - Build Summary & Live URLs

Reads inputs from `args`:
  - app_name (str): Human-friendly project name
  - app_idea (str): Use case, personas, and real constraints
  - include_cuj_research (bool, default True): Run Phase 1A As-Is vs. To-Be CUJ discovery into docs/CUJ_BLUEPRINT.md when missing
  - include_adk (bool, default True): Include Slice 2 (alberta-direct/ ADK 2.x :8081)
  - include_open_data (bool, default False): Include an external live Alberta Open Data proxy in Slice 1
  - generate_demo_script (bool, default False): Set True to generate docs/DEMO_SCRIPT.md in Phase 4
  - theme_pack (str, default "alberta-direct"): GoA theme CSS pack
  - ux_archetype (str, default "alberta_direct_workspace"): Primary UX archetype
  - stage_group (str, optional): Short group label for Christmas Stage sidecar
  - plan_review_gate (bool, default True): Pause cleanly after Phase 1 for human review/edit
  - interactive_checkpoint (bool, default True): Pause cleanly after Phase 2 live boot for testing
  - resume_from (str, default "start"): "start" | "build" | "polish"
  - decisions (dict, optional): Locked scoping decisions from Phase 0
  - research_bundle (str, optional): Optional public-data citations from Phase 0
  - plugin_dir (str, optional): Absolute path to the installed vibe-games-v2 plugin root
  - ansi_color (bool, default False): Wrap log lines in ANSI escape codes when True
"""

from datetime import datetime, timezone
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
import urllib.request


# ---------------------------------------------------------------------------
# Input resolution and shared paths
# ---------------------------------------------------------------------------
raw_args = args if isinstance(args, dict) else {}
app_name = str(raw_args.get("app_name") or "Alberta Direct").strip()
app_idea = str(raw_args.get("app_idea") or "").strip()
stage_group = str(raw_args.get("stage_group") or "").strip()
plan_review_gate = bool(raw_args.get("plan_review_gate", True))
interactive_checkpoint = bool(raw_args.get("interactive_checkpoint", True))
resume_from = str(raw_args.get("resume_from") or "start").strip().lower()
if resume_from not in ("start", "build", "polish"):
    resume_from = "start"

explicit_include_cuj_research = (
    "include_cuj_research" in raw_args and raw_args.get("include_cuj_research") is not None
)
include_cuj_research = bool(raw_args.get("include_cuj_research", True))

explicit_include_adk = "include_adk" in raw_args and raw_args.get("include_adk") is not None
include_adk = bool(raw_args.get("include_adk", True))

explicit_include_open_data = "include_open_data" in raw_args and raw_args.get("include_open_data") is not None
include_open_data = bool(raw_args.get("include_open_data", False))

explicit_gen_demo_script = (
    "generate_demo_script" in raw_args and raw_args.get("generate_demo_script") is not None
)
generate_demo_script = bool(raw_args.get("generate_demo_script", False))

VALID_THEME_PACKS = {
    "alberta-direct",
    "alberta-civic",
    "alberta-editorial",
    "alberta-operations",
    "alberta-human-services",
}
requested_theme_pack = str(raw_args.get("theme_pack") or "alberta-direct").strip().lower()
if requested_theme_pack not in VALID_THEME_PACKS:
    requested_theme_pack = "alberta-direct"

VALID_UX_ARCHETYPES = {
    "alberta_direct_workspace",
    "proactive_life_event_hub",
    "dual_agent_handshake",
    "constraint_adaptive_concierge",
    "triage_decision_desk",
    "guided_intake_packet",
    "document_policy_audit",
    "operations_command_board",
    "scenario_impact_simulator",
}
requested_ux_archetype = str(raw_args.get("ux_archetype") or "alberta_direct_workspace").strip().lower()
if requested_ux_archetype not in VALID_UX_ARCHETYPES:
    requested_ux_archetype = "alberta_direct_workspace"

decisions = raw_args.get("decisions")
if not isinstance(decisions, dict):
    decisions = {}
decisions_json = json.dumps(decisions, indent=2, sort_keys=True)

precomputed_research = str(raw_args.get("research_bundle") or "").strip()

if not app_idea:
    raise ValueError("Missing required args['app_idea'] for vibe_sprint_workflow.py")

plugin_dir_raw = str(raw_args.get("plugin_dir") or "").strip()
if plugin_dir_raw:
    plugin_root = Path(plugin_dir_raw).expanduser().resolve()
elif "__file__" in globals() and (Path(__file__).resolve().parent.parent / "plugin.json").is_file():
    plugin_root = Path(__file__).resolve().parent.parent
else:
    plugin_root = Path.home() / ".gemini" / "config" / "plugins" / "vibe-games-v2"

workspace_dir = str(WORKSPACES[0]) if WORKSPACES else os.getcwd()

ui_skill_path = str(plugin_root / "skills" / "vibe-ui-goa" / "SKILL.md")
ui_design_md_path = str(plugin_root / "skills" / "vibe-ui-goa" / "assets" / "DESIGN.md")
adk_skill_path = str(plugin_root / "skills" / "vibe-adk-agent" / "SKILL.md")
mcp_skill_path = str(plugin_root / "skills" / "vibe-mcp-app" / "SKILL.md")
cuj_exemplar_path = str(plugin_root / "skills" / "vibe-cuj" / "references" / "alberta-direct-cuj-exemplar.md")
ui_themes_dir = str(plugin_root / "skills" / "vibe-ui-goa" / "assets" / "themes")
ui_goa_brand_dir = str(plugin_root / "skills" / "vibe-ui-goa" / "assets" / "goa-brand")
live_preview_script = str(plugin_root / "scripts" / "live_preview.py")
capture_ui_audit_script = str(plugin_root / "scripts" / "capture_ui_audit.py")
probe_gemini_script = str(plugin_root / "scripts" / "probe_gemini_env.mjs")
smoke_adk_script = str(plugin_root / "scripts" / "smoke_test_adk_agent.py")
verify_mcp_script = str(plugin_root / "scripts" / "verify_mcp_plugin.py")
checkpoint_file = Path(workspace_dir) / ".vibe-plan-checkpoint.json"
cuj_blueprint_file = Path(workspace_dir) / "docs" / "CUJ_BLUEPRINT.md"


def _load_slice_scheduler():
    candidates = [plugin_root / "scripts" / "slice_scheduler.py"]
    if "__file__" in globals():
        candidates.append(Path(__file__).resolve().parent / "slice_scheduler.py")
    for cand in candidates:
        if cand.is_file():
            spec = importlib.util.spec_from_file_location("vibe_slice_scheduler", str(cand))
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                return mod
    raise FileNotFoundError(
        f"Missing required slice_scheduler.py (checked: {', '.join(str(c) for c in candidates)})"
    )


def _load_vsm_metrics():
    candidates = [plugin_root / "scripts" / "vsm_metrics.py"]
    if "__file__" in globals():
        candidates.append(Path(__file__).resolve().parent / "vsm_metrics.py")
    for cand in candidates:
        if cand.is_file():
            spec = importlib.util.spec_from_file_location("vibe_vsm_metrics", str(cand))
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                return mod
    return None


slice_scheduler = _load_slice_scheduler()
build_execution_waves = slice_scheduler.build_execution_waves
build_stage_slices_payload = slice_scheduler.build_stage_slices_payload
default_polyglot_four_slice_plan = slice_scheduler.default_polyglot_four_slice_plan
vsm_metrics = _load_vsm_metrics()

DEFAULT_MODEL_ID = "gemini-4-neon"
DEFAULT_FAST_MODEL_ID = "gemini-4-hydrogen"

SHARED_HYGIENE = (
    "Engineering guardrails (strict):\n"
    "- Run single prefix-safe shell commands ONLY (never chain with &&, ;, or |).\n"
    "- Never use em-dashes in any generated docs, code, comments, or scripts.\n"
    "- Never hardcode MODEL_ID in committed source files; read it from os.getenv('MODEL_ID') / .env "
    f"(default fallback MODEL_ID={DEFAULT_MODEL_ID}, FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}; "
    "honor the verified model discovered by scripts/probe_gemini_env.mjs).\n"
    "- Never commit .env secrets, .vibe-stage.json, or print API keys in terminal logs or client bundles.\n"
    "- Expose GET /api/health returning status, live_ready, adk_reachable, agent_status, provider, and model_id (never /healthz).\n"
    "- Include an inline Alberta Shield data-URI SVG favicon in frontend/index.html so /favicon.ico never 404s.\n"
    "- CITIZEN PLAIN-LANGUAGE RULE (NO BARE ACRONYMS): Whenever presenting information back to citizens (UI labels, chat replies, step titles, case summaries, consent prompts, receipts, MCP text summaries), avoid bare acronyms because people unfamiliar with provincial terms or programs find them unfriendly. Always spell out full program, ministry, and concept names first (e.g. 'Alberta Health Care Insurance Plan' instead of bare 'AHCIP', 'Assured Income for the Severely Handicapped' instead of bare 'AISH', 'personal details' instead of 'PII', 'your approval' instead of 'HITL', 'Connected Assistant' instead of bare 'MCP'). Only add an official abbreviation in parentheses after the full name on first mention if it helps match a government form.\n"
    "- Keep internal rubric labels ('L3 -> L4 -> L5', 'Level 3/4/5', 'Ambition Ladder' badges/pills) OUT of citizen-facing UI copy and chrome.\n"
    "- Return your final result via the finish tool matching the required JSON schema exactly."
)

# ---------------------------------------------------------------------------
# Flat JSON schemas for child agents
# ---------------------------------------------------------------------------
CUJ_RESEARCH_SCHEMA = {
    "type": "object",
    "properties": {
        "lead_persona": {"type": "string"},
        "definition_of_done": {"type": "string"},
        "key_graph_pattern": {"type": "string"},
        "hero_ui_payoff": {"type": "string"},
        "blueprint_markdown": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": [
        "lead_persona",
        "definition_of_done",
        "key_graph_pattern",
        "hero_ui_payoff",
        "blueprint_markdown",
        "summary",
    ],
    "additionalProperties": False,
}

CONTRACT_LOCK_SCHEMA = {
    "type": "object",
    "properties": {
        "theme_pack": {
            "type": "string",
            "enum": [
                "alberta-direct",
                "alberta-civic",
                "alberta-editorial",
                "alberta-operations",
                "alberta-human-services",
            ],
        },
        "ux_archetype": {
            "type": "string",
            "enum": [
                "alberta_direct_workspace",
                "proactive_life_event_hub",
                "dual_agent_handshake",
                "constraint_adaptive_concierge",
                "triage_decision_desk",
                "guided_intake_packet",
                "document_policy_audit",
                "operations_command_board",
                "scenario_impact_simulator",
            ],
        },
        "spec_line_count": {"type": "integer"},
        "state_json_valid": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": [
        "theme_pack",
        "ux_archetype",
        "spec_line_count",
        "state_json_valid",
        "summary",
    ],
    "additionalProperties": False,
}

SLICE_WORKER_SCHEMA = {
    "type": "object",
    "properties": {
        "slice_id": {"type": "string"},
        "owner": {"type": "string"},
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "tests_passed": {"type": "boolean"},
        "live_smoke": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["slice_id", "owner", "files_changed", "tests_passed", "live_smoke", "summary"],
    "additionalProperties": False,
}

POLISH_SCHEMA = {
    "type": "object",
    "properties": {
        "applied_count": {"type": "integer"},
        "checks_passed": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": ["applied_count", "checks_passed", "summary"],
    "additionalProperties": False,
}

DEMO_VERIFY_SCHEMA = {
    "type": "object",
    "properties": {
        "passed": {"type": "boolean"},
        "build_ok": {"type": "boolean"},
        "live_mode_status": {"type": "string"},
        "demo_script_path": {"type": "string"},
        "failures": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": [
        "passed",
        "build_ok",
        "live_mode_status",
        "demo_script_path",
        "failures",
        "summary",
    ],
    "additionalProperties": False,
}


# ---------------------------------------------------------------------------
# Logging, live preview, feedback, and Christmas Stage telemetry helpers
# ---------------------------------------------------------------------------
def format_duration(seconds):
    rounded = round(max(0.0, seconds), 1)
    mins = int(rounded // 60)
    rem = rounded - (mins * 60)
    if mins > 0:
        return f"{mins}m {rem:04.1f}s"
    return f"{rem:.1f}s"


def format_elapsed(seconds):
    total = int(max(0.0, seconds))
    mins, secs = divmod(total, 60)
    return f"+{mins:02d}:{secs:02d}"


def now_clock():
    return datetime.now().strftime("%H:%M:%S")


use_ansi = bool(raw_args.get("ansi_color", False))

ANSI_COLORS = {
    "reset": "\x1b[0m",
    "dim": "\x1b[2m",
    "start": "\x1b[1;34m",
    "info": "\x1b[36m",
    "ok": "\x1b[32m",
    "warn": "\x1b[33m",
    "error": "\x1b[31m",
    "metric": "\x1b[35m",
}

LEVEL_BADGES = {
    "start": "🔵",
    "info": "🟣",
    "ok": "🟢",
    "warn": "🟡",
    "error": "🔴",
    "metric": "📊",
}

sprint_start = time.monotonic()
sprint_started_at = now_clock()
phase_timings = []


def tlog(message, level="info"):
    stamp = f"[{now_clock()} | {format_elapsed(time.monotonic() - sprint_start)}]"
    badge = LEVEL_BADGES.get(level, "🟣")
    if use_ansi:
        color = ANSI_COLORS.get(level, ANSI_COLORS["info"])
        log(f"{ANSI_COLORS['dim']}{stamp}{ANSI_COLORS['reset']} {badge} {color}{message}{ANSI_COLORS['reset']}")
    else:
        log(f"{stamp} {badge} {message}")


active_model_id = DEFAULT_MODEL_ID
active_slice_schedule = None
active_slice_status = {}
active_stage_workers = {}
paused_result = None


def set_stage_worker(
    name,
    *,
    stage,
    status="working",
    activity="",
    role="worker",
    tool_name="",
    display_name="",
):
    """Track a live workflow worker so Christmas Stage always shows active agents walking onto desks."""
    clean_name = str(name or "").strip().lower()
    if not clean_name:
        return
    now_iso = datetime.now(timezone.utc).isoformat()
    active_stage_workers[clean_name] = {
        "id": f"workflow:{clean_name}",
        "name": clean_name,
        "displayName": display_name or (f"@{clean_name}" if role in ("coordinator", "worker") else clean_name),
        "role": role,
        "model": active_model_id,
        "stage": stage,
        "status": status,
        "activity": str(activity or "")[:52],
        "toolName": str(tool_name or ""),
        "updatedAt": now_iso,
    }


def write_stage_meta(
    current_stage,
    current_slice=0,
    completed_slices=0,
    total_slices=0,
    preview_status="stopped",
    preview_url="",
    stages_override=None,
    slice_schedule=None,
    slice_status_by_id=None,
    current_wave=0,
    backend_url="",
    adk_url="",
    mcp_status="",
    gate="",
):
    """Write gitignored .vibe-stage.json for Christmas Stage progress tracking."""
    stage_path = Path(workspace_dir) / ".vibe-stage.json"
    sched = slice_schedule if slice_schedule is not None else active_slice_schedule
    status_map = slice_status_by_id if slice_status_by_id is not None else active_slice_status
    now_iso = datetime.now(timezone.utc).isoformat()

    comp_payload = {
        "appName": app_name,
        "architecture": "polyglot_adk_mcp",
        "modelId": active_model_id,
        "stageGroup": stage_group,
        "includeAdk": include_adk,
        "currentSlice": current_slice,
        "completedSlices": completed_slices,
        "totalSlices": total_slices,
        "previewUrl": preview_url or "http://127.0.0.1:3000",
        "previewStatus": preview_status,
        "backendUrl": backend_url or "http://127.0.0.1:8000",
        "adkUrl": (adk_url or "http://127.0.0.1:8081") if include_adk else "",
        "mcpStatus": mcp_status or "pending",
        "gate": gate or "",
    }
    if isinstance(sched, dict) and sched.get("slices"):
        comp_payload.update(
            build_stage_slices_payload(
                sched,
                status_by_id=status_map,
                current_wave=current_wave,
            )
        )

    refreshed_workers = []
    for worker in active_stage_workers.values():
        if isinstance(worker, dict) and worker.get("status") in ("working", "grilling"):
            worker["updatedAt"] = now_iso
        refreshed_workers.append(worker)

    payload = {
        "updatedAt": now_iso,
        "currentStage": current_stage,
        "competition": comp_payload,
        "workers": refreshed_workers,
    }
    if isinstance(stages_override, dict):
        payload["stages"] = stages_override
    try:
        tmp = stage_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        tmp.replace(stage_path)
    except OSError:
        pass


def manage_live_preview(action, service="all"):
    """Start, reload, status, or stop persistent live preview server(s) cleanly."""
    if not Path(live_preview_script).is_file():
        return False, {"status": "missing_script"}
    cmd = [
        sys.executable,
        live_preview_script,
        action,
        "--project-dir",
        workspace_dir,
        "--service",
        service,
        "--frontend-port",
        "3000",
        "--backend-port",
        "8000",
        "--adk-port",
        "8081",
        "--json",
    ]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=65,
            check=False,
        )
        raw = (proc.stdout or "").strip()
        start_idx = raw.find("{")
        parsed = (
            json.loads(raw[start_idx:])
            if start_idx >= 0
            else {"raw": raw, "stderr": (proc.stderr or "")[-300:]}
        )
        return proc.returncode == 0, parsed
    except Exception as exc:
        return False, {"status": "error", "error": str(exc)}


def run_mcp_plugin_verification(backend_url="http://127.0.0.1:8000"):
    """Run fast (<5s) automated SEP-1865 MCP plugin verification."""
    plugin_dir = Path(workspace_dir) / "alberta-gov-plugin"
    if not plugin_dir.is_dir():
        return False, {"passed": False, "errors": ["alberta-gov-plugin/ directory not found"]}
    if not Path(verify_mcp_script).is_file():
        return False, {"passed": False, "errors": ["missing verify_mcp_plugin.py"]}
    try:
        proc = subprocess.run(
            [
                sys.executable,
                verify_mcp_script,
                "--plugin-dir",
                str(plugin_dir),
                "--backend-url",
                backend_url,
                "--json",
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        raw = (proc.stdout or "").strip()
        start_idx = raw.find("{")
        parsed = (
            json.loads(raw[start_idx:])
            if start_idx >= 0
            else {"passed": False, "errors": [(proc.stderr or raw or "verify_mcp_plugin failed")[-300:]]}
        )
        return proc.returncode == 0 and bool(parsed.get("passed")), parsed
    except Exception as exc:
        return False, {"passed": False, "errors": [str(exc)]}


def run_polyglot_frontend_build(sub_rel="frontend", timeout_secs=120):
    """Build a standalone Vite subfolder (frontend/ or alberta-gov-plugin/ui/) if package.json exists."""
    target_dir = Path(workspace_dir) / sub_rel
    pkg_json = target_dir / "package.json"
    if not pkg_json.is_file():
        return True, "static_no_package_json"
    try:
        pkg = json.loads(pkg_json.read_text(encoding="utf-8"))
        scripts = pkg.get("scripts") or {}
        if "build" not in scripts:
            return True, "no_build_script"
    except (OSError, json.JSONDecodeError):
        return False, "invalid package.json"
    try:
        proc = subprocess.run(
            ["npm", "run", "build"],
            cwd=str(target_dir),
            capture_output=True,
            text=True,
            timeout=timeout_secs,
            check=False,
        )
        combined = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
        tail = "\n".join(combined.splitlines()[-25:])
        return proc.returncode == 0, tail
    except Exception as exc:
        return False, str(exc)


def assert_polyglot_frontend_css():
    """Verify compiled CSS exists in frontend/dist/assets/*.css when using Vite/Tailwind."""
    fe_dir = Path(workspace_dir) / "frontend"
    dist_dir = fe_dir / "dist"
    if not dist_dir.is_dir():
        if (fe_dir / "index.html").is_file():
            return True, {"sample_file": "frontend/index.html", "has_grid_cols": True, "reason": "Static HTML frontend"}
        return False, {"reason": "frontend/dist not found"}
    css_files = sorted(dist_dir.rglob("*.css"))
    if not css_files:
        idx_html = dist_dir / "index.html"
        if idx_html.is_file() and "<style" in idx_html.read_text(encoding="utf-8", errors="replace"):
            return True, {"sample_file": "frontend/dist/index.html", "has_grid_cols": True, "reason": "Inline bundled CSS"}
        return False, {"reason": "No compiled CSS found under frontend/dist"}
    combined = "\n".join(cf.read_text(encoding="utf-8", errors="replace") for cf in css_files)
    has_raw = '@import "tailwindcss"' in combined or "@import 'tailwindcss'" in combined
    ok = not has_raw and len(combined.strip()) > 200
    return ok, {
        "css_files": len(css_files),
        "sample_file": str(css_files[0].relative_to(Path(workspace_dir))),
        "has_grid_cols": "grid-cols-" in combined or "grid-template-columns" in combined,
        "reason": "Compiled frontend CSS verified" if ok else "Uncompiled or empty frontend CSS",
    }


def fetch_local_health(base_url, health_path="/api/health"):
    """Lightweight HTTP GET check against local /api/health."""
    url = base_url.rstrip("/") + (health_path if health_path.startswith("/") else f"/{health_path}")
    try:
        with urllib.request.urlopen(url, timeout=3.0) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            if 200 <= resp.status < 300:
                parsed = json.loads(raw) if raw.strip().startswith("{") else {"raw": raw[:200]}
                return True, parsed if isinstance(parsed, dict) else {"value": parsed}
            return False, {"http_status": resp.status}
    except Exception as exc:
        return False, {"error": str(exc)}


def save_plan_checkpoint(payload):
    """Persist Phase 1 state for HITL Plan Review Gate & resume_from='build'|'polish'."""
    try:
        tmp = checkpoint_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        tmp.replace(checkpoint_file)
    except OSError:
        pass


def load_plan_checkpoint():
    """Load persisted checkpoint JSON when resuming from 'build' or 'polish'."""
    if not checkpoint_file.is_file():
        return {}
    try:
        data = json.loads(checkpoint_file.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


async def run_timed_agent(prompt_text, *, schema, role, type_name="self", workspace="inherit", model="inherit"):
    """Invoke child agent and attach wall-clock _elapsed_secs so parallel() logs true per-worker timing."""
    t0 = time.monotonic()
    res = await agent(
        prompt_text,
        schema=schema,
        role=role,
        type_name=type_name,
        workspace=workspace,
        model=model,
    )
    elapsed = round(time.monotonic() - t0, 1)
    if isinstance(res, dict):
        return {**res, "_elapsed_secs": elapsed}
    return res


def ensure_git_initialized():
    """Ensure workspace_dir has a git repo on main so commits succeed without extra agent turns."""
    ws = Path(workspace_dir)
    if not (ws / ".git").exists():
        subprocess.run(["git", "init", "-b", "main"], cwd=workspace_dir, capture_output=True, check=False)


def probe_gemini_env_polyglot():
    """Run scripts/probe_gemini_env.mjs in polyglot mode to seed FE_KIT caches and .env files."""
    if not Path(probe_gemini_script).is_file() or not shutil.which("node"):
        return {"ok": False, "live_ready": False, "provider": "fixture_only", "model_id": DEFAULT_MODEL_ID}
    cmd = [
        "node",
        probe_gemini_script,
        "--project-dir",
        workspace_dir,
        "--seed-polyglot",
        "--write-env",
        ".env",
    ]
    if include_adk:
        cmd.extend(["--also-write-env", "alberta-direct/.env"])
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=35, check=False)
        raw = (proc.stdout or "").strip()
        start = raw.find("{")
        if start >= 0:
            parsed = json.loads(raw[start:])
            if isinstance(parsed, dict):
                return parsed
    except Exception:
        pass
    return {"ok": False, "live_ready": False, "provider": "fixture_only", "model_id": DEFAULT_MODEL_ID}


def ensure_feedback_file():
    """Create docs/FEEDBACK.md deterministically in Python if not already present."""
    fb_path = Path(workspace_dir) / "docs" / "FEEDBACK.md"
    if fb_path.is_file():
        return
    fb_path.parent.mkdir(parents=True, exist_ok=True)
    fb_path.write_text(
        f"# Live Testing Feedback: {app_name}\n\n"
        "Add bullet notes under Open Feedback tagged with `[frontend]`, `[backend]`, `[adk]`, or `[mcp]` "
        "while testing the live app, then run `resume_from=\"polish\"` to apply them in one surgical pass.\n\n"
        "## Open Feedback\n\n"
        "- None yet\n\n"
        "## Resolved Feedback\n\n"
        "- None yet\n",
        encoding="utf-8",
    )


def seed_polyglot_foundations(selected_theme):
    """Pre-seed .gitignore, .env.example, gitignored .env files, FE_KIT hardlinks, GoA themes, and FEEDBACK.md."""
    global active_model_id
    ws = Path(workspace_dir)
    ensure_git_initialized()
    ensure_feedback_file()

    gitignore_path = ws / ".gitignore"
    required_ignores = [
        ".env",
        ".env.local",
        "backend/.env",
        "alberta-direct/.env",
        ".vibe-stage.json",
        ".vibe-preview.json",
        ".vibe-plan-checkpoint.json",
        ".vibe-preview/",
        "frontend/.vibe-preview-dist/",
        "node_modules/",
        ".venv/",
        "__pycache__/",
        "*.pyc",
    ]
    existing_gitignore = gitignore_path.read_text(encoding="utf-8") if gitignore_path.is_file() else ""
    existing_lines = {ln.strip() for ln in existing_gitignore.splitlines()}
    missing_ignores = [entry for entry in required_ignores if entry not in existing_lines]
    if missing_ignores:
        prefix = existing_gitignore.rstrip() + ("\n" if existing_gitignore.strip() else "")
        gitignore_path.write_text(prefix + "\n".join(missing_ignores) + "\n", encoding="utf-8")

    probe_res = probe_gemini_env_polyglot()
    if probe_res.get("model_id"):
        active_model_id = str(probe_res["model_id"])

    env_example = ws / ".env.example"
    if not env_example.is_file():
        env_example.write_text(
            f"MODEL_ID={active_model_id}\n"
            f"FAST_MODEL_ID={probe_res.get('fast_model_id') or DEFAULT_FAST_MODEL_ID}\n"
            "THINKING_LEVEL=medium\n"
            "MAX_OUTPUT_TOKENS=8192\n"
            "APP_MODE=live\n"
            "BACKEND_URL=http://127.0.0.1:8000\n"
            "ADK_URL=http://127.0.0.1:8081\n"
            "ADK_PORT=8081\n"
            "FRONTEND_PORT=3000\n"
            "GEMINI_API_KEY=\n"
            "GOOGLE_CLOUD_PROJECT=\n"
            "GOOGLE_CLOUD_LOCATION=global\n"
            "GOOGLE_GENAI_USE_VERTEXAI=FALSE\n",
            encoding="utf-8",
        )

    src_themes = Path(ui_themes_dir)
    dst_themes = ws / "frontend" / "src" / "styles" / "themes"
    if src_themes.is_dir():
        dst_themes.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(src_themes, dst_themes, dirs_exist_ok=True)

    src_brand = Path(ui_goa_brand_dir)
    dst_brand = ws / "frontend" / "public" / "goa-brand"
    if src_brand.is_dir():
        dst_brand.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(src_brand, dst_brand, dirs_exist_ok=True)

    poly_cache = probe_res.get("polyglot_cache") or {}
    fe_seeded = bool(poly_cache.get("frontend", {}).get("seeded")) or (ws / "frontend" / "node_modules").is_dir()
    mcp_ui_seeded = bool(poly_cache.get("mcp_ui", {}).get("seeded")) or (ws / "alberta-gov-plugin" / "ui" / "node_modules").is_dir()
    return {
        "seeded_node_modules": fe_seeded,
        "seeded_mcp_ui_node_modules": mcp_ui_seeded,
        "node_modules_status": poly_cache.get("frontend", {}).get("status", "cache_cold"),
        "seeded_env": (ws / ".env").is_file(),
        "probe": probe_res,
    }


def commit_paths_in_python(paths_to_stage, commit_message):
    """Deterministically stage allowed paths and commit in <0.5s without burning an LLM agent turn."""
    ws = Path(workspace_dir)
    ensure_git_initialized()

    existing = [p for p in paths_to_stage if (ws / p).exists()]
    if existing:
        subprocess.run(["git", "add", "--", *existing], cwd=workspace_dir, capture_output=True, check=False)

    for secret_rel in (
        ".env",
        ".env.local",
        "backend/.env",
        "alberta-direct/.env",
        ".vibe-stage.json",
        ".vibe-preview.json",
        ".vibe-plan-checkpoint.json",
    ):
        subprocess.run(["git", "reset", "-q", "HEAD", "--", secret_rel], cwd=workspace_dir, capture_output=True, check=False)

    diff_cached = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=workspace_dir, capture_output=True, check=False)
    if diff_cached.returncode != 0:
        subprocess.run(
            ["git", "commit", "-m", commit_message],
            cwd=workspace_dir,
            capture_output=True,
            text=True,
            check=False,
        )

    rev = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=workspace_dir, capture_output=True, text=True, check=False)
    commit_sha = (rev.stdout or "").strip() or "uncommitted"
    status = subprocess.run(["git", "status", "--porcelain"], cwd=workspace_dir, capture_output=True, text=True, check=False)
    dirty_lines = [
        ln for ln in (status.stdout or "").splitlines()
        if ln.strip() and not any(tok in ln for tok in (".vibe-stage.json", ".vibe-preview.json", ".vibe-plan-checkpoint.json"))
    ]
    return commit_sha, len(dirty_lines) == 0


def resolve_open_feedback_in_python(label):
    """Move addressed items from '## Open Feedback' into '## Resolved Feedback' deterministically."""
    fb_path = Path(workspace_dir) / "docs" / "FEEDBACK.md"
    if not fb_path.is_file():
        return 0
    try:
        text = fb_path.read_text(encoding="utf-8")
    except OSError:
        return 0
    open_marker = "## Open Feedback"
    res_marker = "## Resolved Feedback"
    o_idx = text.find(open_marker)
    r_idx = text.find(res_marker)
    if o_idx < 0 or r_idx < 0 or r_idx <= o_idx:
        return 0

    open_body = text[o_idx + len(open_marker) : r_idx]
    res_body = text[r_idx + len(res_marker) :]
    items = [
        ln.strip()
        for ln in open_body.splitlines()
        if ln.strip().startswith("- ") and ln.strip() != "- None yet"
    ]
    if not items:
        return 0

    stamped = "\n".join(f"{it} *(resolved in {label})*" for it in items)
    cleaned_res = "\n".join(ln for ln in res_body.splitlines() if ln.strip() != "- None yet").lstrip("\n")
    updated = (
        text[: o_idx + len(open_marker)]
        + "\n\n- None yet\n\n"
        + res_marker
        + f"\n{stamped}\n"
        + cleaned_res
    )
    try:
        fb_path.write_text(updated, encoding="utf-8")
        return len(items)
    except OSError:
        return 0


def read_active_feedback():
    """Read pending human & DOM testing notes from docs/FEEDBACK.md (above Resolved section)."""
    fb_path = Path(workspace_dir) / "docs" / "FEEDBACK.md"
    if not fb_path.is_file():
        return ""
    try:
        text = fb_path.read_text(encoding="utf-8")
    except OSError:
        return ""
    marker = "## Open Feedback"
    idx = text.find(marker)
    section = text[idx + len(marker) :] if idx >= 0 else text
    resolved_idx = section.find("## Resolved Feedback")
    if resolved_idx >= 0:
        section = section[:resolved_idx]
    lines = [
        ln.strip()
        for ln in section.splitlines()
        if ln.strip()
        and not ln.strip().startswith("<!--")
        and not ln.strip().startswith("_Add ")
        and ln.strip() != "- None yet"
    ]
    return "\n".join(lines)


def append_feedback_items(items, source_label="dom-audit"):
    """Append actionable automated check findings under '## Open Feedback' in docs/FEEDBACK.md."""
    cleaned = [str(it).strip() for it in (items or []) if str(it).strip()]
    if not cleaned:
        return 0
    ensure_feedback_file()
    fb_path = Path(workspace_dir) / "docs" / "FEEDBACK.md"
    try:
        text = fb_path.read_text(encoding="utf-8")
    except OSError:
        return 0
    bullets = "\n".join(f"- [{source_label}] {item}" for item in cleaned)
    marker = "## Open Feedback"
    idx = text.find(marker)
    if idx < 0:
        updated = text.rstrip() + f"\n\n## Open Feedback\n{bullets}\n"
    else:
        after_marker = text[idx + len(marker) :]
        resolved_idx = after_marker.find("## Resolved Feedback")
        if resolved_idx >= 0:
            open_block = after_marker[:resolved_idx]
            rest = after_marker[resolved_idx:]
        else:
            open_block = after_marker
            rest = ""
        open_lines = [ln for ln in open_block.splitlines() if ln.strip() != "- None yet"]
        new_open = "\n".join(open_lines).rstrip() + "\n" + bullets + "\n\n"
        updated = text[: idx + len(marker)] + new_open + rest
    try:
        fb_path.write_text(updated, encoding="utf-8")
        return len(cleaned)
    except OSError:
        return 0


def run_ui_audit_capture(url, out_dir, audit_mode="quick"):
    """Run scripts/capture_ui_audit.py via pre-warmed Python or uv Playwright runner."""
    if not Path(capture_ui_audit_script).is_file():
        return False, {"error": "missing capture_ui_audit.py"}
    py_kit_python = Path.home() / ".cache" / "vibe-games-v2" / "py-kit" / ".venv" / "bin" / "python"
    if py_kit_python.is_file():
        cmd = [str(py_kit_python), capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, "--stage"]
    elif shutil.which("uv"):
        cmd = ["uv", "run", "--with", "playwright", "python", capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, "--stage"]
    else:
        cmd = [sys.executable, capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, "--stage"]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60, check=False)
        raw = (proc.stdout or "").strip()
        start_brace = raw.find("{")
        parsed = json.loads(raw[start_brace:]) if start_brace >= 0 else {"raw": raw, "stderr": (proc.stderr or "")[-400:]}
        return proc.returncode == 0 and bool(parsed.get("ok")), parsed
    except Exception as exc:
        return False, {"error": str(exc)}


def run_fast_dom_sanity_check(url, source_label="dom-audit"):
    """Run fast headless DOM/console/5xx sanity check (0 LLM turns, ~3s) and log any findings to docs/FEEDBACK.md."""
    tmp_dir = Path(f"/tmp/vibe-ui-audit-quick-{os.getpid()}")
    shutil.rmtree(tmp_dir, ignore_errors=True)
    cap_ok, cap_info = run_ui_audit_capture(url, tmp_dir, audit_mode="quick")
    findings = []
    if cap_ok:
        for flag in cap_info.get("slop_flags") or []:
            if str(flag).strip():
                findings.append(str(flag).strip())
        for err in (cap_info.get("console_errors") or [])[:3]:
            findings.append(f"Console error: {str(err).strip()[:160]}")
        for err in (cap_info.get("page_errors") or [])[:3]:
            findings.append(f"Uncaught page error: {str(err).strip()[:160]}")
        for err in (cap_info.get("http_5xx") or [])[:3]:
            findings.append(f"HTTP 5xx error: {str(err).strip()[:160]}")
        if findings:
            added = append_feedback_items(findings[:8], source_label=source_label)
            tlog(
                f"3s headless DOM sanity check ({source_label}) logged {added} item(s) into docs/FEEDBACK.md",
                "warn",
            )
        else:
            tlog(f"3s headless DOM sanity check ({source_label}) PASSED cleanly (0 slop flags, 0 console/5xx errors)", "ok")
    else:
        tlog(
            f"3s headless DOM sanity check ({source_label}) skipped cleanly ({cap_info.get('error', 'playwright unavailable')})",
            "info",
        )
    shutil.rmtree(tmp_dir, ignore_errors=True)
    return cap_ok, findings


def build_fixed_polyglot_schedule():
    """Return the deterministic Wave 1 all-parallel 3- or 4-slice polyglot schedule."""
    raw_plan = default_polyglot_four_slice_plan(app_name=app_name, include_adk=include_adk)
    return build_execution_waves(
        raw_plan,
        app_name=app_name,
        max_parallel=4,
        requested_slice_count=4 if include_adk else 3,
        architecture_track="polyglot_adk_mcp",
        include_adk=include_adk,
    )


# ===========================================================================
# Phase 1: Lean Contract Lock -> HITL Plan Review Gate
# ===========================================================================
theme_pack = requested_theme_pack
ux_archetype = requested_ux_archetype
preseed_info = {
    "seeded_node_modules": False,
    "seeded_mcp_ui_node_modules": False,
    "node_modules_status": "resumed",
    "probe": {},
}
wave_topology_summary = ""
p1_commit_sha = "resumed"

if resume_from in ("build", "polish"):
    ckpt = load_plan_checkpoint()
    if ckpt:
        if not explicit_include_cuj_research and "include_cuj_research" in ckpt:
            include_cuj_research = bool(ckpt["include_cuj_research"])
        if not explicit_include_adk and "include_adk" in ckpt:
            include_adk = bool(ckpt["include_adk"])
        if not explicit_include_open_data and "include_open_data" in ckpt:
            include_open_data = bool(ckpt["include_open_data"])
        if not explicit_gen_demo_script and "generate_demo_script" in ckpt:
            generate_demo_script = bool(ckpt["generate_demo_script"])
        theme_pack = str(ckpt.get("theme_pack") or theme_pack)
        ux_archetype = str(ckpt.get("ux_archetype") or ux_archetype)
        active_model_id = str(ckpt.get("active_model_id") or active_model_id)
        active_slice_schedule = ckpt.get("active_slice_schedule")
        wave_topology_summary = str(ckpt.get("wave_topology_summary") or "")
        preseed_info = ckpt.get("preseed_info") or preseed_info
        p1_commit_sha = str(ckpt.get("p1_commit_sha") or "resumed")
    if not isinstance(active_slice_schedule, dict) or not active_slice_schedule.get("slices"):
        active_slice_schedule = build_fixed_polyglot_schedule()
    active_slice_status = {s["id"]: ("done" if resume_from == "polish" else "pending") for s in active_slice_schedule["slices"]}
    if not wave_topology_summary:
        wave_topology_summary = " -> ".join(
            f"W{w['wave']}[{' || '.join(w['slice_ids'])}]"
            for w in active_slice_schedule["waves"]
        )
    human_plan_sha, _ = commit_paths_in_python(["docs"], "docs: apply human plan review edits before build")
    tlog(
        f"Resuming workflow at '{resume_from}' from approved Phase 1 contract "
        f"(include_cuj_research={include_cuj_research}, include_adk={include_adk}, include_open_data={include_open_data}, theme={theme_pack}, "
        f"slices={active_slice_schedule['total_slices']}, waves={wave_topology_summary}, docs_commit={human_plan_sha})",
        "ok",
    )
else:
    phase("🔍 1. CUJ Discovery & Lean Contract Lock")
    p1_start = time.monotonic()
    p1_started_at = now_clock()
    write_stage_meta("ideate" if include_cuj_research else "plan", current_slice=0, completed_slices=0, total_slices=0)
    tlog(
        f"Starting Phase 1 (CUJ Discovery & Lean Contract Lock) for '{app_name}' "
        f"(include_cuj_research={include_cuj_research}, include_adk={include_adk}, include_open_data={include_open_data}, "
        f"plan_review_gate={plan_review_gate}, interactive_checkpoint={interactive_checkpoint})",
        "start",
    )

    preseed_info = seed_polyglot_foundations(requested_theme_pack)
    probe_summary = preseed_info.get("probe") or {}
    tlog(
        f"Pre-seeded polyglot scaffold (node_modules={preseed_info.get('node_modules_status')}, "
        f"provider={probe_summary.get('provider', 'unknown')}, model={active_model_id}, "
        f"live_ready={probe_summary.get('live_ready', False)})",
        "ok" if preseed_info.get("seeded_node_modules") else "info",
    )

    active_slice_schedule = build_fixed_polyglot_schedule()
    active_slice_status = {s["id"]: "pending" for s in active_slice_schedule["slices"]}
    wave_topology_summary = " -> ".join(
        f"W{w['wave']}[{' || '.join(w['slice_ids'])}]"
        for w in active_slice_schedule["waves"]
    )

    cuj_blueprint_text = ""
    cuj_source = "disabled"
    if cuj_blueprint_file.is_file():
        try:
            cuj_blueprint_text = cuj_blueprint_file.read_text(encoding="utf-8").strip()
        except OSError:
            cuj_blueprint_text = ""
    if cuj_blueprint_text:
        cuj_source = "existing"
        tlog("Reusing existing docs/CUJ_BLUEPRINT.md (0s CUJ discovery overhead)", "ok")
        set_stage_worker(
            "cuj-researcher",
            stage="ideate",
            status="done",
            activity="Reused docs/CUJ_BLUEPRINT.md",
            role="subagent",
            display_name="cuj-researcher",
        )
    elif include_cuj_research:
        cuj_start = time.monotonic()
        set_stage_worker(
            "cuj-researcher",
            stage="ideate",
            status="working",
            activity="Researching As-Is friction & To-Be CUJ",
            role="subagent",
            tool_name="search_web",
            display_name="cuj-researcher",
        )
        write_stage_meta(
            "ideate",
            slice_schedule=active_slice_schedule,
            slice_status_by_id=active_slice_status,
            current_wave=0,
            stages_override={"ideate": "working", "plan": "pending"},
        )
        cuj_prompt = (
            "[vibe-role: cuj-researcher]\n"
            f"Research the top As-Is vs. To-Be Agentic CUJ blueprint for '{app_name}'.\n"
            f"Use case / Personas: {app_idea}\n"
            f"Locked scoping decisions:\n{decisions_json}\n\n"
            f"Gold-standard reference exemplar (read first if helpful for format & rigor): {cuj_exemplar_path}\n"
            + (f"Optional Phase 0 notes:\n{precomputed_research}\n\n" if precomputed_research else "\n")
            + "Research how citizens actually navigate this today in Alberta / Canada (or the target jurisdiction in the prompt) using search_web across official government domains (alberta.ca, wcb.ab.ca, afsc.ca, albertahealthservices.ca, canada.ca, municipal portals). "
            "Surface concrete portals, form codes, statutory clocks, fees, core traps/deadlocks, an As-Is vs. To-Be Value Stream Baseline (active touch minutes, calendar wait days, agency handoffs, duplicate fields re-keyed, first-time-right rework trap prevented, and preserved statutory guardrails), and honest jurisdictional boundaries (identifying cross-ministry/federal steps needing printable paper forms and human/in-person steps needing appointments or professional review). "
            "Then synthesize the To-Be Agentic CUJ mapped to Wave 1 -> Wave 2+ topological execution (depends_on, emitted_artifacts, execution_mode, assigned_actor), 3-5 mock FastAPI endpoints, a plain-language citizen glossary (no bare acronyms), Hero UI Payoff, and Recommended Anti-Scope. "
            "If multiple personas are present in the prompt, cover each briefly plus a compact '1 Engine, N Personas' Cheat Sheet table and recommend the lead persona. "
            "Return the complete Markdown blueprint in `blueprint_markdown` (zero em-dashes) via the finish tool."
        )
        cuj_res = await agent(
            cuj_prompt,
            schema=CUJ_RESEARCH_SCHEMA,
            role="CUJ & As-Is Researcher",
            type_name="cuj-researcher",
            model="inherit",
        )
        raw_md = str(cuj_res.get("blueprint_markdown") or "").replace("\u2014", " - ").strip()
        if raw_md:
            cuj_blueprint_file.parent.mkdir(parents=True, exist_ok=True)
            cuj_blueprint_file.write_text(raw_md + "\n", encoding="utf-8")
            cuj_blueprint_text = raw_md
            cuj_source = "researched"
        cuj_secs = time.monotonic() - cuj_start
        set_stage_worker(
            "cuj-researcher",
            stage="ideate",
            status="done",
            activity=f"Locked CUJ ({cuj_res.get('key_graph_pattern', 'Agentic DAG')})",
            role="subagent",
            display_name="cuj-researcher",
        )
        tlog(
            f"Phase 1A CUJ discovery complete in {format_duration(cuj_secs)} "
            f"(lead={cuj_res.get('lead_persona', 'primary')}, pattern={cuj_res.get('key_graph_pattern', 'DAG')}, "
            f"payoff={cuj_res.get('hero_ui_payoff', '')[:80]})",
            "ok",
        )

    set_stage_worker(
        "architect-spec-writer",
        stage="plan",
        status="working",
        activity="Locking docs/SPEC.md & STATE_CONTRACT",
        role="subagent",
        tool_name="write_file",
        display_name="agent-architect",
    )
    write_stage_meta(
        "plan",
        slice_schedule=active_slice_schedule,
        slice_status_by_id=active_slice_status,
        current_wave=0,
        stages_override={"ideate": "done", "plan": "working"},
    )

    adk_contract_line = (
        "- Slice 2 (alberta-direct/, port 8081): ADK 2.x google.adk.workflow.Workflow with sequential stage-gated conditional routing "
        "(START -> workflow_planner -> END during 'research' and 'plan_review' turns, and -> ministry_executor ONLY when "
        "executing an approved plan after the HITL Consent Gate) using BuiltInPlanner(include_thoughts=True), "
        "AgentTool-isolated google_search researcher with a 4-tier jurisdictional domain guide (Provincial alberta.ca, Crown/Agencies wcb.ab.ca/afsc.ca/albertahealthservices.ca, Federal canada.ca, Municipal edmonton.ca/calgary.ca/reddeer.ca; 1-2 domains per sub-query), "
        "canonical session.state['citizen_profile'] ('Tell It Once' entity store) + session.state['emitted_artifacts'], "
        "enriched WorkflowPlan DAG schema (depends_on, wave, execution_mode: auto_api|hitl_consent|manual_in_person|professional_review, assigned_actor, required_inputs, emitted_artifacts), "
        "lazy OpenAPIToolset reading http://127.0.0.1:8000/openapi.json (ZERO hardcoded ministry wrappers), "
        "before_tool_callback native HITL request_confirmation on mutating prefixes (update_, submit_, register_, apply_, disburse_, book_), "
        "and after_tool_callback syncing citizen_profile, emitted_artifacts, and {'audit_receipts': [receipt]} to /workflow-state.\n"
        if include_adk
        else ""
    )
    open_data_line = (
        "1 live public Alberta Open Data proxy (GET /open-data/live), and "
        if include_open_data
        else "(no external live Open Data proxy required on Pass 1), and "
    )
    cuj_block = (
        "AUTHORITATIVE CUJ BLUEPRINT (from docs/CUJ_BLUEPRINT.md - map its As-Is traps, Wave DAG, mock FastAPI routes, "
        "paper-form seams, human appointment steps, plain-language glossary, and Hero UI Payoff directly into docs/SPEC.md and docs/STATE_CONTRACT.json):\n"
        f"{cuj_blueprint_text[:10000]}\n\n"
        if cuj_blueprint_text
        else ""
    )
    research_block = (
        f"Optional public-data citations from Phase 0:\n{precomputed_research}\n\n"
        if precomputed_research
        else "Public-data citations: use official public URLs grounded in docs/CUJ_BLUEPRINT.md (or matching alberta.ca / canada.ca program URLs).\n\n"
    )
    port_map_desc = "(:8000, :8081, :3000, stdio MCP)" if include_adk else "(:8000, :3000, stdio MCP)"

    spec_prompt = (
        "[vibe-role: architect-spec-writer]\n"
        f"Execute Phase 1 Lean Contract Lock for '{app_name}' in {workspace_dir}.\n"
        f"Use case / Personas: {app_idea}\n"
        f"Verified Gemini Model: {active_model_id} (never hardcode in committed code; read os.getenv('MODEL_ID'))\n"
        f"Locked scoping decisions:\n{decisions_json}\n\n"
        f"Reference Skills & Official GoA DESIGN.md: {ui_skill_path}, {ui_design_md_path}, {adk_skill_path}, {mcp_skill_path}\n"
        f"- Preferred Alberta Theme Pack: '{requested_theme_pack}'\n"
        f"- Preferred UX Archetype: '{requested_ux_archetype}'\n\n"
        f"{cuj_block}"
        f"{research_block}"
        "FIXED 4-SLICE ARCHITECTURE ('One Brain, Two Surfaces, Explicit Demo + Live Modes'):\n"
        "- Slice 1 (backend/, port 8000): Shared FastAPI server holding in-memory CITIZEN_STATE (including plan_status, messages[] chat history, active_cases[] list, and appointments[]), GET /api/health (reporting live_ready + adk_reachable), "
        "GET/POST /workflow-state, POST /workflow/run (invoking live ADK :8081 supporting the 3-stage citizen flow: 'research' initial research & checklist asking whether to build a plan, 'plan_review' turning that list into structured steps for UI review without mutating anything, and 'execution' only after approval, plus 'chat' for quick Q&A; surfacing clear error status rather than silently faking agent success), "
        "POST /webhook/proactive-trigger, POST /consent/approve invoking actual idempotent ministry handlers directly and syncing active_cases[], POST /appointments/book for steps/items requiring in-person or human interaction, POST /paper-form/select when the citizen prefers a pre-populated printable paper form to mail to another provincial ministry or federal department instead of sending data electronically, POST /conflicts/resolve, POST /reset, "
        f"{open_data_line}"
        "3-5 mocked transactional ministry endpoints guarded by API-side _verify_consent_grant (HTTP 403) with rich OpenAPI docstrings at /openapi.json. All citizen-facing strings spell out full provincial program/agency names (no bare acronyms).\n"
        f"{adk_contract_line}"
        "- Slice 3 (frontend/, port 3000): Official GoA Citizen Web Portal (`alberta-direct` theme pack + scoped `.goa-*` components + bundled `/goa-brand/alberta-shield.svg` & `/goa-brand/alberta-wordmark.svg`) "
        "with an EXPLICIT `Demo | Live` header switch (`mode-fixture-button`, `mode-live-button`): Demo Mode runs 100% self-contained from docs/STATE_CONTRACT.json example data; "
        "Live Mode connects directly to :8000 and :8081 with clear status/error visibility (ZERO silent fake fallback). "
        "Full Pass-1 workspace: **`Home`** (`nav-home`) acts as a calm, verified **request/response agent chat interface** (with Verified Account + Acting-For Delegate toggle and compact amber Proactive Next Step card) following a 3-stage flow: "
        "(1) **Research & Advise** stays centered in chat, showing what the agent found, listing what needs to be done with official source links, and asking whether the citizen wants to build a plan (`build-plan-btn`) without executing anything yet; "
        "(2) **Build Plan & Review in UI** dynamically alters into the **`40/60` Split View** when the citizen asks to build the plan (or clicks `Build My Plan` / `Review & Start`), presenting the structured steps in a **Review Your Plan** state before anything runs; "
        "(3) **Approve & Execute** runs ministry actions only after explicit citizen approval. "
        "**`Active Cases`** (`nav-active-cases`) renders a **collapsible list of active cases** (`active_cases[]`) expandable inline to show full case details, steps, approval gates, and receipts; "
        "every item or step requiring an in-person visit or human interaction offers a **`Make an Appointment`** option (`book-appointment-btn` / `confirm-appointment-btn`, synced to `POST /appointments/book` in Live Mode and local state in Demo Mode); "
        "every step suggesting sending data to another provincial ministry or federal department also offers a **`View Printable Paper Form`** option (`paper-form-btn` / `print-paper-form-btn` / `choose-paper-mail-btn`) opening a print-ready pre-populated paper form modal with mailing address, signature lines, and `I Will Mail This Myself` choice so the citizen never has to send data electronically; "
        "plain-language citizen copy with NO bare acronyms, multilingual EN/FR + Web Speech API voice, multipart FormData upload, collapsible AI Thinking strip, 4-state workflow cards, Citizen Approval Gate above y=700px, "
        "3-tab Receipts/QR Handoff Pass/Connected Assistant proof, Policy & Data Minimization Audit drawer, My Data & Conflicts radio resolver, official `.ab-footer`, 0px mobile overflow at 390px, and Alt+R Reset Demo.\n"
        "- Slice 4 (alberta-gov-plugin/, stdio MCP + ui://alberta-workflow/flow): Deliverable SEP-1865 AGY MCP App plugin with official Alberta Shield logo (`assets/logo.svg`), "
        "scenario-agnostic outer tools (run_citizen_workflow, approve_pending_action, show_workflow_status) returning plain-language summaries without bare acronyms, MIME text/html;profile=mcp-app, "
        "single-file HTML bundle via @modelcontextprotocol/ext-apps + vite-plugin-singlefile using app.callServerTool().\n\n"
        "Create ONLY these 2 contract files (zero em-dashes, do NOT write docs/DESIGN.md, docs/SLICES.md, or app code yet; docs/FEEDBACK.md already exists):\n"
        f"1. docs/SPEC.md (STRICTLY <= 90 lines): Port map {port_map_desc}, locked personas & constraints, exact 3-5 mocked ministry FastAPI routes "
        "(with _verify_consent_grant HTTP 403 guard), POST /appointments/book, POST /paper-form/select, POST /conflicts/resolve, POST /workflow/run live ADK 3-stage request/response behavior (`response_type: 'research' | 'plan_review' | 'execution' | 'chat'`), "
        + ("optional GET /open-data/live proxy, " if include_open_data else "")
        + ("ADK 2.x Workflow & OpenAPIToolset contract, " if include_adk else "")
        + "scenario-agnostic MCP tool list, official GoA theme & `alberta_direct_workspace` layout summary (Home 3-stage chat: Research & Advise -> Build Plan & Review in 40/60 Split UI -> Approve & Execute; Active Cases collapsible list; Make an Appointment option on in-person/human steps; View Printable Paper Form option on cross-ministry/federal data-sharing steps; plain-language copy with NO bare acronyms; 1280x720 projector legibility, html 16px / body >= 15px, zero sub-12px badges, zero internal L3/L4/L5 labels), "
        "explicit Demo Mode vs Live Mode rules, Real vs. Mocked ledger boundary, and <= 22 core data-testid hooks (nav-home, nav-active-cases, nav-conflicts, home-chat-input, home-chat-submit, build-plan-btn, proactive-launch-cta, proactive-trigger-btn, consent-approve-btn, paper-form-btn, print-paper-form-btn, choose-paper-mail-btn, book-appointment-btn, confirm-appointment-btn, citizen-time-saved-strip, vsm-sawtooth-map, receipts-drawer-toggle, audit-drawer-toggle, tool-trace-card, demo-reset-btn, mode-live-button, mode-fixture-button).\n"
        "2. docs/STATE_CONTRACT.json: Complete valid JSON matching the shared GET /workflow-state & ui://alberta-workflow/flow contract AND serving as the rich self-contained Demo Mode scenario payload "
        "(session_id, plan_status, persona, acting_as, personas[], citizen_profile canonical 'Tell It Once' entity store with source/verified_fields[] containing key/label/masked_value/verified/shared_with[], emitted_artifacts dict mapping Wave 1 artifact keys to reference IDs, proactive_next_step, metrics, value_stream (As-Is vs. To-Be rollup with as_is/to_be {touch_minutes, wait_days, portal_handoffs, fields_retyped, flow_efficiency_pct}, savings {touch_minutes_saved, wait_days_saved, fields_eliminated, handoffs_eliminated, statutory_guardrails_preserved, citizen_plain_summary}, bottleneck_boundary, rework_traps_prevented[]), thoughts[], messages[] for Home request/response chat, demo_chat_replies[] including a Turn-1 'research' reply listing what needs to be done with offer_plan_build: true staying in centered chat AND a Turn-2 'plan_review' reply converting that list into DAG steps[] and expanding the 40/60 split for UI review, "
        "detail_view with kind/title/summary/items[] (each item supporting requires_human_interaction/appointment_options/appointment), active_case_id, active_cases[] containing 2-3 realistic active cases each with id/case_number/title/summary/status/updated_at/acting_as/steps[]/value_stream/pending_consent/qr_express_pass/audit_receipts[], "
        "top-level steps[] synced to active case with id/wave/depends_on/agency/jurisdiction/action/execution_mode ('auto_api'|'hitl_consent'|'manual_in_person'|'professional_review')/assigned_actor/required_inputs/emitted_artifacts/status/shares_data_externally/paper_form/requires_human_interaction/appointment_options/appointment/boundary_reason/policy_citation/receipt_id/vsm (where vsm has step_class: 'value_add'|'statutory_guardrail'|'eliminated_waste', as_is_touch_minutes, to_be_touch_minutes, as_is_wait_days, to_be_wait_days, paper_mail_wait_days, fields_reused, handoff_agency, rework_trap_prevented; and every cross-ministry or federal data-sharing step includes a populated paper_form object with form_code, form_title, recipient_agency, mailing_address, prefilled_fields[], enclosures[], instructions, chosen_paper_mail), appointments[], "
        "pending_consent with required/tool_name/masked_pii, conflicts[] with id/field_label/options/affected_services/resolved, data_minimization with shared[]/withheld[], "
        "qr_express_pass with enabled/pass_code/registry_checklist, audit_receipts[], open_data_snapshot, honest_boundaries[], real_vs_mocked[], path_to_real). "
        "IMPORTANT: Every citizen-facing title, agency name, step action, message, and summary in docs/STATE_CONTRACT.json MUST spell out full provincial program/ministry names in plain language and avoid bare acronyms!\n\n"
        "Verify docs/STATE_CONTRACT.json parses as valid JSON: python3 -m json.tool docs/STATE_CONTRACT.json\n"
        "Do NOT run git commit (committed deterministically in Python right after you finish).\n"
        f"{SHARED_HYGIENE}"
    )

    spec_res = await agent(
        spec_prompt,
        schema=CONTRACT_LOCK_SCHEMA,
        role="Architect & Contract Writer",
        type_name="self",
        model="inherit",
    )

    theme_pack = str(spec_res.get("theme_pack") or requested_theme_pack).strip().lower()
    if theme_pack not in VALID_THEME_PACKS:
        theme_pack = requested_theme_pack

    ux_archetype = str(spec_res.get("ux_archetype") or requested_ux_archetype).strip().lower()
    if ux_archetype not in VALID_UX_ARCHETYPES:
        ux_archetype = requested_ux_archetype

    vsm_rollup_summary = {}
    state_contract_path = Path(workspace_dir) / "docs" / "STATE_CONTRACT.json"
    if vsm_metrics is not None and state_contract_path.is_file():
        try:
            vsm_rollup_summary = vsm_metrics.normalize_state_contract_file(state_contract_path)
            if vsm_rollup_summary:
                as_is_v = vsm_rollup_summary.get("as_is") or {}
                to_be_v = vsm_rollup_summary.get("to_be") or {}
                tlog(
                    "Normalized docs/STATE_CONTRACT.json value_stream rollup "
                    f"(touch {as_is_v.get('touch_minutes', 0)}m -> {to_be_v.get('touch_minutes', 0)}m, "
                    f"wait {as_is_v.get('wait_days', 0)}d -> {to_be_v.get('wait_days', 0)}d, "
                    f"flow_eff {as_is_v.get('flow_efficiency_pct', 0)}% -> {to_be_v.get('flow_efficiency_pct', 0)}%)",
                    "ok",
                )
        except Exception as exc:
            tlog(f"Value stream normalization skipped cleanly ({exc})", "warn")

    p1_commit_sha, _ = commit_paths_in_python(
        [".gitignore", ".env.example", "docs", "frontend/src/styles", "frontend/public/goa-brand"],
        "docs: lock lean contract and shared state schema",
    )

    save_plan_checkpoint(
        {
            "architecture_track": "polyglot_adk_mcp",
            "include_cuj_research": include_cuj_research,
            "cuj_source": cuj_source,
            "cuj_blueprint_ready": bool(cuj_blueprint_text),
            "include_adk": include_adk,
            "include_open_data": include_open_data,
            "generate_demo_script": generate_demo_script,
            "theme_pack": theme_pack,
            "ux_archetype": ux_archetype,
            "active_model_id": active_model_id,
            "active_slice_schedule": active_slice_schedule,
            "wave_topology_summary": wave_topology_summary,
            "preseed_info": preseed_info,
            "p1_commit_sha": p1_commit_sha,
        }
    )

    set_stage_worker(
        "architect-spec-writer",
        stage="plan",
        status="done",
        activity="Contract locked (SPEC.md & STATE_CONTRACT)",
        role="subagent",
        display_name="agent-architect",
    )

    p1_secs = time.monotonic() - p1_start
    phase_timings.append(("🔍 1. CUJ Discovery & Contract Lock", p1_started_at, now_clock(), p1_secs))
    tlog(
        f"Phase 1 complete in {format_duration(p1_secs)} "
        f"(cuj_source={cuj_source}, include_adk={include_adk}, include_open_data={include_open_data}, theme={theme_pack}, "
        f"spec={spec_res['spec_line_count']} lines, state_json_valid={spec_res['state_json_valid']}, commit={p1_commit_sha})",
        "ok",
    )

    if plan_review_gate:
        phase("✋ HITL Plan Review Gate (Ready for Human Approval)")
        write_stage_meta(
            "plan",
            slice_schedule=active_slice_schedule,
            slice_status_by_id=active_slice_status,
            current_wave=0,
            stages_override={"ideate": "done", "plan": "done"},
            gate="plan_review_gate",
        )
        cuj_doc_line = "  - `docs/CUJ_BLUEPRINT.md`\n" if cuj_blueprint_text else ""
        vsm_gate_line = ""
        if vsm_rollup_summary:
            _as = vsm_rollup_summary.get("as_is") or {}
            _tb = vsm_rollup_summary.get("to_be") or {}
            vsm_gate_line = (
                f"- **Value Stream Delta**: Touch `{_as.get('touch_minutes', 0)}m -> {_tb.get('touch_minutes', 0)}m` | "
                f"Wait `{_as.get('wait_days', 0)}d -> {_tb.get('wait_days', 0)}d` | "
                f"Flow Efficiency `{_as.get('flow_efficiency_pct', 0)}% -> {_tb.get('flow_efficiency_pct', 0)}%`\n"
            )
        plan_gate_md = (
            f"## ✋ HITL Plan Review Gate: {app_name}\n\n"
            f"- **Stack**: `polyglot_adk_mcp` | **CUJ Discovery**: `{cuj_source}` | **Include ADK**: `{include_adk}` | **Open Data Proxy**: `{include_open_data}`\n"
            f"- **Model**: `{active_model_id}` | **Theme**: `{theme_pack}` (`{ux_archetype}`)\n"
            f"{vsm_gate_line}"
            f"- **Fixed Wave 1 Topology**: `{active_slice_schedule['total_slices']}` parallel slices (`{wave_topology_summary}`)\n"
            "- **Locked Contract Files to Review / Edit**:\n"
            f"{cuj_doc_line}"
            "  - `docs/SPEC.md`\n"
            "  - `docs/STATE_CONTRACT.json`\n\n"
            "**Next Step**: Present `plan_review.md` (`RequestFeedback: true`) to the user. Once approved (or after applying edits to `docs/*`), resume Phase 2 by re-running `vibe_sprint_workflow.py` with `\"resume_from\": \"build\"`.\n"
        )
        paused_result = {
            "status": "paused_at_plan_review_gate",
            "app_name": app_name,
            "architecture_track": "polyglot_adk_mcp",
            "include_cuj_research": include_cuj_research,
            "cuj_source": cuj_source,
            "cuj_blueprint_ready": bool(cuj_blueprint_text),
            "include_adk": include_adk,
            "include_open_data": include_open_data,
            "model_id": active_model_id,
            "theme_pack": theme_pack,
            "ux_archetype": ux_archetype,
            "total_slices": active_slice_schedule["total_slices"],
            "wave_topology": wave_topology_summary,
            "checkpoint_file": str(checkpoint_file),
            "next_resume_from": "build",
            "elapsed_secs": round(time.monotonic() - sprint_start, 1),
        }
        log(plan_gate_md)
        print(plan_gate_md)

# ===========================================================================
# Phase 2: Fixed 4-Way Parallel Build + Progressive Boot + 3s DOM Check
# ===========================================================================
build_runtime = {
    "preview_booted": False,
    "preview_ok": False,
    "preview_url": "http://127.0.0.1:3000",
    "backend_ok": False,
    "backend_url": "http://127.0.0.1:8000",
    "adk_ok": not include_adk,
    "adk_url": "http://127.0.0.1:8081",
    "mcp_ok": False,
    "mcp_report": {},
    "mcp_verdict": "⚠️ NOT RUN",
    "health_ok": False,
    "health_payload": {},
    "css_ok": False,
    "css_info": {},
    "css_assert_verdict": "⚠️ NOT RUN",
    "dom_check_verdict": "⏭️ NOT RUN",
}
all_slice_results = []
live_smoke_status = "unknown"
p2_commit_sha = "uncommitted"

if paused_result is not None:
    pass
elif resume_from == "polish":
    st_ok, st_info = manage_live_preview("status", service="all")
    build_runtime["preview_booted"] = st_ok
    build_runtime["preview_ok"] = bool(st_info.get("frontend_alive")) or st_ok
    build_runtime["preview_url"] = st_info.get("frontend_url") or build_runtime["preview_url"]
    build_runtime["backend_ok"] = bool(st_info.get("backend_alive"))
    build_runtime["backend_url"] = st_info.get("backend_url") or build_runtime["backend_url"]
    build_runtime["adk_ok"] = bool(st_info.get("adk_alive")) if include_adk else True
    build_runtime["adk_url"] = st_info.get("adk_url") or build_runtime["adk_url"]
    if build_runtime["backend_ok"]:
        h_ok_p, h_pay_p = fetch_local_health(build_runtime["backend_url"])
        build_runtime["health_ok"] = h_ok_p
        build_runtime["health_payload"] = h_pay_p
    css_ok_p, css_info_p = assert_polyglot_frontend_css()
    build_runtime["css_ok"] = css_ok_p
    build_runtime["css_info"] = css_info_p
    build_runtime["css_assert_verdict"] = (
        f"✅ PASS (`{css_info_p.get('sample_file', 'frontend/dist')}`)"
        if css_ok_p
        else f"⚠️ WARN ({css_info_p.get('reason', 'check frontend CSS')})"
    )
    mcp_ok_p, mcp_rep_p = run_mcp_plugin_verification(build_runtime["backend_url"])
    build_runtime["mcp_ok"] = mcp_ok_p
    build_runtime["mcp_report"] = mcp_rep_p
    build_runtime["mcp_verdict"] = (
        f"✅ PASS (tools={mcp_rep_p.get('tools', [])})"
        if mcp_ok_p
        else f"⚠️ WARN ({'; '.join(mcp_rep_p.get('errors', [])[:2])})"
    )
    tlog(
        f"Skipped Phase 2 (resume_from='polish'); live status: web={build_runtime['preview_url']}, "
        f"api={build_runtime['backend_url']}, adk={build_runtime['adk_url'] if include_adk else 'SKIPPED'}",
        "info",
    )
else:
    phase(f"⚡ 2. Parallel Build ({active_slice_schedule['total_slices']} Slices / Progressive Boot)")
    p2_start = time.monotonic()
    p2_started_at = now_clock()
    tlog(
        f"Starting Phase 2 Parallel Build for '{app_name}': {wave_topology_summary}",
        "start",
    )

    fe_install_note = (
        "- frontend/node_modules (React 19, Vite, Tailwind v4, lucide-react, mermaid, @abgov/design-tokens) is ALREADY pre-seeded! Do NOT run npm install unless a required package is truly missing.\n"
        if preseed_info.get("seeded_node_modules")
        else "- Install frontend deps with: npm --prefix frontend install --prefer-offline --no-audit --no-fund\n"
    )
    mcp_ui_install_note = (
        "- alberta-gov-plugin/ui/node_modules (@modelcontextprotocol/ext-apps, vite, vite-plugin-singlefile) is ALREADY pre-seeded! Do NOT run npm install unless missing.\n"
        if preseed_info.get("seeded_mcp_ui_node_modules")
        else "- Install MCP UI deps with: npm --prefix alberta-gov-plugin/ui install --prefer-offline --no-audit --no-fund\n"
    )

    UI_CRAFT_CONTRACT = (
        f"{fe_install_note}"
        f"- Put `@import \"tailwindcss\";` followed immediately by `@import \"./styles/themes/{theme_pack}.css\";` in `frontend/src/index.css` so Tailwind v4 `@theme inline` tokens (`bg-alberta-navy`, `bg-emerald-tint`, `bg-amber-tint`, `border-warm-amber`, `bg-sky-tint`, `bg-indigo-ai-tint`, etc.) AND scoped official `.goa-*` components (`.goa-callout`, `.goa-button`, `.goa-table`, `.ab-skiplinks`, `.ab-footer`) compile cleanly together! ENFORCE `html {{ font-size: 16px; }}` with `body {{ font-size: 15px; }}`!\n"
        "- OFFICIAL GOA BRANDING: Official Alberta SVG assets are ALREADY pre-seeded in `frontend/public/goa-brand/`: render BOTH `/goa-brand/alberta-shield.svg` and `/goa-brand/alberta-wordmark.svg` (switching to `/goa-brand/alberta-wordmark-dark.svg` in dark mode) alongside the service title in the top bar, plus the wordmark in `.ab-footer`, paired with the slim `Alpha` prototype strip.\n"
        "- STRICTLY DISALLOW sub-12px classes (`text-[11px]`, `text-[10px]`, `text-[9px]`) anywhere in JSX/CSS; smallest allowed badge/label class is `text-xs` / `text-label-sm` (12px at 16px root).\n"
        "- AUTHENTIC CITIZEN-FACING COPY (NO BARE ACRONYMS): Spell out full provincial program, agency, and service names in plain language everywhere citizens read them (e.g. 'Alberta Health Care Insurance Plan' instead of bare 'AHCIP', 'Assured Income for the Severely Handicapped' instead of bare 'AISH', 'personal details' instead of 'PII', 'your approval' instead of 'HITL', 'Connected Assistant' instead of bare 'MCP'). Do NOT display internal rubric labels like 'L3 -> L4 -> L5', 'Level 3/4/5', or 'Ambition Ladder' badges/pills anywhere in the UI.\n"
        "- Projector legibility: body >= 15px, large tabular-nums KPIs (28-36px), primary CTAs >= 44px, ZERO raw emoji icons in chrome, ZERO nested Cardocalypse boxes, GoA sentence-case headings.\n"
    )

    def build_slice_prompt(slice_def, wave_def, open_feedback_text):
        """Build a tailored, ownership-safe prompt for one parallel slice worker."""
        sid = slice_def["id"]
        s_idx = slice_def["index"]
        s_kind = slice_def["kind"]
        w_num = wave_def["wave"]
        owned_csv = ", ".join(slice_def["owned_paths"])
        sibling_paths = []
        for peer in wave_def["slices"]:
            if peer["id"] != sid:
                sibling_paths.extend(peer["owned_paths"])
        sibling_guard = (
            f"- Sibling slices are running IN PARALLEL in Wave {w_num}; NEVER create, edit, or import from their owned paths: {', '.join(sibling_paths)}.\n"
            if sibling_paths
            else ""
        )
        feedback_block = (
            f"Active testing feedback from docs/FEEDBACK.md (address relevant items in your owned files):\n{open_feedback_text}\n\n"
            if open_feedback_text
            else ""
        )
        checks_block = "\n".join(f"  - {c}" for c in slice_def["acceptance_checks"])

        if s_kind == "fastapi_state":
            contracts_ref = "docs/SPEC.md and docs/STATE_CONTRACT.json"
            open_data_item = (
                "  6. **1 Live Public Alberta Open Data Proxy** (`GET /open-data/live` fetching from `open.alberta.ca`, `data.edmonton.ca`, `data.calgary.ca`, or `511.alberta.ca` with 4s timeout + clean cached fallback).\n"
                if include_open_data
                else "  6. *(Optional Open Data skipped on Pass 1)*: keep `open_data_snapshot` populated from `persona_seed.json`.\n"
            )
            adk_run_rule = (
                "  5. `POST /workflow/run` (and alias `POST /chat`) -> accepts `{ goal/message, intent?: 'research'|'build_plan'|'execute'|'chat', history?, persona_id, image_note?, allow_mock_fallback?: false }` (plus multipart `FormData` document upload route `POST /workflow/upload` for real `File` bytes). "
                "Calls the live ADK 2.x agent on `os.getenv('ADK_URL', 'http://127.0.0.1:8081')`, appends the citizen request and plain-language agent response (no bare acronyms!) into `CITIZEN_STATE['messages']`, and preserves the 3-stage citizen flow: "
                "`response_type: 'research'` (initial research findings + list of what needs to be done + `offer_plan_build: true` asking whether to build a plan, zero ministry writes), "
                "`response_type: 'plan_review'` (when the citizen asks to build the plan, converts the list into structured `steps[]` with `plan_status: 'awaiting_review'` and `paper_form` metadata on cross-ministry/federal steps for UI review without executing writes), "
                "`response_type: 'execution'` (only after approval), or `'chat'` for quick Q&A. Syncs any newly created or updated workflow into `active_cases[]`, and returns updated `CITIZEN_STATE` with `execution_mode: 'live_adk'`. "
                "If ADK `:8081` is unreachable or returns an error (and `allow_mock_fallback` is not explicitly true), return HTTP 503 JSON `{ error, execution_mode: 'adk_error', adk_url, detail }` so Live Mode NEVER silently pretends the agent ran!\n"
                if include_adk
                else "  5. `POST /workflow/run` (and alias `POST /chat`) -> accepts `{ goal/message, intent?: 'research'|'build_plan'|'execute'|'chat', history?, persona_id, image_note? }` (plus multipart `FormData` upload route `POST /workflow/upload`) following the 3-stage flow (`response_type: 'research' | 'plan_review' | 'execution' | 'chat'`, updating `plan_status`, `messages[]`, `steps[]`, and `active_cases[]`) and returns updated `CITIZEN_STATE` with `execution_mode: 'live_backend'`.\n"
            )
            kind_instructions = (
                "You own Slice 1 (`backend/`, port 8000): the Single Shared FastAPI Backend & Mock Ministry API Hub.\n"
                "- Create `backend/persona_seed.json` (seeding personas, `plan_status`, initial `messages[]`, 2-3 realistic `active_cases[]`, `paper_form` payloads on every cross-ministry or federal data-sharing step, citations, and initial state from `docs/STATE_CONTRACT.json`, spelling out all provincial program and ministry names in plain language without bare acronyms) and `backend/server.py` (FastAPI `app`).\n"
                "- Implement ALL required endpoints on `app`:\n"
                "  1. `GET /api/health` -> HTTP 200 JSON `{ status: 'ok', live_ready: true, adk_reachable: <quick 1.5s probe to ADK_URL or false>, agent_status: 'ready'|'adk_unreachable', provider, model_id }` (never `/healthz`).\n"
                "  2. `GET /workflow-state` -> returns live shared `CITIZEN_STATE` matching `docs/STATE_CONTRACT.json` (including `plan_status`, canonical `citizen_profile` 'Tell It Once' store, `emitted_artifacts`, `messages[]`, `detail_view`, `active_case_id`, `active_cases[]`, and synced top-level DAG `steps[]`/`pending_consent`). Also support `POST /workflow-state` (merging `citizen_profile`, `emitted_artifacts`, `{'audit_receipts': [receipt]}`, and state sync from ADK), `POST /conflicts/resolve` (`{ conflict_id, selected_value }`), and `POST /reset` (restores Scenario #1 cleanly for `Alt+R`).\n"
                "  3. `POST /webhook/proactive-trigger` -> simulates an upstream proactive life event updating `CITIZEN_STATE` (including `citizen_profile` + `active_cases[]` + `messages[]`) with `plan_status: 'awaiting_review'`, pending consent, and citations in plain language.\n"
                "  4. `POST /consent/approve` -> accepts `{ session_id?, case_id?, approved }` to approve or revoke `pending_consent` (masked personal details), issues an approved `consent_grant_id`, and executes approved steps in **deterministic topological waves** derived from `step.depends_on`: invoke actual idempotent `/ministries/*` handlers for Wave 1 (do NOT only mutate status flags in memory!), capture emitted reference IDs into `CITIZEN_STATE['emitted_artifacts']`, automatically unlock and hydrate Wave 2 handlers once upstream dependencies succeed, cleanly pause any `manual_in_person` or `professional_review` step (leaving its downstream dependents in `'waiting_on_dependency'` without blocking independent branches), mark completed steps with confirmation `receipt_id`, update `plan_status`, recalculate `CITIZEN_STATE['value_stream']` rollup from active `steps[].vsm`, sync the matching case inside `active_cases[]`, append to `audit_receipts`, and return updated `CITIZEN_STATE`.\n"
                "  4b. `POST /appointments/book` -> accepts `{ session_id?, case_id?, step_id, appointment_type, location, date_time, notes? }` for any step or detail item requiring an in-person visit or human interaction; creates a confirmation code, attaches `appointment` onto the matching step/item, appends to `appointments[]` and `audit_receipts`, updates `qr_express_pass` and `active_cases[]`, and returns updated `CITIZEN_STATE`.\n"
                "  4c. `POST /paper-form/select` -> accepts `{ session_id?, case_id?, step_id, delivery_method: 'paper_mail' }` when the citizen prefers printing and mailing a pre-populated paper form to another provincial ministry or federal department instead of sending data electronically; marks `step.paper_form.chosen_paper_mail = true`, sets `step.status = 'paper_form_ready'`, clears electronic transmission for that step, recalculates `CITIZEN_STATE['value_stream']` so `to_be.wait_days` honestly adds `step.vsm.paper_mail_wait_days` (and updates `flow_efficiency_pct` + `citizen_plain_summary`), appends a plain-language audit receipt (`'Citizen selected printable paper form to mail directly; no data transmitted electronically'`), syncs `active_cases[]`, and returns updated `CITIZEN_STATE`.\n"
                f"{adk_run_rule}"
                f"{open_data_item}"
                "  7. **3-5 Mocked Transactional Ministry Endpoints** (per `docs/SPEC.md`) with **rich, explicit FastAPI docstrings, Pydantic models, and descriptive operation IDs** (`update_*`, `submit_*`, `register_*`, `apply_*`, `verify_*`) so ADK's `OpenAPIToolset` auto-discovers them from `GET /openapi.json`. **SECURITY GUARD**: Every `/ministries/*` write route MUST enforce an API-side `_verify_consent_grant(consent_grant_id)` guard returning `HTTP 403` when `consent_grant_id` is missing or unapproved.\n"
                "- Configure explicit FastAPI CORS allowing `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:8081`, `http://127.0.0.1:8081`, `http://localhost:5173`, `http://127.0.0.1:5173`.\n"
                f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='fastapi_ready'.\n"
            )
            build_step = (
                "Step 3 - Verify Python syntax & FastAPI OpenAPI schema (single prefix-safe commands; do NOT leave uvicorn running - Python boots :8000 right after you finish):\n"
                "- python3 -m py_compile backend/server.py\n"
                "- Run a quick Python import/TestClient check verifying `GET /api/health`, `GET /workflow-state`, `GET /openapi.json` return HTTP 200, and a `/ministries/*` write without `consent_grant_id` returns HTTP 403.\n"
            )
        elif s_kind == "adk_agent":
            contracts_ref = f"docs/SPEC.md, docs/STATE_CONTRACT.json, and {adk_skill_path}"
            kind_instructions = (
                "You own Slice 2 (`alberta-direct/`, port 8081): the Scenario-Agnostic ADK 2.x Graph Workflow.\n"
                "- STRICT WAVE 1 SPEED RULE: Focus ONLY on: scaffold -> implement `Workflow` (`OpenAPIToolset` + HITL `before_tool_callback` + `after_tool_callback`) -> `py_compile` -> `smoke_test_adk_agent.py --soft-quota`. Do NOT write exhaustive pytest suites or run `agents-cli eval run` during Wave 1 (evals belong in optional `/vibe-e2e`).\n"
                "- Scaffold `alberta-direct/` using `CI=1 HOME=/tmp/vibe-acli-home agents-cli create alberta-direct --agent adk --deployment-target cloud_run --prototype --yes --skip-checks --output-dir .` (or write `alberta-direct/pyproject.toml` + `alberta-direct/app/agent.py` cleanly if `agents-cli` is unavailable). **ADC RULE**: Only override `HOME=/tmp/vibe-acli-home` for `agents-cli create`; preserve real `$HOME` and `GOOGLE_APPLICATION_CREDENTIALS` for all other commands so Vertex ADC does not fail with `DefaultCredentialsError`.\n"
                "- Build `alberta-direct/app/agent.py` strictly following the ADK 2.x pattern:\n"
                "  1. Outer graph: `google.adk.workflow.Workflow` with **sequential stage-gated conditional routing** (avoid deprecated `SequentialAgent`/`ParallelAgent`): `START -> workflow_planner`, then route conditionally to `END` when `workflow_plan.response_type` is `'research'`, `'plan_review'`, or `'chat'` (so the agent NEVER branches Plan Synthesizer to Consent and Executor in parallel and NEVER executes ministry tools during initial research or plan-building!), and route to `ministry_executor` ONLY when `workflow_plan.response_type == 'execution'` (after the citizen explicitly approved the plan/steps at the HITL Consent Gate).\n"
                "  2. Node 1 (`workflow_planner`, `LlmAgent`): reads `os.getenv('MODEL_ID')` and enforces `os.environ['GOOGLE_CLOUD_LOCATION'] = 'global'` when `MODEL_ID` starts with `gemini-4` or `gemini-3` (so stale regional shell vars like `us-central1` never 404 on Vertex AI), attaches `BuiltInPlanner(thinking_config=types.ThinkingConfig(include_thoughts=True))`, populates canonical `session.state['citizen_profile']` ('Tell It Once' entity store) from multimodal chat/voice/document/webhook intake via `citizen_profile_updates`, calls `alberta_policy_researcher` wrapped inside **`AgentTool`** (isolating `google_search` with a **4-tier jurisdictional domain allowlist**: Provincial `site:alberta.ca`, Crown/Agencies `site:wcb.ab.ca` / `site:afsc.ca` / `site:albertahealthservices.ca`, Federal `site:canada.ca`, Municipal `site:edmonton.ca` / `site:calgary.ca` / `site:reddeer.ca`, instructing targeted 1-2 domain sub-queries to avoid `400 INVALID_ARGUMENT` or degraded OR-chain results), and emits typed `output_schema=WorkflowPlan` with `output_key='workflow_plan'` enforcing the **3-Stage Citizen Flow**:\n"
                "     - **Stage 1 (`response_type: 'research'`)** *(Default on initial conversation)*: Do NOT execute or submit anything. Present plain-language findings from research with official links, list **what needs to be done** (`detail_items[]`), set `offer_plan_build: true`, and explicitly ask: *'Would you like me to build a step-by-step plan for you?'*\n"
                "     - **Stage 2 (`response_type: 'plan_review'`)** *(When the citizen says 'build the plan' / 'yes' / clicks Build My Plan)*: Turn the researched list into structured DAG `steps[]` where every step specifies `id`, `wave` (`1, 2, ...`), `depends_on: list[str]`, `execution_mode` (`'auto_api'`, `'hitl_consent'`, `'manual_in_person'`, or `'professional_review'`), `assigned_actor` (`'Alberta Direct'`, `'Citizen'`, `'Family Delegate'`, `'Caseworker'`, `'Registry Agent'`, `'Legal Advisor'`), `required_inputs: list[str]`, `emitted_artifacts: list[str]`, and optional `vsm` metadata (`step_class`, `as_is_touch_minutes`, `to_be_touch_minutes`, `as_is_wait_days`, `to_be_wait_days`, `paper_mail_wait_days`, `fields_reused`, `handoff_agency`, `rework_trap_prevented`); mark `requires_human_interaction: true` with `appointment_options` on `manual_in_person` / `professional_review` steps; mark `shares_data_externally: true` and populate `paper_form` with `form_code`, `form_title`, `recipient_agency`, `mailing_address`, `prefilled_fields`, `enclosures`, and `instructions` on EVERY step that sends data to another provincial ministry or federal department, and ask the citizen to **review the plan in the UI** before anything runs. Still ZERO mutating tool execution!\n"
                "     - **Stage 3 (`response_type: 'execution'`)** *(ONLY when the citizen has explicitly approved the plan or consent step)*: Route to `ministry_executor` to run approved actions in topological wave order.\n"
                "     - System instructions MUST direct the agent to spell out full provincial program and ministry names in plain language and NEVER use bare unexplained acronyms (`AHCIP`, `AISH`, `FOIP`, `WCB`, `CRA`, `PII`, `HITL`, `MCP`).\n"
                "  3. Node 2 (`ministry_executor`, `LlmAgent`): reads `{workflow_plan?}`, `{citizen_profile?}`, and `{emitted_artifacts?}` ONLY during `'execution'` turns, hydrates OpenAPI tool parameters from the canonical `citizen_profile` ('Tell It Once') and upstream Wave 1 reference IDs, executes approved steps in topological wave order derived from `depends_on` (pausing `manual_in_person` / `professional_review` steps and their dependents without blocking independent branches), dynamically discovers endpoints via **`OpenAPIToolset`** pointed at `os.getenv('BACKEND_URL', 'http://127.0.0.1:8000') + '/openapi.json'` (ZERO hardcoded ministry wrappers! Initialize lazily or gracefully tolerate offline `:8000` during parallel build), attaches `before_tool_callback` calling `tool_context.request_confirmation` on mutating prefixes (`update_`, `submit_`, `register_`, `apply_`, `disburse_`, `book_`) with masked personal details and a plain-language `hint` spelling out the full program/ministry name (no bare acronyms), and attaches `after_tool_callback` appending receipts to `tool_context.state['audit_receipts']`, recording emitted reference IDs in `tool_context.state['emitted_artifacts']`, and POSTing `citizen_profile`, `emitted_artifacts`, and `{\"audit_receipts\": [receipt]}` to `http://127.0.0.1:8000/workflow-state` where `receipt` MUST include a valid `policy_citation` URL (`https://...`), `execution_mode` (`'live'` or `'fixture'`), and `initiated_by` (non-fatal if `:8000` is still booting).\n"
                "  4. Export `root_agent`, `ministry_executor` (an `LlmAgent` suitable for `to_mcp_server()`, NOT `Workflow`), and `SMOKE_PROMPT`.\n"
                "- Guard GCP clients in `alberta-direct/app/fast_api_app.py` (try/except around `google.auth.default()` / Cloud Logging) and add `:3000` & `:8081` to `ALLOWED_ORIGINS`.\n"
                f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='adk_ready'.\n"
            )
            build_step = (
                "Step 3 - Verify Python syntax & fast ADK agent smoke check ONLY (single prefix-safe commands; do NOT run pytest suites, do NOT run `agents-cli eval run`, and do NOT start a server on :8000 or :8081 - Python boots `adk web --port 8081` right after you finish):\n"
                "- python3 -m py_compile alberta-direct/app/agent.py\n"
                f"- python3 {smoke_adk_script} --backend-dir alberta-direct --soft-quota\n"
            )
        elif s_kind == "citizen_portal":
            contracts_ref = f"docs/SPEC.md, docs/STATE_CONTRACT.json, {ui_skill_path}, and {ui_design_md_path}"
            kind_instructions = (
                "You own Slice 3 (`frontend/`, port 3000): the Official Government of Alberta Citizen Web Portal (`alberta_direct_workspace`).\n"
                f"{UI_CRAFT_CONTRACT}"
                "- Build a Vite + React 19 + TypeScript + Tailwind CSS v4 app in `frontend/` (with inline Alberta Provincial Shield data-URI SVG favicon in `frontend/index.html` so `/favicon.ico` never 404s).\n"
                "- EXPLICIT DEMO MODE vs LIVE MODE CONTRACT (CRITICAL):\n"
                "  - Render a clear segmented header toggle labeled **`Demo`** (`data-testid='mode-fixture-button'`) and **`Live`** (`data-testid='mode-live-button'`).\n"
                "  - **Demo Mode (`appMode === 'fixture'`)**: 100% self-contained interactive walkthrough driven by rich example scenario state imported/seeded from `docs/STATE_CONTRACT.json` (zero backend or agent dependency). Every action (Stage 1 research Q&A staying centered and offering `Build My Plan`, Stage 2 `Build My Plan` / `Review & Start` dynamically expanding to the 40/60 Split View in Review Your Plan state, Stage 3 Approve/Revoke, viewing/printing/selecting a Pre-Populated Paper Form on cross-ministry or federal data-sharing steps, multimodal submit, booking an appointment on in-person/human steps, expanding/approving items in Active Cases, conflict resolution, Save Receipt, Reset Demo) updates local Demo state cleanly so UX flows work instantaneously.\n"
                "  - **Live Mode (`appMode === 'live'`)**: Directly connected to FastAPI (`http://127.0.0.1:8000`) and ADK 2.x (`:8081`). Polls `GET /api/health` and `GET /workflow-state` (with inline **'Sync now'** button when paused) and sends real actions to `POST /workflow/run`, `POST /webhook/proactive-trigger`, `POST /consent/approve`, `POST /appointments/book`, `POST /paper-form/select`, `POST /conflicts/resolve`, `POST /workflow/upload`, and `POST /reset`. Display live status pills (`Backend :8000`, `Agent :8081`) and if either service is unreachable or returns an error (e.g. HTTP 503 `adk_error`), display a clear, actionable error banner with Retry + Switch to Demo buttons - NEVER silently fake Live responses using Demo fixture data!\n"
                "- FULL PASS-1 FEATURE CHECKLIST (mandatory on Pass 1):\n"
                "  - **Responsive Official Topbar (0px Mobile Overflow at 390x844)**: Include `.ab-skiplinks`, slim `.goa-service-strip` (`Alpha` prototype disclaimer), and sticky `<header>` (`flex-wrap lg:flex-nowrap h-auto lg:h-topbar-h py-2 lg:py-0 gap-2`) with BOTH official `/goa-brand/alberta-shield.svg` + `/goa-brand/alberta-wordmark.svg` (dark variant in dark mode), 3-view nav (`Home` `nav-home` | `Active Cases` `nav-active-cases` with live active-case count badge | `My Data & Conflicts` `nav-conflicts` with live conflict badge), `EN|FR` pill, `Voice` switch, `Call 310-0000` link, explicit **`Demo | Live`** toggle (`mode-fixture-button`, `mode-live-button`), Receipts drawer toggle (`audit-drawer-toggle`), Reset (`demo-reset-btn` + `Alt+R`), and Light/Dark toggle (`theme-toggle`). Add `max-w-full overflow-x-hidden` on the app shell.\n"
                "  - **View 1 - `Home` (`nav-home`): 3-Stage Request/Response Agent Chat -> Dynamic `40/60` Plan Review & Execution View**:\n"
                "    - Starts in a calm centered single-column chat layout (`max-w-2xl mx-auto`) with Verified Account pill + `Acting for: Myself / Delegate` switcher (`acting-for-toggle`), plain-language greeting, compact **Proactive Next Step card** (`.vibe-card-consent` amber left border) with primary **`Review & Start`** CTA (`data-testid='proactive-launch-cta'` / `proactive-trigger-btn`, visible above `y = 700px` at `1280x720`), **interactive request/response chat transcript** (`messages[]` showing citizen bubbles and plain-language agent response bubbles with clickable official source links and collapsible `indigo-ai-tint` AI Thinking strip), and bottom **Multimodal Chat Composer** (document attach sending real multipart `FormData`, text input `data-testid='home-chat-input'`, voice mic button with `.wave-bar-1..5` Web Speech API voice in/out + audio readback toggle, Send button `data-testid='home-chat-submit'`, and 2 starter chips: `preset-1` for an initial research question that stays centered and lists what needs to be done, and `preset-2` to build a step-by-step plan for UI review).\n"
                "    - **Stage 1 - Research & Advise (Stays Centered, Zero Execution)**: On initial questions or life-event descriptions (`response_type === 'research'` or `'chat'`), the agent replies in the centered single-column chat with plain-language research findings, a clear list of what needs to be done with official source links, and asks *'Would you like me to build a step-by-step plan for you?'* with an inline **`Build My Plan`** button (`data-testid='build-plan-btn'`). Nothing is executed or submitted yet.\n"
                "    - **Stage 2 & 3 - Dynamic `40/60` Plan Review & Execution Expansion**: Only when the citizen asks to build the plan (types *'build the plan'* or clicks **`Build My Plan`** -> `response_type === 'plan_review'`) OR clicks **`Review & Start`**, the `Home` view smoothly (`200ms`) alters into the **`40/60` Split Workspace** (`lg:grid-cols-[2fr_3fr]`): Left `40%` keeps the live continuous request/response chat thread, verified account strip, collapsible AI Thinking strip, uploaded document proofs, and multimodal chat composer; Right `60%` displays a clear **`Review Your Plan`** banner (*'Nothing has been sent yet. Review each step below before approving.'*) plus a calm plain-language **'What this saves you'** strip (`data-testid='citizen-time-saved-strip'`, driven by `value_stream.savings.citizen_plain_summary`, zero bare Lean acronyms like VSM/NNVA/NVA/%C&A!) followed by **Card A** (topological wave stepper `Wave 1 -> Wave 2` + optional live Mermaid DAG view built from `depends_on` + connected 4-state workflow cards from `steps[]`: `.vibe-step-auto` emerald for `auto_api`, `.vibe-step-consent` amber + `.animate-consent-dot` for `hitl_consent`, `.vibe-step-boundary` 2px dashed sky-blue for `manual_in_person` and `professional_review`, each displaying its `Wave N` badge, `assigned_actor` owner pill, `Requires` / `Unlocks` artifact chips from `required_inputs` / `emitted_artifacts`, and inline expandable Step Detail Strip), **Card B** (`.vibe-card-consent` amber `border-l-4` Citizen Approval & Safety Gate with a **'Your Verified Profile (Tell It Once)'** field-hydration summary from `citizen_profile` showing masked personal details and which ministries receive each field, `consent-approve-btn`, Revoke, AND **`View Printable Paper Form`** alternative for cross-ministry/federal sharing, visible above `y = 700px` at `1280x720`), and **Card C** (3 compact tabs: `Official Receipts & Sources` `.goa-table` with `Save Receipt` offline `localStorage` persistence, `In-Person Handoff Pass` with SVG QR + Done-vs-Bring checklist + booked appointment details or quick `Make an Appointment` CTA, `Connected Assistant` with collapsible `<details>` technical proof), plus a **`Collapse to Chat View`** button to fold the right pane away while keeping the chat history.\n"
                "    - **Pre-Populated Printable Paper Form Option (Mandatory for Cross-Ministry & Federal Data Sharing)**: Whenever any step or the Citizen Approval Gate suggests sending data to another provincial ministry or federal department (`shares_data_externally === true` or `execution_mode === 'hitl_consent'`), display a clear **`View Printable Paper Form`** button (`data-testid='paper-form-btn'`, `Printer` icon from `lucide-react`) alongside the digital approval action. Clicking it opens a clean, official GoA-styled modal (`role='dialog'`, `data-testid='paper-form-modal'`, Escape-closable, with `@media print` CSS so printing outputs ONLY the form cleanly) showing: official Alberta Shield header, form title & form code, full spelled-out recipient provincial ministry or federal department name, citizen's verified profile fields pre-populated (editable if needed) plus blank Signature & Date lines, exact **Mailing Address**, **Enclosures Checklist**, a plain-language **postal wait notice** comparing instant online filing vs. `step.vsm.paper_mail_wait_days` days by mail, **`Print Form`** (`window.print()`, `data-testid='print-paper-form-btn'`), **`Download Copy`**, and **`I Will Mail This Myself`** (`data-testid='choose-paper-mail-btn'`, calling `POST /paper-form/select` in Live Mode or updating local Demo state to `'Paper form ready to mail'` and recalculating `value_stream.to_be.wait_days` with zero electronic transmission).\n"
                "    - **Make an Appointment Option (Mandatory for In-Person & Human Interaction Items/Steps)**: Whenever any item or step requires an in-person visit (`execution_mode === 'manual_in_person'`) or human/professional interaction (`execution_mode === 'professional_review'` or `requires_human_interaction === true`), display a clear **`Make an Appointment`** button (`data-testid='book-appointment-btn'`, `Calendar` icon from `lucide-react`). Clicking it opens a clean inline booking form or accessible GoA modal (`role='dialog'`, Escape-closable) letting the citizen select appointment type (`In-person visit` or `Phone / Video call with a specialist`), office location, and date/time slot, then click **`Confirm Appointment`** (`data-testid='confirm-appointment-btn'`, calling `POST /appointments/book` in Live Mode or updating local Demo state + `localStorage`). Once booked, show the confirmed date, time, location, and confirmation number (`tabular-nums`) right on the step/item and inside the In-Person Handoff Pass with a **`Reschedule`** option.\n"
                "  - **View 2 - `Active Cases` (`nav-active-cases`): Collapsible List of Active Cases**:\n"
                "    - Renders all active cases (`active_cases[]`, seeded with 2-3 realistic cases plus any new case started from `Home` chat) as a flat, hairline-divided **collapsible accordion list** (zero nested Cardocalypse boxes).\n"
                "    - Each collapsed row is a full-width button (`aria-expanded`, `data-testid='case-toggle-<id>'`) showing plain-language case title (no bare acronyms), Case ID (`tabular-nums`), overall status pill (`Needs your approval`, `In progress`, `Completed`, `In-person visit ready`), step completion progress (`e.g. 2 of 4 steps complete`), last updated timestamp, and expand/collapse chevron.\n"
                "    - Clicking a case expands it inline to display full case details: verified citizen/delegate context, plain-language summary, 4-state color-coded workflow steps with official policy links, **`Make an Appointment`** button (or booked appointment summary + `Reschedule`) on every step requiring in-person or human interaction, interactive Citizen Approval Gate (`Approve & Submit Now` / `Revoke` if pending), verifiable receipts & In-Person Handoff Pass summary, and an **`Open in Home Chat`** button to continue chatting about that case in the Home `40/60` workspace.\n"
                "  - **View 3 - Policy, Data Minimization & Audit Drawer (`audit-drawer-toggle` / `receipts-drawer-toggle`)**: Shows Statutory Rule Basis in plain language, explicit `.goa-callout` Honest Boundary explanation, side-by-side **Data Minimization** (`Shared Upon Approval` vs. `Withheld by Default`), Official Source Links, chronological receipt log (`tool-trace-card`), plus **Real vs. Mocked Ledger** (Tab 2) and **Path to Real Blueprint & Value Stream Map** (Tab 3, including an inline zero-CDN SVG Sawtooth Value Stream Map `data-testid='vsm-sawtooth-map'` + flat `.goa-table` step ledger showing Active Touch Time, Queue & Postal Wait Time, Flow Efficiency, Required Statutory Guardrails Preserved, and Rework Traps Prevented with zero nested Cardocalypse boxes).\n"
                "  - **View 4 - My Data & Conflicts (`nav-conflicts`)**: Side-by-side radio conflict resolution cards (`Confirm & Sync Selected`) using full spelled-out agency/program names + Verified Core Profile `<dl>` + `.goa-table` **Services Currently Using Your Data** with live Synced/Conflict status pills.\n"
                "  - **Official GoA Footer**: Place `.ab-footer` (with `/goa-brand/alberta-wordmark.svg` and Alberta.ca links) below `<main>`.\n"
                f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='portal_ready'.\n"
            )
            build_step = (
                "Step 3 - Build production bundle in `frontend/` (single prefix-safe command; Python serves `frontend/.vibe-preview-dist` on :3000 right after you finish):\n"
                "- npm --prefix frontend run build\n"
            )
        else:  # mcp_app_plugin
            contracts_ref = f"docs/SPEC.md, docs/STATE_CONTRACT.json, and {mcp_skill_path}"
            kind_instructions = (
                "You own Slice 4 (`alberta-gov-plugin/`, stdio MCP + `ui://alberta-workflow/flow`): the Deliverable SEP-1865 Antigravity MCP App Plugin.\n"
                f"{mcp_ui_install_note}"
                "- Follow EVERY SEP-1865 rule in `vibe-mcp-app/SKILL.md`:\n"
                f"  1. `alberta-gov-plugin/plugin.json`: valid strict manifest (`name: 'alberta-direct'`, `displayName`, `version: '1.0.0'`, `description`, `logo: 'assets/logo.svg'`) and copy the official Alberta Provincial Shield SVG from `{ui_goa_brand_dir}/alberta-shield.svg` into `alberta-gov-plugin/assets/logo.svg` (required for `agy plugin validate --strict`).\n"
                "  2. `alberta-gov-plugin/mcp_config.json`: stdio MCP server under short key `'gov'` (keeps `mcp_alberta-direct_gov_<tool>` well under AGY's 64-char limit!) using `${PLUGIN_ROOT}` (ZERO absolute workspace paths, ZERO `vibe_browser`), passing `BACKEND_URL=http://127.0.0.1:8000`.\n"
                "  3. `alberta-gov-plugin/mcp_server.py`: FastMCP / MCP stdio server backed by `BACKEND_URL` exposing **scenario-agnostic** outer tools (NEVER hardcoded ministry names!):\n"
                "     - `run_citizen_workflow(goal: str = '', persona_id: str = '')` with `meta={'ui': {'resourceUri': 'ui://alberta-workflow/flow'}}`.\n"
                "     - `approve_pending_action(session_id: str = 'ab-demo-01', approved: bool = True)` calling `POST /consent/approve` with `meta={'ui': {'resourceUri': 'ui://alberta-workflow/flow'}}` (visible to both model and app so HITL approval works inline in chat!).\n"
                "     - `show_workflow_status(session_id: str = 'ab-demo-01')` calling `GET /workflow-state` with `meta={'ui': {'resourceUri': 'ui://alberta-workflow/flow'}, 'com.google.antigravity/ui': {'entrypoints': [{'type': 'aux_pane', 'title': 'Alberta Direct Flow'}]}}`.\n"
                "     - Every tool returns BOTH plain-language `content` (text summary spelling out full provincial program/ministry names rather than bare acronyms) AND `structuredContent` (full shared state JSON).\n"
                "     - Resource `ui://alberta-workflow/flow` MUST use `mime_type='text/html;profile=mcp-app'` and read `ui/dist/index.html` fresh from disk.\n"
                "  4. `alberta-gov-plugin/ui/`: Vite + `@modelcontextprotocol/ext-apps` + `vite-plugin-singlefile` producing ONE self-contained `ui/dist/index.html` (ZERO external `<script src>` / `<link href>`, ZERO raw `fetch('http://localhost...')` blocked by CSP!). Register `app.ontoolinput`, `app.ontoolresult`, `app.onhostcontextchanged` BEFORE `await app.connect()`. Match the Citizen Portal's official Alberta Direct 4-state palette (`#005072` navy header + inline Alberta Shield, `#d8f7e6`/`#006f4c` emerald `auto_api`/completed nodes, `#fff6e5`/`#f9ce2d` amber pulsing `hitl_consent` citizen-approval nodes, `#e0f1ff`/`2px dashed #006dcc` sky-blue `manual_in_person` and `professional_review` boundary nodes). Render dynamic DAG flowchart from `steps[]` grouped by topological `wave` (`Wave 1`, `Wave 2`) with `assigned_actor` owner badges, `depends_on` / `required_inputs` / `emitted_artifacts` unlock tags, full plain-language program names (no bare acronyms), `citizen_profile` ('Your Verified Profile') masked field-sharing summary, booked appointment details (or appointment-available note) on in-person/human steps, `metrics`, a compact **Value Stream Summary Bar** driven by `structuredContent.value_stream` (`Touch Time | Wait Time | Fields Reused | Guardrails Preserved`), collapsible `thoughts[]`, inline **Approve / Revoke** buttons wired to `app.callServerTool({ name: 'approve_pending_action', ... })`, `qr_express_pass`, `conflicts[]` badge, and `audit_receipts`.\n"
                f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='mcp_plugin_ready'.\n"
            )
            build_step = (
                "Step 3 - Build single-file `ui/dist/index.html` & verify MCP plugin (single prefix-safe commands):\n"
                "- npm --prefix alberta-gov-plugin/ui run build\n"
                "- python3 -m py_compile alberta-gov-plugin/mcp_server.py\n"
                f"- python3 {verify_mcp_script} --plugin-dir alberta-gov-plugin --backend-url http://127.0.0.1:8000\n"
            )

        return (
            f"[vibe-role: slice-{s_idx}-{s_kind}]\n"
            f"Execute Wave {w_num} / Slice {s_idx} of {active_slice_schedule['total_slices']}: '{slice_def['title']}' ({sid}, kind={s_kind}) "
            f"for '{app_name}' (archetype={ux_archetype}, theme={theme_pack}, verified model={active_model_id}) in {workspace_dir}.\n\n"
            f"SLICE GOAL:\n{slice_def['goal']}\n\n"
            f"ACCEPTANCE CHECKS:\n{checks_block}\n\n"
            "STRICT OWNERSHIP BOUNDARY:\n"
            f"- You OWN and may write ONLY these paths: {owned_csv}\n"
            f"{sibling_guard}"
            "- Do NOT create or edit ANY repo-root files (.env, .gitignore, docs/*, package.json) - stay strictly inside your owned directory!\n"
            "- Do NOT run git add or git commit (committed deterministically in Python at the wave barrier).\n\n"
            f"{feedback_block}"
            f"Step 1 - Read locked contracts first: {contracts_ref}\n\n"
            f"Step 2 - Implement '{slice_def['title']}':\n"
            f"{kind_instructions}\n"
            f"{build_step}\n"
            f"{SHARED_HYGIENE}"
        )

    for wave_def in active_slice_schedule["waves"]:
        w_num = wave_def["wave"]
        w_slices = wave_def["slices"]
        w_start = time.monotonic()
        open_feedback_wave = read_active_feedback()

        for s in w_slices:
            active_slice_status[s["id"]] = "working"
            set_stage_worker(
                f"slice-{s['index']}-{s['kind']}",
                stage="build",
                status="working",
                activity=f"Building {s['title']}",
                role="worker",
                tool_name="write_file",
            )
        write_stage_meta(
            "build",
            preview_status="running" if build_runtime["preview_ok"] else "starting",
            preview_url=build_runtime["preview_url"],
            backend_url=build_runtime["backend_url"],
            adk_url=build_runtime["adk_url"],
            mcp_status="pass" if build_runtime["mcp_ok"] else "pending",
            stages_override={"ideate": "done", "plan": "done", "build": "working"},
            slice_schedule=active_slice_schedule,
            slice_status_by_id=active_slice_status,
            current_wave=w_num,
        )
        wave_launch_label = ", ".join(f"{s['id']} ({s['title']})" for s in w_slices)
        tlog(f"Wave {w_num}: launching {wave_launch_label} in parallel", "start")

        wave_dom_checked = {"done": False}

        async def run_slice_worker(slice_def):
            sid = slice_def["id"]
            s_idx = slice_def["index"]
            s_kind = slice_def["kind"]
            prompt_text = build_slice_prompt(slice_def, wave_def, open_feedback_wave)
            res = await run_timed_agent(
                prompt_text,
                schema=SLICE_WORKER_SCHEMA,
                role=f"W{w_num} S{s_idx}: {slice_def['title']}",
                type_name="self",
                workspace="inherit",
                model="inherit",
            )
            tlog(
                f"Slice {s_idx} ({sid}: {slice_def['title']}) complete in "
                f"{format_duration(res.get('_elapsed_secs', 0.0))} "
                f"(tests_passed={res['tests_passed']}, live_smoke={res['live_smoke']}): {res['summary']}",
                "ok" if res["tests_passed"] else "warn",
            )
            active_slice_status[sid] = "done"

            # PROGRESSIVE PER-SERVICE LIVE BOOT: boot each server the instant its slice finishes!
            if s_kind == "fastapi_state":
                b_ok, b_info = manage_live_preview("reload", service="backend")
                build_runtime["backend_ok"] = b_ok
                build_runtime["backend_url"] = b_info.get("backend_url") or build_runtime["backend_url"]
                if b_ok:
                    h_ok, h_pay = fetch_local_health(build_runtime["backend_url"])
                    build_runtime["health_ok"] = h_ok
                    build_runtime["health_payload"] = h_pay
                    tlog(
                        f"PROGRESSIVE BOOT READY: FastAPI Backend LIVE at {build_runtime['backend_url']} "
                        "(/docs, /openapi.json, /workflow-state) while sibling slices finish!",
                        "metric",
                    )
                else:
                    tlog(f"Progressive backend boot warning: {b_info.get('error', 'check /tmp/vibe_preview_backend.log')}", "warn")
            elif s_kind == "adk_agent":
                a_ok, a_info = manage_live_preview("reload", service="adk")
                build_runtime["adk_ok"] = a_ok
                build_runtime["adk_url"] = a_info.get("adk_url") or build_runtime["adk_url"]
                if a_ok:
                    tlog(
                        f"PROGRESSIVE BOOT READY: ADK 2.x Server ({a_info.get('adk_mode', 'adk_web')}) LIVE at {build_runtime['adk_url']} "
                        "while sibling slices finish!",
                        "metric",
                    )
                else:
                    tlog(f"Progressive ADK boot warning: {a_info.get('error', 'check /tmp/vibe_preview_adk.log')}", "warn")
            elif s_kind == "citizen_portal":
                if not (Path(workspace_dir) / "frontend" / "dist" / "index.html").is_file():
                    run_polyglot_frontend_build("frontend")
                ep_css_ok, ep_css_info = assert_polyglot_frontend_css()
                build_runtime["css_ok"] = ep_css_ok
                build_runtime["css_info"] = ep_css_info
                f_ok, f_info = manage_live_preview("reload", service="frontend")
                build_runtime["preview_booted"] = build_runtime["preview_booted"] or f_ok
                build_runtime["preview_ok"] = f_ok
                build_runtime["preview_url"] = f_info.get("frontend_url") or build_runtime["preview_url"]
                if f_ok:
                    tlog(
                        f"PROGRESSIVE BOOT READY: Citizen Web Portal LIVE at {build_runtime['preview_url']} "
                        "(Demo + Live modes) while sibling slices finish!",
                        "metric",
                    )
                    dom_ok, dom_findings = run_fast_dom_sanity_check(build_runtime["preview_url"], source_label=f"dom-audit {sid}")
                    wave_dom_checked["done"] = True
                    build_runtime["dom_check_verdict"] = (
                        "✅ PASS (0 DOM/console/5xx errors)"
                        if dom_ok and not dom_findings
                        else (f"⚠️ {len(dom_findings)} item(s) logged to docs/FEEDBACK.md" if dom_ok else "⏭️ Skipped")
                    )
                else:
                    tlog(f"Progressive frontend boot warning: {f_info.get('error', 'check /tmp/vibe_preview_frontend.log')}", "warn")
            elif s_kind == "mcp_app_plugin":
                if not (Path(workspace_dir) / "alberta-gov-plugin" / "ui" / "dist" / "index.html").is_file():
                    run_polyglot_frontend_build("alberta-gov-plugin/ui")
                m_ok, m_rep = run_mcp_plugin_verification(build_runtime["backend_url"])
                build_runtime["mcp_ok"] = m_ok
                build_runtime["mcp_report"] = m_rep
                build_runtime["mcp_verdict"] = (
                    f"✅ PASS (tools={m_rep.get('tools', [])}, live={m_rep.get('live_tool_call', 'n/a')})"
                    if m_ok
                    else f"⚠️ WARN ({'; '.join(m_rep.get('errors', [])[:2])})"
                )
                tlog(f"PROGRESSIVE CHECK: MCP App Plugin verify -> {build_runtime['mcp_verdict']}", "ok" if m_ok else "warn")

            set_stage_worker(
                f"slice-{s_idx}-{s_kind}",
                stage="build",
                status="done",
                activity=f"Completed {slice_def['title']}",
                role="worker",
            )
            write_stage_meta(
                "build",
                preview_status="running" if (build_runtime["preview_ok"] or build_runtime["backend_ok"] or build_runtime["adk_ok"]) else "starting",
                preview_url=build_runtime["preview_url"],
                backend_url=build_runtime["backend_url"],
                adk_url=build_runtime["adk_url"],
                mcp_status="pass" if build_runtime["mcp_ok"] else "pending",
                stages_override={"ideate": "done", "plan": "done", "build": "working"},
                slice_schedule=active_slice_schedule,
                slice_status_by_id=active_slice_status,
                current_wave=w_num,
            )
            return res

        wave_results = await parallel(w_slices, run_slice_worker) if len(w_slices) > 1 else [await run_slice_worker(w_slices[0])]
        all_slice_results.extend(wave_results)
        for s_def, s_res in zip(w_slices, wave_results):
            if s_def["kind"] == "adk_agent" and s_res.get("live_smoke"):
                live_smoke_status = str(s_res["live_smoke"])

        # Wave Barrier: ensure builds, start any unstarted service, verify MCP against live :8000, commit!
        if not (Path(workspace_dir) / "frontend" / "dist" / "index.html").is_file() and (Path(workspace_dir) / "frontend" / "package.json").is_file():
            run_polyglot_frontend_build("frontend")
        if not (Path(workspace_dir) / "alberta-gov-plugin" / "ui" / "dist" / "index.html").is_file() and (Path(workspace_dir) / "alberta-gov-plugin" / "ui" / "package.json").is_file():
            run_polyglot_frontend_build("alberta-gov-plugin/ui")

        css_ok, css_info = assert_polyglot_frontend_css()
        build_runtime["css_ok"] = css_ok
        build_runtime["css_info"] = css_info
        build_runtime["css_assert_verdict"] = (
            f"✅ PASS (`{css_info.get('sample_file', 'frontend/dist')}`)"
            if css_ok
            else f"⚠️ WARN ({css_info.get('reason', 'frontend CSS check failed')})"
        )

        if not build_runtime["backend_ok"] and (Path(workspace_dir) / "backend").is_dir():
            b_ok, b_info = manage_live_preview("reload", service="backend")
            build_runtime["backend_ok"] = b_ok
            build_runtime["backend_url"] = b_info.get("backend_url") or build_runtime["backend_url"]
        if include_adk and not build_runtime["adk_ok"] and (Path(workspace_dir) / "alberta-direct").is_dir():
            a_ok, a_info = manage_live_preview("reload", service="adk")
            build_runtime["adk_ok"] = a_ok
            build_runtime["adk_url"] = a_info.get("adk_url") or build_runtime["adk_url"]
        if not build_runtime["preview_ok"] and (Path(workspace_dir) / "frontend").is_dir():
            f_ok, f_info = manage_live_preview("reload", service="frontend")
            build_runtime["preview_booted"] = build_runtime["preview_booted"] or f_ok
            build_runtime["preview_ok"] = f_ok
            build_runtime["preview_url"] = f_info.get("frontend_url") or build_runtime["preview_url"]

        m_ok, m_rep = run_mcp_plugin_verification(build_runtime["backend_url"])
        build_runtime["mcp_ok"] = m_ok
        build_runtime["mcp_report"] = m_rep
        build_runtime["mcp_verdict"] = (
            f"✅ PASS (tools={m_rep.get('tools', [])}, live={m_rep.get('live_tool_call', 'n/a')})"
            if m_ok
            else f"⚠️ WARN ({'; '.join(m_rep.get('errors', [])[:2])})"
        )
        if not m_ok:
            append_feedback_items(
                [f"[mcp] {err}" for err in (m_rep.get("errors") or [])[:4]],
                source_label=f"mcp-verify-w{w_num}",
            )

        h_ok, h_pay = fetch_local_health(build_runtime["backend_url"]) if build_runtime["backend_ok"] else (False, {})
        build_runtime["health_ok"] = h_ok
        build_runtime["health_payload"] = h_pay

        if build_runtime["preview_ok"] and not wave_dom_checked["done"]:
            dom_ok, dom_findings = run_fast_dom_sanity_check(build_runtime["preview_url"], source_label=f"dom-audit Wave {w_num}")
            build_runtime["dom_check_verdict"] = (
                "✅ PASS (0 DOM/console/5xx errors)"
                if dom_ok and not dom_findings
                else (f"⚠️ {len(dom_findings)} item(s) logged to docs/FEEDBACK.md" if dom_ok else "⏭️ Skipped")
            )

        p2_commit_sha, _ = commit_paths_in_python(
            [
                ".gitignore",
                ".env.example",
                "backend",
                "alberta-direct",
                "frontend",
                "alberta-gov-plugin",
                "docs/FEEDBACK.md",
            ],
            f"feat: complete parallel wave {w_num} ({', '.join(wave_def['slice_ids'])})",
        )

        for s in w_slices:
            active_slice_status[s["id"]] = "done"
            set_stage_worker(
                f"slice-{s['index']}-{s['kind']}",
                stage="build",
                status="done",
                activity=f"Completed {s['title']}",
                role="worker",
            )
        write_stage_meta(
            "build",
            preview_status="running" if build_runtime["preview_ok"] else "degraded",
            preview_url=build_runtime["preview_url"],
            backend_url=build_runtime["backend_url"],
            adk_url=build_runtime["adk_url"],
            mcp_status="pass" if build_runtime["mcp_ok"] else "warn",
            stages_override={"ideate": "done", "plan": "done", "build": "done"},
            slice_schedule=active_slice_schedule,
            slice_status_by_id=active_slice_status,
            current_wave=w_num,
            gate="interactive_checkpoint" if interactive_checkpoint else "",
        )
        tlog(
            f"Wave {w_num} complete in {format_duration(time.monotonic() - w_start)} "
            f"(commit={p2_commit_sha}, web={build_runtime['preview_url']}:{'UP' if build_runtime['preview_ok'] else 'DOWN'}, "
            f"api={build_runtime['backend_url']}:{'UP' if build_runtime['backend_ok'] else 'DOWN'}, "
            + (f"adk={build_runtime['adk_url']}:{'UP' if build_runtime['adk_ok'] else 'DOWN'}, " if include_adk else "adk=SKIPPED, ")
            + f"mcp={build_runtime['mcp_ok']})",
            "ok" if build_runtime["css_ok"] and build_runtime["preview_ok"] else "warn",
        )

    build_tracks_ok = all(r["tests_passed"] for r in all_slice_results)
    p2_secs = time.monotonic() - p2_start
    phase_timings.append(
        (
            f"⚡ 2. Parallel Build ({active_slice_schedule['total_slices']} Slices)",
            p2_started_at,
            now_clock(),
            p2_secs,
        )
    )
    tlog(
        f"Phase 2 complete in {format_duration(p2_secs)} "
        f"(slices_ok={build_tracks_ok}, live_smoke={live_smoke_status}, commit={p2_commit_sha})",
        "ok" if build_tracks_ok and build_runtime["preview_ok"] else "warn",
    )

    if interactive_checkpoint:
        phase("🧭 Live App Ready - Interactive Testing Checkpoint")
        total_secs = time.monotonic() - sprint_start
        open_fb_ckpt = read_active_feedback()
        fb_note = (
            f"- **Automated Notes in `docs/FEEDBACK.md`**: Present (will be fixed automatically when you run `resume_from=\"polish\"`)\n"
            if open_fb_ckpt
            else "- **Open `docs/FEEDBACK.md` Notes**: None yet\n"
        )
        checkpoint_md = (
            f"## 🧭 Live Demo Ready for Hands-On Testing: {app_name}\n\n"
            f"- **Citizen Web Portal (Demo + Live modes)**: `{build_runtime['preview_url']}` (status: `{'RUNNING' if build_runtime['preview_ok'] else 'check /tmp/vibe_preview_frontend.log'}`)\n"
            f"- **Shared FastAPI Mock APIs**: `{build_runtime['backend_url']}` (`/docs`, `/openapi.json`, `/workflow-state`, status: `{'RUNNING' if build_runtime['backend_ok'] else 'check /tmp/vibe_preview_backend.log'}`)\n"
            + (
                f"- **ADK 2.x Web & Agent Server**: `{build_runtime['adk_url']}` (status: `{'RUNNING' if build_runtime['adk_ok'] else 'check /tmp/vibe_preview_adk.log'}`)\n"
                if include_adk
                else ""
            )
            + f"- **AGY MCP App Plugin (`alberta-gov-plugin/`)**: {build_runtime['mcp_verdict']}\n"
            f"- **Zero-Restart AGY Plugin Link**: `ln -sfn \"$(pwd)/alberta-gov-plugin\" \"$HOME/.gemini/config/plugins/alberta-gov-plugin\"`\n"
            f"- **Frontend CSS Check**: {build_runtime['css_assert_verdict']}\n"
            f"- **3s Headless DOM/Console Check**: {build_runtime['dom_check_verdict']}\n"
            f"{fb_note}"
            "- **Next**: Test **Demo Mode** and **Live Mode** on `:3000`, inspect `:8000/docs` and `:8081`, append `[frontend]` / `[backend]` / `[adk]` / `[mcp]` tweaks to `docs/FEEDBACK.md`, and run `\"resume_from\": \"polish\"` whenever you want to apply iterations.\n"
            f"- **Elapsed**: {format_duration(total_secs)}\n"
        )
        paused_result = {
            "status": "paused_at_interactive_checkpoint",
            "app_name": app_name,
            "architecture_track": "polyglot_adk_mcp",
            "include_adk": include_adk,
            "preview_url": build_runtime["preview_url"],
            "backend_url": build_runtime["backend_url"],
            "adk_url": build_runtime["adk_url"] if include_adk else "",
            "mcp_ok": build_runtime["mcp_ok"],
            "css_ok": build_runtime["css_ok"],
            "next_resume_from": "polish",
            "elapsed_secs": round(total_secs, 1),
        }
        log(checkpoint_md)
        print(checkpoint_md)

if paused_result is None:
    preview_ok = build_runtime["preview_ok"]
    preview_url = build_runtime["preview_url"]
    health_ok = build_runtime["health_ok"]
    css_ok = build_runtime["css_ok"]
    css_info = build_runtime["css_info"]
    css_assert_verdict = build_runtime["css_assert_verdict"]

    # ===========================================================================
    # Phase 3: On-Demand FEEDBACK.md Targeted Polish (Zero Auto Visual Audit)
    # ===========================================================================
    phase("✨ 3. Feedback Polish (On-Demand)")
    p3_start = time.monotonic()
    p3_started_at = now_clock()
    write_stage_meta(
        "e2e",
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "working"},
        current_wave=active_slice_schedule["total_waves"],
    )

    open_feedback_p3 = read_active_feedback()
    needs_polish = bool(open_feedback_p3) or (not css_ok) or (not build_runtime["mcp_ok"])

    if not needs_polish:
        polish_verdict = "⏭️ Skipped (0 open feedback items, CSS & MCP green)"
        tlog("Phase 3: 0 open docs/FEEDBACK.md items and CSS/MCP verified - skipping Targeted Polish pass", "ok")
    else:
        feedback_section = (
            f"Live human & 3s DOM feedback from docs/FEEDBACK.md (MUST address every item, routing [backend]/[adk]/[frontend]/[mcp] tags to the matching folder):\n{open_feedback_p3}\n\n"
            if open_feedback_p3
            else "Human feedback in docs/FEEDBACK.md: None pending (fixing CSS or MCP verification failure).\n\n"
        )
        folders_desc = (
            "frontend/, backend/, alberta-direct/, or alberta-gov-plugin/"
            if include_adk
            else "frontend/, backend/, or alberta-gov-plugin/"
        )
        set_stage_worker(
            "ui-polish",
            stage="e2e",
            status="working",
            activity="Applying docs/FEEDBACK.md polish",
            role="worker",
            tool_name="edit_file",
        )
        write_stage_meta(
            "e2e",
            preview_status="running" if preview_ok else "degraded",
            preview_url=preview_url,
            backend_url=build_runtime["backend_url"],
            adk_url=build_runtime["adk_url"],
            mcp_status="pass" if build_runtime["mcp_ok"] else "warn",
            stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "working"},
            current_wave=active_slice_schedule["total_waves"],
        )
        polish_res = await agent(
            (
                "[vibe-role: ui-polish]\n"
                f"Apply ONE targeted Polish & Iteration pass for '{app_name}' across ONLY the folders that need fixes "
                f"({folders_desc} - do NOT rewrite working screens or modules from scratch!).\n"
                f"Read docs/SPEC.md, docs/STATE_CONTRACT.json, {ui_skill_path}, and {mcp_skill_path} as needed.\n\n"
                f"{feedback_section}"
                "STRICT RULES:\n"
                "- Make surgical fixes rather than rewriting working components.\n"
                "- Never break docs/STATE_CONTRACT.json keys, explicit Demo vs Live mode behavior, Home request/response chat -> dynamic 40/60 expansion, collapsible Active Cases list, Make an Appointment option on in-person/human steps, plain-language citizen copy (no bare acronyms), or data-testid hooks.\n"
                "- Preserve html { font-size: 16px }, body >= 15px, zero sub-12px classes, official GoA assets, lucide-react icons, and inline SVG favicon.\n"
                "- Verification (single prefix-safe commands for modified folders only):\n"
                "  - If you modified `frontend/`, run: npm --prefix frontend run build\n"
                "  - If you modified `alberta-gov-plugin/ui/`, run: npm --prefix alberta-gov-plugin/ui run build\n"
                + (
                    "  - If you modified `backend/` or `alberta-direct/`, run: python3 -m py_compile <modified.py>\n"
                    if include_adk
                    else "  - If you modified `backend/`, run: python3 -m py_compile <modified.py>\n"
                )
                + "- Do NOT restart servers or run git commit (Python selectively reloads ONLY modified services and commits right after you finish).\n\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=POLISH_SCHEMA,
            role="Targeted Polish & Feedback Applier",
            type_name="self",
            workspace="inherit",
            model="inherit",
        )

        st_proc = subprocess.run(["git", "status", "--porcelain"], cwd=workspace_dir, capture_output=True, text=True, check=False)
        dirty_text = st_proc.stdout or ""
        touched_backend = any("backend/" in ln for ln in dirty_text.splitlines())
        touched_adk = include_adk and any("alberta-direct/" in ln for ln in dirty_text.splitlines())
        touched_frontend = any("frontend/" in ln for ln in dirty_text.splitlines())
        touched_mcp = any("alberta-gov-plugin/" in ln for ln in dirty_text.splitlines())

        if touched_frontend:
            run_polyglot_frontend_build("frontend")
            css_ok, css_info = assert_polyglot_frontend_css()
            build_runtime["css_ok"] = css_ok
            css_assert_verdict = (
                f"✅ PASS (`{css_info.get('sample_file', 'frontend/dist')}`)"
                if css_ok
                else f"⚠️ WARN ({css_info.get('reason', 'check frontend CSS')})"
            )
            f_ok, f_info = manage_live_preview("reload", service="frontend")
            preview_ok = f_ok
            build_runtime["preview_ok"] = f_ok
            preview_url = f_info.get("frontend_url") or preview_url
        if touched_backend:
            b_ok, b_info = manage_live_preview("reload", service="backend")
            build_runtime["backend_ok"] = b_ok
            build_runtime["backend_url"] = b_info.get("backend_url") or build_runtime["backend_url"]
            if b_ok:
                h_ok, h_pay = fetch_local_health(build_runtime["backend_url"])
                build_runtime["health_ok"] = h_ok
                build_runtime["health_payload"] = h_pay
                health_ok = h_ok
        if touched_adk:
            a_ok, a_info = manage_live_preview("reload", service="adk")
            build_runtime["adk_ok"] = a_ok
            build_runtime["adk_url"] = a_info.get("adk_url") or build_runtime["adk_url"]
        if touched_mcp or not build_runtime["mcp_ok"]:
            if (Path(workspace_dir) / "alberta-gov-plugin" / "ui" / "package.json").is_file():
                run_polyglot_frontend_build("alberta-gov-plugin/ui")
            m_ok, m_rep = run_mcp_plugin_verification(build_runtime["backend_url"])
            build_runtime["mcp_ok"] = m_ok
            build_runtime["mcp_report"] = m_rep
            build_runtime["mcp_verdict"] = (
                f"✅ PASS (tools={m_rep.get('tools', [])}, live={m_rep.get('live_tool_call', 'n/a')})"
                if m_ok
                else f"⚠️ WARN ({'; '.join(m_rep.get('errors', [])[:2])})"
            )

        resolved_fb_p3 = resolve_open_feedback_in_python("Polish") if open_feedback_p3 and polish_res["checks_passed"] else 0
        polish_sha, _ = commit_paths_in_python(
            ["backend", "alberta-direct", "frontend", "alberta-gov-plugin", "docs/FEEDBACK.md"],
            "fix(polish): apply live feedback and targeted refinements",
        )
        tlog(
            f"Targeted Polish complete (applied={polish_res['applied_count']}, "
            f"feedback_resolved={resolved_fb_p3}, checks={polish_res['checks_passed']}, commit={polish_sha}): {polish_res['summary']}",
            "ok" if polish_res["checks_passed"] else "warn",
        )
        if preview_ok and touched_frontend and polish_res["checks_passed"]:
            dom_ok2, dom_findings2 = run_fast_dom_sanity_check(preview_url, source_label="dom-audit-post-polish")
            build_runtime["dom_check_verdict"] = (
                "✅ PASS (post-polish, 0 DOM/console/5xx errors)"
                if dom_ok2 and not dom_findings2
                else f"⚠️ {len(dom_findings2)} item(s) after polish"
            )
        set_stage_worker(
            "ui-polish",
            stage="e2e",
            status="done",
            activity=f"Applied {polish_res['applied_count']} polish fix(es)",
            role="worker",
        )
        polish_verdict = (
            f"✅ Applied {polish_res['applied_count']} fix(es), resolved {resolved_fb_p3} feedback note(s)"
        )

    p3_secs = time.monotonic() - p3_start
    phase_timings.append(("✨ 3. Feedback Polish", p3_started_at, now_clock(), p3_secs))

    # ===========================================================================
    # Phase 4: Fast Verification (Skips LLM pass if all checks are already green)
    # ===========================================================================
    phase("🎤 4. Fast Verification")
    p4_start = time.monotonic()
    p4_started_at = now_clock()
    write_stage_meta(
        "deck",
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "working"},
        current_wave=active_slice_schedule["total_waves"],
    )

    open_feedback_p4 = read_active_feedback()
    all_slices_verified = (
        build_runtime["backend_ok"]
        and build_runtime["health_ok"]
        and preview_ok
        and css_ok
        and build_runtime["mcp_ok"]
        and (build_runtime["adk_ok"] if include_adk else True)
    )
    skip_phase4_llm = all_slices_verified and (not open_feedback_p4) and (not generate_demo_script)

    if skip_phase4_llm:
        tlog(
            "All active slices verified cleanly and docs/DEMO_SCRIPT.md not requested - skipping Phase 4 LLM verifier (~3m saved)",
            "ok",
        )
        demo_verify_res = {
            "passed": True,
            "build_ok": True,
            "live_mode_status": "verified_live_services",
            "demo_script_path": "",
            "failures": [],
            "summary": "All services verified cleanly (skipped duplicate LLM verification pass)",
        }
        final_commit_sha, final_git_clean = commit_paths_in_python(
            ["backend", "alberta-direct", "frontend", "alberta-gov-plugin", "docs/FEEDBACK.md"],
            "chore: finalize verified fast-demo build",
        )
        demo_script_path = ""
    else:
        tlog(f"Running Phase 4 Demo Verification on {preview_url} (generate_demo_script={generate_demo_script})", "start")
        p4_feedback_block = (
            f"Final open notes from docs/FEEDBACK.md:\n{open_feedback_p4}\n\n"
            if open_feedback_p4
            else ""
        )
        checks_list = []
        if not (build_runtime["backend_ok"] and build_runtime["health_ok"]):
            checks_list.append(
                f"- Verify GET {build_runtime['backend_url']}/api/health, /openapi.json, /workflow-state, and POST /webhook/proactive-trigger return HTTP 200 JSON (then POST /reset)."
            )
        if include_adk and not build_runtime["adk_ok"]:
            checks_list.append(
                f"- Run ADK smoke check (preserving real $HOME / GOOGLE_APPLICATION_CREDENTIALS): python3 {smoke_adk_script} --backend-dir alberta-direct --soft-quota"
            )
        if not build_runtime["mcp_ok"]:
            checks_list.append(
                f"- Verify SEP-1865 MCP App plugin: python3 {verify_mcp_script} --plugin-dir alberta-gov-plugin --backend-url {build_runtime['backend_url']}"
            )
        if not (preview_ok and css_ok):
            checks_list.append(
                f"- Verify {preview_url} loads cleanly with 0 console/5xx errors and Reset Demo (Alt+R) works."
            )
        checks_list.append("- Do NOT run `agents-cli eval run` here (evals belong in optional `/vibe-e2e`).")
        checks_list.append("- Fix any blocking runtime/build bug immediately and re-verify cleanly.")
        checks_block_p4 = "\n".join(checks_list)

        cue_card_step = (
            "Step 2 - Write docs/DEMO_SCRIPT.md (Zero em-dashes! Concise 4-beat stage cue card covering Demo Mode + Live Mode, ADK :8081 traces, HITL approval, and AGY Chat MCP App ui:// sync).\n\n"
            if generate_demo_script
            else "Step 2 - Skip generating docs/DEMO_SCRIPT.md (set demo_script_path='').\n\n"
        )
        urls_line = (
            f"Live URLs: Citizen Portal={preview_url} | Shared FastAPI={build_runtime['backend_url']}"
            + (f" | ADK 2.x={build_runtime['adk_url']}" if include_adk else "")
        )
        set_stage_worker(
            "stage-demo-verifier",
            stage="deck",
            status="working",
            activity="Verifying live stack & demo path",
            role="subagent",
            tool_name="run_command",
            display_name="@demo-verifier",
        )
        write_stage_meta(
            "deck",
            preview_status="running" if preview_ok else "degraded",
            preview_url=preview_url,
            backend_url=build_runtime["backend_url"],
            adk_url=build_runtime["adk_url"],
            mcp_status="pass" if build_runtime["mcp_ok"] else "warn",
            stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "working"},
            current_wave=active_slice_schedule["total_waves"],
        )
        demo_verify_res = await agent(
            (
                "[vibe-role: stage-demo-verifier]\n"
                f"Verify and fix any remaining blocking demo issue for '{app_name}' in {workspace_dir}.\n"
                f"{urls_line}\n\n"
                f"{p4_feedback_block}"
                "Step 1 - Targeted live verification (single prefix-safe commands):\n"
                f"{checks_block_p4}\n\n"
                f"{cue_card_step}"
                "- Do NOT generate slides, pitch decks, or demo.mp4.\n"
                "- Do NOT run git commit (committed atomically in Python right after you finish).\n\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=DEMO_VERIFY_SCHEMA,
            role="Demo Verifier",
            type_name="self",
            model="inherit",
        )

        css_ok, css_info = assert_polyglot_frontend_css()
        css_assert_verdict = (
            f"✅ PASS (`{css_info.get('sample_file', 'frontend/dist')}`)"
            if css_ok
            else f"⚠️ WARN ({css_info.get('reason', 'check frontend CSS')})"
        )
        if not build_runtime["mcp_ok"]:
            m_ok_final, m_rep_final = run_mcp_plugin_verification(build_runtime["backend_url"])
            build_runtime["mcp_ok"] = m_ok_final
            build_runtime["mcp_verdict"] = (
                f"✅ PASS (tools={m_rep_final.get('tools', [])}, live={m_rep_final.get('live_tool_call', 'n/a')})"
                if m_ok_final
                else f"⚠️ WARN ({'; '.join(m_rep_final.get('errors', [])[:2])})"
            )
        if open_feedback_p4 and demo_verify_res["passed"]:
            resolve_open_feedback_in_python("Demo Verification")
        final_commit_sha, final_git_clean = commit_paths_in_python(
            ["backend", "alberta-direct", "frontend", "alberta-gov-plugin", "docs/DEMO_SCRIPT.md", "docs/FEEDBACK.md"],
            "chore: verify live demo path and finalize build",
        )
        demo_script_path = (
            demo_verify_res.get("demo_script_path") or ("docs/DEMO_SCRIPT.md" if generate_demo_script else "")
        )

    if "stage-demo-verifier" in active_stage_workers:
        set_stage_worker(
            "stage-demo-verifier",
            stage="deck",
            status="done",
            activity="Live stack & demo path verified",
            role="subagent",
            display_name="@demo-verifier",
        )
    write_stage_meta(
        "deck",
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        backend_url=build_runtime["backend_url"],
        adk_url=build_runtime["adk_url"],
        mcp_status="pass" if build_runtime["mcp_ok"] else "warn",
        stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "done"},
        current_wave=active_slice_schedule["total_waves"],
    )
    p4_secs = time.monotonic() - p4_start
    phase_timings.append(("🎤 4. Fast Verification", p4_started_at, now_clock(), p4_secs))

    # ===========================================================================
    # Phase 5: Build Summary
    # ===========================================================================
    phase("🏁 5. Build Summary")
    total_secs = time.monotonic() - sprint_start
    sprint_finished_at = now_clock()

    if demo_verify_res["passed"]:
        smoke_verdict = (
            "✅ PASS (3 servers + ADK smoke + MCP plugin verified)"
            if include_adk
            else "✅ PASS (Backend :8000 + Citizen Portal :3000 + MCP plugin verified)"
        )
    else:
        smoke_verdict = f"❌ FAIL ({len(demo_verify_res['failures'])} issue(s))"

    created_doc_paths = [
        rel for rel in ("docs/SPEC.md", "docs/STATE_CONTRACT.json", "docs/FEEDBACK.md", "docs/DEMO_SCRIPT.md")
        if (Path(workspace_dir) / rel).is_file()
    ]
    created_docs_block = "\n".join(
        f"- 📄 `{rel}` (`file://{Path(workspace_dir) / rel}`)" for rel in created_doc_paths
    ) or "- None detected under `docs/`"

    timing_rows = "\n".join(
        f"| {name} | `{started}` | `{finished}` | {secs:.1f}s ({format_duration(secs)}) |"
        for name, started, finished, secs in phase_timings
    )

    stack_desc = (
        "`polyglot_adk_mcp` (FastAPI `:8000` || ADK 2.x `:8081` || Citizen Portal `:3000` [Demo + Live] || AGY MCP App `ui://`)"
        if include_adk
        else "`polyglot_adk_mcp` (`include_adk=False`: FastAPI `:8000` || Citizen Portal `:3000` [Demo + Live] || AGY MCP App `ui://`)"
    )

    live_surfaces_md = (
        f"- 🌐 **Citizen Web Portal (Demo + Live modes)**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check /tmp/vibe_preview_frontend.log'}`)\n"
        f"- ⚙️ **Shared FastAPI Mock APIs**: `{build_runtime['backend_url']}` (`/docs`, `/openapi.json`, `/workflow-state`, status: `{'RUNNING' if build_runtime['backend_ok'] else 'check /tmp/vibe_preview_backend.log'}`)\n"
        + (
            f"- 🧠 **ADK 2.x Web & Agent Server**: `{build_runtime['adk_url']}` (status: `{'RUNNING' if build_runtime['adk_ok'] else 'check /tmp/vibe_preview_adk.log'}`)\n"
            if include_adk
            else ""
        )
        + f"- 🔌 **AGY MCP App Plugin (`alberta-gov-plugin/`)**: {build_runtime['mcp_verdict']}\n"
    )

    demo_script_abs = str(Path(workspace_dir) / demo_script_path) if demo_script_path else ""
    cue_card_ready_line = (
        f"- 🎤 **Live Cue Card**: `{demo_script_path}` (`file://{demo_script_abs}`)\n"
        if demo_script_path and (Path(workspace_dir) / demo_script_path).is_file()
        else "- 🎤 **Live Cue Card**: Skipped (pass `\"generate_demo_script\": true` when needed)\n"
    )

    summary_md = (
        f"## 🏁 Vibe Games Build Summary: {app_name}\n\n"
        f"- **Stack**: {stack_desc} | **Model**: `{active_model_id}` | **Theme**: `{theme_pack}` (`{ux_archetype}`)\n"
        f"- **Wave Topology**: `{active_slice_schedule['total_slices']}` parallel slices (`{wave_topology_summary}`)\n"
        f"{live_surfaces_md}\n"
        "### ⏱️ Phase Timing\n"
        "| Phase | Started | Finished | Wall-Clock Time |\n"
        "| :--- | :--- | :--- | :--- |\n"
        f"{timing_rows}\n"
        f"| **Total Runtime** | `{sprint_started_at}` | `{sprint_finished_at}` | **{total_secs:.1f}s ({format_duration(total_secs)})** |\n\n"
        "### 📊 Verification Summary\n"
        "| Check | Result |\n"
        "| :--- | :--- |\n"
        f"| **Frontend CSS Check** | {css_assert_verdict} |\n"
        f"| **3s Headless DOM/Console Check** | {build_runtime['dom_check_verdict']} |\n"
        f"| **SEP-1865 MCP App Plugin** | {build_runtime['mcp_verdict']} |\n"
        f"| **Feedback Polish Pass** | {polish_verdict} |\n"
        f"| **Live Services Gate** | {smoke_verdict} |\n"
        f"| **Git Tree Clean** | {'✅ Yes' if final_git_clean else '⚠️ Check git status'} |\n\n"
        "### 📄 Created Documents\n"
        f"{created_docs_block}\n\n"
        "### 🚀 Ready to Test & Iterate\n"
        f"{live_surfaces_md}"
        "- 🔗 **Zero-Restart AGY Plugin Link**: `ln -sfn \"$(pwd)/alberta-gov-plugin\" \"$HOME/.gemini/config/plugins/alberta-gov-plugin\"`\n"
        f"{cue_card_ready_line}"
    )

    log(summary_md)
    print(summary_md)
    workflow_result = {
        "status": "completed",
        "app_name": app_name,
        "architecture_track": "polyglot_adk_mcp",
        "include_adk": include_adk,
        "preview_url": preview_url,
        "backend_url": build_runtime["backend_url"],
        "adk_url": build_runtime["adk_url"] if include_adk else "",
        "mcp_ok": build_runtime["mcp_ok"],
        "passed": bool(demo_verify_res["passed"]),
        "elapsed_secs": round(total_secs, 1),
    }
else:
    workflow_result = paused_result

workflow_result
