import fs from 'node:fs';
import path from 'node:path';

const transcriptCache = new Map();
const MAX_CACHE_ENTRIES = 256;

function toSafeNonNegInt(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

/**
 * Parse a single Antigravity transcript.jsonl file and sum token usage across all PLANNER_RESPONSE steps.
 * Cached by (mtimeMs, size) so polling /api/state stays O(1) when transcripts have not changed.
 */
export function readTranscriptTokenUsage(transcriptPath) {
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
    return cached.usage;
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

  if (transcriptCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = transcriptCache.keys().next().value;
    if (firstKey !== undefined) {
      transcriptCache.delete(firstKey);
    }
  }
  transcriptCache.set(transcriptPath, {
    mtimeMs: stat.mtimeMs,
    size: stat.size,
    usage,
  });

  return usage;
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
