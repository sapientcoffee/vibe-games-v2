"""Unit tests for deterministic Value Stream Mapping (VSM) metrics helpers."""

import json
import tempfile
import unittest
from pathlib import Path

from scripts import vsm_metrics


class VsmMetricsTests(unittest.TestCase):
    def test_flow_efficiency_formula_and_edge_cases(self):
        # 95 touch minutes across 28 wait days = 95 / (95 + 28 * 1440) * 100 = 0.24%
        self.assertEqual(vsm_metrics.compute_flow_efficiency_pct(95, 28), 0.24)
        # Zero wait days with active touch time = 100.0%
        self.assertEqual(vsm_metrics.compute_flow_efficiency_pct(4, 0), 100.0)
        # Zero touch and zero wait = 0.0% (no ZeroDivisionError)
        self.assertEqual(vsm_metrics.compute_flow_efficiency_pct(0, 0), 0.0)

    def test_normalize_step_vsm_infers_safe_defaults(self):
        step_guardrail = {
            "id": "step_registry",
            "agency": "Alberta Registries",
            "execution_mode": "manual_in_person",
            "requires_human_interaction": True,
        }
        vsm = vsm_metrics.normalize_step_vsm(step_guardrail)
        self.assertEqual(vsm["step_class"], "statutory_guardrail")
        self.assertGreater(vsm["as_is_touch_minutes"], 0)
        self.assertGreater(vsm["to_be_wait_days"], 0)
        self.assertEqual(vsm["handoff_agency"], "Alberta Registries")

        step_auto = {
            "id": "step_health",
            "agency": "Alberta Health Care Insurance Plan",
            "execution_mode": "auto_api",
        }
        vsm_auto = vsm_metrics.normalize_step_vsm(step_auto)
        self.assertEqual(vsm_auto["step_class"], "value_add")
        self.assertEqual(vsm_auto["to_be_wait_days"], 0)

    def test_rollup_and_paper_mail_wait_recalculation(self):
        steps = [
            {
                "id": "birth_reg",
                "agency": "Alberta Vital Statistics",
                "execution_mode": "hitl_consent",
                "vsm": {
                    "step_class": "statutory_guardrail",
                    "as_is_touch_minutes": 45,
                    "to_be_touch_minutes": 2,
                    "as_is_wait_days": 14,
                    "to_be_wait_days": 0,
                    "paper_mail_wait_days": 0,
                    "fields_reused": 18,
                    "handoff_agency": "Alberta Vital Statistics",
                    "rework_trap_prevented": "60-minute session timeout wipe on Online Birth Registry",
                },
            },
            {
                "id": "cra_ccb",
                "agency": "Canada Revenue Agency",
                "execution_mode": "hitl_consent",
                "shares_data_externally": True,
                "paper_form": {"form_code": "RC66", "chosen_paper_mail": False},
                "vsm": {
                    "step_class": "value_add",
                    "as_is_touch_minutes": 50,
                    "to_be_touch_minutes": 2,
                    "as_is_wait_days": 14,
                    "to_be_wait_days": 0,
                    "paper_mail_wait_days": 21,
                    "fields_reused": 24,
                    "handoff_agency": "Canada Revenue Agency",
                    "rework_trap_prevented": "Missing marital status sync before Canada Child Benefit filing",
                },
            },
        ]

        digital_rollup = vsm_metrics.compute_value_stream_rollup(steps)
        self.assertEqual(digital_rollup["as_is"]["touch_minutes"], 95)
        self.assertEqual(digital_rollup["as_is"]["wait_days"], 28)
        self.assertEqual(digital_rollup["as_is"]["fields_retyped"], 42)
        self.assertEqual(digital_rollup["as_is"]["flow_efficiency_pct"], 0.24)
        self.assertEqual(digital_rollup["to_be"]["touch_minutes"], 4)
        self.assertEqual(digital_rollup["to_be"]["wait_days"], 0)
        self.assertEqual(digital_rollup["to_be"]["flow_efficiency_pct"], 100.0)
        self.assertEqual(digital_rollup["savings"]["touch_minutes_saved"], 91)
        self.assertEqual(digital_rollup["savings"]["wait_days_saved"], 28)
        self.assertEqual(digital_rollup["savings"]["statutory_guardrails_preserved"], 1)
        self.assertEqual(len(digital_rollup["rework_traps_prevented"]), 2)

        # Citizen opts to mail the federal paper form instead of electronic sharing
        steps[1]["paper_form"]["chosen_paper_mail"] = True
        paper_rollup = vsm_metrics.compute_value_stream_rollup(steps)
        self.assertEqual(paper_rollup["to_be"]["wait_days"], 21)
        self.assertEqual(paper_rollup["savings"]["wait_days_saved"], 7)
        self.assertLess(paper_rollup["to_be"]["flow_efficiency_pct"], 1.0)
        self.assertIn("21 days", paper_rollup["bottleneck_boundary"])
        self.assertIn("postal wait", paper_rollup["savings"]["citizen_plain_summary"])

    def test_sanitize_citizen_vsm_copy_removes_bare_acronyms_and_em_dashes(self):
        raw = "VSM shows NNVA and NVA saved — 99% %C&A with masked PII and HITL via MCP."
        cleaned = vsm_metrics.sanitize_citizen_vsm_copy(raw)
        for forbidden in ("VSM", "NNVA", "NVA", "%C&A", "PII", "HITL", "MCP", "\u2014"):
            self.assertNotIn(forbidden, cleaned)
        self.assertIn("personal details", cleaned)
        self.assertIn("your approval", cleaned)

    def test_normalize_state_contract_file_roundtrip(self):
        sample = {
            "session_id": "ab-demo-01",
            "steps": [
                {
                    "id": "s1",
                    "agency": "Alberta Health Care Insurance Plan",
                    "execution_mode": "auto_api",
                }
            ],
            "active_cases": [
                {
                    "id": "case-1",
                    "steps": [
                        {
                            "id": "s1",
                            "agency": "Alberta Health Care Insurance Plan",
                            "execution_mode": "auto_api",
                        }
                    ],
                }
            ],
        }
        with tempfile.TemporaryDirectory() as tmp:
            contract = Path(tmp) / "STATE_CONTRACT.json"
            contract.write_text(json.dumps(sample), encoding="utf-8")
            rollup = vsm_metrics.normalize_state_contract_file(contract)
            self.assertIn("as_is", rollup)
            self.assertIn("to_be", rollup)
            reloaded = json.loads(contract.read_text(encoding="utf-8"))
            self.assertIn("vsm", reloaded["steps"][0])
            self.assertIn("value_stream", reloaded)
            self.assertIn("value_stream", reloaded["active_cases"][0])


if __name__ == "__main__":
    unittest.main()
