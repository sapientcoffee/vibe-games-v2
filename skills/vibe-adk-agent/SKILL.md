---
name: vibe-adk-agent
description: >-
  Builds, evaluates, and runs Google ADK 2.x agents inside Vibe Games web apps
  by bootstrapping google-agents-cli, routing each lifecycle stage to the 7
  official google-agents-cli-* skills, and enforcing ADK 2.x Workflow,
  OpenAPIToolset, AgentTool search isolation, HITL confirmation callbacks,
  FastAPI CORS (:3000/:8080), env-config, fixture-mode, and eval hygiene rules.
---

# Vibe ADK Agent (ADK 2.x + Dynamic `OpenAPIToolset`)

Use this skill whenever you add or modify an AI agent backend built with Google Agent Development Kit (ADK 2.x) and `google-agents-cli` (Slice 2: `alberta-direct/` on port `8080` in the default `polyglot_adk_mcp` track, or `backend/` in standalone ADK builds).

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
| Planning & orchestration | `google-agents-cli-workflow` | Designing ADK 2.x `Workflow` graphs, planner/executor nodes, and delivery plans |
| Project scaffolding | `google-agents-cli-scaffold` | Initializing a new ADK agent directory (`alberta-direct/`), `pyproject.toml`, and starter package |
| Agent & tool code | `google-agents-cli-adk-code` | Writing `Workflow`, `LlmAgent`, `OpenAPIToolset`, `AgentTool`, `BuiltInPlanner`, callbacks, and session state |
| Evaluation & rubrics | `google-agents-cli-eval` | Authoring eval datasets, deterministic structured rubrics, and running `CI=1 agents-cli eval run` |
| Production deployment | `google-agents-cli-deploy` | Packaging and deploying an ADK agent to Cloud Run or Agent Engine |
| Publishing & sharing | `google-agents-cli-publish` | Publishing or sharing a deployed agent via Agent Engine / registry workflows |
| Tracing & telemetry | `google-agents-cli-observability` | Inspecting tool-call traces, latency spans, and structured telemetry |

Quick verification that all 7 skills are readable:

```bash
ls -1 ~/.agents/skills/google-agents-cli-*/SKILL.md
```

## Step 2B: Fast Sandbox-Safe Scaffolding into `alberta-direct/`

In the default `polyglot_adk_mcp` track, **Slice 1 owns `backend/` (`:8000`)** and **Slice 2 owns `alberta-direct/` (`:8080`)**. Scaffold `alberta-direct/` directly with `agents-cli create` passing `CI=1` (skips the 15-second `npx` skills-drift check inside sandboxes/offline environments) and `HOME=/tmp/vibe-acli-home` (gives Cookiecutter a writable replay directory inside the sandbox):

```bash
mkdir -p /tmp/vibe-acli-home
CI=1 HOME=/tmp/vibe-acli-home agents-cli create alberta-direct --agent adk --deployment-target cloud_run --prototype --yes --skip-checks --output-dir .
```

*(For standalone legacy builds where no separate shared FastAPI `backend/` exists, substitute `backend` for `alberta-direct`.)*

This generates production-ready Google Cloud primitives in ~5 to 7 seconds:
- `alberta-direct/app/agent.py` (ADK `Workflow` + `LlmAgent` + `App`) and `alberta-direct/app/fast_api_app.py` (FastAPI + ADK + A2A `/a2a/app` routes; auto-detected by `scripts/live_preview.py` on `:8080`)
- `alberta-direct/Dockerfile`, `alberta-direct/agents-cli-manifest.yaml`, and `alberta-direct/tests/eval/` (`eval_config.yaml`, `datasets/`, evaluation harness) plus `alberta-direct/uv.lock`

Immediately apply these 4 post-scaffold hardening edits so local dev, `GEMINI_API_KEY`, and deterministic fixture mode work cleanly without GCP ADC crashes:
1. **Replace template `MODEL` in `alberta-direct/app/agent.py`**: Read `os.getenv("MODEL_ID")` (seeded in gitignored `alberta-direct/.env` as `gemini-4-neon`), attach `BuiltInPlanner(thinking_config=ThinkingConfig(include_thoughts=True))` on `workflow_planner`, attach `GenerateContentConfig(max_output_tokens=int(os.getenv("MAX_OUTPUT_TOKENS", "8192")))`, and export `SMOKE_PROMPT`.
2. **Guard GCP clients in `alberta-direct/app/fast_api_app.py`**: Wrap `google.auth.default()` and `google_cloud_logging.Client()` in `try/except Exception` so local `GEMINI_API_KEY` or offline fixture runs never crash on import. Gate `otel_to_cloud` behind `os.getenv("OTEL_TO_CLOUD", "").lower() in {"1", "true"}` and whitelist `:3000`, `:8000`, `:8080`, and `:5173` CORS origins.
3. **Always run Slice 2 on port `8080`** (never default `:8000`, which belongs to Slice 1 `backend/server.py`!):
   - Interactive dev + API: `adk web --host 127.0.0.1 --port 8080` (or `adk api_server --port 8080` / `uvicorn app.fast_api_app:app --host 127.0.0.1 --port 8080`).
4. **Wave 1 Fast Path (Defer Evals & Exhaustive Unit Tests)**:
   - During `/vibe-sprint` Wave 1, keep Slice 2 strictly focused on: `agents-cli create` scaffold -> implement `Workflow` (`OpenAPIToolset` + HITL `before_tool_callback` + `after_tool_callback`) -> `python3 -m py_compile alberta-direct/app/agent.py` -> `smoke_test_adk_agent.py --backend-dir alberta-direct --soft-quota` -> boot `adk web --port 8080`.
   - Do **NOT** author exhaustive pytest unit test suites or run `agents-cli eval run` on the Wave 1 critical path. Move `CI=1 agents-cli eval run` (with 2 deterministic cases in `alberta-direct/tests/eval/eval_config.yaml`) to an optional post-demo step or `/vibe-e2e`.
   - **ADC Preservation**: Only override `HOME=/tmp/vibe-acli-home` for `agents-cli create`. Preserve the real `$HOME` and `GOOGLE_APPLICATION_CREDENTIALS` when running `smoke_test_adk_agent.py` or post-demo `CI=1 agents-cli eval run` (running outside the network sandbox if needed) so Vertex ADC does not fail with `DefaultCredentialsError`.

If `agents-cli` is unavailable on the host, fall back cleanly to writing `alberta-direct/pyproject.toml` and `alberta-direct/app/agent.py` directly.

## Step 3: Scenario-Agnostic ADK 2.x Architecture Rules

Apply every rule below so `alberta-direct/` works untouched across all 4 competition ballot persona groups:

### 1. Outer ADK 2.x `Workflow` Graph (Avoid Deprecated `SequentialAgent` / `ParallelAgent`)
- Build the outer graph with **`google.adk.workflow.Workflow`** (falling back cleanly only if an older ADK package is installed):
  - `START -> workflow_planner -> ministry_executor`
- **Node 1 (`workflow_planner`, `LlmAgent`)**:
  - Uses `BuiltInPlanner(thinking_config=types.ThinkingConfig(include_thoughts=True))` to stream visible reasoning (`thoughts[]`).
  - Parses user prompt, voice transcript, multimodal document upload, or proactive life-event webhook payload.
  - Calls `alberta_policy_researcher` wrapped inside **`AgentTool`** so `google_search` (targeting `site:alberta.ca` and `site:canada.ca`) is isolated from function calling and never triggers Gemini `400 INVALID_ARGUMENT` multi-tool conflicts.
  - Emits typed `output_schema=WorkflowPlan` saved to `session.state["workflow_plan"]` (`output_key="workflow_plan"`), classifying each step as `auto_api`, `requires_consent`, or `in_person_qr`.
- **Node 2 (`ministry_executor`, `LlmAgent`)**:
  - Reads `{workflow_plan?}` from session state.
  - Discovers active ministry endpoints **dynamically** via **`OpenAPIToolset`** pointed at `BACKEND_OPENAPI_URL` (default `http://127.0.0.1:8000/openapi.json`). **Never hardcode ministry-specific Python tool wrappers** in `agent.py`!
  - **Parallel-build safety**: Initialize `OpenAPIToolset` lazily (or fall back to a local OpenAPI schema / graceful stub if `:8000` is still starting during Wave 1 parallel builds) so `alberta-direct/` imports and passes unit/eval checks cleanly even before Slice 1 boots `:8000`.
  - **`before_tool_callback` (Native HITL Consent Gate)**: Intercept mutating tool prefixes (`update_`, `submit_`, `register_`, `apply_`, `disburse_`) and call `tool_context.request_confirmation(hint=..., payload={...})` with masked PII so execution pauses cleanly until the citizen approves (in the Web Portal or inside AGY chat via `approve_pending_action`).
  - **`after_tool_callback` (Audit Receipts & State Sync)**: Append timestamped confirmation IDs and payloads to `tool_context.state["audit_receipts"]` and POST to `http://127.0.0.1:8000/workflow-state` using the **exact** JSON envelope below (non-fatal if `:8000` is still booting) so Slice 2 passes on the first try with zero polish:

```json
{
  "audit_receipts": [
    {
      "receipt_id": "AB-2026-0001",
      "tool_name": "update_ahcip_coverage",
      "timestamp": "2026-12-08T16:00:00Z",
      "status": "completed",
      "policy_citation": "https://www.alberta.ca/ahcip-update-information",
      "execution_mode": "live",
      "initiated_by": "alberta-direct-adk"
    }
  ]
}
```
    *(Every receipt MUST include a valid `https://...` `policy_citation` URL, `execution_mode` (`"live"` or `"fixture"`), and `initiated_by`.)*
- **MCP Rule (`to_mcp_server()`)**: Whenever exposing ADK over MCP, wrap an **`LlmAgent`** (coordinator or `ministry_executor`), **NOT** the outer `Workflow` object directly!

### 2. Environment-Driven Gemini 4 Model Configuration & Auto-Seeded `.env`
- Read `MODEL_ID` (and optional `FAST_MODEL_ID` / `THINKING_LEVEL`) from `.env` (via `os.environ`) and document every variable in `.env.example`.
- Never hardcode model strings in committed Python or TypeScript source files.
- Default to **`gemini-4-neon`** (1M unified context window, `low|medium|high|xhigh` thinking levels; note `"minimal"` is NOT supported on Gemini 4) and optionally pair with **`gemini-4-hydrogen`** (`FAST_MODEL_ID`) for lightweight sub-stages. Never use deprecated `gemini-2.5-*`, `gemini-2.0-*`, or `gemini-1.5-*` models.
- Size `MAX_OUTPUT_TOKENS` generously (`8192`+) so thinking tokens never truncate structured `WorkflowPlan` JSON output.
- Default Vertex AI location to `GOOGLE_CLOUD_LOCATION=global`.

```dotenv
# .env.example
MODEL_ID=gemini-4-neon
FAST_MODEL_ID=gemini-4-hydrogen
THINKING_LEVEL=medium
APP_MODE=live
MAX_OUTPUT_TOKENS=8192
BACKEND_URL=http://127.0.0.1:8000
ADK_PORT=8080
GOOGLE_CLOUD_LOCATION=global
# Provide either GEMINI_API_KEY or Vertex AI project credentials:
GEMINI_API_KEY=
GOOGLE_CLOUD_PROJECT=
GOOGLE_GENAI_USE_VERTEXAI=FALSE
```

### 3. Explicit Local CORS Origins (Include `:3000` and `:8080`)
- Pass explicit local development origins to FastAPI / ADK `get_fast_api_app`.
- Never use `allow_origins=["*"]` with credentials enabled.

```python
ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:15173",
    "http://127.0.0.1:15173",
]
```

### 4. Cloud-Safe Health Endpoint (`live_ready` & `provider`)
- Expose `GET /api/health` returning `200 OK` JSON with `status`, `live_ready` (boolean), `agent_status` (`"ready"`), `provider` (`"vertex" | "aistudio" | "fixture_only"`), and `model_id`.
- Never expose `/healthz` or any path ending in `z` (reserved by Google Front End on Cloud Run).

### 5. Dual-Mode Execution (`APP_MODE=live|fixture`) & Live Smoke Test
- Support `APP_MODE=live` for real Gemini 4 / Vertex AI inference and `APP_MODE=fixture` for deterministic local development and automated E2E tests with 100% schema parity against `docs/STATE_CONTRACT.json`.
- Export a canonical `SMOKE_PROMPT` constant in `alberta-direct/app/agent.py` so both automated live smoke tests and manual `adk web` sessions exercise valid scenario inputs.
- Run the bundled generic ADK 2.x live smoke test (which auto-discovers `alberta-direct/app/agent.py`, introspects `Workflow` nodes, and treats `request_confirmation` HITL pauses as a valid PASS):

```bash
# Intermediate check (exits 0 as QUOTA_DEFERRED on 429 without multi-minute retry loops):
python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/smoke_test_adk_agent.py" --backend-dir alberta-direct --soft-quota

# Final Phase 4 Demo Hardening gate:
python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/smoke_test_adk_agent.py" --backend-dir alberta-direct
```

- The installed CLI binary is `agents-cli` (with alias `google-agents-cli`). There is no `agents` binary. Inspect the toolchain with `agents-cli info`.

### 6. Mandatory Teardown Command Next to Every Deployed URL
- Whenever an ADK agent or backend service is deployed to Cloud Run or Agent Engine, always print the exact teardown command directly next to the live URL:

```bash
# Live URL: https://<service>-<hash>-uc.a.run.app
# Teardown:
gcloud run services delete <service> --region <region> --quiet
```
