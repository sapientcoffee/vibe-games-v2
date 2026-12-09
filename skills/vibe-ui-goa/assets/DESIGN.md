---
name: "Alberta Direct (Official GoA Design System)"
description: "High-contrast Government of Alberta civic-tech design system for Alberta Direct, grounded in @abgov/design-tokens, GoA Design System V 1.0.1 components, official Alberta brand marks, Home request/response chat dynamically expanding to a 40/60 Split workspace, collapsible Active Cases list, and plain-language no-bare-acronym citizen copy."
---

## Overview

Alberta Direct is an AI-assisted Government of Alberta service standard that finishes multi-agency citizen workflows end-to-end from a single verified interaction. The visual language pairs authentic **Government of Alberta (GoA)** institutional authority (`design.alberta.ca`, `@abgov/design-tokens`, and official Alberta brand marks) with modern operational clarity inspired by GOV.UK plain-language transparency and Stripe-grade structural hierarchy.

Engineered for both **1280x720** live auditorium projection and **1440x900** desktop legibility (plus **390x844** zero-overflow mobile responsiveness), every screen starts calm and immediately actionable, highlights explicit Human-in-the-Loop (HITL) citizen consent gates, exposes honest statutory boundaries, and backs every claim with verifiable official receipts.

## Colors

The palette uses exact official **Government of Alberta Design System (`@abgov/design-tokens` + GoA V 1.0.1)** hexes paired with WCAG 2.2 AA/AAA container tints and calibrated Dark Mode counterparts:

- **GoA Brand & Institutional Anchors:** **GoA Brand Teal** (`#0081A2`) for official strips, footer bar, and brand highlights; **GoA Brand Dark Teal / Alberta Navy** (`#005072`) for primary headers, authoritative titles, and dark structural accents; **Official Alberta Wordmark** (`#00AAD2` accent square + `#5F6A72` script on light, `#33B5D6` + `#EDF2F7` on dark).
- **Interactive & Focus Roles:** **GoA Interactive Blue** (`#006DCC`) for primary interactive controls and clickable policy citations; **GoA Interactive Hover** (`#045092`) for hover/active states; **GoA Focus Gold** (`#FEBA35`) for high-visibility 3px keyboard focus outlines.
- **4-State Workflow & Civic Semantics:**
  - **Completed / Automated (`#006F4C` on `#D8F7E6` tint, `#00563A` ink):** Finished agency filings, verified identity once, and resolved data conflicts.
  - **Awaiting Citizen Consent (`#F9CE2D` accent / `#8D6500` warning on `#FFF6E5` tint, `#4D3700` ink):** Paused HITL approval gates, proactive next steps, and unresolved cross-agency data conflicts.
  - **Honest Legal / In-Person or Human Interaction Boundary (`#006DCC` 2px dashed border on `#E0F1FF` tint, `#045092` ink):** Actions that cannot be automated by law or require human interaction, providing an in-person Handoff QR Pass and a direct **`Make an Appointment`** option (office visit or specialist phone/video slot).
  - **AI Reasoning & Proactive Alerts (`#004A8F` Info Dark on `#EBF8FF` tint, `#00527C` ink):** Collapsible AI thinking strips and incoming life-event alerts.
  - **Emergency / Error (`#DA291C` `@abgov/design-tokens` / `#EC040B` GoA alert banner on `#FDDED9` tint, `#A91A10` ink):** Blocking errors, failed submissions, or revoked authority.
- **Official GoA Greyscale Surfaces:** Page canvas `#F8F8F8` (`greyscale-50`), elevated cards `#FFFFFF` (`white`), muted bands `#F2F0F0` (`greyscale-100`) / `#F1F1F1` (GoA footer/callout surface), hairline borders `#E9E9E9` (`greyscale-150`), primary ink `#353535` (`greyscale-800`), secondary ink `#6F6F6F` (`greyscale-600`).

```yaml
colors:
  goa-brand-default: "#0081A2"
  goa-brand-dark: "#005072"
  goa-brand-accent-bar: "#C8EEFA"
  goa-wordmark-square: "#00AAD2"
  goa-wordmark-script: "#5F6A72"
  goa-focus-gold: "#FEBA35"
  alberta-navy: "#005072"
  on-alberta-navy: "#FFFFFF"
  sky-blue: "#006DCC"
  sky-blue-hover: "#045092"
  on-sky-blue: "#FFFFFF"
  emerald-green: "#006F4C"
  on-emerald-green: "#FFFFFF"
  warm-amber: "#F9CE2D"
  on-warm-amber: "#4D3700"
  indigo-ai: "#004A8F"
  on-indigo-ai: "#FFFFFF"
  indigo-ai-tint: "#EBF8FF"
  on-indigo-ai-tint: "#00527C"
  emerald-tint: "#D8F7E6"
  on-emerald-tint: "#00563A"
  amber-tint: "#FFF6E5"
  on-amber-tint: "#4D3700"
  sky-tint: "#E0F1FF"
  on-sky-tint: "#045092"
  border-subtle: "#E9E9E9"
  greyscale:
    white: "#FFFFFF"
    50: "#F8F8F8"
    100: "#F2F0F0"
    150: "#E9E9E9"
    200: "#CDCDCD"
    300: "#B1B1B1"
    400: "#9F9F9F"
    500: "#808080"
    600: "#6F6F6F"
    700: "#4D4D4D"
    800: "#353535"
    black: "#000000"
  light:
    primary: "#005072"
    on-primary: "#FFFFFF"
    primary-container: "#C8EEFA"
    on-primary-container: "#005072"
    secondary: "#006DCC"
    secondary-hover: "#045092"
    on-secondary: "#FFFFFF"
    secondary-container: "#E0F1FF"
    on-secondary-container: "#045092"
    tertiary: "#004A8F"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#EBF8FF"
    on-tertiary-container: "#00527C"
    success: "#006F4C"
    on-success: "#FFFFFF"
    success-container: "#D8F7E6"
    on-success-container: "#00563A"
    warning: "#8D6500"
    on-warning: "#FFFFFF"
    warning-container: "#FFF6E5"
    on-warning-container: "#4D3700"
    error: "#DA291C"
    on-error: "#FFFFFF"
    error-container: "#FDDED9"
    on-error-container: "#A91A10"
    background: "#F8F8F8"
    on-background: "#000000"
    surface: "#FFFFFF"
    surface-dim: "#F2F0F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F8F8F8"
    surface-container: "#F2F0F0"
    surface-container-high: "#E9E9E9"
    surface-container-highest: "#CDCDCD"
    on-surface: "#353535"
    on-surface-variant: "#6F6F6F"
    outline: "#808080"
    outline-variant: "#E9E9E9"
  dark:
    primary: "#8AD4F5"
    on-primary: "#071929"
    primary-container: "#15394F"
    on-primary-container: "#CDEEFB"
    secondary: "#52A8F2"
    secondary-hover: "#7CC0F7"
    on-secondary: "#071929"
    secondary-container: "#112A40"
    on-secondary-container: "#CDE6FC"
    tertiary: "#7CC0F7"
    on-tertiary: "#071929"
    tertiary-container: "#10253A"
    on-tertiary-container: "#CBE7FF"
    success: "#2EB87C"
    on-success: "#042115"
    success-container: "#0D2E21"
    on-success-container: "#C4F4DE"
    warning: "#F5C342"
    on-warning: "#1F1600"
    warning-container: "#332408"
    on-warning-container: "#FDE8B4"
    error: "#F26B6B"
    on-error: "#2B0808"
    error-container: "#381214"
    on-error-container: "#FCD2D2"
    background: "#0F1419"
    on-background: "#EDF2F7"
    surface: "#161E27"
    surface-dim: "#1D2733"
    surface-container-low: "#131A22"
    surface-container: "#1B242F"
    surface-container-high: "#24303E"
    on-surface: "#EDF2F7"
    on-surface-variant: "#B6C2CF"
    outline: "#8D9EB0"
    outline-variant: "#283545"
```

## Typography

Official Government of Alberta web properties use Adobe-licensed **Acumin Pro SemiCondensed** (`acumin-pro-semi-condensed`) for UI copy and **Roboto Mono** (`--goa-font-family-number`) for numbers and identifiers. To guarantee **zero external CDN failures** (no Adobe Typekit or Google Fonts network dependencies during live stage demos or offline evaluation), the zero-CDN stack prefers self-hosted **Inter** / **Public Sans** / **IBM Plex Sans** (with crisp system sans fallbacks) paired with **Roboto Mono** / **JetBrains Mono** for receipt IDs, policy timestamps, masked citizen identifiers, and collapsible MCP proofs.

- Enforce `html { font-size: 16px }` and `body { font-size: 15px }` so Tailwind `rem` scales stay true on auditorium projectors.
- Enforce a strict **`12px` minimum text floor** (`label-sm` calibrated to `12px`, never `11px` or `10px`).
- Apply `font-variant-numeric: tabular-nums` on every KPI (`28px-36px`), receipt ID, timestamp, conflict counter, and data table column.
- Follow official GoA content design: **sentence case** on all headings, navigation tabs, labels, and buttons (never ALL-CAPS headings).

```yaml
typography:
  font-sans: '"Inter Variable", "Inter", "Public Sans Variable", "Public Sans", "IBM Plex Sans", "Helvetica Neue", Arial, system-ui, sans-serif'
  font-mono: '"Roboto Mono Variable", "Roboto Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  display-lg:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Roboto Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Roboto Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application follows a **4-view progressive-disclosure architecture** built on a strict **4px / 8px** baseline grid with responsive parity across `1280x720`, `1440x900`, and `390x844` (zero horizontal overflow):

1. **Unified Official GoA Chrome (`<= 64px` sticky desktop header):** Accessible `.ab-skiplinks`, slim `Alpha` fictional-persona strip, **both official Alberta Provincial Shield (`alberta-shield.svg`) and Alberta script wordmark (`alberta-wordmark.svg` / dark variant)** + service title, 3-tab primary navigation (`Home` | `Active Cases (N)` | `My Data & Conflicts (N)`), `EN | FR` (plus RTL-ready locale support), `Voice`, `Call 310-0000`, `Demo / Live`, `Receipts` drawer toggle, `Reset Demo (Alt+R)`, and Light/Dark toggle. Official `.ab-footer` (`12px` `#0081A2` bottom bar + Alberta wordmark) anchors cleanly below `<main>`.
2. **Initial Landing (`Home` - Request/Response Agent Chat -> Dynamic `40% / 60%` Split):** Centered `max-w-2xl` workspace displaying Verified Account pill + `Acting for: Myself / Delegate` switcher, greeting, a compact amber `border-l-4` **Proactive Next Step** card with primary `Review & Start` CTA above `y = 700px`, an interactive request/response chat transcript with the agent, and a clean multimodal composer with 2 starter chips. Simple questions remain in the calm centered chat thread. The moment detailed information returns from the agent (such as a list of items, checklist, eligible programs, or multi-step action plan) or on clicking `Review & Start`, `Home` dynamically alters into the **`40% / 60%` Split Workspace**: left `40%` keeps the live request/response chat, collapsible `indigo-ai-tint` AI Thinking Strip, uploads, cited assistant bubbles, and multimodal composer; right `60%` renders the structured detail list or 4-state workflow steps + Citizen Approval Gate (above `y = 700px`) + 3-tab Receipts / In-Person Handoff Pass / Connected Assistant card, with a `Collapse to Chat View` button.
3. **Active Cases Tab (`Active Cases` - Collapsible List of Active Cases):** Renders all active citizen workflows (`active_cases[]`) as a flat, hairline-divided collapsible accordion list. Each collapsed row shows plain-language case title, Case ID (`tabular-nums`), overall status pill, step completion count, updated timestamp, and expand/collapse chevron; clicking any row expands inline to reveal full case steps, pending citizen approval gate, receipts, handoff pass, and an `Open in Home Chat` shortcut.
4. **Drill-Down Views (`Policy & Audit` Drawer/View + `My Data & Conflicts`):** Policy audit presents statutory basis in plain language, `.goa-callout` honest boundary, side-by-side Data Minimization (`Shared Upon Approval` vs. `Withheld by Default`), chronological receipt log, and Judge tabs (`Real vs. Mocked` + `Path to Real`). `My Data & Conflicts` presents side-by-side radio conflict resolvers, verified `<dl>` profile, and connected services `.goa-table`.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  topbar-h: 64px
```

## Elevation & Depth

Hierarchy relies on crisp **1px** GoA greyscale hairlines (`#E9E9E9` in light mode, `#283545` in dark mode) and tonal surface contrast between the `#F8F8F8` page canvas and `#FFFFFF` cards, avoiding heavy drop shadows, neon glows, or glassmorphic blurs. Never nest full-bordered rounded cards inside bordered cards (zero Cardocalypse): use flat tonal status fills (`.vibe-step-auto`, `.vibe-step-consent`, `.vibe-step-boundary`), `1px` hairline dividers, and `.goa-callout` left-border stripes.

## Shapes

Structural cards use disciplined **12px** (`md`) or **8px** (`DEFAULT`) corners; official GoA buttons and form controls use **4px** (`sm`) corners matching `goa-core.css`; status badges, language pills, voice controls, and action chips use **9999px** (`full`) pill radii.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions stay crisp, purposeful, and compliant with `prefers-reduced-motion`:
- State transitions (buttons, tabs, pills): **120ms** (`ease-out`).
- Panel expansion (Home chat -> `40/60` Split, Active Cases accordion expand/collapse, thinking strip, audit drawer): **200ms** (`cubic-bezier(0.2, 0, 0, 1)`).
- Only two live micro-animations run continuously: `.animate-consent-dot` (amber pulse on paused HITL consent gates) and `.wave-bar-1..5` (active microphone waveform).

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy follows **Government of Alberta** and **GOV.UK** plain-language standards: direct, empathetic, sentence-case, and free of bureaucratic or AI-hype jargon.
- **Avoid bare acronyms when speaking to citizens:** Never assume residents know provincial or technical abbreviations. Always spell out full program, ministry, and concept names first (for example, "Alberta Health Care Insurance Plan" instead of bare "AHCIP", "Assured Income for the Severely Handicapped" instead of bare "AISH", "personal details" instead of "PII", "your approval" instead of "HITL", and "Connected Assistant" instead of bare "MCP"). Only include an official abbreviation in parentheses after the full plain-language name on first mention if it helps match a government form.
- Every automated filing displays its clickable official source (`alberta.ca`, `canada.ca`, or municipal portal) and confirmation receipt ID.
- Every legal or jurisdictional seam is stated plainly ("Cannot automate by law - Handoff QR Pass ready").
- Every state-mutating action requires explicit citizen approval with masked personal details (`ID: AB-***-9012`), visible scope, and instant revoke.
- Internal competition rubric labels (`L3 -> L4 -> L5`, `Level 3/4/5`, `Ambition Ladder`) never appear in citizen-facing copy.

## Components

Bundled, Tailwind-v4-safe official GoA components and brand marks live directly in `skills/vibe-ui-goa/`:
- **Theme Pack & Tailwind v4 Tokens:** `assets/themes/alberta-direct.css` (imports `goa-components-scoped.css`, defines `@theme inline` runtime Light/Dark bindings, `.vibe-step-auto`, `.vibe-step-consent`, `.vibe-step-boundary`, `.vibe-card-consent`, `.animate-consent-dot`, `.wave-bar-1..5`).
- **Scoped Official GoA V 1.0.1 Components:** `assets/themes/goa-components-scoped.css` (`@layer components`: `.ab-skiplinks`, `.goa-band--header`, `.goa-button` / `.goa--secondary` / `.goa--tertiary`, `.goa-callout` / `.goa--event` / `.goa--important` / `.goa--emergency`, `.goa-notifications`, `.goa-table`, `.goa-disclaimer`, `.ab-footer`, `[dir="rtl"]` mirrors, `@media print`).
- **Official Alberta Brand SVGs:** `assets/goa-brand/alberta-shield.svg`, `assets/goa-brand/alberta-wordmark.svg`, `assets/goa-brand/alberta-wordmark-dark.svg`.
- **React 19 Application Shell Reference:** `references/alberta-direct-shell.md` (`AlbertaDirectShell`).
- **Iconography:** `lucide-react` exclusively (`14px-20px`, `strokeWidth={1.75}` or `2`).

## Do's and Don'ts

- **Do** start `Home` as a calm centered request/response agent chat with the official GoA top bar and compact amber Proactive Next Step card visible above `y = 700px` at `1280x720`: during initial research, list what needs to be done and ask if the citizen wants to build a plan (`build-plan-btn`) without executing anything, and only dynamically transform into the `40/60` Split Plan Review & Execution workspace when the citizen asks to build the plan (or clicks `Review & Start`).
- **Do** present the `Active Cases` tab as a clean collapsible list of active cases (`aria-expanded`) that citizens can expand inline to inspect steps, approve pending actions, book appointments, view printable paper forms, view receipts, or open in `Home` chat.
- **Do** offer a clear **`Make an Appointment`** option (`book-appointment-btn`) on any item or step requiring an in-person visit or human interaction (choosing office location or specialist call + date/time slot, syncing the confirmation code to the step and Handoff Pass).
- **Do** offer a clear **`View Printable Paper Form`** option (`paper-form-btn`) on any step suggesting sending data to another provincial ministry or federal department, opening a clean print-ready (`@media print`) pre-populated form with mailing address, signature lines, and an `I Will Mail This Myself` option so citizens are never forced into electronic sharing.
- **Do** spell out full provincial program, agency, and service names in plain language whenever presenting information back to citizens (avoid bare acronyms).
- **Do** render both official Alberta SVG brand marks (`alberta-shield.svg` + `alberta-wordmark.svg` / dark variant) paired with a slim `Alpha` fictional-persona disclaimer strip.
- **Do** drive every chat reply, active case, step card, conflict, receipt, and boundary dynamically from `GET /workflow-state` (`docs/STATE_CONTRACT.json`) with explicit `Demo | Live` switching and `Alt+R` reset.
- **Do** keep raw JSON / Model Context Protocol technical proofs tucked inside collapsible `<details>` elements or the 3-tab Audit Drawer.
- **Don't** drop unexplained standalone acronyms (`AHCIP`, `AISH`, `FOIP`, `PII`, `HITL`, `MCP`, `CRA`, `WCB`) into citizen-facing headings, chat answers, or buttons.
- **Don't** load external CDN fonts, Material Symbols, Adobe Typekit, or Tailwind Play CDN scripts at runtime.
- **Don't** use sub-`12px` text (`text-[11px]`), ALL-CAPS headings, raw Unicode emojis in navigation chrome, purple/indigo gradients, or nested bordered Cardocalypse boxes.
- **Don't** hardcode personas, ministries, or domain copy into shared plugin design assets.
