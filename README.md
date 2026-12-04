# Vibe Games Studio (`vibe-games-v2`)

An Antigravity (AGY) plugin for running time-boxed Vibe Games competitions where teams design, build, verify, and pitch **real-world web applications with built-in Gemini and ADK AI agent capabilities** (not video games).

Vibe Games Studio amplifies native Antigravity primitives (`run_workflow`, `/plan`, `/goal`, `/swarm`) rather than replacing them, works consistently across **Antigravity 2.0 Hub** and the **`agy` CLI**, keeps all workflow and subagent specialists aligned to your active chat model via `model: inherit`, and ships with a live 2D **Christmas Stage** UI sidecar that visualizes every active agent, subagent, workflow specialist, and swarm worker in real time.

## 1. One-Time Machine Setup (Before Event Day)

Run these steps once on your macOS or Linux machine before the event:

### Step A: Clone and Bootstrap the Plugin

```bash
git clone https://github.com/sapientcoffee/vibe-games-v2.git
cd vibe-games-v2
./bootstrap.sh
```

Useful bootstrap flags:
- `./bootstrap.sh --yes`: Auto-confirm base system dependency installs (`CONFIRM_INSTALL=1` for Node.js/`npx` and `uv`/`uvx`).
- `./bootstrap.sh --skip-auth`: Skip the `agents-cli info` check during unattended setup.

`./bootstrap.sh` idempotently verifies `node`, `uv`, `agents-cli`, the 7 official `google-agents-cli-*` skills, `ffmpeg`, `gh`, `gcloud`, system Chrome/Chromium (used by `scripts/capture_deck.mjs`), and Playwright, installs the plugin, and validates it strictly.

Confirm the plugin is registered and active:

```bash
agy plugin list
```

### Step B: Optional Fast Playwright Setup (For 25-Second `/vibe-e2e` Runs)

Installing Playwright once lets `/vibe-e2e` execute a single headless script in ~25 to 45s instead of stepping interactively through MCP:

```bash
# Option 1: Python via uv
uv tool install playwright
playwright install chromium

# Option 2: Node global package
npm i -g playwright-core
npx playwright install chromium
```

### Step C: Configure Live Gemini Credentials and GitHub CLI

Configure at least one live model provider so Slice 1 auto-seeds a gitignored `backend/.env` and `/vibe-e2e` verifies Live Mode (`AC8`) automatically:

```bash
# Option 1: Vertex AI Application Default Credentials (recommended on GCP)
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="global"

# Option 2: Gemini API key (Google AI Studio)
export GEMINI_API_KEY="your-gemini-api-key"
```

Authenticate GitHub CLI for fast repo pushing and GitHub Pages pitch deck publishing:

```bash
gh auth login
gh auth status
```

## 2. 5-Minute Pre-Flight Checklist (Right Before the Clock Starts)

Complete these five quick actions before the timer starts:

1. **Create the empty target app repo + `origin` remote**:
   ```bash
   mkdir my-vibe-app
   cd my-vibe-app
   git init -b main
   git remote add origin https://github.com/<your-org-or-user>/my-vibe-app.git
   ```
   *(Or create and link it in one command: `gh repo create my-vibe-app --public --source=. --remote=origin`.)*
2. **Open the target repo in Antigravity Hub** and confirm `vibe-games-v2` is enabled (in CLI: `agy plugin enable vibe-games-v2`).
3. **Confirm the active chat model is set to Medium effort (not XHigh/Max) + enable Turbo mode** so builds and deck generation stay fast:
   - All 4 plugin subagents (`cuj-researcher`, `agent-architect`, `e2e-verifier`, `deck-auditor`) enforce `model: inherit`, so they stay on your active chat model automatically (no silent downgrade to Flash, no slow escalation to High/XHigh).
   - Slice 2 `/swarm` calls `swarm(action="models")` automatically to keep coding authors on your active model and pin `verifier` to a same-family `Low` effort variant when available.
   - **Result**: Configure the model picker once before kickoff and never touch it mid-sprint.
4. **Temporarily disable unrelated global documentation or indexing plugins before a timed sprint** so they do not inject extra `index.md` files, validation scripts, or `../` links.
5. **Open the Christmas Stage side panel**: Click **Christmas Stage** in the Antigravity Hub side panel (or run `node sidecars/christmas-stage/server.mjs` for a dedicated projector screen) so the audience sees every live agent transition.

## 3. 30-Minute Sprint Playbook (Default `sprint` Mode, ~19 to 22m Target)

### Option A (Recommended): `/vibe-sprint <app idea>` (1-Chat Hands-Free Autopilot)

Run an entire 30-minute Vibe Games sprint from **one single chat** in **~19 to 22 minutes** with zero copy-paste handoffs between windows, powered by Antigravity's native `run_workflow` tool (`scripts/vibe_sprint_workflow.py`):

1. **Open ONE chat** in Antigravity Hub on your target repo with your primary flagship model set to **Medium** effort, **Turbo** enabled, and the **Christmas Stage** panel open.
2. **Run `/vibe-sprint <your real-world app idea>`** and click through the 5 interactive `ask_question` scoping prompts (one at a time, with recommended choices pre-highlighted):
   ```text
   /vibe-sprint <describe your real-world agentic web app idea in 2 to 3 sentences>
   ```
3. **Hands off the keyboard**: Python deterministically drives all 5 phases while the live Hub workflow card ticks through **1. Research & Spec** (~2.5 to 3.5m: 3-way parallel `cuj-researcher` -> unified `Architect & Spec Writer`), **2. Slice 1 - Walking Skeleton** (~4.5 to 5.5m: parallel `Slice 1 Backend` + `Slice 1 Frontend` -> `Slice 1 Commit`), **3. Slice 2 - Parallel Build** (~4.5 to 5.5m: parallel `Backend Engineer` + `Frontend UI Engineer`), **4. Unified E2E Verification** (~3 to 3.5m: lean `verify_e2e.py` on bundled `scripts/playwright_e2e_harness.py` with automatic self-healing fix retry), and **5. Pitch Deck & Visual Audit** (~2.5 to 3.5m: poster-first `#slide-6` + 4s CDP capture + `Deck Auditor`), finishing with a built-in per-phase wall-clock benchmark table and local preview links (`docs/deck/index.html` and `docs/05_WALKTHROUGH.html`).
   - **Live demo tip**: Click any running agent card on the Hub workflow view (`CUJ Researcher - Domain & Personas`, `Architect & Spec Writer`, `Slice 1 Backend`, `Slice 1 Frontend`, `Backend Engineer`, `Frontend UI Engineer`, `E2E Verifier`, `Deck Auditor`) to show attendees live thoughts and tool calls in the right-hand panel while the Christmas Stage animates every specialist concurrently.

### Option B: Manual / Phase-by-Phase & Swarm Board Mode

Use the standalone skills below when you want manual phase control between fresh chats or want to specifically showcase the interactive `/swarm` message board UI:

#### Phase 1: Brief, CUJs, Contract Spec, and 2-Slice Plan (~3 to 4m)

In Chat 1, run:

```text
/vibe-brief <describe your real-world agentic web app idea in 2 to 3 sentences>
```

- The agent prompts **5 scoping decisions one at a time via `ask_question`** (persona, agent topology, grounding source, HITL gate, anti-scope), each with a recommended option, concrete alternatives, and `Other` for custom input.
- Click your choice (or type a custom answer) on each prompt.
- Parallel `cuj-researcher` + `agent-architect` (`model: inherit`) synthesize `docs/01_BRIEF.md`, `docs/02_CUJ.md`, `docs/03_SPEC.md` (<=120-line contract-only spec), and `docs/04_SLICES.md` (2 vertical slices) in one continuous pass, validate OKF, commit `docs/`, and print your ready-to-paste Slice 1 prompt (no separate `/plan` step).

#### Phase 2: Slice 1 Walking Skeleton (~7 to 8m)

Open **Fresh Chat 2** and paste the Slice 1 `/goal` prompt from Phase 1:

```text
/goal Implement Slice 1 from docs/04_SLICES.md and docs/03_SPEC.md: backend/ + frontend/ walking skeleton, inline SVG favicon in frontend/index.html, auto-seeded gitignored backend/.env when host credentials exist, GET /api/health with live_ready + provider, strict Vite CORS, M3 shell with Agent Activity Trace + AC9 error banner, live Gemini smoke test, prefix-safe builds/tests, and clean commit.
```

#### Phase 3: Slice 2 Features + Unified Playwright `/vibe-e2e` (~7 to 8m)

Open **Fresh Chat 3** and paste the Slice 2 `/swarm` prompt from `docs/04_SLICES.md`:

```text
/swarm Implement Slice 2 from docs/04_SLICES.md: call swarm(action="models") first; spawn parallel agent-backend (backend/) and frontend-ui (frontend/) on coordinator's inherited model (skip monitor worker); then run verifier (same-family Low effort if listed, else inherit) executing /vibe-e2e once via run_local_tests.py --e2e-cmd directly into docs/evidence/ (0 console errors, 0 HTTP 5xx, Fixture + AC8 Live Mode, 01..05.png, demo.mp4, docs/05_WALKTHROUGH.md and .html), validate OKF, and commit cleanly.
```

#### Phase 4: 9-Slide HTML Pitch Deck + GitHub Pages (~2.5 to 3m)

Open **Fresh Chat 4** and run:

```text
/vibe-deck-html Build docs/deck/index.html + docs/deck/walkthrough.html + docs/index.html redirect, capture all 9 slides in ~4s via scripts/capture_deck.mjs, visually audit all 9 PNGs with deck-auditor (model: inherit), fix any defects, validate OKF, commit, push to origin main, and enable GitHub Pages on main:/docs.
```

## 4. 2 to 3-Hour Competition Playbook (`full` Mode)

For longer competitions with deeper multi-slice iteration and a hard T-45m feature freeze:

1. **Phase A (Discovery & CUJs)**: Run `/vibe-brief full <idea>` (5 one-at-a-time `ask_question` scoping prompts + parallel `cuj-researcher` -> writes `docs/01_BRIEF.md` and `docs/02_CUJ.md`, then stops cleanly).
2. **Phase B (Spec & 3-Slice Plan)**: Run `/plan` in the same chat to invoke `agent-architect` (`model: inherit`) and produce `docs/03_SPEC.md` (<=120 lines) and `docs/04_SLICES.md` (3 slices).
3. **Slice 1 (Walking Skeleton)**: Open a fresh chat and run Slice 1 via `/goal`.
4. **Slice 2 (Core Features)**: Open a fresh chat and run Slice 2 via `/swarm` (fast API, unit, and build verifier only, ~30 to 45s; skip headless browser E2E here).
5. **Slice 3 (ADK Evals, Grounding & Polish)**: Open a fresh chat and run Slice 3 via `/swarm` (fast API/unit/eval/build verifier only) up to the **T-45m hard feature freeze**.
6. **Final E2E QA Gate**: Open a fresh chat and run `/vibe-e2e` once to verify all CUJs, capture `docs/evidence/01..05.png` and `demo.mp4`, generate `docs/05_WALKTHROUGH.{md,html}`, validate OKF, and commit.
7. **Pitch Deck & Publish**: Open a fresh chat and run `/vibe-deck-html` (`scripts/capture_deck.mjs` + `deck-auditor` + push to GitHub Pages `main:/docs`).
8. **Optional Cloud Run Deploy**: Run `/vibe-deploy-cloud-run` for a live public HTTPS app URL (always note the printed teardown command).

## 5. Stage & Troubleshooting Cheat Sheet

### On-Stage Controls & Demo Hygiene
- **Deck Keyboard Controls**:
  - `ArrowRight` / `Space` / `PageDown`: Next slide (`#slide-1`..`#slide-9` hash routing)
  - `ArrowLeft` / `PageUp`: Previous slide
  - `S`: Toggle Speaker Notes drawer
  - `G`: Toggle 9-slide Overview Grid (`Escape` closes overlays)
  - `T`: Toggle Google Cloud Light / Dark presentation theme
- **Fixture vs. Live Mode Toggle on Stage**:
  - Start live judging in **Live Mode** (`APP_MODE=live`) when `GET /api/health` reports `"live_ready": true`.
  - If venue Wi-Fi stalls or model latency spikes on stage, flip the header toggle to **Fixture Mode** (`APP_MODE=fixture`) for instant deterministic replay with identical Agent Activity Trace output.
- **Instant Offline Deck Backup**:
  - If GitHub Pages lags or venue Wi-Fi drops, open `file://<repo-path>/docs/deck/index.html` directly in Chrome; every CSS, JS, image, video, and `./walkthrough.html` link is 100% self-contained and offline-ready.

### Quick Recovery Troubleshooting
- **Live credentials missing or `live_ready: false`**: Export `GOOGLE_CLOUD_PROJECT` (and run `gcloud auth application-default login`) or export `GEMINI_API_KEY`, update gitignored `backend/.env`, restart the backend, and confirm `GET /api/health` returns `"live_ready": true`.
- **GitHub Pages 404 or stale build**: Verify `docs/index.html` (redirect to `./deck/`) and `docs/deck/index.html` are pushed on `main`, and re-check Pages status via `gh api repos/<owner>/<repo>/pages`. If Pages CDN takes 60 to 90s to propagate, present from `file://<repo-path>/docs/deck/index.html` immediately.
- **Port already in use (`EADDRINUSE`) for Christmas Stage**: Pass a custom port:
  ```bash
  node sidecars/christmas-stage/server.mjs --port 4500
  ```
- **`agents-cli` not found on `PATH`**: Add `$HOME/.local/bin` to `PATH`, re-run `./scripts/ensure_agents_cli.sh`, and confirm with `agents-cli info`.
- **Validate plugin after local edits**:
  ```bash
  agy plugin validate --strict .
  ```

## Live Christmas Stage UI

`vibe-games-v2` includes the **`christmas-stage`** UI Sidecar (`sidecars/christmas-stage/`): a self-contained, zero-dependency 2D animated canvas view showing every active agent, subagent, and swarm worker across the competition lifecycle.

### Opening in Antigravity 2.0 Hub

When `vibe-games-v2` is enabled in Antigravity 2.0 Hub, the sidecar starts automatically and exposes two built-in views:
- **AuxPane view (`"Christmas Stage"`)**: Compact side-panel view (`/`), responsive down to `420x780` with a vertical split between the Workshop Stage and the Coffee Shop.
- **Full Sidebar view (`"Christmas Stage (Full)"`)**: Full-screen widescreen layout (`/?mode=projector`), ideal for a dedicated monitor or presentation screen.

### Launching Standalone Projector Mode (`agy` CLI)

```bash
node sidecars/christmas-stage/server.mjs --project /path/to/my-vibe-app
```

- Projector view: `http://127.0.0.1:4321/?mode=projector`
- Standard view: `http://127.0.0.1:4321/`
- Pin via URL query: `http://127.0.0.1:4321/?project=/path/to/my-vibe-app` (or use the top-bar project picker / **Pin Path** control; pins persist across both AuxPane and Full Sidebar views)
- Demo preview mode: `http://127.0.0.1:4321/?mode=projector&demo=1`

### Telemetry Architecture

- **Read-Only Telemetry Hooks (`scripts/log_stage_event.mjs`)**: Registered in `hooks.json` for `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, and `Stop` (<40ms, always exits `0` with `{"decision":"allow"}` for `PreToolUse` and `{}` for all other events). Resolves each conversation (and git worktrees / child subagents via `rootConversationId`) to its canonical `projectRoot`, captures `update_focus` / `update_steps` / in-flight tool timers, and writes atomic per-agent JSON + `events.jsonl` to both `~/.gemini/vibe-games-v2-state` and `PLUGIN_DATA`.
- **Project-Pinned Stage & Swarm Aggregation (`sidecars/christmas-stage/server.mjs`)**: Strictly sandbox-safe; aggregates all conversations and matched swarms belonging to the pinned project, inspects actual workspace deliverables (`docs/01_BRIEF.md` through `docs/deck/index.html`, plus optional `.vibe-stage.json`) for real stage completion, and merges live tool activity with swarm `members.json` and `board.jsonl`.

## What Is Bundled

### Rules (`rules/`)
- **`rules/AGENTS.md`**: Always-on competition engineering standards covering React/Vite + ADK architecture, visible Agent Activity / Tool-Call Trace panels, dual-mode live + fixture testability, prefix-safe single commands, inline SVG favicons, auto-seeded gitignored `backend/.env`, same-family swarm model effort rules, Open Knowledge Format (OKF) documentation outputs, and the zero-error release bar.

### Custom Subagents (`agents/`)
| Subagent | Model | Purpose |
| :--- | :--- | :--- |
| `cuj-researcher` | `inherit` | Parallel domain workflow researcher producing structured pain points, failure modes, and measurable `AC1..ACN` acceptance criteria. |
| `agent-architect` | `inherit` | Designs lean `<=120`-line contract-only Gemini / ADK agent specs, typed tool signatures, trace keys, HITL approvals, and eval fixtures. |
| `e2e-verifier` | `inherit` (`inheritMcp: true`) | Runs builds, tests, `agents-cli eval run`, and fast single-script Playwright (or hardened `vibe_browser` fallback) CUJ verification with strict zero-error gating. |
| `deck-auditor` | `inherit` | Visually audits rendered `1280x720` slide PNGs (`slide-1.png`..`slide-9.png`) for overflow, contrast, overlap, and readability. |

### Native Building-Block Skills & Scripts

#### Competition Workflow Skills (`skills/vibe-*`)
| Skill | Role in the Competition |
| :--- | :--- |
| `vibe-sprint` | Single-chat, hands-free 30-minute sprint autopilot powered by native `run_workflow` (`scripts/vibe_sprint_workflow.py`): 5 one-at-a-time `ask_question` scoping prompts, then deterministic execution across Phases 1 to 5 with parallel fan-outs, self-healing E2E and visual-audit retries, and per-phase timing benchmarks. |
| `vibe-bootstrap` | Verifies `node`, `uv`, `agents-cli`, the 7 official ADK skills, Chrome/Chromium, Playwright, `vibe_browser` MCP, `gh auth status`, and Gemini/Vertex credentials. |
| `vibe-brief` | Prompts 5 scoping decisions one at a time via `ask_question` and produces OKF `docs/01_BRIEF.md` through `docs/04_SLICES.md` in either default 30-min `sprint` mode (2 slices, zero `/plan` overlap) or 2 to 3h `full` mode (3 slices). |
| `vibe-e2e` | Runs clean build, unit/API tests, `agents-cli eval run`, fast single-script Playwright CUJ verification via `scripts/run_local_tests.py --e2e-cmd` (with hardened `vibe_browser` fallback), screenshot capture, `docs/evidence/demo.mp4`, and `docs/05_WALKTHROUGH.{md,html}`. |
| `vibe-deck-html` | Generates a self-contained Google Cloud-themed 9-slide `1280x720` HTML pitch deck (light default + `T` dark toggle, branded for Rob Edwards / SapientCoffee) at `docs/deck/index.html`, `docs/deck/walkthrough.html`, and `docs/index.html`, captures PNGs in ~4s via `scripts/capture_deck.mjs`, audits with `deck-auditor`, and publishes to GitHub Pages `main:/docs`. |

#### Native Engineering Skills (`skills/vibe-*`)
| Skill | Capability |
| :--- | :--- |
| `vibe-adk-agent` | Clean-room patterns for Python ADK / Gemini agents, typed tools, `GET /api/health` (`live_ready` + `provider`), auto-seeded gitignored `backend/.env`, SSE trace streams, dual-mode fixtures (`APP_MODE=live\|fixture`), and `agents-cli eval`. |
| `vibe-ui-m3` | Material 3 Expressive React + Vite UI scaffolding, mandatory inline SVG favicon, accessible component patterns, light/dark theming, and bundled `m3-tokens.css` design tokens. |
| `vibe-voice-live` | Real-time Gemini Live voice and multimodal chat UX using short-lived, server-minted ephemeral tokens (never exposing raw API keys to the browser). |
| `vibe-deploy-cloud-run` | Packages and deploys full-stack ADK web applications to Google Cloud Run with `/api/health`, strict CORS, secret-safe env configuration, and teardown commands. |

#### Native Utility Scripts (`scripts/`)
| Script | Purpose |
| :--- | :--- |
| `scripts/vibe_sprint_workflow.py` | Deterministic 5-phase `run_workflow` orchestrator invoked by `/vibe-sprint` (~19 to 22m target), coordinating parallel research + unified spec writer, parallel Slice 1 (`Slice 1 Backend` + `Slice 1 Frontend`), parallel Slice 2, self-healing Playwright E2E, audited 9-slide HTML pitch deck, and wall-clock benchmarks. |
| `scripts/playwright_e2e_harness.py` | Reusable `VibeE2EHarness` Playwright context manager handling `1280x720` headless Chromium, console/pageerror/HTTP 5xx capture, `snap()`, `record_ac()`, `assert_clean()`, automatic `0.8s` leading-frame trim + H.264 `demo.mp4` transcoding, and JSON scorecard output. |
| `scripts/ensure_agents_cli.sh` | Idempotently installs or verifies `node`/`npx`, `uv`/`uvx`, `agents-cli` (`google-agents-cli`), and all 7 official `google-agents-cli-*` skills. |
| `scripts/run_local_tests.py` | Local full-stack E2E harness (`--pre-cmd`, `--e2e-cmd`) that boots backend + frontend, waits for `/api/health`, runs Playwright/CUJ checks, and tears down servers cleanly. |
| `scripts/capture_deck.mjs` | Zero-dependency Node 22+ CDP script that captures all 9 slides at `1280x720` in ~4s and audits console errors, media loads, and `S`/`G`/`Escape` overlays. |
| `scripts/md2html.py` | Converts Markdown walkthrough reports (`docs/05_WALKTHROUGH.md`) into standalone offline HTML files with embedded assets. |
| `scripts/validate_okf.py` | Validates Open Knowledge Format (OKF) bundles under `docs/` for YAML frontmatter, filename-matched `id`, subdirectory `index.md` catalogs, relative links, and `log.md`. |
| `scripts/check_env.sh` | Fast (<150ms), read-only `SessionStart` preflight check for `agents-cli` and the 7 official ADK skills. |
| `scripts/log_stage_event.mjs` | Read-only telemetry hook (<40ms, always exits `0` with `{}`) feeding live agent stage transitions to the Christmas Stage UI sidecar. |

### MCP Server, Hooks, and UI Sidecar
- **`mcp_config.json`**: Registers `vibe_browser`, an isolated headless Chromium MCP server (`--isolated --headless=true --no-usage-statistics --no-performance-crux`) named specifically to avoid colliding with built-in browser configs.
- **`hooks.json`**:
  - `vibe-env-check` (`SessionStart`): Runs `./scripts/check_env.sh` (pure bash, <150ms, read-only) to warn if `agents-cli` or the 7 official ADK skills are missing.
  - `christmas-stage-telemetry` (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`): Runs `node ./scripts/log_stage_event.mjs --event <Event>` (read-only telemetry observer, <40ms, always exits `0`).
- **`sidecars/christmas-stage/`**: Zero-dependency Node.js HTTP server (`server.mjs`), manifest (`sidecar.json`), and procedural 2D HTML5 Canvas frontend (`index.html`, `styles.css`, `stage.js`).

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
