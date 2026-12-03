---
name: vibe-e2e
description: >-
  Orchestrates end-to-end verification, ADK agent evals, headless browser CUJ
  testing via vibe_browser, media evidence capture, and walkthrough report
  generation for a Vibe Games real-world agentic web application.
---

# Vibe E2E Verification and Evidence Capture

Use this skill at the T-45m feature freeze (or whenever verifying a release candidate) to validate builds, backend/agent evals, all 3 Critical User Journeys (`docs/02_CUJ.md`), zero browser console errors, zero HTTP 5xx responses, visual media evidence under `docs/evidence/`, and `docs/05_WALKTHROUGH.md`.

Delegate full execution to the **`e2e-verifier` subagent** (which inherits `vibe_browser` MCP tools), or execute directly using `vibe_browser` headless Chrome alongside the bundled native Playwright harness (`${PLUGIN_ROOT}/scripts/run_local_tests.py`).

## Step 1: Clean Port Prep and Server Startup

1. Check and release any orphaned processes listening on the backend port (for example, `8000`) or frontend Vite port (`5173`) before booting servers.
2. Start backend and frontend cleanly using the bundled `${PLUGIN_ROOT}/scripts/run_local_tests.py` lifecycle wrapper (run via `uv run` or `python3`), or tracked background PIDs with guaranteed cleanup on exit:

```bash
BACKEND_DIR=backend FRONTEND_DIR=frontend OUT_DIR=docs/evidence RECORD_VIDEO=1 \
  uv run "${PLUGIN_ROOT}/scripts/run_local_tests.py"
# Or with python3 directly:
# BACKEND_DIR=backend FRONTEND_DIR=frontend OUT_DIR=docs/evidence RECORD_VIDEO=1 \
#   python3 "${PLUGIN_ROOT}/scripts/run_local_tests.py"
```

3. Verify readiness before running UI checks:
   - `GET http://127.0.0.1:<backend-port>/api/health` returns HTTP `200`.
   - Frontend responds cleanly on `http://127.0.0.1:5173` (or `http://localhost:5173`).

## Step 2: Unit Tests, Build Check, and ADK Evals

1. Run frontend typecheck and production build (e.g., `npm run build` / `tsc --noEmit`) and backend unit/API test suite (e.g., `pytest`).
2. If an ADK agent is present, run the structured agent evaluation suite:

```bash
agents-cli eval run
```

Confirm evaluations score on **structured fields** (expected tool calls, JSON output schema, grounding citations) rather than brittle free-text rubrics. Record exact pass/fail metrics for `docs/05_WALKTHROUGH.md`.

## Step 3: Drive All 3 CUJs (`docs/02_CUJ.md`) via `vibe_browser` and Playwright

Read `docs/02_CUJ.md` and the `data-testid` contract map in `docs/03_SPEC.md`, then execute verification at `1280x720` viewport using `vibe_browser` MCP and/or `${PLUGIN_ROOT}/scripts/run_local_tests.py`:

### Semantic Playwright Selector Priority
Always target interactive UI elements in strict semantic order:
1. `getByRole` (e.g., `page.getByRole("button", { name: /run/i })`)
2. `getByLabel` / `getByPlaceholder` (for form controls and prompt inputs)
3. `getByTestId` (for stable domain regions such as Agent Activity Trace panels, fixture mode indicators, and streamed message containers)
- **Never** use brittle CSS class chains, generated utility selectors, or positional `nth-child` selectors.

### Pass A: Deterministic Fixture / Replay Mode
- Activate deterministic fixture/replay mode (`APP_MODE=fixture` or the UI/API mode toggle).
- Drive every step of `CUJ-1`, `CUJ-2`, and `CUJ-3` following the semantic selector priority above.
- Assert every numbered acceptance criterion (`AC1..ACN`) explicitly and record pass/fail outcomes.

### Pass B: Live Gemini / ADK Agent Verification
- Switch to live mode and execute **at least 1 complete real Gemini / ADK agent interaction** end to end.
- Verify the visible **Agent Activity / Tool-Call Trace** panel displays real tool calls, structured outputs, or grounding citations.
- **Streaming AI Turn-Gating (Anti-Flake)**:
  - **NEVER** rely on `networkidle` for live LLM/ADK streaming replies (SSE streams, WebSockets, and chunked responses keep network sockets active or pause between token bursts, causing false timeouts or truncated reads).
  - Treat an AI turn as complete ONLY when ALL THREE gates pass:
    1. Assistant response count has increased (`afterCount > beforeCount`),
    2. The streaming Stop/cancel button is hidden (and `aria-busy="true"` is cleared), AND
    3. The rendered assistant response text remains identical across consecutive ticks (for example, 2 polls 500ms apart).

### Light & Dark Theme Verification Matrix
- Verify that the primary landing view and completed result view render legibly in **both light and dark themes** (for example, toggling `[data-theme="light"]` / `[data-theme="dark"]` or configuring Playwright `colorScheme: "light"` and `"dark"`).
- Confirm readable foreground-to-background contrast, visible card/panel boundaries, and crisp Agent Activity / Tool-Call Trace rendering in both themes with zero visual regressions.

### Strict Zero-Error Gate
Inspect browser console messages and network request logs across the entire test run:
- **Browser console errors**: MUST equal **`0`** (zero `console.error` messages and zero uncaught page exceptions).
- **HTTP 5xx responses**: MUST equal **`0`**.
- If either count is greater than zero, stop, fix the root cause (or report exact stack trace and endpoint to the owning builder), and re-run until clean.

## Step 4: Capture Visual and Video Evidence (`docs/evidence/`)

Save clean `1280x720` artifacts under `docs/evidence/` and maintain `docs/evidence/index.md` cataloging every file with relative Markdown links and concise descriptions (required for OKF subdirectory compliance):
- `docs/evidence/01_landing.png`: Initial workspace / landing view in clean state.
- `docs/evidence/02_agent_trace.png`: Active execution showing the visible Agent Activity / Tool-Call Trace panel.
- `docs/evidence/03_workflow.png`: Primary domain workflow interaction (e.g., structured editing or HITL approval state).
- `docs/evidence/04_result.png`: Final grounded output / completed artifact view.
- `docs/evidence/demo.mp4`: Full end-to-end walkthrough recording captured via `vibe_browser` screencast or Playwright `recordVideo` (transcoded cleanly to H.264 MP4 if captured as WebM).
- **Optional 6-Second Highlight Clip**: If `ffmpeg` is available on `PATH`, optionally produce a crisp 6-second highlight loop (`docs/evidence/highlight.mp4` or `docs/evidence/highlight.gif`) for quick previews:

```bash
ffmpeg -y -i docs/evidence/demo.mp4 -t 6 -vf "scale=960:-2:flags=lanczos" -movflags +faststart docs/evidence/highlight.mp4
```

## Step 5: Clean Teardown

Terminate every frontend and backend server process started in Step 1 and confirm listening ports are released so no orphaned processes remain running in the workspace.

## Step 6: Generate `docs/05_WALKTHROUGH.md` (OKF Format + Optional Offline HTML)

1. Write `docs/05_WALKTHROUGH.md` in **Open Knowledge Format (OKF)**, beginning on line 1 with YAML frontmatter (`id: 05_WALKTHROUGH`, `type: walkthrough`, `name`, `description`, `inputs: [02_CUJ.md, 03_SPEC.md]`, `outputs: [evidence/index.md]`), containing:
   - **Verification Summary**: Timestamp, build/test status, `agents-cli eval run` score summary, `Console Errors: 0`, and `HTTP 5xx Responses: 0`.
   - **AC-by-AC Pass/Fail Table**: Columns for `AC ID`, `CUJ`, `Mode (Fixture/Live)`, `Assertion`, `Result`, and `Evidence File`.
   - **Embedded Screenshots**: Always use **repository-root-relative paths WITHOUT a leading slash** so images render cleanly in GitHub PRs and Markdown viewers:
     - `![Landing View](docs/evidence/01_landing.png)`
     - `![Agent Tool-Call Trace](docs/evidence/02_agent_trace.png)`
     - `![Core Workflow](docs/evidence/03_workflow.png)`
     - `![Final Grounded Result](docs/evidence/04_result.png)`
     - Link to `docs/evidence/demo.mp4` (and optional highlight clip).
2. Update `docs/index.md` to reference `05_WALKTHROUGH.md` and `evidence/index.md`, append a verification entry to `docs/log.md`, and run OKF validation:

```bash
python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs
```

3. **Optional Standalone Offline Report**: Run the bundled Markdown-to-HTML converter to generate a single-file offline `docs/05_WALKTHROUGH.html` with embedded media for judges:

```bash
python3 "${PLUGIN_ROOT}/scripts/md2html.py" docs/05_WALKTHROUGH.md -o docs/05_WALKTHROUGH.html
```

4. Proceed immediately to `/vibe-deck-html` to build, audit, and publish the 9-slide HTML pitch deck.
