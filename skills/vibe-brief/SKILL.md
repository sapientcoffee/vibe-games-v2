---
name: vibe-brief
description: >-
  Structures time-boxed discovery, CUJ research, Gemini or ADK agent
  architecture, and vertical slice prompts for a real-world agentic web app,
  supporting both fast 30-minute sprint mode and full 2 to 3h competition mode
  to produce docs/01_BRIEF.md through docs/04_SLICES.md.
---

# Vibe Brief

Use this skill to turn a Vibe Games prompt into concrete, verifiable specifications and ready-to-paste execution prompts for a **real-world web application with built-in Gemini or ADK AI agent capabilities** (not a video game).

This skill supports two modes:
- **`sprint` (default for <=45m sprints, target 20 to 23m total)**: Batched 5-decision discovery card, parallel `cuj-researcher` (`model: inherit`) + `agent-architect` (`model: inherit`), one continuous pass writing `docs/01_BRIEF.md` through `docs/04_SLICES.md` with **2 vertical slices**, zero separate `/plan` overlap.
- **`full` (2 to 3h+ competitions)**: Phase A (`01_BRIEF.md`, `02_CUJ.md`) stops cleanly and hands off to native `/plan` for Phase B (`03_SPEC.md`, `04_SLICES.md` with 3 slices).

## Time-Box Budget Table

Select the column matching the competition window.

| Competition Stage | Native Command + Skill | 30-Min Sprint (`sprint`, ~20 to 23m) | 2-Hour Sprint (`full`, 120m) | 3-Hour Standard (`full`, 180m) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Discovery & Brief** | `/vibe-brief` (Batched Card) | 3 to 4m (all 4 docs) | 10m (Phase A) | 15m (Phase A) |
| **2. Spec & Slice Plan** | `/plan` + `/vibe-brief` (Phase B) | Merged into Stage 1 | 10m | 15m |
| **3. Slice 1 Skeleton** | Fresh chat `/goal` | 5 to 6m | 25m | 40m |
| **4. Feature Slices** | Fresh chat `/swarm` | 7 to 8m (Slice 2 + E2E) | 30m (Slices 2-3) | 65m (Slices 2-3) |
| **HARD FEATURE FREEZE** | **Cutline (zero new features)** | **After Slice 2** | **At 75m (T-45m)** | **At 135m (T-45m)** |
| **5. E2E & Evidence** | `/vibe-e2e` | Unified in Slice 2 verifier | 20m | 20m |
| **6. Deck, Audit & Pages** | `/vibe-deck-html` | 4 to 5m | 25m | 25m |

## Step 1: Batched Discovery Card (1 Round-Trip)

Instead of 5 sequential `/grill-me` back-and-forths, present **all 5 scoping decisions in one single numbered decision card** with pre-selected recommended defaults so the user can reply `"accept defaults"` or tweak 1 to 2 items in a single turn:

1. **Target Persona & Core Pain**: `<recommended persona + daily bottleneck>`
2. **Agent Topology**: `<recommended single root ADK agent or coordinator + specialist tools>`
3. **Grounding Source**: `<recommended curated domain records, policy docs, or Google Search grounding>`
4. **HITL Approval Gate**: `<recommended state-mutating action held behind explicit user confirm>`
5. **Anti-Scope (Deferred)**: `<recommended explicit exclusions to protect the time-box>`

Also state the detected mode (`sprint` by default for <=45m, or `full` if the user requested a 2 to 3h competition) so the user can override if needed.

## Mode 1: `sprint` Mode (Default for <=45m Sprints - Zero `/plan` Overlap)

Immediately after the user replies to the Batched Discovery Card:

### 1. Parallel Subagent Synthesis (`model: inherit`)
Spawn **`cuj-researcher`** (`model: inherit`) and **`agent-architect`** (`model: inherit`) in parallel in the same turn:
- **`cuj-researcher`**: Produces 3 real-world Critical User Journeys (`CUJ-1`, `CUJ-2`, `CUJ-3`) with numbered acceptance criteria (`AC1..AC9`, including `AC8` Live Mode and `AC9` graceful error banner), realistic fixed-seed fixture records, and before/after friction metrics.
- **`agent-architect`**: Produces a **<= 120-line contract-only spec** (Mermaid topology diagram, endpoint table, JSON request/response keys, 1-line typed tool signatures, `.env.example` keys, and <= 10 core `data-testid`s). Treat the bundled **`vibe-adk-agent/SKILL.md`** as the primary ADK reference; do NOT waste a tool call probing a missing `~/.agents/skills/google-agents-cli-workflow/SKILL.md` path.

### 2. Author All 4 OKF Docs in One Continuous Pass
Initialize the Open Knowledge Format (OKF) bundle root and write all 4 docs in one pass (using zero em-dashes and strict relative links without leading slashes):
- `docs/index.md` (`id: <project-slug>`, `type: bundle`, `version: 1.0.0`) and `docs/log.md`.
- `docs/01_BRIEF.md` (`id: 01_BRIEF`, `type: brief`): Problem statement, persona, agent capabilities, HITL gate, anti-scope.
- `docs/02_CUJ.md` (`id: 02_CUJ`, `type: cuj`, `inputs: [01_BRIEF.md]`): `CUJ-1`..`CUJ-3`, `AC1..AC9` (explicitly covering Fixture Mode, `AC8` Live Mode, and `AC9` graceful error state).
- `docs/03_SPEC.md` (`id: 03_SPEC`, `type: spec`, `inputs: [01_BRIEF.md, 02_CUJ.md]`): Contract-only spec capped at **<= 120 lines** (no verbatim Pydantic or TypeScript source classes).
- `docs/04_SLICES.md` (`id: 04_SLICES`, `type: slices`, `inputs: [01_BRIEF.md, 02_CUJ.md, 03_SPEC.md]`): **2 vertical slices** with copy-pasteable fresh-chat prompts:
  - **Slice 1 (Walking Skeleton - Fresh-Chat `/goal` Prompt)**:
    - Build ONLY the walking skeleton: synthetic catalog, basic ADK pipeline + FastAPI SSE stream, `.env.example`, `GET /api/health` returning `{"status": "ok", "live_ready": <bool>, "provider": "vertex"|"aistudio"|"fixture_only"}`, and explicit Vite CORS (`http://localhost:5173`, `http://127.0.0.1:5173`).
    - Auto-seed gitignored `backend/.env` when host credentials (`GOOGLE_CLOUD_PROJECT` + ADC, or `GEMINI_API_KEY`) exist, populating `MODEL_ID` in `.env` only (never hardcoded in committed source).
    - Read-only React/Vite M3 UI shelf using `vibe-ui-m3` (`m3-tokens.css`), mandatory inline data-URI SVG favicon in `index.html`, visible live Agent Activity / Tool-Call Trace panel, and `AC9` error recovery banner.
    - Quick smoke check (minimal health test, typecheck, Vite build, and first live Gemini/ADK smoke call when `live_ready: true`) using single prefix-safe commands, plus a clean atomic commit.
    - **HARD STOP BOUNDARY**: Slice 1 MUST NOT implement the HITL confirmation modal, `POST /api/.../lock` mutation endpoint, locked result/checklist card, inline editing, or full unit/API contract test suite; leave those strictly for Slice 2's parallel `Backend Engineer` (`backend/`) and `Frontend UI Engineer` (`frontend/`) workers.
  - **Slice 2 (Features + Unified E2E - Fresh-Chat `/swarm` Prompt)**:
    - Disjoint ownership: `@agent-backend` (`backend/`), `@frontend-ui` (`frontend/`), and `@verifier` (read-only QA).
    - Explicitly **skip spawning a `monitor` worker** for this short (<15m) wave.
    - Embed the **Swarm Model Effort Rule**: call `swarm(action="models")` first; keep parallel coding authors (`agent-backend`, `frontend-ui`) on the coordinator's active model (`inherit`), and if a `Low` effort variant of the same model family is listed, pin `verifier` to it (otherwise inherit).
    - `@verifier` runs `/vibe-e2e` **once** directly into `docs/evidence/` (no duplicate browser E2E pass), producing `docs/evidence/01..05.png`, `docs/evidence/demo.mp4`, and `docs/05_WALKTHROUGH.{md,html}`, then commits cleanly.

### 3. Validate, Commit, and Output Slice 1 Prompt
Run `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` as a single command, commit `docs/` cleanly, and output the ready-to-paste **Slice 1 `/goal` prompt** directly in your final reply (no separate `/plan` step required).

## Mode 2: `full` Mode (2 to 3h+ Competitions)

### Phase A: Discovery and CUJs
1. Present the Batched Discovery Card (or pair with native `/grill-me`).
2. Fan out **2 to 3 parallel `cuj-researcher` subagents** (`model: inherit`) covering Domain Workflow & Friction, Agent Tools & Failure Modes, and Verifiable CUJs & Edge Cases. Explicitly pass any workspace file paths they should read.
3. Initialize `docs/index.md` and `docs/log.md`, and write `docs/01_BRIEF.md` and `docs/02_CUJ.md`.
4. **Stop cleanly after Phase A** and instruct the user to run `/plan` for Phase B.

### Phase B: Technical Spec and Vertical Slices (Inside Native `/plan`)
1. Invoke **`agent-architect`** (`model: inherit`), passing `docs/01_BRIEF.md`, `docs/02_CUJ.md`, and the bundled **`vibe-adk-agent/SKILL.md`** as the primary ADK reference (do not waste a tool call probing a missing `~/.agents/skills/google-agents-cli-workflow/SKILL.md` path).
2. Write `docs/03_SPEC.md` as a concise **<= 120-line contract-only spec** (Mermaid diagram, endpoint table, JSON keys, 1-line tool signatures, `.env.example`, `/api/health` with `live_ready` + `provider`, explicit Vite CORS, and <= 10 core `data-testid`s).
3. Write `docs/04_SLICES.md` with **3 vertical slices** (Slice 1 `/goal` walking skeleton; Slices 2 and 3 `/swarm` feature waves with disjoint ownership across `@agent-backend`, `@frontend-ui`, and `@verifier`, embedding the same-family `swarm(action="models")` effort rule). In `full` mode, intermediate slice verifiers (including Slice 2's verifier) run fast API, unit, and build checks only (~30 to 45s), reserving headless browser E2E strictly for the final `/vibe-e2e` gate at T-45m.
4. Update `docs/index.md` and `docs/log.md`, validate with `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs`, and remind the user of the **T-45m hard feature freeze cutline** before they open a fresh chat for Slice 1.
