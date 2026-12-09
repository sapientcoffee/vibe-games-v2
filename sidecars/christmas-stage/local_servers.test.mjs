import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  classifyLocalServer,
  discoverLocalServers,
  isIgnoredProcess,
  matchProcessToProject,
  parseProcNetTcp,
} from './local_servers.mjs';

test('parseProcNetTcp parses IPv4 and IPv6 TCP_LISTEN entries only', () => {
  const sampleV4 = [
    '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
    '   0: 0100007F:1F40 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 12345 1 0',
    '   1: 00000000:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 67890 1 0',
    '   2: 0100007F:9999 0100007F:1F40 01 00000000:00000000 00:00000000 00000000  1000        0 11111 1 0',
    '   3: 0100007F:0BB8 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 0 1 0',
  ].join('\n');

  const parsedV4 = parseProcNetTcp(sampleV4, false);
  assert.equal(parsedV4.length, 2);
  assert.deepEqual(parsedV4[0], { port: 8000, host: '127.0.0.1', family: 4, inode: '12345' });
  assert.deepEqual(parsedV4[1], { port: 5173, host: '0.0.0.0', family: 4, inode: '67890' });

  const sampleV6 = [
    '  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
    '   0: 00000000000000000000000001000000:0BB8 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 55555 1 0',
  ].join('\n');

  const parsedV6 = parseProcNetTcp(sampleV6, true);
  assert.equal(parsedV6.length, 1);
  assert.deepEqual(parsedV6[0], { port: 3000, host: '::1', family: 6, inode: '55555' });
});

test('classifyLocalServer distinguishes ADK, web, API, and QA servers', () => {
  assert.equal(
    classifyLocalServer({ port: 8000, cmdline: 'python -m google.adk.cli adk web --port 8000' }).kind,
    'adk',
  );
  assert.equal(
    classifyLocalServer({ port: 8000, cmdline: 'adk api_server --port 8000' }).label,
    'ADK API',
  );
  assert.equal(
    classifyLocalServer({ port: 8000, cmdline: 'uvicorn app.fast_api_app:app --port 8000' }).kind,
    'adk',
  );
  assert.equal(
    classifyLocalServer({ port: 8000, cmdline: 'python server.py', adkApps: ['my_agent'] }).kind,
    'adk',
  );
  assert.equal(
    classifyLocalServer({ port: 3000, cmdline: 'node /app/node_modules/.bin/next dev -p 3000' }).label,
    'Next.js Dev',
  );
  assert.equal(
    classifyLocalServer({ port: 5173, cmdline: '/app/node_modules/.bin/vite preview --port 5173' }).label,
    'Vite Preview',
  );
  assert.equal(
    classifyLocalServer({ port: 8001, cmdline: 'uvicorn main:app --port 8001' }).kind,
    'api',
  );
  assert.equal(
    classifyLocalServer({
      port: 8000,
      cmdline: 'uvicorn server:app --host 127.0.0.1 --port 8000',
      previewRole: 'backend',
      health: { status: 'ok', live_ready: true, adk_reachable: true, agent_status: 'ready' },
    }).kind,
    'api',
  );
  assert.equal(
    classifyLocalServer({
      port: 8080,
      cmdline: 'adk web --host 127.0.0.1 --port 8080 .',
      previewRole: 'adk',
      adkMode: 'adk_web',
    }).kind,
    'adk',
  );
  assert.equal(
    classifyLocalServer({ port: 15173, cmdline: 'vite preview --port 15173' }).kind,
    'qa',
  );
});

test('isIgnoredProcess skips christmas-stage itself and browser debug ports', () => {
  assert.equal(isIgnoredProcess('node /home/u/vibe-games-v2/sidecars/christmas-stage/server.mjs --port 4321'), true);
  assert.equal(isIgnoredProcess('/usr/bin/chromium --remote-debugging-port=9222'), true);
  assert.equal(isIgnoredProcess('uvicorn app.fast_api_app:app --port 8000'), false);
});

test('matchProcessToProject matches cwd, nested subdirs, env, and cmdline to known project roots', () => {
  const roots = ['/workspace/alpha', '/workspace/beta'];
  const identity = (p) => path.resolve(p);

  const sub = matchProcessToProject(
    { cwd: '/workspace/alpha/backend', cmdline: 'uvicorn main:app', env: {} },
    roots,
    { resolveCanonical: identity, allowInferredProject: false },
  );
  assert.equal(sub?.projectRoot, '/workspace/alpha');
  assert.equal(sub?.inferred, false);

  const viaEnv = matchProcessToProject(
    { cwd: '/tmp', cmdline: 'node server.js', env: { VIBE_PROJECT_DIR: '/workspace/beta' } },
    roots,
    { resolveCanonical: identity, allowInferredProject: false },
  );
  assert.equal(viaEnv?.projectRoot, '/workspace/beta');

  const viaCmd = matchProcessToProject(
    { cwd: '/tmp', cmdline: '/workspace/alpha/frontend/node_modules/.bin/vite --port 5173', env: {} },
    roots,
    { resolveCanonical: identity, allowInferredProject: false },
  );
  assert.equal(viaCmd?.projectRoot, '/workspace/alpha');

  const unrelated = matchProcessToProject(
    { cwd: '/workspace/other', cmdline: 'node index.js', env: {} },
    roots,
    { resolveCanonical: identity, allowInferredProject: false },
  );
  assert.equal(unrelated, null);
});

test('discoverLocalServers detects live preview / ADK HTTP server with health and /list-apps', async () => {
  const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-srv-test-'));
  const server = http.createServer((req, res) => {
    if (req.url === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          live_ready: true,
          model_id: 'gemini-4-neon',
          provider: 'vertex',
          framework: 'adk',
        }),
      );
      return;
    }
    if (req.url === '/list-apps') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(['civic_concierge']));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    fs.writeFileSync(
      path.join(tmpProject, '.vibe-preview.json'),
      JSON.stringify({
        status: 'running',
        project_dir: tmpProject,
        backend_port: port,
        backend_pid: process.pid,
        frontend_port: null,
        frontend_pid: null,
      }),
      'utf8',
    );

    const found = await discoverLocalServers({
      knownProjectRoots: [tmpProject],
      excludePort: 4321,
      resolveCanonical: (p) => path.resolve(p),
      allowInferredProject: false,
      probeHealth: true,
    });

    const match = found.find((s) => s.port === port);
    assert.ok(match, `Expected live test server on port ${port} to be discovered`);
    assert.equal(match.kind, 'adk');
    assert.equal(match.shortKind, 'ADK');
    assert.equal(match.status, 'healthy');
    assert.equal(match.projectRoot, tmpProject);
    assert.equal(match.health?.liveReady, true);
    assert.equal(match.health?.modelId, 'gemini-4-neon');
    assert.deepEqual(match.health?.adkApps, ['civic_concierge']);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('discoverLocalServers detects an ad-hoc child webserver process via /proc without .vibe-preview.json', async () => {
  const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-proc-test-'));
  const frontendDir = path.join(tmpProject, 'frontend');
  fs.mkdirSync(frontendDir, { recursive: true });
  const scriptPath = path.join(frontendDir, 'mock-vite.mjs');
  fs.writeFileSync(
    scriptPath,
    [
      "import http from 'node:http';",
      "const srv = http.createServer((req, res) => {",
      "  if (req.url === '/api/health') {",
      "    res.writeHead(200, { 'Content-Type': 'application/json' });",
      "    res.end(JSON.stringify({ status: 'ok' }));",
      "    return;",
      "  }",
      "  res.writeHead(200, { 'Content-Type': 'text/plain' });",
      "  res.end('hello');",
      "});",
      "srv.listen(0, '127.0.0.1', () => {",
      "  console.log('PORT=' + srv.address().port);",
      "});",
    ].join('\n'),
    'utf8',
  );

  const child = spawn(process.execPath, [scriptPath, '--vite-sim'], {
    cwd: frontendDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let port = 0;
  try {
    port = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Child server timed out')), 4000);
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const m = buf.match(/PORT=(\d+)/);
        if (m) {
          clearTimeout(timer);
          resolve(Number.parseInt(m[1], 10));
        }
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Child exited early with ${code}`));
      });
    });

    const found = await discoverLocalServers({
      knownProjectRoots: [tmpProject],
      excludePort: 4321,
      resolveCanonical: (p) => path.resolve(p),
      allowInferredProject: false,
      probeHealth: true,
    });

    const match = found.find((s) => s.port === port);
    assert.ok(match, `Expected /proc scan to detect child server on port ${port}`);
    assert.equal(match.pid, child.pid);
    assert.equal(match.kind, 'web');
    assert.equal(match.shortKind, 'WEB');
    assert.equal(match.status, 'healthy');
    assert.equal(match.projectRoot, tmpProject);
    assert.equal(match.source, fs.existsSync('/proc/net/tcp') ? 'proc' : 'lsof');
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 500);
    });
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test('discoverLocalServers does not let a stale .vibe-preview.json from another project steal a live server port', async () => {
  const projectNew = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-new-'));
  const projectOld = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-old-'));
  const scriptPath = path.join(projectNew, 'mock-next.mjs');
  fs.writeFileSync(
    scriptPath,
    [
      "import http from 'node:http';",
      "const srv = http.createServer((req, res) => {",
      "  if (req.url === '/api/health') {",
      "    res.writeHead(200, { 'Content-Type': 'application/json' });",
      "    res.end(JSON.stringify({ status: 'ok', live_ready: true, model_id: 'gemini-4-neon' }));",
      "    return;",
      "  }",
      "  res.writeHead(200, { 'Content-Type': 'text/plain' });",
      "  res.end('ok');",
      "});",
      "srv.listen(0, '127.0.0.1', () => {",
      "  console.log('PORT=' + srv.address().port);",
      "});",
    ].join('\n'),
    'utf8',
  );

  const child = spawn(process.execPath, [scriptPath, 'next-server'], {
    cwd: projectNew,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let port = 0;
  try {
    port = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Child server timed out')), 4000);
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        const m = buf.match(/PORT=(\d+)/);
        if (m) {
          clearTimeout(timer);
          resolve(Number.parseInt(m[1], 10));
        }
      });
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Child exited early with ${code}`));
      });
    });

    // Write valid preview file for projectNew AND stale preview file on the same port for projectOld
    fs.writeFileSync(
      path.join(projectNew, '.vibe-preview.json'),
      JSON.stringify({
        status: 'running',
        project_dir: projectNew,
        started_at: '2026-12-08T01:00:00Z',
        frontend_mode: 'next_start',
        frontend_port: port,
        frontend_pid: child.pid,
      }),
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectOld, '.vibe-preview.json'),
      JSON.stringify({
        status: 'running',
        project_dir: projectOld,
        started_at: '2026-12-07T22:00:00Z',
        frontend_mode: 'next_start',
        frontend_port: port,
        frontend_pid: 99999999,
      }),
      'utf8',
    );

    // Order projectOld AFTER projectNew (the exact order that used to overwrite projectRoot)
    const found = await discoverLocalServers({
      knownProjectRoots: [projectNew, projectOld],
      excludePort: 4321,
      resolveCanonical: (p) => path.resolve(p),
      allowInferredProject: false,
      probeHealth: true,
    });

    const match = found.find((s) => s.port === port);
    assert.ok(match, `Expected live server on port ${port} to be discovered`);
    assert.equal(match.projectRoot, projectNew);
    assert.equal(match.projectName, path.basename(projectNew));
    assert.equal(match.isPreview, true);
    assert.equal(match.pid, child.pid);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 500);
    });
    fs.rmSync(projectNew, { recursive: true, force: true });
    fs.rmSync(projectOld, { recursive: true, force: true });
  }
});

test('discoverLocalServers discovers 3-service polyglot .vibe-preview.json (WEB + API + ADK) with accurate kinds', async () => {
  const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-polyglot-srv-'));
  const makeSrv = (handler) =>
    new Promise((resolve) => {
      const s = http.createServer(handler);
      s.listen(0, '127.0.0.1', () => resolve({ server: s, port: s.address().port }));
    });

  const webSrv = await makeSrv((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><body>portal</body></html>');
  });
  const apiSrv = await makeSrv((req, res) => {
    if (req.url === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          live_ready: true,
          adk_reachable: true,
          agent_status: 'ready',
          model_id: 'gemini-4-neon',
          provider: 'vertex',
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  const adkSrv = await makeSrv((req, res) => {
    if (req.url === '/list-apps') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(['alberta_direct']));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('adk web');
  });

  try {
    fs.writeFileSync(
      path.join(tmpProject, '.vibe-preview.json'),
      JSON.stringify({
        status: 'running',
        project_dir: tmpProject,
        frontend_port: webSrv.port,
        frontend_pid: process.pid,
        frontend_mode: 'static_preview',
        backend_port: apiSrv.port,
        backend_pid: process.pid,
        adk_port: adkSrv.port,
        adk_pid: process.pid,
        adk_mode: 'adk_web',
      }),
      'utf8',
    );

    const found = await discoverLocalServers({
      knownProjectRoots: [tmpProject],
      excludePort: 4321,
      resolveCanonical: (p) => path.resolve(p),
      allowInferredProject: false,
      probeHealth: true,
    });

    const mWeb = found.find((s) => s.port === webSrv.port);
    const mApi = found.find((s) => s.port === apiSrv.port);
    const mAdk = found.find((s) => s.port === adkSrv.port);
    assert.ok(mWeb && mWeb.kind === 'web' && mWeb.shortKind === 'WEB', 'Frontend should classify as WEB');
    assert.ok(mApi && mApi.kind === 'api' && mApi.shortKind === 'API', 'FastAPI shared state backend should classify as API');
    assert.equal(mApi.health?.adkReachable, true);
    assert.equal(mApi.health?.agentStatus, 'ready');
    assert.ok(mAdk && mAdk.kind === 'adk' && mAdk.shortKind === 'ADK', 'ADK web server should classify as ADK');
    assert.deepEqual(mAdk.health?.adkApps, ['alberta_direct']);
  } finally {
    await Promise.all([
      new Promise((resolve) => webSrv.server.close(resolve)),
      new Promise((resolve) => apiSrv.server.close(resolve)),
      new Promise((resolve) => adkSrv.server.close(resolve)),
    ]);
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

