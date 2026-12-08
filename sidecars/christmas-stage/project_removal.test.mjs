import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.join(__dirname, 'server.mjs');
const HOOK_SCRIPT_PATH = path.resolve(__dirname, '..', '..', 'scripts', 'log_stage_event.mjs');

async function startTempStageServer(port, stateDir, homeDir) {
  const child = spawn(process.execPath, [SERVER_PATH, `--port=${port}`], {
    env: {
      ...process.env,
      HOME: homeDir,
      VIBE_STAGE_STATE_DIR: stateDir,
      VIBE_STAGE_PROJECT: '',
      PLUGIN_DATA: '',
      ANTIGRAVITY_SIDECAR_APP_DATA_DIR: '',
      ANTIGRAVITY_EXECUTABLE_DATA_DIR: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Christmas Stage server')), 5000);
    child.stdout.on('data', (chunk) => {
      if (String(chunk).includes('Christmas Stage listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited prematurely with code ${code}`));
    });
  });

  return child;
}

function runHook(payload, stateDir, homeDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [HOOK_SCRIPT_PATH], {
      env: {
        ...process.env,
        HOME: homeDir,
        VIBE_STAGE_STATE_DIR: stateDir,
        PLUGIN_DATA: '',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`log_stage_event exited ${code}: ${stderr}`));
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

test('server.mjs auto-prunes deleted project directories and supports POST /api/projects/remove', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-remove-'));
  const stateDir = path.join(tmpRoot, 'state');
  const homeDir = path.join(tmpRoot, 'home');
  const keepProj = path.join(tmpRoot, 'proj-keep');
  const deleteDiskProj = path.join(tmpRoot, 'proj-deleted-on-disk');
  const removeUiProj = path.join(tmpRoot, 'proj-removed-in-ui');

  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(keepProj, { recursive: true });
  fs.mkdirSync(deleteDiskProj, { recursive: true });
  fs.mkdirSync(removeUiProj, { recursive: true });

  // Seed telemetry for all 3 projects
  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-keep',
      workspacePaths: [keepProj],
      toolName: 'read_file',
      toolArgs: { Path: path.join(keepProj, 'README.md') },
    },
    stateDir,
    homeDir,
  );
  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-disk',
      workspacePaths: [deleteDiskProj],
      toolName: 'read_file',
      toolArgs: { Path: path.join(deleteDiskProj, 'README.md') },
    },
    stateDir,
    homeDir,
  );
  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-ui',
      workspacePaths: [removeUiProj],
      toolName: 'read_file',
      toolArgs: { Path: path.join(removeUiProj, 'README.md') },
    },
    stateDir,
    homeDir,
  );

  // Delete deleteDiskProj from disk before starting server
  fs.rmSync(deleteDiskProj, { recursive: true, force: true });

  const port = 14320 + Math.floor(Math.random() * 500);
  const server = await startTempStageServer(port, stateDir, homeDir);
  t.after(() => {
    server.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${port}`;

  // 1. Deleted-on-disk project is automatically excluded from /api/projects and /api/state
  const initialProjects = await fetch(`${baseUrl}/api/projects`).then((r) => r.json());
  const initialNames = initialProjects.projects.map((p) => p.name);
  assert.ok(initialNames.includes('proj-keep'), 'keepProj should be listed');
  assert.ok(initialNames.includes('proj-removed-in-ui'), 'removeUiProj should be listed');
  assert.ok(
    !initialNames.includes('proj-deleted-on-disk'),
    'project deleted on disk should be auto-pruned',
  );

  // 2. Pin removeUiProj, then remove it via POST /api/projects/remove
  const pinResp = await fetch(`${baseUrl}/api/pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: removeUiProj }),
  }).then((r) => r.json());
  assert.equal(pinResp.ok, true);
  assert.equal(pinResp.filterMode, 'selected');

  const removeResp = await fetch(`${baseUrl}/api/projects/remove`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: removeUiProj }),
  }).then((r) => r.json());
  assert.equal(removeResp.ok, true);
  assert.equal(removeResp.filterMode, 'all', 'removing sole pinned project resets filterMode to all');

  // Verify removeUiProj is gone from /api/projects and /api/state
  const afterRemoveProjects = await fetch(`${baseUrl}/api/projects`).then((r) => r.json());
  assert.deepEqual(
    afterRemoveProjects.projects.map((p) => p.name),
    ['proj-keep'],
    'only proj-keep should remain after removal',
  );

  const afterRemoveState = await fetch(`${baseUrl}/api/state`).then((r) => r.json());
  assert.deepEqual(
    afterRemoveState.projects.map((p) => p.name),
    ['proj-keep'],
    '/api/state should also exclude removed project',
  );
  assert.equal(
    afterRemoveState.agents.some((a) => a.projectName === 'proj-removed-in-ui'),
    false,
    'removed project agents should be excluded from state',
  );

  // 3. Re-pinning the removed project un-hides it cleanly
  const repinResp = await fetch(`${baseUrl}/api/pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project: removeUiProj }),
  }).then((r) => r.json());
  assert.equal(repinResp.ok, true);

  const afterRepinProjects = await fetch(`${baseUrl}/api/projects`).then((r) => r.json());
  assert.ok(
    afterRepinProjects.projects.some((p) => p.name === 'proj-removed-in-ui'),
    'explicitly re-adding a removed project should un-hide it',
  );
});
