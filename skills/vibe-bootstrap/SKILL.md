---
name: vibe-bootstrap
description: >-
  Bootstraps and verifies the Vibe Games Studio toolchain on a fresh machine,
  confirming google-agents-cli, the 7 official ADK skills, vibe_browser headless
  MCP connectivity, GitHub CLI auth, and Gemini or Vertex AI credentials.
---

# Vibe Bootstrap

Use this skill at the start of a Vibe Games session (or whenever the `SessionStart` hook flags missing prerequisites) to prepare a fresh macOS or Linux machine for building real-world web applications with built-in Gemini and ADK AI agent capabilities.

## Step 1: Run the Plugin Bootstrapper

Resolve and execute the bundled `bootstrap.sh` script in this priority order:

1. `${PLUGIN_ROOT}/bootstrap.sh`
2. `~/.gemini/config/plugins/vibe-games-v2/bootstrap.sh`
3. Relative to this skill directory: `../../bootstrap.sh`

Run interactively (or pass `--yes` for non-interactive setup, or `--skip-auth` to defer interactive credential login):

```bash
"${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/bootstrap.sh" --yes
```

If `bootstrap.sh` is unavailable in the current environment, fall back directly to the ADK installer script (`${PLUGIN_ROOT}/scripts/ensure_agents_cli.sh`, `~/.gemini/config/plugins/vibe-games-v2/scripts/ensure_agents_cli.sh`, or `../../scripts/ensure_agents_cli.sh`) with `CONFIRM_INSTALL=1`.

## Step 2: Verify `google-agents-cli` and Official ADK Skills

1. Confirm `agents-cli` is installed and shows valid model/provider configuration:

```bash
agents-cli info
```

2. Confirm all 7 official public `google-agents-cli-*` skills (`workflow`, `adk-code`, `scaffold`, `eval`, `deploy`, `publish`, `observability`) are installed under `~/.agents/skills/` (or workspace `.agents/skills/`), specifically including `google-agents-cli-workflow/SKILL.md`:

```bash
ls -1 ~/.agents/skills/google-agents-cli-*/SKILL.md
for s in workflow adk-code scaffold eval deploy publish observability; do
  test -f "$HOME/.agents/skills/google-agents-cli-${s}/SKILL.md" && echo "OK: google-agents-cli-${s}" || echo "MISSING: google-agents-cli-${s}"
done
```

Expected result: all 7 official `google-agents-cli-*` skills (`google-agents-cli-workflow`, `google-agents-cli-adk-code`, `google-agents-cli-scaffold`, `google-agents-cli-eval`, `google-agents-cli-deploy`, `google-agents-cli-publish`, `google-agents-cli-observability`) exist and their `SKILL.md` files are readable.

## Step 3: Verify `vibe_browser` Headless MCP Connectivity

Perform a lightweight smoke check through the bundled `vibe_browser` MCP server to confirm headless Chrome starts cleanly with zero errors:

1. Call a lightweight `vibe_browser` tool (for example, list open pages or open `data:text/html,<h1>vibe_browser ready</h1>` and inspect the page title or snapshot).
2. Confirm the call succeeds without launch errors.
3. If `vibe_browser` fails to start, verify `node` and `npx` are on `PATH`, confirm a Chromium/Chrome binary is available, and check that `mcp_config.json` is active in the enabled plugin.

## Step 4: Verify Publishing Auth and Model Credentials

Check both GitHub publishing credentials and Gemini / Vertex AI runtime credentials:

1. **GitHub CLI (required for repo push and GitHub Pages pitch deck publishing)**:

```bash
gh auth status
```

If unauthenticated, guide the user to run `gh auth login`.

2. **Gemini or Vertex AI Credentials**:
   Confirm at least one of these authentication paths is configured:
   - **Gemini API key**: `GEMINI_API_KEY` is set in the shell environment (or project `.env`).
   - **Vertex AI on Google Cloud**: `GOOGLE_CLOUD_PROJECT` is set, `GOOGLE_CLOUD_LOCATION=global` is configured, and Application Default Credentials are active (`gcloud auth application-default print-access-token >/dev/null`).

3. **Optional Competition Utilities (non-blocking)**:
   Check availability of `uv`, `uvx`, `ffmpeg`, and `gcloud`. Report any missing optional tool with a single-line install hint rather than failing the bootstrap check.

## Step 5: Report Readiness and Pre-Competition Checklist

Summarize verification results in a concise status table (`Check`, `Status`, `Notes / Next Action`), then display this pre-competition operator checklist:

- [ ] **Enable `auto` mode**: Press `Shift+Tab` in `agy` CLI so `/goal` and `/swarm` execute autonomously without repetitive permission prompts.
- [ ] **Pre-allow local dev and browser automation**: Pre-allow `localhost` / `127.0.0.1` requests and `vibe_browser/*` MCP tools for uninterrupted E2E testing and deck screenshots.
- [ ] **Confirm env discipline**: Keep `MODEL_ID` configurable via `.env` + `.env.example` (never hardcode model names) and default `GOOGLE_CLOUD_LOCATION=global`.
- [ ] **Start scoping**: Launch native `/grill-me` (capped at 5 to 6 questions) and then invoke `/vibe-brief` to generate `docs/01_BRIEF.md` through `docs/04_SLICES.md`.
