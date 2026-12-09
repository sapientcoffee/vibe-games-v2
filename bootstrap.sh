#!/usr/bin/env bash
# One-command idempotent fresh-machine installer for the vibe-games-v2 AGY plugin.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_NAME="vibe-games-v2"
FALLBACK_PLUGIN_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_NAME}"

AUTO_YES=0
SKIP_AUTH=0
SKIP_PREWARM=0
SKIP_PLUGIN_INSTALL=0
STAGE_MODE=0
NODE_ONLY_MODE=0

usage() {
  cat <<'EOF'
Usage: ./bootstrap.sh [OPTIONS]

Idempotent installer for the Vibe Games Studio (vibe-games-v2) Antigravity plugin.

Options:
  --stage                Full ADK 2.x + MCP App + Frontend competition stage setup
                         (installs agents-cli + 7 skills and warms FE_KIT + PY_KIT caches)
  --node-only            Fast (<10s) legacy Node-only setup for Next.js + @google/genai
                         laptops (skips Python/uv/ADK/cache downloads)
  --yes, -y              Auto-confirm base dependency installs (sets CONFIRM_INSTALL=1)
  --skip-plugin-install  Skip 'agy plugin install' (auto-detected when already installed as an AGY plugin)
  --skip-auth            Skip interactive auth checks and pass --skip-auth through
  --skip-prewarm         Skip pre-warming frontend npm & Python uv package caches
  -h, --help             Show this help message and exit
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --stage)
      STAGE_MODE=1
      shift
      ;;
    --node-only)
      NODE_ONLY_MODE=1
      SKIP_PREWARM=1
      shift
      ;;
    --yes|-y)
      AUTO_YES=1
      shift
      ;;
    --skip-plugin-install)
      SKIP_PLUGIN_INSTALL=1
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

if [[ "$NODE_ONLY_MODE" -eq 1 ]]; then
  echo "🚀 ==> Vibe Games Studio (vibe-games-v2) FAST NODE-ONLY BOOTSTRAP (legacy Next.js fallback)"
elif [[ "$STAGE_MODE" -eq 1 ]]; then
  echo "🚀 ==> Vibe Games Studio (vibe-games-v2) STAGE BOOTSTRAP (ADK 2.x + SEP-1865 MCP App + Frontend)"
else
  echo "🚀 ==> Vibe Games Studio (vibe-games-v2) bootstrap"
fi

# Step a: Ensure node/npx, uv/uvx, agents-cli, and the 7 google-agents-cli-* skills
echo ""
if [[ "$NODE_ONLY_MODE" -eq 1 ]]; then
  echo "⏭️ [1/6] Node-only mode: skipping Python uv / google-agents-cli setup (Next.js + @google/genai ready)."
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

# Step b: Install this plugin into Antigravity (skip cleanly if already running from an installed AGY plugin dir)
echo ""
echo "🔌 [2/6] Verifying ${PLUGIN_NAME} Antigravity plugin installation..."
if [[ "$SKIP_PLUGIN_INSTALL" -eq 1 || "$SCRIPT_DIR" == "${HOME}/.gemini/"* ]]; then
  echo "  ✅ [OK]   Running from installed Antigravity plugin (${SCRIPT_DIR}); skipping self-install"
elif command -v agy >/dev/null 2>&1; then
  if agy plugin list 2>/dev/null | grep -qw "${PLUGIN_NAME}"; then
    echo "  ✅ [OK]   ${PLUGIN_NAME} already registered in Antigravity"
  else
    agy plugin install "${SCRIPT_DIR}"
  fi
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

check_opt_tool "node" "Node.js (vibe_browser + Frontend + MCP App UI)" "brew install node  OR  https://nodejs.org/"
check_opt_tool "uv" "uv (Python backend + ADK 2.x + MCP + Playwright)" "curl -LsSf https://astral.sh/uv/install.sh | sh"
check_opt_tool "agents-cli" "agents-cli (Google ADK CLI)" "uv tool install google-agents-cli"
check_opt_tool "agy" "agy CLI (plugin validate + live MCP App install)" "Install Antigravity CLI"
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

# Step d: Pre-warm frontend + MCP App UI (fe-kit) & Python uv/ADK/Playwright (py-kit) caches
echo ""
echo "⚡ [4/6] Pre-warming polyglot caches (frontend, mcp_ui, and Python uv) for <1s Wave 1 hardlinks..."
PREWARM_SCRIPT="${SCRIPT_DIR}/scripts/prewarm_cache.sh"
if [[ "$SKIP_PREWARM" -eq 1 ]]; then
  echo "  ⏭️ [SKIP] Skipped cache pre-warm (--skip-prewarm). Run '${PREWARM_SCRIPT}' before event day for instant <1s hardlinked installs."
elif [[ -x "$PREWARM_SCRIPT" ]]; then
  "$PREWARM_SCRIPT" || echo "  ⚠️ [WARN] Cache pre-warm finished with warnings (non-fatal)"
  "$PREWARM_SCRIPT" --check || true
elif [[ -f "$PREWARM_SCRIPT" ]]; then
  bash "$PREWARM_SCRIPT" || echo "  ⚠️ [WARN] Cache pre-warm finished with warnings (non-fatal)"
  bash "$PREWARM_SCRIPT" --check || true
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
  if [[ "$NODE_ONLY_MODE" -eq 0 ]] && command -v agents-cli >/dev/null 2>&1; then
    agents-cli info || echo "  ℹ️ Note: Run 'agents-cli info' after configuring GEMINI_API_KEY or Vertex ADC."
  fi
fi

if [[ "$NODE_ONLY_MODE" -eq 1 ]]; then
cat <<'EOF'

======================================================================
🏁 Vibe Games Pre-Flight Checklist (Legacy Node-Only Fallback)
======================================================================
  1. Confirm pre-installed Next.js stack (next, react, tailwindcss, lucide-react, framer-motion, clsx, tailwind-merge, @google/genai, zod).
  2. Probe working Gemini model: node scripts/probe_gemini_env.mjs --seed-stage65 --write-env .env.local
  3. Active chat model: confirm Medium effort and enable Turbo mode so parallel Track A/B builds and 5-way rubric reviews stay fast.
  4. Optional stage view: click [Vibe Games](sidecar://vibe-games-v2/christmas-stage/) for the unified 5-stage workshop, token tally, local server monitor, and manual stopwatch.
  5. Launch fallback workflow: run '/vibe-sprint <winning group & personas>' with architecture_track='nextjs_genai'.
  6. Stock-Antigravity backup: see STAGE_PLAYBOOK.md in this repo if plugins are disabled on the event machine.
======================================================================
EOF
else
cat <<'EOF'

======================================================================
🏁 Vibe Games Pre-Flight Checklist (Default 4-Slice ADK 2.x + MCP App)
======================================================================
  1. Target app repo: initialize git and configure 'git remote add origin <url>' if publishing later.
  2. Live credentials: verify GOOGLE_CLOUD_PROJECT (with Vertex ADC) or GEMINI_API_KEY is exported, plus 'gh auth status'.
  3. Active chat model: select your primary flagship model and enable Turbo mode.
  4. Clean plugins: temporarily disable unrelated global documentation or indexing plugins before a live run so they do not inject extra files or links.
  5. Optional stage view: click [Vibe Games](sidecar://vibe-games-v2/christmas-stage/) for the stage monitor, live 3-server discovery (:3000, :8000, :8081), token tally, and manual stopwatch.
  6. Launch the fast-demo workflow: run '/vibe-sprint <use case & personas>' (Lean Contract Lock -> HITL Plan Review Gate -> 4 parallel slices backend/:8000 || alberta-direct/:8081 || frontend/:3000 [Demo + Live] || alberta-gov-plugin/ ui:// -> Interactive Testing Checkpoint -> on-demand FEEDBACK.md Polish).
======================================================================
EOF
fi
