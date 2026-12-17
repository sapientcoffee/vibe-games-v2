# Alberta Direct React 19 Shell Reference (`AlbertaDirectShell`)

Use this reference pattern when building the Slice 3 Citizen Web Portal (`frontend/`) with `alberta-direct.css`, `goa-components-scoped.css`, and the bundled official SVG brand marks in `frontend/public/goa-brand/`.

```tsx
import { type ReactNode, useEffect, useState } from "react";
import { Activity, Mic, Moon, PhoneCall, RotateCcw, Sun } from "lucide-react";

type Theme = "light" | "dark";
type ActiveTab = "home" | "cases" | "conflicts";

interface AlbertaDirectShellProps {
  serviceTitle: string;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  activeCaseCount?: number;
  conflictCount?: number;
  lang?: "en" | "fr";
  onToggleLang?: (lang: "en" | "fr") => void;
  voiceActive?: boolean;
  onToggleVoice?: () => void;
  appMode?: "live" | "fixture";
  onToggleAppMode?: (mode: "live" | "fixture") => void;
  auditCount?: number;
  auditOpen?: boolean;
  onToggleAudit?: () => void;
  onResetDemo?: () => void;
  children: ReactNode;
  auditDrawer?: ReactNode;
}

export function AlbertaDirectShell({
  serviceTitle,
  activeTab,
  onSelectTab,
  activeCaseCount = 0,
  conflictCount = 0,
  lang = "en",
  onToggleLang,
  voiceActive = false,
  onToggleVoice,
  appMode = "live",
  onToggleAppMode,
  auditCount = 0,
  auditOpen = false,
  onToggleAudit,
  onResetDemo,
  children,
  auditDrawer,
}: AlbertaDirectShellProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("vibe-theme");
    return saved === "dark" ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("vibe-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "r" && onResetDemo) {
        e.preventDefault();
        onResetDemo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onResetDemo]);

  return (
    <div
      data-testid="app-shell"
      className="min-h-screen flex flex-col max-w-full overflow-x-hidden bg-light-background text-light-on-surface"
    >
      <div className="ab-skiplinks">
        <a href="#main-workspace">Skip to content</a>
      </div>

      <div className="goa-service-strip">
        <div className="flex items-center gap-2">
          <span className="goa-alpha-tag">Alpha</span>
          <span>Alberta digital service prototype (fictional people and public data)</span>
        </div>
        <span className="hidden sm:inline">Government of Alberta digital accessibility standard</span>
      </div>

      <header className="sticky top-0 z-30 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 h-auto lg:h-topbar-h px-4 lg:px-6 py-2 lg:py-0 bg-light-surface border-b border-border-subtle">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab("home")}
            className="flex items-center gap-2 shrink-0 bg-transparent border-0 p-0 cursor-pointer"
          >
            <img src="/goa-brand/alberta-shield.svg" alt="Alberta Provincial Shield" className="w-6 h-7 shrink-0" />
            <img
              src={theme === "dark" ? "/goa-brand/alberta-wordmark-dark.svg" : "/goa-brand/alberta-wordmark.svg"}
              alt="Government of Alberta"
              className="h-6 w-auto shrink-0 hidden sm:block"
            />
            <span className="h-5 w-px bg-border-subtle hidden sm:block" aria-hidden="true" />
            <span data-testid="app-title" className="font-headline text-headline-md font-bold text-alberta-navy tracking-tight whitespace-nowrap">
              {serviceTitle}
            </span>
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-1">
            <button
              type="button"
              data-testid="nav-home"
              aria-current={activeTab === "home" ? "page" : undefined}
              onClick={() => onSelectTab("home")}
              className={`px-3 py-1.5 rounded text-label-sm font-semibold cursor-pointer ${
                activeTab === "home" ? "bg-sky-tint text-on-sky-tint" : "text-light-on-surface-variant hover:bg-light-surface-dim"
              }`}
            >
              Home
            </button>
            <button
              type="button"
              data-testid="nav-active-cases"
              aria-current={activeTab === "cases" ? "page" : undefined}
              onClick={() => onSelectTab("cases")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-label-sm font-semibold cursor-pointer ${
                activeTab === "cases" ? "bg-sky-tint text-on-sky-tint" : "text-light-on-surface-variant hover:bg-light-surface-dim"
              }`}
            >
              <span>Active Cases</span>
              {activeCaseCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-light-surface-dim text-alberta-navy font-mono text-mono-sm leading-none tabular-nums">
                  {activeCaseCount}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="nav-conflicts"
              aria-current={activeTab === "conflicts" ? "page" : undefined}
              onClick={() => onSelectTab("conflicts")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-label-sm font-semibold cursor-pointer ${
                activeTab === "conflicts" ? "bg-sky-tint text-on-sky-tint" : "text-light-on-surface-variant hover:bg-light-surface-dim"
              }`}
            >
              <span>My Data &amp; Conflicts</span>
              {conflictCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-tint text-on-amber-tint font-mono text-mono-sm leading-none tabular-nums">
                  {conflictCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {onToggleLang && (
            <div role="group" aria-label="Language selector" className="inline-flex items-center bg-light-surface-container-low border border-border-subtle rounded-full p-0.5">
              {(["en", "fr"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onToggleLang(code)}
                  className={`px-2 py-0.5 rounded-full text-label-sm font-semibold cursor-pointer ${
                    lang === code ? "bg-alberta-navy text-on-alberta-navy" : "text-light-on-surface-variant"
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          )}

          {onToggleVoice && (
            <button
              type="button"
              role="switch"
              aria-checked={voiceActive}
              onClick={onToggleVoice}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-label-sm font-semibold cursor-pointer ${
                voiceActive ? "bg-sky-tint border-sky-blue text-on-sky-tint" : "bg-light-surface border-border-subtle text-alberta-navy"
              }`}
            >
              <Mic size={14} />
              <span className="hidden xl:inline">Voice</span>
            </button>
          )}

          <a
            href="tel:3100000"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface border border-border-subtle text-alberta-navy text-label-sm font-semibold no-underline"
          >
            <PhoneCall size={14} className="text-sky-blue" />
            <span className="hidden xl:inline">310-0000</span>
          </a>

          {onToggleAppMode && (
            <div role="group" aria-label="Execution mode" data-testid="app-mode-toggle" className="inline-flex rounded p-0.5 bg-light-surface-dim border border-border-subtle">
              {(["fixture", "live"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`mode-${m}-button`}
                  aria-pressed={appMode === m}
                  onClick={() => onToggleAppMode(m)}
                  className={`px-2 py-0.5 text-label-sm font-semibold rounded-sm cursor-pointer ${
                    appMode === m ? "bg-light-surface text-sky-blue" : "text-light-on-surface-variant"
                  }`}
                >
                  {m === "live" ? "Live" : "Demo"}
                </button>
              ))}
            </div>
          )}

          {onToggleAudit && (
            <button
              type="button"
              data-testid="audit-drawer-toggle"
              aria-expanded={auditOpen}
              onClick={onToggleAudit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-border-subtle bg-light-surface text-alberta-navy text-label-sm font-semibold cursor-pointer"
            >
              <Activity size={14} />
              <span className="hidden sm:inline">Receipts</span>
              <span className="px-1.5 rounded-full bg-sky-tint text-on-sky-tint tabular-nums" data-testid="audit-count-badge">
                {auditCount}
              </span>
            </button>
          )}

          {onResetDemo && (
            <button
              type="button"
              data-testid="demo-reset-btn"
              title="Reset demo (Alt+R)"
              aria-label="Reset demo"
              onClick={onResetDemo}
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-border-subtle bg-light-surface text-alberta-navy cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
          )}

          <button
            type="button"
            data-testid="theme-toggle"
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
            className="inline-flex items-center justify-center w-8 h-8 rounded border border-border-subtle bg-light-surface text-alberta-navy cursor-pointer"
          >
            {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </header>

      <main id="main-workspace" aria-label="Primary workspace" data-testid="workspace-main" className="flex-1 min-w-0">
        {children}
      </main>

      <footer className="ab-footer px-6 py-4 text-body-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <a href="https://www.alberta.ca/contact" target="_blank" rel="noopener noreferrer">Contact Alberta (310-0000)</a>
            <a href="https://www.alberta.ca/open-government-program" target="_blank" rel="noopener noreferrer">Open Government</a>
            <a href="https://www.alberta.ca/accessibility" target="_blank" rel="noopener noreferrer">Accessibility</a>
            <a href="https://www.alberta.ca/privacystatement" target="_blank" rel="noopener noreferrer">Privacy</a>
          </div>
          <img
            src={theme === "dark" ? "/goa-brand/alberta-wordmark-dark.svg" : "/goa-brand/alberta-wordmark.svg"}
            alt="Government of Alberta"
            className="h-6 w-auto"
          />
        </div>
      </footer>

      {auditDrawer}
    </div>
  );
}
```

## Reference Component: Audit Drawer Sawtooth Value Stream Map (`ValueStreamSawtoothMap`)

Render this inside **Receipts & Audit Drawer -> Tab 3 (`Path to Real`)** with zero nested bordered cards (`nestedCardCount === 0`), zero external CDNs, `>= 12px` text floor, and Light/Dark GoA tokens:

```tsx
export interface StepVsm {
  step_class: "value_add" | "statutory_guardrail" | "eliminated_waste";
  as_is_touch_minutes: number;
  to_be_touch_minutes: number;
  as_is_wait_days: number;
  to_be_wait_days: number;
  paper_mail_wait_days?: number;
  fields_reused: number;
  handoff_agency: string;
  rework_trap_prevented?: string;
}

export interface ValueStreamSummary {
  as_is: { touch_minutes: number; wait_days: number; portal_handoffs: number; fields_retyped: number; flow_efficiency_pct: number };
  to_be: { touch_minutes: number; wait_days: number; portal_handoffs: number; fields_retyped: number; flow_efficiency_pct: number };
  savings: {
    touch_minutes_saved: number;
    wait_days_saved: number;
    fields_eliminated: number;
    handoffs_eliminated: number;
    statutory_guardrails_preserved: number;
    citizen_plain_summary: string;
  };
  bottleneck_boundary?: string;
  rework_traps_prevented?: string[];
}

export function ValueStreamSawtoothMap({
  valueStream,
  steps,
}: {
  valueStream: ValueStreamSummary;
  steps: Array<{ id: string; agency: string; action: string; paper_form?: { chosen_paper_mail?: boolean }; vsm?: StepVsm }>;
}) {
  const safeSteps = steps.filter((s) => s.vsm);
  const segW = 140;
  const svgW = Math.max(420, safeSteps.length * segW + 40);

  return (
    <section data-testid="vsm-sawtooth-map" aria-label="As-Is vs. To-Be Value Stream Map" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-2">
        <h3 className="font-headline text-body-md font-bold text-alberta-navy">
          Value stream map: As-Is vs. To-Be service flow
        </h3>
        <span className="text-label-sm font-mono tabular-nums text-light-on-surface-variant">
          Flow efficiency: {valueStream.as_is.flow_efficiency_pct}% -&gt; {valueStream.to_be.flow_efficiency_pct}%
        </span>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-body-sm">
        <div className="border-l-2 border-sky-blue pl-2.5">
          <dt className="text-label-sm text-light-on-surface-variant">Active touch time</dt>
          <dd className="font-mono font-bold tabular-nums text-alberta-navy">
            {valueStream.as_is.touch_minutes}m -&gt; {valueStream.to_be.touch_minutes}m
          </dd>
        </div>
        <div className="border-l-2 border-emerald-primary pl-2.5">
          <dt className="text-label-sm text-light-on-surface-variant">Calendar wait time</dt>
          <dd className="font-mono font-bold tabular-nums text-alberta-navy">
            {valueStream.as_is.wait_days}d -&gt; {valueStream.to_be.wait_days}d
          </dd>
        </div>
        <div className="border-l-2 border-warm-amber pl-2.5">
          <dt className="text-label-sm text-light-on-surface-variant">Fields retyped</dt>
          <dd className="font-mono font-bold tabular-nums text-alberta-navy">
            {valueStream.as_is.fields_retyped} -&gt; {valueStream.to_be.fields_retyped}
          </dd>
        </div>
        <div className="border-l-2 border-alberta-navy pl-2.5">
          <dt className="text-label-sm text-light-on-surface-variant">Guardrails preserved</dt>
          <dd className="font-mono font-bold tabular-nums text-alberta-navy">
            {valueStream.savings.statutory_guardrails_preserved}
          </dd>
        </div>
      </dl>

      {safeSteps.length > 0 && (
        <div className="overflow-x-auto border-y border-border-subtle py-3">
          <svg
            viewBox={`0 0 ${svgW} 110`}
            className="w-full min-w-[420px] h-28"
            role="img"
            aria-label="Sawtooth timeline comparing queue wait days against active touch minutes per step"
          >
            {safeSteps.map((step, idx) => {
              const vsm = step.vsm!;
              const x0 = 20 + idx * segW;
              const waitDays = step.paper_form?.chosen_paper_mail && vsm.paper_mail_wait_days ? vsm.paper_mail_wait_days : vsm.to_be_wait_days;
              const stroke =
                vsm.step_class === "statutory_guardrail" ? "#f9ce2d" : vsm.step_class === "eliminated_waste" ? "#64748b" : "#006f4c";
              return (
                <g key={step.id}>
                  {/* Upper plateau: Queue / Wait Time */}
                  <line x1={x0} y1={28} x2={x0 + 70} y2={28} stroke="#64748b" strokeWidth={2} strokeDasharray={waitDays === 0 ? "4 3" : undefined} />
                  <text x={x0 + 35} y={19} textAnchor="middle" fontSize={12} fill="currentColor">
                    Wait {vsm.as_is_wait_days}d -&gt; {waitDays}d
                  </text>
                  {/* Vertical transition into active touch trough */}
                  <line x1={x0 + 70} y1={28} x2={x0 + 70} y2={74} stroke={stroke} strokeWidth={2} />
                  {/* Lower trough: Active Touch Time */}
                  <line x1={x0 + 70} y1={74} x2={x0 + segW} y2={74} stroke={stroke} strokeWidth={3} />
                  <text x={x0 + 105} y={96} textAnchor="middle" fontSize={12} fill="currentColor">
                    {vsm.as_is_touch_minutes}m -&gt; {vsm.to_be_touch_minutes}m
                  </text>
                  {idx < safeSteps.length - 1 && (
                    <line x1={x0 + segW} y1={74} x2={x0 + segW} y2={28} stroke="#94a3b8" strokeWidth={1.5} />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <table className="goa-table w-full text-body-sm">
        <thead>
          <tr>
            <th scope="col">Step &amp; Agency</th>
            <th scope="col">Classification</th>
            <th scope="col">Touch Time</th>
            <th scope="col">Calendar Wait</th>
            <th scope="col">First-Time-Right Protection</th>
          </tr>
        </thead>
        <tbody>
          {safeSteps.map((step) => {
            const vsm = step.vsm!;
            const waitDays = step.paper_form?.chosen_paper_mail && vsm.paper_mail_wait_days ? vsm.paper_mail_wait_days : vsm.to_be_wait_days;
            const classLabel =
              vsm.step_class === "statutory_guardrail"
                ? "Required statutory guardrail"
                : vsm.step_class === "eliminated_waste"
                  ? "Eliminated administrative waste"
                  : "Value-adding outcome";
            return (
              <tr key={step.id}>
                <td>
                  <strong>{step.agency}</strong>
                  <div className="text-label-sm text-light-on-surface-variant">{step.action}</div>
                </td>
                <td>{classLabel}</td>
                <td className="font-mono tabular-nums">{vsm.as_is_touch_minutes}m -&gt; {vsm.to_be_touch_minutes}m</td>
                <td className="font-mono tabular-nums">{vsm.as_is_wait_days}d -&gt; {waitDays}d</td>
                <td>{vsm.rework_trap_prevented || "Pre-validated from verified profile"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
```
