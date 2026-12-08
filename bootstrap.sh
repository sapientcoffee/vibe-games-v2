#!/usr/bin/env bash
# One-command idempotent fresh-machine installer for the vibe-games-v2 AGY plugin.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_NAME="vibe-games-v2"
FALLBACK_PLUGIN_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_NAME}"

AUTO_YES=0
SKIP_AUTH=0
SKIP_PREWARM=0
STAGE_MODE=0

usage() {
  cat <<'EOF'
Usage: ./bootstrap.sh [OPTIONS]

Idempotent installer for the Vibe Games Studio (vibe-games-v2) Antigravity plugin.

Options:
  --stage         Fast macOS/clean-laptop Node-only setup (<10s) for 65-min live
                  Next.js + @google/genai stage sprints (skips Python/uv/ADK/cache downloads)
  --yes, -y       Auto-confirm base dependency installs (sets CONFIRM_INSTALL=1)
  --skip-auth     Skip interactive auth checks and pass --skip-auth through
  --skip-prewarm  Skip pre-warming frontend npm & Python uv package caches
  -h, --help      Show this help message and exit
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --stage)
      STAGE_MODE=1
      SKIP_PREWARM=1
      shift
      ;;
    --yes|-y)
      AUTO_YES=1
      shift
      ;;
    --skip-auth)
      SKIP_AUTH=1
      shift
      ;;
    --skip-prewarm)
      SKIP_PREWARM=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "$STAGE_MODE" -eq 1 ]]; then
  echo "🚀 ==> Vibe Games Studio (vibe-games-v2) FAST STAGE BOOTSTRAP (Next.js + @google/genai)"
else
  echo "🚀 ==> Vibe Games Studio (vibe-games-v2) bootstrap"
fi

# Step a: Ensure node/npx, uv/uvx, agents-cli, and the 7 google-agents-cli-* skills
echo ""
if [[ "$STAGE_MODE" -eq 1 ]]; then
  echo "⏭️ [1/6] Stage mode: skipping Python uv / google-agents-cli setup (Next.js + @google/genai ready)."
else
  echo "📦 [1/6] Ensuring Node/npx, uv/uvx, agents-cli, and official ADK skills..."
  ENSURE_SCRIPT="${SCRIPT_DIR}/scripts/ensure_agents_cli.sh"
  if [[ ! -x "$ENSURE_SCRIPT" ]]; then
    echo "❌ Error: missing executable helper script: ${ENSURE_SCRIPT}" >&2
    exit 1
  fi

  if [[ "$AUTO_YES" -eq 1 ]]; then
    export CONFIRM_INSTALL=1
  fi
  export AGENTS_SKILLS_DIR="${AGENTS_SKILLS_DIR:-${HOME}/.agents/skills}"

  # Pass --skip-auth so agents-cli info runs only once at the end of bootstrap.sh
  (cd "${HOME}" && "$ENSURE_SCRIPT" --skip-auth)
fi

# Step b: Install this plugin into Antigravity (agy CLI or fallback config path)
echo ""
echo "🔌 [2/6] Installing ${PLUGIN_NAME} Antigravity plugin..."
if command -v agy >/dev/null 2>&1; then
  agy plugin install "${SCRIPT_DIR}"
else
  echo "  ℹ️ Note: 'agy' CLI not found on PATH; installing into ${FALLBACK_PLUGIN_DIR}"
  mkdir -p "${HOME}/.gemini/config/plugins"
  if [[ -L "${FALLBACK_PLUGIN_DIR}" ]]; then
    current_target="$(readlink "${FALLBACK_PLUGIN_DIR}" || true)"
    if [[ "$current_target" != "$SCRIPT_DIR" ]]; then
      rm -f "${FALLBACK_PLUGIN_DIR}"
      ln -s "${SCRIPT_DIR}" "${FALLBACK_PLUGIN_DIR}"
    fi
  elif [[ -e "${FALLBACK_PLUGIN_DIR}" ]]; then
    if [[ "$(cd "${FALLBACK_PLUGIN_DIR}" && pwd)" != "${SCRIPT_DIR}" ]]; then
      rm -rf "${FALLBACK_PLUGIN_DIR}"
      ln -s "${SCRIPT_DIR}" "${FALLBACK_PLUGIN_DIR}"
    fi
  else
    ln -s "${SCRIPT_DIR}" "${FALLBACK_PLUGIN_DIR}"
  fi
  echo "  🔗 Linked ${FALLBACK_PLUGIN_DIR} -> ${SCRIPT_DIR}"
  echo "  💡 Tip: Install the Antigravity CLI ('agy') for plugin validation and CLI parity."
fi

# Step c: Check core and optional competition tools (non-blocking)
echo ""
echo "🔧 [3/6] Checking competition toolchain and optional utilities..."
check_opt_tool() {
  local bin="$1"
  local label="$2"
  local hint="$3"
  if command -v "$bin" >/dev/null 2>&1; then
    echo "  ✅ [OK]   ${label} ($(command -v "$bin"))"
  else
    echo "  ❌ [MISS] ${label} - install hint: ${hint}"
  fi
}

check_opt_tool "node" "Node.js (vibe_browser + capture_deck.mjs)" "brew install node  OR  https://nodejs.org/"
check_opt_tool "uv" "uv (Python backend + Playwright runner)" "curl -LsSf https://astral.sh/uv/install.sh | sh"
check_opt_tool "agents-cli" "agents-cli (Google ADK CLI)" "uv tool install google-agents-cli"
check_opt_tool "ffmpeg" "ffmpeg (demo video capture/transcode)" "brew install ffmpeg  OR  sudo apt-get install -y ffmpeg"
check_opt_tool "gh" "GitHub CLI (repo + GitHub Pages)" "brew install gh  OR  https://cli.github.com/"
check_opt_tool "gcloud" "Google Cloud SDK (Vertex / Cloud Run)" "https://cloud.google.com/sdk/docs/install"

# Check Chromium/Chrome binary availability (used by scripts/capture_deck.mjs)
chrome_bin=""
for candidate in google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$candidate" >/dev/null 2>&1; then
    chrome_bin="$(command -v "$candidate")"
    break
  fi
done
if [[ -z "$chrome_bin" && -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ]]; then
  chrome_bin="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
fi
if [[ -n "$chrome_bin" ]]; then
  echo "  ✅ [OK]   Chrome/Chromium binary (${chrome_bin})"
else
  echo "  ℹ️ [INFO] System Chrome/Chromium not on PATH (capture_deck.mjs will fall back to Playwright Chromium cache)"
fi

# Check Playwright availability (Node or Python) and Chromium cache without triggering downloads
playwright_cache_ok=0
for pw_dir in "${HOME}/.cache/ms-playwright" "${HOME}/Library/Caches/ms-playwright"; do
  if [[ -d "$pw_dir" ]] && compgen -G "${pw_dir}/chromium*" >/dev/null 2>&1; then
    playwright_cache_ok=1
    break
  fi
done

node_pw_ok=0
if command -v node >/dev/null 2>&1 && (node -e "require.resolve('playwright')" >/dev/null 2>&1 || node -e "require.resolve('playwright-core')" >/dev/null 2>&1); then
  node_pw_ok=1
fi

py_pw_ok=0
if command -v python3 >/dev/null 2>&1 && python3 -c "import playwright" >/dev/null 2>&1; then
  py_pw_ok=1
elif command -v playwright >/dev/null 2>&1; then
  py_pw_ok=1
fi

if [[ "$node_pw_ok" -eq 1 || "$py_pw_ok" -eq 1 ]]; then
  pw_runtimes=()
  [[ "$node_pw_ok" -eq 1 ]] && pw_runtimes+=("Node")
  [[ "$py_pw_ok" -eq 1 ]] && pw_runtimes+=("Python/CLI")
  echo "  ✅ [OK]   Playwright available (${pw_runtimes[*]})"
else
  echo "  ℹ️ [INFO] Playwright not preinstalled - optional fast /vibe-e2e hint: uv tool install playwright  OR  npm i -g playwright-core"
fi

if [[ "$playwright_cache_ok" -eq 1 ]]; then
  echo "  ✅ [OK]   Playwright Chromium cache detected"
else
  echo "  ℹ️ [INFO] Playwright Chromium cache not found - optional hint: npx playwright install chromium"
fi

# Step d: Pre-warm frontend craft stack (Alberta Civic + Tailwind v4 + icons/fonts) & Python uv/Playwright caches
echo ""
echo "⚡ [4/6] Pre-warming local frontend & backend package caches for fast Slice 1 builds..."
PREWARM_SCRIPT="${SCRIPT_DIR}/scripts/prewarm_cache.sh"
if [[ "$SKIP_PREWARM" -eq 1 ]]; then
  echo "  ⏭️ [SKIP] Skipped cache pre-warm (--skip-prewarm). Run '${PREWARM_SCRIPT}' before event day for instant offline installs."
elif [[ -x "$PREWARM_SCRIPT" ]]; then
  "$PREWARM_SCRIPT" || echo "  ⚠️ [WARN] Cache pre-warm finished with warnings (non-fatal)"
elif [[ -f "$PREWARM_SCRIPT" ]]; then
  bash "$PREWARM_SCRIPT" || echo "  ⚠️ [WARN] Cache pre-warm finished with warnings (non-fatal)"
else
  echo "  ⏭️ [SKIP] Missing prewarm helper script: ${PREWARM_SCRIPT}"
fi

# Step e: Best-effort optional official plugins (non-fatal)
echo ""
echo "🧩 [5/6] Optional companion Antigravity plugins..."
if command -v agy >/dev/null 2>&1; then
  for opt_plugin in gemini-api github; do
    if agy plugin list 2>/dev/null | grep -qw "${opt_plugin}"; then
      echo "  ✅ [OK]   ${opt_plugin} plugin already installed"
    else
      if agy plugin install "${opt_plugin}" >/dev/null 2>&1; then
        echo "  ✅ [OK]   Installed optional plugin: ${opt_plugin}"
      else
        echo "  ⏭️ [SKIP] Optional plugin '${opt_plugin}' not installed (offline or unavailable in marketplace; non-fatal)"
      fi
    fi
  done
else
  echo "  ⏭️ [SKIP] 'agy' CLI not found; skipping optional plugin installation."
fi

# Step f: Validate plugin and print pre-competition checklist
echo ""
echo "🛡️ [6/6] Validating ${PLUGIN_NAME} plugin..."
if command -v agy >/dev/null 2>&1; then
  agy plugin validate --strict "${SCRIPT_DIR}"
else
  echo "  ⏭️ [SKIP] 'agy' CLI not found; run 'agy plugin validate --strict ${SCRIPT_DIR}' after installing agy."
fi

if [[ "$SKIP_AUTH" -eq 0 ]]; then
  echo ""
  echo "🔑 Auth & Gemini model quick probe (pass --skip-auth to skip):"
  PROBE_SCRIPT="${SCRIPT_DIR}/scripts/probe_gemini_env.mjs"
  if command -v node >/dev/null 2>&1 && [[ -f "$PROBE_SCRIPT" ]]; then
    node "$PROBE_SCRIPT" --project-dir "${PWD}" || echo "  ℹ️ Note: Configure GEMINI_API_KEY or Vertex ADC before launching Live Mode."
  fi
  if [[ "$STAGE_MODE" -eq 0 ]] && command -v agents-cli >/dev/null 2>&1; then
    agents-cli info || echo "  ℹ️ Note: Run 'agents-cli info' after configuring GEMINI_API_KEY or Vertex ADC."
  fi
fi

if [[ "$STAGE_MODE" -eq 1 ]]; then
cat <<'EOF'

======================================================================
🏁 Vibe Games Pre-Flight Checklist (Fast Stage Setup)
======================================================================
  1. Confirm pre-installed Next.js stack (next, react, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge, @google/genai, zod).
  2. Probe working Gemini model: node scripts/probe_gemini_env.mjs --seed-stage65 --write-env .env.local
  3. Active chat model: confirm Medium effort and enable Turbo mode so parallel Track A/B builds and 5-way rubric reviews stay fast.
  4. Optional stage view: click [Vibe Games](sidecar://vibe-games-v2/christmas-stage/) for the unified 5-stage workshop, token tally, local server monitor, and manual stopwatch.
  5. Launch the unified workflow: run '/vibe-sprint <winning group & personas>' (Contract Lock + 5x rubric-judge -> Mock-First UI || Live Gemini Agent -> 6-way Audit & Polish -> Demo Hardening + docs/DEMO_SCRIPT.md).
  6. Stock-Antigravity backup: see STAGE_PLAYBOOK.md in this repo if plugins are disabled on the event machine.
======================================================================
EOF
else
cat <<'EOF'

======================================================================
🏁 Vibe Games Pre-Flight Checklist
======================================================================
  1. Target app repo: initialize git and configure 'git remote add origin <url>' if publishing later.
  2. Live credentials: verify GOOGLE_CLOUD_PROJECT (with Vertex ADC) or GEMINI_API_KEY is exported, plus 'gh auth status'.
  3. Active chat model: confirm Medium effort (not XHigh/Max) and enable Turbo mode (all 6 subagents declare model: inherit, and the 5-way rubric-judge panel defaults to flash inside run_workflow).
  4. Clean plugins: temporarily disable unrelated global documentation or indexing plugins before a live run so they do not inject extra files or links.
  5. Optional stage view: click [Vibe Games](sidecar://vibe-games-v2/christmas-stage/) (or toggle it in the Antigravity Hub side panel) for the unified 5-stage workshop, local server discovery, token tally, and manual stopwatch.
  6. Launch the unified workflow: run '/vibe-sprint <winning group & personas>' (optional standalone follow-ups outside the workflow: /vibe-e2e, /vibe-deploy-cloud-run, /vibe-deck-html).
======================================================================
EOF
fi
