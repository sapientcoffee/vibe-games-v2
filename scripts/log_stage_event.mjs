#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_EVENTS_BYTES = 262144; // ~256 KB trim threshold
const TRIM_KEEP_LINES = 200;
const MAX_ACTIVITY_LEN = 52;
const MAX_DETAIL_LEN = 140;
const VALID_STAGES = new Set(['ideate', 'plan', 'build', 'e2e', 'deck']);

const DECK_KEYWORDS = [
  'vibe-deck-html',
  'docs/deck',
  'deck-template',
  'capture_deck',
  'github pages',
  'gh-pages',
  'pitch deck',
  'demo_script',
  'stage-demo',
  'demo hardening',
  '6-min cue card',
  'stage demo verifier',
];

const E2E_KEYWORDS = [
  'vibe-e2e',
  'vibe_browser',
  'ui-polish',
  'targeted polish',
  'docs/feedback.md',
  'feedback.md',
  'dom-audit',
  'capture_ui_audit',
  'playwright',
  'agents-cli eval',
  'eval run',
  'run_local_tests',
  'md2html',
  '05_walkthrough',
  'docs/evidence',
  'pytest',
  'vitest',
  'cypress',
];

const PLAN_KEYWORDS = [
  '/plan',
  'agent-architect',
  'architect-spec-writer',
  'lean contract lock',
  'plan_review',
  'plan review gate',
  '.vibe-plan-checkpoint',
  'state_contract.json',
  '03_spec',
  '03b_design',
  'docs/spec.md',
  'design.md',
  'docs/slices.md',
  '04_slices',
  '03_prd',
  '05_plan',
  'stitch-ref',
];

const IDEATE_KEYWORDS = [
  'grill-me',
  'vibe-brief',
  'vibe-sprint',
  '01_brief',
  '02_cuj',
];

const BUILD_KEYWORDS = [
  'vibe-ui-goa',
  'vibe-mcp-app',
  'vibe-voice-live',
  'vibe-adk-agent',
  'vibe-deploy-cloud-run',
  'polyglot_adk_mcp',
  'alberta-direct',
  'alberta-gov-plugin',
  'alberta-civic',
  'goa-brand',
  'verify_mcp_plugin',
  'smoke_test_adk_agent',
  'mcp_server.py',
  'adk web',
  'fastapi_state',
  'adk_agent',
  'citizen_portal',
  'mcp_app_plugin',
  'prewarm_cache',
  'npm run build',
  'npm run dev',
  'frontend',
  'backend',
  'vite',
  'uvicorn',
  'fastapi',
  'dockerfile',
  'slice 1',
  'slice 2',
  'slice 3',
  'slice 4',
  'slice 5',
  'live_preview',
  'gemini-4-neon',
  'gemini-4-hydrogen',
];

const SUBAGENT_STAGE_MAP = {
  'research': 'ideate',
  'agent-architect': 'plan',
  'architect-spec-writer': 'plan',
  'ui-polish': 'e2e',
  'stage-demo-verifier': 'deck',
};

const WRITE_TOOLS = new Set([
  'write_file',
  'edit_file',
  'write_to_file',
  'replace_file_content',
  'multi_replace_file_content',
]);

const READ_TOOLS = new Set([
  'read_file',
  'view_file',
  'grep_search',
  'find_by_name',
  'list_dir',
]);

function truncate(str, maxLen = MAX_ACTIVITY_LEN) {
  const clean = String(str || '')
    .replace(/\u2014/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, Math.max(0, maxLen - 3)).trimEnd() + '...';
}

function normalizeArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'object' && !Array.isArray(rawArgs)) return rawArgs;
  if (typeof rawArgs === 'string') {
    try {
      const parsed = JSON.parse(rawArgs);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return { raw: rawArgs };
    }
  }
  return {};
}

function matchesAny(haystack, keywords) {
  if (!haystack) return false;
  for (const kw of keywords) {
    if (haystack.includes(kw)) return true;
  }
  return false;
}

function extractTargetPath(args) {
  const candidate =
    args.Path ||
    args.path ||
    args.TargetFile ||
    args.target_file ||
    args.AbsolutePath ||
    args.DirectoryPath ||
    args.file ||
    args.File ||
    '';
  return typeof candidate === 'string' ? candidate.trim() : '';
}

function detectStageFromText(text, includeBuildKeywords = true) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;
  if (matchesAny(lower, DECK_KEYWORDS)) return 'deck';
  if (matchesAny(lower, E2E_KEYWORDS)) return 'e2e';
  if (matchesAny(lower, PLAN_KEYWORDS)) return 'plan';
  if (matchesAny(lower, IDEATE_KEYWORDS)) return 'ideate';
  if (includeBuildKeywords && matchesAny(lower, BUILD_KEYWORDS)) return 'build';
  return null;
}

function detectStageFromPath(filePath, isWrite) {
  if (!filePath) return null;
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  const fromKeywords = detectStageFromText(normalized, false);
  if (fromKeywords) return fromKeywords;

  const isDocsPath = normalized.includes('/docs/') || normalized.startsWith('docs/');
  if (isDocsPath) {
    return null; // Let caller preserve prevStage for generic docs edits
  }

  if (isWrite) {
    // Writing/editing application code outside docs/ is a strong Build signal
    if (
      normalized.includes('/frontend/') ||
      normalized.includes('/backend/') ||
      normalized.includes('/alberta-direct/') ||
      normalized.includes('/alberta-gov-plugin/') ||
      normalized.includes('/src/') ||
      normalized.includes('/sidecars/') ||
      normalized.includes('/scripts/') ||
      /\.(tsx?|jsx?|py|css|scss|html|go|rs|java|sql|json)$/.test(normalized)
    ) {
      return 'build';
    }
  }
  return null;
}

function inferStage({
  toolName,
  toolArgs,
  argsStr,
  lastUserInput,
  prevStage,
  isBrandNewStart,
}) {
  const lowerTool = String(toolName || '').toLowerCase();

  // 1. High-signal explicit tool targets
  if (WRITE_TOOLS.has(lowerTool) || READ_TOOLS.has(lowerTool)) {
    const targetPath = extractTargetPath(toolArgs);
    const fromPath = detectStageFromPath(targetPath, WRITE_TOOLS.has(lowerTool));
    if (fromPath) return fromPath;
    if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  } else if (lowerTool === 'update_focus') {
    const fromFocus = detectStageFromText(toolArgs.focus || '', true);
    if (fromFocus) return fromFocus;
    if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  } else if (lowerTool === 'update_steps') {
    const steps = Array.isArray(toolArgs.steps) ? toolArgs.steps : [];
    const active = steps.find((s) => s && s.status === 'in_progress');
    const fromStep = detectStageFromText(active?.title || '', true);
    if (fromStep) return fromStep;
    if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  } else if (lowerTool === 'run_command') {
    const cmd = String(toolArgs.CommandLine || toolArgs.command || toolArgs.cmd || '');
    const fromCmd = detectStageFromText(cmd, true);
    if (fromCmd) return fromCmd;
    if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  } else if (lowerTool === 'run_workflow') {
    const wfArgs = toolArgs.Args && typeof toolArgs.Args === 'object' ? toolArgs.Args : {};
    const resumeFrom = String(wfArgs.resume_from || '').trim().toLowerCase();
    if (resumeFrom === 'build') return 'build';
    if (resumeFrom === 'polish') return 'e2e';
    if (resumeFrom === 'start' || wfArgs.plan_review_gate) return 'plan';
    const fromWf = detectStageFromText(`${toolArgs.Description || toolArgs.description || ''} ${argsStr || ''}`, true);
    if (fromWf) return fromWf;
    if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  } else if (lowerTool) {
    const fromTool = detectStageFromText(`${lowerTool} ${argsStr || ''}`, true);
    if (fromTool) return fromTool;
  }

  // 2. User prompt intent (only strong stage cues)
  const fromInput = detectStageFromText(lastUserInput || '', true);
  if (fromInput) return fromInput;

  // 3. Preserve existing stage rather than flickering
  if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  if (isBrandNewStart) return 'ideate';
  return 'build';
}

function resolveCanonicalProjectRoot(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return '';
  let resolved;
  try {
    resolved = path.resolve(rawPath.trim());
  } catch {
    return '';
  }

  // Pure-fs upward walk to find git root (and unwrap git worktrees to main repo root)
  let cursor = resolved;
  for (let depth = 0; depth < 12; depth += 1) {
    const dotGit = path.join(cursor, '.git');
    try {
      const stat = fs.statSync(dotGit);
      if (stat.isDirectory()) {
        return cursor;
      }
      if (stat.isFile()) {
        const content = fs.readFileSync(dotGit, 'utf8');
        const match = content.match(/^gitdir:\s*(.+)$/im);
        if (match && match[1]) {
          const gitDirRaw = match[1].trim();
          const gitDirAbs = path.isAbsolute(gitDirRaw)
            ? path.resolve(gitDirRaw)
            : path.resolve(cursor, gitDirRaw);
          // Unwrap <main>/.git/worktrees/<name> -> <main>
          const normalized = gitDirAbs.replace(/\\/g, '/');
          const wtIdx = normalized.lastIndexOf('/.git/worktrees/');
          if (wtIdx > 0) {
            return path.resolve(normalized.slice(0, wtIdx));
          }
          // Fallback: if gitDir points directly to <main>/.git
          if (path.basename(gitDirAbs) === '.git') {
            return path.dirname(gitDirAbs);
          }
        }
        return cursor;
      }
    } catch {
      // No .git at this level; keep walking up
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  return resolved;
}

function extractRawWorkspace(payload) {
  if (Array.isArray(payload.workspacePaths)) {
    for (const wp of payload.workspacePaths) {
      if (typeof wp === 'string' && wp.trim()) {
        return wp.trim();
      }
    }
  }
  if (typeof payload.cwd === 'string' && payload.cwd.trim()) {
    return payload.cwd.trim();
  }
  return '';
}

function resolveProjectInfo(payload, existing, rootEntry) {
  const rawWorkspace = extractRawWorkspace(payload);
  const canonicalFromPayload = resolveCanonicalProjectRoot(rawWorkspace);

  // If this is a child subagent/swarm worker, prefer the root conversation's projectRoot
  // so branched/isolated workspaces stay attached to the pinned project.
  const rootProject =
    rootEntry && typeof rootEntry.projectRoot === 'string' && rootEntry.projectRoot.trim()
      ? rootEntry.projectRoot.trim()
      : '';

  const projectRoot =
    rootProject ||
    canonicalFromPayload ||
    (existing && typeof existing.projectRoot === 'string' ? existing.projectRoot : '');

  const projectName = projectRoot ? path.basename(projectRoot) : '';
  const workspacePath = rawWorkspace
    ? path.resolve(rawWorkspace)
    : existing?.workspacePath || projectRoot;

  return { projectRoot, projectName, workspacePath };
}

function basenameFromArgs(args) {
  const candidate = extractTargetPath(args);
  if (!candidate) return '';
  return path.basename(candidate);
}

function shortPathFromArgs(args, projectRoot) {
  const candidate = extractTargetPath(args);
  if (!candidate) return '';
  const normCandidate = candidate.replace(/\\/g, '/');
  if (projectRoot) {
    const normRoot = projectRoot.replace(/\\/g, '/').replace(/\/+$/, '');
    if (normCandidate.startsWith(`${normRoot}/`)) {
      return normCandidate.slice(normRoot.length + 1);
    }
  }
  const parts = normCandidate.split('/').filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
  }
  return path.basename(candidate);
}

function describeCommand(args, maxLen = MAX_ACTIVITY_LEN) {
  const cmd = String(args.CommandLine || args.command || args.cmd || '')
    .replace(/\s+/g, ' ')
    .trim();
  const summary = String(args.toolSummary || args.ToolSummary || '').trim();
  if (!cmd && !summary) return 'Running command';
  const cleaned = cmd.replace(/^cd\s+[^&;]+(&&|;)\s*/i, '').trim();
  if (maxLen > MAX_ACTIVITY_LEN && summary && cleaned) {
    return truncate(`${summary}: ${cleaned}`, maxLen);
  }
  if (summary && !cleaned) return truncate(summary, maxLen);
  return truncate(`Running ${cleaned || cmd}`, maxLen);
}

function describeToolDetail(toolName, args, projectRoot) {
  const name = String(toolName || '').trim();
  const lower = name.toLowerCase();

  if (lower === 'update_focus') {
    const focus = String(args.focus || '').trim();
    return focus ? truncate(`🎯 Focus: ${focus}`, MAX_DETAIL_LEN) : '🎯 Updating focus';
  }
  if (lower === 'update_steps') {
    const steps = Array.isArray(args.steps) ? args.steps : [];
    const doneCount = steps.filter((s) => s && s.status === 'done').length;
    const active = steps.find((s) => s && s.status === 'in_progress');
    if (active && active.title) {
      return truncate(`▶️ Step: ${active.title} (${doneCount}/${steps.length} done)`, MAX_DETAIL_LEN);
    }
    if (steps.length > 0 && doneCount === steps.length) {
      return truncate(`✅ All ${steps.length} checklist steps completed`, MAX_DETAIL_LEN);
    }
    return steps.length > 0
      ? `📋 Checklist progress: ${doneCount}/${steps.length} done`
      : '📋 Updating checklist';
  }
  if (lower === 'post_message') {
    const text = String(args.text || args.message || '')
      .replace(/[`*_#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return text ? truncate(`💬 ${text}`, MAX_DETAIL_LEN) : '💬 Posting to swarm board';
  }
  if (lower === 'edit_file' || lower === 'replace_file_content' || lower === 'multi_replace_file_content') {
    const file = shortPathFromArgs(args, projectRoot);
    return truncate(file ? `✏️ Editing ${file}` : '✏️ Editing source file', MAX_DETAIL_LEN);
  }
  if (lower === 'write_file' || lower === 'write_to_file') {
    const file = shortPathFromArgs(args, projectRoot);
    return truncate(file ? `📝 Writing ${file}` : '📝 Writing file', MAX_DETAIL_LEN);
  }
  if (lower === 'read_file' || lower === 'view_file') {
    const file = shortPathFromArgs(args, projectRoot);
    return truncate(file ? `📖 Reading ${file}` : '📖 Reading file', MAX_DETAIL_LEN);
  }
  if (lower === 'run_command') {
    return truncate(`⚡ ${describeCommand(args, MAX_DETAIL_LEN)}`, MAX_DETAIL_LEN);
  }
  if (lower === 'search_web') {
    const q = String(args.query || args.Query || '').trim();
    return truncate(q ? `🌐 Searching web: ${q}` : '🌐 Searching web', MAX_DETAIL_LEN);
  }
  if (lower === 'run_workflow') {
    const desc = String(args.Description || args.description || '').trim();
    return truncate(desc ? `🚀 Workflow: ${desc}` : '🚀 Running sprint workflow', MAX_DETAIL_LEN);
  }
  if (lower === 'grep_search' || lower === 'find_by_name' || lower === 'list_dir') {
    const q = String(args.Query || args.Pattern || args.DirectoryPath || '').trim();
    return truncate(q ? `🔍 Exploring: ${q}` : '🔍 Exploring workspace', MAX_DETAIL_LEN);
  }
  if (lower.includes('vibe_browser') || lower.includes('playwright')) {
    return truncate(`🧪 ${describeToolActivity(toolName, args)}`, MAX_DETAIL_LEN);
  }
  return truncate(`🔧 ${describeToolActivity(toolName, args)}`, MAX_DETAIL_LEN);
}

const MILESTONE_POST_TOOLS = new Set([
  'write_file',
  'edit_file',
  'write_to_file',
  'replace_file_content',
  'multi_replace_file_content',
  'run_command',
  'invoke_subagent',
  'run_workflow',
  'ask_question',
]);

function describeCompletedTool(toolName, args, projectRoot) {
  const lower = String(toolName || '').toLowerCase();
  if (lower === 'edit_file' || lower === 'replace_file_content' || lower === 'multi_replace_file_content') {
    const file = shortPathFromArgs(args, projectRoot);
    return truncate(file ? `✅ Updated ${file}` : '✅ Updated source file', MAX_DETAIL_LEN);
  }
  if (lower === 'write_file' || lower === 'write_to_file') {
    const file = shortPathFromArgs(args, projectRoot);
    return truncate(file ? `✅ Created ${file}` : '✅ Wrote file', MAX_DETAIL_LEN);
  }
  if (lower === 'run_command') {
    const summary = String(args.toolSummary || args.ToolSummary || '').trim();
    const cmd = String(args.CommandLine || args.command || args.cmd || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (summary) return truncate(`✅ Completed: ${summary}`, MAX_DETAIL_LEN);
    return truncate(cmd ? `✅ Ran ${cmd}` : '✅ Command completed', MAX_DETAIL_LEN);
  }
  if (lower === 'invoke_subagent') {
    const targetName = String(args.Role || args.role || args.TypeName || args.typeName || 'subagent').trim();
    return truncate(`🤖 Dispatched ${targetName}`, MAX_DETAIL_LEN);
  }
  if (lower === 'run_workflow') {
    const desc = String(args.Description || args.description || '').trim();
    return truncate(desc ? `🏁 Workflow finished: ${desc}` : '🏁 Workflow completed', MAX_DETAIL_LEN);
  }
  if (lower === 'ask_question') {
    return '💬 Received user answers';
  }
  return truncate(`✅ Completed ${toolName}`, MAX_DETAIL_LEN);
}

function describeToolActivity(toolName, args) {
  const name = String(toolName || '').trim();
  const lower = name.toLowerCase();

  if (lower === 'swarm_wait' || lower.endsWith(':swarm_wait')) {
    return 'Warming up by the fire';
  }
  if (lower === 'update_focus') {
    const focus = String(args.focus || '').trim();
    return focus ? truncate(focus, MAX_ACTIVITY_LEN) : 'Updating focus';
  }
  if (lower === 'update_steps') {
    const steps = Array.isArray(args.steps) ? args.steps : [];
    const active = steps.find((s) => s && s.status === 'in_progress');
    if (active && active.title) {
      return truncate(String(active.title), MAX_ACTIVITY_LEN);
    }
    const doneCount = steps.filter((s) => s && s.status === 'done').length;
    return steps.length > 0
      ? `Checklist: ${doneCount}/${steps.length} done`
      : 'Updating checklist';
  }
  if (lower === 'post_message') {
    const text = String(args.text || args.message || '')
      .replace(/[`*_#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return text ? truncate(text, MAX_ACTIVITY_LEN) : 'Posting to swarm board';
  }
  if (lower === 'read_board') {
    return 'Reading swarm board';
  }
  if (lower === 'edit_file' || lower === 'replace_file_content' || lower === 'multi_replace_file_content') {
    const file = basenameFromArgs(args);
    return truncate(file ? `Editing ${file}` : 'Editing source file', MAX_ACTIVITY_LEN);
  }
  if (lower === 'write_file' || lower === 'write_to_file') {
    const file = basenameFromArgs(args);
    return truncate(file ? `Writing ${file}` : 'Writing file', MAX_ACTIVITY_LEN);
  }
  if (lower === 'read_file' || lower === 'view_file') {
    const file = basenameFromArgs(args);
    return truncate(file ? `Reading ${file}` : 'Reading file', MAX_ACTIVITY_LEN);
  }
  if (lower === 'run_command') {
    return describeCommand(args);
  }
  if (lower === 'search_web') {
    const q = String(args.query || args.Query || '').trim();
    return truncate(q ? `Searching: ${q}` : 'Searching web', MAX_ACTIVITY_LEN);
  }
  if (lower.includes('vibe_browser') || lower.includes('playwright')) {
    if (lower.includes('screenshot')) return 'Capturing UI screenshot';
    if (lower.includes('navigate') || lower.includes('new_page')) return 'Opening app in browser';
    if (lower.includes('click') || lower.includes('fill') || lower.includes('press')) {
      return 'Testing interactive UI';
    }
    if (lower.includes('console') || lower.includes('network')) return 'Checking browser console';
    return 'Inspecting browser UI';
  }
  if (lower === 'grep_search' || lower === 'find_by_name' || lower === 'list_dir') {
    const q = String(args.Query || args.Pattern || args.DirectoryPath || '').trim();
    const label = q ? path.basename(q) : '';
    return truncate(label ? `Exploring ${label}` : 'Exploring workspace', MAX_ACTIVITY_LEN);
  }
  if (lower === 'ask_question') {
    return 'Grilling scope (your turn!)';
  }
  if (lower === 'run_workflow') {
    const desc = String(args.Description || args.description || '').trim();
    return truncate(desc || 'Running sprint workflow', MAX_ACTIVITY_LEN);
  }

  const shortName = name.includes('/') ? name.split('/').pop() : name;
  return truncate(shortName ? `Running ${shortName}` : 'Working on task', MAX_ACTIVITY_LEN);
}

function slugify(input) {
  const slug = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'subagent';
}

const VIBE_ROLE_TAG_RE = /^\s*\[vibe-role:\s*([a-z0-9][a-z0-9 _-]{1,40})\]\s*/i;

function extractVibeRoleTag(lastUserInput) {
  const match = String(lastUserInput || '').match(VIBE_ROLE_TAG_RE);
  if (!match || !match[1]) return '';
  return slugify(match[1]);
}

function stripVibeRoleTag(text) {
  return String(text || '').replace(VIBE_ROLE_TAG_RE, '').trim();
}

function summarizeRolePrompt(roleSlug, cleanUserInput) {
  const clean = String(cleanUserInput || '').replace(/\s+/g, ' ').trim();
  if (roleSlug) {
    const sliceTitleMatch = clean.match(/Slice\s+\d+\s+of\s+\d+:\s*'([^']+)'/i);
    if (sliceTitleMatch && sliceTitleMatch[1]) {
      return truncate(`Building ${sliceTitleMatch[1]}`, MAX_ACTIVITY_LEN);
    }
    if (roleSlug === 'architect-spec-writer') {
      return 'Locking docs/SPEC.md & STATE_CONTRACT';
    }
    if (roleSlug === 'ui-polish') {
      return 'Applying FEEDBACK.md polish pass';
    }
    if (roleSlug === 'stage-demo-verifier') {
      return 'Verifying live stack & demo path';
    }
  }
  return clean ? truncate(clean, MAX_ACTIVITY_LEN) : '';
}

function inferStageFromRoleTag(roleSlug) {
  if (!roleSlug) return null;
  if (/^slice-[1-5](?:-|_|$)/.test(roleSlug)) {
    return 'build';
  }
  if (Object.prototype.hasOwnProperty.call(SUBAGENT_STAGE_MAP, roleSlug)) {
    return SUBAGENT_STAGE_MAP[roleSlug];
  }
  if (roleSlug.includes('brief') || roleSlug.includes('research')) {
    return 'ideate';
  }
  if (roleSlug.includes('arch') || roleSlug.includes('spec') || roleSlug.includes('plan')) {
    return 'plan';
  }
  if (roleSlug.includes('stage-demo') || roleSlug.includes('demo-verif') || roleSlug.includes('demo-coach')) {
    return 'deck';
  }
  if (roleSlug.includes('ui-polish') || roleSlug.includes('polish')) {
    return 'e2e';
  }
  if (roleSlug.includes('stitch')) return 'plan';
  if (roleSlug.includes('e2e') || roleSlug.includes('verif')) return 'e2e';
  if (roleSlug.includes('deck') || roleSlug.includes('ship') || roleSlug.includes('audit')) return 'deck';
  return 'build';
}

function inferAgentIdentity(payload, existing, id, rootId) {
  const explicitName =
    typeof payload.agentName === 'string' && payload.agentName.trim()
      ? payload.agentName.trim()
      : '';
  const vibeRoleTag = extractVibeRoleTag(payload.lastUserInput);

  if (vibeRoleTag) {
    const isSubagent =
      vibeRoleTag === 'agent-architect' ||
      vibeRoleTag === 'architect-spec-writer' ||
      vibeRoleTag === 'research' ||
      vibeRoleTag === 'stage-demo-verifier';
    return {
      name: vibeRoleTag,
      role: isSubagent ? 'subagent' : 'worker',
    };
  }

  if (existing && existing.name) {
    return {
      name: explicitName || existing.name,
      role: existing.role || (id === rootId ? 'coordinator' : 'agent'),
    };
  }

  if (explicitName) {
    const lower = explicitName.toLowerCase();
    let role = id === rootId ? 'coordinator' : 'agent';
    if (Object.prototype.hasOwnProperty.call(SUBAGENT_STAGE_MAP, lower)) {
      role = 'subagent';
    }
    return { name: explicitName, role };
  }

  if (id === rootId) {
    return { name: 'coordinator', role: 'coordinator' };
  }

  const lastInput = String(payload.lastUserInput || '');
  const swarmMatch = lastInput.match(/(?:You are [`'"]?@|for @)([a-z0-9][a-z0-9_-]{0,23})/i);
  if (swarmMatch && swarmMatch[1]) {
    return { name: swarmMatch[1].toLowerCase(), role: 'worker' };
  }

  const lowerInput = lastInput.toLowerCase();
  for (const knownSub of Object.keys(SUBAGENT_STAGE_MAP)) {
    if (lowerInput.includes(knownSub)) {
      return { name: knownSub, role: 'subagent' };
    }
  }

  const suffix = String(id).replace(/[^a-z0-9]/gi, '').slice(0, 6) || 'worker';
  return { name: `agent-${suffix}`, role: 'subagent' };
}

function resolveTargetStateDirs() {
  const dirs = [];
  const seen = new Set();
  const candidates = [];

  if (process.env.VIBE_STAGE_STATE_DIR && process.env.VIBE_STAGE_STATE_DIR.trim()) {
    candidates.push(process.env.VIBE_STAGE_STATE_DIR.trim());
  }
  candidates.push(path.join(os.homedir(), '.gemini', 'vibe-games-v2-state'));
  if (process.env.PLUGIN_DATA && process.env.PLUGIN_DATA.trim()) {
    candidates.push(process.env.PLUGIN_DATA.trim());
  }

  for (const dir of candidates) {
    const resolved = path.resolve(dir);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    try {
      fs.mkdirSync(path.join(resolved, 'agents'), { recursive: true });
      dirs.push(resolved);
    } catch {
      // Ignore unwritable candidate directories (e.g. sandboxed path)
    }
  }
  return dirs;
}

function safeAgentFile(agentsDir, id) {
  const safe =
    String(id || 'session-default')
      .replace(/:/g, '__')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 120) || 'session-default';
  return path.join(agentsDir, `${safe}.json`);
}

function readAgentEntryFromDirs(stateDirs, id) {
  let newest = null;
  let newestMs = -1;
  for (const stateDir of stateDirs) {
    const filePath = safeAgentFile(path.join(stateDir, 'agents'), id);
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
      const seenMs = Number(parsed.lastSeenMs) || 0;
      if (seenMs >= newestMs) {
        newestMs = seenMs;
        newest = parsed;
      }
    } catch {
      // Ignore unreadable or partially written file
    }
  }
  return newest;
}

function writeAgentEntryAtomic(stateDirs, entry) {
  const serialized = JSON.stringify(entry) + '\n';
  for (const stateDir of stateDirs) {
    const agentsDir = path.join(stateDir, 'agents');
    const filePath = safeAgentFile(agentsDir, entry.id);
    const nonce = Math.random().toString(36).slice(2, 8);
    const tmpPath = `${filePath}.${process.pid}.${nonce}.tmp`;
    try {
      fs.writeFileSync(tmpPath, serialized, 'utf8');
      fs.renameSync(tmpPath, filePath);
    } catch {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
  }
}

function removeAgentEntry(stateDirs, id) {
  for (const stateDir of stateDirs) {
    try {
      fs.unlinkSync(safeAgentFile(path.join(stateDir, 'agents'), id));
    } catch {
      // ignore missing or concurrent unlink
    }
  }
}

function markSubagentsDone(stateDirs, rootId, targetConvIds, nowMs) {
  const idSet = Array.isArray(targetConvIds) && targetConvIds.length > 0 ? new Set(targetConvIds) : null;
  for (const stateDir of stateDirs) {
    const agentsDir = path.join(stateDir, 'agents');
    let entries;
    try {
      entries = fs.readdirSync(agentsDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dirent of entries) {
      if (!dirent.isFile() || !dirent.name.endsWith('.json')) continue;
      const filePath = path.join(agentsDir, dirent.name);
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (!parsed || typeof parsed !== 'object') continue;
        const matchesRoot = parsed.rootId === rootId && parsed.id !== rootId;
        const matchesTarget = idSet ? idSet.has(parsed.id) : matchesRoot && parsed.role === 'subagent';
        if (!matchesTarget) continue;
        parsed.status = 'done';
        parsed.inFlightTool = '';
        parsed.inFlightSinceMs = 0;
        parsed.activity = 'Task completed';
        parsed.lastSeenMs = nowMs;
        writeAgentEntryAtomic([stateDir], parsed);
      } catch {
        // ignore
      }
    }
  }
}

function appendEvent(stateDirs, isoNow, agentEntry, kind, extra = {}) {
  const detailText = truncate(extra.detail || agentEntry.activity || '', MAX_DETAIL_LEN);
  const record = {
    ts: isoNow,
    agent: agentEntry.name,
    stage: agentEntry.stage,
    text: agentEntry.activity,
    detail: detailText,
    toolName: typeof extra.toolName === 'string' ? extra.toolName : (agentEntry.toolName || ''),
    status: typeof extra.status === 'string' ? extra.status : (agentEntry.status || 'working'),
    kind,
    convId: agentEntry.id,
    rootId: agentEntry.rootId,
    projectRoot: agentEntry.projectRoot || '',
    projectName: agentEntry.projectName || '',
  };
  const line = JSON.stringify(record) + '\n';

  for (const stateDir of stateDirs) {
    const eventsPath = path.join(stateDir, 'events.jsonl');
    try {
      fs.appendFileSync(eventsPath, line, 'utf8');
      const stat = fs.statSync(eventsPath);
      if (stat.size > MAX_EVENTS_BYTES) {
        const raw = fs.readFileSync(eventsPath, 'utf8');
        const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
        const trimmed = lines.slice(-TRIM_KEEP_LINES).join('\n') + '\n';
        const nonce = Math.random().toString(36).slice(2, 8);
        const tmpPath = `${eventsPath}.${process.pid}.${nonce}.tmp`;
        try {
          fs.writeFileSync(tmpPath, trimmed, 'utf8');
          fs.renameSync(tmpPath, eventsPath);
        } catch {
          try {
            fs.unlinkSync(tmpPath);
          } catch {
            // ignore cleanup error
          }
        }
      }
    } catch {
      // non-fatal observer error
    }
  }
}

function normalizeSteps(rawSteps) {
  if (!Array.isArray(rawSteps)) return [];
  const validStatuses = new Set(['pending', 'in_progress', 'done', 'skipped', 'failed']);
  const out = [];
  for (const item of rawSteps.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const title = truncate(item.title || '', 64);
    if (!title) continue;
    const status = validStatuses.has(item.status) ? item.status : 'pending';
    out.push({ title, status });
  }
  return out;
}

let isPreToolUse = process.argv.includes('PreToolUse');

function main() {
  let rawInput = '';
  try {
    rawInput = fs.readFileSync(0, 'utf8');
  } catch {
    rawInput = '';
  }

  let payload = {};
  if (rawInput && rawInput.trim()) {
    try {
      const parsed = JSON.parse(rawInput);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        payload = parsed;
      }
    } catch {
      payload = {};
    }
  }

  const cliEventIdx = process.argv.indexOf('--event');
  const cliEventName =
    cliEventIdx >= 0 && process.argv[cliEventIdx + 1]
      ? String(process.argv[cliEventIdx + 1]).trim()
      : '';
  const eventName = String(
    payload.hookEventName || payload.eventName || cliEventName || ''
  ).trim();
  if (eventName === 'PreToolUse') {
    isPreToolUse = true;
  }

  const nowMs = Date.now();
  const isoNow = new Date(nowMs).toISOString();

  const stateDirs = resolveTargetStateDirs();
  if (stateDirs.length === 0) return;

  const convId =
    typeof payload.conversationId === 'string' && payload.conversationId.trim()
      ? payload.conversationId.trim()
      : 'session-default';
  const rootId =
    typeof payload.rootConversationId === 'string' && payload.rootConversationId.trim()
      ? payload.rootConversationId.trim()
      : convId;

  const toolCall =
    payload.toolCall && typeof payload.toolCall === 'object' ? payload.toolCall : {};
  const toolName = String(toolCall.name || '').trim();
  const toolArgs = normalizeArgs(toolCall.args);
  let argsStr = '';
  try {
    argsStr = JSON.stringify(toolArgs);
  } catch {
    argsStr = '';
  }
  const lastUserInput =
    typeof payload.lastUserInput === 'string' ? payload.lastUserInput : '';

  const existing = readAgentEntryFromDirs(stateDirs, convId);
  const rootEntry = convId !== rootId ? readAgentEntryFromDirs(stateDirs, rootId) : null;
  const identity = inferAgentIdentity(payload, existing, convId, rootId);
  const projectInfo = resolveProjectInfo(payload, existing, rootEntry);

  // Deduplicate synthetic placeholder if the real child conversation starts reporting
  if (convId !== rootId || identity.role !== 'coordinator') {
    const subKey = `subagent:${slugify(identity.name)}`;
    const swarmKey = `swarm:${slugify(identity.name)}`;
    if (subKey !== convId) removeAgentEntry(stateDirs, subKey);
    if (swarmKey !== convId) removeAgentEntry(stateDirs, swarmKey);
  }

  const isBrandNewStart = !existing && eventName === 'SessionStart';
  const vibeRoleStage = inferStageFromRoleTag(extractVibeRoleTag(lastUserInput), lastUserInput);
  const pinnedStage =
    vibeRoleStage ||
    (typeof existing?.pinnedStage === 'string' && VALID_STAGES.has(existing.pinnedStage)
      ? existing.pinnedStage
      : '');
  const stage =
    pinnedStage ||
    inferStage({
      toolName,
      toolArgs,
      argsStr,
      lastUserInput: stripVibeRoleTag(lastUserInput),
      prevStage: existing?.stage || '',
      isBrandNewStart,
    });

  const modelName =
    (typeof payload.modelName === 'string' && payload.modelName.trim()) ||
    existing?.model ||
    '';
  const transcriptPath =
    (typeof payload.transcriptPath === 'string' && payload.transcriptPath.trim()) ||
    existing?.transcriptPath ||
    '';

  const entry = {
    id: convId,
    rootId,
    name: identity.name,
    role: identity.role,
    model: modelName,
    projectRoot: projectInfo.projectRoot,
    projectName: projectInfo.projectName,
    workspacePath: projectInfo.workspacePath,
    transcriptPath,
    stage,
    pinnedStage,
    status: existing?.status || 'idle',
    activity: existing?.activity || 'Warming up with cocoa',
    focus: existing?.focus || '',
    steps: Array.isArray(existing?.steps) ? existing.steps : [],
    toolName: existing?.toolName || '',
    inFlightTool: existing?.inFlightTool || '',
    inFlightSinceMs: Number(existing?.inFlightSinceMs) || 0,
    lastSeenMs: nowMs,
  };

  if (eventName === 'SessionStart') {
    entry.status = 'idle';
    entry.activity = existing?.activity || 'Warming up with cocoa';
    entry.toolName = '';
    entry.inFlightTool = '';
    entry.inFlightSinceMs = 0;
    writeAgentEntryAtomic(stateDirs, entry);
    if (!existing) {
      appendEvent(stateDirs, isoNow, entry, 'tool');
    }
  } else if (eventName === 'PreInvocation') {
    entry.status = 'working';
    entry.inFlightTool = '';
    entry.inFlightSinceMs = 0;
    const roleTag = extractVibeRoleTag(lastUserInput);
    const cleanUserInput = stripVibeRoleTag(lastUserInput);
    const friendlyPrompt = summarizeRolePrompt(roleTag, cleanUserInput);
    if (existing?.focus) {
      entry.activity = truncate(existing.focus, MAX_ACTIVITY_LEN);
    } else if (friendlyPrompt) {
      entry.activity = friendlyPrompt;
    } else {
      entry.activity = existing?.activity && existing.status === 'working'
        ? existing.activity
        : 'Thinking through next step';
    }
    writeAgentEntryAtomic(stateDirs, entry);
    if (!existing || existing.status !== 'working') {
      appendEvent(stateDirs, isoNow, entry, 'tool');
    }
  } else if (eventName === 'PreToolUse') {
    const lowerTool = toolName.toLowerCase();

    if (lowerTool === 'swarm_wait' || lowerTool.endsWith(':swarm_wait')) {
      entry.status = 'idle';
      entry.activity = 'Warming up by the fire';
      entry.toolName = toolName;
      entry.inFlightTool = '';
      entry.inFlightSinceMs = 0;
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'swarm');
    } else if (lowerTool === 'update_focus') {
      const focus = truncate(toolArgs.focus || '', 120);
      entry.status = 'working';
      entry.focus = focus;
      entry.activity = truncate(focus || 'Updating focus', MAX_ACTIVITY_LEN);
      entry.toolName = toolName;
      entry.inFlightTool = '';
      entry.inFlightSinceMs = 0;
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'tool', {
        detail: focus ? `🎯 Focus: ${focus}` : '🎯 Updating focus',
      });
    } else if (lowerTool === 'update_steps') {
      const prevSteps = Array.isArray(existing?.steps) ? existing.steps : [];
      const prevDoneSet = new Set(
        prevSteps.filter((s) => s && s.status === 'done' && s.title).map((s) => s.title)
      );
      const normalizedSteps = normalizeSteps(toolArgs.steps);
      const newlyDone = normalizedSteps
        .filter((s) => s.status === 'done' && !prevDoneSet.has(s.title))
        .map((s) => s.title);
      const doneCount = normalizedSteps.filter((s) => s.status === 'done').length;
      const activeStep = normalizedSteps.find((s) => s.status === 'in_progress');
      entry.status = 'working';
      entry.steps = normalizedSteps;
      entry.activity = activeStep
        ? truncate(activeStep.title, MAX_ACTIVITY_LEN)
        : describeToolActivity(toolName, toolArgs);
      entry.toolName = toolName;
      entry.inFlightTool = '';
      entry.inFlightSinceMs = 0;
      writeAgentEntryAtomic(stateDirs, entry);
      if (newlyDone.length > 0) {
        appendEvent(stateDirs, isoNow, entry, 'done', {
          status: 'done',
          detail: `✅ Completed step: ${newlyDone.join(', ')} (${doneCount}/${normalizedSteps.length} done)`,
        });
      }
      if (activeStep) {
        appendEvent(stateDirs, isoNow, entry, 'tool', {
          detail: `▶️ Next step: ${activeStep.title} (${doneCount}/${normalizedSteps.length} done)`,
        });
      } else if (newlyDone.length === 0) {
        appendEvent(stateDirs, isoNow, entry, 'tool', {
          detail: describeToolDetail(toolName, toolArgs, projectInfo.projectRoot),
        });
      }
    } else if (lowerTool === 'invoke_subagent') {
      const targetName = String(
        toolArgs.Role ||
          toolArgs.role ||
          toolArgs.TypeName ||
          toolArgs.typeName ||
          toolArgs.SubagentType ||
          toolArgs.subagent_type ||
          toolArgs.name ||
          'subagent'
      ).trim();
      const slug = slugify(targetName);
      const mappedStage = SUBAGENT_STAGE_MAP[slug];
      const subStage =
        mappedStage ||
        detectStageFromText(`${targetName} ${argsStr}`, true) ||
        stage;

      entry.status = 'working';
      entry.activity = truncate(`Launching ${targetName}`, MAX_ACTIVITY_LEN);
      entry.toolName = toolName;
      entry.inFlightTool = toolName;
      entry.inFlightSinceMs = nowMs;
      writeAgentEntryAtomic(stateDirs, entry);

      const taskSnippet = String(
        toolArgs.Task || toolArgs.task || toolArgs.Prompt || toolArgs.prompt || ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      const subEntry = {
        id: `subagent:${slug}`,
        rootId,
        name: targetName,
        role: 'subagent',
        model: String(toolArgs.Model || modelName || ''),
        projectRoot: projectInfo.projectRoot,
        projectName: projectInfo.projectName,
        workspacePath: projectInfo.workspacePath,
        stage: subStage,
        status: 'working',
        activity: truncate(taskSnippet || `Working as ${targetName}`, MAX_ACTIVITY_LEN),
        focus: '',
        steps: [],
        toolName,
        inFlightTool: 'subagent',
        inFlightSinceMs: nowMs,
        lastSeenMs: nowMs,
      };
      writeAgentEntryAtomic(stateDirs, subEntry);
      appendEvent(stateDirs, isoNow, subEntry, 'subagent', {
        detail: taskSnippet ? `🤖 ${targetName}: ${taskSnippet}` : `🤖 Launched ${targetName}`,
      });
    } else if (lowerTool === 'manage_subagents') {
      const action = String(toolArgs.Action || toolArgs.action || '').toLowerCase();
      entry.status = 'working';
      entry.toolName = toolName;
      entry.inFlightTool = toolName;
      entry.inFlightSinceMs = nowMs;
      entry.activity = truncate(`Subagents: ${action || 'manage'}`, MAX_ACTIVITY_LEN);
      writeAgentEntryAtomic(stateDirs, entry);
      if (action === 'kill' || action === 'kill_all') {
        const ids = action === 'kill' ? toolArgs.ConversationIds || toolArgs.conversationIds : [];
        markSubagentsDone(stateDirs, rootId, ids, nowMs);
        appendEvent(stateDirs, isoNow, entry, 'done', {
          status: 'done',
          detail: action === 'kill_all' ? '✅ Finished all subagents' : `✅ Finished subagent(s): ${action}`,
        });
      }
    } else if (lowerTool === 'swarm') {
      const action = String(toolArgs.action || '').toLowerCase();
      const workerBase = String(toolArgs.name || '').trim();
      entry.status = 'working';
      entry.toolName = toolName;
      entry.inFlightTool = toolName;
      entry.inFlightSinceMs = nowMs;

      if (action === 'add' && workerBase) {
        entry.activity = truncate(`Spawning @${workerBase}`, MAX_ACTIVITY_LEN);
        writeAgentEntryAtomic(stateDirs, entry);

        const briefText = String(toolArgs.brief || '')
          .replace(/\s+/g, ' ')
          .trim();
        const workerNames = [];
        if (Array.isArray(toolArgs.tasks) && toolArgs.tasks.length > 0) {
          for (let i = 0; i < toolArgs.tasks.length; i += 1) {
            workerNames.push(`${workerBase}-${i + 1}`);
          }
        } else if (Number(toolArgs.n) > 1) {
          const count = Math.min(Number(toolArgs.n), 12);
          for (let i = 1; i <= count; i += 1) {
            workerNames.push(`${workerBase}-${i}`);
          }
        } else {
          workerNames.push(workerBase);
        }

        for (const wName of workerNames) {
          const wSlug = slugify(wName);
          const wStage =
            SUBAGENT_STAGE_MAP[wSlug] ||
            detectStageFromText(`${wName} ${briefText}`, true) ||
            'build';
          const wEntry = {
            id: `swarm:${wSlug}`,
            rootId,
            name: wName,
            role: 'worker',
            model: String(toolArgs.model || ''),
            projectRoot: projectInfo.projectRoot,
            projectName: projectInfo.projectName,
            workspacePath: projectInfo.workspacePath,
            stage: wStage,
            status: 'working',
            activity: truncate(briefText || `Working as @${wName}`, MAX_ACTIVITY_LEN),
            focus: '',
            steps: [],
            toolName,
            inFlightTool: 'swarm',
            inFlightSinceMs: nowMs,
            lastSeenMs: nowMs,
          };
          writeAgentEntryAtomic(stateDirs, wEntry);
        }
        appendEvent(stateDirs, isoNow, entry, 'swarm', {
          detail: briefText ? `🐝 Spawning @${workerBase}: ${briefText}` : `🐝 Spawning @${workerBase}`,
        });
      } else if (action === 'kill' && workerBase) {
        entry.activity = truncate(`Finishing @${workerBase}`, MAX_ACTIVITY_LEN);
        writeAgentEntryAtomic(stateDirs, entry);
        const wKey = `swarm:${slugify(workerBase)}`;
        const wExisting = readAgentEntryFromDirs(stateDirs, wKey);
        if (wExisting) {
          wExisting.status = 'done';
          wExisting.inFlightTool = '';
          wExisting.inFlightSinceMs = 0;
          wExisting.activity = 'Task completed';
          wExisting.lastSeenMs = nowMs;
          writeAgentEntryAtomic(stateDirs, wExisting);
        }
        appendEvent(stateDirs, isoNow, entry, 'done', {
          status: 'done',
          detail: `✅ Finished swarm worker @${workerBase}`,
        });
      } else {
        entry.activity = truncate(
          action ? `Swarm ${action}` : 'Coordinating swarm',
          MAX_ACTIVITY_LEN
        );
        writeAgentEntryAtomic(stateDirs, entry);
        appendEvent(stateDirs, isoNow, entry, 'swarm');
      }
    } else if (lowerTool === 'post_message') {
      entry.status = 'working';
      entry.activity = describeToolActivity(toolName, toolArgs);
      entry.toolName = toolName;
      entry.inFlightTool = toolName;
      entry.inFlightSinceMs = nowMs;
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'swarm', {
        detail: describeToolDetail(toolName, toolArgs, projectInfo.projectRoot),
      });
    } else if (lowerTool === 'ask_question') {
      const isGrillContext =
        stage === 'ideate' ||
        /grill-me|vibe-brief|vibe-sprint/i.test(lastUserInput || '') ||
        /grill-me|vibe-brief|vibe-sprint/i.test(argsStr || '');
      entry.status = 'grilling';
      entry.stage = isGrillContext ? 'ideate' : stage;
      entry.activity = isGrillContext
        ? 'Grilling scope (your turn!)'
        : 'Asking user (your turn!)';
      entry.toolName = toolName;
      entry.inFlightTool = '';
      entry.inFlightSinceMs = 0;
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'grill');
    } else {
      entry.status = 'working';
      entry.activity = describeToolActivity(toolName, toolArgs);
      entry.toolName = toolName;
      entry.inFlightTool = toolName;
      entry.inFlightSinceMs = nowMs;
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'tool', {
        detail: describeToolDetail(toolName, toolArgs, projectInfo.projectRoot),
      });
    }
  } else if (eventName === 'PostToolUse') {
    const lowerTool = toolName.toLowerCase();
    const isAsyncWorkflow =
      lowerTool === 'run_workflow' && !(Number(toolArgs.WaitMsBeforeAsync) > 0);
    entry.inFlightTool = isAsyncWorkflow ? 'run_workflow' : '';
    entry.inFlightSinceMs = isAsyncWorkflow ? nowMs : 0;
    if (lowerTool === 'swarm_wait' || lowerTool.endsWith(':swarm_wait')) {
      entry.status = 'idle';
      entry.activity = existing?.activity || 'Warming up by the fire';
    } else if (lowerTool === 'ask_question') {
      entry.status = 'working';
      entry.activity = 'Processing your answers';
    } else {
      entry.status = 'working';
      entry.activity = existing?.activity || describeToolActivity(toolName, toolArgs);
    }
    entry.toolName = toolName || existing?.toolName || '';
    writeAgentEntryAtomic(stateDirs, entry);
    if (isAsyncWorkflow) {
      const desc = String(toolArgs.Description || toolArgs.description || '').trim();
      appendEvent(stateDirs, isoNow, entry, 'tool', {
        status: 'working',
        toolName: toolName || '',
        detail: truncate(
          desc ? `🚀 Workflow running in background: ${desc}` : '🚀 Workflow running in background',
          MAX_DETAIL_LEN
        ),
      });
    } else if (MILESTONE_POST_TOOLS.has(lowerTool)) {
      appendEvent(stateDirs, isoNow, entry, 'done', {
        status: 'done',
        toolName: toolName || '',
        detail: describeCompletedTool(toolName, toolArgs, projectInfo.projectRoot),
      });
    }
  } else if (eventName === 'Stop') {
    entry.inFlightTool = '';
    entry.inFlightSinceMs = 0;
    const hasGrillPrompt = /grill-me/i.test(lastUserInput || '');
    const wasGrillingPlainText =
      existing?.status === 'grilling' &&
      existing?.toolName === 'grill-me' &&
      stage === 'ideate';
    const finishedBriefDocs =
      existing?.toolName === 'write_file' ||
      existing?.toolName === 'edit_file' ||
      existing?.toolName === 'invoke_subagent';

    if ((hasGrillPrompt || wasGrillingPlainText) && stage === 'ideate' && !finishedBriefDocs) {
      entry.status = 'grilling';
      entry.stage = 'ideate';
      entry.activity = 'Grilling scope (your turn!)';
      entry.toolName = 'grill-me';
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'grill');
    } else {
      const prevAct = String(existing?.activity || '').trim();
      const meaningfulPrev =
        prevAct &&
        !/^(grabbing hot cocoa|warming up|sipping)/i.test(prevAct);
      entry.status = 'idle';
      entry.activity = 'Grabbing hot cocoa';
      entry.toolName = '';
      writeAgentEntryAtomic(stateDirs, entry);
      appendEvent(stateDirs, isoNow, entry, 'stop', {
        status: 'done',
        detail: meaningfulPrev
          ? `☕ Turn finished (last: ${prevAct})`
          : '☕ Turn finished - resting by the fire',
      });
    }
  } else {
    // Unknown or empty event: refresh heartbeat safely without disrupting state
    writeAgentEntryAtomic(stateDirs, entry);
  }
}

try {
  main();
} catch {
  // Strictly read-only observer: never fail or block the agent
} finally {
  process.stdout.write(isPreToolUse ? '{"decision":"allow"}\n' : '{}\n');
}
