---
name: vibe-e2e
description: >-
  Orchestrates end-to-end verification, ADK agent evals, fast single-script
  Playwright or vibe_browser CUJ testing, media evidence capture, and
  walkthrough report generation for a Vibe Games real-world agentic web app.
---

# Vibe E2E Verification and Evidence Capture

Use this skill at the T-40m/T-45m feature freeze (in default 2-hour competition mode) or at the end of Slice 2 (in 30-min express sprint mode) to validate builds, unit/API tests, conditional ADK smoke/evals (`adk_agent` only), all Critical User Journeys (`docs/02_CUJ.md`), zero browser console errors, zero HTTP 5xx responses, visual media evidence under `docs/evidence/`, and `docs/05_WALKTHROUGH.{md,html}`.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`).

## Step 0: Free Default Preview Ports Cleanly

If `live_preview.py` is running the persistent human preview on `main` (`5173`/`8000`), stop it cleanly first so `run_local_tests.py` has zero port conflicts (you will restart it automatically once E2E passes):

```bash
python3 "${PLUGIN_ROOT}/scripts/live_preview.py" stop
```

*(For intermediate worktree verification where you want the human preview on `5173`/`8000` to keep running uninterrupted, pass `--backend-port 18000 --frontend-port 15173` to `run_local_tests.py` instead of stopping live preview.)*

## Step 1: Build, Unit/API Tests, and Conditional ADK Evals

Run each verification check as a single prefix-safe command (or pass them via `--pre-cmd` to `scripts/run_local_tests.py`):
- Frontend build: `npm --prefix frontend run build`
- Backend tests (when `backend/` exists): `uv --directory backend run pytest -v` (confirm every AI and state-mutating endpoint maps upstream provider failures such as `429` rate limits or timeouts through a shared error handler rather than leaking raw HTTP `500`/`502`, and that compound business rules have boundary tests).
- Generic Live ADK Agent smoke test (`adk_agent` track only; auto-skips if no live credentials; verifies `gemini-4-neon` output, tool calls per stage, zero refusal/confirmation stalls, and populated `output_key` state):
  `python3 "${PLUGIN_ROOT}/scripts/smoke_test_adk_agent.py" --backend-dir backend`
- ADK evals (when present): `agents-cli eval run`

Confirm evaluations score on **structured fields** (expected tool calls, JSON output schema, grounding citations) rather than brittle prose rubrics.

## Step 2: Primary Path - Fast Single-Script Playwright E2E (~25 to 45s)

Prefer writing a lean ~50 to 80-line **`scripts/verify_e2e.py`** that adds `${PLUGIN_ROOT}/scripts` to `sys.path` and imports the bundled **`VibeE2EHarness`** context manager from `playwright_e2e_harness`, executed via `run_local_tests.py --e2e-cmd` so server startup, `/api/health` readiness, full CUJ verification, screenshot/video capture, and guaranteed server teardown happen in one single command:

```bash
python3 "${PLUGIN_ROOT}/scripts/run_local_tests.py" --e2e-cmd "uv run --with playwright python scripts/verify_e2e.py"
```

Keep server logs out of `docs/evidence/`: `run_local_tests.py` writes backend and frontend server stdout/stderr logs to `/tmp/vibe_e2e_backend.log` and `/tmp/vibe_e2e_frontend.log` (and if you start servers manually for debugging, redirect logs to those same `/tmp/` paths, NEVER into `docs/evidence/`).

`VibeE2EHarness` automatically handles Playwright launch (headless Chromium at `1280x720` recording video into `/tmp/vibe_e2e_video/`), `console` (`error`) / `pageerror` / HTTP `>= 500` listeners, `snap(name)` into `docs/evidence/{name}.png`, `record_ac(ac_id, passed, evidence)`, `check_health()`, `measure_stream(...)` (TTFE vs total stream duration), `check_a11y(...)` (offline ARIA, dialog, radiogroup, and optional `axe-core` audit), `assert_clean()`, and `finalize()` (which detects raw `.webm` duration, automatically trims the leading `0.8s` blank hydration frame when duration > `3.0s` while transcoding to H.264 `yuv420p` `docs/evidence/demo.mp4`, deletes `/tmp/vibe_e2e_video/`, and prints a JSON scorecard summary).

Your lean `scripts/verify_e2e.py` only needs to contain the app's specific `data-testid` interactions and `AC1..AC9` assertions:
1. Call `health = harness.check_health()` and inspect `live_ready` (`true` | `false`) and `provider`.
2. Capture `01_landing` on the clean, uncluttered default Outcome-First view (with the collapsible Audit Inspector drawer closed by default so screenshots show the finished civic product), and run `harness.check_a11y("landing")`.
3. Drive all CUJs (`docs/02_CUJ.md`) in **Fixture Mode** (`AC1..ACN`), test `AC9` graceful error handling, verify Light + Dark Alberta Civic theme contrast, confirm `data-testid="citizen-time-saved-strip"` uses plain language without bare Lean acronyms (`VSM`, `NNVA`, `NVA`, `%C&A`), confirm clicking `data-testid="choose-paper-mail-btn"` updates wait-time transparency honestly, confirm `data-testid="vsm-sawtooth-map"` renders inside Audit Drawer Tab 3 without nested cards, and cover three standard negative/adversarial gates whenever applicable:
   - **Incomplete / Unknown Input Guard (No False-Pass / No Silent Fallback)**: Submit missing evidence or an unrecognized category/code and assert the UI surfaces an explicit warning or non-ready status rather than silently falling back to a default item or showing a passing score. For file uploads or dynamic forms, verify uploaded content actually influences the payload/result and rejected types match backend validation.
   - **Dirty-State HITL Parity ("What-You-See-Is-What-You-Sign")**: For HITL confirmation modals, edit a field in place without clicking Save, open the confirmation modal, submit, and confirm the server either persists the edited value atomically or blocks submission (never silently committing stale state). Also verify `Escape` closes the modal and focus stays inside.
   - **Post-Commit Immutability**: After a HITL-approved or issued record is created, re-running an analysis or switching presets must not silently overwrite the previously issued record.
4. When `/api/health` reports `live_ready: true`, execute **Live Mode (`AC8`)** end to end using `harness.measure_stream(...)` (or deterministic streaming completion gates: response count increased, stop button hidden, and text stable across 2 ticks 500ms apart - never `networkidle`) so **Time-to-First-Event (TTFE)** is recorded against total stream duration (catching buffered "fake SSE"). Click `data-testid="audit-drawer-toggle"` (if collapsible) to assert that `data-testid="tool-trace-card"` rendered real tool calls without a model refusal.
5. Record each assertion via `harness.record_ac(ac_id, passed, evidence)`, run `harness.check_a11y("post_action")` on key interactive states (including open HITL dialogs), and capture `1280x720` screenshots directly into `docs/evidence/` via `harness.snap("01_landing")` through `harness.snap("05_live_or_dark")`.
6. Call `harness.assert_clean()` and `harness.finalize()` (exiting non-zero if any console error, page error, HTTP 5xx, or AC assertion failed).

*(Tip: In manual `/vibe-e2e` flows outside `/vibe-sprint`, you can run `python3 "${PLUGIN_ROOT}/scripts/capture_ui_audit.py" --url http://127.0.0.1:3000 --mode full` and inspect the screenshots with `read_file` right before final E2E capture.)*

Use `vibe_browser` MCP interactively **only** if the single script fails and needs visual debugging, or if Playwright is unavailable.

## Step 3: Hardened `vibe_browser` MCP Fallback (When Playwright Is Unavailable)

Do NOT waste turns reading MCP `.json` schema files. Use this exact inline argument cheat sheet for `vibe-games-v2_vibe_browser`:

| Tool | Exact Arguments | Critical Rules |
| :--- | :--- | :--- |
| `new_page` | `{"url": "http://127.0.0.1:5173"}` | Returns `pageId`; pass `pageId` to every subsequent call. |
| `resize_page` | `{"pageId": 1, "width": 1280, "height": 720}` | Always lock viewport to `1280x720`. |
| `take_snapshot` | `{"pageId": 1}` | Returns a11y tree with element `uid`s; always use latest snapshot. |
| `click` | `{"pageId": 1, "uid": "<uid>"}` | Optional `"includeSnapshot": true` to avoid an extra turn. |
| `fill` | `{"pageId": 1, "uid": "<uid>", "value": "<text>"}` | **Never pass `""`** to clear React controlled inputs; use select-all + Backspace or whitespace. |
| `take_screenshot` | `{"pageId": 1, "filePath": "/tmp/vibe_e2e_01.png"}` | **Always write to `/tmp/vibe_e2e_*.png`** (never `<workspace>/docs/evidence/...`, which triggers `Access denied`), then copy into `docs/evidence/`. |
| `screencast_start` | `{"pageId": 1}` | **Omit `filePath`** so MCP writes to `/tmp/chrome-devtools-mcp-*/screencast.mp4`, then copy/transcode to `docs/evidence/demo.mp4`. |
| `screencast_stop` | `{"pageId": 1}` | Stops recording and returns the `/tmp/.../screencast.mp4` path. |
| `list_console_messages` | `{"pageId": 1, "types": ["error"]}` | Must return 0 errors. |
| `list_network_requests` | `{"pageId": 1}` | Verify 0 responses with HTTP status `>= 500`. |

## Step 4: Semantic Selector Priority & Zero-Error Bar

- Target elements in semantic order: `getByRole` -> `getByLabel` / `getByPlaceholder` -> `getByTestId`. Never use brittle CSS class chains or `nth-child`.
- **Browser console errors**: MUST equal **`0`** (zero `console.error`, zero uncaught `pageerror`, zero `/favicon.ico` 404s).
- **HTTP 5xx responses**: MUST equal **`0`**.
- If either is non-zero, fix the root cause and re-run until clean.

## Step 5: Post-E2E Visual Evidence Audit (`docs/evidence/01..05.png`)

DOM assertions (`data-testid` + 0 console errors) cannot catch visual hierarchy regressions or cross-panel stale state after user actions. Visually inspect every captured screenshot in `docs/evidence/01..05.png` directly via `read_file` vision and verify 4 interactive invariants before committing:
1. **Post-action above-the-fold KPI visibility (`1280x720`)**: Primary metrics/outcomes remain visible above the fold after running primary actions, not just on initial landing.
2. **Cross-panel entity consistency**: Across view, tab, role, or record switches, persistent chrome (headers, side rails, drawers) matches the active entity in the main canvas (no stale trace or metrics from a previously selected item).
3. **Semantic status polarity**: Negative, warning, blocked, or deficiency states never reuse positive/success styling (e.g., green success badges on adverse notices).
4. **Narrow-rail text hygiene**: Zero mid-word breaks, text clipping, or overlapping badges inside side panels, drawers, and modals.

Fix any `HIGH` defect (stale cross-panel state, inverted status polarity, clipped critical controls) and re-run `scripts/verify_e2e.py` so the committed screenshots and `demo.mp4` are spotless.

## Step 6: Generate `docs/05_WALKTHROUGH.{md,html}`, Validate OKF, and Commit

1. Maintain `docs/evidence/index.md` cataloging every screenshot and `demo.mp4` with relative links (confirm zero `.log` files exist in `docs/evidence/`; all server logs belong in `/tmp/vibe_e2e_backend.log` and `/tmp/vibe_e2e_frontend.log`).
2. Write `docs/05_WALKTHROUGH.md` in OKF format (`id: 05_WALKTHROUGH`, `type: walkthrough`, `inputs: [02_CUJ.md, 03_SPEC.md]`, `outputs: [evidence/index.md]`, zero em-dashes) with Verification Summary, AC-by-AC Pass/Fail table, and repository-root-relative image paths WITHOUT a leading slash (`docs/evidence/01_landing.png`, etc.).
3. Update `docs/index.md` and append a verification entry to `docs/log.md`.
4. Run OKF validation as a single command:
   ```bash
   python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs
   ```
5. Generate the standalone offline HTML walkthrough:
   ```bash
   python3 "${PLUGIN_ROOT}/scripts/md2html.py" docs/05_WALKTHROUGH.md -o docs/05_WALKTHROUGH.html
   ```
6. **Publish Walkthrough Conversation Artifact**: Copy any referenced `docs/evidence/*.png` screenshots into `<Artifact Directory Path>/evidence/` and write `<Artifact Directory Path>/05_WALKTHROUGH.md` via `write_file` (`Overwrite: true`, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "E2E verification walkthrough, AC scorecard, and visual evidence"}`), updating image links in the artifact copy to their absolute paths inside `<Artifact Directory Path>/evidence/` so screenshots render inline in the Artifact Viewer (keep `docs/05_WALKTHROUGH.md` in the repo on repo-root-relative paths).
7. **Clean End-of-E2E Commit**: Stage and commit `docs/evidence/`, `docs/05_WALKTHROUGH.md`, `docs/05_WALKTHROUGH.html`, `docs/index.md`, `docs/log.md`, and any E2E hotfixes cleanly before exiting so the workspace is spotless for `/vibe-deck-html`.
