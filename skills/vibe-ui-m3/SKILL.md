---
name: vibe-ui-m3
description: >-
  Builds accessible, testable React 19 and TypeScript web applications styled
  with Material 3 Expressive design tokens, light/dark theming, streaming
  conversation views, visible agent tool-call trace cards, and KPI readouts.
---

# Vibe UI M3 (Material 3 Expressive)

Use this skill when building or polishing the React 19 + TypeScript frontend of a Vibe Games web application so it ships with cohesive Material 3 Expressive surfaces, instant light/dark theming, visible agent activity traces, and rock-solid E2E testability.

## Step 1: Copy and Import the Design Tokens

Copy the bundled, zero-CDN stylesheet into your app's `src/styles/m3-tokens.css`. Resolve the asset path in priority order:

1. `${PLUGIN_ROOT}/skills/vibe-ui-m3/assets/m3-tokens.css`
2. `~/.gemini/config/plugins/vibe-games-v2/skills/vibe-ui-m3/assets/m3-tokens.css`
3. Relative to this skill directory: `assets/m3-tokens.css`

```bash
mkdir -p src/styles
cp "${PLUGIN_ROOT:-$HOME/.gemini/config/plugins/vibe-games-v2}/skills/vibe-ui-m3/assets/m3-tokens.css" src/styles/m3-tokens.css
```

Import it first in `src/main.tsx` before any component or page styles:

```tsx
import "./styles/m3-tokens.css";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

### Mandatory Inline SVG Favicon in `index.html`

Always include an inline data-URI SVG favicon in `frontend/index.html` so headless browsers never log a 404 console error for `/favicon.ico` during E2E runs:

```html
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%234f46e5'/%3E%3Ccircle cx='16' cy='16' r='7' fill='%2322d3ee'/%3E%3C/svg%3E" />
```

## Step 2: Component Architecture Patterns (React 19 + TypeScript)

Organize UI primitives under `src/components/` using M3 semantic tokens (`--md-sys-color-*`, `--md-sys-shape-*`, `--md-sys-space-*`) rather than raw hex values.

### 1. `AppShell` (Top App Bar, Mode Pill, Theme Toggle, Split Workspace)

Persists `[data-theme="light" | "dark"]` on `document.documentElement`, displays the active `APP_MODE` (`live` vs `fixture`), and pairs the primary workspace with a visible Agent Activity rail.

```tsx
import { type ReactNode, useEffect, useState } from "react";

type Theme = "light" | "dark";

interface AppShellProps {
  title: string;
  appMode: "live" | "fixture";
  main: ReactNode;
  activityRail: ReactNode;
}

export function AppShell({ title, appMode, main, activityRail }: AppShellProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("vibe-theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("vibe-theme", theme);
  }, [theme]);

  return (
    <div
      data-testid="app-shell"
      style={{
        minHeight: "100vh",
        display: "grid",
        gridTemplateRows: "auto 1fr",
        backgroundColor: "var(--md-sys-color-surface)",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--md-sys-space-4)",
          padding: "var(--md-sys-space-3) var(--md-sys-space-6)",
          backgroundColor: "var(--md-sys-color-surface-container-low)",
          borderBottom: "1px solid var(--md-sys-color-outline-variant)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--md-sys-space-3)" }}>
          <h1 className="m3-title" data-testid="app-title">{title}</h1>
          <span
            data-testid="app-mode-pill"
            className={`m3-badge ${appMode === "live" ? "m3-badge--success" : "m3-badge--warning"}`}
          >
            {appMode === "live" ? "LIVE" : "FIXTURE"}
          </span>
        </div>

        <button
          type="button"
          className="m3-button m3-button--tonal"
          data-testid="theme-toggle"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
        >
          {theme === "light" ? "Dark Mode" : "Light Mode"}
        </button>
      </header>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 380px)",
          gap: "var(--md-sys-space-5)",
          padding: "var(--md-sys-space-5) var(--md-sys-space-6)",
        }}
      >
        <main aria-label="Primary workspace" data-testid="workspace-main">
          {main}
        </main>
        <aside aria-label="Agent Activity and Tool Trace" data-testid="agent-activity-rail">
          {activityRail}
        </aside>
      </div>
    </div>
  );
}
```

### 2. `ConversationView` (Streaming Turns, Citations, Explicit Completion State)

Exposes `data-status="idle" | "streaming" | "complete" | "error"` on each assistant turn so `vibe_browser` E2E tests assert completion directly without relying on brittle `networkidle` waits.

```tsx
export interface Citation {
  id: string;
  label: string;
  href?: string;
}

export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "complete" | "error";
  citations?: Citation[];
}

export function ConversationView({ turns }: { turns: ChatTurn[] }) {
  return (
    <section
      role="log"
      aria-live="polite"
      aria-label="Agent conversation"
      data-testid="conversation-view"
      style={{ display: "flex", flexDirection: "column", gap: "var(--md-sys-space-3)" }}
    >
      {turns.map((turn) => (
        <article
          key={turn.id}
          className="m3-card"
          data-testid={`turn-${turn.role}`}
          data-turn-id={turn.id}
          data-status={turn.status}
          style={{
            backgroundColor:
              turn.role === "user"
                ? "var(--md-sys-color-primary-container)"
                : "var(--md-sys-color-surface-container-lowest)",
            color:
              turn.role === "user"
                ? "var(--md-sys-color-on-primary-container)"
                : "var(--md-sys-color-on-surface)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "var(--md-sys-space-2)" }}>
            <span className="m3-label">{turn.role === "user" ? "You" : "Agent"}</span>
            {turn.role === "assistant" && (
              <span
                role="status"
                data-testid={`turn-status-${turn.id}`}
                className={`m3-badge ${turn.status === "error" ? "m3-badge--error" : turn.status === "complete" ? "m3-badge--success" : ""}`}
              >
                {turn.status}
              </span>
            )}
          </div>

          <p className="m3-body" style={{ whiteSpace: "pre-wrap" }}>{turn.content}</p>

          {turn.citations && turn.citations.length > 0 && (
            <div
              data-testid={`turn-citations-${turn.id}`}
              style={{ display: "flex", flexWrap: "wrap", gap: "var(--md-sys-space-2)", marginTop: "var(--md-sys-space-3)" }}
            >
              {turn.citations.map((c) => (
                <span key={c.id} className="m3-chip" data-testid="citation-chip">
                  {c.href ? (
                    <a href={c.href} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
                      {c.label}
                    </a>
                  ) : (
                    c.label
                  )}
                </span>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
```

### 3. `PromptInput` (Accessible Form, Multiline `Shift+Enter`, Send + Stop)

```tsx
import { type FormEvent, type KeyboardEvent, useState } from "react";

interface PromptInputProps {
  isStreaming: boolean;
  onSubmit: (prompt: string) => void;
  onStop: () => void;
  placeholder?: string;
}

export function PromptInput({
  isStreaming,
  onSubmit,
  onStop,
  placeholder = "Ask the agent to analyze, plan, or run a tool...",
}: PromptInputProps) {
  const [value, setValue] = useState("");

  const send = () => {
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    onSubmit(trimmed);
    setValue("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    send();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label="Send a prompt to the agent"
      data-testid="prompt-form"
      className="m3-card m3-card--elevated"
      style={{ display: "flex", gap: "var(--md-sys-space-3)", alignItems: "flex-end" }}
    >
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        rows={2}
        placeholder={placeholder}
        aria-label="Prompt input"
        data-testid="prompt-textarea"
        style={{
          flex: 1,
          resize: "vertical",
          border: "1px solid var(--md-sys-color-outline-variant)",
          borderRadius: "var(--md-sys-shape-corner-medium)",
          padding: "var(--md-sys-space-3)",
          backgroundColor: "var(--md-sys-color-surface)",
          color: "var(--md-sys-color-on-surface)",
          fontFamily: "var(--md-sys-typescale-font-body)",
          fontSize: "0.9375rem",
        }}
      />

      {isStreaming ? (
        <button
          type="button"
          className="m3-button m3-button--danger"
          onClick={onStop}
          aria-label="Stop agent response"
          data-testid="prompt-stop-button"
        >
          Stop
        </button>
      ) : (
        <button
          type="submit"
          className="m3-button"
          disabled={!value.trim()}
          aria-label="Send prompt"
          data-testid="prompt-send-button"
        >
          Send
        </button>
      )}
    </form>
  );
}
```

### 4. `ToolTraceCard` (Expandable Agent Activity / Tool-Call Trace)

Makes every ADK tool invocation inspectable in the UI so judges and operators can verify live agent reasoning, latency, arguments, and structured results.

```tsx
import { useState } from "react";

export interface ToolTrace {
  id: string;
  toolName: string;
  status: "running" | "ok" | "error";
  latencyMs?: number;
  args: Record<string, unknown>;
  result?: unknown;
}

export function ToolTraceCard({ trace }: { trace: ToolTrace }) {
  const [expanded, setExpanded] = useState(false);

  const badgeClass =
    trace.status === "ok"
      ? "m3-badge--success"
      : trace.status === "error"
      ? "m3-badge--error"
      : "m3-badge--warning";

  return (
    <article
      className="m3-card"
      data-testid="tool-trace-card"
      data-tool-name={trace.toolName}
      data-tool-status={trace.status}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={`Toggle trace details for ${trace.toolName}`}
        data-testid={`tool-trace-toggle-${trace.id}`}
        onClick={() => setExpanded((prev) => !prev)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--md-sys-space-2)",
          background: "transparent",
          border: "none",
          padding: 0,
          color: "inherit",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span style={{ fontFamily: "var(--md-sys-typescale-font-mono)", fontWeight: 600, fontSize: "0.875rem" }}>
          {trace.toolName}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: "var(--md-sys-space-2)" }}>
          {typeof trace.latencyMs === "number" && (
            <span className="m3-label" data-testid={`tool-latency-${trace.id}`}>
              {trace.latencyMs}ms
            </span>
          )}
          <span className={`m3-badge ${badgeClass}`}>{trace.status}</span>
        </span>
      </button>

      {expanded && (
        <div
          data-testid={`tool-trace-body-${trace.id}`}
          style={{
            marginTop: "var(--md-sys-space-3)",
            display: "grid",
            gap: "var(--md-sys-space-2)",
            fontFamily: "var(--md-sys-typescale-font-mono)",
            fontSize: "0.75rem",
          }}
        >
          <div>
            <div className="m3-label">Arguments</div>
            <pre style={{ margin: "4px 0 0", overflowX: "auto" }}>
              {JSON.stringify(trace.args, null, 2)}
            </pre>
          </div>
          {trace.result !== undefined && (
            <div>
              <div className="m3-label">Result</div>
              <pre style={{ margin: "4px 0 0", overflowX: "auto" }}>
                {JSON.stringify(trace.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
```

### 5. `MetricCard` (High-Contrast KPI Readout)

```tsx
interface MetricCardProps {
  label: string;
  value: string | number;
  delta?: string;
  testId?: string;
}

export function MetricCard({ label, value, delta, testId = "metric-card" }: MetricCardProps) {
  return (
    <div className="m3-card m3-card--elevated" data-testid={testId}>
      <div className="m3-label">{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: "var(--md-sys-space-2)" }}>
        <span className="m3-headline" data-testid={`${testId}-value`}>{value}</span>
        {delta && <span className="m3-badge m3-badge--success">{delta}</span>}
      </div>
    </div>
  );
}
```

## Step 3: Accessibility and E2E Testability Checklist

Before handing the UI to `/vibe-e2e`, verify every item:

- **Semantic landmarks**: `<header>`, `<main>`, `<aside>`, `role="log"`, `role="status"`, and `<article>` are used consistently.
- **Live regions**: Streaming responses and status banners use `aria-live="polite"`.
- **Interactive labels**: Every icon button, toggle, and form control includes an explicit `aria-label`.
- **Stable selectors**: Every primary CUJ control and agent output container exposes a deterministic `data-testid="..."` attribute (for example `prompt-textarea`, `prompt-send-button`, `turn-assistant`, `tool-trace-card`).
- **Explicit readiness state**: Agent output containers publish `data-status="streaming|complete|error"` so `vibe_browser` automation waits on deterministic DOM state instead of `networkidle`.
- **Responsive + dark mode check**: Confirm both light and dark modes maintain high contrast (`--md-sys-color-on-surface` on `--md-sys-color-surface*`) and clean layout on desktop (`1440x900`) and narrow viewports.
