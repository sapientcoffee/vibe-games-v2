---
name: vibe-ui-m3
description: >-
  Builds outcome-first, zero-slop React 19 and TypeScript web applications
  styled with Government of Alberta (GoA) aligned Civic Theme Packs, Tailwind
  CSS v4, lucide-react icons, offline @fontsource typography, collapsible
  Audit Inspector drawers, HITL approval bars, and deterministic E2E hooks.
---

# Vibe UI Craft (Alberta Civic Theme Packs & Outcome-First Architecture)

Use this skill when building or polishing the React 19 + TypeScript frontend of a Vibe Games web application. Every UI must honor the competition standard: **"Don't build a chatbot. Build what comes next."**

Deliver an interface that feels like a real, trustworthy Alberta public-sector or enterprise product within 3 seconds at `1280x720`, with zero AI-slop clichés, crisp typography, light/dark parity, plain-language auditability, and rock-solid E2E testability.

## Step 1: Select and Copy Your Alberta Civic Theme Pack

Read `docs/03B_DESIGN.md` first to confirm the chosen **Outcome-First UX Archetype** and **Alberta Civic Theme Pack** (`alberta-civic`, `alberta-editorial`, `alberta-operations`, or `alberta-human-services`). All four packs are calibrated to the official MIT-licensed Government of Alberta Design System (`design.alberta.ca`: `#0070c4` interactive blue, `#004f84` hover, `#0081a2` brand teal, `#333333` ink, `#ffffff`/`#f1f1f1` surfaces, WCAG 2.2 status accents, strict sentence case, and Light + Dark modes):

| Theme Pack File | Best Domain Fit | Aesthetic & Typography Feel |
| :--- | :--- | :--- |
| `alberta-civic.css` *(Default)* | General Alberta digital services, licensing, permits, citizen portals | Crisp `#ffffff` / `#f1f1f1` GoA surfaces, `#0070c4` interactive blue, `#0081a2` brand teal, `Public Sans` + `IBM Plex Sans` + `JetBrains Mono` |
| `alberta-editorial.css` | Bylaw lookup, legislative analysis, policy/RFP/contract auditing | Warm alabaster `#fafaf7` paper surfaces, deep GoA teal `#005b73`, `Newsreader` editorial display serif + `IBM Plex Sans` + `JetBrains Mono` |
| `alberta-operations.css` | Emergency dispatch, transit/infrastructure ops, budget & data command boards | High-density `#f7f9fb` / `#0b0f14` Linear-grade hairlines, GoA `#0070c4` accents, 5-color WCAG data-viz tokens, `tabular-nums` |
| `alberta-human-services.css` | Citizen benefits intake, social services, health & eligibility navigators | Warm stone `#faf8f4` WCAG AAA readability canvas, GoA `#0070c4` CTA + `#006b3c` progress cues, generous calm forms |

Copy the entire bundled `themes/` directory (and optional `m3-tokens.css` fallback) into `frontend/src/styles/themes/` so variant `@import "./alberta-civic.css"` always resolves cleanly:

```bash
cp -R "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/skills/vibe-ui-m3/assets/themes" frontend/src/styles/themes
```

> **Alberta Visual Identity Compliance:** The Government of Alberta Design System code and CSS tokens (`@abgov/design-tokens`, `@abgov/web-components`) are MIT-licensed and free to use. Official Government of Alberta crests, shields, and government wordmarks are restricted. Use a clean prototype service header (`ALPHA` badge + plain-language service title, such as `Alberta Digital Service Prototype`) rather than official government crests.

## Step 2: Stack Setup (Pre-Installed Next.js Stage Stack OR Pre-Warmed Vite Stack)

- **Next.js App Router Stage Track (`nextjs_genai`, `stage65` default):**
  - Use the pre-warmed / pre-installed clean-laptop stack directly with zero extra installs: `next`, `react`, `react-dom`, `typescript`, `tailwindcss`, `@tailwindcss/postcss`, `lucide-react`, `framer-motion`, `clsx`, `tailwind-merge`, `@google/genai`, and `zod`.
  - Always configure `postcss.config.mjs` with `{ plugins: { "@tailwindcss/postcss": {} } }` so Tailwind CSS v4 utilities (`grid-cols-*`, `flex`, spacing) compile into `.next/static/css/*.css`.
  - Copy `skills/vibe-ui-m3/assets/themes/` into `src/styles/themes/` and import `@import "tailwindcss";` + `@import "../styles/themes/alberta-civic.css";` in `src/app/globals.css`. Keep `html { font-size: 16px }` with `body { font-size: 15px }` (so Tailwind `rem` scales never shrink) and strictly disallow sub-`12px` badge classes (`text-[11px]`, `text-[10px]`; use `text-xs` minimum). **Do NOT import `@fontsource-variable/*`** unless explicitly installed; the bundled theme CSS already defines crisp zero-CDN system typography fallbacks!
  - Use `framer-motion` purposefully for live stage showmanship: smooth cross-ministry wall dissolution, animated Level 4 proactive notification cards, Level 5 citizen-agent <-> government-agent protocol handshakes, and stamped receipt confirmations (respecting `prefers-reduced-motion`, zero cheesy bounce slop).
  - Use `clsx` + `tailwind-merge` via a lean `src/lib/cn.ts` helper for clean state classes.
- **Vite React Track (`adk_agent` / `gemini_direct` / `fullstack_web` in `2h` mode):**
  - `bootstrap.sh` pre-warms npm's cache; install via `npm --prefix frontend install --prefer-offline` (`tailwindcss`, `@tailwindcss/vite`, `lucide-react`, `@fontsource-variable/*`, optional `recharts`, optional `@abgov/design-tokens`). Never load `ionicons` from external jsDelivr CDN.

Import fonts and your selected Alberta theme pack first in `frontend/src/main.tsx`:

```tsx
import "@fontsource-variable/public-sans";
import "@fontsource-variable/ibm-plex-sans";
import "@fontsource-variable/jetbrains-mono";
// For alberta-editorial, also import: import "@fontsource-variable/newsreader";
import "./styles/themes/alberta-civic.css";
import "./index.css";
```

### Mandatory Inline SVG Favicon & Env-Aware Vite Proxy

Always include an inline data-URI SVG favicon (using Alberta brand teal `#0081a2` and interactive blue `#0070c4`) in `frontend/index.html` so headless Chromium never logs a `/favicon.ico` 404 console error:

```html
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230070c4'/%3E%3Cpath d='M8 22L16 9l8 13H8z' fill='%23ffffff'/%3E%3C/svg%3E" />
```

Always read `process.env.BACKEND_URL` / `process.env.BACKEND_PORT` on **both** `server.proxy` and `preview.proxy` in `frontend/vite.config.ts` so `live_preview.py` (`vite preview` snapshot serving) and `run_local_tests.py` (isolated port `18000`/`15173` fallback) work without hotfixes:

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

## Step 3: Build Around Outcome-First & "Remove the Walls" UX Archetypes (Never a Chatbot)

Never default to a blank text box on the left and a permanent `380px` JSON developer trace rail on the right, and never settle for a prettier government menu portal ("a better door") when you can **remove the walls** and visibly climb the **5-Level Ambition Ladder (L1 -> L5)**:

### Agentic Government Level 3-5 Archetypes (Preferred for `stage65`)
1. **Proactive Life-Event Hub (`proactive_life_event_hub`, Level 3-4: "Tell Us Once" / Government Comes to You First)**: Starts from the citizen's life event (not a government homepage). One verified identity trigger cascades in parallel across multiple ministries and jurisdictional seams (`framer-motion` live wall-dissolution pipeline), requests one plain-language HITL consent approval, completes all downstream transactions, stamps verifiable confirmation receipts, and highlights **"Honest Boundaries"** (what provincial government can do vs. federal/municipal/private actors).
2. **Dual-Agent Protocol Handshake (`dual_agent_handshake`, Level 5: "Your Agent Talks to Theirs")**: Split-stage live choreography built for projector demos. Left pane: **Citizen's Personal Agent** (visible consent scope, authority/dollar limits, 1-click Approve or Revoke); Center bridge: **Animated Agent Protocol Exchange** (`framer-motion` packets showing verified identity token, shared Zod schema payload, and statutory authority check); Right pane: **Government Ministry Agents** completing transactions and returning cryptographically verifiable receipts.
3. **Constraint-Adaptive Concierge (`constraint_adaptive_concierge`, Real-Constraint Empathy Mode)**: Built around real human constraints with instant stage-demoable mode switches in the sub-bar:
   - *Low-Battery / Weak-Signal Mode* (minimal payload, ultra-high-contrast streamlined flow with live `< 3:00` timer)
   - *Voice / Phone Empathy Path* (calm, patient large-typography voice workflow via Gemini Live or Web Speech with zero dense form walls)
   - *In-Language Grounded Split View* (citizen's preferred language paired side-by-side with clickable official public citations)

### Structured Enterprise / Civic Workbench Archetypes (`2h` & Utility Builds)
4. **Triage & Decision Desk (`triage_decision_desk`)**: Compact left case queue (`260px-280px`, `1px` right hairline) + primary **Decision Packet Canvas** (`1fr`) showing verdict banner, structured eligibility checks, inline clickable citations, and sticky HITL action bar.
5. **Guided Intake -> Live Packet Builder (`guided_intake_packet`)**: Left plain-language structured steps (`44%`) + right **Live-Assembling Official Readiness Packet** (`56%`) with completeness gauge and 1-click preview-and-submit.
6. **Document / Policy Audit Studio (`document_policy_audit`)**: Left annotated source document with interactive highlight spans + right **Structured Risk & Clause Scorecard**.
7. **Operations & Spatial Command Board (`operations_command_board`)**: Compact top KPI strip (`tabular-nums`) + interactive timeline/map/board canvas + slide-over dispatch action sheet.
8. **Scenario & Impact Simulator (`scenario_impact_simulator`)**: Direct-manipulation sliders/toggles/constraint pills + side-by-side comparison charts and trade-off ledger.

### Critical 3-Second Above-the-Fold & Live Projector Rules (`1280x720`)
- Land immediately on **Scenario / Persona #1 pre-loaded** with real domain data visible above `y = 720px`.
- Provide a **1-click Persona / Scenario Switcher** right in the workspace sub-bar and an unobtrusive **`Reset Demo` button (`data-testid="demo-reset-btn"`, shortcut `Alt+R`)** so stage presenters can reset cleanly in one second. Do **not** render internal competition rubric labels like `L3 -> L4 -> L5`, `Level 3/4/5`, or `Ambition Ladder` pills/badges in the citizen-facing UI; use authentic, plain-language service copy and let the live workflows speak for themselves.
- **Live Projector Legibility (`stage65`)**: Keep base body text `>= 15px` (never microscopic `11-12px` copy in main workflows), KPI numbers `28-36px` (`tabular-nums`), primary action buttons `>= 44px` tall in high-contrast `#0070c4`, and keep any optional follow-up prompt secondary below the structured artifact.

## Step 4: Core High-Craft React 19 Component Patterns

### 1. `CivicWorkspaceShell` (Full-Width Outcome Canvas + Collapsible Audit Drawer Trigger)

Reclaims 100% of the viewport for the domain outcome. Keeps header height `<= 58px` on a single row at `1280px` with zero wrapping, using crisp `lucide-react` icons instead of emojis.

```tsx
import { type ReactNode, useEffect, useState } from "react";
import { Activity, Moon, ShieldCheck, Sun } from "lucide-react";

type Theme = "light" | "dark";

interface CivicWorkspaceShellProps {
  serviceTitle: string;
  serviceTagline?: string;
  appMode?: "live" | "fixture";
  onToggleAppMode?: (mode: "live" | "fixture") => void;
  auditCount?: number;
  auditOpen?: boolean;
  onToggleAudit?: () => void;
  showAiControls?: boolean;
  scenarioBar?: ReactNode;
  children: ReactNode;
  auditDrawer?: ReactNode;
}

export function CivicWorkspaceShell({
  serviceTitle,
  serviceTagline = "Alberta digital service prototype",
  appMode = "fixture",
  onToggleAppMode,
  auditCount = 0,
  auditOpen = false,
  onToggleAudit,
  showAiControls = true,
  scenarioBar,
  children,
  auditDrawer,
}: CivicWorkspaceShellProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("vibe-theme");
    if (saved === "light" || saved === "dark") return saved;
    return "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("vibe-theme", theme);
  }, [theme]);

  return (
    <div
      data-testid="app-shell"
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "var(--vibe-surface-canvas)", color: "var(--vibe-ink-primary)" }}
    >
      <div className="goa-service-strip">
        <div className="flex items-center gap-2">
          <span className="goa-alpha-tag">Alpha</span>
          <span>{serviceTagline}</span>
        </div>
        <span className="hidden sm:inline">WCAG 2.2 civic interface standard</span>
      </div>

      <header className="civic-topbar">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded flex items-center justify-center shrink-0"
            style={{ backgroundColor: "var(--vibe-accent-primary)", color: "var(--vibe-accent-on-primary)" }}
          >
            <ShieldCheck size={16} strokeWidth={2} />
          </span>
          <h1
            data-testid="app-title"
            className="text-base font-semibold tracking-tight truncate m-0"
            style={{ fontFamily: "var(--vibe-font-display)" }}
          >
            {serviceTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showAiControls && onToggleAppMode && (
            <div
              role="group"
              aria-label="Execution mode"
              data-testid="app-mode-toggle"
              className="inline-flex rounded p-0.5"
              style={{
                backgroundColor: "var(--vibe-surface-muted)",
                border: "1px solid var(--vibe-border-hairline)",
              }}
            >
              {(["live", "fixture"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`mode-${m}-button`}
                  aria-pressed={appMode === m}
                  onClick={() => onToggleAppMode(m)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-sm cursor-pointer border-0"
                  style={{
                    backgroundColor: appMode === m ? "var(--vibe-surface-elevated)" : "transparent",
                    color: appMode === m ? "var(--vibe-accent-primary)" : "var(--vibe-ink-secondary)",
                  }}
                >
                  {m === "live" ? "Live" : "Fixture"}
                </button>
              ))}
            </div>
          )}

          {showAiControls && onToggleAudit && (
            <button
              type="button"
              className="civic-btn civic-btn--ghost"
              data-testid="audit-drawer-toggle"
              aria-expanded={auditOpen}
              aria-label="Toggle audit trail and tool trace inspector"
              onClick={onToggleAudit}
            >
              <Activity size={15} />
              <span>Audit trail</span>
              <span className="civic-pill tabular-nums" data-testid="audit-count-badge">
                {auditCount}
              </span>
            </button>
          )}

          <button
            type="button"
            className="civic-btn civic-btn--ghost px-2.5"
            data-testid="theme-toggle"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </header>

      {scenarioBar && (
        <div
          className="px-5 py-2 flex items-center justify-between gap-3 flex-wrap"
          style={{
            backgroundColor: "var(--vibe-surface-subtle)",
            borderBottom: "1px solid var(--vibe-border-hairline)",
          }}
        >
          {scenarioBar}
        </div>
      )}

      <main aria-label="Primary workspace" data-testid="workspace-main" className="flex-1 min-w-0">
        {children}
      </main>

      {auditDrawer}
    </div>
  );
}
```

### 2. `PipelineStatusStrip` (Plain-Language Live Streaming Progress)

Never freeze the screen during Gemini execution. Render a slim, accessible `role="status"` verification strip (`data-testid="pipeline-status-strip"`, `data-status="idle|streaming|complete|error"`) above the active artifact showing each step (`pending | running | done | error`), `lucide-react` status icon (`Loader2`, `CheckCircle2`, `AlertCircle`), optional `tabular-nums` `latencyMs`, and a clickable `Inspect sources` link opening the Receipts/Audit drawer.

### 3. `ReceiptsAndAuditDrawer` (3-Tab Show Your Receipts, Real vs. Mocked & Path to Real)

Replaces the permanent `380px` developer JSON rail. Opens smoothly over the right edge (`role="dialog"`, `data-testid="agent-activity-rail"`, closed by default, toggled via `data-testid="audit-drawer-toggle"` / `data-testid="receipts-drawer-toggle"`, close button `data-testid="audit-drawer-close"`), engineered for Minute 4:30-5:30 ("Show your receipts") of a live stage demo while preserving `data-testid="tool-trace-card"` (`data-tool-name`, `data-tool-status`) for E2E checks:
- **Tab 1: Official Receipts & Sources (`data-testid="audit-tab-civic"`)** - Verifiable confirmation IDs, citizen consent grant & scope, clickable public-data citations, plain-language tool trace cards (`tool-trace-card`), and an explicit **"What This Cannot Do Yet (Honest Boundaries)"** callout.
- **Tab 2: Real vs. Mocked Ledger (`data-testid="audit-tab-boundaries"`)** - Crisp side-by-side green (`REAL`: live Gemini reasoning, Zod schema enforcement, agent orchestration, public rules) vs. amber (`MOCKED`: SSO identity token, simulated ministry write APIs) transparency table.
- **Tab 3: Path to Real Blueprint (`data-testid="audit-tab-technical"`)** - Renders the 4 hard architectural requirements for production government adoption: **(1) Shared Zod Data Schema**, **(2) Cross-Ministry / Jurisdictional Event Flow**, **(3) Legal Authority & Consent Audit**, and **(4) Open Agent API / MCP Manifest**, plus expandable raw JSON tool traces (`{ tool, args, result }` in `var(--vibe-font-mono)`).

```tsx
export interface ToolTrace {
  id: string;
  toolName: string;
  humanLabel: string;
  status: "running" | "ok" | "error";
  latencyMs?: number;
  summary?: string;
  args: Record<string, unknown>;
  result?: unknown;
}
```

## Step 5: Anti-Slop Craft Checklist (Enforced by `ui-auditor`)

Before finishing any frontend slice or handing off to `/vibe-e2e`, verify EVERY rule:

- **3-Second Squint Test (`1280x720`)**: The user outcome, active case status, and primary action button are immediately visible above the fold with zero blank prompt boxes or marketing filler.
- **Zero Chatbot Default**: Unless the mystery prompt explicitly requires conversational dialogue, present a structured domain workbench (queue, live packet, annotated document, command board, or impact simulator).
- **Zero Emoji Chrome**: Use `lucide-react` icons (`14-20px`, `strokeWidth={1.75}` or `2`) in headers, tabs, buttons, and status rows. Never place raw emojis inside navigation chrome or headings.
- **Anti-Cardocalypse**: Do not nest bordered cards inside bordered cards. Use `1px` hairline dividers (`border-t`, `border-b`, `divide-y`), subtle surface background bands (`--vibe-surface-subtle`), and typographic hierarchy instead of repetitive rounded boxes with drop shadows.
- **Strict Sentence Case & Plain Language**: Follow Alberta GoA content design: sentence case on all headings, labels, and buttons (`Submit review packet`, not `SUBMIT REVIEW PACKET` or `Next-Gen AI Suite`).
- **Tabular Numerals & Structured Outputs**: Apply `tabular-nums` on every KPI, dollar figure, percentage, latency, and table column. Never render backend AI payloads as raw unformatted `white-space: pre-wrap` markdown dumps.
- **Inline Provenance & HITL Safety**: Place clickable source/bylaw citations inline right beside the claim they justify, and place state-mutating actions behind a crisp preview-and-confirm modal with an explicit impact summary and locked audit receipt.
- **Deterministic Testability**: Preserve semantic landmarks (`<header>`, `<main>`, `<aside>`, `role="status"`, `role="dialog"`), `aria-label` on icon buttons, `data-status="idle|streaming|complete|error"`, and all `data-testid` attributes locked in `docs/03_SPEC.md`.
