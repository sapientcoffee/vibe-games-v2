---
name: vibe-sprint
description: >-
  Runs a single-chat, hands-free Vibe Games sprint via Antigravity's native
  run_workflow tool: asks one batched 5-decision card, then deterministically
  orchestrates research, spec, Slice 1, parallel Slice 2, E2E verification,
  9-slide HTML pitch deck, and visual audit with automatic self-healing retries.
---

# Vibe Sprint (Single-Chat Hands-Free Autopilot)

Use this skill to design, build, verify, and package a **real-world web application with built-in Gemini and ADK AI agent capabilities** (not a video game) in **one single chat** with zero copy-paste handoffs between chats.

After one ~20-second scoping turn, Python deterministically drives all 5 competition phases (`scripts/vibe_sprint_workflow.py`) using Antigravity's native `run_workflow` tool: parallel research fan-outs, fresh agent context windows per phase, disjoint parallel backend/frontend builds, automatic self-healing E2E and visual-audit retry loops, live Hub phase/agent cards, and a final per-phase wall-clock benchmark table.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`) and use zero em-dashes in generated output.

## Graceful Fallback Check

Before starting Turn 1, check whether the `run_workflow` tool is available in your active tool list:
- If `run_workflow` is **unavailable** in the current environment, notify the user in one concise line (for example: "`run_workflow` is not available in this session, so I am falling back to `/vibe-brief` for manual phase-by-phase execution.") and follow `/vibe-brief` instead.
- If `run_workflow` **is available**, proceed directly to Turn 1.

## Turn 1: Interactive Preflight & Batched 5-Decision Card (~20s)

Complete these 3 quick steps in a single turn:

1. **Confirm Git Repository**: Run `git status -sb` as a single command to verify the active workspace is an initialized git repository. If not initialized yet, guide the user or initialize `git init -b main` before proceeding.
2. **Resolve Absolute `<plugin_dir>`**: Determine the absolute path containing `scripts/vibe_sprint_workflow.py` in priority order:
   - Two directories up from this skill's own file path (`../..` from `skills/vibe-sprint/SKILL.md`)
   - `${PLUGIN_ROOT}` (if set)
   - `~/.gemini/config/plugins/vibe-games-v2`
   Verify `<plugin_dir>/scripts/vibe_sprint_workflow.py` exists.
3. **Present the Single Batched 5-Decision Card + Pre-Flight Reminders**: Tailor sharp, domain-specific pre-selected recommended defaults to the user's app idea (if the user did not supply an app idea yet, ask for it in one sentence alongside a concrete example). Include these two 1-line pre-flight reminders right above the card:
   - Confirm the active chat model is set to **Medium effort (not XHigh/Max)** so builds and deck generation stay fast.
   - Temporarily disable unrelated global documentation or indexing plugins before a timed sprint so they do not inject extra `index.md` files, validation scripts, or `../` links.

   Then present all 5 decisions in one numbered card and wait for **ONE** reply (`"accept all defaults"` or numbered tweaks):

   1. **Target User Persona**: `<recommended real-world persona + daily workflow bottleneck>`
   2. **ADK Multi-Agent Pipeline Topology**: `<recommended ADK SequentialAgent pipeline or coordinator + typed specialist tools>`
   3. **Grounding Data Source**: `<recommended curated domain dataset, policy records, or Google Search grounding>`
   4. **HITL Approval Gate**: `<recommended state-mutating action held behind an explicit preview-and-confirm modal>`
   5. **Explicit Anti-Scope**: `<recommended exclusions deferred to protect the 30-minute sprint window>`

   End the card with:
   > Reply **"accept all defaults"** (or tweak any numbered item 1 to 5) to launch the hands-free 5-phase sprint workflow immediately.

## Turn 2: 100% Hands-Free `run_workflow` Handoff

As soon as the user replies to the batched card:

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
   - **Phase 1 (Research & Spec)**: 3 parallel `cuj-researcher` specialists -> `agent-architect` (<=120-line contract spec) -> `Spec Writer` (OKF `docs/01_BRIEF.md`..`04_SLICES.md` + commit).
   - **Phase 2 (Slice 1 - Walking Skeleton)**: Fresh-context `Slice 1 Builder` (ADK `SequentialAgent`, FastAPI SSE, `GET /api/health` with `live_ready`, React M3 UI with inline SVG favicon + AC9 error banner, auto-seeded gitignored `backend/.env`, pytest + Vite build + live Gemini smoke test + commit).
   - **Phase 3 (Slice 2 - Parallel Build)**: Concurrent `Backend Engineer` (`backend/` only) and `Frontend UI Engineer` (`frontend/` only) with disjoint file ownership.
   - **Phase 4 (Unified E2E Verification)**: `E2E Verifier` commits Slice 2, runs single-script Playwright via `scripts/run_local_tests.py --e2e-cmd` (with hardened `vibe_browser` fallback), verifies `AC1..AC9` (including live `AC8`), captures `docs/evidence/01..05.png` + H.264 `docs/evidence/demo.mp4`, renders `docs/05_WALKTHROUGH.{md,html}`, with automatic 1-retry self-healing via `E2E Fixer` if any failure occurs.
   - **Phase 5 (Pitch Deck & Visual Audit)**: Persistent multi-turn `Deck Builder` creates `docs/deck/index.html`, `docs/deck/walkthrough.html`, and `docs/index.html`, runs 4-second CDP `scripts/capture_deck.mjs`, invokes `Deck Auditor` on all 9 PNGs (with automatic 1-retry fix + re-audit loop), cleans `/tmp/vibe-deck-audit`, validates OKF, and commits cleanly.

4. **Final Presentation**: When `run_workflow` completes, present its **Phase 6 Sprint Summary** table (wall-clock seconds per phase, total runtime, E2E engine, `AC1..AC9` + `AC8` Live Mode status, and `deck-auditor` first-pass vs retry verdict) along with clickable links to:
   - `docs/deck/index.html` (offline-ready 9-slide HTML pitch deck)
   - `docs/05_WALKTHROUGH.html` (standalone E2E verification report)
   - Optional next step: `git push origin main` and enable GitHub Pages on branch `main`, folder `/docs` (if an `origin` remote is configured).

## Stage Visibility Tip

Keep `Description` (`"Vibe Games Sprint: <App Name>"`) and every child `role` name clean and concise (`CUJ Researcher - Domain & Personas`, `Architecture Spec`, `Spec Writer`, `Slice 1 Builder`, `Backend Engineer`, `Frontend UI Engineer`, `E2E Verifier`, `Deck Builder`, `Deck Auditor`). Both the live Antigravity Hub workflow card and the **Christmas Stage** sidecar surface those exact specialist identities so viewers can click any running card to inspect live thoughts and tool calls in real time.
