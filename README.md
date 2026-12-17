# Vibe Games Studio (`vibe-games-v2`)

<p align="center">
  <img src="assets/vibe-games-2-banner.jpg" alt="Vibe Games 2: The Agentic Government Challenge" width="760">
</p>

An Antigravity plugin for rapidly building, testing, and iterating on a 4-slice civic web app and MCP App plugin from a single `/vibe-sprint` chat.

## Quick Start

### 1. Install the plugin and warm local caches

```bash
git clone https://github.com/sapientcoffee/vibe-games-v2.git
cd vibe-games-v2

# Full 4-slice setup (Node, uv, agents-cli + 7 ADK skills, frontend & Python caches)
./bootstrap.sh --stage

# Verify registration
agy plugin list
```

*(Pass `--yes` to auto-confirm installs, or `--node-only` on legacy Node-only machines.)*

### 2. Configure Gemini credentials

Use Vertex AI ADC (recommended) or a Gemini API key:

```bash
# Option A: Vertex AI
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="global"

# Option B: Google AI Studio
export GEMINI_API_KEY="your-gemini-api-key"
```

### 3. Run a sprint

Open your target project folder in Antigravity Hub and run:

```text
/vibe-sprint <use case, personas, and real constraints>
```

## How `/vibe-sprint` Works

| Phase | What Happens | Checkpoint |
| :--- | :--- | :--- |
| **0. Kickoff** | Hardlinks pre-warmed caches, probes a working Gemini model into `.env` + `alberta-direct/.env`, and asks 1 quick scoping question. | Scope confirmed |
| **1. Plan** | Runs `cuj-researcher` (`include_cuj_research=true` default, or reuses existing `docs/CUJ_BLUEPRINT.md` from `/vibe-cuj`) to map real As-Is friction + Value Stream baselines -> To-Be Agentic CUJ, then locks `docs/SPEC.md` (`<= 90` lines), `docs/STATE_CONTRACT.json` (with deterministically normalized `value_stream` rollups via `scripts/vsm_metrics.py`), and a blank `docs/FEEDBACK.md`. | **HITL Plan Gate** (`plan_review.md`) before any code is written |
| **2. Parallel Build** | Builds all 4 slices concurrently and boots each service live as soon as its slice finishes, followed by a 3s DOM check and MCP verification. | **Interactive Testing Pause** with all servers running |
| **3. On-Demand Polish** | Test the app yourself and drop notes into `docs/FEEDBACK.md` (`[backend]`, `[adk]`, `[frontend]`, `[mcp]`). Resume with `polish` to apply fixes and reload only modified services. | Ready to demo |

## What Gets Built

| Slice | Path | Port / Surface | Role |
| :--- | :--- | :--- | :--- |
| **1. Backend Hub** | `backend/` | `http://127.0.0.1:8000` | Shared FastAPI state, `/api/health`, `/workflow/run`, `/consent/approve`, and 3-5 mocked ministry APIs with HTTP 403 consent guards. |
| **2. ADK 2.x Agent** | `alberta-direct/` | `http://127.0.0.1:8081` | Google ADK 2.x `Workflow` (`adk web`) using lazy `OpenAPIToolset` against `:8000/openapi.json` and native HITL confirmation callbacks. |
| **3. Citizen Portal** | `frontend/` | `http://127.0.0.1:3000` | Official Government of Alberta React 19 + Tailwind v4 UI (`Home` 3-stage research -> plan -> execute chat expanding to `40/60` split, plain-language time-saved strip, collapsible `Active Cases`, Citizen Approval Gate, appointment booking, printable paper forms with postal-wait transparency, 3-tab Receipts drawer with Sawtooth Value Stream Map, `Alt+R` Reset). |
| **4. MCP App Plugin** | `alberta-gov-plugin/` | `stdio` + `ui://` | Deliverable SEP-1865 Antigravity MCP App plugin synced to `:8000/workflow-state`. |

**Demo Mode vs. Live Mode:** The Citizen Portal header includes an explicit **`Demo | Live`** switch. **Demo Mode** runs offline from `docs/STATE_CONTRACT.json` with zero backend required. **Live Mode** talks directly to `:8000` and `:8081` and shows an explicit error banner if either service is unreachable (never silently faking live responses).

## Live Workshop View: Christmas Stage

The bundled **Christmas Stage** sidecar (`sidecars/christmas-stage/`) visualizes live agent progress, token usage, an interactive whiteboard, a manual stopwatch, and discovered local servers (`:3000`, `:8000`, `:8081`).

<p align="center">
  <img src="assets/christmas-stage-ui.jpg" alt="Vibe Games Christmas Stage UI sidecar" width="100%">
</p>

Open it inside Antigravity Hub via the **Vibe Games** side panel, or run it standalone for a second monitor / projector:

```bash
node sidecars/christmas-stage/server.mjs --project /path/to/your-app
# Standard: http://127.0.0.1:4321/  |  Projector: http://127.0.0.1:4321/?mode=projector
```

### How the Plugin UI Sidecar Works

Antigravity automatically spawns `sidecars/christmas-stage/server.mjs` as a local Node.js background process bound to `127.0.0.1` (declared in `sidecar.json`), aggregating lifecycle hooks, transcripts/swarms, project artifacts, and local dev server discovery into `GET /api/state` for the embedded UI and two-way conversation bridge:

<p align="center">
  <img src="assets/plugin-ui-architecture-sketch.png" alt="Antigravity Plugin UI architecture sketch showing how the Vibe Games Sidecar works" width="100%">
</p>

## Included Skills & Subagents

- **Primary workflows:** `/vibe-cuj` (standalone As-Is vs. To-Be Agentic CUJ discovery -> `docs/CUJ_BLUEPRINT.md`), `/vibe-sprint` (fast-demo 4-slice build & iteration loop with auto CUJ discovery)
- **Building blocks:** `vibe-ui-goa` (GoA themes, brand SVGs, scoped components), `vibe-adk-agent` (ADK 2.x patterns), `vibe-mcp-app` (SEP-1865 MCP App bundle & verification), `vibe-bootstrap` (machine check)
- **Optional standalone follow-ups:** `/vibe-e2e` (full Playwright E2E + `demo.mp4`), `/vibe-deploy-cloud-run`, `/vibe-voice-live` (Gemini Live voice), `/vibe-deck-html` (9-slide HTML recap deck), `/vibe-brief` (standalone research & spec)
- **Custom subagents:** `cuj-researcher` (As-Is bureaucratic friction & To-Be Agentic CUJ blueprint researcher), `agent-architect` (lean specs, visual contracts, and slice planning)
- **No-plugin fallback:** See [`STAGE_PLAYBOOK.md`](STAGE_PLAYBOOK.md) for manual prompts on stock Antigravity.

## Useful Commands

```bash
# Probe working Gemini model & seed polyglot caches (never prints secrets)
node scripts/probe_gemini_env.mjs --seed-polyglot --write-env .env --also-write-env alberta-direct/.env

# Inspect, reload, or stop detached preview servers (:3000, :8000, :8081)
python3 scripts/live_preview.py status
python3 scripts/live_preview.py reload
python3 scripts/live_preview.py stop

# Verify local caches and plugin manifest
./scripts/prewarm_cache.sh --check
agy plugin validate --strict .
```

## License

Copyright 2026 Google LLC. Licensed under the [Apache License, Version 2.0](LICENSE).
