(() => {
  'use strict';

  function getSidecarSearch(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return '';
    if (
      typeof win.__ANTIGRAVITY_SIDECAR_SEARCH__ === 'string' &&
      win.__ANTIGRAVITY_SIDECAR_SEARCH__.length > 0
    ) {
      return win.__ANTIGRAVITY_SIDECAR_SEARCH__;
    }
    return typeof win.location?.search === 'string' ? win.location.search : '';
  }

  function getSidecarSearchParams(win = typeof window !== 'undefined' ? window : null) {
    const raw = getSidecarSearch(win);
    return new URLSearchParams(raw.startsWith('?') ? raw : `?${raw}`);
  }

  function detectViewMode(win = typeof window !== 'undefined' ? window : null) {
    const params = getSidecarSearchParams(win);
    const view = (params.get('view') || '').trim().toLowerCase();
    const mode = (params.get('mode') || '').trim().toLowerCase();
    if (view === 'aux' || view === 'aux_pane' || view === 'auxpane') {
      return 'aux_pane';
    }
    if (mode === 'projector' || view === 'sidebar' || view === 'full') {
      return 'sidebar';
    }
    return 'aux_pane';
  }

  function isEmbeddedInHost(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return false;
    try {
      return Boolean(win.parent && win.parent !== win && typeof win.parent.postMessage === 'function');
    } catch {
      return false;
    }
  }

  function canToggleConversation(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return false;
    if (typeof win.sidecar?.ui?.toggleConversation === 'function') return true;
    return isEmbeddedInHost(win);
  }

  function buildToggleConversationOptions(mode) {
    if (mode === 'sidebar') {
      return { split: 'right', replace: true };
    }
    return null;
  }

  function openConversation(conversationId, win = typeof window !== 'undefined' ? window : null) {
    const convId = typeof conversationId === 'string' ? conversationId.trim() : '';
    if (!convId || !win) {
      return { opened: false, mode: 'aux_pane', conversationId: convId, options: null };
    }

    const mode = detectViewMode(win);
    const options = buildToggleConversationOptions(mode);

    try {
      if (typeof win.sidecar?.ui?.toggleConversation === 'function') {
        if (options) {
          win.sidecar.ui.toggleConversation(convId, options);
        } else {
          win.sidecar.ui.toggleConversation(convId);
        }
        return { opened: true, via: 'sidecar.ui', mode, conversationId: convId, options };
      }

      if (isEmbeddedInHost(win)) {
        const payload = options ? { conversationId: convId, ...options } : { conversationId: convId };
        win.parent.postMessage({ type: 'toggle-conversation', payload }, '*');
        return { opened: true, via: 'postMessage', mode, conversationId: convId, options };
      }
    } catch {
      return { opened: false, via: 'error', mode, conversationId: convId, options };
    }

    return { opened: false, via: 'none', mode, conversationId: convId, options };
  }

  function closeConversation(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return { closed: false, via: 'none' };

    try {
      if (typeof win.sidecar?.ui?.closeConversation === 'function') {
        win.sidecar.ui.closeConversation();
        return { closed: true, via: 'sidecar.ui' };
      }

      if (isEmbeddedInHost(win)) {
        win.parent.postMessage({ type: 'close-conversation' }, '*');
        return { closed: true, via: 'postMessage' };
      }
    } catch {
      return { closed: false, via: 'error' };
    }

    return { closed: false, via: 'none' };
  }

  const bridgeApi = {
    getSidecarSearch,
    getSidecarSearchParams,
    detectViewMode,
    isEmbeddedInHost,
    canToggleConversation,
    buildToggleConversationOptions,
    openConversation,
    closeConversation,
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.VibeStageConversationBridge = bridgeApi;
  }
})();
