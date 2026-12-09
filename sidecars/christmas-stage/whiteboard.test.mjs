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

test('server.mjs serves whiteboard marker sketch PNG', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-wb-'));
  const stateDir = path.join(tmpRoot, 'state');
  fs.mkdirSync(stateDir, { recursive: true });

  const port = 14397;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const sketchResp = await fetch(`http://127.0.0.1:${port}/whiteboard-sketch.png`);
  assert.equal(sketchResp.status, 200);
  assert.equal(sketchResp.headers.get('content-type'), 'image/png');
  const sketchBuf = Buffer.from(await sketchResp.arrayBuffer());
  assert.ok(sketchBuf.length > 50_000, 'whiteboard-sketch.png should be a high-res image');
  assert.equal(sketchBuf[0], 0x89);
  assert.equal(sketchBuf[1], 0x50);
  assert.equal(sketchBuf[2], 0x4e);
  assert.equal(sketchBuf[3], 0x47);
});

test('index.html and stage.js wire the interactive workshop whiteboard and sketch-only lightbox modal', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.match(html, /id="whiteboard-modal"/);
  assert.match(html, /id="whiteboard-modal-img"/);
  assert.match(html, /src="\.\/whiteboard-sketch\.png"/);
  assert.doesNotMatch(html, /btn-wb-view-original/);
  assert.match(html, /id="whiteboard-modal-close"/);

  const js = fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8');
  assert.match(js, /function drawArchitectureWhiteboard\(/);
  assert.match(js, /function openWhiteboardModal\(/);
  assert.match(js, /function isHitWhiteboard\(/);
  assert.match(js, /lastWhiteboardHitbox\s*=\s*drawArchitectureWhiteboard\(/);
});
