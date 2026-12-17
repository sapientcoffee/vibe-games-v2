"""Deterministic Slice DAG Validator and Parallel/Serial Wave Scheduler.

Pure-Python, zero-dependency scheduler used by `scripts/vibe_sprint_workflow.py`
(loaded via importlib.util so it stays 100% unit-testable outside run_workflow).

Guarantees:
  - Total slice count is clamped to 2..5 (with lossless tail-merge if >5).
  - Dependency graphs are topologically verified via Kahn's algorithm; cyclic
    or malformed plans fall back cleanly to the proven default plan for the
    active architecture track (4-slice polyglot ADK+MCP or 2-slice Next.js).
  - Overlapping `owned_paths` within the same candidate wave are automatically
    serialized into consecutive waves so parallel workers never collide in
    `workspace="inherit"`.
  - Concurrency per wave respects `max_parallel` (default 4, cap 4).
  - For Next.js shared-root waves, at most one slice receives
    `allow_inline_build=True` so `.next/` is never corrupted by concurrent
    `npm run build` calls. For polyglot waves with disjoint root folders
    (`backend/`, `alberta-direct/`, `frontend/`, `alberta-gov-plugin/`), each
    independent buildable folder may build and boot its own service safely.
"""

from collections import deque
import re


MIN_SLICES = 2
MAX_SLICES = 5
DEFAULT_MAX_PARALLEL = 4
MAX_PARALLEL_LIMIT = 4

POLYGLOT_KINDS = ("fastapi_state", "adk_agent", "citizen_portal", "mcp_app_plugin")
NEXTJS_KINDS = ("ui_shell", "backend_api", "ui_module", "integration")
VALID_KINDS = NEXTJS_KINDS + POLYGLOT_KINDS

KIND_PRIORITY = {
    "ui_shell": 0,
    "fastapi_state": 0,
    "backend_api": 1,
    "adk_agent": 1,
    "ui_module": 2,
    "citizen_portal": 2,
    "integration": 3,
    "mcp_app_plugin": 3,
}

DEFAULT_OWNED_PATHS = {
    "ui_shell": ["src/app/layout.tsx", "src/app/globals.css", "src/app/page.tsx"],
    "backend_api": ["src/lib/agent.ts", "src/app/api"],
    "integration": ["src/app/page.tsx"],
    "fastapi_state": ["backend"],
    "adk_agent": ["alberta-direct"],
    "citizen_portal": ["frontend"],
    "mcp_app_plugin": ["alberta-gov-plugin"],
}

POLYGLOT_SERVICE_BY_KIND = {
    "fastapi_state": "backend",
    "adk_agent": "adk",
    "citizen_portal": "frontend",
    "mcp_app_plugin": "mcp_plugin",
}


def normalize_rel_path(raw_path):
    """Normalize a repo-relative path or glob into a canonical slash path."""
    if not isinstance(raw_path, str):
        return ""
    cleaned = raw_path.strip().replace("\\", "/")
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    cleaned = cleaned.lstrip("/")
    while "//" in cleaned:
        cleaned = cleaned.replace("//", "/")
    # Strip trailing glob wildcards so `src/components/*` matches `src/components/Foo.tsx`
    cleaned = re.sub(r"(?:/\*+)+$", "", cleaned)
    cleaned = cleaned.rstrip("/")
    return cleaned


def path_segments(raw_path):
    """Return lowercase path segments for segment-safe prefix overlap checks."""
    norm = normalize_rel_path(raw_path)
    if not norm:
        return ()
    return tuple(seg.lower() for seg in norm.split("/") if seg and seg != ".")


def paths_overlap(path_a, path_b):
    """Return True if two normalized paths are identical or ancestor/descendant."""
    segs_a = path_segments(path_a)
    segs_b = path_segments(path_b)
    if not segs_a or not segs_b:
        return False
    shorter, longer = (segs_a, segs_b) if len(segs_a) <= len(segs_b) else (segs_b, segs_a)
    return longer[: len(shorter)] == shorter


def find_overlapping_path(paths_a, paths_b):
    """Return the first overlapping path pair description, or empty string."""
    for pa in paths_a:
        for pb in paths_b:
            if paths_overlap(pa, pb):
                return pa if len(pa) <= len(pb) else pb
    return ""


def _slugify(text, fallback="module"):
    slug = re.sub(r"[^a-zA-Z0-9]+", "", str(text or "")).strip()
    if not slug:
        return fallback
    return slug[:28]


def _clamp_max_parallel(max_parallel):
    try:
        val = int(max_parallel)
    except (TypeError, ValueError):
        val = DEFAULT_MAX_PARALLEL
    return max(1, min(MAX_PARALLEL_LIMIT, val))


def _clamp_requested_count(requested_slice_count):
    if requested_slice_count in (None, "", "auto", 0):
        return None
    try:
        val = int(requested_slice_count)
    except (TypeError, ValueError):
        return None
    return max(MIN_SLICES, min(MAX_SLICES, val))


def default_polyglot_four_slice_plan(app_name="Alberta Direct", include_adk=True):
    """Return the canonical Wave 1 all-parallel polyglot ADK 2.x + MCP App plan (3 or 4 slices)."""
    if include_adk:
        rationale = (
            f"4 parallel slices in 1 wave for '{app_name}' with strict folder isolation: "
            "backend/ (:8000) || alberta-direct/ (:8081) || frontend/ (:3000) || "
            "alberta-gov-plugin/ (stdio MCP + ui://), with progressive per-service live boot."
        )
    else:
        rationale = (
            f"3 parallel slices in 1 wave for '{app_name}' (include_adk=False) with strict folder isolation: "
            "backend/ (:8000) || frontend/ (:3000) || alberta-gov-plugin/ (stdio MCP + ui://), "
            "with progressive per-service live boot."
        )
    slices = [
            {
                "id": "slice-1",
                "title": "Shared FastAPI Backend",
                "kind": "fastapi_state",
                "depends_on": [],
                "owned_paths": ["backend"],
                "boots_preview": True,
                "goal": (
                    "Build backend/server.py and backend/persona_seed.json on port 8000 holding "
                    "in-memory CITIZEN_STATE (with plan_status and 3-stage research -> plan_review -> execution flow), "
                    "GET /api/health, GET /workflow-state, POST /webhook/proactive-trigger, "
                    "POST /consent/approve invoking idempotent ministry handlers and recalculating value_stream rollups, POST /appointments/book for "
                    "in-person or human-interaction steps, POST /paper-form/select for pre-populated printable paper forms "
                    "on cross-ministry/federal data sharing (honestly reflecting paper_mail_wait_days), 1 live public Alberta Open Data proxy, "
                    "and 3-5 mocked transactional ministry endpoints guarded by _verify_consent_grant (HTTP 403) "
                    "with rich OpenAPI docstrings and CORS for :3000/:8081."
                ),
                "acceptance_checks": [
                    "GET http://127.0.0.1:8000/api/health and /workflow-state return HTTP 200 matching docs/STATE_CONTRACT.json",
                    "GET http://127.0.0.1:8000/openapi.json exposes 3-5 documented ministry routes with _verify_consent_grant (HTTP 403)",
                ],
            },
            {
                "id": "slice-2",
                "title": "ADK 2.x Workflow Agent",
                "kind": "adk_agent",
                "depends_on": [],
                "owned_paths": ["alberta-direct"],
                "boots_preview": True,
                "goal": (
                    "Scaffold alberta-direct/ via agents-cli on port 8081 with stage-gated ADK 2.x Workflow "
                    "(START -> workflow_planner -> END on 'research' & 'plan_review' turns; -> ministry_executor ONLY after approval), "
                    "BuiltInPlanner(include_thoughts=True), AgentTool-isolated google_search researcher, "
                    "lazy OpenAPIToolset on localhost:8000/openapi.json, before_tool_callback HITL request_confirmation "
                    "on mutating prefixes, and after_tool_callback posting {'audit_receipts': [receipt]} to /workflow-state "
                    "(evals deferred to optional /vibe-e2e)."
                ),
                "acceptance_checks": [
                    "ADK Web UI and API boot cleanly on http://127.0.0.1:8081 without colliding with port 8000",
                    "py_compile and smoke_test_adk_agent.py --soft-quota pass cleanly",
                ],
            },
            {
                "id": "slice-3",
                "title": "Citizen Web Portal",
                "kind": "citizen_portal",
                "depends_on": [],
                "owned_paths": ["frontend"],
                "boots_preview": True,
                "goal": (
                    "Build the Alberta Civic Citizen Web Portal in frontend/ on port 3000 with explicit Demo | Live "
                    "modes wired to http://127.0.0.1:8000 and :8081, featuring a 3-stage Home request/response agent chat "
                    "(Research & Advise centered with Build My Plan prompt -> dynamic 40/60 Split View for Plan Review -> "
                    "Approve & Execute), a collapsible Active Cases list expandable for full case details, a Make an Appointment "
                    "option on every in-person or human-interaction item/step, a View Printable Paper Form option with print/mail "
                    "flow on every cross-ministry or federal data-sharing step, plain-language citizen copy (no bare acronyms), "
                    "multilingual Web Speech API voice in/out, real FormData upload, Proactive Next Step trigger, Citizen "
                    "Approval Gate above y=700px, live workflow steps, 3-tab Receipts & QR Handoff Pass drawer, responsive "
                    "topbar (0px overflow at 390px), and Alt+R Reset Demo."
                ),
                "acceptance_checks": [
                    "Portal boots on http://127.0.0.1:3000 with Home 3-stage chat (research -> Build My Plan -> 40/60 plan review) and Proactive Next Step CTA above y=700px",
                    "Collapsible Active Cases list, Make an Appointment booking, View Printable Paper Form modal on cross-ministry/federal steps, Citizen Approval Gate, plain-language copy without bare acronyms, and 3-tab Receipts/QR drawer work with 0 console errors",
                ],
            },
            {
                "id": "slice-4",
                "title": "AGY MCP App Plugin",
                "kind": "mcp_app_plugin",
                "depends_on": [],
                "owned_paths": ["alberta-gov-plugin"],
                "boots_preview": False,
                "goal": (
                    "Build deliverable SEP-1865 MCP App plugin in alberta-gov-plugin/ (plugin.json, mcp_config.json "
                    "with ${PLUGIN_ROOT}, stdio mcp_server.py with scenario-agnostic tools run_citizen_workflow, "
                    "approve_pending_action, show_workflow_status, and single-file bundled ui://alberta-workflow/flow "
                    "using @modelcontextprotocol/ext-apps + vite-plugin-singlefile + app.callServerTool)."
                ),
                "acceptance_checks": [
                    "verify_mcp_plugin.py passes (agy plugin validate --strict, stdio JSON-RPC, single-file text/html;profile=mcp-app)",
                    "Inline ui:// widget renders shared steps[] dynamically and supports live HITL approval round-trip",
                ],
            },
        ]
    if not include_adk:
        slices = [s for s in slices if s["kind"] != "adk_agent"]
        for idx, s in enumerate(slices, start=1):
            s["id"] = f"slice-{idx}"
    return {"rationale": rationale, "slices": slices}


def default_two_slice_plan(app_name="Vibe App"):
    """Return the proven 2-slice all-parallel fallback plan for nextjs_genai."""
    return {
        "rationale": (
            f"2 parallel slices in 1 wave for '{app_name}': Mock-First Complete UI boots :3000 "
            "immediately while Live Gemini Agent & SSE API build concurrently on disjoint paths."
        ),
        "slices": [
            {
                "id": "slice-1",
                "title": "Mock-First Complete UI",
                "kind": "ui_shell",
                "depends_on": [],
                "owned_paths": [
                    "src/components",
                    "src/app/page.tsx",
                    "src/app/layout.tsx",
                    "src/app/globals.css",
                ],
                "boots_preview": True,
                "goal": (
                    "Build the complete projector-legible Alberta Civic UI wired to src/lib/fixtures.ts "
                    "with Replay mode ready immediately, /api/health polling, persona switcher, real-constraint "
                    "toggle, proactive trigger, dual-agent handshake, and 3-tab Receipts & Path-to-Real drawer."
                ),
                "acceptance_checks": [
                    "App boots on http://127.0.0.1:3000 with Scenario #1 pre-loaded above the fold",
                    "All interactive flows and 3-tab Receipts drawer work in Replay mode with 0 console errors",
                ],
            },
            {
                "id": "slice-2",
                "title": "Live Gemini Agent & API",
                "kind": "backend_api",
                "depends_on": [],
                "owned_paths": [
                    "src/lib/agent.ts",
                    "src/app/api/agent/route.ts",
                    "src/app/api/health/route.ts",
                ],
                "boots_preview": False,
                "goal": (
                    "Implement src/lib/agent.ts (@google/genai reading process.env.MODEL_ID with typed Zod "
                    "tools and graceful 429 fallback), SSE + JSON src/app/api/agent/route.ts, and ready "
                    "src/app/api/health/route.ts to hot-enable Live mode."
                ),
                "acceptance_checks": [
                    "GET /api/health returns HTTP 200 with agent_status='ready' and live_ready status",
                    "Live Gemini/Vertex smoke check runs cleanly without hardcoded MODEL_ID or leaked secrets",
                ],
            },
        ],
    }


def _dedupe_paths(raw_paths):
    seen = set()
    result = []
    for item in raw_paths or []:
        norm = normalize_rel_path(item)
        if not norm:
            continue
        key = norm.lower()
        if key not in seen:
            seen.add(key)
            result.append(norm)
    return result


def _normalize_slice(raw, position, architecture_track="nextjs_genai"):
    if not isinstance(raw, dict):
        return None
    raw_id = str(raw.get("id") or f"slice-{position}").strip().lower()
    raw_id = re.sub(r"[^a-z0-9_-]+", "-", raw_id).strip("-") or f"slice-{position}"
    title = str(raw.get("title") or f"Slice {position}").strip()
    title = re.sub(r"\s+", " ", title)[:48] or f"Slice {position}"

    kind = str(raw.get("kind") or "").strip().lower()
    if kind not in VALID_KINDS:
        lower_title = title.lower()
        if architecture_track == "polyglot_adk_mcp":
            if any(tok in lower_title for tok in ("mcp", "plugin", "ui://")):
                kind = "mcp_app_plugin"
            elif any(tok in lower_title for tok in ("adk", "workflow", "alberta-direct", "agent")):
                kind = "adk_agent"
            elif any(tok in lower_title for tok in ("portal", "frontend", "web", "ui")):
                kind = "citizen_portal"
            else:
                kind = "fastapi_state"
        else:
            if position == 1:
                kind = "ui_shell"
            elif any(tok in lower_title for tok in ("agent", "api", "backend", "route")):
                kind = "backend_api"
            elif any(tok in lower_title for tok in ("integrat", "wire", "wiring", "assembly")):
                kind = "integration"
            else:
                kind = "ui_module"

    owned_paths = _dedupe_paths(raw.get("owned_paths"))
    if not owned_paths:
        if kind in DEFAULT_OWNED_PATHS:
            owned_paths = list(DEFAULT_OWNED_PATHS[kind])
        else:
            owned_paths = [f"src/components/{_slugify(title, f'Module{position}')}.tsx"]

    depends_on = []
    raw_deps = raw.get("depends_on")
    if isinstance(raw_deps, list):
        seen_deps = set()
        for dep in raw_deps:
            dep_id = re.sub(r"[^a-z0-9_-]+", "-", str(dep or "").strip().lower()).strip("-")
            if dep_id and dep_id != raw_id and dep_id not in seen_deps:
                seen_deps.add(dep_id)
                depends_on.append(dep_id)

    goal = str(raw.get("goal") or title).strip()
    checks = [
        str(c).strip()
        for c in (raw.get("acceptance_checks") or [])
        if isinstance(c, str) and str(c).strip()
    ]
    if not checks:
        checks = [f"{title} compiles cleanly and matches docs/SPEC.md"]

    default_boots = kind in ("ui_shell", "fastapi_state", "adk_agent", "citizen_portal")
    boots_preview = bool(raw.get("boots_preview", default_boots))
    service_name = POLYGLOT_SERVICE_BY_KIND.get(kind, "frontend" if boots_preview else "")
    return {
        "id": raw_id,
        "title": title,
        "kind": kind,
        "service": service_name,
        "depends_on": depends_on,
        "owned_paths": owned_paths,
        "boots_preview": boots_preview,
        "goal": goal,
        "acceptance_checks": checks[:4],
    }


def _trim_slices_to_limit(slices, limit, adjustments):
    """Clamp slice list to `limit` while preserving core kinds and final integration."""
    if len(slices) <= limit:
        return slices

    keep_indices = set()
    # Always preserve first of each core kind (polyglot or Next.js) and last integration slice
    for target_kind in ("fastapi_state", "adk_agent", "citizen_portal", "mcp_app_plugin", "ui_shell", "backend_api"):
        if len(keep_indices) >= limit:
            break
        for idx, s in enumerate(slices):
            if s["kind"] == target_kind and idx not in keep_indices:
                keep_indices.add(idx)
                break
    for idx in range(len(slices) - 1, -1, -1):
        if len(keep_indices) >= limit:
            break
        if slices[idx]["kind"] == "integration" and idx not in keep_indices:
            keep_indices.add(idx)
            break

    # Fill remaining slots in original order up to `limit`
    for idx in range(len(slices)):
        if len(keep_indices) >= limit:
            break
        keep_indices.add(idx)

    kept = [slices[idx] for idx in sorted(keep_indices)]
    dropped = [slices[idx] for idx in range(len(slices)) if idx not in keep_indices]
    dropped_ids = {s["id"] for s in dropped}

    # Fold dropped slice goals & owned_paths into the last integration or ui_shell/citizen_portal slice
    merge_target = None
    for s in reversed(kept):
        if s["kind"] == "integration":
            merge_target = s
            break
    if merge_target is None:
        for s in kept:
            if s["kind"] in ("ui_shell", "citizen_portal"):
                merge_target = s
                break
    if merge_target is None:
        merge_target = kept[-1]

    for ds in dropped:
        merge_target["owned_paths"] = _dedupe_paths(merge_target["owned_paths"] + ds["owned_paths"])
        merge_target["goal"] = f"{merge_target['goal']} Also include: {ds['title']} ({ds['goal']})."
        merge_target["acceptance_checks"] = (
            merge_target["acceptance_checks"] + ds["acceptance_checks"][:1]
        )[:5]
        for ks in kept:
            if ds["id"] in ks["depends_on"]:
                new_deps = [d for d in ks["depends_on"] if d != ds["id"]]
                for inherited in ds["depends_on"]:
                    if inherited not in dropped_ids and inherited != ks["id"] and inherited not in new_deps:
                        new_deps.append(inherited)
                ks["depends_on"] = new_deps

    adjustments.append(
        f"Clamped {len(slices)} slices to {limit} by folding {', '.join(s['id'] for s in dropped)} into {merge_target['id']}"
    )
    return kept


def _topological_sort(slices):
    """Return topological order of slice IDs using Kahn's algorithm, or None if cyclic."""
    id_set = {s["id"] for s in slices}
    indegree = {s["id"]: 0 for s in slices}
    dependents = {s["id"]: [] for s in slices}
    order_rank = {s["id"]: idx for idx, s in enumerate(slices)}

    for s in slices:
        for dep in s["depends_on"]:
            if dep in id_set:
                indegree[s["id"]] += 1
                dependents[dep].append(s["id"])

    ready = deque(sorted((sid for sid, deg in indegree.items() if deg == 0), key=lambda sid: order_rank[sid]))
    topo = []
    while ready:
        current = ready.popleft()
        topo.append(current)
        newly_ready = []
        for nxt in dependents[current]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                newly_ready.append(nxt)
        for nxt in sorted(newly_ready, key=lambda sid: order_rank[sid]):
            ready.append(nxt)

    if len(topo) != len(slices):
        return None
    return topo


def _default_fallback_plan(app_name, architecture_track, include_adk=True):
    if architecture_track == "polyglot_adk_mcp":
        return default_polyglot_four_slice_plan(app_name, include_adk=include_adk)
    return default_two_slice_plan(app_name)


def build_execution_waves(
    raw_slice_plan,
    *,
    app_name="Vibe App",
    max_parallel=DEFAULT_MAX_PARALLEL,
    requested_slice_count=None,
    architecture_track="nextjs_genai",
    include_adk=True,
):
    """Validate a slice DAG, resolve owned_paths conflicts, and return execution waves."""
    cap_parallel = _clamp_max_parallel(max_parallel)
    cap_slices = _clamp_requested_count(requested_slice_count) or MAX_SLICES
    adjustments = []
    fallback_used = False
    fallback_reason = ""
    rationale = ""

    raw_slices = None
    if isinstance(raw_slice_plan, dict):
        rationale = str(raw_slice_plan.get("rationale") or "").strip()
        raw_slices = raw_slice_plan.get("slices")
    elif isinstance(raw_slice_plan, list):
        raw_slices = raw_slice_plan

    normalized = []
    seen_ids = set()
    if isinstance(raw_slices, list):
        for idx, item in enumerate(raw_slices, start=1):
            norm = _normalize_slice(item, idx, architecture_track=architecture_track)
            if not norm:
                continue
            if norm["id"] in seen_ids:
                base_id = norm["id"]
                suffix = 2
                while f"{base_id}-{suffix}" in seen_ids:
                    suffix += 1
                norm["id"] = f"{base_id}-{suffix}"
                adjustments.append(f"Renamed duplicate slice id '{base_id}' to '{norm['id']}'")
            seen_ids.add(norm["id"])
            normalized.append(norm)

    if architecture_track == "polyglot_adk_mcp" and not include_adk:
        before_len = len(normalized)
        normalized = [s for s in normalized if s["kind"] != "adk_agent"]
        if len(normalized) != before_len:
            adjustments.append("Omitted adk_agent slice (include_adk=False)")

    if len(normalized) < MIN_SLICES:
        fallback_used = True
        fallback_reason = f"Slice plan had {len(normalized)} valid slice(s); minimum is {MIN_SLICES}"
        fallback = _default_fallback_plan(app_name, architecture_track, include_adk=include_adk)
        rationale = fallback["rationale"]
        normalized = [
            _normalize_slice(item, idx, architecture_track=architecture_track)
            for idx, item in enumerate(fallback["slices"], start=1)
        ]
    else:
        if len(normalized) > cap_slices:
            normalized = _trim_slices_to_limit(normalized, cap_slices, adjustments)

    # Strip unknown dependency references
    valid_ids = {s["id"] for s in normalized}
    for s in normalized:
        clean_deps = []
        for dep in s["depends_on"]:
            if dep in valid_ids and dep != s["id"]:
                clean_deps.append(dep)
            else:
                adjustments.append(f"Removed unknown dependency '{dep}' from {s['id']}")
        s["depends_on"] = clean_deps

    # Cycle detection via Kahn's algorithm
    topo_order = _topological_sort(normalized)
    if topo_order is None:
        fallback_used = True
        fallback_reason = "Dependency cycle detected in slice_plan"
        fallback = _default_fallback_plan(app_name, architecture_track, include_adk=include_adk)
        rationale = fallback["rationale"]
        normalized = [
            _normalize_slice(item, idx, architecture_track=architecture_track)
            for idx, item in enumerate(fallback["slices"], start=1)
        ]
        topo_order = [s["id"] for s in normalized]

    by_id = {s["id"]: s for s in normalized}
    orig_rank = {s["id"]: idx for idx, s in enumerate(normalized)}

    # Initial earliest wave strictly from declared dependencies
    earliest_wave = {}
    for sid in topo_order:
        deps = by_id[sid]["depends_on"]
        earliest_wave[sid] = 1 + max((earliest_wave[d] for d in deps), default=0)

    # Iteratively build conflict-free waves enforcing disjoint owned_paths & max_parallel
    assigned_wave = {}
    auto_serialized_after = {s["id"]: [] for s in normalized}
    remaining = set(by_id.keys())
    waves_out = []

    current_wave = 1
    max_iterations = len(normalized) + 4
    while remaining and current_wave <= max_iterations:
        candidates = []
        for sid in remaining:
            deps = by_id[sid]["depends_on"]
            if all(d in assigned_wave and assigned_wave[d] < current_wave for d in deps):
                if earliest_wave[sid] <= current_wave:
                    candidates.append(sid)

        candidates.sort(key=lambda sid: (KIND_PRIORITY.get(by_id[sid]["kind"], 9), orig_rank[sid]))

        accepted = []
        for sid in candidates:
            cand = by_id[sid]
            conflict_peer = None
            conflict_path = ""
            for peer_id in accepted:
                overlap = find_overlapping_path(cand["owned_paths"], by_id[peer_id]["owned_paths"])
                if overlap:
                    conflict_peer = peer_id
                    conflict_path = overlap
                    break

            if conflict_peer is not None:
                earliest_wave[sid] = current_wave + 1
                if conflict_peer not in auto_serialized_after[sid]:
                    auto_serialized_after[sid].append(conflict_peer)
                adjustments.append(
                    f"Auto-serialized {sid} after {conflict_peer} (shared path: {conflict_path})"
                )
                continue

            if len(accepted) >= cap_parallel:
                earliest_wave[sid] = current_wave + 1
                adjustments.append(
                    f"Deferred {sid} to Wave {current_wave + 1} (max_parallel={cap_parallel})"
                )
                continue

            accepted.append(sid)
            assigned_wave[sid] = current_wave

        if accepted:
            for sid in accepted:
                remaining.remove(sid)
            waves_out.append({"wave": current_wave, "slice_ids": accepted})
        current_wave += 1

    # Guarantee Wave 1 has a preview boot slice when a UI slice exists in Wave 1
    if waves_out:
        w1_ids = waves_out[0]["slice_ids"]
        if not any(by_id[sid]["boots_preview"] for sid in w1_ids):
            for sid in w1_ids:
                if by_id[sid]["kind"] in ("ui_shell", "integration", "citizen_portal", "fastapi_state"):
                    by_id[sid]["boots_preview"] = True
                    break

    # Finalize slice metadata, execution labels, and build-lock rules
    flat_slices = []
    structured_waves = []
    slice_index = 1
    is_polyglot = architecture_track == "polyglot_adk_mcp" or all(
        s["kind"] in POLYGLOT_KINDS for s in normalized
    )

    for w_entry in waves_out:
        w_num = w_entry["wave"]
        w_ids = w_entry["slice_ids"]
        w_exec = "parallel" if len(w_ids) > 1 else "serial"

        inline_builder_ids = set()
        if is_polyglot:
            # Polyglot slices live in strictly isolated folders (frontend/, alberta-gov-plugin/ui/)
            # so each buildable UI folder can safely run its own build concurrently without colliding.
            for sid in w_ids:
                if by_id[sid]["kind"] in ("citizen_portal", "mcp_app_plugin"):
                    inline_builder_ids.add(sid)
        elif w_exec == "serial":
            sole = by_id[w_ids[0]]
            if sole["boots_preview"] or sole["kind"] in ("ui_shell", "integration"):
                inline_builder_ids.add(sole["id"])
        else:
            # Shared Next.js root: allow at most ONE ui_shell/integration slice marked boots_preview
            # to run `npm run build` early; all siblings run `npx tsc --noEmit` only.
            for sid in w_ids:
                s = by_id[sid]
                if s["boots_preview"] and s["kind"] in ("ui_shell", "integration"):
                    inline_builder_ids.add(sid)
                    break

        primary_inline_builder = next(iter(inline_builder_ids), "")
        wave_slice_dicts = []
        for sid in w_ids:
            s = by_id[sid]
            effective_deps = list(s["depends_on"])
            for auto_dep in auto_serialized_after[sid]:
                if auto_dep not in effective_deps:
                    effective_deps.append(auto_dep)

            record = {
                "index": slice_index,
                "id": s["id"],
                "title": s["title"],
                "kind": s["kind"],
                "service": s.get("service", ""),
                "wave": w_num,
                "execution": w_exec,
                "depends_on": effective_deps,
                "auto_serialized_after": list(auto_serialized_after[sid]),
                "owned_paths": list(s["owned_paths"]),
                "boots_preview": bool(s["boots_preview"]),
                "allow_inline_build": sid in inline_builder_ids,
                "goal": s["goal"],
                "acceptance_checks": list(s["acceptance_checks"]),
                "status": "pending",
            }
            flat_slices.append(record)
            wave_slice_dicts.append(record)
            slice_index += 1

        structured_waves.append(
            {
                "wave": w_num,
                "execution": w_exec,
                "slice_ids": list(w_ids),
                "slices": wave_slice_dicts,
                "has_inline_builder": bool(inline_builder_ids),
                "inline_builder_id": primary_inline_builder,
            }
        )

    if not rationale:
        wave_desc = " -> ".join(
            f"Wave {w['wave']} ({len(w['slice_ids'])} {w['execution']})"
            for w in structured_waves
        )
        rationale = f"{len(flat_slices)} slices scheduled across {len(structured_waves)} wave(s): {wave_desc}."

    return {
        "architecture_track": "polyglot_adk_mcp" if is_polyglot else "nextjs_genai",
        "fallback_used": fallback_used,
        "fallback_reason": fallback_reason,
        "rationale": rationale,
        "total_slices": len(flat_slices),
        "total_waves": len(structured_waves),
        "max_parallel": cap_parallel,
        "adjustments": adjustments,
        "slices": flat_slices,
        "waves": structured_waves,
    }


def build_stage_slices_payload(schedule, status_by_id=None, current_wave=0):
    """Build the competition slice/wave fields for `.vibe-stage.json`."""
    status_map = status_by_id if isinstance(status_by_id, dict) else {}
    slices = schedule.get("slices") or []
    total_slices = len(slices)
    total_waves = int(schedule.get("total_waves") or 0)

    serialized = []
    completed_slices = 0
    working_indices = []
    working_waves = []

    for s in slices:
        st = str(status_map.get(s["id"], s.get("status", "pending"))).strip().lower()
        if st not in ("pending", "working", "done", "failed"):
            st = "pending"
        if st == "done":
            completed_slices += 1
        elif st == "working":
            working_indices.append(int(s["index"]))
            working_waves.append(int(s["wave"]))
        serialized.append(
            {
                "id": s["id"],
                "title": s["title"],
                "kind": s["kind"],
                "wave": int(s["wave"]),
                "execution": s["execution"],
                "status": st,
                "dependsOn": list(s.get("depends_on") or []),
            }
        )

    parallel_active = len(working_indices)
    if working_indices:
        current_slice = working_indices[0]
    elif completed_slices >= total_slices and total_slices > 0:
        current_slice = total_slices
    else:
        current_slice = completed_slices

    if current_wave and int(current_wave) > 0:
        active_wave = int(current_wave)
    elif working_waves:
        active_wave = min(working_waves)
    elif completed_slices >= total_slices and total_waves > 0:
        active_wave = total_waves
    else:
        active_wave = 0

    return {
        "currentSlice": current_slice,
        "completedSlices": completed_slices,
        "totalSlices": total_slices,
        "currentWave": active_wave,
        "totalWaves": total_waves,
        "parallelActive": parallel_active,
        "slices": serialized,
    }


def render_slices_markdown(schedule, app_name="Vibe App"):
    """Render a concise docs/SLICES.md capturing the validated parallel/serial Wave DAG."""
    track = schedule.get("architecture_track") or "polyglot_adk_mcp"
    lines = [
        f"# Execution Slice Plan: {app_name}",
        "",
        f"- **Architecture Track**: `{track}`",
        f"- **Total Slices**: `{schedule['total_slices']}` across `{schedule['total_waves']}` wave(s) (max parallel: `{schedule['max_parallel']}`)",
        f"- **Rationale**: {schedule['rationale']}",
    ]
    if schedule.get("fallback_used"):
        lines.append(f"- **Fallback Applied**: {schedule.get('fallback_reason', 'Default plan')}")
    if schedule.get("adjustments"):
        lines.append("- **Scheduler Adjustments**:")
        for adj in schedule["adjustments"]:
            lines.append(f"  - {adj}")
    lines.append("")

    for w in schedule.get("waves") or []:
        mode_label = "Parallel" if w["execution"] == "parallel" else "Serial"
        lines.append(f"### Wave {w['wave']} ({mode_label}: {', '.join(w['slice_ids'])})")
        lines.append("")
        for s in w["slices"]:
            deps_str = ", ".join(s["depends_on"]) if s["depends_on"] else "None (starts immediately)"
            paths_str = ", ".join(f"`{p}`" for p in s["owned_paths"])
            if s["kind"] == "fastapi_state":
                build_mode = "Python syntax/import check + progressive boot on `:8000`"
            elif s["kind"] == "adk_agent":
                build_mode = "Python compile + ADK smoke check (`--soft-quota`) + progressive boot (`adk web`) on `:8081`"
            elif s["kind"] == "citizen_portal":
                build_mode = "Isolated frontend build + progressive snapshot boot on `:3000`"
            elif s["kind"] == "mcp_app_plugin":
                build_mode = "Single-file `ui://` bundle + `verify_mcp_plugin.py` gate"
            else:
                build_mode = (
                    "Early `npm run build` + live preview"
                    if s["allow_inline_build"]
                    else "`npx tsc --noEmit` only (build at wave barrier)"
                )
            lines.extend(
                [
                    f"## Slice {s['index']}: {s['title']} (`{s['id']}`)",
                    f"- **Kind**: `{s['kind']}` | **Execution**: `{s['execution']}` (Wave {s['wave']})",
                    f"- **Depends On**: {deps_str}",
                    f"- **Owned Paths**: {paths_str}",
                    f"- **Build Mode**: {build_mode}",
                    f"- **Goal**: {s['goal']}",
                    "- **Checks**:",
                ]
            )
            for chk in s["acceptance_checks"]:
                lines.append(f"  - {chk}")
            lines.append("")

    return "\n".join(lines).rstrip() + "\n"
