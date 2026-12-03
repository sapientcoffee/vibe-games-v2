# Vibe Games Studio (`vibe-games-v2`)

An Antigravity (AGY) plugin for running time-boxed Vibe Games competitions where teams design, build, verify, and pitch **real-world web applications with built-in Gemini and ADK AI agent capabilities** (not video games).

Vibe Games Studio amplifies native Antigravity commands (`/grill-me`, `/plan`, `/goal`, `/swarm`) rather than replacing them, works consistently across **Antigravity 2.0 Hub** and the **`agy` CLI**, and ships with a live 2D **Christmas Stage** UI sidecar that visualizes every active agent, subagent, and swarm worker in real time.

## Fresh-Install Quick Start

Clone the repository and run the idempotent one-command bootstrapper:

```bash
git clone https://github.com/sapientcoffee/vibe-games-v2.git
cd vibe-games-v2
./bootstrap.sh
```

Useful bootstrap flags:
- `./bootstrap.sh --yes`: Auto-confirm base system dependency installation (`CONFIRM_INSTALL=1` for Node.js/`npx` and `uv`/`uvx`).
- `./bootstrap.sh --skip-auth`: Skip interactive `agents-cli info` auth checks during unattended setup.

What `./bootstrap.sh` does:
1. Runs `scripts/ensure_agents_cli.sh` to install or verify `node`/`npx`, `uv`/`uvx`, `agents-cli` (`google-agents-cli`), and all 7 official `google-agents-cli-*` skills in `~/.agents/skills/`.
2. Installs the plugin via `agy plugin install .` (or links it into `~/.gemini/config/plugins/vibe-games-v2` if `agy` is not yet on `PATH`).
3. Checks optional competition tools (`ffmpeg`, `gh`, `gcloud`, Playwright Chromium) and prints concise install hints for anything missing.
4. Best-effort installs optional companion plugins (`gemini-api` and `github`) when `agy` is available.
5. Runs `agy plugin validate --strict .` and prints a pre-competition readiness summary.

### Pre-Competition Checklist

Before starting the competition timer, run these quick checks:

```bash
agy plugin validate --strict .
agents-cli info
```

1. **Confirm auth and default model**: Verify `agents-cli info` succeeds against your `GEMINI_API_KEY` or Vertex AI ADC setup.
2. **Run `/vibe-bootstrap` in your project workspace**: Confirms `agents-cli`, the 7 official ADK skills, `vibe_browser` MCP connectivity, and `gh auth status`.
3. **Enable `auto` mode in `agy` CLI**: Press `Shift+Tab` inside `agy` to switch to `auto` mode for uninterrupted build and test loops.
4. **Pre-allow competition tools and origins**: Allow `localhost` / `127.0.0.1` and `vibe_browser/*` MCP tools so E2E verification runs smoothly without prompt interruptions.
5. **Hub and CLI Parity**: Manage the plugin via Antigravity 2.0 Hub Customizations or `agy plugin enable vibe-games-v2` / `agy plugin disable vibe-games-v2`.

## Stage-by-Stage Competition Playbook

`vibe-games-v2` supports two structured cadences from kickoff to live pitch:
- **30-Min Sprint Mode (`sprint`, default for <=45m, ~20 to 23m target)**: Batched 5-decision discovery card in `/vibe-brief` -> parallel `cuj-researcher` + `agent-architect` (`flash`) writing `01_BRIEF.md` through `04_SLICES.md` in one continuous pass (2 slices, zero `/plan` overlap) -> Slice 1 `/goal` (walking skeleton, inline SVG favicon, auto-seeded gitignored `backend/.env`, `/api/health` with `live_ready`) -> Slice 2 `/swarm` (no `monitor`, unified `/vibe-e2e` verifier saving directly into `docs/evidence/`) -> `/vibe-deck-html` (~4s CDP capture via `scripts/capture_deck.mjs` + `deck-auditor` + GitHub Pages).
- **2 to 3h Competition Mode (`full`)**: `/grill-me` + `/vibe-brief` (Phase A) -> `/plan` + `/vibe-brief` (Phase B, 3 slices) -> Slice 1 `/goal` -> Slices 2 and 3 `/swarm` (fast API/unit/build verifiers) -> T-45m hard feature freeze -> `/vibe-e2e` -> `/vibe-deck-html` -> publish to `main:/docs`.

| Stage | Native Command + Skill | Primary Outputs | Goal |
| :--- | :--- | :--- | :--- |
| **0. Preflight** | `/vibe-bootstrap` | Verified toolchain & auth | Confirm `agents-cli info`, 7 ADK skills, `vibe_browser`, and `gh auth status`. |
| **1. Ideate & Spec** | `/vibe-brief` (`sprint`) or `/grill-me` + `/plan` (`full`) | `docs/index.md`, `docs/log.md`, `docs/01_BRIEF.md`..`04_SLICES.md` | Batched 5-decision card, parallel `flash` research & architecture (`<=120`-line contract-only spec), and slice prompts. |
| **2A. Build (Slice 1)** | `/goal` (fresh chat) | Walking skeleton + `/api/health` | Ship skeleton, inline SVG favicon, auto-seeded gitignored `backend/.env`, fixture mode, Agent Trace, and live smoke call. |
| **2B. Build (Slice 2+)** | `/swarm` (fresh chat) | Full features & polish | Fan out disjoint ownership across `@agent-backend`, `@frontend-ui`, and `@verifier` (skip `monitor` on <15m waves). |
| **3. E2E QA** | `/vibe-e2e` | `docs/evidence/*.png`, `demo.mp4`, `05_WALKTHROUGH.{md,html}` | Run clean build, unit/API tests, `agents-cli eval run`, and single-script Playwright (or `vibe_browser`) CUJs with 0 errors. |
| **4. Deck & Ship** | `/vibe-deck-html` + GitHub Pages | `docs/deck/index.html`, `docs/index.html`, live URL | Generate 9-slide `1280x720` HTML pitch deck, capture PNGs in ~4s via `scripts/capture_deck.mjs`, audit with `deck-auditor`, and publish to `main:/docs`. |

## Live Christmas Stage UI

`vibe-games-v2` includes the **`christmas-stage`** UI Sidecar (`sidecars/christmas-stage/`): a self-contained, zero-dependency 2D animated canvas view showing every active agent, subagent, and swarm worker across the competition lifecycle.

### Opening in Antigravity 2.0 Hub

When `vibe-games-v2` is enabled in Antigravity 2.0 Hub, the sidecar starts automatically and exposes two built-in views:
- **AuxPane view (`"Christmas Stage"`)**: Compact side-panel view (`/`), responsive down to `420x780` with a clean vertical split between the Workshop Stage and the Coffee Shop.
- **Full Sidebar view (`"Christmas Stage (Full)"`)**: Full-screen widescreen layout (`/?mode=projector`), ideal for a dedicated monitor or presentation screen.

### Launching Standalone Projector Mode (`agy` CLI)

When running from the `agy` terminal CLI (or presenting on an external projector), launch the local HTTP server directly:

```bash
node sidecars/christmas-stage/server.mjs
```

Open the projector view in any browser:
- Projector view: `http://127.0.0.1:4321/?mode=projector`
- Standard view: `http://127.0.0.1:4321/`
- Custom port: `node sidecars/christmas-stage/server.mjs --port 4500` (also honors `ANTIGRAVITY_SIDECAR_WEB_PORT` and `PORT`; always binds strictly to `127.0.0.1`)

### Demo Mode

To preview the full animated showcase before live agents start running:
- Open `http://127.0.0.1:4321/?demo=1` (or `http://127.0.0.1:4321/?mode=projector&demo=1`), or
- Click the **`Demo Mode`** toggle in the top toolbar.

Demo Mode runs a looping 45-second choreographed showcase across all 5 stages (Ideate, Plan, Build, E2E QA, and Deck & Ship) with characters walking through the archway, working at desks with live speech bubbles, firing confetti bursts on completion, and heading back to warm up by the fireplace.

### What the Scene Shows

The 2D canvas connects two cozy festive rooms through an arched doorway:
- **Christmas Workshop Stage (5 Workstations)**:
  1. **Ideate**: Corkboard pinned with sticky notes and idea cards.
  2. **Plan**: Angled blueprint drafting desk with schematic rolls.
  3. **Build**: Dual-monitor coding station with animated code lines.
  4. **E2E QA**: Verification console with blinking status LEDs and waveform screen.
  5. **Deck & Ship**: Presentation podium with slide screen and gift-wrapped launch box.
- **`"Cocoa & Code"` Open-Fireplace Coffee Shop**:
  - Centerpiece rustic stone open fireplace with garland, stockings, glowing embers, crackling multi-layered flames, drifting sparks, and warm pulsing firelight.
  - Fireside velvet armchairs, bistro tables, and a steaming brass espresso counter where idle and waiting agents warm their hands and sip hot cocoa until their next assignment wakes them.
- **Interactive Controls**: Toggle **`Show Standby Crew`** or **`Snow`** in the toolbar, watch the bottom live event ticker, and click any character on the canvas to open the inspect card (with role, model, current stage, activity, and a direct **Open Conversation** action inside AGY Hub).

### How Live Telemetry and Swarm Enrichment Work

- **Read-Only Telemetry Hooks (`scripts/log_stage_event.mjs`)**: Registered in `hooks.json` for `SessionStart`, `PreToolUse`, `PostToolUse`, and `Stop`. The hook executes in under 40ms, always outputs `{}`, always exits `0` (never blocking tools or interfering with `/goal` or `/swarm`), writes lock-free per-agent atomic JSON files to `agents/<safeId>.json`, and appends compact JSON lines to `events.jsonl` under `PLUGIN_DATA` (falling back to `~/.gemini/vibe-games-v2-state/`, while `server.mjs` remains backward-compatible with legacy `live_state.json`). Agents inactive for more than 25 seconds automatically transition to `idle` and walk back to the fireside.
- **Best-Effort Swarm Enrichment (`sidecars/christmas-stage/server.mjs`)**: Strictly sandbox-safe (no `disable_sandbox`, wrapped in `try/catch`). When AGY brain directories are readable, `/api/state` enriches live telemetry with active swarm rosters from `members.json` and recent `@mention` messages from `board.jsonl`, merging live tool activity with swarm worker states (`working`, `mentions`, `any`). When no live session is active, the 5 default crew regulars wait cozily in the coffee shop in `standby` mode.

## What Is Bundled

### Rules (`rules/`)
- **`rules/AGENTS.md`**: Always-on competition engineering standards covering React/Vite + ADK architecture, visible Agent Activity / Tool-Call Trace panels, dual-mode live + deterministic fixture testability, `.env` `MODEL_ID` hygiene, strict Vite CORS origins, `/api/health`, Open Knowledge Format (OKF) documentation outputs, and the zero-error release bar.

### Custom Subagents (`agents/`)
| Subagent | Model | Purpose |
| :--- | :--- | :--- |
| `cuj-researcher` | `flash` | Parallel domain workflow researcher producing structured pain points, failure modes, and measurable `AC1..ACN` acceptance criteria. |
| `agent-architect` | `flash` | Designs lean `<=120`-line contract-only Gemini / ADK agent specs, typed tool signatures, trace keys, HITL approvals, and eval fixtures. |
| `e2e-verifier` | `inherit` (`inheritMcp: true`) | Runs builds, tests, `agents-cli eval run`, and headless `vibe_browser` CUJ verification with strict zero-error gating. |
| `deck-auditor` | `flash` | Visually audits rendered `1280x720` slide PNGs (`slide-1.png`..`slide-9.png`) for overflow, contrast, overlap, and readability. |

### Native Building-Block Skills & Scripts

#### Competition Workflow Skills (`skills/vibe-*`)
| Skill | Role in the Competition |
| :--- | :--- |
| `vibe-bootstrap` | Verifies `agents-cli`, the 7 official ADK skills, `vibe_browser` MCP, `gh auth status`, and Gemini/Vertex credentials. |
| `vibe-brief` | Pairs with `/grill-me` and `/plan` to produce `docs/01_BRIEF.md`, `docs/02_CUJ.md`, `docs/03_SPEC.md`, and `docs/04_SLICES.md` (with ready-to-paste `/goal` and `/swarm` prompts and a T-45m cutline). |
| `vibe-e2e` | Runs clean build, unit/API tests, `agents-cli eval run`, headless CUJ verification via `vibe_browser` and `scripts/run_local_tests.py` (0 console errors, 0 HTTP 5xx), screenshot capture, and `docs/evidence/demo.mp4` recording. |
| `vibe-deck-html` | Generates a self-contained 9-slide `1280x720` HTML pitch deck at `docs/deck/index.html` from `assets/deck-template.html`, renders slide PNGs, visually audits them with `deck-auditor`, and prepares GitHub Pages deployment. |

#### Native Engineering Skills (`skills/vibe-*`)
| Skill | Capability |
| :--- | :--- |
| `vibe-adk-agent` | Clean-room patterns for Python ADK / Gemini agents, typed tools, structured JSON outputs, SSE trace streams, dual-mode fixtures (`APP_MODE=live\|fixture`), and `agents-cli eval`. |
| `vibe-ui-m3` | Material 3 Expressive React + Vite UI scaffolding, accessible component patterns, light/dark theming, and bundled `m3-tokens.css` design tokens. |
| `vibe-voice-live` | Real-time Gemini Live voice and multimodal chat UX using short-lived, server-minted ephemeral tokens (never exposing raw API keys to the browser). |
| `vibe-deploy-cloud-run` | Packages and deploys full-stack ADK web applications to Google Cloud Run with `/api/health`, strict CORS, and secret-safe env configuration. |

#### Native Utility Scripts (`scripts/`)
| Script | Purpose |
| :--- | :--- |
| `scripts/ensure_agents_cli.sh` | Idempotently installs or verifies `node`/`npx`, `uv`/`uvx`, `agents-cli` (`google-agents-cli`), and all 7 official `google-agents-cli-*` skills. |
| `scripts/run_local_tests.py` | Local full-stack E2E harness (`--pre-cmd`, `--e2e-cmd`) that boots backend + frontend, runs Playwright/CUJ checks, captures screenshots and `demo.mp4`, and tears down servers cleanly. |
| `scripts/capture_deck.mjs` | Zero-dependency Node 22+ CDP script that captures all 9 slides at `1280x720` in ~4s and audits console errors, media loads, and `S`/`G`/`Escape` overlays. |
| `scripts/md2html.py` | Converts Markdown walkthrough reports (`docs/05_WALKTHROUGH.md`) into standalone offline HTML files with embedded assets. |
| `scripts/validate_okf.py` | Validates Open Knowledge Format (OKF) bundles under `docs/` for YAML frontmatter, filename-matched `id`, subdirectory `index.md` catalogs, relative links, and `log.md`. |
| `scripts/check_env.sh` | Fast (<150ms), read-only `SessionStart` preflight check for `agents-cli` and the 7 official ADK skills. |
| `scripts/log_stage_event.mjs` | Read-only telemetry hook (<40ms, always exits `0` with `{}`) feeding live agent stage transitions to the Christmas Stage UI sidecar. |

### MCP Server, Hooks, and UI Sidecar
- **`mcp_config.json`**: Registers `vibe_browser`, an isolated headless Chromium MCP server (`--isolated --headless=true --no-usage-statistics --no-performance-crux`) named specifically to avoid colliding with built-in browser configs.
- **`hooks.json`**:
  - `vibe-env-check` (`SessionStart`): Runs `./scripts/check_env.sh` (pure bash, <150ms, read-only) to warn if `agents-cli` or the 7 official ADK skills are missing.
  - `christmas-stage-telemetry` (`SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`): Runs `node ./scripts/log_stage_event.mjs` (read-only telemetry observer, <40ms, always exits `0` with `{}`).
- **`sidecars/christmas-stage/`**: Zero-dependency Node.js HTTP server (`server.mjs`), manifest (`sidecar.json`), and procedural 2D HTML5 Canvas frontend (`index.html`, `styles.css`, `stage.js`).

## Publishing the HTML Pitch Deck to GitHub Pages (`main:/docs`)

Once `/vibe-deck-html` has built `docs/deck/index.html` and copied verified evidence assets into `docs/deck/assets/`:

1. Commit and push your repository (create one quickly with `gh` if needed):
   ```bash
   git add docs/
   git commit -m "docs: publish Vibe Games pitch deck and E2E evidence"
   git push origin main
   ```
   *(If you do not have a remote yet: `gh repo create <project-name> --public --source=. --remote=origin --push`)*
2. Enable GitHub Pages from the `main` branch and `/docs` folder:
   ```bash
   gh api -X POST "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/pages" \
     -f "source[branch]=main" \
     -f "source[path]=/docs"
   ```
   *(Or in GitHub: **Settings -> Pages -> Build and deployment -> Deploy from a branch -> `main` / `/docs`**.)*
3. Open your live deck at `https://<owner>.github.io/<repo>/deck/` and verify keyboard controls:
   - `ArrowRight` / `ArrowLeft` (or URL hash `#slide-1`..`#slide-9`) to navigate slides
   - `S` to toggle speaker notes
   - `G` to open the 9-slide overview grid
4. **Offline Backup (`file://`)**: Because `docs/deck/index.html` is 100% self-contained with local relative paths to `docs/deck/assets/`, you can always open `file://<repo-path>/docs/deck/index.html` directly in Chrome if venue Wi-Fi drops during judging.

## Troubleshooting

- **Port already in use (`EADDRINUSE`) for Christmas Stage**: Pass a different port via CLI flag or env var:
  ```bash
  node sidecars/christmas-stage/server.mjs --port 4500
  ```
  Then open `http://127.0.0.1:4500/?mode=projector`.
- **`agents-cli` not found on `PATH`**: Ensure `~/.local/bin` is exported in your shell profile (`export PATH="$HOME/.local/bin:$PATH"`), then re-run `./scripts/ensure_agents_cli.sh` or `./bootstrap.sh` and verify with `agents-cli info`.
- **`vibe_browser` prompts or fails in headless runs**: Pre-allow `vibe_browser/*` MCP tools and `127.0.0.1` / `localhost` in `agy`, verify Node.js / `npx` is on `PATH`, and confirm Playwright Chromium is installed (`npx playwright install chromium`) if running `scripts/run_local_tests.py`.
- **Validate plugin after any local edits**:
  ```bash
  agy plugin validate --strict .
  ```

## License

Copyright 2026 Google LLC.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

See [LICENSE](LICENSE) for complete terms.
