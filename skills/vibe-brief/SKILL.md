---
name: vibe-brief
description: >-
  Runs Research-First discovery on top real-world issues for a competition use
  case, renders an inline Generative UI Issue + Alberta Theme Archetype
  Explorer, grounds scoping decisions in public data, and locks lean
  architecture and Alberta Civic visual design contracts without time-bucket
  mode switching.
---

# Vibe Brief (Research-First Discovery & Alberta Civic Design Contract)

Use this skill for standalone Research-First discovery, public-data citation lookup, and locking a clean Alberta Civic visual and architecture contract (`docs/SPEC.md` + `docs/DESIGN.md`, or full `docs/01_BRIEF.md..04_SLICES.md` if explicitly requested). For the unified automated build pipeline, use `/vibe-sprint`.

## Unified Flow (Time-Agnostic)

Manage your clock outside the workflow. Every run follows the same clean progression:
1. **Kickoff & Public Citations**: Emit `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`, run targeted `search_web` / `cuj-researcher` public-data lookups, and render an inline Generative UI explorer (`<agent-embed>`).
2. **Grounded Scoping**: Lock key user, UX archetype, Alberta Civic theme pack, real-constraint hook, and HITL consent decisions via `ask_question`.
3. **Contract Lock & 5-Way Plan Review**: Write crisp `docs/SPEC.md` + `docs/DESIGN.md` + typed `src/lib/schemas.ts` & `src/lib/fixtures.ts`, then stress-test them with 5 parallel `rubric-judge` specialists before coding starts.

## Step 0: AGY 2.0 Kickoff & Sidecar Pill

Before starting research:
1. Call `update_steps` and `update_focus` so the AGY UI tracks progress live.
2. Emit the one-click Vibe Games sidecar pill (when `vibe-games-v2` is enabled):
   `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`

## Step 1: Research Top Real-World Issues FIRST (Before Locking Scope!)

If the user has not supplied the competition prompt yet, ask for it in one sentence. As soon as you have the prompt:

Spawn **3 parallel `cuj-researcher` subagents** (`model: inherit`) in the same turn using `search_web` to uncover real-world domain pain points BEFORE asking scoping questions:
- **Track 1 (`Top Real-World Issues & Pain Points`)**: Search for the Top 5 empirically documented issues, operational bottlenecks, quantified friction metrics, and real user pain points in this exact use case.
- **Track 2 (`Architecture Fit & Failure Modes`)**: Evaluate whether the top issues genuinely need `adk_agent` (Python ADK + `gemini-4-neon`), `gemini_direct` (targeted Gemini 4 / Decisions / `gemini-3.8-live` voice), or `fullstack_web` (pure web app without forced AI bloat), plus grounding sources, HITL risks, and failure modes.
- **Track 3 (`Outcome-First UX Archetype, Alberta Theme & CUJs`)**: Recommend the best non-chatbot **UX Archetype** (`alberta_direct_workspace` *(Default: Simple Launch -> 40/60 Split Execution Board + Policy Audit + My Data & Conflicts)*, `proactive_life_event_hub`, `dual_agent_handshake`, `constraint_adaptive_concierge`, `triage_decision_desk`, `guided_intake_packet`, `document_policy_audit`, `operations_command_board`, or `scenario_impact_simulator`), the best **Alberta Theme Pack** (`alberta-direct` *(Default)*, `alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), 3 to 4 high-impact CUJ candidates directly solving Issues #1..#3, realistic fixed-seed fixture records, and 3 one-tap demo scenarios for judges.

### Render Inline Generative UI Issue & Alberta Theme Explorer (`<agent-embed>`)
Immediately after the 3 `cuj-researcher` tracks return, write a compact (`<= 440px` tall) interactive HTML artifact `<Artifact Directory Path>/issue_explorer.html` using the `generative_ui` flush inline Tailwind layout (`<script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>`, `<body class="bg-transparent text-[var(--foreground)] antialiased p-0 m-0">`, semantic `--card`, `--foreground`, `--muted-foreground`, `--primary`, `--card-border` variables with no `:root` color fallbacks and no outer card box, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "Researched Top Domain Issues & Alberta Civic UX Explorer"}`) showing:
- Ranked Top 3 to 5 Researched Issues with severity pills and evidence metrics
- Recommended Architecture Track badge (`polyglot_adk_mcp`, `adk_agent`, `gemini_direct`, or `fullstack_web`)
- **Live Alberta Civic Visual Direction Swatches**: Compact clickable mini-cards previewing the flagship **`Alberta Direct (Official GoA #005072/#006DCC/#006F4C/#F9CE2D)`** pack alongside `Alberta Civic #0070c4/#0081a2`, `Alberta Editorial #fafaf7/#005b73`, `Alberta Operations #f7f9fb/#0070c4`, and `Alberta Human Services #faf8f4/#006b3c` so the competitor sees the real aesthetic before locking Question 2!
Embed it inline in your chat turn with `<agent-embed src="file://<exact Path passed to write_file>"></agent-embed>` (copy the exact absolute `Path` string from `write_file` verbatim so the conversation UUID is never mistyped), and **in that same turn** immediately call `ask_question` for Question 1 so the chat never stalls between the explorer and scoping.

## Step 2: 5 Research-Grounded Scoping Questions (One at a Time via `ask_question`)

Prompt **each of the 5 scoping decisions one at a time** using the native `ask_question` tool (`questions` array of length 1 per call), grounding every option in the Step 1 researched issues. Put the recommended option first prefixed with `(Recommended)`:

1. **Top Researched Issues & Persona (`persona`)**: Which researched issues (#1..#3) and target persona should anchor the CUJs?
2. **Outcome-First UX Archetype & Alberta Theme Pack (`ux_design`)**: Select the primary workspace archetype (`Alberta Direct Simple Launch -> 40/60 Split` *(Recommended)*, `Proactive Life-Event Hub`, `Dual-Agent Handshake`, `Triage & Decision Desk`, `Guided Intake -> Live Packet`, `Document / Policy Audit Studio`, `Operations Command Board`, or `Scenario & Impact Simulator`), the **Alberta Theme Pack** (`alberta-direct` *(Recommended)*, `alberta-civic`, `alberta-editorial`, `alberta-operations`, or `alberta-human-services`), and optionally whether to generate a parallel **Google Stitch** desktop reference screen in Phase 1 (when Stitch MCP is active).
3. **Architecture Track & Grounding (`topology` + `grounding`)**: Lock `adk_agent` (`MODEL_ID=gemini-4-neon` + optional `FAST_MODEL_ID=gemini-4-hydrogen`), `gemini_direct`, or `fullstack_web`, paired with the primary grounding/data source (curated domain records, Alberta policy/bylaw docs, live Google Search/Maps grounding, or multimodal uploads).
4. **HITL / Trust Gate (`hitl_gate`)**: Which state-mutating or high-impact decision sits behind an explicit preview-and-confirm modal paired with inline citations and the collapsible Audit Inspector drawer?
5. **Delivery Scope & Anti-Scope (`execution_style` + `anti_scope`)**: Confirm deferred anti-scope and whether to hand off directly to `/vibe-sprint` (unified Next.js + `@google/genai` parallel build) or step through standalone vertical slices via `/goal` and `/swarm`.

## Step 3: Architecture Contract, `docs/03B_DESIGN.md` & Vertical Slice Plan

Invoke **`agent-architect`** (`model: inherit`) with the researched Top Issues, locked 5 decisions, and bundled `vibe-adk-agent/SKILL.md` (when `adk_agent`) + `vibe-ui-goa/SKILL.md`. Have it produce:
- A **`<= 120`-line contract-only `docs/03_SPEC.md`** (Mermaid diagram, endpoints including `GET /api/health` with `status/live_ready/provider/model_id`, JSON keys, 1-line tool/service signatures, trace keys with `human_label`, Gemini 4 Neon `.env.example` keys, explicit Vite CORS, `<= 10` core `data-testid`s including `audit-drawer-toggle` and `tool-trace-card`).
- A **`<= 80`-line `docs/03B_DESIGN.md`** locking the **Outcome-First UX Archetype**, **Alberta Civic Theme Pack**, `1280x720` Above-the-Fold wireframe, `@fontsource` typography pairing, GoA sentence-case copy standard, Collapsible Audit Drawer behavior, and Anti-Slop Blacklist.
- A **dynamically calculated vertical slice count `N` (`2 to 5` slices)** with explicit rationale tied to the CUJs.

### Optional Google Stitch MCP Visual Reference
If the user enabled Stitch reference generation in Question 2 and the `stitch` MCP tools (`create_project`, `upload_design_md`, `create_design_system_from_design_md`, `generate_screen_from_text`, `download_file`) are available:
1. Seed root `DESIGN.md` from the bundled Google-standard official GoA design system (`skills/vibe-ui-goa/assets/DESIGN.md`), appending the project-specific wireframe summary from `docs/03B_DESIGN.md`.
2. Call `stitch:create_project` -> `stitch:upload_design_md` -> `stitch:create_design_system_from_design_md` -> `stitch:generate_screen_from_text` (`deviceType: "DESKTOP"`) for the single primary workspace screen (cap wait at 180s; never block or retry in a loop).
3. Download the reference PNG into gitignored `.stitch/reference/main-screen.png` so Slice 1 Frontend can inspect it via `read_file` as a visual north star. If Stitch is unavailable or times out, fall back immediately to `docs/03B_DESIGN.md` + `skills/vibe-ui-goa/assets/DESIGN.md` + the local Alberta Direct Theme Pack.

## Step 4: Author OKF Bundle (`docs/01_BRIEF.md`..`04_SLICES.md` + `03B_DESIGN.md` + `docs/FEEDBACK.md`)

Write all OKF documents cleanly (YAML frontmatter on line 1, filename-matched `id`, relative links without leading slashes, zero em-dashes):
- `docs/index.md` (`type: bundle`, `version: 1.0.0`, listing `01_BRIEF.md`, `02_CUJ.md`, `03_SPEC.md`, `03B_DESIGN.md`, `04_SLICES.md`, `FEEDBACK.md`, and `log.md`) and `docs/log.md`.
- `docs/01_BRIEF.md` (`id: 01_BRIEF`, `type: brief`): Researched Top Issues table with citations, target persona, before/after metrics, 3 seeded UI scenario presets, chosen `architecture_track`, chosen **UX Archetype & Alberta Theme Pack**, HITL gate, and anti-scope.
- `docs/02_CUJ.md` (`id: 02_CUJ`, `type: cuj`, `inputs: [01_BRIEF.md]`): Issue-mapped `CUJ-1..CUJ-N`, numbered `AC1..ACN` (covering Fixture Mode, `AC8` Live Mode verifying `tool-trace-card` inside the Audit Inspector drawer when AI-powered, and `AC9` graceful error state), deterministic fixture seeds, and a11y completion gates.
- `docs/03_SPEC.md` (`id: 03_SPEC`, `type: spec`, `inputs: [01_BRIEF.md, 02_CUJ.md]`): Strictly `<= 120` lines, contract-only.
- `docs/03B_DESIGN.md` (`id: 03B_DESIGN`, `type: design`, `inputs: [01_BRIEF.md, 02_CUJ.md]`): Strictly `<= 80` lines, Alberta Civic theme pack, `1280x720` wireframe, typography, and Anti-Slop Blacklist.
- `docs/FEEDBACK.md` (`id: FEEDBACK`, `type: feedback`): Lightweight scratchpad where the competitor (or Post-Slice-1 `ui-auditor` / `/btw`) logs live testing bugs and UX/aesthetic tweaks while Slices `2..N` build in parallel worktrees.
- `docs/04_SLICES.md` (`id: 04_SLICES`, `type: slices`, `inputs: [01_BRIEF.md, 02_CUJ.md, 03_SPEC.md, 03B_DESIGN.md]`): Dynamic **`N` vertical slices (`2..5`)** with copy-pasteable prompts AND per-slice **Human Test Checklists** (each including a **5-Second Squint & Stranger Test**):
  - **Slice 1 (Walking Skeleton + Immediate Human Testbed - `/goal` Prompt)**:
    - Builds bootable full-stack walking skeleton (`backend/` + `frontend/`), copies `skills/vibe-ui-goa/assets/themes/` to `frontend/src/styles/themes/` and `skills/vibe-ui-goa/assets/goa-brand/` to `frontend/public/goa-brand/`, installs the pre-warmed craft stack via `npm --prefix frontend install --prefer-offline` (`tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `@fontsource-variable/*`, optional `recharts`), embeds the inline SVG favicon, builds the **Outcome-First workspace** (Scenario #1 pre-loaded above the fold, slim `<= 58px` top bar, `ALPHA` civic prototype strip, Collapsible Audit Inspector drawer closed by default, live Verification Strip, `AC9` error banner), auto-seeds gitignored `backend/.env` with `MODEL_ID=gemini-4-neon`, passes pytest + `smoke_test_adk_agent.py`, and commits cleanly on `main`.
    - **Starts Persistent Live Preview Immediately**: Runs `python3 "${PLUGIN_ROOT}/scripts/live_preview.py" start` so the competitor opens `http://127.0.0.1:5173` right away, then optionally runs a quick 2-view `capture_ui_audit.py --mode quick` -> `ui-auditor` direction check appending any early visual fixes into `docs/FEEDBACK.md`!
    - **HARD STOP BOUNDARY**: Leaves Slice `2..N` features strictly for subsequent vertical slices.
  - **Slices `2..N` (Test-While-Building Vertical Waves - `/swarm` Prompts with `swarm_pane` + `workspace="share"`)**:
    - Each slice prompt loads `swarm_pane` (`plan.json` + `Screenshot:` timeline), calls `swarm(action="models")` first, spawns parallel `@agent-backend` (`backend/`) and `@frontend-ui` (`frontend/`) in `workspace="share"`, reads `docs/FEEDBACK.md` first (including Post-Slice-1 `ui-auditor` notes!), verifies cleanly on isolated ports, merges onto `main`, reloads `live_preview.py`, and prints the slice's **3-step Human Test Checklist + 5-Second Squint Check**.
    - After Slice `N` merges (right before `/vibe-e2e`), run the **Pre-Freeze Distill & Polish Gate**: `capture_ui_audit.py --mode full` -> `ui-auditor` -> 1 focused UI Distill & Polish pass!

## Step 5: Mirror to Conversation Artifacts, Validate OKF & Commit

1. Mirror `01_BRIEF.md`, `02_CUJ.md`, `03_SPEC.md`, `03B_DESIGN.md`, and `04_SLICES.md` to `<Artifact Directory Path>/` via `write_file` (`Overwrite: true`, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "..."}`).
2. Run `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` as a single prefix-safe command, fix any errors, commit `docs/` cleanly, and present the ready-to-run **Slice 1 `/goal` prompt** (plus a tip that the user can also run `/vibe-sprint` for hands-free `run_workflow` orchestration across all `N` dynamic slices!).
