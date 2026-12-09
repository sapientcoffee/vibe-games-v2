---
name: vibe-bootstrap
description: >-
  Bootstraps and verifies the Vibe Games Studio toolchain on a fresh machine,
  confirming google-agents-cli, the 7 official ADK skills, pre-warmed Alberta
  Civic frontend & Python uv/Playwright caches, GitHub CLI auth, and Gemini or
  Vertex AI credentials.
---

# Vibe Bootstrap

Use this skill during one-time machine setup (or whenever the `SessionStart` hook flags missing prerequisites) to prepare a macOS or Linux workstation for building, visually auditing, verifying, and pitching real-world Alberta Civic web applications with built-in Gemini 4 and ADK AI agent capabilities.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`).

## Step 1: Run the Bundled Plugin Bootstrapper (Works Directly from Installed AGY Plugin)

You do **not** need a cloned copy of `vibe-games-v2` on disk - every script is bundled inside the installed plugin itself. Resolve `<plugin_dir>` in this exact priority order:

1. **Two directories above this `SKILL.md` file** (`<path-of-this-SKILL.md>/../..`) - always points to the active installed AGY plugin location (whether installed via Plugin Manager, marketplace, or `~/.gemini/config/plugins/vibe-games-v2`).
2. `${PLUGIN_ROOT}` (if set in the environment).
3. `~/.gemini/config/plugins/vibe-games-v2`.

Run the bundled bootstrapper directly from `<plugin_dir>` (pass `--stage --yes --skip-plugin-install` for full ADK 2.x + MCP App + Frontend pre-warming; `--node-only` only on legacy Next.js-only laptops; `--skip-auth` to defer credential checks; or `--skip-prewarm` to skip cache warming):

```bash
"<plugin_dir>/bootstrap.sh" --stage --yes --skip-plugin-install
```

*(Note: Because `ensure_agents_cli.sh` and `prewarm_cache.sh` download packages and write to `~/.agents/skills`, `~/.local/bin`, and `~/.cache/vibe-games-v2`, run this single command with `BypassSandbox: true` if the sandbox blocks network or `~/.cache` writes.)*

`bootstrap.sh` installs the plugin, reports availability (non-blocking) for `node`, `uv`, `agents-cli`, `agy`, `ffmpeg`, `gh`, `gcloud`, system Chrome/Chromium, and Playwright, probes Gemini/Vertex credentials via `scripts/probe_gemini_env.mjs`, AND runs `scripts/prewarm_cache.sh` to pre-download:
- **Frontend & MCP App UI Stack (npm cache + `~/.cache/vibe-games-v2/fe-kit`)**: React 19, Vite, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`, `mermaid`, `vite-plugin-singlefile`, `@modelcontextprotocol/ext-apps`, self-hosted `@fontsource-variable/{public-sans,ibm-plex-sans,newsreader,jetbrains-mono}`, and MIT-licensed `@abgov/design-tokens` so Slice 3 (`frontend/`) and Slice 4 (`alberta-gov-plugin/ui/`) install and bundle offline in seconds.
- **Backend, ADK 2.x, MCP & E2E Stack (`uv` wheel cache + Playwright Chromium)**: `fastapi`, `uvicorn`, `pydantic`, `python-dotenv`, `httpx`, `pytest`, `mcp`, `fastmcp`, `google-genai`, `google-adk[gcp,otel-gcp]`, `a2a-sdk`, `playwright`, and the Chromium browser binary used by `capture_ui_audit.py` and `playwright_e2e_harness.py`.
- **Optional Stage65 Next.js Fallback Stack (`~/.cache/vibe-games-v2/stage65-kit`)**: Next.js, React 19, TypeScript, Tailwind CSS v4 + `@tailwindcss/postcss`, `@google/genai`, `zod`, `framer-motion`, `lucide-react`, `clsx`, and `tailwind-merge` for opt-in `nextjs_genai` sprints.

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

## Step 3: Verify Fast Playwright and Optional Stitch MCP

1. **Confirm Fast Playwright & 3s DOM Sanity Capture**:
   If Step 2 reported Playwright Chromium as cold, run:
   ```bash
   "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/prewarm_cache.sh" --backend-only
   ```
2. **Optional Google Stitch MCP Check**:
   If the `stitch` MCP server is enabled in Antigravity, note its availability for optional design-system syncing (with automatic zero-stall local fallback if Stitch is not active).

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

Summarize verification results in a concise status table (`Tool / Check`, `Status`, `Notes / Next Action`) covering `node`, `uv`, `agents-cli`, `ffmpeg`, `gh`, Chrome/Chromium, Playwright, Frontend/Backend pre-warmed caches, optional `stitch` MCP, and live credentials.

Then display this **5-Minute Pre-Flight Checklist (Right Before the Clock Starts)**:

- [ ] **Create empty target app repo + remote**: Run `git init -b main` and `git remote add origin <repo-url>` (or `gh repo create <name> --public --source=. --remote=origin`) so pushing and standalone follow-ups work in one command.
- [ ] **Configure Antigravity Hub once**: Open the target repo in Antigravity Hub, select your primary flagship model, and enable **Turbo** mode.
- [ ] **Open Vibe Games**: Click the native `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` pill (or toggle it in the Antigravity Hub side panel) for the live stage monitor, local server discovery (`:3000`, `:8000`, `:8081`), token tally, and manual stopwatch.
- [ ] **Launch the Fast-Demo Workflow**:
  - **Primary Autopilot (`polyglot_adk_mcp`)**: Run `/vibe-sprint <use case & personas>` (Lean Contract Lock `docs/SPEC.md` + `docs/STATE_CONTRACT.json` -> **HITL Plan Review Gate** -> 4 parallel isolated slices `backend/:8000 || alberta-direct/:8081 || frontend/:3000 (Demo + Live) || alberta-gov-plugin/ ui://` with progressive live boot + 3s DOM check -> **Interactive Testing Checkpoint** -> on-demand `docs/FEEDBACK.md` polish).
  - **Standalone Follow-Ups (Outside `/vibe-sprint`)**: Run `/vibe-e2e`, `/vibe-deploy-cloud-run`, `/vibe-deck-html`, `/vibe-voice-live`, or `/vibe-brief` explicitly whenever needed afterward.
