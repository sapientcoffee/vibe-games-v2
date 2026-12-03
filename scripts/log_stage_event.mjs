#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_EVENTS_BYTES = 262144; // ~256 KB trim threshold
const TRIM_KEEP_LINES = 100;
const MAX_ACTIVITY_LEN = 48;
const VALID_STAGES = new Set(['ideate', 'plan', 'build', 'e2e', 'deck']);

const DECK_KEYWORDS = [
  'vibe-deck-html',
  'deck-auditor',
  'docs/deck',
  'deck-template',
  'github pages',
  'gh api',
  'gh repo',
  'git push',
  'gh pr',
];

const E2E_KEYWORDS = [
  'vibe-e2e',
  'vibe_browser',
  'e2e-verifier',
  'playwright',
  'agents-cli eval',
  'eval run',
  'run_local_tests',
  'md2html',
  '05_walkthrough',
  'docs/evidence',
];

const PLAN_KEYWORDS = [
  '/plan',
  'agent-architect',
  '03_spec',
  '04_slices',
  '03_prd',
  '05_plan',
  'architecture',
];

const IDEATE_KEYWORDS = [
  'grill-me',
  'vibe-brief',
  'cuj-researcher',
  '01_brief',
  '02_cuj',
  'search_web',
];

const BUILD_KEYWORDS = [
  'write_file',
  'edit_file',
  'write_to_file',
  'replace_file_content',
  'multi_replace_file_content',
  'run_command',
  'vibe-ui-m3',
  'vibe-voice-live',
  'vibe-adk-agent',
  'vibe-deploy-cloud-run',
];

const SUBAGENT_STAGE_MAP = {
  'cuj-researcher': 'ideate',
  'agent-architect': 'plan',
  'e2e-verifier': 'e2e',
  'deck-auditor': 'deck',
};

function truncate(str, maxLen = MAX_ACTIVITY_LEN) {
  const clean = String(str || '')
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

function detectStageFromText(text, includeBuildTools) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return null;
  if (matchesAny(lower, DECK_KEYWORDS)) return 'deck';
  if (matchesAny(lower, E2E_KEYWORDS)) return 'e2e';
  if (matchesAny(lower, PLAN_KEYWORDS)) return 'plan';
  if (matchesAny(lower, IDEATE_KEYWORDS)) return 'ideate';
  if (includeBuildTools && matchesAny(lower, BUILD_KEYWORDS)) return 'build';
  if (
    !includeBuildTools &&
    (lower.includes('vibe-ui-m3') ||
      lower.includes('vibe-voice-live') ||
      lower.includes('vibe-adk-agent') ||
      lower.includes('vibe-deploy-cloud-run'))
  ) {
    return 'build';
  }
  return null;
}

function inferStage({ toolName, argsStr, lastUserInput, prevStage, globalStage, isBrandNewStart }) {
  const toolText = `${toolName || ''} ${argsStr || ''}`.trim();
  const fromTool = detectStageFromText(toolText, true);
  if (fromTool) return fromTool;

  const fromInput = detectStageFromText(lastUserInput || '', false);
  if (fromInput) return fromInput;

  if (prevStage && VALID_STAGES.has(prevStage)) return prevStage;
  if (isBrandNewStart) return 'ideate';
  if (globalStage && VALID_STAGES.has(globalStage)) return globalStage;
  return 'build';
}

function basenameFromArgs(args) {
  const candidate =
    args.Path ||
    args.path ||
    args.TargetFile ||
    args.target_file ||
    args.AbsolutePath ||
    args.file ||
    args.File ||
    '';
  if (!candidate || typeof candidate !== 'string') return '';
  return path.basename(candidate);
}

function describeCommand(args) {
  const cmd = String(args.CommandLine || args.command || args.cmd || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cmd) return 'Running command';
  // Strip leading cd ... && prefixes for cleaner bubbles
  const cleaned = cmd.replace(/^cd\s+[^&;]+(&&|;)\s*/i, '').trim();
  return truncate(`Running ${cleaned || cmd}`, MAX_ACTIVITY_LEN);
}

function describeToolActivity(toolName, args) {
  const name = String(toolName || '').trim();
  const lower = name.toLowerCase();

  if (lower === 'swarm_wait' || lower.endsWith(':swarm_wait')) {
    return 'Warming up by the fire';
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

function inferAgentIdentity(payload, existing, id, rootId) {
  const explicitName =
    typeof payload.agentName === 'string' && payload.agentName.trim()
      ? payload.agentName.trim()
      : '';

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

function safeAgentFile(agentsDir, id) {
  const safe =
    String(id || 'session-default')
      .replace(/:/g, '__')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 120) || 'session-default';
  return path.join(agentsDir, `${safe}.json`);
}

function readAgentEntry(agentsDir, id) {
  const filePath = safeAgentFile(agentsDir, id);
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeAgentEntryAtomic(agentsDir, entry) {
  const filePath = safeAgentFile(agentsDir, entry.id);
  const nonce = Math.random().toString(36).slice(2, 8);
  const tmpPath = `${filePath}.${process.pid}.${nonce}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(entry) + '\n', 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
  }
}

function removeAgentEntry(agentsDir, id) {
  try {
    fs.unlinkSync(safeAgentFile(agentsDir, id));
  } catch {
    // ignore missing or concurrent unlink
  }
}

function appendEvent(eventsPath, isoNow, agentEntry, kind) {
  const record = {
    ts: isoNow,
    agent: agentEntry.name,
    stage: agentEntry.stage,
    text: agentEntry.activity,
    kind,
  };
  try {
    fs.appendFileSync(eventsPath, JSON.stringify(record) + '\n', 'utf8');
    const stat = fs.statSync(eventsPath);
    if (stat.size > MAX_EVENTS_BYTES) {
      const raw = fs.readFileSync(eventsPath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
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

  const stateDir =
    process.env.PLUGIN_DATA || path.join(os.homedir(), '.gemini', 'vibe-games-v2-state');
  const agentsDir = path.join(stateDir, 'agents');
  const eventsPath = path.join(stateDir, 'events.jsonl');
  fs.mkdirSync(agentsDir, { recursive: true });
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

  const existing = readAgentEntry(agentsDir, convId);
  const identity = inferAgentIdentity(payload, existing, convId, rootId);

  // Deduplicate synthetic placeholder if the real child conversation starts reporting
  if (convId !== rootId) {
    const subKey = `subagent:${slugify(identity.name)}`;
    const swarmKey = `swarm:${slugify(identity.name)}`;
    if (subKey !== convId) removeAgentEntry(agentsDir, subKey);
    if (swarmKey !== convId) removeAgentEntry(agentsDir, swarmKey);
  }

  const isBrandNewStart = !existing && eventName === 'SessionStart';
  const stage = inferStage({
    toolName,
    argsStr,
    lastUserInput,
    prevStage: existing?.stage,
    globalStage: null,
    isBrandNewStart,
  });

  const entry = {
    id: convId,
    rootId,
    name: identity.name,
    role: identity.role,
    stage,
    status: existing?.status || 'idle',
    activity: existing?.activity || 'Warming up with cocoa',
    toolName: existing?.toolName || '',
    lastSeenMs: nowMs,
  };

  if (eventName === 'SessionStart') {
    entry.status = 'idle';
    entry.activity = existing?.activity || 'Warming up with cocoa';
    entry.toolName = '';
    writeAgentEntryAtomic(agentsDir, entry);
    if (!existing) {
      appendEvent(eventsPath, isoNow, entry, 'tool');
    }
  } else if (eventName === 'PreToolUse') {
    const lowerTool = toolName.toLowerCase();

    if (lowerTool === 'swarm_wait' || lowerTool.endsWith(':swarm_wait')) {
      entry.status = 'idle';
      entry.activity = 'Warming up by the fire';
      entry.toolName = toolName;
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'swarm');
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
      writeAgentEntryAtomic(agentsDir, entry);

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
        stage: subStage,
        status: 'working',
        activity: truncate(taskSnippet || `Working as ${targetName}`, MAX_ACTIVITY_LEN),
        toolName,
        lastSeenMs: nowMs,
      };
      writeAgentEntryAtomic(agentsDir, subEntry);
      appendEvent(eventsPath, isoNow, subEntry, 'subagent');
    } else if (lowerTool === 'swarm') {
      const action = String(toolArgs.action || '').toLowerCase();
      const workerBase = String(toolArgs.name || '').trim();
      entry.status = 'working';
      entry.toolName = toolName;

      if (action === 'add' && workerBase) {
        entry.activity = truncate(`Spawning @${workerBase}`, MAX_ACTIVITY_LEN);
        writeAgentEntryAtomic(agentsDir, entry);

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
            stage: wStage,
            status: 'working',
            activity: truncate(briefText || `Working as @${wName}`, MAX_ACTIVITY_LEN),
            toolName,
            lastSeenMs: nowMs,
          };
          writeAgentEntryAtomic(agentsDir, wEntry);
        }
        appendEvent(eventsPath, isoNow, entry, 'swarm');
      } else if (action === 'kill' && workerBase) {
        entry.activity = truncate(`Finishing @${workerBase}`, MAX_ACTIVITY_LEN);
        writeAgentEntryAtomic(agentsDir, entry);
        const wKey = `swarm:${slugify(workerBase)}`;
        const wExisting = readAgentEntry(agentsDir, wKey);
        if (wExisting) {
          wExisting.status = 'done';
          wExisting.activity = 'Task completed';
          wExisting.lastSeenMs = nowMs;
          writeAgentEntryAtomic(agentsDir, wExisting);
        }
        appendEvent(eventsPath, isoNow, entry, 'swarm');
      } else {
        entry.activity = truncate(
          action ? `Swarm ${action}` : 'Coordinating swarm',
          MAX_ACTIVITY_LEN
        );
        writeAgentEntryAtomic(agentsDir, entry);
        appendEvent(eventsPath, isoNow, entry, 'swarm');
      }
    } else if (lowerTool === 'post_message') {
      entry.status = 'working';
      entry.activity = describeToolActivity(toolName, toolArgs);
      entry.toolName = toolName;
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'swarm');
    } else if (lowerTool === 'ask_question') {
      const isGrillContext =
        stage === 'ideate' ||
        /grill-me|vibe-brief/i.test(lastUserInput || '') ||
        /grill-me|vibe-brief/i.test(argsStr || '');
      entry.status = 'grilling';
      entry.stage = isGrillContext ? 'ideate' : stage;
      entry.activity = isGrillContext
        ? 'Grilling scope (your turn!)'
        : 'Asking user (your turn!)';
      entry.toolName = toolName;
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'grill');
    } else {
      entry.status = 'working';
      entry.activity = describeToolActivity(toolName, toolArgs);
      entry.toolName = toolName;
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'tool');
    }
  } else if (eventName === 'PostToolUse') {
    const lowerTool = toolName.toLowerCase();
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
    writeAgentEntryAtomic(agentsDir, entry);
  } else if (eventName === 'Stop') {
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
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'grill');
    } else {
      entry.status = 'idle';
      entry.activity = 'Grabbing hot cocoa';
      entry.toolName = '';
      writeAgentEntryAtomic(agentsDir, entry);
      appendEvent(eventsPath, isoNow, entry, 'stop');
    }
  } else {
    // Unknown or empty event: refresh heartbeat safely without disrupting state
    writeAgentEntryAtomic(agentsDir, entry);
  }
}

try {
  main();
} catch {
  // Strictly read-only observer: never fail or block the agent
} finally {
  process.stdout.write(isPreToolUse ? '{"decision":"allow"}\n' : '{}\n');
}
