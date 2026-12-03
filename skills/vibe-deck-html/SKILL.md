---
name: vibe-deck-html
description: >-
  Builds a self-contained 9-slide 16:9 dark-theme HTML pitch deck from project
  docs and E2E evidence, captures 1280x720 screenshots in ~4s via
  scripts/capture_deck.mjs for visual auditing by deck-auditor, and publishes
  live to GitHub Pages on main:/docs.
---

# Vibe Deck HTML

Use this skill after `/vibe-e2e` to synthesize competition artifacts into a sleek, zero-CDN, single-page HTML pitch deck at `docs/deck/index.html` that works identically offline via `file://` and live on GitHub Pages.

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

7. Inside `docs/deck/index.html`, preserve the inline data-URI SVG favicon (`<link rel="icon" href="data:image/svg+xml,...">`), keep `./assets/deck-engine.css` and `./assets/deck-engine.js` intact, and reference EVERY media asset using purely relative paths (`assets/01_landing.png`, `assets/demo.mp4`). **Strictly forbid any parent-relative `href="../..."` or `src="../..."` links anywhere in `docs/deck/index.html`** (all links and media must stay self-contained inside `docs/deck/`, internal `#slide-N` hashes, or live `https://` URLs). Do NOT add external CDN fonts, scripts, or stylesheets.

## Step 2: Populate All 9 Competition Slides Concisely

Preserve the 16:9 stage geometry, dark-theme tokens, keyboard shortcuts (`ArrowRight`/`Space`/`PageDown`, `ArrowLeft`/`PageUp`, `Home`, `End`, `S` speaker notes, `G` slide grid, `Escape`), and `#slide-1`..`#slide-9` hash routing. Keep every slide scannable with crisp headlines, concrete metrics, zero em-dashes, and zero walls of text:

1. **`#slide-1` (Title + Hero Art + Live Demo Link)**: Project name, 1-sentence value prop, customized hero visual, Live Demo URL badge, GitHub Repo badge, and team/event metadata.
2. **`#slide-2` (Real-World Problem & User)**: Target persona card, 3 quantified friction metrics, and a sharp Before vs. After contrast block.
3. **`#slide-3` (Core Critical User Journeys)**: 3 numbered CUJ cards (`CUJ-1`, `CUJ-2`, `CUJ-3`) highlighting user trigger, built-in Gemini/ADK agent action, and verifiable `AC` badges.
4. **`#slide-4` (System & Agent Architecture)**: Update the inline SVG architecture diagram to reflect `docs/03_SPEC.md`.
5. **`#slide-5` (How AGY Built It)**: Competition workflow timeline, Swarm agent topology visual, and Slice evolution summary.
6. **`#slide-6` (Live Agent Demo)**: Set `<video class="demo-video" autoplay loop muted playsinline controls poster="assets/01_landing.png" src="assets/demo.mp4">` alongside 2 side-by-side key evidence screenshots (`assets/02_agent_trace.png` and `assets/04_result.png`) with crisp captions. (`deck-engine.css` uses `object-fit: contain; background: #050a16;` so 16:9 media never crops.)
7. **`#slide-7` (E2E Verification & Eval Scorecard)**: Populate the 4 KPI hero cards (`0` Console Errors, `0` HTTP 5xx, AC Pass Rate, ADK Eval Score) and the AC-by-AC pass/fail table from `docs/05_WALKTHROUGH.md`.
8. **`#slide-8` (Key Technical Decisions & Gemini/ADK Highlights)**: Populate the 2x2 decision cards covering ADK tool orchestration, dual-mode fixture determinism, Agent Trace transparency, and Cloud Run/security hardening.
9. **`#slide-9` (What's Next & Repo/Live Links)**: 3 next-horizon roadmap items plus link cards using clean vector icons (`data-default-svg="link"` or `data-default-svg="doc"` - never render a fake decorative QR square; only render a QR code if a real scannable SVG QR is generated for a live HTTPS URL). Link the Walkthrough card to `./walkthrough.html`. When `git remote origin` is configured, link repo/spec cards to live GitHub `https://` blob URLs; when `git remote origin` is unset, `#slide-9`'s 3rd card MUST link internally (`#slide-4`, `#slide-7`, or `./walkthrough.html`), NEVER `../index.md` or `../03_SPEC.md`. Any `href="../..."` or `src="../..."` link anywhere in `docs/deck/index.html` is strictly forbidden and fails `capture_deck.mjs`.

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
- `parentRelativeLinks: []` (zero `../` `href` or `src` attributes on any `<a>`, `<img>`, or `<video>` element)
- `overlaysOk: true` (`S`, `G`, and `Escape` verified)
- 9 PNG screenshots written to `/tmp/vibe-deck-audit/slide-1.png`..`slide-9.png` at `1280x720`.

## Step 4: Visual Audit Loop with `deck-auditor`

1. Invoke the **`deck-auditor` subagent** (`model: inherit`) with all 9 screenshot paths (`/tmp/vibe-deck-audit/slide-1.png`..`slide-9.png`).
2. Review the returned per-slide `PASS` / `NEEDS_FIX` scorecard covering text overflow, viewport clipping, element overlap, broken media, contrast, and typography.
3. For any slide marked `NEEDS_FIX`, apply targeted HTML/CSS/copy fixes in `docs/deck/index.html`, re-run `node "${PLUGIN_ROOT}/scripts/capture_deck.mjs" docs/deck/index.html /tmp/vibe-deck-audit`, and re-run `deck-auditor` until all 9 slides pass with zero defects.
4. Remove `/tmp/vibe-deck-audit` once all 9 slides pass.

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
