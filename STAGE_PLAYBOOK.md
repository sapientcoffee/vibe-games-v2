# Vibe Games 2: 65-Minute Live Stage Playbook (Plugin & Stock-Antigravity Fallback)

> *"Why build a better door when we could remove the walls?"*
> **Format:** 65-minute solo live coding sprint | Default: 4-Slice Polyglot ADK 2.x + SEP-1865 MCP App (`backend/:8000` || `alberta-direct/:8081` || `frontend/:3000` || `alberta-gov-plugin/ ui://`) | Optional fallback: Next.js + `@google/genai` | Public data & fictional personas only | **Slides do not score** (6-minute live demo + audience People's Choice vote).

This guide covers both **(A) running with the `vibe-games-v2` plugin installed** and **(B) running manually on 100% stock Google Antigravity** in case custom plugins are not installed on the provided laptop. It contains **zero pre-written application code** - strictly stagecraft, verification steps, and reusable methodology prompts.

---

## 1. Pre-Show Equipment Check (Noon Check-In)

Complete these checks before the show starts (never echo API keys or `.env` files to the terminal once projected):

1. **Inspect the pre-provisioned workspace & packages:**
   - Confirm Node.js LTS, `npm`, and whether a starter Next.js folder with `node_modules` (`next`, `react`, `react-dom`, `typescript`, `tailwindcss`, `lucide-react`, `framer-motion`, `clsx`, `tailwind-merge`, `@google/genai`, `zod`) is already present.
2. **Verify Gemini auth & active model safely (zero secret printing):**
   - With plugin cloned: `node scripts/probe_gemini_env.mjs --write-env .env.local`
   - Without plugin: check that `GEMINI_API_KEY` or `GOOGLE_CLOUD_PROJECT` is set (`test -n "$GEMINI_API_KEY" && echo "KEY_OK"`), and run a 1-line SDK ping in Node to confirm which Gemini model ID responds `200 OK` on the laptop's license.
3. **Install plugin (only if confirmed allowed at check-in):**
   - Run `./bootstrap.sh --stage --yes` (warms full ADK 2.x + MCP App + Frontend stack: `uv`, `agents-cli`, 7 official skills, `FE_KIT` with `vite-plugin-singlefile` & `@modelcontextprotocol/ext-apps`, `PY_KIT` with `mcp`/`fastmcp`/`google-adk`). Use `--node-only` only on legacy Node-only laptops.
   - Set active Antigravity chat model to **Medium effort** with **Turbo mode** enabled so 4-way parallel builds stay snappy.
4. **Stage ergonomics:**
   - Confirm browser zoom (`110%` or `125%` for back-row projector legibility), verify microphone permissions if a voice path may be demoed, and keep personal tabs/notifications off screen.

---

## 2. The 65-Minute Stage Cadence (Target Clock)

| Clock | Window | Milestone | Why It Wins the Room |
| :--- | :--- | :--- | :--- |
| **00-03m** | Frame & Lock | Winning group revealed -> 20s public-data citation lookup -> lock L3->L4->L5 arc | Zero blind guessing; real public program citations from minute 3. |
| **03-06m** | Lean Contract | `docs/SPEC.md` (`<=80` lines) + `docs/DESIGN.md` (`<=60` lines) | Aligns API + Zod schemas + UI test hooks without OKF bloat. |
| **06-22m** | **Slice 1 (Hero L3-L4)** | Bootable Next.js app on `localhost:3000`: Hero persona completes transaction end-to-end + Receipts drawer + Live/Replay toggle | **Live working app BEFORE the mid-sprint host check-in!** |
| **22-44m** | **Slice 2 (L4-L5 Wow)** | Level 4 Proactive Trigger + Level 5 Citizen-Agent <-> Gov-Agent Handshake (`framer-motion`) + Companion Personas + Real Constraints + Full 3-Tab Receipts/Path-to-Real | Visibly climbs **L3 -> L4 -> L5** live on the big screen. |
| **44-52m** | Polish & Legibility | Projector typography (`>=15px`), contrast, `framer-motion` pacing, zero console errors | Looks like a real futuristic Alberta service, not AI slop. |
| **52-60m** | **Demo Path Lock (T-10m)** | Rehearse exact 4-minute demo path in Live + Replay modes, test `Alt+R` Reset Demo, lock `docs/DEMO_SCRIPT.md` | Honors "Leave your last 10 minutes for making the demo path work." |
| **60-65m** | Buffer | Final clean reset to opening view on `localhost:3000`, hands ready for zero | Zero panic at pencils down. |

---

## 3. Track A: Running with `vibe-games-v2` Plugin (Unified Workflow)

As soon as the winning group is announced and you are ready to build:

```text
/vibe-sprint <paste winning group name, 3 personas, and their constraints>
```

What happens automatically (one unified, time-agnostic pipeline; manage your clock on the room display or via Christmas Stage's manual stopwatch):
1. Hardlinks pre-warmed caches + probes the laptop's working Gemini model into `.env` and `alberta-direct/.env` via `scripts/probe_gemini_env.mjs --seed-polyglot` and opens `[Vibe Games](sidecar://vibe-games-v2/christmas-stage/)` (`Ideate -> Plan -> Build -> Audit & Polish -> Demo Ready`, live 3-server discovery `:3000` / `:8000` / `:8081`, and manual stopwatch).
2. Asks **1 concise scope question** (personas, official GoA theme pack, and optional live Alberta Open Data proxy) and runs an optional `search_web` pass only if public program URLs are missing.
3. Launches `run_workflow` for the 4-slice `polyglot_adk_mcp` stack:
   - **Phase 1 (CUJ Discovery, Value Stream Baseline & Lean Contract Lock + HITL Plan Review Gate)** runs `cuj-researcher` into `docs/CUJ_BLUEPRINT.md` (if not already generated via `/vibe-cuj`), writes `docs/SPEC.md` (`<=90` lines), `docs/STATE_CONTRACT.json` (deterministically normalized via `scripts/vsm_metrics.py` for exact As-Is vs. To-Be `value_stream` rollups), and a blank `docs/FEEDBACK.md`, checkpoints to `.vibe-plan-checkpoint.json`, and pauses at a clickable **`plan_review.md`** gate so you can review or edit the plan before coding starts.
   - **Phase 2 (4-Way Parallel Build with Progressive Live Boot, `resume_from="build"`)** runs all 4 isolated slices concurrently (`backend/:8000` || `alberta-direct/ ADK 2.x :8081` || `frontend/ Citizen Portal :3000` with explicit Demo + Live modes || `alberta-gov-plugin/ SEP-1865 MCP App ui://`). As each slice completes, `live_preview.py --service <name>` boots its server immediately (including interactive `adk web` on `:8081`), runs `verify_mcp_plugin.py` and a 3s headless DOM check, and pauses at the **Interactive Testing Checkpoint** so you can click-test live and drop notes into `docs/FEEDBACK.md`.
   - **Phase 3-5 (On-Demand `FEEDBACK.md` Polish & Fast Summary, `resume_from="polish"`)** re-reads `docs/FEEDBACK.md` (`[backend]`/`[adk]`/`[frontend]`/`[mcp]` notes), applies ONE surgical polish pass only if there are open notes or failed checks, selectively reloads only modified services, skips duplicate LLM verification when everything is green, and prints live URLs plus the zero-restart MCP symlink command.
4. Optional standalone skills (outside this workflow): `/vibe-e2e`, `/vibe-deploy-cloud-run`, or `/vibe-deck-html` if ever needed post-event.

---

## 4. Track B: Manual Workflow on 100% Stock Antigravity (No Plugin Needed)

If custom plugins are disabled on the event MacBook, run these **4 concise, sequential prompts** in stock Antigravity to reproduce the exact same architecture and stage discipline.

### Step 1 (Minutes 0-5): Public Citations & Lean Contract
Paste after the winning group is revealed:

```text
We have a 65-minute solo live stage build in Next.js App Router (TypeScript, Tailwind CSS, lucide-react, framer-motion, clsx, tailwind-merge, @google/genai, zod are already installed). Slides do not score; we demo live on localhost:3000 for 6 minutes.

Winning group & personas:
<PASTE WINNING GROUP AND 3 PERSONAS HERE>

1. Run a quick web search (20-30s) strictly for accurate public government program names, eligibility rules, jurisdictional boundaries (provincial vs federal/municipal/private), and real public URLs (e.g., alberta.ca / canada.ca) so every citation on screen is authentic public data.
2. Create ONLY two lean docs:
   - docs/SPEC.md (<= 80 lines): Single-server Next.js App Router contract (GET /api/health returning status, live_ready, provider, model_id; POST /api/agent running @google/genai tool orchestration + zod schemas with 100% deterministic Replay Mode parity), shared Zod data definitions, Real vs. Mocked ledger, and core data-testid hooks.
   - docs/DESIGN.md (<= 60 lines): "Remove the Walls" UX (`alberta_direct_workspace` default: `Home` request/response agent chat dynamically altering into the `40/60` Split Execution Workspace when detailed items or steps return + collapsible `Active Cases` list + Policy/Data-Minimization Audit + My Data & Conflicts + plain-language citizen copy without bare acronyms). Aim to visibly demonstrate end-to-end transaction completion, proactive outreach, and agent-to-agent delegation (keep `L3 -> L4 -> L5` / "Ambition Ladder" strictly out of the citizen-facing UI; let the live workflows speak for themselves). Lock the official Government of Alberta `alberta-direct` theme pack (official Alberta Provincial Shield + script wordmark SVGs from `goa-brand/`, scoped `.goa-*` components + `.ab-footer`, `#005072` Navy, `#006dcc` Sky Blue, `#006f4c`/`#d8f7e6` Emerald, `#f9ce2d`/`#fff6e5` Amber, `#0081a2` GoA Teal, Light + Dark modes, slim `ALPHA` prototype strip noting fictional personas & public data), projector legibility (body >= 15px, `>= 12px` minimum labels, large tabular-nums KPIs, lucide-react icons only, zero emoji chrome, zero nested Cardocalypse boxes), and a collapsible 3-tab "Show Your Receipts" drawer:
     Tab 1: Official Receipts, Public Sources & Honest Boundaries (what it cannot do yet)
     Tab 2: Real vs. Mocked Ledger
     Tab 3: Path to Real Blueprint (Shared Zod Schema, Cross-Ministry Data Flow, Legal Authority/Consent, Open Agent API Manifest).
Do NOT write app code yet; finish SPEC.md and DESIGN.md cleanly first, then run an adversarial rubric review against all 5 judge lenses (Ambition, Useful, Trustworthy, Path to Real, Wow) and patch any critical plan gaps before coding.
```

### Step 2 (Minutes 5-22): Slice 1 Walking Skeleton + Hero L3-L4 Live Before Mid-Sprint Check-In
```text
Build Slice 1 strictly following docs/SPEC.md and docs/DESIGN.md so our Hero Persona works end-to-end on http://127.0.0.1:3000 BEFORE the mid-sprint check-in:
- Use ONLY pre-installed packages (next, react, react-dom, typescript, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge, @google/genai, zod). Never hardcode MODEL_ID; read process.env.MODEL_ID with graceful fallback and never print API keys.
- Build src/lib/schemas.ts (Zod shared data definitions), src/lib/fixtures.ts (deterministic Replay Mode parity + public citations + Real vs. Mocked ledger), src/lib/agent.ts (@google/genai tool orchestration with graceful 429/error handling), src/app/api/health/route.ts, and src/app/api/agent/route.ts.
- Build the projector-legible UI with inline SVG favicon, ALPHA fictional-persona disclaimer strip, single-row header (clean service title, Live/Replay toggle, "Show Your Receipts" drawer trigger, Reset Demo button + Alt+R shortcut, Light/Dark toggle; zero "L3 -> L4 -> L5" or "Ambition Ladder" rubric badges in citizen-facing chrome), Hero Persona pre-loaded above the fold completing a real multi-ministry transaction with framer-motion status cascade, HITL single-consent confirmation, stamped receipt, and the collapsible 3-tab Receipts & Path-to-Real drawer.
- Verify with `npx tsc --noEmit` and `npm run build`, then start the server on http://127.0.0.1:3000 so I can test live now.
```

### Step 3 (Minutes 22-45): Slice 2 Level 4/5 Futurism + All 3 Personas + Real Constraints
```text
Now build Slice 2 to push this into undeniable Level 4 -> Level 5 "Remove the Walls" futurism while keeping localhost:3000 rock-solid:
1. Add the Level 4 Proactive Life-Event Trigger (simulate an upstream life event arriving before the citizen even searches, ready for 1-tap consent).
2. Add the Level 5 "Your Agent Talks to Theirs" split-stage protocol view using framer-motion: Left = Citizen's Personal Agent (visible consent scope, authority/spending limits, instant Revoke); Center = Live Alberta Agent Protocol Bridge (verified identity token, shared Zod schema exchange, statutory authority check); Right = Government Ministry Agents completing the work and issuing a verifiable receipt.
3. Wire all 3 personas from the winning group into a 1-click Persona Switcher, each visibly handling their real-world constraint (e.g., 12% battery / low-bandwidth <3-min mode, calm voice/phone empathy mode, in-language split view with official sources, or explicit provincial/federal/municipal/private boundary honesty).
4. Populate all 3 tabs of the "Show Your Receipts" drawer cleanly (Receipts & Sources + Honest Boundaries | Real vs. Mocked Ledger | Alberta Path-to-Real Blueprint with live Zod schema & Open Agent API manifest).
5. Run `npx tsc --noEmit` and `npm run build` and reload http://127.0.0.1:3000.
```

### Step 4 (Minutes 48-58): T-10m Polish, Demo Hardening & 6-Minute Cue Card
```text
We are entering the final 10 minutes. Feature freeze now:
1. Run an adversarial rubric review of the live implementation against all 5 judge lenses (Ambition, Useful, Trustworthy, Path to Real, Wow) alongside projector readability checks (body >= 15px, crisp contrast in Light & Dark, zero horizontal overflow, zero console errors, zero HTTP 500s) and close any critical scoring gaps.
2. Verify our exact live demo flow works end-to-end in BOTH Live Gemini mode and instant Replay fallback mode, and verify Reset Demo (Alt+R) returns cleanly to the opening screen.
3. Write a crisp 1-page docs/DEMO_SCRIPT.md cue card structured around the exact 6-minute stage rubric:
   - 0:00-0:30 Who & What (Persona, constraint, Ambition Ladder level reached)
   - 0:30-4:30 Run It Live (L3 Done -> L4 Proactive -> L5 Agent-to-Agent + Real Constraint)
   - 4:30-5:30 Show Your Receipts (Public sources, Real vs. Mocked, Alberta Path-to-Real: data schema, cross-ministry flow, legal authority, agent API)
   - 5:30-6:00 The Big Idea (One closing sentence on removing the walls for Albertans).
Leave the app built, running cleanly on http://127.0.0.1:3000, and reset to the opening screen.
```

---

## 5. The 6-Minute Live Demo Formula (Aligned to All 5 Judge Lenses)

| Segment | Time | What to Show on Screen | Judge Lens Hit |
| :--- | :--- | :--- | :--- |
| **1. Who & What** | `0:30` | Point to the Persona Switcher. Name the person, their real constraint, and state out loud what the service is about to do for them. | **Ambition** |
| **2. Run It Live** | `4:00` | Click through **L3** (work finished across ministries with one consent, not explained) -> trigger **L4** (government comes to them first) -> flip to **L5** (Citizen's Personal Agent transacts with Government's Agent with explicit limits, revoke control, and receipt) -> toggle a **Real-Constraint mode** (battery, voice, language, or boundary seam) on a companion persona. | **Ambition + Useful + Wow** |
| **3. Show Your Receipts** | `1:00` | Open the **Show Your Receipts** drawer and walk the 3 tabs in 20 seconds each: **(1)** Verifiable receipts, public `alberta.ca` sources & Honest Boundaries, **(2)** Real vs. Mocked ledger, **(3)** Path to Real (shared Zod schema, cross-ministry flow, legal authority, open Agent API). | **Trustworthy + Path to Real** |
| **4. The Big Idea** | `0:30` | Close on the citizen impact if shipped across Alberta's 3.7M+ Alberta.ca Accounts: *"Why build a better door when we can remove the walls?"* | **Wow (People's Choice Vote)** |
