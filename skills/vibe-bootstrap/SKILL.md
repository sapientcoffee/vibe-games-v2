---
name: vibe-bootstrap
description: >-
  Bootstraps and verifies the Vibe Games Studio toolchain on a fresh machine,
  confirming google-agents-cli, the 7 official ADK skills, pre-warmed Alberta
  Civic frontend & Python uv/Playwright caches, vibe_browser headless MCP
  connectivity, GitHub CLI auth, and Gemini or Vertex AI credentials.
---

# Vibe Bootstrap

Use this skill during one-time machine setup (or whenever the `SessionStart` hook flags missing prerequisites) to prepare a macOS or Linux workstation for building, visually auditing, verifying, and pitching real-world Alberta Civic web applications with built-in Gemini 4 and ADK AI agent capabilities.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`).

## Step 1: Run the Plugin Bootstrapper (Includes Package Cache Pre-Warming)

Resolve and execute the bundled `bootstrap.sh` script in this priority order:

1. `${PLUGIN_ROOT}/bootstrap.sh`
2. `~/.gemini/config/plugins/vibe-games-v2/bootstrap.sh`
3. Relative to this skill directory: `../../bootstrap.sh`

Run non-interactively (pass `--stage` for fast `<10s` Node-only Next.js stage laptop setup, `--skip-auth` to defer credential checks, or `--skip-prewarm` to skip cache warming):

```bash
"${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/bootstrap.sh" --yes
```

`bootstrap.sh` installs the plugin, reports availability (non-blocking) for `node`, `uv`, `agents-cli`, `ffmpeg`, `gh`, `gcloud`, system Chrome/Chromium, and Playwright, probes Gemini/Vertex credentials via `scripts/probe_gemini_env.mjs`, AND runs `scripts/prewarm_cache.sh` to pre-download:
- **Stage65 Next.js Stack (`~/.cache/vibe-games-v2/stage65-kit`)**: Next.js, React 19, TypeScript, Tailwind CSS v4 + `@tailwindcss/postcss`, `@google/genai`, `zod`, `framer-motion`, `lucide-react`, `clsx`, and `tailwind-merge` so Phase 0 can hardlink `node_modules` in `<1s`.
- **Frontend Craft Stack (npm cache + `~/.cache/vibe-games-v2/fe-kit`)**: React 19, Vite, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`, self-hosted `@fontsource-variable/{public-sans,ibm-plex-sans,newsreader,jetbrains-mono}`, and MIT-licensed `@abgov/design-tokens` (Government of Alberta CSS tokens) so `2h` Slice 1 installs in seconds via `--prefer-offline`.
- **Backend & E2E Stack (`uv` wheel cache + Playwright Chromium)**: `fastapi`, `uvicorn`, `pydantic`, `python-dotenv`, `httpx`, `pytest`, `google-genai`, `google-adk[gcp,otel-gcp]`, `a2a-sdk`, `playwright`, and the Chromium browser binary used by `capture_ui_audit.py` and `playwright_e2e_harness.py`.

If `bootstrap.sh` is unavailable in the current environment, run `scripts/ensure_agents_cli.sh --yes` followed by `scripts/prewarm_cache.sh`.

## Step 2: Verify Plugin, Pre-Warmed Caches, `agents-cli`, and Official ADK Skills

Run each check as a single prefix-safe command:

1. Confirm `vibe-games-v2` is installed and enabled:
   ```bash
   agy plugin list
   ```
2. Confirm frontend npm craft cache, Python `uv` wheel cache, and Playwright Chromium cache are warm:
   ```bash
   "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/prewarm_cache.sh" --check
   ```
3. Confirm `agents-cli` is installed and shows valid provider/model configuration:
   ```bash
   agents-cli info
   ```
4. Confirm the 7 official public `google-agents-cli-*` skills (`workflow`, `adk-code`, `scaffold`, `eval`, `deploy`, `publish`, `observability`) are present:
   ```bash
   ls -1 ~/.agents/skills/google-agents-cli-*/SKILL.md
   ```
   *(Note: Bundled `vibe-adk-agent/SKILL.md` is the primary ADK contract reference during sprints so missing optional skills never block `/vibe-brief`.)*

## Step 3: Verify `vibe_browser` MCP, Stitch MCP (Optional), and Fast Playwright

1. **Confirm Fast Playwright & UI Audit Capture**:
   If Step 2 reported Playwright Chromium as cold, run:
   ```bash
   "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/prewarm_cache.sh" --backend-only
   ```
2. **Verify `vibe_browser` Headless MCP Fallback**:
   Call a lightweight `vibe_browser` tool (`list_pages` or `new_page` on `data:text/html,<h1>vibe_browser ready</h1>`) and confirm headless Chromium launches cleanly with zero errors.
3. **Optional Google Stitch MCP Check**:
   If the `stitch` MCP server is enabled in Antigravity, note its availability so `/vibe-sprint` can optionally generate a visual reference mockup alongside `docs/03B_DESIGN.md` (with automatic zero-stall local fallback if Stitch is not active).

## Step 4: Verify Publishing Auth and Model Credentials

Check both GitHub publishing credentials and Gemini / Vertex AI runtime credentials:

1. **GitHub CLI (required for `git push` and GitHub Pages pitch deck publishing)**:
   ```bash
   gh auth status
   ```
   If unauthenticated, guide the user to run `gh auth login`.

2. **Gemini or Vertex AI Credentials**:
   Confirm at least one live authentication path is active so Slice 1 auto-seeds a gitignored `backend/.env` and `/vibe-e2e` runs Live Mode (`AC8`) automatically:
   - **Vertex AI ADC**: `gcloud auth application-default login` with `GOOGLE_CLOUD_PROJECT` exported and `GOOGLE_CLOUD_LOCATION=global`.
   - **Gemini API key**: `GEMINI_API_KEY` exported in the shell environment.

## Step 5: Report Readiness and 5-Minute Pre-Flight Checklist

Summarize verification results in a concise status table (`Tool / Check`, `Status`, `Notes / Next Action`) covering `node`, `uv`, `agents-cli`, `ffmpeg`, `gh`, Chrome/Chromium, Playwright, Frontend/Backend pre-warmed caches, `vibe_browser`, optional `stitch` MCP, and live credentials.

Then display this **5-Minute Pre-Flight Checklist (Right Before the Clock Starts)**:

- [ ] **Create empty target app repo + remote**: Run `git init -b main` and `git remote add origin <repo-url>` (or `gh repo create <name> --public --source=. --remote=origin`) so Phase 5 GitHub Pages publishing works in one command.
- [ ] **Configure Antigravity Hub once**: Open the target repo in Antigravity Hub, select your primary flagship model at **Medium** effort, and enable **Turbo** mode. (`model: inherit` keeps all 6 subagents - `cuj-researcher`, `agent-architect`, `rubric-judge`, `ui-auditor`, `e2e-verifier`, `deck-auditor` - aligned automatically, while `run_workflow` fans out the 5-way `rubric-judge` panel on `flash` for speed.)
- [ ] **Open Vibe Games**: Click the native `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` pill (or toggle it in the Antigravity Hub side panel) for the unified 5-stage monitor (`Ideate -> Plan -> Build -> Audit & Polish -> Demo Ready`), local server discovery, token tally, and manual stopwatch.
- [ ] **Launch the Unified Workflow**:
  - **Primary Autopilot**: Run `/vibe-sprint <winning group & personas>` (time-agnostic Next.js App Router + `@google/genai` + `zod` + `framer-motion` workflow: Contract Lock + 5-way `rubric-judge` Plan Review -> Track A Mock-First UI live on `:3000` || Track B Live Gemini Agent hot-enable -> 6-way `ui-auditor || 5x rubric-judge` Audit & Polish -> Demo Hardening + `docs/DEMO_SCRIPT.md`).
  - **Standalone Discovery / Manual Flow**: Run `/vibe-brief <use case>` for standalone research and contract specs (or follow `STAGE_PLAYBOOK.md` on stock Antigravity).
  - **Optional Standalone Follow-Ups (Outside `/vibe-sprint`)**: Run `/vibe-e2e`, `/vibe-deploy-cloud-run`, or `/vibe-deck-html` explicitly if needed afterward.
