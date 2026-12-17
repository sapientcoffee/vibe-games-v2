import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadUnifiedDemoStateBuilder() {
  const src = fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8');
  const startMarker = '// --- BEGIN UNIFIED_DEMO_STATE ---';
  const endMarker = '// --- END UNIFIED_DEMO_STATE ---';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx > startIdx, 'stage.js must contain UNIFIED_DEMO_STATE block');

  const block = src.slice(startIdx, endIdx);
  const stagesMatch = src.match(/const STAGES = \[[\s\S]*?\];/);
  assert.ok(stagesMatch, 'stage.js must declare STAGES');

  const script = `
    ${stagesMatch[0]}
    function isOnStageStatus(status) { return status === 'working' || status === 'grilling'; }
    ${block}
    globalThis.__demoExport = { DEMO_DURATION, buildUnifiedDemoState };
  `;
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(script, sandbox, { filename: 'stage.js#UNIFIED_DEMO_STATE' });
  return sandbox.__demoExport;
}

function loadActorMovementHelpers() {
  const src = fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8');
  const startMarker = '// --- BEGIN ACTOR_MOVEMENT ---';
  const endMarker = '// --- END ACTOR_MOVEMENT ---';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  assert.ok(startIdx !== -1 && endIdx > startIdx, 'stage.js must contain ACTOR_MOVEMENT block');

  const block = src.slice(startIdx, endIdx);
  const script = `
    ${block}
    globalThis.__moveExport = { canonicalActorKey, buildWaypoints, resolveNewActorSpawn };
  `;
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(script, sandbox, { filename: 'stage.js#ACTOR_MOVEMENT' });
  return sandbox.__moveExport;
}

test('stage.js embedded unified Demo Mode models v2.5.0 4-slice polyglot ADK 2.x + MCP App workflow', () => {
  const { DEMO_DURATION, buildUnifiedDemoState } = loadUnifiedDemoStateBuilder();
  assert.equal(DEMO_DURATION, 45);

  // Phase 0: Ideate scope question + alberta.ca URL check
  const s0 = buildUnifiedDemoState(1.2, { nowMs: 1_700_000_000_000 });
  assert.equal(s0.mode, 'demo');
  assert.equal(s0.stageVariant, 'unified');
  assert.equal(s0.competition.architecture, 'polyglot_adk_mcp');
  assert.equal(s0.stageStatus.ideate.isWorking, true);
  assert.ok(s0.stageStatus.ideate.workingCount >= 2);
  assert.ok(s0.agents.every((a) => a.isDemo === true && a.projectName === 'alberta-direct'));
  assert.ok(s0.agents.some((a) => Array.isArray(a.steps) && a.steps.length > 0));

  // Phase 1b: HITL Plan Review Gate at Desk 2
  const sPlanGate = buildUnifiedDemoState(12.0, { nowMs: 1_700_000_012_000 });
  const coordPlanGate = sPlanGate.agents.find((a) => a.name === 'coordinator');
  assert.ok(coordPlanGate && coordPlanGate.status === 'grilling' && coordPlanGate.stage === 'plan');
  assert.equal(sPlanGate.competition.gate, 'plan_review_gate');
  assert.ok(sPlanGate.stageStatus.plan.artifacts.includes('docs/STATE_CONTRACT.json'));

  // Phase 2a: All 4 parallel slices working concurrently in Wave 1
  const sWave1All = buildUnifiedDemoState(16.0, { nowMs: 1_700_000_016_000 });
  assert.equal(sWave1All.competition.totalSlices, 4);
  assert.equal(sWave1All.competition.totalWaves, 1);
  assert.equal(sWave1All.competition.currentWave, 1);
  assert.equal(sWave1All.competition.parallelActive, 4);
  assert.equal(sWave1All.competition.completedSlices, 0);

  // Phase 2b: Progressive boot - FastAPI :8000 is LIVE while sibling slices continue working
  const sProgApi = buildUnifiedDemoState(19.5, { nowMs: 1_700_000_019_500 });
  const srv8000 = sProgApi.localServers.find((s) => s.port === 8000);
  assert.ok(srv8000 && srv8000.kind === 'api', 'FastAPI :8000 should boot progressively during Wave 1');
  assert.equal(sProgApi.competition.completedSlices, 1);
  assert.equal(sProgApi.competition.parallelActive, 3);

  // Phase 2c: Portal :3000 live + 3s DOM check overlap at Desk 4 while ADK :8081 finishes at Desk 3
  const sOverlap = buildUnifiedDemoState(24.5, { nowMs: 1_700_000_024_500 });
  assert.ok(sOverlap.activeStages.includes('build'));
  assert.ok(sOverlap.activeStages.includes('e2e'));
  assert.ok(sOverlap.localServers.some((s) => s.port === 3000 && s.kind === 'web'));
  assert.equal(sOverlap.competition.mcpStatus, 'pass');
  assert.equal(sOverlap.competition.completedSlices, 3);
  assert.equal(sOverlap.competition.parallelActive, 1);

  // Phase 2d: ADK :8081 live -> Interactive Testing Checkpoint with all 3 servers up
  const sCkpt = buildUnifiedDemoState(27.5, { nowMs: 1_700_000_027_500 });
  assert.equal(sCkpt.competition.gate, 'interactive_checkpoint');
  assert.ok(sCkpt.localServers.some((s) => s.port === 3000 && s.kind === 'web'));
  assert.ok(sCkpt.localServers.some((s) => s.port === 8000 && s.kind === 'api' && s.health.adkReachable === true));
  assert.ok(sCkpt.localServers.some((s) => s.port === 8081 && s.kind === 'adk'));

  // Phase 3: On-demand docs/FEEDBACK.md Polish + post-polish verification at Desk 4
  const sPolish = buildUnifiedDemoState(33.0, { nowMs: 1_700_000_033_000 });
  const uiPolish = sPolish.agents.find((a) => a.name === 'ui-polish');
  const verifier = sPolish.agents.find((a) => a.name === 'stage-demo-verifier');
  assert.ok(uiPolish && uiPolish.status === 'working' && uiPolish.stage === 'e2e');
  assert.ok(verifier && verifier.status === 'working' && verifier.stage === 'e2e');

  // Phase 4-5 finale: all 5 stages done, tokens climbed, and every ticker agent matches a crew member
  const sEnd = buildUnifiedDemoState(43.0, { nowMs: 1_700_000_043_000 });
  assert.equal(sEnd.completedStages.length, 5);
  assert.equal(sEnd.stageStatus.deck.isDone, true);
  assert.ok(sEnd.tokenUsage.total > sProgApi.tokenUsage.total);

  const agentKeys = new Set();
  for (const a of sEnd.agents) {
    agentKeys.add(String(a.name).replace(/^@+/, '').toLowerCase());
    agentKeys.add(String(a.displayName).replace(/^@+/, '').toLowerCase());
  }
  for (const ev of sEnd.ticker) {
    const key = String(ev.agent || '').replace(/^@+/, '').toLowerCase();
    assert.ok(agentKeys.has(key), `Ticker agent "${ev.agent}" must match a demo crew member for Recent Output`);
  }
});

test('stage.js actor movement hands off standby seats and walks newly spawned slice workers through doorway', () => {
  const { canonicalActorKey, resolveNewActorSpawn } = loadActorMovementHelpers();
  assert.equal(canonicalActorKey({ name: 'architect-spec-writer' }), 'agent-architect');
  assert.equal(canonicalActorKey({ name: '@demo-verifier' }), 'stage-demo-verifier');

  const layout = {
    isVertical: false,
    scale: 1,
    stage: { x: 0, y: 0, w: 800, h: 600 },
    door: {
      x: 800,
      y: 400,
      stageSide: { x: 766, y: 400 },
      coffeeSide: { x: 834, y: 400 },
    },
  };

  // 1. Standby -> Live UUID handoff starts at armchair and walks through the doorway to desk (no teleport)
  const retiredByKey = new Map([
    ['agent-architect', { x: 960, y: 310, facing: -1, seatIndex: 1 }],
  ]);
  const archSpawn = resolveNewActorSpawn({
    agent: { id: 'uuid-arch-1', name: 'architect-spec-writer' },
    onStage: true,
    targetX: 410,
    targetY: 330,
    targetFacing: 1,
    retiredByKey,
    hasSyncedOnce: true,
    doorSpawnIndex: 0,
    layout,
  });
  assert.equal(archSpawn.x, 960);
  assert.equal(archSpawn.y, 310);
  assert.equal(archSpawn.isWalking, true);
  assert.equal(archSpawn.waypoints.length, 3);
  assert.equal(archSpawn.waypoints[0].x, layout.door.coffeeSide.x);
  assert.equal(archSpawn.waypoints[0].y, layout.door.coffeeSide.y);
  assert.equal(archSpawn.waypoints[1].x, layout.door.stageSide.x);
  assert.equal(archSpawn.waypoints[1].y, layout.door.stageSide.y);
  assert.equal(archSpawn.waypoints[2].x, 410);
  assert.equal(archSpawn.waypoints[2].y, 330);

  // 2. Brand-new parallel slice worker spawns on coffee-shop doorway side and walks onto Desk 3
  const sliceSpawn = resolveNewActorSpawn({
    agent: { id: 'workflow:slice-1-fastapi_state', name: 'slice-1-fastapi_state' },
    onStage: true,
    targetX: 620,
    targetY: 330,
    targetFacing: -1,
    retiredByKey: new Map(),
    hasSyncedOnce: true,
    doorSpawnIndex: 0,
    layout,
  });
  assert.ok(sliceSpawn.x > layout.stage.w, 'New on-stage worker should start in Cocoa & Code doorway');
  assert.equal(sliceSpawn.isWalking, true);
  assert.equal(sliceSpawn.waypoints.length, 3);
  assert.equal(sliceSpawn.waypoints[2].x, 620);
  assert.equal(sliceSpawn.waypoints[2].y, 330);
});

test('index.html does not require an external demo_state.js route (works without sidecar restart)', () => {
  const htmlSrc = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.doesNotMatch(htmlSrc, /demo_state\.js/);
  assert.match(htmlSrc, /Polish &amp; QA/);
});

test('Demo Mode exposes live-evolving Value Stream Mapping telemetry and modal UI hooks', () => {
  const { buildUnifiedDemoState } = loadUnifiedDemoStateBuilder();
  const sIdeate = buildUnifiedDemoState(2.0, { nowMs: 1_700_000_002_000 });
  const sPlan = buildUnifiedDemoState(10.0, { nowMs: 1_700_000_010_000 });
  const sBuild = buildUnifiedDemoState(20.0, { nowMs: 1_700_000_020_000 });
  const sDone = buildUnifiedDemoState(35.0, { nowMs: 1_700_000_035_000 });

  assert.equal(sIdeate.valueStream.status, 'researching');
  assert.equal(sPlan.valueStream.status, 'locked');
  assert.equal(sBuild.valueStream.status, 'building');
  assert.equal(sDone.valueStream.status, 'verified');

  assert.equal(sDone.valueStream.as_is.touch_minutes, 95);
  assert.equal(sDone.valueStream.to_be.touch_minutes, 4);
  assert.equal(sDone.valueStream.as_is.wait_days, 28);
  assert.equal(sDone.valueStream.to_be.wait_days, 0);
  assert.equal(sDone.valueStream.savings.statutory_guardrails_preserved, 2);
  assert.equal(sDone.valueStream.steps.length, 4);

  const htmlSrc = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const stageSrc = fs.readFileSync(path.join(__dirname, 'stage.js'), 'utf8');
  assert.match(htmlSrc, /id="vsm-progress-pill"/);
  assert.match(htmlSrc, /id="vsm-modal"/);
  assert.match(htmlSrc, /id="vsm-paper-toggle"/);
  assert.match(stageSrc, /function renderVsmModal\(/);
  assert.match(stageSrc, /function openVsmModal\(/);
});
