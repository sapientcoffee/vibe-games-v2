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

test('stage.js embedded unified Demo Mode models all 5 stages, 5-way rubric-judge, and live-parity telemetry', () => {
  const { DEMO_DURATION, buildUnifiedDemoState } = loadUnifiedDemoStateBuilder();
  assert.equal(DEMO_DURATION, 45);

  // Phase 0: Ideate grilling + citations
  const s0 = buildUnifiedDemoState(1.2, { nowMs: 1_700_000_000_000 });
  assert.equal(s0.mode, 'demo');
  assert.equal(s0.stageVariant, 'unified');
  assert.equal(s0.competition.architecture, 'nextjs_genai');
  assert.equal(s0.stageStatus.ideate.isWorking, true);
  assert.ok(s0.stageStatus.ideate.workingCount >= 2);
  assert.ok(s0.agents.every((a) => a.isDemo === true && a.projectName === 'alberta-life-hub'));
  assert.ok(s0.agents.some((a) => Array.isArray(a.steps) && a.steps.length > 0));

  // Phase 1b: 5-way parallel rubric-judge Plan Review at Desk 2
  const sPlanReview = buildUnifiedDemoState(12.5, { nowMs: 1_700_000_012_500 });
  const judgePlan = sPlanReview.agents.find((a) => a.name === 'rubric-judge');
  assert.ok(judgePlan && judgePlan.status === 'working' && judgePlan.stage === 'plan');

  // Phase 2a: Wave 1 parallel slices (slice-1 live on :3000 while slice-2 & slice-3 still running in parallel)
  const s2a = buildUnifiedDemoState(19.0, { nowMs: 1_700_000_019_000 });
  const srv3000Mock = s2a.localServers.find((s) => s.port === 3000);
  assert.ok(srv3000Mock, 'Next.js :3000 should be live during Wave 1');
  assert.equal(srv3000Mock.health.liveReady, false);
  assert.equal(s2a.competition.totalSlices, 4);
  assert.equal(s2a.competition.totalWaves, 2);
  assert.equal(s2a.competition.currentWave, 1);
  assert.equal(s2a.competition.completedSlices, 1);
  assert.equal(s2a.competition.parallelActive, 2);
  assert.equal(s2a.competition.slices.length, 4);

  // Phase 2b: Wave 2 serial integration + multi-desk overlap (Desk 3 build + Desk 4 e2e active simultaneously)
  const sOverlap = buildUnifiedDemoState(23.5, { nowMs: 1_700_000_023_500 });
  assert.ok(sOverlap.activeStages.includes('build'));
  assert.ok(sOverlap.activeStages.includes('e2e'));
  assert.equal(sOverlap.competition.currentWave, 2);
  assert.equal(sOverlap.competition.completedSlices, 3);
  assert.equal(sOverlap.competition.parallelActive, 1);
  assert.ok(sOverlap.logSummary.doneSteps.length > 0);
  assert.ok(sOverlap.logSummary.inProgressSteps.length > 0);

  // Phase 2c: Track B joins and hot-enables Live Gemini toggle on :3000
  const s2c = buildUnifiedDemoState(26.5, { nowMs: 1_700_000_026_500 });
  const srv3000Live = s2c.localServers.find((s) => s.port === 3000);
  assert.ok(srv3000Live && srv3000Live.health.liveReady === true);
  assert.equal(srv3000Live.health.modelId, 'gemini-4-neon');

  // Phase 3: 6-way parallel ui-auditor + 5x rubric-judge Implementation Review
  const sAudit = buildUnifiedDemoState(30.0, { nowMs: 1_700_000_030_000 });
  const judgeAudit = sAudit.agents.find((a) => a.name === 'rubric-judge');
  const uiAudit = sAudit.agents.find((a) => a.name === 'ui-auditor');
  assert.ok(judgeAudit && judgeAudit.status === 'working' && judgeAudit.stage === 'e2e');
  assert.ok(uiAudit && uiAudit.status === 'working' && uiAudit.stage === 'e2e');

  // Phase 4 finale: all 5 stages done, tokens climbed, and every ticker agent matches a crew member
  const sEnd = buildUnifiedDemoState(43.0, { nowMs: 1_700_000_043_000 });
  assert.equal(sEnd.completedStages.length, 5);
  assert.equal(sEnd.stageStatus.deck.isDone, true);
  assert.ok(sEnd.stageStatus.deck.artifacts.includes('docs/DEMO_SCRIPT.md'));
  assert.ok(sEnd.tokenUsage.total > s2a.tokenUsage.total);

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

test('index.html does not require an external demo_state.js route (works without sidecar restart)', () => {
  const htmlSrc = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.doesNotMatch(htmlSrc, /demo_state\.js/);
});
