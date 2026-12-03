import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4321;
const IDLE_TIMEOUT_MS = 25000;
const GRILL_IDLE_TIMEOUT_MS = 600000;
const STALE_TTL_MS = 7200000;

const STAGES = [
  { id: 'ideate', label: 'Ideate', index: 1 },
  { id: 'plan', label: 'Plan', index: 2 },
  { id: 'build', label: 'Build', index: 3 },
  { id: 'e2e', label: 'E2E', index: 4 },
  { id: 'deck', label: 'Deck', index: 5 },
];

const VALID_STAGES = new Set(STAGES.map((s) => s.id));
const VALID_ROLES = new Set(['coordinator', 'worker', 'subagent', 'agent']);
const VALID_STATUSES = new Set(['working', 'grilling', 'idle', 'done']);
const VALID_KINDS = new Set(['tool', 'board', 'subagent', 'swarm', 'grill', 'stop']);

const STANDBY_ROSTER = [
  {
    name: 'coordinator',
    displayName: '@coordinator',
    role: 'coordinator',
    stage: 'ideate',
    activity: 'Sipping peppermint mocha',
  },
  {
    name: 'cuj-researcher',
    displayName: 'cuj-researcher',
    role: 'subagent',
    stage: 'ideate',
    activity: 'Sketching CUJ notes',
  },
  {
    name: 'agent-architect',
    displayName: 'agent-architect',
    role: 'subagent',
    stage: 'plan',
    activity: 'Warming hands by the hearth',
  },
  {
    name: 'e2e-verifier',
    displayName: 'e2e-verifier',
    role: 'subagent',
    stage: 'e2e',
    activity: 'Testing hot cocoa temperature',
  },
  {
    name: 'deck-auditor',
    displayName: 'deck-auditor',
    role: 'subagent',
    stage: 'deck',
    activity: 'Polishing slide deck by the fire',
  },
];

const PRELOAD_SHIM = 'window.sidecar = window.sidecar || null;\n';

function parsePortValue(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number.parseInt(String(raw), 10);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return null;
  return num;
}

function resolvePort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && i + 1 < argv.length) {
      const parsed = parsePortValue(argv[i + 1]);
      if (parsed !== null) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = parsePortValue(arg.slice('--port='.length));
      if (parsed !== null) return parsed;
    }
  }

  const sidecarEnvPort = parsePortValue(process.env.ANTIGRAVITY_SIDECAR_WEB_PORT);
  if (sidecarEnvPort !== null) return sidecarEnvPort;

  const genericEnvPort = parsePortValue(process.env.PORT);
  if (genericEnvPort !== null) return genericEnvPort;

  return DEFAULT_PORT;
}

function sanitizeText(value, maxLen) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/\u2014/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!maxLen || cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 3)).trimEnd()}...`;
}

function normalizeNameKey(name) {
  if (typeof name !== 'string') return '';
  return name.trim().replace(/^@+/, '').toLowerCase();
}

function formatDisplayName(name, role) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean) return 'agent';
  if (clean.startsWith('@')) return clean;
  if (role === 'coordinator' || role === 'worker' || clean.toLowerCase() === 'coordinator') {
    return `@${clean}`;
  }
  return clean;
}

function normalizeRole(role, name) {
  if (typeof role === 'string' && VALID_ROLES.has(role)) return role;
  const key = normalizeNameKey(name);
  if (key === 'coordinator') return 'coordinator';
  if (
    key === 'cuj-researcher' ||
    key === 'agent-architect' ||
    key === 'e2e-verifier' ||
    key === 'deck-auditor'
  ) {
    return 'subagent';
  }
  return 'agent';
}

function normalizeStage(stage) {
  if (typeof stage === 'string' && VALID_STAGES.has(stage)) return stage;
  return null;
}

function inferStageFromText(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const lower = text.toLowerCase();
  if (
    lower.includes('vibe-deck-html') ||
    lower.includes('deck-auditor') ||
    lower.includes('docs/deck') ||
    lower.includes('deck-template') ||
    lower.includes('github pages') ||
    lower.includes('pitch deck') ||
    lower.includes('gh api') ||
    lower.includes('gh repo') ||
    lower.includes('git push') ||
    lower.includes('gh pr')
  ) {
    return 'deck';
  }
  if (
    lower.includes('vibe-e2e') ||
    lower.includes('vibe_browser') ||
    lower.includes('e2e-verifier') ||
    lower.includes('playwright') ||
    lower.includes('agents-cli eval') ||
    lower.includes('eval run') ||
    lower.includes('run_local_tests') ||
    lower.includes('05_walkthrough') ||
    lower.includes('docs/evidence') ||
    /\be2e\b/.test(lower)
  ) {
    return 'e2e';
  }
  if (
    lower.includes('/plan') ||
    lower.includes('agent-architect') ||
    lower.includes('03_spec') ||
    lower.includes('04_slices') ||
    lower.includes('03_prd') ||
    lower.includes('05_plan') ||
    lower.includes('architecture')
  ) {
    return 'plan';
  }
  if (
    lower.includes('grill-me') ||
    lower.includes('vibe-brief') ||
    lower.includes('cuj-researcher') ||
    lower.includes('01_brief') ||
    lower.includes('02_cuj') ||
    lower.includes('search_web')
  ) {
    return 'ideate';
  }
  if (
    lower.includes('build') ||
    lower.includes('implement') ||
    lower.includes('frontend') ||
    lower.includes('backend') ||
    lower.includes('sidecar') ||
    lower.includes('canvas') ||
    lower.includes('hook') ||
    lower.includes('vibe-ui-m3') ||
    lower.includes('vibe-adk-agent') ||
    lower.includes('vibe-voice-live') ||
    lower.includes('vibe-deploy-cloud-run')
  ) {
    return 'build';
  }
  return null;
}

function inferStageFromName(name) {
  const key = normalizeNameKey(name);
  if (!key) return null;
  if (key.includes('cuj') || key.includes('brief') || key.includes('research')) return 'ideate';
  if (key.includes('arch') || key.includes('spec') || key.includes('plan')) return 'plan';
  if (key.includes('e2e') || key.includes('verif') || key.includes('test') || key.includes('qa')) {
    return 'e2e';
  }
  if (
    key.includes('deck') ||
    key.includes('ship') ||
    key.includes('doc') ||
    key.includes('audit')
  ) {
    return 'deck';
  }
  if (key === 'coordinator') return null;
  return 'build';
}

function parseTimestampMs(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return 0;
  const trimmed = raw.trim();
  let ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) return ms;
  // Handle "YYYY-MM-DD HH:MM:SS" board.jsonl timestamps
  const isoCandidate = trimmed.replace(' ', 'T');
  ms = Date.parse(isoCandidate);
  if (Number.isFinite(ms)) return ms;
  return 0;
}

function toIsoTimestamp(raw, fallbackIso) {
  const ms = parseTimestampMs(raw);
  if (ms > 0) {
    try {
      return new Date(ms).toISOString();
    } catch {
      return fallbackIso;
    }
  }
  return fallbackIso;
}

function isSyntheticId(id) {
  if (typeof id !== 'string' || !id.trim()) return true;
  return (
    id === 'session-default' ||
    id.startsWith('subagent:') ||
    id.startsWith('swarm:') ||
    id.startsWith('standby-')
  );
}

function findPreloadScript() {
  const nodePath = process.env.NODE_PATH || '';
  if (!nodePath) return null;
  const entries = nodePath.split(path.delimiter).filter(Boolean);
  for (const entry of entries) {
    const candidates = [
      path.join(entry, 'sidecar_sdk', 'preload.js'),
      path.join(entry, 'sidecar_sdk', 'dist', 'preload.js'),
      path.join(entry, 'dist', 'preload.js'),
      path.join(entry, 'preload.js'),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return fs.readFileSync(candidate, 'utf8');
        }
      } catch {
        // Ignore unreadable paths
      }
    }
  }
  return null;
}

function loadTelemetryFromDir(dirPath) {
  const agents = {};
  let recentEvents = [];
  let maxMtimeMs = -1;
  let hasLockFreeData = false;

  // 1. Read per-agent atomic state files from <stateDir>/agents/*.json
  const agentsDir = path.join(dirPath, 'agents');
  try {
    const entries = fs.readdirSync(agentsDir, { withFileTypes: true });
    for (const dirent of entries) {
      if (!dirent.isFile() || !dirent.name.endsWith('.json')) continue;
      const filePath = path.join(agentsDir, dirent.name);
      try {
        const stat = fs.statSync(filePath);
        const raw = fs.readFileSync(filePath, 'utf8');
        if (!raw.trim()) continue;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
        const key =
          typeof parsed.id === 'string' && parsed.id.trim()
            ? parsed.id.trim()
            : dirent.name.slice(0, -5);
        agents[key] = parsed;
        hasLockFreeData = true;
        const seenMs = Math.max(stat.mtimeMs, parseTimestampMs(parsed.lastSeenMs) || 0);
        if (seenMs > maxMtimeMs) maxMtimeMs = seenMs;
      } catch {
        // Ignore unreadable or partially written file
      }
    }
  } catch {
    // Missing agents/ directory is non-fatal
  }

  // 2. Read last 25 lines of <stateDir>/events.jsonl
  const eventsPath = path.join(dirPath, 'events.jsonl');
  try {
    const stat = fs.statSync(eventsPath);
    if (stat.isFile()) {
      const raw = fs.readFileSync(eventsPath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
      const tail = lines.slice(-25);
      for (const line of tail) {
        try {
          const ev = JSON.parse(line);
          if (ev && typeof ev === 'object' && !Array.isArray(ev)) {
            recentEvents.push(ev);
          }
        } catch {
          // Ignore malformed JSONL line
        }
      }
      if (recentEvents.length > 0) {
        hasLockFreeData = true;
        if (stat.mtimeMs > maxMtimeMs) maxMtimeMs = stat.mtimeMs;
      }
    }
  } catch {
    // Missing events.jsonl is non-fatal
  }

  // 3. Backward-compatible fallback (or merge) with legacy <stateDir>/live_state.json
  let legacyStage = null;
  const legacyPath = path.join(dirPath, 'live_state.json');
  try {
    const stat = fs.statSync(legacyPath);
    if (stat.isFile()) {
      const raw = fs.readFileSync(legacyPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (!hasLockFreeData) {
          return { state: parsed, mtimeMs: stat.mtimeMs };
        }
        if (parsed.agents && typeof parsed.agents === 'object') {
          const legacyList = Array.isArray(parsed.agents)
            ? parsed.agents
            : Object.values(parsed.agents);
          for (const entry of legacyList) {
            if (!entry || typeof entry !== 'object') continue;
            const key = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : null;
            if (key && !agents[key]) {
              agents[key] = entry;
            }
          }
        }
        if (recentEvents.length === 0 && Array.isArray(parsed.recentEvents)) {
          recentEvents = parsed.recentEvents.slice(-25);
        }
        legacyStage = normalizeStage(parsed.currentStage);
        if (stat.mtimeMs > maxMtimeMs) maxMtimeMs = stat.mtimeMs;
      }
    }
  } catch {
    // Missing or unreadable legacy live_state.json is non-fatal
  }

  if (!hasLockFreeData) return null;

  const agentList = Object.values(agents).sort(
    (a, b) => (parseTimestampMs(b?.lastSeenMs) || 0) - (parseTimestampMs(a?.lastSeenMs) || 0),
  );
  const newestAgentStage = agentList.length > 0 ? normalizeStage(agentList[0]?.stage) : null;
  const newestEventStage =
    recentEvents.length > 0 ? normalizeStage(recentEvents[recentEvents.length - 1]?.stage) : null;
  const currentStage = newestAgentStage || newestEventStage || legacyStage || 'ideate';
  const updatedAt = maxMtimeMs > 0 ? new Date(maxMtimeMs).toISOString() : new Date().toISOString();

  return {
    state: {
      version: 1,
      updatedAt,
      currentStage,
      agents,
      recentEvents,
    },
    mtimeMs: maxMtimeMs,
  };
}

function readTelemetryState() {
  const candidates = [];
  if (process.env.PLUGIN_DATA) {
    candidates.push({
      dirPath: process.env.PLUGIN_DATA,
      preferred: true,
    });
  } else if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    candidates.push({
      dirPath: process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR,
      preferred: false,
    });
  }
  candidates.push({
    dirPath: path.join(os.homedir(), '.gemini', 'vibe-games-v2-state'),
    preferred: false,
  });

  const seen = new Set();
  let bestState = null;
  let bestMtime = -1;

  for (const item of candidates) {
    const resolved = path.resolve(item.dirPath);
    if (seen.has(resolved)) continue;
    seen.add(resolved);

    const loaded = loadTelemetryFromDir(resolved);
    if (!loaded) continue;
    if (item.preferred) return loaded.state;
    if (loaded.mtimeMs > bestMtime) {
      bestMtime = loaded.mtimeMs;
      bestState = loaded.state;
    }
  }

  return bestState;
}

function collectBrainRoots() {
  const roots = new Set();

  if (process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR) {
    roots.add(path.resolve(process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR, 'brain'));
  }

  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    const execDir = path.resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
    roots.add(path.join(execDir, 'brain'));

    // Walk up looking for sidecar_data/<plugin>/<sidecar> -> sibling brain/
    let cursor = execDir;
    for (let depth = 0; depth < 6; depth += 1) {
      if (path.basename(cursor) === 'sidecar_data') {
        roots.add(path.join(path.dirname(cursor), 'brain'));
        break;
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }

  const home = os.homedir();
  roots.add(path.join(home, '.gemini', 'antigravity', 'brain'));
  roots.add(path.join(home, '.gemini', 'antigravity-cli', 'brain'));

  return Array.from(roots);
}

function readBoardPosts(boardPath) {
  const posts = [];
  try {
    const stat = fs.statSync(boardPath);
    if (!stat.isFile()) return posts;
    const raw = fs.readFileSync(boardPath, 'utf8');
    const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const tail = lines.slice(-80);
    for (const line of tail) {
      try {
        const entry = JSON.parse(line);
        if (entry && typeof entry === 'object' && typeof entry.text === 'string') {
          posts.push(entry);
        }
      } catch {
        // Ignore malformed JSONL lines
      }
    }
  } catch {
    // Ignore unreadable or missing board.jsonl
  }
  return posts;
}

function discoverActiveSwarm(requestedConv, nowMs) {
  const brainRoots = collectBrainRoots();
  let preferredMatch = null;
  let newestActive = null;

  for (const brainRoot of brainRoots) {
    let entries;
    try {
      entries = fs.readdirSync(brainRoot, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const dirent of entries) {
      if (!dirent.isDirectory()) continue;
      const convId = dirent.name;
      const swarmDir = path.join(brainRoot, convId, '.system_generated', 'swarm');
      const membersPath = path.join(swarmDir, 'members.json');
      const boardPath = path.join(swarmDir, 'board.jsonl');

      let membersStat = null;
      let boardStat = null;
      try {
        membersStat = fs.statSync(membersPath);
      } catch {
        membersStat = null;
      }
      try {
        boardStat = fs.statSync(boardPath);
      } catch {
        boardStat = null;
      }

      if (!membersStat && !boardStat) continue;

      const mtimeMs = Math.max(
        membersStat && membersStat.isFile() ? membersStat.mtimeMs : 0,
        boardStat && boardStat.isFile() ? boardStat.mtimeMs : 0,
      );
      if (mtimeMs <= 0) continue;

      const isFresh = nowMs - mtimeMs <= STALE_TTL_MS;
      const shouldInspectForConv = Boolean(requestedConv);

      if (!isFresh && !shouldInspectForConv) continue;

      let parsedMembers = null;
      if (membersStat && membersStat.isFile()) {
        try {
          parsedMembers = JSON.parse(fs.readFileSync(membersPath, 'utf8'));
        } catch {
          parsedMembers = null;
        }
      }

      let matchesConv = false;
      if (requestedConv) {
        if (convId === requestedConv) {
          matchesConv = true;
        } else if (parsedMembers && parsedMembers.members && typeof parsedMembers.members === 'object') {
          for (const memberInfo of Object.values(parsedMembers.members)) {
            if (memberInfo && memberInfo.conversation_id === requestedConv) {
              matchesConv = true;
              break;
            }
          }
        }
      }

      const candidate = {
        convId,
        mtimeMs,
        membersData: parsedMembers,
        boardPath,
      };

      if (matchesConv) {
        if (!preferredMatch || candidate.mtimeMs > preferredMatch.mtimeMs) {
          preferredMatch = candidate;
        }
      } else if (isFresh) {
        if (!newestActive || candidate.mtimeMs > newestActive.mtimeMs) {
          newestActive = candidate;
        }
      }
    }
  }

  const chosen = preferredMatch || newestActive;
  if (!chosen) return null;

  return {
    convId: chosen.convId,
    mtimeMs: chosen.mtimeMs,
    title:
      chosen.membersData && typeof chosen.membersData.title === 'string'
        ? sanitizeText(chosen.membersData.title, 80)
        : '',
    members:
      chosen.membersData &&
      chosen.membersData.members &&
      typeof chosen.membersData.members === 'object'
        ? chosen.membersData.members
        : {},
    posts: readBoardPosts(chosen.boardPath),
  };
}

function buildStateResponse(requestedConv) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const telemetry = readTelemetryState();
  const swarm = discoverActiveSwarm(requestedConv, nowMs);

  // 1. Parse telemetry agents (filtering stale > 2h, idling > 25s)
  const telemetryByConvId = new Map();
  const telemetryByName = new Map();
  const telemetryAgents = [];

  if (telemetry && telemetry.agents && typeof telemetry.agents === 'object') {
    const rawEntries = Array.isArray(telemetry.agents)
      ? telemetry.agents
      : Object.values(telemetry.agents);

    for (const raw of rawEntries) {
      if (!raw || typeof raw !== 'object') continue;
      const lastSeenMs = parseTimestampMs(raw.lastSeenMs) || 0;
      if (lastSeenMs > 0 && nowMs - lastSeenMs > STALE_TTL_MS) continue;

      const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : 'session-default';
      const rawName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : rawId;
      const role = normalizeRole(raw.role, rawName);
      let status = typeof raw.status === 'string' && VALID_STATUSES.has(raw.status) ? raw.status : 'idle';
      let activity = sanitizeText(raw.activity || '', 48);
      const timeoutMs = status === 'grilling' ? GRILL_IDLE_TIMEOUT_MS : IDLE_TIMEOUT_MS;
      const isFresh = lastSeenMs > 0 && nowMs - lastSeenMs <= timeoutMs;

      if (lastSeenMs > 0 && !isFresh) {
        if (status === 'working' || status === 'grilling') {
          status = 'idle';
          activity = 'Warming up by the fire';
        } else if (status !== 'done') {
          status = 'idle';
        }
      }

      if (!activity) {
        activity =
          status === 'grilling'
            ? 'Grilling scope (your turn!)'
            : status === 'working'
              ? 'Working on stage'
              : 'Warming up by the fire';
      }

      const stage =
        normalizeStage(raw.stage) ||
        inferStageFromName(rawName) ||
        normalizeStage(telemetry.currentStage) ||
        'build';

      const conversationId = isSyntheticId(rawId) ? null : rawId;

      const normalized = {
        id: rawId,
        conversationId,
        name: normalizeNameKey(rawName) || rawName,
        displayName: formatDisplayName(rawName, role),
        role,
        model: typeof raw.model === 'string' ? sanitizeText(raw.model, 64) : '',
        stage,
        status,
        activity,
        toolName: typeof raw.toolName === 'string' ? sanitizeText(raw.toolName, 48) : '',
        isStandby: false,
        lastSeenMs,
        _isFresh: isFresh,
      };

      telemetryAgents.push(normalized);
      if (conversationId) {
        telemetryByConvId.set(conversationId, normalized);
      }
      const nameKey = normalizeNameKey(normalized.name);
      if (nameKey) {
        const existing = telemetryByName.get(nameKey);
        if (!existing || normalized.lastSeenMs >= existing.lastSeenMs) {
          telemetryByName.set(nameKey, normalized);
        }
      }
    }
  }

  // 2. Process swarm board posts
  const latestPostByAgent = new Map();
  const boardTickerItems = [];

  if (swarm && Array.isArray(swarm.posts)) {
    for (const post of swarm.posts) {
      const agentKey = normalizeNameKey(post.agent || '');
      const text = sanitizeText(post.text || '', 90);
      if (!text) continue;

      const postMs = parseTimestampMs(post.time) || swarm.mtimeMs || nowMs;
      const postIso = toIsoTimestamp(post.time, nowIso);
      const postStage =
        inferStageFromText(text) ||
        inferStageFromName(agentKey) ||
        normalizeStage(telemetry?.currentStage) ||
        'build';

      if (agentKey) {
        latestPostByAgent.set(agentKey, { text, ms: postMs, iso: postIso, stage: postStage });
      }

      const hasMention = /@[a-z0-9_-]+/i.test(text);
      if (hasMention || boardTickerItems.length < 10) {
        const role = agentKey === 'coordinator' ? 'coordinator' : 'worker';
        boardTickerItems.push({
          ts: postIso,
          agent: formatDisplayName(agentKey || 'swarm', role),
          stage: postStage,
          text,
          kind: 'board',
          _ms: postMs,
        });
      }
    }
  }

  // 3. Merge swarm members + telemetry into unified agents list
  const unifiedAgents = [];
  const consumedTelemetryIds = new Set();
  const presentNameKeys = new Set();

  if (swarm && swarm.members && typeof swarm.members === 'object') {
    for (const [memberName, info] of Object.entries(swarm.members)) {
      if (!info || typeof info !== 'object') continue;
      const memberKey = normalizeNameKey(memberName);
      if (!memberKey) continue;

      const convId =
        typeof info.conversation_id === 'string' && info.conversation_id.trim()
          ? info.conversation_id.trim()
          : null;

      let matchedTel = convId ? telemetryByConvId.get(convId) : null;
      if (!matchedTel) {
        matchedTel = telemetryByName.get(memberKey) || null;
      }

      if (info.killed === true && !(matchedTel && matchedTel._isFresh)) {
        continue;
      }

      if (matchedTel) {
        consumedTelemetryIds.add(matchedTel.id);
      }

      const role = info.role === 'coordinator' || memberKey === 'coordinator' ? 'coordinator' : 'worker';
      const wakeMode = typeof info.wake_mode === 'string' ? info.wake_mode.toLowerCase() : '';
      const latestPost = latestPostByAgent.get(memberKey) || null;

      let status;
      if (matchedTel && matchedTel._isFresh && matchedTel.status === 'grilling') {
        status = 'grilling';
      } else if (wakeMode === 'working') {
        status = 'working';
      } else if (wakeMode === 'mentions' || wakeMode === 'any') {
        status = 'idle';
      } else if (matchedTel) {
        status = matchedTel.status;
      } else {
        status = 'idle';
      }

      const stage =
        (matchedTel && matchedTel._isFresh && normalizeStage(matchedTel.stage)) ||
        inferStageFromName(memberKey) ||
        (latestPost && normalizeStage(latestPost.stage)) ||
        (matchedTel && normalizeStage(matchedTel.stage)) ||
        normalizeStage(telemetry?.currentStage) ||
        'build';

      let activity = '';
      if (matchedTel && matchedTel._isFresh && matchedTel.activity) {
        if (status === 'idle' && matchedTel.status === 'working') {
          activity = 'Warming up by the fire';
        } else {
          activity = matchedTel.activity;
        }
      } else if (status === 'working') {
        if (latestPost && latestPost.text) {
          activity = sanitizeText(latestPost.text, 48);
        } else if (role === 'coordinator') {
          activity = 'Coordinating swarm';
        } else {
          const stageObj = STAGES.find((s) => s.id === stage);
          activity = `Working on ${stageObj ? stageObj.label : 'stage'}`;
        }
      } else {
        activity = wakeMode === 'mentions' ? 'Waiting for @mention' : 'Warming up by the fire';
      }

      const model = sanitizeText(
        info.applied_model || info.model || (matchedTel ? matchedTel.model : '') || '',
        64,
      );

      const lastSeenMs = Math.max(
        matchedTel ? matchedTel.lastSeenMs : 0,
        latestPost ? latestPost.ms : 0,
        swarm.mtimeMs || 0,
      );

      unifiedAgents.push({
        id: convId || `swarm-${memberKey}`,
        conversationId: convId,
        name: memberKey,
        displayName: `@${memberKey}`,
        role,
        model,
        stage,
        status,
        activity,
        toolName: matchedTel && matchedTel._isFresh ? matchedTel.toolName : '',
        isStandby: false,
        lastSeenMs,
      });
      presentNameKeys.add(memberKey);
    }
  }

  // Append telemetry agents that were not merged into swarm members
  for (const tel of telemetryAgents) {
    if (consumedTelemetryIds.has(tel.id)) continue;
    const nameKey = normalizeNameKey(tel.name);
    if (isSyntheticId(tel.id) && nameKey && presentNameKeys.has(nameKey)) continue;

    unifiedAgents.push({
      id: tel.id,
      conversationId: tel.conversationId,
      name: tel.name,
      displayName: tel.displayName,
      role: tel.role,
      model: tel.model,
      stage: tel.stage,
      status: tel.status,
      activity: tel.activity,
      toolName: tel.toolName,
      isStandby: false,
      lastSeenMs: tel.lastSeenMs,
    });
    if (nameKey) presentNameKeys.add(nameKey);
  }

  // 4. Append cozy coffee-shop standby crew for any missing default roster slots
  for (const standby of STANDBY_ROSTER) {
    const key = normalizeNameKey(standby.name);
    if (presentNameKeys.has(key)) continue;
    unifiedAgents.push({
      id: `standby-${key}`,
      conversationId: null,
      name: standby.name,
      displayName: standby.displayName,
      role: standby.role,
      model: '',
      stage: standby.stage,
      status: 'idle',
      activity: standby.activity,
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    });
    presentNameKeys.add(key);
  }

  // 5. Merge telemetry recentEvents and swarm board posts into ticker
  const mergedTicker = [];
  if (telemetry && Array.isArray(telemetry.recentEvents)) {
    for (const ev of telemetry.recentEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const text = sanitizeText(ev.text || '', 90);
      if (!text) continue;
      const evMs = parseTimestampMs(ev.ts);
      if (evMs > 0 && nowMs - evMs > STALE_TTL_MS) continue;
      const agentName = typeof ev.agent === 'string' && ev.agent.trim() ? ev.agent.trim() : 'agent';
      const role = normalizeRole(null, agentName);
      const stage =
        normalizeStage(ev.stage) ||
        inferStageFromText(text) ||
        inferStageFromName(agentName) ||
        'build';
      const kind = typeof ev.kind === 'string' && VALID_KINDS.has(ev.kind) ? ev.kind : 'tool';
      mergedTicker.push({
        ts: toIsoTimestamp(ev.ts, nowIso),
        agent: formatDisplayName(agentName, role),
        stage,
        text,
        kind,
        _ms: evMs || nowMs,
      });
    }
  }

  for (const item of boardTickerItems) {
    mergedTicker.push(item);
  }

  mergedTicker.sort((a, b) => a._ms - b._ms);
  const ticker = mergedTicker.slice(-25).map(({ _ms, ...rest }) => rest);

  // 6. Determine mode and currentStage
  const liveAgents = unifiedAgents.filter((a) => !a.isStandby);
  const mode = liveAgents.length > 0 || ticker.length > 0 ? 'live' : 'standby';

  let currentStage = null;
  const workingLive = liveAgents
    .filter((a) => a.status === 'working' || a.status === 'grilling')
    .sort((a, b) => b.lastSeenMs - a.lastSeenMs);

  if (workingLive.length > 0) {
    currentStage = workingLive[0].stage;
  } else if (liveAgents.length > 0 && normalizeStage(telemetry?.currentStage)) {
    currentStage = normalizeStage(telemetry.currentStage);
  } else if (ticker.length > 0 && normalizeStage(ticker[ticker.length - 1].stage)) {
    currentStage = normalizeStage(ticker[ticker.length - 1].stage);
  } else if (liveAgents.length > 0) {
    const newestLive = [...liveAgents].sort((a, b) => b.lastSeenMs - a.lastSeenMs)[0];
    currentStage = newestLive.stage;
  } else {
    currentStage = 'ideate';
  }

  return {
    mode,
    updatedAt: nowIso,
    swarmTitle: swarm ? swarm.title : '',
    currentStage,
    stages: STAGES,
    agents: unifiedAgents,
    ticker,
  };
}

function sendResponse(res, statusCode, contentType, body) {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function serveStaticFile(res, fileName, contentType) {
  const filePath = path.join(__dirname, fileName);
  try {
    const data = fs.readFileSync(filePath);
    sendResponse(res, 200, contentType, data);
  } catch {
    sendResponse(res, 404, 'text/plain; charset=utf-8', `Not found: ${fileName}\n`);
  }
}

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    sendResponse(res, 405, 'application/json; charset=utf-8', JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || '/', `http://${HOST}`);
  } catch {
    sendResponse(res, 400, 'application/json; charset=utf-8', JSON.stringify({ error: 'Invalid URL' }));
    return;
  }

  const { pathname, searchParams } = parsedUrl;

  if (pathname === '/' || pathname === '/index.html') {
    serveStaticFile(res, 'index.html', 'text/html; charset=utf-8');
    return;
  }

  if (pathname === '/styles.css') {
    serveStaticFile(res, 'styles.css', 'text/css; charset=utf-8');
    return;
  }

  if (pathname === '/stage.js') {
    serveStaticFile(res, 'stage.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/preload.js') {
    const preload = findPreloadScript() || PRELOAD_SHIM;
    sendResponse(res, 200, 'application/javascript; charset=utf-8', preload);
    return;
  }

  if (pathname === '/api/state') {
    try {
      const requestedConv = (searchParams.get('conv') || '').trim() || null;
      const payload = buildStateResponse(requestedConv);
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(payload));
    } catch {
      const fallback = {
        mode: 'standby',
        updatedAt: new Date().toISOString(),
        swarmTitle: '',
        currentStage: 'ideate',
        stages: STAGES,
        agents: STANDBY_ROSTER.map((s) => ({
          id: `standby-${s.name}`,
          conversationId: null,
          name: s.name,
          displayName: s.displayName,
          role: s.role,
          model: '',
          stage: s.stage,
          status: 'idle',
          activity: s.activity,
          toolName: '',
          isStandby: true,
          lastSeenMs: 0,
        })),
        ticker: [],
      };
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(fallback));
    }
    return;
  }

  if (pathname === '/api/health') {
    sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify({ status: 'ok' }));
    return;
  }

  sendResponse(res, 404, 'application/json; charset=utf-8', JSON.stringify({ error: 'Not found' }));
});

const port = resolvePort(process.argv.slice(2));

server.listen(port, HOST, () => {
  process.stdout.write(`Christmas Stage listening at http://${HOST}:${port}/\n`);
});

function shutdown() {
  const forceExit = setTimeout(() => process.exit(0), 1000);
  forceExit.unref();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
