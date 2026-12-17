---
name: vibe-cuj
description: >-
  Researches how people navigate a real-world problem today ("As-Is" portals,
  forms, statutory deadlines, bureaucratic traps, and jurisdictional boundaries)
  and synthesizes the top "To-Be" Agentic Critical User Journey (CUJ) blueprint
  (docs/CUJ_BLUEPRINT.md) ready to feed directly into /vibe-sprint.
---

# Vibe CUJ (As-Is Today vs. To-Be Agentic CUJ Blueprint)

Use this skill whenever you have a problem statement, life event, or set of citizen personas and want the `cuj-researcher` agent to figure out **how people have to do it today ("As-Is")**, **where the real bureaucratic traps and jurisdictional boundaries sit**, and **the best Agentic CUJ + flow to build ("To-Be")** before writing any specs or code.

Its output (`docs/CUJ_BLUEPRINT.md`) is **auto-detected by `/vibe-sprint`**: once locked, `/vibe-sprint` skips duplicate Phase 1A research (0s overhead) and feeds your blueprint directly into `docs/SPEC.md` and `docs/STATE_CONTRACT.json`.

## Step 1: Frame the Prompt & Load the Gold-Standard Exemplar

1. If the user has not provided a problem statement or personas yet, ask for it in one concise sentence.
2. Call `update_steps` and `update_focus` so the Antigravity UI tracks discovery live, and emit `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` if `vibe-games-v2` is active.
3. Read the bundled gold-standard reference exemplar at `<skill_dir>/references/alberta-direct-cuj-exemplar.md` (using the exact absolute path relative to this `SKILL.md`) so the quality bar for concrete portals, form numbers, statutory clocks, wave DAGs, and the comparison cheat sheet is explicit.

## Step 2: Run `cuj-researcher` (Single Persona or Parallel Multi-Persona Fan-Out)

Inspect the user's prompt to determine whether it describes **1 core problem/persona** or **multiple personas/scenarios (`2-4`)**:

- **Single problem / persona**:
  Invoke one `cuj-researcher` subagent via `invoke_subagent` (`TypeName: "cuj-researcher"`, `Role: "CUJ Domain Researcher"`, `Model: "inherit"`), passing:
  - The user's exact prompt and target jurisdiction (defaulting to Alberta / Canada unless stated otherwise).
  - The path to `<skill_dir>/references/alberta-direct-cuj-exemplar.md` as a structural quality reference.
  - Instructions to research real portals, form codes, statutory deadlines, fees, and traps via `search_web` and return the complete **As-Is Today vs. To-Be Agentic CUJ** blueprint + **Build-Ready Contract Seed** (3-5 mock FastAPI endpoints, plain-language citizen glossary with no bare acronyms, Hero UI Payoff, and Recommended Anti-Scope).
- **Multiple personas / scenarios (`2-4`)**:
  Fan out **parallel `cuj-researcher` subagents** in a single turn (1 subagent per persona, `Model: "inherit"`), so all personas research concurrently (~25-35s total wall clock instead of sequentially).

Wait for all `cuj-researcher` subagents to return.

## Step 3: Synthesize `docs/CUJ_BLUEPRINT.md` & Comparison Cheat Sheet

Merge the `cuj-researcher` output(s) into a crisp, zero-em-dash `docs/CUJ_BLUEPRINT.md` in the active workspace containing:

1. **Recommended Lead CUJ & Why** (when multiple personas were analyzed, rank which scenario delivers the clearest end-to-end demo and strongest real-world impact, while preserving all personas so one engine serves all of them).
2. **Per-Persona Sections**:
   - **Definition of Done** (plain-language citizen outcome quote)
   - **How It Works Today (As-Is)** (concrete portals, form codes, deadlines, traps, As-Is vs. To-Be Value Stream Baseline covering touch minutes, calendar wait days, handoffs, duplicate fields re-keyed, first-time-right rework trap prevented, and honest jurisdictional boundaries)
   - **Top Agentic CUJ (To-Be)** (zero-typing intake, 4-tier search domains, Key Graph Pattern, HITL approval gate, Topological Wave Execution with `execution_mode` / `assigned_actor` / `depends_on` / `emitted_artifacts`, `shares_data_externally` printable paper form flags, `requires_human_interaction` appointment flags, Done Receipt + Hero UI Payoff)
   - **Build-Ready Contract Seed** (3-5 mock FastAPI endpoints, plain-language citizen glossary without bare acronyms, and Recommended Anti-Scope)
3. **1 Engine, N Personas Cheat Sheet Table** (columns: Dimension | Persona 1 | ...; rows: Hero Intake Modal, Search Domains Hit, Key Graph Feature Tested, As-Is -> To-Be Value Stream, Mock FastAPI Endpoints, Paper Form / Appointment Seams, Hero UI Payoff).

## Step 4: Present Review Artifact & Handoff to `/vibe-sprint`

1. Mirror `docs/CUJ_BLUEPRINT.md` to `<Artifact Directory Path>/cuj_blueprint.md` with:
   `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": true, "Summary": "As-Is Today vs. To-Be Agentic CUJ Blueprint and build-ready contract seed"}`
2. In your reply, point the user to the artifact, highlight the recommended lead CUJ and the 3-5 proposed mock ministry endpoints, and note that once they are happy with `docs/CUJ_BLUEPRINT.md`, they can run **`/vibe-sprint`** (which automatically ingests `docs/CUJ_BLUEPRINT.md` with zero redundant research) to lock `docs/SPEC.md` + `docs/STATE_CONTRACT.json` and build all 4 slices in parallel.

## Strict Guardrails

- Never use em-dashes (`\u2014`) anywhere in `docs/CUJ_BLUEPRINT.md` or artifacts.
- Enforce the **Plain-Language Citizen Rule**: always spell out full provincial and federal program/ministry names (e.g., `Alberta Health Care Insurance Plan` instead of bare `AHCIP`, `Workers' Compensation Board of Alberta` instead of bare `WCB`, `Canada Revenue Agency` instead of bare `CRA`) so downstream UI and agent copy stays friendly and jargon-free.
- Never fabricate legislation, form numbers, or official URLs; ground every As-Is claim in `search_web` results.
