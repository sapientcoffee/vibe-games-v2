# Vibe Games Studio Engineering Rules

When building or verifying a Vibe Games competition project (a real-world web application with built-in AI agent capabilities, not a video game), follow these standards:

## Architecture and Frontend UI
- Build a clean full-stack architecture: React + Vite + TypeScript frontend paired with a Python ADK backend via `agents-cli` (or a FastAPI/Node agent backend).
- Reuse bundled Material 3 Expressive tokens and components from `vibe-ui-m3` (`m3-tokens.css`) when scaffolding or polishing React UI so layouts feel intentional and consistent.
- Render a visible **Agent Activity / Tool-Call Trace** panel in the UI so users and judges see live tool calls, structured outputs, and grounding sources in real time.
- Add semantic `aria-*` labels and explicit `data-testid="..."` attributes to every primary CUJ control, form input, action trigger, and agent output container.
- Keep state-mutating or high-impact agent actions behind explicit user confirmation (human-in-the-loop approval) with clear status feedback.
- Implement clean loading, empty, and error states so judges never see blank views or unhandled stack traces.

## Dual-Mode Testability and Evals
- Support two explicit execution modes behind a config flag or UI toggle:
  1. **Live Gemini / ADK mode** for real demos, live grounding, and judge interaction.
  2. **Deterministic seeded fixture / replay mode** so automated E2E tests and visual captures never flake on network or model variance.
- Seed realistic fixed-seed synthetic domain fixtures matching the production API and tool schemas defined in `docs/03_SPEC.md`.
- Score agent evals on structured fields (tool calls invoked, citations, and JSON schema compliance) rather than brittle prose rubrics.
- Wait on explicit UI completion gates (response-count increase, stop button hidden, and text stability) instead of flaky `networkidle` browser waits.

## ADK, Gemini, and Cloud Run Guardrails
- Never hardcode `MODEL_ID` in source code; read it from `.env` (documented in `.env.example`) and default `GOOGLE_CLOUD_LOCATION=global`.
- Never commit `.env` secrets or expose raw Gemini / GCP API keys in client bundles; proxy calls on the backend or issue ephemeral tokens for Gemini Live voice features.
- Pass explicit local Vite origins to ADK `get_fast_api_app`: `allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"]` (never `"*"`).
- Expose a lightweight `GET /api/health` endpoint returning HTTP 200 JSON; never use `/healthz` or any path ending in `z` (reserved by Cloud Run).
- Start and tear down local frontend and backend processes cleanly without leaving orphaned listeners or port collisions.
- Drive headless browser verification through the bundled `vibe_browser` MCP server for isolated, reproducible E2E runs.
- Keep all plugin and project documentation free of non-ASCII em-dashes and internal-only links.

## Speed & Hygiene Guardrails
- **Prefix-Safe Commands Only:** Never chain build, test, or check commands with `&&`, `;`, or `|`. Always invoke single commands (`npm --prefix frontend run build`, `uv --directory backend run pytest -v`, `python3 <plugin>/scripts/run_local_tests.py`) so CLI/UI auto-approval never stalls.
- **Inline SVG Favicon Required:** Every web app `index.html` must include an inline data-URI SVG favicon (`<link rel="icon" href="data:image/svg+xml,...">`) so `/favicon.ico` never causes a 404 console error during E2E.
- **Auto-Seed Gitignored `backend/.env` in Slice 1:** Whenever live credentials exist in the host environment (`GOOGLE_CLOUD_PROJECT` with Vertex ADC, or `GEMINI_API_KEY`), Slice 1 must write a gitignored `backend/.env` (with `MODEL_ID` populated in `.env` only, never hardcoded in committed source files) and expose `"live_ready": true|false` in `GET /api/health` so Live Mode (`AC8`) runs automatically in E2E.
- **No Duplicate Browser E2E:** In `sprint` mode (<=45m), Slice 2's final verifier runs `/vibe-e2e` once directly into `docs/evidence/`. In `full` mode (2 to 3h competitions), intermediate slice verifiers run fast API, unit, and build checks only (~30 to 45s), reserving headless browser E2E strictly for the final `/vibe-e2e` gate.
- **Short Swarm Hygiene:** Skip spawning a `monitor` swarm worker for short (<15m) coding waves.
- **Swarm Model Effort Rule:** In `/swarm`, call `swarm(action="models")` first; keep parallel coding authors on the coordinator's active model (`inherit`), and if a `Low` effort variant of the same model family is listed, pin `verifier` to it (otherwise inherit).
- **Prose Hygiene:** Never use em-dashes in generated docs, walkthroughs, or slides (use commas, colons, parentheses, or ` - `).
- **Sandbox Note:** If `git commit` fails on `.git/index.lock` or localhost `curl` fails inside the sandbox, retry only that single command outside the sandbox.

## Competition Workflow
Combine native Antigravity commands with bundled Vibe Games skills in sequence:
1. **30-Min Sprint Mode (`sprint`, default for <=45m)**: `/vibe-brief` (batched 5-decision card + continuous `01_BRIEF` through `04_SLICES` with 2 slices) -> Slice 1 `/goal` -> Slice 2 `/swarm` (no `monitor`, same-family effort rule, unified `/vibe-e2e` verifier into `docs/evidence/`) -> `/vibe-deck-html` (fast CDP capture + `deck-auditor` + GitHub Pages).
2. **2 to 3h Competition Mode (`full`)**: `/vibe-brief full` (Phase A) -> `/plan` + `/vibe-brief` (Phase B, 3 slices) -> Slice 1 `/goal` -> Slices 2 and 3 `/swarm` (fast API/unit/build verifiers) -> T-45m hard feature freeze -> `/vibe-e2e` -> `/vibe-deck-html` -> publish `docs/` to GitHub Pages (`main:/docs`).

## Open Knowledge Format (OKF) Outputs
All generated documentation, reports, and knowledge artifacts under `docs/` MUST conform to Open Knowledge Format (OKF) as a self-contained bundle:
- **Mandatory Root Files**: Maintain `docs/index.md` (`type: bundle`, `id`, `name`, `description`, `version`, `stewards`, `tags`) and chronological `docs/log.md` (append an entry for every creation, revision, or deprecation).
- **YAML Frontmatter Integrity**: Every Markdown output file (`docs/01_BRIEF.md`, `docs/02_CUJ.md`, `docs/03_SPEC.md`, `docs/04_SLICES.md`, `docs/05_WALKTHROUGH.md`, and any domain entity files) MUST begin on line 1 with `---`-delimited YAML frontmatter containing `id` (matching the filename stem exactly, e.g. `id: 01_BRIEF` in `01_BRIEF.md`), `type`, `name`, and `description`.
- **Mandatory Subdirectory Indexing**: Every subdirectory under `docs/` that contains files (including `docs/evidence/`, `docs/deck/`, `docs/deck/assets/`, and any OKF domain subdirectories such as `datasets/`, `tables/`, `metrics/`, `computations/`, `policies/`, `references/joins/`, `attesters/`, `skills/`) MUST contain an `index.md` catalog listing all members with relative Markdown links and concise descriptions.
- **Strict Relative Linking & Join Naming**: All cross-document references (`related_tables`, `inputs`, `outputs`, `foreign_key`, `left_table`, `right_table`, and Markdown links/media) MUST use relative paths without leading slashes. Relational join files in `references/joins/` MUST use the `<left>___<right>.md` triple-underscore convention.
- **OKF Validation Gate**: Validate the `docs/` bundle with `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` and resolve all errors before finishing any documentation or release stage.

## Zero-Error Release Bar
Before cutting the pitch deck or submitting the project, confirm all release gates pass:
- Frontend and backend build cleanly with zero TypeScript, lint, or syntax errors.
- Unit, API, and `agents-cli eval run` suites pass on structured assertions.
- All CUJs in `docs/02_CUJ.md` pass via `vibe_browser` with **0 browser console errors** and **0 HTTP 5xx responses**.
- Evidence (`docs/evidence/*.png`, `docs/evidence/demo.mp4`) and `docs/deck/index.html` render cleanly at `1280x720` with zero overflow.
- All `docs/` outputs pass `python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs` with **0 errors** (valid YAML frontmatter, filename-matched `id`, subdirectory `index.md` catalogs, relative links, and updated `docs/log.md`).
- Visually audit all 9 rendered pitch deck PNGs with `deck-auditor` and fix any contrast, clipping, or overlap issues before pushing.
- Publish the final deck and verified evidence via GitHub Pages (`main:/docs`) and confirm keyboard (`ArrowRight`, `ArrowLeft`, `S`, `G`) and hash (`#slide-1`..`#slide-9`) navigation.
- Keep git history clean with atomic commits per verified slice and zero untracked temporary files.
