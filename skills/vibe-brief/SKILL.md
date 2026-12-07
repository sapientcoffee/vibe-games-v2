---
name: vibe-brief
description: >-
  Runs Research-First discovery on top real-world issues for a mystery competition
  use case, renders an inline Generative UI Issue + Alberta Theme Archetype
  Explorer, grounds 5 scoping decisions in real research, locks docs/03B_DESIGN.md
  (plus optional Stitch mockup), and dynamically calculates the optimal vertical
  slice plan (N=2..5) with Test-While-Building live previews and /swarm Overview
  prompts for 2-hour competitions (default) or 30-min express sprints.
---

# Vibe Brief (Research-First Discovery, Alberta Civic Design & Adaptive Slice Planner)

Use this skill to turn a mystery competition prompt into an evidence-backed problem brief, issue-mapped Critical User Journeys (`CUJ-1..CUJ-N`), a conditional architecture spec (`adk_agent` with **Gemini 4 Neon**, `gemini_direct`, or `fullstack_web`), an **anti-slop Alberta Civic visual contract (`docs/03B_DESIGN.md`)**, and an **optimally sized vertical slice plan (`N = 2 to 5` slices)** engineered for **Test-While-Building**.

This skill supports three modes:
- **`stage65` (Default for 65-minute live stage sprints where slides do not score)**: 2-minute public-data citation lookup + 2 scoping clicks -> lean `docs/SPEC.md` (`<= 80` lines) + `docs/DESIGN.md` (`<= 60` lines) -> **Next.js App Router + `@google/genai` + `zod` + `framer-motion`** (`localhost:3000`) -> 2 vertical slices (Slice 1 Hero L3/L4 live before mid-sprint check-in; Slice 2 L4/L5 Agent-to-Agent futurism + companion personas + real constraints + 3-Tab Receipts/Path-to-Real) -> T-15m projector polish -> T-10m demo path lock & `docs/DEMO_SCRIPT.md` (skips OKF catalogs & 9-slide deck during the live clock).
- **`2h` (Full 2-hour hackathon with deck & OKF)**: Research-First Top Issues fan-out -> inline Generative UI Explorer -> 5 research-grounded `ask_question` prompts -> `docs/03_SPEC.md` + `docs/03B_DESIGN.md` (+ optional Google Stitch) -> adaptive `N=3..5` slices -> `ui-auditor` Polish -> full Playwright E2E + `demo.mp4` -> 9-slide pitch deck.
- **`sprint` (30-min express sprint)**: Research-First -> 5 `ask_question` prompts -> 2 vertical slices + unified E2E + deck (~20 to 25m total).

## Time-Box Budget Table

| Competition Stage | Native AGY Primitive + Skill | 65-Min Live Stage (`stage65`, default) | 2-Hour Full (`2h`) | 30-Min Express (`sprint`) |
| :--- | :--- | :--- | :--- | :--- |
| **0. Frame & Public Citations** | `probe_gemini_env.mjs` + targeted `search_web` + `generative_ui` | 2 to 3m (2 clicks) | 5 to 8m (5 clicks) | 2m |
| **1. Lean Contract & Design** | `agent-architect` (`SPEC.md` + `DESIGN.md` or OKF `01..04`) | 3m (lean, no OKF) | 8 to 10m (OKF + Stitch) | 2 to 3m |
| **2. Slice 1 + Live Preview** | Parallel build -> `live_preview.py start` (`:3000` or `:5173`) | 16m (**Live before check-in!**) | 18 to 22m | 5 to 6m |
| **3. Slice 2..N + Polish** | Parallel build (L4/L5 futurism + constraints + Receipts) + `ui-auditor` | 22m + 8m polish | 42 to 48m + 3m polish | 7 to 8m |
| **HARD FEATURE FREEZE** | **Cutline (`schedule` reminder)** | **At 50m (T-15m)** | **At 75-80m (T-40m)** | **After Slice 2** |
| **4. Verify & Demo Lock** | Stage smoke + `docs/DEMO_SCRIPT.md` (or `/vibe-e2e` in `2h`) | 8m (T-10m demo lock + 5m buffer) | 12 to 16m (full E2E) | Unified in Slice 2 |
| **5. Pitch Deck** | `/vibe-deck-html` | **Skipped (post-show optional)** | 12 to 16m | 4 to 5m |

## Step 0: AGY 2.0 Kickoff, Sidecar Pill & Optional Clock Reminders

Before starting research:
1. Call `update_steps` and `update_focus` so the AGY UI tracks progress live.
2. Emit the one-click Vibe Games sidecar pill (when `vibe-games-v2` is enabled):
   `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`
3. In `2h` mode (when the `schedule` tool is available and the competition clock is starting), offer to set two lightweight one-shot time-box reminders via `schedule`:
   - `DurationSeconds: 4500` (75m / T-45m): `"Competition T-45m checkpoint: finish active slice, run Pre-Freeze ui-auditor Distill & Polish, and prepare for /vibe-e2e."`
   - `DurationSeconds: 6000` (100m / T-20m): `"Competition T-20m checkpoint: start /vibe-deck-html and verify GitHub Pages + live demo backup."`

## Step 1: Research Top Real-World Issues FIRST (Before Locking Scope!)

If the user has not supplied the competition prompt yet, ask for it in one sentence. As soon as you have the prompt:

Spawn **3 parallel `cuj-researcher` subagents** (`model: inherit`) in the same turn using `search_web` to uncover real-world domain pain points BEFORE asking scoping questions:
- **Track 1 (`Top Real-World Issues & Pain Points`)**: Search for the Top 5 empirically documented issues, operational bottlenecks, quantified friction metrics, and real user pain points in this exact use case.
- **Track 2 (`Architecture Fit & Failure Modes`)**: Evaluate whether the top issues genuinely need `adk_agent` (Python ADK + `gemini-4-neon`), `gemini_direct` (targeted Gemini 4 / Decisions / `gemini-3.8-live` voice), or `fullstack_web` (pure web app without forced AI bloat), plus grounding sources, HITL risks, and failure modes.
- **Track 3 (`Outcome-First UX Archetype, Alberta Theme & CUJs`)**: Recommend the best non-chatbot **Outcome-First UX Archetype** (`triage_decision_desk`, `guided_intake_packet`, `document_policy_audit`, `operations_command_board`, `scenario_impact_simulator`), the best **Alberta Civic Theme Pack** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), 3 to 4 high-impact CUJ candidates directly solving Issues #1..#3, realistic fixed-seed fixture records, and 3 one-tap demo scenarios for judges.

### Render Inline Generative UI Issue & Alberta Theme Explorer (`<agent-embed>`)
Immediately after the 3 `cuj-researcher` tracks return, write a compact (`<= 440px` tall) interactive HTML artifact `<Artifact Directory Path>/issue_explorer.html` using the `generative_ui` flush inline Tailwind layout (`<script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>`, `<body class="bg-transparent text-[var(--foreground)] antialiased p-0 m-0">`, semantic `--card`, `--foreground`, `--muted-foreground`, `--primary`, `--card-border` variables with no `:root` color fallbacks and no outer card box, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "Researched Top Domain Issues & Alberta Civic UX Explorer"}`) showing:
- Ranked Top 3 to 5 Researched Issues with severity pills and evidence metrics
- Recommended Architecture Track badge (`adk_agent` with Gemini 4 Neon, `gemini_direct`, or `fullstack_web`)
- **Live Alberta Civic Visual Direction Swatches**: 3 compact clickable mini-cards previewing the recommended **Outcome-First UX Archetype** and **Alberta Civic Theme Packs** (`Alberta Civic #0070c4/#0081a2`, `Alberta Editorial #fafaf7/#005b73`, `Alberta Operations #f7f9fb/#0070c4`, `Alberta Human Services #faf8f4/#006b3c`) so the competitor sees the real aesthetic before locking Question 2!
Embed it inline in your chat turn with `<agent-embed src="file://<exact Path passed to write_file>"></agent-embed>` (copy the exact absolute `Path` string from `write_file` verbatim so the conversation UUID is never mistyped), and **in that same turn** immediately call `ask_question` for Question 1 so the chat never stalls between the explorer and scoping.

## Step 2: 5 Research-Grounded Scoping Questions (One at a Time via `ask_question`)

Prompt **each of the 5 scoping decisions one at a time** using the native `ask_question` tool (`questions` array of length 1 per call), grounding every option in the Step 1 researched issues. Put the recommended option first prefixed with `(Recommended)`:

1. **Top Researched Issues & Persona (`persona`)**: Which researched issues (#1..#3) and target persona should anchor the CUJs?
2. **Outcome-First UX Archetype & Alberta Theme Pack (`ux_design`)**: Select the primary non-chatbot workspace archetype (`Triage & Decision Desk`, `Guided Intake -> Live Packet`, `Document / Policy Audit Studio`, `Operations Command Board`, or `Scenario & Impact Simulator`), the **Alberta Civic Theme Pack** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, or `alberta-human-services`), and optionally whether to generate a parallel **Google Stitch** desktop reference screen in Phase 1 (when Stitch MCP is active).
3. **Architecture Track & Grounding (`topology` + `grounding`)**: Lock `adk_agent` (`MODEL_ID=gemini-4-neon` + optional `FAST_MODEL_ID=gemini-4-hydrogen`), `gemini_direct`, or `fullstack_web`, paired with the primary grounding/data source (curated domain records, Alberta policy/bylaw docs, live Google Search/Maps grounding, or multimodal uploads).
4. **HITL / Trust Gate (`hitl_gate`)**: Which state-mutating or high-impact decision sits behind an explicit preview-and-confirm modal paired with inline citations and the collapsible Audit Inspector drawer?
5. **Execution Cadence & Anti-Scope (`execution_style` + `anti_scope`)**: Confirm deferred anti-scope plus whether to use **2-Hour Adaptive Mode (`2h`, dynamic `N=3..5` slices with Test-While-Building)** or **30-Min Express Sprint (`sprint`, 2 slices)**.

## Step 3: Architecture Contract, `docs/03B_DESIGN.md` & Dynamic Slice Plan

Invoke **`agent-architect`** (`model: inherit`) with the researched Top Issues, locked 5 decisions, and bundled `vibe-adk-agent/SKILL.md` (when `adk_agent`) + `vibe-ui-m3/SKILL.md`. Have it produce:
- A **`<= 120`-line contract-only `docs/03_SPEC.md`** (Mermaid diagram, endpoints including `GET /api/health` with `status/live_ready/provider/model_id`, JSON keys, 1-line tool/service signatures, trace keys with `human_label`, Gemini 4 Neon `.env.example` keys, explicit Vite CORS, `<= 10` core `data-testid`s including `audit-drawer-toggle` and `tool-trace-card`).
- A **`<= 80`-line `docs/03B_DESIGN.md`** locking the **Outcome-First UX Archetype**, **Alberta Civic Theme Pack**, `1280x720` Above-the-Fold wireframe, `@fontsource` typography pairing, GoA sentence-case copy standard, Collapsible Audit Drawer behavior, and Anti-Slop Blacklist.
- A **dynamically calculated vertical slice count `N` (`2 to 5` slices)** with explicit rationale tied to the CUJs and the competition clock!

### Optional Google Stitch MCP Visual Reference (2-Hour Mode Only)
If the user enabled Stitch reference generation in Question 2 and the `stitch` MCP tools (`create_project`, `upload_design_md`, `create_design_system_from_design_md`, `generate_screen_from_text`, `download_file`) are available:
1. Mirror `docs/03B_DESIGN.md` to root `DESIGN.md`.
2. Call `stitch:create_project` -> `stitch:upload_design_md` -> `stitch:create_design_system_from_design_md` -> `stitch:generate_screen_from_text` (`deviceType: "DESKTOP"`) for the single primary workspace screen (cap wait at 180s; never block or retry in a loop).
3. Download the reference PNG into gitignored `.stitch/reference/main-screen.png` so Slice 1 Frontend can inspect it via `read_file` as a visual north star. If Stitch is unavailable or times out, fall back immediately to `docs/03B_DESIGN.md` + the local Alberta Civic Theme Pack.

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
    - Builds bootable full-stack walking skeleton (`backend/` + `frontend/`), copies `skills/vibe-ui-m3/assets/themes/` to `frontend/src/styles/themes/`, installs the pre-warmed craft stack via `npm --prefix frontend install --prefer-offline` (`tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `@fontsource-variable/*`, optional `recharts`), embeds the inline SVG favicon, builds the **Outcome-First workspace** (Scenario #1 pre-loaded above the fold, slim `<= 58px` top bar, `ALPHA` civic prototype strip, Collapsible Audit Inspector drawer closed by default, live Verification Strip, `AC9` error banner), auto-seeds gitignored `backend/.env` with `MODEL_ID=gemini-4-neon`, passes pytest + `smoke_test_adk_agent.py`, and commits cleanly on `main`.
    - **Starts Persistent Live Preview Immediately**: Runs `python3 "${PLUGIN_ROOT}/scripts/live_preview.py" start` so the competitor opens `http://127.0.0.1:5173` right away, then optionally runs a quick 2-view `capture_ui_audit.py --mode quick` -> `ui-auditor` direction check appending any early visual fixes into `docs/FEEDBACK.md`!
    - **HARD STOP BOUNDARY**: Leaves Slice `2..N` features strictly for subsequent vertical slices.
  - **Slices `2..N` (Test-While-Building Vertical Waves - `/swarm` Prompts with `swarm_pane` + `workspace="share"`)**:
    - Each slice prompt loads `swarm_pane` (`plan.json` + `Screenshot:` timeline), calls `swarm(action="models")` first, spawns parallel `@agent-backend` (`backend/`) and `@frontend-ui` (`frontend/`) in `workspace="share"`, reads `docs/FEEDBACK.md` first (including Post-Slice-1 `ui-auditor` notes!), verifies cleanly on isolated ports, merges onto `main`, reloads `live_preview.py`, and prints the slice's **3-step Human Test Checklist + 5-Second Squint Check**.
    - After Slice `N` merges (right before `/vibe-e2e`), run the **Pre-Freeze Distill & Polish Gate**: `capture_ui_audit.py --mode full` -> `ui-auditor` -> 1 focused UI Distill & Polish pass!

## Step 5: Mirror to Conversation Artifacts, Validate OKF & Commit

1. Mirror `01_BRIEF.md`, `02_CUJ.md`, `03_SPEC.md`, `03B_DESIGN.md`, and `04_SLICES.md` to `<Artifact Directory Path>/` via `write_file` (`Overwrite: true`, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "..."}`).
2. Run `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` as a single prefix-safe command, fix any errors, commit `docs/` cleanly, and present the ready-to-run **Slice 1 `/goal` prompt** (plus a tip that the user can also run `/vibe-sprint` for hands-free `run_workflow` orchestration across all `N` dynamic slices!).
