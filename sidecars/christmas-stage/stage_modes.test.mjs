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

test('server.mjs exposes dynamic 4-slice Wave DAG telemetry and falls back to docs/SLICES.md when totalSlices is 0', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-waves-'));
  const stateDir = path.join(tmpRoot, 'state');
  const projWave = path.join(tmpRoot, 'proj-wave-dag');
  const projFallback = path.join(tmpRoot, 'proj-slices-fallback');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(path.join(projWave, 'docs'), { recursive: true });
  fs.mkdirSync(path.join(projFallback, 'docs'), { recursive: true });

  fs.writeFileSync(
    path.join(projWave, 'docs', 'SLICES.md'),
    '# Slices\n## Slice 1: Shell\n## Slice 2: API\n## Slice 3: Drawer\n## Slice 4: Integration\n',
  );
  fs.writeFileSync(
    path.join(projWave, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'build',
      competition: {
        architecture: 'nextjs_genai',
        modelId: 'gemini-4-neon',
        currentSlice: 2,
        completedSlices: 1,
        totalSlices: 4,
        currentWave: 1,
        totalWaves: 2,
        parallelActive: 2,
        slices: [
          { id: 'slice-1', title: 'Shell & Hero', kind: 'ui_shell', wave: 1, execution: 'parallel', status: 'done', dependsOn: [] },
          { id: 'slice-2', title: 'Live Agent API', kind: 'backend_api', wave: 1, execution: 'parallel', status: 'working', dependsOn: [] },
          { id: 'slice-3', title: 'Receipts Drawer', kind: 'ui_module', wave: 1, execution: 'parallel', status: 'working', dependsOn: [] },
          { id: 'slice-4', title: 'Integration Wiring', kind: 'integration', wave: 2, execution: 'serial', status: 'pending', dependsOn: ['slice-1', 'slice-2', 'slice-3'] },
        ],
        previewUrl: 'http://127.0.0.1:3000',
        previewStatus: 'running',
      },
    }),
  );

  // Fallback project has .vibe-stage.json with totalSlices=0 and docs/SLICES.md with 3 slices
  fs.writeFileSync(
    path.join(projFallback, 'docs', 'SLICES.md'),
    '# Plan\n## Slice 1: Hero Shell\n## Slice 2: Live Agent\n## Slice 3: Handshake Integration\n',
  );
  fs.writeFileSync(
    path.join(projFallback, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'plan',
      competition: { architecture: 'nextjs_genai', totalSlices: 0, completedSlices: 0 },
    }),
  );

  const port = 14392;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const waveState = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(projWave)}`,
  );
  assert.equal(waveState.competition.totalSlices, 4);
  assert.equal(waveState.competition.completedSlices, 1);
  assert.equal(waveState.competition.currentWave, 1);
  assert.equal(waveState.competition.totalWaves, 2);
  assert.equal(waveState.competition.parallelActive, 2);
  assert.equal(waveState.competition.slices.length, 4);
  assert.equal(waveState.competition.slices[3].execution, 'serial');
  assert.deepEqual(waveState.competition.slices[3].dependsOn, ['slice-1', 'slice-2', 'slice-3']);
  assert.ok(waveState.stageStatus.plan.artifacts.includes('docs/SLICES.md'));

  const fallbackState = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(projFallback)}`,
  );
  assert.equal(fallbackState.competition.totalSlices, 3);
  assert.equal(fallbackState.competition.slices.length, 3);
  assert.equal(fallbackState.competition.slices[0].title, 'Hero Shell');
});

test('log_stage_event.mjs routes dynamic slice-3..slice-5 workers to build desk', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-slice-hook-'));
  const stateDir = path.join(tmpRoot, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-slice-3',
      rootConversationId: 'conv-root-2',
      workspacePaths: [tmpRoot],
      toolName: 'write_file',
      toolArgs: { Path: path.join(tmpRoot, 'src', 'components', 'ReceiptsDrawer.tsx') },
      lastUserInput: '[vibe-role: slice-3-audit_drawer] Build Receipts & Audit Drawer module',
    },
    stateDir,
    tmpRoot,
  );

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-slice-4',
      rootConversationId: 'conv-root-2',
      workspacePaths: [tmpRoot],
      toolName: 'edit_file',
      toolArgs: { Path: path.join(tmpRoot, 'src', 'app', 'page.tsx') },
      lastUserInput: '[vibe-role: slice-4-integration] Wire Wave 1 modules into page.tsx',
    },
    stateDir,
    tmpRoot,
  );

  const lines = fs
    .readFileSync(path.join(stateDir, 'events.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].stage, 'build');
  assert.equal(lines[1].stage, 'build');
});
