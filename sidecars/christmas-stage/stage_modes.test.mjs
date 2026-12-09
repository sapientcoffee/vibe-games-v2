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

test('server.mjs uses one unified 5-stage pipeline (Ideate -> Plan -> Build -> Polish & QA -> Demo Ready)', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-unified-'));
  const stateDir = path.join(tmpRoot, 'state');
  const proj = path.join(tmpRoot, 'proj-unified');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(path.join(proj, 'docs'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'backend'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'alberta-direct'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'frontend', 'dist'), { recursive: true });
  fs.mkdirSync(path.join(proj, 'alberta-gov-plugin', 'ui', 'dist'), { recursive: true });

  fs.writeFileSync(path.join(proj, 'docs', 'SPEC.md'), '# Spec\n4-slice polyglot ADK 2.x + SEP-1865 MCP contract.\n');
  fs.writeFileSync(path.join(proj, 'docs', 'STATE_CONTRACT.json'), '{"session_id":"ab-demo-01","steps":[]}\n');
  fs.writeFileSync(path.join(proj, 'backend', 'server.py'), 'app = None\n');
  fs.writeFileSync(path.join(proj, 'alberta-direct', 'pyproject.toml'), '[project]\nname="alberta-direct"\n');
  fs.writeFileSync(path.join(proj, 'frontend', 'dist', 'index.html'), '<!doctype html><html><body>ok</body></html>\n');
  fs.writeFileSync(path.join(proj, 'alberta-gov-plugin', 'ui', 'dist', 'index.html'), '<!doctype html><html><body>mcp</body></html>\n');
  fs.writeFileSync(path.join(proj, 'docs', 'DEMO_SCRIPT.md'), '# Live Cue Card\n0:00-0:30 Who and What.\n');
  fs.writeFileSync(
    path.join(proj, '.vibe-stage.json'),
    JSON.stringify({
      updatedAt: new Date().toISOString(),
      currentStage: 'deck',
      competition: { architecture: 'polyglot_adk_mcp', totalSlices: 4, completedSlices: 4, mcpStatus: 'pass' },
    }),
  );

  const port = 14391;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  // 1. Default standby uses unified 5-stage pipeline with agent-architect and the 4 parallel build slices
  const standby = await fetchJson(`http://127.0.0.1:${port}/api/state`);
  assert.equal(standby.stageVariant, 'unified');
  assert.equal(standby.stages[0].label, 'Ideate');
  assert.equal(standby.stages[1].label, 'Plan');
  assert.equal(standby.stages[2].label, 'Build');
  assert.equal(standby.stages[3].label, 'Polish & QA');
  assert.equal(standby.stages[3].deskLabel, '4. Polish & QA');
  assert.equal(standby.stages[4].label, 'Demo Ready');
  assert.equal(standby.stages[4].deskLabel, '5. Demo Ready');
  assert.equal(standby.agents.some((a) => a.name === 'agent-architect'), true);
  assert.equal(standby.agents.some((a) => a.name === 'slice-1-fastapi_state'), true);
  assert.equal(standby.agents.some((a) => a.name === 'rubric-judge'), false);
  assert.equal(standby.agents.some((a) => a.name === 'deck-auditor'), false);

  // 2. Pinned project tracks SPEC.md + STATE_CONTRACT.json + all 4 polyglot folders and marks all 5 done
  const state = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(proj)}`,
  );
  assert.equal(state.stageVariant, 'unified');
  assert.equal(state.stages[4].deskLabel, '5. Demo Ready');
  assert.equal(state.stageStatus.plan.isDone, true);
  assert.ok(state.stageStatus.plan.artifacts.includes('docs/STATE_CONTRACT.json'));
  assert.ok(state.stageStatus.build.artifacts.includes('alberta-direct/'));
  assert.ok(state.stageStatus.build.artifacts.includes('alberta-gov-plugin/'));
  assert.equal(state.stageStatus.deck.isDone, true);
  assert.ok(state.stageStatus.deck.artifacts.includes('docs/DEMO_SCRIPT.md'));
  assert.equal(state.completedStages.length, 5);
});

test('log_stage_event.mjs routes architect, ui-polish, and demo verifier to their unified desks', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-hook-'));
  const stateDir = path.join(tmpRoot, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-arch-plan-1',
      rootConversationId: 'conv-root-1',
      workspacePaths: [tmpRoot],
      toolName: 'write_file',
      toolArgs: { Path: path.join(tmpRoot, 'docs', 'SPEC.md') },
      lastUserInput: '[vibe-role: architect-spec-writer] Lock docs/SPEC.md and docs/STATE_CONTRACT.json',
    },
    stateDir,
    tmpRoot,
  );

  await runHook(
    {
      hookEventName: 'PreToolUse',
      conversationId: 'conv-ui-polish-1',
      rootConversationId: 'conv-root-1',
      workspacePaths: [tmpRoot],
      toolName: 'edit_file',
      toolArgs: { Path: path.join(tmpRoot, 'docs', 'FEEDBACK.md') },
      lastUserInput: '[vibe-role: ui-polish] Apply open docs/FEEDBACK.md notes',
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

test('server.mjs reconciles active .vibe-stage.json workflow workers and transcript tail activity onto stage', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-workers-'));
  const stateDir = path.join(tmpRoot, 'state');
  const proj = path.join(tmpRoot, 'proj-polyglot-live');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(path.join(proj, 'docs'), { recursive: true });

  fs.writeFileSync(path.join(proj, 'docs', 'SPEC.md'), '# Spec\nPolyglot spec\n');
  fs.writeFileSync(path.join(proj, 'docs', 'STATE_CONTRACT.json'), '{"session_id":"ab-demo-01"}\n');
  const nowIso = new Date().toISOString();
  fs.writeFileSync(
    path.join(proj, '.vibe-stage.json'),
    JSON.stringify({
      updatedAt: nowIso,
      currentStage: 'build',
      competition: {
        architecture: 'polyglot_adk_mcp',
        modelId: 'gemini-4-neon',
        totalSlices: 4,
        completedSlices: 1,
        currentWave: 1,
        totalWaves: 1,
        parallelActive: 3,
        backendUrl: 'http://127.0.0.1:8000',
        adkUrl: 'http://127.0.0.1:8081',
        previewUrl: 'http://127.0.0.1:3000',
        previewStatus: 'starting',
        mcpStatus: 'pending',
        slices: [
          { id: 'slice-1', title: 'Shared FastAPI Backend', kind: 'fastapi_state', wave: 1, execution: 'parallel', status: 'done', dependsOn: [] },
          { id: 'slice-2', title: 'ADK 2.x Workflow Agent', kind: 'adk_agent', wave: 1, execution: 'parallel', status: 'working', dependsOn: [] },
          { id: 'slice-3', title: 'Citizen Web Portal', kind: 'citizen_portal', wave: 1, execution: 'parallel', status: 'working', dependsOn: [] },
          { id: 'slice-4', title: 'AGY MCP App Plugin', kind: 'mcp_app_plugin', wave: 1, execution: 'parallel', status: 'working', dependsOn: [] },
        ],
      },
      workers: [
        {
          id: 'workflow:slice-2-adk_agent',
          name: 'slice-2-adk_agent',
          displayName: '@slice-2-adk_agent',
          role: 'worker',
          model: 'gemini-4-neon',
          stage: 'build',
          status: 'working',
          activity: 'Building ADK 2.x Workflow Agent',
          toolName: 'write_file',
          updatedAt: nowIso,
        },
        {
          id: 'workflow:slice-3-citizen_portal',
          name: 'slice-3-citizen_portal',
          displayName: '@slice-3-citizen_portal',
          role: 'worker',
          model: 'gemini-4-neon',
          stage: 'build',
          status: 'working',
          activity: 'Building Citizen Web Portal',
          toolName: 'write_file',
          updatedAt: nowIso,
        },
      ],
    }),
  );

  // Also test transcript-tail freshness & tool enrichment when PreToolUse was skipped for write_file
  const transcriptFile = path.join(tmpRoot, 'transcript.jsonl');
  fs.writeFileSync(
    transcriptFile,
    JSON.stringify({
      type: 'PLANNER_RESPONSE',
      created_at: nowIso,
      input_tokens: 1200,
      cache_read_tokens: 800,
      output_tokens: 150,
      tool_calls: [
        {
          name: 'write_file',
          args: { Path: `"${path.join(proj, 'alberta-gov-plugin', 'mcp_server.py')}"` },
        },
      ],
    }) + '\n',
  );
  await runHook(
    {
      hookEventName: 'PreInvocation',
      conversationId: 'conv-slice-4-live',
      rootConversationId: 'conv-root-live',
      workspacePaths: [proj],
      transcriptPath: transcriptFile,
      lastUserInput: "[vibe-role: slice-4-mcp_app_plugin] Execute Wave 1 / Slice 4 of 4: 'AGY MCP App Plugin'",
    },
    stateDir,
    tmpRoot,
  );

  const port = 14393;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const state = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(proj)}`,
  );

  const w2 = state.agents.find((a) => a.name === 'slice-2-adk_agent');
  const w3 = state.agents.find((a) => a.name === 'slice-3-citizen_portal');
  const w4 = state.agents.find((a) => a.name === 'slice-4-mcp_app_plugin');
  assert.ok(w2 && w2.status === 'working' && w2.stage === 'build', 'Workflow worker slice-2 should appear working on build desk');
  assert.ok(w3 && w3.status === 'working' && w3.stage === 'build', 'Workflow worker slice-3 should appear working on build desk');
  assert.ok(w4 && w4.status === 'working' && w4.stage === 'build', 'Hook+transcript worker slice-4 should stay working on build desk');
  assert.equal(w4.toolName, 'write_file', 'Transcript tail should populate latest unhooked toolName');
  assert.match(w4.activity, /Writing mcp_server\.py/, 'Transcript tail should surface live file activity');
  assert.equal(state.stageStatus.build.workingCount, 3);
  assert.equal(state.competition.adkUrl, 'http://127.0.0.1:8081');
});

test('server.mjs keeps active workflow subagents & coordinator on stage across long turns, Stop pauses, and legacy slice numbering', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-stage-subagents-'));
  const stateDir = path.join(tmpRoot, 'state');
  const agentsDir = path.join(stateDir, 'agents');
  const proj = path.join(tmpRoot, 'vibe-testing-social');
  fs.mkdirSync(agentsDir, { recursive: true });
  fs.mkdirSync(path.join(proj, 'docs'), { recursive: true });

  const nowMs = Date.now();
  const launchIso = new Date(nowMs - 8 * 60 * 1000).toISOString();
  const stageUpdatedIso = new Date(nowMs - 1 * 60 * 1000).toISOString();

  fs.writeFileSync(
    path.join(proj, '.vibe-stage.json'),
    JSON.stringify({
      updatedAt: stageUpdatedIso,
      currentStage: 'build',
      competition: {
        architecture: 'polyglot_adk_mcp',
        modelId: 'gemini-4-neon',
        totalSlices: 4,
        completedSlices: 1,
        currentWave: 1,
        totalWaves: 1,
        parallelActive: 3,
        gate: '',
      },
      workers: [
        {
          id: 'workflow:slice-1-fastapi_state',
          name: 'slice-1-fastapi_state',
          role: 'worker',
          stage: 'build',
          status: 'working',
          activity: 'Building Shared FastAPI Backend',
          updatedAt: launchIso,
        },
        {
          id: 'workflow:slice-2-citizen_portal',
          name: 'slice-2-citizen_portal',
          role: 'worker',
          stage: 'build',
          status: 'working',
          activity: 'Building Citizen Web Portal',
          updatedAt: launchIso,
        },
        {
          id: 'workflow:slice-3-adk_agent',
          name: 'slice-3-adk_agent',
          role: 'worker',
          stage: 'build',
          status: 'working',
          activity: 'Building ADK 2.x Workflow Agent',
          updatedAt: launchIso,
        },
        {
          id: 'workflow:slice-4-mcp_app_plugin',
          name: 'slice-4-mcp_app_plugin',
          role: 'worker',
          stage: 'build',
          status: 'done',
          activity: 'Completed AGY MCP App Plugin',
          updatedAt: stageUpdatedIso,
        },
      ],
    }),
  );

  const writeAgent = (id, obj) => {
    fs.writeFileSync(path.join(agentsDir, `${id}.json`), JSON.stringify({ id, rootId: id, projectRoot: proj, projectName: 'vibe-testing-social', workspacePath: proj, ...obj }) + '\n');
  };

  // 1. Slice 1: working, last hook 3 min ago (previously timed out at 120s)
  writeAgent('conv-s1', {
    name: 'slice-1-fastapi_state',
    role: 'worker',
    stage: 'build',
    pinnedStage: 'build',
    status: 'working',
    activity: 'Implementing backend/server.py',
    focus: 'Implementing backend/server.py',
    toolName: 'update_focus',
    inFlightTool: '',
    lastSeenMs: nowMs - 3 * 60 * 1000,
  });
  // 2. Slice 2: last hook 11 min ago (even older than IDLE_TIMEOUT_MS, and newer than launchIso) -> revived by .vibe-stage.json
  writeAgent('conv-s2', {
    name: 'slice-2-citizen_portal',
    role: 'worker',
    stage: 'build',
    pinnedStage: 'build',
    status: 'working',
    activity: 'Building GoA Citizen Portal',
    focus: 'Building GoA Citizen Portal',
    toolName: 'update_focus',
    inFlightTool: '',
    lastSeenMs: nowMs - 11 * 60 * 1000,
  });
  // 3. Slice 3: Stop fired 30s ago while waiting on background command -> kept on stage by .vibe-stage.json with focus intact
  writeAgent('conv-s3', {
    name: 'slice-3-adk_agent',
    role: 'worker',
    stage: 'build',
    pinnedStage: 'build',
    status: 'idle',
    activity: 'Grabbing hot cocoa',
    focus: 'Profiling ADK Workflow latency',
    toolName: '',
    inFlightTool: '',
    lastSeenMs: nowMs - 30 * 1000,
  });
  // 4. Slice 4: genuinely done in .vibe-stage.json and idle in telemetry -> stays idle in coffee shop
  writeAgent('conv-s4', {
    name: 'slice-4-mcp_app_plugin',
    role: 'worker',
    stage: 'build',
    pinnedStage: 'build',
    status: 'idle',
    activity: 'Grabbing hot cocoa',
    focus: 'Completed Slice 4',
    toolName: '',
    inFlightTool: '',
    lastSeenMs: nowMs - 60 * 1000,
  });
  // 5. Coordinator: Stop fired 8 min ago after launching background run_workflow -> kept on stage while workers run
  writeAgent('conv-coord', {
    name: 'coordinator',
    role: 'coordinator',
    stage: 'build',
    status: 'idle',
    activity: 'Grabbing hot cocoa',
    focus: 'Running 4-way parallel build and live boot',
    toolName: '',
    inFlightTool: '',
    lastSeenMs: nowMs - 8 * 60 * 1000,
  });
  // 6. Standalone subagent whose transcript advanced > 2s after Stop -> revived via transcript tail
  const standaloneTranscript = path.join(tmpRoot, 'standalone-transcript.jsonl');
  fs.writeFileSync(
    standaloneTranscript,
    JSON.stringify({
      type: 'PLANNER_RESPONSE',
      created_at: new Date(nowMs - 5000).toISOString(),
      input_tokens: 500,
      cache_read_tokens: 100,
      output_tokens: 80,
      tool_calls: [{ name: 'run_command', args: { toolSummary: '"Verify API routes"' } }],
    }) + '\n',
  );
  writeAgent('conv-standalone', {
    name: 'api-tester',
    role: 'subagent',
    stage: 'e2e',
    status: 'idle',
    activity: 'Grabbing hot cocoa',
    focus: 'Verifying API routes',
    transcriptPath: standaloneTranscript,
    toolName: '',
    inFlightTool: '',
    lastSeenMs: nowMs - 60 * 1000,
  });

  const port = 14394;
  const serverProc = await startTempStageServer(port, stateDir, tmpRoot);
  t.after(() => {
    serverProc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const state = await fetchJson(
    `http://127.0.0.1:${port}/api/state?project=${encodeURIComponent(proj)}`,
  );

  const byId = Object.fromEntries(state.agents.map((a) => [a.id, a]));
  assert.equal(byId['conv-s1']?.status, 'working', 'Slice 1 must stay working after 3 min turn');
  assert.equal(byId['conv-s2']?.status, 'working', 'Slice 2 must stay working via .vibe-stage.json even after 11 min');
  assert.equal(byId['conv-s2']?.activity, 'Building GoA Citizen Portal', 'Slice 2 focus should be preserved');
  assert.equal(byId['conv-s3']?.status, 'working', 'Slice 3 must stay working across background-command Stop pause');
  assert.equal(byId['conv-s3']?.activity, 'Profiling ADK Workflow latency', 'Slice 3 focus should be preserved instead of Grabbing hot cocoa');
  assert.equal(byId['conv-s4']?.status, 'idle', 'Completed Slice 4 must rest in coffee shop');
  assert.equal(byId['conv-coord']?.status, 'working', 'Coordinator must stay working while workflow workers are active');
  assert.equal(byId['conv-standalone']?.status, 'working', 'Standalone subagent with newer transcript must revive to working');
  assert.equal(state.stageStatus.build.workingCount, 4, 'Build desk should show 3 active slices + supervising coordinator');

  // Verify zero duplicate standby elves for adk_agent or citizen_portal despite legacy swapped slice numbers
  const standbyAdk = state.agents.filter((a) => a.isStandby && a.name.includes('adk_agent'));
  const standbyPortal = state.agents.filter((a) => a.isStandby && a.name.includes('citizen_portal'));
  assert.equal(standbyAdk.length, 0, 'Must not add duplicate standby adk_agent elf');
  assert.equal(standbyPortal.length, 0, 'Must not add duplicate standby citizen_portal elf');

  const projSummary = state.projects.find((p) => p.path === proj);
  assert.ok(projSummary && projSummary.activeCount >= 5, 'Project activeCount should reflect reconciled active agents');
});
