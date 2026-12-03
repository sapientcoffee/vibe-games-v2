---
name: vibe-bootstrap
description: >-
  Bootstraps and verifies the Vibe Games Studio toolchain on a fresh machine,
  confirming google-agents-cli, the 7 official ADK skills, vibe_browser headless
  MCP connectivity, GitHub CLI auth, and Gemini or Vertex AI credentials.
---

# Vibe Bootstrap

Use this skill during one-time machine setup (or whenever the `SessionStart` hook flags missing prerequisites) to prepare a macOS or Linux workstation for building, verifying, and pitching real-world web applications with built-in Gemini and ADK AI agent capabilities.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`).

## Step 1: Run the Plugin Bootstrapper

Resolve and execute the bundled `bootstrap.sh` script in this priority order:

1. `${PLUGIN_ROOT}/bootstrap.sh`
2. `~/.gemini/config/plugins/vibe-games-v2/bootstrap.sh`
3. Relative to this skill directory: `../../bootstrap.sh`

Run non-interactively (or add `--skip-auth` to defer credential checks):

```bash
"${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/bootstrap.sh" --yes
```

`bootstrap.sh` reports availability (non-blocking) for `node`, `uv`, `agents-cli`, `ffmpeg`, `gh`, `gcloud`, system Chrome/Chromium (used by `scripts/capture_deck.mjs`), and Playwright (Node or Python + Chromium cache).

If `bootstrap.sh` is unavailable in the current environment, run `scripts/ensure_agents_cli.sh --yes` directly.

## Step 2: Verify Plugin, `agents-cli`, and Official ADK Skills

Run each check as a single prefix-safe command:

1. Confirm `vibe-games-v2` is installed and enabled:
   ```bash
   agy plugin list
   ```
2. Confirm `agents-cli` is installed and shows valid provider/model configuration:
   ```bash
   agents-cli info
   ```
3. Confirm the 7 official public `google-agents-cli-*` skills (`workflow`, `adk-code`, `scaffold`, `eval`, `deploy`, `publish`, `observability`) are present:
   ```bash
   ls -1 ~/.agents/skills/google-agents-cli-*/SKILL.md
   ```
   *(Note: Bundled `vibe-adk-agent/SKILL.md` is the primary ADK contract reference during sprints so missing optional skills never block `/vibe-brief`.)*

## Step 3: Verify `vibe_browser` MCP and Optional Fast Playwright E2E

1. **Optional 25-Second Playwright E2E Setup (Recommended Before Event Day)**:
   Install Playwright once so `/vibe-e2e` runs on the fast single-script Playwright path (~25 to 45s):
   - Python/uv path: `uv tool install playwright` followed by `playwright install chromium`
   - Node path: `npm i -g playwright-core` followed by `npx playwright install chromium`
2. **Verify `vibe_browser` Headless MCP Fallback**:
   Call a lightweight `vibe_browser` tool (`list_pages` or `new_page` on `data:text/html,<h1>vibe_browser ready</h1>`) and confirm headless Chromium launches cleanly with zero errors.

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

Summarize verification results in a concise status table (`Tool / Check`, `Status`, `Notes / Next Action`) covering `node`, `uv`, `agents-cli`, `ffmpeg`, `gh`, Chrome/Chromium, Playwright, `vibe_browser`, and live credentials.

Then display this **5-Minute Pre-Flight Checklist (Right Before the Clock Starts)**:

- [ ] **Create empty target app repo + remote**: Run `git init` and `git remote add origin <repo-url>` (or `gh repo create <name> --public --source=. --remote=origin`) so Phase 4 GitHub Pages publishing works in one command.
- [ ] **Configure Antigravity Hub once**: Open the target repo in Antigravity Hub, select your primary flagship model at **Medium** effort, and enable **Turbo** mode. (`model: inherit` keeps all 4 subagents on your active model automatically, and Slice 2 `/swarm` handles worker effort pinning automatically, so you never need to touch the model picker mid-sprint.)
- [ ] **Open Christmas Stage**: Toggle the **Christmas Stage** plugin side panel in Antigravity Hub for live audience viewing.
- [ ] **Start the clock**:
  - **30-Minute Sprint Autopilot (Recommended, 1-chat hands-free)**: Run `/vibe-sprint <your real-world app idea>` and reply `"accept defaults"` (or tweak 1 to 2 items) on the single batched 5-decision card; `run_workflow` then executes Phases 1 to 5 end to end with live agent cards and timing benchmarks.
  - **Manual / Swarm Board Sprint Mode**: Run `/vibe-brief <your real-world app idea>`, then step manually through `/goal`, `/swarm`, `/vibe-e2e`, and `/vibe-deck-html`.
  - **2 to 3-Hour Competition (`full` mode)**: Run `/vibe-brief full <your real-world app idea>`, then `/plan` after Phase A.
