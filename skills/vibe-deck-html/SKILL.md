---
name: vibe-deck-html
description: >-
  Builds a self-contained 9-slide 16:9 dark-theme HTML pitch deck from project
  docs and E2E evidence, captures 1280x720 screenshots via vibe_browser for
  visual auditing by deck-auditor, and publishes live to GitHub Pages on main:/docs.
---

# Vibe Deck HTML

Use this skill after `/vibe-e2e` to synthesize competition artifacts into a sleek, zero-CDN, single-page HTML pitch deck at `docs/deck/index.html` that works identically offline via `file://` and live on GitHub Pages.

## Step 1: Read Project Artifacts and Stage Template Assets

1. Read all available project docs and evidence:
   - `docs/01_BRIEF.md`
   - `docs/02_CUJ.md`
   - `docs/03_SPEC.md`
   - `docs/04_SLICES.md`
   - `docs/05_WALKTHROUGH.md`
   - `docs/evidence/` (`01_landing.png` through `04_result.png`, `demo.mp4`, optional swarm board screenshot)

2. Locate the bundled deck assets directory (`deck-template.html`, `deck-engine.css`, and `deck-engine.js`) in this lookup order:
   1. Relative to this skill directory: `./assets/`
   2. `${PLUGIN_ROOT}/skills/vibe-deck-html/assets/`
   3. `~/.gemini/config/plugins/vibe-games-v2/skills/vibe-deck-html/assets/`

3. Copy the slim HTML template to `docs/deck/index.html`, copy `deck-engine.css` and `deck-engine.js` verbatim into `docs/deck/assets/`, and copy all evidence images/videos used by the deck into `docs/deck/assets/`:

```bash
mkdir -p docs/deck/assets
cp "<resolved-assets-dir>/deck-template.html" docs/deck/index.html
cp "<resolved-assets-dir>/deck-engine.css" docs/deck/assets/deck-engine.css
cp "<resolved-assets-dir>/deck-engine.js" docs/deck/assets/deck-engine.js
cp docs/evidence/*.png docs/deck/assets/ 2>/dev/null || true
cp docs/evidence/*.mp4 docs/deck/assets/ 2>/dev/null || true
```

4. Inside `docs/deck/index.html`, keep the `./assets/deck-engine.css` and `./assets/deck-engine.js` links intact and reference EVERY copied media asset using **purely relative paths** (`assets/01_landing.png`, `assets/demo.mp4`) so the deck works identically from local `file://` URLs and from `https://<owner>.github.io/<repo>/deck/`. Do NOT add external CDN fonts, scripts, or stylesheets.

## Step 2: Populate All 9 Competition Slides Concisely

Preserve the 16:9 stage geometry, dark-theme tokens, keyboard shortcuts (`ArrowRight`/`Space`/`PageDown`, `ArrowLeft`/`PageUp`, `Home`, `End`, `S` speaker notes, `G` slide grid, `Escape`), and `#slide-1`..`#slide-9` hash routing. Keep every slide scannable with crisp headlines, concrete metrics, and zero walls of text:

1. **`#slide-1` (Title + Hero Art + Live Demo Link)**: Project name, 1-sentence value prop, customized hero visual, Live Demo URL badge, GitHub Repo badge, and team/event metadata.
2. **`#slide-2` (Real-World Problem & User)**: Target persona card, 3 quantified friction metrics, and a sharp Before vs. After contrast block.
3. **`#slide-3` (Core Critical User Journeys)**: 3 numbered CUJ cards (`CUJ-1`, `CUJ-2`, `CUJ-3`) highlighting user trigger, built-in Gemini/ADK agent action, and verifiable `AC` badges.
4. **`#slide-4` (System & Agent Architecture)**: Update the inline SVG architecture diagram to reflect `docs/03_SPEC.md` (React/Vite UI + Agent Activity Trace -> FastAPI/ADK Backend -> Gemini Models + Grounding Tools + Eval Fixture Layer).
5. **`#slide-5` (How AGY Built It)**: Competition workflow timeline (`/grill-me` -> `/plan` -> `/goal` -> `/swarm` -> `/vibe-e2e` -> `/vibe-deck-html`), Swarm agent graph/board visual (swap in a real swarm screenshot if captured, or customize the inline SVG topology), and Slice 1-3 evolution summary.
6. **`#slide-6` (Live Agent Demo)**: Set `<video autoplay loop muted playsinline controls poster="assets/01_landing.png" src="assets/demo.mp4">` in the primary viewport alongside 2 side-by-side key evidence screenshots (`assets/02_agent_trace.png` and `assets/04_result.png`) with crisp captions.
7. **`#slide-7` (E2E Verification & Eval Scorecard)**: Populate the 4 KPI hero cards (`0` Console Errors, `0` HTTP 5xx, AC Pass Rate, ADK Eval Score) and the AC-by-AC pass/fail table from `docs/05_WALKTHROUGH.md`.
8. **`#slide-8` (Key Technical Decisions & Gemini/ADK Highlights)**: Populate the 2x2 decision cards covering ADK tool orchestration, dual-mode fixture determinism, Agent Trace transparency, and Cloud Run/security hardening.
9. **`#slide-9` (What's Next & Repo/Live Links)**: 3 next-horizon roadmap items plus prominent link cards for the Live App, GitHub Repo, and Offline Walkthrough (`../05_WALKTHROUGH.html` or `../05_WALKTHROUGH.md`).

Also update every slide's `<aside class="speaker-notes">` with crisp 20-to-30-second judge talking points.

## Step 3: Capture `1280x720` Screenshots of Every Slide via `vibe_browser`

1. Open `docs/deck/index.html` in `vibe_browser` headless Chrome at exact viewport **`1280x720`** (using `file://<abs-repo-path>/docs/deck/index.html#slide-1` or a temporary local HTTP server on `127.0.0.1` stopped right after capture).
2. Iterate through every slide `#slide-1` through `#slide-9`:
   - Navigate directly to `#slide-N` and confirm the active slide updates cleanly.
   - Verify **0 browser console errors** and zero failed asset loads.
   - Capture `1280x720` PNG screenshots into a temporary outside-repo directory (for example, `/tmp/vibe-deck-audit/slide-1.png` through `/tmp/vibe-deck-audit/slide-9.png`) so temporary audit images do not pollute `git status`.
3. Spot-check interactive overlays: press `S` (verify speaker notes drawer opens), `G` (verify 9-card slide grid opens), and `Escape` (verify overlays close cleanly).

## Step 4: Visual Audit Loop with `deck-auditor`

1. Invoke the **`deck-auditor` subagent** (`model: flash`) with all 9 screenshot paths (`/tmp/vibe-deck-audit/slide-1.png`..`slide-9.png`).
2. Review the returned per-slide `PASS` / `NEEDS_FIX` scorecard covering text overflow, viewport clipping, element overlap, broken media, contrast, and typography.
3. For any slide marked `NEEDS_FIX`, apply targeted HTML/CSS/copy fixes in `docs/deck/index.html`, re-capture the affected slide(s) at `1280x720` via `vibe_browser`, and re-run `deck-auditor` until all 9 slides pass with zero defects.
4. Remove the temporary `/tmp/vibe-deck-audit/` folder once all 9 slides pass.

## Step 5: Validate OKF Bundle and Publish to GitHub Pages (`main:/docs`)

1. Keep the `docs/` OKF bundle valid by adding `docs/deck/index.md` and `docs/deck/assets/index.md` catalogs (listing `index.html` and copied media assets with relative links), updating `docs/index.md`, and appending a release entry to `docs/log.md`.
2. Run OKF validation and confirm 0 errors:

```bash
python3 "${PLUGIN_ROOT}/scripts/validate_okf.py" docs
```

3. Stage and push the OKF bundle, deck, and competition docs, then enable GitHub Pages serving from branch `main`, folder `/docs`:

```bash
git add docs/index.md docs/log.md docs/deck docs/01_BRIEF.md docs/02_CUJ.md docs/03_SPEC.md docs/04_SLICES.md docs/05_WALKTHROUGH.md docs/evidence
git commit -m "docs: add OKF-validated E2E walkthrough and HTML pitch deck"
git push origin main
```

Enable (or update) GitHub Pages via `gh api`:

```bash
OWNER_REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
gh api --method POST "repos/${OWNER_REPO}/pages" \
  -f "source[branch]=main" \
  -f "source[path]=/docs" \
  || gh api --method PUT "repos/${OWNER_REPO}/pages" \
       -f "source[branch]=main" \
       -f "source[path]=/docs"
```

Confirm the published Pages URL and present the live deck link:

```bash
gh api "repos/${OWNER_REPO}/pages" -q .html_url
```

- **Live GitHub Pages Deck**: `https://<owner>.github.io/<repo>/deck/`
- **Instant Offline Backup**: Open `docs/deck/index.html` directly in any browser (`file://`).
