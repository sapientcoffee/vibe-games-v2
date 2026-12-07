---
name: vibe-sprint
description: >-
  Runs an adaptive Vibe Games competition pipeline via Antigravity's native
  run_workflow tool: flagship 65-minute live stage mode (stage65: pre-warmed
  Next.js + Tailwind v4 + @google/genai + zod + framer-motion, <=90s Contract
  Lock with schemas.ts & fixtures.ts, decoupled parallel Mock-First UI live in
  ~3-4m + Live Gemini Agent hot-enabling the Live toggle, 2s Tailwind v4 CSS &
  fast DOM checks, targeted FEEDBACK.md polish, T-10m demo lock + 6-min
  DEMO_SCRIPT.md, skips non-scoring slides), plus 2-hour full hackathon mode
  (2h: dynamic N=2..5 slices, Python ADK / Vite, OKF, E2E video, audited
  9-slide deck) and 30-min express sprint mode.
---

# Vibe Sprint (65-Min Live Stage & Adaptive Competition Autopilot)

Use this skill to drive a live competition sprint inside **one primary Antigravity chat** with zero wasted cycles:
- **`stage65` (Default for 65-minute live stage sprints where slides do not score):** Hardlink pre-warmed `stage65` Next.js cache + live Gemini/Vertex probe -> fast public-data citation lookup -> combined 2-question `ask_question` alongside inline `stage_blueprint.html` -> **Phase 1 Contract Lock (`<= 90s`)** (`docs/SPEC.md`, `docs/DESIGN.md`, `postcss.config.mjs` with `@tailwindcss/postcss`, `src/lib/schemas.ts`, `src/lib/fixtures.ts`) -> **Phase 2 True Parallel Split** (**Track A** builds the complete Mock-First L3->L4->L5 UI live on `http://127.0.0.1:3000` in ~3-4m with 2s Tailwind v4 CSS check + fast headless DOM sanity check || **Track B** concurrently builds `src/lib/agent.ts`, SSE `/api/agent`, and `/api/health` + live smoke test, hot-enabling the `Live` toggle with zero UI rewrite) -> **Targeted Polish & Course-Correction** folding `docs/FEEDBACK.md` + `ui-auditor` -> **T-10m Demo Path Hardening & `docs/DEMO_SCRIPT.md` 6-Minute Cue Card** (skips non-scoring slides; `/vibe-deck-html` remains available post-show).
- **`2h` (2-Hour Full Hackathon Mode):** Full Research-First Top Issues -> 5 `ask_question` prompts -> `docs/01..04` + `03B_DESIGN.md` (+ optional Stitch) -> `N=2..5` vertical slices (Python ADK / Gemini / Vite) -> `ui-auditor` Polish -> Full Playwright E2E + `demo.mp4` -> Audited 9-Slide Pitch Deck.
- **`sprint` (30-Min Express Mode):** 2 vertical slices with unified E2E and pitch deck (~20-25m).

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`), keep API keys/secrets off the projected screen, and use zero em-dashes in generated output.

## Graceful Fallback Check

Check whether `run_workflow` is available in your active tool list:
- If `run_workflow` is **unavailable**, notify the user in one concise line and follow `/vibe-brief` (or `STAGE_PLAYBOOK.md` for manual `stage65` execution).
- If `run_workflow` **is available**, proceed directly to Phase 0.

## Mode Selection & Phase 0 Kickoff

Determine the active mode from the user's request:
- Default to **`stage65`** unless the user explicitly asks for `2h` / `full` / `deck` or `sprint` / `30m`.

### Fast Path: `stage65` Phase 0 (Target: <= 2 Minutes!)

1. **Confirm Git Repo, Hardlink Pre-Warmed `stage65` Cache + Probe Gemini Model & Emit Stage Pill**:
   - Run `git status -sb` as a single command (initialize `git init -b main` if needed).
   - Resolve `<plugin_dir>` (`../..` from this skill file, `${PLUGIN_ROOT}`, or `~/.gemini/config/plugins/vibe-games-v2`).
   - Run ONE single prefix-safe command to hardlink the pre-warmed `stage65` Next.js `node_modules` cache (`~/.cache/vibe-games-v2/stage65-kit`: Next.js, React, Tailwind v4 + `@tailwindcss/postcss`, `@google/genai`, `zod`, `framer-motion`, `lucide-react`) **before** probing live Vertex/Gemini credentials into `.env.local` (3 seconds, zero secret printing):
     `node <plugin_dir>/scripts/probe_gemini_env.mjs --seed-stage65 --write-env .env.local`
     *(Hardlinking `stage65-kit` first ensures `@google/genai` is immediately resolvable so Phase 0 confirms live Vertex/Gemini model readiness right away instead of falling back to `fixture_only`.)*
   - Emit `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` immediately for the live 65:00 countdown and Ambition Ladder banner, and initialize `update_steps` + `update_focus`.
   - Arm 3 lightweight `schedule` reminders if available:
     - **T-35m (`DurationSeconds: 1800`)**: Mid-sprint check-in checkpoint (full UI + hot-enabled Live Agent verified on `http://127.0.0.1:3000`!).
     - **T-15m (`DurationSeconds: 3000`)**: Feature freeze -> Targeted Polish, Visual Audit & Demo Path Verification.
     - **T-10m (`DurationSeconds: 3300`)**: Mandatory last-10-minute Demo Path Lock, `Reset Demo` (`Alt+R`) check, and `docs/DEMO_SCRIPT.md` review.
2. **Targeted Public-Data Citation Pass (~20-30s, Strictly Fair Play)**:
   - Run 1 focused `search_web` lookup (or 1 single `cuj-researcher` call) strictly on public government program names, eligibility rules, and real public URLs (e.g., `alberta.ca`, `canada.ca`, municipal sites) for the winning group's personas so every citation on screen is authentic public data.
3. **Inline Projector-Readable Ambition Ladder Blueprint (`<agent-embed>`) + Single Combined 2-Question `ask_question` Call**:
   - Write a crisp (`<= 380px` tall) inline HTML card at `<Artifact Directory Path>/stage_blueprint.html` (flush `generative_ui` layout) summarizing the winning group's personas, real-world constraints, proposed **L3 -> L4 -> L5 climb**, and **"Remove the Walls"** angle, and embed it with `<agent-embed src="file://<exact Path>"></agent-embed>`.
   - In the **same turn**, invoke **ONE single `ask_question` call containing both scoping questions (`questions` array of length 2)** rendered right alongside `stage_blueprint.html`:
     1. **Hero Persona & L3->L4->L5 Arc**: Pick the lead persona and primary "Remove the Walls" UX archetype (`proactive_life_event_hub`, `dual_agent_handshake`, or `constraint_adaptive_concierge`) + Alberta Civic theme pack (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`).
     2. **Signature Futurism / Real-Constraint Wow Hook**: Confirm the standout live demo moment (e.g., Level 5 Citizen-Agent <-> Government-Agent Protocol Handshake with scoped consent + receipt, 12% Battery/Low-Signal <3m Mode, Voice/Empathy Path, or Split-View In-Language Grounded Citations) and confirm the decoupled `nextjs_genai` Mock-First UI + Live Agent hot-enable stack.
4. **Immediately invoke `run_workflow`** with zero extra confirmation turns (pass `"interactive_checkpoint": true` only if the user explicitly asks to pause after Phase 2 before Polish & Demo Hardening):

```json
{
  "ScriptPath": "<plugin_dir>/scripts/vibe_sprint_workflow.py",
  "Description": "Vibe Games 65m Stage: <App Name>",
  "Args": {
    "app_name": "<App Name>",
    "app_idea": "<Winning group, personas, and real constraints>",
    "mode": "stage65",
    "architecture_track": "nextjs_genai",
    "execution_style": "autopilot",
    "theme_pack": "alberta-civic",
    "ux_archetype": "dual_agent_handshake",
    "ambition_target": "L4-L5",
    "stage_group": "<Short Group Name>",
    "skip_deck": true,
    "decisions": {
      "hero_arc": "<locked decision 1>",
      "wow_hook": "<locked decision 2>"
    },
    "research_bundle": "<concise public-data citations & program boundaries>",
    "plugin_dir": "<absolute path to plugin_dir>"
  }
}
```

### Standard Path: `2h` / `sprint` Phase 0 (Full Research-First + 5 Scoping Questions)

Complete these steps before launching `run_workflow`:

1. **Confirm Git Repository & Resolve `<plugin_dir>`**:
   - Run `git status -sb` as a single command (initialize `git init -b main` if needed).
   - Resolve absolute `<plugin_dir>` containing `scripts/vibe_sprint_workflow.py` (`../..` from this skill file, `${PLUGIN_ROOT}`, or `~/.gemini/config/plugins/vibe-games-v2`).
   - Initialize live progress tracking with `update_steps` and `update_focus`.
2. **Surface Vibe Games Sidecar Pill & Optional 2h Clock Timers**:
   - Emit the native one-click UI sidecar pill right in chat so spectators and judges can open the animated workshop immediately:
     `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`
   - If the user did not supply the mystery competition use case yet, ask for it first in one sentence.
   - Display a concise 2-line pre-flight reminder:
     - Active chat model at **Medium** effort keeps multi-slice builds fast; all 5 subagents (`cuj-researcher`, `agent-architect`, `ui-auditor`, `e2e-verifier`, `deck-auditor`) inherit automatically.
     - Slice 1 pre-seeds offline craft dependencies and boots the snapshot-isolated live preview (`vite preview`) at `http://127.0.0.1:5173`, while Slices `2..N` build in parallel disjoint `backend/` + `frontend/` tracks, fold in `docs/FEEDBACK.md` notes, and pass a multimodal `ui-auditor` Distill & Polish Gate before E2E.
3. **Research-First Fan-Out (Top Real-World Issues BEFORE Scoping!)**:
   - Immediately spawn **3 parallel `cuj-researcher` subagents** (`model: inherit`) using `search_web` on the mystery prompt:
     1. **Domain & Top Real-World Issues**: Rank Top 5 real-world pain points, quantified metrics, and user quotes with sources, plus 3 one-tap demo scenarios.
     2. **Architecture Fit & Failure Modes**: Assess honestly whether `adk_agent` (Python ADK + `gemini-4-neon`), `gemini_direct` (targeted Gemini 4 / `gemini-decision-1` / `gemini-3.8-live`), or `fullstack_web` (pure web app, no forced agent) best solves those top issues, plus realistic failure modes and HITL risks.
     3. **Outcome-First UX Archetype, Alberta Theme & Issue-Mapped CUJs**: Recommend the strongest non-chatbot **Outcome-First UX Archetype** (`triage_decision_desk`, `guided_intake_packet`, `document_policy_audit`, `operations_command_board`, `scenario_impact_simulator`), the best **Alberta Civic Theme Pack** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), Issues #1..#3 mapped to `CUJ-1..CUJ-N` & `AC1..ACN` (including `AC8` Live Mode verifying `tool-trace-card` in the Audit Drawer and `AC9` error recovery), and deterministic fixture seeds.
   - Save their merged findings into a concise `research_bundle` string (reused directly by `run_workflow`).
4. **Render Inline Generative UI Issue & Alberta Theme Explorer (`<agent-embed>`)**:
   - Write a compact (`<= 440px` tall) interactive HTML widget at `<Artifact Directory Path>/issue_explorer.html` using the `generative_ui` flush inline layout (`https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js`, `<body class="bg-transparent text-[var(--foreground)] antialiased p-0 m-0">`, semantic tokens `--card`, `--foreground`, `--muted-foreground`, `--primary`, `--card-border` with no `:root` color fallbacks and no outer card box, `UserFacing: true`, `RequestFeedback: false`) presenting:
     - Ranked Top Researched Issues + recommended Architecture Track badge
     - Live interactive mini-swatches of the **Alberta Civic Theme Packs** (`#0070c4` / `#0081a2` / `#333333`) and recommended **Outcome-First UX Archetype** wireframe preview
   - Embed it inline in chat with `<agent-embed src="file://<exact Path passed to write_file>"></agent-embed>` (copy the exact absolute `Path` string from `write_file` verbatim so the conversation UUID is never mistyped, producing `file:///home/.../issue_explorer.html`).
   - **Same-turn handoff (never stall):** In the **same turn** that you emit the `<agent-embed>` tag, immediately invoke `ask_question` for Question 1 below so the user sees the Issue Explorer and Question 1 together without an empty pause turn.
5. **5 Research-Grounded `ask_question` Prompts (One Question per Call)**:
   - Prompt **each of the 5 decisions one at a time** via `ask_question` (`questions` array of length 1), adapting each question to the researched issues and earlier answers (recommended option first prefixed with `(Recommended)`):
     1. **Top Issues & Target Persona (`persona`)**: Which researched Top Issues (#1..#3) and persona anchor the CUJs.
     2. **Outcome-First UX Archetype & Alberta Theme Pack (`ux_design`)**: Pick the primary non-chatbot workspace archetype + **Alberta Civic Theme Pack** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), plus optional **Google Stitch** visual mockup generation in `2h` mode (only offer Stitch if `stitch` MCP is available; default local `03B_DESIGN.md` when fast/offline).
     3. **Architecture Track & Grounding (`topology` + `grounding`)**: Lock `adk_agent` (`gemini-4-neon` + optional `gemini-4-hydrogen`), `gemini_direct`, or `fullstack_web`, plus the primary data/policy/grounding source.
     4. **HITL / Trust Gate (`hitl_gate`)**: High-impact or state-mutating action gated behind an explicit preview-and-confirm modal + collapsible Audit Inspector drawer.
     5. **Execution Mode & Anti-Scope (`execution_style` + `anti_scope`)**: Confirm deferred anti-scope plus whether to run **Continuous 2h Autopilot (`run_workflow` across all dynamic `N` slices + `ui-auditor` Polish Gate)**, **Hybrid 2h (Autopilot Slice 1 + live preview, then interactive `/swarm` Overview waves for Slices `2..N`)**, or **30-Min Express Sprint (`mode="sprint"`, 2 slices)**.

## Hands-Free `run_workflow` Handoff (With Optional `schedule` Clock Timers)

As soon as the user answers Question 5:

1. Lock the 5 decisions cleanly into `decisions`, determine `mode` (`"2h"` default, or `"sprint"`), `architecture_track` (`"adk_agent"` | `"gemini_direct"` | `"fullstack_web"`), `execution_style` (`"autopilot"` | `"hybrid_swarm"`), `theme_pack` (`"alberta-civic"` | `"alberta-editorial"` | `"alberta-operations"` | `"alberta-human-services"`), `ux_archetype` (`"triage_decision_desk"` | `"guided_intake_packet"` | `"document_policy_audit"` | `"operations_command_board"` | `"scenario_impact_simulator"`), `use_stitch` (`true` | `false`), and derive a crisp `app_name` (2 to 4 words).
2. In `2h` mode (if the `schedule` tool is available), arm two lightweight competition cutline reminders in the background (optional if user declines):
   - T-45m Hard Feature Freeze (`DurationSeconds: 4500`)
   - T-20m Pitch Deck Cutline (`DurationSeconds: 6000`)
3. **Immediately invoke `run_workflow`** with **zero extra confirmation prompts**:

```json
{
  "ScriptPath": "<plugin_dir>/scripts/vibe_sprint_workflow.py",
  "Description": "Vibe Games Competition: <App Name>",
  "Args": {
    "app_name": "<App Name>",
    "app_idea": "<User's mystery prompt in 1 to 3 sentences>",
    "mode": "2h",
    "architecture_track": "adk_agent",
    "execution_style": "autopilot",
    "theme_pack": "alberta-civic",
    "ux_archetype": "triage_decision_desk",
    "use_stitch": false,
    "decisions": {
      "persona": "<locked decision 1>",
      "ux_design": "<locked decision 2>",
      "topology": "<locked decision 3>",
      "grounding": "<locked decision 3 grounding>",
      "hitl_gate": "<locked decision 4>",
      "anti_scope": "<locked decision 5>"
    },
    "research_bundle": "<merged Top Issues + UX Archetype + CUJ research from Phase 0>",
    "plugin_dir": "<absolute path to plugin_dir>"
  }
}
```

### What `vibe_sprint_workflow.py` Orchestrates Deterministically

#### In `stage65` Mode (Decoupled Parallel Architecture: Mock-First UI + Live Agent Hot-Enable)
- **Phase 1 (Contract Lock & Typed Scaffold, <= 90s)**: Hardlinks pre-warmed `stage65-kit` `node_modules`, probes Gemini/Vertex into `.env.local`, pre-seeds `postcss.config.mjs` (`@tailwindcss/postcss`), `next.config.mjs`, `tsconfig.json`, Alberta Civic themes (`html { font-size: 16px }` + `body { font-size: 15px }`), `src/app/globals.css`, and connecting `/api/health` stub, then writes `docs/SPEC.md` (`<= 80` lines), `docs/DESIGN.md` (`<= 60` lines, disallowing sub-`12px` / `text-[11px]` badges), `docs/FEEDBACK.md`, `src/lib/schemas.ts`, and `src/lib/fixtures.ts`, verifies `npx tsc --noEmit`, and commits atomically on `main`.
- **Phase 2 (True Parallel Split - Track A Mock-First UI || Track B Live Gemini Agent)**:
  - **Track A (Mock-First Complete UI)**: Builds the complete projector-ready L3->L4->L5 UI wired directly to `src/lib/fixtures.ts` (Replay mode live immediately, `Live` toggle showing `"Connecting Live Agent..."` until ready). The instant Track A finishes (~3-4 minutes), Python runs a **2-second post-build CSS assertion** confirming compiled Tailwind v4 utilities (`grid-cols-`) in `.next/static/css/*.css`, boots `http://127.0.0.1:3000`, and runs a **fast headless DOM sanity check** (`capture_ui_audit.py --mode quick --stage`) logging any layout/typography flags into `docs/FEEDBACK.md` so the human can test and course-correct immediately.
  - **Track B (Live Gemini Agent & API)**: Runs concurrently in `src/lib/agent.ts`, `src/app/api/agent/route.ts`, and `src/app/api/health/route.ts` with typed Zod function-calling tools, SSE streaming, and a live Gemini/Vertex smoke test. On join, Python builds once, asserts Tailwind v4 CSS, commits, and reloads `:3000`, hot-enabling the `Live` toggle with zero UI rewrite.
- **Phase 3 (Targeted Polish, Visual Audit & Course-Correction)**: Skips rewriting UI files a second time; instead runs `ui-auditor` and folds any human notes from `docs/FEEDBACK.md` + Track A DOM flags + audit fixes into ONE fast surgical polish pass, re-verifies Tailwind v4 CSS, resolves `docs/FEEDBACK.md`, and reloads `:3000`.
- **Phase 4 (Stage Demo Hardening & 6-Min Cue Card)**: Verifies build, Tailwind v4 CSS, `GET /api/health` (`agent_status: "ready"`), Replay + Live `POST /api/agent`, `Alt+R` Reset Demo, and writes `docs/DEMO_SCRIPT.md` (skips non-scoring slides).

#### In `2h` / `sprint` Modes (Adaptive Vertical Slices + Full E2E + Audited 9-Slide Deck)
- **Phase 1 (Adaptive Spec, `docs/03B_DESIGN.md` & Dynamic Slice Plan)**: Uses Phase 0 `research_bundle` -> `Architect & Spec Writer` creates OKF `docs/01_BRIEF.md`..`04_SLICES.md` + **`docs/03B_DESIGN.md`** (locking the Alberta Civic theme pack, Outcome-First UX Archetype, `1280x720` wireframe, and Anti-Slop Blacklist) + `docs/FEEDBACK.md`, computes optimal `N` (`2..5` slices), updates `.vibe-stage.json`, validates OKF, and commits `docs/`.
- **Phase 2 (Slice 1 - Pre-Seeded Walking Skeleton + Snapshot Live Preview + Fast DOM Check)**:
  - Optional time-boxed Google Stitch visual reference generation (`use_stitch=True`, non-fatal local fallback to `docs/03B_DESIGN.md`).
  - Pre-seeds `.gitignore`, `.env.example`, gitignored `backend/.env`, env-aware `frontend/vite.config.ts`, Alberta Civic themes, and hardlinked `fe-kit` `node_modules` in `<1s`.
  - Parallel `Slice 1 Backend` (`gemini-4-neon` ADK + `smoke_test_adk_agent.py --soft-quota`, `gemini_direct`, or `fullstack_web`) and `Slice 1 Frontend` (React 19 + Alberta Civic theme pack + Outcome-First workspace + Collapsible Audit Inspector drawer) with per-worker timing logs, deterministic Python commit on `main`, and immediate launch of **`scripts/live_preview.py start`** serving an isolated snapshot (`frontend/.vibe-preview-dist`) at `http://127.0.0.1:5173`.
  - **Post-Slice-1 Fast Deterministic DOM Anti-Slop Check (`2h` mode, 0 LLM turns)**: Runs `capture_ui_audit.py --mode quick` on `http://127.0.0.1:5173` and appends any structural/slop flags straight to `docs/FEEDBACK.md` for Slice 2.
  - *(If `execution_style == "hybrid_swarm"`, stops cleanly right after Slice 1's live preview boots and returns copy-ready `/swarm` prompts + Human Test Checklists.)*
- **Phase 3 (Dynamic Slices `2..N` in Disjoint Parallel Tracks + Pre-Freeze UI Distill & Polish Gate)**:
  - Loops over Slices `k = 2..N` with parallel disjoint `backend/` + `frontend/` workers in `workspace="inherit"` (reusing `.venv`, `node_modules`, and `backend/.env` with zero VCS `Unknown` crashes while `frontend/.vibe-preview-dist` keeps `:5173` rock-solid), folding `docs/FEEDBACK.md` into every wave, committing deterministically in Python, and reloading `live_preview.py`.
  - **Pre-Freeze UI Distill & Polish Gate (Right After Slice `N`, Capped at `<= 2` LLM Turns)**: Runs `capture_ui_audit.py --mode full` -> invokes **`ui-auditor`** -> if any `HIGH` or `MEDIUM` defects exist, runs **`UI Distill & Polish`** on `frontend/`, commits in Python, reloads `live_preview.py`, and verifies clean DOM metrics via `capture_ui_audit.py --mode quick`.
- **Phase 4 (Zero-Error E2E Verification)**: Cleanly stops `live_preview.py`, runs full Playwright E2E via `VibeE2EHarness` + `run_local_tests.py` (enforcing `0` console errors, `0` HTTP 5xx, Fixture + `AC8` Live Mode opening the Audit Inspector drawer to verify `tool-trace-card` on `gemini-4-neon`, polished `docs/evidence/01..05.png`, trimmed H.264 `demo.mp4`, `docs/05_WALKTHROUGH.{md,html}` with 1 automatic `E2E Fixer` retry), then restarts **`live_preview.py start`**.
- **Phase 5 (9-Slide Pitch Deck & Visual Audit)**: Persistent multi-turn `Deck Builder` creates `docs/deck/index.html`, runs 4-second CDP `capture_deck.mjs`, visually audits all 9 PNGs with `Deck Auditor` (with automatic 1-retry fix loop), validates OKF, and commits cleanly.

## Final Presentation: Conversation Artifacts & Generative UI Scorecard

When `run_workflow` completes:
- **In `stage65` mode:**
  1. Mirror `docs/DEMO_SCRIPT.md`, `docs/SPEC.md`, and `docs/DESIGN.md` to `<Artifact Directory Path>/` via `write_file` (`UserFacing: true`, `RequestFeedback: false`).
  2. Render a compact (`<= 420px`) inline **Generative UI 6-Minute Stage Teleprompter & Readiness Card** (`<Artifact Directory Path>/stage_teleprompter.html`, flush inline layout) embedded via `<agent-embed src="file://<exact Path>"></agent-embed>` showing the exact 4-beat live demo timing (`0:30 Who & What`, `4:00 Live Run L3->L4->L5`, `1:00 Show Your Receipts`, `0:30 The Big Idea`), live URL `http://127.0.0.1:3000`, and `Alt+R` Reset Demo reminder.
  3. Present clickable links to `http://127.0.0.1:3000` and `docs/DEMO_SCRIPT.md` (plus a note that `/vibe-deck-html` can generate a post-show LinkedIn recap deck after the event).
- **In `2h` / `sprint` mode:**
  1. Mirror every generated Markdown deliverable (`01_BRIEF.md`, `02_CUJ.md`, `03_SPEC.md`, `03B_DESIGN.md`, `04_SLICES.md`, `05_WALKTHROUGH.md` with copied screenshots, and `06_COMPETITION_SUMMARY.md`) to `<Artifact Directory Path>/` via `write_file` (`UserFacing: true`, `RequestFeedback: false`).
  2. Render a compact (`<= 420px`) inline **Generative UI Mission Control / Human Testbed & Scorecard widget** (`<Artifact Directory Path>/competition_scorecard.html`) embedded via `<agent-embed src="file://<exact Path>"></agent-embed>`.
  3. Present concise clickable links to Live Preview, `docs/deck/index.html`, `docs/05_WALKTHROUGH.html`, and the next step (`git push origin main` + GitHub Pages `main:/docs`, or `/vibe-deploy-cloud-run`).
