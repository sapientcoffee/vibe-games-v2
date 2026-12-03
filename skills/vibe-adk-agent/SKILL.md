---
name: vibe-adk-agent
description: >-
  Builds, evaluates, and runs Google ADK agents inside Vibe Games web apps by
  bootstrapping google-agents-cli, routing each lifecycle stage to the 7
  official google-agents-cli-* skills, and enforcing non-negotiable FastAPI,
  CORS, env-config, fixture-mode, and eval hygiene rules.
---

# Vibe ADK Agent

Use this skill whenever you add or modify an AI agent backend built with Google Agent Development Kit (ADK) and `google-agents-cli`.

## Step 1: Ensure `google-agents-cli` and Official ADK Skills

Run the bundled installer script to verify `npx`, `uvx`, `agents-cli`, and the 7 official `google-agents-cli-*` skills. Resolve the script in priority order:

1. `${PLUGIN_ROOT}/scripts/ensure_agents_cli.sh`
2. `~/.gemini/config/plugins/vibe-games-v2/scripts/ensure_agents_cli.sh`
3. Relative to this skill directory: `../../scripts/ensure_agents_cli.sh`

```bash
SCRIPT="${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/ensure_agents_cli.sh"
if [ ! -x "$SCRIPT" ] && [ -x "../../scripts/ensure_agents_cli.sh" ]; then
  SCRIPT="../../scripts/ensure_agents_cli.sh"
fi
"$SCRIPT"
```

### Handling Exit Code `2` (Missing `node` or `uv`)

- Exit code `0`: Toolchain and all 7 official skills are ready.
- Exit code `2`: Base system dependencies (`node`/`npx` or `uv`/`uvx`) are missing and unattended system installation is disabled by default. **Stop and ask the user for explicit confirmation** before installing system packages.
- Only after the user confirms, re-run with `CONFIRM_INSTALL=1`:

```bash
CONFIRM_INSTALL=1 "$SCRIPT"
```

## Step 2: Route Each ADK Stage to the Official Skills

Never guess ADK APIs or boilerplate from memory when the installed skill pack provides the exact specification. Read the matching `SKILL.md` under `~/.agents/skills/` (or workspace `.agents/skills/`) before executing each stage:

| ADK Stage | Official Skill (`~/.agents/skills/<skill>/SKILL.md`) | When to Use |
| :--- | :--- | :--- |
| Planning & orchestration | `google-agents-cli-workflow` | Designing multi-step ADK flows, sub-agents, and end-to-end delivery plans |
| Project scaffolding | `google-agents-cli-scaffold` | Initializing a new ADK agent directory, `pyproject.toml`, and starter package |
| Agent & tool code | `google-agents-cli-adk-code` | Writing `Agent` / `LlmAgent` definitions, typed tools, structured outputs, callbacks, and session state |
| Evaluation & rubrics | `google-agents-cli-eval` | Authoring eval datasets, deterministic structured rubrics, and running `agents-cli eval run` |
| Production deployment | `google-agents-cli-deploy` | Packaging and deploying an ADK agent to Cloud Run or Agent Engine |
| Publishing & sharing | `google-agents-cli-publish` | Publishing or sharing a deployed agent via Agent Engine / registry workflows |
| Tracing & telemetry | `google-agents-cli-observability` | Inspecting tool-call traces, latency spans, and structured telemetry |

Quick verification that all 7 skills are readable:

```bash
ls -1 ~/.agents/skills/google-agents-cli-*/SKILL.md
```

## Step 3: Non-Negotiable ADK and Backend Rules

Apply every rule below to all Vibe Games ADK backends:

### 1. Environment-Driven Model Configuration & Auto-Seeded `backend/.env`
- Read `MODEL_ID` from `.env` (via `os.environ`) and document every variable in `.env.example`.
- Never hardcode model strings in committed Python or TypeScript source files.
- Default Vertex AI location to `GOOGLE_CLOUD_LOCATION=global`.
- **Auto-Seed Gitignored `backend/.env` in Slice 1**: Ensure `.env` is listed in `.gitignore`. Whenever live credentials exist in the host environment (`GOOGLE_CLOUD_PROJECT` with Vertex ADC, or `GEMINI_API_KEY`), Slice 1 MUST create a gitignored `backend/.env` populating `MODEL_ID=${MODEL_ID:-gemini-2.5-flash}` (only inside `.env`, never hardcoded in committed Python files) and the detected provider variables so Live Mode (`AC8`) runs automatically in E2E.

```dotenv
# .env.example
MODEL_ID=gemini-2.5-flash
APP_MODE=live
MAX_OUTPUT_TOKENS=4096
GOOGLE_CLOUD_LOCATION=global
# Provide either GEMINI_API_KEY or Vertex AI project credentials:
GEMINI_API_KEY=
GOOGLE_CLOUD_PROJECT=
GOOGLE_GENAI_USE_VERTEXAI=FALSE
```

### 2. Explicit Local Vite CORS Origins
- Pass explicit local development origins to ADK `get_fast_api_app`.
- Never use `allow_origins=["*"]` with credentials enabled.

```python
import os
from fastapi import FastAPI
from google.adk.cli.fast_api import get_fast_api_app

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]

app: FastAPI = get_fast_api_app(
    agents_dir=os.path.join(os.path.dirname(__file__), "agents"),
    allow_origins=ALLOWED_ORIGINS,
    web=False,
)
```

### 3. Cloud-Safe Health Endpoint (`live_ready` & `provider`)
- Expose `GET /api/health` returning `200 OK` JSON with `status`, `live_ready` (boolean), and `provider` (`"vertex" | "aistudio" | "fixture_only"`).
- Never expose `/healthz` or any path ending in `z` (reserved by Google Front End on Cloud Run).

```python
def detect_provider() -> tuple[bool, str]:
    use_vertex = os.getenv("GOOGLE_GENAI_USE_VERTEXAI", "").lower() in {"1", "true", "yes"}
    if use_vertex and os.getenv("GOOGLE_CLOUD_PROJECT"):
        return True, "vertex"
    if os.getenv("GEMINI_API_KEY"):
        return True, "aistudio"
    if os.getenv("GOOGLE_CLOUD_PROJECT"):
        return True, "vertex"
    return False, "fixture_only"


@app.get("/api/health")
def health() -> dict[str, object]:
    live_ready, provider = detect_provider()
    return {
        "status": "ok",
        "live_ready": live_ready,
        "provider": provider,
    }
```

### 4. Dual-Mode Execution (`APP_MODE=live|fixture`)
- Support `APP_MODE=live` for real Gemini / Vertex AI inference and `APP_MODE=fixture` for deterministic local development and automated E2E tests.
- In `fixture` mode, use fixed-seed deterministic fixtures that emit the exact same structured response schema and tool-trace events as `live` mode so UI tests and `vibe_browser` runs never flake on external network latency or model variance.

### 5. Deterministic Evals and Token Budgeting
- Score ADK evaluations (`agents-cli eval run`) on deterministic structured fields: expected tool calls, tool argument keys, grounded citation IDs, and valid JSON schema keys rather than brittle free-form prose similarity.
- Size `MAX_OUTPUT_TOKENS` generously (for example `4096` or higher for reasoning models) so thinking/reasoning tokens never truncate the final structured JSON reply.

```python
from google.genai import types

generate_config = types.GenerateContentConfig(
    max_output_tokens=int(os.getenv("MAX_OUTPUT_TOKENS", "4096")),
    temperature=0.2,
)
```

### 6. Local Smoke Test via `agents-cli`
- The installed CLI binary is `agents-cli` (with alias `google-agents-cli`). There is no `agents` binary.
- Smoke-test the agent directly before wiring the web frontend:

```bash
agents-cli info
agents-cli run ./agents/<agent_name> --prompt "Summarize your available tools as JSON."
```

### 7. Mandatory Teardown Command Next to Every Deployed URL
- Whenever an ADK agent or backend service is deployed to Cloud Run or Agent Engine, always print the exact teardown / cleanup command directly next to the live URL so resources can be deleted in one command after judging.

```bash
# Live URL: https://<service>-<hash>-uc.a.run.app
# Teardown:
gcloud run services delete <service> --region <region> --quiet
```
