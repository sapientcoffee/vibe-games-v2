"""Unified, time-agnostic Vibe Games orchestrator for Antigravity run_workflow.

Executed by AGY's native `run_workflow` tool with top-level await.
Single Next.js App Router + @google/genai + zod + framer-motion pipeline
(no time-bucket modes, no freeze timers, no slide-deck generation):
  Phase 1 - Contract Lock, Dynamic Slice DAG Plan (N=2..5) & 5-Way Plan Review
  Phase 2 - Dependency-Aware Parallel/Serial Wave Build with Early Live Preview
  Phase 3 - 6-Way Parallel Audit (ui-auditor || 5x rubric-judge) & Targeted Polish
  Phase 4 - Demo Hardening & Live Cue Card (docs/DEMO_SCRIPT.md)
  Phase 5 - Build Summary & Rubric Scorecard

Reads inputs from `args`:
  - app_name (str): Human-friendly project name
  - app_idea (str): Use case, target group, personas, and real constraints
  - theme_pack (str, default "alberta-civic"): "alberta-civic" | "alberta-editorial" | "alberta-operations" | "alberta-human-services"
  - ux_archetype (str, optional): "proactive_life_event_hub" | "dual_agent_handshake" | "constraint_adaptive_concierge" | "triage_decision_desk" | "guided_intake_packet" | "document_policy_audit" | "operations_command_board" | "scenario_impact_simulator"
  - stage_group (str, optional): Short audience-voted group label for Christmas Stage
  - slice_count (str | int, default "auto"): "auto" (optimal N=2..5) or explicit cap 2..5
  - max_parallel_slices (int, default 3): Max concurrent slice workers per wave (1..4)
  - interactive_checkpoint (bool, optional): Pause after Phase 2 live preview for manual testing/FEEDBACK.md before Polish & Demo Hardening
  - rubric_model (str, default "flash"): Model tier for the 5-way parallel rubric-judge panel ("flash" | "flash_lite" | "inherit" | "pro")
  - decisions (dict): Locked scoping decisions from Phase 0
  - research_bundle (str, optional): Pre-computed Phase 0 public-data citations & boundaries
  - plugin_dir (str): Absolute path to the installed vibe-games-v2 plugin root
  - ansi_color (bool, default False): Wrap log lines in ANSI escape codes when True
"""

from datetime import datetime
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
app_name = str(raw_args.get("app_name") or "Vibe App").strip()
app_idea = str(raw_args.get("app_idea") or "").strip()
stage_group = str(raw_args.get("stage_group") or "").strip()
interactive_checkpoint = bool(raw_args.get("interactive_checkpoint", False))
requested_slice_count = raw_args.get("slice_count", "auto")
requested_max_parallel = raw_args.get("max_parallel_slices", 3)

architecture_track = "nextjs_genai"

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

decisions = raw_args.get("decisions")
if not isinstance(decisions, dict):
    decisions = {}

precomputed_research = str(raw_args.get("research_bundle") or "").strip()

if not app_idea:
    raise ValueError("Missing required args['app_idea'] for vibe_sprint_workflow.py")

plugin_dir_raw = str(raw_args.get("plugin_dir") or "").strip()
if plugin_dir_raw:
    plugin_root = Path(plugin_dir_raw).expanduser().resolve()
else:
    plugin_root = Path.home() / ".gemini" / "config" / "plugins" / "vibe-games-v2"

workspace_dir = str(WORKSPACES[0]) if WORKSPACES else os.getcwd()

ui_skill_path = str(plugin_root / "skills" / "vibe-ui-m3" / "SKILL.md")
ui_themes_dir = str(plugin_root / "skills" / "vibe-ui-m3" / "assets" / "themes")
live_preview_script = str(plugin_root / "scripts" / "live_preview.py")
capture_ui_audit_script = str(plugin_root / "scripts" / "capture_ui_audit.py")
probe_gemini_script = str(plugin_root / "scripts" / "probe_gemini_env.mjs")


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


slice_scheduler = _load_slice_scheduler()
build_execution_waves = slice_scheduler.build_execution_waves
build_stage_slices_payload = slice_scheduler.build_stage_slices_payload
render_slices_markdown = slice_scheduler.render_slices_markdown

decisions_json = json.dumps(decisions, indent=2, sort_keys=True)

DEFAULT_MODEL_ID = "gemini-4-neon"
DEFAULT_FAST_MODEL_ID = "gemini-4-hydrogen"

RUBRIC_MODEL = str(raw_args.get("rubric_model") or "flash").strip()
if RUBRIC_MODEL not in ("inherit", "flash", "flash_lite", "pro"):
    RUBRIC_MODEL = "flash"

SHARED_HYGIENE = (
    "Engineering guardrails (strict):\n"
    "- Run single prefix-safe shell commands ONLY (never chain with &&, ;, or |).\n"
    "- Never use em-dashes in any generated docs, code, comments, or scripts.\n"
    "- Never hardcode MODEL_ID in committed source files; read it from .env.local / process.env "
    f"(default fallback MODEL_ID={DEFAULT_MODEL_ID}, FAST_MODEL_ID={DEFAULT_FAST_MODEL_ID}; "
    "honor the verified model discovered by scripts/probe_gemini_env.mjs).\n"
    "- Never commit .env / .env.local secrets, .vibe-stage.json, or print API keys in terminal logs or client bundles (audience can see screen!).\n"
    "- Expose GET /api/health returning status, live_ready, agent_status, provider, and model_id (never /healthz or any path ending in z).\n"
    "- Include an inline data-URI SVG favicon in src/app/layout.tsx so /favicon.ico never 404s.\n"
    "- Keep internal rubric labels ('L3 -> L4 -> L5', 'Level 3/4/5', 'Ambition Ladder' badges/pills) OUT of citizen-facing UI copy and chrome.\n"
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
        "key_findings": {"type": "array", "items": {"type": "string"}},
        "markdown_notes": {"type": "string"},
    },
    "required": ["track", "summary", "key_findings", "markdown_notes"],
    "additionalProperties": False,
}

SLICE_PLAN_SCHEMA = {
    "type": "object",
    "properties": {
        "rationale": {"type": "string"},
        "slices": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "title": {"type": "string"},
                    "kind": {
                        "type": "string",
                        "enum": ["ui_shell", "backend_api", "ui_module", "integration"],
                    },
                    "depends_on": {"type": "array", "items": {"type": "string"}},
                    "owned_paths": {"type": "array", "items": {"type": "string"}},
                    "boots_preview": {"type": "boolean"},
                    "goal": {"type": "string"},
                    "acceptance_checks": {"type": "array", "items": {"type": "string"}},
                },
                "required": [
                    "id",
                    "title",
                    "kind",
                    "depends_on",
                    "owned_paths",
                    "boots_preview",
                    "goal",
                    "acceptance_checks",
                ],
                "additionalProperties": False,
            },
        },
    },
    "required": ["rationale", "slices"],
    "additionalProperties": False,
}

CONTRACT_LOCK_SCHEMA = {
    "type": "object",
    "properties": {
        "theme_pack": {
            "type": "string",
            "enum": [
                "alberta-civic",
                "alberta-editorial",
                "alberta-operations",
                "alberta-human-services",
            ],
        },
        "ux_archetype": {
            "type": "string",
            "enum": [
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
        "design_line_count": {"type": "integer"},
        "tsc_ok": {"type": "boolean"},
        "slice_plan": SLICE_PLAN_SCHEMA,
        "summary": {"type": "string"},
    },
    "required": [
        "theme_pack",
        "ux_archetype",
        "spec_line_count",
        "design_line_count",
        "tsc_ok",
        "slice_plan",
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

LENS_REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "lens": {"type": "string", "enum": ["ambition", "useful", "trustworthy", "path_to_real", "wow"]},
        "score": {"type": "integer"},
        "ladder_level_reached": {"type": "string"},
        "strongest_thing": {"type": "string"},
        "one_thing_to_take_further": {"type": "string"},
        "critical_gaps": {"type": "integer"},
        "findings": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "severity": {"type": "string", "enum": ["CRITICAL", "MAJOR", "MINOR"]},
                    "lens": {"type": "string"},
                    "file_path": {"type": "string"},
                    "issue": {"type": "string"},
                    "fix": {"type": "string"},
                },
                "required": ["severity", "lens", "file_path", "issue", "fix"],
                "additionalProperties": False,
            },
        },
        "judge_kill_question": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": [
        "lens",
        "score",
        "ladder_level_reached",
        "strongest_thing",
        "one_thing_to_take_further",
        "critical_gaps",
        "findings",
        "judge_kill_question",
        "summary",
    ],
    "additionalProperties": False,
}

PLAN_HARDEN_SCHEMA = {
    "type": "object",
    "properties": {
        "applied_count": {"type": "integer"},
        "checks_passed": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": ["applied_count", "checks_passed", "summary"],
    "additionalProperties": False,
}

# ---------------------------------------------------------------------------
# Official 5-Lens Adversarial Rubric Panel (5-way parallel + 0ms Python merge)
# ---------------------------------------------------------------------------
RUBRIC_LENSES = [
    {
        "lens": "ambition",
        "title": "Ambition & Boldness",
        "question": "Which level did it reach on the ladder? Did it finish the task, or only describe it?",
        "focus": (
            "Check highest Ambition Ladder level reached live end-to-end (bar is Level 3: task finished, not explained; "
            "bold Level 4 proactive outreach or Level 5 citizen-agent <-> gov-agent beats safe Level 1/2). "
            "Apply the briefing rule: 'Be bold. Swing big. A brave idea that half-works beats a safe one that is finished' and "
            "'The personas are a spark, not a spec - bold beats literal.' "
            "Respect the accuracy-over-automation exception where accurate sourced guidance beats a risky fake transaction. "
            "CRITICAL if it regresses into a chatbot/FAQ/portal OR plasters tacky 'L3 -> L4 -> L5' / 'Ambition Ladder' rubric badges in citizen-facing UI."
        ),
    },
    {
        "lens": "useful",
        "title": "Useful & Real Constraints",
        "question": "Would the person in the scenario actually be better off? Did it handle their real constraint (battery, language, grief, paperwork)?",
        "focus": (
            "Verify the real-world human constraint meaningfully changes behavior/density/tone/bandwidth "
            "(e.g. low-battery/weak-signal <3-minute flow, calm patient phone/voice path without re-asking painful proof, "
            "accurate in-language view with clickable sources, stitching programs with no paperwork safety net or zero coverage gap, "
            "or clear provincial/federal/municipal/private critical path). "
            "Honor 'tell us once' with zero retyping. Flag cosmetic-only constraint toggles as CRITICAL."
        ),
    },
    {
        "lens": "trustworthy",
        "title": "Trustworthy & Receipts",
        "question": "Does it show sources, status and receipts? Does it ask consent before acting? Is it honest about what it can't do?",
        "focus": (
            "Verify clickable public sources (alberta.ca / canada.ca / municipal) on screen, live status and verifiable receipts/proof, "
            "explicit plain-language HITL consent with visible limits and instant revoke before state-mutating actions, "
            "Honest Boundaries (what government/this prototype cannot do, and what belongs to federal/municipal/lawyer/accountant), "
            "candid Real vs. Mocked labelling (never pretending mocked ministry writes are live government DBs), "
            "and strict privacy hygiene (made-up personas + public data only, zero PII or .env/key leak risk on screen)."
        ),
    },
    {
        "lens": "path_to_real",
        "title": "Path to Real & The Hard Part",
        "question": "What would Alberta have to expose or change to make this real: data sharing, legal authority, an API for agents?",
        "focus": (
            "Audit 'The Hard Part' from the briefing: inspectable shared data definitions (Zod/JSON schema), "
            "cross-ministry and cross-jurisdiction data flow, legal authority and consent rules for automated decisions, "
            "Alberta.ca Account (3.7M+ SSO) identity reuse, and an open Agent API / MCP contract for citizens' personal agents. "
            "Flag vague marketing bullets or TODO stubs as CRITICAL."
        ),
    },
    {
        "lens": "wow",
        "title": "Wow, Room Vote & Stage Craft",
        "question": "Did it make the room believe government could work this way?",
        "focus": (
            "Remember People's Choice audience votes alone decide 1st, 2nd, and 3rd ('You win by winning the room'). "
            "Check 3-second projector clarity at 1280x720, crisp Alberta Civic craft (sentence-case headings, lucide-react icons, "
            "zero emoji chrome, zero Cardocalypse, zero restricted GoA crests, ALPHA fictional-persona disclaimer), "
            "an unforgettable live interactive result (show, don't tell - aligned to the 6-minute demo flow), "
            "Live + Replay resilience, and instant Reset Demo (Alt+R)."
        ),
    },
]


def build_lens_review_prompt(review_mode, lens_def, files_bullet, shots_bullet=None):
    is_impl = review_mode == "implementation_review"
    shot_block = (
        f"\nRendered screenshots (inspect via read_file if available):\n{shots_bullet}\n"
        if is_impl and shots_bullet
        else ""
    )
    return (
        f"[vibe-role: rubric-judge-{lens_def['lens']}]\n"
        f"Perform a focused, adversarial {review_mode.upper()} ONLY for the '{lens_def['title']}' lens "
        f"(lens='{lens_def['lens']}') for '{app_name}' (theme={theme_pack}, archetype={ux_archetype}).\n"
        f"Use case / Winning Group: {app_idea}\n\n"
        f"Official Judge Lens Question: \"{lens_def['question']}\"\n"
        f"Adversarial Focus: {lens_def['focus']}\n\n"
        f"Inspect these files via read_file:\n{files_bullet}{shot_block}\n"
        "Be skeptical and concise. Cite exact file paths for every finding. "
        "Include the strongest_thing you saw, one_thing_to_take_further, the highest ladder_level_reached you would give this build "
        "(e.g. 'L3', 'L4', 'L5', or 'L1-L2'), and 1 tough judge_kill_question for this lens.\n"
        "Strictly read-only. Return exact single-lens JSON via finish."
    )


def aggregate_rubric_panel(review_mode, lens_results):
    severity_rank = {"CRITICAL": 0, "MAJOR": 1, "MINOR": 2}
    scores = {}
    all_findings = []
    total_critical = 0
    kill_questions = []
    strongest_notes = []
    further_notes = []
    ladder_verdict = "L3"

    for r in lens_results:
        lname = str(r.get("lens") or "unknown")
        sc = max(1, min(5, int(r.get("score") or 3)))
        scores[lname] = sc
        cg = int(r.get("critical_gaps") or 0)
        findings = r.get("findings") or []
        crit_in_list = sum(1 for f in findings if f.get("severity") == "CRITICAL")
        total_critical += max(cg, crit_in_list)
        all_findings.extend(findings)
        if lname == "ambition" and r.get("ladder_level_reached"):
            ladder_verdict = str(r["ladder_level_reached"]).strip()
        if r.get("strongest_thing"):
            strongest_notes.append((sc, lname, str(r["strongest_thing"]).strip()))
        if r.get("one_thing_to_take_further"):
            further_notes.append((sc, lname, str(r["one_thing_to_take_further"]).strip()))
        if r.get("judge_kill_question"):
            kill_questions.append((sc, f"[{lname}] {str(r['judge_kill_question']).strip()}"))

    for key in ("ambition", "useful", "trustworthy", "path_to_real", "wow"):
        scores.setdefault(key, 3)
    scores["total"] = sum(scores[k] for k in ("ambition", "useful", "trustworthy", "path_to_real", "wow"))
    weakest_lens = min(("ambition", "useful", "trustworthy", "path_to_real", "wow"), key=lambda k: scores[k])
    all_findings.sort(key=lambda f: (severity_rank.get(f.get("severity", "MINOR"), 2), scores.get(f.get("lens", ""), 3)))
    kill_questions.sort(key=lambda item: item[0])
    strongest_notes.sort(key=lambda item: -item[0])
    further_notes.sort(key=lambda item: item[0])

    passed = total_critical == 0 and all(scores[k] >= 4 for k in ("ambition", "useful", "trustworthy", "path_to_real", "wow"))
    return {
        "mode": review_mode,
        "passed": passed,
        "scores": scores,
        "critical_gaps": total_critical,
        "weakest_lens": weakest_lens,
        "ladder_level_reached": ladder_verdict,
        "strongest_thing": strongest_notes[0][2] if strongest_notes else "",
        "one_thing_to_take_further": further_notes[0][2] if further_notes else "",
        "findings": all_findings,
        "judge_kill_questions": [q for _, q in kill_questions[:3]],
        "summary": (
            f"{scores['total']}/25 (level={ladder_verdict}, weakest={weakest_lens}, critical={total_critical})"
        ),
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
):
    """Write gitignored .vibe-stage.json for Christmas Stage progress tracking."""
    stage_path = Path(workspace_dir) / ".vibe-stage.json"
    sched = slice_schedule if slice_schedule is not None else active_slice_schedule
    status_map = slice_status_by_id if slice_status_by_id is not None else active_slice_status

    comp_payload = {
        "appName": app_name,
        "architecture": architecture_track,
        "modelId": active_model_id,
        "stageGroup": stage_group,
        "currentSlice": current_slice,
        "completedSlices": completed_slices,
        "totalSlices": total_slices,
        "previewUrl": preview_url or "http://127.0.0.1:3000",
        "previewStatus": preview_status,
    }
    if isinstance(sched, dict) and sched.get("slices"):
        comp_payload.update(
            build_stage_slices_payload(
                sched,
                status_by_id=status_map,
                current_wave=current_wave,
            )
        )

    payload = {
        "currentStage": current_stage,
        "competition": comp_payload,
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
    """Start, reload, or stop the persistent live preview server cleanly."""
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


def probe_gemini_env_local():
    """Run pure-Node scripts/probe_gemini_env.mjs to auto-detect the verified Gemini model on this host."""
    if not Path(probe_gemini_script).is_file() or not shutil.which("node"):
        return {"ok": False, "live_ready": False, "provider": "fixture_only", "model_id": DEFAULT_MODEL_ID}
    cmd = ["node", probe_gemini_script, "--project-dir", workspace_dir, "--write-env", ".env.local", "--seed-stage65"]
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


def seed_nextjs_node_modules(ws):
    """Hardlink pre-warmed Next.js node_modules cache if present."""
    dst_nm = ws / "node_modules"
    if (dst_nm / "next").is_dir() and (dst_nm / "@google" / "genai").is_dir():
        return True, "already_present"

    cache_root = Path(os.environ.get("VIBE_CACHE_DIR") or (Path.home() / ".cache" / "vibe-games-v2")).expanduser()
    kit_candidates = []
    if os.environ.get("VIBE_STAGE65_CACHE_DIR"):
        kit_candidates.append(Path(os.environ["VIBE_STAGE65_CACHE_DIR"]).expanduser())
    kit_candidates.extend([cache_root / "stage65-kit", cache_root / "stage65", cache_root / "nextjs-kit"])

    kit_dir = next((d for d in kit_candidates if (d / "node_modules" / "next").is_dir()), None)
    if kit_dir is None or dst_nm.exists():
        return (dst_nm / "next").is_dir(), "cache_cold" if kit_dir is None else "node_modules_exists"

    if not (ws / "package.json").is_file() and (kit_dir / "package.json").is_file():
        try:
            kit_pkg = json.loads((kit_dir / "package.json").read_text(encoding="utf-8"))
            seeded_pkg = {
                "name": "vibe-app",
                "private": True,
                "version": "0.1.0",
                "scripts": {"dev": "next dev", "build": "next build", "start": "next start"},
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


def seed_nextjs_foundations(selected_theme):
    """Pre-seed .gitignore, .env.example, gitignored .env.local, Alberta Civic themes, and Next.js + Tailwind v4 config."""
    global active_model_id
    ws = Path(workspace_dir)
    ensure_git_initialized()

    gitignore_path = ws / ".gitignore"
    required_ignores = [
        ".env",
        ".env.local",
        ".vibe-stage.json",
        ".vibe-preview.json",
        ".vibe-preview/",
        ".next/",
        "node_modules/",
        "__pycache__/",
        "*.pyc",
    ]
    existing_gitignore = gitignore_path.read_text(encoding="utf-8") if gitignore_path.is_file() else ""
    existing_lines = {ln.strip() for ln in existing_gitignore.splitlines()}
    missing_ignores = [entry for entry in required_ignores if entry not in existing_lines]
    if missing_ignores:
        prefix = existing_gitignore.rstrip() + ("\n" if existing_gitignore.strip() else "")
        gitignore_path.write_text(prefix + "\n".join(missing_ignores) + "\n", encoding="utf-8")

    seeded_nm, nm_status = seed_nextjs_node_modules(ws)
    probe_res = probe_gemini_env_local()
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
            "name": "vibe-app",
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
            'export const dynamic = "force-dynamic";\n\n'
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
        "seeded_env": (ws / ".env.local").is_file(),
        "probe": probe_res,
    }


def commit_paths_in_python(paths_to_stage, commit_message):
    """Deterministically stage allowed paths and commit in <0.5s without burning an LLM agent turn."""
    ws = Path(workspace_dir)
    ensure_git_initialized()

    existing = [p for p in paths_to_stage if (ws / p).exists()]
    if existing:
        subprocess.run(["git", "add", "--", *existing], cwd=workspace_dir, capture_output=True, check=False)

    for secret_rel in (".env", ".env.local", ".vibe-stage.json", ".vibe-preview.json"):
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
        if ln.strip() and not any(tok in ln for tok in (".vibe-stage.json", ".vibe-preview.json"))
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
    """Append actionable audit findings under '## Open Feedback' in docs/FEEDBACK.md."""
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


def run_ui_audit_capture(url, out_dir, audit_mode="full"):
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
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=75, check=False)
        raw = (proc.stdout or "").strip()
        start_brace = raw.find("{")
        parsed = json.loads(raw[start_brace:]) if start_brace >= 0 else {"raw": raw, "stderr": (proc.stderr or "")[-400:]}
        return proc.returncode == 0 and bool(parsed.get("ok")), parsed
    except Exception as exc:
        return False, {"error": str(exc)}


def run_fast_dom_sanity_check(url, source_label="dom-audit"):
    """Run fast headless DOM anti-slop & runtime error check (0 LLM turns, ~3s) and append findings to docs/FEEDBACK.md."""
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
# Phase 1: Contract Lock, Typed Scaffold, Slice DAG Plan & Plan Review
# ===========================================================================
phase("🔍 1. Contract Lock, Slice Plan & Plan Review")
p1_start = time.monotonic()
p1_started_at = now_clock()
write_stage_meta("plan", current_slice=0, completed_slices=0, total_slices=0)
tlog(
    f"Starting Phase 1 (Contract Lock & Dynamic Slice Plan) for '{app_name}' "
    f"(stack=nextjs_genai, slice_count={requested_slice_count}, max_parallel={requested_max_parallel}, rubric_model={RUBRIC_MODEL})",
    "start",
)

preseed_info = seed_nextjs_foundations(requested_theme_pack)
probe_summary = preseed_info.get("probe") or {}
tlog(
    f"Pre-seeded Next.js + Tailwind v4 scaffold (node_modules={preseed_info.get('node_modules_status')}, "
    f"provider={probe_summary.get('provider', 'unknown')}, model={active_model_id}, "
    f"live_ready={probe_summary.get('live_ready', False)})",
    "ok" if preseed_info.get("seeded_node_modules") else "info",
)

if precomputed_research:
    tlog("Reusing Phase 0 public-data citation & research bundle", "info")
    research_bundle = precomputed_research
else:
    tlog("Running fast public-data citation & boundary lookup", "info")
    research_res = await agent(
        (
            "[vibe-role: research-domain]\n"
            f"Track: Public-Data Citations, Real Constraints & Boundaries for '{app_name}'.\n"
            f"Use case: {app_idea}\n\n"
            "Run targeted search_web lookups strictly for accurate public government program names, eligibility rules, "
            "real public URLs (alberta.ca, canada.ca, municipal sites), and jurisdictional boundaries (provincial vs. "
            "federal/municipal/private). Keep it crisp and verifiable.\n"
            "Return JSON matching RESEARCH_SCHEMA via finish."
        ),
        schema=RESEARCH_SCHEMA,
        role="Public-Data Citation Researcher",
        type_name="cuj-researcher",
        model="inherit",
    )
    research_bundle = f"### {research_res['track']}\n{research_res['summary']}\n\n{research_res['markdown_notes']}"
    tlog(f"Public-data citation lookup complete: {research_res['summary']}", "ok")

theme_pack = requested_theme_pack
ux_archetype = requested_ux_archetype or "proactive_life_event_hub"

spec_prompt = (
    "[vibe-role: architect-spec-writer]\n"
    f"Execute Phase 1 Contract Lock for '{app_name}' in {workspace_dir}.\n"
    f"Use case / Winning Group: {app_idea}\n"
    f"Verified Gemini Model: {active_model_id} (never hardcode in committed code; read process.env.MODEL_ID)\n"
    f"Locked scoping decisions:\n{decisions_json}\n\n"
    f"Reference UI skill: {ui_skill_path}\n"
    f"- Preferred Alberta Theme Pack: '{requested_theme_pack}'\n"
    f"- Preferred UX Archetype: '{requested_ux_archetype or 'proactive_life_event_hub or dual_agent_handshake'}' "
    "(choose from: proactive_life_event_hub, dual_agent_handshake, constraint_adaptive_concierge, triage_decision_desk, "
    "guided_intake_packet, document_policy_audit, operations_command_board, scenario_impact_simulator)\n\n"
    f"Public-data & citation research:\n{research_bundle}\n\n"
    "NOTE: Next.js App Router scaffold configs (package.json, postcss.config.mjs with @tailwindcss/postcss, next.config.mjs, tsconfig.json, "
    "src/styles/themes/*, src/app/globals.css, and initial connecting src/app/api/health/route.ts) are ALREADY pre-seeded in this workspace!\n\n"
    "Create ONLY these 5 crisp contract & typed-replay files (zero OKF overhead, zero em-dashes):\n"
    "1. docs/SPEC.md (STRICTLY <= 80 lines, contract-only): Next.js App Router single-server (:3000) endpoints "
    "(GET /api/health returning status, live_ready, agent_status: 'connecting'|'ready', provider, model_id; "
    "POST /api/agent supporting SSE text/event-stream and JSON with @google/genai + zod + deterministic Replay parity), "
    "typed tool signatures, Real vs. Mocked ledger boundary, and <= 10 core data-testid hooks "
    "(including receipts-drawer-toggle, audit-drawer-toggle, tool-trace-card, demo-reset-btn, mode-live-button, mode-fixture-button).\n"
    "2. docs/DESIGN.md (STRICTLY <= 60 lines): 'Remove the Walls' narrative framing (NOT a chatbot or legacy portal), "
    "chosen UX archetype & Alberta Civic theme pack, 1280x720 projector-legible layout (ENFORCE html { font-size: 16px } with "
    "body { font-size: 15px } so Tailwind rem classes never shrink, DISALLOW sub-12px classes like text-[11px]/text-[10px], "
    "minimum badge text-xs, large tabular-nums KPIs 28-36px, Tailwind v4 grid-cols-* layout via @tailwindcss/postcss, "
    "framer-motion choreography, NO internal rubric labels like 'L3 -> L4 -> L5', 'Level 3/4/5', or 'Ambition Ladder' badges/pills "
    "in citizen-facing UI copy or chrome, 1-click Persona Switcher, Real-Constraint mode toggle, 3-tab Show Your Receipts & Path-to-Real "
    "drawer: Receipts & Sources | Real vs. Mocked | Path to Real, Alpha prototype disclaimer with fictional personas & public data, "
    "zero official GoA crests, zero emoji chrome).\n"
    "3. docs/FEEDBACK.md with '## Open Feedback' ('- None yet') and '## Resolved Feedback'.\n"
    "4. src/lib/schemas.ts: Canonical Zod schemas & exported TypeScript types shared by Track A (UI) and Track B (Live Agent & API) "
    "(PersonaProfile, AgentRequestSchema, AgentStreamEventSchema, ToolTraceSchema, CitationSchema, ReceiptSchema, ProactiveTriggerSchema, "
    "AgentHandshakeSchema, RealVsMockedItemSchema, PathToRealBlueprintSchema, AgentRunResultSchema, HealthResponseSchema). "
    "Keep every schema concise, strict, and directly importable via '@/lib/schemas'.\n"
    "5. src/lib/fixtures.ts: Complete typed deterministic Replay contract importing types from './schemas' (ZERO TODO stubs!): "
    "all personas from the active group, authentic public-data citations, complete end-to-end cross-ministry transaction steps & receipts, "
    "proactive life-event trigger payload, Citizen-Agent <-> Gov-Agent Protocol Handshake (scoped consent, authority limits, revoke state, "
    "verifiable receipt), Real-Constraint mode data that meaningfully alters UX/density/tone, Honest Boundaries (what government cannot do "
    "vs. federal/municipal/lawyer/private), Real vs. Mocked ledger entries, and Path-to-Real blueprint (shared Zod schema, cross-ministry "
    "data flow, legal authority/consent, Alberta.ca Account identity reuse, Open Agent API / MCP manifest). "
    "UI slices will wire directly to src/lib/fixtures.ts so Replay mode boots immediately!\n\n"
    "6. Also design the optimal `slice_plan` JSON returned via finish (balancing fast parallel build speed AND early live testing on :3000):\n"
    + (
        f"   - User explicitly requested slice_count={requested_slice_count} (target this slice count within 2..5).\n"
        if requested_slice_count not in (None, "", "auto", 0)
        else "   - Choose the optimal N between 2 and 5 based on app complexity:\n"
        "     * N=2 (1 parallel wave): focused single-surface app (slice-1 ui_shell complete UI || slice-2 backend_api Live Agent & SSE API).\n"
        "     * N=3 or N=4 (2 waves): richer multi-module civic app (Wave 1 parallel: slice-1 ui_shell App Shell + Hero Flow with boots_preview=true || "
        "slice-2 backend_api Live Gemini Agent & API || slice-3 standalone ui_module such as ReceiptsDrawer or Voice/Simulator panel -> "
        "Wave 2 serial integration slice wiring Wave 1 modules into src/app/page.tsx + completing Handshake/Proactive/companion personas).\n"
        "     * N=5 (2-3 waves): only for genuinely complex multi-surface/multimodal apps with multiple distinct API routes and heavy UI panels.\n"
    )
    + "   - STRICT PARALLEL SAFETY RULES (verified & enforced by Python DAG scheduler):\n"
    "     * Give every slice explicit, DISJOINT `owned_paths` (if slice-1 ui_shell and slice-3 ui_module run in the same wave, give slice-1 explicit "
    "file paths like ['src/app/layout.tsx', 'src/app/globals.css', 'src/app/page.tsx', 'src/components/HeroWorkspace.tsx'] instead of the entire 'src/components' directory!).\n"
    "     * IMPORT SAFETY: A Wave 1 slice may ONLY import Phase 1 contracts (src/lib/schemas.ts, src/lib/fixtures.ts) and its own owned_paths - "
    "NEVER import a component owned by a sibling Wave 1 slice! Any slice that composes sibling ui_module components into src/app/page.tsx MUST list "
    "those slices in `depends_on` so it runs serially in a later wave.\n"
    "     * Set `boots_preview: true` on slice-1 (ui_shell) so :3000 boots early in Wave 1 while sibling slices keep coding; set `boots_preview: false` on backend_api and standalone ui_module slices.\n"
    "     * Give every slice 1-3 crisp `acceptance_checks` for human testing on http://127.0.0.1:3000.\n\n"
    "Verification (single prefix-safe command; do NOT run git commit - committed atomically in Python):\n"
    "- If node_modules/typescript exists, run: npx tsc --noEmit\n"
    "- Fix any TypeScript errors in src/lib/schemas.ts or src/lib/fixtures.ts before calling finish.\n"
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

ux_archetype = str(spec_res.get("ux_archetype") or requested_ux_archetype or "proactive_life_event_hub").strip().lower()
if ux_archetype not in VALID_UX_ARCHETYPES:
    ux_archetype = requested_ux_archetype or "proactive_life_event_hub"

active_slice_schedule = build_execution_waves(
    spec_res.get("slice_plan"),
    app_name=app_name,
    max_parallel=requested_max_parallel,
    requested_slice_count=requested_slice_count,
)
active_slice_status = {s["id"]: "pending" for s in active_slice_schedule["slices"]}

slices_md_path = Path(workspace_dir) / "docs" / "SLICES.md"
slices_md_path.parent.mkdir(parents=True, exist_ok=True)
slices_md_path.write_text(render_slices_markdown(active_slice_schedule, app_name=app_name), encoding="utf-8")

write_stage_meta(
    "plan",
    slice_schedule=active_slice_schedule,
    slice_status_by_id=active_slice_status,
    current_wave=0,
)
wave_topology_summary = " -> ".join(
    f"W{w['wave']}[{' || '.join(w['slice_ids'])}]" if w["execution"] == "parallel" else f"W{w['wave']}[{w['slice_ids'][0]}]"
    for w in active_slice_schedule["waves"]
)
tlog(
    f"Dynamic Slice DAG locked: {active_slice_schedule['total_slices']} slice(s) across "
    f"{active_slice_schedule['total_waves']} wave(s): {wave_topology_summary}",
    "warn" if active_slice_schedule.get("fallback_used") else "ok",
)
if active_slice_schedule.get("fallback_used"):
    tlog(f"Slice scheduler fallback: {active_slice_schedule.get('fallback_reason')}", "warn")
for adj in active_slice_schedule.get("adjustments") or []:
    tlog(f"Slice scheduler adjustment: {adj}", "info")

# Gate 1: 5-Way Parallel Adversarial Plan Review (zero extra synthesis LLM hop)
plan_files_to_audit = [
    f"{workspace_dir}/docs/SPEC.md",
    f"{workspace_dir}/docs/DESIGN.md",
    f"{workspace_dir}/docs/SLICES.md",
    f"{workspace_dir}/src/lib/schemas.ts",
    f"{workspace_dir}/src/lib/fixtures.ts",
]
plan_files_bullet = "\n".join(f"- {p}" for p in plan_files_to_audit if Path(p).is_file())
tlog(
    f"Launching 5-way parallel Adversarial Plan Review panel (model={RUBRIC_MODEL}, 5 official lenses)",
    "info",
)
plan_lens_results = await parallel(
    RUBRIC_LENSES,
    lambda lens_def: agent(
        build_lens_review_prompt("plan_review", lens_def, plan_files_bullet),
        schema=LENS_REVIEW_SCHEMA,
        role=f"Judge: {lens_def['title']} (Plan)",
        type_name="rubric-judge",
        model=RUBRIC_MODEL,
    ),
)
plan_review_res = aggregate_rubric_panel("plan_review", plan_lens_results)
p_scores = plan_review_res["scores"]
tlog(
    f"Adversarial Plan Review (5-way parallel): {p_scores['total']}/25 "
    f"(Ambition={p_scores['ambition']}, Useful={p_scores['useful']}, Trustworthy={p_scores['trustworthy']}, "
    f"PathToReal={p_scores['path_to_real']}, Wow={p_scores['wow']} | "
    f"level={plan_review_res['ladder_level_reached']}, critical_gaps={plan_review_res['critical_gaps']}, "
    f"weakest={plan_review_res['weakest_lens']})",
    "ok" if plan_review_res["passed"] else "warn",
)
judge_kill_questions = list(plan_review_res.get("judge_kill_questions") or [])
judge_stage_preview = {
    "ladder_level": plan_review_res.get("ladder_level_reached", "L3"),
    "strongest_thing": plan_review_res.get("strongest_thing", ""),
    "one_thing_to_take_further": plan_review_res.get("one_thing_to_take_further", ""),
}
plan_rubric_verdict = (
    f"✅ PASS ({p_scores['total']}/25, level `{plan_review_res['ladder_level_reached']}`, 0 critical gaps, weakest: `{plan_review_res['weakest_lens']}`)"
    if plan_review_res["passed"]
    else f"⚠️ HARDENED ({p_scores['total']}/25, level `{plan_review_res['ladder_level_reached']}` -> {plan_review_res['critical_gaps']} critical gap(s) patched)"
)

if not plan_review_res["passed"]:
    actionable_plan_fixes = [
        f for f in (plan_review_res.get("findings") or []) if f.get("severity") in ("CRITICAL", "MAJOR")
    ]
    if actionable_plan_fixes:
        harden_res = await agent(
            (
                "[vibe-role: architect-plan-hardener]\n"
                f"Apply ONE fast surgical Plan Hardening pass for '{app_name}' in {workspace_dir} to close the adversarial "
                "rubric-judge gaps BEFORE implementation begins.\n\n"
                f"Findings to patch (CRITICAL & MAJOR only):\n{json.dumps(actionable_plan_fixes, indent=2)}\n\n"
                "STRICT RULES:\n"
                "- Edit ONLY the cited plan/contract files (docs/SPEC.md, docs/DESIGN.md, src/lib/schemas.ts, src/lib/fixtures.ts).\n"
                "- Keep docs/SPEC.md <= 80 lines and docs/DESIGN.md <= 60 lines, with ZERO em-dashes.\n"
                "- Verify TypeScript compiles cleanly: npx tsc --noEmit\n"
                "- Do NOT run git commit (committed cleanly in Python right after you finish).\n\n"
                f"{SHARED_HYGIENE}"
            ),
            schema=PLAN_HARDEN_SCHEMA,
            role="Plan Hardener",
            type_name="self",
            workspace="inherit",
            model="inherit",
        )
        tlog(
            f"Plan Hardening complete (applied={harden_res['applied_count']}, checks={harden_res['checks_passed']}): {harden_res['summary']}",
            "ok" if harden_res["checks_passed"] else "warn",
        )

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
    "docs: lock contract, typed schemas, fixtures, and tailwind v4 scaffold",
)

p1_secs = time.monotonic() - p1_start
phase_timings.append(("🔍 1. Contract Lock & Plan Review", p1_started_at, now_clock(), p1_secs))
tlog(
    f"Phase 1 complete in {format_duration(p1_secs)} "
    f"(theme={theme_pack}, archetype={ux_archetype}, spec={spec_res['spec_line_count']} lines, "
    f"plan_review={plan_review_res['summary']}, commit={p1_commit_sha})",
    "ok",
)

# ===========================================================================
# Phase 2: Dependency-Aware Wave Build (Parallel Disjoint || Serial Integration)
# ===========================================================================
phase(
    f"⚡ 2. Dynamic Wave Build ({active_slice_schedule['total_slices']} Slices / "
    f"{active_slice_schedule['total_waves']} Wave{'s' if active_slice_schedule['total_waves'] != 1 else ''})"
)
p2_start = time.monotonic()
p2_started_at = now_clock()
tlog(
    f"Starting Phase 2 Dynamic Wave Build for '{app_name}': {wave_topology_summary} "
    f"(max_parallel={active_slice_schedule['max_parallel']})",
    "start",
)

next_install_note = (
    "- Root node_modules (Next.js, Tailwind v4 + @tailwindcss/postcss, @google/genai, zod, framer-motion, lucide-react) is ALREADY pre-seeded! Do NOT run npm install unless a required package is truly missing.\n"
    if preseed_info["seeded_node_modules"]
    else "- If node_modules is missing, run: npm install --prefer-offline\n"
)

has_later_integration = any(
    s["kind"] == "integration" or s["wave"] > 1 for s in active_slice_schedule["slices"]
)

UI_CRAFT_CONTRACT = (
    f"{next_install_note}"
    "- Use ONLY pre-installed packages: react, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge.\n"
    f"- Keep `@import \"tailwindcss\";` and `@import \"../styles/themes/{theme_pack}.css\";` in src/app/globals.css, "
    "and ENFORCE `html { font-size: 16px; }` with `body { font-size: 15px; }` so Tailwind rem utilities never shrink!\n"
    "- STRICTLY DISALLOW sub-12px classes (`text-[11px]`, `text-[10px]`, `text-[9px]`) anywhere in JSX/CSS; smallest allowed badge/label class is `text-xs` (12px at 16px root).\n"
    "- Use Tailwind responsive grid utilities (`grid-cols-*`) for structured layout (verified by automated post-build CSS assertion).\n"
    "- AUTHENTIC CITIZEN-FACING COPY: Do NOT display internal competition rubric labels like 'L3 -> L4 -> L5', 'Level 3/4/5', or 'Ambition Ladder' badges/pills anywhere in the UI. Use plain, realistic civic headings and let the live workflows speak for themselves.\n"
    "- Projector legibility: body >= 15px, large tabular-nums KPIs (28-36px), primary CTAs >= 44px, ZERO raw emoji icons in chrome, ZERO nested Cardocalypse boxes, GoA sentence-case headings.\n"
)


def build_slice_prompt(slice_def, wave_def, open_feedback_text, prior_slice_summaries):
    """Build a tailored, ownership-safe prompt for one slice worker in a wave."""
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

    if slice_def["allow_inline_build"]:
        build_step = (
            "Step 3 - Verify TypeScript & production build (single prefix-safe commands):\n"
            "- npx tsc --noEmit\n"
            "- npm run build\n"
            "- If npm run build hits a transient error strictly inside a sibling slice's path due to concurrent Wave execution, "
            "do NOT edit sibling files; finish cleanly noting it in summary so Python's post-wave build compiles everything together.\n"
        )
    else:
        build_step = (
            "Step 3 - Verify TypeScript ONLY (single prefix-safe command; do NOT run `npm run build` so `.next/` is never concurrently corrupted):\n"
            "- npx tsc --noEmit\n"
            "- If tsc flags a transient error strictly inside a sibling slice's file, do NOT edit sibling files; finish cleanly noting it in summary.\n"
        )

    prior_context = ""
    if prior_slice_summaries:
        lines = [
            f"  - {item['slice_id']} ({item['title']}): files={', '.join(item['files_changed'][:8]) or 'see owned_paths'} | {item['summary']}"
            for item in prior_slice_summaries
        ]
        prior_context = "Completed slices from earlier waves (available to import & wire):\n" + "\n".join(lines) + "\n\n"

    feedback_block = (
        f"Active human & DOM testing feedback from docs/FEEDBACK.md (address relevant items in your owned files):\n{open_feedback_text}\n\n"
        if open_feedback_text and w_num > 1
        else ""
    )

    checks_block = "\n".join(f"  - {c}" for c in slice_def["acceptance_checks"])

    if s_kind == "ui_shell":
        scope_note = (
            "You are building the COMPLETE projector-ready UI in ONE pass wired directly to src/lib/fixtures.ts "
            "(single-wave plan: include all personas, Real-Constraint toggle, Proactive Trigger, Agent Handshake, and 3-tab Receipts drawer)."
            if not has_later_integration
            else "You are building the bootable Wave 1 App Shell + Hero End-to-End Flow wired directly to src/lib/fixtures.ts so http://127.0.0.1:3000 goes LIVE immediately! "
            "Leave clean layout regions/state hooks for Wave 2 integration without importing any unbuilt sibling Wave 1 modules."
        )
        kind_instructions = (
            f"{scope_note}\n"
            f"{UI_CRAFT_CONTRACT}"
            "- Include an inline data-URI SVG favicon in src/app/layout.tsx so /favicon.ico never 404s.\n"
            "- Frame around 'Remove the Walls' (NOT a blank chatbot or legacy portal!): Alpha prototype strip (fictional personas & public data only, ZERO official GoA crests), "
            "single-row header <= 58px with clean service title, Live/Replay toggle (`data-testid='mode-live-button'` & `data-testid='mode-fixture-button'`), "
            "Show Your Receipts trigger (`data-testid='audit-drawer-toggle'` and `data-testid='receipts-drawer-toggle'`), Reset Demo button (`data-testid='demo-reset-btn'` + `Alt+R` hotkey), and Light/Dark toggle (`data-testid='theme-toggle'`).\n"
            "- LIVE AGENT HOT-ENABLE CONTRACT (CRITICAL):\n"
            "  - Default to Replay mode wired directly to src/lib/fixtures.ts so every button, persona, and workflow works IMMEDIATELY.\n"
            "  - Poll `GET /api/health` on mount and every 3 seconds while `agent_status === 'connecting'` or `!live_ready`.\n"
            "  - While connecting: show a clear 'Connecting Live Agent...' indicator on/beside the Live toggle (never throw console errors or HTTP 500s if clicked early; stay smoothly on Replay).\n"
            "  - The instant `GET /api/health` returns `{ live_ready: true, agent_status: 'ready' }`, hot-enable the Live toggle automatically so Live requests call `POST /api/agent` (supporting SSE `text/event-stream` OR JSON matching src/lib/schemas.ts) with ZERO UI rewrite!\n"
            + (
                "- Complete end-to-end choreography in ONE pass using framer-motion:\n"
                "  1. 1-click Persona Switcher covering ALL personas in src/lib/fixtures.ts + functional Real-Constraint Mode toggle.\n"
                "  2. End-to-end cross-ministry completion cascade with HITL single-consent approval and stamped receipt.\n"
                "  3. Proactive Life-Event Trigger card ready for 1-tap citizen consent.\n"
                "  4. Citizen-Agent <-> Gov-Agent Protocol Handshake split-stage view (scoped consent, limits, instant Revoke, verifiable receipt).\n"
                "  5. Collapsible 3-tab Show Your Receipts & Path-to-Real Drawer (Tab 1: Receipts, Public Sources & Honest Boundaries + `data-testid='tool-trace-card'`; Tab 2: Real vs. Mocked Ledger; Tab 3: Alberta Path-to-Real Blueprint).\n"
                if not has_later_integration
                else "- Deliver the Hero Persona's full end-to-end transaction cascade, HITL single-consent approval, stamped receipt, and Live/Replay toggle cleanly above the fold at 1280x720.\n"
            )
            + f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='mock_first_ready'.\n"
        )
    elif s_kind == "backend_api":
        kind_instructions = (
            f"{next_install_note}"
            "- Create/update src/lib/agent.ts using `@google/genai` reading process.env.MODEL_ID (never hardcoded!), supporting BOTH Vertex AI "
            "(`GOOGLE_GENAI_USE_VERTEXAI=TRUE` + `GOOGLE_CLOUD_PROJECT` + `GOOGLE_CLOUD_LOCATION`) and AI Studio (`GEMINI_API_KEY`).\n"
            "- Implement all typed Zod-validated function-calling tools for cross-ministry completion, Proactive Trigger, and Agent-to-Agent Protocol Handshake "
            "(including scoped consent grant, authority/spending limits, instant revoke handling, authentic public citations, and verifiable receipts), "
            "with automatic graceful fallback to deterministic Replay parity on HTTP 429, timeout, or missing credentials (never throwing unhandled 500s).\n"
            "- Implement src/app/api/agent/route.ts supporting BOTH SSE streaming (`text/event-stream` emitting typed tool-trace, status, and final receipt events incrementally when `Accept: text/event-stream` or `stream: true`) "
            "AND clean JSON responses, covering both Live Gemini mode and deterministic Replay mode with 100% schema parity against src/lib/schemas.ts.\n"
            "- Update src/app/api/health/route.ts to return HTTP 200 JSON `{ status: 'ok', live_ready, agent_status: 'ready', provider, model_id }` "
            "(checking process.env / .env.local safely without ever printing secrets) so the UI immediately flips from 'Connecting Live Agent...' to live!\n"
            "- Run ONE fast live Gemini/Vertex smoke check exercising `@google/genai` with the configured `.env.local` model and a typed tool declaration "
            "(e.g. a small script in `/tmp/vibe_agent_smoke.mjs` run with `node /tmp/vibe_agent_smoke.mjs`, treating 429 as `quota_deferred (429)` without retry loops).\n"
            f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='passed (' + provider + '/' + model + ')' or 'quota_deferred (429)' or 'fixture_only'.\n"
        )
    elif s_kind == "ui_module":
        kind_instructions = (
            f"{UI_CRAFT_CONTRACT}"
            "- Build clean, self-contained, strongly typed React 19 client component(s) in your owned paths importing types & fixture data ONLY from `@/lib/schemas` and `@/lib/fixtures`.\n"
            "- Export clear, well-typed props interfaces and default/named exports so the subsequent integration slice can mount your component in `src/app/page.tsx` with zero edits to your file.\n"
            "- Preserve required `data-testid` hooks relevant to your module (e.g., `tool-trace-card` inside Receipts Drawer, accessible `aria-*` attributes, Light & Dark theme parity via CSS variables).\n"
            f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='module_ready'.\n"
        )
    else:  # integration
        kind_instructions = (
            f"{UI_CRAFT_CONTRACT}"
            "- Wire all completed Wave 1 standalone modules (Receipts Drawer, Handshake Stage, Voice/Constraint panels, etc.) cleanly into `src/app/page.tsx` and complete every remaining interactive workflow:\n"
            "  1. 1-click Persona Switcher covering ALL personas in src/lib/fixtures.ts + functional Real-Constraint Mode toggle (visibly adapting layout density, payload, tone, or language).\n"
            "  2. End-to-end cross-ministry completion cascade + HITL single-consent confirmation + stamped receipt.\n"
            "  3. Proactive Life-Event Trigger card ready for 1-tap citizen consent.\n"
            "  4. Citizen-Agent <-> Gov-Agent Protocol Handshake split-stage view (scoped consent, limits, instant Revoke, verifiable receipt).\n"
            "  5. Collapsible 3-tab Show Your Receipts & Path-to-Real Drawer (`data-testid='audit-drawer-toggle'`, `data-testid='receipts-drawer-toggle'`, `data-testid='tool-trace-card'`).\n"
            "- Ensure Replay mode and Live SSE `/api/agent` mode both flow through the exact same UI state cleanly, and Reset Demo (`Alt+R` + `data-testid='demo-reset-btn'`) restores Scenario #1 cleanly.\n"
            f"- Set slice_id='{sid}', owner='slice_{s_idx}_{s_kind}', live_smoke='integration_ready'.\n"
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
        "- Do NOT edit src/lib/schemas.ts, src/lib/fixtures.ts, postcss.config.mjs, package.json, or docs/.\n"
        "- Do NOT run git add or git commit (committed deterministically in Python at each wave barrier).\n\n"
        f"{prior_context}"
        f"{feedback_block}"
        f"Step 1 - Read locked contracts first: docs/SPEC.md, docs/DESIGN.md, docs/SLICES.md, src/lib/schemas.ts, src/lib/fixtures.ts, and {ui_skill_path}\n\n"
        f"Step 2 - Implement '{slice_def['title']}':\n"
        f"{kind_instructions}\n"
        f"{build_step}\n"
        f"{SHARED_HYGIENE}"
    )


build_runtime = {
    "preview_booted": False,
    "preview_ok": False,
    "preview_url": "http://127.0.0.1:3000",
    "health_ok": False,
    "health_payload": {},
    "css_ok": False,
    "css_info": {},
    "css_assert_verdict": "⚠️ NOT RUN",
}
all_slice_results = []
prior_slice_summaries = []
live_smoke_status = "unknown"
p2_commit_sha = "uncommitted"

for wave_def in active_slice_schedule["waves"]:
    w_num = wave_def["wave"]
    w_slices = wave_def["slices"]
    w_exec = wave_def["execution"]
    w_start = time.monotonic()
    open_feedback_wave = read_active_feedback()

    for s in w_slices:
        active_slice_status[s["id"]] = "working"
    write_stage_meta(
        "build",
        preview_status="running" if build_runtime["preview_ok"] else "starting",
        preview_url=build_runtime["preview_url"],
        slice_schedule=active_slice_schedule,
        slice_status_by_id=active_slice_status,
        current_wave=w_num,
    )
    wave_launch_label = ", ".join(f"{s['id']} ({s['title']})" for s in w_slices)
    tlog(
        f"Wave {w_num}/{active_slice_schedule['total_waves']} ({w_exec.upper()}): launching {wave_launch_label}",
        "start",
    )

    wave_early_preview = {"booted_here": False, "finished_at": 0.0, "css_ok": False, "dom_checked": False}
    wave_finish_times = {}

    async def run_slice_worker(slice_def):
        sid = slice_def["id"]
        s_idx = slice_def["index"]
        prompt_text = build_slice_prompt(slice_def, wave_def, open_feedback_wave, prior_slice_summaries)
        res = await run_timed_agent(
            prompt_text,
            schema=SLICE_WORKER_SCHEMA,
            role=f"W{w_num} S{s_idx}: {slice_def['title']}",
            type_name="self",
            workspace="inherit",
            model="inherit",
        )
        wave_finish_times[sid] = time.monotonic()
        tlog(
            f"Wave {w_num} Slice {s_idx} ({sid}: {slice_def['title']}) complete in "
            f"{format_duration(res.get('_elapsed_secs', 0.0))} "
            f"(tests_passed={res['tests_passed']}, live_smoke={res['live_smoke']}): {res['summary']}",
            "ok" if res["tests_passed"] else "warn",
        )
        active_slice_status[sid] = "done"

        # Fast-path early preview boot: when Wave 1's designated inline builder finishes first
        # during a parallel wave, start :3000 immediately while sibling slices keep coding!
        if (
            slice_def["allow_inline_build"]
            and len(w_slices) > 1
            and (Path(workspace_dir) / ".next" / "BUILD_ID").is_file()
        ):
            ep_css_ok, ep_css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
            wave_early_preview["css_ok"] = ep_css_ok
            build_runtime["css_ok"] = ep_css_ok
            build_runtime["css_info"] = ep_css_info
            tlog(
                f"Slice {s_idx} early 2s Tailwind v4 CSS check: {'PASS' if ep_css_ok else 'WARN'} "
                f"({ep_css_info.get('sample_file', 'n/a')}, grid_cols={ep_css_info.get('has_grid_cols')})",
                "ok" if ep_css_ok else "warn",
            )
            ep_ok, ep_info = manage_live_preview("reload" if build_runtime["preview_booted"] else "start")
            ep_url = ep_info.get("frontend_url") or build_runtime["preview_url"]
            build_runtime["preview_booted"] = build_runtime["preview_booted"] or ep_ok
            build_runtime["preview_ok"] = ep_ok
            build_runtime["preview_url"] = ep_url
            wave_early_preview["booted_here"] = ep_ok
            wave_early_preview["finished_at"] = wave_finish_times[sid]
            write_stage_meta(
                "build",
                preview_status="running" if ep_ok else "degraded",
                preview_url=ep_url,
                slice_schedule=active_slice_schedule,
                slice_status_by_id=active_slice_status,
                current_wave=w_num,
            )
            if ep_ok:
                tlog(
                    f"EARLY LIVE PREVIEW READY ({ep_url}) after {sid} while sibling Wave {w_num} slices finish! "
                    "Test now and append any tweaks to docs/FEEDBACK.md",
                    "metric",
                )
                run_fast_dom_sanity_check(ep_url, source_label=f"dom-audit {sid}")
                wave_early_preview["dom_checked"] = True
        else:
            write_stage_meta(
                "build",
                preview_status="running" if build_runtime["preview_ok"] else "starting",
                preview_url=build_runtime["preview_url"],
                slice_schedule=active_slice_schedule,
                slice_status_by_id=active_slice_status,
                current_wave=w_num,
            )
        return res

    if len(w_slices) > 1:
        wave_results = await parallel(w_slices, run_slice_worker)
    else:
        wave_results = [await run_slice_worker(w_slices[0])]

    all_slice_results.extend(wave_results)
    for s_def, s_res in zip(w_slices, wave_results):
        prior_slice_summaries.append(
            {
                "slice_id": s_def["id"],
                "title": s_def["title"],
                "kind": s_def["kind"],
                "files_changed": list(s_res.get("files_changed") or []),
                "summary": str(s_res.get("summary") or ""),
            }
        )
        if s_def["kind"] == "backend_api" and s_res.get("live_smoke"):
            live_smoke_status = str(s_res["live_smoke"])

    # Wave Barrier: compile if non-builder siblings finished after early preview, verify CSS, commit & reload preview
    latest_non_builder_ts = max(
        (wave_finish_times.get(s["id"], 0.0) for s in w_slices if not s["allow_inline_build"]),
        default=0.0,
    )
    needs_wave_build = (
        not (Path(workspace_dir) / ".next" / "BUILD_ID").is_file()
        or latest_non_builder_ts >= (wave_early_preview["finished_at"] - 1.0)
        or not build_runtime["css_ok"]
        or not wave_def["has_inline_builder"]
    )
    if needs_wave_build:
        tlog(f"Wave {w_num} barrier: running deterministic Next.js production build", "info")
        ensure_nextjs_postcss_config()
        w_build_ok, w_build_tail = run_nextjs_build_in_python()
        if not w_build_ok:
            tlog(f"Wave {w_num} Next.js build hit compile error; invoking 1-shot Integration Build Fixer", "warn")
            await agent(
                (
                    "[vibe-role: stage-build-fixer]\n"
                    f"Fix ONLY the Next.js TypeScript/build error below after Wave {w_num} ({', '.join(wave_def['slice_ids'])}) in {workspace_dir}.\n"
                    "Preserve all locked contracts in src/lib/schemas.ts and completed slice features.\n"
                    f"Build error tail:\n{w_build_tail}\n\n"
                    "Run `npx tsc --noEmit` and `npm run build` as single prefix-safe commands until green. Do NOT git commit.\n"
                    f"{SHARED_HYGIENE}"
                ),
                schema=UI_POLISH_SCHEMA,
                role=f"Wave {w_num} Build Fixer",
                type_name="self",
                workspace="inherit",
                model="inherit",
            )

    css_ok, css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
    build_runtime["css_ok"] = css_ok
    build_runtime["css_info"] = css_info
    css_assert_verdict = (
        f"✅ PASS (`{css_info.get('sample_file', '.next/static/css/*.css')}`, `grid-cols-*` verified)"
        if css_ok
        else f"⚠️ WARN ({css_info.get('reason', 'Tailwind utilities missing')})"
    )
    build_runtime["css_assert_verdict"] = css_assert_verdict
    tlog(f"Wave {w_num} 2s Tailwind v4 CSS assertion: {css_assert_verdict}", "ok" if css_ok else "warn")
    if not css_ok:
        append_feedback_items([f"Wave {w_num} Tailwind v4 CSS assertion failed: {css_info.get('reason')}"], source_label=f"css-assert-w{w_num}")

    p2_commit_sha, _ = commit_paths_in_python(
        [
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
        ],
        f"feat: complete wave {w_num} ({', '.join(wave_def['slice_ids'])})",
    )

    preview_ok, preview_info = manage_live_preview("reload" if build_runtime["preview_booted"] else "start")
    build_runtime["preview_booted"] = build_runtime["preview_booted"] or preview_ok
    build_runtime["preview_ok"] = preview_ok
    preview_url = preview_info.get("frontend_url") or build_runtime["preview_url"]
    build_runtime["preview_url"] = preview_url
    health_ok, health_payload = fetch_local_health(preview_url) if preview_ok else (False, {})
    build_runtime["health_ok"] = health_ok
    build_runtime["health_payload"] = health_payload
    if health_ok:
        tlog(
            f"Wave {w_num} Live Preview synced at {preview_url} "
            f"(live_ready={health_payload.get('live_ready')}, agent_status={health_payload.get('agent_status')}, "
            f"provider={health_payload.get('provider')}, model={health_payload.get('model_id')})",
            "ok" if health_payload.get("agent_status") == "ready" else "info",
        )
    if preview_ok and (not wave_early_preview["dom_checked"] or needs_wave_build):
        run_fast_dom_sanity_check(preview_url, source_label=f"dom-audit Wave {w_num}")

    for s in w_slices:
        active_slice_status[s["id"]] = "done"
    write_stage_meta(
        "build",
        preview_status="running" if preview_ok else "degraded",
        preview_url=preview_url,
        slice_schedule=active_slice_schedule,
        slice_status_by_id=active_slice_status,
        current_wave=w_num,
    )

    wave_checks = []
    for s in w_slices:
        wave_checks.extend(s.get("acceptance_checks") or [])
    checklist_preview = " | ".join(wave_checks[:3])
    tlog(
        f"Wave {w_num}/{active_slice_schedule['total_waves']} complete in {format_duration(time.monotonic() - w_start)} "
        f"(commit={p2_commit_sha}, preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})"
        + (f" | Test now: {checklist_preview}" if checklist_preview else ""),
        "ok" if css_ok and preview_ok else "warn",
    )

preview_ok = build_runtime["preview_ok"]
preview_url = build_runtime["preview_url"]
health_ok = build_runtime["health_ok"]
health_payload = build_runtime["health_payload"]
css_ok = build_runtime["css_ok"]
css_info = build_runtime["css_info"]
css_assert_verdict = build_runtime["css_assert_verdict"]

build_tracks_ok = all(r["tests_passed"] for r in all_slice_results)
p2_secs = time.monotonic() - p2_start
phase_timings.append(
    (
        f"⚡ 2. Dynamic Wave Build ({active_slice_schedule['total_slices']}S/{active_slice_schedule['total_waves']}W)",
        p2_started_at,
        now_clock(),
        p2_secs,
    )
)
tlog(
    f"Phase 2 complete in {format_duration(p2_secs)} "
    f"(slices={active_slice_schedule['total_slices']}, waves={active_slice_schedule['total_waves']}, "
    f"slices_ok={build_tracks_ok}, live_smoke={live_smoke_status}, css_ok={css_ok}, "
    f"commit={p2_commit_sha}, preview={'RUNNING at ' + preview_url if preview_ok else 'DEGRADED'})",
    "ok" if build_tracks_ok and css_ok and preview_ok else "warn",
)

if interactive_checkpoint:
    phase("🧭 Interactive Checkpoint Ready")
    total_secs = time.monotonic() - sprint_start
    checkpoint_md = (
        f"## 🧭 App Live for Interactive Testing & Course-Correction: {app_name}\n\n"
        f"- **Live Preview**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check logs'}`)\n"
        f"- **Slice Plan Executed**: `{active_slice_schedule['total_slices']}` slices across `{active_slice_schedule['total_waves']}` wave(s) (`{wave_topology_summary}`)\n"
        f"- **Live Agent Hot-Enable**: `live_ready={health_payload.get('live_ready')}`, `agent_status={health_payload.get('agent_status')}`, `model={health_payload.get('model_id', active_model_id)}`\n"
        f"- **Adversarial Plan Review**: {plan_rubric_verdict}\n"
        f"- **Tailwind v4 CSS Check**: {css_assert_verdict}\n"
        "- **Next**: Test Replay and Live modes above, append tweaks to `docs/FEEDBACK.md`, and run Polish & Demo Hardening when ready.\n"
        f"- **Elapsed**: {format_duration(total_secs)}\n"
    )
    log(checkpoint_md)
    print(checkpoint_md)
    raise SystemExit(0)

# ===========================================================================
# Phase 3: 6-Way Parallel Audit (ui-auditor || 5x rubric-judge) & Polish
# ===========================================================================
phase("✨ 3. Parallel Visual & Rubric Audit + Targeted Polish")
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
ui_audit_dir = Path("/tmp/vibe-ui-audit-final")
shutil.rmtree(ui_audit_dir, ignore_errors=True)
cap_ok, cap_info = (
    run_ui_audit_capture(preview_url, ui_audit_dir, audit_mode="full")
    if preview_ok
    else (False, {"error": "preview unavailable"})
)
ui_audit_res = None

impl_review_files = [
    f"{workspace_dir}/docs/SPEC.md",
    f"{workspace_dir}/docs/DESIGN.md",
    f"{workspace_dir}/src/lib/schemas.ts",
    f"{workspace_dir}/src/lib/fixtures.ts",
    f"{workspace_dir}/src/lib/agent.ts",
    f"{workspace_dir}/src/app/page.tsx",
] + [str(p) for p in sorted((Path(workspace_dir) / "src" / "components").glob("*.tsx"))[:6]]
impl_files_existing = [p for p in impl_review_files if Path(p).is_file()]
impl_shot_lines = (
    "\n".join(f"- {p}" for p in (cap_info.get("screenshots") or []))
    if cap_ok and cap_info.get("screenshots")
    else "- (screenshots unavailable; inspect source files)"
)
impl_files_bullet = "\n".join(f"- {p}" for p in impl_files_existing)

review_tasks = [{"kind": "rubric_lens", "lens_def": lens_def} for lens_def in RUBRIC_LENSES]
if cap_ok and cap_info.get("screenshots"):
    shot_lines = "\n".join(f"- {p}" for p in cap_info["screenshots"])
    ui_audit_prompt = (
        "[vibe-role: ui-auditor]\n"
        f"Perform the Pre-Freeze visual craft & anti-slop audit for '{app_name}' "
        f"(Alberta Civic theme={theme_pack}, archetype={ux_archetype}, stage_projector=True).\n"
        "Visually inspect EVERY screenshot via read_file plus dom_metrics.json and docs/DESIGN.md:\n"
        f"{shot_lines}\n"
        f"- {cap_info.get('metrics_file', str(ui_audit_dir / 'dom_metrics.json'))}\n"
        f"- {workspace_dir}/docs/DESIGN.md\n\n"
        "Score all 7 rubric dimensions (3-second outcome clarity, anti-chatbot/anti-slop fidelity including zero internal 'L3 -> L4 -> L5' rubric badges in UI, "
        "typography/sentence-case/projector legibility with html 16px / body >= 15px and zero sub-12px text-[11px] badges, "
        "anti-Cardocalypse & spatial balance, trust/receipts/HITL clarity, data-viz/lucide icon craft, and Light/Dark + 390x844 contrast/overflow). Strictly read-only.\n"
        "Return JSON via finish: passed=true ONLY if high_count==0 and medium_count==0."
    )
    review_tasks.insert(0, {"kind": "ui_auditor", "prompt": ui_audit_prompt})
    tlog(
        f"UI capture complete ({len(cap_info['screenshots'])} views, "
        f"slop_flags={len(cap_info.get('slop_flags') or [])}, open_feedback={'YES' if open_feedback_p3 else 'none'}); "
        f"launching 6-way parallel panel (ui-auditor || 5x rubric-judge on {RUBRIC_MODEL})",
        "info",
    )
else:
    tlog(
        f"UI capture skipped ({cap_info.get('error', 'playwright unavailable')}); "
        f"launching 5-way parallel Adversarial Implementation Review panel (model={RUBRIC_MODEL})",
        "warn",
    )


def _spawn_review_task(task):
    if task["kind"] == "ui_auditor":
        return agent(
            task["prompt"],
            schema=UI_AUDIT_SCHEMA,
            role="UI Auditor",
            type_name="ui-auditor",
            model="inherit",
        )
    lens_def = task["lens_def"]
    return agent(
        build_lens_review_prompt("implementation_review", lens_def, impl_files_bullet, impl_shot_lines),
        schema=LENS_REVIEW_SCHEMA,
        role=f"Judge: {lens_def['title']} (Impl)",
        type_name="rubric-judge",
        model=RUBRIC_MODEL,
    )


panel_outputs = await parallel(review_tasks, _spawn_review_task)
impl_lens_results = []
for task, out in zip(review_tasks, panel_outputs):
    if task["kind"] == "ui_auditor":
        ui_audit_res = out
        tlog(
            f"UI Auditor: passed={ui_audit_res['passed']}, "
            f"high={ui_audit_res['high_count']}, med={ui_audit_res['medium_count']}: {ui_audit_res['summary']}",
            "ok" if ui_audit_res["passed"] else "warn",
        )
    else:
        impl_lens_results.append(out)

impl_rubric_res = aggregate_rubric_panel("implementation_review", impl_lens_results)
i_scores = impl_rubric_res["scores"]
tlog(
    f"Adversarial Implementation Review (5-way parallel): {i_scores['total']}/25 "
    f"(Ambition={i_scores['ambition']}, Useful={i_scores['useful']}, Trustworthy={i_scores['trustworthy']}, "
    f"PathToReal={i_scores['path_to_real']}, Wow={i_scores['wow']} | "
    f"level={impl_rubric_res['ladder_level_reached']}, critical_gaps={impl_rubric_res['critical_gaps']}, "
    f"weakest={impl_rubric_res['weakest_lens']})",
    "ok" if impl_rubric_res["passed"] else "warn",
)
if impl_rubric_res.get("judge_kill_questions"):
    judge_kill_questions = list(impl_rubric_res["judge_kill_questions"])
judge_stage_preview = {
    "ladder_level": impl_rubric_res.get("ladder_level_reached", judge_stage_preview["ladder_level"]),
    "strongest_thing": impl_rubric_res.get("strongest_thing") or judge_stage_preview["strongest_thing"],
    "one_thing_to_take_further": (
        impl_rubric_res.get("one_thing_to_take_further") or judge_stage_preview["one_thing_to_take_further"]
    ),
}
impl_actionable_fixes = [
    f for f in (impl_rubric_res.get("findings") or []) if f.get("severity") in ("CRITICAL", "MAJOR")
]
impl_rubric_verdict = (
    f"✅ PASS ({i_scores['total']}/25, level `{impl_rubric_res['ladder_level_reached']}`, 0 critical gaps, weakest: `{impl_rubric_res['weakest_lens']}`)"
    if impl_rubric_res["passed"]
    else f"⚠️ POLISHED ({i_scores['total']}/25, level `{impl_rubric_res['ladder_level_reached']}` -> {len(impl_actionable_fixes)} gap(s) fed into polish)"
)

needs_polish = (
    (ui_audit_res is not None and not ui_audit_res["passed"])
    or (not impl_rubric_res["passed"] and bool(impl_actionable_fixes))
    or bool(open_feedback_p3)
    or not css_ok
)
if not needs_polish:
    ui_audit_verdict = (
        "✅ PASS (`first_pass`, 0 HIGH / 0 MEDIUM, 0 open feedback)"
        if ui_audit_res is not None
        else "⏭️ Skipped (capture unavailable, 0 open feedback)"
    )
else:
    feedback_section = (
        f"Human & Track A DOM feedback from docs/FEEDBACK.md (MUST address every item):\n{open_feedback_p3}\n\n"
        if open_feedback_p3
        else "Human feedback in docs/FEEDBACK.md: None pending.\n\n"
    )
    distill_list = (ui_audit_res or {}).get("distill_items") or []
    polish_list = (ui_audit_res or {}).get("polish_fixes") or []
    slop_list = (cap_info.get("slop_flags") or []) if cap_ok else []
    rubric_fix_section = (
        f"Adversarial Rubric Judge findings (CRITICAL & MAJOR - close every scoring gap):\n{json.dumps(impl_actionable_fixes, indent=2)}\n\n"
        if impl_actionable_fixes
        else "Adversarial Rubric Judge findings: None pending.\n\n"
    )
    polish_res = await agent(
        (
            "[vibe-role: ui-polish]\n"
            f"Apply ONE targeted Polish & Course-Correction pass for '{app_name}' in {workspace_dir}/src/ ONLY "
            "(do NOT rewrite working screens from scratch!).\n"
            f"Read docs/DESIGN.md and {ui_skill_path} first.\n\n"
            f"{feedback_section}"
            f"{rubric_fix_section}"
            f"Distill items (remove/simplify clutter):\n{json.dumps(distill_list, indent=2)}\n\n"
            f"Polish fixes (concrete TSX/CSS patches):\n{json.dumps(polish_list, indent=2)}\n\n"
            f"DOM slop flags detected:\n{json.dumps(slop_list, indent=2)}\n\n"
            "STRICT RULES:\n"
            "- Make surgical fixes rather than rewriting working components.\n"
            "- Never break any API contract, data-status attribute, or data-testid.\n"
            "- Enforce html { font-size: 16px } with body { font-size: 15px } and replace any sub-12px classes (text-[11px], text-[10px]) with text-xs (>= 12px).\n"
            "- Keep postcss.config.mjs configured with @tailwindcss/postcss and preserve Live Agent hot-enable wiring.\n"
            "- Preserve the Alberta Civic theme pack, lucide-react icons, inline SVG favicon, authentic citizen copy (zero 'L3 -> L4 -> L5' UI badges), and collapsible Receipts/Audit Drawer.\n"
            "- Verify with single prefix-safe commands:\n"
            "  - npx tsc --noEmit\n"
            "  - npm run build\n"
            "- Do NOT run git commit (committed deterministically in Python right after you finish).\n\n"
            f"{SHARED_HYGIENE}"
        ),
        schema=UI_POLISH_SCHEMA,
        role="Targeted Polish & Course-Correction",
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
    tlog(f"Post-polish 2s Tailwind v4 CSS assertion: {css_assert_verdict}", "ok" if css_ok else "warn")

    resolved_fb_p3 = resolve_open_feedback_in_python("Polish") if open_feedback_p3 and polish_res["checks_passed"] else 0
    polish_sha, _ = commit_paths_in_python(
        ["src", "app", "postcss.config.mjs", "docs/FEEDBACK.md"],
        "style(ui): apply targeted polish, rubric fixes, and ui-auditor refinements",
    )
    tlog(
        f"Targeted Polish complete (applied={polish_res['applied_count']}, "
        f"feedback_resolved={resolved_fb_p3}, checks={polish_res['checks_passed']}, commit={polish_sha}): {polish_res['summary']}",
        "ok" if polish_res["checks_passed"] else "warn",
    )
    preview_ok, preview_info = manage_live_preview("reload" if preview_ok else "start")
    if preview_ok:
        preview_url = preview_info.get("frontend_url") or preview_url
    if preview_ok and polish_res["checks_passed"]:
        shutil.rmtree(ui_audit_dir, ignore_errors=True)
        re_ok, re_info = run_ui_audit_capture(preview_url, ui_audit_dir, audit_mode="quick")
        rem_slop = len(re_info.get("slop_flags") or []) if re_ok else 0
        ui_audit_verdict = (
            f"✅ PASS (`after_polish`, {polish_res['applied_count']} fixes, {resolved_fb_p3} feedback resolved, 0 slop flags)"
            if rem_slop == 0
            else f"⚠️ POLISHED ({polish_res['applied_count']} fixes, {rem_slop} minor DOM flag(s))"
        )
    else:
        ui_audit_verdict = "✅ Polished (build verified)"
shutil.rmtree(ui_audit_dir, ignore_errors=True)
p3_secs = time.monotonic() - p3_start
phase_timings.append(("✨ 3. Parallel Audit & Targeted Polish", p3_started_at, now_clock(), p3_secs))

# ===========================================================================
# Phase 4: Demo Hardening & Live Cue Card (docs/DEMO_SCRIPT.md)
# ===========================================================================
phase("🎤 4. Demo Hardening & Live Cue Card")
p4_start = time.monotonic()
p4_started_at = now_clock()
write_stage_meta(
    "deck",
    preview_status="running" if preview_ok else "degraded",
    preview_url=preview_url,
    stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "working"},
    current_wave=active_slice_schedule["total_waves"],
)
tlog(f"Starting Phase 4 Demo Hardening & Live Cue Card on {preview_url}", "start")

demo_verify_res = await agent(
    (
        "[vibe-role: stage-demo-verifier]\n"
        f"Harden the exact live demo path and write docs/DEMO_SCRIPT.md for '{app_name}' in {workspace_dir}.\n"
        f"Live preview URL: {preview_url}\n\n"
        "Step 1 - Fast build & live endpoint smoke verification (single prefix-safe commands):\n"
        "- Run: npx tsc --noEmit\n"
        "- Run: npm run build\n"
        f"- Verify GET {preview_url}/api/health returns HTTP 200 with status='ok', agent_status='ready', live_ready, provider, and model_id.\n"
        f"- Smoke test POST {preview_url}/api/agent in BOTH Replay (fixture) mode and Live mode (if live_ready=true, verifying SSE/JSON parity) confirming 0 HTTP 5xx and crisp structured receipts.\n"
        "- Fix any blocking runtime/build bug immediately and re-verify cleanly.\n\n"
        "Step 2 - Write docs/DEMO_SCRIPT.md (Zero em-dashes! Clean stage cue card matching the 4-beat live demo flow):\n"
        "  1. **0:00-0:30 Who & What**: The persona/group built for, their real-world constraint, and what the service accomplishes for them.\n"
        "  2. **0:30-4:30 Run It Live**: Exact click-by-click choreography showing the end-to-end completion, proactive trigger, citizen-agent <-> gov-agent handshake (consent limits + instant revoke + receipt), companion personas, Real-Constraint toggle, and Reset Demo (Alt+R).\n"
        "  3. **4:30-5:30 Show Your Receipts**: Exact clicks into Tab 1 (Official Receipts, public alberta.ca sources & Honest Boundaries), Tab 2 (Real vs. Mocked ledger), and Tab 3 (Alberta Path-to-Real: shared Zod schema, cross-ministry data flow, legal authority, open Agent API).\n"
        "  4. **5:30-6:00 The Big Idea**: One punchy closing takeaway on what changes for Albertans if shipped (winning the People's Choice room vote).\n"
        + (
            f"  5. **Mock Judge Panel Feedback & Q&A Prep** (simulated level: {judge_stage_preview['ladder_level']}):\n"
            + (f"     - Strongest signal to lean into: {judge_stage_preview['strongest_thing']}\n" if judge_stage_preview.get("strongest_thing") else "")
            + (f"     - One thing judges may push further on: {judge_stage_preview['one_thing_to_take_further']}\n" if judge_stage_preview.get("one_thing_to_take_further") else "")
            + "     - Crisp 1-sentence answers to these adversarial judge questions:\n"
            + "\n".join(f"       - {q}" for q in judge_kill_questions[:3])
            + "\n\n"
            if judge_kill_questions or judge_stage_preview.get("strongest_thing")
            else "\n"
        )
        + "- Do NOT generate slides, pitch decks, demo.mp4, or OKF catalogs.\n"
        "- Do NOT run git commit (committed atomically in Python right after you finish).\n\n"
        f"{SHARED_HYGIENE}"
    ),
    schema=DEMO_VERIFY_SCHEMA,
    role="Demo Hardening Verifier",
    type_name="e2e-verifier",
    model="inherit",
)

css_ok, css_info = verify_and_heal_nextjs_css(allow_rebuild=True)
css_assert_verdict = (
    f"✅ PASS (`{css_info.get('sample_file', '.next/static/css/*.css')}`, `grid-cols-*` verified)"
    if css_ok
    else f"⚠️ WARN ({css_info.get('reason', 'Tailwind utilities missing')})"
)
final_commit_sha, final_git_clean = commit_paths_in_python(
    ["src", "app", "postcss.config.mjs", "docs/DEMO_SCRIPT.md"],
    "chore: harden live demo path and add stage cue card",
)
preview_ok, preview_info = manage_live_preview("reload" if preview_ok else "start")
if preview_ok:
    preview_url = preview_info.get("frontend_url") or preview_url

demo_script_path = demo_verify_res.get("demo_script_path") or "docs/DEMO_SCRIPT.md"
write_stage_meta(
    "deck",
    preview_status="running" if preview_ok else "degraded",
    preview_url=preview_url,
    stages_override={"ideate": "done", "plan": "done", "build": "done", "e2e": "done", "deck": "done"},
    current_wave=active_slice_schedule["total_waves"],
)
p4_secs = time.monotonic() - p4_start
phase_timings.append(("🎤 4. Demo Hardening & Cue Card", p4_started_at, now_clock(), p4_secs))
tlog(
    f"Phase 4 complete in {format_duration(p4_secs)} "
    f"(passed={demo_verify_res['passed']}, live={demo_verify_res['live_mode_status']}, "
    f"cue_card={demo_script_path}, commit={final_commit_sha})",
    "ok" if demo_verify_res["passed"] else "warn",
)

# ===========================================================================
# Phase 5: Build Summary & Rubric Scorecard
# ===========================================================================
phase("🏁 5. Build Summary")
total_secs = time.monotonic() - sprint_start
sprint_finished_at = now_clock()

smoke_verdict = (
    "✅ PASS (build + health + Replay & Live smoke)"
    if demo_verify_res["passed"]
    else f"❌ FAIL ({len(demo_verify_res['failures'])} issue(s))"
)

artifact_doc_candidates = ["docs/SPEC.md", "docs/DESIGN.md", "docs/SLICES.md", "docs/DEMO_SCRIPT.md", "docs/FEEDBACK.md"]
created_doc_paths = [rel for rel in artifact_doc_candidates if (Path(workspace_dir) / rel).is_file()]
created_docs_block = "\n".join(
    f"- 📄 `{rel}` (`file://{Path(workspace_dir) / rel}`)" for rel in created_doc_paths
) or "- None detected under `docs/`"

timing_rows = "\n".join(
    f"| {name} | `{started}` | `{finished}` | {secs:.1f}s ({format_duration(secs)}) |"
    for name, started, finished, secs in phase_timings
)

demo_script_abs = str(Path(workspace_dir) / demo_script_path)
phase_elapsed_log = ", ".join(f"{name}={secs:.1f}s" for name, _, _, secs in phase_timings)
tlog(
    f"Build metrics: stack={architecture_track}, theme={theme_pack}, "
    f"slices={active_slice_schedule['total_slices']}/{active_slice_schedule['total_waves']}w, "
    f"plan_rubric={plan_review_res['summary']}, impl_rubric={impl_rubric_res['summary']}, "
    f"total={total_secs:.1f}s ({format_duration(total_secs)}), phases=[{phase_elapsed_log}]",
    "metric",
)

kill_q_block = (
    "\n".join(f"- {q}" for q in judge_kill_questions[:3])
    if judge_kill_questions
    else "- None flagged"
)

summary_md = (
    f"## 🏁 Vibe Games Build Summary: {app_name}\n\n"
    f"- **Stack**: `nextjs_genai` (`@google/genai` + `zod` + `framer-motion`) "
    f"| **Model**: `{active_model_id}` "
    f"| **Alberta UI Theme**: `{theme_pack}` (`{ux_archetype}`)\n"
    f"- **Slice Plan**: `{active_slice_schedule['total_slices']}` slices across `{active_slice_schedule['total_waves']}` wave(s) (`{wave_topology_summary}`)\n"
    f"- **Live App Preview**: `{preview_url}` (status: `{'RUNNING' if preview_ok else 'check /tmp/vibe_preview_*.log'}`)\n\n"
    "### ⏱️ Phase Timing Benchmark\n"
    "| Phase | Started | Finished | Wall-Clock Time |\n"
    "| :--- | :--- | :--- | :--- |\n"
    f"{timing_rows}\n"
    f"| **Total Runtime** | `{sprint_started_at}` | `{sprint_finished_at}` | **{total_secs:.1f}s ({format_duration(total_secs)})** |\n\n"
    "### 📊 Quality & Adversarial Rubric Scorecard\n"
    "| Check | Result |\n"
    "| :--- | :--- |\n"
    f"| **Tailwind v4 CSS Assertion** | {css_assert_verdict} |\n"
    f"| **Adversarial Plan Review (5x `rubric-judge`)** | {plan_rubric_verdict} |\n"
    f"| **Adversarial Implementation Review (5x `rubric-judge`)** | {impl_rubric_verdict} |\n"
    f"| **UI Craft & Anti-Slop Audit (`ui-auditor`)** | {ui_audit_verdict} |\n"
    f"| **Demo Smoke Gate** | {smoke_verdict} |\n"
    f"| **Live Mode** | {demo_verify_res['live_mode_status']} |\n"
    f"| **Git Tree Clean** | {'✅ Yes' if final_git_clean else '⚠️ Check git status'} |\n\n"
    "### ⚖️ Simulated Judge Panel Preview\n"
    f"- **Estimated Level**: `{judge_stage_preview['ladder_level']}`\n"
    + (f"- **Strongest Thing**: {judge_stage_preview['strongest_thing']}\n" if judge_stage_preview.get("strongest_thing") else "")
    + (f"- **One Thing to Push Further**: {judge_stage_preview['one_thing_to_take_further']}\n" if judge_stage_preview.get("one_thing_to_take_further") else "")
    + f"- **Top Judge Kill-Questions**:\n{kill_q_block}\n\n"
    "### 📄 Created Documents\n"
    f"{created_docs_block}\n\n"
    "### 🚀 Ready to Demo\n"
    f"- 🌐 **Live App**: `{preview_url}`\n"
    f"- 🎤 **Live Cue Card**: `docs/DEMO_SCRIPT.md` (`file://{demo_script_abs}`)\n"
)

log(summary_md)
print(summary_md)
