#!/usr/bin/env python3
"""Generic live smoke test for any Google ADK agent (single or multi-stage).

Runs the real ADK `root_agent` via `google.adk.runners.InMemoryRunner` (the same
execution engine used by `adk web` and FastAPI) and verifies that:
  1. The configured Gemini / Vertex model responds cleanly with non-empty output.
  2. Expected tools actually fire (auto-inferred from SequentialAgent / LlmAgent
     topology or explicitly asserted via --expect-tools).
  3. No stage stalls on a refusal or confirmation-seeking question instead of
     invoking its declared tools.
  4. Declared `output_key` session state entries are populated and any
     --expect-contains markers appear in the output or state.

Zero-config usage (auto-discovers backend/agents/*/agent.py and re-execs inside
backend's uv/.venv environment if google-adk is not in the current Python):
  python3 scripts/smoke_test_adk_agent.py
  python3 scripts/smoke_test_adk_agent.py --backend-dir backend --prompt "..."
  uv --directory backend run python /path/to/smoke_test_adk_agent.py --json
"""

from __future__ import annotations

import argparse
import asyncio
import importlib
import importlib.util
import inspect
import json
import os
import re
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


REFUSAL_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("refusal_cannot", re.compile(r"\b(?:i\s+am\s+sorry|i'm\s+sorry|sorry),?\s+i\s+(?:cannot|can't)\b", re.I)),
    ("refusal_tools", re.compile(r"\bcannot\b.{0,60}\bwith\s+the\s+available\s+tools\b", re.I)),
    ("refusal_only_provide", re.compile(r"\bi\s+can\s+only\s+(?:provide|perform|handle|assist\s+with)\b", re.I)),
    ("confirm_would_you_like", re.compile(r"\bwould\s+you\s+like\s+me\s+to\b", re.I)),
    ("confirm_shall_i", re.compile(r"\bshall\s+i\s+(?:proceed|continue|get|run|fetch|call)\b", re.I)),
    ("confirm_do_you_want", re.compile(r"\bdo\s+you\s+want\s+me\s+to\b", re.I)),
    ("confirm_please_confirm", re.compile(r"\bplease\s+confirm\s+(?:if|whether|that)\s+you\b", re.I)),
    ("missing_context_stall", re.compile(r"\bi\s+need\s+(?:the\s+)?[a-z0-9_\- ]{3,50}\s+to\s+(?:proceed|continue|compute)\b", re.I)),
]


@dataclass
class StageSpec:
    name: str
    agent_type: str
    tools: list[str] = field(default_factory=list)
    output_key: str | None = None
    description: str = ""


@dataclass
class StageTrace:
    name: str
    tool_calls: list[str] = field(default_factory=list)
    tool_responses: list[str] = field(default_factory=list)
    texts: list[str] = field(default_factory=list)


_DOTENV_LOCATION_OVERRIDE_KEYS = frozenset({"GOOGLE_CLOUD_LOCATION"})


def load_dotenv_file(
    env_path: Path,
    *,
    override_keys: frozenset[str] = frozenset(),
) -> bool:
    """Load KEY=VALUE pairs from a .env file, overriding only explicitly allowed keys."""
    if not env_path.is_file():
        return False
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        if key and value != "" and (key in override_keys or not os.environ.get(key, "").strip()):
            os.environ[key] = value
    return True


def normalize_vertex_location(env: Any = None) -> str | None:
    """Force GOOGLE_CLOUD_LOCATION=global when MODEL_ID is a global-only Gemini 3/4 model."""
    target = os.environ if env is None else env
    model_id = str(target.get("MODEL_ID", "")).strip().lower()
    loc = str(target.get("GOOGLE_CLOUD_LOCATION", "")).strip()
    if model_id.startswith(("gemini-4", "gemini-3")) and loc != "global":
        target["GOOGLE_CLOUD_LOCATION"] = "global"
        return "global"
    return loc or None


def detect_live_credentials() -> tuple[bool, str]:
    """Detect whether Gemini AI Studio or Vertex AI credentials are configured."""
    use_vertex = os.getenv("GOOGLE_GENAI_USE_VERTEXAI", "").strip().lower() in {"1", "true", "yes"}
    if use_vertex and os.getenv("GOOGLE_CLOUD_PROJECT", "").strip():
        return True, "vertex"
    if os.getenv("GEMINI_API_KEY", "").strip() or os.getenv("GOOGLE_API_KEY", "").strip():
        return True, "aistudio"
    if os.getenv("GOOGLE_CLOUD_PROJECT", "").strip():
        return True, "vertex"
    return False, "none"


def maybe_reexec_in_backend_env(backend_dir: Path) -> None:
    """If google.adk is missing in current Python, transparently re-exec via backend venv/uv."""
    if os.environ.get("_VIBE_ADK_SMOKE_REEXEC") == "1":
        return
    try:
        importlib.import_module("google.adk")
        return
    except ImportError:
        pass

    env = os.environ.copy()
    env["_VIBE_ADK_SMOKE_REEXEC"] = "1"
    script_path = str(Path(__file__).resolve())

    venv_python = backend_dir / ".venv" / "bin" / "python"
    if venv_python.is_file():
        proc = subprocess.run([str(venv_python), script_path, *sys.argv[1:]], env=env)
        sys.exit(proc.returncode)

    if shutil.which("uv") and (backend_dir / "pyproject.toml").is_file():
        proc = subprocess.run(
            ["uv", "--directory", str(backend_dir), "run", "python", script_path, *sys.argv[1:]],
            env=env,
        )
        sys.exit(proc.returncode)


def discover_agent_files(backend_dir: Path, explicit_agent_dir: str | None) -> list[Path]:
    """Find candidate ADK agent.py files in priority order."""
    if explicit_agent_dir:
        candidate = Path(explicit_agent_dir).expanduser().resolve()
        if candidate.is_file():
            return [candidate]
        agent_py = candidate / "agent.py"
        if agent_py.is_file():
            return [agent_py]
        raise FileNotFoundError(f"No agent.py found at {candidate}")

    candidates: list[Path] = []
    agents_root = backend_dir / "agents"
    if agents_root.is_dir():
        for child in sorted(agents_root.iterdir()):
            if child.is_dir() and not child.name.startswith((".", "_")):
                agent_py = child / "agent.py"
                if agent_py.is_file():
                    candidates.append(agent_py)

    if not candidates and backend_dir.is_dir():
        for child in sorted(backend_dir.iterdir()):
            if child.is_dir() and child.name not in {"tests", ".venv", "__pycache__", "node_modules"}:
                agent_py = child / "agent.py"
                if agent_py.is_file():
                    candidates.append(agent_py)
        root_agent_py = backend_dir / "agent.py"
        if root_agent_py.is_file():
            candidates.append(root_agent_py)

    return candidates


def load_agent_from_module_spec(spec: str, backend_dir: Path) -> tuple[Any, Any, Path | None]:
    """Load an agent from 'module.path:attr' format."""
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))
    if ":" in spec:
        mod_name, attr_name = spec.split(":", 1)
    else:
        mod_name, attr_name = spec, "root_agent"
    module = importlib.import_module(mod_name)
    agent_obj = getattr(module, attr_name, None)
    if agent_obj is None:
        raise AttributeError(f"Module '{mod_name}' has no attribute '{attr_name}'")
    mod_file = Path(module.__file__).resolve() if getattr(module, "__file__", None) else None
    return agent_obj, module, mod_file


def load_agent_from_file(agent_py: Path, backend_dir: Path) -> tuple[Any, Any]:
    """Import agent.py using package-aware import when under backend_dir, else file loader."""
    if str(backend_dir) not in sys.path:
        sys.path.insert(0, str(backend_dir))
    parent_dir = str(agent_py.parent.parent)
    if parent_dir not in sys.path:
        sys.path.insert(0, parent_dir)

    module = None
    try:
        rel = agent_py.resolve().relative_to(backend_dir.resolve())
        dotted = ".".join(rel.with_suffix("").parts)
        module = importlib.import_module(dotted)
    except Exception:
        mod_name = f"_vibe_smoke_{agent_py.parent.name}"
        spec = importlib.util.spec_from_file_location(mod_name, agent_py)
        if spec is None or spec.loader is None:
            raise ImportError(f"Could not create import spec for {agent_py}")
        module = importlib.util.module_from_spec(spec)
        sys.modules[mod_name] = module
        spec.loader.exec_module(module)

    for attr in ("root_agent", "agent"):
        obj = getattr(module, attr, None)
        if obj is not None:
            return obj, module

    raise AttributeError(f"Neither 'root_agent' nor 'agent' found in {agent_py}")


def extract_tool_name(tool: Any) -> str:
    """Best-effort tool name extraction across raw functions, FunctionTool, and MCP/BaseTool."""
    if isinstance(tool, str):
        return tool
    name = getattr(tool, "name", None)
    if isinstance(name, str) and name:
        return name
    func = getattr(tool, "func", None)
    if callable(func) and getattr(func, "__name__", None):
        return str(func.__name__)
    if callable(tool) and getattr(tool, "__name__", None):
        return str(tool.__name__)
    return type(tool).__name__


def _iter_child_agents(node: Any) -> list[Any]:
    """Extract child agents from SequentialAgent/ParallelAgent (.sub_agents) or ADK 2.x Workflow (.nodes/.agents/.steps)."""
    children: list[Any] = []
    seen_ids: set[int] = set()

    def _add(item: Any) -> None:
        if item is None:
            return
        # Unwrap Workflow node wrappers that hold an `.agent` attribute
        inner = getattr(item, "agent", None)
        target = inner if inner is not None else item
        if isinstance(target, (str, int, float, bool, bytes)):
            return
        # Only treat objects with agent-like attributes as child nodes
        if not any(
            hasattr(target, attr)
            for attr in ("name", "tools", "sub_agents", "nodes", "output_key", "instruction", "model")
        ):
            return
        oid = id(target)
        if oid not in seen_ids:
            seen_ids.add(oid)
            children.append(target)

    for attr in ("sub_agents", "nodes", "agents", "steps"):
        raw = getattr(node, attr, None)
        if isinstance(raw, dict):
            for val in raw.values():
                _add(val)
        elif isinstance(raw, (list, tuple, set)):
            for val in raw:
                _add(val)

    return children


def introspect_agent(root_agent: Any) -> tuple[str, list[StageSpec]]:
    """Walk the ADK 1.x/2.x agent or Workflow graph and collect leaf/LLM stages with tools and output_keys."""
    root_type = type(root_agent).__name__
    stages: list[StageSpec] = []
    visited: set[int] = set()

    def walk(node: Any) -> None:
        oid = id(node)
        if oid in visited:
            return
        visited.add(oid)
        node_type = type(node).__name__
        children = _iter_child_agents(node)
        raw_tools = getattr(node, "tools", None) or []
        tool_names = [extract_tool_name(t) for t in raw_tools]
        output_key = getattr(node, "output_key", None)
        if not isinstance(output_key, str) or not output_key.strip():
            output_key = None
        desc = str(getattr(node, "description", "") or "").strip()
        name = str(getattr(node, "name", node_type))

        if children:
            if tool_names or output_key:
                stages.append(
                    StageSpec(
                        name=name,
                        agent_type=node_type,
                        tools=tool_names,
                        output_key=output_key,
                        description=desc,
                    )
                )
            for child in children:
                walk(child)
        else:
            stages.append(
                StageSpec(
                    name=name,
                    agent_type=node_type,
                    tools=tool_names,
                    output_key=output_key,
                    description=desc,
                )
            )

    walk(root_agent)
    return root_type, stages


def resolve_smoke_prompt(
    explicit_prompt: str | None,
    prompt_file: str | None,
    agent_module: Any,
    agent_file: Path | None,
    backend_dir: Path,
    root_agent: Any,
    stages: list[StageSpec],
) -> tuple[str, str]:
    """Resolve a realistic live test prompt from explicit args, module/files, or topology."""
    if explicit_prompt and explicit_prompt.strip():
        return explicit_prompt.strip(), "cli:--prompt"

    if prompt_file:
        p = Path(prompt_file).expanduser().resolve()
        raw = p.read_text(encoding="utf-8").strip()
        if p.suffix.lower() == ".json":
            data = json.loads(raw)
            if isinstance(data, dict) and isinstance(data.get("prompt"), str):
                return data["prompt"].strip(), f"file:{p.name}"
        if raw:
            return raw, f"file:{p.name}"

    for attr in ("SMOKE_PROMPT", "SAMPLE_PROMPT", "DEFAULT_SMOKE_PROMPT"):
        val = getattr(agent_module, attr, None)
        if isinstance(val, str) and val.strip():
            return val.strip(), f"module:{attr}"

    if agent_file is not None:
        for candidate_name in ("smoke_prompt.txt", "smoke_test.json", "eval_smoke.json"):
            cand = agent_file.parent / candidate_name
            if cand.is_file():
                text = cand.read_text(encoding="utf-8").strip()
                if cand.suffix == ".json":
                    try:
                        parsed = json.loads(text)
                        if isinstance(parsed, dict) and isinstance(parsed.get("prompt"), str):
                            return parsed["prompt"].strip(), f"file:{cand}"
                    except Exception:
                        pass
                elif text:
                    return text, f"file:{cand}"

    for helper_mod in ("catalog", "fixtures", "presets"):
        if (backend_dir / f"{helper_mod}.py").is_file():
            try:
                mod = importlib.import_module(helper_mod)
                for attr in ("SMOKE_PROMPT", "SAMPLE_PROMPT", "DEFAULT_SMOKE_PROMPT"):
                    val = getattr(mod, attr, None)
                    if isinstance(val, str) and val.strip():
                        return val.strip(), f"{helper_mod}:{attr}"
                for attr in ("PRESETS", "SCENARIOS", "SEEDED_PRESETS"):
                    presets = getattr(mod, attr, None)
                    if isinstance(presets, list) and presets:
                        first = presets[0]
                        if isinstance(first, dict):
                            for key in ("prompt", "query", "input", "sample_prompt"):
                                if isinstance(first.get(key), str) and first[key].strip():
                                    return first[key].strip(), f"{helper_mod}:{attr}[0].{key}"
                            compact = json.dumps(first, default=str)[:500]
                            return (
                                f"Execute the full workflow immediately for this request payload: {compact}. "
                                "Use your tools and return the complete result without asking for confirmation."
                            ), f"{helper_mod}:{attr}[0]"
            except Exception:
                pass

    all_tools: list[str] = []
    for st in stages:
        for t in st.tools:
            if t not in all_tools:
                all_tools.append(t)
    root_desc = str(getattr(root_agent, "description", "") or getattr(root_agent, "name", "agent")).strip()
    if all_tools:
        tools_csv = ", ".join(all_tools)
        return (
            f"Run a complete end-to-end sample execution for {root_desc} using realistic default "
            f"domain inputs. Execute all required steps immediately using your tools ({tools_csv}) "
            "and return the final structured result without asking for confirmation."
        ), "auto:topology"

    return (
        f"Provide a concise sample response demonstrating your core capability for {root_desc}."
    ), "auto:topology"


def find_refusal_match(text: str) -> str | None:
    """Return pattern label if text looks like a refusal or confirmation-seeking stall."""
    for label, pattern in REFUSAL_PATTERNS:
        if pattern.search(text):
            return label
    return None


def is_subsequence(expected: list[str], actual: list[str]) -> bool:
    """Return True if all expected items appear in actual in the same relative order."""
    it = iter(actual)
    return all(item in it for item in expected)


def _event_requests_hitl_confirmation(event: Any, call_names: list[str]) -> bool:
    """Return True if an ADK event represents an intentional HITL request_confirmation pause."""
    for name in call_names:
        lower = name.lower()
        if "request_confirmation" in lower or lower == "adk_request_confirmation":
            return True
    actions = getattr(event, "actions", None)
    if actions is not None:
        req_conf = getattr(actions, "requested_tool_confirmations", None)
        if req_conf:
            return True
    return False


async def run_agent_live(root_agent: Any, prompt: str, timeout_secs: int) -> tuple[dict[str, StageTrace], list[str], dict[str, Any], str, bool]:
    """Execute root_agent via ADK InMemoryRunner and capture per-stage traces, state, and HITL pauses."""
    from google.adk.runners import InMemoryRunner
    from google.genai import types

    app_name = "vibe_adk_smoke_test"
    user_id = "smoke_tester"
    runner = InMemoryRunner(agent=root_agent, app_name=app_name)

    create_session = runner.session_service.create_session
    if inspect.iscoroutinefunction(create_session):
        session = await create_session(app_name=app_name, user_id=user_id)
    else:
        session = create_session(app_name=app_name, user_id=user_id)

    content = types.Content(role="user", parts=[types.Part.from_text(text=prompt)])

    traces: dict[str, StageTrace] = {}
    ordered_tool_calls: list[str] = []
    final_texts: list[str] = []
    hitl_paused = False

    async def _consume() -> None:
        nonlocal hitl_paused
        async for event in runner.run_async(
            user_id=user_id,
            session_id=session.id,
            new_message=content,
        ):
            author = str(getattr(event, "author", None) or "unknown")
            trace = traces.setdefault(author, StageTrace(name=author))

            event_call_names: list[str] = []
            get_calls = getattr(event, "get_function_calls", None)
            if callable(get_calls):
                for call in get_calls() or []:
                    call_name = str(getattr(call, "name", None) or "unknown_tool")
                    trace.tool_calls.append(call_name)
                    ordered_tool_calls.append(call_name)
                    event_call_names.append(call_name)

            if _event_requests_hitl_confirmation(event, event_call_names):
                hitl_paused = True

            get_resps = getattr(event, "get_function_responses", None)
            if callable(get_resps):
                for resp in get_resps() or []:
                    resp_name = str(getattr(resp, "name", None) or "unknown_tool")
                    trace.tool_responses.append(resp_name)

            ev_content = getattr(event, "content", None)
            parts = getattr(ev_content, "parts", None) or []
            for part in parts:
                part_text = getattr(part, "text", None)
                if isinstance(part_text, str) and part_text.strip():
                    cleaned = part_text.strip()
                    trace.texts.append(cleaned)
                    final_texts.append(cleaned)

    await asyncio.wait_for(_consume(), timeout=timeout_secs)

    get_session = runner.session_service.get_session
    if inspect.iscoroutinefunction(get_session):
        updated_session = await get_session(app_name=app_name, user_id=user_id, session_id=session.id)
    else:
        updated_session = get_session(app_name=app_name, user_id=user_id, session_id=session.id)

    state = dict(getattr(updated_session, "state", None) or {})
    final_text = final_texts[-1] if final_texts else ""
    return traces, ordered_tool_calls, state, final_text, hitl_paused


def evaluate_smoke_run(
    root_type: str,
    stages: list[StageSpec],
    traces: dict[str, StageTrace],
    ordered_tool_calls: list[str],
    state: dict[str, Any],
    final_text: str,
    expect_tools: list[str],
    expect_contains: list[str],
    min_tools: int | None,
    require_ordered: bool,
    hitl_paused: bool = False,
) -> list[str]:
    """Evaluate all generic invariants and return actionable failure strings."""
    failures: list[str] = []

    all_text = "\n".join(
        text for trace in traces.values() for text in trace.texts
    ).strip()
    if not final_text.strip() and not all_text and not hitl_paused:
        failures.append("Model returned empty output across all stages.")

    # 1. Explicit tool expectations
    if expect_tools:
        missing = [t for t in expect_tools if t not in ordered_tool_calls]
        if missing and not hitl_paused:
            failures.append(
                f"Expected tools not called: {missing}. Actual tool trajectory: {ordered_tool_calls}."
            )
        elif not missing and (require_ordered or root_type == "SequentialAgent") and not is_subsequence(
            expect_tools, ordered_tool_calls
        ):
            failures.append(
                f"Expected tools did not fire in order {expect_tools}. Actual trajectory: {ordered_tool_calls}."
            )
    else:
        # 2. Auto-inferred topology tool expectations
        if root_type == "SequentialAgent" and not hitl_paused:
            for st in stages:
                if not st.tools:
                    continue
                st_trace = traces.get(st.name)
                st_calls = st_trace.tool_calls if st_trace else []
                if not st_calls:
                    snippet = ""
                    if st_trace and st_trace.texts:
                        snippet = f" Output was: {st_trace.texts[-1][:180]!r}"
                    failures.append(
                        f"SequentialAgent stage '{st.name}' invoked 0 tools (declared tools: {st.tools}).{snippet} "
                        "Update its instruction so it knows its stage role, never refuses downstream requests, "
                        "never asks for confirmation, and invokes its tool immediately."
                    )
        else:
            total_declared_tools = sum(len(st.tools) for st in stages)
            required_min = min_tools if min_tools is not None else (1 if total_declared_tools > 0 else 0)
            if len(ordered_tool_calls) < required_min and not hitl_paused:
                failures.append(
                    f"Expected at least {required_min} tool call(s), but only {len(ordered_tool_calls)} fired "
                    f"(actual: {ordered_tool_calls})."
                )

    # 3. Refusal / confirmation stall detection on stages that skipped their tools (exempt native HITL pauses)
    if not hitl_paused:
        stage_by_name = {st.name: st for st in stages}
        for author, trace in traces.items():
            if author == "user":
                continue
            stage_spec = stage_by_name.get(author)
            declared_tools = stage_spec.tools if stage_spec else []
            joined_stage_text = " ".join(trace.texts)
            refusal_label = find_refusal_match(joined_stage_text)
            if refusal_label and (
                (declared_tools and not trace.tool_calls) or (not ordered_tool_calls)
            ):
                failures.append(
                    f"Stage '{author}' stalled with refusal/confirmation pattern '{refusal_label}' "
                    f"without calling tools: {joined_stage_text[:200]!r}"
                )

    # 4. Declared output_key population check (if HITL paused cleanly, only require output_keys from executed stages)
    for st in stages:
        if st.output_key:
            if hitl_paused and st.name not in traces:
                continue
            val = state.get(st.output_key)
            if val is None or (isinstance(val, str) and not val.strip()):
                failures.append(
                    f"Stage '{st.name}' declared output_key='{st.output_key}', "
                    "but session.state did not contain a non-empty value for it."
                )

    # 5. Expected output substring checks
    if expect_contains:
        haystack = (all_text + "\n" + json.dumps(state, default=str)).lower()
        for needle in expect_contains:
            if needle.lower() not in haystack:
                failures.append(f"Expected marker {needle!r} not found in agent output or session state.")

    return failures


QUOTA_ERROR_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b429\b"),
    re.compile(r"resource[_\s-]?exhausted", re.I),
    re.compile(r"quota\s+exceeded", re.I),
    re.compile(r"rate[_\s-]?limit", re.I),
    re.compile(r"too\s+many\s+requests", re.I),
)


def is_quota_error(error_text: str | None) -> bool:
    """Return True if an exception message indicates upstream 429 / TPM quota exhaustion."""
    if not error_text:
        return False
    return any(pat.search(error_text) for pat in QUOTA_ERROR_PATTERNS)


def parse_csv(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [item.strip() for item in raw.split(",") if item.strip()]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Generic live smoke test for any Google ADK agent."
    )
    parser.add_argument(
        "--backend-dir",
        default=None,
        help="Path to the ADK directory containing app/agent.py or agents/ (auto-detects alberta-direct/ then backend/).",
    )
    parser.add_argument(
        "--agent-dir",
        default=None,
        help="Optional path to a specific agent directory or agent.py file.",
    )
    parser.add_argument(
        "--agent-module",
        default=None,
        help="Optional Python import path 'module.path:root_agent'.",
    )
    parser.add_argument(
        "--prompt",
        default=None,
        help="Optional explicit live test prompt (otherwise auto-discovered from agent/catalog/topology).",
    )
    parser.add_argument(
        "--prompt-file",
        default=None,
        help="Optional path to a .txt or .json file containing the smoke prompt.",
    )
    parser.add_argument(
        "--expect-tools",
        default=None,
        help="Optional comma-separated list of tool names expected to fire.",
    )
    parser.add_argument(
        "--expect-contains",
        default=None,
        help="Optional comma-separated list of case-insensitive strings expected in output/state.",
    )
    parser.add_argument(
        "--min-tools",
        type=int,
        default=None,
        help="Minimum number of tool calls required for non-SequentialAgent roots (default: 1 if tools exist).",
    )
    parser.add_argument(
        "--ordered",
        action="store_true",
        help="Enforce --expect-tools order even for non-SequentialAgent roots.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=None,
        help="Timeout in seconds for the live ADK run (default: 45 with --soft-quota, else 90).",
    )
    parser.add_argument(
        "--soft-quota",
        action="store_true",
        help=(
            "Fail fast on 429 RESOURCE_EXHAUSTED and exit 0 (status='quota_deferred') so intermediate "
            "slices do not burn minutes retrying an exhausted TPM bucket."
        ),
    )
    parser.add_argument(
        "--require-live",
        action="store_true",
        help="Fail with exit code 1 if no live credentials are configured (default: skip cleanly).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print structured JSON report to stdout.",
    )
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    cwd = Path.cwd().resolve()
    if args.backend_dir:
        backend_dir = Path(args.backend_dir)
        if not backend_dir.is_absolute():
            backend_dir = (cwd / backend_dir).resolve()
    elif (cwd / "alberta-direct" / "app" / "agent.py").is_file() or (cwd / "alberta-direct").is_dir():
        backend_dir = (cwd / "alberta-direct").resolve()
    else:
        backend_dir = (cwd / "backend").resolve()
    if not backend_dir.exists() and (cwd / "agents").is_dir():
        backend_dir = cwd

    # Ensure we run inside the backend venv / uv project when google.adk is installed there
    maybe_reexec_in_backend_env(backend_dir)

    # Load .env files (root first, then backend_dir/.env so service-local settings win),
    # letting probed GOOGLE_CLOUD_LOCATION override stale regional shell defaults.
    loaded_envs: list[str] = []
    seen_env_paths: set[Path] = set()
    for env_candidate in (cwd / ".env", backend_dir / ".env"):
        resolved_candidate = env_candidate.resolve()
        if resolved_candidate in seen_env_paths:
            continue
        seen_env_paths.add(resolved_candidate)
        if load_dotenv_file(env_candidate, override_keys=_DOTENV_LOCATION_OVERRIDE_KEYS):
            loaded_envs.append(str(env_candidate))
    normalize_vertex_location()

    live_ready, provider = detect_live_credentials()
    if not live_ready:
        report = {
            "status": "skipped" if not args.require_live else "failed",
            "live_ready": False,
            "provider": provider,
            "reason": "No live Gemini/Vertex credentials found in environment or .env.",
        }
        if args.json:
            print(json.dumps(report, indent=2))
        else:
            prefix = "SKIPPED" if not args.require_live else "FAILED"
            print(f"[ADK Live Smoke] {prefix}: {report['reason']}")
        return 1 if args.require_live else 0

    try:
        importlib.import_module("google.adk")
    except ImportError as exc:
        msg = f"google-adk is not installed in Python environment ({sys.executable}): {exc}"
        if args.json:
            print(json.dumps({"status": "failed", "error": msg}, indent=2))
        else:
            print(f"[ADK Live Smoke] FAILED: {msg}", file=sys.stderr)
        return 1

    # Discover & load agent(s)
    targets: list[tuple[Any, Any, Path | None]] = []
    if args.agent_module:
        targets.append(load_agent_from_module_spec(args.agent_module, backend_dir))
    else:
        agent_files = discover_agent_files(backend_dir, args.agent_dir)
        if not agent_files:
            msg = f"No ADK agent.py found under {backend_dir}"
            if args.json:
                print(json.dumps({"status": "failed", "error": msg}, indent=2))
            else:
                print(f"[ADK Live Smoke] FAILED: {msg}", file=sys.stderr)
            return 1
        for af in agent_files:
            load_dotenv_file(af.parent / ".env", override_keys=_DOTENV_LOCATION_OVERRIDE_KEYS)
            normalize_vertex_location()
            agent_obj, module = load_agent_from_file(af, backend_dir)
            targets.append((agent_obj, module, af))

    expect_tools = parse_csv(args.expect_tools)
    expect_contains = parse_csv(args.expect_contains)
    effective_timeout = args.timeout if args.timeout is not None else (45 if args.soft_quota else 90)
    if args.soft_quota:
        # Cap internal SDK retry loops so a 429 fails fast instead of sleeping for 3+ minutes
        os.environ.setdefault("GOOGLE_GENAI_MAX_RETRIES", "1")
        os.environ.setdefault("TENACITY_MAX_ATTEMPTS", "1")

    all_reports: list[dict[str, Any]] = []
    overall_passed = True
    any_quota_deferred = False

    for root_agent, agent_module, agent_file in targets:
        root_type, stages = introspect_agent(root_agent)
        prompt, prompt_source = resolve_smoke_prompt(
            explicit_prompt=args.prompt,
            prompt_file=args.prompt_file,
            agent_module=agent_module,
            agent_file=agent_file,
            backend_dir=backend_dir,
            root_agent=root_agent,
            stages=stages,
        )

        started = time.monotonic()
        error_str: str | None = None
        traces: dict[str, StageTrace] = {}
        ordered_tool_calls: list[str] = []
        state: dict[str, Any] = {}
        final_text = ""

        hitl_paused = False
        try:
            traces, ordered_tool_calls, state, final_text, hitl_paused = asyncio.run(
                run_agent_live(root_agent, prompt, effective_timeout)
            )
        except Exception as exc:
            error_str = f"{type(exc).__name__}: {exc}"

        elapsed_s = round(time.monotonic() - started, 2)
        quota_hit = is_quota_error(error_str)
        quota_deferred = bool(quota_hit and args.soft_quota)
        if quota_deferred:
            any_quota_deferred = True
            failures = []
        elif error_str:
            if quota_hit:
                failures = [
                    f"Transient Vertex/Gemini 429 quota error ({error_str}). "
                    "Do NOT rewrite working agent.py instructions for a rate-limit error; wait briefly or check quota."
                ]
            else:
                failures = [f"Live ADK execution raised {error_str}"]
        else:
            failures = evaluate_smoke_run(
                root_type=root_type,
                stages=stages,
                traces=traces,
                ordered_tool_calls=ordered_tool_calls,
                state=state,
                final_text=final_text,
                expect_tools=expect_tools,
                expect_contains=expect_contains,
                min_tools=args.min_tools,
                require_ordered=args.ordered,
                hitl_paused=hitl_paused,
            )

        passed = len(failures) == 0
        if not passed:
            overall_passed = False

        stage_summaries = []
        for st in stages:
            tr = traces.get(st.name)
            stage_summaries.append(
                {
                    "stage": st.name,
                    "type": st.agent_type,
                    "declared_tools": st.tools,
                    "called_tools": tr.tool_calls if tr else [],
                    "output_key": st.output_key,
                    "output_key_populated": bool(st.output_key and state.get(st.output_key)),
                    "text_preview": (tr.texts[-1][:160] if tr and tr.texts else ""),
                }
            )

        report = {
            "agent_name": str(getattr(root_agent, "name", root_type)),
            "agent_type": root_type,
            "agent_file": str(agent_file) if agent_file else args.agent_module,
            "provider": provider,
            "model_id": os.getenv("MODEL_ID", "(default)"),
            "prompt_source": prompt_source,
            "prompt": prompt,
            "elapsed_secs": elapsed_s,
            "passed": passed,
            "hitl_confirmation_paused": hitl_paused,
            "quota_deferred": quota_deferred,
            "quota_error": error_str if quota_hit else None,
            "tool_trajectory": ordered_tool_calls,
            "state_keys": sorted(state.keys()),
            "stages": stage_summaries,
            "final_text_preview": final_text[:300],
            "failures": failures,
        }
        all_reports.append(report)

    if args.json:
        top_status = (
            "quota_deferred"
            if (overall_passed and any_quota_deferred)
            else ("passed" if overall_passed else "failed")
        )
        output = {
            "status": top_status,
            "live_ready": True,
            "provider": provider,
            "loaded_envs": loaded_envs,
            "agents": all_reports,
        }
        print(json.dumps(output, indent=2))
    else:
        for rep in all_reports:
            status_label = (
                "QUOTA_DEFERRED"
                if rep.get("quota_deferred")
                else ("PASS" if rep["passed"] else "FAIL")
            )
            print(
                f"[ADK Live Smoke] {status_label} | agent={rep['agent_name']} ({rep['agent_type']}) "
                f"| provider={rep['provider']} | model={rep['model_id']} | elapsed={rep['elapsed_secs']}s"
            )
            print(f"  Prompt ({rep['prompt_source']}): {rep['prompt'][:160]}")
            if rep.get("quota_deferred"):
                print(
                    f"  Quota note: Upstream returned 429 RESOURCE_EXHAUSTED ({rep.get('quota_error')}); "
                    "deferring live model check to Phase 4 E2E (do NOT modify agent.py)."
                )
            else:
                print(f"  Tool trajectory: {rep['tool_trajectory']}")
                print(f"  Session state keys: {rep['state_keys']}")
                for st in rep["stages"]:
                    print(
                        f"  - Stage {st['stage']}: called={st['called_tools']} "
                        f"(declared={st['declared_tools']}) output_key={st['output_key']} "
                        f"(populated={st['output_key_populated']})"
                    )
            if rep["final_text_preview"]:
                print(f"  Final output preview: {rep['final_text_preview']!r}")
            if rep["failures"]:
                print("  Failures:")
                for f in rep["failures"]:
                    print(f"    * {f}")

    return 0 if overall_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
