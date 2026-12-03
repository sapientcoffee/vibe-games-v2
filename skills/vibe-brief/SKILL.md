---
name: vibe-brief
description: >-
  Structures time-boxed discovery, CUJ research, Gemini or ADK agent
  architecture, and vertical slice prompts for a real-world agentic web app,
  amplifying native /grill-me and /plan to produce docs/01_BRIEF.md through
  docs/04_SLICES.md.
---

# Vibe Brief

Use this skill to turn a Vibe Games prompt into concrete, verifiable specifications and ready-to-paste execution prompts for a **real-world web application with built-in Gemini or ADK AI agent capabilities** (not a video game).

This skill amplifies native Antigravity commands (`/grill-me`, `/plan`, `/goal`, `/swarm`) rather than replacing them.

## Time-Box Budget Table

Select the column matching the competition window. Every format enforces a **T-45m hard feature freeze cutline**: stop adding features with 45 minutes remaining and dedicate the final 45 minutes strictly to E2E verification, evidence capture, pitch deck creation, visual audit, and GitHub Pages deployment.

| Competition Stage | Native Command + Skill | 2-Hour Sprint (120m) | 3-Hour Standard (180m) | Full-Day Format (360m) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Discovery & CUJs** | `/grill-me` + `/vibe-brief` (Phase A) | 10m | 15m | 25m |
| **2. Spec & Slice Plan** | `/plan` + `/vibe-brief` (Phase B) | 10m | 15m | 30m |
| **3. Slice 1 Skeleton** | Fresh chat `/goal` | 25m | 40m | 75m |
| **4. Slices 2-3+ Features** | Fresh chat `/swarm` | 30m | 65m | 185m |
| **HARD FEATURE FREEZE** | **T-45m Cutline (zero new features)** | **At 75m** | **At 135m** | **At 315m** |
| **5. E2E & Evidence** | `/vibe-e2e` | 20m | 20m | 20m |
| **6. Deck, Audit & Pages** | `/vibe-deck-html` | 25m | 25m | 25m |

## Phase A: Discovery and CUJs (Immediately After Native `/grill-me`)

### 1. Pair with Native `/grill-me`
If the user has not run `/grill-me` yet, advise them to run `/grill-me` first and cap the discovery interview to **5 to 6 focused questions** covering:
1. Target real-world user persona and primary pain point
2. Core workflow the web app replaces or accelerates
3. Built-in Gemini / ADK AI agent capabilities, tools, and grounding data
4. Human-in-the-loop (HITL) approval boundaries for state-mutating actions
5. Strict anti-scope cuts (what is explicitly deferred out of this time-box)

### 2. Fan Out Parallel `cuj-researcher` Subagents
Once `/grill-me` answers are settled, spawn **2 to 3 parallel `cuj-researcher` subagents** (`model: flash`) with non-overlapping focus areas. Because `cuj-researcher` is intentionally read-only and restricts its tools to `read_file` and `search_web` (no directory listing), explicitly pass the exact paths of any relevant workspace files (such as existing docs, manifests, or starter files) in each prompt:
- **Researcher 1 (Domain Workflow & Friction)**: Real-world user tasks, realistic sample records, quantified pain points, and before/after workflow metrics.
- **Researcher 2 (Agent Tools & Failure Modes)**: Tool boundaries, grounding sources, ambiguity handling, HITL gates, latency expectations, and failure recovery.
- **Researcher 3 (Verifiable CUJs & Edge Cases)**: Concrete `AC1..ACN` test scenarios, accessibility states, and deterministic fixture datasets for reliable E2E checks.

### 3. Initialize OKF Bundle Root (`docs/index.md`, `docs/log.md`) and Write `docs/01_BRIEF.md`
All generated documentation under `docs/` MUST follow **Open Knowledge Format (OKF)**:
- Create `docs/index.md` starting on line 1 with YAML frontmatter (`id: <project-slug>`, `type: bundle`, `name`, `description`, `version: 1.0.0`, `stewards`, `tags`) followed by a concise overview and relative links to all bundle documents.
- Create `docs/log.md` and append a dated changelog entry for Phase A (and for every subsequent revision).
- If the app defines domain datasets, tables, metrics, computations, policies, joins, attesters, or skills, organize them into standard OKF subdirectories (`datasets/`, `tables/`, `metrics/`, `computations/`, `policies/`, `references/joins/<left>___<right>.md`, `attesters/`, `skills/`), each with a mandatory `index.md` catalog.

Synthesize the `/grill-me` decisions and researcher outputs into `docs/01_BRIEF.md`, beginning on line 1 with OKF YAML frontmatter (`id: 01_BRIEF`, `type: brief`, `name`, `description`):
- **Problem Statement**: Real-world pain point and why a standard CRUD app falls short without an embedded agent.
- **Target User Persona**: Role, daily environment, inputs, and success criteria.
- **Built-In Gemini / ADK Agent Capabilities**: Agent responsibilities, explicit tool list, grounding sources, structured outputs, and strict safety/HITL boundaries.
- **Explicit Anti-Scope (Non-Goals)**: Bullet list of features deliberately excluded to protect the T-45m freeze cutline.

### 4. Write `docs/02_CUJ.md`
Define **3 real-world Critical User Journeys (`CUJ-1`, `CUJ-2`, `CUJ-3`)** with numbered acceptance criteria (`AC1..ACN`), beginning on line 1 with OKF YAML frontmatter (`id: 02_CUJ`, `type: cuj`, `name`, `description`, `inputs: [01_BRIEF.md]`):
- Every AC must state the user trigger, expected UI state, expected visible **Agent Activity / Tool-Call Trace** update, and verification mode.
- Cover **both**:
  - **Deterministic Fixture / Replay Mode**: Exact assertions on seeded data so automated E2E runs are 100% reproducible.
  - **Live Gemini / ADK Agent Execution**: At least one core CUJ explicitly asserts live model tool invocation, structured payload rendering, and grounded output.

## Phase B: Technical Spec and Vertical Slices (Inside Native `/plan`)

### 1. Invoke `agent-architect` Inside `/plan`
During native `/plan`, invoke the **`agent-architect` subagent** (`model: pro`) to design the application's Gemini / ADK agent layer. Because `agent-architect` is intentionally read-only and restricts its tools to `read_file` and `search_web` (no directory listing), explicitly pass the exact workspace file paths to read (`docs/01_BRIEF.md`, `docs/02_CUJ.md`, and any relevant existing source or manifest files) along with `~/.agents/skills/google-agents-cli-workflow/SKILL.md` so it can leverage the installed official `google-agents-cli-*` skills alongside the bundled **`vibe-adk-agent`** skill for ADK project layout, typed tools, structured outputs, grounding, and `agents-cli eval` test sets.

### 2. Write `docs/03_SPEC.md`
Document the full-stack technical contract concisely in `docs/03_SPEC.md`, beginning on line 1 with OKF YAML frontmatter (`id: 03_SPEC`, `type: spec`, `name`, `description`, `inputs: [01_BRIEF.md, 02_CUJ.md]`):
- **Architecture Diagram**: Mermaid diagram (`flowchart LR` or `flowchart TD`) showing Frontend UI, Agent Activity Trace panel, backend API, ADK/Gemini agent and tools, and dual-mode fixture layer.
- **API & Streaming Contracts**: REST, SSE, or WebSocket endpoints with exact JSON request/response schemas and streaming event payloads.
- **Agent Tool & Eval Specs**: Backend Gemini/ADK agent implementation anchored on the **`vibe-adk-agent`** skill (typed tool signatures, structured JSON outputs, grounding sources, HITL confirmation triggers, and `agents-cli eval` criteria scored on structured fields like tool calls, JSON schema, and citations rather than brittle prose checks).
- **UI `data-testid` Contract Map**: Table mapping every primary CUJ button, form field, mode switch, streaming stop control, and output region to stable `data-testid` and semantic `aria` attributes.
- **Visible Agent Activity / Tool-Call Trace Panel Contract**: Explicit UI placement and event schema (`step_id`, `tool_name`, `status`, `args_summary`, `result_summary`, `citations`, `latency_ms`) so users and judges see live agent reasoning and tool calls.
- **Dual-Mode Execution Toggle**: Runtime env var or UI/API toggle (`APP_MODE=live` vs `APP_MODE=fixture`) supporting both live Gemini/ADK runs and deterministic seeded fixtures.
- **Runtime, Health & CORS Standards**:
  - `.env.example` documenting all env vars with non-hardcoded `MODEL_ID` and `GOOGLE_CLOUD_LOCATION=global`.
  - `GET /api/health` endpoint returning HTTP `200` JSON (never `/healthz` or any path ending in `z` for Cloud Run compatibility).
  - Strict local Vite CORS passed explicitly to ADK `get_fast_api_app` or FastAPI `CORSMiddleware`: `allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"]` (never `"*"`).

### 3. Write `docs/04_SLICES.md` with Ready-to-Paste Prompts
Break delivery into **3 to 4 vertical slices** in `docs/04_SLICES.md`, beginning on line 1 with OKF YAML frontmatter (`id: 04_SLICES`, `type: slices`, `name`, `description`, `inputs: [01_BRIEF.md, 02_CUJ.md, 03_SPEC.md]`), and include copy-pasteable prompts designed for fresh chats:

- **Slice 1 (Walking Skeleton - Single Fresh-Chat `/goal` Prompt)**:
  Provide a complete ready-to-paste `/goal` prompt that builds:
  - Repository skeleton, `.env.example`, `GET /api/health`, and strict local Vite CORS (`http://localhost:5173`, `http://127.0.0.1:5173`).
  - Backend Gemini/ADK agent runtime following **`vibe-adk-agent`**, shared API/JSON contracts, and seeded deterministic fixture mode.
  - Core React/Vite shell leveraging bundled Material 3 Expressive patterns via **`vibe-ui-m3`** (and its bundled `m3-tokens.css`), wired `data-testid` controls, and the visible Agent Activity / Tool-Call Trace panel.
  - First working live Gemini/ADK smoke call and passing build/health check.

- **Slices 2 and 3 (Feature Slices - Fresh-Chat `/swarm` Prompts)**:
  Provide complete ready-to-paste `/swarm` prompts for Slice 2 (primary domain CUJs, typed ADK tools via **`vibe-adk-agent`**, and interactive UI flows via **`vibe-ui-m3`**) and Slice 3 (grounding, HITL confirmation, ADK evals, and UX polish), plus an optional Slice 4 for Full-Day formats (for example, real-time Gemini Live voice chat via **`vibe-voice-live`** or Cloud Run deployment via **`vibe-deploy-cloud-run`**).
  Each `/swarm` prompt MUST define explicit disjoint file ownership:
  - **`@agent-backend`**: Owns `backend/` (ADK agents and tools following `vibe-adk-agent`, eval datasets, FastAPI endpoints, fixture provider, backend tests).
  - **`@frontend-ui`**: Owns `frontend/` (React/Vite views and M3 components following `vibe-ui-m3`, Agent Activity Trace UI, `data-testid` hooks, frontend tests).
  - **`@verifier`**: Read-only gatekeeper checking typecheck/build, unit tests, `agents-cli eval run`, `/api/health`, and CUJ smoke tests via `vibe_browser`.

## Completion Check

Confirm all OKF bundle files exist (`docs/index.md`, `docs/log.md`, `docs/01_BRIEF.md`, `docs/02_CUJ.md`, `docs/03_SPEC.md`, `docs/04_SLICES.md`), update `docs/index.md` and append a Phase B entry to `docs/log.md`, verify `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` passes with 0 errors, confirm zero hardcoded `MODEL_ID` values and explicit `AC1..ACN` IDs, and remind the user of the **T-45m hard feature freeze cutline** before they open a fresh chat to paste the Slice 1 `/goal` prompt.
