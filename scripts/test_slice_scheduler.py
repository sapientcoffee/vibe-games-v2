"""Unit tests for scripts/slice_scheduler.py."""

import unittest

from scripts.slice_scheduler import (
    build_execution_waves,
    build_stage_slices_payload,
    default_polyglot_four_slice_plan,
    default_two_slice_plan,
    paths_overlap,
    render_slices_markdown,
)


class SliceSchedulerTests(unittest.TestCase):
    def test_paths_overlap_handles_exact_prefix_glob_and_siblings(self):
        self.assertTrue(paths_overlap("src/app/page.tsx", "src/app/page.tsx"))
        self.assertTrue(paths_overlap("./src/components/", "src/components/Drawer.tsx"))
        self.assertTrue(paths_overlap("src/app/api/*", "src/app/api/health/route.ts"))
        self.assertTrue(paths_overlap("src/app/api/**", "src/app/api/agent/route.ts"))
        # Must compare segments, not raw string prefix
        self.assertFalse(paths_overlap("src/components/Hero.tsx", "src/components/HeroExtra.tsx"))
        self.assertFalse(paths_overlap("src/components/Hero", "src/components/HeroExtra/Card.tsx"))
        self.assertFalse(paths_overlap("src/components/Drawer.tsx", "src/lib/agent.ts"))

    def test_two_slice_all_parallel_single_wave(self):
        plan = default_two_slice_plan("Alberta Benefits")
        sched = build_execution_waves(plan, app_name="Alberta Benefits")

        self.assertFalse(sched["fallback_used"])
        self.assertEqual(sched["total_slices"], 2)
        self.assertEqual(sched["total_waves"], 1)
        self.assertEqual(sched["waves"][0]["execution"], "parallel")
        self.assertEqual(sched["waves"][0]["slice_ids"], ["slice-1", "slice-2"])

        by_id = {s["id"]: s for s in sched["slices"]}
        self.assertTrue(by_id["slice-1"]["allow_inline_build"])
        self.assertFalse(by_id["slice-2"]["allow_inline_build"])

    def test_four_slice_diamond_dag_groups_into_two_waves(self):
        plan = {
            "rationale": "Boot Hero early while Agent and Receipts build in parallel, then integrate in Wave 2.",
            "slices": [
                {
                    "id": "slice-1",
                    "title": "App Shell & Hero Flow",
                    "kind": "ui_shell",
                    "depends_on": [],
                    "owned_paths": ["src/app/layout.tsx", "src/app/globals.css", "src/app/page.tsx", "src/components/Hero.tsx"],
                    "boots_preview": True,
                    "goal": "Boot Hero flow",
                    "acceptance_checks": ["Hero works"],
                },
                {
                    "id": "slice-2",
                    "title": "Live Gemini Agent & API",
                    "kind": "backend_api",
                    "depends_on": [],
                    "owned_paths": ["src/lib/agent.ts", "src/app/api/agent/route.ts", "src/app/api/health/route.ts"],
                    "boots_preview": False,
                    "goal": "Live agent routes",
                    "acceptance_checks": ["Health ready"],
                },
                {
                    "id": "slice-3",
                    "title": "Receipts Drawer Module",
                    "kind": "ui_module",
                    "depends_on": [],
                    "owned_paths": ["src/components/ReceiptsDrawer.tsx"],
                    "boots_preview": False,
                    "goal": "3-tab drawer",
                    "acceptance_checks": ["Strict props compile"],
                },
                {
                    "id": "slice-4",
                    "title": "Handshake & Wiring",
                    "kind": "integration",
                    "depends_on": ["slice-1", "slice-2", "slice-3"],
                    "owned_paths": ["src/app/page.tsx", "src/components/Handshake.tsx"],
                    "boots_preview": True,
                    "goal": "Wire Wave 1 modules",
                    "acceptance_checks": ["All personas work"],
                },
            ],
        }
        sched = build_execution_waves(plan, max_parallel=3)

        self.assertFalse(sched["fallback_used"])
        self.assertEqual(sched["total_slices"], 4)
        self.assertEqual(sched["total_waves"], 2)
        self.assertEqual(sched["waves"][0]["execution"], "parallel")
        self.assertEqual(sched["waves"][0]["slice_ids"], ["slice-1", "slice-2", "slice-3"])
        self.assertEqual(sched["waves"][1]["execution"], "serial")
        self.assertEqual(sched["waves"][1]["slice_ids"], ["slice-4"])

        # Only 1 inline builder in parallel Wave 1, and Wave 2 serial integration can also build
        w1_builders = [s["id"] for s in sched["waves"][0]["slices"] if s["allow_inline_build"]]
        self.assertEqual(w1_builders, ["slice-1"])
        self.assertTrue(sched["waves"][1]["slices"][0]["allow_inline_build"])

    def test_auto_serializes_overlapping_owned_paths_and_ripples_dependents(self):
        plan = {
            "slices": [
                {
                    "id": "slice-1",
                    "title": "App Shell",
                    "kind": "ui_shell",
                    "depends_on": [],
                    "owned_paths": ["src/app/page.tsx", "src/components/Hero.tsx"],
                    "boots_preview": True,
                    "goal": "Shell",
                },
                {
                    "id": "slice-2",
                    "title": "Agent API",
                    "kind": "backend_api",
                    "depends_on": [],
                    "owned_paths": ["src/lib/agent.ts", "src/app/api"],
                    "boots_preview": False,
                    "goal": "API",
                },
                {
                    "id": "slice-3",
                    "title": "Conflicting Page Edit",
                    "kind": "ui_module",
                    "depends_on": [],
                    "owned_paths": ["src/app/page.tsx", "src/components/Drawer.tsx"],
                    "boots_preview": False,
                    "goal": "Edits page.tsx too",
                },
                {
                    "id": "slice-4",
                    "title": "Dependent Polish",
                    "kind": "integration",
                    "depends_on": ["slice-3"],
                    "owned_paths": ["src/components/Footer.tsx"],
                    "boots_preview": False,
                    "goal": "Depends on slice-3",
                },
            ]
        }
        sched = build_execution_waves(plan, max_parallel=3)

        self.assertEqual(sched["total_waves"], 3)
        self.assertEqual(sched["waves"][0]["slice_ids"], ["slice-1", "slice-2"])
        self.assertEqual(sched["waves"][1]["slice_ids"], ["slice-3"])
        self.assertEqual(sched["waves"][2]["slice_ids"], ["slice-4"])
        by_id = {s["id"]: s for s in sched["slices"]}
        self.assertIn("slice-1", by_id["slice-3"]["auto_serialized_after"])
        self.assertIn("slice-1", by_id["slice-3"]["depends_on"])
        self.assertTrue(any("Auto-serialized slice-3 after slice-1" in a for a in sched["adjustments"]))

    def test_max_parallel_spills_fourth_independent_slice_into_next_wave(self):
        plan = {
            "slices": [
                {"id": "s1", "title": "Shell", "kind": "ui_shell", "owned_paths": ["src/app/page.tsx"]},
                {"id": "s2", "title": "API", "kind": "backend_api", "owned_paths": ["src/app/api"]},
                {"id": "s3", "title": "Drawer", "kind": "ui_module", "owned_paths": ["src/components/Drawer.tsx"]},
                {"id": "s4", "title": "Voice", "kind": "ui_module", "owned_paths": ["src/components/Voice.tsx"]},
            ]
        }
        sched = build_execution_waves(plan, max_parallel=3)
        self.assertEqual(sched["total_waves"], 2)
        self.assertEqual(len(sched["waves"][0]["slice_ids"]), 3)
        self.assertEqual(sched["waves"][1]["slice_ids"], ["s4"])
        self.assertTrue(any("Deferred s4 to Wave 2" in a for a in sched["adjustments"]))

    def test_cycle_and_empty_plan_fallback_to_two_slices(self):
        cyclic = {
            "slices": [
                {"id": "a", "title": "A", "kind": "ui_shell", "depends_on": ["b"], "owned_paths": ["src/a.ts"]},
                {"id": "b", "title": "B", "kind": "backend_api", "depends_on": ["a"], "owned_paths": ["src/b.ts"]},
            ]
        }
        sched_cyclic = build_execution_waves(cyclic, app_name="TestApp")
        self.assertTrue(sched_cyclic["fallback_used"])
        self.assertEqual(sched_cyclic["total_slices"], 2)
        self.assertIn("cycle", sched_cyclic["fallback_reason"].lower())

        sched_empty = build_execution_waves({}, app_name="TestApp")
        self.assertTrue(sched_empty["fallback_used"])
        self.assertEqual(sched_empty["total_slices"], 2)

    def test_clamps_six_slices_losslessly_to_five_preserving_integration(self):
        plan = {
            "slices": [
                {"id": "s1", "title": "Shell", "kind": "ui_shell", "owned_paths": ["src/app/page.tsx"]},
                {"id": "s2", "title": "API", "kind": "backend_api", "owned_paths": ["src/app/api"]},
                {"id": "s3", "title": "Mod 1", "kind": "ui_module", "owned_paths": ["src/components/M1.tsx"]},
                {"id": "s4", "title": "Mod 2", "kind": "ui_module", "owned_paths": ["src/components/M2.tsx"]},
                {"id": "s5", "title": "Mod 3", "kind": "ui_module", "owned_paths": ["src/components/M3.tsx"]},
                {
                    "id": "s6",
                    "title": "Final Integration",
                    "kind": "integration",
                    "depends_on": ["s1", "s2", "s3", "s4", "s5"],
                    "owned_paths": ["src/components/Wire.tsx"],
                },
            ]
        }
        sched = build_execution_waves(plan, max_parallel=3)
        self.assertEqual(sched["total_slices"], 5)
        ids = {s["id"] for s in sched["slices"]}
        self.assertIn("s6", ids)
        s6 = next(s for s in sched["slices"] if s["id"] == "s6")
        self.assertIn("src/components/M3.tsx", s6["owned_paths"])

    def test_stage_payload_and_markdown_rendering(self):
        plan = {
            "slices": [
                {"id": "slice-1", "title": "Shell", "kind": "ui_shell", "owned_paths": ["src/app/page.tsx"]},
                {"id": "slice-2", "title": "API", "kind": "backend_api", "owned_paths": ["src/app/api"]},
                {"id": "slice-3", "title": "Wire", "kind": "integration", "depends_on": ["slice-1", "slice-2"], "owned_paths": ["src/app/page.tsx"]},
            ]
        }
        sched = build_execution_waves(plan)
        payload = build_stage_slices_payload(
            sched,
            status_by_id={"slice-1": "done", "slice-2": "working", "slice-3": "pending"},
            current_wave=1,
        )
        self.assertEqual(payload["totalSlices"], 3)
        self.assertEqual(payload["completedSlices"], 1)
        self.assertEqual(payload["currentSlice"], 2)
        self.assertEqual(payload["currentWave"], 1)
        self.assertEqual(payload["totalWaves"], 2)
        self.assertEqual(payload["parallelActive"], 1)
        self.assertEqual(len(payload["slices"]), 3)

        md = render_slices_markdown(sched, app_name="Care Bridge")
        self.assertIn("## Slice 1: Shell", md)
        self.assertIn("## Slice 2: API", md)
        self.assertIn("## Slice 3: Wire", md)
        self.assertIn("Wave 1 (Parallel:", md)
        self.assertIn("Wave 2 (Serial:", md)

    def test_polyglot_four_slice_all_parallel_single_wave(self):
        plan = default_polyglot_four_slice_plan("Alberta Direct")
        sched = build_execution_waves(
            plan,
            app_name="Alberta Direct",
            architecture_track="polyglot_adk_mcp",
        )

        self.assertFalse(sched["fallback_used"])
        self.assertEqual(sched["architecture_track"], "polyglot_adk_mcp")
        self.assertEqual(sched["total_slices"], 4)
        self.assertEqual(sched["total_waves"], 1)
        self.assertEqual(sched["max_parallel"], 4)
        self.assertEqual(sched["waves"][0]["execution"], "parallel")
        self.assertEqual(len(sched["waves"][0]["slice_ids"]), 4)

        by_kind = {s["kind"]: s for s in sched["slices"]}
        self.assertEqual([s["kind"] for s in sched["slices"]], ["fastapi_state", "adk_agent", "citizen_portal", "mcp_app_plugin"])
        self.assertEqual([s["id"] for s in sched["slices"]], ["slice-1", "slice-2", "slice-3", "slice-4"])
        self.assertEqual([s["index"] for s in sched["slices"]], [1, 2, 3, 4])
        self.assertEqual(by_kind["fastapi_state"]["owned_paths"], ["backend"])
        self.assertEqual(by_kind["adk_agent"]["owned_paths"], ["alberta-direct"])
        self.assertEqual(by_kind["citizen_portal"]["owned_paths"], ["frontend"])
        self.assertEqual(by_kind["mcp_app_plugin"]["owned_paths"], ["alberta-gov-plugin"])
        self.assertTrue(by_kind["citizen_portal"]["allow_inline_build"])
        self.assertTrue(by_kind["mcp_app_plugin"]["allow_inline_build"])

        md = render_slices_markdown(sched, app_name="Alberta Direct")
        self.assertIn("`polyglot_adk_mcp`", md)
        self.assertIn(":8000", md)
        self.assertIn(":8081", md)
        self.assertIn(":3000", md)

    def test_polyglot_empty_plan_falls_back_to_four_slices(self):
        sched = build_execution_waves({}, app_name="Alberta Direct", architecture_track="polyglot_adk_mcp")
        self.assertTrue(sched["fallback_used"])
        self.assertEqual(sched["total_slices"], 4)
        self.assertEqual(sched["total_waves"], 1)

    def test_polyglot_include_adk_false_produces_three_parallel_slices(self):
        plan = default_polyglot_four_slice_plan("Alberta Direct", include_adk=True)
        sched = build_execution_waves(
            plan,
            app_name="Alberta Direct",
            architecture_track="polyglot_adk_mcp",
            include_adk=False,
        )
        self.assertFalse(sched["fallback_used"])
        self.assertEqual(sched["total_slices"], 3)
        self.assertEqual(sched["total_waves"], 1)
        kinds = [s["kind"] for s in sched["slices"]]
        self.assertEqual(kinds, ["fastapi_state", "citizen_portal", "mcp_app_plugin"])
        self.assertNotIn("adk_agent", kinds)


if __name__ == "__main__":
    unittest.main()
