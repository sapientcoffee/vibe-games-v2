#!/usr/bin/env bash
# Lightweight read-only SessionStart environment check for vibe-games-v2.
# Never installs packages. Pure bash 3.2+ (<150ms) emitting valid camelCase JSON.
set -uo pipefail

# Safely consume stdin JSON if piped (without hanging on an interactive tty)
stdin_data=""
if [ ! -t 0 ]; then
  IFS= read -r -d '' stdin_data || true
fi

# Extract optional "cwd" field from SessionStart JSON payload
hook_cwd=""
if [[ "$stdin_data" =~ \"cwd\"[[:space:]]*:[[:space:]]*\"([^\"]+)\" ]]; then
  hook_cwd="${BASH_REMATCH[1]}"
  hook_cwd="${hook_cwd//\\\//\/}"
fi

# 1. Check core prereq: agents-cli (or google-agents-cli)
has_agents_cli=0
if command -v agents-cli >/dev/null 2>&1 || command -v google-agents-cli >/dev/null 2>&1 || \
   [[ -x "${HOME}/.local/bin/agents-cli" ]] || [[ -x "${HOME}/.local/bin/google-agents-cli" ]]; then
  has_agents_cli=1
fi

# 2. Check core prereq: 7 official google-agents-cli-* skills (including google-agents-cli-workflow/SKILL.md)
has_workflow_skill=0
seen_list="|"
skill_count=0
skill_roots=("${HOME}/.agents/skills")
if [[ -n "$hook_cwd" && "$hook_cwd/.agents/skills" != "${HOME}/.agents/skills" ]]; then
  skill_roots+=("${hook_cwd}/.agents/skills")
fi

shopt -s nullglob
for root in "${skill_roots[@]}"; do
  [[ -d "$root" ]] || continue
  if [[ -f "${root}/google-agents-cli-workflow/SKILL.md" ]]; then
    has_workflow_skill=1
  fi
  for skill_file in "${root}"/google-agents-cli-*/SKILL.md; do
    [[ -f "$skill_file" ]] || continue
    skill_dir="${skill_file%/SKILL.md}"
    skill_name="${skill_dir##*/}"
    if [[ "$seen_list" != *"|${skill_name}|"* ]]; then
      seen_list="${seen_list}${skill_name}|"
      skill_count=$((skill_count + 1))
    fi
  done
done
shopt -u nullglob

core_skills_ok=0
if [[ "$has_workflow_skill" -eq 1 && "$skill_count" -ge 7 ]]; then
  core_skills_ok=1
fi

# 3. Check supporting CLI: agy (used for `agy plugin validate --strict` and MCP App installs)
has_agy=0
if command -v agy >/dev/null 2>&1 || [[ -x "${HOME}/.local/bin/agy" ]]; then
  has_agy=1
fi

# Happy path: all core prereqs present -> silent no-op JSON
if [[ "$has_agents_cli" -eq 1 && "$core_skills_ok" -eq 1 && "$has_agy" -eq 1 ]]; then
  printf '{}\n'
  exit 0
fi

# Build diagnostic list of missing core and supporting tools
missing_items=()
if [[ "$has_agents_cli" -eq 0 ]]; then
  missing_items+=("agents-cli (google-agents-cli)")
fi
if [[ "$core_skills_ok" -eq 0 ]]; then
  if [[ "$has_workflow_skill" -eq 0 ]]; then
    missing_items+=("google-agents-cli-* skills (${skill_count}/7 found; google-agents-cli-workflow/SKILL.md missing in ~/.agents/skills/)")
  else
    missing_items+=("google-agents-cli-* skills (${skill_count}/7 found in ~/.agents/skills/)")
  fi
fi
if [[ "$has_agy" -eq 0 ]]; then
  missing_items+=("agy CLI (needed for 'agy plugin validate --strict' on Slice 4 MCP App)")
fi

# Supporting tools reported in diagnostic output when core prereqs are missing
if ! command -v uv >/dev/null 2>&1 || ! command -v uvx >/dev/null 2>&1; then
  missing_items+=("uv/uvx")
fi
if ! command -v node >/dev/null 2>&1 || ! command -v npx >/dev/null 2>&1; then
  missing_items+=("node/npx")
fi
if ! command -v gh >/dev/null 2>&1; then
  missing_items+=("gh (GitHub CLI)")
fi

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/\\r}"
  s="${s//$'\t'/\\t}"
  printf '%s' "$s"
}

missing_csv=""
missing_md=""
for item in "${missing_items[@]}"; do
  if [[ -z "$missing_csv" ]]; then
    missing_csv="$item"
  else
    missing_csv="${missing_csv}, ${item}"
  fi
  missing_md="${missing_md}"$'\n'"- ${item}"
done

sys_msg="Vibe Games Studio environment check found missing prerequisites: ${missing_csv}. Do not auto-install packages from this hook; instruct the user to run /vibe-bootstrap (or ./bootstrap.sh from the vibe-games-v2 plugin directory) before building ADK agents or running E2E verification."
user_md="**Vibe Games Studio setup required**"$'\n\n'"Missing prerequisites detected:${missing_md}"$'\n\n'"Run \`/vibe-bootstrap\` to install and verify the Vibe Games toolchain."

printf '{"injectSteps":[{"systemMessage":{"systemMessage":"%s","metadata":{"user_markdown":"%s"}}}]}\n' \
  "$(json_escape "$sys_msg")" \
  "$(json_escape "$user_md")"
exit 0
