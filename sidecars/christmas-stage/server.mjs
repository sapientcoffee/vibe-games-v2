import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4321;
const IDLE_TIMEOUT_MS = 45000;
const IN_FLIGHT_TOOL_TIMEOUT_MS = 300000;
const GRILL_IDLE_TIMEOUT_MS = 600000;
const STALE_TTL_MS = 7200000;
const MAX_POST_BODY_BYTES = 8192;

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

function resolveCanonicalProjectRoot(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return '';
  let resolved;
  try {
    resolved = path.resolve(rawPath.trim());
  } catch {
    return '';
  }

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
          const normalized = gitDirAbs.replace(/\\/g, '/');
          const wtIdx = normalized.lastIndexOf('/.git/worktrees/');
          if (wtIdx > 0) {
            return path.resolve(normalized.slice(0, wtIdx));
          }
          if (path.basename(gitDirAbs) === '.git') {
            return path.dirname(gitDirAbs);
          }
        }
        return cursor;
      }
    } catch {
      // No .git here; keep walking upward
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  return resolved;
}

function resolveCliProject(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--project' && i + 1 < argv.length) {
      const candidate = resolveCanonicalProjectRoot(argv[i + 1]);
      if (candidate) return candidate;
    } else if (arg.startsWith('--project=')) {
      const candidate = resolveCanonicalProjectRoot(arg.slice('--project='.length));
      if (candidate) return candidate;
    }
  }
  if (process.env.VIBE_STAGE_PROJECT && process.env.VIBE_STAGE_PROJECT.trim()) {
    return resolveCanonicalProjectRoot(process.env.VIBE_STAGE_PROJECT);
  }
  return '';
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
    lower.includes('capture_deck') ||
    lower.includes('github pages') ||
    lower.includes('gh-pages') ||
    lower.includes('pitch deck')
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
    lower.includes('pytest') ||
    lower.includes('vitest') ||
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
    lower.includes('05_plan')
  ) {
    return 'plan';
  }
  if (
    lower.includes('grill-me') ||
    lower.includes('vibe-brief') ||
    lower.includes('cuj-researcher') ||
    lower.includes('01_brief') ||
    lower.includes('02_cuj')
  ) {
    return 'ideate';
  }
  if (
    lower.includes('frontend') ||
    lower.includes('backend') ||
    lower.includes('sidecar') ||
    lower.includes('vibe-ui-m3') ||
    lower.includes('vibe-adk-agent') ||
    lower.includes('vibe-voice-live') ||
    lower.includes('vibe-deploy-cloud-run') ||
    lower.includes('npm run build') ||
    lower.includes('slice 1') ||
    lower.includes('slice 2')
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
  if (key.includes('deck') || key.includes('ship') || key.includes('audit')) {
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

function collectTelemetryDirs() {
  const rawDirs = [];

  if (process.env.VIBE_STAGE_STATE_DIR && process.env.VIBE_STAGE_STATE_DIR.trim()) {
    rawDirs.push(process.env.VIBE_STAGE_STATE_DIR.trim());
  }
  rawDirs.push(path.join(os.homedir(), '.gemini', 'vibe-games-v2-state'));
  if (process.env.PLUGIN_DATA && process.env.PLUGIN_DATA.trim()) {
    rawDirs.push(process.env.PLUGIN_DATA.trim());
  }

  // Also check sibling plugin_data/<plugin> when sidecar runs under sidecar_data/<plugin>/<sidecar>
  const appDirs = [
    process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR,
    process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR,
  ].filter((v) => typeof v === 'string' && v.trim());

  for (const dir of appDirs) {
    const abs = path.resolve(dir);
    rawDirs.push(abs);
    let cursor = abs;
    for (let depth = 0; depth < 6; depth += 1) {
      if (path.basename(cursor) === 'sidecar_data') {
        const appRoot = path.dirname(cursor);
        const rel = path.relative(cursor, abs);
        const pluginSegment = rel.split(path.sep)[0];
        if (pluginSegment && pluginSegment !== '..') {
          rawDirs.push(path.join(appRoot, 'plugin_data', pluginSegment));
        }
        rawDirs.push(path.join(appRoot, 'plugin_data', 'vibe-games-v2'));
        break;
      }
      const parent = path.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }

  const unique = [];
  const seen = new Set();
  for (const dir of rawDirs) {
    try {
      const resolved = path.resolve(dir);
      if (!seen.has(resolved)) {
        seen.add(resolved);
        unique.push(resolved);
      }
    } catch {
      // Ignore invalid path
    }
  }
  return unique;
}

function readPersistedPin() {
  const dirs = collectTelemetryDirs();
  let bestPin = '';
  let bestMtime = -1;

  for (const dir of dirs) {
    const pinPath = path.join(dir, 'pinned_project.json');
    try {
      const stat = fs.statSync(pinPath);
      if (!stat.isFile()) continue;
      const parsed = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
      if (parsed && typeof parsed === 'object' && stat.mtimeMs >= bestMtime) {
        bestMtime = stat.mtimeMs;
        bestPin =
          typeof parsed.projectRoot === 'string' && parsed.projectRoot.trim()
            ? resolveCanonicalProjectRoot(parsed.projectRoot)
            : '';
      }
    } catch {
      // Missing or unreadable pin file is non-fatal
    }
  }

  return bestPin;
}

function writePersistedPin(projectRoot) {
  const canonical = projectRoot ? resolveCanonicalProjectRoot(projectRoot) : '';
  const payload =
    JSON.stringify(
      {
        projectRoot: canonical || null,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ) + '\n';

  const dirs = collectTelemetryDirs();
  let wroteAny = false;
  for (const dir of dirs) {
    // Only write to primary/canonical state dirs or already-existing telemetry dirs
    const isPrimary =
      (process.env.VIBE_STAGE_STATE_DIR &&
        path.resolve(process.env.VIBE_STAGE_STATE_DIR) === dir) ||
      dir === path.resolve(path.join(os.homedir(), '.gemini', 'vibe-games-v2-state')) ||
      (process.env.PLUGIN_DATA && path.resolve(process.env.PLUGIN_DATA) === dir) ||
      (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR &&
        path.resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) === dir);

    if (!isPrimary && !fs.existsSync(dir)) continue;

    try {
      fs.mkdirSync(dir, { recursive: true });
      const pinPath = path.join(dir, 'pinned_project.json');
      const tmpPath = `${pinPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, pinPath);
      wroteAny = true;
    } catch {
      // Ignore unwritable candidate directory
    }
  }
  return { ok: wroteAny, pinnedProject: canonical || null };
}

function loadTelemetryFromDir(dirPath) {
  const agents = {};
  let recentEvents = [];
  let maxMtimeMs = -1;
  let hasData = false;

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
        hasData = true;
        const seenMs = Math.max(stat.mtimeMs, parseTimestampMs(parsed.lastSeenMs) || 0);
        if (seenMs > maxMtimeMs) maxMtimeMs = seenMs;
      } catch {
        // Ignore unreadable or partially written file
      }
    }
  } catch {
    // Missing agents/ directory is non-fatal
  }

  // 2. Read last 100 lines of <stateDir>/events.jsonl (enough to filter per project cleanly)
  const eventsPath = path.join(dirPath, 'events.jsonl');
  try {
    const stat = fs.statSync(eventsPath);
    if (stat.isFile()) {
      const raw = fs.readFileSync(eventsPath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
      const tail = lines.slice(-100);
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
        hasData = true;
        if (stat.mtimeMs > maxMtimeMs) maxMtimeMs = stat.mtimeMs;
      }
    }
  } catch {
    // Missing events.jsonl is non-fatal
  }

  // 3. Backward-compatible merge with legacy <stateDir>/live_state.json
  let legacyStage = null;
  const legacyPath = path.join(dirPath, 'live_state.json');
  try {
    const stat = fs.statSync(legacyPath);
    if (stat.isFile()) {
      const raw = fs.readFileSync(legacyPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        if (parsed.agents && typeof parsed.agents === 'object') {
          const legacyList = Array.isArray(parsed.agents)
            ? parsed.agents
            : Object.values(parsed.agents);
          for (const entry of legacyList) {
            if (!entry || typeof entry !== 'object') continue;
            const key = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : null;
            if (key && !agents[key]) {
              agents[key] = entry;
              hasData = true;
            }
          }
        }
        if (recentEvents.length === 0 && Array.isArray(parsed.recentEvents)) {
          recentEvents = parsed.recentEvents.slice(-50);
          if (recentEvents.length > 0) hasData = true;
        }
        legacyStage = normalizeStage(parsed.currentStage);
        if (stat.mtimeMs > maxMtimeMs) maxMtimeMs = stat.mtimeMs;
      }
    }
  } catch {
    // Missing or unreadable legacy live_state.json is non-fatal
  }

  if (!hasData) return null;

  return {
    agents,
    recentEvents,
    legacyStage,
    mtimeMs: maxMtimeMs,
  };
}

function readMergedTelemetryState() {
  const dirs = collectTelemetryDirs();
  const mergedAgents = {};
  const eventMap = new Map();
  let maxMtimeMs = -1;
  let legacyStage = null;
  let foundAny = false;

  for (const dirPath of dirs) {
    const loaded = loadTelemetryFromDir(dirPath);
    if (!loaded) continue;
    foundAny = true;
    if (loaded.mtimeMs > maxMtimeMs) {
      maxMtimeMs = loaded.mtimeMs;
      if (loaded.legacyStage) legacyStage = loaded.legacyStage;
    }

    for (const [id, entry] of Object.entries(loaded.agents)) {
      const prev = mergedAgents[id];
      const prevMs = parseTimestampMs(prev?.lastSeenMs) || 0;
      const nextMs = parseTimestampMs(entry?.lastSeenMs) || 0;
      if (!prev || nextMs >= prevMs) {
        mergedAgents[id] = entry;
      }
    }

    for (const ev of loaded.recentEvents) {
      const dedupeKey = `${ev.ts || ''}|${ev.convId || ''}|${ev.agent || ''}|${ev.text || ''}`;
      if (!eventMap.has(dedupeKey)) {
        eventMap.set(dedupeKey, ev);
      }
    }
  }

  if (!foundAny) return null;

  const recentEvents = Array.from(eventMap.values()).sort(
    (a, b) => parseTimestampMs(a.ts) - parseTimestampMs(b.ts),
  );
  const agentList = Object.values(mergedAgents).sort(
    (a, b) => (parseTimestampMs(b?.lastSeenMs) || 0) - (parseTimestampMs(a?.lastSeenMs) || 0),
  );
  const newestAgentStage = agentList.length > 0 ? normalizeStage(agentList[0]?.stage) : null;
  const newestEventStage =
    recentEvents.length > 0 ? normalizeStage(recentEvents[recentEvents.length - 1]?.stage) : null;
  const currentStage = newestAgentStage || newestEventStage || legacyStage || 'ideate';
  const updatedAt = maxMtimeMs > 0 ? new Date(maxMtimeMs).toISOString() : new Date().toISOString();

  return {
    version: 2,
    updatedAt,
    currentStage,
    agents: mergedAgents,
    recentEvents,
  };
}

function collectBrainRoots() {
  const roots = new Set();

  if (process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR) {
    roots.add(path.resolve(process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR, 'brain'));
  }

  if (process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
    const execDir = path.resolve(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR);
    roots.add(path.join(execDir, 'brain'));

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

function inferProjectFromSwarmDir(convDir, convId, membersData, convToProject) {
  if (convToProject.has(convId)) {
    return convToProject.get(convId);
  }
  if (membersData && membersData.members && typeof membersData.members === 'object') {
    for (const memberInfo of Object.values(membersData.members)) {
      if (!memberInfo || typeof memberInfo !== 'object') continue;
      if (memberInfo.conversation_id && convToProject.has(memberInfo.conversation_id)) {
        return convToProject.get(memberInfo.conversation_id);
      }
      if (typeof memberInfo.workspace === 'string' && memberInfo.workspace.startsWith('/')) {
        return resolveCanonicalProjectRoot(memberInfo.workspace);
      }
    }
  }

  // Best-effort check of transcript.jsonl header for workspace path
  const transcriptPath = path.join(convDir, '.system_generated', 'logs', 'transcript.jsonl');
  try {
    const fd = fs.openSync(transcriptPath, 'r');
    try {
      const buf = Buffer.alloc(4096);
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
      if (bytesRead > 0) {
        const chunk = buf.toString('utf8', 0, bytesRead);
        const wsMatch = chunk.match(/"(?:workspacePaths?|cwd)"\s*:\s*\[?\s*"([^"]+)"/);
        if (wsMatch && wsMatch[1]) {
          return resolveCanonicalProjectRoot(wsMatch[1]);
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // Missing or unreadable transcript is non-fatal
  }

  return '';
}

function discoverProjectSwarms({ requestedConv, effectiveProject, convToProject, nowMs }) {
  const brainRoots = collectBrainRoots();
  const matched = [];
  let preferredByConv = null;
  let newestUnpinned = null;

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
      const convDir = path.join(brainRoot, convId);
      const swarmDir = path.join(convDir, '.system_generated', 'swarm');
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
      if (!isFresh && !requestedConv) continue;

      let parsedMembers = null;
      if (membersStat && membersStat.isFile()) {
        try {
          parsedMembers = JSON.parse(fs.readFileSync(membersPath, 'utf8'));
        } catch {
          parsedMembers = null;
        }
      }

      const swarmProject = inferProjectFromSwarmDir(convDir, convId, parsedMembers, convToProject);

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
        projectRoot: swarmProject,
        title:
          parsedMembers && typeof parsedMembers.title === 'string'
            ? sanitizeText(parsedMembers.title, 80)
            : '',
        members:
          parsedMembers && parsedMembers.members && typeof parsedMembers.members === 'object'
            ? parsedMembers.members
            : {},
        boardPath,
      };

      if (effectiveProject) {
        // Strict project filter: only include swarms belonging to the pinned project!
        if (swarmProject && swarmProject === effectiveProject && (isFresh || matchesConv)) {
          matched.push(candidate);
        }
      } else {
        if (matchesConv) {
          if (!preferredByConv || candidate.mtimeMs > preferredByConv.mtimeMs) {
            preferredByConv = candidate;
          }
        } else if (isFresh) {
          if (!newestUnpinned || candidate.mtimeMs > newestUnpinned.mtimeMs) {
            newestUnpinned = candidate;
          }
        }
      }
    }
  }

  let chosenList = [];
  if (effectiveProject) {
    matched.sort((a, b) => b.mtimeMs - a.mtimeMs);
    chosenList = matched.slice(0, 4);
  } else {
    const single = preferredByConv || newestUnpinned;
    if (single) chosenList = [single];
  }

  return chosenList.map((item) => ({
    convId: item.convId,
    mtimeMs: item.mtimeMs,
    projectRoot: item.projectRoot,
    title: item.title,
    members: item.members,
    posts: readBoardPosts(item.boardPath),
  }));
}

function fileHasContent(absPath, minBytes = 20) {
  try {
    const stat = fs.statSync(absPath);
    return stat.isFile() && stat.size >= minBytes;
  } catch {
    return false;
  }
}

function listMatchingFiles(dirPath, predicate, maxEntries = 20) {
  const found = [];
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const dirent of entries) {
      if (dirent.name.startsWith('.')) continue;
      if (!predicate || predicate(dirent)) {
        found.push(dirent.name);
        if (found.length >= maxEntries) break;
      }
    }
  } catch {
    // Missing or unreadable directory
  }
  return found;
}

function readExplicitStageFile(projectRoot) {
  const candidates = [
    path.join(projectRoot, '.vibe-stage.json'),
    path.join(projectRoot, 'docs', '.vibe-stage.json'),
  ];
  for (const filePath of candidates) {
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Optional file
    }
  }
  return null;
}

function inspectProjectStages(projectRoot, liveAgents) {
  const workingCounts = { ideate: 0, plan: 0, build: 0, e2e: 0, deck: 0 };
  const grillingCounts = { ideate: 0, plan: 0, build: 0, e2e: 0, deck: 0 };

  for (const a of liveAgents) {
    if (a.isStandby) continue;
    const st = normalizeStage(a.stage);
    if (!st) continue;
    if (a.status === 'working') workingCounts[st] += 1;
    if (a.status === 'grilling') grillingCounts[st] += 1;
  }

  let hasProjectDir = false;
  if (projectRoot) {
    try {
      hasProjectDir = fs.statSync(projectRoot).isDirectory();
    } catch {
      hasProjectDir = false;
    }
  }

  const artifacts = {
    ideate: [],
    plan: [],
    build: [],
    e2e: [],
    deck: [],
  };

  let ideateDone = false;
  let planDone = false;
  let buildDone = false;
  let e2eDone = false;
  let deckDone = false;
  let explicitStageData = null;

  if (hasProjectDir) {
    explicitStageData = readExplicitStageFile(projectRoot);

    // 1. Ideate artifacts
    const hasBrief = fileHasContent(path.join(projectRoot, 'docs', '01_BRIEF.md'));
    const hasCuj = fileHasContent(path.join(projectRoot, 'docs', '02_CUJ.md'));
    if (hasBrief) artifacts.ideate.push('docs/01_BRIEF.md');
    if (hasCuj) artifacts.ideate.push('docs/02_CUJ.md');

    // 2. Plan artifacts
    const hasSpec =
      fileHasContent(path.join(projectRoot, 'docs', '03_SPEC.md')) ||
      fileHasContent(path.join(projectRoot, 'docs', '03_PRD.md'));
    const hasSlices =
      fileHasContent(path.join(projectRoot, 'docs', '04_SLICES.md')) ||
      fileHasContent(path.join(projectRoot, 'docs', '05_PLAN.md'));
    if (fileHasContent(path.join(projectRoot, 'docs', '03_SPEC.md'))) {
      artifacts.plan.push('docs/03_SPEC.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '03_PRD.md'))) {
      artifacts.plan.push('docs/03_PRD.md');
    }
    if (fileHasContent(path.join(projectRoot, 'docs', '04_SLICES.md'))) {
      artifacts.plan.push('docs/04_SLICES.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '05_PLAN.md'))) {
      artifacts.plan.push('docs/05_PLAN.md');
    }

    // 3. Build artifacts
    const hasFrontend = listMatchingFiles(path.join(projectRoot, 'frontend')).length > 0;
    const hasBackend = listMatchingFiles(path.join(projectRoot, 'backend')).length > 0;
    const hasSrc = listMatchingFiles(path.join(projectRoot, 'src')).length > 0;
    const hasFrontendDist = listMatchingFiles(path.join(projectRoot, 'frontend', 'dist')).length > 0;
    if (hasFrontend) artifacts.build.push('frontend/');
    if (hasBackend) artifacts.build.push('backend/');
    if (!hasFrontend && !hasBackend && hasSrc) artifacts.build.push('src/');
    if (hasFrontendDist) artifacts.build.push('frontend/dist/');

    // 4. E2E artifacts
    const hasWalkthrough = fileHasContent(path.join(projectRoot, 'docs', '05_WALKTHROUGH.md'));
    const evidenceFiles = listMatchingFiles(
      path.join(projectRoot, 'docs', 'evidence'),
      (d) => d.isFile() && /\.(png|jpe?g|webp|mp4|webm|gif)$/i.test(d.name),
    );
    if (hasWalkthrough) artifacts.e2e.push('docs/05_WALKTHROUGH.md');
    if (evidenceFiles.length > 0) {
      artifacts.e2e.push(`docs/evidence/ (${evidenceFiles.length} media)`);
    }

    // 5. Deck artifacts
    const hasDeckHtml = fileHasContent(path.join(projectRoot, 'docs', 'deck', 'index.html'));
    const deckPngs = listMatchingFiles(
      path.join(projectRoot, 'docs', 'deck', 'assets'),
      (d) => d.isFile() && /\.png$/i.test(d.name),
    );
    if (hasDeckHtml) artifacts.deck.push('docs/deck/index.html');
    if (deckPngs.length > 0) {
      artifacts.deck.push(`docs/deck/assets/ (${deckPngs.length} slides)`);
    }

    // Determine completion from real artifacts
    const hasAnyPlan = artifacts.plan.length > 0;
    const hasAnyBuild = artifacts.build.length > 0;
    const hasAnyE2E = artifacts.e2e.length > 0;
    const hasAnyDeck = artifacts.deck.length > 0;

    deckDone = hasDeckHtml;
    e2eDone = (hasWalkthrough && evidenceFiles.length > 0) || (hasWalkthrough && deckDone);
    buildDone =
      hasAnyBuild &&
      (e2eDone ||
        deckDone ||
        (hasFrontendDist && workingCounts.build === 0 && (hasAnyE2E || hasAnyDeck)));
    planDone = (hasSpec && hasSlices) || (hasAnyPlan && (e2eDone || deckDone));
    ideateDone = (hasBrief && hasCuj) || (hasBrief && (hasAnyPlan || hasAnyBuild));
  }

  const doneByStage = {
    ideate: ideateDone,
    plan: planDone,
    build: buildDone,
    e2e: e2eDone,
    deck: deckDone,
  };

  // Apply explicit overrides from .vibe-stage.json if present
  const explicitStages =
    explicitStageData &&
    explicitStageData.stages &&
    typeof explicitStageData.stages === 'object'
      ? explicitStageData.stages
      : null;

  const stageStatus = {};
  for (const st of STAGES) {
    const id = st.id;
    const activeCount = workingCounts[id] + grillingCounts[id];
    const isWorking = activeCount > 0;
    let isDone = doneByStage[id];
    let isInProgress = !isDone && !isWorking && artifacts[id].length > 0;

    if (explicitStages && typeof explicitStages[id] === 'string') {
      const override = explicitStages[id].toLowerCase();
      if (override === 'done') {
        isDone = true;
        isInProgress = false;
      } else if (override === 'in_progress' || override === 'working') {
        isDone = false;
        isInProgress = true;
      } else if (override === 'pending') {
        isDone = false;
        isInProgress = false;
      }
    }

    const status = isWorking
      ? 'working'
      : isDone
        ? 'done'
        : isInProgress
          ? 'in_progress'
          : 'pending';

    stageStatus[id] = {
      id,
      label: st.label,
      status,
      isDone,
      isWorking,
      isInProgress,
      workingCount: activeCount,
      artifacts: artifacts[id],
    };
  }

  return {
    hasProjectDir,
    explicitCurrentStage: normalizeStage(explicitStageData?.currentStage),
    stageStatus,
  };
}

function buildKnownProjects(telemetry, serverDefaultProject, persistedPin, nowMs) {
  const byPath = new Map();

  function ensureProject(rawPath) {
    const canonical = resolveCanonicalProjectRoot(rawPath);
    if (!canonical) return null;
    let rec = byPath.get(canonical);
    if (!rec) {
      let exists = false;
      try {
        exists = fs.statSync(canonical).isDirectory();
      } catch {
        exists = false;
      }
      rec = {
        path: canonical,
        name: path.basename(canonical) || canonical,
        lastSeenMs: 0,
        activeCount: 0,
        _convs: new Set(),
        exists,
      };
      byPath.set(canonical, rec);
    }
    return rec;
  }

  if (serverDefaultProject) ensureProject(serverDefaultProject);
  if (persistedPin) ensureProject(persistedPin);

  if (telemetry && telemetry.agents && typeof telemetry.agents === 'object') {
    const entries = Array.isArray(telemetry.agents)
      ? telemetry.agents
      : Object.values(telemetry.agents);

    for (const raw of entries) {
      if (!raw || typeof raw !== 'object') continue;
      const projPath = raw.projectRoot || raw.workspacePath || '';
      const rec = ensureProject(projPath);
      if (!rec) continue;
      const lastSeenMs = parseTimestampMs(raw.lastSeenMs) || 0;
      if (lastSeenMs > rec.lastSeenMs) rec.lastSeenMs = lastSeenMs;
      if (typeof raw.id === 'string' && !isSyntheticId(raw.id)) {
        rec._convs.add(raw.id);
      }

      const timeoutMs =
        raw.status === 'grilling'
          ? GRILL_IDLE_TIMEOUT_MS
          : raw.status === 'working' && raw.inFlightTool
            ? IN_FLIGHT_TOOL_TIMEOUT_MS
            : IDLE_TIMEOUT_MS;
      const isFresh = lastSeenMs > 0 && nowMs - lastSeenMs <= timeoutMs;
      if (isFresh && (raw.status === 'working' || raw.status === 'grilling')) {
        rec.activeCount += 1;
      }
    }
  }

  if (telemetry && Array.isArray(telemetry.recentEvents)) {
    for (const ev of telemetry.recentEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const rec = ensureProject(ev.projectRoot || '');
      if (!rec) continue;
      const evMs = parseTimestampMs(ev.ts) || 0;
      if (evMs > rec.lastSeenMs) rec.lastSeenMs = evMs;
      if (typeof ev.convId === 'string' && !isSyntheticId(ev.convId)) {
        rec._convs.add(ev.convId);
      }
    }
  }

  return Array.from(byPath.values())
    .map(({ _convs, ...rest }) => ({
      ...rest,
      conversationCount: _convs.size,
    }))
    .sort((a, b) => {
      if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
      if (b.lastSeenMs !== a.lastSeenMs) return b.lastSeenMs - a.lastSeenMs;
      return a.name.localeCompare(b.name);
    });
}

function buildStateResponse({ requestedConv, requestedProject, serverDefaultProject }) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const telemetry = readMergedTelemetryState();
  const persistedPin = readPersistedPin();
  const projects = buildKnownProjects(telemetry, serverDefaultProject, persistedPin, nowMs);

  // Build convId -> projectRoot lookup from all telemetry entries
  const convToProject = new Map();
  if (telemetry && telemetry.agents && typeof telemetry.agents === 'object') {
    const allRaw = Array.isArray(telemetry.agents)
      ? telemetry.agents
      : Object.values(telemetry.agents);
    for (const raw of allRaw) {
      if (!raw || typeof raw !== 'object') continue;
      const proj = resolveCanonicalProjectRoot(raw.projectRoot || raw.workspacePath || '');
      if (!proj) continue;
      if (typeof raw.id === 'string' && raw.id.trim()) {
        convToProject.set(raw.id.trim(), proj);
      }
      if (typeof raw.rootId === 'string' && raw.rootId.trim() && !convToProject.has(raw.rootId.trim())) {
        convToProject.set(raw.rootId.trim(), proj);
      }
    }
  }

  // Resolve effective project pinning
  let effectiveProject = '';
  let pinSource = 'all';

  if (requestedProject === '__all__') {
    effectiveProject = '';
    pinSource = 'all';
  } else if (requestedProject) {
    effectiveProject = resolveCanonicalProjectRoot(requestedProject);
    pinSource = 'query';
  } else if (persistedPin) {
    effectiveProject = persistedPin;
    pinSource = 'pinned';
  } else if (serverDefaultProject) {
    effectiveProject = serverDefaultProject;
    pinSource = 'cli';
  } else if (requestedConv && convToProject.has(requestedConv)) {
    effectiveProject = convToProject.get(requestedConv);
    pinSource = 'auto';
  }

  // Ensure the pinned project appears in the projects list even before hooks fire in it
  if (effectiveProject && !projects.some((p) => p.path === effectiveProject)) {
    let exists = false;
    try {
      exists = fs.statSync(effectiveProject).isDirectory();
    } catch {
      exists = false;
    }
    projects.unshift({
      path: effectiveProject,
      name: path.basename(effectiveProject) || effectiveProject,
      lastSeenMs: 0,
      activeCount: 0,
      conversationCount: 0,
      exists,
    });
  }

  const swarms = discoverProjectSwarms({
    requestedConv,
    effectiveProject,
    convToProject,
    nowMs,
  });

  // 1. Parse telemetry agents (filtered strictly to effectiveProject if set)
  const telemetryByConvId = new Map();
  const telemetryByName = new Map();
  const telemetryAgents = [];
  const projectConvIds = new Set();

  if (telemetry && telemetry.agents && typeof telemetry.agents === 'object') {
    const rawEntries = Array.isArray(telemetry.agents)
      ? telemetry.agents
      : Object.values(telemetry.agents);

    for (const raw of rawEntries) {
      if (!raw || typeof raw !== 'object') continue;
      const lastSeenMs = parseTimestampMs(raw.lastSeenMs) || 0;
      if (lastSeenMs > 0 && nowMs - lastSeenMs > STALE_TTL_MS) continue;

      const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : 'session-default';
      const rawRootId =
        typeof raw.rootId === 'string' && raw.rootId.trim() ? raw.rootId.trim() : rawId;
      const agentProject =
        resolveCanonicalProjectRoot(raw.projectRoot || raw.workspacePath || '') ||
        convToProject.get(rawRootId) ||
        '';

      if (effectiveProject && agentProject !== effectiveProject) {
        continue;
      }

      if (!isSyntheticId(rawId)) {
        projectConvIds.add(rawId);
      }

      const rawName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : rawId;
      const role = normalizeRole(raw.role, rawName);
      let status = typeof raw.status === 'string' && VALID_STATUSES.has(raw.status) ? raw.status : 'idle';
      let activity = sanitizeText(raw.activity || '', 52);
      const inFlightTool = typeof raw.inFlightTool === 'string' ? raw.inFlightTool.trim() : '';
      const timeoutMs =
        status === 'grilling'
          ? GRILL_IDLE_TIMEOUT_MS
          : status === 'working' && inFlightTool
            ? IN_FLIGHT_TOOL_TIMEOUT_MS
            : IDLE_TIMEOUT_MS;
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
        rootId: rawRootId,
        conversationId,
        name: normalizeNameKey(rawName) || rawName,
        displayName: formatDisplayName(rawName, role),
        role,
        model: typeof raw.model === 'string' ? sanitizeText(raw.model, 64) : '',
        projectRoot: agentProject,
        projectName: agentProject ? path.basename(agentProject) : '',
        stage,
        status,
        activity,
        focus: typeof raw.focus === 'string' ? sanitizeText(raw.focus, 80) : '',
        steps: Array.isArray(raw.steps) ? raw.steps.slice(0, 12) : [],
        toolName: typeof raw.toolName === 'string' ? sanitizeText(raw.toolName, 48) : '',
        inFlightTool,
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

  // 2. Process swarm board posts across matched project swarms
  const latestPostByAgent = new Map();
  const boardTickerItems = [];

  for (const swarm of swarms) {
    if (!Array.isArray(swarm.posts)) continue;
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
        const prevPost = latestPostByAgent.get(agentKey);
        if (!prevPost || postMs >= prevPost.ms) {
          latestPostByAgent.set(agentKey, { text, ms: postMs, iso: postIso, stage: postStage });
        }
      }

      const hasMention = /@[a-z0-9_-]+/i.test(text);
      if (hasMention || boardTickerItems.length < 15) {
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

  for (const swarm of swarms) {
    if (!swarm.members || typeof swarm.members !== 'object') continue;
    for (const [memberName, info] of Object.entries(swarm.members)) {
      if (!info || typeof info !== 'object') continue;
      const memberKey = normalizeNameKey(memberName);
      if (!memberKey) continue;

      const convId =
        typeof info.conversation_id === 'string' && info.conversation_id.trim()
          ? info.conversation_id.trim()
          : null;

      if (convId) projectConvIds.add(convId);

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
          activity = sanitizeText(latestPost.text, 52);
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
        id: convId || `swarm-${swarm.convId}-${memberKey}`,
        conversationId: convId,
        name: memberKey,
        displayName: `@${memberKey}`,
        role,
        model,
        projectRoot: matchedTel?.projectRoot || swarm.projectRoot || effectiveProject || '',
        projectName:
          (matchedTel?.projectRoot || swarm.projectRoot || effectiveProject)
            ? path.basename(matchedTel?.projectRoot || swarm.projectRoot || effectiveProject)
            : '',
        stage,
        status,
        activity,
        focus: matchedTel?.focus || '',
        steps: matchedTel?.steps || [],
        toolName: matchedTel && matchedTel._isFresh ? matchedTel.toolName : '',
        isStandby: false,
        lastSeenMs,
      });
      presentNameKeys.add(memberKey);
    }
  }

  // Append telemetry agents not merged into swarms, prioritizing active agents and deduplicating idle historical coordinators
  const sortedTelemetry = [...telemetryAgents].sort((a, b) => {
    const aActive = a.status === 'working' || a.status === 'grilling' ? 1 : 0;
    const bActive = b.status === 'working' || b.status === 'grilling' ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;
    return b.lastSeenMs - a.lastSeenMs;
  });
  let hasCoordinatorInList = unifiedAgents.some((a) => a.role === 'coordinator');
  let activeCoordinatorIndex = 0;

  for (const tel of sortedTelemetry) {
    if (consumedTelemetryIds.has(tel.id)) continue;
    const nameKey = normalizeNameKey(tel.name);
    if (isSyntheticId(tel.id) && nameKey && presentNameKeys.has(nameKey)) continue;

    const isWorking = tel.status === 'working' || tel.status === 'grilling';
    if (tel.role === 'coordinator') {
      if (!isWorking && hasCoordinatorInList) {
        // Collapse older idle coordinator conversations into the newest coordinator
        continue;
      }
      hasCoordinatorInList = true;
      if (isWorking) {
        activeCoordinatorIndex += 1;
      }
    }

    const displayName =
      tel.role === 'coordinator' && activeCoordinatorIndex > 1
        ? `@coordinator-${activeCoordinatorIndex}`
        : tel.displayName;

    unifiedAgents.push({
      id: tel.id,
      conversationId: tel.conversationId,
      name: tel.name,
      displayName,
      role: tel.role,
      model: tel.model,
      projectRoot: tel.projectRoot,
      projectName: tel.projectName,
      stage: tel.stage,
      status: tel.status,
      activity: tel.activity,
      focus: tel.focus,
      steps: tel.steps,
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
      projectRoot: '',
      projectName: '',
      stage: standby.stage,
      status: 'idle',
      activity: standby.activity,
      focus: '',
      steps: [],
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    });
    presentNameKeys.add(key);
  }

  // 5. Merge project-filtered telemetry recentEvents and swarm board posts into ticker (NEWEST FIRST!)
  const mergedTicker = [];
  if (telemetry && Array.isArray(telemetry.recentEvents)) {
    for (const ev of telemetry.recentEvents) {
      if (!ev || typeof ev !== 'object') continue;
      if (effectiveProject) {
        const evProject =
          resolveCanonicalProjectRoot(ev.projectRoot || '') ||
          convToProject.get(ev.convId || '') ||
          convToProject.get(ev.rootId || '') ||
          '';
        if (evProject !== effectiveProject) continue;
      }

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

  // Sort newest-first so ticker[0] is always the latest event
  mergedTicker.sort((a, b) => b._ms - a._ms);
  const ticker = mergedTicker.slice(0, 25).map(({ _ms, ...rest }) => rest);

  // 6. Inspect real project artifacts & combine with live agent stages
  const liveAgents = unifiedAgents.filter((a) => !a.isStandby);
  const projectInspection = inspectProjectStages(effectiveProject, liveAgents);
  const stageStatus = projectInspection.stageStatus;
  const completedStages = STAGES.filter((s) => stageStatus[s.id]?.isDone).map((s) => s.id);
  const activeStages = STAGES.filter((s) => stageStatus[s.id]?.isWorking).map((s) => s.id);

  const hasArtifactProgress = STAGES.some(
    (s) => stageStatus[s.id]?.isDone || stageStatus[s.id]?.isInProgress,
  );
  const mode =
    liveAgents.length > 0 || ticker.length > 0 || hasArtifactProgress ? 'live' : 'standby';

  // Determine currentStage: live working agent > explicit stage file > artifact frontier > newest event
  let currentStage = null;
  const workingLive = liveAgents
    .filter((a) => a.status === 'working' || a.status === 'grilling')
    .sort((a, b) => b.lastSeenMs - a.lastSeenMs);

  if (workingLive.length > 0) {
    currentStage = workingLive[0].stage;
  } else if (projectInspection.explicitCurrentStage) {
    currentStage = projectInspection.explicitCurrentStage;
  } else if (hasArtifactProgress) {
    // Pick highest in-progress stage, or the next pending stage after the last done stage
    const inProgressList = STAGES.filter((s) => stageStatus[s.id]?.isInProgress);
    if (inProgressList.length > 0) {
      currentStage = inProgressList[inProgressList.length - 1].id;
    } else {
      const firstPending = STAGES.find((s) => !stageStatus[s.id]?.isDone);
      currentStage = firstPending ? firstPending.id : 'deck';
    }
  } else if (ticker.length > 0 && normalizeStage(ticker[0].stage)) {
    currentStage = normalizeStage(ticker[0].stage);
  } else if (liveAgents.length > 0) {
    const newestLive = [...liveAgents].sort((a, b) => b.lastSeenMs - a.lastSeenMs)[0];
    currentStage = newestLive.stage;
  } else {
    currentStage = 'ideate';
  }

  return {
    mode,
    updatedAt: nowIso,
    projectRoot: effectiveProject || null,
    projectName: effectiveProject ? path.basename(effectiveProject) : '',
    pinSource,
    conversationCount: projectConvIds.size,
    projects,
    swarmTitle: swarms.length > 0 ? swarms[0].title : '',
    currentStage,
    completedStages,
    activeStages,
    stageStatus,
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

function readJsonBody(req, maxBytes = MAX_POST_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const cliArgs = process.argv.slice(2);
const serverDefaultProject = resolveCliProject(cliArgs);
const port = resolvePort(cliArgs);

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || '/', `http://${HOST}`);
  } catch {
    sendResponse(res, 400, 'application/json; charset=utf-8', JSON.stringify({ error: 'Invalid URL' }));
    return;
  }

  const { pathname, searchParams } = parsedUrl;

  if (pathname === '/api/pin' && method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const rawProject =
        body && typeof body.project === 'string' ? body.project.trim() : '';
      if (rawProject && !path.isAbsolute(rawProject)) {
        sendResponse(
          res,
          400,
          'application/json; charset=utf-8',
          JSON.stringify({ error: 'Project path must be an absolute path' }),
        );
        return;
      }
      const result = writePersistedPin(rawProject || null);
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(result));
    } catch {
      sendResponse(
        res,
        400,
        'application/json; charset=utf-8',
        JSON.stringify({ error: 'Invalid JSON body' }),
      );
    }
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    sendResponse(res, 405, 'application/json; charset=utf-8', JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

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

  if (pathname === '/api/projects') {
    try {
      const telemetry = readMergedTelemetryState();
      const persistedPin = readPersistedPin();
      const projects = buildKnownProjects(telemetry, serverDefaultProject, persistedPin, Date.now());
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({
          pinnedProject: persistedPin || serverDefaultProject || null,
          projects,
        }),
      );
    } catch {
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({ pinnedProject: null, projects: [] }),
      );
    }
    return;
  }

  if (pathname === '/api/state') {
    try {
      const requestedConv = (searchParams.get('conv') || '').trim() || null;
      const requestedProject = (searchParams.get('project') || '').trim() || null;
      const payload = buildStateResponse({
        requestedConv,
        requestedProject,
        serverDefaultProject,
      });
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(payload));
    } catch {
      const fallback = {
        mode: 'standby',
        updatedAt: new Date().toISOString(),
        projectRoot: null,
        projectName: '',
        pinSource: 'all',
        conversationCount: 0,
        projects: [],
        swarmTitle: '',
        currentStage: 'ideate',
        completedStages: [],
        activeStages: [],
        stageStatus: {},
        stages: STAGES,
        agents: STANDBY_ROSTER.map((s) => ({
          id: `standby-${s.name}`,
          conversationId: null,
          name: s.name,
          displayName: s.displayName,
          role: s.role,
          model: '',
          projectRoot: '',
          projectName: '',
          stage: s.stage,
          status: 'idle',
          activity: s.activity,
          focus: '',
          steps: [],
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
    sendResponse(
      res,
      200,
      'application/json; charset=utf-8',
      JSON.stringify({
        status: 'ok',
        pinnedProject: readPersistedPin() || serverDefaultProject || null,
      }),
    );
    return;
  }

  sendResponse(res, 404, 'application/json; charset=utf-8', JSON.stringify({ error: 'Not found' }));
});

server.listen(port, HOST, () => {
  const pinMsg = serverDefaultProject ? ` (project: ${serverDefaultProject})` : '';
  process.stdout.write(`Christmas Stage listening at http://${HOST}:${port}/${pinMsg}\n`);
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
