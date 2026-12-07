# Vibe Games Studio (`vibe-games-v2`)

<p align="center">
  <img src="assets/vibe-games-2-banner.jpg" alt="Vibe Games 2: The Agentic Government Challenge - Don't build a chatbot. Build what comes next. Dec 9, Calgary" width="760">
</p>

> **Vibe Games 2: The Agentic Government Challenge (Dec 9, Calgary)**
> *"Don't build a chatbot. Why build a better door when we could remove the walls?"*

**Vibe Games Studio (`vibe-games-v2`)** is an Antigravity (AGY 2.0) plugin engineered for both **65-minute live on-stage coding sprints (`stage65`, default)** and **2-hour full hackathons (`2h`) / 30-minute express sprints (`sprint`)**.

- **Flagship 65-Minute Live Stage Mode (`stage65`)**: Built for pre-provisioned Next.js laptops (`next`, `react`, `typescript`, `tailwindcss`, `lucide-react`, `framer-motion`, `clsx`, `tailwind-merge`, `@google/genai`, `zod`) where **slides do not score** and the audience votes after a 6-minute live demo. Auto-probes the host's working Gemini model (`scripts/probe_gemini_env.mjs`), installs in `<10s` via `./bootstrap.sh --stage`, lands **Slice 1 (Hero L3-L4) on `localhost:3000` BEFORE the mid-sprint host check-in**, climbs visibly into **Level 4 Proactive + Level 5 Agent-to-Agent Protocol** in Slice 2 with a **3-Tab Show Your Receipts & Path-to-Real Drawer**, animates the live **65:00 countdown + Ambition Ladder pill** on Christmas Stage, and locks the final 10 minutes around demo hardening + **`docs/DEMO_SCRIPT.md`**.
- **Stock-Antigravity Fallback Playbook**: See [`STAGE_PLAYBOOK.md`](STAGE_PLAYBOOK.md) for the complete zero-plugin manual step-by-step workflow and noon equipment check-in guide (strictly zero pre-written app code - 100% live-stage fair play).
- **2-Hour Full Hackathon Mode (`2h`)**: Retains the full Research-First Top Issues -> 5 scoping questions -> dynamic `N=2..5` vertical slices (Python ADK / Vite or Next.js) -> Playwright E2E + `demo.mp4` -> visually audited 9-slide HTML pitch deck (also runnable post-show via `/vibe-deck-html`).

---

## Why Vibe Games Studio?

<p align="center">
  <img src="assets/vibe-games-2-architecture.png" alt="Don't Build a Chatbot. Build What Comes Next - Material 3 Agent UI, Python ADK Backend, Zero-Error Release Bar" width="100%">
</p>

In a 2-hour live competition where the prompt isn't revealed until the clock starts, guessing user pain points, forcing a gratuitous chatbot, or breaking your local app while agents code are fatal traps.

Vibe Games Studio solves every one of them out of the box:

- **Research-First Top Issues -> Issue-Mapped CUJs**: Fans out 3 parallel `cuj-researcher` web-search specialists *before* locking scope, surfaces the ranked Top 5 real-world issues in an inline **Generative UI (`<agent-embed>`) Issue Explorer**, and anchors every CUJ directly to documented domain pain points.
- **Conditional Gemini 4 Neon + ADK Architecture (No Forced Chatbots)**: Honestly evaluates whether the mystery use case calls for `adk_agent` (Python ADK + `MODEL_ID=gemini-4-neon`, optional `FAST_MODEL_ID=gemini-4-hydrogen`, `THINKING_LEVEL=medium`, `MAX_OUTPUT_TOKENS=8192`), `gemini_direct` (Gemini 4 / `gemini-decision-1` / `gemini-3.8-live` voice), or `fullstack_web` (pure React 19 M3 + FastAPI/Node without artificial AI bloat).
- **Alberta Civic Outcome-First UI & Zero AI Slop**: Ships 4 bundled **Government of Alberta (GoA) aligned Civic Theme Packs** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`: `#0070c4` interactive blue, `#0081a2` brand teal, `#333333` ink, WCAG 2.2 Light/Dark parity, strict sentence case), 5 non-chatbot workspace archetypes locked in `docs/03B_DESIGN.md` (with optional Google Stitch visual mockup reference), a Collapsible Audit Inspector drawer instead of a permanent raw JSON console, pre-warmed offline craft caches (`scripts/prewarm_cache.sh`), and a multimodal **`ui-auditor`** Distill & Polish gate!
- **Dynamic Vertical Slices (`N = 2..5`) + Zero-Downtime Test-While-Building**: `agent-architect` computes the optimal slice count (`3..4` typical in 2-hour mode, `2` in 30m express). Slice 1 ships a bootable walking skeleton and immediately starts **`scripts/live_preview.py`** on `main` (`http://127.0.0.1:5173`), runs a fast Post-Slice-1 `ui-auditor` direction check into `docs/FEEDBACK.md`, and builds Slices `2..N` concurrently inside **isolated `workspace="share"` git worktrees** before running a Pre-Freeze UI Distill & Polish pass.
- **AGY 2.0 Full-Power Showcase**: Combines dynamic Python `run_workflow`, native `/swarm` Overview (`swarm_pane` `plan.json` + Screenshot timeline), inline Generative UI Test Checklists, one-click `[Christmas Stage](sidecar://vibe-games-v2/christmas-stage/)` sidecar pill, `schedule` T-45m/T-20m freeze reminders, and live Christmas Stage 2h timer + slice progress telemetry.
- **Stage-Proof Dual Mode + Zero-Error E2E + Audited 9-Slide Pitch Deck**: Auto-seeds live Gemini 4 Neon credentials (`APP_MODE=live`) alongside a 1-click deterministic Fixture Mode toggle (`APP_MODE=fixture`), enforces `0` browser console errors and `0` HTTP 5xx responses via self-healing Playwright E2E, captures `demo.mp4` + screenshots, and publishes a visually audited 9-slide HTML pitch deck to GitHub Pages.

### What You Ship (2-Hour Competition or 30-Min Express)

| Deliverable | Generated Path | Why It Matters on Stage |
| :--- | :--- | :--- |
| **Research-Backed Brief, CUJs, Spec, Alberta Design & Slices** | `docs/01_BRIEF.md` .. `04_SLICES.md`, `03B_DESIGN.md`, `FEEDBACK.md` | Anchors CUJs to top web-researched domain issues, locks `architecture_track`, Alberta Civic theme pack, outcome-first UX archetype, sizes `N=2..5` vertical slices, and tracks live human + `ui-auditor` feedback. |
| **Live Full-Stack Web App (`main:5173`)** | `backend/` + `frontend/` | Outcome-first React 19 + Tailwind v4 Alberta Civic UI (`lucide-react`, offline `@fontsource`, Collapsible Audit Inspector, HITL bar) paired with Python ADK (**Gemini 4 Neon**) or FastAPI backend and Live/Fixture toggle. |
| **Verified E2E Evidence & Video** | `docs/evidence/01..05.png`, `demo.mp4`, `docs/05_WALKTHROUGH.html` | Proves every CUJ passed with `0` console errors and `0` HTTP 5xx responses, ready to embed in the deck or share offline. |
| **Audited 9-Slide HTML Pitch Deck** | `docs/deck/index.html` (GitHub Pages `main:/docs`) | Self-contained 16:9 presentation showcasing Researched Top Issues, Gemini 4 Neon architecture, and AGY 2.0 superpowers with keyboard controls, speaker notes, overview grid, and offline fallback. |

---

## How It Works: The Adaptive 2-Hour Pipeline

<p align="center">
  <img src="assets/vibe-games-2-pipeline.png" alt="Vibe Games Studio Adaptive Competition Pipeline: Research-First discovery, dynamic vertical slices with Test-While-Building, zero-error E2E, and audited pitch deck" width="100%">
</p>

### End-to-End Pipeline Flow

```mermaid
graph LR
    Prompt["Mystery Use Case"] --> P0["Phase 0: Research Top Issues + GenUI Explorer + 5 Decisions (~10m)"]
    P0 --> P1["Phase 1: Adaptive Spec & Dynamic N=2..5 Slices (~5m)"]
    P1 --> P2["Phase 2: Slice 1 Skeleton + Live Preview on main:5173 (~20m)"]
    P2 --> P3["Phase 3: Slices 2..N in workspace=share Worktrees + FEEDBACK.md (~40m)"]
    P3 --> P4["Phase 4: T-40m Freeze -> Playwright E2E + Video (~15m)"]
    P4 --> P5["Phase 5: 9-Slide AGY 2.0 Deck + Visual Audit (~15m)"]
    P5 --> Ship["Verified Live App + GitHub Pages Deck"]

    style Prompt fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px
    style P0 fill:#e8eaf6,stroke:#283593,stroke-width:2px
    style P1 fill:#e3f2fd,stroke:#1565c0,stroke-width:2px
    style P2 fill:#ede7f6,stroke:#4527a0,stroke-width:2px
    style P3 fill:#fff3e0,stroke:#ef6c00,stroke-width:2px
    style P4 fill:#fce4ec,stroke:#c2185b,stroke-width:2px
    style P5 fill:#e0f7fa,stroke:#00838f,stroke-width:2px
    style Ship fill:#dcedc8,stroke:#33691e,stroke-width:3px
```

### Multi-Agent, Worktree & Telemetry Architecture

```mermaid
sequenceDiagram
    actor User
    participant AGY as Antigravity 2.0 (/vibe-sprint)
    participant Research as 3x CUJ Researcher + Architect
    participant Worktrees as Parallel Workers (workspace="share")
    participant Preview as Live Preview (main:5173)
    participant QA as E2E Verifier & Deck Auditor
    participant Stage as Christmas Stage Sidecar

    User->>AGY: /vibe-sprint <mystery competition prompt>
    AGY-->>User: Emit [Christmas Stage](sidecar://...) + optional T-45m/T-20m timers
    AGY->>Research: 3x parallel search_web for Top 5 Domain Issues & Architecture Fit
    Research-->>AGY: Ranked issues + recommended track (adk_agent / gemini_direct / fullstack_web)
    AGY-->>User: Inline Generative UI (<agent-embed>) Issue Explorer + 5 grounded ask_question clicks
    User-->>AGY: Locked issues, architecture track, grounding, HITL, autopilot vs hybrid_swarm

    AGY->>Research: Architect writes OKF docs/01..04 + FEEDBACK.md & computes optimal N slices (2..5)
    Research-->>Stage: Update .vibe-stage.json (2h countdown + Slice 0/N)

    par Slice 1 Walking Skeleton (main)
        AGY->>Worktrees: Slice 1 Backend (Gemini 4 Neon ADK + /api/health + .env)
        AGY->>Worktrees: Slice 1 Frontend (M3 Shell + Trace Panel + CUJ-1)
    end
    AGY->>Preview: Commit Slice 1 & start live_preview.py on http://127.0.0.1:5173
    User->>Preview: Test Slice 1 live in browser (log tweaks in docs/FEEDBACK.md or /btw)

    loop Each Dynamic Slice k = 2..N
        par Isolated workspace="share" Worktrees (main preview stays crash-free)
            AGY->>Worktrees: Slice k Backend (branch vibe-slice-k-backend + FEEDBACK.md)
            AGY->>Worktrees: Slice k Frontend (branch vibe-slice-k-frontend + FEEDBACK.md)
        end
        AGY->>Preview: Integrator merges disjoint branches, verifies & reloads live_preview.py
        Worktrees-->>Stage: Live worker animations + Slice k/N pill update
        User->>Preview: Test Slice k live while Slice k+1 starts
    end

    AGY->>Preview: Pause live_preview.py to free ports 5173/8000
    AGY->>QA: e2e-verifier (Playwright CUJs + AC8 Live Gemini 4 Neon + self-heal retry)
    QA->>Preview: Restart live_preview.py start so verified app stays live for judging
    AGY->>QA: Build 9-slide AGY 2.0 pitch deck -> 4s CDP capture -> deck-auditor
    AGY-->>User: Inline Generative UI Scorecard + Live Preview + GitHub Pages Deck
```

### The Competition Phases at a Glance

| Phase | 2-Hour Mode (`2h`, default) | 30-Min Express (`sprint`) | What Runs & Key Outputs |
| :--- | :--- | :--- | :--- |
| **0. Research-First & Scoping** | ~8 to 10m | ~3m | 3x parallel `cuj-researcher` (`search_web` Top Issues) -> inline **Generative UI Issue Explorer** -> 5 grounded `ask_question` clicks -> optional `schedule` freeze alerts. |
| **1. Adaptive Spec & Slice Plan** | ~4 to 6m | ~2m | `agent-architect` picks `architecture_track` (`adk_agent` / `gemini_direct` / `fullstack_web`), sizes dynamic `N=2..5` slices, writes `docs/01_BRIEF.md`..`04_SLICES.md` + `docs/FEEDBACK.md`. |
| **2. Slice 1 + Live Human Preview** | ~18 to 22m | ~5 to 6m | Parallel Backend (Gemini 4 Neon ADK + auto-seeded `backend/.env` + `smoke_test_adk_agent.py`) + Frontend (M3 Expressive + inline SVG favicon) -> commits to `main` -> boots `live_preview.py start` on `:5173`. |
| **3. Dynamic Slices `2..N` (Test-While-Building)** | ~40 to 45m | ~5 to 6m (Slice 2) | Parallel workers in **isolated `workspace="share"` worktrees** read `docs/FEEDBACK.md`, verify cleanly, merge disjoint branches onto `main`, and run `live_preview.py reload` while you test uninterrupted (or run via `/swarm` Overview with `swarm_pane`). |
| **4. Unified Zero-Error E2E** | ~12 to 18m | ~3 to 4m | Pauses preview -> Playwright `VibeE2EHarness` verifies `AC1..ACN` + `AC8` Live Gemini 4 Neon with `0` console errors and `0` HTTP 5xx (1-retry `E2E Fixer`) -> captures `01..05.png`, `demo.mp4`, `05_WALKTHROUGH.html` -> restarts preview. |
| **5. Audited 9-Slide Pitch Deck** | ~12 to 15m | ~3m | `Deck Builder` creates `docs/deck/index.html` (featuring Researched Top Issues, Gemini 4 Neon, and AGY 2.0 Slide #5) -> 4s CDP capture -> `deck-auditor` visual QA -> GitHub Pages `main:/docs` + inline **Generative UI Scorecard**. |

### Watch the Agents Work Live: Christmas Stage UI

While `/vibe-sprint` or `/swarm` runs, the bundled **Christmas Stage** UI sidecar renders a live 2D workshop (complete with Calgary Tower, Peace Bridge, the *Cocoa & Code · YYC* standby lounge, a **live 2-hour countdown clock**, a **dynamic `Slice k/N · Preview` pill**, and **Gemini 4 Neon / Hydrogen** model badges) that animates every active agent across all 5 competition stations in real time:

<p align="center">
  <img src="assets/christmas-stage-ui.jpg" alt="Vibe Games Christmas Stage UI showing live Ideate, Plan, Build, E2E QA, and Deck & Ship stations alongside the Cocoa & Code YYC standby coffee shop" width="100%">
</p>

*(See [Live Christmas Stage UI](#live-christmas-stage-ui) below for Antigravity 2.0 Hub side-panel and projector launch options.)*

---

## Core Architecture & Stage-Readiness Guardrails

Every app built with `vibe-games-v2` inherits these always-on engineering rules (`rules/AGENTS.md`):

1. **Conditional Gemini 4 Neon + ADK Scaffolding**: Picks the right architecture track (`adk_agent` with `MODEL_ID=gemini-4-neon`, optional `FAST_MODEL_ID=gemini-4-hydrogen`, `THINKING_LEVEL=medium`, `MAX_OUTPUT_TOKENS=8192`; `gemini_direct` with `google-genai >= 3.5.0` / `gemini-3.8-live`; or `fullstack_web` when no agent is needed). Never uses deprecated `gemini-2.5-*` or `gemini-2.0-*` models.
2. **Research-First Issues & Dynamic Vertical Slices (`N = 2..5`)**: Researches top real-world domain issues before scoping, maps every CUJ to a ranked pain point, and calculates the optimal vertical slice count so Slice 1 is live on `main` (`live_preview.py`) while Slices `2..N` build in isolated `workspace="share"` worktrees with `docs/FEEDBACK.md` pickup.
3. **Visible Agent Activity Trace & HITL Safety**: Renders live tool calls, latency, structured outputs, and grounding citations in the UI, and gates state-mutating actions behind explicit preview-and-confirm human approval.
4. **Dual-Mode Resilience (`APP_MODE=live|fixture`)**: Auto-seeds a gitignored `backend/.env` with `gemini-4-neon` when host Gemini or Vertex AI credentials exist so Live Mode (`AC8`) runs automatically, while keeping deterministic Fixture Mode one click away.
5. **Zero-Error E2E Gate**: Enforces clean builds, inline SVG favicons (no `/favicon.ico` 404s), strict Vite CORS origins, Cloud Run safe `GET /api/health` (returning `status`, `live_ready`, `provider`, `model_id`; never `/healthz`), `0` browser console errors, and `0` HTTP 5xx responses.
6. **Consistent Model Inheritance & AGY 2.0 Showcase**: All 5 subagents enforce `model: inherit`; `/swarm` waves load `swarm_pane` (`plan.json` + Screenshot timeline), run authors in `workspace="share"`, and pin `verifier` to a same-family `Low` effort variant when listed.
7. **Open Knowledge Format (OKF) Docs**: Every generated document under `docs/` is validated with `scripts/validate_okf.py` for clean YAML frontmatter, relative links, subdirectory catalogs, and `docs/log.md`.

### From Edmonton (`vibe-games`) to Calgary (`vibe-games-v2`)

A huge nod to the original [Gemini CLI Vibe Games Extension](https://github.com/sapientcoffee/vibe-games) built for the first Vibe Games event in **Edmonton**. That setup proved you could go from raw idea to live multi-agent demo on stage using Gemini CLI, `agents-cli`, and a `tmux` swarm of subagents.

A lot has changed since Edmonton on two major fronts:
- **The Models Front**: **Gemini 4 Neon** (`gemini-4-neon`, 1M unified context window, configurable `low|medium|high|xhigh` thinking levels) paired with **Gemini 4 Hydrogen** and **Gemini 3.8 Live** delivers frontier tool-calling precision and fast end-to-end execution. Where v1 had to suspend testing and stick to minimal local JSON prototypes, v2 ships research-backed full-stack apps with live Playwright E2E verification, self-healing retries, and automated visual slide auditing.
- **Antigravity 2.0 (AGY) Superpowers**: What previously required custom `tmux` pane orchestration, `.state` file daemons, and 5 manual CLI commands is now built natively into **Antigravity 2.0 Hub** and the **`agy` CLI**. Primitives like `run_workflow`, `workspace="share"` git worktrees, **Generative UI (`<agent-embed>`)**, `/swarm` Overview (`swarm_pane` + Screenshot timeline), one-click `sidecar://` pills, `schedule` timers, and `/btw` side questions turn a terminal hack into a spectator-ready competition studio.

| Area | Edmonton v1 (`vibe-games`) | Calgary v2 (`vibe-games-v2` v2.0) |
| :--- | :--- | :--- |
| **Runtime** | Gemini CLI + `tmux` panes | Native Antigravity 2.0 Hub & `agy` CLI (`run_workflow`, `workspace="share"`, `/swarm`, GenUI) |
| **Discovery & Scope** | Manual prompt guessing | Research-First 3x `search_web` Top Issues -> Inline **Generative UI Issue Explorer** -> 5 grounded clicks |
| **Architecture & Models** | Fixed prototype, legacy models | Conditional ADK (`gemini-4-neon` + `gemini-4-hydrogen`), `gemini_direct` (`gemini-3.8-live`), or `fullstack_web` |
| **Slicing & Live Testing** | Monolithic build, zero tests | Dynamic `N=2..5` vertical slices + persistent `live_preview.py` on `main` while Slices `2..N` build in `workspace="share"` + `docs/FEEDBACK.md` |
| **Live Spectator View** | `tmux` panes + Mermaid `KANBAN.md` | **Christmas Stage** sidecar (2h timer, Slice `k/N` pill, Gemini 4 badges), one-click `sidecar://` pill, `/swarm` Overview timeline |
| **Verification & Pitch Deck** | Live-only demo, no tests | Self-healing Playwright E2E (`0` errors), Dual-Mode Live + Fixture toggle, `demo.mp4`, audited 9-slide HTML deck on GitHub Pages |

---

## 1. One-Time Machine Setup (Before Event Day)

Run these steps once on your macOS or Linux machine before the event:

### Step A: Clone and Bootstrap the Plugin

```bash
git clone https://github.com/sapientcoffee/vibe-games-v2.git
cd vibe-games-v2
./bootstrap.sh
```

Useful bootstrap flags:
- `./bootstrap.sh --yes`: Auto-confirm base system dependency installs (`CONFIRM_INSTALL=1` for Node.js/`npx` and `uv`/`uvx`).
- `./bootstrap.sh --skip-auth`: Skip the `agents-cli info` check during unattended setup.
- `./bootstrap.sh --skip-prewarm`: Skip pre-warming the local frontend (`React 19`, `Tailwind v4`, `lucide-react`, `recharts`, `@fontsource-variable/*`, `@abgov/design-tokens`) and Python (`FastAPI`, `google-genai`, `google-adk`, `playwright` + Chromium) caches.

`./bootstrap.sh` idempotently verifies `node`, `uv`, `agents-cli`, the 7 official `google-agents-cli-*` skills, `ffmpeg`, `gh`, `gcloud`, system Chrome/Chromium, and Playwright, pre-warms local npm & `uv` caches via `scripts/prewarm_cache.sh` so Slice 1 installs in seconds even on slow venue Wi-Fi, installs the plugin, and validates it strictly.

Confirm the plugin is registered and active:

```bash
agy plugin list
```

### Step B: Optional Fast Playwright Setup (For 25-Second `/vibe-e2e` Runs)

Installing Playwright once lets `/vibe-e2e` execute a single headless script in ~25 to 45s instead of stepping interactively through MCP:

```bash
# Option 1: Python via uv
uv tool install playwright
playwright install chromium

# Option 2: Node global package
npm i -g playwright-core
npx playwright install chromium
```

### Step C: Configure Live Gemini Credentials and GitHub CLI

Configure at least one live model provider so Slice 1 auto-seeds a gitignored `backend/.env` and `/vibe-e2e` verifies Live Mode (`AC8`) automatically:

```bash
# Option 1: Vertex AI Application Default Credentials (recommended on GCP)
gcloud auth application-default login
export GOOGLE_CLOUD_PROJECT="your-gcp-project-id"
export GOOGLE_CLOUD_LOCATION="global"

# Option 2: Gemini API key (Google AI Studio)
export GEMINI_API_KEY="your-gemini-api-key"
```

Authenticate GitHub CLI for fast repo pushing and GitHub Pages pitch deck publishing:

```bash
gh auth login
gh auth status
```

---

## 2. 5-Minute Pre-Flight Checklist (Right Before the Clock Starts)

Complete these five quick actions before the timer starts:

1. **Create the empty target app repo + `origin` remote**:
   ```bash
   mkdir my-vibe-app
   cd my-vibe-app
   git init -b main
   git remote add origin https://github.com/<your-org-or-user>/my-vibe-app.git
   ```
   *(Or create and link it in one command: `gh repo create my-vibe-app --public --source=. --remote=origin`.)*
2. **Open the target repo in Antigravity Hub** and confirm `vibe-games-v2` is enabled (in CLI: `agy plugin enable vibe-games-v2`).
3. **Confirm the active chat model is set to Medium effort (or your preferred balanced tier) + enable Turbo mode** so multi-slice builds stay fast:
   - All 5 plugin subagents (`cuj-researcher`, `agent-architect`, `ui-auditor`, `e2e-verifier`, `deck-auditor`) enforce `model: inherit`, so they stay on your active chat model automatically.
   - Slices `2..N` `/swarm` waves call `swarm(action="models")` automatically to keep parallel coding authors (`workspace="share"`) on your active model and pin `verifier` to a same-family `Low` effort variant when available.
   - **Result**: Configure the model picker once before kickoff and never touch it mid-competition.
4. **Temporarily disable unrelated global documentation or indexing plugins before a timed competition** so they do not inject extra `index.md` files, validation scripts, or `../` links.
5. **Open the Vibe Games side panel**: Click the one-click **`[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`** pill emitted at kickoff (or toggle **Vibe Games** in the Antigravity Hub side panel / run `node sidecars/christmas-stage/server.mjs` for a projector) so the audience watches the live 2-hour countdown, dynamic slice pill, and every agent transition.

---

## 3. 2-Hour Adaptive Competition Playbook (Default `2h` Mode)

### Option A (Recommended): `/vibe-sprint <mystery use case>` (Hybrid Adaptive Autopilot)

Run a full **2-hour competition** from **one primary chat**, powered by Research-First discovery, Gemini 4 Neon, dynamic vertical slices, and Test-While-Building worktrees (`scripts/vibe_sprint_workflow.py` + `scripts/live_preview.py`):

1. **Open ONE chat** in Antigravity 2.0 Hub on your target repo, click the emitted **`[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)`** sidecar pill, and paste the day-of prompt:
   ```text
   /vibe-sprint <paste the mystery competition use case>
   ```
2. **Research-First -> Inline Generative UI -> 5 Grounded Decisions (~8 to 10m)**:
   - 3 parallel `cuj-researcher` specialists search the web for the **Top 5 real-world issues** in that domain and evaluate architecture fit (`adk_agent` with `gemini-4-neon`, `gemini_direct`, or `fullstack_web`).
   - AGY renders an inline **Generative UI (`<agent-embed>`) Issue Explorer** right in chat, then prompts 5 research-grounded `ask_question` decisions (including choosing continuous `autopilot` across all `N` slices OR `hybrid_swarm` to hand off Slices `2..N` to interactive `/swarm` Overview boards!).
   - Optional `schedule` reminders arm for T-45m (Hard Feature Freeze) and T-20m (Pitch Deck Cutline).
3. **Slice 1 + Immediate Human Testbed (~18 to 22m)**:
   - `agent-architect` dynamically computes the optimal vertical slice count **`N = 2..5`** (typically 3 or 4 slices for 2 hours), writes `docs/01_BRIEF.md`..`04_SLICES.md` + `docs/FEEDBACK.md`, and initializes `.vibe-stage.json` (activating the 2h countdown clock and slice badge on Christmas Stage).
   - Parallel `Slice 1 Backend` + `Slice 1 Frontend` ship a bootable walking skeleton on `main` and immediately start **`scripts/live_preview.py start`** at **`http://127.0.0.1:5173`**.
4. **Test-While-Building Across Dynamic Slices `2..N` (~40 to 45m)**:
   - While you actively click, test, and evaluate Slice 1 (then Slice 2, then Slice 3) live in your browser at `http://127.0.0.1:5173`, Slices `2..N` build concurrently in **isolated `workspace="share"` git worktrees** (`vibe-slice-k-backend` and `vibe-slice-k-frontend`), leaving `main` completely crash-free.
   - Spot a bug or UX tweak while testing? Drop a bullet into **`docs/FEEDBACK.md`** (or explore via **`/btw`** without interrupting the build) - the very next slice automatically reads and resolves it before merging to `main` and calling `scripts/live_preview.py reload`!
5. **T-40m Feature Freeze -> Zero-Error E2E + Audited 9-Slide Deck + Live Demo**:
   - Python cleanly pauses `live_preview.py`, runs full Playwright E2E (`0` console errors, `0` HTTP 5xx, Live `gemini-4-neon` + Fixture replay, `demo.mp4`, `01..05.png`, automatic 1-retry self-heal), restarts `live_preview.py start` so the verified final app stays live for judges, builds & visually audits all 9 slides (`deck-auditor`), and renders an inline **Generative UI Competition Scorecard**.

### Option B: Manual / Interactive `/swarm` Overview Showcase Mode

Use `/vibe-brief <mystery use case>` (or pick `hybrid_swarm` in `/vibe-sprint`) when you want to narrate each slice wave interactively on the **AGY 2.0 `/swarm` Overview board**:
- Slice 1 runs via `/goal` and boots `scripts/live_preview.py start` on `main`.
- Slices `2..N` run via `/swarm` prompts that automatically load **`swarm_pane`** (writing `.system_generated/swarm/plan.json` + `Screenshot:` timeline posts), spawn parallel authors in **`workspace="share"`** worktrees, read **`docs/FEEDBACK.md`**, verify on isolated ports (`--backend-port 18000 --frontend-port 15173`), merge cleanly to `main`, and reload `live_preview.py`.
- At T-40m, run `/vibe-e2e` -> `/vibe-deck-html` -> optional `/vibe-deploy-cloud-run`.

---

## 4. 30-Minute Express Sprint Mode (`sprint` Option, ~20 to 25m Target)

When running a short <=45-minute demo or lightning round, pass `sprint` explicitly:
- **Hands-Free Autopilot**: `/vibe-sprint sprint <app idea>` (2 vertical slices, unified Slice 2 Playwright E2E, audited 9-slide HTML deck).
- **Manual Express Flow**: `/vibe-brief sprint <app idea>` -> Slice 1 `/goal` -> Slice 2 `/swarm` (unified E2E verifier) -> `/vibe-deck-html`.

---

## 5. Stage & Troubleshooting Cheat Sheet

### On-Stage Controls & Demo Hygiene
- **Deck Keyboard Controls**:
  - `ArrowRight` / `Space` / `PageDown`: Next slide (`#slide-1`..`#slide-9` hash routing)
  - `ArrowLeft` / `PageUp`: Previous slide
  - `S`: Toggle Speaker Notes drawer
  - `G`: Toggle 9-slide Overview Grid (`Escape` closes overlays)
  - `T`: Toggle Google Cloud Light / Dark presentation theme
- **Fixture vs. Live Mode Toggle on Stage**:
  - Start live judging in **Live Mode** (`APP_MODE=live`) when `GET /api/health` reports `"live_ready": true`.
  - If venue Wi-Fi stalls or model latency spikes on stage, flip the header toggle to **Fixture Mode** (`APP_MODE=fixture`) for instant deterministic replay with identical Agent Activity Trace output.
- **Instant Offline Deck Backup**:
  - If GitHub Pages lags or venue Wi-Fi drops, open `file://<repo-path>/docs/deck/index.html` directly in Chrome; every CSS, JS, image, video, and `./walkthrough.html` link is 100% self-contained and offline-ready.

### Quick Recovery Troubleshooting
- **Live preview stuck or port `5173`/`8000` busy**: Check or reset the persistent preview cleanly:
  ```bash
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" status
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" reload
  python3 "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/scripts/live_preview.py" stop
  ```
- **Live credentials missing or `live_ready: false`**: Export `GOOGLE_CLOUD_PROJECT` (and run `gcloud auth application-default login`) or export `GEMINI_API_KEY`, verify `MODEL_ID=gemini-4-neon` in gitignored `backend/.env`, reload preview, and confirm `GET /api/health` returns `"live_ready": true`.
- **GitHub Pages 404 or stale build**: Verify `docs/index.html` (redirect to `./deck/`) and `docs/deck/index.html` are pushed on `main`, and re-check Pages status via `gh api repos/<owner>/<repo>/pages`. If Pages CDN takes 60 to 90s to propagate, present from `file://<repo-path>/docs/deck/index.html` immediately.
- **Port already in use (`EADDRINUSE`) for Christmas Stage**: Pass a custom port:
  ```bash
  node sidecars/christmas-stage/server.mjs --port 4500
  ```
- **`agents-cli` not found on `PATH`**: Add `$HOME/.local/bin` to `PATH`, re-run `./scripts/ensure_agents_cli.sh`, and confirm with `agents-cli info`.
- **Validate plugin after local edits**:
  ```bash
  agy plugin validate --strict .
  ```

---

## Live Christmas Stage UI

`vibe-games-v2` includes the **`christmas-stage`** UI Sidecar (`sidecars/christmas-stage/`): a self-contained, zero-dependency 2D animated canvas view showing every active agent, subagent, and swarm worker across the competition lifecycle.

### Opening in Antigravity 2.0 Hub

When `vibe-games-v2` is enabled in Antigravity 2.0 Hub, the sidecar starts automatically and exposes two built-in views:
- **AuxPane view (`"Vibe Games"`)**: Compact side-panel view (`/`), responsive down to `420x780` with a vertical split between the Workshop Stage and the Coffee Shop.
- **Full Sidebar view (`"Vibe Games"`)**: Full-screen widescreen layout (`/?mode=projector`), ideal for a dedicated monitor or presentation screen.

### Launching Standalone Projector Mode (`agy` CLI)

```bash
node sidecars/christmas-stage/server.mjs --project /path/to/my-vibe-app
```

- Projector view: `http://127.0.0.1:4321/?mode=projector`
- Standard view: `http://127.0.0.1:4321/`
- Pin via URL query: `http://127.0.0.1:4321/?project=/path/to/my-vibe-app` (or use the top-bar project picker / **Pin Path** control; pins persist across both AuxPane and Full Sidebar views)
- Demo preview mode: `http://127.0.0.1:4321/?mode=projector&demo=1`

### Telemetry Architecture

- **Read-Only Telemetry Hooks (`scripts/log_stage_event.mjs`)**: Registered in `hooks.json` for `SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, and `Stop` (<40ms, always exits `0` with `{"decision":"allow"}` for `PreToolUse` and `{}` for all other events). Resolves each conversation (and `workspace="share"` git worktrees / child subagents via `rootConversationId`) to its canonical `projectRoot`, captures `update_focus` / `update_steps` / in-flight tool timers, and writes atomic per-agent JSON + `events.jsonl` to both `~/.gemini/vibe-games-v2-state` and `PLUGIN_DATA`.
- **Project-Pinned Stage, Timer & Slice Aggregation (`sidecars/christmas-stage/server.mjs`)**: Strictly sandbox-safe; aggregates all conversations and matched swarms belonging to the pinned project, reads `.vibe-stage.json` (`competition` metadata) for the live **2-hour countdown clock** (amber/red near T-45m freeze) and **dynamic `Slice k/N · Preview` pill**, inspects real workspace deliverables (`docs/01_BRIEF.md` through `docs/deck/index.html`) for stage completion, and merges live tool activity with swarm `members.json` and `board.jsonl`.

---

## What Is Bundled

### Rules (`rules/`)
- **`rules/AGENTS.md`**: Always-on competition engineering standards covering adaptive architecture tracks (`adk_agent` with `gemini-4-neon` / `gemini-4-hydrogen`, `gemini_direct`, `fullstack_web`), Research-First discovery, dynamic `N=2..5` vertical slices with `live_preview.py` + `workspace="share"` Test-While-Building, visible Agent Activity / Tool-Call Trace + HITL safety, AGY 2.0 showcase primitives (`generative_ui`, `swarm_pane`, `sidecar://`, `schedule`, `/btw`), dual-mode live + fixture testability, prefix-safe single commands, inline SVG favicons, Open Knowledge Format (OKF) documentation outputs, and the zero-error release bar.

### Custom Subagents (`agents/`)
| Subagent | Model | Purpose |
| :--- | :--- | :--- |
| `cuj-researcher` | `inherit` | Parallel Research-First domain specialist uncovering ranked Top 5 real-world issues via `search_web`, evaluating architecture fit (`adk_agent` / `gemini_direct` / `fullstack_web`), recommending an outcome-first UX archetype + Alberta Civic theme pack, and mapping issues to measurable `AC1..ACN` CUJs. |
| `agent-architect` | `inherit` | Designs lean `<=120`-line contract-only Gemini 4 Neon / ADK or full-stack web specs, `<=80`-line Alberta Civic `docs/03B_DESIGN.md` visual contracts, typed tool signatures, collapsible audit trace keys, HITL approvals, and dynamically sized `N=2..5` vertical slice plans. |
| `ui-auditor` | `inherit` | Multimodal visual design & anti-slop auditor inspecting live app screenshots and DOM slop telemetry (`scripts/capture_ui_audit.py`) after Slice 1 and at the Pre-Freeze Distill & Polish Gate to enforce 3-second outcome clarity and Alberta Civic craft. |
| `e2e-verifier` | `inherit` (`inheritMcp: true`) | Runs builds, tests, conditional ADK smoke/evals, and fast single-script Playwright (or hardened `vibe_browser` fallback) CUJ verification with strict zero-error gating and clean `live_preview.py` port hygiene. |
| `deck-auditor` | `inherit` | Visually audits rendered `1280x720` slide PNGs (`slide-1.png`..`slide-9.png`) for overflow, contrast, overlap, and readability. |

### Native Building-Block Skills & Scripts

#### Competition Workflow Skills (`skills/vibe-*`)
| Skill | Role in the Competition |
| :--- | :--- |
| `vibe-sprint` | Default **2-hour adaptive competition autopilot** powered by native `run_workflow` (`scripts/vibe_sprint_workflow.py`): Research-First Top Issues -> inline Generative UI Issue Explorer -> 5 grounded `ask_question` prompts -> dynamic `N=2..5` vertical slices with `live_preview.py` on `main` + `workspace="share"` worktrees + `docs/FEEDBACK.md` pickup (or `hybrid_swarm` handoff) -> self-healing Playwright E2E -> audited 9-slide deck (also supports 30-min `sprint` mode). |
| `vibe-bootstrap` | Verifies `node`, `uv`, `agents-cli`, the 7 official ADK skills, Chrome/Chromium, Playwright, `vibe_browser` MCP, `gh auth status`, and Gemini/Vertex credentials. |
| `vibe-brief` | Runs Research-First Top Issues discovery + inline Generative UI Issue Explorer + 5 grounded `ask_question` prompts, dynamically computes `N=2..5` vertical slices, and writes OKF `docs/01_BRIEF.md` through `docs/04_SLICES.md` + `docs/FEEDBACK.md` with `/swarm` Overview (`swarm_pane` + `workspace="share"`) prompts. |
| `vibe-e2e` | Coordinates `live_preview.py` port hygiene, runs clean builds, unit/API tests, conditional ADK smoke/evals, fast single-script Playwright CUJ verification (`scripts/run_local_tests.py --e2e-cmd`, or `vibe_browser` fallback), screenshot + `demo.mp4` capture, and `docs/05_WALKTHROUGH.{md,html}`. |
| `vibe-deck-html` | Generates a self-contained Google Cloud-themed 9-slide `1280x720` HTML pitch deck (showcasing Researched Top Issues, Gemini 4 Neon, and AGY 2.0 on Slide #5; branded for Rob Edwards / SapientCoffee) at `docs/deck/index.html`, captures PNGs in ~4s via `scripts/capture_deck.mjs`, audits with `deck-auditor`, and publishes to GitHub Pages `main:/docs`. |

#### Native Engineering Skills (`skills/vibe-*`)
| Skill | Capability |
| :--- | :--- |
| `vibe-adk-agent` | Clean-room patterns for Python ADK + **Gemini 4 Neon** (`MODEL_ID=gemini-4-neon`, optional `FAST_MODEL_ID=gemini-4-hydrogen`, `THINKING_LEVEL=medium`, `MAX_OUTPUT_TOKENS=8192`), typed tools, `GET /api/health` (`status`, `live_ready`, `provider`, `model_id`), auto-seeded gitignored `backend/.env`, SSE trace streams, dual-mode fixtures, `smoke_test_adk_agent.py`, and `agents-cli eval`. |
| `vibe-ui-m3` | Outcome-first React 19 + Vite + Tailwind v4 Alberta Civic UI craft skill: 4 GoA-aligned theme packs (`alberta-civic`, `alberta-editorial`, `alberta-operations`, `alberta-human-services`), 5 non-chatbot archetypes, `lucide-react` icons, self-hosted `@fontsource` fonts, collapsible Audit Inspector drawer, inline SVG favicon, and anti-slop guardrails. |
| `vibe-voice-live` | Real-time **Gemini 3.8 Live** (`gemini-3.8-live` / `gemini-3.8-live-extended-thinking`, `@google/genai@^3.5.0`) voice and multimodal chat UX using short-lived, server-minted ephemeral tokens. |
| `vibe-deploy-cloud-run` | Packages and deploys full-stack Gemini 4 Neon / ADK web applications to Google Cloud Run with `/api/health`, strict CORS, secret-safe env configuration, and mandatory teardown commands. |

#### Native Utility Scripts (`scripts/`)
| Script | Purpose |
| :--- | :--- |
| `scripts/vibe_sprint_workflow.py` | Adaptive `run_workflow` orchestrator invoked by `/vibe-sprint` (default 2-hour mode with dynamic `N=2..5` vertical slices, conditional Gemini 4 Neon ADK, `workspace="share"` worktree waves, `docs/FEEDBACK.md` pickup, self-healing Playwright E2E, audited 9-slide HTML pitch deck, and `.vibe-stage.json` telemetry; also supports 30-min `sprint` mode). |
| `scripts/capture_ui_audit.py` | Headless Playwright visual screenshot capture (`quick` 2-view + `full` 5-view Light/Dark/Audit-Drawer/Mobile) and deterministic DOM anti-slop telemetry scanner feeding `ui-auditor`. |
| `scripts/prewarm_cache.sh` | Idempotent package pre-warmer (`--check`, `--frontend-only`, `--backend-only`) caching React 19, Tailwind v4, `lucide-react`, `recharts`, offline `@fontsource`, `@abgov/design-tokens`, FastAPI, ADK, and Playwright Chromium before event day. |
| `scripts/live_preview.py` | Persistent detached preview manager (`start`, `reload`, `status`, `stop`) keeping the latest verified slice on `main` live at `http://127.0.0.1:5173` so the competitor can test uninterrupted while agents build Slices `2..N` in isolated `workspace="share"` worktrees. |
| `scripts/smoke_test_adk_agent.py` | Generic live ADK `InMemoryRunner` smoke gate verifying `gemini-4-neon` model responses, declared tool invocations, zero refusal/confirmation stalls, and populated `output_key` session state. |
| `scripts/playwright_e2e_harness.py` | Reusable `VibeE2EHarness` Playwright context manager handling `1280x720` headless Chromium, console/pageerror/HTTP 5xx capture, `snap()`, `record_ac()`, `assert_clean()`, automatic `0.8s` leading-frame trim + H.264 `demo.mp4` transcoding, and JSON scorecard output. |
| `scripts/ensure_agents_cli.sh` | Idempotently installs or verifies `node`/`npx`, `uv`/`uvx`, `agents-cli` (`google-agents-cli`), and all 7 official `google-agents-cli-*` skills. |
| `scripts/run_local_tests.py` | Local full-stack E2E harness (`--pre-cmd`, `--e2e-cmd`, `--backend-port`, `--frontend-port`) that boots backend + frontend, waits for `/api/health`, runs Playwright/CUJ checks, and tears down servers cleanly. |
| `scripts/capture_deck.mjs` | Zero-dependency Node 22+ CDP script that captures all 9 slides at `1280x720` in ~4s and audits console errors, media loads, and `S`/`G`/`Escape` overlays. |
| `scripts/md2html.py` | Converts Markdown walkthrough reports (`docs/05_WALKTHROUGH.md`) into standalone offline HTML files with embedded assets. |
| `scripts/validate_okf.py` | Validates Open Knowledge Format (OKF) bundles under `docs/` for YAML frontmatter, filename-matched `id`, subdirectory `index.md` catalogs, relative links, and `log.md`. |
| `scripts/check_env.sh` | Fast (<150ms), read-only `SessionStart` preflight check for `agents-cli` and the 7 official ADK skills. |
| `scripts/log_stage_event.mjs` | Read-only telemetry hook (<40ms, always exits `0` with `{}`) feeding live agent stage transitions to the Christmas Stage UI sidecar. |

### MCP Server, Hooks, and UI Sidecar
- **`mcp_config.json`**: Registers `vibe_browser`, an isolated headless Chromium MCP server (`--isolated --headless=true --no-usage-statistics --no-performance-crux`) named specifically to avoid colliding with built-in browser configs.
- **`hooks.json`**:
  - `vibe-env-check` (`SessionStart`): Runs `./scripts/check_env.sh` (pure bash, <150ms, read-only) to warn if `agents-cli` or the 7 official ADK skills are missing.
  - `christmas-stage-telemetry` (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`): Runs `node ./scripts/log_stage_event.mjs --event <Event>` (read-only telemetry observer, <40ms, always exits `0`).
- **`sidecars/christmas-stage/`**: Zero-dependency Node.js HTTP server (`server.mjs`), manifest (`sidecar.json`), and procedural 2D HTML5 Canvas frontend (`index.html`, `styles.css`, `stage.js`).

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
