"""Unit tests for polyglot ADK 2.x + SEP-1865 MCP App tooling upgrades."""

import json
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
            a_dir, a_cmd, a_mode = live_preview.resolve_adk(root, 8080, "")
            self.assertEqual(a_dir, root / "alberta-direct")
            self.assertIn("--port 8080", a_cmd)
            self.assertIn(a_mode, ("adk_web", "adk_fastapi"))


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


if __name__ == "__main__":
    unittest.main()
