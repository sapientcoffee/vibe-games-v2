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

## Step 2B: Tuned Production Scaffolding with `agents-cli create` (Fast & Sandbox-Safe)

When `architecture_track == "adk_agent"` and `agents-cli` is installed, scaffold `backend/` directly with `agents-cli create` instead of hand-writing ADK/Cloud Run boilerplate. Always pass `CI=1` (skips the 15-second `npx` skills-drift check inside sandboxes/offline environments) and `HOME=/tmp/vibe-acli-home` (gives Cookiecutter a writable replay directory inside the sandbox):

```bash
mkdir -p /tmp/vibe-acli-home
CI=1 HOME=/tmp/vibe-acli-home agents-cli create backend --agent adk --deployment-target cloud_run --prototype --yes --skip-checks --output-dir .
```

This generates production-ready Google Cloud primitives in ~5 to 7 seconds:
- `backend/app/agent.py` (ADK `Agent` + `App`) and `backend/app/fast_api_app.py` (FastAPI + ADK + A2A `/a2a/app` routes + OpenTelemetry hooks; auto-detected by `scripts/live_preview.py` and `scripts/run_local_tests.py`)
- `backend/Dockerfile`, `backend/agents-cli-manifest.yaml`, and `backend/deployment/terraform/single-project/` (Cloud Run, IAM, telemetry IaC; ready to graduate via `agents-cli scaffold enhance` and `agents-cli deploy`)
- `backend/tests/eval/` (`eval_config.yaml`, `datasets/`, and evaluation harness) plus `backend/uv.lock`

Immediately apply these 4 post-scaffold hardening edits so local dev, `GEMINI_API_KEY`, and deterministic fixture mode work cleanly without GCP ADC crashes:
1. **Replace template `MODEL` in `backend/app/agent.py`**: Replace the starter's hardcoded model string with `os.getenv("MODEL_ID")` (seeded in gitignored `backend/.env` as `gemini-4-neon`), attach `GenerateContentConfig(max_output_tokens=int(os.getenv("MAX_OUTPUT_TOKENS", "8192")), thinking_config=...)`, and export `SMOKE_PROMPT`.
2. **Guard GCP clients in `backend/app/fast_api_app.py`**: Wrap `google.auth.default()` and `google_cloud_logging.Client()` in `try/except Exception` so local `GEMINI_API_KEY` or offline fixture runs never crash on import. Gate `otel_to_cloud` behind `os.getenv("OTEL_TO_CLOUD", "").lower() in {"1", "true"}` and pass explicit local Vite CORS (`["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:15173", "http://127.0.0.1:15173"]`).
3. **Attach Vibe Games API routes to `app` with Structured SSE Error Recovery**: Register `GET /api/health` (`status`, `live_ready`, `provider`, `model_id`) and your domain `/api/*` + SSE trace routes directly on `app` in `backend/app/fast_api_app.py`. Always wrap live ADK SSE generators in `try/except Exception` so an upstream Vertex/Gemini `429 RESOURCE_EXHAUSTED` or transient error emits a structured `event: error\ndata: {"error": "...", "recoverable": true}\n\n` frame instead of dropping the ASGI stream or returning HTTP 502.
4. **Keep `backend/tests/eval/eval_config.yaml` fast & deterministic**: Score structured Python checks (tool calls invoked, schema keys, turn count) instead of slow/flaky prose LLM-as-judge calls, and always invoke evals with `CI=1` (`CI=1 agents-cli eval run`).

If `agents-cli` is unavailable on the host, fall back cleanly to writing `backend/pyproject.toml`, `backend/agents/<name>/agent.py`, and `backend/main.py` directly.

## Step 3: Non-Negotiable ADK and Backend Rules

Apply every rule below to all Vibe Games ADK backends:

### 1. Environment-Driven Gemini 4 Model Configuration & Auto-Seeded `backend/.env`
- Read `MODEL_ID` (and optional `FAST_MODEL_ID` / `THINKING_LEVEL`) from `.env` (via `os.environ`) and document every variable in `.env.example`.
- Never hardcode model strings in committed Python or TypeScript source files.
- Default to **`gemini-4-neon`** (frontier intelligence + fast end-to-end completion, 1M unified context window, `low|medium|high|xhigh` thinking levels) and optionally pair with **`gemini-4-hydrogen`** (`FAST_MODEL_ID`) for high-throughput or lightweight specialist sub-stages. Never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models.
- Default Vertex AI location to `GOOGLE_CLOUD_LOCATION=global`.
- **Auto-Seed Gitignored `backend/.env` in Slice 1**: Ensure `.env` is listed in `.gitignore`. Whenever live credentials exist in the host environment (`GOOGLE_CLOUD_PROJECT` with Vertex ADC, or `GEMINI_API_KEY`), Slice 1 MUST create a gitignored `backend/.env` populating `MODEL_ID=${MODEL_ID:-gemini-4-neon}`, `FAST_MODEL_ID=${FAST_MODEL_ID:-gemini-4-hydrogen}`, `THINKING_LEVEL=${THINKING_LEVEL:-medium}`, `MAX_OUTPUT_TOKENS=8192` (only inside `.env`, never hardcoded in committed Python files) and the detected provider variables so Live Mode (`AC8`) runs automatically in E2E.

```dotenv
# .env.example
MODEL_ID=gemini-4-neon
FAST_MODEL_ID=gemini-4-hydrogen
THINKING_LEVEL=medium
APP_MODE=live
MAX_OUTPUT_TOKENS=8192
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
    "http://localhost:15173",
    "http://127.0.0.1:15173",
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
        "model_id": os.getenv("MODEL_ID", "unset"),
    }
```

### 4. Dual-Mode Execution (`APP_MODE=live|fixture`)
- Support `APP_MODE=live` for real Gemini 4 / Vertex AI inference and `APP_MODE=fixture` for deterministic local development and automated E2E tests.
- In `fixture` mode, use fixed-seed deterministic fixtures that emit the exact same structured response schema and tool-trace events as `live` mode so UI tests and Playwright / `vibe_browser` runs never flake on external network latency or model variance.

### 5. Deterministic Evals, Thinking Levels, and Token Budgeting
- Score ADK evaluations (`agents-cli eval run`) on deterministic structured fields: expected tool calls, tool argument keys, grounded citation IDs, and valid JSON schema keys rather than brittle free-form prose similarity.
- **Gemini 4 Neon Thinking & Token Budget**: `gemini-4-neon` and `gemini-4-hydrogen` share a unified 1M-token window (input + thinking + output) and support `thinking_level` values `"low"`, `"medium"`, `"high"` (model default), and `"xhigh"` (note: `"minimal"` is NOT supported on Gemini 4 models). Size `MAX_OUTPUT_TOKENS` generously (`8192`+) so thinking tokens never truncate structured JSON output, and read `THINKING_LEVEL` from `.env` (`medium` or `low` for responsive live stage UX; `high` for deep analytical stages).

```python
import os
from google.genai import types

thinking_level = os.getenv("THINKING_LEVEL", "medium").strip().lower()
thinking_cfg = (
    types.ThinkingConfig(thinking_level=thinking_level)
    if thinking_level in {"low", "medium", "high", "xhigh"}
    else None
)

generate_config = types.GenerateContentConfig(
    max_output_tokens=int(os.getenv("MAX_OUTPUT_TOKENS", "8192")),
    temperature=0.2,
    thinking_config=thinking_cfg,
)
```

### 6. Multi-Stage (`SequentialAgent`) Instruction Hygiene & Generic Live Smoke Test
- Whenever building a `SequentialAgent` (or any multi-stage pipeline), every sub-agent instruction MUST explicitly:
  - State its stage number and role (for example: `"You are Stage 1 of 3 in an automated pipeline..."`).
  - Forbid refusing user prompts that mention downstream stages or overall workflow goals (e.g. `"Run dispatch..."`).
  - Forbid asking the user for confirmation or clarifying questions in chat turns (HITL sign-off belongs in the UI/lock endpoint, not mid-pipeline refusals).
  - Instruct the stage to immediately invoke its assigned tool(s) and write its structured result to `output_key`.
- Export a canonical `SMOKE_PROMPT` constant in `agent.py` (or `catalog.py`) built from real catalog IDs so both automated live smoke tests and manual `adk web` sessions exercise valid domain inputs.
- Always run the bundled generic live ADK smoke test before wiring the frontend and again during E2E verification. It auto-discovers `backend/agents/*/agent.py` (works for any ADK topology), runs `root_agent` through ADK `InMemoryRunner` (the same runtime as `adk web`), and fails if the model refuses, asks for confirmation, skips declared stage tools, or leaves `output_key` empty:

```bash
# Slice 1 / intermediate slice check (exits 0 as QUOTA_DEFERRED on 429 without multi-minute retry loops):
python3 "${PLUGIN_ROOT}/scripts/smoke_test_adk_agent.py" --backend-dir backend --soft-quota

# Final Phase 4 E2E gate:
python3 "${PLUGIN_ROOT}/scripts/smoke_test_adk_agent.py" --backend-dir backend
```

- Optional overrides when needed: `--soft-quota`, `--agent-dir backend/agents/<name>`, `--prompt "..."`, `--expect-tools tool_a,tool_b`, `--expect-contains marker`, `--json`, or `--require-live`.
- The installed CLI binary is `agents-cli` (with alias `google-agents-cli`). There is no `agents` binary. You can also inspect the toolchain with `agents-cli info`.

### 7. Mandatory Teardown Command Next to Every Deployed URL
- Whenever an ADK agent or backend service is deployed to Cloud Run or Agent Engine, always print the exact teardown / cleanup command directly next to the live URL so resources can be deleted in one command after judging.

```bash
# Live URL: https://<service>-<hash>-uc.a.run.app
# Teardown:
gcloud run services delete <service> --region <region> --quiet
```
