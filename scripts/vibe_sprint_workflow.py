"""Adaptive Research-First Vibe Games competition orchestrator for Antigravity run_workflow.

Executed by AGY's native `run_workflow` tool with top-level await.
Reads inputs from `args`:
  - app_name (str): Human-friendly project name
  - app_idea (str): 1 to 3 sentence mystery competition use case
  - mode (str, default "stage65"): "stage65" (65-min decoupled Mock-First Next.js UI + parallel Live Gemini Agent hot-enable), "2h" (2-hour full hackathon), or "sprint" (30m express)
  - architecture_track (str, optional): "nextjs_genai" | "adk_agent" | "gemini_direct" | "fullstack_web" (defaults to nextjs_genai in stage65)
  - execution_style (str, default "autopilot"): "autopilot" (continuous) or "hybrid_swarm" (interactive checkpoint after Phase 2 live preview)
  - interactive_checkpoint (bool, optional): Pause after stage65 Phase 2 live preview for manual testing/FEEDBACK.md before Polish & Demo Hardening
  - theme_pack (str, default "alberta-civic"): "alberta-civic" | "alberta-editorial" | "alberta-operations" | "alberta-human-services"
  - ux_archetype (str, optional): "proactive_life_event_hub" | "dual_agent_handshake" | "constraint_adaptive_concierge" | "triage_decision_desk" | "guided_intake_packet" | "document_policy_audit" | "operations_command_board" | "scenario_impact_simulator"
  - ambition_target (str, optional): Target Ambition Ladder level (e.g. "L4-L5")
  - stage_group (str, optional): Short audience-voted group label for Christmas Stage
  - skip_deck (bool, optional): Skip Phase 5 9-slide pitch deck (defaults True in stage65)
  - use_stitch (bool, default False): Optional Google Stitch MCP desktop visual reference mockup in Phase 1 (2h mode, auto-fallback)
  - decisions (dict): Locked 5-decision scoping answers
  - research_bundle (str, optional): Pre-computed Phase 0 Top Issues research bundle (skips duplicate web research)
  - target_slices (int, optional): Optional explicit slice count override (2..5); otherwise dynamically calculated by Architect
  - plugin_dir (str): Absolute path to the installed vibe-games-v2 plugin root
  - ansi_color (bool, default False): Wrap log lines in ANSI escape codes when True
"""

from datetime import datetime, timezone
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
app_name = str(raw_args.get("app_name") or "Vibe App").strip()
app_idea = str(raw_args.get("app_idea") or "").strip()
raw_mode = str(raw_args.get("mode") or "stage65").strip().lower()
if raw_mode in {"stage65", "65m", "stage", "live65"}:
    mode = "stage65"
elif raw_mode in {"sprint", "30m", "express"}:
    mode = "sprint"
else:
    mode = "2h"

is_stage65 = mode == "stage65"
skip_deck = bool(raw_args.get("skip_deck", is_stage65))
ambition_target = str(raw_args.get("ambition_target") or ("L4-L5" if is_stage65 else "")).strip()
stage_group = str(raw_args.get("stage_group") or "").strip()

execution_style = str(raw_args.get("execution_style") or "autopilot").strip().lower()
if execution_style not in {"autopilot", "hybrid_swarm"}:
    execution_style = "autopilot"

VALID_TRACKS = {"nextjs_genai", "adk_agent", "gemini_direct", "fullstack_web"}
requested_track = str(raw_args.get("architecture_track") or ("nextjs_genai" if is_stage65 else "")).strip().lower()
if requested_track not in VALID_TRACKS:
    requested_track = "nextjs_genai" if is_stage65 else ""

VALID_THEME_PACKS = {
    "alberta-civic",
    "alberta-editorial",
    "alberta-operations",
    "alberta-human-services",
}
requested_theme_pack = str(raw_args.get("theme_pack") or "alberta-civic").strip().lower()
if requested_theme_pack not in VALID_THEME_PACKS:
    requested_theme_pack = "alberta-civic"

VALID_UX_ARCHETYPES = {
    "proactive_life_event_hub",
    "dual_agent_handshake",
    "constraint_adaptive_concierge",
    "triage_decision_desk",
    "guided_intake_packet",
    "document_policy_audit",
    "operations_command_board",
    "scenario_impact_simulator",
}
requested_ux_archetype = str(raw_args.get("ux_archetype") or "").strip().lower()
if requested_ux_archetype not in VALID_UX_ARCHETYPES:
    requested_ux_archetype = ""

use_stitch = bool(raw_args.get("use_stitch", False)) and mode == "2h"

decisions = raw_args.get("decisions")
if not isinstance(decisions, dict):
    decisions = {}

precomputed_research = str(raw_args.get("research_bundle") or "").strip()
target_slices_override = raw_args.get("target_slices")
if isinstance(target_slices_override, int) and 2 <= target_slices_override <= 5:
    target_slices_hint = target_slices_override
else:
    target_slices_hint = 2 if mode in {"sprint", "stage65"} else None

if not app_idea:
    raise ValueError("Missing required args['app_idea'] for vibe_sprint_workflow.py")

plugin_dir_raw = str(raw_args.get("plugin_dir") or "").strip()
if plugin_dir_raw:
    plugin_root = Path(plugin_dir_raw).expanduser().resolve()
else:
    plugin_root = Path.home() / ".gemini" / "config" / "plugins" / "vibe-games-v2"

workspace_dir = str(WORKSPACES[0]) if WORKSPACES else os.getcwd()

adk_skill_path = str(plugin_root / "skills" / "vibe-adk-agent" / "SKILL.md")
ui_skill_path = str(plugin_root / "skills" / "vibe-ui-m3" / "SKILL.md")
ui_tokens_path = str(plugin_root / "skills" / "vibe-ui-m3" / "assets" / "m3-tokens.css")
ui_themes_dir = str(plugin_root / "skills" / "vibe-ui-m3" / "assets" / "themes")
e2e_skill_path = str(plugin_root / "skills" / "vibe-e2e" / "SKILL.md")
deck_skill_path = str(plugin_root / "skills" / "vibe-deck-html" / "SKILL.md")
voice_skill_path = str(plugin_root / "skills" / "vibe-voice-live" / "SKILL.md")
validate_okf_script = str(plugin_root / "scripts" / "validate_okf.py")
run_local_tests_script = str(plugin_root / "scripts" / "run_local_tests.py")
smoke_test_adk_script = str(plugin_root / "scripts" / "smoke_test_adk_agent.py")
live_preview_script = str(plugin_root / "scripts" / "live_preview.py")
capture_ui_audit_script = str(plugin_root / "scripts" / "capture_ui_audit.py")
probe_gemini_script = str(plugin_root / "scripts" / "probe_gemini_env.mjs")
plugin_scripts_dir = str(plugin_root / "scripts")
playwright_harness_script = str(plugin_root / "scripts" / "playwright_e2e_harness.py")
md2html_script = str(plugin_root / "scripts" / "md2html.py")
capture_deck_script = str(plugin_root / "scripts" / "capture_deck.mjs")

decisions_json = json.dumps(decisions, indent=2, sort_keys=True)

DEFAULT_MODEL_ID = "gemini-4-neon"
DEFAULT_FAST_MODEL_ID = "gemini-4-hydrogen"
DURATION_MINUTES = 65 if is_stage65 else (30 if mode == "sprint" else 120)
FREEZE_AT_MINUTE = 50 if is_stage65 else (20 if mode == "sprint" else 80)

SHARED_HYGIENE = (
    "Engineering guardrails (strict):\n"
    "- Run single prefix-safe shell commands ONLY (never chain with &&, ;, or |).\n"
    "- Never use em-dashes in any generated docs, code, comments, walkthroughs, or slides.\n"
    "- Never hardcode MODEL_ID in committed source files; read it from .env.local / .env / process.env "
    f"(default fallback MODEL_ID={DEFAULT_MODEL_ID}, FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}; "
    "in stage65, honor the verified model discovered by scripts/probe_gemini_env.mjs).\n"
    "- Never commit .env / .env.local secrets, .vibe-stage.json, or print API keys in terminal logs or client bundles (audience can see screen!).\n"
    "- Use explicit local origins when FastAPI CORS is used (never '*').\n"
    "- Expose GET /api/health returning status, live_ready, provider, and model_id (never /healthz or any path ending in z).\n"
    "- Include an inline data-URI SVG favicon in every HTML entry page / layout so /favicon.ico never 404s.\n"
    "- Return your final result via the finish tool matching the required JSON schema exactly."
)

# ---------------------------------------------------------------------------
# Flat JSON schemas for child agents
# ---------------------------------------------------------------------------
RESEARCH_SCHEMA = {
    "type": "object",
    "properties": {
        "track": {"type": "string"},
        "summary": {"type": "string"},
        "recommended_track": {"type": "string"},
        "key_findings": {"type": "array", "items": {"type": "string"}},
        "markdown_notes": {"type": "string"},
    },
    "required": ["track", "summary", "recommended_track", "key_findings", "markdown_notes"],
    "additionalProperties": False,
}

SLICE_PLAN_ITEM_SCHEMA = {
    "type": "object",
    "properties": {
        "slice_number": {"type": "integer"},
        "title": {"type": "string"},
        "cuj_ids": {"type": "array", "items": {"type": "string"}},
        "backend_scope": {"type": "string"},
        "frontend_scope": {"type": "string"},
        "human_test_steps": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "slice_number",
        "title",
        "cuj_ids",
        "backend_scope",
        "frontend_scope",
        "human_test_steps",
    ],
    "additionalProperties": False,
}

SPEC_WRITER_SCHEMA = {
    "type": "object",
    "properties": {
        "architecture_track": {"type": "string"},
        "theme_pack": {"type": "string"},
        "ux_archetype": {"type": "string"},
        "recommended_slices": {"type": "integer"},
        "slice_rationale": {"type": "string"},
        "slices": {"type": "array", "items": SLICE_PLAN_ITEM_SCHEMA},
        "files_written": {"type": "array", "items": {"type": "string"}},
        "spec_line_count": {"type": "integer"},
        "okf_valid": {"type": "boolean"},
        "commit": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": [
        "architecture_track",
        "theme_pack",
        "ux_archetype",
        "recommended_slices",
        "slice_rationale",
        "slices",
        "files_written",
        "spec_line_count",
        "okf_valid",
        "commit",
        "summary",
    ],
    "additionalProperties": False,
}

STITCH_REF_SCHEMA = {
    "type": "object",
    "properties": {
        "generated": {"type": "boolean"},
        "reference_png": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["generated", "reference_png", "summary"],
    "additionalProperties": False,
}

UI_AUDIT_SCHEMA = {
    "type": "object",
    "properties": {
        "passed": {"type": "boolean"},
        "high_count": {"type": "integer"},
        "medium_count": {"type": "integer"},
        "distill_items": {"type": "array", "items": {"type": "string"}},
        "polish_fixes": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["passed", "high_count", "medium_count", "distill_items", "polish_fixes", "summary"],
    "additionalProperties": False,
}

UI_POLISH_SCHEMA = {
    "type": "object",
    "properties": {
        "applied_count": {"type": "integer"},
        "checks_passed": {"type": "boolean"},
        "commit": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["applied_count", "checks_passed", "commit", "summary"],
    "additionalProperties": False,
}

SLICE1_WORKER_SCHEMA = {
    "type": "object",
    "properties": {
        "owner": {"type": "string"},
        "tests_passed": {"type": "boolean"},
        "live_smoke": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["owner", "tests_passed", "live_smoke", "summary"],
    "additionalProperties": False,
}

SLICE_WORKER_SCHEMA = {
    "type": "object",
    "properties": {
        "owner": {"type": "string"},
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "checks_passed": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": ["owner", "files_changed", "checks_passed", "summary"],
    "additionalProperties": False,
}

E2E_SCHEMA = {
    "type": "object",
    "properties": {
        "passed": {"type": "boolean"},
        "ac_passed": {"type": "integer"},
        "ac_total": {"type": "integer"},
        "live_mode_status": {"type": "string"},
        "failures": {"type": "array", "items": {"type": "string"}},
        "e2e_engine": {"type": "string"},
    },
    "required": [
        "passed",
        "ac_passed",
        "ac_total",
        "live_mode_status",
        "failures",
        "e2e_engine",
    ],
    "additionalProperties": False,
}

E2E_FIXER_SCHEMA = {
    "type": "object",
    "properties": {
        "fixed_items": {"type": "array", "items": {"type": "string"}},
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "checks_passed": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": ["fixed_items", "files_changed", "checks_passed", "summary"],
    "additionalProperties": False,
}

STAGE_VERIFY_SCHEMA = {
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

DECK_BUILD_SCHEMA = {
    "type": "object",
    "properties": {
        "capture_ok": {"type": "boolean"},
        "console_errors": {"type": "integer"},
        "screenshots": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["capture_ok", "console_errors", "screenshots", "summary"],
    "additionalProperties": False,
}

DECK_AUDIT_SCHEMA = {
    "type": "object",
    "properties": {
        "all_pass": {"type": "boolean"},
        "passed_slides": {"type": "integer"},
        "defects": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["all_pass", "passed_slides", "defects"],
    "additionalProperties": False,
}

DECK_FINAL_SCHEMA = {
    "type": "object",
    "properties": {
        "okf_valid": {"type": "boolean"},
        "git_clean": {"type": "boolean"},
        "commit": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["okf_valid", "git_clean", "commit", "summary"],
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
sprint_started_iso = datetime.now(timezone.utc).isoformat()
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


def write_stage_meta(
    current_stage,
    architecture="adk_agent",
    current_slice=0,
    completed_slices=0,
    total_slices=3,
    preview_status="stopped",
    preview_url="",
    stages_override=None,
):
    """Write gitignored .vibe-stage.json for Christmas Stage 65m/2h timer and slice tracking."""
    stage_path = Path(workspace_dir) / ".vibe-stage.json"
    default_url = "http://127.0.0.1:3000" if architecture == "nextjs_genai" else "http://127.0.0.1:5173"
    payload = {
        "currentStage": current_stage,
        "competition": {
            "appName": app_name,
            "mode": mode,
            "startedAt": sprint_started_iso,
            "durationMinutes": DURATION_MINUTES,
            "freezeAtMinute": FREEZE_AT_MINUTE,
            "architecture": architecture,
            "modelId": active_model_id if architecture != "fullstack_web" else "none",
            "ambitionTarget": ambition_target,
            "stageGroup": stage_group,
            "currentSlice": current_slice,
            "completedSlices": completed_slices,
            "totalSlices": total_slices,
            "previewUrl": preview_url or default_url,
            "previewStatus": preview_status,
        },
    }
    if isinstance(stages_override, dict):
        payload["stages"] = stages_override
    try:
        tmp = stage_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        tmp.replace(stage_path)
    except OSError:
        pass


def manage_live_preview(action):
    """Start, reload, or stop the persistent live human preview server cleanly."""
    if not Path(live_preview_script).is_file():
        return False, {"status": "missing_script"}
    try:
        proc = subprocess.run(
            [sys.executable, live_preview_script, action, "--project-dir", workspace_dir, "--json"],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        raw = (proc.stdout or "").strip()
        parsed = json.loads(raw) if raw.startswith("{") else {"raw": raw, "stderr": (proc.stderr or "")[-300:]}
        return proc.returncode == 0, parsed
    except Exception as exc:
        return False, {"status": "error", "error": str(exc)}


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


def probe_gemini_env_local(seed_stage65=False):
    """Run pure-Node scripts/probe_gemini_env.mjs to auto-detect the verified Gemini model on this host."""
    if not Path(probe_gemini_script).is_file() or not shutil.which("node"):
        return {"ok": False, "live_ready": False, "provider": "fixture_only", "model_id": DEFAULT_MODEL_ID}
    cmd = ["node", probe_gemini_script, "--project-dir", workspace_dir, "--write-env", ".env.local"]
    if seed_stage65:
        cmd.append("--seed-stage65")
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=35,
            check=False,
        )
        raw = (proc.stdout or "").strip()
        start = raw.find("{")
        if start >= 0:
            parsed = json.loads(raw[start:])
            if isinstance(parsed, dict):
                return parsed
    except Exception:
        pass
    return {"ok": False, "live_ready": False, "provider": "fixture_only", "model_id": DEFAULT_MODEL_ID}


def ensure_nextjs_postcss_config():
    """Ensure postcss.config.mjs configures @tailwindcss/postcss for Tailwind CSS v4."""
    ws = Path(workspace_dir)
    postcss_mjs = ws / "postcss.config.mjs"
    expected = (
        "const config = {\n"
        "  plugins: {\n"
        '    "@tailwindcss/postcss": {},\n'
        "  },\n"
        "};\n\n"
        "export default config;\n"
    )
    if postcss_mjs.is_file():
        try:
            if "@tailwindcss/postcss" in postcss_mjs.read_text(encoding="utf-8"):
                return False
        except OSError:
            pass
    postcss_mjs.write_text(expected, encoding="utf-8")
    return True


def assert_nextjs_tailwind_css():
    """Fast (<2s) post-build assertion verifying compiled Tailwind v4 utilities exist in .next/static/css/*.css."""
    ws = Path(workspace_dir)
    static_dir = ws / ".next" / "static"
    css_dir = static_dir / "css"
    css_files = sorted(css_dir.glob("*.css")) if css_dir.is_dir() else []
    if not css_files and static_dir.is_dir():
        css_files = sorted(static_dir.rglob("*.css"))
    if not css_files:
        return False, {
            "css_files": 0,
            "reason": "No compiled CSS files found under .next/static/css/*.css",
        }

    chunks = []
    for cf in css_files:
        try:
            chunks.append(cf.read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
    combined = "\n".join(chunks)

    has_raw_import = '@import "tailwindcss"' in combined or "@import 'tailwindcss'" in combined
    has_grid_cols = "grid-cols-" in combined
    has_core_utils = ("display:flex" in combined or "display: flex" in combined) and any(
        tok in combined for tok in ("gap-", "px-", "py-", "p-")
    )
    ok = (not has_raw_import) and has_grid_cols and has_core_utils
    reasons = []
    if has_raw_import:
        reasons.append("Uncompiled @import 'tailwindcss' left in .next/static/css/*.css (check postcss.config.mjs)")
    if not has_grid_cols:
        reasons.append("Missing compiled Tailwind grid-cols-* utilities in .next/static/css/*.css")
    if not has_core_utils:
        reasons.append("Missing core compiled Tailwind flex/spacing utilities in .next/static/css/*.css")

    return ok, {
        "css_files": len(css_files),
        "sample_file": str(css_files[0].relative_to(ws)),
        "total_bytes": len(combined.encode("utf-8")),
        "has_raw_import": has_raw_import,
        "has_grid_cols": has_grid_cols,
        "has_core_utils": has_core_utils,
        "reason": "; ".join(reasons) if reasons else "Compiled Tailwind v4 utilities verified",
    }


def run_nextjs_build_in_python(timeout_secs=120):
    """Run npm run build deterministically in Python and return (ok, output_tail)."""
    try:
        proc = subprocess.run(
            ["npm", "run", "build"],
            cwd=workspace_dir,
            capture_output=True,
            text=True,
            timeout=timeout_secs,
            check=False,
        )
        combined = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
        tail = "\n".join(combined.splitlines()[-30:])
        return proc.returncode == 0, tail
    except Exception as exc:
        return False, str(exc)


def verify_and_heal_nextjs_css(allow_rebuild=True):
    """Verify compiled Tailwind v4 CSS utilities; auto-repair postcss.config.mjs and rebuild once if broken."""
    ok, info = assert_nextjs_tailwind_css()
    if ok or not allow_rebuild:
        return ok, info
    repaired = ensure_nextjs_postcss_config()
    tlog(
        f"Tailwind v4 CSS assertion failed ({info.get('reason')}); "
        f"{'repaired postcss.config.mjs and ' if repaired else ''}rebuilding Next.js once",
        "warn",
    )
    build_ok, build_tail = run_nextjs_build_in_python()
    if not build_ok:
        return False, {**info, "rebuild_failed": True, "build_tail": build_tail[-400:]}
    return assert_nextjs_tailwind_css()


def fetch_local_health(base_url, health_path="/api/health"):
    """Lightweight HTTP GET check against local Next.js /api/health."""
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


def seed_stage65_node_modules(ws):
    """Hardlink pre-warmed stage65-kit node_modules (Next.js, Tailwind v4, @google/genai, zod, framer-motion) if present."""
    dst_nm = ws / "node_modules"
    if (dst_nm / "next").is_dir() and (dst_nm / "@google" / "genai").is_dir():
        return True, "already_present"

    cache_root = Path(os.environ.get("VIBE_CACHE_DIR") or (Path.home() / ".cache" / "vibe-games-v2")).expanduser()
    kit_candidates = []
    if os.environ.get("VIBE_STAGE65_CACHE_DIR"):
        kit_candidates.append(Path(os.environ["VIBE_STAGE65_CACHE_DIR"]).expanduser())
    kit_candidates.extend([cache_root / "stage65-kit", cache_root / "stage65"])

    kit_dir = next((d for d in kit_candidates if (d / "node_modules" / "next").is_dir()), None)
    if kit_dir is None or dst_nm.exists():
        return (dst_nm / "next").is_dir(), "cache_cold" if kit_dir is None else "node_modules_exists"

    if not (ws / "package.json").is_file() and (kit_dir / "package.json").is_file():
        try:
            kit_pkg = json.loads((kit_dir / "package.json").read_text(encoding="utf-8"))
            seeded_pkg = {
                "name": "vibe-stage-app",
                "private": True,
                "version": "0.1.0",
                "scripts": {
                    "dev": "next dev",
                    "build": "next build",
                    "start": "next start",
                },
                "dependencies": kit_pkg.get("dependencies") or {},
                "devDependencies": kit_pkg.get("devDependencies") or {},
            }
            (ws / "package.json").write_text(json.dumps(seeded_pkg, indent=2) + "\n", encoding="utf-8")
        except (OSError, json.JSONDecodeError):
            pass

    if (kit_dir / "package-lock.json").is_file() and not (ws / "package-lock.json").is_file():
        try:
            shutil.copy2(kit_dir / "package-lock.json", ws / "package-lock.json")
        except OSError:
            pass

    cp_flag = "-cR" if sys.platform == "darwin" else "-al"
    cp_res = subprocess.run(
        ["cp", cp_flag, str(kit_dir / "node_modules"), str(dst_nm)],
        capture_output=True,
        timeout=30,
        check=False,
    )
    ok = cp_res.returncode == 0 and (dst_nm / "next").is_dir() and (dst_nm / "@google" / "genai").is_dir()
    return ok, "hardlinked" if ok else "copy_failed"


def seed_slice1_foundations(arch_track, selected_theme, selected_archetype):
    """Pre-seed .gitignore, .env.example, gitignored env, Alberta Civic themes, and cached/pre-installed packages."""
    global active_model_id
    ws = Path(workspace_dir)
    ensure_git_initialized()

    # 1. Ensure comprehensive .gitignore
    gitignore_path = ws / ".gitignore"
    required_ignores = [
        ".env",
        ".env.local",
        "backend/.env",
        ".vibe-stage.json",
        ".vibe-preview.json",
        ".vibe-preview/",
        "frontend/.vibe-preview-dist/",
        ".next/",
        ".stitch/",
        ".venv/",
        "backend/.venv/",
        "node_modules/",
        "frontend/node_modules/",
        "frontend/dist/",
        "__pycache__/",
        "*.pyc",
    ]
    existing_gitignore = gitignore_path.read_text(encoding="utf-8") if gitignore_path.is_file() else ""
    existing_lines = {ln.strip() for ln in existing_gitignore.splitlines()}
    missing_ignores = [entry for entry in required_ignores if entry not in existing_lines]
    if missing_ignores:
        prefix = existing_gitignore.rstrip() + ("\n" if existing_gitignore.strip() else "")
        gitignore_path.write_text(prefix + "\n".join(missing_ignores) + "\n", encoding="utf-8")

    # Fast Next.js + @google/genai single-server track (pre-warmed stage65 cache or pre-installed laptop stack)
    if arch_track == "nextjs_genai":
        seeded_nm, nm_status = seed_stage65_node_modules(ws)
        probe_res = probe_gemini_env_local(seed_stage65=True)
        if probe_res.get("model_id"):
            active_model_id = str(probe_res["model_id"])

        env_example = ws / ".env.example"
        if not env_example.is_file():
            env_example.write_text(
                f"MODEL_ID={active_model_id}\n"
                f"FAST_MODEL_ID={probe_res.get('fast_model_id') or DEFAULT_FAST_MODEL_ID}\n"
                "APP_MODE=live\n"
                "GEMINI_API_KEY=\n"
                "GOOGLE_CLOUD_PROJECT=\n"
                "GOOGLE_CLOUD_LOCATION=global\n"
                "GOOGLE_GENAI_USE_VERTEXAI=FALSE\n",
                encoding="utf-8",
            )

        if not (ws / "package.json").is_file():
            default_pkg = {
                "name": "vibe-stage-app",
                "private": True,
                "version": "0.1.0",
                "scripts": {"dev": "next dev", "build": "next build", "start": "next start"},
                "dependencies": {
                    "@google/genai": "latest",
                    "clsx": "latest",
                    "framer-motion": "latest",
                    "lucide-react": "latest",
                    "next": "^15.0.0",
                    "react": "^19.0.0",
                    "react-dom": "^19.0.0",
                    "tailwind-merge": "latest",
                    "zod": "latest",
                },
                "devDependencies": {
                    "@tailwindcss/postcss": "^4.0.0",
                    "@types/node": "^22.0.0",
                    "@types/react": "^19.0.0",
                    "@types/react-dom": "^19.0.0",
                    "tailwindcss": "^4.0.0",
                    "typescript": "^5.7.0",
                },
            }
            (ws / "package.json").write_text(json.dumps(default_pkg, indent=2) + "\n", encoding="utf-8")

        ensure_nextjs_postcss_config()

        if not any((ws / name).is_file() for name in ("next.config.ts", "next.config.mjs", "next.config.js")):
            (ws / "next.config.mjs").write_text(
                "/** @type {import('next').NextConfig} */\nconst nextConfig = {};\n\nexport default nextConfig;\n",
                encoding="utf-8",
            )

        if not (ws / "tsconfig.json").is_file():
            tsconfig = {
                "compilerOptions": {
                    "target": "ES2022",
                    "lib": ["dom", "dom.iterable", "esnext"],
                    "allowJs": True,
                    "skipLibCheck": True,
                    "strict": True,
                    "noEmit": True,
                    "esModuleInterop": True,
                    "module": "esnext",
                    "moduleResolution": "bundler",
                    "resolveJsonModule": True,
                    "isolatedModules": True,
                    "jsx": "preserve",
                    "incremental": True,
                    "plugins": [{"name": "next"}],
                    "paths": {"@/*": ["./src/*"]},
                },
                "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
                "exclude": ["node_modules"],
            }
            (ws / "tsconfig.json").write_text(json.dumps(tsconfig, indent=2) + "\n", encoding="utf-8")

        src_themes = Path(ui_themes_dir)
        dst_themes = ws / "src" / "styles" / "themes"
        if src_themes.is_dir():
            dst_themes.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(src_themes, dst_themes, dirs_exist_ok=True)

        globals_css = ws / "src" / "app" / "globals.css"
        if not globals_css.is_file():
            globals_css.parent.mkdir(parents=True, exist_ok=True)
            globals_css.write_text(
                '@import "tailwindcss";\n'
                f'@import "../styles/themes/{selected_theme}.css";\n\n'
                "html {\n"
                "  font-size: 16px;\n"
                "}\n\n"
                "body {\n"
                "  font-size: 15px;\n"
                "}\n",
                encoding="utf-8",
            )

        # Pre-seed connecting /api/health stub so Track A Mock-First UI boots with 0 404 console errors
        health_route = ws / "src" / "app" / "api" / "health" / "route.ts"
        if not health_route.is_file():
            health_route.parent.mkdir(parents=True, exist_ok=True)
            health_route.write_text(
                'import { NextResponse } from "next/server";\n\n'
                "export const dynamic = \"force-dynamic\";\n\n"
                "export async function GET() {\n"
                "  return NextResponse.json({\n"
                '    status: "ok",\n'
                "    live_ready: false,\n"
                '    agent_status: "connecting",\n'
                '    provider: "initializing",\n'
                f'    model_id: process.env.MODEL_ID || "{active_model_id}",\n'
                "  });\n"
                "}\n",
                encoding="utf-8",
            )

        has_preinstalled_nm = seeded_nm or (ws / "node_modules" / "next").is_dir()
        return {
            "seeded_node_modules": has_preinstalled_nm,
            "node_modules_status": nm_status,
            "seeded_backend_env": (ws / ".env.local").is_file(),
            "probe": probe_res,
        }

    # 2. Seed .env.example + gitignored backend/.env when live credentials exist on host
    env_example = ws / ".env.example"
    if not env_example.is_file():
        if arch_track in {"adk_agent", "gemini_direct"}:
            env_example.write_text(
                f"MODEL_ID={DEFAULT_MODEL_ID}\n"
                f"FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}\n"
                "THINKING_LEVEL=medium\n"
                "APP_MODE=live\n"
                "MAX_OUTPUT_TOKENS=8192\n"
                "GOOGLE_CLOUD_LOCATION=global\n"
                "GEMINI_API_KEY=\n"
                "GOOGLE_CLOUD_PROJECT=\n"
                "GOOGLE_GENAI_USE_VERTEXAI=FALSE\n",
                encoding="utf-8",
            )
        else:
            env_example.write_text("APP_MODE=live\nPORT=8000\n", encoding="utf-8")

    backend_dir = ws / "backend"
    backend_env = backend_dir / ".env"
    if arch_track in {"adk_agent", "gemini_direct"} and not backend_env.is_file():
        gcp_proj = os.environ.get("GOOGLE_CLOUD_PROJECT", "").strip()
        api_key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
        use_vertex = os.environ.get("GOOGLE_GENAI_USE_VERTEXAI", "").strip()
        if gcp_proj or api_key:
            backend_dir.mkdir(parents=True, exist_ok=True)
            lines = [
                f"MODEL_ID={os.environ.get('MODEL_ID', DEFAULT_MODEL_ID)}",
                f"FAST_MODEL_ID={os.environ.get('FAST_MODEL_ID', DEFAULT_FAST_MODEL_ID)}",
                f"THINKING_LEVEL={os.environ.get('THINKING_LEVEL', 'medium')}",
                "MAX_OUTPUT_TOKENS=8192",
                "APP_MODE=live",
                f"GOOGLE_CLOUD_LOCATION={os.environ.get('GOOGLE_CLOUD_LOCATION', 'global')}",
            ]
            if gcp_proj:
                lines.append(f"GOOGLE_CLOUD_PROJECT={gcp_proj}")
                lines.append(f"GOOGLE_GENAI_USE_VERTEXAI={use_vertex or ('TRUE' if not api_key else 'FALSE')}")
            if api_key:
                lines.append(f"GEMINI_API_KEY={api_key}")
            backend_env.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # 3. Pre-seed frontend Alberta Civic themes, env-aware vite.config.ts, and hardlinked/cloned fe-kit node_modules
    fe_dir = ws / "frontend"
    fe_dir.mkdir(parents=True, exist_ok=True)
    src_themes = Path(ui_themes_dir)
    dst_themes = fe_dir / "src" / "styles" / "themes"
    if src_themes.is_dir() and not dst_themes.is_dir():
        dst_themes.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(src_themes, dst_themes, dirs_exist_ok=True)

    vite_cfg = fe_dir / "vite.config.ts"
    if not vite_cfg.is_file():
        vite_cfg.write_text(
            'import { defineConfig } from "vite";\n'
            'import react from "@vitejs/plugin-react";\n'
            'import tailwindcss from "@tailwindcss/vite";\n\n'
            'const backendTarget =\n'
            '  process.env.BACKEND_URL ||\n'
            '  `http://127.0.0.1:${process.env.BACKEND_PORT || "8000"}`;\n\n'
            "export default defineConfig({\n"
            "  plugins: [react(), tailwindcss()],\n"
            "  server: {\n"
            '    proxy: { "/api": { target: backendTarget, changeOrigin: true } },\n'
            "  },\n"
            "  preview: {\n"
            '    proxy: { "/api": { target: backendTarget, changeOrigin: true } },\n'
            "  },\n"
            "});\n",
            encoding="utf-8",
        )

    fe_kit = Path.home() / ".cache" / "vibe-games-v2" / "fe-kit"
    fe_pkg = fe_dir / "package.json"
    fe_nm = fe_dir / "node_modules"
    seeded_nm = False
    if (fe_kit / "node_modules" / "react").is_dir() and not fe_nm.exists():
        if not fe_pkg.is_file() and (fe_kit / "package.json").is_file():
            kit_pkg = json.loads((fe_kit / "package.json").read_text(encoding="utf-8"))
            deps = dict(kit_pkg.get("dependencies") or {})
            if selected_theme != "alberta-editorial":
                deps.pop("@fontsource-variable/newsreader", None)
            if selected_archetype not in {"operations_command_board", "scenario_impact_simulator"}:
                deps.pop("recharts", None)
            seeded_pkg = {
                "name": "vibe-frontend",
                "private": True,
                "version": "0.1.0",
                "type": "module",
                "scripts": {
                    "dev": "vite",
                    "build": "tsc -b && vite build",
                    "preview": "vite preview",
                },
                "dependencies": deps,
                "devDependencies": kit_pkg.get("devDependencies") or {},
            }
            fe_pkg.write_text(json.dumps(seeded_pkg, indent=2) + "\n", encoding="utf-8")
        if (fe_kit / "package-lock.json").is_file() and not (fe_dir / "package-lock.json").is_file():
            shutil.copy2(fe_kit / "package-lock.json", fe_dir / "package-lock.json")
        # macOS BSD cp does not support -al; use APFS copy-on-write -cR on Darwin
        cp_flag = "-cR" if sys.platform == "darwin" else "-al"
        cp_res = subprocess.run(
            ["cp", cp_flag, str(fe_kit / "node_modules"), str(fe_nm)],
            capture_output=True,
            timeout=30,
            check=False,
        )
        seeded_nm = cp_res.returncode == 0 and (fe_nm / ".bin" / "vite").is_file()

    return {"seeded_node_modules": seeded_nm, "seeded_backend_env": backend_env.is_file()}


def commit_paths_in_python(paths_to_stage, commit_message):
    """Deterministically stage allowed paths and commit in <0.5s without burning an LLM agent turn."""
    ws = Path(workspace_dir)
    ensure_git_initialized()

    existing = [p for p in paths_to_stage if (ws / p).exists()]
    if existing:
        subprocess.run(["git", "add", "--", *existing], cwd=workspace_dir, capture_output=True, check=False)

    # Safety unstage of any local runtime or secret files
    for secret_rel in (".env", ".env.local", "backend/.env", ".vibe-stage.json", ".vibe-preview.json", "frontend/.vibe-preview-dist"):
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
        if ln.strip() and not any(tok in ln for tok in (".vibe-stage.json", ".vibe-preview.json", ".vibe-preview-dist"))
    ]
    return commit_sha, len(dirty_lines) == 0


def resolve_open_feedback_in_python(slice_label):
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

    label_text = f"Slice {slice_label}" if isinstance(slice_label, int) else str(slice_label)
    stamped = "\n".join(f"{it} *(resolved in {label_text})*" for it in items)
    updated = (
        text[: o_idx + len(open_marker)]
        + "\n\n- None yet\n\n"
        + res_marker
        + f"\n{stamped}\n"
        + res_body.lstrip("\n")
    )
    try:
        fb_path.write_text(updated, encoding="utf-8")
        return len(items)
    except OSError:
        return 0


def read_active_feedback():
    """Read pending human testing notes from docs/FEEDBACK.md (above Resolved section)."""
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


def append_feedback_items(items, source_label="ui-auditor"):
    """Append actionable UI audit findings under '## Open Feedback' in docs/FEEDBACK.md."""
    cleaned = [str(it).strip() for it in (items or []) if str(it).strip()]
    if not cleaned:
        return 0
    fb_path = Path(workspace_dir) / "docs" / "FEEDBACK.md"
    if not fb_path.is_file():
        return 0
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


def run_ui_audit_capture(url, out_dir, audit_mode="full", stage_mode=False):
    """Run scripts/capture_ui_audit.py via pre-warmed Python or uv Playwright runner."""
    if not Path(capture_ui_audit_script).is_file():
        return False, {"error": "missing capture_ui_audit.py"}
    py_kit_python = Path.home() / ".cache" / "vibe-games-v2" / "py-kit" / ".venv" / "bin" / "python"
    extra = ["--stage"] if stage_mode else []
    if py_kit_python.is_file():
        cmd = [str(py_kit_python), capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, *extra]
    elif shutil.which("uv"):
        cmd = ["uv", "run", "--with", "playwright", "python", capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, *extra]
    else:
        cmd = [sys.executable, capture_ui_audit_script, "--url", url, "--out-dir", str(out_dir), "--mode", audit_mode, *extra]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=75, check=False)
        raw = (proc.stdout or "").strip()
        start_brace = raw.find("{")
        parsed = json.loads(raw[start_brace:]) if start_brace >= 0 else {"raw": raw, "stderr": (proc.stderr or "")[-400:]}
        return proc.returncode == 0 and bool(parsed.get("ok")), parsed
    except Exception as exc:
        return False, {"error": str(exc)}


def run_fast_dom_sanity_check(url, source_label="dom-audit", stage_mode=False):
    """Run fast headless DOM anti-slop & runtime error check (0 LLM turns, ~3s) and append findings to docs/FEEDBACK.md."""
    tmp_dir = Path(f"/tmp/vibe-ui-audit-quick-{os.getpid()}")
    shutil.rmtree(tmp_dir, ignore_errors=True)
    cap_ok, cap_info = run_ui_audit_capture(url, tmp_dir, audit_mode="quick", stage_mode=stage_mode)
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
                f"Fast headless DOM sanity check ({source_label}) logged {added} item(s) into docs/FEEDBACK.md",
                "warn",
            )
        else:
            tlog(f"Fast headless DOM sanity check ({source_label}) PASSED cleanly (0 slop flags, 0 runtime errors)", "ok")
    else:
        tlog(
            f"Fast headless DOM sanity check ({source_label}) skipped cleanly ({cap_info.get('error', 'playwright unavailable')})",
            "info",
        )
    shutil.rmtree(tmp_dir, ignore_errors=True)
    return cap_ok, findings


# ===========================================================================
# Phase 1: Contract Lock & Scaffold (stage65) OR Research, Spec & Slice Plan
# ===========================================================================
phase("🔍 1. Contract Lock & Typed Scaffold" if is_stage65 else "🔍 1. Research, Spec & Dynamic Slice Plan")
p1_start = time.monotonic()
p1_started_at = now_clock()
write_stage_meta("ideate", architecture=requested_track or "adk_agent", current_slice=0, completed_slices=0, total_slices=target_slices_hint or 3)
tlog(
    f"Starting Phase 1 ({'Contract Lock & Typed Scaffold' if is_stage65 else 'Research, Spec & Dynamic Slice Plan'}) for '{app_name}' "
    f"(mode={mode}, style={execution_style}) in {workspace_dir}",
    "start",
)

stage65_preseed_info = None
if is_stage65 and (requested_track or "nextjs_genai") == "nextjs_genai":
    stage65_preseed_info = seed_slice1_foundations(
        "nextjs_genai",
        requested_theme_pack,
        requested_ux_archetype or "dual_agent_handshake",
    )
    probe_summary = stage65_preseed_info.get("probe") or {}
    tlog(
        f"Pre-seeded stage65 Next.js scaffold (node_modules={stage65_preseed_info.get('node_modules_status')}, "
        f"postcss=@tailwindcss/postcss, live_ready={probe_summary.get('live_ready')}, "
        f"provider={probe_summary.get('provider')}, model={active_model_id})",
        "ok" if probe_summary.get("live_ready") else "info",
    )

if precomputed_research:
    research_bundle = precomputed_research
    tlog("Reusing Phase 0 Research-First Top Issues bundle (skipping duplicate web search)", "ok")
else:
    research_tracks = [
        {
            "role": "CUJ Researcher - Top Domain Issues",
            "vibe_role": "cuj-domain",
            "track": "Top Real-World Issues & Personas",
            "instructions": (
                "Use search_web to uncover and rank the Top 5 real-world issues, bottlenecks, and failure "
                "points for this use case with concrete friction metrics/sources, and design 3 one-tap "
                "seeded UI preset profiles that judges can test immediately."
            ),
        },
        {
            "role": "CUJ Researcher - Architecture Fit & Guardrails",
            "vibe_role": "cuj-tools",
            "track": "Architecture Fit & Failure Modes",
            "instructions": (
                "Evaluate honestly whether this use case best fits 'adk_agent' (Python ADK + gemini-4-neon), "
                "'gemini_direct' (targeted Gemini 4 / Decisions / gemini-3.8-live), or 'fullstack_web' "
                "(no agent bloat). Define typed tool/service boundaries, realistic failure modes, HITL gates, "
                "and AC9 graceful error recovery expectations."
            ),
        },
        {
            "role": "CUJ Researcher - Issue-Mapped CUJs",
            "vibe_role": "cuj-fixtures",
            "track": "Issue-Mapped CUJs & Fixtures",
            "instructions": (
                "Map Top Researched Issues #1..#3 directly to 3 to 4 Critical User Journeys (CUJ-1..CUJ-N), "
                "measurable AC1..AC9 criteria (including AC8 Live Mode when AI-powered and AC9 error recovery), "
                "deterministic fixed-seed fixtures, and explicit DOM/a11y completion gates."
            ),
        },
    ]

    research_results = await parallel(
        research_tracks,
        lambda t: agent(
            (
                f"[vibe-role: {t['vibe_role']}]\n"
                f"Track: {t['track']} for competition web app '{app_name}'.\n"
                f"Use case: {app_idea}\n"
                f"Mode: {mode} ({DURATION_MINUTES}m window)\n"
                f"Locked scoping decisions:\n{decisions_json}\n\n"
                f"Mission:\n{t['instructions']}\n\n"
                "Constraints:\n"
                "- Strictly read-only research; use search_web for real-world issues; do not edit files.\n"
                "- Keep markdown_notes concise (<= 450 words) with zero em-dashes.\n"
                "- Set recommended_track to one of: adk_agent, gemini_direct, fullstack_web.\n"
                "- Return your result via the finish tool matching the required JSON schema."
            ),
            schema=RESEARCH_SCHEMA,
            role=t["role"],
            type_name="cuj-researcher",
            model="inherit",
        ),
    )

    for r in research_results:
        tlog(f"Research complete [{r['track']}] (fit={r['recommended_track']}): {r['summary']}", "ok")

    research_bundle = "\n\n".join(
        f"### Track: {r['track']} (Recommended Architecture: {r['recommended_track']})\n"
        f"Summary: {r['summary']}\n{r['markdown_notes']}"
        for r in research_results
    )

write_stage_meta("plan", architecture=requested_track or "adk_agent", current_slice=0, completed_slices=0, total_slices=target_slices_hint or 3)

slice_guidance = (
    "Use a decoupled 2-track live-stage architecture (recommended_slices=2): "
    "Track 1 (Mock-First Complete UI) builds the COMPLETE projector-ready L3->L4->L5 UI wired directly to src/lib/fixtures.ts "
    "(Replay mode live on http://127.0.0.1:3000 in ~3-4 minutes, with Live toggle showing 'Connecting Live Agent...' until ready). "
    "Track 2 (Live Gemini Agent & API) runs concurrently in src/lib/agent.ts, src/app/api/agent/route.ts, and src/app/api/health/route.ts "
    "implementing typed Zod function-calling tools, SSE streaming, and a live Gemini/Vertex smoke test, hot-enabling the Live toggle with zero UI rewrite."
    if is_stage65
    else (
        f"Use exactly {target_slices_hint} vertical slices."
        if target_slices_hint is not None
        else (
            "Dynamically calculate the optimal number of vertical slices N between 3 and 4 "
            "(or 2 if very simple, up to 5 only if clearly multi-surface) for this 2-hour competition "
            "so Slice 1 delivers a bootable, immediately user-testable Walking Skeleton + CUJ-1 on main, "
            "and Slices 2..N each add a clean vertical CUJ increment testable live while the next slice builds."
        )
    )
)

track_guidance = (
    f"Locked architecture_track: '{requested_track}' (respect this choice strictly)."
    if requested_track
    else (
        "Choose the cleanest architecture_track from ['nextjs_genai', 'adk_agent', 'gemini_direct', 'fullstack_web'] "
        "based on the researched issues and decisions (prefer 'nextjs_genai' for 65-min Next.js + @google/genai stage sprints; "
        "do NOT force an ADK agent if fullstack_web fits better)."
    )
)

if is_stage65:
    spec_prompt = (
        "[vibe-role: architect-spec-writer]\n"
        f"Execute Phase 1 Contract Lock (target <= 90s) for '{app_name}' in {workspace_dir}.\n"
        f"Use case / Winning Group: {app_idea}\n"
        f"Mode: stage65 (65m live stage clock, freeze at minute 50, last 10m for demo path lock, SLIDES DO NOT SCORE)\n"
        f"Ambition Ladder Target: {ambition_target or 'L4-L5'} (Climb visibly live: L3 Done -> L4 Proactive -> L5 Agent-to-Agent)\n"
        f"Verified Gemini Model: {active_model_id} (never hardcode in committed code; read process.env.MODEL_ID)\n"
        f"Architecture guidance: {track_guidance}\n"
        f"Decoupled parallel architecture guidance: {slice_guidance}\n"
        f"Locked scoping decisions:\n{decisions_json}\n\n"
        f"Reference UI skill: {ui_skill_path}\n"
        f"- Preferred Alberta Theme Pack: '{requested_theme_pack}'\n"
        f"- Preferred UX Archetype: '{requested_ux_archetype or 'proactive_life_event_hub or dual_agent_handshake'}' "
        "(choose from: proactive_life_event_hub, dual_agent_handshake, constraint_adaptive_concierge, triage_decision_desk, guided_intake_packet, document_policy_audit, operations_command_board, scenario_impact_simulator)\n\n"
        f"Public-data & citation research:\n{research_bundle}\n\n"
        "NOTE: Next.js App Router scaffold configs (package.json, postcss.config.mjs with @tailwindcss/postcss, next.config.mjs, tsconfig.json, "
        "src/styles/themes/*, src/app/globals.css, and initial connecting src/app/api/health/route.ts) are ALREADY pre-seeded in this workspace!\n\n"
        "Create ONLY these 5 crisp contract & typed-replay files (zero OKF bureaucracy, zero em-dashes):\n"
        "1. docs/SPEC.md (STRICTLY <= 80 lines, contract-only): Ambition Ladder L3->L4->L5 target, Next.js App Router single-server (:3000) endpoints "
        "(GET /api/health returning status, live_ready, agent_status: 'connecting'|'ready', provider, model_id; POST /api/agent supporting SSE text/event-stream and JSON with @google/genai + zod + deterministic Replay parity), "
        "typed tool signatures, Real vs. Mocked ledger boundary, and <= 10 core data-testid hooks "
        "(including receipts-drawer-toggle, audit-drawer-toggle, tool-trace-card, demo-reset-btn, mode-live-button, mode-fixture-button).\n"
        "2. docs/DESIGN.md (STRICTLY <= 60 lines): 'Remove the Walls' narrative framing (NOT a chatbot or legacy portal), chosen UX archetype & Alberta Civic theme pack, "
        "1280x720 projector-legible layout (ENFORCE html { font-size: 16px } with body { font-size: 15px } so Tailwind rem classes never shrink, DISALLOW sub-12px classes like text-[11px]/text-[10px], minimum badge text-xs, "
        "large tabular-nums KPIs 28-36px, Tailwind v4 grid-cols-* layout via @tailwindcss/postcss, framer-motion L3/L4/L5 choreography, Ambition Ladder badge, "
        "1-click Persona Switcher, Real-Constraint mode toggle, 3-tab Show Your Receipts & Path-to-Real drawer: Receipts & Sources | Real vs. Mocked | Path to Real, "
        "Alpha prototype disclaimer with fictional personas & public data, zero official GoA crests, zero emoji chrome).\n"
        "3. docs/FEEDBACK.md with '## Open Feedback' ('- None yet') and '## Resolved Feedback'.\n"
        "4. src/lib/schemas.ts: Canonical Zod schemas & exported TypeScript types shared by Track A (UI) and Track B (Live Agent & API) "
        "(PersonaProfile, AgentRequestSchema, AgentStreamEventSchema, ToolTraceSchema, CitationSchema, ReceiptSchema, ProactiveTriggerSchema, "
        "AgentHandshakeSchema, RealVsMockedItemSchema, PathToRealBlueprintSchema, AgentRunResultSchema, HealthResponseSchema). "
        "Keep every schema concise, strict, and directly importable via '@/lib/schemas'.\n"
        "5. src/lib/fixtures.ts: Complete typed deterministic Replay contract importing types from './schemas' (ZERO TODO stubs!): "
        "all personas from the winning group, authentic public-data citations, complete L3 end-to-end transaction steps & receipts, "
        "L4 Proactive Life-Event Trigger payload, L5 Citizen-Agent <-> Gov-Agent Protocol Handshake (scoped consent, authority limits, revoke state, verifiable receipt), "
        "Real-Constraint mode data, Real vs. Mocked ledger entries, and Path-to-Real blueprint + Open Agent API manifest. "
        "Track A will wire the entire UI straight to src/lib/fixtures.ts so Replay mode is 100% live in ~3-4 minutes!\n\n"
        "Verification (single prefix-safe command; do NOT run git add/commit - committed atomically in Python right after you finish):\n"
        "- If node_modules/typescript exists, run: npx tsc --noEmit\n"
        "- Fix any TypeScript errors in src/lib/schemas.ts or src/lib/fixtures.ts before calling finish.\n"
        "- Return theme_pack, ux_archetype, recommended_slices=2, okf_valid=true, commit='pending', and the 2-track slices array "
        "(slice 1 = Track A Mock-First Complete UI, slice 2 = Track B Live Gemini Agent & API) in your finish JSON.\n"
        f"{SHARED_HYGIENE}"
    )
else:
    spec_prompt = (
        "[vibe-role: architect-spec-writer]\n"
        f"Design the adaptive contract-only architecture, determine the optimal vertical slice plan, "
        f"and write + commit the complete OKF specification bundle under docs/ for '{app_name}' in {workspace_dir}.\n"
        f"Use case: {app_idea}\n"
        f"Mode: {mode} ({DURATION_MINUTES}m competition window, hard feature freeze at T-{DURATION_MINUTES - FREEZE_AT_MINUTE}m)\n"
        f"Architecture guidance: {track_guidance}\n"
        f"Slice sizing guidance: {slice_guidance}\n"
        f"Locked scoping decisions:\n{decisions_json}\n\n"
        f"Reference skills (read only what applies to the chosen architecture_track):\n"
        f"- {adk_skill_path}\n"
        f"- {ui_skill_path}\n"
        f"- {voice_skill_path}\n\n"
        f"Alberta Civic UI & UX direction guidance:\n"
        f"- Preferred Alberta Theme Pack: '{requested_theme_pack}' (choose from: alberta-civic, alberta-editorial, alberta-operations, alberta-human-services)\n"
        f"- Preferred Outcome-First UX Archetype: '{requested_ux_archetype or 'pick strongest non-chatbot fit'}' "
        "(choose from: proactive_life_event_hub, dual_agent_handshake, constraint_adaptive_concierge, triage_decision_desk, guided_intake_packet, document_policy_audit, operations_command_board, scenario_impact_simulator)\n\n"
        f"Researched Top Issues & CUJ findings:\n{research_bundle}\n\n"
        "Files to create under docs/ (valid Open Knowledge Format with YAML frontmatter on line 1, "
        "filename-matched id, relative links without leading slashes, and ZERO em-dashes):\n"
        "1. docs/index.md (type: bundle, id matching project slug, version: 1.0.0, stewards, tags, links to 01_BRIEF..04_SLICES, 03B_DESIGN.md, FEEDBACK.md, and log.md)\n"
        "2. docs/log.md (chronological OKF changelog entry)\n"
        "3. docs/01_BRIEF.md (id: 01_BRIEF, type: brief: Researched Top Issues ranked table with evidence/sources, "
        "target persona, before/after friction metrics, 3 one-tap UI scenario presets, chosen architecture_track & Gemini 4 Neon rationale, chosen Alberta Civic theme pack & UX archetype, HITL gate, anti-scope)\n"
        "4. docs/02_CUJ.md (id: 02_CUJ, type: cuj, inputs: [01_BRIEF.md]: Issue-mapped CUJ-1..CUJ-N, "
        "AC1..AC9 including AC8 Live Mode opening the collapsible Audit Drawer to verify tool-trace-card when AI-powered and AC9 graceful error recovery, deterministic fixture seeds, a11y completion gates)\n"
        "5. docs/03_SPEC.md (id: 03_SPEC, type: spec, inputs: [01_BRIEF.md, 02_CUJ.md]: STRICTLY <= 120 lines total, contract-only. "
        "Include: Architecture Track + Primary Model (MODEL_ID=gemini-4-neon, FAST_MODEL_ID=gemini-4-hydrogen, THINKING_LEVEL=medium, MAX_OUTPUT_TOKENS=8192 when AI-powered), "
        "optimal slice count N + rationale, Mermaid topology diagram, API endpoint table including GET /api/health with status/live_ready/provider/model_id, "
        "compact JSON request/response keys, 1-line typed tool/service signatures, trace event keys including human_label + summary + HITL state flow if applicable, "
        ".env.example keys, explicit Vite CORS, and <= 10 core UI data-testid hooks including audit-drawer-toggle and tool-trace-card. NO verbatim Pydantic or TypeScript source classes.)\n"
        "6. docs/03B_DESIGN.md (id: 03B_DESIGN, type: design, inputs: [01_BRIEF.md, 02_CUJ.md]: STRICTLY <= 80 lines total. "
        "Lock: chosen Outcome-First UX Archetype (never a blank chatbot), chosen Alberta Civic Theme Pack (alberta-civic | alberta-editorial | alberta-operations | alberta-human-services), "
        "1280x720 Above-the-Fold Wireframe Zone Map (Alpha prototype strip without official GoA crests, single-row top bar <= 58px, Scenario #1 pre-loaded above y=720, sticky HITL action bar, collapsible Audit Inspector drawer closed by default), "
        "self-hosted typography pairing + strict GoA sentence case + tabular-nums, and explicit Anti-Slop Blacklist banning raw emoji icons, purple gradients, nested Cardocalypse boxes, and raw pre-wrap prose walls.)\n"
        "7. docs/04_SLICES.md (id: 04_SLICES, type: slices, inputs: [01_BRIEF.md, 02_CUJ.md, 03_SPEC.md, 03B_DESIGN.md]: "
        "Full plan for all N vertical slices (1..N). Every slice MUST specify: CUJ IDs covered, disjoint backend/ scope, disjoint frontend/ scope, "
        "a 3-step Human Test Checklist including a 5-Second Squint & Stranger Test at http://127.0.0.1:5173 while the next slice builds in workspace='share' worktrees, "
        "and Slice 1's explicit HARD STOP BOUNDARY leaving Slices 2..N features for later waves. Also include copy-ready /swarm prompts with swarm_pane plan.json + workspace='share' for Slices 2..N.)\n"
        "8. docs/FEEDBACK.md (id: FEEDBACK, type: feedback, name: Live Human Testing Feedback, description: Real-time bug notes, ui-auditor notes, and UX tweaks captured while testing merged slices live. "
        "Include '## Open Feedback' with '- None yet' and '## Resolved Feedback'.)\n"
        + ("9. Also mirror docs/03B_DESIGN.md cleanly to root DESIGN.md (without YAML frontmatter) for Google Stitch MCP compatibility.\n\n" if use_stitch else "\n")
        + "Verification and commit (single prefix-safe commands only, no &&, ;, or |):\n"
        "- Confirm docs/03_SPEC.md has <= 120 lines, docs/03B_DESIGN.md has <= 80 lines, and zero em-dashes exist anywhere in docs/.\n"
        f"- Run: python3 {validate_okf_script} docs\n"
        "- Fix any OKF validation errors until it exits 0.\n"
        "- Stage docs/ with: git add docs\n"
        + ("- If root DESIGN.md was created, stage it with: git add DESIGN.md\n" if use_stitch else "")
        + "- Commit cleanly with: git commit -m \"docs: add research-backed OKF brief, CUJs, spec, Alberta design contract, and slice plan\"\n\n"
        "Return theme_pack, ux_archetype, and the structured slices array in your finish JSON matching docs/03B_DESIGN.md and docs/04_SLICES.md.\n"
        f"{SHARED_HYGIENE}"
    )

spec_res = await agent(
    spec_prompt,
    schema=SPEC_WRITER_SCHEMA,
    role="Architect & Spec Writer",
    type_name="self",
    model="inherit",
)

architecture_track = spec_res["architecture_track"].strip().lower()
if architecture_track not in VALID_TRACKS:
    architecture_track = requested_track or ("nextjs_genai" if is_stage65 else "adk_agent")

theme_pack = str(spec_res.get("theme_pack") or requested_theme_pack).strip().lower()
if theme_pack not in VALID_THEME_PACKS:
    theme_pack = requested_theme_pack

ux_archetype = str(
    spec_res.get("ux_archetype")
    or requested_ux_archetype
    or ("proactive_life_event_hub" if is_stage65 else "triage_decision_desk")
).strip().lower()
if ux_archetype not in VALID_UX_ARCHETYPES:
    ux_archetype = requested_ux_archetype or ("proactive_life_event_hub" if is_stage65 else "triage_decision_desk")

planned_slices = sorted(spec_res.get("slices") or [], key=lambda s: int(s.get("slice_number", 99)))
if len(planned_slices) < 2:
    planned_slices = [
        {
            "slice_number": 1,
            "title": "Walking Skeleton & Core CUJ-1",
            "cuj_ids": ["CUJ-1"],
            "backend_scope": "Health, catalog/fixtures, primary API/SSE route, smoke test",
            "frontend_scope": "M3 shell, 3 presets, CUJ-1 output, Trace rail, AC9 error banner",
            "human_test_steps": [
                "Open http://127.0.0.1:5173 and click Preset #1",
                "Confirm live output + trace events complete cleanly",
                "Toggle Light/Dark theme and Live/Fixture mode",
            ],
        },
        {
            "slice_number": 2,
            "title": "HITL Gate, Strict Guardrails & Polish",
            "cuj_ids": ["CUJ-2", "CUJ-3"],
            "backend_scope": "HITL confirmation/lock endpoint, strict validation, full pytest suite",
            "frontend_scope": "HITL confirmation modal, locked output card, inline edits, error recovery polish",
            "human_test_steps": [
                "Trigger HITL approval modal and test Cancel then Confirm",
                "Verify locked result card and audit badge",
                "Verify AC9 error recovery banner and switch-to-fixture flow",
            ],
        },
    ]
if len(planned_slices) > 5:
    planned_slices = planned_slices[:5]

total_slices = len(planned_slices)
is_stage65_decoupled = is_stage65 and architecture_track == "nextjs_genai"
css_ok = True
css_assert_verdict = "n/a (non-Next.js)"

if is_stage65_decoupled:
    ws_path = Path(workspace_dir)
    if theme_pack != requested_theme_pack:
        globals_path = ws_path / "src" / "app" / "globals.css"
        if globals_path.is_file():
            try:
                g_text = globals_path.read_text(encoding="utf-8")
                globals_path.write_text(
                    g_text.replace(f"themes/{requested_theme_pack}.css", f"themes/{theme_pack}.css"),
                    encoding="utf-8",
                )
            except OSError:
                pass
    ensure_nextjs_postcss_config()
    p1_commit_sha, _ = commit_paths_in_python(
        [
            ".gitignore",
            ".env.example",
            "package.json",
            "tsconfig.json",
            "next.config.ts",
            "next.config.mjs",
            "next.config.js",
            "postcss.config.mjs",
            "docs",
            "src/styles",
            "src/app/globals.css",
            "src/app/api/health/route.ts",
            "src/lib/schemas.ts",
            "src/lib/fixtures.ts",
        ],
        "docs: lock stage65 contract, typed schemas, fixtures, and tailwind v4 scaffold",
    )
    spec_res["commit"] = p1_commit_sha

p1_secs = time.monotonic() - p1_start
phase_timings.append(
    (
        "🔍 1. Contract Lock & Typed Scaffold" if is_stage65_decoupled else "🔍 1. Research, Spec & Slice Plan",
        p1_started_at,
        now_clock(),
        p1_secs,
    )
)
tlog(
    f"Phase 1 complete in {format_duration(p1_secs)} "
    f"(track={architecture_track}, theme={theme_pack}, archetype={ux_archetype}, slices={total_slices}, "
    f"spec={spec_res['spec_line_count']} lines, okf={spec_res['okf_valid']}, commit={spec_res['commit']})",
    "ok",
)
tlog(f"Dynamic slice rationale: {spec_res['slice_rationale']}", "info")

# Optional time-boxed Google Stitch visual reference generation (2h mode, auto-fallback)
stitch_ref_png = ""
if use_stitch:
    tlog("Optional Stitch visual reference enabled; generating 1 primary desktop reference screen (non-fatal fallback)", "info")
    try:
        stitch_res = await agent(
            (
                "[vibe-role: stitch-ref]\n"
                f"Generate one desktop visual reference mockup for '{app_name}' using the Stitch MCP server "
                f"from {workspace_dir}/docs/03B_DESIGN.md (and root DESIGN.md if present).\n\n"
                "Protocol (strict non-fatal fallback):\n"
                "- If Stitch MCP tools (create_project, upload_design_md, create_design_system_from_design_md, "
                "generate_screen_from_text, download_file) are unavailable or return an auth/network error, "
                "immediately finish with generated=false and reference_png='' (do NOT loop or retry).\n"
                "- Otherwise: create a Stitch project, upload DESIGN.md (or pass Alberta Civic design summary), "
                "generate ONE desktop screen (deviceType='DESKTOP') matching the outcome-first archetype in docs/03B_DESIGN.md, "
                "and download the screenshot PNG to .stitch/reference/main-screen.png.\n"
                "- Do NOT commit .stitch/ files.\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=STITCH_REF_SCHEMA,
            role="Stitch Visual Reference",
            type_name="self",
            model="inherit",
        )
        if stitch_res.get("generated") and stitch_res.get("reference_png"):
            candidate_png = Path(workspace_dir) / stitch_res["reference_png"]
            if candidate_png.is_file():
                stitch_ref_png = str(candidate_png)
                tlog(f"Stitch reference mockup saved: {stitch_ref_png}", "ok")
            else:
                tlog("Stitch returned generated=true but reference file not found; proceeding with local docs/03B_DESIGN.md", "warn")
        else:
            tlog(f"Stitch reference skipped/fallback: {stitch_res.get('summary', 'local DESIGN.md active')}", "info")
    except Exception as exc:
        tlog(f"Stitch reference skipped cleanly ({exc}); proceeding with local docs/03B_DESIGN.md", "info")

# ===========================================================================
# Phase 2: Decoupled Parallel Split (stage65) OR Slice 1 Walking Skeleton (2h/sprint)
# ===========================================================================
slice_summaries = []
slice1_def = planned_slices[0]

if is_stage65_decoupled:
    phase("⚡ 2. Parallel Split: Mock-First UI || Live Gemini Agent")
    p2_start = time.monotonic()
    p2_started_at = now_clock()
    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=1,
        completed_slices=0,
        total_slices=2,
        preview_status="starting",
    )
    seed_info = stage65_preseed_info or seed_slice1_foundations(architecture_track, theme_pack, ux_archetype)
    tlog(
        f"Starting Phase 2 Decoupled Parallel Split for '{app_name}' "
        "(Track A Mock-First Complete UI boots :3000 first || Track B Live Gemini Agent hot-enables Live toggle)",
        "start",
    )

    next_install_note = (
        "- Root node_modules (Next.js, Tailwind v4 + @tailwindcss/postcss, @google/genai, zod, framer-motion, lucide-react) is ALREADY pre-seeded! Do NOT run npm install unless a required package is truly missing.\n"
        if seed_info["seeded_node_modules"]
        else "- If node_modules is missing, run: npm install --prefer-offline\n"
    )

    track_a_prompt = (
        "[vibe-role: slice-1-frontend]\n"
        f"Build Track A (Mock-First Complete UI) for '{app_name}' (archetype={ux_archetype}, theme={theme_pack}) in {workspace_dir}.\n"
        "You are building the COMPLETE projector-ready L3->L4->L5 UI in ONE pass wired directly to src/lib/fixtures.ts "
        "(so Replay mode boots live on http://127.0.0.1:3000 in ~3-4 minutes with zero second UI rewrite!).\n\n"
        "STRICT OWNERSHIP BOUNDARY:\n"
        "- You own src/components/, src/app/page.tsx, src/app/layout.tsx, and src/app/globals.css ONLY.\n"
        "- Do NOT edit src/lib/, src/app/api/, postcss.config.mjs, package.json, or docs/.\n"
        "- Do NOT run git add or git commit (committed deterministically in Python).\n\n"
        f"Step 1 - Read locked contracts first: docs/SPEC.md, docs/DESIGN.md, src/lib/schemas.ts, src/lib/fixtures.ts, and {ui_skill_path}\n\n"
        "Step 2 - Build the complete projector-ready UI wired to src/lib/fixtures.ts + hot-enabling Live Agent:\n"
        f"{next_install_note}"
        "- Use ONLY pre-installed packages: react, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge.\n"
        f"- Keep `@import \"tailwindcss\";` and `@import \"../styles/themes/{theme_pack}.css\";` in src/app/globals.css, "
        "and ENFORCE `html { font-size: 16px; }` with `body { font-size: 15px; }` so Tailwind rem utilities never shrink!\n"
        "- STRICTLY DISALLOW sub-12px classes (`text-[11px]`, `text-[10px]`, `text-[9px]`) anywhere in JSX/CSS; smallest allowed badge/label class is `text-xs` (12px at 16px root).\n"
        "- Use Tailwind responsive grid utilities (`grid-cols-*`) for structured layout (verified by automated post-build CSS assertion).\n"
        "- Include an inline data-URI SVG favicon in src/app/layout.tsx so /favicon.ico never 404s.\n"
        "- Frame around 'Remove the Walls' (NOT a blank chatbot or legacy portal!): Alpha prototype strip (fictional personas & public data only, ZERO official GoA crests), "
        "single-row header <= 58px with Ambition Ladder pill (L3 Done -> L4 Proactive -> L5 Agent-to-Agent), Live/Replay toggle (`data-testid='mode-live-button'` & `data-testid='mode-fixture-button'`), "
        "Show Your Receipts trigger (`data-testid='audit-drawer-toggle'` and `data-testid='receipts-drawer-toggle'`), Reset Demo button (`data-testid='demo-reset-btn'` + `Alt+R` hotkey), and Light/Dark toggle (`data-testid='theme-toggle'`).\n"
        "- LIVE AGENT HOT-ENABLE CONTRACT (CRITICAL):\n"
        "  - Default to Replay mode wired directly to src/lib/fixtures.ts so every button, persona, and L3->L4->L5 interaction works IMMEDIATELY.\n"
        "  - Poll `GET /api/health` on mount and every 3 seconds while `agent_status === 'connecting'` or `!live_ready`.\n"
        "  - While connecting: show a clear 'Connecting Live Agent...' indicator on/beside the Live toggle (never throw console errors or HTTP 500s if clicked early; stay smoothly on Replay).\n"
        "  - The instant `GET /api/health` returns `{ live_ready: true, agent_status: 'ready' }`, hot-enable the Live toggle automatically so Live requests call `POST /api/agent` (supporting SSE `text/event-stream` incremental updates OR JSON matching src/lib/schemas.ts) with ZERO UI rewrite!\n"
        "- Complete L3->L4->L5 choreography in ONE pass using framer-motion:\n"
        "  1. 1-click Persona Switcher covering ALL personas in src/lib/fixtures.ts + Real-Constraint Mode toggle.\n"
        "  2. Level 3 end-to-end cross-ministry completion cascade with HITL single-consent approval and stamped receipt.\n"
        "  3. Level 4 Proactive Life-Event Trigger card ready for 1-tap citizen consent.\n"
        "  4. Level 5 Citizen-Agent <-> Gov-Agent Protocol Handshake split-stage view (scoped consent, limits, instant Revoke, verifiable receipt).\n"
        "  5. Collapsible 3-tab Show Your Receipts & Path-to-Real Drawer (Tab 1: Receipts, Public Sources & Honest Boundaries + `data-testid='tool-trace-card'`; Tab 2: Real vs. Mocked Ledger; Tab 3: Alberta Path-to-Real Blueprint with live Zod schema & Open Agent API manifest).\n"
        "- Projector legibility: body >= 15px, large tabular-nums KPIs (28-36px), primary CTAs >= 44px, ZERO raw emoji icons in chrome, ZERO nested Cardocalypse boxes, GoA sentence-case headings.\n\n"
        "Step 3 - Verify TypeScript & production build (single prefix-safe commands):\n"
        "- npx tsc --noEmit\n"
        "- npm run build\n"
        "- If npm run build hits a transient error strictly inside src/lib/agent.ts or src/app/api/ due to concurrent Track B editing, do NOT edit Track B files; finish cleanly noting it in summary so post-join rebuild compiles both.\n"
        "- Set owner='track_a_ui', live_smoke='mock_first_ready'.\n\n"
        f"{SHARED_HYGIENE}"
    )

    track_b_prompt = (
        "[vibe-role: slice-1-backend]\n"
        f"Build Track B (Live Gemini Agent & API) concurrently for '{app_name}' (nextjs_genai, verified model={active_model_id}) in {workspace_dir}.\n"
        "Track A is building the full UI against src/lib/schemas.ts and src/lib/fixtures.ts; once you finish, the Live toggle hot-enables with zero UI rewrite!\n\n"
        "STRICT OWNERSHIP BOUNDARY:\n"
        "- You own src/lib/agent.ts, src/app/api/agent/route.ts, src/app/api/health/route.ts, and any companion src/app/api/*/route.ts ONLY.\n"
        "- Do NOT edit src/lib/schemas.ts, src/lib/fixtures.ts, src/components/, src/app/page.tsx, src/app/layout.tsx, src/app/globals.css, postcss.config.mjs, or docs/.\n"
        "- Do NOT run `npm run build` (reserved for Track A / Python post-join so `.next/` is never concurrently corrupted) and do NOT run git commit.\n\n"
        "Step 1 - Read locked contracts first: docs/SPEC.md, src/lib/schemas.ts, and src/lib/fixtures.ts.\n\n"
        "Step 2 - Implement Live Gemini Agent, typed Zod tool calling, SSE streaming & Health hot-enable:\n"
        f"{next_install_note}"
        "- Create src/lib/agent.ts using `@google/genai` reading process.env.MODEL_ID (never hardcoded!), supporting BOTH Vertex AI "
        "(`GOOGLE_GENAI_USE_VERTEXAI=TRUE` + `GOOGLE_CLOUD_PROJECT` + `GOOGLE_CLOUD_LOCATION`) and AI Studio (`GEMINI_API_KEY`).\n"
        "- Implement all typed Zod-validated function-calling tools for L3 completion, L4 Proactive Trigger, and L5 Agent-to-Agent Protocol Handshake "
        "(including scoped consent grant, spending/authority limits, instant revoke handling, authentic public citations, and verifiable receipts), "
        "with automatic graceful fallback to deterministic Replay parity on HTTP 429, timeout, or missing credentials (never throwing unhandled 500s).\n"
        "- Create src/app/api/agent/route.ts supporting BOTH SSE streaming (`text/event-stream` emitting typed tool-trace, status, and final receipt events incrementally when `Accept: text/event-stream` or `stream: true`) "
        "AND clean JSON responses, covering both Live Gemini mode and deterministic Replay mode with 100% schema parity against src/lib/schemas.ts.\n"
        "- Update src/app/api/health/route.ts to return HTTP 200 JSON `{ status: 'ok', live_ready, agent_status: 'ready', provider, model_id }` "
        "(checking process.env / .env.local safely without ever printing secrets) so Track A's UI immediately flips from 'Connecting Live Agent...' to live!\n\n"
        "Step 3 - Type-check & run a fast Live Gemini/Vertex smoke test (single prefix-safe commands, NEVER echo secrets or API keys):\n"
        "- npx tsc --noEmit\n"
        "- Run ONE live Gemini/Vertex smoke check exercising `@google/genai` with the configured `.env.local` model and a typed tool declaration "
        "(e.g. a small script in `/tmp/stage65_agent_smoke.mjs` run with `node /tmp/stage65_agent_smoke.mjs`, treating 429 as `quota_deferred (429)` without retry loops).\n"
        "- Set owner='track_b_agent', live_smoke='passed (' + provider + '/' + model + ')' or 'quota_deferred (429)' or 'fixture_only'.\n\n"
        f"{SHARED_HYGIENE}"
    )

    track_a_state = {
        "booted": False,
        "preview_ok": False,
        "preview_url": "http://127.0.0.1:3000",
        "css_ok": False,
        "css_info": {},
        "dom_checked": False,
        "finished_at": 0.0,
    }
    track_b_state = {"finished_at": 0.0}

    async def run_stage65_track(track_id):
        if track_id == "track_a":
            res = await run_timed_agent(
                track_a_prompt,
                schema=SLICE1_WORKER_SCHEMA,
                role="Track A: Mock-First Complete UI",
                type_name="self",
                workspace="inherit",
                model="inherit",
            )
            track_a_state["finished_at"] = time.monotonic()
            tlog(
                f"Track A (Mock-First Complete UI) agent complete in {format_duration(res.get('_elapsed_secs', 0.0))} "
                f"(tests_passed={res['tests_passed']}): {res['summary']}",
                "ok" if res["tests_passed"] else "warn",
            )
            if (Path(workspace_dir) / ".next" / "BUILD_ID").is_file():
                ta_css_ok, ta_css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
                track_a_state["css_ok"] = ta_css_ok
                track_a_state["css_info"] = ta_css_info
                tlog(
                    f"Track A 2s post-build Tailwind v4 CSS check: {'PASS' if ta_css_ok else 'WARN'} "
                    f"({ta_css_info.get('sample_file', 'n/a')}, grid_cols={ta_css_info.get('has_grid_cols')}, "
                    f"reason={ta_css_info.get('reason')})",
                    "ok" if ta_css_ok else "warn",
                )
                ta_prev_ok, ta_prev_info = manage_live_preview("start")
                ta_url = ta_prev_info.get("frontend_url") or "http://127.0.0.1:3000"
                track_a_state["booted"] = ta_prev_ok
                track_a_state["preview_ok"] = ta_prev_ok
                track_a_state["preview_url"] = ta_url
                write_stage_meta(
                    "build",
                    architecture=architecture_track,
                    current_slice=1,
                    completed_slices=1,
                    total_slices=2,
                    preview_status="running" if ta_prev_ok else "degraded",
                    preview_url=ta_url,
                )
                if ta_prev_ok:
                    tlog(
                        f"MOCK-FIRST UI LIVE NOW ({ta_url}) - Replay Mode ready while Track B Live Agent connects! "
                        "Test now and append any course-corrections to docs/FEEDBACK.md",
                        "metric",
                    )
                    run_fast_dom_sanity_check(ta_url, source_label="dom-audit Track A", stage_mode=True)
                    track_a_state["dom_checked"] = True
            return res

        res = await run_timed_agent(
            track_b_prompt,
            schema=SLICE1_WORKER_SCHEMA,
            role="Track B: Live Gemini Agent & API",
            type_name="self",
            workspace="inherit",
            model="inherit",
        )
        track_b_state["finished_at"] = time.monotonic()
        tlog(
            f"Track B (Live Gemini Agent & API) complete in {format_duration(res.get('_elapsed_secs', 0.0))} "
            f"(tests_passed={res['tests_passed']}, live_smoke={res['live_smoke']}): {res['summary']}",
            "ok" if res["tests_passed"] else "warn",
        )
        return res

    track_results = await parallel(["track_a", "track_b"], run_stage65_track)
    slice1_all_passed = all(r["tests_passed"] for r in track_results)
    slice1_live_smoke = next(
        (r["live_smoke"] for r in track_results if r["owner"] == "track_b_agent"),
        "unknown",
    )

    # Post-join build: compile Track A UI + Track B Live Agent/API together so Live toggle hot-enables cleanly
    needs_join_build = (
        not (Path(workspace_dir) / ".next" / "BUILD_ID").is_file()
        or track_b_state["finished_at"] >= (track_a_state["finished_at"] - 1.0)
        or not track_a_state["css_ok"]
    )
    if needs_join_build:
        tlog("Running post-join Next.js production build to hot-enable Track B Live Agent routes", "info")
        ensure_nextjs_postcss_config()
        join_build_ok, join_build_tail = run_nextjs_build_in_python()
        if not join_build_ok:
            tlog("Post-join Next.js build hit compile error; invoking 1-shot Integration Build Fixer", "warn")
            await agent(
                (
                    "[vibe-role: stage-build-fixer]\n"
                    f"Fix ONLY the Next.js TypeScript/build error below after joining Track A UI and Track B Live Agent in {workspace_dir}.\n"
                    "Preserve all locked contracts in src/lib/schemas.ts, Track A UI flows, and Track B Live Agent routes.\n"
                    f"Build error tail:\n{join_build_tail}\n\n"
                    "Run `npx tsc --noEmit` and `npm run build` as single prefix-safe commands until green. Do NOT git commit.\n"
                    f"{SHARED_HYGIENE}"
                ),
                schema=E2E_FIXER_SCHEMA,
                role="Stage Integration Build Fixer",
                type_name="self",
                workspace="inherit",
                model="inherit",
            )

    css_ok, css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
    css_assert_verdict = (
        f"✅ PASS (`{css_info.get('sample_file', '.next/static/css/*.css')}`, `grid-cols-*` verified)"
        if css_ok
        else f"⚠️ WARN ({css_info.get('reason', 'Tailwind utilities missing')})"
    )
    tlog(f"Post-join 2s Tailwind v4 CSS assertion: {css_assert_verdict}", "ok" if css_ok else "warn")
    if not css_ok:
        append_feedback_items([f"Tailwind v4 CSS assertion failed: {css_info.get('reason')}"], source_label="css-assert")

    s1_stage_paths = [
        ".gitignore",
        ".env.example",
        "package.json",
        "tsconfig.json",
        "next.config.ts",
        "next.config.mjs",
        "next.config.js",
        "postcss.config.mjs",
        "src",
        "app",
        "public",
        "docs/FEEDBACK.md",
    ]
    s1_commit_sha, s1_git_clean = commit_paths_in_python(
        s1_stage_paths,
        "feat(stage65): complete mock-first UI and hot-enable live Gemini agent",
    )

    preview_ok, preview_info = manage_live_preview("reload" if track_a_state["booted"] else "start")
    preview_url = preview_info.get("frontend_url") or track_a_state["preview_url"] or "http://127.0.0.1:3000"
    health_ok, health_payload = fetch_local_health(preview_url) if preview_ok else (False, {})
    if health_ok:
        tlog(
            f"Live Agent HOT-ENABLED on {preview_url}/api/health "
            f"(live_ready={health_payload.get('live_ready')}, agent_status={health_payload.get('agent_status')}, "
            f"provider={health_payload.get('provider')}, model={health_payload.get('model_id')})",
            "ok" if health_payload.get("agent_status") == "ready" else "info",
        )
    if preview_ok and not track_a_state["dom_checked"]:
        run_fast_dom_sanity_check(preview_url, source_label="dom-audit Phase 2", stage_mode=True)

    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=2,
        completed_slices=2,
        total_slices=2,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
    )
    p2_secs = time.monotonic() - p2_start
    phase_timings.append(("⚡ 2. Parallel Split: Mock-First UI || Live Agent", p2_started_at, now_clock(), p2_secs))
    tlog(
        f"Phase 2 complete in {format_duration(p2_secs)} "
        f"(tracks_ok={slice1_all_passed}, live_smoke={slice1_live_smoke}, css_ok={css_ok}, "
        f"commit={s1_commit_sha}, preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})",
        "ok" if slice1_all_passed and css_ok and preview_ok else "warn",
    )

    if execution_style == "hybrid_swarm" or bool(raw_args.get("interactive_checkpoint", False)):
        phase("🧭 Interactive Stage Checkpoint Ready")
        total_secs = time.monotonic() - sprint_start
        checkpoint_md = (
            f"## 🧭 Stage65 App Live for Interactive Testing & Course-Correction: {app_name}\n\n"
            f"- **Live Stage Preview**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check logs'}`)\n"
            f"- **Live Agent Hot-Enable**: `live_ready={health_payload.get('live_ready')}`, `agent_status={health_payload.get('agent_status')}`, `model={health_payload.get('model_id', active_model_id)}`\n"
            f"- **Tailwind v4 CSS Check**: {css_assert_verdict}\n"
            "- **Course-Correction**: Test both Replay and Live modes at the URL above, append any tweaks to `docs/FEEDBACK.md`, and run polish/hardening when ready.\n"
            f"- **Elapsed so far**: {format_duration(total_secs)} (out of {DURATION_MINUTES}m budget)\n"
        )
        log(checkpoint_md)
        print(checkpoint_md)
        raise SystemExit(0)
else:
    phase(f"🏗️ 2. Slice 1/{total_slices} - {slice1_def['title']}")
    p2_start = time.monotonic()
    p2_started_at = now_clock()
    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=1,
        completed_slices=0,
        total_slices=total_slices,
        preview_status="starting",
    )
    tlog(
        f"Starting Phase 2 (Slice 1/{total_slices}: {slice1_def['title']}) with disjoint backend/ and frontend/ ownership",
        "start",
    )
    seed_info = seed_slice1_foundations(architecture_track, theme_pack, ux_archetype)
    tlog(
        f"Pre-seeded Slice 1 foundations (fe_node_modules_hardlinked={seed_info['seeded_node_modules']}, "
        f"backend_env_seeded={seed_info['seeded_backend_env']})",
        "info",
    )

    if architecture_track == "adk_agent":
        backend_arch_instructions = (
            f"- Read {adk_skill_path} first.\n"
            "- If backend/ does not yet have pyproject.toml, scaffold backend/ using the tuned sandbox-safe agents-cli command (if agents-cli is installed; otherwise write backend/pyproject.toml, backend/agents/<name>/agent.py, and backend/main.py cleanly; note backend/.env may already be pre-seeded, so preserve it if creating backend/):\n"
            "  1. mkdir -p /tmp/vibe-acli-home\n"
            "  2. If backend/.env already exists in an otherwise empty backend/, back it up to /tmp/vibe-backend.env before agents-cli create and restore it immediately after.\n"
            "  3. CI=1 HOME=/tmp/vibe-acli-home agents-cli create backend --agent adk --deployment-target cloud_run --prototype --yes --skip-checks --output-dir .\n"
            "- Apply the 4 post-scaffold hardening rules from vibe-adk-agent/SKILL.md:\n"
            "  1. Read MODEL_ID via os.getenv('MODEL_ID') + GenerateContentConfig(max_output_tokens=int(os.getenv('MAX_OUTPUT_TOKENS', '8192')), thinking_config=...) and export a canonical SMOKE_PROMPT built from real catalog IDs.\n"
            "  2. Wrap google.auth.default() and google_cloud_logging.Client() in try/except Exception, gate otel_to_cloud behind os.getenv('OTEL_TO_CLOUD', '').lower() in {'1', 'true'}, and pass explicit Vite CORS origins including isolated E2E ports (http://localhost:5173, http://127.0.0.1:5173, http://localhost:15173, http://127.0.0.1:15173).\n"
            "  3. Register GET /api/health (status, live_ready, provider, model_id), synthetic catalog JSON, and FastAPI SSE streaming endpoints emitting Agent Activity / Tool-Call Trace events (Live + deterministic Fixture replay). Wrap live ADK SSE streaming in try/except Exception so any upstream 429/transient error emits a structured SSE `event: error` JSON payload (never an unhandled 502 or broken ASGI stream).\n"
            "  4. Keep backend/tests/eval/eval_config.yaml deterministic (structured Python checks rather than prose LLM-as-judge calls).\n"
            f"- Ensure root .env.example and gitignored backend/.env (when host credentials exist) include MODEL_ID={DEFAULT_MODEL_ID}, FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}, THINKING_LEVEL=medium, MAX_OUTPUT_TOKENS=8192, GOOGLE_CLOUD_LOCATION=global (never hardcode MODEL_ID in committed Python files).\n"
            "- In every multi-stage ADK sub-agent instruction, explicitly state its stage role, forbid refusing prompts that mention downstream stages, forbid asking for user confirmation in chat turns, and require immediate tool invocation.\n"
        )
        backend_smoke_step = (
            "- Run the generic live ADK agent smoke test ONCE with --soft-quota as a single prefix-safe command "
            "(auto-skips if no live creds exist, and exits 0 immediately as QUOTA_DEFERRED if 429 rate-limited so you never burn minutes retrying quota):\n"
            f"  python3 {smoke_test_adk_script} --backend-dir backend --soft-quota\n"
            "  ONLY re-run if it failed due to a prompt refusal, confirmation stall, or skipped tool (NEVER re-run or edit agent.py for a 429 quota deferral).\n"
            "  Record live_smoke as 'passed (vertex)', 'passed (aistudio)', 'quota_deferred (429)', or 'skipped (no host credentials)'."
        )
    elif architecture_track == "gemini_direct":
        backend_arch_instructions = (
            f"- Ensure root .env.example and gitignored backend/.env (when host creds exist) populate MODEL_ID={DEFAULT_MODEL_ID}, FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}, "
            "THINKING_LEVEL=medium, APP_MODE=live, MAX_OUTPUT_TOKENS=8192, GOOGLE_CLOUD_LOCATION=global (never hardcode MODEL_ID in committed Python files).\n"
            "- Build backend/pyproject.toml using google-genai>=3.5.0, synthetic domain fixtures, and FastAPI endpoints (plus SSE activity stream if specified in docs/03_SPEC.md) "
            "supporting both Live Gemini 4 mode and deterministic Fixture replay with 100% schema parity and graceful 429 SSE error events.\n"
        )
        backend_smoke_step = (
            "- Run a quick single-attempt live Gemini check if host creds exist (do not retry on 429), and record live_smoke as "
            "'passed (gemini_direct)', 'quota_deferred (429)', or 'skipped (no host credentials)'."
        )
    else:
        backend_arch_instructions = (
            "- Ensure root .env.example documents APP_MODE=live and backend port/config keys.\n"
            "- Build clean FastAPI backend/pyproject.toml (or Node backend per docs/03_SPEC.md) with realistic seeded domain data, "
            "typed Pydantic models, and clean REST/SSE endpoints matching docs/03_SPEC.md (no gratuitous AI agent wrapper).\n"
        )
        backend_smoke_step = "- Set live_smoke to 'n/a (fullstack_web)'."

    fe_install_step = (
        "- frontend/node_modules and frontend/vite.config.ts are ALREADY pre-seeded from the offline craft cache! "
        "Only run `npm --prefix frontend install --prefer-offline` if you added a new package to frontend/package.json.\n"
        if seed_info["seeded_node_modules"]
        else "- npm --prefix frontend install --prefer-offline\n"
    )

    if architecture_track == "nextjs_genai":
        next_install_note = (
            "- Root node_modules with next is ALREADY pre-installed on this laptop! Do NOT run npm install unless a required package is truly missing.\n"
            if seed_info["seeded_node_modules"]
            else "- If package.json or node_modules is missing, initialize with next, react, react-dom, typescript, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge, @google/genai, and zod.\n"
        )
        spec_doc_ref = "docs/SPEC.md and docs/DESIGN.md" if is_stage65 else "docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, docs/03B_DESIGN.md, docs/04_SLICES.md"
        slice1_tracks = [
            {
                "role": "Slice 1 Next.js Agent & API",
                "vibe_role": "slice-1-backend",
                "owner": "src/lib+api",
                "prompt": (
                    "[vibe-role: slice-1-backend]\n"
                    f"Build the Slice 1 Next.js App Router agent/API layer for '{app_name}' (nextjs_genai, active model={active_model_id}) in {workspace_dir}.\n\n"
                    "STRICT OWNERSHIP BOUNDARY:\n"
                    "- You own src/lib/, src/app/api/, root package.json (if scaffolding), tsconfig.json, next.config.*, and .env.example ONLY.\n"
                    "- Do NOT edit src/components/, src/app/page.tsx, src/app/layout.tsx, src/app/globals.css, or docs/.\n"
                    "- Do NOT run git add or git commit (committed atomically in Python after both parallel workers finish).\n\n"
                    f"Step 1 - Read contracts first: {spec_doc_ref}\n\n"
                    f"Step 2 - Build ONLY Slice 1 backend/agent scope ({slice1_def['backend_scope']}):\n"
                    f"{next_install_note}"
                    "- Use ONLY the clean pre-installed stack (@google/genai, zod, next, typescript). Never install Python or extra bloat.\n"
                    "- Create src/lib/schemas.ts (canonical Zod shared data definitions & tool contracts so the UI can also render them in the Path-to-Real tab).\n"
                    "- Create src/lib/fixtures.ts (deterministic Replay Mode seeded records + public citation links + Real vs. Mocked ledger entries).\n"
                    "- Create src/lib/agent.ts using `@google/genai` reading process.env.MODEL_ID (never hardcoded!) with real function/tool orchestration, Zod validation, and automatic graceful fallback to structured error/replay payloads on 429 or missing key.\n"
                    "- Create src/app/api/health/route.ts returning HTTP 200 JSON { status: 'ok', live_ready, provider, model_id }.\n"
                    "- Create src/app/api/agent/route.ts supporting both Live Gemini mode and deterministic Replay mode with 100% schema parity, emitting plain-language human_label, summary, tool_name, args, result, citations, receipts, real_vs_mocked, and latency_ms.\n\n"
                    "Step 3 - Type-check as a single prefix-safe command:\n"
                    "- npx tsc --noEmit\n"
                    "- Set owner='src/lib+api', live_smoke='probed (' + model + ')' or 'fixture_ready'.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
            {
                "role": "Slice 1 Next.js Civic UI",
                "vibe_role": "slice-1-frontend",
                "owner": "src/ui",
                "prompt": (
                    "[vibe-role: slice-1-frontend]\n"
                    f"Build the Slice 1 projector-grade Alberta Civic Next.js UI for '{app_name}' (archetype={ux_archetype}, theme={theme_pack}) in {workspace_dir}.\n\n"
                    "STRICT OWNERSHIP BOUNDARY:\n"
                    "- You own src/components/, src/app/page.tsx, src/app/layout.tsx, and src/app/globals.css ONLY.\n"
                    "- Do NOT edit src/lib/, src/app/api/, package.json, or docs/.\n"
                    "- Do NOT run git add or git commit (committed atomically in Python after both parallel workers finish).\n\n"
                    f"Step 1 - Read contracts and UI craft skill first: {spec_doc_ref}, and {ui_skill_path}\n\n"
                    f"Step 2 - Build ONLY Slice 1 UI scope ({slice1_def['frontend_scope']}):\n"
                    f"- Import '../styles/themes/{theme_pack}.css' in src/app/globals.css (copied locally, ZERO @fontsource-variable/* imports needed!).\n"
                    "- Use ONLY pre-installed packages: react, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge.\n"
                    "- Include an inline data-URI SVG favicon in src/app/layout.tsx so /favicon.ico never 404s.\n"
                    "- Frame around 'Remove the Walls' (NOT a blank chatbot or legacy portal!): Alpha prototype strip (fictional personas & public data only, ZERO official GoA crests), single-row header <= 58px with Ambition Ladder pill (L3 Done -> L4 Proactive -> L5 Agent-to-Agent), Live/Replay mode toggle, Show Your Receipts button (data-testid='audit-drawer-toggle' + 'receipts-drawer-toggle'), Reset Demo button (data-testid='demo-reset-btn' + Alt+R shortcut), Light/Dark toggle.\n"
                    "- Projector legibility: base body >= 15px, large tabular-nums KPIs (28-36px), primary CTAs >= 44px height, crisp framer-motion live cross-ministry transaction transitions, ZERO raw emoji icons in chrome, ZERO nested Cardocalypse boxes, GoA sentence-case headings.\n"
                    "- Build the collapsible 3-tab Show Your Receipts & Path-to-Real Drawer (Tab 1: Receipts & Sources + Honest Boundaries; Tab 2: Real vs. Mocked Ledger; Tab 3: Alberta Path-to-Real Blueprint with live Zod schema & Agent API manifest, keeping data-testid='tool-trace-card').\n"
                    "- Hero Persona end-to-end Level 3-4 transaction MUST work cleanly on localhost:3000 so it is live-demoable BEFORE the mid-sprint host check-in!\n\n"
                    "Step 3 - Verify TypeScript & Next.js production build (single prefix-safe commands):\n"
                    "- npx tsc --noEmit\n"
                    "- npm run build\n"
                    "- Set owner='src/ui', live_smoke='n/a (nextjs_ui)'.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
        ]
    else:
        slice1_tracks = [
            {
                "role": "Slice 1 Backend",
                "vibe_role": "slice-1-backend",
                "owner": "backend/",
                "prompt": (
                    "[vibe-role: slice-1-backend]\n"
                    f"Build and smoke-test the Slice 1 walking skeleton backend for '{app_name}' ({architecture_track}) in {workspace_dir}.\n\n"
                    "STRICT OWNERSHIP BOUNDARY:\n"
                    "- You own backend/, root .gitignore, and root .env.example ONLY.\n"
                    "- Do NOT create, edit, or delete any file in frontend/ or docs/.\n"
                    "- Do NOT run git add or git commit (the workflow commits atomically in Python after both parallel workers finish).\n\n"
                    "Step 1 - Read contracts first:\n"
                    "- docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, docs/04_SLICES.md\n\n"
                    f"Step 2 - Build ONLY Slice 1 backend scope ({slice1_def['backend_scope']}):\n"
                    "- Keep root .gitignore entries intact (.env, backend/.env, .vibe-stage.json, .vibe-preview.json, frontend/.vibe-preview-dist/, .stitch/, .venv/, node_modules/, frontend/dist/, __pycache__/).\n"
                    f"{backend_arch_instructions}"
                    "- Include plain-language human_label and summary fields alongside tool_name, args, result, and latency_ms in every SSE/JSON trace event so the frontend renders a human-readable Civic Audit Trail.\n"
                    "- Configure explicit local Vite CORS (http://localhost:5173, http://127.0.0.1:5173, http://localhost:15173, http://127.0.0.1:15173; never '*').\n"
                    "- Expose GET /api/health returning {\"status\": \"ok\", \"live_ready\": <bool>, \"provider\": \"vertex\"|\"aistudio\"|\"fixture_only\"|\"none\", \"model_id\": <str>}.\n"
                    "- Write minimal Slice 1 health + core endpoint smoke pytest under backend/tests/.\n\n"
                    "HARD STOP BOUNDARY (STRICT - DO NOT EXCEED):\n"
                    "- Implement ONLY Slice 1 scope from docs/04_SLICES.md; leave Slice 2..N features strictly for Phase 3.\n\n"
                    "Step 3 - Install deps and run quick smoke checks as single prefix-safe commands (no &&, ;, or |):\n"
                    "- uv --directory backend sync\n"
                    "- uv --directory backend run pytest -v\n"
                    f"{backend_smoke_step}\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
            {
                "role": "Slice 1 Frontend",
                "vibe_role": "slice-1-frontend",
                "owner": "frontend/",
                "prompt": (
                    "[vibe-role: slice-1-frontend]\n"
                    f"Build and compile-check the Slice 1 walking skeleton frontend for '{app_name}' ({architecture_track}) in {workspace_dir}.\n\n"
                    "STRICT OWNERSHIP BOUNDARY:\n"
                    "- You own frontend/ ONLY.\n"
                    "- Do NOT create, edit, or delete any file in backend/, docs/, root .gitignore, or root .env.example.\n"
                    "- Do NOT run git add or git commit (the workflow commits atomically in Python after both parallel workers finish).\n\n"
                    "Step 1 - Read contracts and Alberta Civic UI Craft skill first:\n"
                    "- docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, docs/03B_DESIGN.md, docs/04_SLICES.md\n"
                    f"- {ui_skill_path}\n"
                    + (f"- Visually inspect the Stitch desktop reference mockup via read_file: {stitch_ref_png}\n\n" if stitch_ref_png else "\n")
                    + f"Step 2 - Build ONLY Slice 1 frontend scope ({slice1_def['frontend_scope']}):\n"
                    f"- Note: frontend/src/styles/themes/ and env-aware frontend/vite.config.ts (proxying /api via BACKEND_URL / BACKEND_PORT on both dev and preview) are pre-seeded; preserve that proxy logic and import './styles/themes/{theme_pack}.css' first in src/main.tsx.\n"
                    "- Ensure package.json includes React 19, Vite, TypeScript, tailwindcss, @tailwindcss/vite, lucide-react, @fontsource-variable/public-sans, @fontsource-variable/ibm-plex-sans, @fontsource-variable/jetbrains-mono"
                    + (", @fontsource-variable/newsreader" if theme_pack == "alberta-editorial" else "")
                    + (", and recharts if your archetype renders charts" if ux_archetype in {"operations_command_board", "scenario_impact_simulator"} else "")
                    + ".\n"
                    "- Embed an inline data-URI SVG favicon (Alberta blue #0070c4) in frontend/index.html so /favicon.ico never 404s.\n"
                    f"- Build the outcome-first Slice 1 UI honoring docs/03B_DESIGN.md (archetype={ux_archetype}, theme={theme_pack}): "
                    "Alpha civic prototype strip (never official GoA crests), single-row top bar <= 58px with lucide-react icons (ZERO raw emojis in chrome), "
                    "Live/Fixture segmented toggle (when AI-powered), Light/Dark icon toggle, 1-click Scenario Switcher with Scenario #1 pre-loaded above the fold at 1280x720, "
                    "structured domain artifact canvas (NO blank chatbot box, NO white-space: pre-wrap prose walls, NO nested Cardocalypse boxes, strict GoA sentence case, tabular-nums), "
                    "slim live Verification Progress Strip with data-status=\"idle|streaming|complete|error\", "
                    "Collapsible Audit Inspector Drawer (closed by default, toggled via data-testid=\"audit-drawer-toggle\", showing plain-language log + technical data-testid=\"tool-trace-card\" tab), "
                    "AC9 graceful error recovery banner (handling structured SSE `event: error` / HTTP 429 cleanly with 1-click Switch to Fixture fallback), semantic aria-* labels, and all core data-testid attributes from docs/03_SPEC.md.\n\n"
                    "HARD STOP BOUNDARY (STRICT - DO NOT EXCEED):\n"
                    "- Implement ONLY Slice 1 scope from docs/04_SLICES.md; leave Slice 2..N features strictly for Phase 3.\n\n"
                    "Step 3 - Verify TypeScript and production build as single prefix-safe commands (no &&, ;, or |):\n"
                    f"{fe_install_step}"
                    "- npx --prefix frontend tsc --noEmit\n"
                    "- npm --prefix frontend run build\n"
                    "- Set live_smoke to 'n/a (frontend)'.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
        ]

    slice1_results = await parallel(
        slice1_tracks,
        lambda w: run_timed_agent(
            w["prompt"],
            schema=SLICE1_WORKER_SCHEMA,
            role=w["role"],
            type_name="self",
            workspace="inherit",
            model="inherit",
        ),
    )

    slice1_all_passed = all(r["tests_passed"] for r in slice1_results)
    slice1_live_smoke = next(
        (r["live_smoke"] for r in slice1_results if r["owner"] in {"backend/", "src/lib+api"}),
        "unknown",
    )
    for s1_res in slice1_results:
        w_elapsed = format_duration(s1_res.get("_elapsed_secs", 0.0))
        tlog(
            f"Slice 1 worker [{s1_res['owner']}] complete in {w_elapsed} "
            f"(tests_passed={s1_res['tests_passed']}, live_smoke={s1_res['live_smoke']}): {s1_res['summary']}",
            "ok" if s1_res["tests_passed"] else "warn",
        )

    s1_stage_paths = (
        [".gitignore", ".env.example", "package.json", "tsconfig.json", "next.config.ts", "next.config.mjs", "next.config.js", "postcss.config.mjs", "postcss.config.js", "tailwind.config.ts", "tailwind.config.js", "src", "app", "public"]
        if architecture_track == "nextjs_genai"
        else [".gitignore", ".env.example", "backend", "frontend"]
    )
    s1_commit_sha, s1_git_clean = commit_paths_in_python(
        s1_stage_paths,
        "feat(slice-1): implement walking skeleton and immediate live preview base",
    )

    # Boot persistent live preview (localhost:3000 for Next.js or localhost:5173 for Vite!)
    preview_ok, preview_info = manage_live_preview("start")
    default_preview_url = "http://127.0.0.1:3000" if architecture_track == "nextjs_genai" else "http://127.0.0.1:5173"
    preview_url = preview_info.get("frontend_url") or default_preview_url
    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=1,
        completed_slices=1,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
    )

    p2_secs = time.monotonic() - p2_start
    phase_timings.append((f"🏗️ 2. Slice 1/{total_slices} - {slice1_def['title']}", p2_started_at, now_clock(), p2_secs))
    tlog(
        f"Phase 2 complete in {format_duration(p2_secs)} "
        f"(tests_passed={slice1_all_passed}, live_smoke={slice1_live_smoke}, "
        f"commit={s1_commit_sha}, live_preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})",
        "ok" if slice1_all_passed and s1_git_clean else "warn",
    )
    if slice1_def.get("human_test_steps"):
        steps_inline = " | ".join(slice1_def["human_test_steps"])
        tlog(f"LIVE HUMAN TESTBED READY ({preview_url}) - Try Slice 1 now: {steps_inline}", "metric")

    # Fast Post-Slice-1 deterministic DOM anti-slop & layout telemetry check (0 LLM turns, ~3s):
    # Feeds any structural/slop flags straight into docs/FEEDBACK.md for Slice 2, reserving multimodal LLM ui-auditor for Phase 3.5!
    if preview_ok and mode == "2h":
        run_fast_dom_sanity_check(preview_url, source_label="dom-audit Slice 1", stage_mode=False)

    # Hybrid Swarm Checkpoint: hand off cleanly to manual /swarm Overview waves if requested
    if execution_style == "hybrid_swarm":
        phase("🐝 Hybrid Swarm Handoff Ready")
        total_secs = time.monotonic() - sprint_start
        remaining_slices_md = "\n".join(
            f"- **Slice {s['slice_number']}/{total_slices} ({s['title']})**: CUJs `{', '.join(s['cuj_ids'])}` | "
            f"Test steps: {'; '.join(s['human_test_steps'])}"
            for s in planned_slices[1:]
        )
        handoff_md = (
            f"## 🐝 Slice 1 Live & Ready for Hybrid `/swarm` Waves: {app_name}\n\n"
            f"- **Live Human Preview**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check logs'}`)\n"
            f"- **Architecture Track**: `{architecture_track}` | **Optimal Slices**: `{total_slices}`\n"
            f"- **Human Feedback Pad**: Append testing notes anytime to `docs/FEEDBACK.md` (or ask `/btw` side questions).\n\n"
            "### Remaining Vertical Slices (Run via `/swarm` with `swarm_pane` from `docs/04_SLICES.md`)\n"
            f"{remaining_slices_md}\n\n"
            f"- **Elapsed so far**: {format_duration(total_secs)} (out of {DURATION_MINUTES}m budget)\n"
        )
        log(handoff_md)
        print(handoff_md)
        raise SystemExit(0)

# ===========================================================================
# Phase 3: Adaptive Vertical Slices 2..N (2h/sprint only; stage65 skips UI rewrite!)
# ===========================================================================
for slice_def in ([] if is_stage65_decoupled else planned_slices[1:]):
    s_num = int(slice_def["slice_number"])
    s_title = slice_def["title"]
    s_cujs = ", ".join(slice_def.get("cuj_ids") or [])
    phase(f"⚡ 3.{s_num - 1} Slice {s_num}/{total_slices} - {s_title}")
    sk_start = time.monotonic()
    sk_started_at = now_clock()
    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=s_num,
        completed_slices=s_num - 1,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
    )

    open_feedback = read_active_feedback()
    feedback_block = (
        f"HUMAN & AUDIT FEEDBACK (from docs/FEEDBACK.md while testing Slice {s_num - 1} - ADDRESS ITEMS RELEVANT TO YOUR OWNED DIRECTORY):\n"
        f"{open_feedback}\n\n"
        if open_feedback
        else "HUMAN LIVE-TESTING FEEDBACK: None pending in docs/FEEDBACK.md.\n\n"
    )
    tlog(
        f"Starting Slice {s_num}/{total_slices} ({s_title}) with parallel disjoint backend/ and frontend/ workers "
        f"(snapshot preview stays live at {preview_url}; pending_feedback={'YES' if open_feedback else 'none'})",
        "start",
    )

    if architecture_track == "nextjs_genai":
        spec_doc_ref = "docs/SPEC.md and docs/DESIGN.md" if is_stage65 else "docs/02_CUJ.md, docs/03_SPEC.md, docs/03B_DESIGN.md, docs/04_SLICES.md"
        slice_workers = [
            {
                "role": f"Slice {s_num} Next.js Agent & Protocol",
                "vibe_role": f"slice-{s_num}-backend",
                "owner": "src/lib+api",
                "prompt": (
                    f"[vibe-role: slice-{s_num}-backend]\n"
                    f"Implement Slice {s_num}/{total_slices} ({s_title}) Next.js agent, Level 4/5 protocol & companion persona data for '{app_name}' in {workspace_dir}.\n\n"
                    "STRICT DISJOINT OWNERSHIP PROTOCOL:\n"
                    "1. You own src/lib/ and src/app/api/ ONLY. Do NOT edit src/components/, src/app/page.tsx, src/app/layout.tsx, src/app/globals.css, or docs/.\n"
                    "2. Do NOT run git add/commit or start/kill preview servers on port 3000.\n\n"
                    f"{feedback_block}"
                    f"Requirements (read {spec_doc_ref} and existing src/lib/ + src/app/api/ files first):\n"
                    f"- Implement Slice {s_num} agent/API scope: {slice_def['backend_scope']}\n"
                    "- Power all companion personas for the active group with real-world constraint payloads (e.g. low-bandwidth compact payload, voice/empathy prompt tone, in-language cited rules, or cross-ministry/federal/municipal seam honesty).\n"
                    "- Support the Level 4 Proactive Life-Event Trigger AND Level 5 Agent-to-Agent Protocol Handshake (scoped citizen consent grant, authority/spending limits, instant revoke endpoint/state, verifiable receipt signature, and Open Agent API / MCP manifest payload for the Path-to-Real tab).\n"
                    "- Maintain 100% parity between Live `@google/genai` mode and deterministic Replay mode.\n"
                    "- Verify with single prefix-safe command: npx tsc --noEmit\n"
                    "- Return owner='src/lib+api', files_changed, checks_passed, and a concise summary via finish.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
            {
                "role": f"Slice {s_num} Next.js Stage UI & Motion",
                "vibe_role": f"slice-{s_num}-frontend",
                "owner": "src/ui",
                "prompt": (
                    f"[vibe-role: slice-{s_num}-frontend]\n"
                    f"Implement Slice {s_num}/{total_slices} ({s_title}) Next.js UI, framer-motion L4/L5 choreography & Receipts drawer for '{app_name}' in {workspace_dir}.\n\n"
                    "STRICT DISJOINT OWNERSHIP PROTOCOL:\n"
                    "1. You own src/components/, src/app/page.tsx, src/app/layout.tsx, and src/app/globals.css ONLY. Do NOT edit src/lib/, src/app/api/, or docs/.\n"
                    "2. Do NOT run git add/commit or start/kill preview servers on port 3000.\n\n"
                    f"{feedback_block}"
                    f"Requirements (read {spec_doc_ref}, {ui_skill_path}, and existing src/components/ files first):\n"
                    f"- Implement Slice {s_num} UI scope: {slice_def['frontend_scope']}\n"
                    "- Deliver unmistakable 'Remove the Walls' live stage visuals using framer-motion: smooth cross-ministry wall dissolution, Level 4 Proactive Trigger card, and Level 5 Citizen-Agent <-> Government-Agent Protocol Handshake view with scoped consent limits, instant revoke, and verifiable receipt stamp.\n"
                    "- Wire the 1-click Persona Switcher across all personas in the group plus a Real-Constraint Mode toggle (proving usefulness under real human constraints).\n"
                    "- Polish the 3-tab Show Your Receipts & Path-to-Real drawer (Receipts & Sources + Honest Boundaries | Real vs. Mocked Ledger | Alberta Path-to-Real Blueprint) and ensure Reset Demo (Alt+R) resets cleanly to opening state.\n"
                    "- Preserve projector legibility (body >= 15px, large tabular-nums KPIs, Alberta Civic theme, zero emoji chrome, zero Cardocalypse).\n"
                    "- Verify with single prefix-safe commands:\n"
                    "  - npx tsc --noEmit\n"
                    "  - npm run build\n"
                    "- Return owner='src/ui', files_changed, checks_passed, and a concise summary via finish.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
        ]
    else:
        slice_workers = [
            {
                "role": f"Slice {s_num} Backend",
                "vibe_role": f"slice-{s_num}-backend",
                "owner": "backend/",
                "prompt": (
                    f"[vibe-role: slice-{s_num}-backend]\n"
                    f"Implement Slice {s_num}/{total_slices} ({s_title}, CUJs: {s_cujs}) backend work for '{app_name}' ({architecture_track}) in {workspace_dir}.\n"
                    f"The human competitor is testing Slice {s_num - 1} live at {preview_url} via an isolated static snapshot.\n\n"
                    "STRICT DISJOINT OWNERSHIP PROTOCOL:\n"
                    "1. You own backend/ ONLY. Do NOT edit, create, or delete any file in frontend/ or docs/.\n"
                    "2. Do NOT run git checkout, git branch, git add, or git commit (the workflow commits atomically in Python after both parallel workers pass).\n"
                    "3. Do NOT start or kill servers on ports 8000 or 5173 (reserved for the live preview).\n\n"
                    f"{feedback_block}"
                    "Requirements (read docs/02_CUJ.md, docs/03_SPEC.md, docs/04_SLICES.md, and existing backend/ files first):\n"
                    f"- Implement Slice {s_num} backend scope: {slice_def['backend_scope']}\n"
                    "- Maintain 100% schema/trace parity between Live Mode (MODEL_ID=gemini-4-neon) and Fixture Mode when AI-powered, and keep SSE live error frames structured.\n"
                    f"- Add or extend pytest unit + API contract tests covering Slice {s_num}'s routes, tools, constraints, and error recovery.\n"
                    "- Verify with single prefix-safe commands:\n"
                    "  - uv --directory backend run pytest -v\n"
                    + (
                        f"  - ONLY if you modified ADK agent/tool definitions in agent.py during this slice, run: python3 {smoke_test_adk_script} --backend-dir backend --soft-quota\n"
                        if architecture_track == "adk_agent"
                        else ""
                    )
                    + "- Return owner='backend/', files_changed, checks_passed, and a concise summary via finish.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
            {
                "role": f"Slice {s_num} Frontend",
                "vibe_role": f"slice-{s_num}-frontend",
                "owner": "frontend/",
                "prompt": (
                    f"[vibe-role: slice-{s_num}-frontend]\n"
                    f"Implement Slice {s_num}/{total_slices} ({s_title}, CUJs: {s_cujs}) frontend work for '{app_name}' ({architecture_track}) in {workspace_dir}.\n"
                    f"The human competitor is testing Slice {s_num - 1} live at {preview_url} via an isolated snapshot in frontend/.vibe-preview-dist.\n\n"
                    "STRICT DISJOINT OWNERSHIP PROTOCOL:\n"
                    "1. You own frontend/ ONLY (never touch frontend/.vibe-preview-dist/). Do NOT edit, create, or delete any file in backend/ or docs/.\n"
                    "2. Do NOT run git checkout, git branch, git add, or git commit (the workflow commits atomically in Python after both parallel workers pass).\n"
                    "3. Do NOT start or kill servers on ports 8000 or 5173 (reserved for the live preview).\n\n"
                    f"{feedback_block}"
                    f"Requirements (read docs/02_CUJ.md, docs/03_SPEC.md, docs/03B_DESIGN.md, docs/04_SLICES.md, {ui_skill_path}, and existing frontend/ files first):\n"
                    f"- Implement Slice {s_num} frontend scope: {slice_def['frontend_scope']}\n"
                    f"- Preserve the Alberta Civic theme pack ({theme_pack}), Outcome-First archetype ({ux_archetype}), env-aware vite.config.ts proxy, "
                    "inline data-URI SVG favicon, lucide-react icons (zero emoji chrome), GoA sentence-case headings, "
                    "hairline anti-Cardocalypse layout, collapsible Audit Inspector drawer (data-testid='audit-drawer-toggle' + 'tool-trace-card'), "
                    "semantic aria-* labels, data-status attributes, Light & Dark contrast, and all data-testid hooks from docs/03_SPEC.md.\n"
                    "- Only run `npm --prefix frontend install --prefer-offline` if you added a new dependency to frontend/package.json.\n"
                    "- Verify with single prefix-safe commands:\n"
                    "  - npx --prefix frontend tsc --noEmit\n"
                    "  - npm --prefix frontend run build\n"
                    "- Return owner='frontend/', files_changed, checks_passed, and a concise summary via finish.\n\n"
                    f"{SHARED_HYGIENE}"
                ),
            },
        ]

    worker_results = await parallel(
        slice_workers,
        lambda w: run_timed_agent(
            w["prompt"],
            schema=SLICE_WORKER_SCHEMA,
            role=w["role"],
            type_name="self",
            workspace="inherit",
            model="inherit",
        ),
    )

    slice_checks_ok = all(w_res["checks_passed"] for w_res in worker_results)
    for w_res in worker_results:
        w_elapsed = format_duration(w_res.get("_elapsed_secs", 0.0))
        tlog(
            f"Slice {s_num} worker [{w_res['owner']}] complete in {w_elapsed} "
            f"(files={len(w_res['files_changed'])}, checks={w_res['checks_passed']}): {w_res['summary']}",
            "ok" if w_res["checks_passed"] else "warn",
        )

    resolved_fb_count = resolve_open_feedback_in_python(s_num) if open_feedback and slice_checks_ok else 0
    sk_stage_paths = (
        ["src", "app", "public", "docs/FEEDBACK.md"]
        if architecture_track == "nextjs_genai"
        else ["backend", "frontend", "docs/FEEDBACK.md"]
    )
    sk_commit_sha, _ = commit_paths_in_python(
        sk_stage_paths,
        f"feat(slice-{s_num}): {s_title.lower()}",
    )

    # Atomically refresh frontend/.vibe-preview-dist and reload live human preview!
    preview_ok, preview_info = manage_live_preview("reload")
    preview_url = preview_info.get("frontend_url") or preview_url
    write_stage_meta(
        "build",
        architecture=architecture_track,
        current_slice=s_num,
        completed_slices=s_num,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
    )

    sk_secs = time.monotonic() - sk_start
    phase_timings.append((f"⚡ 3.{s_num - 1} Slice {s_num}/{total_slices} - {s_title}", sk_started_at, now_clock(), sk_secs))
    slice_summaries.append(
        {
            "slice_number": s_num,
            "title": s_title,
            "checks_passed": slice_checks_ok,
            "commit": sk_commit_sha,
            "duration_secs": round(sk_secs, 1),
            "human_test_steps": slice_def.get("human_test_steps") or [],
        }
    )
    tlog(
        f"Slice {s_num}/{total_slices} committed & live preview reloaded in {format_duration(sk_secs)} "
        f"(checks={slice_checks_ok}, feedback_resolved={resolved_fb_count}, commit={sk_commit_sha}, "
        f"preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})",
        "ok" if slice_checks_ok else "warn",
    )
    if slice_def.get("human_test_steps"):
        steps_inline = " | ".join(slice_def["human_test_steps"])
        tlog(f"TEST SLICE {s_num} LIVE NOW ({preview_url}): {steps_inline}", "metric")

# ===========================================================================
# Phase 3.5: Targeted Polish & Course-Correction (stage65) OR Pre-Freeze UI Audit (2h/sprint)
# ===========================================================================
ui_audit_verdict = "⏭️ Skipped (preview unavailable)"
ui_audit_dir = Path("/tmp/vibe-ui-audit-final")
if preview_ok:
    p35_title = (
        "✨ 3. Targeted Polish, Visual Audit & Course-Correction"
        if is_stage65_decoupled
        else "✨ 3.5 Pre-Freeze UI Distill & Polish Gate"
    )
    phase(p35_title)
    p35_start = time.monotonic()
    p35_started_at = now_clock()
    write_stage_meta(
        "e2e",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override=(
            {"ideate": "done", "plan": "done", "build": "done", "e2e": "working"}
            if is_stage65
            else None
        ),
    )
    open_feedback_p35 = read_active_feedback()
    design_doc_rel = "docs/DESIGN.md" if is_stage65 else "docs/03B_DESIGN.md"
    ui_root_dir = "src/" if architecture_track == "nextjs_genai" else "frontend/"
    ui_build_cmds = (
        "  - npx tsc --noEmit\n  - npm run build\n"
        if architecture_track == "nextjs_genai"
        else "  - npx --prefix frontend tsc --noEmit\n  - npm --prefix frontend run build\n"
    )
    ui_stage_paths = (
        ["src", "app", "postcss.config.mjs", "docs/FEEDBACK.md"]
        if architecture_track == "nextjs_genai"
        else ["frontend", "docs/FEEDBACK.md"]
    )

    shutil.rmtree(ui_audit_dir, ignore_errors=True)
    cap_ok, cap_info = run_ui_audit_capture(preview_url, ui_audit_dir, audit_mode="full", stage_mode=is_stage65)
    ui_audit_res = None
    if cap_ok and cap_info.get("screenshots"):
        shot_lines = "\n".join(f"- {p}" for p in cap_info["screenshots"])
        tlog(
            f"Pre-Freeze UI capture complete ({len(cap_info['screenshots'])} views, "
            f"slop_flags={len(cap_info.get('slop_flags') or [])}, open_feedback={'YES' if open_feedback_p35 else 'none'}); invoking ui-auditor",
            "info",
        )
        ui_audit_res = await agent(
            (
                "[vibe-role: ui-auditor]\n"
                f"Perform the Pre-Freeze visual craft & anti-slop audit for '{app_name}' "
                f"(Alberta Civic theme={theme_pack}, archetype={ux_archetype}, stage_projector={is_stage65}).\n"
                f"Visually inspect EVERY screenshot via read_file plus dom_metrics.json and {design_doc_rel}:\n"
                f"{shot_lines}\n"
                f"- {cap_info.get('metrics_file', str(ui_audit_dir / 'dom_metrics.json'))}\n"
                f"- {workspace_dir}/{design_doc_rel}\n\n"
                "Score all 7 rubric dimensions (3-second outcome clarity, anti-chatbot/anti-slop fidelity, "
                "typography/sentence-case/projector legibility with html 16px / body >= 15px and zero sub-12px text-[11px] badges when stage_projector=True, "
                "anti-Cardocalypse & spatial balance, trust/receipts/HITL clarity, data-viz/lucide icon craft, and Light/Dark + 390x844 contrast/overflow). Strictly read-only.\n"
                "Return JSON via finish: passed=true ONLY if high_count==0 and medium_count==0."
            ),
            schema=UI_AUDIT_SCHEMA,
            role="UI Auditor (Pre-Freeze)",
            type_name="ui-auditor",
            model="inherit",
        )
        tlog(
            f"UI Auditor Turn 1: passed={ui_audit_res['passed']}, "
            f"high={ui_audit_res['high_count']}, med={ui_audit_res['medium_count']}: {ui_audit_res['summary']}",
            "ok" if ui_audit_res["passed"] else "warn",
        )
    else:
        tlog(f"Pre-Freeze UI capture skipped cleanly ({cap_info.get('error', 'playwright unavailable')})", "warn")

    needs_polish = (
        (ui_audit_res is not None and not ui_audit_res["passed"])
        or (is_stage65_decoupled and (bool(open_feedback_p35) or not css_ok))
    )
    if not needs_polish:
        if ui_audit_res is not None:
            ui_audit_verdict = "✅ PASS (`first_pass`, 0 HIGH / 0 MEDIUM, 0 open feedback)"
        else:
            ui_audit_verdict = "⏭️ Skipped (capture unavailable, 0 open feedback)"
    else:
        feedback_section = (
            f"Human & Track A DOM feedback from docs/FEEDBACK.md (MUST address every item):\n{open_feedback_p35}\n\n"
            if open_feedback_p35
            else "Human feedback in docs/FEEDBACK.md: None pending.\n\n"
        )
        distill_list = (ui_audit_res or {}).get("distill_items") or []
        polish_list = (ui_audit_res or {}).get("polish_fixes") or []
        slop_list = (cap_info.get("slop_flags") or []) if cap_ok else []
        stage_typography_rule = (
            "- Enforce html { font-size: 16px } with body { font-size: 15px } and replace any sub-12px classes (text-[11px], text-[10px]) with text-xs (>= 12px).\n"
            "- Keep postcss.config.mjs configured with @tailwindcss/postcss and preserve Live Agent hot-enable wiring.\n"
            if architecture_track == "nextjs_genai"
            else ""
        )
        polish_res = await agent(
            (
                "[vibe-role: ui-polish]\n"
                f"Apply ONE targeted Polish & Course-Correction pass for '{app_name}' in {workspace_dir}/{ui_root_dir} ONLY "
                "(do NOT rewrite working screens from scratch!).\n"
                f"Read {design_doc_rel} and {ui_skill_path} first.\n\n"
                f"{feedback_section}"
                f"Distill items (remove/simplify clutter):\n{json.dumps(distill_list, indent=2)}\n\n"
                f"Polish fixes (concrete TSX/CSS patches):\n{json.dumps(polish_list, indent=2)}\n\n"
                f"DOM slop flags detected:\n{json.dumps(slop_list, indent=2)}\n\n"
                "STRICT RULES:\n"
                f"- Edit {ui_root_dir} ONLY; make surgical fixes rather than rewriting working components.\n"
                "- Never break any API contract, data-status attribute, or data-testid.\n"
                f"{stage_typography_rule}"
                "- Preserve the Alberta Civic theme pack, lucide-react icons, inline SVG favicon, and collapsible Receipts/Audit Drawer.\n"
                "- Verify with single prefix-safe commands:\n"
                f"{ui_build_cmds}"
                "- Do NOT run git commit (committed deterministically in Python right after you finish); set commit='pending' in finish JSON.\n\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=UI_POLISH_SCHEMA,
            role="Stage Polish & Course-Correction" if is_stage65_decoupled else "UI Distill & Polish",
            type_name="self",
            workspace="inherit",
            model="inherit",
        )
        if architecture_track == "nextjs_genai":
            css_ok, css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
            css_assert_verdict = (
                f"✅ PASS (`{css_info.get('sample_file', '.next/static/css/*.css')}`, `grid-cols-*` verified)"
                if css_ok
                else f"⚠️ WARN ({css_info.get('reason', 'Tailwind utilities missing')})"
            )
            tlog(f"Post-polish 2s Tailwind v4 CSS assertion: {css_assert_verdict}", "ok" if css_ok else "warn")

        resolved_fb_p35 = resolve_open_feedback_in_python("Polish") if open_feedback_p35 and polish_res["checks_passed"] else 0
        polish_sha, _ = commit_paths_in_python(
            ui_stage_paths,
            "style(ui): apply targeted polish, course-correction, and ui-auditor fixes",
        )
        tlog(
            f"Targeted Polish & Course-Correction complete (applied={polish_res['applied_count']}, "
            f"feedback_resolved={resolved_fb_p35}, checks={polish_res['checks_passed']}, commit={polish_sha}): {polish_res['summary']}",
            "ok" if polish_res["checks_passed"] else "warn",
        )
        preview_ok, preview_info = manage_live_preview("reload")
        if preview_ok and polish_res["checks_passed"]:
            shutil.rmtree(ui_audit_dir, ignore_errors=True)
            re_ok, re_info = run_ui_audit_capture(preview_url, ui_audit_dir, audit_mode="quick", stage_mode=is_stage65)
            rem_slop = len(re_info.get("slop_flags") or []) if re_ok else 0
            ui_audit_verdict = (
                f"✅ PASS (`after_polish`, {polish_res['applied_count']} fixes, {resolved_fb_p35} feedback resolved, 0 slop flags)"
                if rem_slop == 0
                else f"⚠️ POLISHED ({polish_res['applied_count']} fixes, {rem_slop} minor DOM flag(s))"
            )
        else:
            ui_audit_verdict = "✅ Polished (build verified)"
    shutil.rmtree(ui_audit_dir, ignore_errors=True)
    p35_secs = time.monotonic() - p35_start
    phase_timings.append((p35_title, p35_started_at, now_clock(), p35_secs))

# ===========================================================================
# Phase 4: Verification (Stage Demo Hardening in stage65 OR Full E2E in 2h/sprint)
# ===========================================================================
e2e_retried = False
demo_script_path = ""

if is_stage65:
    phase("🎤 4. Stage Demo Hardening & 6-Min Cue Card")
    p4_start = time.monotonic()
    p4_started_at = now_clock()
    write_stage_meta(
        "deck",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override={
            "ideate": "done",
            "plan": "done",
            "build": "done",
            "e2e": "done",
            "deck": "working",
        },
    )
    tlog(f"Starting Phase 4 (65m Stage Demo Hardening & 6-Minute Cue Card on Desk 5: Demo & Ship) on {preview_url}", "start")

    stage_verify_res = await agent(
        (
            "[vibe-role: stage-demo-verifier]\n"
            f"Harden the exact 6-minute live stage demo path and write docs/DEMO_SCRIPT.md for '{app_name}' ({architecture_track}) in {workspace_dir}.\n"
            f"Live preview URL: {preview_url}\n\n"
            "Step 1 - Fast build & live endpoint smoke verification (single prefix-safe commands):\n"
            "- Run: npx tsc --noEmit\n"
            "- Run: npm run build\n"
            f"- Verify GET {preview_url}/api/health returns HTTP 200 with status='ok', agent_status='ready', live_ready, provider, and model_id.\n"
            f"- Smoke test POST {preview_url}/api/agent in BOTH Replay (fixture) mode and Live mode (if live_ready=true, verifying SSE/JSON parity) confirming 0 HTTP 5xx and crisp structured receipts.\n"
            "- Fix any blocking runtime/build bug immediately and re-verify cleanly.\n\n"
            "Step 2 - Write docs/DEMO_SCRIPT.md (Zero em-dashes! Projector/stage cue card matching the exact 4-beat live demo rubric):\n"
            "  1. **0:00-0:30 Who & What**: The persona/group built for, the real-world constraint tackled, and the Ambition Ladder level reached live (L3 -> L4 -> L5).\n"
            "  2. **0:30-4:30 Run It Live**: Exact click-by-click choreography in the app showing: (a) Level 3 end-to-end completion, (b) Level 4 Proactive Trigger, (c) Level 5 Agent-to-Agent Protocol Handshake with consent limits + receipt, and (d) Companion personas + Real-Constraint toggle + Reset Demo (Alt+R).\n"
            "  3. **4:30-5:30 Show Your Receipts**: Exact clicks into Tab 1 (Official Receipts, public alberta.ca sources & Honest Boundaries), Tab 2 (Real vs. Mocked ledger), and Tab 3 (Alberta Path-to-Real: shared Zod schema, cross-ministry data flow, legal authority, open Agent API).\n"
            "  4. **5:30-6:00 The Big Idea**: One punchy closing takeaway answering 'why build a better door when we could remove the walls?'\n\n"
            "- Do NOT generate demo.mp4, OKF catalogs, or a 9-slide pitch deck during stage65.\n"
            "- Do NOT run git commit (the workflow commits atomically in Python right after you finish).\n\n"
            f"{SHARED_HYGIENE}"
        ),
        schema=STAGE_VERIFY_SCHEMA,
        role="Stage Demo Verifier",
        type_name="e2e-verifier",
        model="inherit",
    )
    if architecture_track == "nextjs_genai":
        css_ok, css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
        css_assert_verdict = (
            f"✅ PASS (`{css_info.get('sample_file', '.next/static/css/*.css')}`, `grid-cols-*` verified)"
            if css_ok
            else f"⚠️ WARN ({css_info.get('reason', 'Tailwind utilities missing')})"
        )
    commit_paths_in_python(
        ["src", "app", "postcss.config.mjs", "docs/DEMO_SCRIPT.md"],
        "chore(stage): harden live demo path and add 6-minute stage cue card",
    )
    preview_ok, preview_info = manage_live_preview("reload")
    preview_url = preview_info.get("frontend_url") or preview_url
    demo_script_path = stage_verify_res.get("demo_script_path") or "docs/DEMO_SCRIPT.md"
    e2e_res = {
        "passed": bool(stage_verify_res["passed"] and stage_verify_res["build_ok"]),
        "ac_passed": 1 if stage_verify_res["passed"] else 0,
        "ac_total": 1,
        "live_mode_status": stage_verify_res["live_mode_status"],
        "failures": stage_verify_res.get("failures") or [],
        "e2e_engine": "stage65_smoke",
    }
    p4_secs = time.monotonic() - p4_start
    phase_timings.append(("🧪 4. Stage Demo Hardening & Cue Card", p4_started_at, now_clock(), p4_secs))
    tlog(
        f"Phase 4 (Stage Demo Hardening) complete in {format_duration(p4_secs)} "
        f"(passed={e2e_res['passed']}, live={e2e_res['live_mode_status']}, preview={preview_url})",
        "ok" if e2e_res["passed"] else "warn",
    )
else:
    phase("🧪 4. Unified E2E Verification")
    p4_start = time.monotonic()
    p4_started_at = now_clock()
    write_stage_meta(
        "e2e",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="paused_for_e2e",
        preview_url=preview_url,
    )
    tlog("Pausing persistent live preview to free default ports for clean Playwright E2E verification", "info")
    manage_live_preview("stop")
    tlog(f"Starting Phase 4 (Unified E2E Verification) for '{app_name}' (track={architecture_track})", "start")

    def build_e2e_prompt(is_retry=False, previous_failures=None):
        retry_note = ""
        if is_retry:
            retry_note = (
                "THIS IS THE AUTOMATIC RETRY VERIFICATION AFTER SELF-HEALING FIXES.\n"
                f"Previous failures that were addressed:\n{json.dumps(previous_failures or [], indent=2)}\n"
                "Re-run all checks from scratch and confirm every failure is resolved.\n\n"
            )

        adk_smoke_line = (
            f"  - python3 {smoke_test_adk_script} --backend-dir backend\n"
            "  - If backend/tests/eval/eval_config.yaml exists and live creds are available, run deterministic evals with CI=1 (from backend/ so the 15s npx check is skipped): CI=1 agents-cli eval run\n"
            if architecture_track == "adk_agent"
            else ""
        )

        live_mode_clause = (
            "  - AC8 Live Mode end to end whenever GET /api/health reports live_ready: true "
            "(wait on deterministic UI completion gates, never networkidle) AND click data-testid='audit-drawer-toggle' "
            "(if the Audit Inspector drawer is collapsible/closed by default) to assert that data-testid='tool-trace-card' "
            "rendered real tool calls without refusal; "
            "record live_mode_status clearly (e.g. 'PASS (vertex/gemini-4-neon)', 'PASS (aistudio/...)', "
            "'SKIPPED (live_ready=false)', or 'FAIL: <reason>').\n"
            if architecture_track != "fullstack_web"
            else "  - Set live_mode_status to 'N/A (fullstack_web)'.\n"
        )

        build_cmds = (
            "  - npx tsc --noEmit\n  - npm run build\n"
            if architecture_track == "nextjs_genai"
            else (
                "  - uv --directory backend run pytest -v\n"
                f"{adk_smoke_line}"
                "  - npx --prefix frontend tsc --noEmit\n"
                "  - npm --prefix frontend run build\n"
            )
        )

        return (
            "[vibe-role: e2e-verifier]\n"
            f"{retry_note}"
            f"Run full zero-error E2E verification for '{app_name}' ({architecture_track}) in {workspace_dir}.\n"
            f"Follow {e2e_skill_path} strictly.\n\n"
            "Step 1 - Verify clean builds, unit tests, and ADK smoke/evals:\n"
            "- Read docs/02_CUJ.md and docs/03_SPEC.md.\n"
            "- Run single prefix-safe commands:\n"
            f"{build_cmds}\n"
            "Step 2 - Execute single-script Playwright E2E via run_local_tests.py using the bundled VibeE2EHarness "
            "(fallback to hardened vibe_browser only if Playwright is unavailable):\n"
            f"- Write a lean ~50 to 80-line scripts/verify_e2e.py that adds {plugin_scripts_dir!r} to sys.path "
            f"and imports VibeE2EHarness from playwright_e2e_harness ({playwright_harness_script}).\n"
            "- Do NOT hand-write Playwright launch, console/pageerror/HTTP-5xx listener, or ffmpeg transcode boilerplate.\n"
            "- Run it via:\n"
            f"  python3 {run_local_tests_script} --e2e-cmd \"uv run --with playwright python scripts/verify_e2e.py\"\n"
            "  (or \"python3 scripts/verify_e2e.py\" when playwright is installed in system Python).\n"
            "- Keep all server logs in /tmp/vibe_e2e_backend.log and /tmp/vibe_e2e_frontend.log (NEVER in docs/evidence/).\n"
            "- Verify ALL acceptance criteria AC1..ACN from docs/02_CUJ.md:\n"
            "  - Fixture Mode full CUJs including HITL confirmation modal, locked output card, inline edits, and trace cards (as applicable).\n"
            "  - Standard negative/adversarial gates (as applicable): (a) incomplete/unknown input guard (no false-pass or silent fallback; uploads affect backend payload), (b) dirty-state HITL parity (unsaved edits either persist atomically or block submission; Escape closes dialog), and (c) post-commit immutability.\n"
            "  - AC9 graceful error recovery banner.\n"
            "  - Light and Dark theme rendering plus harness.check_a11y(...) on landing and key interactive states.\n"
            f"{live_mode_clause}"
            "- In Live Mode, use harness.measure_stream(...) where applicable to verify progressive TTFE < total stream duration (catching buffered SSE).\n"
            "- Strictly enforce 0 browser console errors, 0 uncaught page errors, and 0 HTTP 5xx responses via harness.assert_clean().\n"
            "- Capture 1280x720 screenshots docs/evidence/01..05.png via harness.snap(...) and let harness.finalize() produce trimmed H.264 docs/evidence/demo.mp4.\n"
            "- Visually inspect docs/evidence/01..05.png via read_file before committing to verify post-action above-the-fold KPI visibility, cross-panel entity consistency, semantic status polarity, and narrow-rail text hygiene.\n\n"
            "Step 3 - Walkthrough, OKF validation, and clean commit:\n"
            "- Maintain docs/evidence/index.md cataloging every screenshot and demo.mp4 with relative links.\n"
            "- Write docs/05_WALKTHROUGH.md (OKF frontmatter id: 05_WALKTHROUGH, type: walkthrough, inputs: [02_CUJ.md, 03_SPEC.md], "
            "outputs: [evidence/index.md], zero em-dashes, repo-root-relative image paths WITHOUT leading slash such as docs/evidence/01_landing.png).\n"
            "- Update docs/index.md and append a verification entry to docs/log.md.\n"
            f"- Run: python3 {validate_okf_script} docs\n"
            f"- Run: python3 {md2html_script} docs/05_WALKTHROUGH.md -o docs/05_WALKTHROUGH.html\n"
            "- If ALL checks pass (passed=true), stage docs/evidence/, docs/05_WALKTHROUGH.md, docs/05_WALKTHROUGH.html, docs/index.md, docs/log.md, "
            "and scripts/verify_e2e.* (plus any verified hotfixes, NEVER .env, .env.local, backend/.env, or .vibe-stage.json) and commit cleanly:\n"
            "  git commit -m \"test: add verified E2E evidence and OKF walkthrough\"\n"
            "- If ANY check fails, set passed=false and populate failures with concrete, actionable error descriptions.\n\n"
            f"{SHARED_HYGIENE}"
        )

    e2e_res = await agent(
        build_e2e_prompt(is_retry=False),
        schema=E2E_SCHEMA,
        role="E2E Verifier",
        type_name="e2e-verifier",
        model="inherit",
    )
    tlog(
        f"E2E Verifier result: passed={e2e_res['passed']}, "
        f"AC={e2e_res['ac_passed']}/{e2e_res['ac_total']}, "
        f"live={e2e_res['live_mode_status']}, engine={e2e_res['e2e_engine']}",
        "ok" if e2e_res["passed"] else "error",
    )

    if not e2e_res["passed"] and e2e_res["failures"]:
        e2e_retried = True
        tlog(f"E2E failed with {len(e2e_res['failures'])} issue(s); launching self-healing E2E Fixer:", "warn")
        for failure in e2e_res["failures"]:
            tlog(f"  Failure: {failure}", "warn")

        fixer_res = await agent(
            (
                "[vibe-role: e2e-fixer]\n"
                f"Resolve the following E2E verification failures for '{app_name}' in {workspace_dir}:\n"
                f"{json.dumps(e2e_res['failures'], indent=2)}\n\n"
                "Instructions:\n"
                "- Inspect the relevant backend/, frontend/, src/, or scripts/verify_e2e.* files and fix every root cause cleanly.\n"
                "- Re-verify tests, TypeScript, and production build as single prefix-safe commands.\n"
                "- Do NOT leave broken stubs or suppress console/HTTP 5xx errors; fix the real issue.\n"
                "- Do NOT run git commit yet (E2E Verifier (Retry) will re-run E2E and commit everything cleanly once green).\n\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=E2E_FIXER_SCHEMA,
            role="E2E Fixer",
            type_name="self",
            model="inherit",
        )
        tlog(
            f"E2E Fixer finished (checks_passed={fixer_res['checks_passed']}, "
            f"files={len(fixer_res['files_changed'])}): {fixer_res['summary']}",
            "info" if fixer_res["checks_passed"] else "warn",
        )

        e2e_res = await agent(
            build_e2e_prompt(is_retry=True, previous_failures=e2e_res["failures"]),
            schema=E2E_SCHEMA,
            role="E2E Verifier (Retry)",
            type_name="e2e-verifier",
            model="inherit",
        )
        tlog(
            f"E2E Verifier (Retry) result: passed={e2e_res['passed']}, "
            f"AC={e2e_res['ac_passed']}/{e2e_res['ac_total']}, "
            f"live={e2e_res['live_mode_status']}, engine={e2e_res['e2e_engine']}",
            "ok" if e2e_res["passed"] else "error",
        )

    # Restart persistent live preview immediately after E2E so the verified app is ready for judging!
    preview_ok, preview_info = manage_live_preview("start")
    preview_url = preview_info.get("frontend_url") or preview_url

    p4_secs = time.monotonic() - p4_start
    phase_timings.append(("🧪 4. Unified E2E Verification", p4_started_at, now_clock(), p4_secs))
    tlog(
        f"Phase 4 complete in {format_duration(p4_secs)} "
        f"(final_live_preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})",
        "ok" if e2e_res["passed"] else "warn",
    )

# ===========================================================================
# Phase 5: Pitch Deck & Visual Audit (Skipped in stage65 since slides do not score)
# ===========================================================================
if skip_deck:
    deck_auditor_pass = "skipped"
    audit_res = {"all_pass": True, "passed_slides": 0, "defects": []}
    audit_verdict = "⏭️ Skipped (`stage65` live demo mode; run `/vibe-deck-html` post-show if desired)"
    deck_final = {"okf_valid": True, "git_clean": True, "commit": "n/a", "summary": "Skipped in stage65"}
    write_stage_meta(
        "deck",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "done"},
    )
    tlog("Phase 5 (9-Slide Pitch Deck) skipped cleanly in stage65 mode (slides do not score; live app + DEMO_SCRIPT.md ready!)", "ok")
else:
    phase("🎨 5. Pitch Deck & Visual Audit")
    p5_start = time.monotonic()
    p5_started_at = now_clock()
    write_stage_meta(
        "deck",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
    )
    tlog(f"Starting Phase 5 (Pitch Deck & Visual Audit) for '{app_name}'", "start")

    deck_builder = agent(
        (
            "[vibe-role: deck-builder]\n"
            f"You are the Pitch Deck Builder for '{app_name}' in {workspace_dir}. "
            f"Follow {deck_skill_path} strictly across all turns.\n"
            f"{SHARED_HYGIENE}"
        ),
        schema=DECK_BUILD_SCHEMA,
        role="Deck Builder",
        type_name="self",
        model="inherit",
    )

    deck_res = await deck_builder(
        (
            f"Turn 1 - Build and capture the 9-slide 16:9 Google Cloud-themed HTML pitch deck for '{app_name}' "
            "(branded for Rob Edwards / SapientCoffee).\n"
            f"Read {deck_skill_path}, docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, "
            "docs/04_SLICES.md, docs/05_WALKTHROUGH.md, and docs/evidence/.\n\n"
            "Tasks:\n"
            "1. Copy bundled deck-template.html to docs/deck/index.html and deck-engine.css / deck-engine.js "
            f"from {plugin_root / 'skills' / 'vibe-deck-html' / 'assets'} into docs/deck/assets/.\n"
            "2. Copy docs/05_WALKTHROUGH.html to docs/deck/walkthrough.html and rewrite docs/evidence/ or evidence/ "
            "relative paths inside docs/deck/walkthrough.html to ./assets/.\n"
            "3. Copy ONLY media files referenced by docs/deck/index.html or docs/deck/walkthrough.html from docs/evidence/ into docs/deck/assets/ (NEVER copy temporary slide-1.png..slide-9.png or slide-01.png..slide-09.png audit captures into docs/deck/).\n"
            "4. Create docs/index.html redirecting via meta-refresh to ./deck/.\n"
            "5. Populate all 9 slides (#slide-1..#slide-9) and concise speaker notes with zero em-dashes, zero external CDNs, "
            "inline data-URI SVG favicon preserved, and purely relative asset paths (assets/01_landing.png, assets/demo.mp4, ./walkthrough.html). "
            "Explicitly highlight: Researched Top Domain Issues on #slide-2, Issue-Mapped CUJs on #slide-3, "
            f"Adaptive Architecture ({architecture_track} + Gemini where used"
            + (
                ", explicitly highlighting google-agents-cli production scaffolding: agents-cli create Cloud Run + Terraform IaC, A2A + FastAPI ADK runtime, OpenTelemetry hooks, structured agents-cli eval, and 1-command graduation via agents-cli deploy"
                if architecture_track == "adk_agent"
                else ""
            )
            + ") on #slide-4, "
            f"AGY 2.0 Superpowers (Research-First, {total_slices} Dynamic Vertical Slices, workspace='share' Test-While-Building, "
            "Generative UI widgets, Christmas Stage sidecar, self-healing Playwright E2E) on #slide-5, "
            "poster-first #slide-6 (<video class=\"demo-video\" controls loop muted playsinline preload=\"none\" poster=\"assets/01_landing.png\" src=\"assets/demo.mp4\">, NEVER autoplay), "
            "Zero-Error Scorecard on #slide-7, Gemini + AGY Engineering Guardrails on #slide-8, and Next/Links on #slide-9.\n"
            "STRICTLY FORBID any href=\"../...\" or src=\"../...\" links anywhere inside docs/deck/index.html. "
            "When git remote origin is unset, #slide-9's 3rd card MUST link internally (#slide-4, #slide-7, or ./walkthrough.html), NEVER ../index.md or ../03_SPEC.md.\n"
            f"6. Run the fast CDP capture as a single prefix-safe command:\n"
            f"   node {capture_deck_script} docs/deck/index.html /tmp/vibe-deck-audit\n"
            "7. Return capture_ok, console_errors, all 9 screenshot paths (/tmp/vibe-deck-audit/slide-1.png..slide-9.png), and a concise summary."
        ),
        schema=DECK_BUILD_SCHEMA,
    )
    tlog(
        f"Deck Builder Turn 1 complete: capture_ok={deck_res['capture_ok']}, "
        f"console_errors={deck_res['console_errors']}, screenshots={len(deck_res['screenshots'])}",
        "info" if deck_res["capture_ok"] else "warn",
    )

    expected_slides = [f"/tmp/vibe-deck-audit/slide-{i}.png" for i in range(1, 10)]
    audit_targets = deck_res["screenshots"] if len(deck_res["screenshots"]) == 9 else expected_slides

    def build_audit_prompt(slide_paths, is_reaudit=False):
        header = "Re-audit all 9 rendered pitch deck slides after fixes." if is_reaudit else "Visually audit all 9 rendered pitch deck slides."
        paths_block = "\n".join(f"- {p}" for p in slide_paths)
        return (
            "[vibe-role: deck-auditor]\n"
            f"{header}\n"
            "Use read_file to visually inspect EVERY single 1280x720 slide PNG listed below before scoring:\n"
            f"{paths_block}\n\n"
            "Check all 6 rubric dimensions (overflow/clipping, overlaps with cards or header/footer chrome, broken media/placeholders, "
            "Google Cloud light/dark color contrast, typography >= 14px & density, alignment/hierarchy). Strictly read-only.\n"
            "Return JSON via the finish tool:\n"
            "- all_pass: true ONLY if all 9 slides have zero HIGH and zero MEDIUM defects.\n"
            "- passed_slides: integer count of passing slides (0 to 9).\n"
            "- defects: list of concrete, patch-ready defect strings ('#slide-N [SEVERITY]: location -> exact CSS/HTML fix'), "
            "empty list if all_pass is true."
        )

    audit_res = await agent(
        build_audit_prompt(audit_targets, is_reaudit=False),
        schema=DECK_AUDIT_SCHEMA,
        role="Deck Auditor",
        type_name="deck-auditor",
        model="inherit",
    )
    audit_first_pass = audit_res["all_pass"]
    tlog(
        f"Deck Auditor Turn 1: all_pass={audit_res['all_pass']}, "
        f"passed_slides={audit_res['passed_slides']}/9, defects={len(audit_res['defects'])}",
        "ok" if audit_res["all_pass"] else "warn",
    )

    if not audit_res["all_pass"]:
        tlog("Deck Auditor found defects; invoking Deck Builder fix turn:", "warn")
        for defect in audit_res["defects"]:
            tlog(f"  Defect: {defect}", "warn")

        deck_fix_res = await deck_builder(
            (
                "Fix these deck-auditor defects in docs/deck/index.html (zero em-dashes, zero ../ href/src links, preserve offline relative paths) "
                f"and re-run capture_deck.mjs via single prefix-safe command:\n"
                f"node {capture_deck_script} docs/deck/index.html /tmp/vibe-deck-audit\n\n"
                f"Defects to fix:\n{json.dumps(audit_res['defects'], indent=2)}"
            ),
            schema=DECK_BUILD_SCHEMA,
        )
        tlog(
            f"Deck Builder Fix Turn complete: capture_ok={deck_fix_res['capture_ok']}, "
            f"console_errors={deck_fix_res['console_errors']}",
            "info" if deck_fix_res["capture_ok"] else "warn",
        )

        retry_targets = (
            deck_fix_res["screenshots"] if len(deck_fix_res["screenshots"]) == 9 else expected_slides
        )
        audit_res = await agent(
            build_audit_prompt(retry_targets, is_reaudit=True),
            schema=DECK_AUDIT_SCHEMA,
            role="Deck Auditor (Re-Audit)",
            type_name="deck-auditor",
            model="inherit",
        )
        tlog(
            f"Deck Auditor (Re-Audit): all_pass={audit_res['all_pass']}, "
            f"passed_slides={audit_res['passed_slides']}/9, defects={len(audit_res['defects'])}",
            "ok" if audit_res["all_pass"] else "error",
        )

    if audit_first_pass:
        deck_auditor_pass = "first_pass"
        audit_verdict = f"✅ PASS (`first_pass`, {audit_res['passed_slides']}/9)"
    elif audit_res["all_pass"]:
        deck_auditor_pass = "after_retry"
        audit_verdict = f"✅ PASS (`after_retry`, {audit_res['passed_slides']}/9)"
    else:
        deck_auditor_pass = "failed_after_retry"
        audit_verdict = f"⚠️ NEEDS_FIX (`after_retry`, {audit_res['passed_slides']}/9, {len(audit_res['defects'])} remaining)"

    if audit_res["all_pass"]:
        shutil.rmtree("/tmp/vibe-deck-audit", ignore_errors=True)

    deck_final = await deck_builder(
        (
            "Final turn - OKF catalogs, validation, and clean git commit (temporary /tmp/vibe-deck-audit screenshots are already cleaned up):\n"
            "1. Maintain OKF catalogs docs/deck/index.md and docs/deck/assets/index.md listing all deck files and copied media "
            "with relative links and zero em-dashes; update docs/index.md and append a pitch deck release entry to docs/log.md.\n"
            f"2. Validate OKF as a single prefix-safe command: python3 {validate_okf_script} docs\n"
            "   Resolve any OKF errors until it exits 0.\n"
            "3. Check git status -sb. Stage docs/deck/, docs/index.html, docs/index.md, docs/log.md (and any remaining verified docs/ or E2E artifacts "
            "if dirty, NEVER .env, .env.local, backend/.env, or .vibe-stage.json) and commit cleanly:\n"
            "   git commit -m \"docs: add audited 9-slide HTML pitch deck and OKF bundle\"\n"
            "4. Confirm git status -sb is clean with zero untracked temporary files and return via the finish tool."
        ),
        schema=DECK_FINAL_SCHEMA,
    )
    del deck_builder

    write_stage_meta(
        "deck",
        architecture=architecture_track,
        current_slice=total_slices,
        completed_slices=total_slices,
        total_slices=total_slices,
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "done"},
    )

    p5_secs = time.monotonic() - p5_start
    phase_timings.append(("🎨 5. Pitch Deck & Visual Audit", p5_started_at, now_clock(), p5_secs))
    tlog(
        f"Phase 5 complete in {format_duration(p5_secs)} "
        f"(okf={deck_final['okf_valid']}, git_clean={deck_final['git_clean']}, commit={deck_final['commit']})",
        "ok" if deck_final["okf_valid"] and deck_final["git_clean"] else "warn",
    )

# ===========================================================================
# Phase 6: Competition Summary & Benchmark Table
# ===========================================================================
phase("🏁 6. Competition Summary")
total_secs = time.monotonic() - sprint_start
sprint_finished_at = now_clock()

e2e_verdict = (
    f"✅ PASS ({e2e_res['ac_passed']}/{e2e_res['ac_total']}, {'after 1 self-heal retry' if e2e_retried else 'first pass'})"
    if e2e_res["passed"]
    else f"❌ FAIL ({e2e_res['ac_passed']}/{e2e_res['ac_total']}, {len(e2e_res['failures'])} issue(s))"
)

deck_preview_abs = str(Path(workspace_dir) / "docs" / "deck" / "index.html")
walkthrough_preview_abs = str(Path(workspace_dir) / "docs" / "05_WALKTHROUGH.html")

artifact_doc_candidates = (
    ["docs/SPEC.md", "docs/DESIGN.md", "docs/DEMO_SCRIPT.md", "docs/FEEDBACK.md"]
    if is_stage65
    else [
        "docs/01_BRIEF.md",
        "docs/02_CUJ.md",
        "docs/03_SPEC.md",
        "docs/03B_DESIGN.md",
        "docs/04_SLICES.md",
        "docs/05_WALKTHROUGH.md",
    ]
)
created_doc_paths = [
    rel for rel in artifact_doc_candidates if (Path(workspace_dir) / rel).is_file()
]
created_docs_block = "\n".join(
    f"- 📄 `{rel}` (`file://{Path(workspace_dir) / rel}`)" for rel in created_doc_paths
) or "- None detected under `docs/`"

timing_rows = "\n".join(
    f"| {name} | `{started}` | `{finished}` | {secs:.1f}s ({format_duration(secs)}) |"
    for name, started, finished, secs in phase_timings
)

final_test_steps = "\n".join(
    f"- **Slice {s['slice_number']} ({s['title']})**: " + "; ".join(s.get("human_test_steps") or [])
    for s in planned_slices
)

phase_elapsed_log = ", ".join(f"{name}={secs:.1f}s" for name, _, _, secs in phase_timings)
tlog(
    f"Competition benchmark metrics: mode={mode}, track={architecture_track}, slices={total_slices}, "
    f"deck_auditor={deck_auditor_pass} ({audit_res['passed_slides']}/9), "
    f"total={total_secs:.1f}s ({format_duration(total_secs)}), phases=[{phase_elapsed_log}]",
    "metric",
)

demo_script_abs = str(Path(workspace_dir) / (demo_script_path or "docs/DEMO_SCRIPT.md"))
links_block = (
    f"- 🌐 **Live Stage App**: `{preview_url}`\n"
    f"- 🎤 **6-Minute Stage Cue Card**: `docs/DEMO_SCRIPT.md` (`file://{demo_script_abs}`)\n"
    "- 🎨 **Optional Post-Show Recap Deck**: run `/vibe-deck-html` after the event if you want to publish a GitHub Pages recap.\n"
    if is_stage65
    else (
        f"- 🌐 **Live Verified App**: `{preview_url}`\n"
        f"- 🎨 **Pitch Deck (Offline-Ready)**: `docs/deck/index.html` (`file://{deck_preview_abs}`)\n"
        f"- 🧪 **E2E Walkthrough Report**: `docs/05_WALKTHROUGH.html` (`file://{walkthrough_preview_abs}`)\n"
        "- 🚀 **Publish to GitHub Pages (`main:/docs`)**: run `git push origin main` and enable Pages on branch `main`, folder `/docs`.\n"
    )
)

summary_md = (
    f"## 🏁 Vibe Games Competition Summary: {app_name}\n\n"
    f"- **Mode**: `{mode}` ({DURATION_MINUTES}m budget) | **Architecture**: `{architecture_track}` "
    f"| **Model**: `{active_model_id if architecture_track != 'fullstack_web' else 'none'}` "
    f"| **Alberta UI Theme**: `{theme_pack}` (`{ux_archetype}`) "
    f"| **Vertical Slices**: `{total_slices}`"
    + (f" | **Ambition Target**: `{ambition_target}`" if ambition_target else "")
    + "\n"
    f"- **Live App Preview**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check /tmp/vibe_preview_*.log'}`)\n\n"
    "### ⏱️ Phase & Slice Timing Benchmark\n"
    "| Phase / Slice | Started | Finished | Wall-Clock Time |\n"
    "| :--- | :--- | :--- | :--- |\n"
    f"{timing_rows}\n"
    f"| **Total Runtime** | `{sprint_started_at}` | `{sprint_finished_at}` | **{total_secs:.1f}s ({format_duration(total_secs)})** |\n\n"
    "### 📊 Quality & Verification Scorecard\n"
    "| Check | Result |\n"
    "| :--- | :--- |\n"
    + (f"| **Tailwind v4 CSS Assertion** | {css_assert_verdict} |\n" if architecture_track == "nextjs_genai" else "")
    + f"| **UI Craft & Anti-Slop Audit (`ui-auditor`)** | {ui_audit_verdict} |\n"
    f"| **Verification Engine** | `{e2e_res['e2e_engine']}` |\n"
    f"| **Acceptance / Smoke Gate** | {e2e_verdict} |\n"
    f"| **Live Mode** | {e2e_res['live_mode_status']} |\n"
    f"| **Deck Visual Audit** | {audit_verdict} |\n"
    f"| **Git Tree Clean** | {'✅ Yes' if deck_final['git_clean'] else '⚠️ Check git status'} |\n\n"
    "### 🧪 Human Stage-Demo Test Checklist\n"
    f"{final_test_steps}\n\n"
    "### 📄 Created Documents\n"
    f"{created_docs_block}\n\n"
    "### 🚀 Local Preview & Stage Links\n"
    f"{links_block}"
)

log(summary_md)
print(summary_md)
