---
name: vibe-sprint
description: >-
  Runs a single-chat, hands-free Vibe Games sprint via Antigravity's native
  run_workflow tool: prompts 5 scoping decisions one at a time via ask_question,
  then deterministically orchestrates research, spec, Slice 1, parallel Slice 2,
  E2E verification, 9-slide HTML pitch deck, and visual audit with automatic
  self-healing retries.
---

# Vibe Sprint (Single-Chat Hands-Free Autopilot)

Use this skill to design, build, verify, and package a **real-world web application with built-in Gemini and ADK AI agent capabilities** (not a video game) in **one single chat** with zero copy-paste handoffs between chats.

After a quick 5-question interactive scoping interview (one question at a time via `ask_question`), Python deterministically drives all 5 competition phases (`scripts/vibe_sprint_workflow.py`) using Antigravity's native `run_workflow` tool: parallel research fan-outs, fresh agent context windows per phase, disjoint parallel backend/frontend builds, automatic self-healing E2E and visual-audit retry loops, live Hub phase/agent cards, and a final per-phase wall-clock benchmark table.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`) and use zero em-dashes in generated output.

## Graceful Fallback Check

Before starting Turn 1, check whether the `run_workflow` tool is available in your active tool list:
- If `run_workflow` is **unavailable** in the current environment, notify the user in one concise line (for example: "`run_workflow` is not available in this session, so I am falling back to `/vibe-brief` for manual phase-by-phase execution.") and follow `/vibe-brief` instead.
- If `run_workflow` **is available**, proceed directly to Turn 1.

## Phase 0: Interactive Preflight & 5 Scoping Questions (One at a Time)

Complete these 3 steps before launching `run_workflow`:

1. **Confirm Git Repository**: Run `git status -sb` as a single command to verify the active workspace is an initialized git repository. If not initialized yet, guide the user or initialize `git init -b main` before proceeding.
2. **Resolve Absolute `<plugin_dir>`**: Determine the absolute path containing `scripts/vibe_sprint_workflow.py` in priority order:
   - Two directories up from this skill's own file path (`../..` from `skills/vibe-sprint/SKILL.md`)
   - `${PLUGIN_ROOT}` (if set)
   - `~/.gemini/config/plugins/vibe-games-v2`
   Verify `<plugin_dir>/scripts/vibe_sprint_workflow.py` exists.
3. **Pre-Flight Reminders & 5 Interactive `ask_question` Prompts (One Question per Call)**:
   - If the user did not supply an app idea yet, ask for it first in one sentence alongside a concrete example before starting Question 1.
   - Before Question 1, display these two 1-line pre-flight reminders in a brief note:
     - Confirm the active chat model is set to **Medium effort (not XHigh/Max)** so builds and deck generation stay fast.
     - Temporarily disable unrelated global documentation or indexing plugins before a timed sprint so they do not inject extra `index.md` files, validation scripts, or `../` links.
   - Then prompt **each of the 5 scoping decisions one at a time** using the native `ask_question` tool (`questions` array of length 1 per call). **Do NOT dump all 5 questions in one text wall or ask the user to reply `"accept all defaults"`.**
   - For each question, provide **3 tailored, domain-specific options** with the recommended option first, prefixed with `(Recommended)` (the UI automatically adds numbering and an `Other` option for custom input). Adapt later questions to the user's earlier answers:
     1. **Target User Persona (`persona`)**: Primary real-world user persona and daily workflow bottleneck.
     2. **ADK Multi-Agent Pipeline Topology (`topology`)**: Recommended ADK `SequentialAgent` pipeline or coordinator + typed specialist tools.
     3. **Grounding Data Source (`grounding`)**: Curated domain dataset, policy records, or Google Search grounding.
     4. **HITL Approval Gate (`hitl_gate`)**: State-mutating action held behind an explicit preview-and-confirm modal.
     5. **Explicit Anti-Scope (`anti_scope`)**: Explicit exclusions deferred to protect the 30-minute sprint window.
   - If `ask_question` is unavailable in the current session, ask each question one at a time in plain text (still never dumping all 5 at once).

## Hands-Free `run_workflow` Handoff

As soon as the user answers Question 5:

1. Lock the 5 decisions cleanly into a flat `decisions` dictionary (`persona`, `topology`, `grounding`, `hitl_gate`, `anti_scope`), derive a crisp `app_name` (2 to 4 words), and keep `mode` set to `"sprint"` (unless the user explicitly asked for `"full"`).
2. **Immediately invoke `run_workflow`** with **zero extra confirmation prompts** and **zero copy-paste instructions**:

```json
{
  "ScriptPath": "<plugin_dir>/scripts/vibe_sprint_workflow.py",
  "Description": "Vibe Games Sprint: <App Name>",
  "Args": {
    "app_name": "<App Name>",
    "app_idea": "<User's app idea in 1 to 3 sentences>",
    "mode": "sprint",
    "decisions": {
      "persona": "<locked decision 1>",
      "topology": "<locked decision 2>",
      "grounding": "<locked decision 3>",
      "hitl_gate": "<locked decision 4>",
      "anti_scope": "<locked decision 5>"
    },
    "plugin_dir": "<absolute path to plugin_dir>"
  }
}
```

3. Let the workflow run hands-free through all 5 phases:
   - **Phase 1 (Research & Spec)**: 3 parallel `cuj-researcher` specialists -> unified `Architect & Spec Writer` (<=120-line contract spec + OKF `docs/01_BRIEF.md`..`04_SLICES.md`, `docs/index.md`, `docs/log.md`, `validate_okf.py`, and commit).
   - **Phase 2 (Slice 1 - Parallel Walking Skeleton)**: Concurrent `Slice 1 Backend` (`backend/`, `.gitignore`, `.env.example` with ADK `SequentialAgent`, FastAPI SSE, `GET /api/health` with `live_ready`, auto-seeded gitignored `backend/.env`, `uv sync`, smoke pytest, and live Gemini smoke check) and `Slice 1 Frontend` (`frontend/` with React 19 + Vite + M3 tokens, inline SVG favicon, read-only SSE trace UI, AC9 error banner, `npm install`, and Vite build), followed by a 1-step `Slice 1 Commit`.
   - **Phase 3 (Slice 2 - Parallel Build)**: Concurrent `Backend Engineer` (`backend/` only) and `Frontend UI Engineer` (`frontend/` only) with disjoint file ownership.
   - **Phase 4 (Unified E2E Verification)**: `E2E Verifier` commits Slice 2, writes a lean `scripts/verify_e2e.py` powered by the bundled `scripts/playwright_e2e_harness.py` (`VibeE2EHarness`) via `scripts/run_local_tests.py --e2e-cmd` (with hardened `vibe_browser` fallback), verifies `AC1..AC9` (including live `AC8`), captures `docs/evidence/01..05.png` + leading-frame-trimmed H.264 `docs/evidence/demo.mp4`, renders `docs/05_WALKTHROUGH.{md,html}`, with automatic 1-retry self-healing via `E2E Fixer` if any failure occurs.
   - **Phase 5 (Pitch Deck & Visual Audit)**: Persistent multi-turn `Deck Builder` creates `docs/deck/index.html` (poster-first `#slide-6` video with zero `autoplay`), `docs/deck/walkthrough.html`, and `docs/index.html`, runs 4-second CDP `scripts/capture_deck.mjs`, invokes `Deck Auditor` on all 9 PNGs (with automatic 1-retry fix + re-audit loop), cleans `/tmp/vibe-deck-audit` in Python, validates OKF, and commits cleanly.

4. **Publish Conversation Artifacts & Final Presentation**: When `run_workflow` completes, immediately mirror every created Markdown deliverable into the conversation artifact directory (`<Artifact Directory Path>`) via `write_file` (`Overwrite: true`, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "..."}`) so the user can read each step's output directly in the Antigravity Artifacts pane:
   - `01_BRIEF.md` (from `docs/01_BRIEF.md`)
   - `02_CUJ.md` (from `docs/02_CUJ.md`)
   - `03_SPEC.md` (from `docs/03_SPEC.md`)
   - `04_SLICES.md` (from `docs/04_SLICES.md`)
   - `05_WALKTHROUGH.md` (from `docs/05_WALKTHROUGH.md`, after copying any referenced `docs/evidence/*.png` screenshots into `<Artifact Directory Path>/evidence/` and pointing image paths in the artifact copy to `<Artifact Directory Path>/evidence/<file>.png`)
   - `06_SPRINT_SUMMARY.md` (containing the Phase 6 benchmark table, quality scorecard, and local/GitHub Pages links)
   Then present a concise final reply pointing to the published conversation artifacts along with the **Phase 6 Sprint Summary** highlights and clickable links to:
   - `docs/deck/index.html` (offline-ready 9-slide HTML pitch deck)
   - `docs/05_WALKTHROUGH.html` (standalone E2E verification report)
   - Optional next step: `git push origin main` and enable GitHub Pages on branch `main`, folder `/docs` (if an `origin` remote is configured).

## Stage Visibility Tip

Keep `Description` (`"Vibe Games Sprint: <App Name>"`) and every child `role` name clean and concise (`CUJ Researcher - Domain & Personas`, `Architect & Spec Writer`, `Slice 1 Backend`, `Slice 1 Frontend`, `Slice 1 Commit`, `Backend Engineer`, `Frontend UI Engineer`, `E2E Verifier`, `Deck Builder`, `Deck Auditor`). Both the live Antigravity Hub workflow card and the **Christmas Stage** sidecar surface those exact specialist identities so viewers can click any running card to inspect live thoughts and tool calls in real time.
