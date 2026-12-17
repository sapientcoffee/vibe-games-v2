"""Unit tests for polyglot ADK 2.x + SEP-1865 MCP App tooling upgrades."""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from scripts import live_preview
from scripts import smoke_test_adk_agent
from scripts import verify_mcp_plugin


class LivePreviewPolyglotTests(unittest.TestCase):
    def test_default_frontend_port_uses_3000_for_polyglot_projects(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "frontend").mkdir()
            (root / "frontend" / "package.json").write_text('{"name":"fe","dependencies":{"vite":"^6.0.0"}}')
            # Legacy standalone Vite without alberta-direct defaults to 5173
            self.assertEqual(live_preview.default_frontend_port_for_project(root), 5173)

            # Adding alberta-direct switches default frontend port to 3000
            (root / "alberta-direct").mkdir()
            self.assertEqual(live_preview.default_frontend_port_for_project(root), 3000)

    def test_resolve_backend_and_adk_ports_do_not_collide(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "backend").mkdir()
            (root / "backend" / "server.py").write_text("app = object()\n")
            b_dir, b_cmd = live_preview.resolve_backend(root, 8000, "")
            self.assertEqual(b_dir, root / "backend")
            self.assertIn("server:app", b_cmd)
            self.assertIn("--port 8000", b_cmd)

            (root / "alberta-direct" / "app").mkdir(parents=True)
            (root / "alberta-direct" / "app" / "agent.py").write_text("root_agent = object()\n")
            (root / "alberta-direct" / "app" / "fast_api_app.py").write_text("app = object()\n")
            a_dir, a_cmd, a_mode = live_preview.resolve_adk(root, 8081, "")
            self.assertEqual(a_dir, root / "alberta-direct")
            self.assertIn("--port 8081", a_cmd)
            self.assertIn(a_mode, ("adk_web", "adk_fastapi"))

    def test_build_service_env_overrides_stale_regional_location_for_gemini_4(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            adk_dir = root / "alberta-direct"
            adk_dir.mkdir()
            (root / ".env").write_text(
                "MODEL_ID=gemini-4-neon\n"
                "FAST_MODEL_ID=gemini-4-hydrogen\n"
                "GOOGLE_CLOUD_LOCATION=global\n"
                "GEMINI_API_KEY=\n",
                encoding="utf-8",
            )
            host_env = {
                "GOOGLE_CLOUD_PROJECT": "demo-proj",
                "GOOGLE_CLOUD_LOCATION": "us-central1",
                "GEMINI_API_KEY": "keep-host-secret",
            }
            overrides = live_preview.build_service_env(root, adk_dir, base_env=host_env)
            self.assertEqual(overrides["MODEL_ID"], "gemini-4-neon")
            self.assertEqual(overrides["FAST_MODEL_ID"], "gemini-4-hydrogen")
            self.assertEqual(overrides["GOOGLE_CLOUD_LOCATION"], "global")
            self.assertNotIn("GEMINI_API_KEY", overrides)

            # Even when .env omits GOOGLE_CLOUD_LOCATION, Gemini 4 normalizes us-central1 -> global
            (root / ".env").write_text("MODEL_ID=gemini-4-neon\n", encoding="utf-8")
            overrides_no_loc = live_preview.build_service_env(root, adk_dir, base_env=host_env)
            self.assertEqual(overrides_no_loc["GOOGLE_CLOUD_LOCATION"], "global")


class ProbeGeminiEnvLocationTests(unittest.TestCase):
    def test_probe_forces_global_vertex_location_and_upgrades_stale_gemini_25_dotenv(self):
        plugin_root = Path(__file__).resolve().parent.parent
        probe_script = plugin_root / "scripts" / "probe_gemini_env.mjs"
        with tempfile.TemporaryDirectory() as tmp:
            proj = Path(tmp)
            # Simulate a stale .env left behind by an earlier regional fallback
            (proj / ".env").write_text(
                "MODEL_ID=gemini-2.5-flash\n"
                "FAST_MODEL_ID=gemini-2.5-flash\n"
                "GOOGLE_CLOUD_LOCATION=us-central1\n",
                encoding="utf-8",
            )
            env = {
                "PATH": os.environ.get("PATH", ""),
                "HOME": os.environ.get("HOME", tmp),
                "GOOGLE_CLOUD_PROJECT": "demo-vertex-project",
                "GOOGLE_CLOUD_LOCATION": "us-central1",
                "GOOGLE_GENAI_USE_VERTEXAI": "TRUE",
            }
            proc = subprocess.run(
                [
                    "node",
                    str(probe_script),
                    "--project-dir",
                    str(proj),
                    "--no-network",
                    "--write-env",
                    ".env",
                    "--also-write-env",
                    "alberta-direct/.env",
                ],
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, f"stderr={proc.stderr}")
            data = json.loads(proc.stdout)
            self.assertEqual(data["model_id"], "gemini-4-neon")
            self.assertEqual(data["fast_model_id"], "gemini-4-hydrogen")
            self.assertEqual(data["location"], "global")

            for env_file in (proj / ".env", proj / "alberta-direct" / ".env"):
                text = env_file.read_text(encoding="utf-8")
                self.assertIn("MODEL_ID=gemini-4-neon", text)
                self.assertIn("FAST_MODEL_ID=gemini-4-hydrogen", text)
                self.assertIn("GOOGLE_CLOUD_LOCATION=global", text)
                self.assertNotIn("gemini-2.5-flash", text)


class SmokeTestAdk2WorkflowTests(unittest.TestCase):
    def test_introspect_agent_walks_adk2_workflow_nodes(self):
        planner = SimpleNamespace(
            name="workflow_planner",
            tools=[SimpleNamespace(name="alberta_policy_researcher")],
            output_key="workflow_plan",
            description="Plans steps",
        )
        executor = SimpleNamespace(
            name="ministry_executor",
            tools=[SimpleNamespace(name="OpenAPIToolset")],
            output_key="audit_receipts",
            description="Executes OpenAPI steps",
        )
        workflow = SimpleNamespace(
            name="alberta_direct_workflow",
            nodes={"planner": SimpleNamespace(agent=planner), "executor": SimpleNamespace(agent=executor)},
        )

        root_type, stages = smoke_test_adk_agent.introspect_agent(workflow)
        self.assertEqual(root_type, "SimpleNamespace")
        names = [s.name for s in stages]
        self.assertEqual(names, ["workflow_planner", "ministry_executor"])
        self.assertEqual(stages[0].output_key, "workflow_plan")

    def test_evaluate_smoke_run_passes_when_hitl_confirmation_pauses_workflow(self):
        stages = [
            smoke_test_adk_agent.StageSpec(
                name="workflow_planner",
                agent_type="LlmAgent",
                tools=["alberta_policy_researcher"],
                output_key="workflow_plan",
            ),
            smoke_test_adk_agent.StageSpec(
                name="ministry_executor",
                agent_type="LlmAgent",
                tools=["update_ahcip_health_coverage"],
                output_key="audit_receipts",
            ),
        ]
        traces = {
            "workflow_planner": smoke_test_adk_agent.StageTrace(
                name="workflow_planner",
                tool_calls=["alberta_policy_researcher"],
                texts=["Please confirm if you want to proceed with AHCIP update."],
            )
        }
        failures = smoke_test_adk_agent.evaluate_smoke_run(
            root_type="Workflow",
            stages=stages,
            traces=traces,
            ordered_tool_calls=["alberta_policy_researcher", "adk_request_confirmation"],
            state={"workflow_plan": {"steps": [{"id": "step_1"}]}},
            final_text="",
            expect_tools=[],
            expect_contains=[],
            min_tools=1,
            require_ordered=False,
            hitl_paused=True,
        )
        self.assertEqual(failures, [])

    def test_normalize_vertex_location_forces_global_for_gemini_4_and_3(self):
        env_g4 = {"MODEL_ID": "gemini-4-neon", "GOOGLE_CLOUD_LOCATION": "us-central1"}
        self.assertEqual(smoke_test_adk_agent.normalize_vertex_location(env_g4), "global")
        self.assertEqual(env_g4["GOOGLE_CLOUD_LOCATION"], "global")

        env_g3 = {"MODEL_ID": "gemini-3.1-pro-preview", "GOOGLE_CLOUD_LOCATION": "us-central1"}
        self.assertEqual(smoke_test_adk_agent.normalize_vertex_location(env_g3), "global")
        self.assertEqual(env_g3["GOOGLE_CLOUD_LOCATION"], "global")

        env_other = {"MODEL_ID": "custom-regional-model", "GOOGLE_CLOUD_LOCATION": "us-central1"}
        self.assertEqual(smoke_test_adk_agent.normalize_vertex_location(env_other), "us-central1")


class VerifyMcpPluginTests(unittest.TestCase):
    def test_inspect_single_file_html_rejects_external_assets_and_bad_mime(self):
        bad_html = '<html><head><link rel="stylesheet" href="/assets/app.css"><script src="/assets/app.js"></script></head><body></body></html>'
        errors, _, _ = verify_mcp_plugin.inspect_single_file_html(bad_html, mime_type="text/html")
        self.assertTrue(any("text/html;profile=mcp-app" in e for e in errors))
        self.assertTrue(any("external script" in e for e in errors))
        self.assertTrue(any("external stylesheet" in e for e in errors))

        good_html = "<!doctype html><html><head><style>body{font-size:15px}</style></head><body><script>console.log('ok')</script></body></html>"
        errors_ok, warnings_ok, info = verify_mcp_plugin.inspect_single_file_html(
            good_html, mime_type="text/html;profile=mcp-app"
        )
        self.assertEqual(errors_ok, [])
        self.assertEqual(warnings_ok, [])
        self.assertGreater(info["bytes"], 20)

    def test_stdio_roundtrip_against_mock_mcp_server(self):
        mock_server_code = r'''
import json, sys

HTML = "<!doctype html><html><head><style>body{font-size:15px}</style></head><body><div id='flow'></div><script>/* singlefile */</script></body></html>"

for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    msg = json.loads(line)
    req_id = msg.get("id")
    method = msg.get("method")
    if req_id is None:
        continue
    if method == "initialize":
        resp = {"jsonrpc": "2.0", "id": req_id, "result": {"protocolVersion": "2025-03-26", "capabilities": {"tools": {}, "resources": {}}, "serverInfo": {"name": "mock", "version": "1.0.0"}}}
    elif method == "tools/list":
        resp = {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "tools": [
                    {"name": "run_citizen_workflow", "inputSchema": {"type": "object"}, "_meta": {"ui": {"resourceUri": "ui://alberta-workflow/flow"}}},
                    {"name": "approve_pending_action", "inputSchema": {"type": "object"}, "_meta": {"ui": {"resourceUri": "ui://alberta-workflow/flow"}}},
                    {"name": "show_workflow_status", "inputSchema": {"type": "object"}, "_meta": {"ui": {"resourceUri": "ui://alberta-workflow/flow"}}},
                ]
            },
        }
    elif method == "resources/read":
        resp = {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "contents": [
                    {"uri": "ui://alberta-workflow/flow", "mimeType": "text/html;profile=mcp-app", "text": HTML}
                ]
            },
        }
    else:
        resp = {"jsonrpc": "2.0", "id": req_id, "result": {"content": [{"type": "text", "text": "ok"}], "structuredContent": {"steps": []}}}
    sys.stdout.write(json.dumps(resp) + "\n")
    sys.stdout.flush()
'''
        with tempfile.TemporaryDirectory() as tmp:
            pdir = Path(tmp) / "alberta-gov-plugin"
            pdir.mkdir()
            (pdir / "assets").mkdir()
            (pdir / "assets" / "logo.svg").write_text(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0070c4"/></svg>'
            )
            (pdir / "plugin.json").write_text(
                json.dumps(
                    {
                        "name": "alberta-direct",
                        "displayName": "Alberta Direct",
                        "version": "1.0.0",
                        "description": "Test MCP App plugin",
                        "logo": "assets/logo.svg",
                    }
                )
            )
            (pdir / "mcp_server.py").write_text(mock_server_code)
            (pdir / "mcp_config.json").write_text(
                json.dumps(
                    {
                        "mcpServers": {
                            "gov": {
                                "command": sys.executable,
                                "args": ["${PLUGIN_ROOT}/mcp_server.py"],
                            }
                        }
                    }
                )
            )
            report = verify_mcp_plugin.verify_mcp_plugin(pdir, backend_url="", timeout_secs=6.0)
            self.assertTrue(report["passed"], f"Expected pass, got errors={report['errors']}")
            self.assertEqual(
                report["tools"],
                ["run_citizen_workflow", "approve_pending_action", "show_workflow_status"],
            )
            self.assertEqual(len(report["ui_resources"]), 1)
            self.assertEqual(report["ui_resources"][0]["mime_type"], "text/html;profile=mcp-app")


class GoaDirectAssetsTests(unittest.TestCase):
    def test_official_goa_brand_svgs_and_scoped_theme_assets_are_zero_cdn(self):
        import xml.etree.ElementTree as ET

        plugin_root = Path(__file__).resolve().parent.parent
        brand_dir = plugin_root / "skills" / "vibe-ui-goa" / "assets" / "goa-brand"
        themes_dir = plugin_root / "skills" / "vibe-ui-goa" / "assets" / "themes"

        for svg_name in ("alberta-shield.svg", "alberta-wordmark.svg", "alberta-wordmark-dark.svg"):
            svg_path = brand_dir / svg_name
            self.assertTrue(svg_path.is_file(), f"Missing {svg_name}")
            tree = ET.parse(svg_path)
            self.assertTrue(tree.getroot().tag.endswith("svg"))

        for css_name in ("alberta-direct.css", "goa-components-scoped.css"):
            css_path = themes_dir / css_name
            self.assertTrue(css_path.is_file(), f"Missing {css_name}")
            content = css_path.read_text(encoding="utf-8")
            self.assertNotIn("typekit.net", content)
            self.assertNotIn("fonts.googleapis.com", content)
            self.assertNotIn("cdn.tailwindcss.com", content)

        direct_css = (themes_dir / "alberta-direct.css").read_text(encoding="utf-8")
        self.assertIn('@import "./goa-components-scoped.css";', direct_css)
        self.assertIn("@theme inline", direct_css)
        self.assertIn('[data-theme="dark"]', direct_css)

        scoped_css = (themes_dir / "goa-components-scoped.css").read_text(encoding="utf-8")
        self.assertIn("@layer components", scoped_css)
        self.assertIn(".goa-callout", scoped_css)
        self.assertIn(".ab-footer", scoped_css)

        design_md = (plugin_root / "skills" / "vibe-ui-goa" / "assets" / "DESIGN.md").read_text(encoding="utf-8")
        self.assertTrue(design_md.startswith("---\n"))
        for heading in (
            "## Overview",
            "## Colors",
            "## Typography",
            "## Layout & Spacing",
            "## Elevation & Depth",
            "## Shapes",
            "## Motion & Micro-interaction",
            "## Voice & Content Strategy",
            "## Components",
            "## Do's and Don'ts",
        ):
            self.assertIn(heading, design_md)
        for token_hex in ("#0081A2", "#005072", "#006DCC", "#045092", "#006F4C", "#F9CE2D", "#DA291C", "#F8F8F8", "#E9E9E9"):
            self.assertIn(token_hex, design_md)
        self.assertNotIn("#E2E8F0", design_md)
        self.assertNotIn("#F8FAFC", design_md)
        self.assertNotIn("\u2014", design_md)

    def test_citizen_ux_contracts_enforce_plain_language_collapsible_cases_and_dynamic_home_chat(self):
        plugin_root = Path(__file__).resolve().parent.parent

        rules_md = (plugin_root / "rules" / "AGENTS.md").read_text(encoding="utf-8")
        ui_skill = (plugin_root / "skills" / "vibe-ui-goa" / "SKILL.md").read_text(encoding="utf-8")
        design_md = (plugin_root / "skills" / "vibe-ui-goa" / "assets" / "DESIGN.md").read_text(encoding="utf-8")
        shell_ref = (plugin_root / "skills" / "vibe-ui-goa" / "references" / "alberta-direct-shell.md").read_text(encoding="utf-8")
        adk_skill = (plugin_root / "skills" / "vibe-adk-agent" / "SKILL.md").read_text(encoding="utf-8")
        workflow_py = (plugin_root / "scripts" / "vibe_sprint_workflow.py").read_text(encoding="utf-8")

        # 1. Plain-language citizen output / no bare acronyms across rules, UI, ADK, and sprint workflow
        for doc_name, text in (
            ("rules/AGENTS.md", rules_md),
            ("vibe-ui-goa/SKILL.md", ui_skill),
            ("DESIGN.md", design_md),
            ("vibe-adk-agent/SKILL.md", adk_skill),
            ("vibe_sprint_workflow.py", workflow_py),
        ):
            self.assertIn("bare acronyms", text.lower(), f"Missing no-bare-acronyms rule in {doc_name}")
            self.assertIn("Alberta Health Care Insurance Plan", text, f"Missing spelled-out example in {doc_name}")
            self.assertNotIn("\u2014", text, f"Unexpected em-dash found in {doc_name}")

        # 2. Collapsible Active Cases tab & active_cases[] contract
        self.assertIn('data-testid="nav-active-cases"', shell_ref)
        self.assertIn("Active Cases", shell_ref)
        self.assertNotIn('data-testid="nav-active-case"', shell_ref)
        self.assertIn("nav-active-cases", ui_skill)
        self.assertIn("collapsible", ui_skill.lower())
        self.assertIn("active_cases[]", workflow_py)
        self.assertIn("nav-active-cases", workflow_py)

        # 3. Home request/response chat dynamically altering to 40/60 split when detailed info returns
        self.assertIn("home-chat-input", workflow_py)
        self.assertIn("home-chat-submit", workflow_py)
        self.assertIn("response_type", workflow_py)
        self.assertIn("response_type", adk_skill)
        self.assertIn("request/response", ui_skill.lower())
        self.assertIn("40/60", ui_skill)

        # 4. Make an Appointment option on items/steps requiring in-person or human interaction
        self.assertIn("POST /appointments/book", rules_md)
        self.assertIn("POST /appointments/book", workflow_py)
        self.assertIn("book-appointment-btn", ui_skill)
        self.assertIn("book-appointment-btn", workflow_py)
        self.assertIn("confirm-appointment-btn", workflow_py)
        self.assertIn("Make an Appointment", design_md)
        self.assertIn("requires_human_interaction", adk_skill)
        self.assertIn("requires_human_interaction", workflow_py)

        # 5. 3-stage citizen flow (research -> plan_review -> execution) with Build My Plan CTA
        self.assertIn("plan_review", workflow_py)
        self.assertIn("plan_review", adk_skill)
        self.assertIn("build-plan-btn", workflow_py)
        self.assertIn("build-plan-btn", ui_skill)
        self.assertIn("build-plan-btn", design_md)
        self.assertIn("offer_plan_build", workflow_py)
        self.assertIn("offer_plan_build", adk_skill)

        # 6. Pre-populated printable paper form option for cross-ministry / federal data sharing
        self.assertIn("POST /paper-form/select", rules_md)
        self.assertIn("POST /paper-form/select", workflow_py)
        self.assertIn("paper-form-btn", ui_skill)
        self.assertIn("paper-form-btn", workflow_py)
        self.assertIn("paper-form-btn", design_md)
        self.assertIn("print-paper-form-btn", workflow_py)
        self.assertIn("choose-paper-mail-btn", workflow_py)
        self.assertIn("shares_data_externally", adk_skill)
        self.assertIn("paper_form", adk_skill)
        self.assertIn("paper_form", workflow_py)

    def test_cuj_researcher_and_vibe_cuj_skill_are_wired_into_vibe_sprint(self):
        plugin_root = Path(__file__).resolve().parent.parent

        cuj_agent = (plugin_root / "agents" / "cuj-researcher.md").read_text(encoding="utf-8")
        cuj_skill = (plugin_root / "skills" / "vibe-cuj" / "SKILL.md").read_text(encoding="utf-8")
        cuj_exemplar = (
            plugin_root / "skills" / "vibe-cuj" / "references" / "alberta-direct-cuj-exemplar.md"
        ).read_text(encoding="utf-8")
        sprint_skill = (plugin_root / "skills" / "vibe-sprint" / "SKILL.md").read_text(encoding="utf-8")
        workflow_py = (plugin_root / "scripts" / "vibe_sprint_workflow.py").read_text(encoding="utf-8")

        for name, content in (
            ("agents/cuj-researcher.md", cuj_agent),
            ("skills/vibe-cuj/SKILL.md", cuj_skill),
            ("skills/vibe-cuj/references/alberta-direct-cuj-exemplar.md", cuj_exemplar),
            ("skills/vibe-sprint/SKILL.md", sprint_skill),
        ):
            self.assertNotIn("\u2014", content, f"Unexpected em-dash found in {name}")

        # cuj-researcher contract
        self.assertIn("name: cuj-researcher", cuj_agent)
        self.assertIn("search_web", cuj_agent)
        self.assertIn("How It Works Today (As-Is)", cuj_agent)
        self.assertIn("Top Agentic CUJ (To-Be)", cuj_agent)
        self.assertIn("bare acronyms", cuj_agent.lower())

        # dedicated /vibe-cuj skill + exemplar
        self.assertIn("name: vibe-cuj", cuj_skill)
        self.assertIn("docs/CUJ_BLUEPRINT.md", cuj_skill)
        self.assertIn("alberta-direct-cuj-exemplar.md", cuj_skill)
        self.assertIn("Marcus & Jen", cuj_exemplar)
        self.assertIn("Dev, 41", cuj_exemplar)
        self.assertIn("Jordan, 18", cuj_exemplar)
        self.assertIn("Dale, 67", cuj_exemplar)

        # default-on Phase 1A CUJ discovery in vibe_sprint_workflow.py + vibe-sprint/SKILL.md
        self.assertIn('include_cuj_research = bool(raw_args.get("include_cuj_research", True))', workflow_py)
        self.assertIn('type_name="cuj-researcher"', workflow_py)
        self.assertIn("docs/CUJ_BLUEPRINT.md", workflow_py)
        self.assertIn("CUJ_RESEARCH_SCHEMA", workflow_py)
        self.assertIn('"include_cuj_research": true', sprint_skill)
        self.assertIn("/vibe-cuj", sprint_skill)

    def test_value_stream_mapping_contract_wired_across_plugin(self):
        plugin_root = Path(__file__).resolve().parent.parent
        files = {
            "scripts/vsm_metrics.py": (plugin_root / "scripts" / "vsm_metrics.py").read_text(encoding="utf-8"),
            "scripts/vibe_sprint_workflow.py": (plugin_root / "scripts" / "vibe_sprint_workflow.py").read_text(encoding="utf-8"),
            "agents/cuj-researcher.md": (plugin_root / "agents" / "cuj-researcher.md").read_text(encoding="utf-8"),
            "agents/agent-architect.md": (plugin_root / "agents" / "agent-architect.md").read_text(encoding="utf-8"),
            "rules/AGENTS.md": (plugin_root / "rules" / "AGENTS.md").read_text(encoding="utf-8"),
            "skills/vibe-cuj/SKILL.md": (plugin_root / "skills" / "vibe-cuj" / "SKILL.md").read_text(encoding="utf-8"),
            "skills/vibe-cuj/references/alberta-direct-cuj-exemplar.md": (
                plugin_root / "skills" / "vibe-cuj" / "references" / "alberta-direct-cuj-exemplar.md"
            ).read_text(encoding="utf-8"),
            "skills/vibe-ui-goa/SKILL.md": (plugin_root / "skills" / "vibe-ui-goa" / "SKILL.md").read_text(encoding="utf-8"),
            "skills/vibe-ui-goa/references/alberta-direct-shell.md": (
                plugin_root / "skills" / "vibe-ui-goa" / "references" / "alberta-direct-shell.md"
            ).read_text(encoding="utf-8"),
            "skills/vibe-adk-agent/SKILL.md": (plugin_root / "skills" / "vibe-adk-agent" / "SKILL.md").read_text(encoding="utf-8"),
            "skills/vibe-mcp-app/SKILL.md": (plugin_root / "skills" / "vibe-mcp-app" / "SKILL.md").read_text(encoding="utf-8"),
            "skills/vibe-e2e/SKILL.md": (plugin_root / "skills" / "vibe-e2e" / "SKILL.md").read_text(encoding="utf-8"),
            "skills/vibe-deck-html/SKILL.md": (plugin_root / "skills" / "vibe-deck-html" / "SKILL.md").read_text(encoding="utf-8"),
        }

        for rel, content in files.items():
            self.assertNotIn("\u2014", content, f"Unexpected em-dash found in {rel}")

        workflow_py = files["scripts/vibe_sprint_workflow.py"]
        self.assertIn("vsm_metrics", workflow_py)
        self.assertIn("normalize_state_contract_file", workflow_py)
        self.assertIn("citizen-time-saved-strip", workflow_py)
        self.assertIn("vsm-sawtooth-map", workflow_py)
        self.assertIn("paper_mail_wait_days", workflow_py)

        self.assertIn("Value Stream Baseline", files["agents/cuj-researcher.md"])
        self.assertIn("Value Stream Baseline", files["skills/vibe-cuj/references/alberta-direct-cuj-exemplar.md"])
        self.assertIn("citizen-time-saved-strip", files["skills/vibe-ui-goa/SKILL.md"])
        self.assertIn("vsm-sawtooth-map", files["skills/vibe-ui-goa/SKILL.md"])
        self.assertIn("ValueStreamSawtoothMap", files["skills/vibe-ui-goa/references/alberta-direct-shell.md"])
        self.assertIn("Value Stream Summary Bar", files["skills/vibe-mcp-app/SKILL.md"])
        self.assertIn("value_stream", files["skills/vibe-deck-html/SKILL.md"])


if __name__ == "__main__":
    unittest.main()
