---
name: vibe-sprint
description: >-
  Runs one unified, time-agnostic Vibe Games workflow via Antigravity's native
  run_workflow tool: pre-warmed Next.js App Router + Tailwind v4 + @google/genai
  + zod + framer-motion, Contract Lock (SPEC.md, DESIGN.md, SLICES.md,
  schemas.ts, fixtures.ts) + 5-way parallel rubric-judge Plan Review, dynamic
  Slice DAG (N=2..5 across parallel/serial waves with disjoint path locking and
  early :3000 preview boot), 2s Tailwind v4 CSS & fast DOM checks, 6-way
  parallel ui-auditor || 5x rubric-judge Audit & Targeted Polish, and Demo
  Hardening + docs/DEMO_SCRIPT.md (no time-bucket modes, no freeze clocks, and
  no slide deck generation).
---

# Vibe Sprint (Unified Time-Agnostic Competition Autopilot)

Use this skill to build and harden a live competition web app inside **one primary Antigravity chat** with zero wasted cycles and **zero time-bucket modes** (you manage your own clock outside the workflow):

- **Phase 0 (Kickoff & 2-Question Lock)**: Seed/hardlink pre-warmed Next.js cache + probe live Gemini/Vertex model into `.env.local` -> 1 focused public-data citation lookup -> inline `<agent-embed>` blueprint card + **one combined 2-question `ask_question` call**.
- **Phase 1 (Contract Lock, Dynamic Slice DAG & 5-Way Adversarial Plan Review)**: Write lean `docs/SPEC.md` (`<= 80` lines), `docs/DESIGN.md` (`<= 60` lines), `docs/FEEDBACK.md`, `src/lib/schemas.ts`, and `src/lib/fixtures.ts`, and design the optimal **`N = 2..5` Slice DAG** validated into `docs/SLICES.md` by `scripts/slice_scheduler.py` (auto-serializing overlapping `owned_paths`, enforcing `max_parallel_slices`, and locking `.next/` to one builder per wave) -> fan out **5 parallel `rubric-judge` specialists** (one per official briefing lens on `model="flash"` + `<1ms` Python merge) -> patch any `CRITICAL` gaps before coding starts.
- **Phase 2 (Dependency-Aware Wave Build: Parallel Disjoint || Serial Integration)**:
  - **Optimal Slice Sizing (`N = 2..5`, `1..3` waves)**: Focused single-surface apps run 2 slices in 1 parallel wave (`UI Shell || Live Agent`); richer multi-module apps split into 3-5 slices across 2-3 waves (e.g., Wave 1 parallel `Shell + Hero Flow` booting `:3000` early || `Live Gemini Agent & SSE API` || standalone `ui_module` components -> Wave 2 serial `integration` slice wiring modules + reading `docs/FEEDBACK.md`).
  - **Continuous Live Testing & Wave Barriers**: Wave 1's UI shell boots `http://127.0.0.1:3000` immediately while sibling slices keep coding; at each wave barrier Python runs deterministic `next build`, 2s Tailwind v4 CSS assertion, git commit, live preview reload, fast DOM check (logging flags into `docs/FEEDBACK.md` for the next wave), and updates Christmas Stage `.vibe-stage.json` with live wave/slice progress.
- **Phase 3 (6-Way Parallel Audit & Targeted Polish)**: Runs `ui-auditor` + **5 parallel `rubric-judge` specialists** concurrently in a single 6-way panel (zero added wall-clock delay), then folds `docs/FEEDBACK.md`, visual anti-slop fixes, and rubric gaps into ONE surgical polish pass.
- **Phase 4 (Demo Hardening & Live Cue Card)**: Verifies build, Tailwind v4 CSS, `GET /api/health`, Replay + Live `POST /api/agent`, `Alt+R` Reset Demo, and writes `docs/DEMO_SCRIPT.md` (with 4-beat live choreography + simulated Judge Panel feedback + tough Q&A prep). No pitch deck is created in this workflow.

Always run single prefix-safe shell commands (never chain with `&&`, `;`, or `|`), keep API keys/secrets off the projected screen, keep internal rubric labels (`L3 -> L4 -> L5`, `Ambition Ladder`) out of the citizen-facing UI, and use zero em-dashes in generated output.

## Graceful Fallback Check

Check whether `run_workflow` is available in your active tool list:
- If `run_workflow` is **unavailable**, notify the user in one concise line and follow `STAGE_PLAYBOOK.md` for manual execution.
- If `run_workflow` **is available**, proceed directly to Phase 0.

## Phase 0: Fast Kickoff & Grounded Lock

1. **Confirm Git Repo, Seed Pre-Warmed Cache + Probe Gemini Model & Emit Stage Pill**:
   - Run `git status -sb` as a single command (initialize `git init -b main` if needed).
   - Resolve `<plugin_dir>` (`../..` from this skill file, `${PLUGIN_ROOT}`, or `~/.gemini/config/plugins/vibe-games-v2`).
   - Run ONE single prefix-safe command to hardlink the pre-warmed Next.js `node_modules` cache (when present) and probe live Vertex/Gemini credentials into `.env.local` (zero secret printing):
     `node <plugin_dir>/scripts/probe_gemini_env.mjs --seed-stage65 --write-env .env.local`
   - Emit `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` immediately for the unified 5-stage monitor + manual stopwatch, and initialize `update_steps` + `update_focus`.
2. **Targeted Public-Data Citation Pass (Strictly Fair Play)**:
   - Run 1 focused `search_web` lookup (or 1 single `cuj-researcher` call) strictly on public government program names, eligibility rules, and real public URLs (e.g., `alberta.ca`, `canada.ca`, municipal sites) for the chosen group's personas so every citation on screen is authentic public data.
3. **Inline Blueprint Card (`<agent-embed>`) + Single Combined 2-Question `ask_question` Call**:
   - Write a crisp (`<= 380px` tall) inline HTML card at `<Artifact Directory Path>/stage_blueprint.html` (flush `generative_ui` layout) summarizing the personas, real-world constraints, proposed end-to-end capabilities, and **"Remove the Walls"** angle, and embed it with `<agent-embed src="file://<exact Path>"></agent-embed>`.
   - In the **same turn**, invoke **ONE single `ask_question` call containing both scoping questions (`questions` array of length 2)** rendered right alongside `stage_blueprint.html`:
     1. **Hero Persona & UX Archetype**: Pick the lead persona, primary "Remove the Walls" UX archetype (`proactive_life_event_hub`, `dual_agent_handshake`, or `constraint_adaptive_concierge`), and Alberta Civic theme pack (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`).
     2. **Signature Wow Hook & Constraint**: Confirm the standout live demo moment (e.g., Citizen-Agent <-> Government-Agent Protocol Handshake with scoped consent + instant revoke + receipt, Low-Battery/Weak-Signal <3m Mode, Calm Voice/Empathy Path, or Split-View In-Language Grounded Citations).
4. **Immediately invoke `run_workflow`** with zero extra confirmation turns (pass `"interactive_checkpoint": true` only if the user explicitly asks to pause after Phase 2 before Polish & Demo Hardening):

```json
{
  "ScriptPath": "<plugin_dir>/scripts/vibe_sprint_workflow.py",
  "Description": "Vibe Games Build: <App Name>",
  "Args": {
    "app_name": "<App Name>",
    "app_idea": "<Winning group, personas, and real constraints>",
    "theme_pack": "alberta-civic",
    "ux_archetype": "dual_agent_handshake",
    "stage_group": "<Short Group Name>",
    "slice_count": "auto",
    "max_parallel_slices": 3,
    "rubric_model": "flash",
    "decisions": {
      "hero_arc": "<locked decision 1>",
      "wow_hook": "<locked decision 2>"
    },
    "research_bundle": "<concise public-data citations & program boundaries>",
    "plugin_dir": "<absolute path to plugin_dir>"
  }
}
```

## Optional Standalone Follow-Ups (Outside This Workflow)

Keep the core sprint focused strictly on a rock-solid live app and cue card. If you want extra artifacts afterward on your own clock, invoke them explicitly:
- Full Playwright E2E report + video: `/vibe-e2e`
- Google Cloud Run deployment: `/vibe-deploy-cloud-run`
- Standalone HTML recap deck: `/vibe-deck-html`
