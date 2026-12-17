---
name: vibe-mcp-app
description: >-
  Builds, bundles, validates, and installs a deliverable SEP-1865 Antigravity
  MCP App plugin (alberta-gov-plugin/) with scenario-agnostic outer MCP tools,
  interactive HITL consent round-trip via app.callServerTool(), and a single-file
  bundled ui:// flowchart view backed by localhost:8000/workflow-state.
---

# Vibe MCP App (Deliverable SEP-1865 AGY Plugin Builder)

Use this skill in **Slice 4 (`alberta-gov-plugin/`)** of the default `polyglot_adk_mcp` track to generate a clean, scenario-agnostic Antigravity MCP App plugin that renders an inline `ui://alberta-workflow/flow` widget directly inside Antigravity chat and stays synchronized with the shared backend (`http://127.0.0.1:8000/workflow-state`).

Always read `/home/robedwards/.gemini/antigravity/builtin/skills/mcp-app-development/SKILL.md` (or the host's built-in `mcp-app-development` skill) when checking SEP-1865 host extension specifics.

## 1. Strict Directory Layout (`alberta-gov-plugin/`)

Keep every file strictly inside `alberta-gov-plugin/` (never modify repo-root files during Wave 1):

```text
alberta-gov-plugin/
├── plugin.json          # {"name": "alberta-direct", "displayName": "Alberta Direct", "version": "1.0.0", "description": "...", "logo": "assets/logo.svg"}
├── assets/logo.svg      # Official Alberta Provincial Shield SVG (copied from skills/vibe-ui-goa/assets/goa-brand/alberta-shield.svg; required for `agy plugin validate --strict`)
├── mcp_config.json      # Uses ${PLUGIN_ROOT} + short server key "gov" + stdio Python MCP server (NO vibe_browser!)
├── mcp_server.py        # FastMCP / MCP stdio server (scenario-agnostic tools + ui:// resource)
└── ui/
    ├── package.json     # Uses @modelcontextprotocol/ext-apps + vite + vite-plugin-singlefile
    ├── vite.config.ts   # plugins: [viteSingleFile()] -> single self-contained ui/dist/index.html
    ├── index.html
    ├── src/main.ts      # Registers App handlers BEFORE app.connect(); uses app.callServerTool()
    └── dist/index.html  # Single-file bundle (<10 MiB, zero external script/css URLs)
```

## 2. `mcp_config.json` (Stdio Transport + `${PLUGIN_ROOT}` + Short Server Key)

Run the MCP server over **stdio** (zero TCP port collision with `:8000`, `:8081`, or `:3000`). Use `${PLUGIN_ROOT}` and keep `plugin.json` `name` + `mcp_config.json` server key concise (e.g. `alberta-direct` + `gov`, prefix `mcp_alberta-direct_gov_` = 23 chars) so every tool stays well under Antigravity's 64-character `mcp_<plugin>_<server>_<tool>` limit enforced by `agy plugin validate --strict`:

```json
{
  "mcpServers": {
    "gov": {
      "command": "uv",
      "args": ["run", "--project", "${PLUGIN_ROOT}", "python", "${PLUGIN_ROOT}/mcp_server.py"],
      "env": {
        "BACKEND_URL": "http://127.0.0.1:8000"
      }
    }
  }
}
```

*(If a `.venv/bin/python` or system `python3` with `mcp` / `fastmcp` is pre-warmed, invoke it directly or via a small `${PLUGIN_ROOT}/run_mcp.sh` wrapper that prefers `~/.cache/vibe-games-v2/py-kit/.venv/bin/python` for sub-second startup.)*

## 3. Scenario-Agnostic MCP Tools & `ui://` Resource (`mcp_server.py`)

**Never hardcode ministry-specific tool names** (like `change_address()` or `apply_ahcip()`) as the plugin's outer MCP tools. Expose generic citizen-workflow tools that work untouched across all 4 ballot persona groups:

1. **`run_citizen_workflow(goal: str = "", persona_id: str = "")`**
   - Triggers workflow planning/execution via `http://127.0.0.1:8000` (and/or ADK `LlmAgent` via `to_mcp_server()`, never wrapping `Workflow` directly).
   - Metadata: `meta={"ui": {"resourceUri": "ui://alberta-workflow/flow"}}`.
   - Returns **BOTH** concise plain-language `content` (text summary spelling out full provincial program/ministry names rather than bare acronyms) **and** `structuredContent` (full shared `GET /workflow-state` JSON for the `ui://` widget).
2. **`approve_pending_action(session_id: str = "ab-demo-01", approved: bool = True)`**
   - Calls `POST http://127.0.0.1:8000/consent/approve` with `{"session_id": session_id, "approved": approved}` so the Level 5 HITL consent gate completes **live inside AGY chat** (callable both by the model and by the `ui://` widget's Approve/Revoke button via `app.callServerTool()`).
   - Metadata: `meta={"ui": {"resourceUri": "ui://alberta-workflow/flow"}}` (leave `visibility` unset or `["model", "app"]` so both chat and the widget can call it).
   - Returns updated `content` + `structuredContent`.
3. **`show_workflow_status(session_id: str = "ab-demo-01")`**
   - Calls `GET http://127.0.0.1:8000/workflow-state` and returns live `steps[]`, `thoughts[]`, `metrics`, `pending_consent`, `qr_express_pass`, and `audit_receipts`.
   - Make every argument optional so it can also expose an optional side-pane entrypoint:
     ```python
     STATUS_META = {
         "ui": {"resourceUri": "ui://alberta-workflow/flow"},
         "com.google.antigravity/ui": {
             "entrypoints": [{"type": "aux_pane", "title": "Alberta Direct Flow"}]
         },
     }
     ```
4. **Resource `ui://alberta-workflow/flow`**:
   - **MUST** declare `mime_type="text/html;profile=mcp-app"` (NOT plain `text/html`!).
   - Read `ui/dist/index.html` fresh from disk on every resource read (respecting `os.getenv("ALBERTA_APP_HTML", ...)`), so UI rebuilds appear immediately on reopen without restarting the MCP server.

## 4. Single-File UI View (`ui/`) & Antigravity CSP Rules

Antigravity renders `ui://` apps in an isolated iframe with `default-src 'none'` CSP:
- **Do NOT use `fetch("http://localhost:8000/...")` inside the iframe!** Default CSP blocks `fetch`/XHR. Instead:
  - Receive initial and updated workflow JSON via `app.ontoolresult = (result) => render(result.structuredContent)`.
  - Wire interactive buttons (**Approve & Submit**, **Revoke**, **Refresh State**) to `await app.callServerTool({ name: "approve_pending_action", arguments: { session_id, approved: true } })` and `await app.callServerTool({ name: "show_workflow_status", arguments: { session_id } })`.
- **Use `@modelcontextprotocol/ext-apps`**: Instantiate `new App({ name: "Alberta Direct", version: "1.0.0" }, {})`, register `ontoolinput`, `ontoolresult`, and `onhostcontextchanged` **BEFORE** calling `await app.connect()`, and apply host theme variables via `applyDocumentTheme` + `applyHostStyleVariables` (with Alberta Civic fallback tokens).
- **Bundle into ONE single HTML file**: Use `vite-plugin-singlefile` (or `esbuild --bundle` inlined into HTML) so `ui/dist/index.html` has **zero** external `<script src="/assets/...">` or `<link href="/assets/...">` references.
- **Zero Hardcoded Node Names, Plain Language (No Bare Acronyms) & Visual Twin to Citizen Portal**: Render the live workflow DAG dynamically from `state.steps[]` grouped by topological `wave` (`Wave 1`, `Wave 2`) with `assigned_actor` owner badges, `depends_on` / `required_inputs` / `emitted_artifacts` unlock tags, and the exact same Alberta Direct 4-state palette as the Citizen Web Portal (`#005072` Alberta Navy header with inline Alberta Shield mark, `#d8f7e6` / `#006f4c` emerald completed/`auto_api` nodes, `#fff6e5` / `#f9ce2d` amber pulsing `hitl_consent` citizen-approval nodes, `#e0f1ff` / `2px dashed #006dcc` sky-blue `manual_in_person` and `professional_review` boundary nodes, clickable `policy_citation`, `receipt_id`), plus `citizen_profile` ("Your Verified Profile" masked field-sharing summary), `metrics`, a compact **Value Stream Summary Bar** driven by `structuredContent.value_stream` (`Touch Time | Wait Time | Fields Reused | Guardrails Preserved`), collapsible `thoughts[]`, inline citizen approval bar with masked personal details when `pending_consent.required === true`, `qr_express_pass` checklist, booked `appointment` details (date, time, location, confirmation code) or appointment-available indicator on in-person/human steps, `conflicts[]` summary badge, and `audit_receipts`. Always present full plain-language program and agency names rather than bare acronyms (`AHCIP`, `AISH`, `PII`, `HITL`, `MCP`, `VSM`, `NNVA`, `NVA`, `%C&A`), and keep internal `L3 -> L4 -> L5` labels out of citizen-facing UI.

## 5. Fast Automated Validation & Zero-Restart Live Install

1. **Automated Verification (<5s)**:
   ```bash
   python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/verify_mcp_plugin.py" --plugin-dir alberta-gov-plugin --backend-url http://127.0.0.1:8000
   ```
   Verifies `agy plugin validate --strict`, stdio JSON-RPC `initialize` / `tools/list` / `resources/read`, `text/html;profile=mcp-app` MIME type, single-file bundle integrity, scenario-agnostic tool names, and live state round-trip.

2. **Zero-Restart Live Install for Competition Demo**:
   Antigravity auto-discovers plugins placed in `~/.gemini/config/plugins/<name>/` without restarting:
   ```bash
   ln -sfn "$(pwd)/alberta-gov-plugin" "$HOME/.gemini/config/plugins/alberta-gov-plugin"
   ```
   *(Or run `agy plugin install ./alberta-gov-plugin` when `agy` CLI is available.)*
