import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const REFRESH_INTERVAL_MS = 2500;
const TCP_PROBE_TIMEOUT_MS = 220;
const HTTP_PROBE_TIMEOUT_MS = 280;
const MAX_HTTP_BODY_BYTES = 4096;
const KNOWN_TEST_PORTS = new Set([15173, 18000, 13000, 14173]);

const IGNORED_CMD_PATTERNS = [
  /christmas-stage[\\/]+server\.mjs/i,
  /(?:^|[\s/\\])(?:chrome|chromium|google-chrome|msedge|firefox)(?:\s|$)/i,
  /--remote-debugging-port=/i,
  /language_server/i,
  /vscode-server/i,
  /code-server/i,
  /\btsserver\b/i,
  /\bpyright\b/i,
  /\beslint_d\b/i,
  /\bantigravity\b/i,
  /\bsidecar_sdk\b/i,
  /\bssh-agent\b/i,
  /\bgpg-agent\b/i,
  /\bdbus-daemon\b/i,
  /\bpipewire\b/i,
  /\bpulseaudio\b/i,
];

const DEV_SERVER_CMD_PATTERNS = [
  /\badk\s+(?:web|api_server|run)\b/i,
  /\bgoogle[._]adk\b/i,
  /\bagents[-_]cli\b/i,
  /\bfast_api_app\b/i,
  /\buvicorn\b/i,
  /\bfastapi\b/i,
  /\bgunicorn\b/i,
  /\bhypercorn\b/i,
  /\bflask\b/i,
  /\bmanage\.py\s+runserver\b/i,
  /\bnext(?:-server)?\b/i,
  /\bvite\b/i,
  /\bwebpack(?:-dev-server)?\b/i,
  /\bastro\b/i,
  /\bnuxt\b/i,
  /\bremix\b/i,
  /\bsvelte\b/i,
  /\bstorybook\b/i,
  /\bhttp\.server\b/i,
  /\blive-server\b/i,
  /\bnodemon\b/i,
  /\btsx\b/i,
  /\bexpress\b/i,
  /\bnest\b/i,
  /\bswagger\b/i,
  /\bserve\b/i,
  /\bmkdocs\b/i,
  /\bhugo\b/i,
  /\bstreamlit\b/i,
  /\bgradio\b/i,
  /\bchainlit\b/i,
];

const KIND_ORDER = {
  web: 0,
  adk: 1,
  api: 2,
  qa: 3,
  service: 4,
};

function sanitizeText(value, maxLen = 140) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/\u2014/g, '-')
    .replace(/[\r\n\t\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!maxLen || cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 3)).trimEnd()}...`;
}

function defaultCanonicalProjectRoot(rawPath) {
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
      if (stat.isDirectory()) return cursor;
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
          if (wtIdx > 0) return path.resolve(normalized.slice(0, wtIdx));
          if (path.basename(gitDirAbs) === '.git') return path.dirname(gitDirAbs);
        }
        return cursor;
      }
    } catch {
      // Keep walking upward
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }

  return resolved;
}

function decodeHexIpv4(hexIp) {
  if (typeof hexIp !== 'string' || hexIp.length !== 8) return '127.0.0.1';
  const bytes = [];
  for (let i = 6; i >= 0; i -= 2) {
    bytes.push(Number.parseInt(hexIp.slice(i, i + 2), 16));
  }
  if (bytes.some((b) => Number.isNaN(b))) return '127.0.0.1';
  return bytes.join('.');
}

function decodeHexIpv6(hexIp) {
  if (typeof hexIp !== 'string' || hexIp.length !== 32) return '::1';
  const upper = hexIp.toUpperCase();
  if (upper === '00000000000000000000000000000000') return '::';
  if (upper === '00000000000000000000000001000000') return '::1';
  if (upper.startsWith('0000000000000000FFFF0000')) {
    return decodeHexIpv4(upper.slice(24));
  }
  return '::1';
}

export function parseProcNetTcp(content, isIpv6 = false) {
  if (typeof content !== 'string' || !content.trim()) return [];
  const results = [];
  const lines = content.split(/\r?\n/);
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 10) continue;
    const localAddr = parts[1];
    const state = parts[3];
    const inode = parts[9];
    // 0A === TCP_LISTEN
    if (state !== '0A' || !inode || inode === '0') continue;
    const colonIdx = localAddr.lastIndexOf(':');
    if (colonIdx <= 0) continue;
    const hexIp = localAddr.slice(0, colonIdx);
    const hexPort = localAddr.slice(colonIdx + 1);
    const port = Number.parseInt(hexPort, 16);
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    const host = isIpv6 ? decodeHexIpv6(hexIp) : decodeHexIpv4(hexIp);
    results.push({
      port,
      host,
      family: isIpv6 && (host === '::' || host === '::1') ? 6 : 4,
      inode,
    });
  }
  return results;
}

export function isIgnoredProcess(cmdline) {
  if (typeof cmdline !== 'string' || !cmdline.trim()) return false;
  return IGNORED_CMD_PATTERNS.some((re) => re.test(cmdline));
}

export function isLikelyDevServer(cmdline) {
  if (typeof cmdline !== 'string' || !cmdline.trim()) return false;
  return DEV_SERVER_CMD_PATTERNS.some((re) => re.test(cmdline));
}

function isPathInside(candidate, root) {
  if (!candidate || !root) return false;
  const normCand = path.resolve(candidate);
  const normRoot = path.resolve(root);
  return normCand === normRoot || normCand.startsWith(normRoot + path.sep);
}

function isTrashPath(p) {
  if (typeof p !== 'string' || !p) return false;
  const norm = p.replace(/\\/g, '/');
  return /(?:^|\/)(?:\.local\/share\/Trash|\.Trash|Trash\/files)(?:\/|$)/i.test(norm);
}

function findEnclosingProjectDir(startDir, resolveCanonical = defaultCanonicalProjectRoot) {
  if (typeof startDir !== 'string' || !startDir.trim() || !path.isAbsolute(startDir)) return '';
  if (isTrashPath(startDir)) return '';
  const homeDir = path.resolve(os.homedir());
  const tmpDir = path.resolve(os.tmpdir());
  let cursor = path.resolve(startDir);

  for (let depth = 0; depth < 6; depth += 1) {
    if (cursor === '/' || cursor === homeDir || cursor === tmpDir || isTrashPath(cursor)) break;
    const markers = [
      '.git',
      'package.json',
      'pyproject.toml',
      'requirements.txt',
      'go.mod',
      'Cargo.toml',
      '.vibe-preview.json',
      '.vibe-stage.json',
    ];
    for (const marker of markers) {
      try {
        if (fs.existsSync(path.join(cursor, marker))) {
          const canonical = resolveCanonical(cursor);
          if (canonical && canonical !== '/' && canonical !== homeDir && canonical !== tmpDir) {
            return canonical;
          }
        }
      } catch {
        // Ignore unreadable markers
      }
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return '';
}

export function matchProcessToProject(
  procInfo,
  knownProjectRoots = [],
  { resolveCanonical = defaultCanonicalProjectRoot, allowInferredProject = true } = {},
) {
  const cwd = typeof procInfo?.cwd === 'string' ? procInfo.cwd.trim() : '';
  const cmdline = typeof procInfo?.cmdline === 'string' ? procInfo.cmdline.trim() : '';
  const envMap = procInfo?.env && typeof procInfo.env === 'object' ? procInfo.env : {};

  // Sort known roots longest-first so nested repos match the most specific root
  const normalizedRoots = knownProjectRoots
    .filter((r) => typeof r === 'string' && path.isAbsolute(r))
    .map((r) => resolveCanonical(r))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  const pathCandidates = [];
  if (cwd && path.isAbsolute(cwd)) pathCandidates.push(cwd);
  for (const key of ['VIBE_PROJECT_DIR', 'INIT_CWD', 'PWD']) {
    const val = envMap[key];
    if (typeof val === 'string' && val.trim() && path.isAbsolute(val.trim())) {
      pathCandidates.push(val.trim());
    }
  }

  // 1. Direct path / canonical git worktree match against known projects
  for (const cand of pathCandidates) {
    const canonicalCand = resolveCanonical(cand);
    for (const root of normalizedRoots) {
      if (isPathInside(cand, root) || isPathInside(canonicalCand, root)) {
        return { projectRoot: root, projectName: path.basename(root) || root, inferred: false };
      }
    }
  }

  // 2. Command-line path match against known projects
  if (cmdline) {
    for (const root of normalizedRoots) {
      if (cmdline.includes(root + path.sep) || cmdline.includes(`${root} `) || cmdline.endsWith(root)) {
        return { projectRoot: root, projectName: path.basename(root) || root, inferred: false };
      }
    }
  }

  // 3. Auto-discover real project dev/ADK servers even before hooks fire in "All Projects" mode
  if (allowInferredProject && isLikelyDevServer(cmdline)) {
    for (const cand of pathCandidates) {
      const enclosing = findEnclosingProjectDir(cand, resolveCanonical);
      if (enclosing) {
        return {
          projectRoot: enclosing,
          projectName: path.basename(enclosing) || enclosing,
          inferred: true,
        };
      }
    }
  }

  return null;
}

export function classifyLocalServer({
  port,
  cmdline = '',
  cwd = '',
  health = null,
  adkApps = null,
  previewRole = '',
  frontendMode = '',
  adkMode = '',
}) {
  const lowerCmd = String(cmdline || '').toLowerCase();
  const lowerCwd = String(cwd || '').toLowerCase();
  const isTest =
    KNOWN_TEST_PORTS.has(Number(port)) ||
    /\brun_local_tests\b|\bplaywright\b|\bpytest\b|\bvitest\b|\bjest\b/i.test(lowerCmd);

  const hasAdkApps = Array.isArray(adkApps) && adkApps.length > 0;
  const isSharedStateBackend =
    previewRole === 'backend' ||
    (health && typeof health === 'object' && health.adk_reachable !== undefined) ||
    /\bserver:app\b/.test(lowerCmd);
  const hasExplicitAdkHealth =
    health &&
    typeof health === 'object' &&
    String(health.framework || health.engine || health.service || '').toLowerCase().includes('adk');
  const hasLegacyAdkHealth =
    !isSharedStateBackend &&
    health &&
    typeof health === 'object' &&
    Boolean(health.live_ready !== undefined || health.liveReady !== undefined) &&
    /\buvicorn\b|\bfastapi\b|\bpython\b|\bapp\.fast_api_app\b/.test(lowerCmd);

  // 1. ADK Agent Server
  if (
    previewRole === 'adk' ||
    /\badk\s+web\b/.test(lowerCmd) ||
    /\badk\s+api_server\b/.test(lowerCmd) ||
    /\bgoogle[._]adk\b/.test(lowerCmd) ||
    /\bagents[-_]cli\b/.test(lowerCmd) ||
    /\bfast_api_app\b/.test(lowerCmd) ||
    hasAdkApps ||
    hasExplicitAdkHealth ||
    hasLegacyAdkHealth
  ) {
    let label = 'ADK Server';
    let framework = 'Google ADK';
    if (/\badk\s+web\b/.test(lowerCmd) || adkMode === 'adk_web') {
      label = 'ADK Web';
      framework = 'ADK 2.x Dev UI';
    } else if (/\badk\s+api_server\b/.test(lowerCmd)) {
      label = 'ADK API';
      framework = 'ADK API Server';
    } else if (/\bfast_api_app\b|\buvicorn\b|\bfastapi\b/.test(lowerCmd) || adkMode === 'adk_fastapi') {
      label = 'ADK Server';
      framework = 'ADK + FastAPI';
    }
    if (isTest) {
      return { kind: 'qa', shortKind: 'QA', label: `${label} (QA)`, framework, isTest: true };
    }
    return { kind: 'adk', shortKind: 'ADK', label, framework, isTest: false };
  }

  // 2. Ephemeral E2E / QA Server
  if (isTest) {
    const label = /\bvite\b|\bnext\b/.test(lowerCmd)
      ? 'E2E Web Server'
      : /\buvicorn\b|\bfastapi\b/.test(lowerCmd)
        ? 'E2E API Server'
        : 'Test Server';
    return { kind: 'qa', shortKind: 'QA', label, framework: 'E2E Test', isTest: true };
  }

  // 3. Frontend / Web Servers
  const isFrontendPreview = previewRole === 'frontend' || !previewRole;
  if (
    /\bnext(?:-server)?\b/.test(lowerCmd) ||
    (isFrontendPreview && (frontendMode === 'next_dev' || frontendMode === 'next_start'))
  ) {
    const isProd = /\bnext\s+start\b/.test(lowerCmd) || (isFrontendPreview && frontendMode === 'next_start');
    return {
      kind: 'web',
      shortKind: 'WEB',
      label: isProd ? 'Next.js Server' : 'Next.js Dev',
      framework: 'Next.js',
      isTest: false,
    };
  }

  if (
    /\bvite\b/.test(lowerCmd) ||
    (isFrontendPreview && (frontendMode === 'static_preview' || frontendMode === 'dev_hmr'))
  ) {
    const isPreview = /\bvite\s+preview\b/.test(lowerCmd) || (isFrontendPreview && frontendMode === 'static_preview');
    return {
      kind: 'web',
      shortKind: 'WEB',
      label: isPreview ? 'Vite Preview' : 'Vite Dev',
      framework: 'Vite',
      isTest: false,
    };
  }

  if (/\bwebpack\b|\bastro\b|\bnuxt\b|\bremix\b|\bsvelte\b|\bparcel\b|\bstorybook\b|\bhugo\b|\bmkdocs\b/.test(lowerCmd)) {
    const match = lowerCmd.match(/\b(webpack|astro|nuxt|remix|svelte|parcel|storybook|hugo|mkdocs)\b/);
    const fw = match ? match[1][0].toUpperCase() + match[1].slice(1) : 'Web';
    return { kind: 'web', shortKind: 'WEB', label: `${fw} Dev`, framework: fw, isTest: false };
  }

  if (/\bhttp\.server\b|\blive-server\b|\bserve\b/.test(lowerCmd) || previewRole === 'frontend') {
    return {
      kind: 'web',
      shortKind: 'WEB',
      label: /\bhttp\.server\b/.test(lowerCmd) ? 'Python HTTP' : 'Web Server',
      framework: /\bhttp\.server\b/.test(lowerCmd) ? 'http.server' : 'HTTP',
      isTest: false,
    };
  }

  // 4. API / Backend Servers
  if (/\buvicorn\b|\bfastapi\b|\bhypercorn\b/.test(lowerCmd)) {
    return { kind: 'api', shortKind: 'API', label: 'FastAPI Server', framework: 'FastAPI / Uvicorn', isTest: false };
  }
  if (/\bgunicorn\b|\bflask\b/.test(lowerCmd)) {
    return { kind: 'api', shortKind: 'API', label: 'Flask API', framework: 'Flask', isTest: false };
  }
  if (/\bmanage\.py\s+runserver\b|\bdjango\b/.test(lowerCmd)) {
    return { kind: 'api', shortKind: 'API', label: 'Django Server', framework: 'Django', isTest: false };
  }
  if (/\bstreamlit\b|\bgradio\b|\bchainlit\b/.test(lowerCmd)) {
    const m = lowerCmd.match(/\b(streamlit|gradio|chainlit)\b/);
    const fw = m ? m[1][0].toUpperCase() + m[1].slice(1) : 'Python App';
    return { kind: 'web', shortKind: 'WEB', label: `${fw} App`, framework: fw, isTest: false };
  }
  if (
    previewRole === 'backend' ||
    /\bexpress\b|\bnest\b/.test(lowerCmd) ||
    /(?:^|[\\/])(?:backend|server|api)(?:$|[\\/])/.test(lowerCwd)
  ) {
    return { kind: 'api', shortKind: 'API', label: 'API Server', framework: 'Backend API', isTest: false };
  }

  if (/(?:^|[\\/])(?:frontend|web|client|ui|app)(?:$|[\\/])/.test(lowerCwd)) {
    return { kind: 'web', shortKind: 'WEB', label: 'Web Server', framework: 'Local Web', isTest: false };
  }

  return { kind: 'service', shortKind: 'SRV', label: 'Local Server', framework: 'TCP Service', isTest: false };
}

function readProcEnviron(pid) {
  const env = {};
  try {
    const raw = fs.readFileSync(`/proc/${pid}/environ`);
    const parts = raw.toString('utf8').split('\0');
    for (const part of parts) {
      if (!part) continue;
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const k = part.slice(0, eq);
      if (k === 'PWD' || k === 'VIBE_PROJECT_DIR' || k === 'INIT_CWD') {
        env[k] = part.slice(eq + 1);
      }
    }
  } catch {
    // Unreadable environ is normal for other users' processes
  }
  return env;
}

function scanLinuxListeningProcesses(excludePort) {
  const listeners = [];
  for (const [filePath, isIpv6] of [
    ['/proc/net/tcp', false],
    ['/proc/net/tcp6', true],
  ]) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      listeners.push(...parseProcNetTcp(raw, isIpv6));
    } catch {
      // Non-fatal
    }
  }

  if (listeners.length === 0) return [];

  const inodeMap = new Map();
  for (const item of listeners) {
    if (excludePort && item.port === excludePort) continue;
    const key = `socket:[${item.inode}]`;
    const list = inodeMap.get(key) || [];
    list.push(item);
    inodeMap.set(key, list);
  }

  if (inodeMap.size === 0) return [];

  let procEntries;
  try {
    procEntries = fs.readdirSync('/proc', { withFileTypes: true });
  } catch {
    return [];
  }

  const found = [];
  const ownPid = process.pid;

  for (const dirent of procEntries) {
    if (!dirent.isDirectory() || !/^\d+$/.test(dirent.name)) continue;
    const pid = Number.parseInt(dirent.name, 10);
    if (!pid || pid === ownPid) continue;

    const fdDir = `/proc/${pid}/fd`;
    let fds;
    try {
      fds = fs.readdirSync(fdDir);
    } catch {
      continue;
    }

    const matchedSockets = [];
    for (const fd of fds) {
      try {
        const target = fs.readlinkSync(`${fdDir}/${fd}`);
        const sockets = inodeMap.get(target);
        if (sockets) {
          matchedSockets.push(...sockets);
        }
      } catch {
        // Ignore vanished fd
      }
    }

    if (matchedSockets.length === 0) continue;

    let cwd = '';
    try {
      cwd = fs.readlinkSync(`/proc/${pid}/cwd`);
    } catch {
      cwd = '';
    }

    let cmdline = '';
    try {
      cmdline = fs
        .readFileSync(`/proc/${pid}/cmdline`)
        .toString('utf8')
        .replace(/\0+/g, ' ')
        .trim();
    } catch {
      cmdline = '';
    }

    if (isIgnoredProcess(cmdline)) continue;

    const env = readProcEnviron(pid);

    for (const sock of matchedSockets) {
      found.push({
        pid,
        port: sock.port,
        host: sock.host,
        family: sock.family,
        cwd,
        cmdline,
        env,
        source: 'proc',
      });
    }
  }

  return found;
}

function execFileAsync(bin, args, timeoutMs = 2500) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, maxBuffer: 512 * 1024 }, (err, stdout) => {
      if (err) {
        resolve('');
        return;
      }
      resolve(typeof stdout === 'string' ? stdout : '');
    });
  });
}

async function scanLsofListeningProcesses(excludePort) {
  const raw = await execFileAsync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-F', 'pn']);
  if (!raw) return [];

  const byPid = new Map();
  let curPid = 0;
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('p')) {
      curPid = Number.parseInt(line.slice(1), 10) || 0;
    } else if (line.startsWith('n') && curPid && curPid !== process.pid) {
      const addr = line.slice(1).trim();
      const match = addr.match(/:(\d+)$/);
      if (!match) continue;
      const port = Number.parseInt(match[1], 10);
      if (!port || (excludePort && port === excludePort)) continue;
      const host = addr.startsWith('[::1]')
        ? '::1'
        : addr.startsWith('[::]') || addr.startsWith('*:')
          ? '0.0.0.0'
          : '127.0.0.1';
      const list = byPid.get(curPid) || [];
      if (!list.some((s) => s.port === port)) {
        list.push({ port, host, family: host === '::1' ? 6 : 4 });
        byPid.set(curPid, list);
      }
    }
  }

  if (byPid.size === 0) return [];
  const pidList = Array.from(byPid.keys()).join(',');

  const [cwdOut, psOut] = await Promise.all([
    execFileAsync('lsof', ['-a', '-p', pidList, '-d', 'cwd', '-F', 'pn']),
    execFileAsync('ps', ['-p', pidList, '-o', 'pid=,command=']),
  ]);

  const cwdByPid = new Map();
  let cPid = 0;
  for (const line of cwdOut.split(/\r?\n/)) {
    if (line.startsWith('p')) cPid = Number.parseInt(line.slice(1), 10) || 0;
    else if (line.startsWith('n') && cPid) cwdByPid.set(cPid, line.slice(1).trim());
  }

  const cmdByPid = new Map();
  for (const line of psOut.split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+)\s+(.+)$/);
    if (m) cmdByPid.set(Number.parseInt(m[1], 10), m[2].trim());
  }

  const found = [];
  for (const [pid, sockets] of byPid.entries()) {
    const cmdline = cmdByPid.get(pid) || '';
    if (isIgnoredProcess(cmdline)) continue;
    const cwd = cwdByPid.get(pid) || '';
    for (const sock of sockets) {
      found.push({
        pid,
        port: sock.port,
        host: sock.host,
        family: sock.family,
        cwd,
        cmdline,
        env: {},
        source: 'lsof',
      });
    }
  }
  return found;
}

function probeTcpPort(port, host = '127.0.0.1', timeoutMs = TCP_PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let settled = false;
    const sock = net.createConnection({ port, host });
    const done = (ok) => {
      if (settled) return;
      settled = true;
      try {
        sock.destroy();
      } catch {
        // Ignore
      }
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false));
    sock.once('error', () => done(false));
  });
}

function httpGetJson(port, urlPath, host = '127.0.0.1', timeoutMs = HTTP_PROBE_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const req = http.request(
      {
        host,
        port,
        path: urlPath,
        method: 'GET',
        timeout: timeoutMs,
        headers: { Accept: 'application/json' },
      },
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          done(null);
          return;
        }
        let bytes = 0;
        const chunks = [];
        res.on('data', (chunk) => {
          bytes += chunk.length;
          if (bytes <= MAX_HTTP_BODY_BYTES) {
            chunks.push(chunk);
          } else {
            res.destroy();
            done(null);
          }
        });
        res.on('end', () => {
          try {
            const text = Buffer.concat(chunks).toString('utf8').trim();
            const parsed = text ? JSON.parse(text) : null;
            done({ statusCode: res.statusCode, data: parsed });
          } catch {
            done(null);
          }
        });
        res.on('error', () => done(null));
      },
    );

    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
    req.on('error', () => done(null));
    req.end();
  });
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function parseTimestampMs(value, fallbackMs = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function readPreviewFilesForProject(projectRoot) {
  if (!projectRoot || !path.isAbsolute(projectRoot)) return null;
  const resolved = path.resolve(projectRoot);
  const digest = crypto.createHash('sha256').update(resolved).digest('hex').slice(0, 12);
  const candidates = [
    path.join(resolved, '.vibe-preview.json'),
    path.join('/tmp', `vibe_live_preview_${digest}.json`),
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
      // Missing or malformed preview file is non-fatal
    }
  }
  return null;
}

function readStagePreviewHints(projectRoot) {
  if (!projectRoot || !path.isAbsolute(projectRoot)) return [];
  const hints = [];
  for (const rel of ['.vibe-stage.json', path.join('docs', '.vibe-stage.json')]) {
    try {
      const filePath = path.join(projectRoot, rel);
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const comp = parsed?.competition;
      if (!comp || typeof comp !== 'object') continue;
      if (comp.previewStatus && comp.previewStatus !== 'running') continue;

      for (const [key, role] of [
        ['previewUrl', 'frontend'],
        ['backendUrl', 'backend'],
        ['adkUrl', 'adk'],
      ]) {
        const rawUrl = typeof comp[key] === 'string' ? comp[key].trim() : '';
        if (!rawUrl) continue;
        try {
          const parsedUrl = new URL(rawUrl);
          const p = Number.parseInt(parsedUrl.port, 10);
          if (Number.isInteger(p) && p > 0 && p <= 65535) {
            hints.push({
              port: p,
              role,
              projectRoot,
              projectName: path.basename(projectRoot) || projectRoot,
              architecture: typeof comp.architecture === 'string' ? comp.architecture : '',
              modelId: typeof comp.modelId === 'string' ? comp.modelId : '',
              mtimeMs: stat.mtimeMs,
            });
          }
        } catch {
          // Ignore invalid URL
        }
      }
      break;
    } catch {
      // Optional file
    }
  }
  return hints;
}

function normalizeHealthSummary(rawHealth, adkApps) {
  if ((!rawHealth || typeof rawHealth !== 'object') && (!Array.isArray(adkApps) || adkApps.length === 0)) {
    return null;
  }
  const h = rawHealth && typeof rawHealth === 'object' ? rawHealth : {};
  const liveReady =
    typeof h.live_ready === 'boolean'
      ? h.live_ready
      : typeof h.liveReady === 'boolean'
        ? h.liveReady
        : null;
  const adkReachable =
    typeof h.adk_reachable === 'boolean'
      ? h.adk_reachable
      : typeof h.adkReachable === 'boolean'
        ? h.adkReachable
        : null;
  const agentStatus = sanitizeText(String(h.agent_status || h.agentStatus || ''), 32);
  const modelId = sanitizeText(String(h.model_id || h.modelId || h.model || ''), 48);
  const provider = sanitizeText(String(h.provider || ''), 32);
  const mode = sanitizeText(String(h.mode || h.app_mode || ''), 24);
  const rawStatus = sanitizeText(String(h.status || ''), 24);
  return {
    ok: true,
    status: rawStatus || 'ok',
    liveReady,
    adkReachable,
    agentStatus,
    modelId,
    provider,
    mode,
    adkApps: Array.isArray(adkApps) ? adkApps.slice(0, 6).map((a) => sanitizeText(String(a), 40)).filter(Boolean) : [],
  };
}

export async function discoverLocalServers({
  knownProjectRoots = [],
  excludePort = 0,
  resolveCanonical = defaultCanonicalProjectRoot,
  allowInferredProject = true,
  probeHealth = true,
} = {}) {
  const detectedAt = new Date().toISOString();
  const hasLinuxProc = fs.existsSync('/proc/net/tcp');

  const rawProcs = hasLinuxProc
    ? scanLinuxListeningProcesses(excludePort)
    : await scanLsofListeningProcesses(excludePort);

  // Deduplicate processes by port (prefer IPv4/dual-stack and richer cmdline)
  const byPort = new Map();

  for (const proc of rawProcs) {
    const match = matchProcessToProject(proc, knownProjectRoots, {
      resolveCanonical,
      allowInferredProject,
    });
    if (!match) continue;

    const existing = byPort.get(proc.port);
    if (!existing) {
      byPort.set(proc.port, {
        ...proc,
        projectRoot: match.projectRoot,
        projectName: match.projectName,
        inferredProject: match.inferred,
        isPreview: false,
        previewRole: '',
        frontendMode: '',
        adkMode: '',
        previewHealth: null,
      });
    } else {
      // Prefer non-inferred project match, IPv4 bind (easier URL), and longer/clearer command line
      const betterProject = existing.inferredProject && !match.inferred;
      const betterHost = existing.host === '::1' && proc.host !== '::1';
      const betterCmd = (proc.cmdline || '').length > (existing.cmdline || '').length;
      if (betterProject || betterHost || (!existing.cmdline && betterCmd)) {
        byPort.set(proc.port, {
          ...existing,
          ...proc,
          projectRoot: betterProject ? match.projectRoot : existing.projectRoot,
          projectName: betterProject ? match.projectName : existing.projectName,
          inferredProject: betterProject ? match.inferred : existing.inferredProject,
        });
      }
    }
  }

  // Merge .vibe-preview.json & .vibe-stage.json metadata for known projects
  const previewProbeJobsByPort = new Map();
  const upsertPreviewProbeJob = (candidate) => {
    const prev = previewProbeJobsByPort.get(candidate.port);
    if (!prev) {
      previewProbeJobsByPort.set(candidate.port, candidate);
      return;
    }
    if (candidate.priority !== prev.priority) {
      if (candidate.priority > prev.priority) {
        previewProbeJobsByPort.set(candidate.port, candidate);
      }
      return;
    }
    if (candidate.timestampMs > prev.timestampMs) {
      previewProbeJobsByPort.set(candidate.port, candidate);
    }
  };

  for (const rawRoot of knownProjectRoots) {
    if (typeof rawRoot !== 'string' || !path.isAbsolute(rawRoot)) continue;
    const projectRoot = resolveCanonical(rawRoot);
    if (!projectRoot) continue;
    const projectName = path.basename(projectRoot) || projectRoot;

    const previewFile = readPreviewFilesForProject(projectRoot);
    const previewData = previewFile?.data || null;
    const previewActive =
      previewData &&
      (typeof previewData.status !== 'string' || previewData.status.trim().toLowerCase() === 'running');
    if (previewActive) {
      const previewTimestampMs = parseTimestampMs(previewData.started_at, previewFile?.mtimeMs || 0);
      for (const [portKey, pidKey, role] of [
        ['frontend_port', 'frontend_pid', 'frontend'],
        ['backend_port', 'backend_pid', 'backend'],
        ['adk_port', 'adk_pid', 'adk'],
      ]) {
        const p = Number(previewData[portKey]);
        if (!Number.isInteger(p) || p <= 0 || p > 65535 || p === excludePort) continue;
        const rawPid = Number(previewData[pidKey]);
        const previewPid = Number.isInteger(rawPid) && rawPid > 0 ? rawPid : null;
        const pidAlive = previewPid ? isPidAlive(previewPid) : null;

        const existing = byPort.get(p);
        if (existing) {
          // Never let a stale .vibe-preview.json from another project steal ownership
          // from a live /proc or lsof process on the same port.
          const sameProject = existing.projectRoot === projectRoot;
          const exactPidMatch = Boolean(previewPid && existing.pid && previewPid === existing.pid);
          if (!sameProject && !(existing.inferredProject && exactPidMatch)) {
            continue;
          }
          existing.isPreview = true;
          existing.previewRole = role;
          existing.frontendMode =
            role === 'frontend' && typeof previewData.frontend_mode === 'string' ? previewData.frontend_mode : '';
          existing.adkMode =
            role === 'adk' && typeof previewData.adk_mode === 'string' ? previewData.adk_mode : '';
          if (previewData.health && typeof previewData.health === 'object') {
            existing.previewHealth = previewData.health;
          }
          if (existing.inferredProject && exactPidMatch) {
            existing.projectRoot = projectRoot;
            existing.projectName = projectName;
            existing.inferredProject = false;
          }
        } else {
          // Skip stale preview files whose recorded PID is no longer alive
          if (previewPid && !pidAlive) continue;
          upsertPreviewProbeJob({
            port: p,
            pid: previewPid,
            role,
            frontendMode:
              role === 'frontend' && typeof previewData.frontend_mode === 'string' ? previewData.frontend_mode : '',
            adkMode:
              role === 'adk' && typeof previewData.adk_mode === 'string' ? previewData.adk_mode : '',
            healthPath: typeof previewData.health_path === 'string' ? previewData.health_path : '/api/health',
            previewHealth: previewData.health && typeof previewData.health === 'object' ? previewData.health : null,
            projectRoot,
            projectName,
            source: 'live_preview',
            priority: previewPid ? 3 : 2,
            timestampMs: previewTimestampMs,
          });
        }
      }
    }

    const stageHints = readStagePreviewHints(projectRoot);
    for (const hint of stageHints) {
      if (hint.port === excludePort) continue;
      const existing = byPort.get(hint.port);
      if (existing) {
        if (existing.projectRoot === hint.projectRoot) {
          existing.isPreview = true;
          if (!existing.previewRole) existing.previewRole = hint.role;
        }
      } else {
        upsertPreviewProbeJob({
          port: hint.port,
          pid: null,
          role: hint.role,
          frontendMode: hint.architecture === 'nextjs_genai' ? 'next_dev' : '',
          healthPath: '/api/health',
          previewHealth: hint.modelId ? { model_id: hint.modelId } : null,
          projectRoot: hint.projectRoot,
          projectName: hint.projectName,
          source: 'stage_hint',
          priority: 1,
          timestampMs: hint.mtimeMs || 0,
        });
      }
    }
  }

  const previewProbeJobs = Array.from(previewProbeJobsByPort.values());

  // Verify preview/stage-hint ports are genuinely listening (never show stale stopped servers)
  if (previewProbeJobs.length > 0) {
    await Promise.all(
      previewProbeJobs.map(async (job) => {
        const ipv4Up = await probeTcpPort(job.port, '127.0.0.1');
        const ipv6Up = ipv4Up ? false : await probeTcpPort(job.port, '::1');
        if (!ipv4Up && !ipv6Up) return;
        byPort.set(job.port, {
          pid: job.pid,
          port: job.port,
          host: ipv4Up ? '127.0.0.1' : '::1',
          family: ipv4Up ? 4 : 6,
          cwd: job.projectRoot,
          cmdline:
            job.role === 'adk'
              ? job.adkMode === 'adk_fastapi'
                ? 'uvicorn app.fast_api_app:app'
                : 'adk web'
              : job.role === 'backend'
                ? 'uvicorn server:app'
                : job.frontendMode === 'static_preview'
                  ? 'vite preview'
                  : job.frontendMode === 'next_start'
                    ? 'next start'
                    : job.frontendMode === 'next_dev'
                      ? 'next dev'
                      : 'frontend preview server',
          env: {},
          source: job.source,
          projectRoot: job.projectRoot,
          projectName: job.projectName,
          inferredProject: false,
          isPreview: true,
          previewRole: job.role,
          frontendMode: job.frontendMode,
          adkMode: job.adkMode || '',
          previewHealth: job.previewHealth,
        });
      }),
    );
  }

  // Probe HTTP /api/health (and /list-apps for Python/ADK candidates) concurrently
  const entries = Array.from(byPort.values());
  const enriched = await Promise.all(
    entries.map(async (entry) => {
      const probeHost = entry.host === '::1' ? '::1' : '127.0.0.1';
      let healthJson = null;
      let adkApps = null;

      if (probeHealth) {
        const healthRes = await httpGetJson(entry.port, '/api/health', probeHost);
        if (healthRes && healthRes.data && typeof healthRes.data === 'object' && !Array.isArray(healthRes.data)) {
          healthJson = healthRes.data;
        }

        const looksPythonOrApi =
          entry.previewRole === 'adk' ||
          entry.previewRole === 'backend' ||
          /\bpython|\buvicorn|\bfastapi|\badk\b|\bagents[-_]cli\b|\bhypercorn|\bgunicorn/i.test(entry.cmdline || '');
        if (looksPythonOrApi) {
          const appsRes = await httpGetJson(entry.port, '/list-apps', probeHost, 200);
          if (appsRes && Array.isArray(appsRes.data)) {
            adkApps = appsRes.data;
          }
        }
      }

      const effectiveHealth = healthJson || entry.previewHealth || null;
      const classification = classifyLocalServer({
        port: entry.port,
        cmdline: entry.cmdline,
        cwd: entry.cwd,
        health: effectiveHealth,
        adkApps,
        previewRole: entry.previewRole,
        frontendMode: entry.frontendMode,
        adkMode: entry.adkMode,
      });

      const healthSummary = normalizeHealthSummary(effectiveHealth, adkApps);
      const urlHost = entry.host === '::1' ? 'localhost' : '127.0.0.1';
      const status = healthSummary ? 'healthy' : 'listening';

      return {
        id: `srv-${entry.port}`,
        port: entry.port,
        url: `http://${urlHost}:${entry.port}`,
        host: entry.host || '127.0.0.1',
        pid: entry.pid || null,
        kind: classification.kind,
        shortKind: classification.shortKind,
        label: classification.label,
        framework: classification.framework,
        status,
        projectRoot: entry.projectRoot,
        projectName: entry.projectName,
        command: sanitizeText(entry.cmdline || '', 120),
        source: entry.source || 'proc',
        isPreview: Boolean(entry.isPreview),
        isTest: Boolean(classification.isTest),
        health: healthSummary,
        detectedAt,
      };
    }),
  );

  enriched.sort((a, b) => {
    const orderA = KIND_ORDER[a.kind] ?? 9;
    const orderB = KIND_ORDER[b.kind] ?? 9;
    if (orderA !== orderB) return orderA - orderB;
    return a.port - b.port;
  });

  return enriched;
}

export function createLocalServerMonitor({
  excludePort = 0,
  getKnownProjectRoots = () => [],
  resolveCanonical = defaultCanonicalProjectRoot,
  intervalMs = REFRESH_INTERVAL_MS,
} = {}) {
  let cachedServers = [];
  let lastScanMs = 0;
  let scanInFlight = false;
  let timer = null;

  async function refresh() {
    if (scanInFlight) return cachedServers;
    scanInFlight = true;
    try {
      const roots = typeof getKnownProjectRoots === 'function' ? getKnownProjectRoots() : [];
      const discovered = await discoverLocalServers({
        knownProjectRoots: Array.isArray(roots) ? roots : [],
        excludePort,
        resolveCanonical,
        allowInferredProject: true,
        probeHealth: true,
      });
      cachedServers = discovered;
      lastScanMs = Date.now();
    } catch {
      // Keep previous cache on transient scan failure
    } finally {
      scanInFlight = false;
    }
    return cachedServers;
  }

  function start() {
    if (timer) return;
    refresh();
    timer = setInterval(refresh, Math.max(1000, intervalMs));
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function getServers({ filterMode = 'all', selectedProjects = [], matchesFilter = null } = {}) {
    if (lastScanMs === 0 && !scanInFlight) {
      refresh();
    }
    if (filterMode !== 'selected') {
      return cachedServers;
    }
    if (!Array.isArray(selectedProjects) || selectedProjects.length === 0) {
      return [];
    }
    return cachedServers.filter((srv) => {
      if (!srv.projectRoot) return false;
      if (typeof matchesFilter === 'function') {
        return matchesFilter(srv.projectRoot, filterMode, selectedProjects);
      }
      return selectedProjects.includes(srv.projectRoot);
    });
  }

  return {
    start,
    stop,
    refresh,
    getServers,
  };
}
