---
name: vibe-deck-html
description: >-
  Builds a self-contained Google Cloud-themed 9-slide 16:9 HTML pitch deck
  (branded for Rob Edwards / SapientCoffee) from project docs and E2E evidence,
  captures 1280x720 screenshots in ~4s via scripts/capture_deck.mjs for visual
  inspection, and publishes live to GitHub Pages on main:/docs.
---

# Vibe Deck HTML

Use this skill after `/vibe-e2e` to synthesize competition artifacts into a sleek, zero-CDN, Google Cloud-themed single-page HTML pitch deck at `docs/deck/index.html` that works identically offline via `file://` and live on GitHub Pages.

Always run single prefix-safe shell commands (never chain commands with `&&`, `;`, or `|`).

## Step 1: Read Project Artifacts and Stage Template Assets

1. Read all available project docs and evidence:
   - `docs/01_BRIEF.md`
   - `docs/02_CUJ.md`
   - `docs/03_SPEC.md`
   - `docs/04_SLICES.md`
   - `docs/05_WALKTHROUGH.md`
   - `docs/evidence/` (`01_landing.png`..`05_*.png`, `demo.mp4`, optional swarm board screenshot)

2. Locate the bundled deck assets directory (`deck-template.html`, `deck-engine.css`, `deck-engine.js`) in priority order:
   1. Relative to this skill directory: `./assets/`
   2. `${PLUGIN_ROOT}/skills/vibe-deck-html/assets/`
   3. `~/.gemini/config/plugins/vibe-games-v2/skills/vibe-deck-html/assets/`

3. Copy `deck-template.html` to `docs/deck/index.html`, and copy `deck-engine.css` and `deck-engine.js` verbatim into `docs/deck/assets/`.
4. Copy `docs/05_WALKTHROUGH.html` to `docs/deck/walkthrough.html` and rewrite any `docs/evidence/` or `evidence/` relative paths inside `docs/deck/walkthrough.html` to `./assets/` so the offline walkthrough renders all screenshots and video cleanly next to the deck.
5. **Copy Only Referenced Media**: Copy ONLY the media files actually referenced by `docs/deck/index.html` or `docs/deck/walkthrough.html` from `docs/evidence/` into `docs/deck/assets/` (do not dump unreferenced logs or temporary files into `docs/deck/assets/`).
6. **Create `docs/index.html` Redirect**: Write a minimal `docs/index.html` meta-refresh redirect to `./deck/` so GitHub Pages works cleanly whether published from `/docs` or `/docs/deck`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="refresh" content="0; url=./deck/" />
<title>Redirecting to Pitch Deck</title>
</head>
<body>
<p>Redirecting to <a href="./deck/">Pitch Deck</a>...</p>
</body>
</html>
```

7. Inside `docs/deck/index.html`, preserve:
   - The inline 4-color Google Cloud data-URI SVG favicon (`<link rel="icon" href="data:image/svg+xml,...">`)
   - The `<main id="stage" data-brand="Vibe Games // Google Cloud" data-author="Rob Edwards / SapientCoffee" data-theme="light">` attributes (which drive the persistent branded top header, persistent bottom footer featuring `Rob Edwards / SapientCoffee`, and the 4-color Google Cloud accent bar)
   - `./assets/deck-engine.css` and `./assets/deck-engine.js` links, and purely relative media paths (`assets/01_landing.png`, `assets/demo.mp4`). Do NOT add external CDN fonts, scripts, or stylesheets.

## Step 2: Populate All 9 Competition Slides Concisely (Google Cloud Theme)

Preserve the 16:9 stage geometry, Google Cloud light default palette (`#f8f9fa` canvas, `#ffffff` cards, `#202124` primary ink, `#5f6368` secondary ink, and official Google Cloud Blue `#4285f4`/`#1a73e8`, Red `#ea4335`, Yellow `#fbbc04` with `#b06000` accessible amber text on `#fef7e0` tints, and Green `#34a853`), keyboard shortcuts (`ArrowRight`/`Space`/`PageDown`, `ArrowLeft`/`PageUp`, `Home`, `End`, `S` speaker notes, `G` slide grid, `T` light/dark theme toggle, `Escape`), and `#slide-1`..`#slide-9` hash routing.

Reusable Google Cloud editorial primitives bundled in `deck-engine.css` (modeled after clean Google Cloud executive decks):
- `.google-color-stack` (4 Google color dots), `.info-panel` with `.accent-top-blue` / `.accent-top-red` / `.accent-top-yellow` / `.accent-top-green`
- `ul.custom-list` (bold lead + `.desc` secondary line), `blockquote.google-quote` (with `<cite>`), `.badge-icon` (`.blue`/`.red`/`.yellow`/`.green`)
- `.step-watermark` (watermarked `01`/`02`/`03` card numerals), `.terminal-pill` / `.terminal-block` / `.command-spotlight` (charcoal `#202124` CLI contrast blocks), `.motto-banner`, and `.footnote`

Keep every slide scannable with crisp headlines, concrete metrics, zero em-dashes, and zero walls of text:

1. **`#slide-1` (Title + Hero Art + Live Demo Link)**: `.google-color-stack` + badge (`Google Cloud // Gemini 4 + AGY 2.0`), project name with `.accent-blue` highlight, 1-sentence value prop, customized Google Cloud-themed hero visual, Live Demo and GitHub Repo links, and presenter metadata (`Rob Edwards / SapientCoffee`).
2. **`#slide-2` (Top Researched Issues, Value Stream Delta & Target Persona)**: Target persona card with `.persona-quote` and `ul.custom-list` anchored to the **Top Researched Real-World Issues** uncovered via web search in Phase 0 / `docs/CUJ_BLUEPRINT.md`, 3 Google-colored friction metric cards (Red, Yellow, Blue) pulled verbatim from `docs/STATE_CONTRACT.json`'s `value_stream` rollup (`as_is` vs. `to_be` Active Touch Time, Calendar Wait Time, and Duplicate Fields Retyped), and a sharp Before (Red) vs. After (Green) contrast block noting preserved statutory guardrails.
3. **`#slide-3` (Issue-Mapped Critical User Journeys)**: 3 numbered CUJ cards (`CUJ-01` Blue, `CUJ-02` Yellow, `CUJ-03` Green) with `.step-watermark` numerals explicitly mapping each Researched Issue to user trigger, Gemini 4 Neon / ADK (or web) action, and verifiable `AC` pills.
4. **`#slide-4` (Adaptive System & Gemini 4 Neon Architecture + `agents-cli` Production Scaffolding)**: Update the inline SVG architecture diagram (using theme CSS custom properties `var(--bg-surface)`, `var(--text-primary)`, `var(--gc-blue-deep)`, etc. so it stays crisp in both light and dark modes) to reflect `docs/03_SPEC.md` (`adk_agent` with `gemini-4-neon` / `gemini-4-hydrogen`, `gemini_direct`, or `fullstack_web`). When `adk_agent` is used, dedicate the bottom `.arch-strip` callout chips and `<aside class="speaker-notes">` to highlighting what **`google-agents-cli` (`agents-cli create`)** provides out of the box: production Cloud Run + Terraform IaC (`deployment/terraform/`), FastAPI + A2A + OpenTelemetry runtime, structured `agents-cli eval`, and 1-command graduation via `agents-cli scaffold enhance` / `agents-cli deploy`.
5. **`#slide-5` (How AGY 2.0 Built It - Showcase Slide)**: Numbered 6-step workflow timeline with dark `#202124` `.stage-cmd` command chips highlighting Antigravity 2.0's latest features (`Research-First`, `Generative UI`, `run_workflow` / `/swarm` Overview + `workspace="share"`, **Test-While-Building** live preview on `main`, `Christmas Stage` sidecar, and self-healing Playwright E2E), Swarm/Worktree topology visual, and Google-accented dynamic Slice `1..N` evolution cards.
6. **`#slide-6` (Live Agent Demo)**: Set `<video class="demo-video" controls loop muted playsinline preload="none" poster="assets/01_landing.png" src="assets/demo.mp4">` inside the charcoal `#202124` browser chrome alongside 2 white-framed evidence screenshots (`assets/02_agent_trace.png` and `assets/04_result.png`) with crisp captions. **NEVER add `autoplay` onto `.demo-video`** so headless capture (`capture_deck.mjs`) always renders the crisp `poster` frame on `slide-6.png` instead of a blank leading video frame. (`deck-engine.css` uses `object-fit: contain` so 16:9 media never crops.)
7. **`#slide-7` (E2E Verification, Value Stream Impact & Eval Scorecard)**: Populate the 4 Google-colored KPI hero cards (`0` Console Errors, `0` HTTP 5xx, AC Pass Rate, Flow Efficiency / Value Stream Delta from `value_stream` or ADK Eval Score) and the semantic `<th scope="col">` AC-by-AC pass/fail table from `docs/05_WALKTHROUGH.md`.
8. **`#slide-8` (Key Technical Decisions - Gemini 4 Neon & AGY Guardrails)**: Populate the 2x2 Google 4-color decision cards (`01` Blue, `02` Green, `03` Yellow, `04` Red) covering Gemini 4 Neon (`thinking_level` + typed ADK tools or adaptive architecture), Dual-Mode fixture determinism, Visible Agent Trace + HITL transparency, and Zero-Downtime Worktrees (`workspace="share"`) + Cloud Run/security hygiene.
9. **`#slide-9` (What's Next & Repo/Live Links)**: 3 next-horizon roadmap items plus link cards using clean vector icons (`data-default-svg="link"` or `data-default-svg="doc"` - never render a fake decorative QR square; only render a QR code if a real scannable SVG QR is generated for a live HTTPS URL) and a closing `.motto-banner` attributed to `Rob Edwards / SapientCoffee`. Link the Walkthrough card to `./walkthrough.html` (and link repo/spec cards to GitHub blob URLs when `origin` exists) rather than `../03_SPEC.md`.

Also update every slide's `<aside class="speaker-notes">` with crisp 20-to-30-second judge talking points.

## Step 3: Fast 4-Second CDP Slide Capture (`scripts/capture_deck.mjs`)

Run the bundled zero-dependency CDP capture script as a single command (instead of manually stepping 9 turns in `vibe_browser`):

```bash
node "${PLUGIN_ROOT}/scripts/capture_deck.mjs" docs/deck/index.html /tmp/vibe-deck-audit
```

Confirm the JSON audit output reports:
- Exit code `0`
- `consoleErrors: []`
- `brokenImages: []`
- `overlaysOk: true` (`S`, `G`, and `Escape` verified)
- 9 PNG screenshots written to `/tmp/vibe-deck-audit/slide-1.png`..`slide-9.png` at `1280x720`.

## Step 4: Visual Audit Loop (`read_file` Vision Check)

1. Visually inspect all 9 captured screenshots (`/tmp/vibe-deck-audit/slide-1.png`..`slide-9.png`) using `read_file`.
2. Check every slide for text overflow, viewport clipping, element overlap, broken media/posters, color contrast, and typography legibility.
3. For any slide with defects, apply targeted HTML/CSS/copy fixes in `docs/deck/index.html`, re-run `node "${PLUGIN_ROOT}/scripts/capture_deck.mjs" docs/deck/index.html /tmp/vibe-deck-audit`, and re-inspect the updated slides until all 9 pass cleanly.
4. Remove `/tmp/vibe-deck-audit` once all 9 slides pass (never copy temporary `slide-1.png`..`slide-9.png` audit captures into `docs/deck/`; `validate_okf.py` enforces this).

## Step 5: Validate OKF Bundle and Publish to GitHub Pages (`main:/docs`)

1. Maintain `docs/deck/index.md` and `docs/deck/assets/index.md` catalogs (listing `index.html`, `walkthrough.html`, and copied media assets with relative links), update `docs/index.md`, and append a release entry to `docs/log.md`.
2. Run OKF validation as a single command:
   ```bash
   python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs
   ```
3. Commit and push `docs/` using single commands (`git add docs`, `git commit -m "docs: add OKF-validated E2E walkthrough and HTML pitch deck"`, `git push origin main`).
4. Enable or update GitHub Pages serving from branch `main`, folder `/docs` via `gh api`, and present the live URL:
   - **Live GitHub Pages Deck**: `https://<owner>.github.io/<repo>/deck/` (and root `https://<owner>.github.io/<repo>/` auto-redirects to `./deck/`)
   - **Instant Offline Backup**: Open `docs/deck/index.html` directly in any browser (`file://`).
5. **Publish Deck Summary Conversation Artifact**: Write `<Artifact Directory Path>/06_DECK_SUMMARY.md` via `write_file` (`Overwrite: true`, `ArtifactMetadata: {"UserFacing": true, "RequestFeedback": false, "Summary": "9-slide HTML pitch deck visual audit scorecard and preview links"}`) summarizing the 9/9 slide visual check, offline deck/walkthrough links, and live GitHub Pages URL (if published).
