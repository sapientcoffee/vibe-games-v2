import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const bridgeSource = fs.readFileSync(path.join(__dirname, 'conversation_bridge.js'), 'utf8');
const serverSource = fs.readFileSync(path.join(__dirname, 'server.mjs'), 'utf8');
const sidecarManifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'sidecar.json'), 'utf8'));

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadBridge() {
  const sandbox = { URLSearchParams, globalThis: {} };
  vm.runInNewContext(bridgeSource, sandbox);
  return sandbox.globalThis.VibeStageConversationBridge;
}

function createMockWindow({ search = '', sidecarSearch = undefined, embedded = true, sidecar = null } = {}) {
  const posted = [];
  const win = {
    location: { search },
    sidecar,
  };
  if (sidecarSearch !== undefined) {
    win.__ANTIGRAVITY_SIDECAR_SEARCH__ = sidecarSearch;
  }
  win.parent = embedded
    ? {
        postMessage(message, targetOrigin) {
          posted.push({ message, targetOrigin });
        },
      }
    : win;
  return { win, posted };
}

test('sidecar.json declares both full-page sidebar and aux pane views', () => {
  assert.equal(sidecarManifest.has_web_ui, true);
  const views = sidecarManifest.ui_config?.views || [];
  const sidebarView = views.find((v) => v.entrypoint === 'SIDECAR_UI_ENTRYPOINT_SIDEBAR');
  const auxView = views.find((v) => v.entrypoint === 'SIDECAR_UI_ENTRYPOINT_AUX_PANE');
  assert.ok(sidebarView, 'SIDECAR_UI_ENTRYPOINT_SIDEBAR view must exist');
  assert.ok(auxView, 'SIDECAR_UI_ENTRYPOINT_AUX_PANE view must exist');
  assert.equal(sidebarView.path, '/?mode=projector');
  assert.equal(auxView.path, '/');
});

test('full-page sidebar mode calls toggleConversation with string split:"right" and replace:true', () => {
  const bridge = loadBridge();
  const calls = [];
  const { win } = createMockWindow({
    search: '?mode=projector',
    sidecar: {
      ui: {
        toggleConversation(...args) {
          calls.push(args);
        },
      },
    },
  });

  const res1 = bridge.openConversation('conv-main-123', win);
  const res2 = bridge.openConversation('conv-subagent-456', win);

  assert.equal(res1.opened, true);
  assert.equal(res1.mode, 'sidebar');
  assert.equal(res2.opened, true);
  assert.equal(calls.length, 2);
  assert.deepEqual(plain(calls[0]), ['conv-main-123', { split: 'right', replace: true }]);
  assert.deepEqual(plain(calls[1]), ['conv-subagent-456', { split: 'right', replace: true }]);
  assert.equal(typeof calls[0][1].split, 'string');
  assert.notEqual(calls[0][1].split, true);
});

test('full-page sidebar mode via SafeContentFrame __ANTIGRAVITY_SIDECAR_SEARCH__ posts exact payload', () => {
  const bridge = loadBridge();
  const { win, posted } = createMockWindow({
    search: '',
    sidecarSearch: '?mode=projector',
    embedded: true,
    sidecar: null,
  });

  assert.equal(bridge.detectViewMode(win), 'sidebar');
  const res = bridge.openConversation('conv-sub-789', win);

  assert.equal(res.opened, true);
  assert.equal(res.via, 'postMessage');
  assert.equal(posted.length, 1);
  assert.deepEqual(plain(posted[0].message), {
    type: 'toggle-conversation',
    payload: {
      conversationId: 'conv-sub-789',
      split: 'right',
      replace: true,
    },
  });
});

test('AuxPane mode omits split option in both sidecar.ui and postMessage fallback', () => {
  const bridge = loadBridge();

  const calls = [];
  const { win: winUi } = createMockWindow({
    search: '/',
    sidecarSearch: '?view=aux',
    sidecar: {
      ui: {
        toggleConversation(...args) {
          calls.push(args);
        },
      },
    },
  });

  const resUi = bridge.openConversation('conv-aux-1', winUi);
  assert.equal(resUi.opened, true);
  assert.equal(resUi.mode, 'aux_pane');
  assert.deepEqual(calls, [['conv-aux-1']]);

  const { win: winPost, posted } = createMockWindow({
    search: '',
    embedded: true,
    sidecar: null,
  });

  const resPost = bridge.openConversation('conv-aux-2', winPost);
  assert.equal(resPost.opened, true);
  assert.equal(resPost.mode, 'aux_pane');
  assert.equal(posted.length, 1);
  assert.deepEqual(plain(posted[0].message), {
    type: 'toggle-conversation',
    payload: { conversationId: 'conv-aux-2' },
  });
  assert.equal('split' in posted[0].message.payload, false);
});

test('closeConversation invokes sidecar.ui.closeConversation or posts close-conversation', () => {
  const bridge = loadBridge();

  let closedViaUi = false;
  const { win: winUi } = createMockWindow({
    search: '?mode=projector',
    sidecar: {
      ui: {
        closeConversation() {
          closedViaUi = true;
        },
      },
    },
  });
  assert.equal(bridge.closeConversation(winUi).closed, true);
  assert.equal(closedViaUi, true);

  const { win: winPost, posted } = createMockWindow({
    search: '?mode=projector',
    embedded: true,
    sidecar: null,
  });
  assert.equal(bridge.closeConversation(winPost).closed, true);
  assert.deepEqual(plain(posted[0].message), { type: 'close-conversation' });
});

test('server.mjs PRELOAD_SHIM forwards toggleConversation options and closeConversation', () => {
  const match = serverSource.match(/const PRELOAD_SHIM = `([\s\S]*?)`;/);
  assert.ok(match, 'PRELOAD_SHIM template literal should exist in server.mjs');
  const shimCode = match[1];

  const { win, posted } = createMockWindow({ embedded: true, sidecar: null });
  vm.runInNewContext(shimCode, { window: win });

  assert.equal(typeof win.sidecar?.ui?.toggleConversation, 'function');
  assert.equal(typeof win.sidecar?.ui?.closeConversation, 'function');

  win.sidecar.ui.toggleConversation('conv-shim-1', { split: 'right', replace: true });
  win.sidecar.ui.toggleConversation('conv-shim-2');
  win.sidecar.ui.closeConversation();

  assert.deepEqual(
    plain(posted.map((p) => p.message)),
    [
      {
        type: 'toggle-conversation',
        payload: { conversationId: 'conv-shim-1', split: 'right', replace: true },
      },
      {
        type: 'toggle-conversation',
        payload: { conversationId: 'conv-shim-2' },
      },
      {
        type: 'close-conversation',
      },
    ],
  );
});
