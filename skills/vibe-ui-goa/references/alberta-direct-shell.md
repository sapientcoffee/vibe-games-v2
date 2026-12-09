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
