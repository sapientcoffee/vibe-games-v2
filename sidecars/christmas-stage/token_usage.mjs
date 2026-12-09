import fs from 'node:fs';
import path from 'node:path';

const transcriptCache = new Map();
const MAX_CACHE_ENTRIES = 256;

function toSafeNonNegInt(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function parseCompactArgString(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function summarizeTranscriptToolCall(toolCall) {
  if (!toolCall || typeof toolCall !== 'object') return null;
  const name = typeof toolCall.name === 'string' ? toolCall.name.trim() : '';
  if (!name) return null;
  const args = toolCall.args && typeof toolCall.args === 'object' ? toolCall.args : {};
  const lower = name.toLowerCase();

  const rawPath =
    args.Path ||
    args.path ||
    args.TargetFile ||
    args.target_file ||
    args.AbsolutePath ||
    args.DirectoryPath ||
    '';
  const cleanPath = typeof rawPath === 'string' ? parseCompactArgString(rawPath) : '';
  const baseName = cleanPath ? path.basename(cleanPath) : '';

  if (lower === 'update_focus') {
    const focus = parseCompactArgString(args.focus || '');
    return { toolName: name, targetPath: '', activity: focus || 'Updating focus' };
  }
  if (lower === 'edit_file' || lower === 'replace_file_content' || lower === 'multi_replace_file_content') {
    return { toolName: name, targetPath: cleanPath, activity: baseName ? `Editing ${baseName}` : 'Editing source file' };
  }
  if (lower === 'write_file' || lower === 'write_to_file') {
    return { toolName: name, targetPath: cleanPath, activity: baseName ? `Writing ${baseName}` : 'Writing file' };
  }
  if (lower === 'read_file' || lower === 'view_file') {
    return { toolName: name, targetPath: cleanPath, activity: baseName ? `Reading ${baseName}` : 'Reading file' };
  }
  if (lower === 'run_command') {
    const summary = parseCompactArgString(args.toolSummary || args.ToolSummary || '');
    const cmd = parseCompactArgString(args.CommandLine || args.command || args.cmd || '');
    return {
      toolName: name,
      targetPath: cmd,
      activity: summary || (cmd ? `Running ${cmd}` : 'Running command'),
    };
  }
  if (lower === 'search_web') {
    const q = parseCompactArgString(args.query || args.Query || '');
    return { toolName: name, targetPath: q, activity: q ? `Searching: ${q}` : 'Searching web' };
  }
  if (lower === 'run_workflow') {
    const desc = parseCompactArgString(args.Description || args.description || '');
    return { toolName: name, targetPath: desc, activity: desc || 'Running sprint workflow' };
  }
  if (lower === 'ask_question') {
    return { toolName: name, targetPath: '', activity: 'Grilling scope (your turn!)' };
  }
  if (lower === 'invoke_subagent') {
    const role = parseCompactArgString(args.Role || args.role || args.TypeName || '');
    return { toolName: name, targetPath: role, activity: role ? `Launching ${role}` : 'Launching subagent' };
  }
  return { toolName: name, targetPath: cleanPath, activity: `Running ${name}` };
}

/**
 * Parse a single Antigravity transcript.jsonl file and sum token usage across all PLANNER_RESPONSE steps,
 * while also capturing the latest tool call & timestamp for zero-hook-overhead live stage telemetry.
 * Cached by (mtimeMs, size) so polling /api/state stays O(1) when transcripts have not changed.
 */
export function readTranscriptTelemetry(transcriptPath) {
  if (typeof transcriptPath !== 'string' || !transcriptPath.trim()) {
    return null;
  }

  let stat;
  try {
    stat = fs.statSync(transcriptPath);
    if (!stat.isFile()) return null;
  } catch {
    return null;
  }

  const cached = transcriptCache.get(transcriptPath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.telemetry;
  }

  let raw;
  try {
    raw = fs.readFileSync(transcriptPath, 'utf8');
  } catch {
    return null;
  }

  let input = 0;
  let cacheRead = 0;
  let output = 0;
  let turns = 0;
  let lastTool = null;
  let lastToolMs = 0;

  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line || !line.includes('"PLANNER_RESPONSE"')) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!parsed || parsed.type !== 'PLANNER_RESPONSE') continue;

    if (Array.isArray(parsed.tool_calls) && parsed.tool_calls.length > 0) {
      const latestCall = parsed.tool_calls[parsed.tool_calls.length - 1];
      const summarized = summarizeTranscriptToolCall(latestCall);
      if (summarized) {
        lastTool = summarized;
        const tsMs = typeof parsed.created_at === 'string' ? Date.parse(parsed.created_at) : 0;
        lastToolMs = Number.isFinite(tsMs) && tsMs > 0 ? tsMs : stat.mtimeMs;
      }
    }

    const inTok = toSafeNonNegInt(parsed.input_tokens);
    const cacheTok = toSafeNonNegInt(parsed.cache_read_tokens);
    const outTok = toSafeNonNegInt(parsed.output_tokens);
    if (inTok === 0 && cacheTok === 0 && outTok === 0) continue;

    input += inTok;
    cacheRead += cacheTok;
    output += outTok;
    turns += 1;
  }

  const usage = {
    input,
    cacheRead,
    output,
    total: input + cacheRead + output,
    turns,
  };

  const telemetry = {
    usage,
    mtimeMs: stat.mtimeMs,
    lastTool,
    lastToolMs: lastToolMs || stat.mtimeMs,
  };

  if (transcriptCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = transcriptCache.keys().next().value;
    if (firstKey !== undefined) {
      transcriptCache.delete(firstKey);
    }
  }
  transcriptCache.set(transcriptPath, {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    telemetry,
  });

  return telemetry;
}

export function readTranscriptTokenUsage(transcriptPath) {
  const telemetry = readTranscriptTelemetry(transcriptPath);
  return telemetry ? telemetry.usage : null;
}

export function clearTranscriptTokenCache() {
  transcriptCache.clear();
}

export function resolveTranscriptPathForAgent(agent, brainRoots = []) {
  if (!agent || agent.isStandby) return '';

  const explicit =
    typeof agent.transcriptPath === 'string' && agent.transcriptPath.trim()
      ? agent.transcriptPath.trim()
      : '';
  if (explicit) {
    try {
      if (fs.statSync(explicit).isFile()) {
        return explicit;
      }
    } catch {
      // Fall through to brainRoots lookup
    }
  }

  const convId =
    typeof agent.conversationId === 'string' && agent.conversationId.trim()
      ? agent.conversationId.trim()
      : '';
  if (!convId) return '';

  for (const root of brainRoots) {
    if (typeof root !== 'string' || !root.trim()) continue;
    const candidate = path.join(root, convId, '.system_generated', 'logs', 'transcript.jsonl');
    try {
      if (fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // Try next brain root
    }
  }

  return '';
}

/**
 * Attach per-agent token usage to unifiedAgents (mutating each live agent's `tokens` field)
 * and return an aggregated `tokenUsage` summary with a deduplicated running total.
 */
export function attachTokenUsage(unifiedAgents, brainRoots = []) {
  const byAgent = [];
  const countedConvIds = new Set();
  let total = 0;
  let input = 0;
  let cacheRead = 0;
  let output = 0;
  let turns = 0;

  for (const agent of unifiedAgents) {
    if (!agent || agent.isStandby) {
      if (agent) agent.tokens = null;
      continue;
    }

    const tPath = resolveTranscriptPathForAgent(agent, brainRoots);
    const usage = tPath ? readTranscriptTokenUsage(tPath) : null;
    agent.tokens = usage;

    if (usage && usage.total > 0) {
      const dedupeKey = agent.conversationId || agent.id;
      if (!countedConvIds.has(dedupeKey)) {
        countedConvIds.add(dedupeKey);
        total += usage.total;
        input += usage.input;
        cacheRead += usage.cacheRead;
        output += usage.output;
        turns += usage.turns;
      }
      byAgent.push({
        id: agent.id,
        name: agent.name,
        displayName: agent.displayName || agent.name,
        role: agent.role || 'agent',
        stage: agent.stage || 'build',
        status: agent.status || 'idle',
        input: usage.input,
        cacheRead: usage.cacheRead,
        output: usage.output,
        total: usage.total,
        turns: usage.turns,
      });
    }
  }

  byAgent.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return String(a.displayName).localeCompare(String(b.displayName));
  });

  return {
    total,
    input,
    cacheRead,
    output,
    turns,
    byAgent,
  };
}
