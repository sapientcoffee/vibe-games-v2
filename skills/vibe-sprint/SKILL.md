---
name: vibe-sprint
description: >-
  Runs the streamlined fast-demo Vibe Games workflow via Antigravity's native
  run_workflow tool for the 4-slice polyglot ADK 2.x + SEP-1865 MCP App stack
  (backend/:8000 || alberta-direct/:8081 || frontend/:3000 with explicit Demo
  and Live modes || alberta-gov-plugin/ ui://): Lean Contract Lock -> HITL Plan
  Review Gate -> 4-way parallel build with progressive live boot + 3s DOM smoke
  check -> interactive testing checkpoint -> on-demand FEEDBACK.md polish.
---

# Vibe Sprint (Fast-Demo & Iterative Build Autopilot)

Use this skill to stand up a complete, testable 4-slice civic demo inside **one primary Antigravity chat** as fast as possible, stop cleanly with all live services running for hands-on testing, and iterate via `docs/FEEDBACK.md`:

- **4 Isolated Parallel Slices (`polyglot_adk_mcp` - Fixed Wave 1 Topology)**:
  - **Slice 1 (`backend/`, port `8000`)**: Shared FastAPI state & mock ministry API hub (`CITIZEN_STATE` with `plan_status`, `GET /api/health` reporting backend + ADK reachability, `GET/POST /workflow-state`, `POST /workflow/run` invoking live ADK `:8081` for the 3-stage citizen flow: `response_type: "research"` initial findings & checklist asking whether to build a plan, `"plan_review"` structured steps for UI review without mutating state, `"execution"` only after approval, plus `"chat"` for quick Q&A, with explicit status/errors and zero silent faking, `POST /webhook/proactive-trigger`, `POST /consent/approve` invoking actual idempotent ministry handlers and syncing `active_cases[]`, `POST /appointments/book` booking in-person or specialist appointments for human-interaction steps and syncing `appointments[]`, `active_cases[]`, `qr_express_pass`, and `audit_receipts`, `POST /paper-form/select` when the citizen prefers printing and mailing a pre-populated paper form to another provincial ministry or federal department instead of electronic sharing, `POST /conflicts/resolve`, `POST /reset`, 3-5 mocked transactional ministry endpoints guarded by `_verify_consent_grant` HTTP 403 with rich OpenAPI docstrings for ADK `OpenAPIToolset`, plus optional live Alberta Open Data proxy when `include_open_data: true`). All citizen-facing messages, case titles, and step descriptions use plain language without bare acronyms.
  - **Slice 2 (`alberta-direct/`, port `8081`, toggleable via `include_adk: true|false`)**: Full ADK 2.x `google.adk.workflow.Workflow` with **stage-gated conditional routing** (`START -> workflow_planner -> END` on `research`, `plan_review`, and `chat` turns; routing to `ministry_executor` ONLY on `execution` after explicit citizen approval) scaffolded via `agents-cli create`, using `BuiltInPlanner(include_thoughts=True)`, `AgentTool`-isolated `google_search`, lazy `OpenAPIToolset` pointed at `http://127.0.0.1:8000/openapi.json`, native `before_tool_callback` HITL confirmation pauses with plain-language hints, and `after_tool_callback` receipt sync to `/workflow-state`. Agent replies start by researching and listing what needs to be done (`response_type: "research"`, asking *"Would you like me to build a step-by-step plan?"*), only build structured `steps[]` for UI review when asked (`response_type: "plan_review"`), populate `paper_form` details on every step suggesting sending data to another provincial ministry or federal department, flag items/steps requiring in-person or human interaction (`requires_human_interaction: true`) with appointment options, and spell out full provincial program/agency names rather than bare acronyms. Wave 1 stays strictly on `scaffold -> Workflow -> py_compile -> smoke_test_adk_agent.py --soft-quota -> boot adk web :8081` (defer `agents-cli eval run` to optional `/vibe-e2e`).
  - **Slice 3 (`frontend/`, port `3000`)**: Full official Government of Alberta Citizen Web Portal (`alberta-direct` theme pack + scoped `.goa-*` components + bundled official Alberta Shield & script wordmark SVGs) with an **explicit `Demo | Live` mode toggle**:
    - **Demo Mode (`mode-fixture-button`)**: 100% self-contained interactive walkthrough using rich example scenario data seeded from `docs/STATE_CONTRACT.json` (works offline with zero backend needed, covering Stage 1 centered research chat with `Build My Plan` CTA, Stage 2 `40/60` split plan review, Stage 3 approval/execution, viewing/printing/selecting a Pre-Populated Paper Form on cross-ministry/federal steps, booking appointments on in-person/human steps, plus expanding/approving items in `Active Cases`).
    - **Live Mode (`mode-live-button`)**: Directly wired to FastAPI `:8000` (mock ministry APIs + shared state) and ADK `:8081` (live agent), showing live service badges and explicit error banners if either server is unavailable (zero silent fake fallback).
    - Full Pass-1 interactive experience: **`Home`** (`nav-home`) acting as a calm, verified **3-stage request/response agent chat interface** (with Verified Account + Acting-For Delegate toggle and amber Proactive Next Step card) that stays centered during initial **Research & Advise** (listing what needs to be done + **`Build My Plan`** button without executing anything), **dynamically alters into the `40/60` Split Plan Review & Execution View** when the citizen asks to build the plan (or clicks `Build My Plan` / `Review & Start`), and only executes after UI approval; a dedicated **`Active Cases`** (`nav-active-cases`) **collapsible list of active cases** that expands inline to view full details; an interactive **`Make an Appointment`** option on every item or step requiring an in-person visit or human interaction; a **`View Printable Paper Form`** option (`paper-form-btn` / `print-paper-form-btn` / `choose-paper-mail-btn`) on every step suggesting sending data to another provincial ministry or federal department (showing a print-ready pre-populated form with mailing address, signature lines, and `I Will Mail This Myself` choice); plain-language copy without bare acronyms; multilingual `EN | FR` + Web Speech API voice in/out; real multipart `FormData` document upload; collapsible AI Thinking strip; 4-state workflow cards; Citizen Approval Gate above `y = 700px`; 3-tab Receipts + QR Handoff Pass + Connected Assistant proof; **Policy & Data Minimization Audit** drawer; **My Data & Conflicts** resolver; official `.ab-footer`; `0px` mobile overflow at `390x844`; and `Alt+R` Reset Demo.
  - **Slice 4 (`alberta-gov-plugin/`, stdio MCP + `ui://alberta-workflow/flow`)**: Deliverable SEP-1865 AGY MCP App plugin with scenario-agnostic outer tools (`run_citizen_workflow`, `approve_pending_action`, `show_workflow_status`) returning plain-language summaries without bare acronyms, single-file bundled `ui://` widget using `app.callServerTool()`, and `<5s` verification via `scripts/verify_mcp_plugin.py`.

## Execution Stages (~6-10 Min to Live Testable Demo)

| Stage | What Runs | Human Checkpoint / Output |
| :--- | :--- | :--- |
| **Phase 0: Fast Kickoff** | `git status -sb` + `probe_gemini_env.mjs --seed-polyglot` + 1 brief confirmation question (no `<agent-embed>` HTML card) | Locks use case, theme pack, and optional Open Data flag |
| **Phase 1: CUJ Discovery & Lean Contract Lock (Run 1)** | Phase 1A runs `cuj-researcher` (`include_cuj_research: true` default) to write `docs/CUJ_BLUEPRINT.md` (As-Is friction, traps, To-Be wave DAG, Hero UI Payoff) unless already created via `/vibe-cuj` (0s reuse); Phase 1B writes `docs/SPEC.md` (`<= 90` lines) + `docs/STATE_CONTRACT.json` (plus blank `docs/FEEDBACK.md`) using the fixed 4-slice Wave 1 layout | **HITL Plan Review Gate** (`plan_review.md`, `RequestFeedback: true`) |
| **Phase 2: 4-Way Parallel Build & Progressive Live Boot (Run 2, `resume_from="build"`)** | Builds all 4 folders concurrently; boots `:8000`, `:8081` (`adk web`), and `:3000` (isolated `.vibe-preview-dist`) progressively as each slice completes; verifies `alberta-gov-plugin/`; runs 3s headless DOM/console/5xx check | **Interactive Testing Checkpoint (`interactive_checkpoint=True` default)** - stops cleanly with all servers live so you can test Demo + Live modes and log tweaks in `docs/FEEDBACK.md` |
| **Phase 3-5: On-Demand Polish & Fast Verify (Run 3, `resume_from="polish"`)** | Applies ONE surgical polish pass ONLY if `docs/FEEDBACK.md` has open notes or CSS/MCP failed, selectively reloading touched services; Phase 4 skips the LLM verification pass when everything is already green | Clean Phase 5 URL/status summary + zero-restart MCP symlink command |

Always run single prefix-safe shell commands (never chain with `&&`, `;`, or `|`), keep API keys/secrets off the projected screen, keep internal rubric labels (`L3 -> L4 -> L5`, `Ambition Ladder`) out of citizen-facing UI, and use zero em-dashes in generated output.

## Graceful Fallback Check

Check whether `run_workflow` is available in your active tool list:
- If `run_workflow` is **unavailable**, notify the user in one concise line and follow `STAGE_PLAYBOOK.md` for manual execution.
- If `run_workflow` **is available**, proceed directly to Phase 0.

## Phase 0: Fast Kickoff

1. **Confirm Git Repo, Seed Pre-Warmed Caches + Probe Gemini Model & Emit Stage Pill**:
   - Run `git status -sb` as a single command (initialize `git init -b main` if needed).
   - Resolve `<plugin_dir>` (`../..` from this skill file, `${PLUGIN_ROOT}`, or `~/.gemini/config/plugins/vibe-games-v2`).
   - Run ONE single prefix-safe command to hardlink pre-warmed caches and probe live Vertex/Gemini credentials into `.env` and `alberta-direct/.env` (zero secret printing):
     `node <plugin_dir>/scripts/probe_gemini_env.mjs --seed-polyglot --write-env .env --also-write-env alberta-direct/.env`
     *(If the sandboxed run returns `"live_ready": false` with `Could not load the default credentials` because the sandbox blocks ADC/network, immediately retry that single `probe_gemini_env.mjs` command with `BypassSandbox: true`, keeping the identical `toolSummary`, before proceeding.)*
   - Emit `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` and initialize `update_steps` + `update_focus`.
2. **1 Brief Confirmation Question (Skip `<agent-embed>` HTML Card)**:
   - Ask **one concise `ask_question`** confirming the lead persona/use case scope, Alberta theme pack (`alberta-direct` default), and whether to include a live external Alberta Open Data proxy / quick `search_web` citation pass (`include_open_data: false` default for fastest reliable Pass 1).
   - Run a single `search_web` lookup **only if** the user opted in or real public program URLs are missing from the prompt.
3. **Launch Run 1 (`plan_review_gate: true`) via `run_workflow`**:

```json
{
  "ScriptPath": "<plugin_dir>/scripts/vibe_sprint_workflow.py",
  "Description": "Vibe Games Plan Gate: <App Name>",
  "Args": {
    "app_name": "<App Name>",
    "app_idea": "<Use case, personas, and real constraints>",
    "include_cuj_research": true,
    "include_adk": true,
    "include_open_data": false,
    "generate_demo_script": false,
    "theme_pack": "alberta-direct",
    "ux_archetype": "alberta_direct_workspace",
    "stage_group": "<Short Group Name>",
    "plan_review_gate": true,
    "interactive_checkpoint": true,
    "resume_from": "start",
    "decisions": {
      "scope": "<locked confirmation decision>"
    },
    "research_bundle": "<optional concise public-data citations, or empty string>",
    "plugin_dir": "<absolute path to plugin_dir>"
  }
}
```

## HITL Plan Review Gate (Between Run 1 and Run 2)

When Run 1 returns cleanly with `status: "paused_at_plan_review_gate"`:
1. Read `docs/CUJ_BLUEPRINT.md` (when present), `docs/SPEC.md`, and `docs/STATE_CONTRACT.json`.
2. Write `<Artifact Directory Path>/plan_review.md` with `ArtifactMetadata: { UserFacing: true, RequestFeedback: true, Summary: "..." }` presenting:
   - Synthesized **As-Is Today vs. To-Be Agentic CUJ** summary (Definition of Done, core bureaucratic traps, Key Graph Pattern, and Hero UI Payoff from `docs/CUJ_BLUEPRINT.md`)
   - Locked personas, 3-5 mocked transactional FastAPI ministry routes (with `_verify_consent_grant` `HTTP 403` guard), and optional Open Data route (if enabled)
   - Key `docs/STATE_CONTRACT.json` fields (`messages[]`, `demo_chat_replies[]`, `active_cases[]`, `steps[]` with `vsm`, top-level `value_stream` As-Is vs. To-Be rollup, `appointments[]`, `pending_consent`, `qr_express_pass`, `conflicts[]`, `audit_receipts`) powering both **Demo Mode** and **Live Mode** in plain language without bare acronyms
   - Fixed Wave 1 directory & port map (`backend/:8000`, `alberta-direct/:8081` if `include_adk=true`, `frontend/:3000`, `alberta-gov-plugin/ ui://`)
3. Wait for the user to approve (click **Proceed**) or request edits. If the user requests edits, apply them directly to `docs/CUJ_BLUEPRINT.md`, `docs/SPEC.md`, or `docs/STATE_CONTRACT.json` first.
4. Once approved, launch **Run 2** with `"resume_from": "build"` (keeping `"interactive_checkpoint": true` and all other `Args` identical).

## Interactive Testing Checkpoint & Iterative Polish (After Run 2)

When Run 2 returns cleanly with `status: "paused_at_interactive_checkpoint"`:
1. Report all live URLs (`:3000`, `:8000/docs`, `:8081`), 3s DOM check verdict, MCP verification status, and the zero-restart MCP symlink command.
2. Invite the user to test **Demo Mode** and **Live Mode** directly in the browser, inspect ADK traces on `:8081`, and add any desired changes to `docs/FEEDBACK.md` (tagged `[frontend]`, `[backend]`, `[adk]`, or `[mcp]`) or share them in chat.
3. Whenever the user wants to apply feedback and finalize, launch **Run 3** with `"resume_from": "polish"` (which applies one surgical polish pass for open `docs/FEEDBACK.md` items, selectively reloads only modified services, skips duplicate Phase 4 LLM checks when everything is green, and prints the Phase 5 summary).

## Optional Standalone Follow-Ups (Outside This Workflow)

Keep the core sprint focused strictly on getting the 4-slice app live, testable, and easy to iterate on. Invoke standalone follow-up skills explicitly whenever needed:
- Standalone As-Is vs. To-Be CUJ discovery before building: `/vibe-cuj`
- ADK evals (`CI=1 agents-cli eval run`) & Playwright E2E report + video: `/vibe-e2e`
- Google Cloud Run deployment: `/vibe-deploy-cloud-run`
- Standalone HTML recap deck: `/vibe-deck-html`
- Realtime bidirectional voice: `/vibe-voice-live`
- Standalone research & brief discovery: `/vibe-brief`
