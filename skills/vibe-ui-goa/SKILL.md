---
name: vibe-ui-goa
description: >-
  Builds outcome-first, zero-slop React 19 and TypeScript web applications
  styled with official Government of Alberta (GoA) brand assets, scoped GoA
  components, the flagship Alberta Direct theme pack, Tailwind CSS v4,
  lucide-react icons, Simple Launch -> 40/60 Split workspace architecture,
  collapsible Receipts/Audit drawers, HITL approval gates, and deterministic
  E2E hooks.
---

# Vibe UI Craft (Official GoA Design System & Alberta Direct Architecture)

Use this skill when building or polishing the React 19 + TypeScript frontend of a Vibe Games web application. Every UI must honor the competition standard: **"Don't build a chatbot. Build what comes next."**

Deliver an interface that feels like a real, trustworthy Government of Alberta product within 3 seconds at `1280x720`, with official Alberta brand marks, scoped GoA Design System components, crisp typography, Light/Dark WCAG 2.2 parity, plain-language auditability, and rock-solid E2E testability.

## Step 1: Copy Official GoA Brand Assets, `DESIGN.md` Contract & Theme Packs

Read `docs/DESIGN.md` (or `docs/03B_DESIGN.md`) and the bundled Google-standard canonical design specification **`assets/DESIGN.md`** in this skill folder (exact official `@abgov/design-tokens`, GoA V 1.0.1 components, Light/Dark tokens, typography, shapes, motion, and Do's/Don'ts - also ready to upload directly via Stitch MCP `upload_design_md` -> `create_design_system_from_design_md`). Confirm the chosen **UX Archetype** and **Alberta Theme Pack** (`alberta-direct` *(Default)*, `alberta-civic`, `alberta-editorial`, `alberta-operations`, or `alberta-human-services`):

| Theme Pack File | Best Domain Fit | Aesthetic & Token Highlights |
| :--- | :--- | :--- |
| `alberta-direct.css` *(Flagship Default)* | Multi-agency citizen services, proactive life-event orchestration, conflict resolution | Official GoA brand (`#0081a2` teal, `#00aad2` / `#5f6a72` wordmark, `#feba35` focus gold) + Alberta Direct workspace tokens (`#005072` Navy, `#006dcc` Sky Blue, `#006f4c` / `#d8f7e6` Emerald, `#f9ce2d` / `#fff6e5` Amber, `#004a8f` / `#ebf8ff` Indigo AI, `#e0f1ff` Sky tint) + scoped `.goa-*` components (`goa-callout`, `goa-button`, `goa-table`, `ab-skiplinks`, `ab-footer`) |
| `alberta-civic.css` | General Alberta digital services, licensing, permits, standard civic portals | Crisp `#ffffff` / `#f1f1f1` GoA surfaces, `#0070c4` interactive blue, `#0081a2` brand teal |
| `alberta-editorial.css` | Bylaw lookup, legislative analysis, policy/RFP/contract auditing | Warm alabaster `#fafaf7` paper surfaces, deep GoA teal `#005b73`, editorial display serif |
| `alberta-operations.css` | Emergency dispatch, transit/infrastructure ops, budget & data command boards | High-density `#f7f9fb` / `#0b0f14` hairlines, GoA `#0070c4` accents, 5-color WCAG data-viz tokens |
| `alberta-human-services.css` | Citizen benefits intake, social services, health & eligibility navigators | Warm stone `#faf8f4` WCAG AAA readability canvas, GoA `#0070c4` CTA + `#006b3c` progress cues |

Copy the bundled `themes/` directory (`alberta-direct.css`, `goa-components-scoped.css`, and variant packs) AND official `goa-brand/` SVGs into `frontend/` (already pre-seeded automatically by `vibe_sprint_workflow.py`):

```bash
cp -R "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/skills/vibe-ui-goa/assets/themes" frontend/src/styles/themes
```

```bash
cp -R "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/skills/vibe-ui-goa/assets/goa-brand" frontend/public/goa-brand
```

> **Official Alberta Brand Identity & Prototype Transparency:** Render **both** bundled official Government of Alberta SVG assets in the unified top bar - `alberta-shield.svg` (Alberta Provincial Shield) alongside `alberta-wordmark.svg` (or `alberta-wordmark-dark.svg` in Dark mode, extracted from the official Alberta.ca Application Wrapper) + the plain-language service title, and render the official Alberta wordmark inside `.ab-footer` below the workspace fold. Pair official GoA branding with a slim `Alpha` prototype strip clarifying fictional personas and public data.

## Step 2: Tailwind CSS v4 Import Order & Zero-CDN Stack Setup

- **Vite + React 19 Track (`polyglot_adk_mcp`, default):**
  - Put `@import "tailwindcss";` FIRST in `frontend/src/index.css` followed immediately by `@import "./styles/themes/alberta-direct.css";` so Tailwind CSS v4 `@theme inline` utility tokens (`bg-alberta-navy`, `bg-emerald-tint`, `bg-amber-tint`, `border-warm-amber`, `bg-sky-tint`, `bg-indigo-ai-tint`, `bg-light-surface`, `bg-light-background`, `p-gutter-lg`, `h-topbar-h`, `text-headline-md`, `text-body-md`, `text-mono-sm`) AND scoped official `.goa-*` components (`.goa-callout`, `.goa-button`, `.goa-notifications`, `.goa-table`, `.goa-disclaimer`, `.ab-skiplinks`, `.ab-footer`, `[dir="rtl"]`, `@media print`) compile cleanly together and switch automatically in `[data-theme="dark"]`.
  - Do NOT load external Google Fonts, Adobe Typekit, Material Symbols, or Tailwind CDN scripts; use the zero-CDN system/`@fontsource` typography stack in `alberta-direct.css` and `lucide-react` icons exclusively.
- **Next.js App Router Track (`nextjs_genai`):**
  - Configure `postcss.config.mjs` with `{ plugins: { "@tailwindcss/postcss": {} } }` and import `@import "tailwindcss";` + `@import "../styles/themes/alberta-direct.css";` in `src/app/globals.css`.
- Keep `html { font-size: 16px }` with `body { font-size: 15px }` and strictly disallow sub-`12px` classes (`text-[11px]`, `text-[10px]`; minimum is `text-xs` / `text-label-sm` at `12px`).

### Mandatory Inline SVG Favicon & Env-Aware Vite Proxy

Include an inline Alberta Provincial Shield data-URI SVG favicon in `frontend/index.html` so `/favicon.ico` never 404s:

```html
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 42'%3E%3Cpath d='M2 2H34V22C34 31.5 26 37.5 18 40C10 37.5 2 31.5 2 22V2Z' fill='%23ffffff' stroke='%23005072' stroke-width='2'/%3E%3Crect x='15.5' y='3' width='5' height='10' fill='%23ec040b'/%3E%3Crect x='3' y='6.5' width='30' height='3.5' fill='%23ec040b'/%3E%3Cpath d='M3 13H33V21H3V13Z' fill='%23006dcc'/%3E%3Cpath d='M3 21H33V26H3V21Z' fill='%23006f4c'/%3E%3Cpath d='M3 26H33V29C33 33 26 37 18 39C10 37 3 33 3 29V26Z' fill='%23f9ce2d'/%3E%3C/svg%3E" />
```

Always read `process.env.BACKEND_URL` / `process.env.BACKEND_PORT` on **both** `server.proxy` and `preview.proxy` in `frontend/vite.config.ts`:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const backendTarget =
  process.env.BACKEND_URL ||
  `http://127.0.0.1:${process.env.BACKEND_PORT || "8000"}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": { target: backendTarget, changeOrigin: true } } },
  preview: { proxy: { "/api": { target: backendTarget, changeOrigin: true } } },
});
```

## Step 3: Flagship Archetype (`alberta_direct_workspace`) & Progressive Disclosure

Never build a blank generic chatbot box with a permanent `380px` developer JSON rail. Every domain label, persona, step, conflict, and receipt is driven dynamically from `docs/STATE_CONTRACT.json` / `GET /workflow-state` (zero hardcoded personas or ministries in the plugin):

1. **Unified Official GoA Top Bar (`<= 64px` desktop, `0px` mobile overflow at `390x844`)**:
   - Accessible `.ab-skiplinks` ("Skip to content") + slim `.goa-service-strip` (`Alpha` badge + fictional-persona & public-data disclaimer).
   - Left: **Official Alberta Provincial Shield (`/goa-brand/alberta-shield.svg`) + Official Alberta Script Wordmark (`/goa-brand/alberta-wordmark.svg` or dark variant)** + service title + 3-view primary navigation (`Home` `nav-home`, `Active Case` `nav-active-case`, `My Data & Conflicts` `nav-conflicts` with live amber conflict count badge).
   - Right: Language pill (`EN | FR`, plus optional RTL-ready Alberta locales `pa-IN`, `zh-CN`, `es-MX`, `ar-JO`), `Voice Mode` switch, `Call 310-0000` human fallback (`tel:3100000`), explicit **`Demo | Live`** toggle (`mode-fixture-button`, `mode-live-button`), `Receipts` drawer toggle (`audit-drawer-toggle` / `receipts-drawer-toggle`), `Reset Demo` (`demo-reset-btn`, hotkey `Alt+R`), and Light/Dark toggle (`theme-toggle`).
2. **View 1 - Simple Launch & Proactive Inbox (`Home`, Default Initial Landing View)**:
   - Calm centered single-column workspace (`max-w-2xl mx-auto`), NOT a blank chat box.
   - **Verified Account Row**: Emerald "Alberta.ca Account Verified" pill + 1-click **`Acting for: Myself / Family Delegate`** switcher (`acting-for-toggle`) + optional Persona / Constraint pills.
   - **Plain-Language Greeting & Single Clear Next Action (Proactive Notification Card)**: Amber `border-l-4` `.vibe-card-consent` card immediately above the fold (`y < 520px` at `1280x720`) highlighting the detected proactive event with a primary **`Review & Start`** CTA (`data-testid="proactive-launch-cta"` / `proactive-trigger-btn`).
   - **Clean Multimodal Input Bar + 2 Quick Starters**: Document attach (`<input type="file">`), text input, voice mic button, `Ask` button, and 2 realistic starter chips (`preset-1`, `preset-2`).
   - **Action -> 40/60 Split Expansion**: Clicking **`Review & Start`**, submitting an action request, or clicking `Active Case` smoothly transitions the workspace into the **`40% / 60%` Split Execution Board** (`lg:grid-cols-[2fr_3fr]`), with a `Collapse to Simple View` button to return cleanly.
3. **View 2 - Active Case (`40% / 60%` Split Execution Board)**:
   - **Left Panel (`40%` - Citizen Intake, Thinking & Multimodal Assistant)**:
     - Top Persona Strip (verified Case ID `tabular-nums`, "Identity & Proof Verified Once" emerald pill, Continuity Status sky pill).
     - Collapsible **AI Thinking Strip** (`indigo-ai-tint`, `thoughts[]`, collapsed by default).
     - Proactive Alert + Uploaded Document Proof Card + Plain-Language Assistant Bubble with inline clickable official source chips (`alberta.ca` / `canada.ca` / municipal).
     - Bottom Multimodal Bar: dashed upload dropzone sending real multipart `FormData` bytes, text input, circular `sky-blue` mic button with animated `.wave-bar-1..5` waveform (Web Speech API voice in/out), and audio readback toggle.
   - **Right Panel (`60%` - Live Execution Board, HITL Gate & Verifiable Receipts)**:
     - *Card A - Cross-Agency Action Plan & Progress*: Compact 4-step horizontal visual stepper + 2x2 connected agency workflow cards rendered dynamically from `steps[]` using the **4-state color system**:
       - **Automated / Completed** (`.vibe-step-auto`: `emerald-tint`, filled check icon)
       - **Awaiting Citizen Consent** (`.vibe-step-consent`: `amber-tint` + `border-warm-amber` + pulsing `.animate-consent-dot`)
       - **Honest Legal / In-Person Boundary** (`.vibe-step-boundary`: `sky-tint` + `2px dashed border-sky-blue` + `Gavel` icon)
       - Each card offers `Drill Down` (updates the inline Step Detail Strip with `Read Official Rule & Audit`) and direct external official policy link.
     - *Card B - Citizen Consent & Safety Gate (`.vibe-card-consent`)*: Amber `border-l-4` action card with masked PII pill, "Proof: Verified Once", "Scope: One-Time Filing", `Edit Details` / `Revoke`, and emerald **`Approve & Submit Now`** (`data-testid="consent-approve-btn"`, `>= 44px` tall, visible above `y = 700px` at `1280x720`).
     - *Card C - 3-Tab "Show Your Receipts" & Handoff Package*:
       1. `Official Receipts & Sources`: `.goa-table` (`tabular-nums` timestamp, agency, verification badge, receipt ID) + `Save Receipt` (one-tap offline persistence to `localStorage` + clean `@media print`).
       2. `In-Person / Registry Handoff Pass`: Scannable inline SVG QR code (`qr_express_pass`) + 3-item checklist separating **"Done automatically"** vs. **"Bring in person"**.
       3. `Connected Assistant (MCP)`: Plain-language authorization scope + revoke notice + collapsible `<details>` technical MCP proof.
4. **View 3 - Official Policy, Data Minimization & Audit Trail (Drill-Down Drawer / View)**:
   - Opened from `Read Official Rule & Audit` or top-bar `Receipts` (`audit-drawer-toggle` / `receipts-drawer-toggle`, `role="dialog"`, `data-testid="agent-activity-rail"`, preserving `data-testid="tool-trace-card"`):
     - **Tab 1 (`audit-tab-civic`)**: Statutory rule basis, explicit `.goa-callout` **"Why this step cannot be automated"** honest boundary, side-by-side **Data Minimization** (`Shared Upon Approval` vs. `Withheld by Default`), Official Source Links, and chronological receipt log (`tool-trace-card`).
     - **Tab 2 (`audit-tab-boundaries`)**: Side-by-side green (`REAL`) vs. amber (`MOCKED`) transparency `.goa-table`.
     - **Tab 3 (`audit-tab-technical`)**: Path to Real Blueprint (Shared Schema, Cross-Ministry Flow, Legal Authority/Consent, Alberta.ca Account SSO reuse, Open Agent API / MCP Manifest) + collapsible `<details>` SHA-256 / raw JSON trace.
5. **View 4 - My Data & Conflicts (`What we know about you`)**:
   - **Section 1 - Current Conflicts in Details**: Amber `border-l-4` conflict cards with side-by-side radio options comparing mismatched agency records and 1-click **`Confirm & Sync Selected`** (`POST /conflicts/resolve`) updating linked agency badges live.
   - **Section 2 - Verified Core Profile + Connected Services**: 5/7 split pairing a `<dl>` Verified Core Profile with a `.goa-table` **"Services Currently Using Your Data"**.
6. **Official GoA Footer (`.ab-footer` below `<main>`)**: `#f1f1f1` footer with `12px` `#0081a2` bottom teal bar, official Alberta wordmark SVG, and Alberta.ca links.

*Full copy-ready React 19 shell pattern (`AlbertaDirectShell`): read `references/alberta-direct-shell.md` in this skill folder.*

### Additional UX Archetypes (When Explicitly Selected)
- `proactive_life_event_hub`, `dual_agent_handshake`, `constraint_adaptive_concierge`, `triage_decision_desk`, `guided_intake_packet`, `document_policy_audit`, `operations_command_board`, `scenario_impact_simulator`.

## Step 4: Live-Sync, Projector & Anti-Slop Checklist (Enforced by `ui-auditor`)

- **3-Second Squint Test (`1280x720`)**: On Simple Launch (`Home`), the verified account pill, greeting, prominent amber **Proactive Next Step** card (`Review & Start`), and multimodal bar appear cleanly above `y = 700px`. After clicking action, the `40/60` Split Execution Board keeps workflow cards and the HITL **Approve & Submit Now** gate visible above `y = 700px`.
- **Responsive Topbar & Mobile (`390x844`)**: Use `flex-wrap lg:flex-nowrap h-auto lg:h-topbar-h py-2 lg:py-0 gap-2` on `<header>` and `max-w-full overflow-x-hidden` on the shell for `0px` horizontal overflow.
- **Explicit Demo Mode vs. Live Mode (Zero Silent Faking)**: Provide a clear **`Demo | Live`** toggle (`data-testid="mode-fixture-button"` and `data-testid="mode-live-button"`). **Demo Mode** runs 100% locally in the browser using rich example scenario data seeded from `docs/STATE_CONTRACT.json` with zero backend/agent dependency. **Live Mode** connects directly to FastAPI (`http://127.0.0.1:8000`) and ADK 2.x (`:8080`), showing live backend/agent status and explicit, actionable error banners if either service is unreachable or fails (never silently falling back to fake data while displaying Live). Show an inline **"Sync now"** button whenever a constraint mode pauses polling.
- **Real Multipart Uploads & Offline Persistence**: Send real `File` bytes via multipart `FormData` on document upload and persist receipts/QR passes to `localStorage` on save/approve.
- **Official GoA Craft, Zero AI Slop**: Render both official Alberta SVG brand marks (`alberta-shield.svg` + `alberta-wordmark.svg`), `lucide-react` icons only (zero raw Unicode emojis in chrome), zero purple gradients, zero nested Cardocalypse bordered boxes, GoA sentence-case headings, `tabular-nums`, `>= 12px` text floor, and zero internal rubric labels (`L3 -> L4 -> L5`, `Ambition Ladder`).
