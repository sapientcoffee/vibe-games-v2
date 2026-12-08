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

async function fetchJson(url) {
  const resp = await fetch(url);
  assert.equal(resp.status, 200);
  return resp.json();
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

test('server.mjs uses one unified 5-stage pipeline (Ideate -> Plan -> Build -> Audit & Polish -> Demo Ready)', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-unified-'));
  const stateDir = path.join(tmpRoot, 'state');
  const proj = path.join(tmpRoot, 'proj-unified');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(path.join(proj, 'docs'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'src'), { recursive: true });

  fs.writeFileSync(path.join(proj, 'docs', 'SPEC.md'), '# Spec\nSingle-server Next.js App Router contract.\n');
  fs.writeFileSync(path.join(proj, 'docs', 'DESIGN.md'), '# Design\nAlberta Civic theme pack and projector layout.\n');
  fs.writeFileSync(path.join(proj, 'src', 'page.tsx'), 'export default function Page() { return null; }\n');
  fs.writeFileSync(path.join(proj, 'docs', 'DEMO_SCRIPT.md'), '# Live Cue Card\n0:00-0:30 Who and What.\n');
  fs.writeFileSync(
    path.join(proj, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'deck',
      competition: { architecture: 'nextjs_genai', totalSlices: 2, completedSlices: 2 },
    }),
  );

  const port = 14391;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  // 1. Default standby uses unified 5-stage pipeline with rubric-judge & no deck-auditor
  const standby = await fetchJson(`http://127.0.0.1:${port}/api/state`);
  assert.equal(standby.stageVariant, 'unified');
  assert.equal(standby.stages[0].label, 'Ideate');
  assert.equal(standby.stages[1].label, 'Plan');
  assert.equal(standby.stages[2].label, 'Build');
  assert.equal(standby.stages[3].label, 'Audit & Polish');
  assert.equal(standby.stages[3].deskLabel, '4. Audit & Polish');
  assert.equal(standby.stages[4].label, 'Demo Ready');
  assert.equal(standby.stages[4].deskLabel, '5. Demo Ready');
  assert.equal(standby.agents.some((a) => a.name === 'rubric-judge'), true);
  assert.equal(standby.agents.some((a) => a.name === 'deck-auditor'), false);

  // 2. Pinned project tracks SPEC/DESIGN/DEMO_SCRIPT.md and marks all 5 done
  const state = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(proj)}`,
  );
  assert.equal(state.stageVariant, 'unified');
  assert.equal(state.stages[4].deskLabel, '5. Demo Ready');
  assert.equal(state.stageStatus.plan.isDone, true);
  assert.equal(state.stageStatus.deck.isDone, true);
  assert.ok(state.stageStatus.deck.artifacts.includes('docs/DEMO_SCRIPT.md'));
  assert.equal(state.completedStages.length, 5);
});

test('log_stage_event.mjs routes rubric-judge, ui-auditor, and demo verifier to their unified desks', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-hook-'));
  const stateDir = path.join(tmpRoot, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-rubric-plan-1',
      rootConversationId: 'conv-root-1',
      workspacePaths: [tmpRoot],
      toolName: 'read_file',
      toolArgs: { Path: path.join(tmpRoot, 'docs', 'SPEC.md') },
      lastUserInput: '[vibe-role: rubric-judge-plan] Review locked plan',
    },
    stateDir,
    tmpRoot,
  );

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-ui-audit-1',
      rootConversationId: 'conv-root-1',
      workspacePaths: [tmpRoot],
      toolName: 'read_file',
      toolArgs: { Path: path.join(tmpRoot, 'docs', 'DESIGN.md') },
      lastUserInput: '[vibe-role: ui-auditor] Audit projector readability',
    },
    stateDir,
    tmpRoot,
  );

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-demo-verif-1',
      rootConversationId: 'conv-root-1',
      workspacePaths: [tmpRoot],
      toolName: 'write_file',
      toolArgs: { Path: path.join(tmpRoot, 'docs', 'DEMO_SCRIPT.md') },
      lastUserInput: '[vibe-role: stage-demo-verifier] Write live cue card',
    },
    stateDir,
    tmpRoot,
  );

  const lines = fs
    .readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(lines.length, 3);
  assert.equal(lines[0].stage, 'plan');
  assert.equal(lines[1].stage, 'e2e');
  assert.equal(lines[2].stage, 'deck');
});
