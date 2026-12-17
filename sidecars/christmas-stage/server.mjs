import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalServerMonitor } from './local_servers.mjs';
import {
  attachTokenUsage,
  readTranscriptTelemetry,
  resolveTranscriptPathForAgent,
} from './token_usage.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '127.0.0.1';
const DEFAULT_PORT = 4321;
const IDLE_TIMEOUT_MS = 600000;
const IN_FLIGHT_TOOL_TIMEOUT_MS = 1200000;
const WORKFLOW_STAGE_FRESH_MS = 1800000;
const GRILL_IDLE_TIMEOUT_MS = 600000;
const STALE_TTL_MS = 7200000;
const MAX_POST_BODY_BYTES = 8192;

const STAGES = [
  { id: 'ideate', label: 'Ideate', deskLabel: '1. Ideate', index: 1 },
  { id: 'plan', label: 'Plan', deskLabel: '2. Plan', index: 2 },
  { id: 'build', label: 'Build', deskLabel: '3. Build', index: 3 },
  { id: 'e2e', label: 'Polish & QA', deskLabel: '4. Polish & QA', index: 4 },
  { id: 'deck', label: 'Demo Ready', deskLabel: '5. Demo Ready', index: 5 },
];

const VALID_STAGES = new Set(STAGES.map((s) => s.id));
const VALID_ROLES = new Set(['coordinator', 'worker', 'subagent', 'agent']);
const VALID_STATUSES = new Set(['working', 'grilling', 'idle', 'done']);
const VALID_KINDS = new Set(['tool', 'board', 'subagent', 'swarm', 'grill', 'stop', 'done']);

const STANDBY_ROSTER = [
  {
    name: 'coordinator',
    displayName: '@coordinator',
    role: 'coordinator',
    stage: 'ideate',
    activity: 'Sipping peppermint mocha',
  },
  {
    name: 'agent-architect',
    displayName: 'agent-architect',
    role: 'subagent',
    stage: 'plan',
    activity: 'Drafting SPEC.md & STATE_CONTRACT',
  },
  {
    name: 'slice-1-fastapi_state',
    displayName: '@slice-1-backend',
    role: 'worker',
    stage: 'build',
    activity: 'Ready to spin up FastAPI :8000',
  },
  {
    name: 'slice-2-adk_agent',
    displayName: '@slice-2-adk',
    role: 'worker',
    stage: 'build',
    activity: 'Ready to build ADK 2.x :8081',
  },
  {
    name: 'slice-3-citizen_portal',
    displayName: '@slice-3-portal',
    role: 'worker',
    stage: 'build',
    activity: 'Ready to craft GoA Portal :3000',
  },
  {
    name: 'slice-4-mcp_app_plugin',
    displayName: '@slice-4-mcp',
    role: 'worker',
    stage: 'build',
    activity: 'Ready to bundle MCP App ui://',
  },
];

const PRELOAD_SHIM = `(() => {
  if (window.sidecar) return;
  const embedded = Boolean(window.parent && window.parent !== window && typeof window.parent.postMessage === 'function');
  if (!embedded) {
    window.sidecar = null;
    return;
  }
  window.sidecar = {
    ui: {
      toggleConversation(conversationId, options) {
        if (!conversationId) return;
        const payload = options && typeof options === 'object'
          ? { conversationId, ...options }
          : { conversationId };
        window.parent.postMessage({ type: 'toggle-conversation', payload }, '*');
      },
      closeConversation() {
        window.parent.postMessage({ type: 'close-conversation' }, '*');
      },
    },
  };
})();
`;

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
      const candidate = normalizeFilterEntry(argv[i + 1]);
      if (candidate) return candidate;
    } else if (arg.startsWith('--project=')) {
      const candidate = normalizeFilterEntry(arg.slice('--project='.length));
      if (candidate) return candidate;
    }
  }
  if (process.env.VIBE_STAGE_PROJECT && process.env.VIBE_STAGE_PROJECT.trim()) {
    return normalizeFilterEntry(process.env.VIBE_STAGE_PROJECT);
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

function canonicalSliceKind(name) {
  const key = normalizeNameKey(name);
  if (!key) return '';
  if (key.includes('fastapi_state')) return 'fastapi_state';
  if (key.includes('adk_agent')) return 'adk_agent';
  if (key.includes('citizen_portal')) return 'citizen_portal';
  if (key.includes('mcp_app_plugin')) return 'mcp_app_plugin';
  return '';
}

function isPlaceholderIdleActivity(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return true;
  return /^(grabbing hot cocoa|warming up|sipping)/i.test(trimmed);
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
    key === 'research' ||
    key === 'agent-architect' ||
    key === 'architect-spec-writer' ||
    key === 'stage-demo-verifier'
  ) {
    return 'subagent';
  }
  if (/^slice-[1-5](?:-|_|$)/.test(key) || key === 'ui-polish') {
    return 'worker';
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
    lower.includes('docs/deck') ||
    lower.includes('deck-template') ||
    lower.includes('capture_deck') ||
    lower.includes('github pages') ||
    lower.includes('gh-pages') ||
    lower.includes('pitch deck') ||
    lower.includes('demo_script') ||
    lower.includes('stage-demo') ||
    lower.includes('demo hardening') ||
    lower.includes('6-min cue card') ||
    lower.includes('6-minute')
  ) {
    return 'deck';
  }
  if (
    lower.includes('vibe-e2e') ||
    lower.includes('vibe_browser') ||
    lower.includes('ui-polish') ||
    lower.includes('targeted polish') ||
    lower.includes('docs/feedback.md') ||
    lower.includes('feedback.md') ||
    lower.includes('dom-audit') ||
    lower.includes('capture_ui_audit') ||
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
    lower.includes('architect-spec-writer') ||
    lower.includes('lean contract lock') ||
    lower.includes('plan_review') ||
    lower.includes('plan review gate') ||
    lower.includes('.vibe-plan-checkpoint') ||
    lower.includes('state_contract.json') ||
    lower.includes('03_spec') ||
    lower.includes('03b_design') ||
    lower.includes('docs/spec.md') ||
    lower.includes('docs/design.md') ||
    lower.includes('04_slices') ||
    lower.includes('docs/slices.md') ||
    lower.includes('03_prd') ||
    lower.includes('05_plan')
  ) {
    return 'plan';
  }
  if (
    lower.includes('grill-me') ||
    lower.includes('vibe-brief') ||
    lower.includes('01_brief') ||
    lower.includes('02_cuj')
  ) {
    return 'ideate';
  }
  if (
    lower.includes('frontend') ||
    lower.includes('backend') ||
    lower.includes('sidecar') ||
    lower.includes('alberta-direct') ||
    lower.includes('alberta-gov-plugin') ||
    lower.includes('alberta-civic') ||
    lower.includes('vibe-ui-goa') ||
    lower.includes('vibe-mcp-app') ||
    lower.includes('vibe-adk-agent') ||
    lower.includes('vibe-voice-live') ||
    lower.includes('vibe-deploy-cloud-run') ||
    lower.includes('polyglot_adk_mcp') ||
    lower.includes('verify_mcp_plugin') ||
    lower.includes('smoke_test_adk_agent') ||
    lower.includes('mcp_server') ||
    lower.includes('adk web') ||
    lower.includes('fastapi_state') ||
    lower.includes('adk_agent') ||
    lower.includes('citizen_portal') ||
    lower.includes('mcp_app_plugin') ||
    lower.includes('npm run build') ||
    /\bslice[\s-]*[1-5]\b/.test(lower)
  ) {
    return 'build';
  }
  return null;
}

function inferStageFromName(name) {
  const key = normalizeNameKey(name);
  if (!key) return null;
  if (/^slice-[1-5](?:-|_|$)/.test(key)) return 'build';
  if (key.includes('cuj') || key.includes('brief') || key.includes('research')) return 'ideate';
  if (key.includes('arch') || key.includes('spec') || key.includes('plan')) return 'plan';
  if (key.includes('stage-demo') || key.includes('demo-verif') || key.includes('demo-coach')) {
    return 'deck';
  }
  if (key.includes('ui-polish') || key.includes('polish')) {
    return 'e2e';
  }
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
    id.startsWith('workflow:') ||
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

const NAME_FILTER_PREFIX = 'name:';
let inMemoryProjectFilter = null;
let inMemoryHiddenProjects = null;

function isNameFilterToken(value) {
  return typeof value === 'string' && value.startsWith(NAME_FILTER_PREFIX) && value.length > NAME_FILTER_PREFIX.length;
}

function getFilterEntryName(entry) {
  if (typeof entry !== 'string' || !entry.trim()) return '';
  if (isNameFilterToken(entry)) {
    return entry.slice(NAME_FILTER_PREFIX.length).trim();
  }
  return path.basename(entry) || entry;
}

function normalizeFilterEntry(rawValue, knownProjects = []) {
  if (typeof rawValue !== 'string') return '';
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === '__all__') return '';

  if (isNameFilterToken(trimmed)) {
    const rawName = trimmed.slice(NAME_FILTER_PREFIX.length).trim();
    if (!rawName) return '';
    const lowerName = rawName.toLowerCase();
    const matchedKnown = knownProjects.find(
      (p) => typeof p?.name === 'string' && p.name.toLowerCase() === lowerName,
    );
    if (matchedKnown && matchedKnown.path) return matchedKnown.path;
    return `${NAME_FILTER_PREFIX}${rawName}`;
  }

  if (path.isAbsolute(trimmed)) {
    return resolveCanonicalProjectRoot(trimmed);
  }

  // Treat non-absolute value as a project name (e.g. "vibe-testing")
  const lowerName = trimmed.toLowerCase();
  const matchedKnown = knownProjects.find(
    (p) => typeof p?.name === 'string' && p.name.toLowerCase() === lowerName,
  );
  if (matchedKnown && matchedKnown.path) {
    return matchedKnown.path;
  }

  // Check sibling folders of known projects or ~/workspace/<name> so artifact tracking works immediately
  const candidateDirs = [];
  for (const proj of knownProjects) {
    if (proj && typeof proj.path === 'string' && proj.path.startsWith('/')) {
      candidateDirs.push(path.join(path.dirname(proj.path), trimmed));
    }
  }
  candidateDirs.push(path.join(os.homedir(), 'workspace', trimmed));
  candidateDirs.push(path.join(os.homedir(), 'projects', trimmed));

  for (const candidate of candidateDirs) {
    try {
      if (fs.statSync(candidate).isDirectory()) {
        return resolveCanonicalProjectRoot(candidate);
      }
    } catch {
      // Ignore missing candidate directory
    }
  }

  return `${NAME_FILTER_PREFIX}${trimmed}`;
}

function normalizeFilterList(rawList, knownProjects = []) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  const seen = new Set();
  for (const item of rawList) {
    const norm = normalizeFilterEntry(item, knownProjects);
    if (!norm) continue;
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(norm);
    }
  }
  return out;
}

function matchesProjectFilter(candidateRoot, filterMode, selectedProjects) {
  if (filterMode !== 'selected') return true;
  if (!Array.isArray(selectedProjects) || selectedProjects.length === 0) return false;
  if (typeof candidateRoot !== 'string' || !candidateRoot.trim()) return false;

  const canonical = resolveCanonicalProjectRoot(candidateRoot);
  if (!canonical) return false;
  const candidateName = (path.basename(canonical) || '').toLowerCase();

  for (const target of selectedProjects) {
    if (!target) continue;
    if (isNameFilterToken(target)) {
      const targetName = target.slice(NAME_FILTER_PREFIX.length).trim().toLowerCase();
      if (targetName && candidateName === targetName) return true;
    } else if (canonical === target) {
      return true;
    }
  }
  return false;
}

function readPersistedFilter() {
  const dirs = collectTelemetryDirs();
  let bestFilter = null;
  let bestMtime = -1;

  for (const dir of dirs) {
    // 1. Prefer project_filter.json (supports both 'all' and multi-project 'selected')
    let foundModernFilter = false;
    const filterPath = path.join(dir, 'project_filter.json');
    try {
      const stat = fs.statSync(filterPath);
      if (stat.isFile()) {
        foundModernFilter = true;
        if (stat.mtimeMs >= bestMtime) {
          const parsed = JSON.parse(fs.readFileSync(filterPath, 'utf8'));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const mode = parsed.mode === 'selected' ? 'selected' : 'all';
            const projects = Array.isArray(parsed.projects)
              ? parsed.projects
                  .map((p) =>
                    typeof p === 'string' && p.trim()
                      ? path.isAbsolute(p.trim())
                        ? resolveCanonicalProjectRoot(p.trim())
                        : isNameFilterToken(p.trim())
                          ? p.trim()
                          : `${NAME_FILTER_PREFIX}${p.trim()}`
                      : '',
                  )
                  .filter(Boolean)
              : [];
            bestMtime = stat.mtimeMs;
            bestFilter = { mode, projects, mtimeMs: stat.mtimeMs };
          }
        }
      }
    } catch {
      // Missing or unreadable filter file is non-fatal
    }

    if (foundModernFilter) continue;

    // 2. Backward-compatible fallback to legacy pinned_project.json (only when project_filter.json is absent)
    const pinPath = path.join(dir, 'pinned_project.json');
    try {
      const stat = fs.statSync(pinPath);
      if (stat.isFile() && stat.mtimeMs > bestMtime) {
        const parsed = JSON.parse(fs.readFileSync(pinPath, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const rawPin = typeof parsed.projectRoot === 'string' ? parsed.projectRoot.trim() : '';
          bestMtime = stat.mtimeMs;
          if (rawPin) {
            const norm = path.isAbsolute(rawPin)
              ? resolveCanonicalProjectRoot(rawPin)
              : isNameFilterToken(rawPin)
                ? rawPin
                : `${NAME_FILTER_PREFIX}${rawPin}`;
            bestFilter = { mode: 'selected', projects: norm ? [norm] : [], mtimeMs: stat.mtimeMs };
          } else {
            bestFilter = { mode: 'all', projects: [], mtimeMs: stat.mtimeMs };
          }
        }
      }
    } catch {
      // Missing or unreadable pin file is non-fatal
    }
  }

  if (inMemoryProjectFilter && (!bestFilter || inMemoryProjectFilter.mtimeMs >= bestMtime)) {
    return {
      mode: inMemoryProjectFilter.mode,
      projects: [...inMemoryProjectFilter.projects],
    };
  }

  if (!bestFilter) return null;
  return {
    mode: bestFilter.mode,
    projects: bestFilter.projects,
  };
}

function writePersistedFilter({ mode, projects }) {
  const normalizedMode = mode === 'selected' ? 'selected' : 'all';
  const normalizedProjects =
    normalizedMode === 'selected' ? normalizeFilterList(projects) : [];
  const nowMs = Date.now();
  const updatedAt = new Date(nowMs).toISOString();

  // Always cache in memory so filter works immediately even in read-only/sandboxed dirs
  inMemoryProjectFilter = {
    mode: normalizedMode,
    projects: [...normalizedProjects],
    mtimeMs: nowMs,
  };

  const filterPayload =
    JSON.stringify(
      {
        mode: normalizedMode,
        projects: normalizedProjects,
        updatedAt,
      },
      null,
      2,
    ) + '\n';

  const singlePin =
    normalizedMode === 'selected' && normalizedProjects.length === 1
      ? normalizedProjects[0]
      : null;

  const pinPayload =
    JSON.stringify(
      {
        projectRoot: singlePin,
        updatedAt,
      },
      null,
      2,
    ) + '\n';

  const dirs = collectTelemetryDirs();
  let wroteAny = false;
  for (const dir of dirs) {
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
      const filterPath = path.join(dir, 'project_filter.json');
      const tmpFilter = `${filterPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      fs.writeFileSync(tmpFilter, filterPayload, 'utf8');
      fs.renameSync(tmpFilter, filterPath);

      const pinPath = path.join(dir, 'pinned_project.json');
      const tmpPin = `${pinPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      fs.writeFileSync(tmpPin, pinPayload, 'utf8');
      fs.renameSync(tmpPin, pinPath);

      wroteAny = true;
    } catch {
      // Ignore unwritable candidate directory
    }
  }

  return {
    ok: true,
    persisted: wroteAny,
    filterMode: normalizedMode,
    selectedProjects: normalizedProjects,
    pinnedProject: singlePin,
  };
}

function readPersistedPin() {
  const filter = readPersistedFilter();
  if (!filter || filter.mode !== 'selected' || filter.projects.length === 0) return '';
  return filter.projects[0];
}

function writePersistedPin(projectRoot) {
  const norm = projectRoot ? normalizeFilterEntry(projectRoot) : '';
  return writePersistedFilter({
    mode: norm ? 'selected' : 'all',
    projects: norm ? [norm] : [],
  });
}

function normalizeHiddenProjectKey(rawValue) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return '';
  const trimmed = rawValue.trim();
  if (isNameFilterToken(trimmed)) return trimmed.toLowerCase();
  if (path.isAbsolute(trimmed)) return resolveCanonicalProjectRoot(trimmed);
  return `${NAME_FILTER_PREFIX}${trimmed.toLowerCase()}`;
}

function readHiddenProjects() {
  const dirs = collectTelemetryDirs();
  const merged = {};
  let bestMtime = -1;

  for (const dir of dirs) {
    const hiddenPath = path.join(dir, 'hidden_projects.json');
    try {
      const stat = fs.statSync(hiddenPath);
      if (!stat.isFile()) continue;
      if (stat.mtimeMs > bestMtime) bestMtime = stat.mtimeMs;
      const parsed = JSON.parse(fs.readFileSync(hiddenPath, 'utf8'));
      const rawMap =
        parsed && typeof parsed === 'object' && parsed.projects && typeof parsed.projects === 'object'
          ? parsed.projects
          : parsed;
      if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
        for (const [k, v] of Object.entries(rawMap)) {
          const normKey = normalizeHiddenProjectKey(k);
          const ts = Number(v) || 0;
          if (!normKey || ts <= 0) continue;
          if (!merged[normKey] || ts > merged[normKey]) {
            merged[normKey] = ts;
          }
        }
      }
    } catch {
      // Missing or unreadable hidden_projects.json is non-fatal
    }
  }

  if (inMemoryHiddenProjects && inMemoryHiddenProjects.mtimeMs >= bestMtime) {
    return { ...inMemoryHiddenProjects.projects };
  }

  return merged;
}

function writeHiddenProjects(projectsMap) {
  const clean = {};
  if (projectsMap && typeof projectsMap === 'object') {
    for (const [k, v] of Object.entries(projectsMap)) {
      const normKey = normalizeHiddenProjectKey(k);
      const ts = Number(v) || 0;
      if (normKey && ts > 0) {
        clean[normKey] = ts;
      }
    }
  }

  const nowMs = Date.now();
  inMemoryHiddenProjects = {
    projects: { ...clean },
    mtimeMs: nowMs,
  };

  const payload =
    JSON.stringify(
      {
        projects: clean,
        updatedAt: new Date(nowMs).toISOString(),
      },
      null,
      2,
    ) + '\n';

  const dirs = collectTelemetryDirs();
  let wroteAny = false;
  for (const dir of dirs) {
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
      const hiddenPath = path.join(dir, 'hidden_projects.json');
      const tmpPath = `${hiddenPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, hiddenPath);
      wroteAny = true;
    } catch {
      // Ignore unwritable candidate directory
    }
  }

  return wroteAny;
}

function unhideProjects(projectList) {
  if (!Array.isArray(projectList) || projectList.length === 0) return;
  const hidden = readHiddenProjects();
  let changed = false;
  for (const item of projectList) {
    const key = normalizeHiddenProjectKey(item);
    if (key && Object.prototype.hasOwnProperty.call(hidden, key)) {
      delete hidden[key];
      changed = true;
    }
  }
  if (changed) {
    writeHiddenProjects(hidden);
  }
}

function isProjectHidden(projectPath, lastSeenMs, hiddenMap) {
  if (!projectPath || !hiddenMap || typeof hiddenMap !== 'object') return false;
  const key = normalizeHiddenProjectKey(projectPath);
  if (!key) return false;
  const removedAtMs = Number(hiddenMap[key]) || 0;
  if (removedAtMs <= 0) return false;
  const seen = Number(lastSeenMs) || 0;
  return seen <= removedAtMs;
}

function doesProjectPathExist(projectPath) {
  if (!projectPath || isNameFilterToken(projectPath)) return true;
  try {
    return fs.statSync(projectPath).isDirectory();
  } catch {
    return false;
  }
}

function matchesRemovedTarget(candidatePath, targetKey) {
  if (!candidatePath || !targetKey) return false;
  const candKey = normalizeHiddenProjectKey(candidatePath);
  if (!candKey) return false;
  if (candKey === targetKey) return true;
  if (isNameFilterToken(targetKey)) {
    const targetName = getFilterEntryName(targetKey).toLowerCase();
    const candName = isNameFilterToken(candKey)
      ? getFilterEntryName(candKey).toLowerCase()
      : path.basename(candKey).toLowerCase();
    return Boolean(targetName && candName === targetName);
  }
  return false;
}

function purgeProjectTelemetryOnDisk(targetKey) {
  const dirs = collectTelemetryDirs();
  for (const dir of dirs) {
    // 1. Remove per-agent JSON files belonging to this project
    const agentsDir = path.join(dir, 'agents');
    try {
      const entries = fs.readdirSync(agentsDir, { withFileTypes: true });
      for (const dirent of entries) {
        if (!dirent.isFile() || !dirent.name.endsWith('.json')) continue;
        const filePath = path.join(agentsDir, dirent.name);
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          const proj = parsed?.projectRoot || parsed?.workspacePath || '';
          if (matchesRemovedTarget(proj, targetKey)) {
            fs.unlinkSync(filePath);
          }
        } catch {
          // Ignore unreadable or concurrently removed files
        }
      }
    } catch {
      // Missing agents/ dir is non-fatal
    }

    // 2. Filter matching events from events.jsonl
    const eventsPath = path.join(dir, 'events.jsonl');
    try {
      if (fs.existsSync(eventsPath) && fs.statSync(eventsPath).isFile()) {
        const raw = fs.readFileSync(eventsPath, 'utf8');
        const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
        const kept = [];
        let removedAny = false;
        for (const line of lines) {
          try {
            const ev = JSON.parse(line);
            if (matchesRemovedTarget(ev?.projectRoot || '', targetKey)) {
              removedAny = true;
              continue;
            }
          } catch {
            // Keep malformed lines as-is
          }
          kept.push(line);
        }
        if (removedAny) {
          const tmpPath = `${eventsPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
          fs.writeFileSync(tmpPath, kept.length > 0 ? `${kept.join('\n')}\n` : '', 'utf8');
          fs.renameSync(tmpPath, eventsPath);
        }
      }
    } catch {
      // Ignore unwritable events.jsonl
    }

    // 3. Clean legacy live_state.json if present
    const legacyPath = path.join(dir, 'live_state.json');
    try {
      if (fs.existsSync(legacyPath) && fs.statSync(legacyPath).isFile()) {
        const parsed = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          let modified = false;
          if (parsed.agents && typeof parsed.agents === 'object' && !Array.isArray(parsed.agents)) {
            for (const [id, entry] of Object.entries(parsed.agents)) {
              const proj = entry?.projectRoot || entry?.workspacePath || '';
              if (matchesRemovedTarget(proj, targetKey)) {
                delete parsed.agents[id];
                modified = true;
              }
            }
          }
          if (Array.isArray(parsed.recentEvents)) {
            const nextEvents = parsed.recentEvents.filter(
              (ev) => !matchesRemovedTarget(ev?.projectRoot || '', targetKey),
            );
            if (nextEvents.length !== parsed.recentEvents.length) {
              parsed.recentEvents = nextEvents;
              modified = true;
            }
          }
          if (modified) {
            const tmpPath = `${legacyPath}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.tmp`;
            fs.writeFileSync(tmpPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
            fs.renameSync(tmpPath, legacyPath);
          }
        }
      }
    } catch {
      // Ignore unwritable legacy live_state.json
    }
  }
}

function removeProject(rawProject) {
  const targetKey = normalizeHiddenProjectKey(rawProject);
  if (!targetKey) {
    return { ok: false, error: 'Missing project path or name' };
  }

  const hidden = readHiddenProjects();
  hidden[targetKey] = Date.now();
  const persisted = writeHiddenProjects(hidden);

  purgeProjectTelemetryOnDisk(targetKey);

  // Also prune the removed project from persisted filter if it was selected
  const persistedFilter = readPersistedFilter();
  let filterResult = null;
  if (persistedFilter && persistedFilter.mode === 'selected') {
    const remaining = persistedFilter.projects.filter(
      (p) => !matchesRemovedTarget(p, targetKey),
    );
    if (remaining.length !== persistedFilter.projects.length) {
      filterResult = writePersistedFilter({
        mode: remaining.length > 0 ? 'selected' : 'all',
        projects: remaining,
      });
    }
  }

  return {
    ok: true,
    removed: targetKey,
    persisted,
    filterMode: filterResult?.filterMode ?? persistedFilter?.mode ?? 'all',
    selectedProjects: filterResult?.selectedProjects ?? persistedFilter?.projects ?? [],
  };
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

  // 2. Read last 160 lines of <stateDir>/events.jsonl (enough to filter per project cleanly)
  const eventsPath = path.join(dirPath, 'events.jsonl');
  try {
    const stat = fs.statSync(eventsPath);
    if (stat.isFile()) {
      const raw = fs.readFileSync(eventsPath, 'utf8');
      const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
      const tail = lines.slice(-160);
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
      const dedupeKey = `${ev.ts || ''}|${ev.convId || ''}|${ev.agent || ''}|${ev.kind || ''}|${ev.detail || ev.text || ''}`;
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

function discoverProjectSwarms({
  requestedConv,
  filterMode,
  selectedProjects,
  convToProject,
  nowMs,
}) {
  const brainRoots = collectBrainRoots();
  const matched = [];
  let preferredByConv = null;
  let newestUnpinned = null;
  const isFiltered = filterMode === 'selected';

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

      if (isFiltered) {
        // Strict project filter: only include swarms belonging to the selected project(s)!
        if (
          swarmProject &&
          matchesProjectFilter(swarmProject, filterMode, selectedProjects) &&
          (isFresh || matchesConv)
        ) {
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
  if (isFiltered) {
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

function readExplicitStageFileWithMtime(projectRoot) {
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
        return { data: parsed, mtimeMs: stat.mtimeMs };
      }
    } catch {
      // Optional file
    }
  }
  return null;
}

function readExplicitStageFile(projectRoot) {
  const loaded = readExplicitStageFileWithMtime(projectRoot);
  return loaded ? loaded.data : null;
}

function feedbackHasResolvedItems(feedbackPath) {
  try {
    const stat = fs.statSync(feedbackPath);
    if (!stat.isFile() || stat.size < 20) return { hasResolved: false, hasOpen: false };
    const text = fs.readFileSync(feedbackPath, 'utf8');
    const openIdx = text.indexOf('## Open Feedback');
    const resIdx = text.indexOf('## Resolved Feedback');
    let hasOpen = false;
    let hasResolved = false;
    if (openIdx >= 0) {
      const openBlock = resIdx > openIdx ? text.slice(openIdx, resIdx) : text.slice(openIdx);
      hasOpen = openBlock
        .split(/\r?\n/)
        .some((ln) => ln.trim().startsWith('- ') && ln.trim() !== '- None yet');
    }
    if (resIdx >= 0) {
      const resBlock = text.slice(resIdx);
      hasResolved = resBlock
        .split(/\r?\n/)
        .some((ln) => ln.trim().startsWith('- ') && ln.trim() !== '- None yet');
    }
    return { hasResolved, hasOpen };
  } catch {
    return { hasResolved: false, hasOpen: false };
  }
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

    // 2. Plan artifacts (supports v2.5.0 SPEC + STATE_CONTRACT.json, legacy SPEC/DESIGN, and OKF docs)
    const hasStageSpec = fileHasContent(path.join(projectRoot, 'docs', 'SPEC.md'));
    const hasStateContract = fileHasContent(path.join(projectRoot, 'docs', 'STATE_CONTRACT.json'));
    const hasStageDesign = fileHasContent(path.join(projectRoot, 'docs', 'DESIGN.md'));
    const hasSpec =
      fileHasContent(path.join(projectRoot, 'docs', '03_SPEC.md')) ||
      fileHasContent(path.join(projectRoot, 'docs', '03_PRD.md'));
    const hasSlices =
      fileHasContent(path.join(projectRoot, 'docs', 'SLICES.md')) ||
      fileHasContent(path.join(projectRoot, 'docs', '04_SLICES.md')) ||
      fileHasContent(path.join(projectRoot, 'docs', '05_PLAN.md'));
    if (hasStageSpec) {
      artifacts.plan.push('docs/SPEC.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '03_SPEC.md'))) {
      artifacts.plan.push('docs/03_SPEC.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '03_PRD.md'))) {
      artifacts.plan.push('docs/03_PRD.md');
    }
    if (hasStateContract) {
      artifacts.plan.push('docs/STATE_CONTRACT.json');
    }
    if (hasStageDesign) {
      artifacts.plan.push('docs/DESIGN.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '03B_DESIGN.md'))) {
      artifacts.plan.push('docs/03B_DESIGN.md');
    }
    if (fileHasContent(path.join(projectRoot, 'docs', 'SLICES.md'))) {
      artifacts.plan.push('docs/SLICES.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '04_SLICES.md'))) {
      artifacts.plan.push('docs/04_SLICES.md');
    } else if (fileHasContent(path.join(projectRoot, 'docs', '05_PLAN.md'))) {
      artifacts.plan.push('docs/05_PLAN.md');
    }

    // 3. Build artifacts (4-slice polyglot ADK+MCP + Next.js fallback)
    const hasFrontend = listMatchingFiles(path.join(projectRoot, 'frontend')).length > 0;
    const hasBackend = listMatchingFiles(path.join(projectRoot, 'backend')).length > 0;
    const hasAdkDir = listMatchingFiles(path.join(projectRoot, 'alberta-direct')).length > 0;
    const hasMcpPluginDir = listMatchingFiles(path.join(projectRoot, 'alberta-gov-plugin')).length > 0;
    const hasMcpUiDist = fileHasContent(path.join(projectRoot, 'alberta-gov-plugin', 'ui', 'dist', 'index.html'));
    const hasSrc = listMatchingFiles(path.join(projectRoot, 'src')).length > 0;
    const hasAppDir = listMatchingFiles(path.join(projectRoot, 'app')).length > 0;
    const hasFrontendDist = listMatchingFiles(path.join(projectRoot, 'frontend', 'dist')).length > 0;
    const hasNextBuild = fileHasContent(path.join(projectRoot, '.next', 'BUILD_ID'), 1);
    if (hasBackend) artifacts.build.push('backend/');
    if (hasAdkDir) artifacts.build.push('alberta-direct/');
    if (hasFrontend) artifacts.build.push('frontend/');
    if (hasMcpPluginDir) artifacts.build.push('alberta-gov-plugin/');
    if (!hasFrontend && !hasBackend && hasSrc) artifacts.build.push('src/');
    if (!hasFrontend && !hasBackend && !hasSrc && hasAppDir) artifacts.build.push('app/');
    if (hasFrontendDist) artifacts.build.push('frontend/dist/');
    if (hasMcpUiDist) artifacts.build.push('alberta-gov-plugin/ui/dist/');
    if (hasNextBuild) artifacts.build.push('.next/');

    // 4. Polish & QA artifacts
    const hasWalkthrough = fileHasContent(path.join(projectRoot, 'docs', '05_WALKTHROUGH.md'));
    const feedbackState = feedbackHasResolvedItems(path.join(projectRoot, 'docs', 'FEEDBACK.md'));
    const evidenceFiles = listMatchingFiles(
      path.join(projectRoot, 'docs', 'evidence'),
      (d) => d.isFile() && /\.(png|jpe?g|webp|mp4|webm|gif)$/i.test(d.name),
    );
    if (feedbackState.hasResolved || feedbackState.hasOpen) {
      artifacts.e2e.push('docs/FEEDBACK.md');
    }
    if (hasWalkthrough) artifacts.e2e.push('docs/05_WALKTHROUGH.md');
    if (evidenceFiles.length > 0) {
      artifacts.e2e.push(`docs/evidence/ (${evidenceFiles.length} media)`);
    }

    // 5. Demo Ready artifacts
    const hasDemoScript = fileHasContent(path.join(projectRoot, 'docs', 'DEMO_SCRIPT.md'));
    const hasDeckHtml = fileHasContent(path.join(projectRoot, 'docs', 'deck', 'index.html'));
    const deckPngs = listMatchingFiles(
      path.join(projectRoot, 'docs', 'deck', 'assets'),
      (d) => d.isFile() && /\.png$/i.test(d.name),
    );
    if (hasDemoScript) artifacts.deck.push('docs/DEMO_SCRIPT.md');
    if (hasDeckHtml) artifacts.deck.push('docs/deck/index.html');
    if (deckPngs.length > 0) {
      artifacts.deck.push(`docs/deck/assets/ (${deckPngs.length} slides)`);
    }

    // Determine completion from real artifacts
    const hasAnyPlan = artifacts.plan.length > 0;
    const hasAnyBuild = artifacts.build.length > 0;
    const hasAnyE2E = artifacts.e2e.length > 0;
    const hasAnyDeck = artifacts.deck.length > 0;

    deckDone = hasDeckHtml || hasDemoScript;
    e2eDone =
      (hasWalkthrough && evidenceFiles.length > 0) ||
      (hasWalkthrough && hasDeckHtml) ||
      (feedbackState.hasResolved && !feedbackState.hasOpen) ||
      hasDemoScript;
    buildDone =
      hasAnyBuild &&
      (e2eDone ||
        deckDone ||
        ((hasFrontendDist || hasNextBuild) &&
          workingCounts.build === 0 &&
          (hasAnyE2E || hasAnyDeck)));
    planDone =
      (hasSpec && hasSlices) ||
      (hasStageSpec && (hasStateContract || hasStageDesign)) ||
      (hasAnyPlan && (e2eDone || deckDone));
    ideateDone =
      (hasBrief && hasCuj) ||
      (hasBrief && (hasAnyPlan || hasAnyBuild)) ||
      (hasStageSpec && (hasStateContract || hasStageDesign || hasAnyBuild));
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

  // Extract optional competition metadata (.vibe-stage.json or inferred slice count from docs/SLICES.md / docs/04_SLICES.md)
  const sanitizeSlicesList = (rawList) => {
    if (!Array.isArray(rawList)) return [];
    const out = [];
    for (const item of rawList.slice(0, 5)) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? sanitizeText(item.id, 24) : '';
      const title = typeof item.title === 'string' ? sanitizeText(item.title, 48) : '';
      if (!id && !title) continue;
      const execRaw = String(item.execution || '').toLowerCase();
      const statusRaw = String(item.status || 'pending').toLowerCase();
      out.push({
        id: id || `slice-${out.length + 1}`,
        title: title || id || `Slice ${out.length + 1}`,
        kind: typeof item.kind === 'string' ? sanitizeText(item.kind, 20) : '',
        wave: Number.isFinite(Number(item.wave)) ? Math.max(1, Number(item.wave)) : 1,
        execution: execRaw === 'parallel' ? 'parallel' : 'serial',
        status: ['pending', 'working', 'done', 'failed'].includes(statusRaw) ? statusRaw : 'pending',
        dependsOn: Array.isArray(item.dependsOn)
          ? item.dependsOn
              .filter((d) => typeof d === 'string' && d.trim())
              .slice(0, 5)
              .map((d) => sanitizeText(d, 24))
          : [],
      });
    }
    return out;
  };

  const inferSlicesFromDocs = () => {
    const candidates = [
      path.join(projectRoot, 'docs', 'SLICES.md'),
      path.join(projectRoot, 'docs', '04_SLICES.md'),
    ];
    for (const slicesFile of candidates) {
      if (!fileHasContent(slicesFile)) continue;
      try {
        const text = fs.readFileSync(slicesFile, 'utf8');
        const matches = text.match(/^#{2,3}\s+Slice\s+[1-9]\b[^\n]*/gim);
        if (matches && matches.length >= 2) {
          const capped = matches.slice(0, 5);
          return {
            totalSlices: capped.length,
            slices: capped.map((heading, idx) => {
              const cleanTitle = sanitizeText(
                heading
                  .replace(/^#{2,3}\s+Slice\s+[1-9]\b[:\s-]*/i, '')
                  .replace(/\(`[^`]+`\)\s*$/, ''),
                48,
              );
              return {
                id: `slice-${idx + 1}`,
                title: cleanTitle || `Slice ${idx + 1}`,
                kind: '',
                wave: idx + 1,
                execution: 'serial',
                status: 'pending',
                dependsOn: [],
              };
            }),
          };
        }
      } catch {
        // Optional slice inference
      }
    }
    return null;
  };

  const readProjectValueStream = () => {
    if (!hasProjectDir) return null;
    const contractPath = path.join(projectRoot, 'docs', 'STATE_CONTRACT.json');
    let parsed = null;
    try {
      if (fs.existsSync(contractPath)) {
        parsed = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
      }
    } catch {
      parsed = null;
    }
    if (!parsed || typeof parsed !== 'object') return null;

    const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
    const steps = rawSteps
      .filter((s) => s && typeof s === 'object' && s.vsm && typeof s.vsm === 'object')
      .map((s) => ({
        id: sanitizeText(s.id || '', 48),
        agency: sanitizeText(s.agency || s.vsm.handoff_agency || 'Government of Alberta', 80),
        action: sanitizeText(s.action || s.title || '', 120),
        execution_mode: sanitizeText(s.execution_mode || s.mode || 'auto_api', 32),
        status: sanitizeText(s.status || 'pending', 32),
        chosen_paper_mail: Boolean(s.paper_form && s.paper_form.chosen_paper_mail),
        vsm: {
          step_class: sanitizeText(s.vsm.step_class || 'value_add', 32),
          as_is_touch_minutes: Number(s.vsm.as_is_touch_minutes) || 0,
          to_be_touch_minutes: Number(s.vsm.to_be_touch_minutes) || 0,
          as_is_wait_days: Number(s.vsm.as_is_wait_days) || 0,
          to_be_wait_days: Number(s.vsm.to_be_wait_days) || 0,
          paper_mail_wait_days: Number(s.vsm.paper_mail_wait_days) || 0,
          fields_reused: Number(s.vsm.fields_reused) || 0,
          handoff_agency: sanitizeText(s.vsm.handoff_agency || s.agency || '', 80),
          rework_trap_prevented: sanitizeText(s.vsm.rework_trap_prevented || '', 160),
        },
      }));

    const vs = parsed.value_stream && typeof parsed.value_stream === 'object' ? parsed.value_stream : null;
    if (!vs && steps.length === 0) return null;

    const asIs = (vs && vs.as_is && typeof vs.as_is === 'object') ? vs.as_is : {};
    const toBe = (vs && vs.to_be && typeof vs.to_be === 'object') ? vs.to_be : {};
    const savings = (vs && vs.savings && typeof vs.savings === 'object') ? vs.savings : {};

    return {
      source: 'docs/STATE_CONTRACT.json',
      status: 'locked',
      persona: sanitizeText(
        (parsed.persona && typeof parsed.persona === 'object' ? parsed.persona.name : parsed.persona) || '',
        80,
      ),
      as_is: {
        touch_minutes: Number(asIs.touch_minutes) || steps.reduce((a, s) => a + s.vsm.as_is_touch_minutes, 0),
        wait_days: Number(asIs.wait_days) || steps.reduce((a, s) => a + s.vsm.as_is_wait_days, 0),
        portal_handoffs: Number(asIs.portal_handoffs) || steps.length,
        fields_retyped: Number(asIs.fields_retyped) || steps.reduce((a, s) => a + s.vsm.fields_reused, 0),
        flow_efficiency_pct: Number(asIs.flow_efficiency_pct) || 0,
      },
      to_be: {
        touch_minutes: Number(toBe.touch_minutes) || steps.reduce((a, s) => a + s.vsm.to_be_touch_minutes, 0),
        wait_days: Number(toBe.wait_days) || steps.reduce((a, s) => a + (s.chosen_paper_mail && s.vsm.paper_mail_wait_days ? s.vsm.paper_mail_wait_days : s.vsm.to_be_wait_days), 0),
        portal_handoffs: Number(toBe.portal_handoffs) || 1,
        fields_retyped: Number(toBe.fields_retyped) || 0,
        flow_efficiency_pct: Number(toBe.flow_efficiency_pct) || 0,
      },
      savings: {
        touch_minutes_saved: Number(savings.touch_minutes_saved) || 0,
        wait_days_saved: Number(savings.wait_days_saved) || 0,
        fields_eliminated: Number(savings.fields_eliminated) || 0,
        handoffs_eliminated: Number(savings.handoffs_eliminated) || 0,
        statutory_guardrails_preserved:
          Number(savings.statutory_guardrails_preserved) ||
          steps.filter((s) => s.vsm.step_class === 'statutory_guardrail').length,
        citizen_plain_summary: sanitizeText(savings.citizen_plain_summary || '', 220),
      },
      bottleneck_boundary: sanitizeText((vs && vs.bottleneck_boundary) || '', 180),
      rework_traps_prevented: Array.isArray(vs && vs.rework_traps_prevented)
        ? vs.rework_traps_prevented.slice(0, 6).map((t) => sanitizeText(t, 140))
        : steps.map((s) => s.vsm.rework_trap_prevented).filter(Boolean).slice(0, 6),
      steps,
    };
  };

  const valueStream = readProjectValueStream();

  let competition = null;
  if (
    explicitStageData &&
    explicitStageData.competition &&
    typeof explicitStageData.competition === 'object' &&
    !Array.isArray(explicitStageData.competition)
  ) {
    const rawComp = explicitStageData.competition;
    const sanitizedSlices = sanitizeSlicesList(rawComp.slices);
    let totalSlices = Number.isFinite(Number(rawComp.totalSlices))
      ? Math.max(0, Number(rawComp.totalSlices))
      : 0;
    let finalSlices = sanitizedSlices;
    if (totalSlices === 0 && sanitizedSlices.length > 0) {
      totalSlices = sanitizedSlices.length;
    } else if (totalSlices === 0 && hasProjectDir) {
      const inferred = inferSlicesFromDocs();
      if (inferred) {
        totalSlices = inferred.totalSlices;
        finalSlices = inferred.slices;
      }
    }
    const maxWaveInSlices = finalSlices.reduce((acc, s) => Math.max(acc, s.wave || 1), 0);
    const totalWaves = Number.isFinite(Number(rawComp.totalWaves)) && Number(rawComp.totalWaves) > 0
      ? Number(rawComp.totalWaves)
      : maxWaveInSlices;
    const parallelActive = Number.isFinite(Number(rawComp.parallelActive))
      ? Math.max(0, Number(rawComp.parallelActive))
      : finalSlices.filter((s) => s.status === 'working').length;

    competition = {
      appName: typeof rawComp.appName === 'string' ? sanitizeText(rawComp.appName, 48) : '',
      architecture: typeof rawComp.architecture === 'string' ? sanitizeText(rawComp.architecture, 24) : '',
      modelId: typeof rawComp.modelId === 'string' ? sanitizeText(rawComp.modelId, 40) : '',
      stageGroup: typeof rawComp.stageGroup === 'string' ? sanitizeText(rawComp.stageGroup, 32) : '',
      includeAdk: typeof rawComp.includeAdk === 'boolean' ? rawComp.includeAdk : true,
      currentSlice: Number.isFinite(Number(rawComp.currentSlice)) ? Number(rawComp.currentSlice) : 0,
      completedSlices: Number.isFinite(Number(rawComp.completedSlices)) ? Number(rawComp.completedSlices) : 0,
      totalSlices,
      currentWave: Number.isFinite(Number(rawComp.currentWave)) ? Math.max(0, Number(rawComp.currentWave)) : 0,
      totalWaves,
      parallelActive,
      slices: finalSlices,
      previewUrl: typeof rawComp.previewUrl === 'string' ? sanitizeText(rawComp.previewUrl, 80) : '',
      previewStatus: typeof rawComp.previewStatus === 'string' ? sanitizeText(rawComp.previewStatus, 24) : '',
      backendUrl: typeof rawComp.backendUrl === 'string' ? sanitizeText(rawComp.backendUrl, 80) : '',
      adkUrl: typeof rawComp.adkUrl === 'string' ? sanitizeText(rawComp.adkUrl, 80) : '',
      mcpStatus: typeof rawComp.mcpStatus === 'string' ? sanitizeText(rawComp.mcpStatus, 24) : '',
      gate: typeof rawComp.gate === 'string' ? sanitizeText(rawComp.gate, 32) : '',
    };
  } else if (hasProjectDir) {
    const inferred = inferSlicesFromDocs();
    if (inferred) {
      competition = {
        appName: path.basename(projectRoot),
        architecture: '',
        modelId: '',
        stageGroup: '',
        currentSlice: 0,
        completedSlices: 0,
        totalSlices: inferred.totalSlices,
        currentWave: 0,
        totalWaves: 0,
        parallelActive: 0,
        slices: inferred.slices,
        previewUrl: '',
        previewStatus: '',
      };
    }
  }

  return {
    hasProjectDir,
    explicitCurrentStage: normalizeStage(explicitStageData?.currentStage),
    stageStatus,
    competition,
    valueStream,
  };
}

function buildKnownProjects(
  telemetry,
  serverDefaultProject,
  persistedFilter,
  nowMs,
  hiddenMap = null,
  discoveredServers = [],
) {
  const byPath = new Map();

  function ensureProject(rawPath) {
    if (typeof rawPath !== 'string' || !rawPath.trim()) return null;
    if (isNameFilterToken(rawPath.trim())) {
      const token = rawPath.trim();
      const name = getFilterEntryName(token);
      if (!name) return null;
      // Skip synthetic name token if a real directory with that basename is already known
      for (const existing of byPath.values()) {
        if (existing.name.toLowerCase() === name.toLowerCase()) {
          return existing;
        }
      }
      let rec = byPath.get(token);
      if (!rec) {
        rec = {
          path: token,
          name,
          lastSeenMs: 0,
          activeCount: 0,
          _convs: new Set(),
          exists: false,
        };
        byPath.set(token, rec);
      }
      return rec;
    }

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

  if (Array.isArray(discoveredServers)) {
    for (const srv of discoveredServers) {
      const root = typeof srv?.projectRoot === 'string' ? srv.projectRoot.trim() : '';
      if (!root || !path.isAbsolute(root)) continue;
      if (/(?:^|\/)(?:\.local\/share\/Trash|\.Trash|Trash\/files)(?:\/|$)/i.test(root.replace(/\\/g, '/'))) {
        continue;
      }
      const rec = ensureProject(root);
      if (!rec) continue;
      const srvMs = parseTimestampMs(srv.detectedAt) || nowMs;
      if (srvMs > rec.lastSeenMs) rec.lastSeenMs = srvMs;
    }
  }

  if (serverDefaultProject) ensureProject(serverDefaultProject);
  if (persistedFilter && Array.isArray(persistedFilter.projects)) {
    for (const p of persistedFilter.projects) {
      ensureProject(p);
    }
  }

  return Array.from(byPath.values())
    .filter((proj) => {
      if (!isNameFilterToken(proj.path) && !proj.exists) return false;
      if (hiddenMap && proj.activeCount === 0 && isProjectHidden(proj.path, proj.lastSeenMs, hiddenMap)) {
        return false;
      }
      return true;
    })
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

function resolveEffectiveFilter({
  requestedConv,
  requestedProject,
  requestedProjects,
  requestedFilter,
  persistedFilter,
  serverDefaultProject,
  convToProject,
  projects,
}) {
  let filterMode = 'all';
  let selectedProjects = [];
  let pinSource = 'all';

  if (requestedFilter === 'all' || requestedProject === '__all__') {
    filterMode = 'all';
    selectedProjects = [];
    pinSource = 'all';
  } else if (Array.isArray(requestedProjects) && requestedProjects.length > 0) {
    filterMode = 'selected';
    selectedProjects = normalizeFilterList(requestedProjects, projects);
    pinSource = 'query';
  } else if (requestedProject) {
    const norm = normalizeFilterEntry(requestedProject, projects);
    if (norm) {
      filterMode = 'selected';
      selectedProjects = [norm];
      pinSource = 'query';
    }
  } else if (persistedFilter) {
    if (persistedFilter.mode === 'selected') {
      filterMode = 'selected';
      selectedProjects = normalizeFilterList(persistedFilter.projects, projects);
      pinSource = 'pinned';
    } else {
      filterMode = 'all';
      selectedProjects = [];
      pinSource = 'all';
    }
  } else if (serverDefaultProject) {
    const norm = normalizeFilterEntry(serverDefaultProject, projects);
    if (norm) {
      filterMode = 'selected';
      selectedProjects = [norm];
      pinSource = 'cli';
    }
  } else if (requestedConv && convToProject.has(requestedConv)) {
    filterMode = 'selected';
    selectedProjects = [convToProject.get(requestedConv)];
    pinSource = 'auto';
  }

  return { filterMode, selectedProjects, pinSource };
}

function buildStateResponse({
  requestedConv,
  requestedProject,
  requestedProjects,
  requestedFilter,
  serverDefaultProject,
}) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const telemetry = readMergedTelemetryState();
  const persistedFilter = readPersistedFilter();
  const hiddenProjects = readHiddenProjects();
  const projects = buildKnownProjects(
    telemetry,
    serverDefaultProject,
    persistedFilter,
    nowMs,
    hiddenProjects,
    localServerMonitor.getServers({ filterMode: 'all' }),
  );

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

  // Resolve effective project visibility filter (all vs specific project(s))
  let { filterMode, selectedProjects, pinSource } = resolveEffectiveFilter({
    requestedConv,
    requestedProject,
    requestedProjects,
    requestedFilter,
    persistedFilter,
    serverDefaultProject,
    convToProject,
    projects,
  });

  // Auto-prune deleted/removed projects from persisted filter so deleted dirs never linger
  if (filterMode === 'selected' && pinSource === 'pinned') {
    const validSelected = selectedProjects.filter(
      (sel) => doesProjectPathExist(sel) && !isProjectHidden(sel, 0, hiddenProjects),
    );
    if (validSelected.length !== selectedProjects.length) {
      selectedProjects = validSelected;
      if (selectedProjects.length === 0) {
        filterMode = 'all';
        pinSource = 'all';
      }
    }
  }

  // Ensure every selected project appears in the projects list even before hooks fire in it
  for (const sel of selectedProjects) {
    if (!isNameFilterToken(sel) && !doesProjectPathExist(sel)) continue;
    const alreadyPresent = projects.some((p) => {
      if (p.path === sel) return true;
      if (isNameFilterToken(sel)) {
        return p.name.toLowerCase() === getFilterEntryName(sel).toLowerCase();
      }
      return false;
    });
    if (!alreadyPresent) {
      const exists = !isNameFilterToken(sel) && doesProjectPathExist(sel);
      projects.unshift({
        path: sel,
        name: getFilterEntryName(sel),
        lastSeenMs: 0,
        activeCount: 0,
        conversationCount: 0,
        exists,
      });
    }
  }

  // Tag each known project with its selection state for the UI
  const taggedProjects = projects.map((proj) => {
    const isSelected =
      filterMode === 'all'
        ? true
        : selectedProjects.some((sel) => {
            if (sel === proj.path) return true;
            if (isNameFilterToken(sel)) {
              return proj.name.toLowerCase() === getFilterEntryName(sel).toLowerCase();
            }
            return false;
          });
    return {
      ...proj,
      selected: isSelected,
    };
  });

  // Single effective project root (used for artifact stage inspection & backward-compatible fields)
  const singleSelected =
    filterMode === 'selected' && selectedProjects.length === 1 ? selectedProjects[0] : '';
  const effectiveProject =
    singleSelected && !isNameFilterToken(singleSelected) ? singleSelected : '';

  const swarms = discoverProjectSwarms({
    requestedConv,
    filterMode,
    selectedProjects,
    convToProject,
    nowMs,
  });

  // 1. Parse telemetry agents (filtered strictly to selectedProjects when filterMode === 'selected')
  const brainRoots = collectBrainRoots();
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
      let lastSeenMs = parseTimestampMs(raw.lastSeenMs) || 0;
      if (lastSeenMs > 0 && nowMs - lastSeenMs > STALE_TTL_MS) continue;

      const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : 'session-default';
      const rawRootId =
        typeof raw.rootId === 'string' && raw.rootId.trim() ? raw.rootId.trim() : rawId;
      const agentProject =
        resolveCanonicalProjectRoot(raw.projectRoot || raw.workspacePath || '') ||
        convToProject.get(rawRootId) ||
        '';

      if (agentProject) {
        if (!doesProjectPathExist(agentProject)) continue;
        if (isProjectHidden(agentProject, lastSeenMs, hiddenProjects)) continue;
      }

      if (filterMode === 'selected' && !matchesProjectFilter(agentProject, filterMode, selectedProjects)) {
        continue;
      }

      if (!isSyntheticId(rawId)) {
        projectConvIds.add(rawId);
      }

      const rawName = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : rawId;
      const role = normalizeRole(raw.role, rawName);
      let status = typeof raw.status === 'string' && VALID_STATUSES.has(raw.status) ? raw.status : 'idle';
      let activity = sanitizeText(raw.activity || '', 52);
      let toolName = typeof raw.toolName === 'string' ? sanitizeText(raw.toolName, 48) : '';
      let inFlightTool = typeof raw.inFlightTool === 'string' ? raw.inFlightTool.trim() : '';
      const rawPinnedStage = normalizeStage(raw.pinnedStage);
      let stage =
        rawPinnedStage ||
        normalizeStage(raw.stage) ||
        inferStageFromName(rawName) ||
        normalizeStage(telemetry.currentStage) ||
        'build';

      const conversationId = isSyntheticId(rawId) ? null : rawId;
      const transcriptPath = typeof raw.transcriptPath === 'string' ? raw.transcriptPath.trim() : '';

      // Zero-hook-latency transcript tail enrichment: keep working agents fresh while
      // thinking or executing unhooked tools, revive agents whose transcript advanced after Stop,
      // and surface live tool/stage updates from transcript.jsonl
      if ((status === 'working' || status === 'idle') && (transcriptPath || conversationId)) {
        const resolvedTranscript = resolveTranscriptPathForAgent(
          { transcriptPath, conversationId, isStandby: false },
          brainRoots,
        );
        const transcriptTel = resolvedTranscript ? readTranscriptTelemetry(resolvedTranscript) : null;
        if (transcriptTel) {
          const hookLastSeenMs = parseTimestampMs(raw.lastSeenMs) || 0;
          const transcriptNewerThanHook = transcriptTel.mtimeMs > hookLastSeenMs + 2000;
          const lastToolIsFinish = transcriptTel.lastTool?.toolName === 'finish';
          if (
            status === 'idle' &&
            transcriptNewerThanHook &&
            !lastToolIsFinish &&
            nowMs - transcriptTel.mtimeMs <= IDLE_TIMEOUT_MS
          ) {
            status = 'working';
          }
          if (status === 'working') {
            if (transcriptTel.mtimeMs > lastSeenMs) {
              lastSeenMs = transcriptTel.mtimeMs;
            }
            if (transcriptTel.lastTool && transcriptTel.lastToolMs >= hookLastSeenMs - 5000) {
              const lt = transcriptTel.lastTool;
              const hadHookToolName = Boolean(toolName);
              if (!hadHookToolName || transcriptTel.lastToolMs > hookLastSeenMs) {
                toolName = sanitizeText(lt.toolName || toolName, 48);
              }
              if (lt.toolName === 'run_workflow' && !inFlightTool) {
                inFlightTool = 'run_workflow';
              }
              if (lt.toolName === 'ask_question' && nowMs - transcriptTel.lastToolMs <= GRILL_IDLE_TIMEOUT_MS) {
                status = 'grilling';
                activity = 'Grilling scope (your turn!)';
              } else if (
                lt.activity &&
                (!raw.focus || isPlaceholderIdleActivity(activity)) &&
                (!hadHookToolName || transcriptTel.lastToolMs >= hookLastSeenMs)
              ) {
                activity = sanitizeText(lt.activity, 52);
              } else if (isPlaceholderIdleActivity(activity) && raw.focus) {
                activity = sanitizeText(raw.focus, 52);
              }
              if (!rawPinnedStage) {
                const inferredStage = inferStageFromText(`${lt.toolName || ''} ${lt.targetPath || ''} ${lt.activity || ''}`);
                if (inferredStage) {
                  stage = inferredStage;
                }
              }
            } else if (isPlaceholderIdleActivity(activity) && raw.focus) {
              activity = sanitizeText(raw.focus, 52);
            }
          }
        }
      }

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
        transcriptPath,
        stage,
        status,
        activity,
        focus: typeof raw.focus === 'string' ? sanitizeText(raw.focus, 80) : '',
        steps: Array.isArray(raw.steps) ? raw.steps.slice(0, 12) : [],
        toolName,
        inFlightTool,
        inFlightSinceMs: Number(raw.inFlightSinceMs) || 0,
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
      if (hasMention || boardTickerItems.length < 25) {
        const role = agentKey === 'coordinator' ? 'coordinator' : 'worker';
        let memberConvId = '';
        if (swarm.members && typeof swarm.members === 'object') {
          for (const [mName, mInfo] of Object.entries(swarm.members)) {
            if (normalizeNameKey(mName) === agentKey && typeof mInfo?.conversation_id === 'string' && mInfo.conversation_id.trim()) {
              memberConvId = mInfo.conversation_id.trim();
              break;
            }
          }
        }
        boardTickerItems.push({
          ts: postIso,
          agent: formatDisplayName(agentKey || 'swarm', role),
          stage: postStage,
          text: sanitizeText(post.text || '', 140),
          shortText: text,
          kind: 'board',
          status: 'working',
          toolName: 'post_message',
          projectName: swarm.projectRoot ? path.basename(swarm.projectRoot) : '',
          convId: memberConvId,
          _ms: postMs,
        });
      }
    }
  }

  // 3. Merge swarm members + telemetry into unified agents list
  const unifiedAgents = [];
  const consumedTelemetryIds = new Set();
  const presentNameKeys = new Set();
  const presentSliceKinds = new Set();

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
        transcriptPath: matchedTel?.transcriptPath || '',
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
      const memberSliceKind = canonicalSliceKind(memberKey);
      if (memberSliceKind) presentSliceKinds.add(memberSliceKind);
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
      transcriptPath: tel.transcriptPath || '',
      stage: tel.stage,
      status: tel.status,
      activity: tel.activity,
      focus: tel.focus,
      steps: tel.steps,
      toolName: tel.toolName,
      isStandby: false,
      lastSeenMs: tel.lastSeenMs,
    });
    if (nameKey) {
      presentNameKeys.add(nameKey);
      if (nameKey === 'architect-spec-writer') presentNameKeys.add('agent-architect');
      const telSliceKind = canonicalSliceKind(nameKey);
      if (telSliceKind) presentSliceKinds.add(telSliceKind);
    }
  }

  // 3b. Reconcile active run_workflow workers from .vibe-stage.json so parallel slice & phase elves
  // ALWAYS stay on stage across long XHigh turns, unhooked tools, and background-command Stop pauses
  const stageFileCandidateRoots = [];
  if (effectiveProject) {
    stageFileCandidateRoots.push(effectiveProject);
  } else {
    for (const proj of taggedProjects) {
      if (proj && proj.selected && proj.exists && typeof proj.path === 'string' && path.isAbsolute(proj.path)) {
        stageFileCandidateRoots.push(proj.path);
        if (stageFileCandidateRoots.length >= 8) break;
      }
    }
  }

  let effectiveStageProject = effectiveProject;
  for (const rootCandidate of stageFileCandidateRoots) {
    const loadedStage = readExplicitStageFileWithMtime(rootCandidate);
    if (!loadedStage || !loadedStage.data) continue;
    const stageData = loadedStage.data;
    const stageUpdatedMs =
      parseTimestampMs(stageData.updatedAt) || loadedStage.mtimeMs || 0;

    const stageProjName = path.basename(rootCandidate) || rootCandidate;
    const rawWorkers = Array.isArray(stageData.workers) ? stageData.workers : [];
    const workerSources = [];

    if (rawWorkers.length > 0) {
      for (const w of rawWorkers) {
        if (!w || typeof w !== 'object') continue;
        workerSources.push(w);
      }
    } else if (stageData.competition && Array.isArray(stageData.competition.slices)) {
      for (const sl of stageData.competition.slices) {
        if (!sl || typeof sl !== 'object' || sl.status !== 'working') continue;
        const slId = sanitizeText(sl.id || '', 24);
        const slKind = sanitizeText(sl.kind || '', 24);
        const wName = slKind ? `${slId}-${slKind}` : slId;
        if (!wName) continue;
        workerSources.push({
          id: `workflow:${wName}`,
          name: wName,
          displayName: `@${wName}`,
          role: 'worker',
          model: stageData.competition.modelId || '',
          stage: 'build',
          status: 'working',
          activity: sanitizeText(`Building ${sl.title || slId}`, 52),
          toolName: 'write_file',
          updatedAt: stageData.updatedAt || new Date(stageUpdatedMs).toISOString(),
        });
      }
    }

    const workingWorkerKeys = new Set();
    const workingWorkerKinds = new Set();
    for (const w of workerSources) {
      const st = typeof w.status === 'string' ? w.status.toLowerCase() : 'working';
      if (st !== 'working' && st !== 'grilling') continue;
      const k = normalizeNameKey(w.name || w.id || '');
      if (k) workingWorkerKeys.add(k);
      const kind = canonicalSliceKind(k);
      if (kind) workingWorkerKinds.add(kind);
    }

    let latestMatchingWorkerMs = 0;
    for (const a of unifiedAgents) {
      if (a.isStandby || (a.projectRoot && a.projectRoot !== rootCandidate)) continue;
      const aKey = normalizeNameKey(a.name);
      const aKind = canonicalSliceKind(aKey);
      if (
        workingWorkerKeys.has(aKey) ||
        (aKind && workingWorkerKinds.has(aKind)) ||
        (workingWorkerKeys.has('architect-spec-writer') && aKey === 'agent-architect')
      ) {
        if (a.lastSeenMs > latestMatchingWorkerMs) {
          latestMatchingWorkerMs = a.lastSeenMs;
        }
      }
    }

    const stageEffectiveMs = Math.max(stageUpdatedMs, latestMatchingWorkerMs);
    const isFreshStageFile =
      stageUpdatedMs > 0 &&
      nowMs - stageUpdatedMs <= STALE_TTL_MS &&
      nowMs - stageEffectiveMs <= WORKFLOW_STAGE_FRESH_MS;
    if (!effectiveStageProject && isFreshStageFile) {
      effectiveStageProject = rootCandidate;
    }
    if (!isFreshStageFile) continue;

    let activeWorkflowWorkerCount = 0;

    for (const w of workerSources) {
      const wNameKey = normalizeNameKey(w.name || w.id || '');
      if (!wNameKey) continue;
      const wStatusRaw = typeof w.status === 'string' ? w.status.toLowerCase() : 'working';
      const wStatus = VALID_STATUSES.has(wStatusRaw) ? wStatusRaw : 'working';
      const wUpdatedMs = parseTimestampMs(w.updatedAt) || stageUpdatedMs;
      const wEffectiveMs = Math.max(wUpdatedMs, stageEffectiveMs);
      if (wStatus !== 'working' && wStatus !== 'grilling') continue;
      if (nowMs - wEffectiveMs > WORKFLOW_STAGE_FRESH_MS) continue;

      const wSliceKind = canonicalSliceKind(wNameKey);
      const existingMatch = unifiedAgents.find((a) => {
        if (a.isStandby) return false;
        if (a.projectRoot && a.projectRoot !== rootCandidate) return false;
        const aKey = normalizeNameKey(a.name);
        return (
          aKey === wNameKey ||
          (wNameKey === 'architect-spec-writer' && aKey === 'agent-architect') ||
          (wSliceKind && canonicalSliceKind(aKey) === wSliceKind)
        );
      });
      if (existingMatch) {
        if (
          existingMatch.status !== 'working' &&
          existingMatch.status !== 'grilling' &&
          (existingMatch.status !== 'done' || wUpdatedMs > existingMatch.lastSeenMs)
        ) {
          existingMatch.status = wStatus;
          existingMatch.stage = normalizeStage(w.stage) || existingMatch.stage;
          const revivedActivity =
            existingMatch.focus ||
            (!isPlaceholderIdleActivity(existingMatch.activity) ? existingMatch.activity : '') ||
            w.activity ||
            `Working on ${existingMatch.stage}`;
          existingMatch.activity = sanitizeText(revivedActivity, 52);
          existingMatch.lastSeenMs = Math.max(existingMatch.lastSeenMs || 0, wEffectiveMs);
        }
        if (existingMatch.status === 'working' || existingMatch.status === 'grilling') {
          activeWorkflowWorkerCount += 1;
        }
        continue;
      }

      const wRole = normalizeRole(w.role, wNameKey);
      const wStage = normalizeStage(w.stage) || inferStageFromName(wNameKey) || 'build';
      const wDisplay =
        typeof w.displayName === 'string' && w.displayName.trim()
          ? sanitizeText(w.displayName, 36)
          : formatDisplayName(wNameKey, wRole);

      unifiedAgents.push({
        id: typeof w.id === 'string' && w.id.trim() ? w.id.trim() : `workflow:${wNameKey}`,
        conversationId: null,
        name: wNameKey,
        displayName: wDisplay,
        role: wRole,
        model: typeof w.model === 'string' ? sanitizeText(w.model, 64) : '',
        projectRoot: rootCandidate,
        projectName: stageProjName,
        transcriptPath: '',
        stage: wStage,
        status: wStatus,
        activity: sanitizeText(w.activity || `Working on ${wStage}`, 52),
        focus: '',
        steps: [],
        toolName: typeof w.toolName === 'string' ? sanitizeText(w.toolName, 48) : '',
        isStandby: false,
        lastSeenMs: wEffectiveMs,
      });
      presentNameKeys.add(wNameKey);
      if (wNameKey === 'architect-spec-writer') presentNameKeys.add('agent-architect');
      if (wSliceKind) presentSliceKinds.add(wSliceKind);
      activeWorkflowWorkerCount += 1;
    }

    // While run_workflow has active workers (not paused at a human gate), keep the supervising
    // coordinator on stage even though run_workflow runs asynchronously after the turn Stop hook.
    const isPausedAtGate = Boolean(stageData?.competition?.gate);
    if (activeWorkflowWorkerCount > 0 && !isPausedAtGate) {
      const projectCoordinator = unifiedAgents.find(
        (a) =>
          !a.isStandby &&
          a.role === 'coordinator' &&
          (!a.projectRoot || a.projectRoot === rootCandidate),
      );
      if (
        projectCoordinator &&
        projectCoordinator.status !== 'working' &&
        projectCoordinator.status !== 'grilling' &&
        projectCoordinator.status !== 'done'
      ) {
        projectCoordinator.status = 'working';
        projectCoordinator.stage = normalizeStage(stageData.currentStage) || projectCoordinator.stage || 'build';
        const coordActivity =
          projectCoordinator.focus ||
          (!isPlaceholderIdleActivity(projectCoordinator.activity) ? projectCoordinator.activity : '') ||
          `Coordinating ${activeWorkflowWorkerCount} active workflow worker${activeWorkflowWorkerCount === 1 ? '' : 's'}`;
        projectCoordinator.activity = sanitizeText(coordActivity, 52);
        if (!projectCoordinator.toolName) {
          projectCoordinator.toolName = 'run_workflow';
        }
        projectCoordinator.lastSeenMs = Math.max(projectCoordinator.lastSeenMs || 0, stageEffectiveMs);
      }
    }
  }

  // 4. Merge project-filtered telemetry recentEvents and swarm board posts into ticker (NEWEST FIRST!)
  const mergedTicker = [];
  if (telemetry && Array.isArray(telemetry.recentEvents)) {
    for (const ev of telemetry.recentEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const evMs = parseTimestampMs(ev.ts);
      const evProjectForCheck =
        resolveCanonicalProjectRoot(ev.projectRoot || '') ||
        convToProject.get(ev.convId || '') ||
        convToProject.get(ev.rootId || '') ||
        '';
      if (evProjectForCheck) {
        if (!doesProjectPathExist(evProjectForCheck)) continue;
        if (isProjectHidden(evProjectForCheck, evMs, hiddenProjects)) continue;
      }
      if (filterMode === 'selected') {
        if (!matchesProjectFilter(evProjectForCheck, filterMode, selectedProjects)) continue;
      }

      const shortText = sanitizeText(ev.text || '', 80);
      const detailText = sanitizeText(ev.detail || ev.text || '', 140);
      if (!detailText) continue;
      if (evMs > 0 && nowMs - evMs > STALE_TTL_MS) continue;
      const agentName = typeof ev.agent === 'string' && ev.agent.trim() ? ev.agent.trim() : 'agent';
      const role = normalizeRole(null, agentName);
      const stage =
        normalizeStage(ev.stage) ||
        inferStageFromText(detailText) ||
        inferStageFromName(agentName) ||
        'build';
      const kind = typeof ev.kind === 'string' && VALID_KINDS.has(ev.kind) ? ev.kind : 'tool';
      const evStatus =
        typeof ev.status === 'string' && VALID_STATUSES.has(ev.status)
          ? ev.status
          : kind === 'done' || kind === 'stop'
            ? 'done'
            : kind === 'grill'
              ? 'grilling'
              : 'working';
      const evProjectRoot =
        resolveCanonicalProjectRoot(ev.projectRoot || '') ||
        convToProject.get(ev.convId || '') ||
        convToProject.get(ev.rootId || '') ||
        '';
      const evProjectName =
        (typeof ev.projectName === 'string' && ev.projectName.trim()) ||
        (evProjectRoot ? path.basename(evProjectRoot) : '');
      mergedTicker.push({
        ts: toIsoTimestamp(ev.ts, nowIso),
        agent: formatDisplayName(agentName, role),
        stage,
        text: detailText,
        shortText: shortText || detailText,
        kind,
        status: evStatus,
        toolName: typeof ev.toolName === 'string' ? sanitizeText(ev.toolName, 40) : '',
        projectName: evProjectName,
        convId: typeof ev.convId === 'string' ? ev.convId : '',
        _ms: evMs || nowMs,
      });
    }
  }

  for (const item of boardTickerItems) {
    mergedTicker.push(item);
  }

  // Sort newest-first so ticker[0] is always the latest event
  mergedTicker.sort((a, b) => b._ms - a._ms);
  const ticker = mergedTicker.slice(0, 60).map(({ _ms, ...rest }) => rest);

  // 5. Inspect real project artifacts using the single unified 5-stage pipeline
  const liveAgents = unifiedAgents.filter((a) => !a.isStandby);
  const projectInspection = inspectProjectStages(effectiveStageProject, liveAgents);
  const stageStatus = projectInspection.stageStatus;
  const activeStagesMeta = STAGES;
  for (const st of activeStagesMeta) {
    if (stageStatus[st.id]) {
      stageStatus[st.id].label = st.label;
      stageStatus[st.id].deskLabel = st.deskLabel;
    }
  }

  // 6. Append cozy coffee-shop standby crew for any missing default roster slots
  for (const standby of STANDBY_ROSTER) {
    const key = normalizeNameKey(standby.name);
    const sliceKind = canonicalSliceKind(key);
    if (presentNameKeys.has(key) || (sliceKind && presentSliceKinds.has(sliceKind))) continue;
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
    if (sliceKind) presentSliceKinds.add(sliceKind);
  }

  // Keep per-project activeCount in sync with reconciled live working agents
  const reconciledActiveByProject = new Map();
  for (const agent of liveAgents) {
    if (agent.status !== 'working' && agent.status !== 'grilling') continue;
    const pRoot = agent.projectRoot || '';
    if (!pRoot) continue;
    reconciledActiveByProject.set(pRoot, (reconciledActiveByProject.get(pRoot) || 0) + 1);
  }
  for (const proj of taggedProjects) {
    if (proj && typeof proj.path === 'string' && reconciledActiveByProject.has(proj.path)) {
      proj.activeCount = Math.max(proj.activeCount || 0, reconciledActiveByProject.get(proj.path));
    }
  }

  const completedStages = activeStagesMeta.filter((s) => stageStatus[s.id]?.isDone).map((s) => s.id);
  const activeStages = activeStagesMeta.filter((s) => stageStatus[s.id]?.isWorking).map((s) => s.id);

  // Register newly seen project roots so the background local server scanner covers them immediately
  let sawNewRoot = false;
  for (const proj of taggedProjects) {
    if (proj && typeof proj.path === 'string' && path.isAbsolute(proj.path)) {
      if (!recentProjectRoots.has(proj.path)) {
        recentProjectRoots.add(proj.path);
        sawNewRoot = true;
      }
    }
  }
  if (sawNewRoot) {
    localServerMonitor.refresh();
  }

  const localServers = localServerMonitor.getServers({
    filterMode,
    selectedProjects,
    matchesFilter: matchesProjectFilter,
  });

  const hasArtifactProgress = STAGES.some(
    (s) => stageStatus[s.id]?.isDone || stageStatus[s.id]?.isInProgress,
  );
  const mode =
    liveAgents.length > 0 || ticker.length > 0 || hasArtifactProgress || localServers.length > 0
      ? 'live'
      : 'standby';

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

  const displayProjectName =
    filterMode !== 'selected'
      ? ''
      : selectedProjects.length === 1
        ? getFilterEntryName(selectedProjects[0])
        : selectedProjects.length > 1
          ? `${selectedProjects.length} projects`
          : 'No projects';

  // 6b. Build structured "happening now" + "what has been done" summary for bottom log panel
  const activeNow = workingLive.map((a) => ({
    id: a.id,
    agent: a.displayName || a.name,
    stage: a.stage,
    status: a.status,
    activity: a.activity,
    focus: a.focus || '',
    toolName: a.toolName || a.inFlightTool || '',
    projectName: a.projectName || '',
  }));

  const doneStages = activeStagesMeta.filter((s) => stageStatus[s.id]?.isDone).map((s) => ({
    id: s.id,
    label: s.label,
    artifacts: stageStatus[s.id]?.artifacts || [],
  }));

  const doneSteps = [];
  const inProgressSteps = [];
  const seenDoneStep = new Set();
  const seenActiveStep = new Set();
  for (const a of liveAgents) {
    if (!Array.isArray(a.steps)) continue;
    for (const step of a.steps) {
      if (!step || typeof step.title !== 'string' || !step.title.trim()) continue;
      if (step.status === 'done' && !seenDoneStep.has(step.title)) {
        seenDoneStep.add(step.title);
        doneSteps.push({
          title: step.title,
          agent: a.displayName || a.name,
          stage: a.stage,
        });
      } else if (step.status === 'in_progress' && !seenActiveStep.has(step.title)) {
        seenActiveStep.add(step.title);
        inProgressSteps.push({
          title: step.title,
          agent: a.displayName || a.name,
          stage: a.stage,
        });
      }
    }
  }

  const logSummary = {
    activeNow,
    doneStages,
    doneSteps,
    inProgressSteps,
  };

  const tokenUsage = attachTokenUsage(unifiedAgents, brainRoots);
  for (const agent of unifiedAgents) {
    if (agent && Object.prototype.hasOwnProperty.call(agent, 'transcriptPath')) {
      delete agent.transcriptPath;
    }
  }

  return {
    mode,
    updatedAt: nowIso,
    filterMode,
    selectedProjects,
    projectRoot: effectiveProject || (singleSelected || null),
    projectName: displayProjectName,
    pinSource,
    conversationCount: projectConvIds.size,
    projects: taggedProjects,
    swarmTitle: swarms.length > 0 ? swarms[0].title : '',
    currentStage,
    completedStages,
    activeStages,
    stageStatus,
    competition: projectInspection.competition || null,
    valueStream: projectInspection.valueStream || null,
    localServers,
    stages: activeStagesMeta,
    stageVariant: 'unified',
    agents: unifiedAgents,
    tokenUsage,
    ticker,
    logSummary,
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

const recentProjectRoots = new Set();
if (serverDefaultProject && path.isAbsolute(serverDefaultProject)) {
  recentProjectRoots.add(serverDefaultProject);
}

function collectKnownProjectRootsForServerScan() {
  const roots = new Set(recentProjectRoots);
  try {
    const telemetry = readMergedTelemetryState();
    const persistedFilter = readPersistedFilter();
    const known = buildKnownProjects(telemetry, serverDefaultProject, persistedFilter, Date.now());
    for (const proj of known) {
      if (proj && typeof proj.path === 'string' && path.isAbsolute(proj.path)) {
        roots.add(proj.path);
      }
    }
  } catch {
    // Non-fatal
  }
  return Array.from(roots);
}

const localServerMonitor = createLocalServerMonitor({
  excludePort: port,
  getKnownProjectRoots: collectKnownProjectRootsForServerScan,
  resolveCanonical: resolveCanonicalProjectRoot,
});
localServerMonitor.start();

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

  if (pathname === '/api/filter' && method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const rawMode =
        body && typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : 'all';
      const mode = rawMode === 'selected' ? 'selected' : 'all';
      const rawProjects = Array.isArray(body?.projects) ? body.projects : [];
      const telemetry = readMergedTelemetryState();
      const persistedFilter = readPersistedFilter();
      const hiddenProjects = readHiddenProjects();
      const known = buildKnownProjects(
        telemetry,
        serverDefaultProject,
        persistedFilter,
        Date.now(),
        hiddenProjects,
        localServerMonitor.getServers({ filterMode: 'all' }),
      );
      const resolvedProjects =
        mode === 'selected' ? normalizeFilterList(rawProjects, known) : [];
      if (resolvedProjects.length > 0) {
        unhideProjects(resolvedProjects);
        for (const p of resolvedProjects) {
          if (typeof p === 'string' && path.isAbsolute(p)) {
            recentProjectRoots.add(p);
          }
        }
      }
      const result = writePersistedFilter({ mode, projects: resolvedProjects });
      await localServerMonitor.refresh();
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

  if (pathname === '/api/projects/remove' && method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const rawProject =
        body && typeof body.project === 'string' ? body.project.trim() : '';
      if (!rawProject) {
        sendResponse(
          res,
          400,
          'application/json; charset=utf-8',
          JSON.stringify({ ok: false, error: 'Missing project path or name' }),
        );
        return;
      }
      const result = removeProject(rawProject);
      sendResponse(
        res,
        result.ok ? 200 : 400,
        'application/json; charset=utf-8',
        JSON.stringify(result),
      );
    } catch {
      sendResponse(
        res,
        400,
        'application/json; charset=utf-8',
        JSON.stringify({ ok: false, error: 'Invalid JSON body' }),
      );
    }
    return;
  }

  if (pathname === '/api/pin' && method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const rawProject =
        body && typeof body.project === 'string' ? body.project.trim() : '';
      if (!rawProject || rawProject === '__all__') {
        const result = writePersistedFilter({ mode: 'all', projects: [] });
        sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(result));
        return;
      }
      const telemetry = readMergedTelemetryState();
      const persistedFilter = readPersistedFilter();
      const hiddenProjects = readHiddenProjects();
      const known = buildKnownProjects(
        telemetry,
        serverDefaultProject,
        persistedFilter,
        Date.now(),
        hiddenProjects,
        localServerMonitor.getServers({ filterMode: 'all' }),
      );
      const resolved = normalizeFilterEntry(rawProject, known);
      if (resolved) {
        unhideProjects([resolved]);
        if (path.isAbsolute(resolved)) {
          recentProjectRoots.add(resolved);
        }
      }
      const result = writePersistedFilter({
        mode: resolved ? 'selected' : 'all',
        projects: resolved ? [resolved] : [],
      });
      await localServerMonitor.refresh();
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

  if (pathname === '/conversation_bridge.js') {
    serveStaticFile(res, 'conversation_bridge.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/demo_state.js') {
    serveStaticFile(res, 'demo_state.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/stage.js') {
    serveStaticFile(res, 'stage.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/whiteboard-sketch.png') {
    serveStaticFile(res, 'whiteboard-sketch.png', 'image/png');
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
      const persistedFilter = readPersistedFilter();
      const hiddenProjects = readHiddenProjects();
      const projects = buildKnownProjects(
        telemetry,
        serverDefaultProject,
        persistedFilter,
        Date.now(),
        hiddenProjects,
        localServerMonitor.getServers({ filterMode: 'all' }),
      );
      let effectiveMode =
        persistedFilter?.mode || (serverDefaultProject ? 'selected' : 'all');
      let effectiveSelected =
        persistedFilter?.mode === 'selected'
          ? normalizeFilterList(persistedFilter.projects, projects).filter(
              (sel) => doesProjectPathExist(sel) && !isProjectHidden(sel, 0, hiddenProjects),
            )
          : !persistedFilter && serverDefaultProject
            ? [normalizeFilterEntry(serverDefaultProject, projects)].filter(Boolean)
            : [];
      if (effectiveMode === 'selected' && effectiveSelected.length === 0 && persistedFilter?.mode === 'selected') {
        effectiveMode = 'all';
      }
      const tagged = projects.map((proj) => ({
        ...proj,
        selected:
          effectiveMode === 'all'
            ? true
            : effectiveSelected.some((sel) =>
                isNameFilterToken(sel)
                  ? proj.name.toLowerCase() === getFilterEntryName(sel).toLowerCase()
                  : sel === proj.path,
              ),
      }));
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({
          filterMode: effectiveMode,
          selectedProjects: effectiveSelected,
          pinnedProject:
            effectiveMode === 'selected' && effectiveSelected.length === 1
              ? effectiveSelected[0]
              : null,
          projects: tagged,
        }),
      );
    } catch {
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({
          filterMode: 'all',
          selectedProjects: [],
          pinnedProject: null,
          projects: [],
        }),
      );
    }
    return;
  }

  if (pathname === '/api/state') {
    try {
      const requestedConv = (searchParams.get('conv') || '').trim() || null;
      const requestedProject = (searchParams.get('project') || '').trim() || null;
      const requestedFilter = (searchParams.get('filter') || '').trim().toLowerCase() || null;
      const rawProjectsParam = (searchParams.get('projects') || '').trim();
      const requestedProjects = rawProjectsParam
        ? rawProjectsParam
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : null;
      const payload = buildStateResponse({
        requestedConv,
        requestedProject,
        requestedProjects,
        requestedFilter,
        serverDefaultProject,
      });
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(payload));
    } catch {
      const fallback = {
        mode: 'standby',
        updatedAt: new Date().toISOString(),
        filterMode: 'all',
        selectedProjects: [],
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
        localServers: [],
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
        logSummary: {
          activeNow: [],
          doneStages: [],
          doneSteps: [],
          inProgressSteps: [],
        },
      };
      sendResponse(res, 200, 'application/json; charset=utf-8', JSON.stringify(fallback));
    }
    return;
  }

  if (pathname === '/api/servers') {
    try {
      const servers = await localServerMonitor.refresh();
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({
          updatedAt: new Date().toISOString(),
          servers,
        }),
      );
    } catch {
      sendResponse(
        res,
        200,
        'application/json; charset=utf-8',
        JSON.stringify({ updatedAt: new Date().toISOString(), servers: [] }),
      );
    }
    return;
  }

  if (pathname === '/api/health') {
    const persistedFilter = readPersistedFilter();
    const filterMode = persistedFilter?.mode || (serverDefaultProject ? 'selected' : 'all');
    const selectedProjects =
      persistedFilter?.mode === 'selected'
        ? persistedFilter.projects
        : !persistedFilter && serverDefaultProject
          ? [serverDefaultProject]
          : [];
    sendResponse(
      res,
      200,
      'application/json; charset=utf-8',
      JSON.stringify({
        status: 'ok',
        filterMode,
        selectedProjects,
        pinnedProject:
          filterMode === 'selected' && selectedProjects.length === 1
            ? selectedProjects[0]
            : null,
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
  localServerMonitor.stop();
  const forceExit = setTimeout(() => process.exit(0), 1000);
  forceExit.unref();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
