#!/usr/bin/env bash
# Pre-warms local npm and uv caches (plus Playwright Chromium) with the
# Vibe Games Studio Alberta Civic frontend craft stack and Python ADK/E2E
# packages so Slice 1 installs cleanly and quickly even on slow event Wi-Fi.
set -euo pipefail

CACHE_ROOT="${VIBE_CACHE_DIR:-${HOME}/.cache/vibe-games-v2}"
FE_KIT_DIR="${CACHE_ROOT}/fe-kit"
STAGE65_KIT_DIR="${CACHE_ROOT}/stage65-kit"
PY_KIT_DIR="${CACHE_ROOT}/py-kit"

CHECK_ONLY=0
DO_FRONTEND=1
DO_STAGE65=1
DO_BACKEND=1
DO_PLAYWRIGHT_BROWSER=1

usage() {
  cat <<'EOF'
Usage: scripts/prewarm_cache.sh [OPTIONS]

Pre-warms local npm and uv caches for fast, offline-resilient Vibe Games builds:
  - Frontend & MCP App UI (npm): React 19, Vite, TypeScript, Tailwind CSS v4,
    lucide-react, recharts, mermaid, vite-plugin-singlefile,
    @modelcontextprotocol/ext-apps,
    @fontsource-variable/{public-sans,ibm-plex-sans,newsreader,jetbrains-mono},
    and MIT-licensed @abgov/design-tokens (Government of Alberta CSS/Sass tokens).
  - Stage65 Fallback (npm): Next.js, React 19, TypeScript, Tailwind CSS v4 +
    @tailwindcss/postcss, @google/genai, zod, framer-motion, lucide-react, clsx,
    tailwind-merge.
  - Backend, ADK 2.x, MCP & E2E (uv): fastapi, uvicorn, pydantic, python-dotenv,
    httpx, pytest, pytest-asyncio, nest-asyncio, mcp, fastmcp, google-genai,
    google-adk[gcp,otel-gcp], google-cloud-aiplatform[evaluation],
    google-cloud-logging, a2a-sdk[http-server], asyncpg, sqlalchemy,
    python-multipart, gcsfs, aiohttp, playwright, and Chromium.

Options:
  --check                  Read-only check of pre-warmed cache status (zero downloads)
  --frontend-only          Pre-warm only the 2h Vite frontend npm craft stack
  --stage65-only           Pre-warm only the stage65 Next.js + @google/genai npm stack
  --backend-only           Pre-warm only the Python uv + Playwright stack
  --skip-playwright-bin    Skip downloading the Playwright Chromium browser binary
  -h, --help               Show this help message and exit
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check)
      CHECK_ONLY=1
      shift
      ;;
    --frontend-only)
      DO_FRONTEND=1
      DO_STAGE65=0
      DO_BACKEND=0
      shift
      ;;
    --stage65-only)
      DO_FRONTEND=0
      DO_STAGE65=1
      DO_BACKEND=0
      shift
      ;;
    --backend-only)
      DO_FRONTEND=0
      DO_STAGE65=0
      DO_BACKEND=1
      shift
      ;;
    --skip-playwright-bin)
      DO_PLAYWRIGHT_BROWSER=0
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

has_playwright_chromium() {
  local pw_dir
  for pw_dir in "${HOME}/.cache/ms-playwright" "${HOME}/Library/Caches/ms-playwright"; do
    if [[ -d "$pw_dir" ]] && compgen -G "${pw_dir}/chromium*" >/dev/null 2>&1; then
      return 0
    fi
  done
  return 1
}

if [[ "$CHECK_ONLY" -eq 1 ]]; then
  echo "📦 Vibe Games Studio Cache Readiness (${CACHE_ROOT}):"
  if [[ -d "${FE_KIT_DIR}/node_modules/vite" && -d "${FE_KIT_DIR}/node_modules/lucide-react" && -d "${FE_KIT_DIR}/node_modules/@abgov/design-tokens" && -d "${FE_KIT_DIR}/node_modules/vite-plugin-singlefile" && -d "${FE_KIT_DIR}/node_modules/@modelcontextprotocol/ext-apps" ]]; then
    echo "  ✅ [WARM] Frontend & MCP App UI stack (React 19, Tailwind v4, lucide-react, mermaid, vite-plugin-singlefile, @modelcontextprotocol/ext-apps, @abgov/design-tokens)"
  else
    echo "  ⚠️ [COLD] Frontend & MCP App UI stack not pre-warmed (run scripts/prewarm_cache.sh)"
  fi
  if [[ -d "${STAGE65_KIT_DIR}/node_modules/next" && -d "${STAGE65_KIT_DIR}/node_modules/@tailwindcss/postcss" && -d "${STAGE65_KIT_DIR}/node_modules/@google/genai" ]]; then
    echo "  ✅ [WARM] Stage65 Next.js fallback stack (Next.js, React 19, Tailwind v4 + @tailwindcss/postcss, @google/genai, zod, framer-motion, lucide-react)"
  else
    echo "  ⚠️ [COLD] Stage65 Next.js fallback stack not pre-warmed (run scripts/prewarm_cache.sh --stage65-only)"
  fi
  if [[ -x "${PY_KIT_DIR}/.venv/bin/python" ]] && "${PY_KIT_DIR}/.venv/bin/python" -c "import fastapi, google.genai, google.adk, mcp, playwright" >/dev/null 2>&1; then
    echo "  ✅ [WARM] Python uv wheel cache (FastAPI, google-genai, google-adk, mcp/fastmcp, pytest, playwright)"
  else
    echo "  ⚠️ [COLD] Python uv wheel cache not pre-warmed (run scripts/prewarm_cache.sh)"
  fi
  if has_playwright_chromium; then
    echo "  ✅ [WARM] Playwright Chromium browser binary cached"
  else
    echo "  ⚠️ [COLD] Playwright Chromium binary not cached (run scripts/prewarm_cache.sh)"
  fi
  exit 0
fi

mkdir -p "${CACHE_ROOT}"

# 1. Pre-warm Frontend npm craft stack
if [[ "$DO_FRONTEND" -eq 1 ]]; then
  echo "🎨 Pre-warming Frontend Alberta Civic craft stack in ${FE_KIT_DIR}..."
  if ! command -v npm >/dev/null 2>&1; then
    echo "  ⚠️ [SKIP] npm not found on PATH; skipping frontend cache pre-warm."
  else
    mkdir -p "${FE_KIT_DIR}"
    cat > "${FE_KIT_DIR}/package.json" <<'EOF'
{
  "name": "vibe-games-v2-fe-kit-cache",
  "private": true,
  "version": "2.1.0",
  "description": "Pre-warmed offline npm cache kit for Vibe Games Studio (Alberta Civic craft stack)",
  "dependencies": {
    "@abgov/design-tokens": "latest",
    "@fontsource-variable/ibm-plex-sans": "latest",
    "@fontsource-variable/jetbrains-mono": "latest",
    "@fontsource-variable/newsreader": "latest",
    "@fontsource-variable/public-sans": "latest",
    "@modelcontextprotocol/ext-apps": "latest",
    "lucide-react": "latest",
    "mermaid": "latest",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "recharts": "latest"
  },
  "devDependencies": {
    "@tailwindcss/vite": "latest",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.7.0",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.7.0",
    "vite": "^6.0.0",
    "vite-plugin-singlefile": "latest"
  }
}
EOF
    if npm --prefix "${FE_KIT_DIR}" install --prefer-offline --no-audit --no-fund || npm --prefix "${FE_KIT_DIR}" install --prefer-offline --no-audit --no-fund --legacy-peer-deps; then
      if [[ -d "${FE_KIT_DIR}/node_modules/vite" && -d "${FE_KIT_DIR}/node_modules/vite-plugin-singlefile" && -d "${FE_KIT_DIR}/node_modules/@modelcontextprotocol/ext-apps" ]]; then
        echo "  ✅ [OK]   Frontend + MCP App UI craft stack cached (probe_gemini_env.mjs --seed-polyglot can now hardlink frontend & mcp_ui in <1s)"
      else
        echo "  ⚠️ [WARN] Frontend cache installed but missing expected Vite/MCP UI packages in ${FE_KIT_DIR}/node_modules"
      fi
    else
      echo "  ⚠️ [WARN] Frontend npm pre-warm encountered an error (offline or registry hiccup; non-fatal)"
    fi
  fi
fi

# 1b. Pre-warm Stage65 Next.js + Tailwind v4 + @google/genai npm stack
if [[ "$DO_STAGE65" -eq 1 ]]; then
  echo "⚡ Pre-warming Stage65 Next.js + Tailwind v4 + @google/genai stack in ${STAGE65_KIT_DIR}..."
  if ! command -v npm >/dev/null 2>&1; then
    echo "  ⚠️ [SKIP] npm not found on PATH; skipping stage65 cache pre-warm."
  else
    mkdir -p "${STAGE65_KIT_DIR}"
    cat > "${STAGE65_KIT_DIR}/package.json" <<'EOF'
{
  "name": "vibe-games-v2-stage65-kit-cache",
  "private": true,
  "version": "2.2.0",
  "description": "Pre-warmed offline npm cache kit for Vibe Games stage65 (Next.js App Router + Tailwind v4 + @google/genai + zod + framer-motion)",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "@google/genai": "latest",
    "clsx": "latest",
    "framer-motion": "latest",
    "lucide-react": "latest",
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tailwind-merge": "latest",
    "zod": "latest"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4.0.0",
    "@types/node": "^22.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.7.0"
  }
}
EOF
    if npm --prefix "${STAGE65_KIT_DIR}" install --prefer-offline --no-audit --no-fund; then
      echo "  ✅ [OK]   Stage65 Next.js stack cached (Phase 0 can now hardlink node_modules before probing Gemini/Vertex)"
    else
      echo "  ⚠️ [WARN] Stage65 npm pre-warm encountered an error (offline or registry hiccup; non-fatal)"
    fi
  fi
fi

# 2. Pre-warm Python backend + ADK + Playwright uv wheel cache
if [[ "$DO_BACKEND" -eq 1 ]]; then
  echo "🐍 Pre-warming Python FastAPI, Gemini 4 / ADK, and Playwright wheel cache in ${PY_KIT_DIR}..."
  if ! command -v uv >/dev/null 2>&1; then
    echo "  ⚠️ [SKIP] uv not found on PATH; skipping Python wheel pre-warm."
  else
    mkdir -p "${PY_KIT_DIR}"
    if [[ ! -d "${PY_KIT_DIR}/.venv" ]]; then
      uv venv "${PY_KIT_DIR}/.venv" --quiet || true
    fi
    if [[ -x "${PY_KIT_DIR}/.venv/bin/python" ]]; then
      if uv pip install --python "${PY_KIT_DIR}/.venv/bin/python" \
        fastapi "uvicorn[standard]" pydantic python-dotenv httpx pytest pytest-asyncio nest-asyncio \
        mcp fastmcp google-genai "google-adk[gcp,otel-gcp]" "google-cloud-aiplatform[evaluation]" \
        google-cloud-logging "a2a-sdk[http-server]" asyncpg sqlalchemy python-multipart \
        gcsfs aiohttp playwright; then
        echo "  ✅ [OK]   Python uv wheel cache warmed (FastAPI, ADK, mcp/fastmcp, agents-cli Cloud Run/eval deps, pytest, playwright)"
      else
        echo "  ⚠️ [WARN] Full agents-cli + ADK wheel pre-warm hit an error; retrying core FastAPI + ADK + MCP + Playwright set..."
        uv pip install --python "${PY_KIT_DIR}/.venv/bin/python" \
          fastapi "uvicorn[standard]" pydantic python-dotenv httpx pytest mcp fastmcp google-genai google-adk playwright || true
      fi

      if [[ "$DO_PLAYWRIGHT_BROWSER" -eq 1 ]]; then
        if has_playwright_chromium; then
          echo "  ✅ [OK]   Playwright Chromium binary already cached"
        elif [[ -x "${PY_KIT_DIR}/.venv/bin/playwright" ]]; then
          echo "  🌐 Installing Playwright Chromium binary for fast /vibe-e2e and DOM checks..."
          if "${PY_KIT_DIR}/.venv/bin/playwright" install chromium; then
            echo "  ✅ [OK]   Playwright Chromium binary cached"
          else
            echo "  ⚠️ [WARN] Playwright Chromium install failed (non-fatal; run 'playwright install chromium' when online)"
          fi
        fi
      fi
    fi
  fi
fi

echo "🏁 Cache pre-warm complete. Run 'scripts/prewarm_cache.sh --check' anytime to verify readiness."
