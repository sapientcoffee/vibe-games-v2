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

test('server.mjs adapts stages 4 and 5 cleanly between stage65 Demo mode and 2h/post-show Deck mode', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-modes-'));
  const stateDir = path.join(tmpRoot, 'state');
  const stage65Proj = path.join(tmpRoot, 'proj-stage65');
  const deckProj = path.join(tmpRoot, 'proj-2h-deck');
  const postShowProj = path.join(tmpRoot, 'proj-stage65-postshow');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(path.join(stage65Proj, 'docs'), { recursive: true });
  fs.mkdirSync(path.join(stage65Proj, 'src'), { recursive: true });
  fs.mkdirSync(path.join(deckProj, 'docs', 'deck'), { recursive: true });
  fs.mkdirSync(path.join(postShowProj, 'docs', 'deck'), { recursive: true });

  // Populate stage65 project artifacts (no pitch deck; >= 20 bytes each for fileHasContent)
  fs.writeFileSync(path.join(stage65Proj, 'docs', 'SPEC.md'), '# Stage65 Spec\nSingle-server Next.js App Router contract.\n');
  fs.writeFileSync(path.join(stage65Proj, 'docs', 'DESIGN.md'), '# Stage65 Design\nAlberta Civic theme pack and L3-L5 layout.\n');
  fs.writeFileSync(path.join(stage65Proj, 'src', 'page.tsx'), 'export default function Page() { return null; }\n');
  fs.writeFileSync(path.join(stage65Proj, 'docs', 'DEMO_SCRIPT.md'), '# 6-Minute Stage Cue Card\n0:00-0:30 Who and What.\n');
  fs.writeFileSync(
    path.join(stage65Proj, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'deck',
      competition: { mode: 'stage65', durationMinutes: 65, totalSlices: 2, completedSlices: 2 },
    }),
  );

  // Populate 2h project with pitch deck
  fs.writeFileSync(path.join(deckProj, 'docs', '01_BRIEF.md'), '# Competition Brief\nResearched top real-world issues.\n');
  fs.writeFileSync(path.join(deckProj, 'docs', 'deck', 'index.html'), '<!doctype html><html><body>Pitch Deck</body></html>\n');
  fs.writeFileSync(
    path.join(deckProj, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'deck',
      competition: { mode: '2h', durationMinutes: 120, totalSlices: 3, completedSlices: 3 },
    }),
  );

  // Populate stage65 project where user ran /vibe-deck-html post-show
  fs.writeFileSync(path.join(postShowProj, 'docs', 'DEMO_SCRIPT.md'), '# 6-Minute Stage Cue Card\nLive stage choreography.\n');
  fs.writeFileSync(path.join(postShowProj, 'docs', 'deck', 'index.html'), '<!doctype html><html><body>Recap Deck</body></html>\n');
  fs.writeFileSync(
    path.join(postShowProj, '.vibe-stage.json'),
    JSON.stringify({
      currentStage: 'deck',
      competition: { mode: 'stage65', durationMinutes: 65, totalSlices: 2, completedSlices: 2 },
    }),
  );

  const port = 14391;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  // 1. Default standby -> stage65 Demo & Ship mode
  const standby = await fetchJson(`http://127.0.0.1:${port}/api/state`);
  assert.equal(standby.stageVariant, 'stage65');
  assert.equal(standby.stages[3].label, 'Polish');
  assert.equal(standby.stages[3].deskLabel, '4. Polish & QA');
  assert.equal(standby.stages[4].label, 'Demo');
  assert.equal(standby.stages[4].deskLabel, '5. Demo & Ship');
  assert.equal(standby.agents.some((a) => a.name === 'deck-auditor'), false);

  // 2. Pinned stage65 project -> tracks SPEC/DESIGN/DEMO_SCRIPT.md and marks all 5 done
  const s65 = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(stage65Proj)}`,
  );
  assert.equal(s65.stageVariant, 'stage65');
  assert.equal(s65.stages[4].deskLabel, '5. Demo & Ship');
  assert.equal(s65.stageStatus.plan.isDone, true);
  assert.equal(s65.stageStatus.deck.isDone, true);
  assert.ok(s65.stageStatus.deck.artifacts.includes('docs/DEMO_SCRIPT.md'));
  assert.equal(s65.completedStages.length, 5);

  // 3. Pinned 2h project -> flips to E2E QA & Deck & Ship with deck-auditor standby crew
  const deckState = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(deckProj)}`,
  );
  assert.equal(deckState.stageVariant, 'deck');
  assert.equal(deckState.stages[3].label, 'E2E');
  assert.equal(deckState.stages[3].deskLabel, '4. E2E QA');
  assert.equal(deckState.stages[4].label, 'Deck');
  assert.equal(deckState.stages[4].deskLabel, '5. Deck & Ship');
  assert.equal(deckState.agents.some((a) => a.name === 'deck-auditor'), true);

  // 4. Post-show /vibe-deck-html inside a stage65 project -> flips to Deck & Ship automatically
  const postShow = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(postShowProj)}`,
  );
  assert.equal(postShow.stageVariant, 'deck');
  assert.equal(postShow.stages[4].deskLabel, '5. Deck & Ship');
  assert.ok(postShow.stageStatus.deck.artifacts.includes('docs/deck/index.html'));
  assert.ok(postShow.stageStatus.deck.artifacts.includes('docs/DEMO_SCRIPT.md'));
});

test('log_stage_event.mjs routes ui-auditor to Desk 4 (e2e) and stage-demo-verifier/DEMO_SCRIPT.md to Desk 5 (deck)', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-hook-'));
  const stateDir = path.join(tmpRoot, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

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
      lastUserInput: '[vibe-role: stage-demo-verifier] Write 6-minute cue card',
    },
    stateDir,
    tmpRoot,
  );

  const uiAuditAgent = JSON.parse(
    fs.readFileSync(path.join(stateDir, 'agents', 'conv-ui-audit-1.json'), 'utf8'),
  );
  const demoVerifAgent = JSON.parse(
    fs.readFileSync(path.join(stateDir, 'agents', 'conv-demo-verif-1.json'), 'utf8'),
  );
  assert.equal(uiAuditAgent.stage, 'e2e');
  assert.equal(demoVerifAgent.stage, 'deck');
});
