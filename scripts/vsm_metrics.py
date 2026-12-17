"""Deterministic Value Stream Mapping (VSM) metrics and normalization helpers.

Pure-Python, zero-dependency module used by `scripts/vibe_sprint_workflow.py`
(loaded via importlib.util so it stays 100% unit-testable outside run_workflow).

Responsibilities:
  - Normalize per-step `step["vsm"]` metadata safely from `execution_mode`,
    `shares_data_externally`, and `requires_human_interaction`.
  - Compute exact As-Is vs. To-Be rollups (active touch minutes, calendar wait
    days, portal handoffs, fields retyped, Flow Efficiency percentage, and
    preserved statutory guardrails).
  - Dynamically reflect paper-mail wait times when a citizen selects
    `paper_form.chosen_paper_mail = True`.
  - Enforce the plain-language citizen rule (zero bare Lean Six Sigma or
    technical acronyms) on `savings.citizen_plain_summary`.
"""

from __future__ import annotations

import json
from pathlib import Path
import re
from typing import Any


VALID_STEP_CLASSES = ("value_add", "statutory_guardrail", "eliminated_waste")

_BARE_ACRONYM_MAP: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"%C&A\b"), "first-time-right accuracy"),
    (re.compile(r"\bVSM\b"), "service timeline"),
    (re.compile(r"\bNNVA\b"), "required safeguard"),
    (re.compile(r"\bNVA\b"), "unnecessary paperwork"),
    (re.compile(r"\bPII\b"), "personal details"),
    (re.compile(r"\bHITL\b"), "your approval"),
    (re.compile(r"\bMCP\b"), "Connected Assistant"),
)


def _to_non_negative_float(value: Any, default: float = 0.0) -> float:
    try:
        num = float(value)
        if num != num:  # NaN check
            return default
        return max(0.0, num)
    except (TypeError, ValueError):
        return default


def _to_non_negative_int(value: Any, default: int = 0) -> int:
    try:
        num = int(round(float(value)))
        return max(0, num)
    except (TypeError, ValueError):
        return default


def _clean_number(value: float) -> int | float:
    rounded = round(float(value), 1)
    return int(rounded) if rounded.is_integer() else rounded


def compute_flow_efficiency_pct(touch_minutes: float, wait_days: float) -> float:
    """Compute standard Lean Flow Efficiency = PT / (PT + WT) * 100."""
    pt = _to_non_negative_float(touch_minutes, 0.0)
    wt_days = _to_non_negative_float(wait_days, 0.0)
    total_minutes = pt + (wt_days * 1440.0)
    if total_minutes <= 0.0:
        return 0.0
    if wt_days <= 0.0 and pt > 0.0:
        return 100.0
    pct = (pt / total_minutes) * 100.0
    return round(max(0.0, min(100.0, pct)), 2)


def sanitize_citizen_vsm_copy(text: str) -> str:
    """Remove em-dashes and bare Lean/technical acronyms from citizen-facing copy."""
    cleaned = str(text or "").replace("\u2014", " - ").strip()
    for pattern, replacement in _BARE_ACRONYM_MAP:
        cleaned = pattern.sub(replacement, cleaned)
    return re.sub(r"\s{2,}", " ", cleaned).strip()


def normalize_step_vsm(step: dict[str, Any]) -> dict[str, Any]:
    """Return a normalized `vsm` dict for a workflow step without mutating input."""
    raw = step.get("vsm") if isinstance(step.get("vsm"), dict) else {}
    exec_mode = str(step.get("execution_mode") or step.get("mode") or "auto_api").strip().lower()
    shares_externally = bool(step.get("shares_data_externally"))
    needs_human = bool(step.get("requires_human_interaction")) or exec_mode in (
        "manual_in_person",
        "professional_review",
    )
    has_paper_form = isinstance(step.get("paper_form"), dict) and bool(step.get("paper_form"))

    step_class = str(raw.get("step_class") or "").strip().lower()
    if step_class not in VALID_STEP_CLASSES:
        if exec_mode in ("hitl_consent", "manual_in_person", "professional_review") or needs_human:
            step_class = "statutory_guardrail"
        else:
            step_class = "value_add"

    default_as_is_touch = 20.0 if (needs_human or exec_mode == "hitl_consent") else 15.0
    default_to_be_touch = 10.0 if needs_human else 1.0
    default_as_is_wait = 14.0 if shares_externally else (5.0 if needs_human else 3.0)
    default_to_be_wait = 2.0 if needs_human else 0.0
    default_paper_wait = 21.0 if (shares_externally or has_paper_form) else 0.0
    default_fields = 8 if (shares_externally or exec_mode == "hitl_consent") else 4

    as_is_touch = _to_non_negative_float(raw.get("as_is_touch_minutes"), default_as_is_touch)
    to_be_touch = _to_non_negative_float(raw.get("to_be_touch_minutes"), default_to_be_touch)
    as_is_wait = _to_non_negative_float(raw.get("as_is_wait_days"), default_as_is_wait)
    to_be_wait = _to_non_negative_float(raw.get("to_be_wait_days"), default_to_be_wait)
    paper_wait = _to_non_negative_float(raw.get("paper_mail_wait_days"), default_paper_wait)
    fields_reused = _to_non_negative_int(raw.get("fields_reused"), default_fields)
    handoff_agency = str(raw.get("handoff_agency") or step.get("agency") or "Government of Alberta").strip()
    rework_trap = str(raw.get("rework_trap_prevented") or "").replace("\u2014", " - ").strip()

    return {
        "step_class": step_class,
        "as_is_touch_minutes": _clean_number(as_is_touch),
        "to_be_touch_minutes": _clean_number(to_be_touch),
        "as_is_wait_days": _clean_number(as_is_wait),
        "to_be_wait_days": _clean_number(to_be_wait),
        "paper_mail_wait_days": _clean_number(paper_wait),
        "fields_reused": fields_reused,
        "handoff_agency": handoff_agency,
        "rework_trap_prevented": rework_trap,
    }


def _build_citizen_plain_summary(
    *,
    as_is_touch: int | float,
    to_be_touch: int | float,
    as_is_handoffs: int,
    to_be_wait: int | float,
    to_be_fields: int,
    in_person_count: int,
    paper_mail_count: int,
) -> str:
    forms_phrase = f"{as_is_handoffs} separate forms" if as_is_handoffs != 1 else "1 separate form"
    parts = [
        f"About {to_be_touch} minutes online today instead of {as_is_touch} minutes across {forms_phrase}",
        f"with {to_be_fields} personal details retyped",
    ]
    summary = ", ".join(parts)
    if paper_mail_count > 0 and to_be_wait > 0:
        summary += f", plus about {to_be_wait} days postal wait for your chosen paper form"
    elif in_person_count == 1:
        summary += ", and 1 scheduled in-person visit"
    elif in_person_count > 1:
        summary += f", and {in_person_count} scheduled in-person visits"
    return sanitize_citizen_vsm_copy(summary + ".")


def compute_value_stream_rollup(
    steps: list[dict[str, Any]],
    existing: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute the canonical `value_stream` rollup across workflow steps."""
    existing = existing if isinstance(existing, dict) else {}
    existing_as_is = existing.get("as_is") if isinstance(existing.get("as_is"), dict) else {}
    existing_to_be = existing.get("to_be") if isinstance(existing.get("to_be"), dict) else {}
    existing_savings = existing.get("savings") if isinstance(existing.get("savings"), dict) else {}

    normalized_steps = [normalize_step_vsm(s) for s in (steps or []) if isinstance(s, dict)]

    as_is_touch = 0.0
    to_be_touch = 0.0
    as_is_wait = 0.0
    to_be_wait = 0.0
    as_is_fields = 0
    guardrails_preserved = 0
    in_person_count = 0
    paper_mail_count = 0
    distinct_agencies: set[str] = set()
    rework_traps: list[str] = []
    seen_traps: set[str] = set()
    highest_wait_note = ""
    highest_wait_days = -1.0

    for raw_step, vsm in zip((s for s in (steps or []) if isinstance(s, dict)), normalized_steps):
        exec_mode = str(raw_step.get("execution_mode") or raw_step.get("mode") or "auto_api").strip().lower()
        paper_form = raw_step.get("paper_form") if isinstance(raw_step.get("paper_form"), dict) else {}
        chose_paper = bool(paper_form.get("chosen_paper_mail"))

        as_is_touch += float(vsm["as_is_touch_minutes"])
        to_be_touch += float(vsm["to_be_touch_minutes"])
        as_is_wait += float(vsm["as_is_wait_days"])
        effective_wait = (
            float(vsm["paper_mail_wait_days"])
            if chose_paper and float(vsm["paper_mail_wait_days"]) > 0.0
            else float(vsm["to_be_wait_days"])
        )
        to_be_wait += effective_wait
        as_is_fields += int(vsm["fields_reused"])

        if vsm["step_class"] == "statutory_guardrail":
            guardrails_preserved += 1
        if exec_mode == "manual_in_person":
            in_person_count += 1
        if chose_paper:
            paper_mail_count += 1
        if vsm["handoff_agency"]:
            distinct_agencies.add(vsm["handoff_agency"])

        trap = vsm["rework_trap_prevented"]
        if trap and trap.lower() not in seen_traps:
            seen_traps.add(trap.lower())
            rework_traps.append(trap)

        if effective_wait > highest_wait_days and effective_wait > 0.0:
            highest_wait_days = effective_wait
            if chose_paper:
                highest_wait_note = (
                    f"Paper mail selected for {vsm['handoff_agency']} adds about "
                    f"{_clean_number(effective_wait)} days of postal transit."
                )
            else:
                highest_wait_note = (
                    f"Required safeguard with {vsm['handoff_agency']} carries about "
                    f"{_clean_number(effective_wait)} days calendar wait."
                )

    for extra_trap in existing.get("rework_traps_prevented") or []:
        t_clean = str(extra_trap or "").replace("\u2014", " - ").strip()
        if t_clean and t_clean.lower() not in seen_traps:
            seen_traps.add(t_clean.lower())
            rework_traps.append(t_clean)

    as_is_handoffs = max(
        len(distinct_agencies),
        _to_non_negative_int(existing_as_is.get("portal_handoffs"), 0),
        1 if normalized_steps else 0,
    )
    computed_to_be_handoffs = (1 if normalized_steps else 0) + in_person_count + paper_mail_count
    to_be_handoffs = min(as_is_handoffs, computed_to_be_handoffs) if as_is_handoffs > 0 else 0
    to_be_fields = _to_non_negative_int(existing_to_be.get("fields_retyped"), 0)

    as_is_touch_clean = _clean_number(as_is_touch)
    to_be_touch_clean = _clean_number(to_be_touch)
    as_is_wait_clean = _clean_number(as_is_wait)
    to_be_wait_clean = _clean_number(to_be_wait)

    existing_summary = str(existing_savings.get("citizen_plain_summary") or "").strip()
    if paper_mail_count > 0 or not existing_summary:
        citizen_summary = _build_citizen_plain_summary(
            as_is_touch=as_is_touch_clean,
            to_be_touch=to_be_touch_clean,
            as_is_handoffs=as_is_handoffs,
            to_be_wait=to_be_wait_clean,
            to_be_fields=to_be_fields,
            in_person_count=in_person_count,
            paper_mail_count=paper_mail_count,
        )
    else:
        citizen_summary = sanitize_citizen_vsm_copy(existing_summary)

    existing_bottleneck = str(existing.get("bottleneck_boundary") or "").replace("\u2014", " - ").strip()
    if paper_mail_count > 0 and highest_wait_note:
        bottleneck = highest_wait_note
    elif existing_bottleneck:
        bottleneck = existing_bottleneck
    elif highest_wait_note:
        bottleneck = highest_wait_note
    else:
        bottleneck = "All eligible provincial steps complete online with zero postal transit wait."

    return {
        "as_is": {
            "touch_minutes": as_is_touch_clean,
            "wait_days": as_is_wait_clean,
            "portal_handoffs": as_is_handoffs,
            "fields_retyped": as_is_fields,
            "flow_efficiency_pct": compute_flow_efficiency_pct(as_is_touch, as_is_wait),
        },
        "to_be": {
            "touch_minutes": to_be_touch_clean,
            "wait_days": to_be_wait_clean,
            "portal_handoffs": to_be_handoffs,
            "fields_retyped": to_be_fields,
            "flow_efficiency_pct": compute_flow_efficiency_pct(to_be_touch, to_be_wait),
        },
        "savings": {
            "touch_minutes_saved": _clean_number(max(0.0, as_is_touch - to_be_touch)),
            "wait_days_saved": _clean_number(max(0.0, as_is_wait - to_be_wait)),
            "fields_eliminated": max(0, as_is_fields - to_be_fields),
            "handoffs_eliminated": max(0, as_is_handoffs - to_be_handoffs),
            "statutory_guardrails_preserved": guardrails_preserved,
            "citizen_plain_summary": citizen_summary,
        },
        "bottleneck_boundary": bottleneck,
        "rework_traps_prevented": rework_traps,
    }


def normalize_state_contract(state: dict[str, Any]) -> dict[str, Any]:
    """Normalize step-level `vsm` and top-level/per-case `value_stream` in place."""
    if not isinstance(state, dict):
        return state

    top_steps = state.get("steps")
    if isinstance(top_steps, list):
        for step in top_steps:
            if isinstance(step, dict):
                step["vsm"] = normalize_step_vsm(step)
        state["value_stream"] = compute_value_stream_rollup(
            top_steps,
            existing=state.get("value_stream") if isinstance(state.get("value_stream"), dict) else None,
        )

    active_cases = state.get("active_cases")
    if isinstance(active_cases, list):
        for case in active_cases:
            if not isinstance(case, dict):
                continue
            case_steps = case.get("steps")
            if isinstance(case_steps, list):
                for step in case_steps:
                    if isinstance(step, dict):
                        step["vsm"] = normalize_step_vsm(step)
                case["value_stream"] = compute_value_stream_rollup(
                    case_steps,
                    existing=case.get("value_stream") if isinstance(case.get("value_stream"), dict) else None,
                )

    return state


def normalize_state_contract_file(contract_path: Path | str) -> dict[str, Any]:
    """Read, normalize, and write `docs/STATE_CONTRACT.json`, returning its rollup."""
    path = Path(contract_path)
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        return {}
    normalized = normalize_state_contract(data)
    path.write_text(json.dumps(normalized, indent=2) + "\n", encoding="utf-8")
    vs = normalized.get("value_stream")
    return vs if isinstance(vs, dict) else {}
