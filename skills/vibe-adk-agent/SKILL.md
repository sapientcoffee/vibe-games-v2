---
name: vibe-adk-agent
description: >-
  Builds, evaluates, and runs Google ADK 2.x agents inside Vibe Games web apps
  by bootstrapping google-agents-cli, routing each lifecycle stage to the 7
  official google-agents-cli-* skills, and enforcing ADK 2.x Workflow,
  OpenAPIToolset, AgentTool search isolation, HITL confirmation callbacks,
  FastAPI CORS (:3000/:8081), env-config, fixture-mode, and eval hygiene rules.
---

# Vibe ADK Agent (ADK 2.x + Dynamic `OpenAPIToolset`)

Use this skill whenever you add or modify an AI agent backend built with Google Agent Development Kit (ADK 2.x) and `google-agents-cli` (Slice 2: `alberta-direct/` on port `8081` in the default `polyglot_adk_mcp` track, or `backend/` in standalone ADK builds).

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

In the default `polyglot_adk_mcp` track, **Slice 1 owns `backend/` (`:8000`)** and **Slice 2 owns `alberta-direct/` (`:8081`)**. Scaffold `alberta-direct/` directly with `agents-cli create` passing `CI=1` (skips the 15-second `npx` skills-drift check inside sandboxes/offline environments) and `HOME=/tmp/vibe-acli-home` (gives Cookiecutter a writable replay directory inside the sandbox):

```bash
mkdir -p /tmp/vibe-acli-home
CI=1 HOME=/tmp/vibe-acli-home agents-cli create alberta-direct --agent adk --deployment-target cloud_run --prototype --yes --skip-checks --output-dir .
```

*(For standalone legacy builds where no separate shared FastAPI `backend/` exists, substitute `backend` for `alberta-direct`.)*

This generates production-ready Google Cloud primitives in ~5 to 7 seconds:
- `alberta-direct/app/agent.py` (ADK `Workflow` + `LlmAgent` + `App`) and `alberta-direct/app/fast_api_app.py` (FastAPI + ADK + A2A `/a2a/app` routes; auto-detected by `scripts/live_preview.py` on `:8081`)
- `alberta-direct/Dockerfile`, `alberta-direct/agents-cli-manifest.yaml`, and `alberta-direct/tests/eval/` (`eval_config.yaml`, `datasets/`, evaluation harness) plus `alberta-direct/uv.lock`

Immediately apply these 4 post-scaffold hardening edits so local dev, `GEMINI_API_KEY`, and deterministic fixture mode work cleanly without GCP ADC crashes:
1. **Replace template `MODEL` in `alberta-direct/app/agent.py`**: Read `os.getenv("MODEL_ID")` (seeded in gitignored `alberta-direct/.env` as `gemini-4-neon`), force `os.environ["GOOGLE_CLOUD_LOCATION"] = "global"` whenever `MODEL_ID` starts with `gemini-4` or `gemini-3` (so stale regional shell vars like `us-central1` never cause Vertex AI 404s), attach `BuiltInPlanner(thinking_config=ThinkingConfig(include_thoughts=True))` on `workflow_planner`, attach `GenerateContentConfig(max_output_tokens=int(os.getenv("MAX_OUTPUT_TOKENS", "8192")))`, and export `SMOKE_PROMPT`.
2. **Guard GCP clients in `alberta-direct/app/fast_api_app.py`**: Wrap `google.auth.default()` and `google_cloud_logging.Client()` in `try/except Exception` so local `GEMINI_API_KEY` or offline fixture runs never crash on import. Gate `otel_to_cloud` behind `os.getenv("OTEL_TO_CLOUD", "").lower() in {"1", "true"}` and whitelist `:3000`, `:8000`, `:8081`, and `:5173` CORS origins.
3. **Always run Slice 2 on port `8081`** (never default `:8000`, which belongs to Slice 1 `backend/server.py`!):
   - Interactive dev + API: `adk web --host 127.0.0.1 --port 8081` (or `adk api_server --port 8081` / `uvicorn app.fast_api_app:app --host 127.0.0.1 --port 8081`).
4. **Wave 1 Fast Path (Defer Evals & Exhaustive Unit Tests)**:
   - During `/vibe-sprint` Wave 1, keep Slice 2 strictly focused on: `agents-cli create` scaffold -> implement `Workflow` (`OpenAPIToolset` + HITL `before_tool_callback` + `after_tool_callback`) -> `python3 -m py_compile alberta-direct/app/agent.py` -> `smoke_test_adk_agent.py --backend-dir alberta-direct --soft-quota` -> boot `adk web --port 8081`.
   - Do **NOT** author exhaustive pytest unit test suites or run `agents-cli eval run` on the Wave 1 critical path. Move `CI=1 agents-cli eval run` (with 2 deterministic cases in `alberta-direct/tests/eval/eval_config.yaml`) to an optional post-demo step or `/vibe-e2e`.
   - **ADC Preservation**: Only override `HOME=/tmp/vibe-acli-home` for `agents-cli create`. Preserve the real `$HOME` and `GOOGLE_APPLICATION_CREDENTIALS` when running `smoke_test_adk_agent.py` or post-demo `CI=1 agents-cli eval run` (running outside the network sandbox if needed) so Vertex ADC does not fail with `DefaultCredentialsError`.

If `agents-cli` is unavailable on the host, fall back cleanly to writing `alberta-direct/pyproject.toml` and `alberta-direct/app/agent.py` directly.

## Step 3: Scenario-Agnostic ADK 2.x Architecture Rules

Apply every rule below so `alberta-direct/` works untouched across all 4 competition ballot persona groups:

### 1. Outer ADK 2.x `Workflow` Graph (Sequential Stage-Gated Routing + Topological Waves; Avoid Deprecated `SequentialAgent` / `ParallelAgent`)
- Build the outer graph with **`google.adk.workflow.Workflow`** (falling back cleanly only if an older ADK package is installed):
  - `START -> workflow_planner`, with **sequential stage-gated conditional routing**: route to `END` whenever `workflow_plan.response_type` is `"research"`, `"plan_review"`, or `"chat"`, and route to `ministry_executor` **ONLY** when `workflow_plan.response_type == "execution"` (after the citizen explicitly approves the plan/steps at the HITL Consent Gate). Never branch Plan Synthesizer to Consent and Executor in parallel, and never jump straight from initial research into executing ministry tools!
- **Canonical "Citizen Vault" (`session.state["citizen_profile"]` & `session.state["emitted_artifacts"]`)**:
  - Maintain a single canonical entity store in `session.state["citizen_profile"]` (`source`, `verified_fields[]` with `key`, `label`, `masked_value`, `verified`, `shared_with[]`) populated once during multimodal intake (voice transcript, uploaded document/photo vision, or proactive webhook) and masked at the HITL Consent Gate.
  - Store downstream unlocking reference IDs (e.g., registration or claim numbers produced by Wave 1) in `session.state["emitted_artifacts"]` and sync both `citizen_profile` and `emitted_artifacts` to FastAPI `POST /workflow-state` so the Citizen Portal and MCP App display "Tell It Once" field hydration live.
- **Node 1 (`workflow_planner`, `LlmAgent`)**:
  - Uses `BuiltInPlanner(thinking_config=types.ThinkingConfig(include_thoughts=True))` to stream visible reasoning (`thoughts[]`).
  - Parses user chat messages, conversation context, voice transcript, multimodal document upload, or proactive life-event webhook payload in a single multimodal pass (avoid adding an extra sequential LLM intake node that doubles per-turn latency) and outputs `citizen_profile_updates` to hydrate `session.state["citizen_profile"]`.
  - Calls `alberta_policy_researcher` wrapped inside **`AgentTool`** so `google_search` is isolated from function calling and never triggers Gemini `400 INVALID_ARGUMENT` multi-tool conflicts. Configure a **4-tier jurisdictional domain allowlist** in `alberta_policy_researcher`'s system instruction and direct it to target **1-2 relevant domains per sub-query** (never cram all domains into one `OR` chain):
    - **Provincial**: `site:alberta.ca`
    - **Crown / Agencies**: `site:wcb.ab.ca`, `site:afsc.ca`, `site:albertahealthservices.ca`
    - **Federal**: `site:canada.ca`
    - **Municipal / Local**: `site:edmonton.ca`, `site:calgary.ca`, `site:reddeer.ca` (or relevant municipal housing/registry authority)
  - Emits typed `output_schema=WorkflowPlan` saved to `session.state["workflow_plan"]` (`output_key="workflow_plan"`), enforcing the **3-Stage Citizen Flow**:
    1. **`response_type: "research"` (Default on initial conversation)**: Present plain-language findings from research with official links, list **what needs to be done** (`detail_items[]`), set `offer_plan_build: true`, and explicitly ask *"Would you like me to build a step-by-step plan for you?"* Zero mutating actions.
    2. **`response_type: "plan_review"` (When citizen says "build the plan" / clicks `Build My Plan`)**: Turn the researched list into structured DAG `steps[]` where each step includes:
       - `id`, `wave` (`int`, topological wave 1, 2, ...), `depends_on: list[str]` (drives both DAG edges and wave order)
       - `execution_mode`: `Literal["auto_api", "hitl_consent", "manual_in_person", "professional_review"]` (also mirrored to `mode` if needed for legacy helpers)
       - `assigned_actor: str` (e.g., `"Alberta Direct"`, `"Citizen"`, `"Family Delegate"`, `"Caseworker"`, `"Registry Agent"`, `"Legal Advisor"`)
       - `required_inputs: list[str]` and `emitted_artifacts: list[str]` (flat plain-language labels showing why Wave 1 unlocks Wave 2)
       - optional `vsm` metadata (`step_class: "value_add" | "statutory_guardrail" | "eliminated_waste"`, `as_is_touch_minutes`, `to_be_touch_minutes`, `as_is_wait_days`, `to_be_wait_days`, `paper_mail_wait_days`, `fields_reused`, `handoff_agency`, `rework_trap_prevented`) so the Citizen Portal and Audit Drawer reflect real step-level Value Stream deltas without extra LLM calls
       - Ask the citizen to **review the plan in the UI** before anything runs. Whenever a step or item requires an in-person visit (`manual_in_person`) or human interaction (`professional_review` or `requires_human_interaction: true`), include `appointment_options`. Whenever a step suggests sending data to another provincial ministry or federal department, mark `shares_data_externally: true` and populate `paper_form` (`form_code`, `form_title`, `recipient_agency`, `mailing_address`, `prefilled_fields[]`, `enclosures[]`, `instructions`) so the citizen can optionally print and mail a pre-populated paper form instead.
    3. **`response_type: "execution"` (Only after explicit citizen approval in UI)**: Routes into `ministry_executor` to invoke approved OpenAPI endpoints in topological waves.
    4. **`response_type: "chat"`**: Quick conversational follow-up Q&A.
  - **Plain-Language Citizen Copy (No Bare Acronyms)**: Instruct `workflow_planner` and `ministry_executor` to write every citizen-facing reply, step title, program name, and explanation in plain language, spelling out full provincial program and agency names first (e.g., "Alberta Health Care Insurance Plan" instead of bare "AHCIP", "Assured Income for the Severely Handicapped" instead of bare "AISH", "Alberta Registries" instead of bare "MVR"). Never present bare unexplained provincial or technical acronyms (`AHCIP`, `AISH`, `FOIP`, `WCB`, `CRA`, `PII`, `HITL`, `MCP`) to citizens.
- **Node 2 (`ministry_executor`, `LlmAgent`)**:
  - Reads `{workflow_plan?}`, `{citizen_profile?}`, and `{emitted_artifacts?}` from session state and hydrates OpenAPI tool arguments from the canonical `citizen_profile` ("Tell It Once") plus upstream Wave 1 reference IDs.
  - Executes approved `auto_api` / `hitl_consent` steps in **topological wave order** derived from `depends_on` (Wave 1 -> capture returned reference IDs into `session.state["emitted_artifacts"]` -> Wave 2), cleanly pausing any `manual_in_person` or `professional_review` step (and its downstream dependents) without blocking independent branches.
  - Discovers active ministry endpoints **dynamically** via **`OpenAPIToolset`** pointed at `BACKEND_OPENAPI_URL` (default `http://127.0.0.1:8000/openapi.json`). **Never hardcode ministry-specific Python tool wrappers** in `agent.py`!
  - **Parallel-build safety**: Initialize `OpenAPIToolset` lazily (or fall back to a local OpenAPI schema / graceful stub if `:8000` is still starting during Wave 1 parallel builds) so `alberta-direct/` imports and passes unit/eval checks cleanly even before Slice 1 boots `:8000`.
  - **`before_tool_callback` (Native Tool-Level HITL Guard)**: Intercept mutating tool prefixes (`update_`, `submit_`, `register_`, `apply_`, `disburse_`, `book_`) and call `tool_context.request_confirmation(hint=..., payload={...})` with masked personal details and a plain-language `hint` spelling out the full program/ministry name (no bare acronyms) so execution pauses cleanly until the citizen approves (in the Web Portal or inside AGY chat via `approve_pending_action`).
  - **`after_tool_callback` (Audit Receipts, Artifacts & State Sync)**: Append timestamped confirmation IDs and payloads to `tool_context.state["audit_receipts"]`, store any emitted reference IDs in `tool_context.state["emitted_artifacts"]`, and POST to `http://127.0.0.1:8000/workflow-state` using the **exact** JSON envelope below (non-fatal if `:8000` is still booting) so Slice 2 passes on the first try with zero polish:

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
- Default Vertex AI location to `GOOGLE_CLOUD_LOCATION=global` (Gemini 4 and Gemini 3 models are served on `locations/global`, not regional endpoints like `us-central1`). In `alberta-direct/app/agent.py`, normalize `os.environ["GOOGLE_CLOUD_LOCATION"] = "global"` before constructing agents whenever `MODEL_ID` starts with `gemini-4` or `gemini-3`.

```dotenv
# .env.example
MODEL_ID=gemini-4-neon
FAST_MODEL_ID=gemini-4-hydrogen
THINKING_LEVEL=medium
APP_MODE=live
MAX_OUTPUT_TOKENS=8192
BACKEND_URL=http://127.0.0.1:8000
ADK_PORT=8081
GOOGLE_CLOUD_LOCATION=global
# Provide either GEMINI_API_KEY or Vertex AI project credentials:
GEMINI_API_KEY=
GOOGLE_CLOUD_PROJECT=
GOOGLE_GENAI_USE_VERTEXAI=FALSE
```

### 3. Explicit Local CORS Origins (Include `:3000` and `:8081`)
- Pass explicit local development origins to FastAPI / ADK `get_fast_api_app`.
- Never use `allow_origins=["*"]` with credentials enabled.

```python
ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8081",
    "http://127.0.0.1:8081",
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
