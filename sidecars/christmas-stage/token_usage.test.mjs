import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  attachTokenUsage,
  clearTranscriptTokenCache,
  readTranscriptTokenUsage,
} from './token_usage.mjs';

test('readTranscriptTokenUsage sums input, cache_read, and output tokens across PLANNER_RESPONSE lines', () => {
  clearTranscriptTokenCache();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-token-test-'));
  try {
    const file = path.join(tmpDir, 'transcript.jsonl');
    const lines = [
      JSON.stringify({ type: 'USER_INPUT', content: 'hello' }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        input_tokens: 12000,
        cache_read_tokens: 0,
        output_tokens: 450,
      }),
      JSON.stringify({ type: 'GENERIC', content: 'tool result' }),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        input_tokens: 2500,
        cache_read_tokens: 11000,
        output_tokens: 350,
      }),
      '{"truncated_incomplete_line":',
    ];
    fs.writeFileSync(file, lines.join('\n'), 'utf8');

    const usage = readTranscriptTokenUsage(file);
    assert.deepEqual(usage, {
      input: 14500,
      cacheRead: 11000,
      output: 800,
      total: 26300,
      turns: 2,
    });

    // Cached read returns identical values
    const cached = readTranscriptTokenUsage(file);
    assert.deepEqual(cached, usage);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('attachTokenUsage resolves brainRoots transcripts, attaches per-agent tokens, and deduplicates running total', () => {
  clearTranscriptTokenCache();
  const brainRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-brain-test-'));
  try {
    const convA = 'conv-coord-1';
    const convB = 'conv-sub-2';
    const dirA = path.join(brainRoot, convA, '.system_generated', 'logs');
    const dirB = path.join(brainRoot, convB, '.system_generated', 'logs');
    fs.mkdirSync(dirA, { recursive: true });
    fs.mkdirSync(dirB, { recursive: true });

    fs.writeFileSync(
      path.join(dirA, 'transcript.jsonl'),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        input_tokens: 5000,
        cache_read_tokens: 15000,
        output_tokens: 500,
      }) + '\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(dirB, 'transcript.jsonl'),
      JSON.stringify({
        type: 'PLANNER_RESPONSE',
        input_tokens: 1000,
        cache_read_tokens: 2000,
        output_tokens: 250,
      }) + '\n',
      'utf8',
    );

    const agents = [
      {
        id: convA,
        conversationId: convA,
        name: 'coordinator',
        displayName: '@coordinator',
        role: 'coordinator',
        stage: 'build',
        status: 'working',
        isStandby: false,
      },
      {
        id: convB,
        conversationId: convB,
        name: 'agent-architect',
        displayName: 'agent-architect',
        role: 'subagent',
        stage: 'plan',
        status: 'done',
        isStandby: false,
      },
      {
        id: 'standby-slice-1-fastapi_state',
        conversationId: null,
        name: 'slice-1-fastapi_state',
        displayName: '@slice-1-backend',
        role: 'worker',
        stage: 'build',
        status: 'idle',
        isStandby: true,
      },
    ];

    const summary = attachTokenUsage(agents, [brainRoot]);
    assert.equal(summary.total, 23750);
    assert.equal(summary.input, 6000);
    assert.equal(summary.cacheRead, 17000);
    assert.equal(summary.output, 750);
    assert.equal(summary.turns, 2);
    assert.equal(summary.byAgent.length, 2);
    assert.equal(summary.byAgent[0].displayName, '@coordinator');
    assert.equal(summary.byAgent[0].total, 20500);
    assert.equal(summary.byAgent[1].displayName, 'agent-architect');
    assert.equal(summary.byAgent[1].total, 3250);
    assert.equal(agents[2].tokens, null);
  } finally {
    fs.rmSync(brainRoot, { recursive: true, force: true });
  }
});

test('stage.js pollLiveState preserves data.tokenUsage in appState.liveData', () => {
  const stageSrc = fs.readFileSync(
    new URL('./stage.js', import.meta.url),
    'utf8',
  );
  const pollIdx = stageSrc.indexOf('async function pollLiveState()');
  assert.ok(pollIdx > 0, 'pollLiveState must exist');
  const pollBlock = stageSrc.slice(pollIdx, pollIdx + 2500);
  assert.match(pollBlock, /tokenUsage\s*:/, 'pollLiveState must copy tokenUsage onto appState.liveData');
  assert.match(pollBlock, /data\.tokenUsage/, 'pollLiveState must read data.tokenUsage from /api/state');
});
