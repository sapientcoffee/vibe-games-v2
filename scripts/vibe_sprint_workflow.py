"""Deterministic 5-phase Vibe Games Sprint orchestrator for Antigravity run_workflow.

Executed by AGY's native `run_workflow` tool with top-level await.
Reads inputs from `args`:
  - app_name (str): Human-friendly project name
  - app_idea (str): 1 to 3 sentence real-world agentic web app concept
  - mode (str, default "sprint"): Execution mode ("sprint" or "full")
  - decisions (dict): Locked 5-decision discovery card answers
  - plugin_dir (str): Absolute path to the installed vibe-games-v2 plugin root
"""

import json
import os
from pathlib import Path
import time


# ---------------------------------------------------------------------------
# Input resolution and shared paths
# ---------------------------------------------------------------------------
raw_args = args if isinstance(args, dict) else {}
app_name = str(raw_args.get("app_name") or "Vibe App").strip()
app_idea = str(raw_args.get("app_idea") or "").strip()
mode = str(raw_args.get("mode") or "sprint").strip().lower()
decisions = raw_args.get("decisions")
if not isinstance(decisions, dict):
    decisions = {}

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
e2e_skill_path = str(plugin_root / "skills" / "vibe-e2e" / "SKILL.md")
deck_skill_path = str(plugin_root / "skills" / "vibe-deck-html" / "SKILL.md")
validate_okf_script = str(plugin_root / "scripts" / "validate_okf.py")
run_local_tests_script = str(plugin_root / "scripts" / "run_local_tests.py")
md2html_script = str(plugin_root / "scripts" / "md2html.py")
capture_deck_script = str(plugin_root / "scripts" / "capture_deck.mjs")

decisions_json = json.dumps(decisions, indent=2, sort_keys=True)

SHARED_HYGIENE = (
    "Engineering guardrails (strict):\n"
    "- Run single prefix-safe shell commands ONLY (never chain with &&, ;, or |).\n"
    "- Never use em-dashes in any generated docs, code, comments, walkthroughs, or slides.\n"
    "- Never hardcode MODEL_ID in committed source files; read it from .env / environment and default GOOGLE_CLOUD_LOCATION=global.\n"
    "- Never commit .env secrets or expose API keys in frontend bundles.\n"
    "- Use explicit local Vite CORS origins (http://localhost:5173 and http://127.0.0.1:5173), never '*'.\n"
    "- Expose GET /api/health returning status, live_ready, and provider (never /healthz or any path ending in z).\n"
    "- Include an inline data-URI SVG favicon in frontend/index.html and docs/deck/index.html so /favicon.ico never 404s.\n"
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

ARCH_SCHEMA = {
    "type": "object",
    "properties": {
        "spec_markdown": {"type": "string"},
        "line_count": {"type": "integer"},
        "endpoints": {"type": "array", "items": {"type": "string"}},
        "tool_names": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["spec_markdown", "line_count", "endpoints", "tool_names", "summary"],
    "additionalProperties": False,
}

SPEC_WRITER_SCHEMA = {
    "type": "object",
    "properties": {
        "files_written": {"type": "array", "items": {"type": "string"}},
        "spec_line_count": {"type": "integer"},
        "okf_valid": {"type": "boolean"},
        "commit": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["files_written", "spec_line_count", "okf_valid", "commit", "summary"],
    "additionalProperties": False,
}

SLICE1_SCHEMA = {
    "type": "object",
    "properties": {
        "commit": {"type": "string"},
        "tests_passed": {"type": "boolean"},
        "live_smoke": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["commit", "tests_passed", "live_smoke", "summary"],
    "additionalProperties": False,
}

SLICE2_WORKER_SCHEMA = {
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
        "cleanup_ok": {"type": "boolean"},
        "okf_valid": {"type": "boolean"},
        "git_clean": {"type": "boolean"},
        "commit": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": ["cleanup_ok", "okf_valid", "git_clean", "commit", "summary"],
    "additionalProperties": False,
}


def format_duration(seconds):
    rounded = round(max(0.0, seconds), 1)
    mins = int(rounded // 60)
    rem = rounded - (mins * 60)
    if mins > 0:
        return f"{mins}m {rem:04.1f}s"
    return f"{rem:.1f}s"


sprint_start = time.monotonic()
phase_timings = []

# ===========================================================================
# Phase 1: Research & Spec
# ===========================================================================
phase("1. Research & Spec")
p1_start = time.monotonic()
log(f"Starting Phase 1 (Research & Spec) for '{app_name}' (mode={mode}) in {workspace_dir}")

research_tracks = [
    {
        "role": "CUJ Researcher - Domain & Personas",
        "vibe_role": "cuj-domain",
        "track": "Domain & Personas",
        "instructions": (
            "Research real-world user friction, quantified before/after metrics, "
            "and design 3 realistic seeded UI preset profiles (concise name, input payload, "
            "and expected outcome) that judges can click in one tap."
        ),
    },
    {
        "role": "CUJ Researcher - Tools & Guardrails",
        "vibe_role": "cuj-tools",
        "track": "Tools & Guardrails",
        "instructions": (
            "Define typed read-only vs state-mutating tool boundaries, realistic AI failure modes "
            "(latency, stale grounding, constraint violations, external errors), HITL confirmation "
            "rules, and explicit SSE error recovery expectations (AC9 graceful error banner)."
        ),
    },
    {
        "role": "CUJ Researcher - CUJs & Fixtures",
        "vibe_role": "cuj-fixtures",
        "track": "CUJs & Fixtures",
        "instructions": (
            "Produce 3 end-to-end Critical User Journeys (CUJ-1..CUJ-3), a measurable AC1..AC9 "
            "acceptance matrix (including AC8 Live Mode and AC9 SSE error recovery), deterministic "
            "fixed-seed fixture records, and explicit DOM/a11y completion wait contracts (never networkidle)."
        ),
    },
]

research_results = await parallel(
    research_tracks,
    lambda t: agent(
        (
            f"[vibe-role: {t['vibe_role']}]\n"
            f"Track: {t['track']} for real-world agentic web app '{app_name}'.\n"
            f"App idea: {app_idea}\n"
            f"Mode: {mode}\n"
            f"Locked 5-decision card:\n{decisions_json}\n\n"
            f"Mission:\n{t['instructions']}\n\n"
            "Constraints:\n"
            "- Strictly read-only research; do not attempt to write files or run shell commands.\n"
            "- Keep markdown_notes concise (<= 450 words) with zero em-dashes.\n"
            "- Return your result using the finish tool matching the required JSON schema."
        ),
        schema=RESEARCH_SCHEMA,
        role=t["role"],
        type_name="cuj-researcher",
        model="inherit",
    ),
)

for r in research_results:
    log(f"Research complete [{r['track']}]: {r['summary']}")

research_bundle = "\n\n".join(
    f"### Track: {r['track']}\nSummary: {r['summary']}\n{r['markdown_notes']}"
    for r in research_results
)

arch_res = await agent(
    (
        "[vibe-role: agent-architect]\n"
        f"Design the contract-only technical and ADK agent architecture spec for '{app_name}'.\n"
        f"App idea: {app_idea}\n"
        f"Mode: {mode}\n"
        f"Locked 5-decision card:\n{decisions_json}\n\n"
        f"Primary ADK skill reference (read with read_file; do not probe missing ~/.agents paths):\n"
        f"- {adk_skill_path}\n\n"
        f"CUJ research synthesis:\n{research_bundle}\n\n"
        "Strict requirements:\n"
        "- Return a concise <= 120-line OKF Markdown specification in spec_markdown starting on line 1 "
        "with YAML frontmatter (id: 03_SPEC, type: spec, name, description, inputs: [01_BRIEF.md, 02_CUJ.md]).\n"
        "- Include: Mermaid topology diagram (ADK SequentialAgent or locked topology), API endpoint table "
        "(including GET /api/health with status/live_ready/provider, SSE stream endpoint, and HITL lock endpoint), "
        "compact JSON request/response keys, 1-line typed tool signatures, trace stream event keys, "
        "HITL state flow (proposed -> user_confirmed -> executed), .env.example keys, explicit Vite CORS, "
        "and <= 10 core UI data-testid hooks.\n"
        "- NO verbatim Pydantic classes, NO TypeScript interfaces, NO boilerplate source code.\n"
        "- Zero em-dashes. Strictly read-only. Return via the finish tool."
    ),
    schema=ARCH_SCHEMA,
    role="Architecture Spec",
    type_name="agent-architect",
    model="inherit",
)
log(f"Architecture Spec complete ({arch_res['line_count']} lines): {arch_res['summary']}")

spec_res = await agent(
    (
        "[vibe-role: spec-writer]\n"
        f"Write and commit the OKF specification bundle under docs/ for '{app_name}' in {workspace_dir}.\n"
        f"App idea: {app_idea}\n"
        f"Mode: {mode}\n"
        f"Locked 5-decision card:\n{decisions_json}\n\n"
        f"CUJ research findings:\n{research_bundle}\n\n"
        f"Architecture Spec draft ({arch_res['line_count']} lines):\n{arch_res['spec_markdown']}\n\n"
        "Files to create under docs/ (all valid Open Knowledge Format with YAML frontmatter on line 1, "
        "filename-matched id, relative links without leading slashes, and ZERO em-dashes):\n"
        "1. docs/index.md (type: bundle, id matching project slug, version: 1.0.0, stewards, tags, links to 01_BRIEF..04_SLICES and log.md)\n"
        "2. docs/log.md (chronological OKF changelog entry for initial spec creation)\n"
        "3. docs/01_BRIEF.md (id: 01_BRIEF, type: brief: problem, persona, before/after metrics, 3 seeded UI preset profiles, agent capabilities, HITL gate, anti-scope)\n"
        "4. docs/02_CUJ.md (id: 02_CUJ, type: cuj, inputs: [01_BRIEF.md]: CUJ-1..CUJ-3, AC1..AC9 including AC8 Live Mode and AC9 SSE error recovery, deterministic fixture seeds, a11y wait contracts)\n"
        "5. docs/03_SPEC.md (id: 03_SPEC, type: spec, inputs: [01_BRIEF.md, 02_CUJ.md]: STRICTLY <= 120 lines total, contract-only, zero verbatim Pydantic/TS source classes)\n"
        "6. docs/04_SLICES.md (id: 04_SLICES, type: slices, inputs: [01_BRIEF.md, 02_CUJ.md, 03_SPEC.md]: 2 vertical slices matching Slice 1 Walking Skeleton with an explicit HARD STOP BOUNDARY before HITL/lock/inline-edit/full tests, and Slice 2 Parallel Backend/Frontend + Unified E2E)\n\n"
        "Verification and commit (single prefix-safe commands only, no &&, ;, or |):\n"
        "- Confirm docs/03_SPEC.md has <= 120 lines and zero em-dashes exist anywhere in docs/.\n"
        f"- Run: python3 {validate_okf_script} docs\n"
        "- Fix any OKF validation errors until it exits 0.\n"
        "- Stage docs/ with: git add docs\n"
        "- Commit cleanly with: git commit -m \"docs: add OKF brief, CUJs, contract spec, and slice plan\"\n\n"
        f"{SHARED_HYGIENE}"
    ),
    schema=SPEC_WRITER_SCHEMA,
    role="Spec Writer",
    type_name="self",
    model="inherit",
)
p1_secs = time.monotonic() - p1_start
phase_timings.append(("1. Research & Spec", p1_secs))
log(
    f"Phase 1 complete in {format_duration(p1_secs)} "
    f"(spec={spec_res['spec_line_count']} lines, okf={spec_res['okf_valid']}, commit={spec_res['commit']})"
)

# ===========================================================================
# Phase 2: Slice 1 - Walking Skeleton
# ===========================================================================
phase("2. Slice 1 - Walking Skeleton")
p2_start = time.monotonic()
log(f"Starting Phase 2 (Slice 1 - Walking Skeleton) for '{app_name}'")

slice1_res = await agent(
    (
        "[vibe-role: slice-1-builder]\n"
        f"Build and verify Slice 1 (Walking Skeleton) for '{app_name}' in {workspace_dir}.\n\n"
        "Step 1 - Read contracts and skills first:\n"
        "- docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, docs/04_SLICES.md\n"
        f"- {adk_skill_path}\n"
        f"- {ui_skill_path}\n\n"
        "Step 2 - Build ONLY the walking skeleton:\n"
        "- Create/update .gitignore so .env, backend/.env, .venv/, node_modules/, frontend/dist/, and __pycache__/ are gitignored.\n"
        "- Create .env.example with MODEL_ID, APP_MODE=live, MAX_OUTPUT_TOKENS=4096, GOOGLE_CLOUD_LOCATION=global, "
        "GEMINI_API_KEY, GOOGLE_CLOUD_PROJECT, and GOOGLE_GENAI_USE_VERTEXAI.\n"
        "- Auto-seed gitignored backend/.env whenever live host credentials exist (GOOGLE_CLOUD_PROJECT with Vertex ADC, "
        "or GEMINI_API_KEY), populating MODEL_ID in backend/.env ONLY (never hardcode MODEL_ID in committed Python or TS code).\n"
        "- Build backend/: synthetic catalog, basic Python ADK SequentialAgent pipeline + FastAPI SSE streaming endpoint emitting "
        "Agent Activity / Tool-Call Trace events (Live + deterministic Fixture replay), explicit local Vite CORS "
        "(http://localhost:5173, http://127.0.0.1:5173), GET /api/health returning "
        "{\"status\": \"ok\", \"live_ready\": <bool>, \"provider\": \"vertex\"|\"aistudio\"|\"fixture_only\"}, and a single minimal health smoke test.\n"
        f"- Build frontend/: read-only React 19 + Vite + TypeScript M3 Expressive UI shelf copying {ui_tokens_path} to frontend/src/styles/m3-tokens.css, "
        "mandatory inline data-URI SVG favicon in frontend/index.html, AppShell with Light/Dark theme toggle + Live/Fixture toggle, "
        "3 clickable seeded preset profile chips, read-only streaming output shelf with data-status=\"idle|streaming|complete|error\", "
        "visible Agent Activity / Tool-Call Trace rail, AC9 graceful SSE error recovery banner, semantic aria-* labels, "
        "and core read-only data-testid attributes from docs/03_SPEC.md.\n\n"
        "HARD STOP BOUNDARY (STRICT - DO NOT EXCEED):\n"
        "- STOP as soon as the walking skeleton above compiles, passes the quick smoke check, and is committed.\n"
        "- Slice 1 MUST NOT implement the HITL confirmation modal, the POST /api/.../lock (or any state-mutating HITL lock/confirm) endpoint, "
        "the locked result/checklist card, inline editing, or the full unit/API contract test suite.\n"
        "- Leave all of those strictly for Phase 3's parallel Backend Engineer (backend/) and Frontend UI Engineer (frontend/) workers.\n\n"
        "Step 3 - Quick smoke check with single prefix-safe commands (no &&, ;, or |):\n"
        "- uv --directory backend run pytest -v\n"
        "- npx --prefix frontend tsc --noEmit\n"
        "- npm --prefix frontend run build\n"
        "- If live host credentials exist, run a quick live Gemini smoke test against the backend agent and record the result in live_smoke "
        "(e.g. 'passed (vertex)' or 'passed (aistudio)'; if no host creds exist, record 'skipped (no host credentials)').\n\n"
        "Step 4 - Clean Slice 1 commit:\n"
        "- Confirm backend/.env is NOT staged (git status -sb).\n"
        "- Stage tracked project files (.gitignore, .env.example, backend/, frontend/) and commit cleanly:\n"
        "  git commit -m \"feat: implement Slice 1 walking skeleton with ADK SSE backend and M3 UI\"\n\n"
        f"{SHARED_HYGIENE}"
    ),
    schema=SLICE1_SCHEMA,
    role="Slice 1 Builder",
    type_name="self",
    model="inherit",
)
p2_secs = time.monotonic() - p2_start
phase_timings.append(("2. Slice 1 - Walking Skeleton", p2_secs))
log(
    f"Phase 2 complete in {format_duration(p2_secs)} "
    f"(tests_passed={slice1_res['tests_passed']}, live_smoke={slice1_res['live_smoke']}, commit={slice1_res['commit']})"
)

# ===========================================================================
# Phase 3: Slice 2 - Parallel Build
# ===========================================================================
phase("3. Slice 2 - Parallel Build")
p3_start = time.monotonic()
log(f"Starting Phase 3 (Slice 2 - Parallel Build) with disjoint backend/ and frontend/ ownership")

slice2_tracks = [
    {
        "role": "Backend Engineer",
        "vibe_role": "backend-engineer",
        "owner": "backend/",
        "prompt": (
            "[vibe-role: backend-engineer]\n"
            f"Implement Slice 2 backend features for '{app_name}' in {workspace_dir}.\n\n"
            "STRICT OWNERSHIP BOUNDARY:\n"
            "- You own backend/ ONLY. Do NOT edit, create, or delete any file in frontend/ or docs/.\n"
            "- Do NOT run git add or git commit (Phase 4 commits Slice 2 atomically after both parallel workers finish).\n\n"
            "Requirements (read docs/02_CUJ.md, docs/03_SPEC.md, docs/04_SLICES.md, and existing backend/ files first):\n"
            "1. Implement the HITL confirmation and lock endpoint (proposed -> user_confirmed -> executed) with strict validation.\n"
            "2. Implement strict domain constraint tools and guardrails with structured trace events (step_id, tool_name, status, args_summary, result_summary, citations, latency_ms).\n"
            "3. Ensure 100% schema and trace parity between Live Mode and deterministic Fixture Mode across all 3 seeded presets, plus a deterministic AC9 error-trigger path for non-5xx graceful SSE error recovery.\n"
            "4. Write comprehensive pytest unit + API contract tests covering /api/health, SSE fixture stream, strict constraint validation, HITL lock/confirm, and AC9 error recovery.\n"
            "5. Verify with a single prefix-safe command: uv --directory backend run pytest -v\n\n"
            f"{SHARED_HYGIENE}"
        ),
    },
    {
        "role": "Frontend UI Engineer",
        "vibe_role": "frontend-ui",
        "owner": "frontend/",
        "prompt": (
            "[vibe-role: frontend-ui]\n"
            f"Implement Slice 2 frontend features and M3 Expressive polish for '{app_name}' in {workspace_dir}.\n\n"
            "STRICT OWNERSHIP BOUNDARY:\n"
            "- You own frontend/ ONLY. Do NOT edit, create, or delete any file in backend/ or docs/.\n"
            "- Do NOT run git add or git commit (Phase 4 commits Slice 2 atomically after both parallel workers finish).\n\n"
            f"Requirements (read docs/02_CUJ.md, docs/03_SPEC.md, docs/04_SLICES.md, {ui_skill_path}, and existing frontend/ files first):\n"
            "1. Implement the HITL confirmation modal (clear preview of state-mutating payload, explicit Confirm and Cancel actions, accessible dialog role and keyboard Escape handling).\n"
            "2. Implement the locked output card displaying confirmed state, audit badge, and structured result details.\n"
            "3. Implement inline edits and form validation with crisp user feedback (never silent failures or unhandled exceptions).\n"
            "4. Polish AC9 graceful SSE error recovery banner (retry + switch-to-fixture recovery action) and ensure Light and Dark M3 themes have high contrast and clean 1280x720 desktop layout.\n"
            "5. Preserve the inline data-URI SVG favicon in frontend/index.html, semantic aria-* labels, data-status attributes, and all data-testid hooks from docs/03_SPEC.md.\n"
            "6. Verify with single prefix-safe commands:\n"
            "   - npx --prefix frontend tsc --noEmit\n"
            "   - npm --prefix frontend run build\n\n"
            f"{SHARED_HYGIENE}"
        ),
    },
]

slice2_results = await parallel(
    slice2_tracks,
    lambda w: agent(
        w["prompt"],
        schema=SLICE2_WORKER_SCHEMA,
        role=w["role"],
        type_name="self",
        workspace="inherit",
        model="inherit",
    ),
)

for w_res in slice2_results:
    log(
        f"Slice 2 worker [{w_res['owner']}] complete "
        f"(checks_passed={w_res['checks_passed']}, files={len(w_res['files_changed'])}): {w_res['summary']}"
    )

p3_secs = time.monotonic() - p3_start
phase_timings.append(("3. Slice 2 - Parallel Build", p3_secs))
log(f"Phase 3 complete in {format_duration(p3_secs)}")

# ===========================================================================
# Phase 4: Unified E2E Verification (with Automatic Self-Healing Retry)
# ===========================================================================
phase("4. Unified E2E Verification")
p4_start = time.monotonic()
log(f"Starting Phase 4 (Unified E2E Verification) for '{app_name}'")


def build_e2e_prompt(is_retry=False, previous_failures=None):
    retry_note = ""
    if is_retry:
        retry_note = (
            "THIS IS THE AUTOMATIC RETRY VERIFICATION AFTER SELF-HEALING FIXES.\n"
            f"Previous failures that were addressed:\n{json.dumps(previous_failures or [], indent=2)}\n"
            "Re-run all checks from scratch and confirm every failure is resolved.\n\n"
        )
    return (
        "[vibe-role: e2e-verifier]\n"
        f"{retry_note}"
        f"Run unified Slice 2 + E2E verification for '{app_name}' in {workspace_dir}.\n"
        f"Follow {e2e_skill_path} strictly.\n\n"
        "Step 1 - Verify Slice 2 builds & tests and commit Slice 2:\n"
        "- Read docs/02_CUJ.md and docs/03_SPEC.md.\n"
        "- Run single prefix-safe commands:\n"
        "  - uv --directory backend run pytest -v\n"
        "  - npx --prefix frontend tsc --noEmit\n"
        "  - npm --prefix frontend run build\n"
        "  - Run agents-cli eval run if an eval suite is present.\n"
        "- If backend/ or frontend/ has uncommitted Slice 2 changes and tests/build pass, stage backend/ and frontend/ "
        "(confirm backend/.env is NOT staged) and commit cleanly:\n"
        "  git commit -m \"feat: implement Slice 2 HITL flow, strict tools, and M3 UI polish\"\n\n"
        "Step 2 - Execute single-script Playwright E2E via run_local_tests.py (fallback to hardened vibe_browser only if Playwright is unavailable):\n"
        "- Author/update ONE single-script Playwright runner (e.g. scripts/verify_e2e.mjs or scripts/verify_e2e.py) and execute it via:\n"
        f"  python3 {run_local_tests_script} --e2e-cmd \"node scripts/verify_e2e.mjs\"\n"
        "  (or python/uv equivalent if using Python Playwright).\n"
        "- Keep all backend/frontend server stdout/stderr logs in /tmp/vibe_e2e_backend.log and /tmp/vibe_e2e_frontend.log (NEVER write server logs into docs/evidence/).\n"
        "- Fall back to hardened vibe_browser MCP (/tmp/vibe_e2e_*.png screenshots, omitted filePath on screencast_start) "
        "ONLY if Playwright is unavailable.\n"
        "- Record e2e_engine as 'playwright' or 'vibe_browser'.\n"
        "- Verify ALL acceptance criteria AC1..AC9 from docs/02_CUJ.md:\n"
        "  - Fixture Mode full CUJs including HITL confirmation modal, locked output card, inline edits, and trace cards.\n"
        "  - AC9 graceful SSE error recovery banner.\n"
        "  - Light and Dark theme rendering.\n"
        "  - AC8 Live Mode end to end whenever GET /api/health reports live_ready: true (wait on deterministic UI completion gates, never networkidle); "
        "record live_mode_status clearly (e.g. 'PASS (vertex)', 'PASS (aistudio)', 'SKIPPED (live_ready=false)', or 'FAIL: <reason>').\n"
        "- Strictly enforce 0 browser console errors, 0 uncaught page errors, and 0 HTTP 5xx responses.\n"
        "- Capture 1280x720 screenshots docs/evidence/01..05.png (e.g. 01_landing.png, 02_agent_trace.png, 03_workflow.png, 04_result.png, 05_live_or_dark.png) "
        "and transcode recorded video to H.264 docs/evidence/demo.mp4 via ffmpeg (delete any raw .webm).\n\n"
        "Step 3 - Walkthrough, OKF validation, and clean commit:\n"
        "- Maintain docs/evidence/index.md cataloging every screenshot and demo.mp4 with relative links.\n"
        "- Write docs/05_WALKTHROUGH.md (OKF frontmatter id: 05_WALKTHROUGH, type: walkthrough, inputs: [02_CUJ.md, 03_SPEC.md], "
        "outputs: [evidence/index.md], zero em-dashes, repo-root-relative image paths WITHOUT leading slash such as docs/evidence/01_landing.png).\n"
        "- Update docs/index.md and append a verification entry to docs/log.md.\n"
        f"- Run: python3 {validate_okf_script} docs\n"
        f"- Run: python3 {md2html_script} docs/05_WALKTHROUGH.md -o docs/05_WALKTHROUGH.html\n"
        "- If ALL checks pass (passed=true), stage docs/evidence/, docs/05_WALKTHROUGH.md, docs/05_WALKTHROUGH.html, docs/index.md, docs/log.md, "
        "and scripts/verify_e2e.* (plus any verified E2E hotfixes) and commit cleanly:\n"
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
e2e_retried = False
log(
    f"E2E Verifier result: passed={e2e_res['passed']}, "
    f"AC={e2e_res['ac_passed']}/{e2e_res['ac_total']}, "
    f"live={e2e_res['live_mode_status']}, engine={e2e_res['e2e_engine']}"
)

if not e2e_res["passed"] and e2e_res["failures"]:
    e2e_retried = True
    log(f"E2E failed with {len(e2e_res['failures'])} issue(s); launching self-healing E2E Fixer:")
    for failure in e2e_res["failures"]:
        log(f"  - {failure}")

    fixer_res = await agent(
        (
            "[vibe-role: e2e-fixer]\n"
            f"Resolve the following E2E verification failures for '{app_name}' in {workspace_dir}:\n"
            f"{json.dumps(e2e_res['failures'], indent=2)}\n\n"
            "Instructions:\n"
            "- Inspect the relevant backend/, frontend/, or scripts/verify_e2e.* files and fix every root cause cleanly.\n"
            "- Re-verify backend tests (uv --directory backend run pytest -v), TypeScript (npx --prefix frontend tsc --noEmit), "
            "and Vite build (npm --prefix frontend run build) as single prefix-safe commands.\n"
            "- Do NOT leave broken stubs or suppress console/HTTP 5xx errors; fix the real issue.\n"
            "- Do NOT run git commit yet (E2E Verifier (Retry) will re-run E2E and commit everything cleanly once green).\n\n"
            f"{SHARED_HYGIENE}"
        ),
        schema=E2E_FIXER_SCHEMA,
        role="E2E Fixer",
        type_name="self",
        model="inherit",
    )
    log(
        f"E2E Fixer finished (checks_passed={fixer_res['checks_passed']}, "
        f"files={len(fixer_res['files_changed'])}): {fixer_res['summary']}"
    )

    e2e_res = await agent(
        build_e2e_prompt(is_retry=True, previous_failures=e2e_res["failures"]),
        schema=E2E_SCHEMA,
        role="E2E Verifier (Retry)",
        type_name="e2e-verifier",
        model="inherit",
    )
    log(
        f"E2E Verifier (Retry) result: passed={e2e_res['passed']}, "
        f"AC={e2e_res['ac_passed']}/{e2e_res['ac_total']}, "
        f"live={e2e_res['live_mode_status']}, engine={e2e_res['e2e_engine']}"
    )

p4_secs = time.monotonic() - p4_start
phase_timings.append(("4. Unified E2E Verification", p4_secs))
log(f"Phase 4 complete in {format_duration(p4_secs)}")

# ===========================================================================
# Phase 5: Pitch Deck & Visual Audit (Persistent Multi-Turn Deck Builder)
# ===========================================================================
phase("5. Pitch Deck & Visual Audit")
p5_start = time.monotonic()
log(f"Starting Phase 5 (Pitch Deck & Visual Audit) for '{app_name}'")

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
        f"Turn 1 - Build and capture the 9-slide 16:9 dark-theme HTML pitch deck for '{app_name}'.\n"
        f"Read {deck_skill_path}, docs/01_BRIEF.md, docs/02_CUJ.md, docs/03_SPEC.md, "
        "docs/04_SLICES.md, docs/05_WALKTHROUGH.md, and docs/evidence/.\n\n"
        "Tasks:\n"
        "1. Copy bundled deck-template.html to docs/deck/index.html and deck-engine.css / deck-engine.js "
        f"from {plugin_root / 'skills' / 'vibe-deck-html' / 'assets'} into docs/deck/assets/.\n"
        "2. Copy docs/05_WALKTHROUGH.html to docs/deck/walkthrough.html and rewrite docs/evidence/ or evidence/ "
        "relative paths inside docs/deck/walkthrough.html to ./assets/.\n"
        "3. Copy ONLY media files referenced by docs/deck/index.html or docs/deck/walkthrough.html from docs/evidence/ into docs/deck/assets/.\n"
        "4. Create docs/index.html redirecting via meta-refresh to ./deck/.\n"
        "5. Populate all 9 slides (#slide-1..#slide-9) and concise speaker notes with zero em-dashes, zero external CDNs, "
        "inline data-URI SVG favicon preserved, and purely relative asset paths (assets/01_landing.png, assets/demo.mp4, ./walkthrough.html). "
        "STRICTLY FORBID any href=\"../...\" or src=\"../...\" links anywhere inside docs/deck/index.html. "
        "When git remote origin is unset, #slide-9's 3rd card MUST link internally (#slide-4, #slide-7, or ./walkthrough.html), "
        "NEVER ../index.md or ../03_SPEC.md.\n"
        f"6. Run the fast CDP capture as a single prefix-safe command (it exits non-zero if any ../ href/src link, console error, broken image, or overlay defect exists):\n"
        f"   node {capture_deck_script} docs/deck/index.html /tmp/vibe-deck-audit\n"
        "7. Return capture_ok, console_errors, all 9 screenshot paths (/tmp/vibe-deck-audit/slide-1.png..slide-9.png), and a concise summary."
    ),
    schema=DECK_BUILD_SCHEMA,
)
log(
    f"Deck Builder Turn 1 complete: capture_ok={deck_res['capture_ok']}, "
    f"console_errors={deck_res['console_errors']}, screenshots={len(deck_res['screenshots'])}"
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
        "Check all 6 rubric dimensions (overflow/clipping, overlaps, broken media/placeholders, dark-surface contrast, "
        "typography >= 14px & density, alignment/hierarchy). Strictly read-only.\n"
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
log(
    f"Deck Auditor Turn 1: all_pass={audit_res['all_pass']}, "
    f"passed_slides={audit_res['passed_slides']}/9, defects={len(audit_res['defects'])}"
)

if not audit_res["all_pass"]:
    log("Deck Auditor found defects; invoking Deck Builder fix turn:")
    for defect in audit_res["defects"]:
        log(f"  - {defect}")

    deck_fix_res = await deck_builder(
        (
            "Fix these deck-auditor defects in docs/deck/index.html (zero em-dashes, zero ../ href/src links, preserve offline relative paths) "
            f"and re-run capture_deck.mjs via single prefix-safe command:\n"
            f"node {capture_deck_script} docs/deck/index.html /tmp/vibe-deck-audit\n\n"
            f"Defects to fix:\n{json.dumps(audit_res['defects'], indent=2)}"
        ),
        schema=DECK_BUILD_SCHEMA,
    )
    log(
        f"Deck Builder Fix Turn complete: capture_ok={deck_fix_res['capture_ok']}, "
        f"console_errors={deck_fix_res['console_errors']}"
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
    log(
        f"Deck Auditor (Re-Audit): all_pass={audit_res['all_pass']}, "
        f"passed_slides={audit_res['passed_slides']}/9, defects={len(audit_res['defects'])}"
    )

if audit_first_pass:
    deck_auditor_pass = "first_pass"
    audit_verdict = f"PASS (`first_pass`, {audit_res['passed_slides']}/9)"
elif audit_res["all_pass"]:
    deck_auditor_pass = "after_retry"
    audit_verdict = f"PASS (`after_retry`, {audit_res['passed_slides']}/9)"
else:
    deck_auditor_pass = "failed_after_retry"
    audit_verdict = f"NEEDS_FIX (`after_retry`, {audit_res['passed_slides']}/9, {len(audit_res['defects'])} remaining)"

deck_final = await deck_builder(
    (
        "Final turn - Cleanup, OKF validation, and clean git commit:\n"
        "1. Remove temporary audit screenshots as a single command: rm -rf /tmp/vibe-deck-audit\n"
        "2. Maintain OKF catalogs docs/deck/index.md and docs/deck/assets/index.md listing all deck files and copied media "
        "with relative links and zero em-dashes; update docs/index.md and append a pitch deck release entry to docs/log.md.\n"
        f"3. Validate OKF as a single prefix-safe command: python3 {validate_okf_script} docs\n"
        "   Resolve any OKF errors until it exits 0.\n"
        "4. Check git status -sb. Stage docs/deck/, docs/index.html, docs/index.md, docs/log.md (and any remaining verified docs/ or E2E artifacts "
        "if dirty, NEVER backend/.env) and commit cleanly:\n"
        "   git commit -m \"docs: add audited 9-slide HTML pitch deck and OKF bundle\"\n"
        "5. Confirm git status -sb is clean with zero untracked temporary files and return via the finish tool."
    ),
    schema=DECK_FINAL_SCHEMA,
)
del deck_builder

p5_secs = time.monotonic() - p5_start
phase_timings.append(("5. Pitch Deck & Visual Audit", p5_secs))
log(
    f"Phase 5 complete in {format_duration(p5_secs)} "
    f"(okf={deck_final['okf_valid']}, git_clean={deck_final['git_clean']}, commit={deck_final['commit']})"
)

# ===========================================================================
# Phase 6: Sprint Summary & Benchmark Table
# ===========================================================================
phase("6. Sprint Summary")
total_secs = time.monotonic() - sprint_start

e2e_verdict = (
    f"PASS ({e2e_res['ac_passed']}/{e2e_res['ac_total']}, {'after 1 self-heal retry' if e2e_retried else 'first pass'})"
    if e2e_res["passed"]
    else f"FAIL ({e2e_res['ac_passed']}/{e2e_res['ac_total']}, {len(e2e_res['failures'])} issue(s))"
)

deck_preview_abs = str(Path(workspace_dir) / "docs" / "deck" / "index.html")
walkthrough_preview_abs = str(Path(workspace_dir) / "docs" / "05_WALKTHROUGH.html")

timing_rows = "\n".join(
    f"| {name} | {secs:.1f}s ({format_duration(secs)}) |"
    for name, secs in phase_timings
)

phase_elapsed_log = ", ".join(f"{name}={secs:.1f}s" for name, secs in phase_timings)
log(
    f"Sprint benchmark metrics: deck_auditor={deck_auditor_pass} ({audit_res['passed_slides']}/9), "
    f"total={total_secs:.1f}s ({format_duration(total_secs)}), "
    f"phases=[{phase_elapsed_log}]"
)

summary_md = (
    f"## Vibe Sprint Summary: {app_name}\n\n"
    "### Phase Timing Benchmark\n"
    "| Phase | Wall-Clock Time |\n"
    "| :--- | :--- |\n"
    f"{timing_rows}\n"
    f"| **Total Sprint Runtime** | **{total_secs:.1f}s ({format_duration(total_secs)})** |\n\n"
    "### Quality & Verification Scorecard\n"
    "| Check | Result |\n"
    "| :--- | :--- |\n"
    f"| **E2E Engine** | `{e2e_res['e2e_engine']}` |\n"
    f"| **Acceptance Criteria (AC1..AC9)** | {e2e_verdict} |\n"
    f"| **Live Mode (AC8)** | {e2e_res['live_mode_status']} |\n"
    f"| **Deck Visual Audit (9 Slides)** | {audit_verdict} |\n"
    f"| **OKF Bundle Validation** | {'PASS' if deck_final['okf_valid'] else 'NEEDS_REVIEW'} |\n"
    f"| **Git Tree Clean** | {'Yes' if deck_final['git_clean'] else 'Check git status'} |\n\n"
    "### Local Preview & Publishing\n"
    f"- **Pitch Deck (Offline-Ready)**: `docs/deck/index.html` (`file://{deck_preview_abs}`)\n"
    f"- **E2E Walkthrough Report**: `docs/05_WALKTHROUGH.html` (`file://{walkthrough_preview_abs}`)\n"
    "- **Publish to GitHub Pages (`main:/docs`)**: run `git push origin main` and enable Pages on branch `main`, folder `/docs`.\n"
)

log(summary_md)
print(summary_md)
