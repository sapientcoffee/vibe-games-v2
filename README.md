# Vibe Games Studio (`vibe-games-v2`)

<p align="center">
  <img src="assets/vibe-games-2-banner.jpg" alt="Vibe Games 2: The Agentic Government Challenge - Don't build a chatbot. Build what comes next. Dec 9, Calgary" width="760">
</p>

> **Vibe Games 2: The Agentic Government Challenge (Dec 9, Calgary)**
> *"Don't build a chatbot. Why build a better door when we could remove the walls?"*

**Vibe Games Studio (`vibe-games-v2` v2.3.0)** is an Antigravity (AGY 2.0) plugin with **one unified, time-agnostic competition workflow** (no `stage65` / `2h` / `sprint` mode splits, no hardcoded freeze timers, and no slide deck generation in the pipeline - you manage your own clock outside the workflow or with the sidecar's manual stopwatch).

- **Unified Next.js + `@google/genai` Workflow (`/vibe-sprint <group & personas>`)**: Built for pre-warmed or pre-provisioned Next.js App Router laptops (`next`, `react`, `typescript`, `tailwindcss` v4 + `@tailwindcss/postcss`, `lucide-react`, `framer-motion`, `clsx`, `tailwind-merge`, `@google/genai`, `zod`). Hardlinks pre-warmed `node_modules` and auto-probes working Gemini/Vertex models (`scripts/probe_gemini_env.mjs`), installs quickly via `./bootstrap.sh --stage`, locks contracts (`docs/SPEC.md`, `docs/DESIGN.md`, `src/lib/schemas.ts`, `src/lib/fixtures.ts`) followed by a **5-way parallel Adversarial Plan Review (`rubric-judge` on `flash`)**, runs a **Parallel Split Build** (**Track A: Mock-First Complete UI** live on `localhost:3000` immediately || **Track B: Live Gemini Agent & SSE `/api/agent`** hot-enabling the `Live` toggle with zero second UI rewrite), runs a **6-way parallel visual & rubric audit (`ui-auditor` || `5x rubric-judge`)** + surgical Polish pass, and finishes with Demo Hardening + **`docs/DEMO_SCRIPT.md`** (including simulated Judge Panel feedback & 3 adversarial Q&A kill questions).
- **Unified Christmas Stage Sidecar**: One clean 5-stage pipeline (**Ideate -> Plan -> Build -> Audit & Polish -> Demo Ready**) with a simple manual stopwatch (`00:00` Start/Pause/Reset), live `TOKEN TALLY` wall poster, `LOCAL OPS` live server monitor, and zero mode-variant switching.
- **Stock-Antigravity Fallback Playbook**: See [`STAGE_PLAYBOOK.md`](STAGE_PLAYBOOK.md) for the complete zero-plugin manual step-by-step workflow and equipment check-in guide (strictly zero pre-written app code - 100% live-stage fair play).
- **Optional Standalone Follow-Up Skills**: `/vibe-brief`, `/vibe-e2e`, `/vibe-deploy-cloud-run`, `/vibe-deck-html`, `/vibe-adk-agent`, and `/vibe-voice-live` remain available as separate standalone skills outside `/vibe-sprint` whenever needed.

---

## Why Vibe Games Studio?

<p align="center">
  <img src="assets/vibe-games-2-architecture.png" alt="Don't Build a Chatbot. Build What Comes Next - Alberta Civic UI, Parallel Agent Engine, Adversarial QA Gate" width="100%">
</p>

In a live competition where the prompt or winning persona group is not revealed until kickoff, guessing user pain points, forcing a gratuitous chatbot, waiting on a backend before seeing the UI, or missing judge rubric blind spots are fatal traps.

Vibe Games Studio solves every one of them out of the box:

- **Decoupled Mock-First UI || Live Gemini Agent Hot-Enable**: Instead of rewriting the UI across sequential passes, Phase 1 locks canonical `src/lib/schemas.ts` and complete `src/lib/fixtures.ts`. Track A immediately builds the complete projector-legible UI wired to `fixtures.ts` so Replay mode boots on `http://127.0.0.1:3000` right away (verified by an automated Tailwind v4 CSS check and fast headless DOM sanity check). Track B concurrently implements `src/lib/agent.ts`, SSE `/api/agent`, and `/api/health` (`agent_status: "ready"`), hot-enabling the `Live` toggle on join with zero UI rewrite.
- **5-Way Parallel Adversarial `rubric-judge` Panel + Multimodal `ui-auditor`**: Modeled on the official Vibe Games 2 Judge & Competitor Briefing, 5 concurrent `rubric-judge` specialists (one per official lens: *Ambition*, *Useful*, *Trustworthy*, *Path to Real*, *Wow*; defaulting to `model="flash"` with deterministic Python merge) stress-test the locked contract in Phase 1 (triggering a surgical **Plan Hardener** if `CRITICAL`/`MAJOR` gaps appear) and then run alongside **`ui-auditor`** in a single **6-way parallel Implementation Review panel** before Demo Hardening so one surgical Polish pass closes both visual anti-slop defects and rubric blind spots while feeding realistic judge feedback and 3 adversarial kill questions into `docs/DEMO_SCRIPT.md`.
- **Single-Server Next.js + Auto-Probed Gemini 4 Stack**: Uses Next.js App Router (`localhost:3000`) + Tailwind CSS v4 + `@google/genai` + `zod` + `framer-motion` + `lucide-react` with zero separate backend server and zero CORS friction. `scripts/probe_gemini_env.mjs` hardlinks pre-warmed `node_modules` and auto-detects the highest-capability working model (`gemini-4-neon` preferred) into `.env.local` without printing secrets.
- **Official Government of Alberta UI, Simple Launch -> 40/60 Split Architecture & Scoped GoA Components**: Ships 5 bundled **Government of Alberta (GoA) Theme Packs** led by the flagship **`alberta-direct`** default (`alberta-direct`, `alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), sanitized Tailwind-v4-safe official GoA components (`goa-components-scoped.css`: `.goa-callout`, `.goa-button`, `.goa-notifications`, `.goa-table`, `.ab-skiplinks`, `.ab-footer`, RTL + print styles), official Alberta Provincial Shield & script wordmark SVGs (`goa-brand/`), **9 outcome-first archetypes** led by `alberta_direct_workspace` (calm Simple Launch expanding dynamically into the `40/60` Split Execution Board + Policy/Data-Minimization Audit + My Data & Conflicts resolver), a **3-Tab Collapsible Show Your Receipts & Path-to-Real Drawer**, authentic citizen-facing UI free of internal rubric jargon (`L3 -> L4 -> L5` stays out of citizen chrome), and pre-warmed offline caches (`scripts/prewarm_cache.sh`).
- **Stage-Proof Dual Mode & Live Course-Correction**: Runs real Gemini function calling and SSE streaming (`APP_MODE=live`) alongside 100% schema-parity deterministic Replay Mode (`APP_MODE=fixture`) and instant `Alt+R` Reset Demo. `scripts/live_preview.py` keeps `http://127.0.0.1:3000` live so you can test immediately and drop tweaks into `docs/FEEDBACK.md` for Phase 3's Targeted Polish pass.
- **AGY 2.0 Native Showcase**: Combines `run_workflow`, inline Generative UI (`<agent-embed>`), one-click `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`, live transcript token telemetry, and `/btw` side questions.

### What You Ship

| Deliverable | Generated Path | Why It Matters on Stage |
| :--- | :--- | :--- |
| **Lean Contract, Typed Schemas & Replay Fixtures** | `docs/SPEC.md`, `docs/DESIGN.md`, `docs/FEEDBACK.md`, `src/lib/schemas.ts`, `src/lib/fixtures.ts` | Locks shared Zod contracts and full Replay parity, stress-tested and hardened by the 5-way `rubric-judge` panel before coding begins. |
| **Single-Server Next.js Stage App (`:3000`)** | `src/app/`, `src/components/`, `src/lib/agent.ts`, `src/app/api/{health,agent}/route.ts` | Projector-legible Alberta Civic UI demonstrating end-to-end completion, proactive outreach, and citizen-agent <-> gov-agent handshake with real constraints, HITL consent, 3-Tab Show Your Receipts & Path-to-Real drawer, Live/Replay toggle, and `Alt+R` Reset Demo. |
| **Live Stage Cue Card & Judge Q&A Prep** | `docs/DEMO_SCRIPT.md` (+ inline `stage_teleprompter.html`) | Crisp 4-beat live demo choreography (`Who & What` -> `Run It Live` -> `Show Your Receipts` -> `The Big Idea`) plus simulated Judge Panel feedback and 3 tough adversarial Q&A answers. |
| **Optional Standalone Artifacts** *(outside `/vibe-sprint`)* | `/vibe-e2e`, `/vibe-deploy-cloud-run`, `/vibe-deck-html` | Run explicitly on your own schedule if you want Playwright E2E video, Cloud Run deployment, or a 9-slide HTML recap deck on GitHub Pages. |

---

## How It Works: The Unified Autopilot Workflow

<p align="center">
  <img src="assets/vibe-games-2-pipeline.png" alt="Vibe Games Studio - Unified Autopilot Workflow: Ideate and Lock, Contract and Plan, Parallel Build, Audit and Polish, Demo Ready" width="100%">
</p>

### End-to-End Pipeline Flow (Time-Agnostic)

```mermaid
graph LR
    Group["Winning Group & Personas"] --> P0["Phase 0: Seed & Probe Gemini + Citations + 2 Grounded Clicks"]
    P0 --> P1["Phase 1: Contract Lock (SPEC/DESIGN/schemas/fixtures) + 5x rubric-judge Plan Review"]
    P1 --> TA["Phase 2 Track A: Mock-First Complete UI -> Live :3000 + Tailwind CSS & DOM Check"]
    P1 --> TB["Phase 2 Track B: Live Gemini Agent + SSE /api/agent + Smoke Test"]
    TA --> Join["Join Build & Hot-Enable Live Toggle (:3000)"]
    TB --> Join
    Join --> P3["Phase 3: 6-Way Panel (ui-auditor || 5x rubric-judge) + Targeted Polish"]
    P3 --> P4["Phase 4: Demo Hardening + docs/DEMO_SCRIPT.md & Judge Q&A Prep"]
    P4 --> Ship["Live Projector App (:3000) + Cue Card"]

    style Group fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style P0 fill:#e8eaf6,stroke:#283593,stroke-width:2px
    style P1 fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
    style TA fill:#ede7f6,stroke:#4527a0,stroke-width:2px
    style TB fill:#fff3e0,stroke:#ef6c00,stroke-width:2px
    style Join fill:#f3e5f5,stroke:#6a1b9a,stroke-width:2px
    style P3 fill:#fce4ec,stroke:#c2185b,stroke-width:2px
    style P4 fill:#e0f7fa,stroke:#00838f,stroke-width:2px
    style Ship fill:#dcedc8,stroke:#33691e,stroke-width:3px
```

### Multi-Agent, Parallel Split & Adversarial Judge Panel Architecture

```mermaid
sequenceDiagram
    actor Presenter
    participant AGY as Antigravity 2.0 (/vibe-sprint)
    participant Contract as Architect & 5x rubric-judge (flash)
    participant Tracks as Track A (UI) || Track B (Live Agent)
    participant Preview as Live Preview (localhost:3000)
    participant Review as 6-Way Panel (ui-auditor || 5x rubric-judge)
    participant Verifier as Demo Verifier (e2e-verifier)
    participant Stage as Christmas Stage Sidecar

    Presenter->>AGY: /vibe-sprint <winning group, personas & constraints>
    AGY->>AGY: probe_gemini_env.mjs --seed-stage65 --write-env .env.local
    AGY-->>Presenter: Emit [Vibe Games](sidecar://...) + inline stage_blueprint.html + 2 clicks
    Presenter-->>AGY: Locked Hero Persona, UX Archetype & Wow Hook

    AGY->>Contract: Write docs/SPEC.md, DESIGN.md, src/lib/schemas.ts, src/lib/fixtures.ts
    Contract->>Contract: 5-way parallel rubric-judge Plan Review (+ Plan Hardener if needed)
    Contract-->>Stage: Desk 2 Plan done (.vibe-stage.json)

    par True Parallel Split (workspace="inherit", disjoint ownership)
        AGY->>Tracks: Track A builds complete Alberta Civic UI wired to fixtures.ts
        Tracks->>Preview: Tailwind v4 CSS check + live_preview.py start (:3000) + fast DOM check
        Presenter->>Preview: Test Replay UI live immediately & log tweaks in docs/FEEDBACK.md
    and
        AGY->>Tracks: Track B builds src/lib/agent.ts, SSE /api/agent, /api/health + live smoke
    end

    AGY->>Preview: Post-join build, Tailwind CSS check, live_preview.py reload -> Live toggle hot-enabled!
    AGY->>Review: capture_ui_audit.py --mode full --stage -> ui-auditor || 5x rubric-judge (6-way parallel)
    Review-->>AGY: Visual Distill/Polish + rubric gaps + simulated judge feedback & 3 kill questions
    AGY->>Preview: Surgical Polish pass (folding docs/FEEDBACK.md) + reload :3000
    AGY->>Verifier: Harden build + Replay/Live /api/agent + write docs/DEMO_SCRIPT.md
    Verifier-->>Stage: Desk 5 Demo Ready done
    AGY-->>Presenter: Build Summary + Rubric Scorecard + Live App (:3000)
```

### Unified Pipeline Stages at a Glance

| Stage | Christmas Stage Desk | Agents & Scripts Involved | Key Outputs |
| :--- | :--- | :--- | :--- |
| **0. Kickoff & 2-Question Lock** | `1. Ideate` | `probe_gemini_env.mjs`, `cuj-researcher` / `search_web`, `generative_ui`, `ask_question` | Hardlinked Next.js `node_modules`, verified `.env.local`, authentic public-data citations, inline `stage_blueprint.html`, locked Hero Arc & Wow Hook. |
| **1. Contract Lock & Plan Review** | `2. Plan` | `Architect & Contract Writer`, **5x parallel `rubric-judge` (`flash`)**, `Plan Hardener` | `docs/SPEC.md` (`<=80` lines), `docs/DESIGN.md` (`<=60` lines), `docs/FEEDBACK.md`, `src/lib/schemas.ts`, `src/lib/fixtures.ts`, Tailwind v4 scaffold, Plan Rubric Scorecard. |
| **2. Parallel Split Build** | `3. Build` | **Track A** (`src/components/`, `src/app/`) \|\| **Track B** (`src/lib/agent.ts`, `src/app/api/`), `live_preview.py`, `capture_ui_audit.py --mode quick` | Complete Mock-First UI live on `http://127.0.0.1:3000`, compiled Tailwind v4 CSS check, fast DOM sanity check, Live Gemini Agent hot-enabled with zero UI rewrite. |
| **3. Parallel Audit & Targeted Polish** | `4. Audit & Polish` | `capture_ui_audit.py --mode full --stage`, **6-way panel (`ui-auditor` \|\| `5x rubric-judge`)**, `Targeted Polish` | Full Light/Dark/Drawer/Mobile visual & rubric audit + ONE surgical polish pass folding `docs/FEEDBACK.md`, visual Distill/Polish fixes, and rubric gaps. |
| **4. Demo Hardening & Cue Card** | `5. Demo Ready` | `e2e-verifier`, `live_preview.py reload` | Verified `tsc`, `npm run build`, Tailwind v4 CSS, `/api/health`, Replay & Live `POST /api/agent`, `Alt+R` Reset Demo, `docs/DEMO_SCRIPT.md` + Judge Q&A Prep. |

### Watch the Agents Work Live: Christmas Stage UI

While `/vibe-sprint` runs, the bundled **Christmas Stage** UI sidecar (`sidecars/christmas-stage/`) renders a live 2D workshop (complete with Calgary Tower, Peace Bridge, the *Cocoa & Code · YYC* standby lounge, the unified 5-stage pipeline **`1. Ideate -> 2. Plan -> 3. Build -> 4. Audit & Polish -> 5. Demo Ready`**, a **`TOKEN TALLY`** wall poster, a glowing **`LOCAL OPS`** server rack + clickable `:3000` URL pills, a manual `00:00` stopwatch, and a **2D / Color-Marker Sketch** style toggle):

<p align="center">
  <img src="assets/christmas-stage-ui.jpg" alt="Vibe Games Christmas Stage UI showing the unified 5-stage workshop (Ideate, Plan, Build, Audit and Polish, Demo Ready), Token Tally wall poster, Local Ops server rack, manual stopwatch, and Cocoa and Code YYC standby coffee shop" width="100%">
</p>

*(See [Live Christmas Stage UI](#live-christmas-stage-ui) below for Antigravity 2.0 Hub side-panel, Demo Mode, token telemetry, and projector launch options.)*

---

## Core Architecture & Stage-Readiness Guardrails

Every app built with `vibe-games-v2` inherits these always-on engineering rules (`rules/AGENTS.md`):

1. **Single Time-Agnostic Workflow (Zero Timer Modes, Zero Deck Bloat)**: One clean pipeline (`Phase 0 -> 1 -> 2 -> 3 -> 4 -> 5`) regardless of event format - you manage your own clock outside the workflow or via Christmas Stage's manual stopwatch. Optional standalone skills (`/vibe-e2e`, `/vibe-deploy-cloud-run`, `/vibe-deck-html`, `/vibe-adk-agent`, `/vibe-voice-live`) stay cleanly decoupled.
2. **Remove the Walls + Authentic Citizen-Facing UI**: Targets end-to-end completion, proactive outreach, and scoped citizen-agent <-> government-agent delegation with realistic human constraints (low battery/weak signal, calm voice/empathy path, in-language cited sources, honest provincial/federal/municipal/private seams) across 8 outcome-first archetypes and 4 Alberta Civic Theme Packs. Keeps `L3 -> L4 -> L5` and `"Ambition Ladder"` strictly as internal design principles - never plastered as rubric badges in citizen-facing chrome.
3. **Show Your Receipts & Path to Real (3-Tab Collapsible Drawer) + HITL Safety**: Renders a slim live Verification Progress Strip and inline public citations, tucking full provenance into a 3-Tab Collapsible Drawer (`Official Receipts, Sources & Honest Boundaries` | `Real vs. Mocked Ledger` | `Path to Real Blueprint: Shared Zod Schema, Cross-Ministry Flow, Legal Authority/Consent, Alberta.ca Account Identity Reuse, Open Agent API Manifest`), while gating state-mutating actions behind explicit preview-and-confirm HITL consent with visible limits and instant revoke.
4. **6 Specialized Subagents & Parallel Judge Panels**: All 6 custom subagents (`cuj-researcher`, `agent-architect`, `rubric-judge`, `ui-auditor`, `e2e-verifier`, `deck-auditor`) declare `model: inherit` in their definitions; inside `run_workflow`, the 5-way parallel `rubric-judge` panel defaults to `model="flash"` (`rubric_model`) for both Plan Review and Implementation Review (running concurrently with `ui-auditor` as a 6-way panel).
5. **Dual-Mode Resilience, Verified Model Probing & Screen Privacy**: `scripts/probe_gemini_env.mjs` auto-detects the highest-capability working Gemini model (`gemini-4-neon` preferred) into `.env.local` without printing secrets. Live Gemini mode (`@google/genai` reading `process.env.MODEL_ID`) runs alongside 100% schema-parity Replay mode (`src/lib/fixtures.ts`) with automatic graceful fallback on HTTP 429, timeout, or missing credentials, plus instant `Alt+R` Reset Demo.
6. **Zero-Error Verification & Projector Legibility**: Enforces single prefix-safe shell commands (zero `&&`/`;`/`|`), inline SVG favicons (no `/favicon.ico` 404s), `html { font-size: 16px }` with `body >= 15px` and zero sub-`12px` badges, automated Tailwind v4 CSS utility verification (`grid-cols-*` in `.next/static/css/*.css`), Cloud-safe `GET /api/health` (returning `status`, `live_ready`, `agent_status`, `provider`, `model_id`; never `/healthz`), `0` browser console errors, and `0` HTTP 5xx responses.
7. **Fairness Hygiene**: Zero pre-written application code, zero pre-built persona components, and zero hardcoded domain mock databases inside the plugin. Every line of app code is written live after kickoff using public data and fictional personas.

### From Edmonton (`vibe-games`) to Calgary (`vibe-games-v2` v2.3)

A huge nod to the original [Gemini CLI Vibe Games Extension](https://github.com/sapientcoffee/vibe-games) built for the first Vibe Games event in **Edmonton**. That setup proved you could go from raw idea to live multi-agent demo on stage using Gemini CLI, `agents-cli`, and a `tmux` swarm of subagents.

A lot has evolved since Edmonton on two major fronts:
- **The Models Front**: **Gemini 4 Neon** (`gemini-4-neon`, 1M unified context window, configurable `low|medium|high|xhigh` thinking levels) paired with **Gemini 4 Hydrogen** and **Gemini 3.8 Live** delivers frontier tool-calling precision and rapid end-to-end execution. Combined with adaptive model probing (`probe_gemini_env.mjs`), v2.3 works seamlessly on both frontier Gemini 4 rigs and unfamiliar event-provided laptops.
- **Antigravity 2.0 (AGY) Superpowers**: Native `run_workflow` decoupled parallel tracks, 5-way parallel adversarial `rubric-judge` + multimodal `ui-auditor` panels, **Generative UI (`<agent-embed>`)**, one-click `sidecar://` pills, live transcript token telemetry, live local server discovery, and `/btw` side questions turn a terminal hack into a spectator-ready competition studio.

| Area | Edmonton v1 (`vibe-games`) | Calgary v2 (`vibe-games-v2` v2.3.0) |
| :--- | :--- | :--- |
| **Runtime & Flow** | Gemini CLI + `tmux` panes, monolithic build | Native AGY 2.0 `run_workflow` with **one unified, time-agnostic 5-stage pipeline** |
| **UI & Agent Build** | Sequential UI + backend, zero live preview | **Parallel Split Build**: Track A Mock-First Next.js UI `:3000` \|\| Track B Live Gemini Agent hot-enable (zero UI rewrite) |
| **Discovery & Scope** | Manual prompt guessing | Public-data citation lookup + inline **Generative UI Blueprint** + 2 grounded clicks |
| **Models & Probing** | Hardcoded legacy models | `probe_gemini_env.mjs` auto-detecting `gemini-4-neon` / available Gemini & Vertex models cleanly into `.env.local` |
| **Quality & Judge Gates** | No automated critique | **5-way parallel `rubric-judge`** (Plan & Impl Review) + multimodal **`ui-auditor`** + Tailwind v4 CSS & fast DOM checks |
| **Live Spectator View** | `tmux` panes + Mermaid `KANBAN.md` | **Christmas Stage** sidecar (unified 5-stage desks, `TOKEN TALLY` poster, `LOCAL OPS` server rack, manual stopwatch, 2D/Sketch mode, click-to-inspect chat bridge) |
| **Demo Readiness** | Live-only demo, no tests | Replay + Live smoke verification, `Alt+R` Reset Demo, `docs/DEMO_SCRIPT.md` + simulated Judge Q&A Prep (plus standalone `/vibe-e2e`, `/vibe-deck-html`, `/vibe-deploy-cloud-run`) |

---

## 1. One-Time Machine Setup (Before Event Day)

Run these steps once on your macOS or Linux machine before the event:

### Step A: Clone and Bootstrap the Plugin

```bash
git clone https://github.com/sapientcoffee/vibe-games-v2.git
cd vibe-games-v2

# Option 1: Fast stage laptop setup (Node-only, skips Python/uv/ADK/heavy cache downloads)
./bootstrap.sh --stage

# Option 2: Full setup (installs/verifies Node, uv, agents-cli, 7 ADK skills, and pre-warms all offline caches)
./bootstrap.sh
```

Useful bootstrap flags:
- `./bootstrap.sh --stage`: Fast Node-only setup for pre-provisioned Next.js stage laptops (skips Python/`uv`/ADK and heavy cache downloads).
- `./bootstrap.sh --yes`: Auto-confirm base system dependency installs (`CONFIRM_INSTALL=1` for Node.js/`npx` and `uv`/`uvx`).
- `./bootstrap.sh --skip-auth`: Skip Gemini model probing and `agents-cli info` checks during unattended setup.
- `./bootstrap.sh --skip-prewarm`: Skip pre-warming local caches via `scripts/prewarm_cache.sh`.

When running full setup, `scripts/prewarm_cache.sh` warms three offline-resilient kits under `~/.cache/vibe-games-v2/` (`--check`, `--stage65-only`, `--frontend-only`, `--backend-only`, `--skip-playwright-bin`):
- **`stage65-kit`**: Next.js, React 19, TypeScript, Tailwind CSS v4 + `@tailwindcss/postcss`, `@google/genai`, `zod`, `framer-motion`, `lucide-react`, `clsx`, `tailwind-merge` (hardlinked automatically in Phase 0).
- **`fe-kit`**: React 19, Vite, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, `recharts`, `@fontsource-variable/*`, and MIT-licensed `@abgov/design-tokens` (for standalone Vite/ADK workflows).
- **`py-kit`**: `fastapi`, `uvicorn`, `pydantic`, `pytest`, `google-genai`, `google-adk[gcp,otel-gcp]`, `a2a-sdk`, `playwright`, and Playwright's Chromium binary (powers `capture_ui_audit.py` and standalone `/vibe-e2e`).

Confirm the plugin is registered and active:

```bash
agy plugin list
```

### Step B: Optional Fast Playwright Setup (For `ui-auditor` Visual Captures & Standalone `/vibe-e2e`)

If you ran `./bootstrap.sh --stage` or `--skip-prewarm` and want Playwright Chromium cached for multimodal `ui-auditor` screenshots and standalone `/vibe-e2e`:

```bash
# Option 1: Pre-warm Python + Playwright + Chromium via bundled helper
./scripts/prewarm_cache.sh --backend-only

# Option 2: Standalone via uv
uv tool install playwright
playwright install chromium
```

### Step C: Configure Live Gemini Credentials and GitHub CLI

Configure at least one live model provider (never echo raw API keys on a projected screen):

```bash
# Option 1: Vertex AI Application Default Credentials (recommended on GCP)
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="global"

# Option 2: Gemini API key (Google AI Studio)
export GEMINI_API_KEY="your-gemini-api-key"
```

Verify your active Gemini model safely without echoing secrets:

```bash
node scripts/probe_gemini_env.mjs --write-env .env.local
```

Optionally authenticate GitHub CLI if you plan to push or publish a recap deck afterward:

```bash
gh auth login
gh auth status
```

---

## 2. Pre-Flight Checklist (Right Before Kickoff)

Complete these five quick checks before starting:

1. **Prepare the target app workspace**:
   - Confirm Node.js LTS and initialize git (`git init -b main` if needed), then run `node <plugin_dir>/scripts/probe_gemini_env.mjs --seed-stage65 --write-env .env.local` (never echo `.env.local` on screen).
2. **Open the target workspace in Antigravity Hub** and confirm `vibe-games-v2` is enabled (in CLI: `agy plugin enable vibe-games-v2`).
3. **Configure the active chat model once (Medium effort + Turbo mode)**:
   - All **6 plugin subagents** (`cuj-researcher`, `agent-architect`, `rubric-judge`, `ui-auditor`, `e2e-verifier`, `deck-auditor`) declare `model: inherit` so standalone runs stay on your active chat model automatically.
   - Inside `run_workflow`, the **5-way parallel `rubric-judge` panel** defaults to `model="flash"` (`rubric_model`) for rapid concurrent reviews across all 5 official lenses.
4. **Temporarily disable unrelated global documentation or indexing plugins** so they do not inject extra `index.md` files, validation scripts, or `../` links.
5. **Open the Vibe Games side panel**: Click the one-click **`[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`** pill emitted at kickoff (or toggle **Vibe Games** in the Antigravity Hub side panel / run `node sidecars/christmas-stage/server.mjs` for a projector), and click the manual `00:00` stopwatch whenever you want to track elapsed session time.

---

## 3. Running the Unified Workflow (`/vibe-sprint`)

### Track A (Recommended): `/vibe-sprint` Autopilot

1. **Open ONE chat** in Antigravity 2.0 Hub on your target workspace and paste the prompt / winning group & personas:
   ```text
   /vibe-sprint <paste winning group name, 3 personas, and their real constraints>
   ```
2. **Phase 0 - Kickoff, Citations & 2 Grounded Clicks**:
   - Hardlinks pre-warmed Next.js `node_modules` and probes live Gemini/Vertex models into `.env.local` via `probe_gemini_env.mjs --seed-stage65 --write-env .env.local`.
   - Emits `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`, runs 1 focused public-data `search_web` citation lookup (`alberta.ca`, `canada.ca`, municipal sources), renders an inline Generative UI **`stage_blueprint.html`**, and asks **1 combined 2-question `ask_question`** (Hero Persona/UX Archetype + Signature Wow Hook & Constraint).
3. **Phase 1 - Contract Lock & 5-Way Adversarial Plan Review**:
   - Pre-seeds Tailwind v4 (`@tailwindcss/postcss`), Alberta Civic theme CSS (`html 16px`, `body 15px`), and a connecting `/api/health` stub, then writes `docs/SPEC.md` (`<=80` lines), `docs/DESIGN.md` (`<=60` lines), `docs/FEEDBACK.md`, `src/lib/schemas.ts`, and complete `src/lib/fixtures.ts`.
   - Fans out **5 parallel `rubric-judge` reviewers** (`ambition`, `useful`, `trustworthy`, `path_to_real`, `wow` on `flash`) and runs a surgical **Plan Hardener** if any `CRITICAL`/`MAJOR` gaps are found before coding starts.
4. **Phase 2 - True Parallel Split Build (Track A UI || Track B Live Agent)**:
   - **Track A (Mock-First Complete UI)** builds the complete projector-legible Alberta Civic UI wired directly to `src/lib/fixtures.ts`, verifies compiled Tailwind v4 utilities, boots **`http://127.0.0.1:3000`** immediately, and runs a fast headless DOM sanity check into `docs/FEEDBACK.md` so you can test live right away while Track B finishes.
   - **Track B (Live Gemini Agent & API)** concurrently builds `src/lib/agent.ts`, SSE `/api/agent`, and `/api/health` (`agent_status: "ready"`) with a live Gemini/Vertex smoke check. On join, Python runs one production build (with 1-shot **Integration Build Fixer** fallback if needed), verifies Tailwind CSS, commits cleanly, and reloads `:3000`, **hot-enabling the `Live` toggle with zero second UI rewrite**. *(Pass `interactive_checkpoint: true` if you want to pause here for manual testing before Phase 3.)*
5. **Phase 3 - 6-Way Parallel Audit & Targeted Polish**:
   - Captures desktop Light/Dark, Receipts Drawer, and mobile views (`capture_ui_audit.py --mode full --stage`), then launches **`ui-auditor` || `5x rubric-judge`** concurrently in a single 6-way panel.
   - Feeds human `docs/FEEDBACK.md` notes + DOM slop flags + visual Distill/Polish items + rubric gaps into ONE surgical Polish pass and reloads `:3000`.
6. **Phase 4 & 5 - Demo Hardening, Cue Card & Build Summary**:
   - `e2e-verifier` verifies `tsc`, `npm run build`, Tailwind v4 CSS, `GET /api/health`, Replay + Live `POST /api/agent`, and `Alt+R` Reset Demo, and writes **`docs/DEMO_SCRIPT.md`** (4-beat live choreography + simulated Judge Panel feedback & 3 adversarial Q&A kill questions).
   - Outputs a structured Build Summary & Rubric Scorecard with clickable links to `http://127.0.0.1:3000` and `docs/DEMO_SCRIPT.md`.

### Track B: Stock-Antigravity Zero-Plugin Fallback

If custom plugins are disabled on the event machine, follow [`STAGE_PLAYBOOK.md`](STAGE_PLAYBOOK.md) for the complete manual prompt sequence reproducing this same architecture on 100% stock Antigravity.

### Optional Standalone Skills (Outside `/vibe-sprint`)

Keep the core sprint focused strictly on a rock-solid live app and cue card. Invoke these explicitly on your own schedule whenever needed:
- **Standalone Research & Contract Specs**: `/vibe-brief <use case>`
- **Full Playwright E2E Report & `demo.mp4`**: `/vibe-e2e`
- **Google Cloud Run Deployment**: `/vibe-deploy-cloud-run`
- **Standalone 9-Slide HTML Recap Deck (GitHub Pages `main:/docs`)**: `/vibe-deck-html`
- **Python ADK Agent Backend** or **Gemini 3.8 Live Voice**: `/vibe-adk-agent`, `/vibe-voice-live`

---

## 4. Stage & Troubleshooting Cheat Sheet

### On-Stage Controls & Demo Hygiene
- **4-Beat Live Demo Structure (`docs/DEMO_SCRIPT.md`)**:
  - **1. Who & What**: Name the persona, their real human constraint, and what the service is about to finish for them.
  - **2. Run It Live**: Complete an end-to-end cross-ministry transaction -> trigger proactive outreach -> show Citizen-Agent <-> Gov-Agent handshake with consent limits & instant revoke -> toggle a Real-Constraint mode.
  - **3. Show Your Receipts**: Open the 3-Tab drawer (Official Receipts, Public Sources & Honest Boundaries | Real vs. Mocked Ledger | Path to Real Blueprint).
  - **4. The Big Idea**: Close on what changes for Albertans if shipped across Alberta.ca Accounts.
- **Stage Hotkey & Live/Replay Toggle**:
  - Press **`Alt+R`** (or click `Reset Demo`) to return cleanly to the opening persona state immediately.
  - Start judging in **Live Mode** (`APP_MODE=live`) when `GET /api/health` reports `"live_ready": true`; if venue Wi-Fi or model quota spikes on stage, flip the header toggle to **Replay Mode** (`APP_MODE=fixture`) for instant deterministic parity.
- **Standalone Recap Deck Controls (if you run `/vibe-deck-html` post-event)**:
  - `ArrowRight` / `Space` / `PageDown` (next), `ArrowLeft` / `PageUp` (previous), `S` (speaker notes), `G` (9-slide grid), `T` (Light/Dark), `Escape` (close overlays). Open `file://<repo-path>/docs/deck/index.html` directly for 100% offline fallback.

### Quick Recovery Troubleshooting
- **Re-probe Gemini model or hardlink pre-warmed Next.js cache safely (zero secret printing)**:
  ```bash
  node "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/probe_gemini_env.mjs" --seed-stage65 --write-env .env.local
  ```
- **Live preview stuck or ports `3000` / `5173` / `8000` busy**:
  ```bash
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" status
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" reload
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" stop
  ```
- **Check pre-warmed offline caches**:
  ```bash
  "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/prewarm_cache.sh" --check
  ```
- **Live credentials missing or `live_ready: false`**: Export `GOOGLE_CLOUD_PROJECT` (with `gcloud auth application-default login`) or export `GEMINI_API_KEY`, run `probe_gemini_env.mjs --write-env .env.local`, reload preview, and confirm `GET /api/health` returns `"live_ready": true`.
- **Port already in use (`EADDRINUSE`) for Christmas Stage**:
  ```bash
  node sidecars/christmas-stage/server.mjs --port 4500
  ```
- **Validate plugin after local edits**:
  ```bash
  agy plugin validate --strict .
  ```

---

## Live Christmas Stage UI

`vibe-games-v2` includes the **`christmas-stage`** UI Sidecar (`sidecars/christmas-stage/`): a self-contained, zero-dependency Node.js + HTML5 Canvas animated workshop visualizing the unified 5-stage pipeline (**`1. Ideate -> 2. Plan -> 3. Build -> 4. Audit & Polish -> 5. Demo Ready`**) and every active agent, subagent, and parallel judge panel in real time.

### Opening in Antigravity 2.0 Hub

When `vibe-games-v2` is enabled in Antigravity 2.0 Hub, the sidecar starts automatically and exposes two built-in views:
- **AuxPane view (`"Vibe Games"`)**: Compact side-panel view (`/`), responsive down to `420x780` with a vertical split between the Workshop Stage and the *Cocoa & Code* Coffee Shop.
- **Full Sidebar view (`"Vibe Games"`)**: Full-screen widescreen layout (`/?mode=projector`, hidden title bar), ideal for a dedicated monitor or projector screen.

### Launching Standalone Projector Mode (`agy` CLI)

```bash
node sidecars/christmas-stage/server.mjs --project /path/to/my-vibe-app
```

- Projector view: `http://127.0.0.1:4321/?mode=projector`
- Standard view: `http://127.0.0.1:4321/`
- Pin via URL query: `http://127.0.0.1:4321/?project=/path/to/my-vibe-app` (or use the top-bar multi-project filter / **Pin Path** popover; pins persist across AuxPane & Full Sidebar, auto-prune deleted directories, and support removing entries via `POST /api/projects/remove`)
- **Choreographed Showcase Demo Mode (`demo_state.js`)**: `http://127.0.0.1:4321/?mode=projector&demo=1` (or click **Demo Mode** in the top bar)
- **2D vs. Graphite & Color-Marker Sketch Style**: Click **Sketch** in the top bar or append `&style=sketch`.

### Stage Capabilities & Telemetry Architecture

- **Unified 5-Stage Pipeline + Manual Stopwatch**: Displays one clean progression (**`1. Ideate` -> `2. Plan` -> `3. Build` -> `4. Audit & Polish` -> `5. Demo Ready`**) paired with a simple manual stopwatch (`00:00` Start/Pause + `↺` Reset) in the top bar - zero automatic countdown timers or mode-variant toggles.
- **Live Local Server Auto-Discovery (`local_servers.mjs`)**: Continuously detects project-scoped local web, ADK, API, and QA servers (`:3000`, `:5173`, `:8000`, `:13000`, `:15173`, etc.) via `/proc` / `lsof` + HTTP health probes, lighting up the workshop's **`LOCAL OPS`** server rack and surfacing clickable URL pills in the top strip and Agent Inspector drawer.
- **Live Transcript Token Telemetry (`token_usage.mjs`)**: Parses Antigravity `transcript.jsonl` (`PLANNER_RESPONSE` input, cache-read, output tokens, and turns) with O(1) `(mtime, size)` caching, rendering live per-agent totals on the workshop's **`TOKEN TALLY`** wall poster and in the Inspector drawer.
- **Click-to-Inspect & Split-Pane Conversation Bridge (`conversation_bridge.js`)**: Click any character on stage to inspect its current focus, checklist steps, recent output, and token counts, and click **Open Conversation** to open its live chat thread (split-right in Full Sidebar mode or toggled in AuxPane).
- **Resizable Live Activity Dock**: Drag-to-resize bottom ticker & tabbed log drawer (`All` / `Now` / `Done`) paired with track/slice progress and completion pills.
- **Read-Only Telemetry Hooks (`scripts/log_stage_event.mjs`)**: Registered in `hooks.json` for `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, and `Stop` (`<40ms`, always exits `0` with `{"decision":"allow"}` for `PreToolUse` and `{}` for all other events). Resolves each conversation (and git worktrees / child subagents via `rootConversationId`) to its canonical `projectRoot`, routes all 6 custom subagents accurately (including 5-way `rubric-judge-*` subagents to Desk 2 `plan` during `plan_review` and Desk 4 `e2e` / `Audit & Polish` during `implementation_review`), and writes atomic per-agent JSON + `events.jsonl` to `~/.gemini/vibe-games-v2-state` and `PLUGIN_DATA`.

---

## What Is Bundled

### Rules (`rules/`)
- **`rules/AGENTS.md`**: Always-on competition engineering standards covering the unified time-agnostic Next.js App Router + Tailwind v4 + `@google/genai` + `zod` + `framer-motion` workflow, 8 outcome-first archetypes & 4 Alberta Civic Theme Packs, authentic citizen-facing UI copy, 3-Tab Show Your Receipts & Path-to-Real drawer + HITL consent, 5-way parallel `rubric-judge` + multimodal `ui-auditor` gates, `probe_gemini_env.mjs` & screen-privacy hygiene, Live + Replay parity, prefix-safe single commands, inline SVG favicons, and the zero-error release bar.

### Custom Subagents (`agents/`)
| Subagent | Model Policy | Purpose |
| :--- | :--- | :--- |
| `cuj-researcher` | `inherit` | Read-only research specialist uncovering authentic public-data citations, real-world constraints, domain issues, outcome-first UX archetypes, Alberta Civic theme packs, and measurable CUJs via `search_web`. |
| `agent-architect` | `inherit` | Designs lean contract-only specs (`docs/SPEC.md` `<=80` lines), Alberta Civic visual contracts (`docs/DESIGN.md` `<=60` lines), typed Zod & tool schemas, 3-Tab Receipts/Audit contracts, HITL gates, and optional vertical slice plans. |
| `rubric-judge` | `inherit` (`flash` in 5-way `run_workflow` panel) | Skeptical adversarial competition judge modeled on the official Vibe Games 2 Judge & Competitor Briefing (5 Judge Lenses: *Ambition*, *Useful*, *Trustworthy*, *Path to Real*, *Wow*; 5 Provocations; Ambition Ladder; People's Choice stage feedback). Fanned out 5-way in parallel at both **Plan Review** (Phase 1 -> Plan Hardener) and **Implementation Review** (Phase 3 6-way panel alongside `ui-auditor` -> Polish + `DEMO_SCRIPT.md` Judge Q&A Prep). |
| `ui-auditor` | `inherit` | Multimodal visual design & anti-slop auditor inspecting live app screenshots and DOM telemetry (`scripts/capture_ui_audit.py`) against the 7-Point Anti-Slop & Alberta Civic Craft Rubric (plus 4 Post-Action E2E visual invariants) with patch-ready **Distill** and **Polish** fixes. |
| `e2e-verifier` | `inherit` (`inheritMcp: true`) | Hardens the live demo path, verifies Replay + Live `/api/agent`, and writes `docs/DEMO_SCRIPT.md` in `/vibe-sprint`; also runs full builds, tests, conditional ADK smoke/evals, and single-script Playwright (`VibeE2EHarness` or `vibe_browser` fallback) verification when `/vibe-e2e` is invoked standalone. |
| `deck-auditor` | `inherit` | Visually audits all 9 rendered `1280x720` HTML pitch deck slide PNGs (`slide-1.png`..`slide-9.png`) against a 6-point visual quality rubric when standalone `/vibe-deck-html` is invoked. |

### Native Building-Block Skills (`skills/vibe-*`)

#### Primary & Standalone Workflow Skills
| Skill | Role |
| :--- | :--- |
| `vibe-sprint` | **Primary unified time-agnostic autopilot** powered by native `run_workflow` (`scripts/vibe_sprint_workflow.py`): Contract Lock + 5-way `rubric-judge` Plan Review -> Track A Mock-First Next.js UI `:3000` \|\| Track B Live Gemini Agent hot-enable -> 6-way `ui-auditor \|\| 5x rubric-judge` Audit & Targeted Polish -> Demo Hardening + `docs/DEMO_SCRIPT.md` (zero timer modes, zero slide deck generation). |
| `vibe-bootstrap` | Bootstraps and verifies the toolchain (`./bootstrap.sh --stage` for fast Node-only setup or full pre-warmed `stage65-kit` / `fe-kit` / `py-kit`), `agents-cli`, Playwright, `vibe_browser` MCP, `gh auth status`, and Gemini/Vertex credentials. |
| `vibe-brief` | Standalone Research-First discovery, public-data citation lookup, inline Generative UI Issue & Alberta Theme Explorer, and contract lock (`docs/SPEC.md` + `docs/DESIGN.md` or full OKF specs when requested). |
| `vibe-e2e` | Standalone full Playwright E2E verification (`VibeE2EHarness` with `check_a11y()`, `measure_stream()`, negative/adversarial invariants, or `vibe_browser` fallback), screenshot + `demo.mp4` capture, and `docs/05_WALKTHROUGH.{md,html}`. |
| `vibe-deck-html` | Standalone Google Cloud-themed 9-slide `1280x720` HTML recap deck builder (branded for Rob Edwards / SapientCoffee) at `docs/deck/index.html`, captured via `scripts/capture_deck.mjs`, audited by `deck-auditor`, and published to GitHub Pages `main:/docs`. |

#### Engineering & Platform Skills
| Skill | Capability |
| :--- | :--- |
| `vibe-ui-goa` | Official Government of Alberta React 19 / Next.js + Tailwind v4 UI craft skill: flagship `alberta-direct` default theme pack + 4 variants, scoped official GoA v1.0.1 components (`goa-components-scoped.css`), bundled Alberta Shield & script wordmark SVGs (`goa-brand/`), `alberta_direct_workspace` (Simple Launch -> 40/60 Split + Policy/Data-Minimization Audit + My Data & Conflicts), `lucide-react` icons, 3-Tab Show Your Receipts & Path-to-Real drawer, and anti-slop guardrails. |
| `vibe-adk-agent` | Optional standalone patterns for Python ADK + **Gemini 4 Neon** (`agents-cli create` Cloud Run/Terraform/A2A scaffolding, `MODEL_ID=gemini-4-neon`, optional `FAST_MODEL_ID=gemini-4-hydrogen`, typed tools, SSE error frames, `smoke_test_adk_agent.py`, and deterministic `agents-cli eval`). |
| `vibe-voice-live` | Real-time **Gemini 3.8 Live** (`gemini-3.8-live` / `gemini-3.8-live-extended-thinking`, `@google/genai@^3.5.0`) bidirectional voice UX (`16kHz` PCM mic capture, gapless `24kHz` audio playback with instant barge-in) using short-lived, server-minted ephemeral tokens. |
| `vibe-deploy-cloud-run` | Optional standalone Cloud Run packaging and deployment skill with multi-stage Docker builds, structured JSON logging, `/api/health` + `/api/version`, Secret Manager hygiene, and mandatory teardown commands. |

### Native Utility Scripts (`scripts/`)
| Script | Purpose |
| :--- | :--- |
| `scripts/vibe_sprint_workflow.py` | Unified, time-agnostic `run_workflow` orchestrator invoked by `/vibe-sprint`: Phase 1 Contract Lock + 5-way `rubric-judge` Plan Review & Plan Hardener -> Phase 2 Parallel Split (Track A Mock-First Next.js UI `:3000` \|\| Track B Live Gemini Agent hot-enable + Tailwind v4 CSS & fast DOM checks) -> Phase 3 6-way `ui-auditor \|\| 5x rubric-judge` Audit & Targeted Polish -> Phase 4 Demo Hardening & `docs/DEMO_SCRIPT.md` + Judge Q&A Prep -> Phase 5 Build Summary. |
| `scripts/probe_gemini_env.mjs` | Pure Node.js adaptive Gemini/Vertex model prober (`--seed-stage65`, `--write-env .env.local`, `--no-network`): hardlinks pre-warmed Next.js `node_modules`, probes candidate models in priority order, writes verified non-secret defaults to `.env.local`, and never echoes raw API keys. |
| `scripts/live_preview.py` | Persistent detached preview manager (`start`, `reload`, `status`, `stop`) auto-detecting Next.js (`:3000`, `next start`/`next dev`) or Vite (`:5173` via HMR-proof `frontend/.vibe-preview-dist` snapshot + `:8000` FastAPI/ADK) with project-scoped `/proc` + `lsof` port cleanup. |
| `scripts/capture_ui_audit.py` | Headless Playwright screenshot capture (`quick` 2-view + `full` 5-view Light/Dark/Drawer/Mobile) and deterministic DOM anti-slop & projector-legibility (`--stage`) telemetry scanner feeding `ui-auditor` and `docs/FEEDBACK.md`. |
| `scripts/prewarm_cache.sh` | Idempotent offline package pre-warmer (`--check`, `--stage65-only`, `--frontend-only`, `--backend-only`, `--skip-playwright-bin`) warming `stage65-kit` (Next.js + Tailwind v4 + `@google/genai` + `zod` + `framer-motion`), `fe-kit` (React 19 + Vite + Alberta Civic craft stack), and `py-kit` (FastAPI, ADK, `a2a-sdk`, Playwright + Chromium). |
| `scripts/log_stage_event.mjs` | Read-only telemetry hook (`<40ms`, always exits `0`) routing all 6 custom subagents and parallel `run_workflow` tracks cleanly to the unified 5 Christmas Stage desks. |
| `scripts/check_env.sh` | Fast (`<150ms`), read-only `SessionStart` preflight check. |
| `scripts/playwright_e2e_harness.py` | Reusable `VibeE2EHarness` Playwright context manager (used by standalone `/vibe-e2e`) with `snap()`, `record_ac()`, `check_health()`, `measure_stream()`, offline `check_a11y()`, `assert_clean()`, and H.264 `demo.mp4` transcoding. |
| `scripts/run_local_tests.py` | Local full-stack E2E runner (`--pre-cmd`, `--e2e-cmd`, `--backend-port`, `--frontend-port`) for standalone `/vibe-e2e`. |
| `scripts/smoke_test_adk_agent.py` | Generic live ADK `InMemoryRunner` smoke gate (`--soft-quota`, `--json`) for standalone `/vibe-adk-agent` backends. |
| `scripts/ensure_agents_cli.sh` | Idempotently installs or verifies `node`/`npx`, `uv`/`uvx`, `agents-cli` (`google-agents-cli`), and the 7 official `google-agents-cli-*` skills. |
| `scripts/capture_deck.mjs` | Zero-dependency Node 22+ CDP slide capture & audit script for standalone `/vibe-deck-html`. |
| `scripts/md2html.py` | Converts Markdown walkthrough reports into standalone offline HTML files with embedded assets. |
| `scripts/validate_okf.py` | Validates Open Knowledge Format (OKF) documentation bundles when standalone `/vibe-brief` / `/vibe-e2e` / `/vibe-deck-html` are used. |

### MCP Server, Hooks, UI Sidecar & Fallback Playbook
- **`mcp_config.json`**: Registers `vibe_browser`, an isolated headless Chromium MCP server (`--isolated --headless=true --no-usage-statistics --no-performance-crux`) named specifically to avoid colliding with built-in browser configs.
- **`hooks.json`**:
  - `vibe-env-check` (`SessionStart`): Runs `./scripts/check_env.sh` (pure bash, `<150ms`, read-only).
  - `christmas-stage-telemetry` (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`): Runs `node ./scripts/log_stage_event.mjs --event <Event>` (read-only telemetry observer, `<40ms`, always exits `0`).
- **`sidecars/christmas-stage/`**: Zero-dependency Node.js HTTP server (`server.mjs`), manifest (`sidecar.json`), live local server discovery (`local_servers.mjs`), transcript token telemetry (`token_usage.mjs`), split-pane conversation bridge (`conversation_bridge.js`), unified choreographed Demo Mode (`demo_state.js`), procedural 2D + Sketch HTML5 Canvas frontend (`index.html`, `styles.css`, `stage.js`), and unit test suite (`*.test.mjs`).
- **`STAGE_PLAYBOOK.md`**: Complete zero-plugin stock-Antigravity manual playbook and equipment check-in guide.

## License

Copyright 2026 Google LLC.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.

See [LICENSE](LICENSE) for complete terms.
