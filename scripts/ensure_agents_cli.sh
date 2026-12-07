#!/usr/bin/env bash
# Clean-room, idempotent bootstrap for the public google/agents-cli toolchain.
# Compatible with macOS (bash 3.2+) and Linux.
#
# Ensures:
#   1. Node.js / npx and uv / uvx are available (asks before system installs)
#   2. All 7 public google-agents-cli-* skills exist in AGENTS_SKILLS_DIR
#      (default: $HOME/.agents/skills)
#   3. The agents-cli binary (or its google-agents-cli alias) is installed on PATH
#      NOTE: The console script name is `agents-cli` / `google-agents-cli`, NOT `agents`.
#   4. Optional non-fatal `agents-cli info` auth/config summary check
#
# Flags:
#   --yes, -y     Set CONFIRM_INSTALL=1 to allow unattended package installs
#   --skip-auth   Skip post-install `agents-cli info` check (sets SKIP_AUTH=1)
#   -h, --help    Show usage and exit
#
# Environment variables:
#   CONFIRM_INSTALL=1   Allow unattended Node.js / uv installs
#   SKIP_AUTH=1         Skip post-install `agents-cli info` check
#   AGENTS_SKILLS_DIR   Override target skills directory (default: $HOME/.agents/skills)
#
# Exit codes:
#   0 = toolchain ready
#   1 = installation failed
#   2 = base dependency missing without CONFIRM_INSTALL=1, or invalid CLI flag
set -euo pipefail

CONFIRM_INSTALL="${CONFIRM_INSTALL:-0}"
SKIP_AUTH="${SKIP_AUTH:-0}"
AGENTS_SKILLS_DIR="${AGENTS_SKILLS_DIR:-${HOME}/.agents/skills}"
UV_INSTALL_URL="https://astral.sh/uv/install.sh"
ORIG_PATH="${PATH}"

REQUIRED_SKILLS=(
  google-agents-cli-workflow
  google-agents-cli-adk-code
  google-agents-cli-scaffold
  google-agents-cli-eval
  google-agents-cli-deploy
  google-agents-cli-publish
  google-agents-cli-observability
)

# Console binary names provided by the google-agents-cli package.
# The binary is `agents-cli` (with alias `google-agents-cli`), NOT `agents`.
CLI_CANDIDATES=(
  agents-cli
  google-agents-cli
)

usage() {
  cat <<'EOF'
Usage: ensure_agents_cli.sh [--yes|-y] [--skip-auth] [-h|--help]

Idempotent macOS + Linux bootstrap for Node.js (npx), uv (uvx), the 7 public
google-agents-cli-* skills, and the agents-cli binary.

Options:
  --yes, -y     Allow unattended installs of missing Node.js / uv (CONFIRM_INSTALL=1)
  --skip-auth   Skip the post-install `agents-cli info` check (SKIP_AUTH=1)
  -h, --help    Show this help message and exit

Environment overrides:
  CONFIRM_INSTALL=1   Same as --yes
  SKIP_AUTH=1         Same as --skip-auth
  AGENTS_SKILLS_DIR   Skills directory to inspect (default: $HOME/.agents/skills)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes|-y)
      CONFIRM_INSTALL=1
      shift
      ;;
    --skip-auth)
      SKIP_AUTH=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option '$1'" >&2
      usage >&2
      exit 2
      ;;
  esac
done

log_step() {
  echo "  🔹 $*"
}

prepend_path_if_dir() {
  local dir="$1"
  if [[ -d "${dir}" ]]; then
    case ":${PATH}:" in
      *":${dir}:"*) ;;
      *) export PATH="${dir}:${PATH}" ;;
    esac
  fi
}

print_manual_instructions() {
  cat <<EOF

Manual installation instructions (macOS and Linux):
  1. Node.js (provides node and npx):
     - macOS:  brew install node   (or download from https://nodejs.org)
     - Linux:  sudo apt-get update && sudo apt-get install -y nodejs npm
               (or: sudo dnf install -y nodejs npm, or install via nvm)
  2. uv (provides uv and uvx):
     - macOS / Linux:  curl -LsSf ${UV_INSTALL_URL} | sh
     - Ensure ~/.local/bin is on PATH
  3. Public google-agents-cli-* skills:
     - npx --yes skills add google/agents-cli -g -y
       (fallback: uvx google-agents-cli setup)
  4. agents-cli binary (named 'agents-cli' / 'google-agents-cli', NOT 'agents'):
     - uv tool install google-agents-cli

Or re-run this script with --yes (or CONFIRM_INSTALL=1) to install missing base deps.
EOF
}

abort_missing_confirm() {
  local missing="$1"
  echo "❌ Error: ${missing} is missing and CONFIRM_INSTALL=1 is not set." >&2
  echo "⚠️ Refusing to install system packages without explicit confirmation." >&2
  print_manual_instructions >&2
  exit 2
}

abort_error() {
  echo "❌ Error: $1" >&2
  print_manual_instructions >&2
  exit 1
}

# Prepend common user bin directories so already-installed uv/agents-cli are found.
prepend_path_if_dir "${HOME}/.local/bin"
prepend_path_if_dir "${HOME}/.cargo/bin"

# --- Step 1: Node.js / npx ---------------------------------------------------

ensure_node_and_npx() {
  if command -v node >/dev/null 2>&1 && command -v npx >/dev/null 2>&1; then
    log_step "node and npx available ($(command -v npx))"
    return 0
  fi

  if [[ "${CONFIRM_INSTALL}" != "1" ]]; then
    abort_missing_confirm "Node.js / npx"
  fi

  log_step "Node.js / npx missing; installing..."
  if command -v brew >/dev/null 2>&1; then
    log_step "installing Node.js via Homebrew (brew install node)"
    brew install node || true
  elif command -v apt-get >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
    log_step "installing Node.js via passwordless apt-get"
    sudo -n apt-get update -y && sudo -n apt-get install -y nodejs npm || true
  elif command -v dnf >/dev/null 2>&1 && sudo -n true 2>/dev/null; then
    log_step "installing Node.js via passwordless dnf"
    sudo -n dnf install -y nodejs npm || true
  fi

  if ! (command -v node >/dev/null 2>&1 && command -v npx >/dev/null 2>&1); then
    log_step "installing Node.js LTS via nvm (no sudo required)"
    curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash || true
    local nvm_dir="${NVM_DIR:-}"
    if [[ -z "${nvm_dir}" ]]; then
      if [[ -n "${XDG_CONFIG_HOME:-}" ]]; then
        nvm_dir="${XDG_CONFIG_HOME}/nvm"
      else
        nvm_dir="${HOME}/.nvm"
      fi
    fi
    (
      set +u
      export NVM_DIR="${nvm_dir}"
      if [[ -s "${NVM_DIR}/nvm.sh" ]]; then
        # shellcheck source=/dev/null
        . "${NVM_DIR}/nvm.sh"
        nvm install --lts
      fi
    ) || true

    local node_bin
    for node_bin in "${nvm_dir}"/versions/node/*/bin; do
      prepend_path_if_dir "${node_bin}"
    done
  fi

  if command -v node >/dev/null 2>&1 && command -v npx >/dev/null 2>&1; then
    log_step "node and npx ready ($(command -v npx))"
    return 0
  fi
  abort_error "failed to install Node.js / npx automatically"
}

# --- Step 2: uv / uvx --------------------------------------------------------

ensure_uv_and_uvx() {
  if command -v uv >/dev/null 2>&1 && command -v uvx >/dev/null 2>&1; then
    log_step "uv and uvx available ($(command -v uv))"
    return 0
  fi

  if [[ "${CONFIRM_INSTALL}" != "1" ]]; then
    abort_missing_confirm "uv / uvx"
  fi

  log_step "uv / uvx missing; installing from ${UV_INSTALL_URL}"
  curl -LsSf "${UV_INSTALL_URL}" | sh || true
  prepend_path_if_dir "${HOME}/.local/bin"
  prepend_path_if_dir "${HOME}/.cargo/bin"

  if command -v uv >/dev/null 2>&1 && command -v uvx >/dev/null 2>&1; then
    log_step "uv and uvx ready ($(command -v uv))"
    return 0
  fi
  abort_error "failed to install uv / uvx automatically"
}

ensure_node_and_npx
ensure_uv_and_uvx

# --- Step 3: Public google-agents-cli-* skills -------------------------------

dir_has_all_skills() {
  local target_dir="$1"
  local skill
  for skill in "${REQUIRED_SKILLS[@]}"; do
    if [[ ! -f "${target_dir}/${skill}/SKILL.md" ]]; then
      return 1
    fi
  done
  return 0
}

find_installed_skills_dir() {
  local candidates=(
    "${AGENTS_SKILLS_DIR}"
    "${HOME}/.agents/skills"
    ".agents/skills"
    "${HOME}/.gemini/config/skills"
    "${HOME}/.gemini/skills"
    "${HOME}/.gemini/antigravity-ide/skills"
    "${HOME}/.claude/skills"
    "${HOME}/.cursor/skills"
  )
  local d
  for d in "${candidates[@]}"; do
    if [[ -n "${d}" && -d "${d}" ]] && dir_has_all_skills "${d}"; then
      echo "${d}"
      return 0
    fi
  done
  return 1
}

skills_dir="$(find_installed_skills_dir || true)"
if [[ -n "${skills_dir}" ]]; then
  log_step "all 7 google-agents-cli-* skills present in ${skills_dir}"
else
  log_step "installing google-agents-cli-* skills via npx --yes skills add google/agents-cli -g -y"
  npx --yes skills add google/agents-cli -g -y </dev/null || true
  skills_dir="$(find_installed_skills_dir || true)"

  if [[ -z "${skills_dir}" ]]; then
    log_step "falling back to uvx google-agents-cli setup"
    uvx google-agents-cli setup </dev/null || true
    skills_dir="$(find_installed_skills_dir || true)"
  fi

  if [[ -z "${skills_dir}" ]]; then
    abort_error "required google-agents-cli-* skills are still missing from ${AGENTS_SKILLS_DIR}"
  fi
  log_step "installed google-agents-cli-* skills in ${skills_dir}"
fi

# --- Step 4: agents-cli binary (NOT `agents`) --------------------------------

resolve_agents_cli() {
  local bin
  for bin in "${CLI_CANDIDATES[@]}"; do
    if command -v "${bin}" >/dev/null 2>&1; then
      command -v "${bin}"
      return 0
    fi
    if [[ -x "${HOME}/.local/bin/${bin}" ]]; then
      echo "${HOME}/.local/bin/${bin}"
      return 0
    fi
  done
  return 1
}

cli_path="$(resolve_agents_cli || true)"
if [[ -n "${cli_path}" ]]; then
  log_step "agents-cli ready (${cli_path})"
else
  log_step "installing google-agents-cli via uv tool install google-agents-cli"
  uv tool install google-agents-cli || true
  prepend_path_if_dir "${HOME}/.local/bin"
  cli_path="$(resolve_agents_cli || true)"
  if [[ -z "${cli_path}" ]]; then
    abort_error "agents-cli (or google-agents-cli; note the binary is not named 'agents') not found after install"
  fi
  log_step "installed agents-cli (${cli_path})"
fi

# --- Step 5: Optional non-fatal auth / info summary --------------------------

if [[ "${SKIP_AUTH}" == "1" ]]; then
  log_step "skipping auth check (--skip-auth / SKIP_AUTH=1)"
else
  log_step "running non-fatal auth summary check (${cli_path} info)"
  if "${cli_path}" info; then
    log_step "agents-cli info check completed"
  else
    log_step "agents-cli info returned non-zero (auth not yet configured; set GEMINI_API_KEY or Vertex ADC)"
  fi
fi

cli_name="$(basename "${cli_path}")"
path_note=""
if ! (PATH="${ORIG_PATH}" command -v "${cli_name}" >/dev/null 2>&1); then
  path_note=" (add \$HOME/.local/bin to PATH in new shells)"
fi

echo "✅ OK: toolchain ready (skills: ${skills_dir}, cli: ${cli_name}${path_note})"
