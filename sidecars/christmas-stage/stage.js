(() => {
  'use strict';

  // ---------- Constants & Stage Metadata (Single Unified 5-Stage Pipeline) ----------
  const STAGES = [
    { id: 'ideate', label: 'Ideate', deskLabel: '1. Ideate', index: 1 },
    { id: 'plan', label: 'Plan', deskLabel: '2. Plan', index: 2 },
    { id: 'build', label: 'Build', deskLabel: '3. Build', index: 3 },
    { id: 'e2e', label: 'Polish & QA', deskLabel: '4. Polish & QA', index: 4 },
    { id: 'deck', label: 'Demo Ready', deskLabel: '5. Demo Ready', index: 5 },
  ];

  const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));

  function getStageMeta(state, stageId) {
    const id = STAGE_MAP[stageId] ? stageId : 'ideate';
    if (Array.isArray(state?.stages)) {
      const custom = state.stages.find((s) => s && s.id === id);
      if (custom && custom.label && custom.deskLabel) {
        return custom;
      }
    }
    return STAGE_MAP[id];
  }

  function isOnStageStatus(status) {
    return status === 'working' || status === 'grilling';
  }

  const DEFAULT_STANDBY_CREW = [
    {
      id: 'standby-coordinator',
      conversationId: null,
      name: 'coordinator',
      displayName: '@coordinator',
      role: 'coordinator',
      model: 'antigravity',
      stage: 'ideate',
      status: 'idle',
      activity: 'Sipping peppermint mocha by the hearth',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-agent-architect',
      conversationId: null,
      name: 'agent-architect',
      displayName: 'agent-architect',
      role: 'subagent',
      model: 'antigravity',
      stage: 'plan',
      status: 'idle',
      activity: 'Drafting SPEC.md & STATE_CONTRACT',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-slice-1-fastapi_state',
      conversationId: null,
      name: 'slice-1-fastapi_state',
      displayName: '@slice-1-backend',
      role: 'worker',
      model: 'antigravity',
      stage: 'build',
      status: 'idle',
      activity: 'Ready to spin up FastAPI :8000',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-slice-2-adk_agent',
      conversationId: null,
      name: 'slice-2-adk_agent',
      displayName: '@slice-2-adk',
      role: 'worker',
      model: 'antigravity',
      stage: 'build',
      status: 'idle',
      activity: 'Ready to build ADK 2.x :8081',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-slice-3-citizen_portal',
      conversationId: null,
      name: 'slice-3-citizen_portal',
      displayName: '@slice-3-portal',
      role: 'worker',
      model: 'antigravity',
      stage: 'build',
      status: 'idle',
      activity: 'Ready to craft GoA Portal :3000',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-slice-4-mcp_app_plugin',
      conversationId: null,
      name: 'slice-4-mcp_app_plugin',
      displayName: '@slice-4-mcp',
      role: 'worker',
      model: 'antigravity',
      stage: 'build',
      status: 'idle',
      activity: 'Ready to bundle MCP App ui://',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
  ];

  // ---------- DOM References ----------
  const canvas = document.getElementById('stage-canvas');
  const viewport = document.getElementById('stage-viewport');
  const ctx = canvas.getContext('2d');

  const modeBadgeEl = document.getElementById('mode-badge');
  const projectPinWrapEl = document.getElementById('project-pin-wrap');
  const btnProjectFilter = document.getElementById('btn-project-filter');
  const projectFilterLabelEl = document.getElementById('project-filter-label');
  const projectFilterPopoverEl = document.getElementById('project-filter-popover');
  const btnFilterAll = document.getElementById('btn-filter-all');
  const filterScopeSummaryEl = document.getElementById('filter-scope-summary');
  const projectFilterListEl = document.getElementById('project-filter-list');
  const pinPathBarEl = document.getElementById('pin-path-bar');
  const pinPathInputEl = document.getElementById('pin-path-input');
  const btnFilterAdd = document.getElementById('btn-filter-add');
  const pinPathErrorEl = document.getElementById('pin-path-error');
  const swarmTagEl = document.getElementById('swarm-tag');
  const counterEl = document.getElementById('stage-counter');
  const stagePillsEl = document.getElementById('stage-pills');
  const localServersStripEl = document.getElementById('local-servers-strip');
  const sliceProgressPillEl = document.getElementById('slice-progress-pill');
  const vsmProgressPillEl = document.getElementById('vsm-progress-pill');
  const vsmModalEl = document.getElementById('vsm-modal');
  const vsmModalCloseEl = document.getElementById('vsm-modal-close');
  const vsmModalBadgeEl = document.getElementById('vsm-modal-badge');
  const vsmSummaryBannerEl = document.getElementById('vsm-summary-banner');
  const vsmKpiGridEl = document.getElementById('vsm-kpi-grid');
  const vsmPaperToggleEl = document.getElementById('vsm-paper-toggle');
  const vsmSawtoothWrapEl = document.getElementById('vsm-sawtooth-wrap');
  const vsmStepsTbodyEl = document.getElementById('vsm-steps-tbody');
  const vsmBottleneckNoteEl = document.getElementById('vsm-bottleneck-note');
  const stageProgressEl = document.getElementById('stage-progress');
  const btnStopwatch = document.getElementById('btn-stopwatch');
  const stopwatchTimeEl = document.getElementById('stopwatch-time');
  const btnStopwatchReset = document.getElementById('btn-stopwatch-reset');
  const btnDemo = document.getElementById('btn-demo');
  const btnStandby = document.getElementById('btn-standby');
  const btnSnow = document.getElementById('btn-snow');
  const btnSketch = document.getElementById('btn-sketch');
  const btnCloseChatTop = document.getElementById('btn-close-chat-top');
  const sketchBoilEl = document.getElementById('sketch-boil-turbulence');

  const tickerStageEl = document.getElementById('ticker-stage');
  const tickerAgentEl = document.getElementById('ticker-agent');
  const tickerTextEl = document.getElementById('ticker-text');
  const tickerTimeEl = document.getElementById('ticker-time');

  const appShellEl = document.querySelector('.app-shell');
  const topBarEl = document.querySelector('.top-bar');
  const activityDockEl = document.getElementById('activity-dock');
  const dockResizeHandleEl = document.getElementById('dock-resize-handle');
  const activityLogDrawerEl = document.getElementById('activity-log-drawer');
  const liveTickerBarEl = document.getElementById('live-ticker-bar');
  const btnLogToggle = document.getElementById('btn-log-toggle');
  const logToggleCountEl = document.getElementById('log-toggle-count');
  const logSummaryMetaEl = document.getElementById('log-summary-meta');
  const btnLogSize = document.getElementById('btn-log-size');
  const logTabEls = Array.from(document.querySelectorAll('.log-tab'));
  const logCountAllEl = document.getElementById('log-count-all');
  const logCountLiveEl = document.getElementById('log-count-live');
  const logCountDoneEl = document.getElementById('log-count-done');
  const logHighlightsEl = document.getElementById('log-highlights');
  const logEntriesListEl = document.getElementById('log-entries-list');

  const drawerEl = document.getElementById('inspect-drawer');
  const drawerCloseEl = document.getElementById('drawer-close');
  const drawerAvatarEl = document.getElementById('drawer-avatar');
  const drawerNameEl = document.getElementById('drawer-name');
  const drawerRoleEl = document.getElementById('drawer-role');
  const drawerModelEl = document.getElementById('drawer-model');
  const drawerStatusEl = document.getElementById('drawer-status');
  const drawerStageEl = document.getElementById('drawer-stage');
  const drawerProjectEl = document.getElementById('drawer-project');
  const drawerConvEl = document.getElementById('drawer-conv');
  const drawerActivityLabelEl = document.getElementById('drawer-activity-label');
  const drawerActivityEl = document.getElementById('drawer-activity');
  const drawerToolEl = document.getElementById('drawer-tool');
  const drawerStepsEl = document.getElementById('drawer-steps');
  const drawerOutputBoxEl = document.getElementById('drawer-output-box');
  const drawerOutputListEl = document.getElementById('drawer-output-list');
  const btnOpenConv = document.getElementById('btn-open-conv');
  const btnCloseConv = document.getElementById('btn-close-conv');
  const btnOpenServer = document.getElementById('btn-open-server');
  const btnCopyServer = document.getElementById('btn-copy-server');

  const whiteboardModalEl = document.getElementById('whiteboard-modal');
  const whiteboardModalCloseEl = document.getElementById('whiteboard-modal-close');
  const whiteboardModalStageEl = document.getElementById('whiteboard-modal-stage');
  const whiteboardModalImgEl = document.getElementById('whiteboard-modal-img');
  const btnWbZoomOut = document.getElementById('btn-wb-zoom-out');
  const btnWbZoomReset = document.getElementById('btn-wb-zoom-reset');
  const btnWbZoomIn = document.getElementById('btn-wb-zoom-in');

  // Preload dry-erase marker sketch for the workshop whiteboard & large lightbox
  const WHITEBOARD_SKETCH_ASSET = {
    src: './whiteboard-sketch.png',
    img: null,
    loaded: false,
    failed: false,
  };

  if (typeof Image === 'function') {
    const img = new Image();
    img.decoding = 'async';
    img.addEventListener('load', () => {
      WHITEBOARD_SKETCH_ASSET.loaded = true;
      WHITEBOARD_SKETCH_ASSET.failed = false;
    });
    img.addEventListener('error', () => {
      WHITEBOARD_SKETCH_ASSET.loaded = false;
      WHITEBOARD_SKETCH_ASSET.failed = true;
    });
    img.src = WHITEBOARD_SKETCH_ASSET.src;
    WHITEBOARD_SKETCH_ASSET.img = img;
  }

  // ---------- URL Params & App State ----------
  const conversationBridge = window.VibeStageConversationBridge || null;
  const params = conversationBridge
    ? conversationBridge.getSidecarSearchParams(window)
    : new URLSearchParams(window.__ANTIGRAVITY_SIDECAR_SEARCH__ || window.location.search);
  const urlConv = params.get('conv') || '';
  const urlProject = (params.get('project') || '').trim();
  const urlProjects = (params.get('projects') || '').trim();
  const urlFilter = (params.get('filter') || '').trim().toLowerCase();
  const viewMode = conversationBridge
    ? conversationBridge.detectViewMode(window)
    : params.get('mode') === 'projector'
      ? 'sidebar'
      : 'aux_pane';
  const isProjector = viewMode === 'sidebar';
  if (isProjector) {
    document.body.classList.add('projector-mode');
  }

  // Auto-detect whether the host IDE / sidecar injected a Light or Dark theme
  // so pills, badges, buttons, and drawers always maintain WCAG-AA contrast.
  const urlTheme = (params.get('theme') || '').trim().toLowerCase();
  function parseColorLuminance(colorStr) {
    if (!colorStr || colorStr === 'transparent') return null;
    const rgbMatch = colorStr.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
    if (rgbMatch) {
      const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
      if (alpha === 0) return null;
      const r = Number(rgbMatch[1]) / 255;
      const g = Number(rgbMatch[2]) / 255;
      const b = Number(rgbMatch[3]) / 255;
      return 0.299 * r + 0.587 * g + 0.114 * b;
    }
    const srgbMatch = colorStr.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
    if (srgbMatch) {
      const alpha = srgbMatch[4] !== undefined ? Number(srgbMatch[4]) : 1;
      if (alpha === 0) return null;
      return 0.299 * Number(srgbMatch[1]) + 0.587 * Number(srgbMatch[2]) + 0.114 * Number(srgbMatch[3]);
    }
    const oklchMatch = colorStr.match(/oklch\(\s*([\d.]+)(%?)/i);
    if (oklchMatch) {
      const val = Number(oklchMatch[1]);
      return oklchMatch[2] === '%' ? val / 100 : val;
    }
    return null;
  }

  function detectHostTheme() {
    if (urlTheme === 'light' || urlTheme === 'dark') return urlTheme;
    try {
      const rootEl = document.documentElement;
      const rootStyle = window.getComputedStyle(rootEl);
      const lum = parseColorLuminance(rootStyle.backgroundColor);
      if (lum !== null) {
        return lum > 0.55 ? 'light' : 'dark';
      }
      const attrTheme = (rootEl.getAttribute('data-theme') || '').toLowerCase();
      if (attrTheme === 'light' || rootEl.classList.contains('light')) return 'light';
      if (attrTheme === 'dark' || rootEl.classList.contains('dark')) return 'dark';
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
    } catch (_) {
      // Fall back to dark default
    }
    return 'dark';
  }

  function syncHostTheme() {
    const theme = detectHostTheme();
    if (document.documentElement.getAttribute('data-stage-theme') !== theme) {
      document.documentElement.setAttribute('data-stage-theme', theme);
    }
  }

  syncHostTheme();
  if (typeof MutationObserver !== 'undefined') {
    const themeObserver = new MutationObserver(() => syncHostTheme());
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-theme'],
    });
  }
  if (window.matchMedia) {
    const lightMq = window.matchMedia('(prefers-color-scheme: light)');
    if (typeof lightMq.addEventListener === 'function') {
      lightMq.addEventListener('change', syncHostTheme);
    }
  }
  window.addEventListener('load', syncHostTheme);
  window.setTimeout(syncHostTheme, 250);

  const SKETCH_STORAGE_KEY = 'vibe-christmas-stage-sketch';
  const LOGS_OPEN_STORAGE_KEY = 'vibe-christmas-stage-logs-open';
  const LOGS_TALL_STORAGE_KEY = 'vibe-christmas-stage-logs-tall';
  const LOGS_HEIGHT_STORAGE_KEY = 'vibe-christmas-stage-logs-height';
  const LOG_DRAWER_MIN_HEIGHT = 68;
  const LOG_DRAWER_COLLAPSE_THRESHOLD = 36;
  const LOG_DRAWER_EXPAND_THRESHOLD = 24;
  const LOG_DRAWER_TALL_THRESHOLD = 210;
  const urlStyle = (params.get('style') || '').toLowerCase();
  let initialSketchMode = urlStyle === 'sketch';
  if (!urlStyle) {
    try {
      initialSketchMode = window.localStorage.getItem(SKETCH_STORAGE_KEY) === '1';
    } catch (_) {
      initialSketchMode = false;
    }
  }

  const urlLogs = (params.get('logs') || '').toLowerCase();
  let initialLogsOpen = !isProjector;
  if (urlLogs === '1' || urlLogs === 'true' || urlLogs === 'open') {
    initialLogsOpen = true;
  } else if (urlLogs === '0' || urlLogs === 'false' || urlLogs === 'closed') {
    initialLogsOpen = false;
  } else {
    try {
      const storedOpen = window.localStorage.getItem(LOGS_OPEN_STORAGE_KEY);
      if (storedOpen === '1') initialLogsOpen = true;
      else if (storedOpen === '0') initialLogsOpen = false;
    } catch (_) {
      // Keep default
    }
  }

  let initialLogsTall = false;
  try {
    initialLogsTall = window.localStorage.getItem(LOGS_TALL_STORAGE_KEY) === '1';
  } catch (_) {
    initialLogsTall = false;
  }

  let initialLogsHeight = null;
  try {
    const rawLogsHeight = window.localStorage.getItem(LOGS_HEIGHT_STORAGE_KEY);
    if (rawLogsHeight !== null && rawLogsHeight !== '') {
      const parsedHeight = Number.parseInt(rawLogsHeight, 10);
      if (Number.isFinite(parsedHeight) && parsedHeight >= LOG_DRAWER_MIN_HEIGHT) {
        initialLogsHeight = parsedHeight;
        initialLogsTall = parsedHeight >= LOG_DRAWER_TALL_THRESHOLD;
      }
    }
  } catch (_) {
    initialLogsHeight = null;
  }

  const appState = {
    demoMode: params.get('demo') === '1',
    stopwatchRunning: false,
    stopwatchElapsedMs: 0,
    stopwatchLastTickMs: 0,
    showStandby: true,
    snowEnabled: true,
    sketchMode: initialSketchMode,
    logsOpen: initialLogsOpen,
    logsTall: initialLogsTall,
    logsHeight: initialLogsHeight,
    isResizingDock: false,
    logTab: 'all',
    lastLogRenderKey: '',
    lastServersRenderKey: '',
    projectOverride: urlProject,
    projectsOverride: urlProjects,
    filterOverride: urlFilter,
    lastProjectListKey: '',
    lastBoilSeed: 1,
    demoElapsed: 0,
    lastDemoPhase: -1,
    lastDemoStage: 'ideate',
    liveData: {
      mode: 'standby',
      updatedAt: new Date().toISOString(),
      filterMode: 'all',
      selectedProjects: [],
      projectRoot: null,
      projectName: '',
      pinSource: 'all',
      conversationCount: 0,
      projects: [],
      swarmTitle: '',
      currentStage: 'ideate',
      completedStages: [],
      activeStages: [],
      stageStatus: null,
      competition: null,
      localServers: [],
      stages: STAGES,
      stageVariant: 'unified',
      agents: DEFAULT_STANDBY_CREW,
      tokenUsage: { total: 0, input: 0, cacheRead: 0, output: 0, turns: 0, byAgent: [] },
      ticker: [],
      logSummary: {
        activeNow: [],
        doneStages: [],
        doneSteps: [],
        inProgressSteps: [],
      },
    },
    activeState: null,
    selectedAgentId: null,
    hoveredAgentId: null,
    selectedServerId: null,
    hoveredServerId: null,
    selectedTokenPoster: false,
    hoveredTokenPoster: false,
    hoveredWhiteboard: false,
    whiteboardOpen: false,
    whiteboardZoom: 1,
    vsmOpen: false,
    vsmSimulatePaper: false,
    latestValueStream: null,
    selectedSlicePlan: false,
    openConversationId: null,
    openConversationAgentId: null,
    width: 1280,
    height: 600,
    dpr: 1,
    layout: null,
    time: 0,
    pollInFlight: false,
  };

  // ---------- Deterministic Hashing & Visual Traits ----------
  function hashString(str) {
    let h = 2166136261;
    const s = String(str || 'agent');
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const SKIN_TONES = ['#f9d8c0', '#f0be9c', '#de9f78', '#c68259', '#995d3c', '#74422a'];
  const HAIR_COLORS = ['#1e1b18', '#3b2417', '#6b4226', '#9a6b39', '#c98a3f', '#4a3548', '#2a2f3d'];
  const HAIR_STYLES = ['swept', 'bob', 'curly', 'bun', 'parted'];

  function isElfAgent(agent) {
    if (!agent) return false;
    const key = String(agent.name || agent.displayName || agent.id || '')
      .toLowerCase()
      .replace(/^@+/, '');
    if (agent.role === 'coordinator' || key === 'coordinator' || key.startsWith('coordinator-')) {
      return false;
    }
    return true;
  }

  function getCharacterTraits(agent) {
    const key = (agent.name || agent.displayName || agent.id || 'agent').toLowerCase();
    const h = hashString(key);
    const isElf = isElfAgent(agent);

    let sweater = '#3b82f6';
    let sweaterTrim = '#bfdbfe';
    let scarf = '#ef4444';
    let hat = 'beanie';
    let hatColor = '#15803d';
    let hatTrim = '#fef3c7';
    let tightsA = '#f8fafc';
    let tightsB = '#dc2626';
    let shoeColor = '#15803d';

    if (!isElf) {
      // Coordinator stays a full-size person wearing the iconic Calgary White Cowboy Hat
      sweater = '#b91c1c';
      sweaterTrim = '#fbbf24';
      scarf = '#f59e0b';
      hat = 'white-hat';
    } else if (
      key.includes('fastapi') ||
      key.includes('backend') ||
      (key.includes('slice-1') && !key.includes('adk') && !key.includes('portal') && !key.includes('mcp'))
    ) {
      // Slice 1: Shared FastAPI Backend Elf
      sweater = '#1d4ed8';
      sweaterTrim = '#e0f2fe';
      scarf = '#f59e0b';
      hat = 'elf-cap';
      hatColor = '#1e40af';
      hatTrim = '#e0f2fe';
      tightsA = '#f8fafc';
      tightsB = '#1d4ed8';
      shoeColor = '#1e3a8a';
    } else if (
      key.includes('adk') ||
      (key.includes('slice-2') && !key.includes('portal') && !key.includes('frontend') && !key.includes('mcp'))
    ) {
      // Slice 2: ADK 2.x Workflow Agent Elf
      sweater = '#be123c';
      sweaterTrim = '#fde68a';
      scarf = '#15803d';
      hat = 'elf-holly';
      hatColor = '#be123c';
      hatTrim = '#fde68a';
      tightsA = '#fffbeb';
      tightsB = '#15803d';
      shoeColor = '#9f1239';
    } else if (
      key.includes('portal') ||
      key.includes('frontend') ||
      (key.includes('slice-3') && !key.includes('adk') && !key.includes('mcp'))
    ) {
      // Slice 3: GoA Citizen Web Portal Elf
      sweater = '#047857';
      sweaterTrim = '#fef3c7';
      scarf = '#dc2626';
      hat = 'elf-striped';
      hatColor = '#047857';
      hatTrim = '#fef3c7';
      tightsA = '#f8fafc';
      tightsB = '#dc2626';
      shoeColor = '#065f46';
    } else if (
      key.includes('mcp') ||
      key.includes('slice-4')
    ) {
      // Slice 4: SEP-1865 AGY MCP App Elf
      sweater = '#6d28d9';
      sweaterTrim = '#fde68a';
      scarf = '#38bdf8';
      hat = 'elf-cap';
      hatColor = '#5b21b6';
      hatTrim = '#fde68a';
      tightsA = '#f8fafc';
      tightsB = '#7c3aed';
      shoeColor = '#4c1d95';
    } else if (
      key.includes('cuj') ||
      key.includes('research') ||
      key.includes('arch') ||
      key.includes('spec') ||
      key.includes('plan')
    ) {
      // Research & Architecture Elves
      const cyanVariant = h % 2 === 0;
      sweater = cyanVariant ? '#0f766e' : '#0284c7';
      sweaterTrim = '#fef3c7';
      scarf = cyanVariant ? '#f59e0b' : '#f43f5e';
      hat = cyanVariant ? 'elf-holly' : 'elf-cap';
      hatColor = cyanVariant ? '#0f766e' : '#0369a1';
      hatTrim = '#fef3c7';
      tightsA = '#f8fafc';
      tightsB = cyanVariant ? '#0f766e' : '#0284c7';
      shoeColor = cyanVariant ? '#115e59' : '#075985';
    } else if (
      key.includes('polish') ||
      key.includes('verif') ||
      key.includes('e2e') ||
      key.includes('audit') ||
      key.includes('deck') ||
      key.includes('test') ||
      key.includes('judge')
    ) {
      // Polish, QA, E2E & Judge Elves
      const violetVariant = h % 2 === 0;
      sweater = violetVariant ? '#7c3aed' : '#b45309';
      sweaterTrim = '#fde68a';
      scarf = violetVariant ? '#fbbf24' : '#38bdf8';
      hat = violetVariant ? 'elf-striped' : 'elf-holly';
      hatColor = violetVariant ? '#6d28d9' : '#b45309';
      hatTrim = '#fde68a';
      tightsA = '#fffbeb';
      tightsB = violetVariant ? '#7c3aed' : '#d97706';
      shoeColor = violetVariant ? '#5b21b6' : '#92400e';
    } else {
      // Builder & Swarm Helper Elves
      const elfPalette = [
        { sweater: '#15803d', trim: '#fef3c7', scarf: '#dc2626', hat: 'elf-cap', hatColor: '#15803d', tightsB: '#dc2626', shoe: '#166534' },
        { sweater: '#be123c', trim: '#fde68a', scarf: '#15803d', hat: 'elf-striped', hatColor: '#be123c', tightsB: '#15803d', shoe: '#9f1239' },
        { sweater: '#047857', trim: '#fde68a', scarf: '#ef4444', hat: 'elf-holly', hatColor: '#047857', tightsB: '#dc2626', shoe: '#065f46' },
        { sweater: '#1d4ed8', trim: '#e0f2fe', scarf: '#f59e0b', hat: 'elf-cap', hatColor: '#1d4ed8', tightsB: '#1d4ed8', shoe: '#1e40af' },
      ];
      const pick = elfPalette[h % elfPalette.length];
      sweater = pick.sweater;
      sweaterTrim = pick.trim;
      scarf = pick.scarf;
      hat = pick.hat;
      hatColor = pick.hatColor;
      hatTrim = pick.trim;
      tightsA = '#f8fafc';
      tightsB = pick.tightsB;
      shoeColor = pick.shoe;
    }

    return {
      isElf,
      bodyScale: isElf ? 0.78 : 1.0,
      skin: SKIN_TONES[h % SKIN_TONES.length],
      hairColor: HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length],
      hairStyle: HAIR_STYLES[(h >>> 8) % HAIR_STYLES.length],
      sweater,
      sweaterTrim,
      scarf,
      hat,
      hatColor,
      hatTrim,
      tightsA,
      tightsB,
      shoeColor,
      blinkOffset: ((h >>> 12) % 400) / 100,
    };
  }

  // ---------- Particles (Snow, Fire Embers, Steam, Confetti) ----------
  const windowSnow = [];
  const ambientSnow = [];
  const fireEmbers = [];
  const espressoSteam = [];
  const confetti = [];
  const stars = [];

  function initStaticParticles() {
    stars.length = 0;
    for (let i = 0; i < 42; i += 1) {
      stars.push({
        u: (i * 0.173 + 0.05) % 1,
        v: (i * 0.291 + 0.08) % 0.72,
        r: 0.7 + ((i * 19) % 10) * 0.13,
        phase: i * 1.1,
      });
    }

    windowSnow.length = 0;
    for (let i = 0; i < 48; i += 1) {
      windowSnow.push({
        u: Math.random(),
        v: Math.random(),
        r: 1 + Math.random() * 1.8,
        speed: 0.05 + Math.random() * 0.08,
        drift: (Math.random() - 0.5) * 0.04,
        phase: Math.random() * Math.PI * 2,
      });
    }

    ambientSnow.length = 0;
    for (let i = 0; i < 65; i += 1) {
      ambientSnow.push({
        u: Math.random(),
        v: Math.random(),
        r: 1.1 + Math.random() * 2.1,
        speed: 0.028 + Math.random() * 0.055,
        sway: 0.4 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.2 + Math.random() * 0.35,
      });
    }

    fireEmbers.length = 0;
    for (let i = 0; i < 24; i += 1) {
      fireEmbers.push(createEmber(Math.random()));
    }

    espressoSteam.length = 0;
    for (let i = 0; i < 14; i += 1) {
      espressoSteam.push({
        life: Math.random(),
        speed: 0.22 + Math.random() * 0.2,
        xOff: (Math.random() - 0.5) * 14,
        curl: 3 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function createEmber(initialLife = 0) {
    return {
      life: initialLife,
      speed: 0.45 + Math.random() * 0.55,
      xOff: (Math.random() - 0.5) * 0.65,
      curl: (Math.random() - 0.5) * 1.2,
      size: 1.1 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function spawnCelebration(x, y, intensity = 1) {
    const colors = ['#fbbf24', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#fffbeb'];
    const count = Math.round(24 * intensity);
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const speed = (65 + Math.random() * 125) * (0.85 + intensity * 0.25);
      confetti.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        size: 3 + Math.random() * 4,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 9,
        life: 0,
        maxLife: 1.4 + Math.random() * 1.1,
        star: i % 4 === 0,
      });
    }
  }

  // ---------- Dual Adaptive Layout Geometry ----------
  function computeLayout(w, h) {
    const isVertical = w < 700;
    const minScale = h < 280 ? 0.52 : 0.68;
    const scale = Math.max(minScale, Math.min(1.16, Math.min(w, h) / 560));

    if (!isVertical) {
      // Widescreen 64% Workshop Stage (left) | 36% Cocoa & Code Coffee Shop (right)
      const stageW = Math.round(w * 0.64);
      const coffeeX = stageW;
      const coffeeW = w - stageW;
      const wallY = Math.round(h * 0.41);
      const apronY = Math.round(h * 0.935);
      const coffeeFloorH = h - wallY;

      const doorY = Math.round(h * 0.67);
      const doorW = Math.round(Math.max(22, Math.min(44, h * 0.07)));
      const doorH = Math.round(Math.max(44, Math.min(120, h * 0.21)));

      const desks = {
        ideate: { x: stageW * 0.24, y: h * 0.555, w: Math.min(124, stageW * 0.16) },
        plan: { x: stageW * 0.515, y: h * 0.555, w: Math.min(124, stageW * 0.16) },
        build: { x: stageW * 0.785, y: h * 0.555, w: Math.min(132, stageW * 0.17) },
        e2e: { x: stageW * 0.46, y: h * 0.785, w: Math.min(130, stageW * 0.165) },
        deck: { x: stageW * 0.76, y: h * 0.785, w: Math.min(130, stageW * 0.165) },
      };

      const fireplace = {
        cx: coffeeX + coffeeW * 0.35,
        baseY: wallY + 4,
        w: Math.max(88, Math.min(168, coffeeW * 0.38)),
        h: Math.min(172, Math.max(44, Math.min(wallY - 4, Math.max(106, wallY * 0.80)))),
      };

      const rug = {
        cx: fireplace.cx,
        cy: wallY + coffeeFloorH * 0.25,
        rx: fireplace.w * 0.60,
        ry: Math.max(22, coffeeFloorH * 0.12),
      };

      const counter = {
        x: coffeeX + coffeeW * 0.61,
        y: wallY + 6,
        w: coffeeW * 0.36,
        h: Math.max(30, coffeeFloorH * 0.11),
      };

      const bistro1 = { x: coffeeX + coffeeW * 0.77, y: wallY + coffeeFloorH * 0.75, r: Math.max(16, coffeeW * 0.044) };
      const bistro2 = { x: coffeeX + coffeeW * 0.29, y: wallY + coffeeFloorH * 0.77, r: Math.max(16, coffeeW * 0.044) };

      const seats = [
        // Priority 0 & 1: Fireside armchairs facing the open fireplace!
        {
          id: 'armchair-left',
          kind: 'armchair',
          x: coffeeX + coffeeW * 0.16,
          y: wallY + coffeeFloorH * 0.31,
          facing: 1,
          chairColor: '#7f1d1d',
          nearFire: true,
        },
        {
          id: 'armchair-right',
          kind: 'armchair',
          x: coffeeX + coffeeW * 0.54,
          y: wallY + coffeeFloorH * 0.31,
          facing: -1,
          chairColor: '#14532d',
          nearFire: true,
        },
        // Priority 2: Espresso bar stool (cleanly in front of counter so BARISTA ROB plaque stays unobstructed)
        {
          id: 'bar-stool',
          kind: 'stool',
          x: coffeeX + coffeeW * 0.83,
          y: wallY + coffeeFloorH * 0.35,
          facing: -1,
          nearFire: false,
        },
        // Priority 3-6: Widely spaced lower bistro table seats (zero pill overlap!)
        { id: 'bistro-1a', kind: 'bistro', x: bistro1.x - bistro1.r - 28, y: bistro1.y + 2, facing: 1, nearFire: false },
        { id: 'bistro-2a', kind: 'bistro', x: bistro2.x - bistro2.r - 28, y: bistro2.y + 2, facing: 1, nearFire: true },
        { id: 'bistro-1b', kind: 'bistro', x: bistro1.x + bistro1.r + 28, y: bistro1.y + 12, facing: -1, nearFire: false },
        { id: 'bistro-2b', kind: 'bistro', x: bistro2.x + bistro2.r + 28, y: bistro2.y + 12, facing: -1, nearFire: false },
        // Priority 7-8: Cozy hearth standing spots (enough distinct spots for all 9 crew members!)
        { id: 'hearth-stand', kind: 'stand', x: coffeeX + coffeeW * 0.54, y: wallY + coffeeFloorH * 0.62, facing: -1, nearFire: true },
        { id: 'hearth-stand-left', kind: 'stand', x: coffeeX + coffeeW * 0.14, y: wallY + coffeeFloorH * 0.60, facing: 1, nearFire: true },
      ];

      const rackW = Math.max(100, Math.min(126, stageW * 0.142));
      const rackH = Math.max(102, Math.min(144, wallY * 0.63));
      const serverRack = {
        x: stageW * 0.788,
        y: Math.max(36, wallY - rackH - 6),
        w: rackW,
        h: rackH,
      };

      const posterW = Math.max(146, Math.min(204, stageW * 0.202));
      const posterH = Math.max(112, Math.min(166, wallY * 0.78));
      const tokenPoster = {
        x: Math.round(stageW * 0.495 - posterW / 2),
        y: Math.max(38, wallY - posterH - 4),
        w: Math.round(posterW),
        h: Math.round(posterH),
      };

      const stageFloorH = apronY - wallY;
      const wbMaxW = Math.min(212, Math.max(118, stageW * 0.232));
      const wbMaxH = Math.min(120, Math.max(66, stageFloorH * 0.36));
      const wbW = Math.round(Math.min(wbMaxW, wbMaxH * (16 / 9)));
      const wbH = Math.round(wbW * (9 / 16));
      const wbLegH = Math.round(Math.max(16, Math.min(24, wbH * 0.23)));
      const whiteboard = {
        x: Math.round(Math.max(10, stageW * 0.018)),
        y: Math.round(
          Math.min(
            apronY - wbH - wbLegH - 10,
            Math.max(wallY + stageFloorH * 0.38, h * 0.69),
          ),
        ),
        w: wbW,
        h: wbH,
        legH: wbLegH,
      };

      return {
        isVertical: false,
        w,
        h,
        scale,
        stage: { x: 0, y: 0, w: stageW, h, wallY, apronY },
        coffee: { x: coffeeX, y: 0, w: coffeeW, h, wallY },
        door: {
          x: stageW,
          y: doorY,
          w: doorW,
          h: doorH,
          stageSide: { x: stageW - 34, y: doorY },
          coffeeSide: { x: stageW + 34, y: doorY },
        },
        tree: { x: stageW * 0.082, y: wallY + 42, scale: Math.min(1.12, h / 550) },
        windows: [
          { x: stageW * 0.22, y: wallY * 0.14, w: stageW * 0.17, h: wallY * 0.62 },
          { x: stageW * 0.60, y: wallY * 0.14, w: stageW * 0.17, h: wallY * 0.62 },
        ],
        tokenPoster,
        whiteboard,
        serverRack,
        desks,
        fireplace,
        rug,
        counter,
        bistros: [bistro1, bistro2],
        seats,
      };
    }

    // Vertical Narrow Layout (AuxPane < 700px, e.g. 420x780)
    const stageH = Math.round(h * 0.55);
    const coffeeY = stageH;
    const coffeeH = h - stageH;
    const stageWallY = Math.round(stageH * 0.34);
    const stageApronY = stageH - 11;
    const coffeeWallY = coffeeY + Math.round(coffeeH * 0.36);
    const coffeeFloorH = coffeeY + coffeeH - coffeeWallY;

    const doorX = Math.round(w * 0.5);

    const desks = {
      ideate: { x: w * 0.21, y: stageH * 0.47, w: Math.min(88, w * 0.21) },
      plan: { x: w * 0.50, y: stageH * 0.47, w: Math.min(88, w * 0.21) },
      build: { x: w * 0.77, y: stageH * 0.47, w: Math.min(92, w * 0.22) },
      e2e: { x: w * 0.46, y: stageH * 0.79, w: Math.min(94, w * 0.22) },
      deck: { x: w * 0.785, y: stageH * 0.79, w: Math.min(94, w * 0.22) },
    };

    const fireplace = {
      cx: w * 0.30,
      baseY: coffeeWallY + 2,
      w: Math.max(90, Math.min(124, w * 0.29)),
      h: Math.max(66, Math.min(92, (coffeeWallY - coffeeY) * 0.84)),
    };

    const rug = {
      cx: fireplace.cx,
      cy: coffeeWallY + coffeeFloorH * 0.22,
      rx: fireplace.w * 0.58,
      ry: Math.max(16, coffeeFloorH * 0.11),
    };

    const counter = {
      x: w * 0.57,
      y: coffeeWallY + 2,
      w: w * 0.40,
      h: Math.max(22, coffeeFloorH * 0.12),
    };

    const bistro1 = { x: w * 0.75, y: coffeeWallY + coffeeFloorH * 0.74, r: Math.max(14, w * 0.036) };

    const seats = [
      // Tier 1 (Upper Coffee Shop floor: armchairs + espresso bar stool, wide horizontal gaps)
      {
        id: 'armchair-left',
        kind: 'armchair',
        x: w * 0.13,
        y: coffeeWallY + coffeeFloorH * 0.27,
        facing: 1,
        chairColor: '#7f1d1d',
        nearFire: true,
      },
      {
        id: 'armchair-right',
        kind: 'armchair',
        x: w * 0.47,
        y: coffeeWallY + coffeeFloorH * 0.27,
        facing: -1,
        chairColor: '#14532d',
        nearFire: true,
      },
      {
        id: 'bar-stool',
        kind: 'stool',
        x: w * 0.82,
        y: coffeeWallY + coffeeFloorH * 0.36,
        facing: -1,
        nearFire: false,
      },
      // Tier 2 (Lower Coffee Shop floor: >= 24px vertical gap below Tier 1 name pills!)
      { id: 'bistro-1a', kind: 'bistro', x: w * 0.61, y: coffeeWallY + coffeeFloorH * 0.78, facing: 1, nearFire: false },
      { id: 'bistro-1b', kind: 'bistro', x: w * 0.88, y: coffeeWallY + coffeeFloorH * 0.78, facing: -1, nearFire: false },
      { id: 'hearth-stand-1', kind: 'stand', x: w * 0.14, y: coffeeWallY + coffeeFloorH * 0.79, facing: 1, nearFire: true },
      { id: 'hearth-stand-2', kind: 'stand', x: w * 0.38, y: coffeeWallY + coffeeFloorH * 0.79, facing: -1, nearFire: true },
    ];

    const vRackW = Math.max(82, Math.min(110, w * 0.245));
    const vRackH = Math.max(68, Math.min(94, stageWallY * 0.64));
    const serverRack = {
      x: w * 0.71,
      y: Math.max(38, stageWallY - vRackH - 4),
      w: vRackW,
      h: vRackH,
    };

    const vPosterW = Math.max(78, Math.min(110, w * 0.235));
    const vPosterH = Math.max(66, Math.min(96, stageWallY * 0.68));
    const tokenPoster = {
      x: Math.round(w * 0.46),
      y: Math.max(38, stageWallY - vPosterH - 4),
      w: Math.round(vPosterW),
      h: Math.round(vPosterH),
    };

    const vStageFloorH = stageApronY - stageWallY;
    const vWbMaxW = Math.min(124, Math.max(82, w * 0.285));
    const vWbMaxH = Math.min(70, Math.max(46, vStageFloorH * 0.27));
    const vWbW = Math.round(Math.min(vWbMaxW, vWbMaxH * (16 / 9)));
    const vWbH = Math.round(vWbW * (9 / 16));
    const vWbLegH = Math.round(Math.max(12, Math.min(18, vWbH * 0.24)));
    const whiteboard = {
      x: Math.round(Math.max(8, w * 0.025)),
      y: Math.round(Math.min(stageApronY - vWbH - vWbLegH - 8, stageH * 0.72)),
      w: vWbW,
      h: vWbH,
      legH: vWbLegH,
    };

    return {
      isVertical: true,
      w,
      h,
      scale: Math.max(0.68, Math.min(0.88, w / 490)),
      stage: { x: 0, y: 0, w, h: stageH, wallY: stageWallY, apronY: stageApronY },
      coffee: { x: 0, y: coffeeY, w, h: coffeeH, wallY: coffeeWallY },
      door: {
        x: doorX,
        y: stageH,
        w: 44,
        h: 22,
        stageSide: { x: doorX, y: stageH - 22 },
        coffeeSide: { x: doorX, y: stageH + 26 },
      },
      tree: { x: w * 0.08, y: stageWallY + 24, scale: Math.min(0.78, stageH / 430) },
      windows: [{ x: w * 0.17, y: stageWallY * 0.14, w: w * 0.27, h: stageWallY * 0.66 }],
      tokenPoster,
      whiteboard,
      serverRack,
      desks,
      fireplace,
      rug,
      counter,
      bistros: [bistro1],
      seats,
    };
  }

  // ---------- Character Actor State Machine ----------
  const actors = new Map();
  let hasSyncedActors = false;
  let coffeeStrollCooldown = 8.0;
  let coffeeStrollCursor = 0;
  let lastRenderedHitboxes = [];
  let lastServerHitboxes = [];
  let lastTokenPosterHitbox = null;
  let lastWhiteboardHitbox = null;

  // --- BEGIN ACTOR_MOVEMENT ---
  function canonicalActorKey(agent) {
    const key = String(agent?.name || agent?.displayName || agent?.id || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();
    if (key === 'architect-spec-writer') return 'agent-architect';
    if (key === 'demo-verifier') return 'stage-demo-verifier';
    if (key.includes('fastapi_state')) return 'slice-1-fastapi_state';
    if (key.includes('adk_agent')) return 'slice-2-adk_agent';
    if (key.includes('citizen_portal')) return 'slice-3-citizen_portal';
    if (key.includes('mcp_app_plugin')) return 'slice-4-mcp_app_plugin';
    return key;
  }

  function isPointInStage(x, y, layout) {
    if (!layout.isVertical) {
      return x < layout.stage.w;
    }
    return y < layout.stage.h;
  }

  function buildWaypoints(fromX, fromY, toX, toY, toStage, layout) {
    const currentlyInStage = isPointInStage(fromX, fromY, layout);
    if (currentlyInStage === toStage) {
      return [{ x: toX, y: toY }];
    }
    if (currentlyInStage && !toStage) {
      // Stage -> Door -> Coffee Shop
      return [
        { x: layout.door.stageSide.x, y: layout.door.stageSide.y },
        { x: layout.door.coffeeSide.x, y: layout.door.coffeeSide.y },
        { x: toX, y: toY },
      ];
    }
    // Coffee Shop -> Door -> Stage
    return [
      { x: layout.door.coffeeSide.x, y: layout.door.coffeeSide.y },
      { x: layout.door.stageSide.x, y: layout.door.stageSide.y },
      { x: toX, y: toY },
    ];
  }

  function resolveNewActorSpawn({
    agent,
    onStage,
    targetX,
    targetY,
    targetFacing,
    retiredByKey,
    hasSyncedOnce,
    doorSpawnIndex,
    layout,
  }) {
    const aliasKey = canonicalActorKey(agent);
    const retired = aliasKey && retiredByKey ? retiredByKey.get(aliasKey) : null;
    if (retired) {
      const dist = Math.hypot(targetX - retired.x, targetY - retired.y);
      const waypoints =
        dist > 4 ? buildWaypoints(retired.x, retired.y, targetX, targetY, onStage, layout) : [];
      return {
        x: retired.x,
        y: retired.y,
        facing: retired.facing || targetFacing,
        waypoints,
        isWalking: waypoints.length > 0,
      };
    }

    if (hasSyncedOnce && onStage && layout?.door?.coffeeSide) {
      // Newly spawned live workers (e.g. parallel slice elves) stride out from Cocoa & Code through the doorway!
      const stagger = ((doorSpawnIndex % 4) - 1.5) * 14 * (layout.scale || 1);
      const startX = layout.isVertical
        ? layout.door.coffeeSide.x + stagger
        : layout.door.coffeeSide.x + (12 + Math.abs(stagger) * 0.5) * (layout.scale || 1);
      const startY = layout.isVertical
        ? layout.door.coffeeSide.y + (12 + Math.abs(stagger) * 0.5) * (layout.scale || 1)
        : layout.door.coffeeSide.y + stagger;
      const waypoints = buildWaypoints(startX, startY, targetX, targetY, true, layout);
      return {
        x: startX,
        y: startY,
        facing: layout.isVertical ? targetFacing : -1,
        waypoints,
        isWalking: waypoints.length > 0,
      };
    }

    if (hasSyncedOnce && !onStage && layout?.door?.stageSide) {
      const startX = layout.door.stageSide.x;
      const startY = layout.door.stageSide.y;
      const waypoints = buildWaypoints(startX, startY, targetX, targetY, false, layout);
      return {
        x: startX,
        y: startY,
        facing: layout.isVertical ? targetFacing : 1,
        waypoints,
        isWalking: waypoints.length > 0,
      };
    }

    return {
      x: targetX,
      y: targetY,
      facing: targetFacing,
      waypoints: [],
      isWalking: false,
    };
  }
  // --- END ACTOR_MOVEMENT ---

  function syncActorsWithState(state) {
    const layout = appState.layout;
    if (!layout || !state) return;

    const rawAgents = Array.isArray(state.agents) ? state.agents : [];
    const visibleAgents = rawAgents.filter((a) => {
      if (isOnStageStatus(a.status)) return true;
      if (appState.showStandby) return true;
      return !a.isStandby;
    });

    const visibleIds = new Set(visibleAgents.map((a) => a.id));

    // Preserve positions of retiring actors (e.g. standby -> live UUID) so replacements walk instead of teleporting
    const retiredByKey = new Map();
    for (const [id, actor] of actors.entries()) {
      if (!visibleIds.has(id)) {
        const aliasKey = canonicalActorKey(actor.agent);
        if (aliasKey && !retiredByKey.has(aliasKey)) {
          retiredByKey.set(aliasKey, {
            x: actor.x,
            y: actor.y,
            facing: actor.facing,
            seatIndex: actor.seatIndex,
          });
        }
        actors.delete(id);
      }
    }

    // Group stage workers per desk so multiple agents spread cleanly without overlapping
    const deskBuckets = { ideate: [], plan: [], build: [], e2e: [], deck: [] };
    const idleAgents = [];

    for (const agent of visibleAgents) {
      const onStage = isOnStageStatus(agent.status);
      if (onStage) {
        const st = STAGE_MAP[agent.stage] ? agent.stage : 'build';
        deskBuckets[st].push(agent);
      } else {
        idleAgents.push(agent);
      }
    }

    // Sort idle agents deterministically so armchair assignment stays stable frame-to-frame
    idleAgents.sort((a, b) => {
      const aExisting = actors.get(a.id);
      const bExisting = actors.get(b.id);
      const aRet = retiredByKey.get(canonicalActorKey(a));
      const bRet = retiredByKey.get(canonicalActorKey(b));
      const aSeat =
        aExisting && aExisting.seatIndex >= 0
          ? aExisting.seatIndex
          : aRet && aRet.seatIndex >= 0
            ? aRet.seatIndex
            : 99;
      const bSeat =
        bExisting && bExisting.seatIndex >= 0
          ? bExisting.seatIndex
          : bRet && bRet.seatIndex >= 0
            ? bRet.seatIndex
            : 99;
      if (aSeat !== bSeat) return aSeat - bSeat;
      return a.id.localeCompare(b.id);
    });

    // Assign Coffee Shop seats (fireside armchairs first!)
    const seatAssignments = new Map();
    const usedSeats = new Set();

    // First preserve existing seats if still idle (including standby -> live handoffs)
    for (const agent of idleAgents) {
      const existing = actors.get(agent.id);
      const retired = !existing ? retiredByKey.get(canonicalActorKey(agent)) : null;
      const prevSeat = existing ? existing.seatIndex : retired ? retired.seatIndex : -1;
      if (prevSeat >= 0 && prevSeat < layout.seats.length && !usedSeats.has(prevSeat)) {
        seatAssignments.set(agent.id, prevSeat);
        usedSeats.add(prevSeat);
      }
    }
    // Assign remaining idle agents to best available seats (0, 1 = fireside armchairs!)
    for (const agent of idleAgents) {
      if (seatAssignments.has(agent.id)) continue;
      let chosen = 0;
      for (let i = 0; i < layout.seats.length; i += 1) {
        if (!usedSeats.has(i)) {
          chosen = i;
          break;
        }
      }
      usedSeats.add(chosen);
      seatAssignments.set(agent.id, chosen);
    }

    let doorSpawnIndex = 0;

    // Compute targets for every visible agent
    for (const agent of visibleAgents) {
      const onStage = isOnStageStatus(agent.status);
      const stageId = STAGE_MAP[agent.stage] ? agent.stage : 'build';
      let targetX;
      let targetY;
      let targetFacing = 1;
      let seatIndex = -1;
      let seatKind = 'desk';
      let nearFire = false;
      let deskSlotIndex = 0;
      let deskSlotCount = 1;

      if (onStage) {
        const bucket = deskBuckets[stageId];
        const idx = bucket.indexOf(agent);
        const count = bucket.length;
        deskSlotIndex = idx;
        deskSlotCount = count;
        const desk = layout.desks[stageId];
        const spread = layout.isVertical
          ? (count >= 4 ? 36 : count >= 3 ? 42 : 44)
          : (count >= 4 ? 50 : count >= 3 ? 56 : 62) * layout.scale;
        const offsetX = (idx - (count - 1) / 2) * spread;
        const rawX = desk.x + offsetX;
        const minX = layout.stage.x + 34;
        const maxX = layout.stage.x + layout.stage.w - 34;
        targetX = Math.max(minX, Math.min(maxX, rawX));
        // Stand neatly behind the workstation (4+ parallel slice elves stagger slightly for clear silhouettes)
        const depthStagger = count >= 4 && idx % 2 === 1 ? 5 * layout.scale : 0;
        targetY = desk.y - ((isElfAgent(agent) ? 6 : 2) * layout.scale + depthStagger);
        targetFacing = offsetX >= 0 ? -1 : 1;
      } else {
        seatIndex = seatAssignments.get(agent.id) ?? 0;
        const seat = layout.seats[seatIndex % layout.seats.length];
        const overflow = Math.floor(seatIndex / layout.seats.length);
        targetX = seat.x + overflow * 14;
        targetY = seat.y + overflow * 8;
        targetFacing = seat.facing;
        seatKind = seat.kind;
        nearFire = Boolean(seat.nearFire);
      }

      let actor = actors.get(agent.id);
      if (!actor) {
        const spawn = resolveNewActorSpawn({
          agent,
          onStage,
          targetX,
          targetY,
          targetFacing,
          retiredByKey,
          hasSyncedOnce: hasSyncedActors,
          doorSpawnIndex,
          layout,
        });
        if (onStage && !retiredByKey.has(canonicalActorKey(agent))) {
          doorSpawnIndex += 1;
        }
        actor = {
          id: agent.id,
          agent,
          traits: getCharacterTraits(agent),
          x: spawn.x,
          y: spawn.y,
          targetX,
          targetY,
          waypoints: spawn.waypoints,
          facing: spawn.facing,
          targetFacing,
          walkPhase: Math.random() * Math.PI * 2,
          workPhase: Math.random() * Math.PI * 2,
          isWalking: spawn.isWalking,
          prevStatus: agent.status,
          prevStage: stageId,
          seatIndex,
          seatKind,
          nearFire,
          deskSlotIndex,
          deskSlotCount,
          celebrateTimer: 0,
          strollState: null,
        };
        actors.set(agent.id, actor);
      } else {
        // Trigger celebration burst when finishing /grill-me, transitioning off stage, or advancing stages
        if (actor.prevStatus === 'grilling' && agent.status === 'working') {
          const prevDesk = layout.desks[actor.prevStage];
          if (prevDesk) {
            spawnCelebration(prevDesk.x, prevDesk.y - 14, 1.05);
          }
          actor.celebrateTimer = 1.2;
        } else if (isOnStageStatus(actor.prevStatus) && (agent.status === 'done' || agent.status === 'idle')) {
          const prevDesk = layout.desks[actor.prevStage];
          if (prevDesk) {
            spawnCelebration(prevDesk.x, prevDesk.y - 12, 1.0);
          }
          actor.celebrateTimer = 1.6;
        } else if (isOnStageStatus(actor.prevStatus) && isOnStageStatus(agent.status) && actor.prevStage !== stageId) {
          const prevDesk = layout.desks[actor.prevStage];
          if (prevDesk) {
            spawnCelebration(prevDesk.x, prevDesk.y - 12, 0.75);
          }
        }

        if (actor.agent.role !== agent.role || actor.agent.name !== agent.name) {
          actor.traits = getCharacterTraits(agent);
        }
        actor.agent = agent;
        actor.prevStatus = agent.status;
        actor.prevStage = stageId;
        actor.seatIndex = seatIndex;
        actor.seatKind = seatKind;
        actor.nearFire = nearFire;
        actor.deskSlotIndex = deskSlotIndex;
        actor.deskSlotCount = deskSlotCount;
        actor.targetFacing = targetFacing;

        const distToNewTarget = Math.hypot(targetX - actor.targetX, targetY - actor.targetY);
        if (onStage && actor.strollState) {
          actor.strollState = null;
          actor.targetX = targetX;
          actor.targetY = targetY;
          actor.waypoints = buildWaypoints(actor.x, actor.y, targetX, targetY, true, layout);
          actor.isWalking = actor.waypoints.length > 0;
        } else if (distToNewTarget > 4) {
          actor.strollState = null;
          actor.targetX = targetX;
          actor.targetY = targetY;
          actor.waypoints = buildWaypoints(actor.x, actor.y, targetX, targetY, onStage, layout);
          actor.isWalking = actor.waypoints.length > 0;
        }
      }
    }

    hasSyncedActors = true;
  }

  function snapActorsToResizedLayout() {
    const layout = appState.layout;
    if (!layout) return;
    for (const actor of actors.values()) {
      actor.strollState = null;
      actor.targetX = -9999; // Force target recompute on next sync
    }
    if (appState.activeState) {
      syncActorsWithState(appState.activeState);
      for (const actor of actors.values()) {
        if (!actor.isWalking) {
          actor.x = actor.targetX;
          actor.y = actor.targetY;
          actor.waypoints = [];
        }
      }
    }
  }

  function updateCoffeeShopStrolls(dt, layout) {
    if (!layout?.counter) return;
    let activeStrollers = 0;
    const candidates = [];
    for (const actor of actors.values()) {
      if (actor.strollState) {
        activeStrollers += 1;
        if (actor.strollState.phase === 'at_bar' && actor.waypoints.length === 0) {
          actor.strollState.waitTimer -= dt;
          if (actor.strollState.waitTimer <= 0) {
            actor.strollState.phase = 'returning';
            actor.waypoints = [{ x: actor.targetX, y: actor.targetY }];
            actor.isWalking = true;
          }
        }
        continue;
      }
      if (
        !isOnStageStatus(actor.agent.status) &&
        !actor.isWalking &&
        actor.waypoints.length === 0 &&
        actor.id !== appState.selectedAgentId &&
        actor.id !== appState.hoveredAgentId &&
        actor.seatKind !== 'stool'
      ) {
        candidates.push(actor);
      }
    }

    if (activeStrollers > 0 || candidates.length === 0) return;

    coffeeStrollCooldown -= dt;
    if (coffeeStrollCooldown > 0) return;
    coffeeStrollCooldown = 11.5;

    const chosen = candidates[coffeeStrollCursor % candidates.length];
    coffeeStrollCursor += 1;
    const barX = layout.counter.x + layout.counter.w * 0.28;
    const barY = layout.counter.y + layout.counter.h + 18 * (layout.scale || 1);
    if (Math.hypot(barX - chosen.x, barY - chosen.y) < 18) return;

    chosen.strollState = {
      phase: 'to_bar',
      waitTimer: 3.0,
    };
    chosen.waypoints = [{ x: barX, y: barY }];
    chosen.isWalking = true;
  }

  function updateActors(dt) {
    const layout = appState.layout;
    if (!layout) return;
    const speed = 150 * layout.scale;

    updateCoffeeShopStrolls(dt, layout);

    for (const actor of actors.values()) {
      if (actor.celebrateTimer > 0) {
        actor.celebrateTimer = Math.max(0, actor.celebrateTimer - dt);
      }
      const isElf = Boolean(actor.traits && actor.traits.isElf);
      const actorSpeed = speed * (isElf ? 1.12 : 1.0);

      if (actor.waypoints.length > 0) {
        const next = actor.waypoints[0];
        const dx = next.x - actor.x;
        const dy = next.y - actor.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= actorSpeed * dt + 1.5) {
          actor.x = next.x;
          actor.y = next.y;
          actor.waypoints.shift();
          if (actor.waypoints.length === 0) {
            actor.isWalking = false;
            if (actor.strollState?.phase === 'to_bar') {
              actor.strollState.phase = 'at_bar';
              actor.facing = 1;
            } else if (actor.strollState?.phase === 'returning') {
              actor.strollState = null;
              actor.facing = actor.targetFacing;
            } else {
              actor.facing = actor.targetFacing;
            }
          }
        } else {
          actor.isWalking = true;
          actor.x += (dx / dist) * actorSpeed * dt;
          actor.y += (dy / dist) * actorSpeed * dt;
          if (Math.abs(dx) > 1) {
            actor.facing = dx >= 0 ? 1 : -1;
          }
          actor.walkPhase += dt * (isElf ? 14.5 : 11.5);
        }
      } else {
        actor.isWalking = false;
        if (!actor.strollState) {
          actor.facing = actor.targetFacing;
        }
        actor.workPhase += dt * (isElf ? 7.6 : 6.2);
      }
    }
  }

  // ---------- 45-Second Choreographed Demo Mode ----------
  // --- BEGIN UNIFIED_DEMO_STATE ---
  const DEMO_DURATION = 45;

  function makeDemoSteps(defs, t) {
    return defs.map((d) => ({
      title: d.title,
      status: t >= d.doneAt ? 'done' : t >= d.startAt ? 'in_progress' : 'pending',
    }));
  }

  function buildDemoStageStatusMap(stagesMeta, stageArtifacts, agents, doneSet, activeStageId) {
    const workingCountByStage = {};
    for (const a of agents) {
      if (isOnStageStatus(a.status)) {
        const st = a.stage || activeStageId;
        workingCountByStage[st] = (workingCountByStage[st] || 0) + 1;
      }
    }

    const out = {};
    for (const st of stagesMeta) {
      const workingCount = workingCountByStage[st.id] || 0;
      const isWorking = workingCount > 0;
      const isDone = doneSet.has(st.id);
      const arts = Array.isArray(stageArtifacts[st.id]) ? stageArtifacts[st.id] : [];
      const isInProgress = !isDone && (isWorking || arts.length > 0 || st.id === activeStageId);
      out[st.id] = {
        id: st.id,
        label: st.label,
        deskLabel: st.deskLabel,
        isWorking,
        isDone,
        isInProgress,
        workingCount,
        artifacts: arts,
      };
    }
    return out;
  }

  function buildDemoStepSummaries(agents) {
    const doneSteps = [];
    const inProgressSteps = [];
    const seenDone = new Set();
    const seenActive = new Set();

    for (const a of agents) {
      if (!Array.isArray(a.steps)) continue;
      for (const step of a.steps) {
        if (!step || typeof step.title !== 'string' || !step.title.trim()) continue;
        if (step.status === 'done' && !seenDone.has(step.title)) {
          seenDone.add(step.title);
          doneSteps.push({
            title: step.title,
            agent: a.displayName || a.name,
            stage: a.stage,
          });
        } else if (step.status === 'in_progress' && !seenActive.has(step.title)) {
          seenActive.add(step.title);
          inProgressSteps.push({
            title: step.title,
            agent: a.displayName || a.name,
            stage: a.stage,
          });
        }
      }
    }
    return { doneSteps, inProgressSteps };
  }

  function computeDemoTokenUsage(profiles, t) {
    const byAgent = [];
    let total = 0;
    let input = 0;
    let cacheRead = 0;
    let output = 0;
    let turns = 0;

    for (const prof of profiles) {
      if (!prof.agent) continue;
      const frac = Math.max(0, Math.min(1, (t - prof.start) / Math.max(1, prof.end - prof.start)));
      const agTotal = Math.round(prof.target * frac);
      if (agTotal <= 0) {
        prof.agent.tokens = null;
        continue;
      }
      const agCache = Math.round(agTotal * 0.72);
      const agOut = Math.round(agTotal * 0.08);
      const agIn = Math.max(0, agTotal - agCache - agOut);
      const agTurns = Math.max(1, Math.round(frac * 8));
      const usage = {
        input: agIn,
        cacheRead: agCache,
        output: agOut,
        total: agTotal,
        turns: agTurns,
      };
      prof.agent.tokens = usage;
      total += agTotal;
      input += agIn;
      cacheRead += agCache;
      output += agOut;
      turns += agTurns;
      byAgent.push({
        id: prof.agent.id,
        name: prof.agent.name,
        displayName: prof.agent.displayName || prof.agent.name,
        role: prof.agent.role,
        stage: prof.agent.stage,
        status: prof.agent.status,
        ...usage,
      });
    }
    byAgent.sort((a, b) => b.total - a.total);
    return { total, input, cacheRead, output, turns, byAgent };
  }

  function buildUnifiedDemoState(elapsed, options = {}) {
    const safeElapsed = Number.isFinite(elapsed) && elapsed >= 0 ? elapsed : 0;
    const t = ((safeElapsed % DEMO_DURATION) + DEMO_DURATION) % DEMO_DURATION;
    const nowMs = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const projectName = 'alberta-direct';
    const projectRoot = '/workspace/alberta-direct';

    let currentStage = 'ideate';
    let phase = 0;
    let activeGate = '';
    let tickerText = 'Roasting chestnuts at Ideate: 1 fast scope question (your turn!)';
    let tickerAgent = '@coordinator';

    const crew = {
      coordinator: {
        id: 'demo-coordinator',
        conversationId: null,
        name: 'coordinator',
        displayName: '@coordinator',
        role: 'coordinator',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'ideate',
        status: 'idle',
        activity: 'Sipping peppermint mocha',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Probe Gemini & seed polyglot FE_KIT cache', startAt: 3.5, doneAt: 7.0 },
            { title: 'Pause at HITL Plan Review Gate (plan_review.md)', startAt: 10.8, doneAt: 14.0 },
            { title: 'Progressive live boot (:8000, :3000, :8081) & checkpoint', startAt: 18.5, doneAt: 29.0 },
            { title: 'Verify Demo+Live modes, MCP ui:// & Build Summary', startAt: 37.0, doneAt: 41.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      research: {
        id: 'demo-research',
        conversationId: null,
        name: 'research',
        displayName: 'research',
        role: 'subagent',
        model: 'gemini-4-hydrogen',
        projectName,
        projectRoot,
        stage: 'ideate',
        status: 'idle',
        activity: 'Warming hands by the fire',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Fetch real alberta.ca & canada.ca program URLs', startAt: 0.5, doneAt: 6.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      architect: {
        id: 'demo-agent-architect',
        conversationId: null,
        name: 'architect-spec-writer',
        displayName: 'agent-architect',
        role: 'subagent',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'plan',
        status: 'idle',
        activity: 'Drafting SPEC.md & STATE_CONTRACT',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Write lean docs/SPEC.md (<=90 lines)', startAt: 7.0, doneAt: 9.2 },
            { title: 'Lock docs/STATE_CONTRACT.json & Demo payload', startAt: 9.0, doneAt: 10.8 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      sliceBackend: {
        id: 'demo-slice-1-fastapi_state',
        conversationId: null,
        name: 'slice-1-fastapi_state',
        displayName: '@slice-1-backend',
        role: 'worker',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'build',
        status: 'idle',
        activity: 'Warming up by the hearth',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Build backend/server.py (:8000) & /workflow-state', startAt: 14.0, doneAt: 16.8 },
            { title: 'Guard /ministries/* with _verify_consent_grant (403)', startAt: 16.5, doneAt: 18.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      sliceAdk: {
        id: 'demo-slice-2-adk_agent',
        conversationId: null,
        name: 'slice-2-adk_agent',
        displayName: '@slice-2-adk',
        role: 'worker',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'build',
        status: 'idle',
        activity: 'Refilling peppermint cocoa',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Build ADK 2.x Workflow + lazy OpenAPIToolset (:8081)', startAt: 14.0, doneAt: 22.5 },
            { title: 'Attach HITL callbacks & smoke_test_adk_agent.py', startAt: 22.5, doneAt: 26.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      slicePortal: {
        id: 'demo-slice-3-citizen_portal',
        conversationId: null,
        name: 'slice-3-citizen_portal',
        displayName: '@slice-3-portal',
        role: 'worker',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'build',
        status: 'idle',
        activity: 'Sipping spiced cocoa',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Build GoA Simple Launch -> 40/60 Split Portal (:3000)', startAt: 14.0, doneAt: 20.5 },
            { title: 'Wire explicit Demo | Live toggle, HITL & Receipts', startAt: 20.5, doneAt: 23.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      sliceMcp: {
        id: 'demo-slice-4-mcp_app_plugin',
        conversationId: null,
        name: 'slice-4-mcp_app_plugin',
        displayName: '@slice-4-mcp',
        role: 'worker',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'build',
        status: 'idle',
        activity: 'Warming up by the fire',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Build alberta-gov-plugin/ stdio MCP + ui:// bundle', startAt: 14.0, doneAt: 19.5 },
            { title: 'Run verify_mcp_plugin.py (SEP-1865 single-file HTML)', startAt: 19.5, doneAt: 21.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      uiPolish: {
        id: 'demo-ui-polish',
        conversationId: null,
        name: 'ui-polish',
        displayName: '@ui-polish',
        role: 'worker',
        model: 'gemini-4-neon',
        projectName,
        projectRoot,
        stage: 'e2e',
        status: 'idle',
        activity: 'Checking GoA contrast & 3s DOM',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Apply [frontend]/[backend] notes from docs/FEEDBACK.md', startAt: 29.0, doneAt: 35.0 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
      demoVerifier: {
        id: 'demo-stage-verifier',
        conversationId: null,
        name: 'stage-demo-verifier',
        displayName: '@demo-verifier',
        role: 'subagent',
        model: 'gemini-4-hydrogen',
        projectName,
        projectRoot,
        stage: 'deck',
        status: 'idle',
        activity: 'Verifying :3000, :8000, :8081 & MCP',
        focus: '',
        steps: makeDemoSteps(
          [
            { title: 'Run 3s DOM check & verify_mcp_plugin.py post-polish', startAt: 32.0, doneAt: 36.8 },
            { title: 'Confirm live :3000/:8000/:8081 & MCP plugin symlink', startAt: 37.0, doneAt: 41.5 },
          ],
          t,
        ),
        toolName: '',
        isStandby: false,
        isDemo: true,
        lastSeenMs: nowMs,
      },
    };

    if (t < 7) {
      // 0-7s: Phase 0 Fast Kickoff (1 scope question + optional alberta.ca check + Gemini/polyglot cache probe)
      phase = 0;
      currentStage = 'ideate';
      crew.coordinator.stage = 'ideate';
      crew.research.stage = 'ideate';

      if (t < 0.45) {
        // Brief beat at hearth so direct ?demo=1 loads also show characters standing up & walking through doorway
        crew.coordinator.status = 'idle';
        crew.coordinator.activity = 'Ready to kick off /vibe-sprint';
        crew.research.status = 'idle';
        crew.research.activity = 'Standing by for alberta.ca check';
        tickerAgent = '@coordinator';
        tickerText = 'Starting /vibe-sprint fast-demo workflow (4-slice ADK 2.x + MCP App)';
      } else if (t < 3.5) {
        crew.coordinator.status = 'grilling';
        crew.coordinator.activity = '1 fast scope question (your turn!)';
        crew.coordinator.focus = 'Confirming personas, GoA theme & Open Data toggle';
        crew.coordinator.toolName = 'ask_question';

        crew.research.status = 'working';
        crew.research.activity = 'Checking alberta.ca program URLs';
        crew.research.focus = 'Verifying public program eligibility & citations';
        crew.research.toolName = 'search_web';

        tickerAgent = '@coordinator';
        tickerText = 'Phase 0 Kickoff: 1 concise scope question & alberta.ca citation lookup';
      } else {
        crew.coordinator.status = 'working';
        crew.coordinator.activity = 'Probing Gemini + polyglot FE_KIT';
        crew.coordinator.focus = 'probe_gemini_env.mjs --seed-polyglot --write-env .env';
        crew.coordinator.toolName = 'run_command';

        crew.research.status = 'working';
        crew.research.activity = 'Attaching verified public URLs';
        crew.research.focus = 'Grounded citations ready for docs/STATE_CONTRACT.json';
        crew.research.toolName = 'search_web';

        tickerAgent = 'research';
        tickerText = 'Polyglot caches hardlinked (<1s) & gemini-4-neon verified in .env + alberta-direct/.env';
      }
    } else if (t < 14) {
      // 7-14s: Phase 1 Lean Contract Lock -> HITL Plan Review Gate
      phase = 1;
      currentStage = 'plan';
      crew.research.status = 'done';
      crew.research.activity = 'Hot cocoa break after citations!';

      if (t < 10.8) {
        crew.coordinator.status = 'working';
        crew.coordinator.stage = 'plan';
        crew.coordinator.activity = 'Locking SPEC.md & STATE_CONTRACT';
        crew.coordinator.focus = 'Running Phase 1 Lean Contract Lock (run_workflow)';
        crew.coordinator.toolName = 'run_workflow';

        crew.architect.status = 'working';
        crew.architect.stage = 'plan';
        crew.architect.activity = t < 9.0 ? 'Writing docs/SPEC.md (<=90 lines)' : 'Locking docs/STATE_CONTRACT.json';
        crew.architect.focus = 'Defining 4-slice ports, 403 consent guard & Demo payload';
        crew.architect.toolName = 'write_file';

        tickerAgent = 'agent-architect';
        tickerText = 'Phase 1 Lean Contract Lock: docs/SPEC.md & docs/STATE_CONTRACT.json';
      } else {
        // HITL Plan Review Gate pause before Wave 1 coding starts!
        activeGate = 'plan_review_gate';
        crew.architect.status = 'done';
        crew.architect.activity = 'Contract locked - sipping cocoa!';

        crew.coordinator.status = 'grilling';
        crew.coordinator.stage = 'plan';
        crew.coordinator.activity = 'HITL Plan Gate (your turn!)';
        crew.coordinator.focus = 'Presenting plan_review.md before launching 4 parallel slices';
        crew.coordinator.toolName = 'ask_question';

        tickerAgent = '@coordinator';
        tickerText = 'HITL Plan Review Gate: review plan_review.md, then resume_from="build"';
      }
    } else if (t < 29) {
      // 14-29s: Phase 2 Fixed 4-Way Parallel Build + Progressive Live Boot + Interactive Checkpoint
      phase = 2;
      currentStage = 'build';
      crew.architect.status = 'done';
      crew.architect.activity = 'Sipping cocoa by the hearth';

      const s1Done = t >= 18.5;
      const s4Done = t >= 21.5;
      const s3Done = t >= 23.5;
      const s2Done = t >= 26.5;

      crew.sliceBackend.status = s1Done ? 'done' : 'working';
      crew.sliceBackend.stage = 'build';
      crew.sliceBackend.activity = s1Done
        ? 'FastAPI :8000 LIVE - cocoa break!'
        : t < 16.5
          ? 'Building backend/server.py (:8000)'
          : 'Adding HTTP 403 consent guard';
      crew.sliceBackend.focus = 'Shared CITIZEN_STATE, OpenAPI docstrings & /consent/approve';
      crew.sliceBackend.toolName = t < 17.5 ? 'write_file' : 'run_command';

      crew.sliceAdk.status = s2Done ? 'done' : 'working';
      crew.sliceAdk.stage = 'build';
      crew.sliceAdk.activity = s2Done
        ? 'ADK 2.x :8081 LIVE - cocoa break!'
        : t < 20.5
          ? 'Wiring ADK 2.x Workflow + OpenAPI'
          : t < 24.0
            ? 'Adding HITL before_tool_callback'
            : 'Running smoke_test_adk_agent.py';
      crew.sliceAdk.focus = 'START -> workflow_planner -> ministry_executor on :8081';
      crew.sliceAdk.toolName = t < 24.0 ? 'write_file' : 'run_command';

      crew.slicePortal.status = s3Done ? 'done' : 'working';
      crew.slicePortal.stage = 'build';
      crew.slicePortal.activity = s3Done
        ? 'Portal :3000 LIVE - cocoa break!'
        : t < 19.5
          ? 'Building GoA Simple Launch -> 40/60'
          : 'Wiring Demo | Live toggle & Receipts';
      crew.slicePortal.focus = 'Official GoA alberta-direct theme + HITL gate on :3000';
      crew.slicePortal.toolName = t < 22.0 ? 'write_file' : 'run_command';

      crew.sliceMcp.status = s4Done ? 'done' : 'working';
      crew.sliceMcp.stage = 'build';
      crew.sliceMcp.activity = s4Done
        ? 'MCP ui:// PASS - cocoa break!'
        : t < 19.2
          ? 'Bundling SEP-1865 ui:// flowchart'
          : 'Running verify_mcp_plugin.py';
      crew.sliceMcp.focus = 'alberta-gov-plugin/ stdio MCP + app.callServerTool()';
      crew.sliceMcp.toolName = t < 19.2 ? 'write_file' : 'run_command';

      if (t >= 23.5 && t < 26.5) {
        // Multi-desk overlap: 3s headless DOM check lights up Desk 4 while ADK finishes at Desk 3
        crew.uiPolish.status = 'working';
        crew.uiPolish.stage = 'e2e';
        crew.uiPolish.activity = '3s headless DOM sanity check';
        crew.uiPolish.focus = 'capture_ui_audit.py --mode quick on http://127.0.0.1:3000';
        crew.uiPolish.toolName = 'run_command';
      }

      if (s2Done) {
        // Interactive Testing Checkpoint pause with all 3 servers live!
        activeGate = 'interactive_checkpoint';
        crew.coordinator.status = 'grilling';
        crew.coordinator.stage = 'build';
        crew.coordinator.activity = 'Interactive Checkpoint (your turn!)';
        crew.coordinator.focus = 'Test :3000 Demo+Live, :8000/docs & :8081; add FEEDBACK.md';
        crew.coordinator.toolName = 'ask_question';
      } else {
        crew.coordinator.status = 'working';
        crew.coordinator.stage = 'build';
        crew.coordinator.activity = !s1Done
          ? 'Running 4 parallel polyglot slices'
          : !s3Done
            ? 'Progressive boot: :8000 API LIVE!'
            : 'Progressive boot: :3000 Portal LIVE!';
        crew.coordinator.focus = 'Booting each server live as its Wave 1 slice finishes';
        crew.coordinator.toolName = 'run_workflow';
      }

      if (t < 18.5) {
        tickerAgent = '@coordinator';
        tickerText = 'Wave 1: 4 parallel slices (backend :8000 || ADK :8081 || portal :3000 || MCP ui://)';
      } else if (t < 21.5) {
        tickerAgent = '@slice-1-backend';
        tickerText = 'PROGRESSIVE BOOT: FastAPI :8000 LIVE (/docs, /openapi.json, 403 guard) while siblings build!';
      } else if (t < 23.5) {
        tickerAgent = '@slice-4-mcp';
        tickerText = 'SEP-1865 MCP App verified (verify_mcp_plugin.py PASS: ui://alberta-workflow/flow)';
      } else if (t < 26.5) {
        tickerAgent = '@slice-3-portal';
        tickerText = 'PROGRESSIVE BOOT: GoA Citizen Portal :3000 LIVE (Demo + Live modes) + 3s DOM check!';
      } else {
        tickerAgent = '@slice-2-adk';
        tickerText = 'ADK 2.x :8081 LIVE! Pausing at Interactive Testing Checkpoint (add notes to FEEDBACK.md)';
      }
    } else if (t < 37) {
      // 29-37s: Phase 3 On-Demand FEEDBACK.md Targeted Polish
      phase = 3;
      currentStage = 'e2e';
      crew.sliceBackend.status = 'done';
      crew.sliceBackend.activity = 'Toasting hot cocoa by the hearth';
      crew.sliceAdk.status = 'done';
      crew.sliceAdk.activity = 'Sipping espresso by the fire';
      crew.slicePortal.status = 'done';
      crew.slicePortal.activity = 'Warming hands by the fire';
      crew.sliceMcp.status = 'done';
      crew.sliceMcp.activity = 'MCP ui:// verified - cocoa break!';
      crew.coordinator.status = 'idle';
      crew.coordinator.activity = 'Monitoring on-demand Polish pass';

      crew.uiPolish.status = t < 35.0 ? 'working' : 'done';
      crew.uiPolish.stage = 'e2e';
      crew.uiPolish.activity = t < 35.0 ? 'Applying docs/FEEDBACK.md notes' : 'FEEDBACK.md resolved - cocoa!';
      crew.uiPolish.focus = 'Surgical polish + selective reload of modified services';
      crew.uiPolish.toolName = 'edit_file';

      if (t >= 32.0) {
        crew.demoVerifier.status = 'working';
        crew.demoVerifier.stage = 'e2e';
        crew.demoVerifier.activity = 'Post-polish 3s DOM & MCP check';
        crew.demoVerifier.focus = 'Confirming 0 console/5xx errors & MCP round-trip';
        crew.demoVerifier.toolName = 'run_command';
      }

      tickerAgent = t >= 34.5 ? '@demo-verifier' : '@ui-polish';
      tickerText =
        t >= 34.5
          ? 'Phase 3 Polish PASS! Selectively reloaded :3000; 0 DOM/console/5xx errors & MCP green'
          : 'Phase 3 On-Demand Polish: applying [frontend]/[backend] notes from docs/FEEDBACK.md';
    } else {
      // 37-45s: Phase 4-5 Fast Verification & Build Summary
      phase = 4;
      currentStage = 'deck';
      crew.uiPolish.status = 'done';
      crew.uiPolish.activity = 'Toasting peppermint cocoa!';
      crew.sliceBackend.status = 'done';
      crew.sliceAdk.status = 'done';
      crew.slicePortal.status = 'done';
      crew.sliceMcp.status = 'done';

      crew.demoVerifier.status = t >= 41.5 ? 'done' : 'working';
      crew.demoVerifier.stage = 'deck';
      crew.demoVerifier.activity = t >= 41.5 ? 'All 3 servers & MCP verified!' : 'Verifying :3000, :8000 & :8081';
      crew.demoVerifier.focus = 'Confirming live /api/health, ADK traces & zero-restart MCP link';
      crew.demoVerifier.toolName = 'run_command';

      crew.coordinator.status = t >= 41.5 ? 'done' : 'working';
      crew.coordinator.stage = 'deck';
      crew.coordinator.activity = t >= 41.5 ? 'Demo Ready (:3000/:8000/:8081)!' : 'Compiling Phase 5 Build Summary';
      crew.coordinator.focus = 'Demo Mode + Live Mode + ADK 2.x + AGY MCP App ready';
      crew.coordinator.toolName = 'run_command';

      tickerAgent = '@coordinator';
      tickerText =
        t >= 41.5
          ? 'Demo Ready! Portal :3000 (Demo+Live), API :8000, ADK :8081 & MCP ui:// verified!'
          : 'Phase 4-5 Fast Verification: all 4 slices green, printing live URLs & MCP symlink';
    }

    const demoTimeline = [
      {
        at: 0.45,
        agent: '@coordinator',
        stage: 'ideate',
        text: 'Phase 0 Kickoff: 1 concise scope question (your turn!)',
        kind: 'grill',
        status: 'grilling',
        toolName: 'ask_question',
      },
      {
        at: 0.8,
        agent: 'research',
        stage: 'ideate',
        text: 'Checking public alberta.ca & canada.ca program rules and URLs',
        kind: 'subagent',
        status: 'working',
        toolName: 'search_web',
      },
      {
        at: 3.5,
        agent: '@coordinator',
        stage: 'ideate',
        text: 'Completed: Polyglot caches hardlinked & gemini-4-neon probed into .env + alberta-direct/.env',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 7.2,
        agent: 'agent-architect',
        stage: 'plan',
        text: 'Phase 1 Lean Contract Lock: writing docs/SPEC.md (<=90 lines) & docs/STATE_CONTRACT.json',
        kind: 'subagent',
        status: 'working',
        toolName: 'write_file',
      },
      {
        at: 10.8,
        agent: '@coordinator',
        stage: 'plan',
        text: 'HITL Plan Review Gate: presenting plan_review.md for human approval before coding',
        kind: 'grill',
        status: 'grilling',
        toolName: 'ask_question',
      },
      {
        at: 14.1,
        agent: '@slice-1-backend',
        stage: 'build',
        text: 'Wave 1 Slice 1: Building backend/server.py (:8000) + HTTP 403 consent-guarded ministries',
        kind: 'swarm',
        status: 'working',
        toolName: 'write_file',
      },
      {
        at: 14.2,
        agent: '@slice-2-adk',
        stage: 'build',
        text: 'Wave 1 Slice 2: Building ADK 2.x Workflow (:8081) + lazy OpenAPIToolset + HITL callbacks',
        kind: 'swarm',
        status: 'working',
        toolName: 'write_file',
      },
      {
        at: 14.3,
        agent: '@slice-3-portal',
        stage: 'build',
        text: 'Wave 1 Slice 3: Building GoA Citizen Portal (:3000) with explicit Demo | Live switch',
        kind: 'swarm',
        status: 'working',
        toolName: 'write_file',
      },
      {
        at: 14.4,
        agent: '@slice-4-mcp',
        stage: 'build',
        text: 'Wave 1 Slice 4: Building alberta-gov-plugin/ SEP-1865 MCP App (ui://alberta-workflow/flow)',
        kind: 'swarm',
        status: 'working',
        toolName: 'write_file',
      },
      {
        at: 18.5,
        agent: '@slice-1-backend',
        stage: 'build',
        text: 'PROGRESSIVE BOOT: Shared FastAPI Backend LIVE at http://127.0.0.1:8000',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 21.5,
        agent: '@slice-4-mcp',
        stage: 'build',
        text: 'SEP-1865 MCP App Plugin verified (verify_mcp_plugin.py PASS)',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 23.5,
        agent: '@slice-3-portal',
        stage: 'build',
        text: 'PROGRESSIVE BOOT: GoA Citizen Portal LIVE at http://127.0.0.1:3000 (Demo + Live)',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 26.5,
        agent: '@slice-2-adk',
        stage: 'build',
        text: 'PROGRESSIVE BOOT: ADK 2.x Web Server LIVE at http://127.0.0.1:8081',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 26.8,
        agent: '@coordinator',
        stage: 'build',
        text: 'Interactive Testing Checkpoint: all 3 servers live - add notes to docs/FEEDBACK.md',
        kind: 'grill',
        status: 'grilling',
        toolName: 'ask_question',
      },
      {
        at: 29.2,
        agent: '@ui-polish',
        stage: 'e2e',
        text: 'Phase 3 On-Demand Polish: applying [frontend] & [backend] items from docs/FEEDBACK.md',
        kind: 'swarm',
        status: 'working',
        toolName: 'edit_file',
      },
      {
        at: 35.0,
        agent: '@demo-verifier',
        stage: 'e2e',
        text: 'Post-polish 3s DOM check & verify_mcp_plugin.py PASS (0 console/5xx errors)',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
      {
        at: 41.5,
        agent: '@coordinator',
        stage: 'deck',
        text: 'Demo Ready! :3000 Portal, :8000 API, :8081 ADK & alberta-gov-plugin/ verified!',
        kind: 'done',
        status: 'done',
        toolName: 'run_command',
      },
    ];

    const stageArtifacts = {
      ideate: t >= 3.5 ? ['alberta.ca URLs', '.env + alberta-direct/.env'] : ['alberta.ca URLs'],
      plan:
        t >= 10.8
          ? ['docs/SPEC.md', 'docs/STATE_CONTRACT.json', 'plan_review.md']
          : t >= 7
            ? ['docs/SPEC.md']
            : [],
      build:
        t >= 26.5
          ? ['backend/', 'alberta-direct/', 'frontend/', 'alberta-gov-plugin/']
          : t >= 18.5
            ? ['backend/', 'frontend/']
            : [],
      e2e: t >= 35 ? ['docs/FEEDBACK.md (resolved)', '3s DOM PASS'] : t >= 23.5 ? ['3s DOM check'] : [],
      deck: t >= 41.5 ? ['3 live servers', 'MCP ui:// PASS'] : t >= 37 ? ['Live checks'] : [],
    };

    const doneSet = new Set();
    if (phase >= 1) doneSet.add('ideate');
    if (phase >= 2) doneSet.add('plan');
    if (phase >= 3) doneSet.add('build');
    if (phase >= 4) doneSet.add('e2e');
    if (t >= 41.5) doneSet.add('deck');

    const demoAgents = Object.values(crew);
    const stageStatus = buildDemoStageStatusMap(STAGES, stageArtifacts, demoAgents, doneSet, currentStage);
    const completedStages = STAGES.filter((s) => stageStatus[s.id].isDone).map((s) => s.id);
    const activeStages = STAGES.filter((s) => stageStatus[s.id].isWorking).map((s) => s.id);

    const demoLocalServers = [];
    if (t >= 23.5) {
      demoLocalServers.push({
        id: 'demo-srv-3000',
        port: 3000,
        url: 'http://127.0.0.1:3000',
        host: '127.0.0.1',
        pid: 41204,
        kind: 'web',
        shortKind: 'WEB',
        label: 'Citizen Portal (Demo + Live)',
        framework: 'Vite + GoA',
        status: 'healthy',
        projectRoot,
        projectName,
        command: 'vite preview --outDir .vibe-preview-dist --port 3000',
        source: 'live_preview',
        isPreview: true,
        isTest: false,
        health: {
          ok: true,
          status: 'ok',
          liveReady: t >= 26.5,
          modelId: 'gemini-4-neon',
          provider: 'vertex',
        },
      });
    }
    if (t >= 26.5) {
      demoLocalServers.push({
        id: 'demo-srv-8081',
        port: 8081,
        url: 'http://127.0.0.1:8081',
        host: '127.0.0.1',
        pid: 41808,
        kind: 'adk',
        shortKind: 'ADK',
        label: 'ADK Web',
        framework: 'ADK 2.x Dev UI',
        status: 'healthy',
        projectRoot,
        projectName,
        command: 'adk web --host 127.0.0.1 --port 8081 .',
        source: 'live_preview',
        isPreview: true,
        isTest: false,
        health: {
          ok: true,
          status: 'ok',
          liveReady: true,
          modelId: 'gemini-4-neon',
          provider: 'vertex',
          adkApps: ['alberta_direct'],
        },
      });
    }
    if (t >= 18.5) {
      demoLocalServers.push({
        id: 'demo-srv-8000',
        port: 8000,
        url: 'http://127.0.0.1:8000',
        host: '127.0.0.1',
        pid: 41800,
        kind: 'api',
        shortKind: 'API',
        label: 'FastAPI Server',
        framework: 'FastAPI / Uvicorn',
        status: 'healthy',
        projectRoot,
        projectName,
        command: 'uvicorn server:app --host 127.0.0.1 --port 8000',
        source: 'live_preview',
        isPreview: true,
        isTest: false,
        health: {
          ok: true,
          status: 'ok',
          liveReady: true,
          adkReachable: t >= 26.5,
          agentStatus: t >= 26.5 ? 'ready' : 'adk_starting',
          modelId: 'gemini-4-neon',
          provider: 'vertex',
        },
      });
    }

    const demoTokenUsage = computeDemoTokenUsage(
      [
        { agent: crew.coordinator, start: 0.4, end: 44, target: 42400 },
        { agent: crew.research, start: 0.5, end: 7, target: 18600 },
        { agent: crew.architect, start: 7, end: 10.8, target: 28900 },
        { agent: crew.sliceBackend, start: 14, end: 18.5, target: 52400 },
        { agent: crew.sliceAdk, start: 14, end: 26.5, target: 68200 },
        { agent: crew.slicePortal, start: 14, end: 23.5, target: 86400 },
        { agent: crew.sliceMcp, start: 14, end: 21.5, target: 44800 },
        { agent: crew.uiPolish, start: 29, end: 35, target: 26500 },
        { agent: crew.demoVerifier, start: 32, end: 41.5, target: 19400 },
      ],
      t,
    );

    const demoTicker = demoTimeline
      .filter((ev) => t >= ev.at)
      .reverse()
      .map((ev) => ({
        ts: new Date(nowMs - Math.max(0, Math.round((t - ev.at) * 1000))).toISOString(),
        agent: ev.agent,
        stage: ev.stage,
        text: ev.text,
        shortText: ev.text,
        kind: ev.kind,
        status: ev.status,
        toolName: ev.toolName,
        projectName,
        convId: '',
      }));

    const demoDoneStages = STAGES.filter((s) => stageStatus[s.id].isDone).map((s) => ({
      id: s.id,
      label: s.label,
      artifacts: stageStatus[s.id].artifacts,
    }));

    const demoActiveNow = demoAgents
      .filter((a) => isOnStageStatus(a.status))
      .map((a) => ({
        id: a.id,
        agent: a.displayName,
        stage: a.stage,
        status: a.status,
        activity: a.activity,
        focus: a.focus || '',
        toolName: a.toolName,
        projectName,
      }));

    const { doneSteps, inProgressSteps } = buildDemoStepSummaries(demoAgents);
    const demoSlices = [
      {
        id: 'slice-1',
        title: 'Shared FastAPI Backend',
        kind: 'fastapi_state',
        wave: 1,
        execution: 'parallel',
        status: t < 14 ? 'pending' : t < 18.5 ? 'working' : 'done',
        dependsOn: [],
      },
      {
        id: 'slice-2',
        title: 'ADK 2.x Workflow Agent',
        kind: 'adk_agent',
        wave: 1,
        execution: 'parallel',
        status: t < 14 ? 'pending' : t < 26.5 ? 'working' : 'done',
        dependsOn: [],
      },
      {
        id: 'slice-3',
        title: 'Citizen Web Portal',
        kind: 'citizen_portal',
        wave: 1,
        execution: 'parallel',
        status: t < 14 ? 'pending' : t < 23.5 ? 'working' : 'done',
        dependsOn: [],
      },
      {
        id: 'slice-4',
        title: 'AGY MCP App Plugin',
        kind: 'mcp_app_plugin',
        wave: 1,
        execution: 'parallel',
        status: t < 14 ? 'pending' : t < 21.5 ? 'working' : 'done',
        dependsOn: [],
      },
    ];
    const demoCompletedSlices = demoSlices.filter((s) => s.status === 'done').length;
    const demoWorkingSlices = demoSlices.filter((s) => s.status === 'working');
    const demoCurrentSlice =
      demoWorkingSlices.length > 0
        ? demoSlices.findIndex((s) => s.id === demoWorkingSlices[0].id) + 1
        : demoCompletedSlices;
    const demoCurrentWave = t < 14 ? 0 : 1;
    const demoVsmStatus =
      t < 6 ? 'researching' : t < 14 ? 'locked' : t < 26.5 ? 'building' : 'verified';
    const demoValueStream = {
      source: 'docs/STATE_CONTRACT.json',
      status: demoVsmStatus,
      persona: 'Marcus & Jen (Red Deer - First-Time Parents)',
      as_is: {
        touch_minutes: 95,
        wait_days: 28,
        portal_handoffs: 4,
        fields_retyped: 42,
        flow_efficiency_pct: 0.24,
      },
      to_be: {
        touch_minutes: 4,
        wait_days: 0,
        portal_handoffs: 1,
        fields_retyped: 0,
        flow_efficiency_pct: 100.0,
      },
      savings: {
        touch_minutes_saved: 91,
        wait_days_saved: 28,
        fields_eliminated: 42,
        handoffs_eliminated: 3,
        statutory_guardrails_preserved: 2,
        citizen_plain_summary:
          'About 4 minutes online today instead of 95 minutes across 4 separate forms, with 0 personal details retyped.',
      },
      bottleneck_boundary:
        'Optional printable paper mail to the Canada Revenue Agency adds about 21 days postal wait if selected.',
      rework_traps_prevented: [
        '60-minute session timeout wipe on Online Birth Registry',
        'Missing Canada Revenue Agency Form RC65 marital-status sync',
      ],
      steps: [
        {
          id: 'birth_reg',
          agency: 'Alberta Vital Statistics',
          action: 'Register newborn birth record and emit birth registration ID',
          execution_mode: 'hitl_consent',
          status: t < 18.5 ? 'planned' : 'verified',
          chosen_paper_mail: false,
          vsm: {
            step_class: 'statutory_guardrail',
            as_is_touch_minutes: 35,
            to_be_touch_minutes: 1,
            as_is_wait_days: 7,
            to_be_wait_days: 0,
            paper_mail_wait_days: 0,
            fields_reused: 14,
            handoff_agency: 'Alberta Vital Statistics',
            rework_trap_prevented: '60-minute session timeout wipe on Online Birth Registry',
          },
        },
        {
          id: 'ahcip_add',
          agency: 'Alberta Health Care Insurance Plan',
          action: 'Add newborn dependant to family provincial health coverage',
          execution_mode: 'auto_api',
          status: t < 19.5 ? 'planned' : 'verified',
          chosen_paper_mail: false,
          vsm: {
            step_class: 'value_add',
            as_is_touch_minutes: 15,
            to_be_touch_minutes: 1,
            as_is_wait_days: 7,
            to_be_wait_days: 0,
            paper_mail_wait_days: 14,
            fields_reused: 8,
            handoff_agency: 'Alberta Health Care Insurance Plan',
            rework_trap_prevented: 'Eliminates manual paper Notice of Change form at registry counter',
          },
        },
        {
          id: 'service_canada_sin',
          agency: 'Service Canada',
          action: 'Chain birth registration ID to request newborn Social Insurance Number',
          execution_mode: 'hitl_consent',
          status: t < 23.5 ? 'planned' : 'verified',
          chosen_paper_mail: false,
          vsm: {
            step_class: 'statutory_guardrail',
            as_is_touch_minutes: 20,
            to_be_touch_minutes: 1,
            as_is_wait_days: 7,
            to_be_wait_days: 0,
            paper_mail_wait_days: 21,
            fields_reused: 10,
            handoff_agency: 'Service Canada',
            rework_trap_prevented: 'Prevents mismatched parent details across provincial and federal filings',
          },
        },
        {
          id: 'cra_ccb',
          agency: 'Canada Revenue Agency',
          action: 'Verify marital status sync and enroll in Canada Child Benefit',
          execution_mode: 'hitl_consent',
          status: t < 26.5 ? 'planned' : 'verified',
          chosen_paper_mail: false,
          vsm: {
            step_class: 'value_add',
            as_is_touch_minutes: 25,
            to_be_touch_minutes: 1,
            as_is_wait_days: 7,
            to_be_wait_days: 0,
            paper_mail_wait_days: 21,
            fields_reused: 10,
            handoff_agency: 'Canada Revenue Agency',
            rework_trap_prevented: 'Missing Canada Revenue Agency Form RC65 marital-status sync',
          },
        },
      ],
    };

    return {
      mode: 'demo',
      demoPhase: phase,
      updatedAt: nowIso,
      filterMode: 'all',
      selectedProjects: [],
      projectRoot,
      projectName,
      pinSource: 'demo',
      conversationCount: demoAgents.length,
      projects: [
        {
          path: projectRoot,
          name: projectName,
          activeCount: demoActiveNow.length,
          conversationCount: demoAgents.length,
          selected: true,
        },
      ],
      swarmTitle: 'Alberta Direct 4-Slice Fast-Demo (45s)',
      currentStage,
      completedStages,
      activeStages,
      stageStatus,
      valueStream: demoValueStream,
      competition: {
        mode: 'unified',
        architecture: 'polyglot_adk_mcp',
        modelId: 'gemini-4-neon',
        stageGroup: 'Alberta Direct',
        includeAdk: true,
        currentSlice: demoCurrentSlice,
        completedSlices: demoCompletedSlices,
        totalSlices: demoSlices.length,
        currentWave: demoCurrentWave,
        totalWaves: 1,
        parallelActive: demoWorkingSlices.length,
        slices: demoSlices,
        previewUrl: 'http://127.0.0.1:3000',
        previewStatus: t >= 23.5 ? 'running' : t >= 18.5 ? 'starting' : 'stopped',
        backendUrl: t >= 18.5 ? 'http://127.0.0.1:8000' : '',
        adkUrl: t >= 26.5 ? 'http://127.0.0.1:8081' : '',
        mcpStatus: t >= 21.5 ? 'pass' : 'pending',
        gate: activeGate,
      },
      localServers: demoLocalServers,
      stages: STAGES,
      stageVariant: 'unified',
      agents: demoAgents,
      tokenUsage: demoTokenUsage,
      ticker:
        demoTicker.length > 0
          ? demoTicker
          : [
              {
                ts: nowIso,
                agent: tickerAgent,
                stage: currentStage,
                text: tickerText,
                shortText: tickerText,
                kind: 'demo',
                status: 'working',
                toolName: '',
                projectName,
                convId: '',
              },
            ],
      logSummary: {
        activeNow: demoActiveNow,
        doneStages: demoDoneStages,
        doneSteps,
        inProgressSteps,
      },
    };
  }
  // --- END UNIFIED_DEMO_STATE ---

  function buildDemoState(elapsed) {
    const t = ((Number(elapsed) || 0) % DEMO_DURATION + DEMO_DURATION) % DEMO_DURATION;
    const state = buildUnifiedDemoState(elapsed);

    const phase = Number.isFinite(state.demoPhase) ? state.demoPhase : 0;
    if (phase !== appState.lastDemoPhase) {
      appState.lastDemoPhase = phase;
      const layout = appState.layout;
      if (layout && phase === 4) {
        spawnCelebration(layout.desks.e2e.x, layout.desks.e2e.y - 18, 1.15);
      }
      if (layout && phase === 0 && appState.demoElapsed > 5) {
        spawnCelebration(layout.desks.deck.x, layout.desks.deck.y - 20, 1.5);
      }
    }

    if (t >= 41.5 && t < 41.7 && appState.layout) {
      spawnCelebration(appState.layout.desks.deck.x, appState.layout.desks.deck.y - 22, 1.5);
    }

    return state;
  }

  // ---------- Live API Polling ----------
  function getConversationId() {
    if (urlConv) return urlConv;
    if (window.sidecar && typeof window.sidecar.conversationId === 'string') {
      return window.sidecar.conversationId;
    }
    return '';
  }

  function formatProjectDisplayPath(rawPath) {
    if (!rawPath) return '';
    if (rawPath.startsWith('name:')) {
      return `Matches project named "${rawPath.slice(5)}"`;
    }
    return rawPath;
  }

  function setFilterPopoverOpen(open) {
    if (!projectFilterPopoverEl || !btnProjectFilter) return;
    projectFilterPopoverEl.hidden = !open;
    btnProjectFilter.setAttribute('aria-expanded', String(open));
    if (pinPathErrorEl) pinPathErrorEl.hidden = true;
  }

  function syncProjectSelector(data) {
    if (!btnProjectFilter || !projectFilterLabelEl) return;
    const projects = Array.isArray(data.projects) ? data.projects : [];
    const filterMode = data.filterMode === 'selected' ? 'selected' : 'all';
    const selectedProjects = Array.isArray(data.selectedProjects) ? data.selectedProjects : [];
    const isFiltered = filterMode === 'selected';

    let buttonText = 'All Projects';
    if (!isFiltered && projects.length > 1) {
      buttonText = `All Projects (${projects.length})`;
    } else if (isFiltered) {
      if (selectedProjects.length === 0) {
        buttonText = 'No Projects';
      } else if (selectedProjects.length === 1) {
        buttonText = `Only: ${data.projectName || selectedProjects[0]}`;
      } else {
        buttonText = `${selectedProjects.length} Projects`;
      }
    }

    projectFilterLabelEl.textContent = buttonText;
    btnProjectFilter.classList.toggle('is-filtered', isFiltered);
    btnProjectFilter.title = isFiltered
      ? selectedProjects.length === 1
        ? `Showing only ${data.projectName || selectedProjects[0]} (${data.conversationCount || 0} conversations)`
        : `Limiting view to ${selectedProjects.length} selected projects`
      : `Showing all projects (${projects.length} detected) - click to limit view`;

    if (btnFilterAll) {
      btnFilterAll.classList.toggle('is-active', !isFiltered);
      btnFilterAll.setAttribute('aria-pressed', String(!isFiltered));
    }

    if (filterScopeSummaryEl) {
      if (!isFiltered) {
        filterScopeSummaryEl.textContent =
          projects.length > 0 ? `Showing all (${projects.length})` : 'Showing all';
      } else {
        const shownCount = projects.filter((p) => p.selected).length || selectedProjects.length;
        filterScopeSummaryEl.textContent =
          projects.length > 0
            ? `${shownCount} of ${projects.length} shown`
            : `${selectedProjects.length} selected`;
      }
    }

    if (!projectFilterListEl) return;

    const listKey = `${filterMode}|${selectedProjects.join(',')}|${projects
      .map((p) => `${p.path}:${p.selected ? 1 : 0}:${p.activeCount}:${p.conversationCount}`)
      .join(',')}`;

    if (listKey === appState.lastProjectListKey) return;
    appState.lastProjectListKey = listKey;

    projectFilterListEl.textContent = '';

    if (projects.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'filter-project-empty';
      emptyEl.textContent = 'No projects detected yet. Enter a project name or folder path below.';
      projectFilterListEl.appendChild(emptyEl);
      return;
    }

    for (const proj of projects) {
      const isChecked = isFiltered ? Boolean(proj.selected) : true;
      const row = document.createElement('div');
      row.className = `filter-project-row${isFiltered && isChecked ? ' is-selected' : ''}`;

      const label = document.createElement('label');
      label.className = 'filter-project-check';
      label.title = formatProjectDisplayPath(proj.path);

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = isChecked;
      checkbox.setAttribute('aria-label', `Show project ${proj.name || proj.path}`);
      checkbox.addEventListener('change', () => {
        const currentSelected = new Set(
          isFiltered
            ? projects.filter((p) => p.selected).map((p) => p.path)
            : projects.map((p) => p.path),
        );
        if (checkbox.checked) {
          currentSelected.add(proj.path);
        } else {
          currentSelected.delete(proj.path);
        }
        const nextList = Array.from(currentSelected);
        if (nextList.length === projects.length && projects.length > 0) {
          applyProjectFilter('all', []);
        } else {
          applyProjectFilter('selected', nextList);
        }
      });

      const meta = document.createElement('span');
      meta.className = 'filter-project-meta';

      const nameLine = document.createElement('span');
      nameLine.className = 'filter-project-name-line';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'filter-project-name';
      nameSpan.textContent = proj.name || proj.path;
      nameLine.appendChild(nameSpan);

      if (proj.activeCount > 0) {
        const liveSpan = document.createElement('span');
        liveSpan.className = 'filter-project-live';
        liveSpan.textContent = `${proj.activeCount} live`;
        nameLine.appendChild(liveSpan);
      }

      const pathSpan = document.createElement('span');
      pathSpan.className = 'filter-project-path';
      pathSpan.textContent = formatProjectDisplayPath(proj.path);

      meta.appendChild(nameLine);
      meta.appendChild(pathSpan);
      label.appendChild(checkbox);
      label.appendChild(meta);

      const actionsWrap = document.createElement('div');
      actionsWrap.className = 'filter-row-actions';

      const onlyBtn = document.createElement('button');
      onlyBtn.type = 'button';
      onlyBtn.className = 'filter-only-btn';
      onlyBtn.textContent = 'Only';
      onlyBtn.title = `Show only ${proj.name || proj.path}`;
      const safeTestSlug = String(proj.name || 'project')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      onlyBtn.setAttribute('data-testid', `btn-only-${safeTestSlug}`);
      onlyBtn.addEventListener('click', async () => {
        await applyProjectFilter('selected', [proj.path]);
        setFilterPopoverOpen(false);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'filter-remove-btn';
      removeBtn.innerHTML = '&times;';
      removeBtn.title = `Remove ${proj.name || proj.path} from list`;
      removeBtn.setAttribute('aria-label', `Remove project ${proj.name || proj.path} from list`);
      removeBtn.setAttribute('data-testid', `btn-remove-${safeTestSlug}`);
      removeBtn.addEventListener('click', async (event) => {
        event.stopPropagation();
        removeBtn.disabled = true;
        await removeProjectFromList(proj.path);
      });

      actionsWrap.appendChild(onlyBtn);
      actionsWrap.appendChild(removeBtn);

      row.appendChild(label);
      row.appendChild(actionsWrap);
      projectFilterListEl.appendChild(row);
    }
  }

  async function removeProjectFromList(projectPath) {
    const cleanPath = String(projectPath || '').trim();
    if (!cleanPath) return { ok: false, error: 'Missing project path' };

    try {
      const resp = await fetch('/api/projects/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: cleanPath }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        if (pinPathErrorEl) {
          pinPathErrorEl.textContent = errData.error || 'Unable to remove project';
          pinPathErrorEl.hidden = false;
        }
        return { ok: false, error: errData.error || 'Unable to remove project' };
      }
      if (appState.projectOverride === cleanPath) {
        appState.projectOverride = '';
      }
      if (appState.projectsOverride) {
        const remaining = appState.projectsOverride
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item && item !== cleanPath);
        appState.projectsOverride = remaining.join(',');
      }
    } catch (_) {
      return { ok: false, error: 'Unable to reach stage server' };
    }

    appState.lastProjectListKey = '';
    await pollLiveState();
    return { ok: true };
  }

  async function applyProjectFilter(mode, projectList) {
    const normalizedMode = mode === 'selected' ? 'selected' : 'all';
    const cleanList =
      normalizedMode === 'selected' && Array.isArray(projectList)
        ? projectList.map((p) => String(p || '').trim()).filter(Boolean)
        : [];

    try {
      const resp = await fetch('/api/filter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: normalizedMode, projects: cleanList }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        return { ok: false, error: errData.error || 'Unable to update project filter' };
      }
      // Server filter persisted; clear URL overrides so server filter drives all views
      appState.projectOverride = '';
      appState.projectsOverride = '';
      appState.filterOverride = '';
    } catch (_) {
      if (normalizedMode === 'all') {
        appState.filterOverride = 'all';
        appState.projectOverride = '';
        appState.projectsOverride = '';
      } else {
        appState.filterOverride = '';
        appState.projectOverride = '';
        appState.projectsOverride = cleanList.join(',');
      }
    }

    appState.lastProjectListKey = '';
    await pollLiveState();
    return { ok: true };
  }

  async function pollLiveState() {
    if (appState.pollInFlight) return;
    appState.pollInFlight = true;
    try {
      const conv = getConversationId();
      const qs = new URLSearchParams();
      if (conv) qs.set('conv', conv);
      if (appState.filterOverride) qs.set('filter', appState.filterOverride);
      if (appState.projectsOverride) qs.set('projects', appState.projectsOverride);
      else if (appState.projectOverride) qs.set('project', appState.projectOverride);
      const queryStr = qs.toString();
      const url = queryStr ? `/api/state?${queryStr}` : '/api/state';
      const resp = await fetch(url, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data === 'object') {
          appState.liveData = {
            mode: data.mode || 'standby',
            updatedAt: data.updatedAt || new Date().toISOString(),
            filterMode: data.filterMode === 'selected' ? 'selected' : 'all',
            selectedProjects: Array.isArray(data.selectedProjects) ? data.selectedProjects : [],
            projectRoot: data.projectRoot || null,
            projectName: data.projectName || '',
            pinSource: data.pinSource || 'all',
            conversationCount: Number(data.conversationCount) || 0,
            projects: Array.isArray(data.projects) ? data.projects : [],
            swarmTitle: data.swarmTitle || '',
            currentStage: STAGE_MAP[data.currentStage] ? data.currentStage : 'ideate',
            completedStages: Array.isArray(data.completedStages) ? data.completedStages : [],
            activeStages: Array.isArray(data.activeStages) ? data.activeStages : [],
            stageStatus: data.stageStatus && typeof data.stageStatus === 'object' ? data.stageStatus : null,
            competition: data.competition && typeof data.competition === 'object' ? data.competition : null,
            localServers: Array.isArray(data.localServers) ? data.localServers : [],
            stages: Array.isArray(data.stages) && data.stages.length === 5 ? data.stages : STAGES,
            stageVariant: 'unified',
            agents: Array.isArray(data.agents) && data.agents.length > 0 ? data.agents : DEFAULT_STANDBY_CREW,
            tokenUsage:
              data.tokenUsage && typeof data.tokenUsage === 'object' && Array.isArray(data.tokenUsage.byAgent)
                ? data.tokenUsage
                : { total: 0, input: 0, cacheRead: 0, output: 0, turns: 0, byAgent: [] },
            ticker: Array.isArray(data.ticker) ? data.ticker : [],
            logSummary: data.logSummary && typeof data.logSummary === 'object'
              ? {
                  activeNow: Array.isArray(data.logSummary.activeNow) ? data.logSummary.activeNow : [],
                  doneStages: Array.isArray(data.logSummary.doneStages) ? data.logSummary.doneStages : [],
                  doneSteps: Array.isArray(data.logSummary.doneSteps) ? data.logSummary.doneSteps : [],
                  inProgressSteps: Array.isArray(data.logSummary.inProgressSteps) ? data.logSummary.inProgressSteps : [],
                }
              : {
                  activeNow: [],
                  doneStages: [],
                  doneSteps: [],
                  inProgressSteps: [],
                },
          };
          syncProjectSelector(appState.liveData);
          if (!appState.demoMode) {
            applyStateToUI(appState.liveData);
          }
        }
      }
    } catch (_) {
      // Quietly keep previous state when offline or restarting server
    } finally {
      appState.pollInFlight = false;
    }
  }

  // ---------- UI Sync (Header, Pills, Counter, Ticker, Inspect Drawer) ----------
  function formatClock(isoStr) {
    try {
      const d = isoStr ? new Date(isoStr) : new Date();
      if (Number.isNaN(d.getTime())) return '--:--:--';
      return d.toTimeString().slice(0, 8);
    } catch (_) {
      return '--:--:--';
    }
  }

  function getStageVisualState(state, stageId) {
    const stObj = STAGE_MAP[stageId];
    const activeStageObj = STAGE_MAP[state?.currentStage] || STAGES[0];
    const hasRichStageStatus =
      state &&
      state.stageStatus &&
      typeof state.stageStatus === 'object' &&
      state.stageStatus[stageId];

    if (hasRichStageStatus) {
      const info = state.stageStatus[stageId];
      const isWorking = Boolean(info.isWorking);
      const isDone = Boolean(info.isDone);
      const isInProgress = Boolean(info.isInProgress) && !isDone && !isWorking;
      return {
        isWorking,
        isDone,
        isInProgress,
        status: isWorking ? 'working' : isDone ? 'done' : isInProgress ? 'in_progress' : 'pending',
        workingCount: Number(info.workingCount) || 0,
        artifacts: Array.isArray(info.artifacts) ? info.artifacts : [],
      };
    }

    const completedSet = Array.isArray(state?.completedStages) ? new Set(state.completedStages) : null;
    const isDone = completedSet && completedSet.size > 0
      ? completedSet.has(stageId)
      : Boolean(stObj && stObj.index < activeStageObj.index);
    const isWorking = stageId === activeStageObj.id && !isDone;
    return {
      isWorking,
      isDone,
      isInProgress: false,
      status: isWorking ? 'working' : isDone ? 'done' : 'pending',
      workingCount: 0,
      artifacts: [],
    };
  }

  function applyStateToUI(state) {
    appState.activeState = state;
    syncActorsWithState(state);

    // Mode badge
    const mode = appState.demoMode ? 'demo' : state.mode === 'live' ? 'live' : 'standby';
    modeBadgeEl.textContent = mode.toUpperCase();
    modeBadgeEl.className = `mode-badge mode-${mode}`;

    // Swarm title tag
    if (state.swarmTitle) {
      swarmTagEl.textContent = state.swarmTitle;
      swarmTagEl.hidden = false;
    } else {
      swarmTagEl.hidden = true;
    }

    // Counter
    let onStageCount = 0;
    let inCoffeeCount = 0;
    for (const actor of actors.values()) {
      if (isOnStageStatus(actor.agent.status)) {
        onStageCount += 1;
      } else {
        inCoffeeCount += 1;
      }
    }
    const convSuffix =
      !appState.demoMode && state.conversationCount > 1
        ? ` | ${state.conversationCount} chats`
        : '';
    counterEl.textContent = `${onStageCount} on stage | ${inCoffeeCount} in coffee shop${convSuffix}`;

    // Stage progress pills (real artifact + live agent status when available; positional fallback in Demo Mode)
    const activeStageObj = getStageMeta(state, state.currentStage);
    const pillEls = stagePillsEl.querySelectorAll('.stage-pill');
    let doneCount = 0;

    pillEls.forEach((el) => {
      const stId = el.getAttribute('data-stage');
      const stObj = getStageMeta(state, stId);
      const idxEl = el.querySelector('.pill-idx');
      const nameEl = el.querySelector('.pill-name');
      const statusEl = el.querySelector('.pill-status');
      const visual = getStageVisualState(state, stId);

      if (visual.isDone) doneCount += 1;

      const isActive = visual.isWorking;
      const isDone = visual.isDone;
      const isInProgress = visual.isInProgress && !isActive && !isDone;
      const isPending = !isActive && !isDone && !isInProgress;

      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-done', isDone);
      el.classList.toggle('is-in-progress', isInProgress);
      el.classList.toggle('is-pending', isPending);
      el.setAttribute('data-status', visual.status);

      if (idxEl && stObj) {
        idxEl.textContent = isDone ? '✓' : String(stObj.index);
      }
      if (nameEl && stObj) {
        nameEl.textContent = stObj.label;
      }
      if (statusEl) {
        statusEl.textContent = isActive ? 'LIVE' : isDone ? 'DONE' : isInProgress ? 'WIP' : '';
      }

      const stageLabel = stObj ? stObj.label : stId;
      const statusLabel = isActive ? 'in progress (live)' : isDone ? 'complete' : isInProgress ? 'in progress' : 'pending';
      el.setAttribute('aria-label', `${stageLabel}: ${statusLabel}`);

      const parts = [`${stageLabel}: ${statusLabel}`];
      if (visual.workingCount > 0) parts.push(`${visual.workingCount} active`);
      if (visual.artifacts.length > 0) {
        parts.push(`Artifacts: ${visual.artifacts.join(', ')}`);
      }
      el.title = parts.join(' - ');
    });

    if (stageProgressEl) {
      const allDone = doneCount >= STAGES.length;
      stageProgressEl.textContent = allDone
        ? `✓ ${doneCount}/${STAGES.length} done`
        : `${doneCount}/${STAGES.length} done`;
      stageProgressEl.classList.toggle('has-progress', doneCount > 0 && !allDone);
      stageProgressEl.classList.toggle('all-done', allDone);
      stageProgressEl.title = `${doneCount} of ${STAGES.length} competition stages completed`;
    }

    // Dynamic slice / wave / preview progress pill
    const comp = state && state.competition && typeof state.competition === 'object' ? state.competition : null;
    if (sliceProgressPillEl) {
      if (comp && comp.totalSlices > 0) {
        const activeSlice = Math.max(0, Number(comp.currentSlice) || 0);
        const doneSlices = Math.max(0, Number(comp.completedSlices) || 0);
        const totalSlices = Number(comp.totalSlices) || 0;
        const currentWave = Math.max(0, Number(comp.currentWave) || 0);
        const totalWaves = Math.max(0, Number(comp.totalWaves) || 0);
        const compSlices = Array.isArray(comp.slices) ? comp.slices : [];
        const parallelActive = Math.max(
          0,
          Number.isFinite(Number(comp.parallelActive))
            ? Number(comp.parallelActive)
            : compSlices.filter((s) => s && s.status === 'working').length,
        );
        const previewLive = comp.previewStatus === 'running';
        const sliceNum = activeSlice > 0 ? activeSlice : doneSlices;
        const wavePrefix = totalWaves > 1 && currentWave > 0 ? `W${currentWave}/${totalWaves} · ` : '';

        let baseText;
        if (doneSlices >= totalSlices && totalSlices > 0) {
          baseText = `✓ ${totalSlices}/${totalSlices} slices`;
        } else if (parallelActive > 1) {
          baseText = `${wavePrefix}${doneSlices}/${totalSlices} slices (${parallelActive}∥)`;
        } else if (sliceNum > 0) {
          baseText = `${wavePrefix}Slice ${sliceNum}/${totalSlices}`;
        } else {
          baseText = totalWaves > 1 ? `${totalSlices} slices · ${totalWaves}w` : `${totalSlices} slices`;
        }

        sliceProgressPillEl.textContent = previewLive ? `${baseText} · Preview` : baseText;
        sliceProgressPillEl.classList.toggle('has-preview', previewLive);
        const archNote = comp.architecture ? ` (${comp.architecture}${comp.modelId && comp.modelId !== 'none' ? ` / ${comp.modelId}` : ''})` : '';
        const waveNote = totalWaves > 0 ? ` across ${totalWaves} wave${totalWaves === 1 ? '' : 's'}` : '';
        const tooltipLines = [
          `${doneSlices}/${totalSlices} slices complete${waveNote}${archNote}${previewLive && comp.previewUrl ? ` - Live Preview: ${comp.previewUrl}` : ''}`,
        ];
        if (compSlices.length > 0) {
          for (const sl of compSlices) {
            const icon = sl.status === 'done' ? '✓' : sl.status === 'working' ? '⚡' : '○';
            const modeTag = sl.execution === 'parallel' ? 'parallel' : 'serial';
            tooltipLines.push(`${icon} W${sl.wave || 1} [${modeTag}] ${sl.title || sl.id}`);
          }
          tooltipLines.push('Click to inspect Slice & Wave Plan');
        }
        sliceProgressPillEl.title = tooltipLines.join('\n');
        sliceProgressPillEl.hidden = false;
      } else {
        sliceProgressPillEl.hidden = true;
      }
    }

    // Dynamic Value Stream Mapping pill & live modal sync
    const vs = state && state.valueStream && typeof state.valueStream === 'object' ? state.valueStream : null;
    appState.latestValueStream = vs;
    if (vsmProgressPillEl) {
      if (vs && vs.as_is && vs.to_be) {
        const eff = computeEffectiveVsm(vs, appState.vsmSimulatePaper);
        const statusTag = String(vs.status || 'locked').toLowerCase();
        vsmProgressPillEl.textContent =
          statusTag === 'researching'
            ? `VSM · As-Is ${eff.asIsTouch}m / ${eff.asIsWait}d`
            : `VSM · ${eff.asIsTouch}m→${eff.toBeTouch}m · ${eff.asIsWait}d→${eff.toBeWait}d`;
        vsmProgressPillEl.classList.toggle('is-verified', statusTag === 'verified');
        vsmProgressPillEl.title = [
          `Value Stream Map (${vs.persona || 'Active Citizen Journey'})`,
          `Active Touch Time: ${eff.asIsTouch}m -> ${eff.toBeTouch}m`,
          `Calendar Wait: ${eff.asIsWait}d -> ${eff.toBeWait}d`,
          `Flow Efficiency: ${eff.asIsEff}% -> ${eff.toBeEff}%`,
          `Statutory Guardrails Preserved: ${eff.guardrails}`,
          'Click to open interactive Value Stream Map',
        ].join('\n');
        vsmProgressPillEl.hidden = false;
        if (appState.vsmOpen) {
          renderVsmModal(vs);
        }
      } else {
        vsmProgressPillEl.hidden = true;
      }
    }

    // Bottom ticker (ticker[0] is newest-first from server.mjs)
    const latest = state.ticker && state.ticker.length > 0 ? state.ticker[0] : null;
    if (latest) {
      const stLabel = (getStageMeta(state, latest.stage)?.label || activeStageObj.label).toUpperCase();
      tickerStageEl.textContent = stLabel;
      tickerAgentEl.textContent = latest.agent || '@coordinator';
      tickerTextEl.textContent = latest.shortText || latest.text || 'Active on stage';
      tickerTimeEl.textContent = formatClock(latest.ts);
    } else {
      tickerStageEl.textContent = activeStageObj.label.toUpperCase();
      tickerAgentEl.textContent = state.projectName ? `[${state.projectName}]` : '@coordinator';
      tickerTextEl.textContent =
        onStageCount > 0
          ? `${onStageCount} active on stage at ${activeStageObj.label}`
          : state.projectName
            ? `Pinned to ${state.projectName} - crew warming up in Cocoa & Code`
            : 'Crew warming up by the open fireplace in Cocoa & Code';
      tickerTimeEl.textContent = formatClock(state.updatedAt);
    }

    renderLocalServerPills(state);
    renderActivityLog(state, doneCount);

    // Keep open inspect drawer live-updated
    if (appState.selectedAgentId) {
      const actor = actors.get(appState.selectedAgentId);
      if (actor) {
        updateInspectDrawer(actor);
      } else {
        closeInspectDrawer();
      }
    } else if (appState.selectedServerId) {
      if (appState.selectedServerId === '__standby__') {
        const list = getActiveLocalServers(state);
        if (list.length > 0) {
          appState.selectedServerId = list[0].id;
          updateServerInspectDrawer(list[0]);
        } else {
          updateServerInspectDrawer(null);
        }
      } else {
        const srv = getActiveLocalServers(state).find((s) => s.id === appState.selectedServerId);
        if (srv) {
          updateServerInspectDrawer(srv);
        } else {
          closeInspectDrawer();
        }
      }
    } else if (appState.selectedTokenPoster) {
      updateTokenPosterDrawer(state);
    } else if (appState.selectedSlicePlan) {
      updateSlicePlanDrawer(state);
    }
  }

  function getActiveLocalServers(state) {
    const src = state || appState.activeState || appState.liveData;
    return Array.isArray(src?.localServers) ? src.localServers : [];
  }

  function renderLocalServerPills(state) {
    if (!localServersStripEl) return;
    const servers = getActiveLocalServers(state);
    const renderKey = `${servers
      .map((s) => `${s.id}:${s.kind}:${s.port}:${s.status}:${s.label}:${s.projectName || ''}`)
      .join('|')}::sel=${appState.selectedServerId || ''}`;
    if (renderKey === appState.lastServersRenderKey) return;
    appState.lastServersRenderKey = renderKey;

    if (servers.length === 0) {
      localServersStripEl.hidden = true;
      localServersStripEl.textContent = '';
      return;
    }

    localServersStripEl.textContent = '';
    const maxPills = 4;
    const visible = servers.slice(0, maxPills);

    for (const srv of visible) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const kind = srv.kind || 'service';
      const isSelected = appState.selectedServerId === srv.id;
      btn.className = `server-pill server-kind-${kind}${isSelected ? ' is-selected' : ''}`;
      btn.setAttribute('data-testid', `server-pill-${srv.port}`);
      btn.setAttribute('aria-pressed', String(isSelected));

      const modelNote = srv.health?.modelId ? ` (${srv.health.modelId})` : '';
      const projNote = srv.projectName ? ` [${srv.projectName}]` : '';
      btn.title = `${srv.label}${modelNote} - ${srv.url}${projNote} - Click to inspect (Shift+Click to open)`;

      const dot = document.createElement('span');
      dot.className = 'server-pill-dot';
      dot.setAttribute('aria-hidden', 'true');

      const kindSpan = document.createElement('span');
      kindSpan.textContent = srv.shortKind || 'SRV';

      const portSpan = document.createElement('span');
      portSpan.className = 'server-pill-port';
      portSpan.textContent = `:${srv.port}`;

      btn.appendChild(dot);
      btn.appendChild(kindSpan);
      btn.appendChild(portSpan);

      btn.addEventListener('click', (ev) => {
        if ((ev.shiftKey || ev.altKey || ev.metaKey || ev.ctrlKey) && srv.url) {
          window.open(srv.url, '_blank', 'noopener,noreferrer');
          return;
        }
        openServerInspectDrawer(srv.id);
      });

      localServersStripEl.appendChild(btn);
    }

    if (servers.length > maxPills) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'server-pill server-kind-service';
      moreBtn.textContent = `+${servers.length - maxPills}`;
      moreBtn.title = `${servers.length - maxPills} more local servers running`;
      moreBtn.addEventListener('click', () => {
        openServerInspectDrawer(servers[maxPills].id);
      });
      localServersStripEl.appendChild(moreBtn);
    }

    localServersStripEl.hidden = false;
  }

  function isDoneLogItem(item) {
    if (!item) return false;
    return item.kind === 'done' || item.kind === 'stop' || item.status === 'done';
  }

  function findActorIdForLog(convId, agentLabel) {
    if (convId && actors.has(convId)) return convId;
    const target = String(agentLabel || '').trim().replace(/^@+/, '').toLowerCase();
    if (!target) return null;
    for (const actor of actors.values()) {
      const aName = String(actor.agent.name || '').trim().replace(/^@+/, '').toLowerCase();
      const aDisp = String(actor.agent.displayName || '').trim().replace(/^@+/, '').toLowerCase();
      if (aName === target || aDisp === target) return actor.id;
    }
    return null;
  }

  function formatLogKindIcon(item) {
    if (isDoneLogItem(item)) return '✓';
    if (item.kind === 'grill' || item.status === 'grilling') return '●';
    if (item.kind === 'swarm' || item.kind === 'board') return '◆';
    if (item.kind === 'subagent') return '★';
    return '▸';
  }

  function renderActivityLog(state, doneStagesCount) {
    if (!logEntriesListEl) return;

    const ticker = Array.isArray(state.ticker) ? state.ticker : [];
    const rawSummary = state.logSummary && typeof state.logSummary === 'object' ? state.logSummary : {};

    const activeNow = Array.isArray(rawSummary.activeNow)
      ? rawSummary.activeNow
      : (Array.isArray(state.agents) ? state.agents : [])
          .filter((a) => !a.isStandby && isOnStageStatus(a.status))
          .map((a) => ({
            id: a.id,
            agent: a.displayName || a.name,
            stage: a.stage,
            status: a.status,
            activity: a.activity,
            focus: a.focus || '',
            toolName: a.toolName || '',
            projectName: a.projectName || '',
          }));

    const doneStages = Array.isArray(rawSummary.doneStages) ? rawSummary.doneStages : [];
    const doneSteps = Array.isArray(rawSummary.doneSteps) ? rawSummary.doneSteps : [];
    const inProgressSteps = Array.isArray(rawSummary.inProgressSteps) ? rawSummary.inProgressSteps : [];

    const doneEvents = ticker.filter(isDoneLogItem);
    const liveEvents = ticker.filter((ev) => !isDoneLogItem(ev));

    const totalDoneBadge = doneStages.length + doneSteps.length + doneEvents.length;

    if (logToggleCountEl) logToggleCountEl.textContent = String(ticker.length);
    if (logCountAllEl) logCountAllEl.textContent = String(ticker.length);
    if (logCountLiveEl) logCountLiveEl.textContent = String(activeNow.length);
    if (logCountDoneEl) logCountDoneEl.textContent = String(totalDoneBadge);

    if (logSummaryMetaEl) {
      const parts = [];
      if (activeNow.length > 0) parts.push(`${activeNow.length} active`);
      else parts.push('Standby');
      if (doneStagesCount > 0) parts.push(`${doneStagesCount}/${STAGES.length} stages done`);
      if (doneSteps.length > 0) parts.push(`${doneSteps.length} steps done`);
      parts.push(`${ticker.length} ${ticker.length === 1 ? 'log' : 'logs'}`);
      logSummaryMetaEl.textContent = parts.join(' · ');
    }

    if (!appState.logsOpen) return;

    const tab = appState.logTab || 'all';
    const filteredEvents =
      tab === 'done'
        ? doneEvents
        : tab === 'live'
          ? liveEvents
          : ticker;

    const showProjectTag =
      state.filterMode !== 'selected' &&
      Array.isArray(state.projects) &&
      state.projects.length > 1;

    const renderKey = [
      tab,
      showProjectTag ? '1' : '0',
      appState.openConversationId || '',
      activeNow.map((a) => `${a.id}:${a.status}:${a.stage}:${a.activity}:${a.toolName}`).join('|'),
      doneStages.map((s) => `${s.id}:${(s.artifacts || []).join(',')}`).join('|'),
      doneSteps.map((s) => s.title).join('|'),
      inProgressSteps.map((s) => s.title).join('|'),
      filteredEvents.slice(0, 40).map((e) => `${e.ts}|${e.agent}|${e.kind}|${e.text}`).join(';'),
    ].join('##');

    if (renderKey === appState.lastLogRenderKey) return;
    appState.lastLogRenderKey = renderKey;

    // 1. Render "Happening Now" + "Completed" highlights strip
    if (logHighlightsEl) {
      logHighlightsEl.textContent = '';
      let hasHighlights = false;

      const showNowGroup = (tab === 'all' || tab === 'live') && (activeNow.length > 0 || inProgressSteps.length > 0);
      if (showNowGroup) {
        hasHighlights = true;
        const group = document.createElement('div');
        group.className = 'log-highlight-group';

        const label = document.createElement('span');
        label.className = 'log-group-label label-now';
        label.textContent = 'Now';
        group.appendChild(label);

        const chips = document.createElement('div');
        chips.className = 'log-chip-list';

        for (const a of activeNow) {
          const hitId = findActorIdForLog(a.id, a.agent);
          const matchedActor = hitId ? actors.get(hitId) : null;
          const isOpenConv = Boolean(
            appState.openConversationId &&
              (a.id === appState.openConversationId ||
                matchedActor?.agent?.conversationId === appState.openConversationId)
          );
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `log-now-chip${a.status === 'grilling' ? ' is-grilling' : ''}${isOpenConv ? ' is-open-conv' : ''}`;
          const stLabel = (getStageMeta(state, a.stage)?.label || a.stage || 'Build').toUpperCase();
          const detailText = a.focus && a.focus !== a.activity ? `${a.activity} (${a.focus})` : a.activity;
          btn.title = `[${stLabel}] ${a.agent}: ${detailText}${a.toolName ? ` [${a.toolName}]` : ''} (Click to open chat, Right-click or Alt+Click for summary only)`;

          const agSpan = document.createElement('span');
          agSpan.className = 'log-now-agent';
          agSpan.textContent = a.agent;

          const txtSpan = document.createElement('span');
          txtSpan.className = 'log-now-text';
          txtSpan.textContent = `${stLabel}: ${a.activity}`;

          btn.appendChild(agSpan);
          btn.appendChild(txtSpan);

          if (a.toolName) {
            const toolSpan = document.createElement('span');
            toolSpan.className = 'log-row-tool';
            toolSpan.textContent = a.toolName;
            btn.appendChild(toolSpan);
          }

          btn.addEventListener('click', (ev) => {
            const targetId = findActorIdForLog(a.id, a.agent);
            if (!targetId) return;
            if (ev.altKey || ev.shiftKey) {
              openInspectDrawer(targetId);
            } else {
              openAgentConversation(targetId);
            }
          });
          btn.addEventListener('contextmenu', (ev) => {
            const targetId = findActorIdForLog(a.id, a.agent);
            if (!targetId) return;
            ev.preventDefault();
            openInspectDrawer(targetId);
          });
          chips.appendChild(btn);
        }

        for (const step of inProgressSteps) {
          const chip = document.createElement('span');
          chip.className = 'log-now-chip';
          chip.textContent = `▸ ${step.title}`;
          chip.title = `In-progress step (${step.agent})`;
          chips.appendChild(chip);
        }

        group.appendChild(chips);
        logHighlightsEl.appendChild(group);
      }

      const showDoneGroup = (tab === 'all' || tab === 'done') && (doneStages.length > 0 || doneSteps.length > 0);
      if (showDoneGroup) {
        hasHighlights = true;
        const group = document.createElement('div');
        group.className = 'log-highlight-group';

        const label = document.createElement('span');
        label.className = 'log-group-label label-done';
        label.textContent = 'Done';
        group.appendChild(label);

        const chips = document.createElement('div');
        chips.className = 'log-chip-list';

        for (const st of doneStages) {
          const chip = document.createElement('span');
          chip.className = 'log-done-chip';
          const artList = Array.isArray(st.artifacts) ? st.artifacts : [];
          chip.textContent = `✓ ${st.label}`;
          if (artList.length > 0) {
            const artSpan = document.createElement('span');
            artSpan.className = 'log-done-chip-artifacts';
            artSpan.textContent = artList.slice(0, 2).join(', ');
            chip.appendChild(artSpan);
            chip.title = `${st.label} complete: ${artList.join(', ')}`;
          }
          chips.appendChild(chip);
        }

        for (const step of doneSteps.slice(-6)) {
          const chip = document.createElement('span');
          chip.className = 'log-done-chip';
          chip.textContent = `✓ ${step.title}`;
          chip.title = `Completed step (${step.agent})`;
          chips.appendChild(chip);
        }

        group.appendChild(chips);
        logHighlightsEl.appendChild(group);
      }

      logHighlightsEl.hidden = !hasHighlights;
    }

    // 2. Render scrollable chronological event timeline
    logEntriesListEl.textContent = '';

    if (filteredEvents.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className = 'log-empty';
      emptyLi.textContent =
        tab === 'done'
          ? 'No completed milestones logged yet.'
          : tab === 'live'
            ? 'No live tool activity right now - crew is warming up by the fire.'
            : 'No activity logged yet. Start a task or click Demo Mode to preview.';
      logEntriesListEl.appendChild(emptyLi);
      return;
    }

    for (const ev of filteredEvents.slice(0, 50)) {
      const li = document.createElement('li');
      const doneFlag = isDoneLogItem(ev);
      const kindClass = doneFlag
        ? 'is-done'
        : ev.kind === 'grill' || ev.status === 'grilling'
          ? 'is-grill'
          : ev.kind === 'swarm'
            ? 'is-swarm'
            : ev.kind === 'board'
              ? 'is-board'
              : 'is-tool';
      li.className = `log-row ${kindClass}`;

      const iconSpan = document.createElement('span');
      iconSpan.className = 'log-row-icon';
      iconSpan.setAttribute('aria-hidden', 'true');
      iconSpan.textContent = formatLogKindIcon(ev);

      const timeSpan = document.createElement('span');
      timeSpan.className = 'log-row-time';
      timeSpan.textContent = formatClock(ev.ts);

      const stageSpan = document.createElement('span');
      stageSpan.className = 'log-row-stage';
      stageSpan.textContent = (getStageMeta(state, ev.stage)?.label || ev.stage || 'BUILD').toUpperCase();

      const actorHitId = findActorIdForLog(ev.convId, ev.agent);
      const matchedActor = actorHitId ? actors.get(actorHitId) : null;
      const rowConvId =
        typeof ev.convId === 'string' && ev.convId.trim()
          ? ev.convId.trim()
          : matchedActor?.agent?.conversationId || '';
      const isRowOpenConv = Boolean(
        appState.openConversationId && rowConvId && rowConvId === appState.openConversationId
      );
      let agentEl;
      if (actorHitId || rowConvId) {
        agentEl = document.createElement('button');
        agentEl.type = 'button';
        agentEl.className = `log-agent-btn${isRowOpenConv ? ' is-open-conv' : ''}`;
        agentEl.textContent = ev.agent || '@coordinator';
        agentEl.title = `Open ${ev.agent || '@coordinator'} conversation${rowConvId ? ` (${rowConvId.slice(0, 8)})` : ''} (Right-click or Alt+Click for summary only)`;
        agentEl.addEventListener('click', (clickEv) => {
          if (clickEv.altKey || clickEv.shiftKey) {
            if (actorHitId) openInspectDrawer(actorHitId);
          } else if (rowConvId) {
            openConversationById(rowConvId, actorHitId);
          } else if (actorHitId) {
            openAgentConversation(actorHitId);
          }
        });
        agentEl.addEventListener('contextmenu', (ctxEv) => {
          if (!actorHitId) return;
          ctxEv.preventDefault();
          openInspectDrawer(actorHitId);
        });
      } else {
        agentEl = document.createElement('span');
        agentEl.className = 'log-agent-static';
        agentEl.textContent = ev.agent || '@coordinator';
      }

      const textSpan = document.createElement('span');
      textSpan.className = 'log-row-text';
      textSpan.textContent = ev.text || 'Active on stage';
      textSpan.title = `${ev.agent || '@coordinator'}: ${ev.text || ''}`;

      li.appendChild(iconSpan);
      li.appendChild(timeSpan);
      li.appendChild(stageSpan);
      li.appendChild(agentEl);
      li.appendChild(textSpan);

      if (ev.toolName) {
        const toolSpan = document.createElement('span');
        toolSpan.className = 'log-row-tool';
        toolSpan.textContent = ev.toolName;
        li.appendChild(toolSpan);
      }

      if (showProjectTag && ev.projectName) {
        const projSpan = document.createElement('span');
        projSpan.className = 'log-row-project';
        projSpan.textContent = ev.projectName;
        projSpan.title = `Project: ${ev.projectName}`;
        li.appendChild(projSpan);
      }

      logEntriesListEl.appendChild(li);
    }
  }

  function updateInspectDrawer(actor) {
    appState.selectedServerId = null;
    appState.selectedTokenPoster = false;
    appState.selectedSlicePlan = false;
    if (drawerActivityLabelEl) drawerActivityLabelEl.textContent = 'Current Activity';
    if (btnOpenServer) btnOpenServer.hidden = true;
    if (btnCopyServer) btnCopyServer.hidden = true;

    const a = actor.agent;
    const t = actor.traits;
    const label = a.displayName || a.name || a.id;

    drawerAvatarEl.style.background = `linear-gradient(135deg, ${t.sweater}, ${t.scarf})`;
    drawerAvatarEl.textContent = label.replace(/^@/, '').slice(0, 2).toUpperCase();
    drawerNameEl.textContent = label;
    const roleLabel = a.role || 'agent';
    drawerRoleEl.textContent = t.isElf ? `${roleLabel} · elf` : roleLabel;
    const tokSummary =
      a.tokens && a.tokens.total > 0
        ? `${formatTokenCount(a.tokens.total)} tok (in ${formatTokenCount(a.tokens.input)} / out ${formatTokenCount(a.tokens.output)} / cache ${formatTokenCount(a.tokens.cacheRead)})`
        : '';
    const modelParts = [];
    if (a.model) modelParts.push(a.model);
    if (tokSummary) modelParts.push(tokSummary);
    drawerModelEl.textContent = modelParts.length > 0 ? `| ${modelParts.join(' · ')}` : '';

    const statusLabel =
      a.status === 'grilling'
        ? 'Grilling (Q&A)'
        : a.status === 'working'
          ? 'On Stage'
          : a.status === 'done'
            ? 'Done'
            : 'By the Fire';
    drawerStatusEl.textContent = statusLabel;
    const statusClass =
      a.status === 'grilling'
        ? 'grilling'
        : a.status === 'working'
          ? 'working'
          : a.status === 'done'
            ? 'done'
            : 'idle';
    drawerStatusEl.className = `status-pill status-${statusClass}`;

    const stageObj = getStageMeta(
      appState.activeState,
      STAGE_MAP[a.stage] ? a.stage : appState.activeState?.currentStage || 'ideate',
    );
    drawerStageEl.textContent = `Stage: ${stageObj.label}`;

    if (drawerProjectEl) {
      if (a.projectName) {
        drawerProjectEl.textContent = a.projectName;
        drawerProjectEl.title = a.projectRoot || a.projectName;
        drawerProjectEl.hidden = false;
      } else {
        drawerProjectEl.hidden = true;
      }
    }

    drawerActivityEl.textContent =
      a.focus ||
      a.activity ||
      (a.status === 'grilling'
        ? 'Grilling scope (your turn!)'
        : a.status === 'working'
          ? `Working at ${stageObj.label}`
          : 'Warming up by the fireplace');

    if (a.toolName) {
      drawerToolEl.textContent = `tool: ${a.toolName}`;
      drawerToolEl.hidden = false;
    } else {
      drawerToolEl.hidden = true;
    }

    if (drawerStepsEl) {
      const steps = Array.isArray(a.steps) ? a.steps : [];
      if (steps.length > 0) {
        drawerStepsEl.textContent = '';
        for (const step of steps) {
          const li = document.createElement('li');
          li.className = `drawer-step-item step-${step.status || 'pending'}`;
          const icon =
            step.status === 'done'
              ? '[x]'
              : step.status === 'in_progress'
                ? '[>]'
                : step.status === 'failed'
                  ? '[!]'
                  : '[ ]';
          li.textContent = `${icon} ${step.title}`;
          drawerStepsEl.appendChild(li);
        }
        drawerStepsEl.hidden = false;
      } else {
        drawerStepsEl.hidden = true;
      }
    }

    const isThisOpen = isAgentConversationOpen(a);
    if (drawerConvEl) {
      if (a.conversationId) {
        const shortId = a.conversationId.slice(0, 8);
        drawerConvEl.textContent = isThisOpen
          ? isProjector
            ? `Split: ${shortId}`
            : `Active: ${shortId}`
          : `Conv: ${shortId}`;
        drawerConvEl.title = `Conversation ID: ${a.conversationId}`;
        drawerConvEl.className = `conv-chip${isThisOpen ? ' is-open' : ''}`;
        drawerConvEl.hidden = false;
      } else if (a.isDemo) {
        drawerConvEl.textContent = 'Demo (simulated)';
        drawerConvEl.title = 'Simulated agent running inside the 45-second choreographed Demo Mode';
        drawerConvEl.className = 'conv-chip is-standby';
        drawerConvEl.hidden = false;
      } else {
        drawerConvEl.textContent = 'Standby (no live chat)';
        drawerConvEl.title = 'This standby character has no active Antigravity conversation';
        drawerConvEl.className = 'conv-chip is-standby';
        drawerConvEl.hidden = false;
      }
    }

    if (drawerOutputBoxEl && drawerOutputListEl) {
      const ticker = Array.isArray(appState.activeState?.ticker) ? appState.activeState.ticker : [];
      const targetName = String(a.name || '').trim().replace(/^@+/, '').toLowerCase();
      const targetDisplay = String(a.displayName || '').trim().replace(/^@+/, '').toLowerCase();
      const agentEvents = ticker
        .filter((ev) => {
          if (a.conversationId && ev.convId) {
            return ev.convId === a.conversationId;
          }
          if (a.conversationId && !ev.convId) {
            return false;
          }
          const evName = String(ev.agent || '').trim().replace(/^@+/, '').toLowerCase();
          return Boolean(evName && ((targetName && evName === targetName) || (targetDisplay && evName === targetDisplay)));
        })
        .slice(0, 6);

      if (agentEvents.length > 0) {
        drawerOutputListEl.textContent = '';
        for (const ev of agentEvents) {
          const li = document.createElement('li');
          li.className = 'drawer-output-item';
          const timeSpan = document.createElement('span');
          timeSpan.className = 'drawer-output-time';
          timeSpan.textContent = formatClock(ev.ts);
          const textSpan = document.createElement('span');
          textSpan.className = 'drawer-output-text';
          textSpan.textContent = ev.text || ev.shortText || '';
          li.appendChild(timeSpan);
          li.appendChild(textSpan);
          drawerOutputListEl.appendChild(li);
        }
        drawerOutputBoxEl.hidden = false;
      } else {
        drawerOutputBoxEl.hidden = true;
      }
    }

    const canToggle = Boolean(
      a.conversationId &&
        (conversationBridge
          ? conversationBridge.canToggleConversation(window)
          : Boolean(window.sidecar?.ui?.toggleConversation))
    );
    btnOpenConv.textContent = isProjector
      ? isThisOpen
        ? 'Focus Split Chat'
        : 'Open in Split Pane'
      : 'Open Conversation';
    btnOpenConv.hidden = !canToggle;
    btnOpenConv.disabled = !canToggle;

    if (btnCloseConv) {
      const showClose = Boolean(isProjector && isThisOpen && canToggle);
      btnCloseConv.hidden = !showClose;
      btnCloseConv.disabled = !showClose;
    }

    drawerEl.hidden = false;
  }

  function isAgentConversationOpen(agent) {
    return Boolean(
      appState.openConversationId &&
        agent &&
        typeof agent.conversationId === 'string' &&
        agent.conversationId === appState.openConversationId
    );
  }

  function syncCloseChatButtons() {
    if (btnCloseChatTop) {
      const canClose = Boolean(
        isProjector &&
          appState.openConversationId &&
          (conversationBridge
            ? conversationBridge.canToggleConversation(window)
            : Boolean(window.sidecar?.ui?.toggleConversation))
      );
      btnCloseChatTop.hidden = !canClose;
    }
  }

  function openInspectDrawer(agentId) {
    const actor = actors.get(agentId);
    if (!actor) return;
    appState.selectedServerId = null;
    appState.selectedAgentId = agentId;
    appState.lastServersRenderKey = '';
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    updateInspectDrawer(actor);
  }

  function updateServerInspectDrawer(srv) {
    appState.selectedAgentId = null;
    if (drawerConvEl) drawerConvEl.hidden = true;
    if (drawerOutputBoxEl) drawerOutputBoxEl.hidden = true;
    btnOpenConv.hidden = true;
    btnOpenConv.disabled = true;
    if (btnCloseConv) {
      btnCloseConv.hidden = true;
      btnCloseConv.disabled = true;
    }

    if (!srv) {
      drawerAvatarEl.style.background = 'linear-gradient(135deg, #334155, #1e293b)';
      drawerAvatarEl.textContent = 'OPS';
      drawerNameEl.textContent = 'Local Server Rack';
      drawerRoleEl.textContent = 'standby';
      drawerModelEl.textContent = '';
      drawerStatusEl.textContent = '0 Running';
      drawerStatusEl.className = 'status-pill status-idle';
      drawerStageEl.textContent = 'Port Watcher';
      if (drawerProjectEl) drawerProjectEl.hidden = true;
      if (drawerActivityLabelEl) drawerActivityLabelEl.textContent = 'Local Services';
      drawerActivityEl.textContent =
        'No local web servers or ADK servers detected for the active project filter yet. Start Vite, Next.js, FastAPI, or adk web to light up the rack.';
      drawerToolEl.hidden = true;
      if (drawerStepsEl) drawerStepsEl.hidden = true;
      if (btnOpenServer) btnOpenServer.hidden = true;
      if (btnCopyServer) btnCopyServer.hidden = true;
      drawerEl.hidden = false;
      return;
    }

    const kind = srv.kind || 'service';
    const gradients = {
      web: 'linear-gradient(135deg, #059669, #0284c7)',
      adk: 'linear-gradient(135deg, #d97706, #0284c7)',
      api: 'linear-gradient(135deg, #0284c7, #2563eb)',
      qa: 'linear-gradient(135deg, #7c3aed, #db2777)',
      service: 'linear-gradient(135deg, #475569, #334155)',
    };
    drawerAvatarEl.style.background = gradients[kind] || gradients.service;
    drawerAvatarEl.textContent = (srv.shortKind || 'SRV').slice(0, 3);
    drawerNameEl.textContent = srv.label || 'Local Server';
    drawerRoleEl.textContent = `:${srv.port}`;
    const metaParts = [];
    if (srv.pid) metaParts.push(`PID ${srv.pid}`);
    if (srv.health?.modelId) metaParts.push(srv.health.modelId);
    drawerModelEl.textContent = metaParts.length > 0 ? `| ${metaParts.join(' · ')}` : '';

    const isHealthy = srv.status === 'healthy';
    drawerStatusEl.textContent = isHealthy ? 'Healthy' : 'Listening';
    drawerStatusEl.className = `status-pill ${isHealthy ? 'status-working' : 'status-done'}`;
    drawerStageEl.textContent = srv.framework || srv.shortKind || 'Local Server';

    if (drawerProjectEl) {
      if (srv.projectName) {
        drawerProjectEl.textContent = srv.projectName;
        drawerProjectEl.title = srv.projectRoot || srv.projectName;
        drawerProjectEl.hidden = false;
      } else {
        drawerProjectEl.hidden = true;
      }
    }

    if (drawerActivityLabelEl) drawerActivityLabelEl.textContent = 'Endpoint & Runtime';
    drawerActivityEl.textContent = srv.url || `http://127.0.0.1:${srv.port}`;

    if (srv.command) {
      drawerToolEl.textContent = srv.command;
      drawerToolEl.hidden = false;
    } else {
      drawerToolEl.hidden = true;
    }

    if (drawerStepsEl) {
      const rows = [];
      if (srv.health) {
        if (typeof srv.health.liveReady === 'boolean') {
          rows.push({
            status: srv.health.liveReady ? 'done' : 'in_progress',
            text: srv.health.liveReady ? 'Live AI mode ready (/api/health)' : 'Demo / fallback mode (/api/health)',
          });
        } else {
          rows.push({ status: 'done', text: 'HTTP /api/health returned 200 OK' });
        }
        if (typeof srv.health.adkReachable === 'boolean') {
          rows.push({
            status: srv.health.adkReachable ? 'done' : 'in_progress',
            text: srv.health.adkReachable ? 'ADK :8081 agent reachable' : 'ADK :8081 unreachable (check :8081)',
          });
        }
        if (srv.health.agentStatus) {
          rows.push({ status: 'done', text: `Agent status: ${srv.health.agentStatus}` });
        }
        if (srv.health.provider) {
          rows.push({ status: 'done', text: `Provider: ${srv.health.provider}` });
        }
        if (Array.isArray(srv.health.adkApps) && srv.health.adkApps.length > 0) {
          rows.push({ status: 'done', text: `ADK apps: ${srv.health.adkApps.join(', ')}` });
        }
      }
      if (srv.isPreview) {
        rows.push({ status: 'done', text: 'Managed live preview server' });
      }
      if (srv.isTest) {
        rows.push({ status: 'in_progress', text: 'Ephemeral E2E / QA test port' });
      }
      rows.push({
        status: 'pending',
        text: `Bind ${srv.host || '127.0.0.1'}:${srv.port} (via ${srv.source || 'proc'})`,
      });

      drawerStepsEl.textContent = '';
      for (const row of rows) {
        const li = document.createElement('li');
        li.className = `drawer-step-item step-${row.status}`;
        const icon = row.status === 'done' ? '[x]' : row.status === 'in_progress' ? '[>]' : '[-]';
        li.textContent = `${icon} ${row.text}`;
        drawerStepsEl.appendChild(li);
      }
      drawerStepsEl.hidden = rows.length === 0;
    }

    if (btnOpenServer) {
      btnOpenServer.href = srv.url || `http://127.0.0.1:${srv.port}`;
      btnOpenServer.textContent = `Open :${srv.port}`;
      btnOpenServer.hidden = false;
    }
    if (btnCopyServer) {
      btnCopyServer.textContent = 'Copy URL';
      btnCopyServer.dataset.copyUrl = srv.url || `http://127.0.0.1:${srv.port}`;
      btnCopyServer.hidden = false;
    }

    drawerEl.hidden = false;
  }

  function openServerInspectDrawer(serverId) {
    appState.selectedAgentId = null;
    appState.selectedTokenPoster = false;
    appState.selectedSlicePlan = false;
    appState.selectedServerId = serverId;
    appState.lastServersRenderKey = '';
    const servers = getActiveLocalServers();
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    if (serverId === '__standby__') {
      updateServerInspectDrawer(null);
      return;
    }
    const srv = servers.find((s) => s.id === serverId);
    if (!srv) {
      closeInspectDrawer();
      return;
    }
    updateServerInspectDrawer(srv);
  }

  function openConversationById(convId, fallbackActorId = null, { force = false } = {}) {
    const cleanId = typeof convId === 'string' ? convId.trim() : '';
    const actor =
      (cleanId && actors.get(cleanId)) ||
      (fallbackActorId && actors.get(fallbackActorId)) ||
      null;

    if (actor) {
      appState.selectedServerId = null;
      appState.selectedAgentId = actor.id;
      appState.lastServersRenderKey = '';
      if (appState.activeState) renderLocalServerPills(appState.activeState);
    }

    if (cleanId && conversationBridge && conversationBridge.canToggleConversation(window)) {
      const shouldDispatch = force || cleanId !== appState.openConversationId;
      if (shouldDispatch) {
        const result = conversationBridge.openConversation(cleanId, window);
        if (result.opened) {
          appState.openConversationId = cleanId;
          appState.openConversationAgentId = actor ? actor.id : cleanId;
          syncCloseChatButtons();
          if (appState.activeState) {
            renderActivityLog(appState.activeState);
          }
        }
      }
    }

    if (actor) {
      updateInspectDrawer(actor);
    }
  }

  function openAgentConversation(agentId, { force = false } = {}) {
    const actor = actors.get(agentId);
    if (!actor) return;
    const convId = actor.agent?.conversationId || '';
    if (convId) {
      openConversationById(convId, agentId, { force });
      return;
    }
    appState.selectedServerId = null;
    appState.selectedAgentId = agentId;
    appState.lastServersRenderKey = '';
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    updateInspectDrawer(actor);
  }

  function closeActiveConversation() {
    if (conversationBridge) {
      conversationBridge.closeConversation(window);
    } else if (typeof window.sidecar?.ui?.closeConversation === 'function') {
      window.sidecar.ui.closeConversation();
    }
    appState.openConversationId = null;
    appState.openConversationAgentId = null;
    syncCloseChatButtons();
    if (appState.selectedAgentId) {
      const actor = actors.get(appState.selectedAgentId);
      if (actor) updateInspectDrawer(actor);
    }
    if (appState.activeState) {
      renderActivityLog(appState.activeState);
    }
  }

  function updateTokenPosterDrawer(state) {
    const src = state || appState.activeState || appState.liveData;
    const usage = getActiveTokenUsage(src);

    drawerAvatarEl.style.background = 'linear-gradient(135deg, #991b1b, #d97706)';
    drawerAvatarEl.textContent = 'TK';
    drawerNameEl.textContent = 'Token Tally Poster';
    drawerRoleEl.textContent = 'wall poster';
    drawerModelEl.textContent = usage.turns > 0 ? `| ${usage.turns} turns` : '';

    drawerStatusEl.textContent = usage.total > 0 ? `${formatTokenCount(usage.total)} Total` : 'Standby';
    drawerStatusEl.className = `status-pill ${usage.total > 0 ? 'status-working' : 'status-idle'}`;
    drawerStageEl.textContent = `Agents: ${usage.byAgent.length}`;

    if (drawerProjectEl) {
      if (src?.projectName) {
        drawerProjectEl.textContent = src.projectName;
        drawerProjectEl.hidden = false;
      } else {
        drawerProjectEl.hidden = true;
      }
    }
    if (drawerConvEl) drawerConvEl.hidden = true;

    if (drawerActivityLabelEl) drawerActivityLabelEl.textContent = 'Running Total Breakdown';
    if (usage.total > 0) {
      drawerActivityEl.textContent = `Total: ${usage.total.toLocaleString()} tokens (In: ${formatTokenCount(usage.input)} | Cache: ${formatTokenCount(usage.cacheRead)} | Out: ${formatTokenCount(usage.output)})`;
    } else {
      drawerActivityEl.textContent = 'No transcript token counts yet. As agents think and call tools, their token totals appear here and on the wall poster.';
    }
    drawerToolEl.hidden = true;
    if (drawerStepsEl) drawerStepsEl.hidden = true;

    if (drawerOutputBoxEl && drawerOutputListEl) {
      if (usage.byAgent.length > 0) {
        drawerOutputListEl.textContent = '';
        for (const item of usage.byAgent) {
          const li = document.createElement('li');
          li.className = 'drawer-output-item';
          const nameSpan = document.createElement('span');
          nameSpan.className = 'drawer-output-text';
          nameSpan.textContent = `${item.displayName}: ${item.total.toLocaleString()} tok (in ${formatTokenCount(item.input)} / cache ${formatTokenCount(item.cacheRead)} / out ${formatTokenCount(item.output)})`;
          li.appendChild(nameSpan);
          drawerOutputListEl.appendChild(li);
        }
        drawerOutputBoxEl.hidden = false;
      } else {
        drawerOutputBoxEl.hidden = true;
      }
    }

    if (btnOpenConv) btnOpenConv.hidden = true;
    if (btnCloseConv) btnCloseConv.hidden = true;
    if (btnOpenServer) btnOpenServer.hidden = true;
    if (btnCopyServer) btnCopyServer.hidden = true;
    drawerEl.hidden = false;
  }

  function openTokenPosterDrawer() {
    appState.selectedAgentId = null;
    appState.selectedServerId = null;
    appState.selectedSlicePlan = false;
    appState.selectedTokenPoster = true;
    appState.lastServersRenderKey = '';
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    updateTokenPosterDrawer(appState.activeState || appState.liveData);
  }

  function updateSlicePlanDrawer(state) {
    const src = state || appState.activeState || appState.liveData;
    const comp = src && src.competition && typeof src.competition === 'object' ? src.competition : null;
    if (!comp || !(comp.totalSlices > 0)) {
      closeInspectDrawer();
      return;
    }

    const doneSlices = Math.max(0, Number(comp.completedSlices) || 0);
    const totalSlices = Number(comp.totalSlices) || 0;
    const currentWave = Math.max(0, Number(comp.currentWave) || 0);
    const totalWaves = Math.max(0, Number(comp.totalWaves) || 0);
    const compSlices = Array.isArray(comp.slices) ? comp.slices : [];
    const parallelActive = Math.max(
      0,
      Number.isFinite(Number(comp.parallelActive))
        ? Number(comp.parallelActive)
        : compSlices.filter((s) => s && s.status === 'working').length,
    );

    drawerAvatarEl.style.background = 'linear-gradient(135deg, #0369a1, #0f766e)';
    drawerAvatarEl.textContent = `${totalSlices}S`;
    drawerNameEl.textContent = 'Slice & Wave Plan';
    drawerRoleEl.textContent = totalWaves > 0 ? `${totalWaves} wave${totalWaves === 1 ? '' : 's'}` : 'build plan';
    drawerModelEl.textContent = comp.modelId ? `| ${comp.modelId}` : '';

    const allDone = doneSlices >= totalSlices;
    const gateLabel =
      comp.gate === 'plan_review_gate'
        ? 'HITL Plan Review Gate'
        : comp.gate === 'interactive_checkpoint'
          ? 'Interactive Testing Checkpoint'
          : '';
    drawerStatusEl.textContent = gateLabel
      ? gateLabel
      : allDone
        ? `✓ ${totalSlices}/${totalSlices} Done`
        : parallelActive > 1
          ? `${parallelActive} Running in Parallel`
          : parallelActive === 1
            ? '1 Slice Active'
            : `${totalSlices} Planned`;
    drawerStatusEl.className = `status-pill ${gateLabel ? 'status-grilling' : allDone ? 'status-done' : parallelActive > 0 ? 'status-working' : 'status-idle'}`;
    drawerStageEl.textContent =
      comp.architecture === 'polyglot_adk_mcp'
        ? '4-Slice Polyglot ADK + MCP'
        : totalWaves > 0 && currentWave > 0
          ? `Wave ${currentWave}/${totalWaves}`
          : `Slices: ${doneSlices}/${totalSlices}`;

    if (drawerProjectEl) {
      if (src?.projectName) {
        drawerProjectEl.textContent = src.projectName;
        drawerProjectEl.hidden = false;
      } else {
        drawerProjectEl.hidden = true;
      }
    }
    if (drawerConvEl) drawerConvEl.hidden = true;

    if (drawerActivityLabelEl) drawerActivityLabelEl.textContent = 'Execution Strategy';
    const liveParts = [];
    if (comp.previewStatus === 'running' && comp.previewUrl) {
      liveParts.push(`Portal: ${comp.previewUrl}`);
    }
    if (comp.backendUrl) {
      liveParts.push(`API: ${comp.backendUrl}`);
    }
    if (comp.adkUrl) {
      liveParts.push(`ADK: ${comp.adkUrl}`);
    }
    if (comp.mcpStatus && comp.mcpStatus !== 'pending') {
      liveParts.push(`MCP ui://: ${String(comp.mcpStatus).toUpperCase()}`);
    }
    const previewNote = liveParts.length > 0 ? ` | ${liveParts.join(' · ')}` : '';
    drawerActivityEl.textContent =
      `${doneSlices}/${totalSlices} slices complete` +
      (totalWaves > 0 ? ` across ${totalWaves} wave${totalWaves === 1 ? '' : 's'}` : '') +
      previewNote;
    drawerToolEl.hidden = true;
    if (drawerStepsEl) drawerStepsEl.hidden = true;

    if (drawerOutputBoxEl && drawerOutputListEl) {
      if (compSlices.length > 0) {
        drawerOutputListEl.textContent = '';
        for (const sl of compSlices) {
          const li = document.createElement('li');
          li.className = 'drawer-output-item';
          const textSpan = document.createElement('span');
          textSpan.className = 'drawer-output-text';
          const icon = sl.status === 'done' ? '✓' : sl.status === 'working' ? '⚡' : '○';
          const modeLabel = sl.execution === 'parallel' ? 'parallel' : 'serial';
          const depNote =
            Array.isArray(sl.dependsOn) && sl.dependsOn.length > 0
              ? ` (after ${sl.dependsOn.join(', ')})`
              : '';
          textSpan.textContent = `${icon} W${sl.wave || 1} [${modeLabel}] ${sl.title || sl.id}${depNote}`;
          li.appendChild(textSpan);
          drawerOutputListEl.appendChild(li);
        }
        drawerOutputBoxEl.hidden = false;
      } else {
        drawerOutputBoxEl.hidden = true;
      }
    }

    if (btnOpenConv) btnOpenConv.hidden = true;
    if (btnCloseConv) btnCloseConv.hidden = true;
    if (btnOpenServer) btnOpenServer.hidden = true;
    if (btnCopyServer) btnCopyServer.hidden = true;
    drawerEl.hidden = false;
  }

  function openSlicePlanDrawer() {
    appState.selectedAgentId = null;
    appState.selectedServerId = null;
    appState.selectedTokenPoster = false;
    appState.selectedSlicePlan = true;
    appState.lastServersRenderKey = '';
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    updateSlicePlanDrawer(appState.activeState || appState.liveData);
  }

  function closeInspectDrawer() {
    appState.selectedAgentId = null;
    appState.selectedServerId = null;
    appState.selectedTokenPoster = false;
    appState.selectedSlicePlan = false;
    appState.lastServersRenderKey = '';
    if (appState.activeState) renderLocalServerPills(appState.activeState);
    drawerEl.hidden = true;
  }

  // ---------- C2. Full Color Marker Sketch Pipeline ----------
  const SKETCH_FONT = '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Marker Felt", cursive, system-ui, sans-serif';

  function drawSketchPaperAndDots(c, x, y, w, h) {
    c.save();
    c.fillStyle = '#faf8f3';
    c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(100, 116, 139, 0.24)';
    const startX = Math.floor(x / 18) * 18 + 12;
    const startY = Math.floor(y / 18) * 18 + 12;
    for (let dx = startX; dx < x + w; dx += 18) {
      for (let dy = startY; dy < y + h; dy += 18) {
        c.fillRect(dx, dy, 1.4, 1.4);
      }
    }
    c.restore();
  }

  function drawSketchHatching(c, x, y, w, h, spacing = 10, alpha = 0.1) {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.strokeStyle = '#475569';
    c.globalAlpha = alpha;
    c.lineWidth = 1;
    for (let d = -h; d < w + h; d += spacing) {
      c.beginPath();
      c.moveTo(x + d, y);
      c.lineTo(x + d - h, y + h);
      c.stroke();
    }
    c.restore();
  }

  function setSketchOutlines(c, enabled) {
    if (c && c.__isSketchProxy) {
      c.__outlinesEnabled = enabled;
    }
  }

  function createSketchContextProxy(baseCtx) {
    const state = { outlinesEnabled: true };
    return new Proxy(baseCtx, {
      get(target, prop) {
        if (prop === '__isSketchProxy') return true;
        if (prop === '__outlinesEnabled') return state.outlinesEnabled;

        if (prop === 'fill') {
          return function (...args) {
            const res = target.fill(...args);
            if (
              state.outlinesEnabled &&
              typeof target.fillStyle === 'string' &&
              target.globalAlpha >= 0.45 &&
              !target.fillStyle.startsWith('rgba(0, 0, 0')
            ) {
              const prevStroke = target.strokeStyle;
              const prevLW = target.lineWidth;
              const prevJoin = target.lineJoin;
              const prevCap = target.lineCap;
              const prevAlpha = target.globalAlpha;
              target.strokeStyle = 'rgba(30, 41, 59, 0.65)';
              target.lineWidth = 1.15;
              target.lineJoin = 'round';
              target.lineCap = 'round';
              target.globalAlpha = Math.min(0.85, prevAlpha);
              target.stroke();
              target.strokeStyle = prevStroke;
              target.lineWidth = prevLW;
              target.lineJoin = prevJoin;
              target.lineCap = prevCap;
              target.globalAlpha = prevAlpha;
            }
            return res;
          };
        }

        if (prop === 'fillRect') {
          return function (x, y, w, h) {
            target.fillRect(x, y, w, h);
            if (
              state.outlinesEnabled &&
              typeof target.fillStyle === 'string' &&
              target.globalAlpha >= 0.45 &&
              Math.abs(w) >= 5 &&
              Math.abs(h) >= 5 &&
              Math.abs(w) < appState.width * 0.55
            ) {
              const prevStroke = target.strokeStyle;
              const prevLW = target.lineWidth;
              const prevAlpha = target.globalAlpha;
              target.strokeStyle = 'rgba(30, 41, 59, 0.65)';
              target.lineWidth = 1.15;
              target.globalAlpha = Math.min(0.85, prevAlpha);
              target.strokeRect(x, y, w, h);
              target.strokeStyle = prevStroke;
              target.lineWidth = prevLW;
              target.globalAlpha = prevAlpha;
            }
          };
        }

        const val = target[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      },
      set(target, prop, value) {
        if (prop === '__outlinesEnabled') {
          state.outlinesEnabled = Boolean(value);
          return true;
        }
        if (prop === 'font' && typeof value === 'string') {
          target.font = value.replace(/system-ui,\s*-apple-system,\s*sans-serif/g, SKETCH_FONT);
          return true;
        }
        target[prop] = value;
        return true;
      },
    });
  }

  const sketchCtx = createSketchContextProxy(ctx);

  // ---------- Drawing Helpers ----------
  function roundRectPath(c, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function drawStar(c, cx, cy, outerR, innerR, points = 5) {
    c.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const sx = cx + Math.cos(angle) * r;
      const sy = cy + Math.sin(angle) * r;
      if (i === 0) c.moveTo(sx, sy);
      else c.lineTo(sx, sy);
    }
    c.closePath();
  }

  function truncateText(str, maxLen) {
    const s = String(str || '').trim();
    if (s.length <= maxLen) return s;
    return `${s.slice(0, Math.max(4, maxLen - 3))}...`;
  }

  // ---------- Scene Rendering: Workshop Stage ----------
  function drawWorkshopStage(c, layout, time, activeStageId, workingStages, grillingStages = new Set(), completedStages = new Set()) {
    const st = layout.stage;
    c.save();
    c.beginPath();
    c.rect(st.x, st.y, st.w, st.h);
    c.clip();

    // 1. Back Wall (cozy winter timber & dark evergreen wainscoting - or C2 Dot-Grid Sketch)
    if (appState.sketchMode) {
      setSketchOutlines(c, false);
      drawSketchPaperAndDots(c, st.x, st.y, st.w, st.h);

      // Soft cool winter-sky marker tint on upper wall
      c.fillStyle = 'rgba(219, 234, 254, 0.34)';
      c.fillRect(st.x, st.y, st.w, st.wallY - st.y);

      // Soft mint/evergreen marker wainscoting wash
      const wainscotY = st.y + st.wallY * 0.56;
      c.fillStyle = 'rgba(187, 247, 208, 0.24)';
      c.fillRect(st.x, wainscotY, st.w, st.wallY - (wainscotY - st.y));

      // Graphite wainscoting grooves
      c.strokeStyle = 'rgba(71, 85, 105, 0.24)';
      c.lineWidth = 1;
      const grooveStep = 22;
      for (let gx = st.x + 12; gx < st.x + st.w; gx += grooveStep) {
        c.beginPath();
        c.moveTo(gx, wainscotY);
        c.lineTo(gx, st.wallY);
        c.stroke();
      }

      // Warm amber marker chair-rail molding + graphite line
      c.fillStyle = 'rgba(217, 119, 6, 0.35)';
      c.fillRect(st.x, wainscotY - 3, st.w, 6);
      c.strokeStyle = '#334155';
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(st.x, wainscotY - 3);
      c.lineTo(st.x + st.w, wainscotY - 3);
      c.moveTo(st.x, wainscotY + 3);
      c.lineTo(st.x + st.w, wainscotY + 3);
      c.stroke();

      // Timber wall pilasters
      c.fillStyle = 'rgba(180, 83, 9, 0.30)';
      const pilasterPositions = [0.02, 0.45, 0.94];
      for (const p of pilasterPositions) {
        c.fillRect(st.x + st.w * p, st.y, 8, st.wallY);
        c.strokeRect(st.x + st.w * p, st.y, 8, st.wallY);
      }
      setSketchOutlines(c, true);
    } else {
      const wallGrad = c.createLinearGradient(st.x, st.y, st.x, st.wallY);
      wallGrad.addColorStop(0, '#101d2e');
      wallGrad.addColorStop(0.58, '#172a3a');
      wallGrad.addColorStop(1, '#142c24');
      c.fillStyle = wallGrad;
      c.fillRect(st.x, st.y, st.w, st.wallY);

      // Evergreen wainscoting lower half of back wall
      const wainscotY = st.y + st.wallY * 0.56;
      c.fillStyle = '#122923';
      c.fillRect(st.x, wainscotY, st.w, st.wallY - (wainscotY - st.y));

      // Vertical wainscoting grooves
      c.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      c.lineWidth = 1;
      const grooveStep = 22;
      for (let gx = st.x + 12; gx < st.x + st.w; gx += grooveStep) {
        c.beginPath();
        c.moveTo(gx, wainscotY);
        c.lineTo(gx, st.wallY);
        c.stroke();
      }

      // Warm wood chair-rail molding
      c.fillStyle = '#5c3822';
      c.fillRect(st.x, wainscotY - 3, st.w, 6);
      c.fillStyle = 'rgba(251, 191, 36, 0.14)';
      c.fillRect(st.x, wainscotY - 3, st.w, 1.5);

      // Timber wall pilasters
      c.fillStyle = '#3b2416';
      const pilasterPositions = [0.02, 0.45, 0.94];
      for (const p of pilasterPositions) {
        c.fillRect(st.x + st.w * p, st.y, 8, st.wallY);
      }
    }

    // 2. Frosty Multi-Paned Winter Windows (Calgary Skyline + Rockies)
    for (let wi = 0; wi < layout.windows.length; wi += 1) {
      const win = layout.windows[wi];
      const sceneVariant = layout.windows.length === 1 ? 'calgary-combined' : wi === 0 ? 'calgary-tower' : 'rockies-bow';
      drawWinterWindow(c, win.x, win.y, win.w, win.h, time, sceneVariant);
    }

    // 3. Overhead Wooden Rafter Beam + Bunting Garlands + Twinkling Fairy Lights
    c.fillStyle = '#361f13';
    c.fillRect(st.x, st.y, st.w, 14);
    c.fillStyle = '#54321f';
    c.fillRect(st.x, st.y + 12, st.w, 3);

    drawFestiveGarlandAndLights(c, st.x + 8, st.x + st.w - 8, st.y + 14, time, 18);

    // 4. Warm Timber Plank Stage Floor
    const plankCount = layout.isVertical ? 8 : 11;
    const floorH = st.apronY - st.wallY;
    if (appState.sketchMode) {
      setSketchOutlines(c, false);
      c.fillStyle = 'rgba(254, 243, 199, 0.42)';
      c.fillRect(st.x, st.wallY, st.w, st.h - (st.wallY - st.y));
      drawSketchHatching(c, st.x, st.wallY, st.w, floorH, 11, 0.09);

      c.strokeStyle = 'rgba(51, 65, 85, 0.28)';
      c.lineWidth = 1;
      for (let i = 0; i <= plankCount; i += 1) {
        const py = st.wallY + (floorH * i) / plankCount;
        c.beginPath();
        c.moveTo(st.x, py);
        c.lineTo(st.x + st.w, py);
        c.stroke();
      }
      // Crisp graphite baseboard line
      c.strokeStyle = '#334155';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(st.x, st.wallY);
      c.lineTo(st.x + st.w, st.wallY);
      c.stroke();

      // Sketch stage front apron
      c.fillStyle = 'rgba(217, 119, 6, 0.24)';
      c.fillRect(st.x, st.apronY, st.w, st.y + st.h - st.apronY);
      c.strokeStyle = '#334155';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(st.x, st.apronY);
      c.lineTo(st.x + st.w, st.apronY);
      c.stroke();
      setSketchOutlines(c, true);
    } else {
      const floorGrad = c.createLinearGradient(st.x, st.wallY, st.x, st.y + st.h);
      floorGrad.addColorStop(0, '#5a361e');
      floorGrad.addColorStop(0.55, '#6e4225');
      floorGrad.addColorStop(1, '#4b2c17');
      c.fillStyle = floorGrad;
      c.fillRect(st.x, st.wallY, st.w, st.h - (st.wallY - st.y));

      // Horizontal timber plank seams + subtle staggered vertical joints
      c.strokeStyle = 'rgba(24, 12, 5, 0.34)';
      c.lineWidth = 1;
      for (let i = 0; i <= plankCount; i += 1) {
        const py = st.wallY + (floorH * i) / plankCount;
        c.beginPath();
        c.moveTo(st.x, py);
        c.lineTo(st.x + st.w, py);
        c.stroke();

        if (i < plankCount) {
          const nextPy = st.wallY + (floorH * (i + 1)) / plankCount;
          const offset = (i % 3) * 58 + 34;
          for (let jx = st.x + offset; jx < st.x + st.w - 15; jx += 135) {
            c.beginPath();
            c.moveTo(jx, py);
            c.lineTo(jx, nextPy);
            c.stroke();
          }
        }
      }

      // Subtle warm spotlight pool across stage center
      const stageAmbient = c.createRadialGradient(
        st.x + st.w * 0.5,
        st.wallY + floorH * 0.45,
        20,
        st.x + st.w * 0.5,
        st.wallY + floorH * 0.45,
        st.w * 0.65
      );
      stageAmbient.addColorStop(0, 'rgba(251, 191, 36, 0.11)');
      stageAmbient.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
      c.fillStyle = stageAmbient;
      c.fillRect(st.x, st.wallY, st.w, floorH);

      // 5. Stage Front Apron & Warm Footlights
      c.fillStyle = '#2d180c';
      c.fillRect(st.x, st.apronY, st.w, st.y + st.h - st.apronY);
      c.fillStyle = '#854d27';
      c.fillRect(st.x, st.apronY, st.w, 3);
    }

    const bulbSpacing = layout.isVertical ? 54 : 74;
    for (let bx = st.x + 28; bx < st.x + st.w - 20; bx += bulbSpacing) {
      const pulse = 0.78 + 0.22 * Math.sin(time * 2.4 + bx * 0.04);
      const footGlow = c.createRadialGradient(bx, st.apronY + 2, 1, bx, st.apronY + 2, 22);
      footGlow.addColorStop(0, `rgba(254, 240, 138, ${0.42 * pulse})`);
      footGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      c.fillStyle = footGlow;
      c.beginPath();
      c.arc(bx, st.apronY + 2, 22, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#472814';
      c.fillRect(bx - 5, st.apronY + 2, 10, 5);
      c.fillStyle = `rgba(254, 243, 199, ${0.95 * pulse})`;
      c.beginPath();
      c.arc(bx, st.apronY + 2, 3, 0, Math.PI * 2);
      c.fill();
    }

    // 6. Decorated Glowing Christmas Tree (left corner)
    drawChristmasTree(c, layout.tree.x, layout.tree.y, layout.tree.scale, time);

    // 7. Overhead Conical Spotlights (workstation surfaces & labels are layered in front of working agents)
    for (const stage of STAGES) {
      const desk = layout.desks[stage.id];
      const isGrilling = grillingStages.has(stage.id);
      const isDone = completedStages.has(stage.id);
      const isActive = workingStages.has(stage.id) || isGrilling || (stage.id === activeStageId && !isDone);
      drawOverheadSpotlight(c, desk.x, st.y + 14, desk.x, desk.y + 24, desk.w * 0.72, isActive, time, isGrilling, isDone);
    }

    // Subtle zone title plaque on back wall
    drawZonePlaque(c, st.x + st.w * 0.5, st.y + 26, 'CHRISTMAS WORKSHOP STAGE', layout.scale, '#fde68a', 'rgba(15, 23, 42, 0.72)');
    c.restore();
  }

  function getServerKindPalette(kind) {
    if (kind === 'adk') {
      return {
        accent: '#fbbf24',
        glow: 'rgba(251, 191, 36, 0.36)',
        bladeBg: '#272013',
        sketchBg: '#fef08a',
        text: '#fef3c7',
        sketchText: '#713f12',
      };
    }
    if (kind === 'api') {
      return {
        accent: '#38bdf8',
        glow: 'rgba(56, 189, 248, 0.34)',
        bladeBg: '#0f2537',
        sketchBg: '#bae6fd',
        text: '#e0f2fe',
        sketchText: '#0c4a6e',
      };
    }
    if (kind === 'qa') {
      return {
        accent: '#c084fc',
        glow: 'rgba(192, 132, 252, 0.34)',
        bladeBg: '#231636',
        sketchBg: '#e9d5ff',
        text: '#f3e8ff',
        sketchText: '#581c87',
      };
    }
    if (kind === 'web') {
      return {
        accent: '#34d399',
        glow: 'rgba(52, 211, 153, 0.36)',
        bladeBg: '#0f2a24',
        sketchBg: '#bbf7d0',
        text: '#d1fae5',
        sketchText: '#14532d',
      };
    }
    return {
      accent: '#94a3b8',
      glow: 'rgba(148, 163, 184, 0.28)',
      bladeBg: '#1e293b',
      sketchBg: '#e2e8f0',
      text: '#e2e8f0',
      sketchText: '#334155',
    };
  }

  function formatTokenCompact(raw) {
    const n = Number(raw) || 0;
    if (n <= 0) return '0';
    if (n >= 1000000) {
      const m = n / 1000000;
      return `${m >= 10 ? Math.round(m) : m.toFixed(1)}M`;
    }
    if (n >= 1000) {
      const k = n / 1000;
      return `${k >= 10 ? Math.round(k) : k.toFixed(1)}k`;
    }
    return String(Math.round(n));
  }

  function formatTokenCount(raw) {
    const n = Number(raw) || 0;
    if (n <= 0) return '0';
    if (n >= 1000000) {
      const m = n / 1000000;
      return `${m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
    }
    if (n >= 1000) {
      const k = n / 1000;
      return `${k >= 100 ? Math.round(k) : k.toFixed(1)}k`;
    }
    return String(Math.round(n));
  }

  function getActiveTokenUsage(state) {
    const src = state || appState.activeState || appState.liveData;
    const tu = src?.tokenUsage;
    if (tu && typeof tu === 'object' && Array.isArray(tu.byAgent)) {
      return tu;
    }
    return { total: 0, input: 0, cacheRead: 0, output: 0, turns: 0, byAgent: [] };
  }

  function formatPosterAgentLabel(displayName, maxChars) {
    const clean = String(displayName || 'agent').trim();
    if (clean.length <= maxChars) return clean;
    const shortened = clean
      .replace(/^@coordinator$/, '@coord')
      .replace(/^agent-architect$/i, 'arch')
      .replace(/^@?stage-demo-verifier$/i, 'demo')
      .replace(/^@demo-verifier$/i, 'demo')
      .replace(/^@frontend-ui$/i, '@front')
      .replace(/^@agent-backend$/i, '@back');
    if (shortened.length <= maxChars) return shortened;
    return `${shortened.slice(0, Math.max(2, maxChars - 1))}.`;
  }

  const MARKER_INKS = ['#1d4ed8', '#15803d', '#9a3412', '#6b21a8', '#0f766e', '#be123c'];

  function drawTokenPoster(c, layout, state, time, isSelected, isHovered) {
    const box = layout?.tokenPoster;
    if (!box || box.w < 54 || box.h < 50) return null;

    const usage = getActiveTokenUsage(state);
    const { x, y, w, h } = box;
    const compact = w < 138 || h < 98;
    const cx = x + w / 2;
    const cy = y + h / 2;

    c.save();
    setSketchOutlines(c, false);

    // Slight natural hand-taped tilt on the workshop wall
    c.translate(cx, cy);
    c.rotate(-0.016);
    c.translate(-w / 2, -h / 2);

    // Soft wall drop shadow
    c.fillStyle = appState.sketchMode ? 'rgba(51, 65, 85, 0.14)' : 'rgba(2, 6, 23, 0.48)';
    roundRectPath(c, 3, 4, w, h, 3);
    c.fill();

    // Warm cream chart-paper poster body
    const paperGrad = c.createLinearGradient(0, 0, 0, h);
    paperGrad.addColorStop(0, '#fefce8');
    paperGrad.addColorStop(0.55, '#fdf6dc');
    paperGrad.addColorStop(1, '#f6e8c1');
    c.fillStyle = paperGrad;
    roundRectPath(c, 0, 0, w, h, 2.5);
    c.fill();

    // Subtle curled paper border & hover/selected highlight
    c.strokeStyle = isSelected
      ? '#fbbf24'
      : isHovered
        ? '#f59e0b'
        : appState.sketchMode
          ? '#334155'
          : 'rgba(120, 86, 44, 0.55)';
    c.lineWidth = isSelected || isHovered ? 2 : 1.1;
    roundRectPath(c, 0, 0, w, h, 2.5);
    c.stroke();

    // Faint blue chart-paper horizontal guide lines
    c.strokeStyle = 'rgba(59, 130, 246, 0.12)';
    c.lineWidth = 0.75;
    const ruleStart = compact ? 18 : 25;
    const ruleStep = compact ? 11 : 13.5;
    for (let ry = ruleStart; ry < h - 8; ry += ruleStep) {
      c.beginPath();
      c.moveTo(5, ry);
      c.lineTo(w - 5, ry);
      c.stroke();
    }

    // Two translucent masking-tape strips holding the top corners
    const tapeW = compact ? 18 : 24;
    const tapeH = compact ? 6 : 8;
    c.save();
    c.translate(9, 2);
    c.rotate(-0.38);
    c.fillStyle = 'rgba(253, 224, 71, 0.62)';
    c.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    c.strokeStyle = 'rgba(180, 135, 30, 0.35)';
    c.lineWidth = 0.6;
    c.strokeRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    c.restore();

    c.save();
    c.translate(w - 9, 2);
    c.rotate(0.36);
    c.fillStyle = 'rgba(253, 224, 71, 0.62)';
    c.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    c.strokeStyle = 'rgba(180, 135, 30, 0.35)';
    c.lineWidth = 0.6;
    c.strokeRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    c.restore();

    // Tiny red pushpin at top-center
    c.fillStyle = '#dc2626';
    c.beginPath();
    c.arc(w / 2, 4.5, compact ? 2.2 : 2.8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    c.beginPath();
    c.arc(w / 2 - 0.7, 3.8, compact ? 0.7 : 0.9, 0, Math.PI * 2);
    c.fill();

    // Marker-pen header
    const padX = compact ? 5 : 7;
    const headerFontPx = compact ? 9 : 11.5;
    c.font = `700 ${headerFontPx}px ${SKETCH_FONT}`;
    c.fillStyle = '#991b1b';
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillText(compact ? 'TOKENS' : 'TOKEN TALLY', w / 2, compact ? 7 : 8.5);

    // Wobbly hand-drawn marker underline under header
    const underY = compact ? 17.5 : 22;
    c.strokeStyle = 'rgba(153, 27, 27, 0.82)';
    c.lineWidth = compact ? 1.3 : 1.7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(padX + 4, underY);
    c.quadraticCurveTo(w * 0.32, underY - 1.3, w * 0.55, underY + 0.5);
    c.quadraticCurveTo(w * 0.78, underY + 1.3, w - padX - 4, underY - 0.5);
    c.stroke();

    // Column anchors for wide tabular In / Out / Cache layout
    const colCchX = w - padX;
    const colGap = Math.max(27, Math.min(34, Math.round(w * 0.175)));
    const colOutX = colCchX - colGap;
    const colInX = colOutX - colGap;

    let listTop = underY + (compact ? 2.5 : 4);
    if (!compact) {
      // Hand-lettered column header row: Agent | In | Out | Cch
      c.font = `700 8.5px ${SKETCH_FONT}`;
      c.fillStyle = 'rgba(51, 65, 85, 0.82)';
      c.textBaseline = 'top';
      c.textAlign = 'left';
      c.fillText('Agent', padX + 5, listTop);
      c.textAlign = 'right';
      c.fillText('In', colInX, listTop);
      c.fillText('Out', colOutX, listTop);
      c.fillText('Cch', colCchX, listTop);
      listTop += 11.5;
    }

    // Reserve footer band for running totals (In / Out / Cch + Grand Total)
    const footerH = compact ? 24 : 33;
    const listBottom = h - footerH - 2;
    const availH = Math.max(11, listBottom - listTop);
    const rowFontPx = compact ? 8 : 9.2;
    const rowH = compact ? 10.5 : 13;
    const maxRows = Math.max(1, Math.floor(availH / rowH));
    const agents = Array.isArray(usage.byAgent) ? usage.byAgent : [];

    if (agents.length === 0) {
      c.font = `600 ${rowFontPx}px ${SKETCH_FONT}`;
      c.fillStyle = 'rgba(30, 58, 138, 0.72)';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(compact ? 'Ready...' : 'Ready to tally!', w / 2, listTop + availH * 0.45);
    } else {
      const hasOverflow = agents.length > maxRows;
      const visibleCount = hasOverflow ? Math.max(1, maxRows - 1) : Math.min(agents.length, maxRows);
      const nameColW = compact ? w - padX * 2 - 34 : Math.max(38, colInX - (padX + 7) - 24);
      const maxLabelChars = compact ? 6 : Math.max(6, Math.floor(nameColW / 5.1));

      for (let i = 0; i < visibleCount; i += 1) {
        const item = agents[i];
        const ry = listTop + i * rowH;
        const ink = MARKER_INKS[hashString(item.name || item.displayName || String(i)) % MARKER_INKS.length];
        const isWorking = item.status === 'working' || item.status === 'grilling';

        // Tiny marker ink dot (pulses when agent is actively generating)
        const dotX = padX + 2;
        const dotY = ry + rowH * 0.46;
        c.fillStyle = ink;
        c.globalAlpha = isWorking ? 0.65 + 0.35 * Math.sin(time * 5 + i) : 0.85;
        c.beginPath();
        c.arc(dotX, dotY, compact ? 1.4 : 1.8, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;

        c.font = `700 ${rowFontPx}px ${SKETCH_FONT}`;
        c.fillStyle = ink;
        c.textAlign = 'left';
        c.textBaseline = 'top';
        const shortName = formatPosterAgentLabel(item.displayName || item.name, maxLabelChars);
        c.fillText(shortName, padX + (compact ? 5 : 6.5), ry + 0.5);

        c.textAlign = 'right';
        if (compact) {
          c.fillText(formatTokenCompact(item.total), w - padX, ry + 0.5);
        } else {
          c.fillText(formatTokenCompact(item.input), colInX, ry + 0.5);
          c.fillText(formatTokenCompact(item.output), colOutX, ry + 0.5);
          c.fillText(formatTokenCompact(item.cacheRead), colCchX, ry + 0.5);
        }
      }

      if (hasOverflow) {
        const hiddenCount = agents.length - visibleCount;
        const ry = listTop + visibleCount * rowH;
        c.font = `600 ${Math.max(7.5, rowFontPx - 0.8)}px ${SKETCH_FONT}`;
        c.fillStyle = 'rgba(71, 85, 105, 0.86)';
        c.textAlign = 'left';
        c.textBaseline = 'top';
        c.fillText(`+${hiddenCount} more`, padX + 4, ry + 0.5);
      }
    }

    // Hand-drawn marker separator above TOTAL
    const sepY = h - footerH;
    c.strokeStyle = 'rgba(30, 41, 59, 0.72)';
    c.lineWidth = compact ? 1.1 : 1.5;
    c.beginPath();
    c.moveTo(padX, sepY);
    c.quadraticCurveTo(w * 0.5, sepY + 1.0, w - padX, sepY - 0.4);
    c.stroke();

    if (compact) {
      // Compact footer: Line 1 = In/Out/Cch mini summary, Line 2 = highlighted TOT
      c.font = `700 7.2px ${SKETCH_FONT}`;
      c.fillStyle = '#334155';
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(
        `I:${formatTokenCompact(usage.input)} O:${formatTokenCompact(usage.output)} C:${formatTokenCompact(usage.cacheRead)}`,
        w / 2,
        sepY + 2
      );

      const hlY = sepY + 11.5;
      c.fillStyle = 'rgba(250, 204, 21, 0.46)';
      c.fillRect(padX - 1, hlY, w - padX * 2 + 2, 11);

      c.font = `800 9px ${SKETCH_FONT}`;
      c.textBaseline = 'middle';
      c.fillStyle = '#0f172a';
      c.textAlign = 'left';
      c.fillText('TOT', padX + 1, hlY + 5.5);
      c.fillStyle = '#991b1b';
      c.textAlign = 'right';
      c.fillText(formatTokenCount(usage.total), w - padX - 1, hlY + 5.5);
    } else {
      // Wide footer: Line 1 = column sums (In / Out / Cch), Line 2 = yellow-highlighted TOTAL
      const sumY = sepY + 3;
      c.font = `700 8.8px ${SKETCH_FONT}`;
      c.fillStyle = '#1e293b';
      c.textBaseline = 'top';
      c.textAlign = 'left';
      c.fillText('Sum', padX + 2, sumY);
      c.textAlign = 'right';
      c.fillText(formatTokenCompact(usage.input), colInX, sumY);
      c.fillText(formatTokenCompact(usage.output), colOutX, sumY);
      c.fillText(formatTokenCompact(usage.cacheRead), colCchX, sumY);

      // Translucent yellow highlighter swipe behind grand TOTAL
      const hlY = sepY + 15.5;
      const hlH = 14.5;
      c.fillStyle = 'rgba(250, 204, 21, 0.46)';
      c.beginPath();
      c.moveTo(padX - 1, hlY + 1.2);
      c.lineTo(w - padX + 1, hlY);
      c.lineTo(w - padX + 2, hlY + hlH);
      c.lineTo(padX - 2, hlY + hlH - 0.8);
      c.closePath();
      c.fill();

      c.font = `800 11px ${SKETCH_FONT}`;
      c.textBaseline = 'middle';
      const totalMidY = hlY + hlH * 0.52;
      c.fillStyle = '#0f172a';
      c.textAlign = 'left';
      c.fillText('TOTAL', padX + 2, totalMidY);
      c.fillStyle = '#991b1b';
      c.textAlign = 'right';
      c.fillText(formatTokenCount(usage.total), w - padX - 1, totalMidY);
    }

    c.restore();

    return { x, y, w, h };
  }

  function drawFallbackWhiteboardSketch(c, bx, by, bw, bh) {
    c.save();
    // Title line in blue & charcoal marker
    c.fillStyle = '#1d4ed8';
    c.fillRect(bx + bw * 0.04, by + bh * 0.06, bw * 0.22, Math.max(2, bh * 0.045));
    c.fillStyle = '#1e293b';
    c.fillRect(bx + bw * 0.28, by + bh * 0.06, bw * 0.44, Math.max(2, bh * 0.045));

    // Panel 1 (Blue marker: 2 side-by-side triggers -> Persona Router -> Live Flowchart & Receipts)
    const topY = by + bh * 0.16;
    const bodyH = bh * 0.78;
    const p1x = bx + bw * 0.03;
    const p1w = bw * 0.21;
    c.strokeStyle = '#2563eb';
    c.lineWidth = 1.25;
    roundRectPath(c, p1x, topY, p1w, bodyH, 3);
    c.stroke();
    c.fillStyle = 'rgba(37, 99, 235, 0.78)';
    roundRectPath(c, p1x, topY, p1w, bh * 0.08, 2);
    c.fill();
    c.strokeStyle = 'rgba(37, 99, 235, 0.72)';
    const halfW = (p1w - 9) * 0.5;
    roundRectPath(c, p1x + 3, topY + bh * 0.12, halfW, bh * 0.22, 2);
    c.stroke();
    roundRectPath(c, p1x + 6 + halfW, topY + bh * 0.12, halfW, bh * 0.22, 2);
    c.stroke();
    roundRectPath(c, p1x + 3, topY + bh * 0.39, p1w - 6, bh * 0.17, 2);
    c.stroke();
    roundRectPath(c, p1x + 3, topY + bh * 0.60, p1w - 6, bh * 0.13, 2);
    c.stroke();

    // Panel 2 (Center ADK Graph Workflow - Indigo, Teal, Green, Amber stacked above DAG Executor)
    const p2x = bx + bw * 0.265;
    const p2w = bw * 0.46;
    c.strokeStyle = '#3730a3';
    roundRectPath(c, p2x, topY, p2w, bodyH, 3);
    c.stroke();
    c.fillStyle = 'rgba(55, 48, 163, 0.8)';
    roundRectPath(c, p2x, topY, p2w, bh * 0.08, 2);
    c.fill();

    // Inner workflow nodes
    const nodes = [
      { x: 0.03, y: 0.11, w: 0.22, h: 0.13, col: '#4338ca' },
      { x: 0.29, y: 0.11, w: 0.68, h: 0.13, col: '#3730a3' },
      { x: 0.04, y: 0.27, w: 0.92, h: 0.13, col: '#0d9488' },
      { x: 0.04, y: 0.43, w: 0.92, h: 0.12, col: '#16a34a' },
      { x: 0.04, y: 0.58, w: 0.92, h: 0.10, col: '#d97706' },
      { x: 0.04, y: 0.71, w: 0.92, h: 0.13, col: '#15803d' },
      { x: 0.04, y: 0.87, w: 0.92, h: 0.09, col: '#4338ca' },
    ];
    for (const nd of nodes) {
      c.strokeStyle = nd.col;
      c.fillStyle = `${nd.col}22`;
      roundRectPath(c, p2x + p2w * nd.x, topY + bodyH * nd.y, p2w * nd.w, bodyH * nd.h, 2);
      c.fill();
      c.stroke();
    }

    // Panel 3 (Purple MCP) & Panel 4 (Charcoal Catalog)
    const p3x = bx + bw * 0.75;
    const p3w = bw * 0.22;
    c.strokeStyle = '#7c3aed';
    roundRectPath(c, p3x, topY, p3w, bodyH * 0.46, 3);
    c.stroke();
    c.fillStyle = 'rgba(124, 58, 237, 0.8)';
    roundRectPath(c, p3x, topY, p3w, bh * 0.075, 2);
    c.fill();

    const p4y = topY + bodyH * 0.50;
    c.strokeStyle = '#334155';
    roundRectPath(c, p3x, p4y, p3w, bodyH * 0.50, 3);
    c.stroke();
    c.fillStyle = 'rgba(51, 65, 85, 0.86)';
    roundRectPath(c, p3x, p4y, p3w, bh * 0.075, 2);
    c.fill();
    c.restore();
  }

  function drawArchitectureWhiteboard(c, layout, time, isHovered, isOpen) {
    const wb = layout?.whiteboard;
    if (!wb || wb.w < 72 || wb.h < 42) return null;

    const { x, y, w, h, legH } = wb;
    const isSketch = appState.sketchMode;
    const compact = w < 145;
    const framePad = compact ? 3.5 : 4.5;
    const footY = y + h + legH;

    c.save();
    setSketchOutlines(c, false);

    // 1. Soft floor shadow beneath the rolling studio whiteboard stand
    c.fillStyle = isSketch ? 'rgba(51, 65, 85, 0.14)' : 'rgba(10, 6, 4, 0.42)';
    c.beginPath();
    c.ellipse(x + w * 0.5, footY + 2.5, w * 0.47, compact ? 4.5 : 6.5, 0, 0, Math.PI * 2);
    c.fill();

    // 2. Rolling brushed-steel studio stand legs, crossbar & lockable caster wheels
    const leftLegX = x + w * 0.14;
    const rightLegX = x + w * 0.86;
    const legStroke = isSketch ? '#334155' : '#94a3b8';
    const legHighlight = isSketch ? '#64748b' : '#cbd5e1';
    const footSpan = compact ? 8 : 11;

    // Horizontal stabilizing crossbar
    const barY = y + h + legH * 0.56;
    c.strokeStyle = legStroke;
    c.lineWidth = compact ? 2 : 2.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(leftLegX, barY);
    c.lineTo(rightLegX, barY);
    c.stroke();

    // Vertical support uprights + rolling foot bases + caster wheels
    for (const lx of [leftLegX, rightLegX]) {
      c.strokeStyle = legStroke;
      c.lineWidth = compact ? 2.4 : 3.2;
      c.beginPath();
      c.moveTo(lx, y + h - 1);
      c.lineTo(lx, footY - 2);
      c.stroke();

      c.strokeStyle = legHighlight;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(lx - 0.8, y + h);
      c.lineTo(lx - 0.8, footY - 3);
      c.stroke();

      // Horizontal wheeled skid foot
      c.strokeStyle = isSketch ? '#1e293b' : '#64748b';
      c.lineWidth = compact ? 2.4 : 3;
      c.beginPath();
      c.moveTo(lx - footSpan, footY - 1.5);
      c.lineTo(lx + footSpan, footY - 1.5);
      c.stroke();

      // Caster wheels
      c.fillStyle = '#0f172a';
      c.beginPath();
      c.arc(lx - footSpan + 2, footY + 1.2, compact ? 2 : 2.5, 0, Math.PI * 2);
      c.arc(lx + footSpan - 2, footY + 1.2, compact ? 2 : 2.5, 0, Math.PI * 2);
      c.fill();
    }

    // 3. Board drop shadow + hover/open glow
    if (isHovered || isOpen) {
      const pulse = 0.72 + 0.28 * Math.sin(time * 4.2);
      c.save();
      c.strokeStyle = isOpen
        ? 'rgba(56, 189, 248, 0.92)'
        : `rgba(251, 191, 36, ${0.72 + 0.24 * pulse})`;
      c.lineWidth = compact ? 3 : 4;
      roundRectPath(c, x - 2, y - 2, w + 4, h + 4, 6);
      c.stroke();
      c.restore();
    }

    c.fillStyle = isSketch ? 'rgba(51, 65, 85, 0.16)' : 'rgba(2, 6, 23, 0.45)';
    roundRectPath(c, x + 2.5, y + 3.5, w, h, 4.5);
    c.fill();

    // 4. Brushed-aluminum outer whiteboard frame
    const frameGrad = c.createLinearGradient(x, y, x, y + h);
    if (isSketch) {
      frameGrad.addColorStop(0, '#f1f5f9');
      frameGrad.addColorStop(1, '#cbd5e1');
    } else {
      frameGrad.addColorStop(0, '#e2e8f0');
      frameGrad.addColorStop(0.5, '#cbd5e1');
      frameGrad.addColorStop(1, '#94a3b8');
    }
    c.fillStyle = frameGrad;
    roundRectPath(c, x, y, w, h, 4.5);
    c.fill();

    c.strokeStyle = isHovered
      ? '#fbbf24'
      : isOpen
        ? '#38bdf8'
        : isSketch
          ? '#1e293b'
          : '#475569';
    c.lineWidth = isHovered || isOpen ? 1.8 : isSketch ? 1.5 : 1.1;
    roundRectPath(c, x, y, w, h, 4.5);
    c.stroke();

    // Dark-slate plastic corner guards on all 4 corners
    const cornerSize = compact ? 5 : 6.5;
    c.fillStyle = '#334155';
    c.fillRect(x, y, cornerSize, 2.6);
    c.fillRect(x, y, 2.6, cornerSize);
    c.fillRect(x + w - cornerSize, y, cornerSize, 2.6);
    c.fillRect(x + w - 2.6, y, 2.6, cornerSize);
    c.fillRect(x, y + h - 2.6, cornerSize, 2.6);
    c.fillRect(x, y + h - cornerSize, 2.6, cornerSize);
    c.fillRect(x + w - cornerSize, y + h - 2.6, cornerSize, 2.6);
    c.fillRect(x + w - 2.6, y + h - cornerSize, 2.6, cornerSize);

    // 5. Glossy white dry-erase enamel surface + marker-pen architecture sketch
    const bx = x + framePad;
    const by = y + framePad;
    const bw = w - framePad * 2;
    const bh = h - framePad * 2;

    c.save();
    roundRectPath(c, bx, by, bw, bh, 2);
    c.clip();

    c.fillStyle = '#fcfdfe';
    c.fillRect(bx, by, bw, bh);

    const imgToDraw = WHITEBOARD_SKETCH_ASSET.loaded && WHITEBOARD_SKETCH_ASSET.img
      ? WHITEBOARD_SKETCH_ASSET.img
      : null;

    if (imgToDraw && imgToDraw.naturalWidth > 0 && imgToDraw.naturalHeight > 0) {
      const imgAspect = imgToDraw.naturalWidth / imgToDraw.naturalHeight;
      const boxAspect = bw / bh;
      let drawW = bw;
      let drawH = bh;
      let drawX = bx;
      let drawY = by;
      if (imgAspect > boxAspect) {
        drawH = bw / imgAspect;
        drawY = by + (bh - drawH) / 2;
      } else {
        drawW = bh * imgAspect;
        drawX = bx + (bw - drawW) / 2;
      }
      c.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in c) {
        c.imageSmoothingQuality = 'high';
      }
      c.drawImage(imgToDraw, drawX, drawY, drawW, drawH);
    } else {
      drawFallbackWhiteboardSketch(c, bx, by, bw, bh);
    }

    // Subtle glossy whiteboard reflection
    const sheenGrad = c.createLinearGradient(bx, by, bx + bw * 0.72, by + bh * 0.65);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    sheenGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.05)');
    sheenGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    c.fillStyle = sheenGrad;
    c.fillRect(bx, by, bw, bh);

    // Subtle inner frame bevel shadow
    c.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    c.lineWidth = 1;
    c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    c.restore();

    // 6. Extruded aluminum marker tray along bottom edge + colorful dry-erase marker pens + felt eraser
    const trayX = x + w * 0.06;
    const trayW = w * 0.88;
    const trayH = compact ? 4.8 : 6;
    const trayY = y + h - 0.5;

    const trayGrad = c.createLinearGradient(trayX, trayY, trayX, trayY + trayH);
    trayGrad.addColorStop(0, '#f1f5f9');
    trayGrad.addColorStop(0.55, '#cbd5e1');
    trayGrad.addColorStop(1, '#64748b');
    c.fillStyle = trayGrad;
    roundRectPath(c, trayX, trayY, trayW, trayH, 1.5);
    c.fill();
    c.strokeStyle = isSketch ? '#1e293b' : '#475569';
    c.lineWidth = 0.85;
    roundRectPath(c, trayX, trayY, trayW, trayH, 1.5);
    c.stroke();

    // 4 colorful dry-erase marker pens sitting cleanly in the marker tray
    const penSpecs = [
      { cap: '#2563eb', offset: 0.06 },
      { cap: '#0d9488', offset: 0.24 },
      { cap: '#16a34a', offset: 0.42 },
      { cap: '#7c3aed', offset: 0.60 },
    ];
    const penLen = Math.max(11, Math.min(24, trayW * 0.15));
    const penH = compact ? 3 : 3.8;
    for (const pen of penSpecs) {
      const px = trayX + trayW * pen.offset;
      const py = trayY - penH + 1.4;
      // White marker barrel
      c.fillStyle = '#ffffff';
      roundRectPath(c, px, py, penLen, penH, 1.2);
      c.fill();
      // Colored marker cap
      c.fillStyle = pen.cap;
      roundRectPath(c, px + penLen * 0.62, py, penLen * 0.38, penH, 1);
      c.fill();
      // Crisp dark outline so pens pop cleanly against tray
      c.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      c.lineWidth = 0.6;
      roundRectPath(c, px, py, penLen, penH, 1.2);
      c.stroke();
    }

    // Felt whiteboard eraser resting on the right end of the tray
    const eraserW = Math.max(12, Math.min(22, trayW * 0.15));
    const eraserH = compact ? 4.4 : 5.6;
    const eraserX = trayX + trayW - eraserW - 5;
    const eraserY = trayY - eraserH + 1.5;
    c.fillStyle = '#1e293b';
    roundRectPath(c, eraserX, eraserY, eraserW, eraserH * 0.64, 1.2);
    c.fill();
    c.fillStyle = '#94a3b8';
    c.fillRect(eraserX + 0.5, eraserY + eraserH * 0.62, eraserW - 1, eraserH * 0.38);
    c.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    c.lineWidth = 0.6;
    roundRectPath(c, eraserX, eraserY, eraserW, eraserH, 1.2);
    c.stroke();

    // 7. Tiny magnifying-glass badge in upper-right frame corner (always subtle, bright on hover)
    const badgeR = compact ? 6.5 : 8;
    const badgeCx = x + w - badgeR - 4;
    const badgeCy = y + badgeR + 4;
    c.save();
    c.globalAlpha = isHovered || isOpen ? 0.98 : 0.68;
    c.fillStyle = isHovered ? '#f59e0b' : '#0f172a';
    c.beginPath();
    c.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = isHovered ? '#fef3c7' : 'rgba(226, 232, 240, 0.75)';
    c.lineWidth = 1;
    c.stroke();
    // Magnifying glass glyph
    const glassR = compact ? 2.4 : 3;
    c.strokeStyle = isHovered ? '#0f172a' : '#f8fafc';
    c.lineWidth = 1.25;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(badgeCx - 0.9, badgeCy - 0.9, glassR, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(badgeCx + glassR * 0.45, badgeCy + glassR * 0.45);
    c.lineTo(badgeCx + glassR + 1.3, badgeCy + glassR + 1.3);
    c.stroke();
    c.restore();

    // 8. Hover callout pill above the whiteboard
    if (isHovered) {
      const pillText = compact ? 'Zoom sketch' : 'Click to enlarge sketch';
      c.font = `700 ${compact ? 9.5 : 10.5}px system-ui, -apple-system, sans-serif`;
      const tw = c.measureText(pillText).width;
      const pillW = tw + 14;
      const pillH = compact ? 16 : 18;
      const pillX = Math.max(layout.stage.x + 4, Math.min(layout.stage.x + layout.stage.w - pillW - 4, x + w / 2 - pillW / 2));
      const pillY = Math.max(layout.stage.y + 4, y - pillH - 6);

      c.fillStyle = isSketch ? '#fef08a' : 'rgba(15, 23, 42, 0.92)';
      roundRectPath(c, pillX, pillY, pillW, pillH, pillH / 2);
      c.fill();
      c.strokeStyle = isSketch ? '#1e293b' : '#fbbf24';
      c.lineWidth = 1.2;
      roundRectPath(c, pillX, pillY, pillW, pillH, pillH / 2);
      c.stroke();

      c.fillStyle = isSketch ? '#1e293b' : '#fef3c7';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    }

    c.restore();

    return {
      x: x - 4,
      y: y - 4,
      w: w + 8,
      h: h + Math.min(12, legH) + 6,
    };
  }

  // ---------- Architecture Whiteboard Large-Image Lightbox ----------
  const WHITEBOARD_ZOOM_STEPS = [1, 1.4, 1.85, 2.4];

  function applyWhiteboardZoom() {
    if (!whiteboardModalImgEl || !whiteboardModalStageEl) return;
    const zoom = appState.whiteboardZoom;
    const isZoomed = zoom > 1.01;
    whiteboardModalStageEl.classList.toggle('is-zoomed', isZoomed);

    if (isZoomed) {
      const baseW = whiteboardModalImgEl.naturalWidth || 1376;
      whiteboardModalImgEl.style.width = `${Math.round(baseW * zoom * 0.82)}px`;
    } else {
      whiteboardModalImgEl.style.width = '';
    }

    if (btnWbZoomReset) {
      btnWbZoomReset.textContent = isZoomed ? `${Math.round(zoom * 100)}%` : 'Fit';
    }
  }

  function stepWhiteboardZoom(delta) {
    let idx = WHITEBOARD_ZOOM_STEPS.findIndex((z) => Math.abs(z - appState.whiteboardZoom) < 0.05);
    if (idx === -1) idx = 0;
    const nextIdx = Math.max(0, Math.min(WHITEBOARD_ZOOM_STEPS.length - 1, idx + delta));
    appState.whiteboardZoom = WHITEBOARD_ZOOM_STEPS[nextIdx];
    applyWhiteboardZoom();
  }

  function openWhiteboardModal() {
    if (!whiteboardModalEl) return;
    closeInspectDrawer();
    appState.whiteboardOpen = true;
    appState.whiteboardZoom = 1;
    applyWhiteboardZoom();

    if (!whiteboardModalEl.open) {
      if (typeof whiteboardModalEl.showModal === 'function') {
        whiteboardModalEl.showModal();
      } else {
        whiteboardModalEl.setAttribute('open', '');
      }
    }
  }

  function closeWhiteboardModal() {
    appState.whiteboardOpen = false;
    if (!whiteboardModalEl) return;
    if (whiteboardModalEl.open) {
      if (typeof whiteboardModalEl.close === 'function') {
        whiteboardModalEl.close();
      } else {
        whiteboardModalEl.removeAttribute('open');
      }
    }
  }

  function escapeVsmHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function computeEffectiveVsm(vs, simulatePaper) {
    const steps = Array.isArray(vs.steps) ? vs.steps : [];
    const asIsTouch = Number(vs.as_is?.touch_minutes) || 0;
    const toBeTouch = Number(vs.to_be?.touch_minutes) || 0;
    const asIsWait = Number(vs.as_is?.wait_days) || 0;
    let toBeWait = Number(vs.to_be?.wait_days) || 0;
    let paperAdded = 0;

    if (simulatePaper && steps.length > 0) {
      const externalStep = steps.find((s) => s && s.vsm && Number(s.vsm.paper_mail_wait_days) > 0 && !s.chosen_paper_mail);
      if (externalStep) {
        paperAdded = Number(externalStep.vsm.paper_mail_wait_days) || 21;
        toBeWait = Math.max(toBeWait, paperAdded);
      }
    }

    const calcEff = (pt, wd) => {
      const total = pt + wd * 1440;
      if (total <= 0) return 0;
      if (wd <= 0 && pt > 0) return 100;
      return Math.round((pt / total) * 10000) / 100;
    };

    const asIsEff = Number.isFinite(Number(vs.as_is?.flow_efficiency_pct))
      ? Number(vs.as_is.flow_efficiency_pct)
      : calcEff(asIsTouch, asIsWait);
    const toBeEff = simulatePaper && paperAdded > 0
      ? calcEff(toBeTouch, toBeWait)
      : (Number.isFinite(Number(vs.to_be?.flow_efficiency_pct)) ? Number(vs.to_be.flow_efficiency_pct) : calcEff(toBeTouch, toBeWait));

    return {
      asIsTouch,
      toBeTouch,
      asIsWait,
      toBeWait,
      asIsEff,
      toBeEff,
      paperAdded,
      asIsFields: Number(vs.as_is?.fields_retyped) || 0,
      toBeFields: Number(vs.to_be?.fields_retyped) || 0,
      guardrails: Number(vs.savings?.statutory_guardrails_preserved) || 0,
      steps,
    };
  }

  function renderVsmModal(vs) {
    if (!vs || !vsmModalEl) return;
    const eff = computeEffectiveVsm(vs, appState.vsmSimulatePaper);
    const statusMap = {
      researching: 'As-Is Baseline',
      locked: 'Contract Locked',
      building: 'Building Waves',
      verified: 'Verified Live',
    };

    if (vsmModalBadgeEl) {
      vsmModalBadgeEl.textContent = statusMap[String(vs.status || 'locked').toLowerCase()] || 'Value Stream';
    }
    if (vsmPaperToggleEl) {
      vsmPaperToggleEl.setAttribute('aria-pressed', appState.vsmSimulatePaper ? 'true' : 'false');
      vsmPaperToggleEl.classList.toggle('is-active', appState.vsmSimulatePaper);
      vsmPaperToggleEl.textContent = appState.vsmSimulatePaper
        ? `Paper Mail Active (+${eff.paperAdded || 21}d)`
        : 'Simulate Paper Mail (+21d)';
    }
    if (vsmSummaryBannerEl) {
      const personaHtml = vs.persona ? `<strong>${escapeVsmHtml(vs.persona)}:</strong> ` : '';
      const plainSummary = appState.vsmSimulatePaper && eff.paperAdded > 0
        ? `About ${eff.toBeTouch} minutes online today instead of ${eff.asIsTouch} minutes, with ${eff.toBeFields} personal details retyped, plus about ${eff.toBeWait} days postal wait for your chosen paper form.`
        : (vs.savings?.citizen_plain_summary || `About ${eff.toBeTouch} minutes instead of ${eff.asIsTouch} minutes across separate forms.`);
      vsmSummaryBannerEl.innerHTML = `${personaHtml}${escapeVsmHtml(plainSummary)}`;
    }
    if (vsmKpiGridEl) {
      vsmKpiGridEl.innerHTML = [
        { label: 'Active Touch Time', value: `${eff.asIsTouch}m → ${eff.toBeTouch}m`, tone: 'sky' },
        { label: 'Calendar Wait Time', value: `${eff.asIsWait}d → ${eff.toBeWait}d`, tone: eff.toBeWait > 0 ? 'amber' : 'emerald' },
        { label: 'Fields Retyped', value: `${eff.asIsFields} → ${eff.toBeFields}`, tone: 'emerald' },
        { label: 'Flow Efficiency', value: `${eff.asIsEff}% → ${eff.toBeEff}%`, tone: 'sky' },
        { label: 'Guardrails Preserved', value: `${eff.guardrails} statutory`, tone: 'amber' },
      ]
        .map(
          (k) =>
            `<div class="vsm-kpi-card vsm-tone-${k.tone}"><span class="vsm-kpi-label">${escapeVsmHtml(k.label)}</span><strong class="vsm-kpi-value">${escapeVsmHtml(k.value)}</strong></div>`,
        )
        .join('');
    }
    if (vsmSawtoothWrapEl) {
      const segW = 165;
      const svgW = Math.max(520, eff.steps.length * segW + 40);
      let paperApplied = false;
      const svgParts = eff.steps.map((step, idx) => {
        const sv = step.vsm || {};
        const x0 = 20 + idx * segW;
        let waitDays = step.chosen_paper_mail && sv.paper_mail_wait_days ? Number(sv.paper_mail_wait_days) : Number(sv.to_be_wait_days) || 0;
        if (appState.vsmSimulatePaper && !paperApplied && Number(sv.paper_mail_wait_days) > 0 && !step.chosen_paper_mail) {
          waitDays = Number(sv.paper_mail_wait_days);
          paperApplied = true;
        }
        const stroke =
          sv.step_class === 'statutory_guardrail'
            ? '#f59e0b'
            : sv.step_class === 'eliminated_waste'
              ? '#94a3b8'
              : '#10b981';
        const waitStroke = waitDays > 0 ? '#f59e0b' : '#64748b';
        const connector = idx < eff.steps.length - 1
          ? `<line x1="${x0 + segW}" y1="78" x2="${x0 + segW}" y2="30" stroke="#94a3b8" stroke-width="1.5" />`
          : '';
        return `
          <g>
            <line x1="${x0}" y1="30" x2="${x0 + 82}" y2="30" stroke="${waitStroke}" stroke-width="2.5" ${waitDays === 0 ? 'stroke-dasharray="5 3"' : ''} />
            <text x="${x0 + 41}" y="20" text-anchor="middle" font-size="12" fill="currentColor">Wait ${sv.as_is_wait_days || 0}d → ${waitDays}d</text>
            <line x1="${x0 + 82}" y1="30" x2="${x0 + 82}" y2="78" stroke="${stroke}" stroke-width="2.5" />
            <line x1="${x0 + 82}" y1="78" x2="${x0 + segW}" y2="78" stroke="${stroke}" stroke-width="3.5" />
            <text x="${x0 + 123}" y="98" text-anchor="middle" font-size="12" fill="currentColor">Touch ${sv.as_is_touch_minutes || 0}m → ${sv.to_be_touch_minutes || 0}m</text>
            <text x="${x0 + 82}" y="116" text-anchor="middle" font-size="11.5" opacity="0.78" fill="currentColor">${escapeVsmHtml(String(step.agency || '').slice(0, 22))}</text>
            ${connector}
          </g>
        `;
      });
      vsmSawtoothWrapEl.innerHTML =
        eff.steps.length > 0
          ? `<svg viewBox="0 0 ${svgW} 126" class="vsm-sawtooth-svg" role="img" aria-label="As-Is vs. To-Be Sawtooth Value Stream Timeline">${svgParts.join('')}</svg>`
          : '<p class="vsm-empty-note">Waiting for Phase 1B contract lock...</p>';
    }
    if (vsmStepsTbodyEl) {
      let paperAppliedRow = false;
      vsmStepsTbodyEl.innerHTML = eff.steps
        .map((step) => {
          const sv = step.vsm || {};
          let waitDays = step.chosen_paper_mail && sv.paper_mail_wait_days ? Number(sv.paper_mail_wait_days) : Number(sv.to_be_wait_days) || 0;
          if (appState.vsmSimulatePaper && !paperAppliedRow && Number(sv.paper_mail_wait_days) > 0 && !step.chosen_paper_mail) {
            waitDays = Number(sv.paper_mail_wait_days);
            paperAppliedRow = true;
          }
          const cls = sv.step_class || 'value_add';
          const clsLabel =
            cls === 'statutory_guardrail'
              ? 'Required statutory guardrail'
              : cls === 'eliminated_waste'
                ? 'Eliminated administrative waste'
                : 'Value-adding outcome';
          return `
            <tr>
              <td><strong>${escapeVsmHtml(step.agency)}</strong><div class="vsm-step-sub">${escapeVsmHtml(step.action)}</div></td>
              <td><span class="vsm-class-badge vsm-class-${escapeVsmHtml(cls)}">${escapeVsmHtml(clsLabel)}</span></td>
              <td class="vsm-mono">${sv.as_is_touch_minutes || 0}m → ${sv.to_be_touch_minutes || 0}m</td>
              <td class="vsm-mono">${sv.as_is_wait_days || 0}d → ${waitDays}d</td>
              <td>${escapeVsmHtml(sv.rework_trap_prevented || 'Pre-validated from verified profile')}</td>
            </tr>
          `;
        })
        .join('');
    }
    if (vsmBottleneckNoteEl) {
      vsmBottleneckNoteEl.textContent = vs.bottleneck_boundary || 'All eligible provincial steps complete online.';
    }
  }

  function openVsmModal() {
    if (!vsmModalEl || !appState.latestValueStream) return;
    closeInspectDrawer();
    closeWhiteboardModal();
    appState.vsmOpen = true;
    renderVsmModal(appState.latestValueStream);
    if (!vsmModalEl.open) {
      if (typeof vsmModalEl.showModal === 'function') {
        vsmModalEl.showModal();
      } else {
        vsmModalEl.setAttribute('open', '');
      }
    }
  }

  function closeVsmModal() {
    appState.vsmOpen = false;
    if (!vsmModalEl) return;
    if (vsmModalEl.open) {
      if (typeof vsmModalEl.close === 'function') {
        vsmModalEl.close();
      } else {
        vsmModalEl.removeAttribute('open');
      }
    }
  }

  function drawLocalServerRack(c, layout, servers, time, selectedServerId, hoveredServerId) {
    const rack = layout?.serverRack;
    if (!rack) return [];

    const list = Array.isArray(servers) ? servers : [];
    const liveCount = list.length;
    const isSketch = appState.sketchMode;
    const s = layout.scale;
    const { x, y, w, h } = rack;
    const hitboxes = [];

    c.save();

    // 1. Subtle ambient glow on back wall when >= 1 local server is active
    if (liveCount > 0 && !isSketch) {
      const hasAdk = list.some((srv) => srv.kind === 'adk');
      const glowPulse = 0.8 + 0.2 * Math.sin(time * 2.6);
      const halo = c.createRadialGradient(
        x + w * 0.5,
        y + h * 0.48,
        6,
        x + w * 0.5,
        y + h * 0.48,
        Math.max(w, h) * 0.85
      );
      halo.addColorStop(
        0,
        hasAdk ? `rgba(251, 191, 36, ${0.22 * glowPulse})` : `rgba(52, 211, 153, ${0.2 * glowPulse})`
      );
      halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
      c.fillStyle = halo;
      c.fillRect(x - 24, y - 24, w + 48, h + 44);
    }

    // 2. Top status antenna beacon (left) & festive holly sprig (right)
    const antX = x + 13;
    const antBaseY = y;
    const antTipY = y - Math.max(8, 10 * s);
    c.strokeStyle = isSketch ? '#334155' : '#94a3b8';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(antX, antBaseY);
    c.lineTo(antX, antTipY);
    c.stroke();

    const beaconPulse = liveCount > 0 ? 0.58 + 0.42 * Math.sin(time * 4.2) : 0.35 + 0.15 * Math.sin(time * 1.4);
    if (liveCount > 0 && !isSketch) {
      const bg = c.createRadialGradient(antX, antTipY, 0.5, antX, antTipY, 10);
      bg.addColorStop(0, `rgba(74, 222, 128, ${0.75 * beaconPulse})`);
      bg.addColorStop(1, 'rgba(74, 222, 128, 0)');
      c.fillStyle = bg;
      c.beginPath();
      c.arc(antX, antTipY, 10, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = liveCount > 0 ? '#4ade80' : isSketch ? '#94a3b8' : '#475569';
    c.beginPath();
    c.arc(antX, antTipY, 2.7, 0, Math.PI * 2);
    c.fill();

    // Festive holly leaves + berries perched on top-right corner
    const hollyX = x + w - 12;
    const hollyY = y - 1;
    c.fillStyle = isSketch ? '#22c55e' : '#15803d';
    c.beginPath();
    c.ellipse(hollyX - 6, hollyY - 2, 5.5, 2.5, -0.38, 0, Math.PI * 2);
    c.ellipse(hollyX + 5, hollyY - 2, 5.5, 2.5, 0.42, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ef4444';
    for (const [bx, by] of [
      [-1.8, -1.5],
      [1.8, -1.3],
      [0, -3.4],
    ]) {
      c.beginPath();
      c.arc(hollyX + bx, hollyY + by, 1.7, 0, Math.PI * 2);
      c.fill();
    }

    // 3. Cabinet frame
    const isCabinetHover = hoveredServerId === '__standby__' || (liveCount > 0 && hoveredServerId === list[0]?.id);
    const isCabinetSel = selectedServerId === '__standby__';

    if (isSketch) {
      c.fillStyle = '#f8fafc';
      roundRectPath(c, x, y, w, h, 7);
      c.fill();
      c.strokeStyle = isCabinetSel ? '#d97706' : '#1e293b';
      c.lineWidth = isCabinetSel ? 2 : 1.5;
      roundRectPath(c, x, y, w, h, 7);
      c.stroke();
    } else {
      // Soft drop shadow on timber wall
      c.fillStyle = 'rgba(2, 6, 23, 0.48)';
      roundRectPath(c, x + 2, y + 3, w, h, 7);
      c.fill();

      const cabGrad = c.createLinearGradient(x, y, x, y + h);
      cabGrad.addColorStop(0, '#1e293b');
      cabGrad.addColorStop(0.5, '#0f172a');
      cabGrad.addColorStop(1, '#111827');
      c.fillStyle = cabGrad;
      roundRectPath(c, x, y, w, h, 7);
      c.fill();

      c.strokeStyle =
        isCabinetSel || isCabinetHover
          ? '#fbbf24'
          : liveCount > 0
            ? 'rgba(251, 191, 36, 0.55)'
            : 'rgba(148, 163, 184, 0.28)';
      c.lineWidth = isCabinetSel ? 1.8 : 1.25;
      roundRectPath(c, x, y, w, h, 7);
      c.stroke();
    }

    // Warm brass header strip
    const headerH = Math.max(16, Math.min(20, Math.round(h * 0.17)));
    c.fillStyle = isSketch
      ? liveCount > 0
        ? '#fde68a'
        : '#e2e8f0'
      : liveCount > 0
        ? 'rgba(217, 119, 6, 0.34)'
        : 'rgba(51, 65, 85, 0.55)';
    roundRectPath(c, x + 2, y + 2, w - 4, headerH, 5);
    c.fill();

    // Header LED + title
    c.fillStyle = liveCount > 0 ? '#4ade80' : '#64748b';
    c.beginPath();
    c.arc(x + 9, y + 2 + headerH * 0.5, 2.5, 0, Math.PI * 2);
    c.fill();

    const headerFontPx = Math.max(8, Math.min(10, Math.round(9 * s)));
    c.font = `800 ${headerFontPx}px ${isSketch ? SKETCH_FONT : 'ui-monospace, SFMono-Regular, Menlo, monospace'}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = isSketch ? '#1e293b' : liveCount > 0 ? '#fef3c7' : '#94a3b8';
    const headerLabel = liveCount > 0 ? `LOCAL OPS (${liveCount})` : 'LOCAL OPS';
    c.fillText(truncateText(headerLabel, w < 90 ? 11 : 15), x + 15, y + 2 + headerH * 0.5 + 0.5);

    const innerX = x + 5;
    const innerY = y + headerH + 6;
    const innerW = w - 10;
    const innerH = h - headerH - 11;

    // 4. Standby state (0 running local servers)
    if (liveCount === 0) {
      // Quiet horizontal rack louvers
      c.fillStyle = isSketch ? 'rgba(100, 116, 139, 0.2)' : 'rgba(148, 163, 184, 0.12)';
      const slotCount = layout.isVertical ? 2 : 3;
      const slotGap = Math.max(7, innerH / (slotCount + 2));
      for (let i = 0; i < slotCount; i += 1) {
        roundRectPath(c, innerX + 4, innerY + 6 + i * slotGap, innerW - 8, 3.5, 2);
        c.fill();
      }

      const standbyFont = Math.max(8, Math.min(9.5, Math.round(8.5 * s)));
      c.font = `700 ${standbyFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = isSketch ? '#64748b' : 'rgba(148, 163, 184, 0.65)';
      c.fillText('0 RUNNING', x + w * 0.5, y + h - 18);
      c.font = `600 ${Math.max(7.5, standbyFont - 1)}px system-ui, sans-serif`;
      c.fillStyle = isSketch ? '#94a3b8' : 'rgba(148, 163, 184, 0.45)';
      c.fillText('WEB / ADK WATCH', x + w * 0.5, y + h - 8);

      hitboxes.push({ id: '__standby__', x, y, w, h });
      c.restore();
      return hitboxes;
    }

    // 5. Render stacked server blades
    const maxVisible = layout.isVertical ? 3 : 4;
    const visible = list.slice(0, maxVisible);
    const hasOverflow = list.length > maxVisible;
    const overflowReserve = hasOverflow ? 14 : 0;
    const availH = Math.max(24, innerH - overflowReserve);
    const gap = 4;
    const bladeH = Math.max(17, Math.min(25, Math.floor((availH - gap * (visible.length - 1)) / visible.length)));

    const bladeCenters = new Map();

    for (let i = 0; i < visible.length; i += 1) {
      const srv = visible[i];
      const by = innerY + i * (bladeH + gap);
      const pal = getServerKindPalette(srv.kind);
      const isSel = selectedServerId === srv.id;
      const isHov = hoveredServerId === srv.id;

      // Blade background
      c.fillStyle = isSketch ? pal.sketchBg : pal.bladeBg;
      roundRectPath(c, innerX, by, innerW, bladeH, 4);
      c.fill();

      // Left kind-colored accent bar
      c.fillStyle = pal.accent;
      roundRectPath(c, innerX, by, 3.2, bladeH, 2);
      c.fill();

      // Blade border (gold when hovered/selected)
      c.strokeStyle = isSel
        ? '#fbbf24'
        : isHov
          ? '#fde68a'
          : isSketch
            ? '#334155'
            : 'rgba(148, 163, 184, 0.25)';
      c.lineWidth = isSel ? 1.6 : isHov ? 1.3 : 0.9;
      roundRectPath(c, innerX, by, innerW, bladeH, 4);
      c.stroke();

      // Pulsing status LED
      const ledPulse = 0.65 + 0.35 * Math.sin(time * 4.5 + i * 1.4);
      const ledX = innerX + 9;
      const ledY = by + bladeH * 0.5;
      const ledColor = srv.status === 'healthy' ? '#4ade80' : '#fbbf24';
      if (!isSketch) {
        c.fillStyle = srv.status === 'healthy' ? `rgba(74, 222, 128, ${0.42 * ledPulse})` : `rgba(251, 191, 36, ${0.42 * ledPulse})`;
        c.beginPath();
        c.arc(ledX, ledY, 4.6, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = ledColor;
      c.beginPath();
      c.arc(ledX, ledY, 2.1, 0, Math.PI * 2);
      c.fill();

      // Mini kind icon
      const iconX = innerX + 18;
      const iconY = ledY;
      if (srv.kind === 'adk') {
        // 4-point Gemini sparkle
        c.fillStyle = isSketch ? '#b45309' : '#fbbf24';
        drawStar(c, iconX, iconY, 4.2, 1.5, 4);
        c.fill();
      } else if (srv.kind === 'web') {
        // Mini browser window glyph
        c.strokeStyle = isSketch ? '#15803d' : '#34d399';
        c.lineWidth = 1.1;
        roundRectPath(c, iconX - 4, iconY - 3.3, 8, 6.6, 1.3);
        c.stroke();
        c.beginPath();
        c.moveTo(iconX - 4, iconY - 1.1);
        c.lineTo(iconX + 4, iconY - 1.1);
        c.stroke();
      } else if (srv.kind === 'api') {
        // Mini API chevrons <>
        c.strokeStyle = isSketch ? '#0369a1' : '#38bdf8';
        c.lineWidth = 1.25;
        c.beginPath();
        c.moveTo(iconX - 1.2, iconY - 2.8);
        c.lineTo(iconX - 3.8, iconY);
        c.lineTo(iconX - 1.2, iconY + 2.8);
        c.moveTo(iconX + 1.2, iconY - 2.8);
        c.lineTo(iconX + 3.8, iconY);
        c.lineTo(iconX + 1.2, iconY + 2.8);
        c.stroke();
      } else {
        c.fillStyle = pal.accent;
        c.beginPath();
        c.arc(iconX, iconY, 2.6, 0, Math.PI * 2);
        c.fill();
      }

      // Crisp service + port text (e.g., WEB :3000, ADK :8000)
      const labelFontPx = Math.max(8, Math.min(10, Math.round(9.2 * s)));
      c.font = `700 ${labelFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillStyle = isSketch ? pal.sketchText : pal.text;
      const bladeText = `${srv.shortKind || 'SRV'} :${srv.port}`;
      c.fillText(truncateText(bladeText, innerW < 82 ? 9 : 12), innerX + 25, ledY + 0.5);

      // Animated 3-bar mini traffic equalizer on right side (when width allows)
      if (innerW >= 92) {
        const eqBaseX = innerX + innerW - 11;
        const eqBottomY = by + bladeH - 4;
        const maxBarH = Math.max(5, bladeH - 8);
        c.fillStyle = isSketch ? pal.sketchText : pal.accent;
        for (let b = 0; b < 3; b += 1) {
          const level = 0.28 + 0.72 * Math.abs(Math.sin(time * (3.1 + b * 1.35) + i * 2.1 + b));
          const bh = Math.max(2, Math.round(maxBarH * level));
          c.fillRect(eqBaseX + b * 3, eqBottomY - bh, 1.8, bh);
        }
      }

      bladeCenters.set(srv.kind, { x: innerX, y: ledY, port: srv.port });
      hitboxes.push({ id: srv.id, x: innerX, y: by, w: innerW, h: bladeH });
    }

    // Subtle unlit louver vents in remaining unused rack bays so 1-2 active blades still look balanced
    const usedBottomY = innerY + visible.length * (bladeH + gap);
    const remainingH = y + h - 8 - overflowReserve - usedBottomY;
    if (remainingH >= 12) {
      const bayCount = Math.min(2, Math.floor(remainingH / 12));
      for (let r = 0; r < bayCount; r += 1) {
        const ly = usedBottomY + 4 + r * 12;
        c.fillStyle = isSketch ? 'rgba(100, 116, 139, 0.16)' : 'rgba(148, 163, 184, 0.09)';
        roundRectPath(c, innerX + 3, ly, innerW - 6, 4.5, 2);
        c.fill();
        c.fillStyle = isSketch ? 'rgba(100, 116, 139, 0.35)' : 'rgba(100, 116, 139, 0.28)';
        c.beginPath();
        c.arc(innerX + 8, ly + 2.25, 1.2, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 6. Animated festive fiber patch-cable spark when Web + ADK/API run together!
    const webPos = bladeCenters.get('web');
    const backendPos = bladeCenters.get('adk') || bladeCenters.get('api');
    if (webPos && backendPos && Math.abs(webPos.y - backendPos.y) >= 8) {
      const y1 = webPos.y;
      const y2 = backendPos.y;
      const cableX = x + 1.5;
      const ctrlX = x - 8;

      c.strokeStyle = isSketch ? '#d97706' : 'rgba(251, 191, 36, 0.72)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(cableX, y1);
      c.quadraticCurveTo(ctrlX, (y1 + y2) * 0.5, cableX, y2);
      c.stroke();

      // Travelling data packet spark along quadratic curve
      const phase = (time * 0.85) % 2;
      const u = phase <= 1 ? phase : 2 - phase;
      const inv = 1 - u;
      const px = inv * inv * cableX + 2 * inv * u * ctrlX + u * u * cableX;
      const py = inv * inv * y1 + 2 * inv * u * ((y1 + y2) * 0.5) + u * u * y2;

      if (!isSketch) {
        const sparkGlow = c.createRadialGradient(px, py, 0.5, px, py, 6);
        sparkGlow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        sparkGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        c.fillStyle = sparkGlow;
        c.beginPath();
        c.arc(px, py, 6, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#fef08a';
      c.beginPath();
      c.arc(px, py, 2.2, 0, Math.PI * 2);
      c.fill();
    }

    if (hasOverflow) {
      const moreCount = list.length - maxVisible;
      c.font = `700 ${Math.max(8, Math.round(8.5 * s))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = isSketch ? '#475569' : '#94a3b8';
      c.fillText(`+${moreCount} more`, x + w * 0.5, y + h - 7);
      hitboxes.push({ id: list[maxVisible].id, x: innerX, y: y + h - 14, w: innerW, h: 13 });
    }

    c.restore();
    return hitboxes;
  }

  function drawWinterWindow(c, x, y, w, h, time, variant = 'calgary-tower') {
    c.save();
    roundRectPath(c, x, y, w, h, 8);
    c.clip();

    // Midnight starry Alberta winter sky
    const sky = c.createLinearGradient(x, y, x, y + h);
    sky.addColorStop(0, '#071127');
    sky.addColorStop(0.55, '#0f2547');
    sky.addColorStop(1, '#1e3a5f');
    c.fillStyle = sky;
    c.fillRect(x, y, w, h);

    // Subtle glowing Calgary Chinook Arch cloud band across the upper sky
    const chinookGrad = c.createLinearGradient(x, y + h * 0.16, x, y + h * 0.44);
    chinookGrad.addColorStop(0, 'rgba(186, 230, 253, 0.24)');
    chinookGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.14)');
    chinookGrad.addColorStop(1, 'rgba(15, 37, 71, 0)');
    c.fillStyle = chinookGrad;
    c.beginPath();
    c.moveTo(x - 6, y + h * 0.36);
    c.quadraticCurveTo(x + w * 0.5, y + h * 0.12, x + w + 6, y + h * 0.34);
    c.lineTo(x + w + 6, y + h * 0.44);
    c.quadraticCurveTo(x + w * 0.5, y + h * 0.26, x - 6, y + h * 0.46);
    c.closePath();
    c.fill();

    // Twinkling stars
    for (const s of stars) {
      const tw = 0.45 + 0.55 * Math.sin(time * 2.1 + s.phase);
      c.fillStyle = `rgba(248, 250, 252, ${tw})`;
      c.beginPath();
      c.arc(x + s.u * w, y + s.v * h * 0.65, s.r, 0, Math.PI * 2);
      c.fill();
    }

    // Warm crescent moon (left side on tower pane so it balances the Calgary Tower)
    const mx = variant === 'rockies-bow' ? x + w * 0.78 : x + w * 0.22;
    const my = y + h * 0.22;
    const mr = Math.min(w, h) * 0.095;
    c.fillStyle = '#fef3c7';
    c.beginPath();
    c.arc(mx, my, mr, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0c1d39';
    c.beginPath();
    c.arc(mx + mr * 0.38, my - mr * 0.16, mr * 0.9, 0, Math.PI * 2);
    c.fill();

    // Distant snow-capped Canadian Rocky Mountains silhouette
    const drawRockies = (baseFrac, peakScale) => {
      const baseY = y + h * baseFrac;
      const peaks = [
        [0.0, 0.04],
        [0.14, 0.22],
        [0.26, 0.13],
        [0.4, 0.29],
        [0.54, 0.16],
        [0.68, 0.26],
        [0.82, 0.14],
        [0.93, 0.21],
        [1.0, 0.08],
      ];
      c.fillStyle = '#1e3a5f';
      c.beginPath();
      c.moveTo(x, y + h);
      for (const [pu, ph] of peaks) {
        c.lineTo(x + w * pu, baseY - h * ph * peakScale);
      }
      c.lineTo(x + w, y + h);
      c.closePath();
      c.fill();

      // Crisp moonlit snow caps on main Rocky peaks
      c.fillStyle = 'rgba(226, 232, 240, 0.55)';
      for (const idx of [1, 3, 5, 7]) {
        const [pu, ph] = peaks[idx];
        const px = x + w * pu;
        const py = baseY - h * ph * peakScale;
        const capH = h * ph * peakScale * 0.38;
        const capW = w * 0.055;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(px - capW, py + capH);
        c.lineTo(px - capW * 0.2, py + capH * 0.78);
        c.lineTo(px + capW * 0.25, py + capH * 0.96);
        c.lineTo(px + capW, py + capH);
        c.closePath();
        c.fill();
      }
    };

    if (variant === 'rockies-bow') {
      // Right window: Rocky Mountains + icy Bow River + red Calgary Peace Bridge
      drawRockies(0.82, 1.05);

      // Winter foothills & Bow River bank
      c.fillStyle = '#142c47';
      c.fillRect(x, y + h * 0.8, w, h * 0.2);

      // Shimmering frozen Bow River band
      const riverY = y + h * 0.84;
      const riverGrad = c.createLinearGradient(x, riverY, x, y + h);
      riverGrad.addColorStop(0, '#38bdf8');
      riverGrad.addColorStop(0.35, '#1d4ed8');
      riverGrad.addColorStop(1, '#0f294a');
      c.fillStyle = riverGrad;
      c.fillRect(x, riverY, w, h * 0.16);

      // Iconic red-helical Calgary Peace Bridge spanning the Bow River
      const brY = riverY + 2;
      const brX1 = x + w * 0.1;
      const brX2 = x + w * 0.9;
      const brW = brX2 - brX1;
      const brH = Math.max(7, h * 0.11);
      c.fillStyle = 'rgba(220, 38, 38, 0.9)';
      roundRectPath(c, brX1, brY - brH, brW, brH, brH * 0.45);
      c.fill();
      // White diagonal helical struts along the Peace Bridge
      c.strokeStyle = 'rgba(248, 250, 252, 0.8)';
      c.lineWidth = 1.1;
      const struts = 7;
      for (let i = 0; i < struts; i += 1) {
        const sx1 = brX1 + 4 + (i / struts) * (brW - 8);
        const sx2 = brX1 + 4 + ((i + 1) / struts) * (brW - 8);
        c.beginPath();
        c.moveTo(sx1, brY - 1);
        c.lineTo(sx2, brY - brH + 1);
        c.moveTo(sx2, brY - 1);
        c.lineTo(sx1, brY - brH + 1);
        c.stroke();
      }
      // Warm bridge reflection on icy Bow River
      c.fillStyle = 'rgba(248, 113, 113, 0.25)';
      c.fillRect(brX1 + 4, riverY + 4, brW - 8, 3);
    } else {
      // Left window (and single narrow window): Rockies + Downtown Calgary Skyline + Calgary Tower!
      drawRockies(0.84, 0.72);

      // Downtown Calgary skyline silhouettes (including curved Bow Tower)
      const baseY = y + h;
      const buildings = [
        { u: 0.05, bw: 0.11, bh: 0.28 },
        { u: 0.17, bw: 0.13, bh: 0.38, curved: true }, // The Bow silhouette
        { u: 0.32, bw: 0.1, bh: 0.24 },
        { u: 0.74, bw: 0.11, bh: 0.31 },
        { u: 0.86, bw: 0.1, bh: 0.23 },
      ];
      for (const b of buildings) {
        const bx = x + w * b.u;
        const bw = w * b.bw;
        const bh = h * b.bh;
        c.fillStyle = '#0f223b';
        if (b.curved) {
          c.beginPath();
          c.moveTo(bx, baseY);
          c.lineTo(bx, baseY - bh + 4);
          c.quadraticCurveTo(bx + bw * 0.5, baseY - bh - 5, bx + bw, baseY - bh + 4);
          c.lineTo(bx + bw, baseY);
          c.closePath();
          c.fill();
        } else {
          c.fillRect(bx, baseY - bh, bw, bh);
        }
        // Tiny warm lit office windows
        c.fillStyle = 'rgba(253, 224, 71, 0.55)';
        for (let wy = baseY - bh + 6; wy < baseY - 6; wy += 6) {
          for (let wx = bx + 3; wx < bx + bw - 3; wx += 4.5) {
            if (((Math.round(wx) + Math.round(wy)) % 3) !== 0) {
              c.fillRect(wx, wy, 2, 2.5);
            }
          }
        }
      }

      // Iconic Calgary Tower centerpiece (x ~ 58% across pane)
      const tx = x + w * 0.58;
      const shaftBottom = baseY;
      const podY = y + h * 0.44;
      const shaftW = Math.max(4, w * 0.048);

      // Tapered concrete shaft
      c.fillStyle = '#cbd5e1';
      c.beginPath();
      c.moveTo(tx - shaftW * 0.82, shaftBottom);
      c.lineTo(tx - shaftW * 0.52, podY + 4);
      c.lineTo(tx + shaftW * 0.52, podY + 4);
      c.lineTo(tx + shaftW * 0.82, shaftBottom);
      c.closePath();
      c.fill();

      // Subtle shadow side on shaft
      c.fillStyle = 'rgba(15, 23, 42, 0.3)';
      c.beginPath();
      c.moveTo(tx, shaftBottom);
      c.lineTo(tx, podY + 4);
      c.lineTo(tx + shaftW * 0.52, podY + 4);
      c.lineTo(tx + shaftW * 0.82, shaftBottom);
      c.closePath();
      c.fill();

      // Observation deck pod + festive Calgary Tower LED crown!
      const podW = Math.max(15, w * 0.175);
      const podH = Math.max(7, h * 0.095);
      // Lower flared saucer
      c.fillStyle = '#e2e8f0';
      c.beginPath();
      c.moveTo(tx - podW * 0.34, podY + podH * 0.85);
      c.lineTo(tx - podW * 0.52, podY + podH * 0.18);
      c.lineTo(tx + podW * 0.52, podY + podH * 0.18);
      c.lineTo(tx + podW * 0.34, podY + podH * 0.85);
      c.closePath();
      c.fill();

      // Glowing holiday LED band around the Calgary Tower crown (red/green/gold shimmer)
      const ledColors = ['#ef4444', '#22c55e', '#fbbf24'];
      const ledIdx = Math.floor(time * 1.4) % ledColors.length;
      c.fillStyle = ledColors[ledIdx];
      roundRectPath(c, tx - podW * 0.54, podY - podH * 0.25, podW * 1.08, podH * 0.52, 2);
      c.fill();

      // Warm lit Sky 360 window strip
      c.fillStyle = '#fef08a';
      c.fillRect(tx - podW * 0.44, podY - podH * 0.12, podW * 0.88, Math.max(1.8, podH * 0.24));

      // Red upper cap & needle spire
      c.fillStyle = '#dc2626';
      roundRectPath(c, tx - podW * 0.36, podY - podH * 0.62, podW * 0.72, podH * 0.42, 2);
      c.fill();

      const spireTop = podY - podH * 1.85;
      c.strokeStyle = '#f1f5f9';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(tx, podY - podH * 0.6);
      c.lineTo(tx, spireTop);
      c.stroke();

      // Live flickering Calgary Tower Flame Cauldron at the top!
      const cauldronPulse = 0.8 + 0.2 * Math.sin(time * 9.5);
      const cauldronGlow = c.createRadialGradient(tx, spireTop - 3, 1, tx, spireTop - 3, Math.max(10, w * 0.11));
      cauldronGlow.addColorStop(0, `rgba(254, 240, 138, ${0.8 * cauldronPulse})`);
      cauldronGlow.addColorStop(0.45, `rgba(249, 115, 22, ${0.42 * cauldronPulse})`);
      cauldronGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      c.fillStyle = cauldronGlow;
      c.beginPath();
      c.arc(tx, spireTop - 3, Math.max(10, w * 0.11), 0, Math.PI * 2);
      c.fill();

      const sway = Math.sin(time * 8.2) * 1.3;
      c.fillStyle = '#f97316';
      c.beginPath();
      c.moveTo(tx - 2.6, spireTop + 0.5);
      c.quadraticCurveTo(tx + sway, spireTop - 8.5 * cauldronPulse, tx + 2.6, spireTop + 0.5);
      c.closePath();
      c.fill();

      c.fillStyle = '#fef08a';
      c.beginPath();
      c.moveTo(tx - 1.3, spireTop + 0.5);
      c.quadraticCurveTo(tx + sway * 0.5, spireTop - 5 * cauldronPulse, tx + 1.3, spireTop + 0.5);
      c.closePath();
      c.fill();
    }

    // Drifting outside snow inside window pane
    c.fillStyle = 'rgba(241, 245, 249, 0.85)';
    for (const f of windowSnow) {
      const fx = x + ((f.u + Math.sin(time * 0.9 + f.phase) * 0.03 + 1) % 1) * w;
      const fy = y + f.v * h;
      c.beginPath();
      c.arc(fx, fy, f.r, 0, Math.PI * 2);
      c.fill();
    }

    // Frosty glass corner tint
    const frost = c.createRadialGradient(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.25, x + w * 0.5, y + h * 0.5, Math.max(w, h) * 0.7);
    frost.addColorStop(0, 'rgba(186, 230, 253, 0)');
    frost.addColorStop(1, 'rgba(224, 242, 254, 0.22)');
    c.fillStyle = frost;
    c.fillRect(x, y, w, h);

    c.restore();

    // Wooden window mullions & sill (shifted crossbars slightly so Calgary Tower stays crystal clear)
    c.strokeStyle = '#5c3822';
    c.lineWidth = 4;
    roundRectPath(c, x, y, w, h, 8);
    c.stroke();

    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x + w * 0.5, y);
    c.lineTo(x + w * 0.5, y + h);
    c.moveTo(x, y + h * 0.56);
    c.lineTo(x + w, y + h * 0.56);
    c.stroke();

    // Snowy sill highlight
    c.fillStyle = '#e2e8f0';
    roundRectPath(c, x - 3, y + h - 3, w + 6, 5, 2);
    c.fill();
    c.fillStyle = '#472816';
    c.fillRect(x - 5, y + h + 1, w + 10, 5);
  }

  function drawFestiveGarlandAndLights(c, x1, x2, y, time, bulbCount) {
    const span = x2 - x1;
    const swags = Math.max(2, Math.round(span / 180));
    const swagW = span / swags;

    // Evergreen draped bunting garland
    c.save();
    for (let s = 0; s < swags; s += 1) {
      const sx = x1 + s * swagW;
      const ex = sx + swagW;
      const mx = (sx + ex) * 0.5;
      const sag = 20;

      // Pine swag
      c.strokeStyle = '#14532d';
      c.lineWidth = 7;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(sx, y);
      c.quadraticCurveTo(mx, y + sag, ex, y);
      c.stroke();

      c.strokeStyle = '#16a34a';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(sx, y - 1);
      c.quadraticCurveTo(mx, y + sag - 1, ex, y - 1);
      c.stroke();

      // Red festive bow at swag anchor
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.arc(sx, y + 1, 4.2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fbbf24';
      c.beginPath();
      c.arc(sx, y + 1, 1.6, 0, Math.PI * 2);
      c.fill();
    }

    // Twinkling multicolored fairy lights strung along the swag
    const bulbColors = ['#fbbf24', '#ef4444', '#22c55e', '#38bdf8', '#f472b6'];
    for (let i = 1; i < bulbCount; i += 1) {
      const u = i / bulbCount;
      const localU = (u * swags) % 1;
      const bx = x1 + u * span;
      const by = y + 4 * localU * (1 - localU) * 19 + 3;
      const color = bulbColors[i % bulbColors.length];
      const glow = 0.55 + 0.45 * Math.sin(time * 3.1 + i * 0.85);

      c.fillStyle = color;
      c.globalAlpha = 0.28 * glow;
      c.beginPath();
      c.arc(bx, by, 8.5, 0, Math.PI * 2);
      c.fill();

      c.globalAlpha = 0.95;
      c.beginPath();
      c.arc(bx, by, 2.7, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawChristmasTree(c, cx, baseY, sc, time) {
    c.save();
    c.translate(cx, baseY);
    c.scale(sc, sc);

    // Soft tree shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.34)';
    c.beginPath();
    c.ellipse(0, 6, 36, 10, 0, 0, Math.PI * 2);
    c.fill();

    // Trunk
    c.fillStyle = '#5c3317';
    c.fillRect(-7, -14, 14, 20);

    // 4 layered pine boughs
    const tiers = [
      { y: -12, w: 46, h: 36, col: '#114228' },
      { y: -38, w: 38, h: 34, col: '#14532d' },
      { y: -62, w: 30, h: 32, col: '#166534' },
      { y: -84, w: 20, h: 28, col: '#15803d' },
    ];
    for (const tier of tiers) {
      c.fillStyle = tier.col;
      c.beginPath();
      c.moveTo(0, tier.y - tier.h);
      c.lineTo(-tier.w, tier.y);
      c.quadraticCurveTo(0, tier.y + 7, tier.w, tier.y);
      c.closePath();
      c.fill();

      // Subtle snowy pine edge
      c.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      c.lineWidth = 1.5;
      c.stroke();
    }

    // Golden tinsel swoops
    c.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    c.lineWidth = 1.6;
    for (const gy of [-24, -48, -70]) {
      const gw = Math.abs(gy + 118) * 0.34;
      c.beginPath();
      c.moveTo(-gw, gy);
      c.quadraticCurveTo(0, gy + 9, gw, gy - 4);
      c.stroke();
    }

    // Twinkling ornaments
    const ornaments = [
      { x: -16, y: -22, col: '#ef4444' },
      { x: 14, y: -20, col: '#fbbf24' },
      { x: -4, y: -32, col: '#38bdf8' },
      { x: -14, y: -46, col: '#f472b6' },
      { x: 12, y: -48, col: '#ef4444' },
      { x: -7, y: -68, col: '#fbbf24' },
      { x: 8, y: -72, col: '#38bdf8' },
      { x: 0, y: -90, col: '#ef4444' },
    ];
    ornaments.forEach((o, idx) => {
      const tw = 0.6 + 0.4 * Math.sin(time * 3.4 + idx * 1.3);
      c.fillStyle = o.col;
      c.globalAlpha = 0.28 * tw;
      c.beginPath();
      c.arc(o.x, o.y, 7, 0, Math.PI * 2);
      c.fill();

      c.globalAlpha = 1;
      c.beginPath();
      c.arc(o.x, o.y, 3.1, 0, Math.PI * 2);
      c.fill();
    });

    // Glowing golden star topper
    const starGlow = 0.78 + 0.22 * Math.sin(time * 4.0);
    const sg = c.createRadialGradient(0, -114, 1, 0, -114, 22);
    sg.addColorStop(0, `rgba(254, 240, 138, ${0.85 * starGlow})`);
    sg.addColorStop(1, 'rgba(251, 191, 36, 0)');
    c.fillStyle = sg;
    c.beginPath();
    c.arc(0, -114, 22, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#fde047';
    drawStar(c, 0, -114, 10, 4.5, 5);
    c.fill();

    // Wrapped Christmas gifts beneath tree
    const gifts = [
      { x: -28, y: -4, w: 18, h: 14, box: '#dc2626', rib: '#fbbf24' },
      { x: -6, y: -1, w: 16, h: 13, box: '#2563eb', rib: '#f8fafc' },
      { x: 13, y: -5, w: 19, h: 15, box: '#16a34a', rib: '#ef4444' },
    ];
    for (const g of gifts) {
      c.fillStyle = g.box;
      roundRectPath(c, g.x, g.y, g.w, g.h, 2);
      c.fill();
      c.fillStyle = g.rib;
      c.fillRect(g.x + g.w * 0.5 - 1.5, g.y, 3, g.h);
      c.fillRect(g.x, g.y + g.h * 0.45 - 1.2, g.w, 2.4);
    }

    c.restore();
  }

  function drawOverheadSpotlight(c, topX, topY, deskX, deskY, spreadW, isActive, time, isGrilling = false, isDone = false) {
    c.save();
    const pulse = isGrilling
      ? 0.86 + 0.14 * Math.sin(time * 4.2)
      : isActive
        ? 0.92 + 0.08 * Math.sin(time * 2.6)
        : 1;
    const isCalmDone = isDone && !isActive && !isGrilling;
    const alphaTop = isGrilling ? 0.3 * pulse : isActive ? 0.22 * pulse : isCalmDone ? 0.12 : 0.055;
    const alphaBottom = isGrilling ? 0.06 : isActive ? 0.03 : isCalmDone ? 0.02 : 0.0;

    const grad = c.createLinearGradient(topX, topY, deskX, deskY + 22);
    if (isGrilling) {
      grad.addColorStop(0, `rgba(251, 146, 60, ${alphaTop})`);
      grad.addColorStop(0.55, `rgba(253, 224, 71, ${alphaTop * 0.55})`);
      grad.addColorStop(1, `rgba(249, 115, 22, ${alphaBottom})`);
    } else if (isCalmDone) {
      grad.addColorStop(0, `rgba(74, 222, 128, ${alphaTop})`);
      grad.addColorStop(1, `rgba(34, 197, 94, ${alphaBottom})`);
    } else {
      grad.addColorStop(0, `rgba(254, 240, 138, ${alphaTop})`);
      grad.addColorStop(1, `rgba(251, 191, 36, ${alphaBottom})`);
    }

    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(topX - 8, topY);
    c.lineTo(topX + 8, topY);
    c.lineTo(deskX + spreadW, deskY + 24);
    c.lineTo(deskX - spreadW, deskY + 24);
    c.closePath();
    c.fill();

    // Spotlight fixture lamp
    c.fillStyle = '#1e293b';
    c.fillRect(topX - 7, topY - 2, 14, 7);
    c.fillStyle = isGrilling ? '#fb923c' : isActive ? '#fef08a' : isCalmDone ? '#4ade80' : '#64748b';
    c.beginPath();
    c.arc(topX, topY + 5, 3.2, 0, Math.PI * 2);
    c.fill();

    // Floor halo under active or completed workstation
    if (isActive || isCalmDone) {
      const floorHalo = c.createRadialGradient(deskX, deskY + 12, 8, deskX, deskY + 12, spreadW * (isGrilling ? 1.14 : 1.05));
      if (isGrilling) {
        floorHalo.addColorStop(0, `rgba(251, 146, 60, ${0.34 * pulse})`);
        floorHalo.addColorStop(0.55, `rgba(251, 191, 36, ${0.18 * pulse})`);
        floorHalo.addColorStop(1, 'rgba(249, 115, 22, 0)');
      } else if (isActive) {
        floorHalo.addColorStop(0, `rgba(251, 191, 36, ${0.24 * pulse})`);
        floorHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
      } else {
        floorHalo.addColorStop(0, 'rgba(34, 197, 94, 0.2)');
        floorHalo.addColorStop(1, 'rgba(34, 197, 94, 0)');
      }
      c.fillStyle = floorHalo;
      c.beginPath();
      c.ellipse(deskX, deskY + 12, spreadW * (isGrilling ? 1.14 : 1.05), spreadW * 0.44, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawChestnutMiniGrill(c, w, scale, time) {
    c.save();
    const gx = w * 0.14;
    const gy = -4 * scale;
    const rw = 24 * scale;
    const rh = 11 * scale;

    // Warm ember glow halo across the Ideate tabletop
    const glowPulse = 0.85 + 0.15 * Math.sin(time * 5.2);
    const deskGlow = c.createRadialGradient(gx, gy - 4 * scale, 2 * scale, gx, gy - 4 * scale, 26 * scale);
    deskGlow.addColorStop(0, `rgba(251, 146, 60, ${0.52 * glowPulse})`);
    deskGlow.addColorStop(0.55, `rgba(245, 158, 11, ${0.22 * glowPulse})`);
    deskGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    c.fillStyle = deskGlow;
    c.beginPath();
    c.arc(gx, gy - 4 * scale, 26 * scale, 0, Math.PI * 2);
    c.fill();

    // Short cast-iron brazier legs
    c.strokeStyle = '#1e293b';
    c.lineWidth = 2.2 * scale;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(gx - rw * 0.36, gy + 1 * scale);
    c.lineTo(gx - rw * 0.44, gy + 5 * scale);
    c.moveTo(gx + rw * 0.36, gy + 1 * scale);
    c.lineTo(gx + rw * 0.44, gy + 5 * scale);
    c.stroke();

    // Cast-iron mini-grill bowl
    c.fillStyle = '#1f2937';
    c.beginPath();
    c.moveTo(gx - rw * 0.5, gy - rh * 0.4);
    c.lineTo(gx + rw * 0.5, gy - rh * 0.4);
    c.quadraticCurveTo(gx + rw * 0.42, gy + rh * 0.42, gx, gy + rh * 0.46);
    c.quadraticCurveTo(gx - rw * 0.42, gy + rh * 0.42, gx - rw * 0.5, gy - rh * 0.4);
    c.closePath();
    c.fill();
    c.strokeStyle = '#475569';
    c.lineWidth = 1;
    c.stroke();

    // Glowing coal bed inside the rim
    const coalGrad = c.createRadialGradient(gx, gy - rh * 0.36, 1 * scale, gx, gy - rh * 0.36, rw * 0.48);
    coalGrad.addColorStop(0, '#fef08a');
    coalGrad.addColorStop(0.45, '#f97316');
    coalGrad.addColorStop(1, '#991b1b');
    c.fillStyle = coalGrad;
    c.beginPath();
    c.ellipse(gx, gy - rh * 0.38, rw * 0.44, 3.2 * scale, 0, 0, Math.PI * 2);
    c.fill();

    // Iron grill grate bars
    c.strokeStyle = 'rgba(15, 23, 42, 0.88)';
    c.lineWidth = 1.1 * scale;
    for (let i = -3; i <= 3; i += 1) {
      const barX = gx + i * (rw * 0.12);
      c.beginPath();
      c.moveTo(barX, gy - rh * 0.62);
      c.lineTo(barX, gy - rh * 0.14);
      c.stroke();
    }

    // Flickering tiny flames licking up around the chestnuts
    for (let f = 0; f < 3; f += 1) {
      const fx = gx + (f - 1) * 5.2 * scale;
      const fh = (4.5 + 2.4 * Math.sin(time * 9.5 + f * 2.1)) * scale;
      const fw = 2.6 * scale;
      c.fillStyle = f === 1 ? 'rgba(254, 240, 138, 0.85)' : 'rgba(251, 146, 60, 0.78)';
      c.beginPath();
      c.moveTo(fx - fw, gy - rh * 0.42);
      c.quadraticCurveTo(fx, gy - rh * 0.42 - fh, fx + fw, gy - rh * 0.42);
      c.closePath();
      c.fill();
    }

    // 4 cute glossy chestnuts roasting on the grate
    const chestnuts = [
      { dx: -6.2, dy: -4.8 },
      { dx: -1.8, dy: -5.4 },
      { dx: 2.6, dy: -5.0 },
      { dx: 6.4, dy: -4.5 },
    ];
    for (let i = 0; i < chestnuts.length; i += 1) {
      const ch = chestnuts[i];
      const sizzle = Math.sin(time * 12 + i * 1.7) * 0.35 * scale;
      const cx = gx + ch.dx * scale;
      const cy = gy + ch.dy * scale + sizzle;
      c.fillStyle = '#78350f';
      c.beginPath();
      c.ellipse(cx, cy, 2.7 * scale, 2.1 * scale, 0, 0, Math.PI * 2);
      c.fill();
      // Golden scored cross mark + glossy highlight
      c.strokeStyle = '#fde68a';
      c.lineWidth = 0.8 * scale;
      c.beginPath();
      c.moveTo(cx - 1 * scale, cy - 0.5 * scale);
      c.lineTo(cx + 1 * scale, cy + 0.5 * scale);
      c.stroke();
    }

    // Rising orange/gold ember sparks
    for (let e = 0; e < 5; e += 1) {
      const phase = (time * 0.95 + e * 0.21) % 1;
      const ex = gx + Math.sin(time * 3.2 + e * 2.4) * 7 * scale + (e - 2) * 2.4 * scale;
      const ey = gy - 7 * scale - phase * 24 * scale;
      const alpha = Math.sin(phase * Math.PI) * 0.9;
      c.fillStyle = e % 2 === 0 ? `rgba(254, 240, 138, ${alpha})` : `rgba(251, 146, 60, ${alpha})`;
      c.beginPath();
      c.arc(ex, ey, (1.4 - phase * 0.6) * scale, 0, Math.PI * 2);
      c.fill();
    }

    // Floating translucent steam wisps + golden '?' puffs drifting upward
    const qFontSize = Math.max(8, Math.round(9.5 * scale));
    c.font = `800 ${qFontSize}px system-ui, -apple-system, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let q = 0; q < 3; q += 1) {
      const phase = (time * 0.42 + q * 0.33) % 1;
      const qx = gx + (q - 1) * 7.5 * scale + Math.sin(time * 2.1 + q * 2.2) * 3.5 * scale;
      const qy = gy - 11 * scale - phase * 28 * scale;
      const alpha = Math.sin(phase * Math.PI);

      // Soft steam puff halo behind '?'
      c.fillStyle = `rgba(254, 243, 199, ${alpha * 0.24})`;
      c.beginPath();
      c.arc(qx, qy, (4.2 + phase * 2.2) * scale, 0, Math.PI * 2);
      c.fill();

      // Golden '?' glyph
      c.fillStyle = `rgba(253, 224, 71, ${alpha * 0.95})`;
      c.fillText('?', qx, qy);
    }

    c.restore();
  }

  function drawWorkstation(c, stageId, label, cx, cy, deskW, scale, isActive, time, isGrilling = false, stageVisual = {}, useDeckMode = false) {
    c.save();
    c.translate(cx, cy);

    const w = deskW;
    const h = 24 * scale;
    const isDone = Boolean(stageVisual.isDone);
    const isInProgress = Boolean(stageVisual.isInProgress) && !isDone && !isActive;

    // Desk shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.34)';
    c.beginPath();
    c.ellipse(0, h * 0.72, w * 0.56, 10 * scale, 0, 0, Math.PI * 2);
    c.fill();

    // Wooden desk legs
    c.fillStyle = '#3b2112';
    c.fillRect(-w * 0.44, 4, 5 * scale, h * 0.7);
    c.fillRect(w * 0.44 - 5 * scale, 4, 5 * scale, h * 0.7);

    // Desk tabletop
    const topGrad = c.createLinearGradient(0, -h * 0.45, 0, h * 0.35);
    topGrad.addColorStop(0, isActive ? '#9a5b32' : isDone ? '#87512c' : '#7c4827');
    topGrad.addColorStop(1, '#542f18');
    c.fillStyle = topGrad;
    roundRectPath(c, -w * 0.5, -h * 0.36, w, h * 0.74, 5);
    c.fill();
    c.strokeStyle = isActive
      ? 'rgba(251, 191, 36, 0.78)'
      : isDone
        ? 'rgba(74, 222, 128, 0.78)'
        : isInProgress
          ? 'rgba(56, 189, 248, 0.55)'
          : 'rgba(255, 255, 255, 0.14)';
    c.lineWidth = isActive || isDone ? 1.8 : 1;
    c.stroke();

    // Stage-specific charming props on each workstation (low-profile so seated/standing workers behind desk stay clearly visible)
    if (stageId === 'ideate') {
      // Compact wooden corkboard easel with colorful sticky notes + warm banker's lamp
      const bw = w * 0.44;
      const bh = 21 * scale;
      c.fillStyle = '#472816';
      roundRectPath(c, -w * 0.44, -bh - 2, bw, bh, 3);
      c.fill();
      c.fillStyle = '#b07b4f';
      c.fillRect(-w * 0.44 + 2.5, -bh + 0.5, bw - 5, bh - 5);

      const notes = [
        { x: -w * 0.4, y: -bh + 3, col: '#fef08a' },
        { x: -w * 0.24, y: -bh + 3.5, col: '#fda4af' },
        { x: -w * 0.1, y: -bh + 3, col: '#93c5fd' },
        { x: -w * 0.34, y: -bh + 11, col: '#86efac' },
        { x: -w * 0.17, y: -bh + 11, col: '#fed7aa' },
      ];
      for (const n of notes) {
        c.fillStyle = n.col;
        c.fillRect(n.x, n.y, 7.5 * scale, 6 * scale);
      }

      if (isGrilling) {
        // Chestnut-roasting mini-grill replaces banker's lamp during /grill-me Q&A!
        drawChestnutMiniGrill(c, w, scale, time);
      } else {
        // Banker's lamp on right corner
        c.fillStyle = '#b45309';
        c.fillRect(w * 0.28, -12 * scale, 3 * scale, 10 * scale);
        c.fillStyle = '#15803d';
        roundRectPath(c, w * 0.2, -17 * scale, 15 * scale, 6 * scale, 3);
        c.fill();
        if (isActive) {
          const lg = c.createRadialGradient(w * 0.28, -10 * scale, 1, w * 0.28, -10 * scale, 16 * scale);
          lg.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
          lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
          c.fillStyle = lg;
          c.beginPath();
          c.arc(w * 0.28, -10 * scale, 16 * scale, 0, Math.PI * 2);
          c.fill();
        }
      }
    } else if (stageId === 'plan') {
      // Angled cyan blueprint drafting sheet + rolled schematic + brass ruler
      c.fillStyle = '#0369a1';
      roundRectPath(c, -w * 0.36, -12 * scale, w * 0.58, 13 * scale, 2);
      c.fill();
      c.strokeStyle = 'rgba(186, 230, 253, 0.72)';
      c.lineWidth = 1;
      c.strokeRect(-w * 0.32, -10 * scale, w * 0.48, 8 * scale);
      c.beginPath();
      c.moveTo(-w * 0.18, -10 * scale);
      c.lineTo(-w * 0.18, -2 * scale);
      c.moveTo(-w * 0.32, -6 * scale);
      c.lineTo(w * 0.16, -6 * scale);
      c.stroke();

      // Rolled cyan blueprint cylinder
      c.fillStyle = '#38bdf8';
      roundRectPath(c, w * 0.2, -11 * scale, 17 * scale, 6 * scale, 3);
      c.fill();
      c.fillStyle = '#e0f2fe';
      c.beginPath();
      c.arc(w * 0.2 + 17 * scale, -8 * scale, 2.8 * scale, 0, Math.PI * 2);
      c.fill();

      // Brass ruler
      c.fillStyle = '#fbbf24';
      c.fillRect(-w * 0.38, -2 * scale, w * 0.44, 2.5 * scale);
    } else if (stageId === 'build') {
      // Dual glowing low-profile monitors with animated code-line bars + mug
      const mw = w * 0.32;
      const mh = 16 * scale;
      for (const side of [-1, 1]) {
        const mx = side === -1 ? -mw - 3 : 3;
        c.fillStyle = '#0f172a';
        roundRectPath(c, mx, -mh - 4, mw, mh, 3);
        c.fill();
        c.strokeStyle = isActive ? '#38bdf8' : '#475569';
        c.lineWidth = 1.4;
        c.stroke();

        // Monitor stand
        c.fillStyle = '#334155';
        c.fillRect(mx + mw * 0.42, -4, mw * 0.16, 4);

        // Animated tiny code lines
        const barColors = ['#38bdf8', '#4ade80', '#fbbf24', '#c084fc'];
        for (let line = 0; line < 3; line += 1) {
          const anim = isActive ? 0.55 + 0.45 * Math.sin(time * 4.5 + line * 1.4 + side) : 0.45;
          const bw = (mw - 8) * (0.35 + 0.55 * anim);
          c.fillStyle = barColors[(line + (side > 0 ? 2 : 0)) % barColors.length];
          c.globalAlpha = isActive ? 0.92 : 0.48;
          c.fillRect(mx + 4, -mh - 0.5 + line * 4.2 * scale, bw, 2 * scale);
        }
        c.globalAlpha = 1;
      }

      // Red festive coffee mug
      c.fillStyle = '#dc2626';
      roundRectPath(c, w * 0.34, -8 * scale, 7.5 * scale, 7.5 * scale, 2);
      c.fill();
    } else if (stageId === 'e2e') {
      // Test console with blinking status LEDs + waveform monitor
      const cw = w * 0.58;
      const ch = 17 * scale;
      c.fillStyle = '#0f172a';
      roundRectPath(c, -cw * 0.55, -ch - 4, cw, ch, 4);
      c.fill();
      c.strokeStyle = isActive ? '#4ade80' : '#475569';
      c.lineWidth = 1.5;
      c.stroke();

      // Animated oscilloscope / E2E waveform
      c.strokeStyle = isActive ? '#4ade80' : '#38bdf8';
      c.lineWidth = 1.5;
      c.beginPath();
      const leftX = -cw * 0.55 + 5;
      const waveW = cw - 10;
      for (let i = 0; i <= 14; i += 1) {
        const u = i / 14;
        const wx = leftX + u * waveW;
        const wy = -ch * 0.5 - 3 + Math.sin(u * Math.PI * 4 + time * (isActive ? 7 : 2)) * 3.6 * scale;
        if (i === 0) c.moveTo(wx, wy);
        else c.lineTo(wx, wy);
      }
      c.stroke();

      // Blinking LED bank on right side of desk
      const leds = ['#22c55e', '#22c55e', isActive ? '#22c55e' : '#f59e0b', '#38bdf8'];
      leds.forEach((col, i) => {
        const blink = 0.55 + 0.45 * Math.sin(time * 5 + i * 1.6);
        const lx = w * 0.22 + (i % 2) * 8.5 * scale;
        const ly = -11 * scale + Math.floor(i / 2) * 6.5 * scale;
        c.fillStyle = col;
        c.globalAlpha = isActive ? 0.95 : 0.5 * blink;
        c.beginPath();
        c.arc(lx, ly, 2.6 * scale, 0, Math.PI * 2);
        c.fill();
      });
      c.globalAlpha = 1;
    } else if (stageId === 'deck') {
      // Stage 5 Live Demo monitor: Alberta civic header bar, pulsing LIVE dot, status bars + red-ribbon launch gift box
      const sw = w * 0.46;
      const sh = 18 * scale;
      c.fillStyle = '#0f172a';
      roundRectPath(c, -w * 0.42, -sh - 4, sw, sh, 3);
      c.fill();
      c.strokeStyle = isActive
        ? '#38bdf8'
        : isDone
          ? '#4ade80'
          : '#64748b';
      c.lineWidth = 1.5;
      c.stroke();

      const sx = -w * 0.42 + 3;
      const sy = -sh - 1.5;
      const innerW = sw - 6;

      // Alberta civic blue top bar
      c.fillStyle = '#0070c4';
      c.fillRect(sx, sy, innerW, 3.2 * scale);

      // Pulsing LIVE beacon dot on upper-right of header
      const pulse = isActive ? 0.55 + 0.45 * Math.sin(time * 6) : 0.9;
      c.fillStyle = isDone ? '#4ade80' : '#ef4444';
      c.globalAlpha = pulse;
      c.beginPath();
      c.arc(sx + innerW - 2.6 * scale, sy + 1.6 * scale, 1.5 * scale, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;

      // Live workflow telemetry bars
      const baseY = -sh + 12.2 * scale;
      const stepColors = ['#fbbf24', '#38bdf8', '#4ade80'];
      const stepHeights = [3.6 * scale, 5.8 * scale, 8.0 * scale];
      const stepW = Math.max(3, (innerW - 8) / 3);
      for (let i = 0; i < 3; i += 1) {
        const lift = isActive ? 0.8 + 0.2 * Math.sin(time * 5 + i * 1.1) : 1;
        const bh = stepHeights[i] * lift;
        c.fillStyle = stepColors[i];
        c.globalAlpha = isActive || isDone ? 0.96 : 0.72;
        c.fillRect(sx + 1 + i * (stepW + 2.5), baseY - bh, stepW, bh);
      }
      c.globalAlpha = 1;

      // Gift-wrapped red-ribbon launch box on right
      const gx = w * 0.14;
      const gy = -14 * scale;
      const gw = 16 * scale;
      const gh = 13 * scale;
      c.fillStyle = '#f8fafc';
      roundRectPath(c, gx, gy, gw, gh, 2);
      c.fill();
      c.fillStyle = '#dc2626';
      c.fillRect(gx + gw * 0.5 - 2, gy, 4, gh);
      c.fillRect(gx, gy + gh * 0.48 - 1.5, gw, 3);
      // Ribbon bow
      c.beginPath();
      c.arc(gx + gw * 0.5 - 3, gy - 1, 2.8, 0, Math.PI * 2);
      c.arc(gx + gw * 0.5 + 3, gy - 1, 2.8, 0, Math.PI * 2);
      c.fill();
    }

    // Crisp emerald completion seal on upper-right corner of completed workstations
    if (isDone) {
      const bx = w * 0.48;
      const by = -h * 0.38;
      const br = Math.max(7.5, 9 * scale);

      if (!appState.sketchMode) {
        const glow = c.createRadialGradient(bx, by, br * 0.3, bx, by, br * 2.1);
        glow.addColorStop(0, 'rgba(34, 197, 94, 0.52)');
        glow.addColorStop(1, 'rgba(34, 197, 94, 0)');
        c.fillStyle = glow;
        c.beginPath();
        c.arc(bx, by, br * 2.1, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = '#16a34a';
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = appState.sketchMode ? '#14532d' : '#dcfce7';
      c.lineWidth = 1.6;
      c.stroke();

      // Bold crisp vector checkmark inside seal
      c.strokeStyle = '#ffffff';
      c.lineWidth = Math.max(1.8, 2.2 * scale);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(bx - br * 0.42, by + br * 0.04);
      c.lineTo(bx - br * 0.1, by + br * 0.36);
      c.lineTo(bx + br * 0.44, by - br * 0.32);
      c.stroke();
    }

    // Crisp readable desk label badge below front edge
    const fontSize = Math.max(9.5, Math.round(11 * scale));
    c.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const displayLabel = isDone ? `✓ ${label}` : label;
    const textW = c.measureText(displayLabel).width;
    const pillW = textW + 14;
    const pillH = fontSize + 7;
    const pillY = h * 0.44;

    if (isActive) {
      c.fillStyle = 'rgba(180, 83, 9, 0.94)';
      c.strokeStyle = '#fde047';
      c.lineWidth = 1.5;
    } else if (isDone) {
      c.fillStyle = 'rgba(21, 128, 61, 0.95)';
      c.strokeStyle = '#86efac';
      c.lineWidth = 1.5;
    } else if (isInProgress) {
      c.fillStyle = 'rgba(12, 74, 110, 0.9)';
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 1.3;
    } else {
      c.fillStyle = 'rgba(15, 23, 42, 0.84)';
      c.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      c.lineWidth = 1;
    }
    roundRectPath(c, -pillW * 0.5, pillY, pillW, pillH, pillH * 0.5);
    c.fill();
    c.stroke();

    c.fillStyle = isActive ? '#fffbeb' : isDone ? '#ecfdf5' : isInProgress ? '#e0f2fe' : '#e2e8f0';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(displayLabel, 0, pillY + pillH * 0.52);

    c.restore();
  }

  // ---------- Scene Rendering: "Cocoa & Code" Fireplace Coffee Shop ----------
  function drawCoffeeShop(c, layout, time) {
    const cf = layout.coffee;
    c.save();
    c.beginPath();
    c.rect(cf.x, cf.y, cf.w, cf.h);
    c.clip();

    // 1. Cozy Brick & Warm Timber Back Wall - or C2 Dot-Grid Sketch
    const floorH = cf.y + cf.h - cf.wallY;
    if (appState.sketchMode) {
      setSketchOutlines(c, false);
      drawSketchPaperAndDots(c, cf.x, cf.y, cf.w, cf.h);

      // Cozy terracotta/peach marker wall wash
      c.fillStyle = 'rgba(254, 215, 170, 0.36)';
      c.fillRect(cf.x, cf.y, cf.w, cf.wallY - cf.y);

      // Delicate graphite brick lines on back wall
      c.strokeStyle = 'rgba(100, 116, 139, 0.22)';
      c.lineWidth = 1;
      const brickH = 14;
      const brickW = 30;
      for (let row = 0, by = cf.y; by < cf.wallY; row += 1, by += brickH) {
        c.beginPath();
        c.moveTo(cf.x, by);
        c.lineTo(cf.x + cf.w, by);
        c.stroke();
        const offset = (row % 2) * (brickW * 0.5);
        for (let bx = cf.x + offset; bx < cf.x + cf.w; bx += brickW) {
          c.beginPath();
          c.moveTo(bx, by);
          c.lineTo(bx, Math.min(cf.wallY, by + brickH));
          c.stroke();
        }
      }

      // Warm amber ceiling trim
      c.fillStyle = 'rgba(180, 83, 9, 0.26)';
      c.fillRect(cf.x, cf.y, cf.w, 11);

      // Warm caramel marker hardwood floor + graphite hatching
      c.fillStyle = 'rgba(253, 186, 116, 0.26)';
      c.fillRect(cf.x, cf.wallY, cf.w, floorH);
      drawSketchHatching(c, cf.x, cf.wallY, cf.w, floorH, 9, 0.1);

      c.strokeStyle = 'rgba(51, 65, 85, 0.26)';
      c.lineWidth = 1;
      for (let fy = cf.wallY + 18; fy < cf.y + cf.h; fy += 22) {
        c.beginPath();
        c.moveTo(cf.x, fy);
        c.lineTo(cf.x + cf.w, fy);
        c.stroke();
      }
      // Crisp graphite baseboard line
      c.strokeStyle = '#334155';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cf.x, cf.wallY);
      c.lineTo(cf.x + cf.w, cf.wallY);
      c.stroke();
      setSketchOutlines(c, true);
    } else {
      const wallGrad = c.createLinearGradient(cf.x, cf.y, cf.x, cf.wallY);
      wallGrad.addColorStop(0, '#231410');
      wallGrad.addColorStop(0.6, '#331c15');
      wallGrad.addColorStop(1, '#2a1711');
      c.fillStyle = wallGrad;
      c.fillRect(cf.x, cf.y, cf.w, cf.wallY - cf.y);

      // Subtle warm brick texture pattern on back wall
      c.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      c.lineWidth = 1;
      const brickH = 14;
      const brickW = 30;
      for (let row = 0, by = cf.y; by < cf.wallY; row += 1, by += brickH) {
        c.beginPath();
        c.moveTo(cf.x, by);
        c.lineTo(cf.x + cf.w, by);
        c.stroke();
        const offset = (row % 2) * (brickW * 0.5);
        for (let bx = cf.x + offset; bx < cf.x + cf.w; bx += brickW) {
          c.beginPath();
          c.moveTo(bx, by);
          c.lineTo(bx, Math.min(cf.wallY, by + brickH));
          c.stroke();
        }
      }

      // Warm dark timber ceiling trim
      c.fillStyle = '#29150d';
      c.fillRect(cf.x, cf.y, cf.w, 12);

      // 2. Cozy Hardwood Floor
      const floorGrad = c.createLinearGradient(cf.x, cf.wallY, cf.x, cf.y + cf.h);
      floorGrad.addColorStop(0, '#3b2114');
      floorGrad.addColorStop(0.5, '#4c2c1a');
      floorGrad.addColorStop(1, '#311a0f');
      c.fillStyle = floorGrad;
      c.fillRect(cf.x, cf.wallY, cf.w, floorH);

      // Floor seams
      c.strokeStyle = 'rgba(18, 9, 4, 0.35)';
      c.lineWidth = 1;
      for (let fy = cf.wallY + 18; fy < cf.y + cf.h; fy += 22) {
        c.beginPath();
        c.moveTo(cf.x, fy);
        c.lineTo(cf.x + cf.w, fy);
        c.stroke();
      }
    }

    // 3. Glowing "COCOA & CODE" Marquee Sign
    const signX = layout.isVertical ? cf.x + cf.w * 0.78 : cf.x + cf.w * 0.77;
    const signY = layout.isVertical ? cf.y + (cf.wallY - cf.y) * 0.32 : cf.y + (cf.wallY - cf.y) * 0.24;
    drawCocoaMarqueeSign(c, signX, signY, layout.scale, time);

    // 4. Braided Oval Hearth Rug in front of fireplace
    drawHearthRug(c, layout.rug.cx, layout.rug.cy, layout.rug.rx, layout.rug.ry);

    // 5. CENTERPIECE OPEN HEARTH FIREPLACE (Stone chimney, mantel, garland, stockings, roaring flames, embers!)
    drawOpenFireplace(c, layout.fireplace, layout.rug, time, layout.scale, cf.y);

    // 6. Specialty Coffee Bar: Barista Rob, Espresso Machine, Hario V60 & Siphon Brewer
    drawEspressoCounter(c, layout.counter, layout.scale, time, layout.coffee);

    // 7. Tufted Velvet Fireside Armchairs (angled toward the open hearth)
    for (const seat of layout.seats) {
      if (seat.kind === 'armchair') {
        drawFiresideArmchair(c, seat.x, seat.y, seat.facing, seat.chairColor, layout.scale, time);
      }
    }

    // 8. Round Bistro Tables with Flickering Mini-Candles & Cocoa Mugs
    for (const b of layout.bistros) {
      drawBistroTable(c, b.x, b.y, b.r, time);
    }

    c.restore();
  }

  function drawCocoaMarqueeSign(c, cx, cy, scale, time) {
    c.save();
    const fontSize = Math.max(10, Math.round(12 * scale));
    c.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const label = 'COCOA & CODE · YYC';
    const textW = c.measureText(label).width;
    const padX = 14 * scale;
    const w = textW + padX * 2;
    const h = fontSize + 15 * scale;

    // Warm marquee aura
    const pulse = 0.85 + 0.15 * Math.sin(time * 2.1);
    const aura = c.createRadialGradient(cx, cy, 4, cx, cy, w * 0.7);
    aura.addColorStop(0, `rgba(251, 146, 60, ${0.28 * pulse})`);
    aura.addColorStop(1, 'rgba(251, 146, 60, 0)');
    c.fillStyle = aura;
    c.beginPath();
    c.ellipse(cx, cy, w * 0.72, h * 1.15, 0, 0, Math.PI * 2);
    c.fill();

    // Vintage wooden sign board (or warm marker notebook banner in sketch mode)
    if (appState.sketchMode) {
      c.fillStyle = '#fef3c7';
      roundRectPath(c, cx - w * 0.5, cy - h * 0.5, w, h, 7);
      c.fill();
      c.strokeStyle = '#1e293b';
      c.lineWidth = 1.6;
      c.stroke();

      const bulbs = 7;
      const bulbColors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8'];
      for (let i = 0; i < bulbs; i += 1) {
        const u = (i + 0.5) / bulbs;
        const bx = cx - w * 0.44 + u * w * 0.88;
        c.fillStyle = bulbColors[i % bulbColors.length];
        c.beginPath();
        c.arc(bx, cy - h * 0.5, 2.3, 0, Math.PI * 2);
        c.arc(bx, cy + h * 0.5, 2.3, 0, Math.PI * 2);
        c.fill();
      }

      c.fillStyle = '#9a3412';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, cx, cy + 0.5);
    } else {
      c.fillStyle = '#3b1d12';
      roundRectPath(c, cx - w * 0.5, cy - h * 0.5, w, h, 7);
      c.fill();
      c.strokeStyle = '#d97706';
      c.lineWidth = 2;
      c.stroke();

      // Glowing marquee mini-bulbs along top & bottom edge
      const bulbs = 7;
      for (let i = 0; i < bulbs; i += 1) {
        const u = (i + 0.5) / bulbs;
        const bx = cx - w * 0.44 + u * w * 0.88;
        const bGlow = 0.6 + 0.4 * Math.sin(time * 3.8 + i * 0.9);
        c.fillStyle = `rgba(254, 240, 138, ${bGlow})`;
        c.beginPath();
        c.arc(bx, cy - h * 0.5, 2, 0, Math.PI * 2);
        c.arc(bx, cy + h * 0.5, 2, 0, Math.PI * 2);
        c.fill();
      }

      // Crisp illuminated sign lettering
      c.fillStyle = '#fef3c7';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.shadowColor = 'rgba(251, 146, 60, 0.85)';
      c.shadowBlur = 7;
      c.fillText(label, cx, cy + 0.5);
    }

    c.restore();
  }

  function drawHearthRug(c, cx, cy, rx, ry) {
    c.save();
    // Braided oval rings
    const rings = [
      { scale: 1.0, col: '#7f1d1d' },
      { scale: 0.84, col: '#b45309' },
      { scale: 0.68, col: '#14532d' },
      { scale: 0.52, col: '#991b1b' },
      { scale: 0.34, col: '#d97706' },
    ];
    for (const r of rings) {
      c.fillStyle = r.col;
      c.beginPath();
      c.ellipse(cx, cy, rx * r.scale, ry * r.scale, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(255, 251, 235, 0.16)';
      c.lineWidth = 1;
      c.stroke();
    }
    c.restore();
  }

  function drawOpenFireplace(c, fp, rug, time, scale, coffeeTopY = 0) {
    c.save();
    const x = fp.cx - fp.w * 0.5;
    const topY = Math.max(coffeeTopY + 10, fp.baseY - fp.h);
    const mantelY = fp.baseY - fp.h * 0.62;
    const firePulse = 0.84 + 0.16 * Math.sin(time * 7.5) + 0.06 * Math.sin(time * 13.3);

    // 1. Warm pulsing radial firelight halo spilling across hearth rug and nearby chairs!
    const halo = c.createRadialGradient(fp.cx, fp.baseY - 12, 8, fp.cx, rug.cy + 6, Math.max(fp.w * 1.45, rug.rx * 1.85));
    halo.addColorStop(0, `rgba(251, 146, 60, ${0.44 * firePulse})`);
    halo.addColorStop(0.45, `rgba(245, 158, 11, ${0.22 * firePulse})`);
    halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    c.fillStyle = halo;
    c.beginPath();
    c.ellipse(fp.cx, rug.cy, rug.rx * 1.85, rug.ry * 2.1, 0, 0, Math.PI * 2);
    c.fill();

    // 2. Chimney Breast (rustic stone/brick clamped strictly inside Coffee Shop ceiling)
    const chimW = fp.w * 0.72;
    const chimX = fp.cx - chimW * 0.5;
    const chimTop = coffeeTopY + 10;
    c.fillStyle = '#4b3b34';
    c.fillRect(chimX, chimTop, chimW, fp.baseY - chimTop);

    // Fireplace lower surround (wider stone base)
    c.fillStyle = '#57443b';
    roundRectPath(c, x, mantelY, fp.w, fp.baseY - mantelY, 4);
    c.fill();

    // Rustic stone block courses + mortar joints
    c.strokeStyle = 'rgba(20, 12, 8, 0.55)';
    c.lineWidth = 1.2;
    const courseH = Math.max(9, fp.h * 0.11);
    for (let row = 0, sy = chimTop; sy < fp.baseY; row += 1, sy += courseH) {
      const leftBound = sy < mantelY ? chimX : x;
      const rowW = sy < mantelY ? chimW : fp.w;
      c.beginPath();
      c.moveTo(leftBound, sy);
      c.lineTo(leftBound + rowW, sy);
      c.stroke();

      const blockW = Math.max(18, fp.w * 0.22);
      const off = (row % 2) * (blockW * 0.5);
      for (let bx = leftBound + off; bx < leftBound + rowW - 4; bx += blockW) {
        // Subtle warm stone variation
        c.fillStyle = (row + Math.round(bx)) % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
        c.fillRect(bx + 1, sy + 1, Math.min(blockW - 2, leftBound + rowW - bx - 2), courseH - 2);
        c.beginPath();
        c.moveTo(bx, sy);
        c.lineTo(bx, Math.min(fp.baseY, sy + courseH));
        c.stroke();
      }
    }

    // Hearth stone slab
    c.fillStyle = '#6c5a52';
    roundRectPath(c, x - 7, fp.baseY - 4, fp.w + 14, 11, 3);
    c.fill();
    c.strokeStyle = 'rgba(251, 146, 60, 0.35)';
    c.lineWidth = 1;
    c.stroke();

    // 3. Deep Arched Open Hearth Firebox
    const boxW = fp.w * 0.62;
    const boxH = (fp.baseY - mantelY) * 0.78;
    const boxX = fp.cx - boxW * 0.5;
    const boxBottom = fp.baseY - 3;
    const boxTop = boxBottom - boxH;

    c.save();
    c.beginPath();
    c.moveTo(boxX, boxBottom);
    c.lineTo(boxX, boxTop + boxW * 0.28);
    c.quadraticCurveTo(fp.cx, boxTop - 6, boxX + boxW, boxTop + boxW * 0.28);
    c.lineTo(boxX + boxW, boxBottom);
    c.closePath();

    // Sooty dark interior with warm reflected glow
    const boxGrad = c.createRadialGradient(fp.cx, boxBottom - 8, 4, fp.cx, boxBottom - boxH * 0.4, boxW * 0.8);
    boxGrad.addColorStop(0, `rgba(154, 52, 18, ${0.88 * firePulse})`);
    boxGrad.addColorStop(0.55, '#2b130a');
    boxGrad.addColorStop(1, '#120805');
    c.fillStyle = boxGrad;
    c.fill();
    c.clip();

    // Glowing red-hot ember bed
    const emberGrad = c.createRadialGradient(fp.cx, boxBottom - 2, 2, fp.cx, boxBottom - 2, boxW * 0.45);
    emberGrad.addColorStop(0, '#fef08a');
    emberGrad.addColorStop(0.45, '#ea580c');
    emberGrad.addColorStop(1, 'rgba(153, 27, 27, 0)');
    c.fillStyle = emberGrad;
    c.beginPath();
    c.ellipse(fp.cx, boxBottom - 2, boxW * 0.46, 9, 0, 0, Math.PI * 2);
    c.fill();

    // Stacked charred firewood logs
    c.strokeStyle = '#3b1d0f';
    c.lineCap = 'round';
    c.lineWidth = Math.max(6, 7.5 * scale);
    c.beginPath();
    c.moveTo(fp.cx - boxW * 0.34, boxBottom - 4);
    c.lineTo(fp.cx + boxW * 0.32, boxBottom - 12);
    c.moveTo(fp.cx + boxW * 0.34, boxBottom - 4);
    c.lineTo(fp.cx - boxW * 0.3, boxBottom - 13);
    c.stroke();

    // Glowing log cracks
    c.strokeStyle = `rgba(251, 146, 60, ${0.8 * firePulse})`;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(fp.cx - boxW * 0.16, boxBottom - 7);
    c.lineTo(fp.cx + boxW * 0.15, boxBottom - 10);
    c.stroke();

    // Dark iron andirons
    c.fillStyle = '#1f2937';
    c.fillRect(fp.cx - boxW * 0.36, boxBottom - 15, 3, 14);
    c.fillRect(fp.cx + boxW * 0.36 - 3, boxBottom - 15, 3, 14);
    c.beginPath();
    c.arc(fp.cx - boxW * 0.36 + 1.5, boxBottom - 16, 2.5, 0, Math.PI * 2);
    c.arc(fp.cx + boxW * 0.36 - 1.5, boxBottom - 16, 2.5, 0, Math.PI * 2);
    c.fill();

    // 4. Multi-Layered Animated Crackling Flames (60 FPS procedural bezier tongues!)
    const baseFlameH = boxH * 0.64;
    const baseFlameW = boxW * 0.56;

    // Layer 1: Deep crimson-orange outer tongues
    drawFlameLayer(c, fp.cx, boxBottom - 8, baseFlameW, baseFlameH, time, 0.0, '#dc2626', '#f97316', 0.92);
    // Side flickering tongues
    drawFlameLayer(c, fp.cx - boxW * 0.18, boxBottom - 7, baseFlameW * 0.52, baseFlameH * 0.68, time, 1.9, '#ea580c', '#fb923c', 0.85);
    drawFlameLayer(c, fp.cx + boxW * 0.18, boxBottom - 7, baseFlameW * 0.52, baseFlameH * 0.64, time, 3.4, '#ea580c', '#fb923c', 0.85);
    // Layer 2: Bright amber mid flame
    drawFlameLayer(c, fp.cx, boxBottom - 8, baseFlameW * 0.68, baseFlameH * 0.78, time, 0.9, '#f59e0b', '#fde047', 0.95);
    // Layer 3: Luminous yellow-white inner core
    drawFlameLayer(c, fp.cx, boxBottom - 7, baseFlameW * 0.38, baseFlameH * 0.48, time, 2.3, '#fef08a', '#ffffff', 0.96);

    // 5. Drifting Rising Ember Sparks up the flue
    for (const e of fireEmbers) {
      const ex = fp.cx + e.xOff * boxW * 0.5 + Math.sin(time * 4 + e.phase) * 5 * e.curl;
      const ey = boxBottom - 10 - e.life * (boxH * 0.9);
      const alpha = Math.sin(e.life * Math.PI);
      c.fillStyle = e.life < 0.45 ? `rgba(254, 240, 138, ${alpha})` : `rgba(251, 146, 60, ${alpha * 0.85})`;
      c.beginPath();
      c.arc(ex, ey, e.size * (1 - e.life * 0.45), 0, Math.PI * 2);
      c.fill();
    }

    c.restore();

    // Stone arch frame outline
    c.strokeStyle = '#33231d';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(boxX, boxBottom);
    c.lineTo(boxX, boxTop + boxW * 0.28);
    c.quadraticCurveTo(fp.cx, boxTop - 6, boxX + boxW, boxTop + boxW * 0.28);
    c.lineTo(boxX + boxW, boxBottom);
    c.stroke();

    // 6. Heavy Dark Timber Mantel Shelf
    c.fillStyle = '#3b1f12';
    roundRectPath(c, x - 9, mantelY - 8, fp.w + 18, 12, 3);
    c.fill();
    c.fillStyle = '#633722';
    c.fillRect(x - 8, mantelY - 8, fp.w + 16, 3);

    // 7. Evergreen Pine Mantel Garland + Red Berries + Golden Fairy Bulbs
    c.strokeStyle = '#14532d';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - 4, mantelY - 7);
    c.quadraticCurveTo(fp.cx - fp.w * 0.24, mantelY - 1, fp.cx, mantelY - 8);
    c.quadraticCurveTo(fp.cx + fp.w * 0.24, mantelY - 1, x + fp.w + 4, mantelY - 7);
    c.stroke();

    c.strokeStyle = '#16a34a';
    c.lineWidth = 3;
    c.stroke();

    // Berries & warm fairy bulbs along mantel garland
    for (let i = 0; i < 9; i += 1) {
      const u = i / 8;
      const gx = x - 2 + u * (fp.w + 4);
      const gy = mantelY - 6 + Math.sin(u * Math.PI * 2) * 2.5;
      if (i % 2 === 0) {
        const gPulse = 0.65 + 0.35 * Math.sin(time * 3.5 + i);
        c.fillStyle = `rgba(254, 240, 138, ${gPulse})`;
        c.beginPath();
        c.arc(gx, gy, 2.4, 0, Math.PI * 2);
        c.fill();
      } else {
        c.fillStyle = '#ef4444';
        c.beginPath();
        c.arc(gx, gy, 2.1, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 8. 4 Festive Knit Stockings hanging neatly from the mantel!
    const stockColors = [
      { body: '#dc2626', cuff: '#f8fafc' },
      { body: '#15803d', cuff: '#fde68a' },
      { body: '#b91c1c', cuff: '#f8fafc' },
      { body: '#d97706', cuff: '#fef3c7' },
    ];
    const stockCount = 4;
    for (let i = 0; i < stockCount; i += 1) {
      const u = (i + 0.5) / stockCount;
      const sx = x + 10 + u * (fp.w - 20);
      const sy = mantelY + 3;
      const sway = Math.sin(time * 1.4 + i * 1.1) * 0.04;
      const sc = stockColors[i % stockColors.length];

      c.save();
      c.translate(sx, sy);
      c.rotate(sway);
      // Stocking leg + foot
      c.fillStyle = sc.body;
      roundRectPath(c, -3.5, 2, 7, 13, 2);
      c.fill();
      roundRectPath(c, -3.5, 11, 11, 5.5, 2.8);
      c.fill();
      // White/cream knit cuff
      c.fillStyle = sc.cuff;
      roundRectPath(c, -4.5, 0, 9, 4.2, 1.5);
      c.fill();
      c.restore();
    }

    // Cozy mantel candles
    for (const side of [-1, 1]) {
      const candleX = fp.cx + side * (fp.w * 0.42);
      const candleY = mantelY - 17;
      c.fillStyle = '#fef3c7';
      c.fillRect(candleX - 2.5, candleY, 5, 9);
      const flick = Math.sin(time * 9 + side) * 1;
      c.fillStyle = '#fde047';
      c.beginPath();
      c.ellipse(candleX + flick * 0.3, candleY - 3, 2.2, 3.6, 0, 0, Math.PI * 2);
      c.fill();
    }

    // Iconic Calgary White Cowboy Hat resting proudly on the fireplace mantel
    const hatCx = fp.cx;
    const hatBaseY = mantelY - 9;
    const hs = Math.max(0.75, Math.min(1.1, fp.w / 108));
    c.save();
    c.translate(hatCx, hatBaseY);
    c.scale(hs, hs);
    // Upturned curved white brim
    c.fillStyle = '#f8fafc';
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-16, -2);
    c.quadraticCurveTo(0, 3.2, 16, -2);
    c.quadraticCurveTo(13, 1.5, 0, 2.2);
    c.quadraticCurveTo(-13, 1.5, -16, -2);
    c.closePath();
    c.fill();
    c.stroke();
    // Classic pinched Stetson crown
    c.fillStyle = '#f8fafc';
    c.beginPath();
    c.moveTo(-8.5, -0.5);
    c.lineTo(-6.8, -9.5);
    c.quadraticCurveTo(-3.2, -11.5, 0, -8.8);
    c.quadraticCurveTo(3.2, -11.5, 6.8, -9.5);
    c.lineTo(8.5, -0.5);
    c.closePath();
    c.fill();
    c.stroke();
    // Festive red ribbon band + tiny gold star badge
    c.fillStyle = '#dc2626';
    c.fillRect(-8.1, -3.4, 16.2, 2.6);
    c.fillStyle = '#fbbf24';
    drawStar(c, 0, -2.1, 2.1, 0.9, 5);
    c.fill();
    c.restore();

    c.restore();
  }

  function drawFlameLayer(c, cx, baseY, width, height, time, phase, colBottom, colTop, alpha) {
    const sway1 = Math.sin(time * 6.8 + phase) * width * 0.14;
    const sway2 = Math.cos(time * 9.4 + phase * 1.7) * width * 0.09;
    const hMod = height * (0.9 + 0.14 * Math.sin(time * 8.2 + phase * 1.3));
    const tipX = cx + sway1 + sway2;
    const tipY = baseY - hMod;

    const grad = c.createLinearGradient(cx, baseY, tipX, tipY);
    grad.addColorStop(0, colBottom);
    grad.addColorStop(1, colTop);

    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(cx - width * 0.5, baseY);
    c.bezierCurveTo(
      cx - width * 0.58,
      baseY - hMod * 0.45,
      cx - width * 0.18 + sway2,
      baseY - hMod * 0.78,
      tipX,
      tipY
    );
    c.bezierCurveTo(
      cx + width * 0.18 + sway2,
      baseY - hMod * 0.78,
      cx + width * 0.58,
      baseY - hMod * 0.45,
      cx + width * 0.5,
      baseY
    );
    c.quadraticCurveTo(cx, baseY + 5, cx - width * 0.5, baseY);
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawFiresideArmchair(c, cx, cy, facing, color, scale, time) {
    c.save();
    c.translate(cx, cy);
    c.scale(facing * scale, scale);

    // Warm firelight highlight on front edge of velvet chair
    const pulse = 0.85 + 0.15 * Math.sin(time * 7.2);

    // Floor shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.35)';
    c.beginPath();
    c.ellipse(0, 12, 22, 8, 0, 0, Math.PI * 2);
    c.fill();

    // Wooden legs
    c.fillStyle = '#2e180d';
    c.fillRect(-15, 5, 4, 8);
    c.fillRect(11, 5, 4, 8);

    // High tufted wingback backrest (angled slightly back on left)
    c.fillStyle = color;
    roundRectPath(c, -20, -24, 15, 30, 6);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    c.lineWidth = 1;
    c.stroke();

    // Seat cushion
    roundRectPath(c, -14, -4, 30, 13, 5);
    c.fill();

    // Plush armrest
    c.fillStyle = color;
    roundRectPath(c, -8, -10, 22, 9, 4);
    c.fill();
    c.strokeStyle = `rgba(251, 146, 60, ${0.38 * pulse})`;
    c.lineWidth = 1.4;
    c.stroke();

    c.restore();
  }

  function drawBaristaRob(c, cx, counterTopY, s, time) {
    c.save();
    const bob = Math.sin(time * 2.1) * 0.9 * s;
    c.translate(cx, counterTopY + bob);

    // Subtle pouring tilt animation for right arm + gooseneck kettle
    const pourWave = 0.5 + 0.5 * Math.sin(time * 1.45);
    const armTilt = -0.18 - pourWave * 0.16;

    // 1. Dark Charcoal Zip-Up Hoodie Torso & Shoulders (matching Rob's cartoon avatar)
    c.fillStyle = '#52525b';
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1.2, 1.5 * s);
    roundRectPath(c, -15.5 * s, -29 * s, 31 * s, 31 * s, 8 * s);
    c.fill();
    c.stroke();

    // Hoodie hood collar bunched behind neck
    c.fillStyle = '#475569';
    c.beginPath();
    c.ellipse(0, -27.5 * s, 11.5 * s, 4.6 * s, 0, Math.PI, Math.PI * 2);
    c.fill();
    c.stroke();

    // Left arm (resting relaxed near counter)
    c.fillStyle = '#52525b';
    roundRectPath(c, -20.5 * s, -24 * s, 7 * s, 18 * s, 3.5 * s);
    c.fill();
    c.stroke();
    // Left hand (peach skin)
    c.fillStyle = '#f6be87';
    c.beginPath();
    c.ellipse(-16.8 * s, -5.2 * s, 3.8 * s, 2.8 * s, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Right arm holding gooseneck pour-over kettle elevated neatly above the V60
    c.save();
    c.translate(14.0 * s, -22.5 * s);
    c.rotate(armTilt - 0.14);
    c.fillStyle = '#52525b';
    roundRectPath(c, -2.5 * s, -2.2 * s, 11.5 * s, 5.8 * s, 3 * s);
    c.fill();
    c.stroke();
    // Right hand gripping kettle handle
    c.fillStyle = '#f6be87';
    c.beginPath();
    c.arc(9.4 * s, 0.8 * s, 2.9 * s, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Sleek matte-black gooseneck pour-over kettle
    c.fillStyle = '#1e293b';
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1, 1.1 * s);
    c.beginPath();
    c.moveTo(8.8 * s, -5.2 * s);
    c.lineTo(14.6 * s, -5.2 * s);
    c.lineTo(16.0 * s, 2.4 * s);
    c.lineTo(7.6 * s, 2.4 * s);
    c.closePath();
    c.fill();
    c.stroke();
    // Kettle lid knob
    c.fillStyle = '#94a3b8';
    c.beginPath();
    c.arc(11.7 * s, -6.0 * s, 1.2 * s, 0, Math.PI * 2);
    c.fill();
    // Curved gooseneck spout arcing above V60
    c.strokeStyle = '#475569';
    c.lineWidth = Math.max(1.3, 1.6 * s);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(15.0 * s, 0.6 * s);
    c.quadraticCurveTo(19.6 * s, -0.4 * s, 21.0 * s, -3.6 * s);
    c.stroke();
    c.restore();

    // Hoodie zipper line (visible near top collar above apron)
    c.strokeStyle = '#1e293b';
    c.lineWidth = Math.max(1, 1.2 * s);
    c.beginPath();
    c.moveTo(0, -26 * s);
    c.lineTo(0, -18 * s);
    c.stroke();

    // 2. Classic Specialty Barista Apron over the grey hoodie
    // Apron neck strap
    c.strokeStyle = '#92400e';
    c.lineWidth = Math.max(1.5, 2.1 * s);
    c.beginPath();
    c.moveTo(-6.2 * s, -21 * s);
    c.quadraticCurveTo(-6.8 * s, -27 * s, -3.8 * s, -27.5 * s);
    c.moveTo(6.2 * s, -21 * s);
    c.quadraticCurveTo(6.8 * s, -27 * s, 3.8 * s, -27.5 * s);
    c.stroke();

    // Apron bib & body (rich coffee-canvas brown)
    c.fillStyle = '#78350f';
    c.strokeStyle = '#451a03';
    c.lineWidth = Math.max(1, 1.2 * s);
    roundRectPath(c, -9.2 * s, -21.5 * s, 18.4 * s, 22.5 * s, 2.4 * s);
    c.fill();
    c.stroke();

    // Brass apron grommets
    c.fillStyle = '#fbbf24';
    c.beginPath();
    c.arc(-6.2 * s, -19.5 * s, 1.2 * s, 0, Math.PI * 2);
    c.arc(6.2 * s, -19.5 * s, 1.2 * s, 0, Math.PI * 2);
    c.fill();

    // Apron chest pocket with tiny cream coffee bean badge
    c.fillStyle = '#5c280b';
    roundRectPath(c, -4.6 * s, -14.5 * s, 9.2 * s, 6.2 * s, 1.2 * s);
    c.fill();
    c.strokeStyle = '#b45309';
    c.lineWidth = Math.max(0.8, 0.9 * s);
    c.stroke();
    c.fillStyle = '#fde68a';
    c.beginPath();
    c.ellipse(0, -11.4 * s, 1.8 * s, 1.2 * s, -0.35, 0, Math.PI * 2);
    c.fill();

    // 3. Head, Ear, Hair, Eyes, Nose, Beard & Smile (faithful to Rob's cartoon avatar!)
    const headY = -40.5 * s;

    // Right ear
    c.fillStyle = '#f6be87';
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1.1, 1.3 * s);
    c.beginPath();
    c.ellipse(10.8 * s, headY - 1.5 * s, 2.8 * s, 4.4 * s, 0.12, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Face shape (warm peach rounded cartoon head)
    c.fillStyle = '#f6be87';
    roundRectPath(c, -11 * s, headY - 13 * s, 22 * s, 24 * s, 8.8 * s);
    c.fill();
    c.stroke();

    // Short jet-black hair with signature left spiky tuft + sideburns
    c.fillStyle = '#0a0a0a';
    c.beginPath();
    c.moveTo(-11.2 * s, headY - 3.5 * s);
    c.lineTo(-10.8 * s, headY - 11.2 * s);
    // Signature upper-left spiky hair tuft
    c.lineTo(-13.4 * s, headY - 12.2 * s);
    c.lineTo(-10.2 * s, headY - 14.6 * s);
    c.lineTo(-12.2 * s, headY - 15.8 * s);
    c.quadraticCurveTo(-2 * s, headY - 18.8 * s, 9.2 * s, headY - 15.4 * s);
    c.lineTo(11.2 * s, headY - 7.5 * s);
    c.lineTo(9.8 * s, headY - 3.5 * s);
    c.lineTo(8.2 * s, headY - 11.0 * s);
    c.quadraticCurveTo(0, headY - 12.6 * s, -9.0 * s, headY - 10.6 * s);
    c.lineTo(-9.6 * s, headY - 3.5 * s);
    c.closePath();
    c.fill();

    // Full thick black beard wrapping jawline & chin to gentle point
    c.fillStyle = '#0a0a0a';
    c.beginPath();
    c.moveTo(-11.0 * s, headY - 4.2 * s);
    c.quadraticCurveTo(-11.8 * s, headY + 9.0 * s, 0, headY + 15.2 * s);
    c.quadraticCurveTo(11.8 * s, headY + 9.0 * s, 11.0 * s, headY - 4.2 * s);
    c.lineTo(9.2 * s, headY - 4.2 * s);
    c.quadraticCurveTo(9.0 * s, headY + 4.8 * s, 5.2 * s, headY + 6.4 * s);
    c.quadraticCurveTo(0, headY + 7.2 * s, -5.2 * s, headY + 6.4 * s);
    c.quadraticCurveTo(-9.0 * s, headY + 4.8 * s, -9.2 * s, headY - 4.2 * s);
    c.closePath();
    c.fill();

    // Thick black mustache + soul patch framing the cheerful smile
    c.fillStyle = '#0a0a0a';
    c.beginPath();
    c.moveTo(-6.2 * s, headY + 7.8 * s);
    c.quadraticCurveTo(-5.8 * s, headY + 1.4 * s, 0, headY + 1.6 * s);
    c.quadraticCurveTo(5.8 * s, headY + 1.4 * s, 6.2 * s, headY + 7.8 * s);
    c.lineTo(4.0 * s, headY + 8.6 * s);
    c.quadraticCurveTo(3.6 * s, headY + 4.0 * s, 0, headY + 4.0 * s);
    c.quadraticCurveTo(-3.6 * s, headY + 4.0 * s, -4.0 * s, headY + 8.6 * s);
    c.closePath();
    c.fill();

    // Cheerful white-toothed smile inside the beard (upward happy curve!)
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#0a0a0a';
    c.lineWidth = Math.max(0.8, 0.9 * s);
    c.beginPath();
    c.moveTo(-3.9 * s, headY + 4.7 * s);
    c.quadraticCurveTo(0, headY + 5.7 * s, 3.9 * s, headY + 4.7 * s);
    c.quadraticCurveTo(0, headY + 8.7 * s, -3.9 * s, headY + 4.7 * s);
    c.closePath();
    c.fill();
    c.stroke();

    // Soul patch / chin accent
    c.fillStyle = '#0a0a0a';
    c.fillRect(-1.3 * s, headY + 7.5 * s, 2.6 * s, 3.0 * s);

    // Broad rounded cartoon nose
    c.fillStyle = '#f6be87';
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(0.9, 1.0 * s);
    c.beginPath();
    c.ellipse(-0.8 * s, headY + 0.5 * s, 3.6 * s, 2.3 * s, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Expressive round white cartoon eyes (with natural periodic blink)
    const blinking = ((time * 0.9 + 1.3) % 4.6) < 0.14;
    for (const ex of [-4.2 * s, 3.0 * s]) {
      const ey = headY - 4.4 * s;
      // Eyebrow
      c.strokeStyle = '#0a0a0a';
      c.lineWidth = Math.max(1.1, 1.3 * s);
      c.beginPath();
      c.moveTo(ex - 2.3 * s, ey - 3.6 * s);
      c.quadraticCurveTo(ex, ey - 4.5 * s, ex + 2.3 * s, ey - 3.4 * s);
      c.stroke();

      if (blinking) {
        c.beginPath();
        c.moveTo(ex - 2.2 * s, ey);
        c.lineTo(ex + 2.2 * s, ey);
        c.stroke();
      } else {
        c.fillStyle = '#ffffff';
        c.strokeStyle = '#0a0a0a';
        c.lineWidth = Math.max(0.9, 1.0 * s);
        c.beginPath();
        c.arc(ex, ey, 2.5 * s, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        // Crisp black pupil
        c.fillStyle = '#0a0a0a';
        c.beginPath();
        c.arc(ex + 0.2 * s, ey, 1.15 * s, 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  function drawEspressoMachine(c, mx, counterTopY, mw, mh, scale, time) {
    const my = counterTopY - mh;

    // Chrome cup-warmer rail on top + 2 tiny white demitasse cups
    c.fillStyle = '#f8fafc';
    roundRectPath(c, mx + mw * 0.16, my - 4.5 * scale, 5 * scale, 4.5 * scale, 1);
    c.fill();
    roundRectPath(c, mx + mw * 0.34, my - 4.5 * scale, 5 * scale, 4.5 * scale, 1);
    c.fill();
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = Math.max(1, 1.2 * scale);
    c.beginPath();
    c.moveTo(mx + 2, my - 2.2 * scale);
    c.lineTo(mx + mw - 2, my - 2.2 * scale);
    c.stroke();

    // Main gleaming brass & brushed steel machine chassis
    c.fillStyle = '#b45309';
    roundRectPath(c, mx, my, mw, mh, 3.5);
    c.fill();
    c.strokeStyle = '#78350f';
    c.lineWidth = 1;
    c.stroke();

    // Brushed stainless upper fascia + warm gold top bar
    c.fillStyle = '#e2e8f0';
    c.fillRect(mx + 2.5, my + 2, mw - 5, mh * 0.42);
    c.fillStyle = '#fbbf24';
    c.fillRect(mx + 2.5, my + 1.5, mw - 5, 3.2 * scale);

    // Recessed dark brew bay + slotted drip tray
    c.fillStyle = '#1e293b';
    c.fillRect(mx + 3.5, my + mh * 0.46, mw - 7, mh * 0.44);
    c.fillStyle = '#94a3b8';
    c.fillRect(mx + 2, counterTopY - 2.8 * scale, mw - 4, 2.8 * scale);

    // Analog pressure dial gauge with tiny red needle
    const gx = mx + mw * 0.28;
    const gy = my + mh * 0.26;
    const gr = Math.max(2.6, 3.2 * scale);
    c.fillStyle = '#fef3c7';
    c.strokeStyle = '#475569';
    c.lineWidth = 0.9;
    c.beginPath();
    c.arc(gx, gy, gr, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = '#dc2626';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gx, gy);
    c.lineTo(gx + Math.cos(-0.6 + Math.sin(time * 1.5) * 0.15) * (gr * 0.72), gy + Math.sin(-0.6) * (gr * 0.72));
    c.stroke();

    // Chrome group head + black-handled portafilter
    const phx = mx + mw * 0.56;
    const phy = my + mh * 0.46;
    c.fillStyle = '#cbd5e1';
    c.fillRect(phx - 4.5 * scale, phy, 9 * scale, 4 * scale);
    c.fillStyle = '#0f172a';
    c.fillRect(phx - 3 * scale, phy + 3.5 * scale, 6 * scale, 2.6 * scale);
    // Portafilter handle jutting right
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1.8, 2.1 * scale);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(phx + 3 * scale, phy + 4.8 * scale);
    c.lineTo(phx + 10 * scale, phy + 6.5 * scale);
    c.stroke();

    // Tiny espresso cup catching rich crema shot
    c.fillStyle = '#f8fafc';
    roundRectPath(c, phx - 3.2 * scale, counterTopY - 7.8 * scale, 6.4 * scale, 5.2 * scale, 1.5);
    c.fill();
    // Thin dark espresso stream
    c.strokeStyle = '#78350f';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(phx, phy + 6.1 * scale);
    c.lineTo(phx, counterTopY - 7.8 * scale);
    c.stroke();

    // Angled chrome steam wand on right side
    c.strokeStyle = '#e2e8f0';
    c.lineWidth = Math.max(1.2, 1.5 * scale);
    c.beginPath();
    c.moveTo(mx + mw - 3.5 * scale, my + mh * 0.42);
    c.lineTo(mx + mw + 2.5 * scale, my + mh * 0.72);
    c.stroke();

    // Animated rising steam wisps from espresso machine
    for (const s of espressoSteam) {
      const sx = mx + mw * 0.55 + s.xOff * 0.55 + Math.sin(time * 2.8 + s.phase) * s.curl;
      const sy = my - 4 - s.life * 24 * scale;
      const alpha = Math.sin(s.life * Math.PI) * 0.34;
      c.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      c.beginPath();
      c.arc(sx, sy, (2.0 + s.life * 3.8) * scale, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawV60PourOver(c, vx, counterTopY, scale, time) {
    c.save();
    // 1. Glass Range Server / Carafe at bottom
    const cw = 15 * scale;
    const ch = 12 * scale;
    const baseY = counterTopY;

    // Carafe handle on right
    c.strokeStyle = 'rgba(226, 232, 240, 0.8)';
    c.lineWidth = Math.max(1.3, 1.6 * scale);
    c.beginPath();
    c.arc(vx + cw * 0.48, baseY - ch * 0.52, 3.4 * scale, -Math.PI * 0.45, Math.PI * 0.45);
    c.stroke();

    // Carafe glass body (trapezoid flask)
    c.fillStyle = 'rgba(226, 232, 240, 0.28)';
    c.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    c.lineWidth = Math.max(1, 1.1 * scale);
    c.beginPath();
    c.moveTo(vx - cw * 0.34, baseY - ch);
    c.lineTo(vx + cw * 0.34, baseY - ch);
    c.lineTo(vx + cw * 0.52, baseY - 1);
    c.lineTo(vx - cw * 0.52, baseY - 1);
    c.closePath();
    c.fill();
    c.stroke();

    // Rich amber-brown brewed coffee inside carafe
    c.fillStyle = '#78350f';
    c.beginPath();
    c.moveTo(vx - cw * 0.42, baseY - ch * 0.52);
    c.lineTo(vx + cw * 0.42, baseY - ch * 0.52);
    c.lineTo(vx + cw * 0.49, baseY - 1.5);
    c.lineTo(vx - cw * 0.49, baseY - 1.5);
    c.closePath();
    c.fill();
    // Specular glass highlight
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(vx - cw * 0.26, baseY - ch * 0.85);
    c.lineTo(vx - cw * 0.36, baseY - 2.5);
    c.stroke();

    // Animated drip falling from V60 cone into carafe
    const dripPhase = (time * 1.9) % 1;
    c.fillStyle = '#92400e';
    c.beginPath();
    c.arc(vx, baseY - ch + dripPhase * (ch * 0.46), 1.1 * scale, 0, Math.PI * 2);
    c.fill();

    // 2. Iconic Conical White Ceramic Hario V60 Dripper seated on carafe
    const coneBottomY = baseY - ch;
    const coneH = 10.5 * scale;
    const coneTopW = 14.5 * scale;

    // White paper filter peeking above V60 rim + dark coffee bloom
    c.fillStyle = '#fefce8';
    c.beginPath();
    c.moveTo(vx - coneTopW * 0.44, coneBottomY - coneH);
    c.lineTo(vx - coneTopW * 0.30, coneBottomY - coneH - 3.2 * scale);
    c.lineTo(vx + coneTopW * 0.38, coneBottomY - coneH - 2.6 * scale);
    c.lineTo(vx + coneTopW * 0.44, coneBottomY - coneH);
    c.closePath();
    c.fill();

    // Ceramic V60 base collar
    c.fillStyle = '#f8fafc';
    c.fillRect(vx - cw * 0.44, coneBottomY - 1.8 * scale, cw * 0.88, 2.2 * scale);

    // Conical white V60 body
    c.fillStyle = '#f8fafc';
    c.strokeStyle = '#64748b';
    c.lineWidth = Math.max(0.9, 1.0 * scale);
    c.beginPath();
    c.moveTo(vx - coneTopW * 0.5, coneBottomY - coneH);
    c.lineTo(vx + coneTopW * 0.5, coneBottomY - coneH);
    c.lineTo(vx + 2.4 * scale, coneBottomY - 1.2 * scale);
    c.lineTo(vx - 2.4 * scale, coneBottomY - 1.2 * scale);
    c.closePath();
    c.fill();
    c.stroke();

    // Signature V60 spiral ribs (subtle diagonal lines on cone)
    c.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    c.lineWidth = 0.8;
    for (const rx of [-0.26, 0, 0.26]) {
      c.beginPath();
      c.moveTo(vx + coneTopW * rx, coneBottomY - coneH + 1.5);
      c.quadraticCurveTo(vx + coneTopW * (rx * 0.65 + 0.08), coneBottomY - coneH * 0.48, vx + rx * 4 * scale, coneBottomY - 2 * scale);
      c.stroke();
    }

    // V60 side ring handle
    c.strokeStyle = '#f8fafc';
    c.lineWidth = Math.max(1.3, 1.6 * scale);
    c.beginPath();
    c.arc(vx + coneTopW * 0.46, coneBottomY - coneH * 0.56, 2.6 * scale, -Math.PI * 0.5, Math.PI * 0.5);
    c.stroke();

    // Gentle rising aroma steam wisp above V60
    const steamY = coneBottomY - coneH - 6 * scale - ((time * 10) % 10) * scale;
    const steamA = 0.28 * (1 - ((time * 10) % 10) / 10);
    c.strokeStyle = `rgba(248, 250, 252, ${steamA})`;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(vx + Math.sin(time * 3) * 1.5, steamY + 5 * scale);
    c.quadraticCurveTo(vx - 2, steamY + 2 * scale, vx + Math.cos(time * 3) * 1.5, steamY);
    c.stroke();

    c.restore();
  }

  function drawSiphonBrewer(c, sx, counterTopY, scale, time) {
    c.save();
    const baseY = counterTopY;

    // 1. Metal Stand Base & Vertical Support Post
    c.fillStyle = '#334155';
    roundRectPath(c, sx - 8.5 * scale, baseY - 2.6 * scale, 17 * scale, 2.6 * scale, 1);
    c.fill();
    // Vertical brass/steel stand post on right
    c.strokeStyle = '#d97706';
    c.lineWidth = Math.max(1.4, 1.8 * scale);
    c.beginPath();
    c.moveTo(sx + 6.5 * scale, baseY - 2.4 * scale);
    c.lineTo(sx + 6.5 * scale, baseY - 22 * scale);
    c.lineTo(sx + 1.5 * scale, baseY - 22 * scale);
    c.stroke();
    // Angled black siphon handle on right
    c.strokeStyle = '#0f172a';
    c.lineWidth = Math.max(1.8, 2.2 * scale);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(sx + 6.5 * scale, baseY - 19 * scale);
    c.lineTo(sx + 11.2 * scale, baseY - 11.5 * scale);
    c.stroke();

    // 2. Alcohol / Halogen Burner & Flickering Blue-Orange Flame under lower bulb
    c.fillStyle = '#94a3b8';
    roundRectPath(c, sx - 3.6 * scale, baseY - 6.2 * scale, 7.2 * scale, 3.8 * scale, 1.2);
    c.fill();
    const flick = Math.sin(time * 12.5) * 0.8 * scale;
    // Orange outer flame
    c.fillStyle = 'rgba(251, 146, 60, 0.9)';
    c.beginPath();
    c.ellipse(sx + flick * 0.25, baseY - 8.2 * scale, 2.1 * scale, 2.8 * scale, 0, 0, Math.PI * 2);
    c.fill();
    // Bright blue inner burner core
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.ellipse(sx, baseY - 7.6 * scale, 1.1 * scale, 1.6 * scale, 0, 0, Math.PI * 2);
    c.fill();

    // 3. Lower Glass Bulb (glowing amber liquid heated from below)
    const lowerY = baseY - 14.5 * scale;
    const lowerR = 5.8 * scale;
    c.fillStyle = 'rgba(226, 232, 240, 0.26)';
    c.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    c.lineWidth = Math.max(1, 1.1 * scale);
    c.beginPath();
    c.arc(sx, lowerY, lowerR, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Warm illuminated amber-orange liquid in lower half of bulb
    c.fillStyle = 'rgba(217, 119, 6, 0.82)';
    c.beginPath();
    c.arc(sx, lowerY, lowerR - 0.8, 0.15, Math.PI - 0.15);
    c.closePath();
    c.fill();

    // 4. Thin Vertical Glass Siphon Tube & Black Rubber Gasket Collar
    c.strokeStyle = 'rgba(248, 250, 252, 0.85)';
    c.lineWidth = Math.max(1.2, 1.4 * scale);
    c.beginPath();
    c.moveTo(sx, lowerY + lowerR * 0.55);
    c.lineTo(sx, baseY - 24 * scale);
    c.stroke();
    // Rubber seal collar between bulbs
    c.fillStyle = '#1e293b';
    roundRectPath(c, sx - 3.2 * scale, baseY - 22.8 * scale, 6.4 * scale, 3.2 * scale, 1);
    c.fill();

    // 5. Upper Glass Chamber (classic hourglass vacuum coffee top!)
    const upperBottomY = baseY - 22.4 * scale;
    const upperTopY = baseY - 35.5 * scale;
    const upperW = 10.6 * scale;

    c.fillStyle = 'rgba(226, 232, 240, 0.26)';
    c.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    c.lineWidth = Math.max(1, 1.1 * scale);
    c.beginPath();
    c.moveTo(sx - upperW * 0.5, upperTopY);
    c.lineTo(sx + upperW * 0.5, upperTopY);
    c.lineTo(sx + upperW * 0.44, upperBottomY - 3.2 * scale);
    c.quadraticCurveTo(sx + upperW * 0.22, upperBottomY, sx, upperBottomY);
    c.quadraticCurveTo(sx - upperW * 0.22, upperBottomY, sx - upperW * 0.44, upperBottomY - 3.2 * scale);
    c.closePath();
    c.fill();
    c.stroke();

    // Dark bubbling brewed coffee inside upper chamber
    c.fillStyle = 'rgba(120, 53, 15, 0.9)';
    c.beginPath();
    c.moveTo(sx - upperW * 0.45, upperBottomY - 8.2 * scale);
    c.lineTo(sx + upperW * 0.45, upperBottomY - 8.2 * scale);
    c.lineTo(sx + upperW * 0.42, upperBottomY - 3.2 * scale);
    c.quadraticCurveTo(sx, upperBottomY - 0.3 * scale, sx - upperW * 0.42, upperBottomY - 3.2 * scale);
    c.closePath();
    c.fill();

    // Animated vacuum bubbles rising in the upper siphon chamber!
    for (let i = 0; i < 3; i += 1) {
      const bLife = (time * 1.6 + i * 0.33) % 1;
      const bx = sx + Math.sin(time * 4 + i * 2.1) * (upperW * 0.22);
      const by = upperBottomY - 2.5 * scale - bLife * 5.6 * scale;
      c.fillStyle = `rgba(254, 243, 199, ${0.75 * (1 - bLife)})`;
      c.beginPath();
      c.arc(bx, by, (0.9 + (1 - bLife) * 0.6) * scale, 0, Math.PI * 2);
      c.fill();
    }

    // Siphon top lid rim + glass specular gleam
    c.fillStyle = '#334155';
    roundRectPath(c, sx - upperW * 0.54, upperTopY - 1.6 * scale, upperW * 1.08, 2.0 * scale, 1);
    c.fill();
    c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(sx - upperW * 0.34, upperTopY + 2 * scale);
    c.lineTo(sx - upperW * 0.32, upperBottomY - 4 * scale);
    c.stroke();

    c.restore();
  }

  const BARISTA_COFFEE_QUIPS = [
    'Grind finer? Always.',
    '9 bars of pressure, 0 bugs',
    'Siphon: coffee or chemistry?',
    'Blooming the V60... patience!',
    'Decaf? That is a 404 here.',
    'No deploy before espresso!',
    'Dialing in the single origin...',
    'Channeling? Must be a merge bug',
    'Latte art? Best I got is a blob',
    'Tasting notes: ship-it & cocoa',
    'V60 pour-over: pure liquid zen',
    'Siphon brew: science you drink',
  ];

  function drawBaristaSpeechBubble(c, anchorX, headTopY, scale, time, coffeeRect) {
    const slotDuration = 6.2;
    const idx = Math.floor(time / slotDuration) % BARISTA_COFFEE_QUIPS.length;
    const phase = (time % slotDuration) / slotDuration;
    // Stay crisp & visible most of the slot with a gentle fade transition between quips
    let alpha = 1;
    if (phase < 0.06) {
      alpha = phase / 0.06;
    } else if (phase > 0.88 && phase < 0.94) {
      alpha = (0.94 - phase) / 0.06;
    } else if (phase >= 0.94) {
      alpha = 0;
    }
    if (alpha <= 0.02) return;

    const text = BARISTA_COFFEE_QUIPS[idx];
    c.save();
    c.globalAlpha = alpha;
    const fontSize = Math.max(9, Math.round(10.2 * scale));
    c.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const tw = c.measureText(text).width;
    const bw = tw + 16;
    const bh = fontSize + 10;

    const minX = coffeeRect ? coffeeRect.x + 8 : anchorX - bw * 0.5;
    const maxX = coffeeRect ? coffeeRect.x + coffeeRect.w - bw - 8 : anchorX - bw * 0.5;
    let bx = Math.max(minX, Math.min(Math.max(minX, maxX), anchorX - bw * 0.5));
    let by = headTopY - bh - 9;

    // In compact vertical layout, if the bubble would touch the marquee sign, tuck it neatly left of Rob's head
    const signBottomLimit = coffeeRect ? coffeeRect.y + (coffeeRect.wallY - coffeeRect.y) * 0.44 : 0;
    let sidePointer = false;
    if (coffeeRect && by < signBottomLimit) {
      by = Math.max(coffeeRect.y + 6, headTopY + 2);
      const leftBx = anchorX - bw - 18 * scale;
      if (leftBx >= minX) {
        bx = leftBx;
        sidePointer = true;
      } else {
        by = Math.max(coffeeRect.y + 6, headTopY - bh - 6);
      }
    }

    // Gentle floating motion
    by += Math.sin(time * 2.4) * 1.1;

    if (appState.sketchMode) {
      c.fillStyle = '#fef3c7';
      roundRectPath(c, bx, by, bw, bh, 8);
      c.fill();
      c.strokeStyle = '#1e293b';
      c.lineWidth = 1.4;
      c.stroke();

      c.fillStyle = '#fef3c7';
      c.beginPath();
      if (sidePointer) {
        c.moveTo(bx + bw - 0.5, by + bh * 0.5 - 4);
        c.lineTo(bx + bw - 0.5, by + bh * 0.5 + 4);
        c.lineTo(bx + bw + 6, by + bh * 0.5);
      } else {
        const tailX = Math.max(bx + 10, Math.min(bx + bw - 10, anchorX));
        c.moveTo(tailX - 4.5, by + bh - 0.5);
        c.lineTo(tailX + 4.5, by + bh - 0.5);
        c.lineTo(tailX, by + bh + 5.5);
      }
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = '#1e293b';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, bx + bw * 0.5, by + bh * 0.52);
    } else {
      c.fillStyle = 'rgba(255, 251, 235, 0.96)';
      roundRectPath(c, bx, by, bw, bh, 8);
      c.fill();
      c.strokeStyle = '#d97706';
      c.lineWidth = 1.5;
      c.stroke();

      c.fillStyle = 'rgba(255, 251, 235, 0.96)';
      c.beginPath();
      if (sidePointer) {
        c.moveTo(bx + bw - 0.5, by + bh * 0.5 - 4);
        c.lineTo(bx + bw - 0.5, by + bh * 0.5 + 4);
        c.lineTo(bx + bw + 6, by + bh * 0.5);
      } else {
        const tailX = Math.max(bx + 10, Math.min(bx + bw - 10, anchorX));
        c.moveTo(tailX - 4.5, by + bh - 0.5);
        c.lineTo(tailX + 4.5, by + bh - 0.5);
        c.lineTo(tailX, by + bh + 5.5);
      }
      c.closePath();
      c.fill();

      c.fillStyle = '#451a03';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, bx + bw * 0.5, by + bh * 0.52);
    }
    c.restore();
  }

  function drawEspressoCounter(c, ct, scale, time, coffeeRect) {
    c.save();
    const counterTopY = ct.y - 4;

    // 1. Barista Rob standing proudly behind the specialty coffee bar!
    // Clamp headroom so his head stays cleanly below the "COCOA & CODE" marquee sign in both layouts
    const headroom = coffeeRect ? Math.max(46, counterTopY - (coffeeRect.y + (coffeeRect.wallY - coffeeRect.y) * 0.44)) : 96;
    const baristaScale = Math.min(scale * 1.12, headroom / 58);
    const baristaX = ct.x + ct.w * 0.44;
    drawBaristaRob(c, baristaX, counterTopY + 3, baristaScale, time);

    // 2. Counter shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.32)';
    c.fillRect(ct.x + 3, ct.y + ct.h - 2, ct.w, 8);

    // Rich timber counter front
    c.fillStyle = '#4a2614';
    roundRectPath(c, ct.x, ct.y, ct.w, ct.h, 4);
    c.fill();
    c.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    c.lineWidth = 1;
    c.stroke();

    // Subtle vertical wood slats on counter front
    c.strokeStyle = 'rgba(20, 10, 4, 0.35)';
    c.lineWidth = 1;
    const slatStep = Math.max(12, ct.w / 10);
    for (let sx = ct.x + slatStep; sx < ct.x + ct.w - 4; sx += slatStep) {
      c.beginPath();
      c.moveTo(sx, ct.y + 4);
      c.lineTo(sx, ct.y + ct.h - 2);
      c.stroke();
    }

    // Small brass "BARISTA ROB" plaque on the front of the timber counter
    if (ct.w >= 90 && ct.h >= 20) {
      const pw = Math.min(ct.w * 0.52, 82 * scale);
      const ph = Math.min(ct.h * 0.52, 13 * scale);
      const px = ct.x + (ct.w - pw) * 0.5;
      const py = ct.y + (ct.h - ph) * 0.56;
      c.fillStyle = '#29150d';
      roundRectPath(c, px, py, pw, ph, 2.5);
      c.fill();
      c.strokeStyle = '#d97706';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = '#fde68a';
      c.font = `700 ${Math.max(7, Math.round(7.8 * scale))}px system-ui, -apple-system, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('BARISTA ROB', px + pw * 0.5, py + ph * 0.54);
    }

    // Marble/cream counter top
    c.fillStyle = '#e5dcc8';
    roundRectPath(c, ct.x - 3, counterTopY, ct.w + 6, 8, 3);
    c.fill();
    c.strokeStyle = 'rgba(120, 53, 15, 0.35)';
    c.lineWidth = 1;
    c.stroke();

    // 3. Left: Pro Brass & Steel Espresso Machine with gauge, portafilter, cup & steam
    const equipScale = Math.min(scale, ct.w / 148);
    const mw = Math.min(44 * equipScale, ct.w * 0.30);
    const mh = 24 * equipScale;
    const mx = ct.x + ct.w * 0.04;
    drawEspressoMachine(c, mx, counterTopY, mw, mh, equipScale, time);

    // 4. Center-Right: Hario V60 Pour-Over Dripper + Glass Carafe
    const vx = ct.x + ct.w * 0.64;
    drawV60PourOver(c, vx, counterTopY, equipScale, time);

    // 5. Right: Glass Siphon / Syphon Vacuum Coffee Brewer with Burner Flame
    const sx = ct.x + ct.w * 0.86;
    drawSiphonBrewer(c, sx, counterTopY, equipScale, time);

    // 6. Rotating coffee-humor speech bubble above Barista Rob
    const robHeadTopY = counterTopY + 3 - 57 * baristaScale;
    drawBaristaSpeechBubble(c, baristaX, robHeadTopY, scale, time, coffeeRect);

    c.restore();
  }

  function drawBistroTable(c, cx, cy, r, time) {
    c.save();
    // Shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.34)';
    c.beginPath();
    c.ellipse(cx, cy + r * 0.8, r * 0.9, r * 0.42, 0, 0, Math.PI * 2);
    c.fill();

    // Pedestal leg
    c.fillStyle = '#1f2937';
    c.fillRect(cx - 2.5, cy + 2, 5, r * 0.72);

    // Round wooden tabletop
    c.fillStyle = '#783f21';
    c.beginPath();
    c.ellipse(cx, cy, r, r * 0.56, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    c.lineWidth = 1.2;
    c.stroke();

    // Tiny flickering table candle
    const flick = 0.8 + 0.2 * Math.sin(time * 10 + cx);
    const cg = c.createRadialGradient(cx, cy - 5, 1, cx, cy - 5, r * 0.8);
    cg.addColorStop(0, `rgba(254, 240, 138, ${0.42 * flick})`);
    cg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    c.fillStyle = cg;
    c.beginPath();
    c.arc(cx, cy - 5, r * 0.8, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#fef3c7';
    c.fillRect(cx - 1.8, cy - 5, 3.6, 5);
    c.fillStyle = '#fde047';
    c.beginPath();
    c.ellipse(cx, cy - 7, 1.8, 3, 0, 0, Math.PI * 2);
    c.fill();

    // Miniature cocoa mugs
    c.fillStyle = '#ef4444';
    c.fillRect(cx - r * 0.52, cy - 2, 5, 5);
    c.fillStyle = '#f8fafc';
    c.fillRect(cx + r * 0.34, cy - 1, 5, 5);

    c.restore();
  }

  function drawConnectingDoorway(c, layout) {
    c.save();
    if (!layout.isVertical) {
      // Vertical dividing timber/brick wall between Stage & Coffee Shop
      const wx = layout.stage.w;
      c.fillStyle = '#2d180e';
      c.fillRect(wx - 6, 0, 12, layout.h);
      c.fillStyle = '#5c341d';
      c.fillRect(wx - 2, 0, 4, layout.h);

      // Warm arched doorway cut-through
      const dx = layout.door.x;
      const dy = layout.door.y;
      const dw = layout.door.w;
      const dh = layout.door.h;
      const archTop = dy - dh * 0.72;

      // Snowy cobblestone threshold beneath doorway
      c.fillStyle = '#64748b';
      c.beginPath();
      c.ellipse(dx, dy + 6, dw * 0.88, 12, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(241, 245, 249, 0.55)';
      c.beginPath();
      c.ellipse(dx - 8, dy + 8, 9, 4, 0, 0, Math.PI * 2);
      c.ellipse(dx + 9, dy + 4, 8, 3.5, 0, 0, Math.PI * 2);
      c.fill();

      // Warm doorway opening glow
      const openGrad = c.createRadialGradient(dx, dy - dh * 0.25, 4, dx, dy - dh * 0.25, dh * 0.75);
      openGrad.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
      openGrad.addColorStop(1, 'rgba(76, 44, 26, 0.75)');
      c.fillStyle = openGrad;
      c.beginPath();
      c.moveTo(dx - dw * 0.48, dy + 6);
      c.lineTo(dx - dw * 0.48, archTop + 14);
      c.quadraticCurveTo(dx, archTop - 10, dx + dw * 0.48, archTop + 14);
      c.lineTo(dx + dw * 0.48, dy + 6);
      c.closePath();
      c.fill();

      // Brick/timber arch trim
      c.strokeStyle = '#9a5b32';
      c.lineWidth = 4;
      c.stroke();

      // Tiny festive wreath above the archway
      c.strokeStyle = '#15803d';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(dx, archTop - 10, 9, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ef4444';
      c.beginPath();
      c.arc(dx, archTop - 1, 3, 0, Math.PI * 2);
      c.fill();
    } else {
      // Horizontal timber divider between top Workshop Stage and bottom Coffee Shop
      const wy = layout.stage.h;
      c.fillStyle = '#2d180e';
      c.fillRect(0, wy - 4, layout.w, 8);
      c.fillStyle = '#784222';
      c.fillRect(0, wy - 1.5, layout.w, 3);

      // Arched threshold opening centered on divider
      const dx = layout.door.x;
      const dw = layout.door.w;
      c.fillStyle = '#64748b';
      roundRectPath(c, dx - dw * 0.65, wy - 6, dw * 1.3, 14, 5);
      c.fill();
      c.fillStyle = '#e2e8f0';
      c.fillRect(dx - dw * 0.5, wy - 2, dw, 4);
      c.strokeStyle = '#fbbf24';
      c.lineWidth = 1.5;
      roundRectPath(c, dx - dw * 0.65, wy - 6, dw * 1.3, 14, 5);
      c.stroke();
    }
    c.restore();
  }

  function drawZonePlaque(c, cx, cy, text, scale, fg, bg) {
    c.save();
    const fontSize = Math.max(8.5, Math.round(10 * scale));
    c.font = `800 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const tw = c.measureText(text).width;
    const pw = tw + 16;
    const ph = fontSize + 8;

    c.fillStyle = appState.sketchMode ? '#fef08a' : bg;
    roundRectPath(c, cx - pw * 0.5, cy - ph * 0.5, pw, ph, ph * 0.5);
    c.fill();
    c.strokeStyle = appState.sketchMode ? '#1e293b' : 'rgba(251, 191, 36, 0.35)';
    c.lineWidth = appState.sketchMode ? 1.4 : 1;
    c.stroke();

    c.fillStyle = appState.sketchMode ? '#1e293b' : fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, cx, cy + 0.5);
    c.restore();
  }

  // ---------- Animated 2D People Characters ----------
  function drawNamePill(c, x, y, label, s, isWorking, isSelected, clampMinX = null, clampMaxX = null) {
    const badgeFont = Math.max(8.5, Math.round(10 * s));
    c.save();
    c.font = `700 ${badgeFont}px system-ui, -apple-system, sans-serif`;
    const tw = c.measureText(label).width;
    const pw = tw + 10;
    const ph = badgeFont + 5;
    let cx = x;
    if (clampMinX !== null && clampMaxX !== null) {
      cx = Math.max(clampMinX + pw * 0.5, Math.min(clampMaxX - pw * 0.5, cx));
    }

    if (appState.sketchMode) {
      c.fillStyle = isSelected ? '#fde047' : isWorking ? '#dcfce7' : '#ffffff';
      roundRectPath(c, cx - pw * 0.5, y, pw, ph, ph * 0.5);
      c.fill();
      c.strokeStyle = isWorking ? '#166534' : '#1e293b';
      c.lineWidth = 1.3;
      c.stroke();
      c.fillStyle = '#1e293b';
    } else {
      c.fillStyle = isSelected ? 'rgba(217, 119, 6, 0.95)' : 'rgba(15, 23, 42, 0.88)';
      roundRectPath(c, cx - pw * 0.5, y, pw, ph, ph * 0.5);
      c.fill();
      c.strokeStyle = isWorking ? 'rgba(74, 222, 128, 0.78)' : 'rgba(251, 191, 36, 0.48)';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = '#f8fafc';
    }

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, cx, y + ph * 0.52);
    c.restore();
  }

  function drawCharacter(c, actor, layout, time, isSelected, isHovered, deferNameBadge = false) {
    const baseScale = layout.scale * (isProjector ? 1.08 : 1.0);
    const a = actor.agent;
    const t = actor.traits;
    const isElf = Boolean(t.isElf);
    const s = baseScale * (t.bodyScale || 1.0);
    const onStage = isOnStageStatus(a.status);
    const grilling = a.status === 'grilling' && !actor.isWalking;
    const working = a.status === 'working' && !actor.isWalking;
    const seatedInCoffee = !onStage && !actor.isWalking && (actor.seatKind === 'armchair' || actor.seatKind === 'bistro');

    const bob = actor.isWalking
      ? Math.abs(Math.sin(actor.walkPhase)) * (isElf ? 5.2 : 4.5) * s
      : Math.sin(time * (isElf ? 2.6 : 2.2) + t.blinkOffset) * 1.0 * s;
    const cx = actor.x;
    const cy = actor.y - bob;

    c.save();
    c.translate(cx, cy);

    // Selection or hover highlight ring on the floor
    if (isSelected || isHovered) {
      c.save();
      c.translate(0, bob);
      c.strokeStyle = isSelected ? '#fde047' : 'rgba(251, 191, 36, 0.65)';
      c.lineWidth = isSelected ? 2.4 : 1.6;
      c.beginPath();
      c.ellipse(0, 6 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Working or grilling progress ring beneath feet
    if (grilling) {
      c.save();
      c.translate(0, bob);
      const pulseR = 14.5 + 1.5 * Math.sin(time * 4.2);
      c.strokeStyle = 'rgba(251, 146, 60, 0.9)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(0, 6 * s, pulseR * s, 5.8 * s, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    } else if (working) {
      c.save();
      c.translate(0, bob);
      const startA = time * 3.2;
      c.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.ellipse(0, 6 * s, 15 * s, 5.5 * s, 0, startA, startA + Math.PI * 1.25);
      c.stroke();
      c.restore();
    }

    // Drop shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.32)';
    c.beginPath();
    c.ellipse(0, 5 * s + bob * 0.4, 12 * s, 4.5 * s, 0, 0, Math.PI * 2);
    c.fill();

    // Flip horizontally based on facing direction for body & face
    c.save();
    c.scale(actor.facing, 1);

    // 1. Legs & Footwear (striped tights + curled-toe shoes for elves; winter pants + boots for human coordinator)
    const stride = actor.isWalking ? Math.sin(actor.walkPhase) * 6 * s : 0;
    c.strokeStyle = isElf ? (t.tightsA || '#f8fafc') : '#1e293b';
    c.lineWidth = 4.2 * s;
    c.lineCap = 'round';
    if (seatedInCoffee) {
      // Cozy tucked seated legs
      c.beginPath();
      c.moveTo(-3 * s, -9 * s);
      c.lineTo(5 * s, -4 * s);
      c.lineTo(6 * s, 3 * s);
      c.moveTo(2 * s, -9 * s);
      c.lineTo(9 * s, -4 * s);
      c.lineTo(10 * s, 3 * s);
      c.stroke();
      if (isElf) {
        c.save();
        c.strokeStyle = t.tightsB || '#dc2626';
        c.lineWidth = 3.6 * s;
        c.setLineDash([2.2 * s, 2.4 * s]);
        c.beginPath();
        c.moveTo(-3 * s, -9 * s);
        c.lineTo(5 * s, -4 * s);
        c.lineTo(6 * s, 3 * s);
        c.moveTo(2 * s, -9 * s);
        c.lineTo(9 * s, -4 * s);
        c.lineTo(10 * s, 3 * s);
        c.stroke();
        c.restore();
      }
    } else {
      c.beginPath();
      c.moveTo(-3.5 * s, -11 * s);
      c.lineTo(-3.5 * s - stride, 3 * s);
      c.moveTo(3.5 * s, -11 * s);
      c.lineTo(3.5 * s + stride, 3 * s);
      c.stroke();
      if (isElf) {
        c.save();
        c.strokeStyle = t.tightsB || '#dc2626';
        c.lineWidth = 3.6 * s;
        c.setLineDash([2.4 * s, 2.4 * s]);
        c.beginPath();
        c.moveTo(-3.5 * s, -11 * s);
        c.lineTo(-3.5 * s - stride, 3 * s);
        c.moveTo(3.5 * s, -11 * s);
        c.lineTo(3.5 * s + stride, 3 * s);
        c.stroke();
        c.restore();
      }
    }

    // Boots or Curled-Toe Elf Shoes with golden jingle bells
    if (isElf) {
      const shoePositions = seatedInCoffee
        ? [
            { x: 7.5 * s, y: 3.5 * s },
            { x: 11.5 * s, y: 3.5 * s },
          ]
        : [
            { x: -2.8 * s - stride, y: 3.5 * s },
            { x: 4.2 * s + stride, y: 3.5 * s },
          ];
      for (const sp of shoePositions) {
        c.fillStyle = t.shoeColor || '#15803d';
        c.beginPath();
        c.ellipse(sp.x, sp.y, 3.6 * s, 2.1 * s, 0, 0, Math.PI * 2);
        c.fill();
        // Upturned pointed elf toe curl
        c.beginPath();
        c.moveTo(sp.x + 2.0 * s, sp.y + 1.4 * s);
        c.quadraticCurveTo(sp.x + 6.4 * s, sp.y + 1.2 * s, sp.x + 5.8 * s, sp.y - 2.2 * s);
        c.quadraticCurveTo(sp.x + 4.0 * s, sp.y - 1.2 * s, sp.x + 2.2 * s, sp.y - 0.8 * s);
        c.closePath();
        c.fill();
        // Tiny golden jingle bell at the curled shoe tip
        c.fillStyle = '#fbbf24';
        c.beginPath();
        c.arc(sp.x + 5.8 * s, sp.y - 2.3 * s, 1.25 * s, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = '#451a03';
      if (seatedInCoffee) {
        c.beginPath();
        c.ellipse(8 * s, 3.5 * s, 3.5 * s, 2.2 * s, 0, 0, Math.PI * 2);
        c.ellipse(12 * s, 3.5 * s, 3.5 * s, 2.2 * s, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        c.beginPath();
        c.ellipse(-2.5 * s - stride, 3.5 * s, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
        c.ellipse(4.5 * s + stride, 3.5 * s, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 2. Torso: Belted Elf Tunic & Jagged Collar (elves) vs Cozy Knit Sweater & Scarf (coordinator)
    if (isElf) {
      // Elf tunic body
      c.fillStyle = t.sweater;
      roundRectPath(c, -9.2 * s, -28 * s, 18.4 * s, 18.2 * s, 5.2 * s);
      c.fill();

      // Jagged elf tunic hem along bottom
      c.fillStyle = t.sweater;
      c.beginPath();
      c.moveTo(-9.2 * s, -11.5 * s);
      c.lineTo(-6.2 * s, -7.2 * s);
      c.lineTo(-3.1 * s, -11.2 * s);
      c.lineTo(0, -6.8 * s);
      c.lineTo(3.1 * s, -11.2 * s);
      c.lineTo(6.2 * s, -7.2 * s);
      c.lineTo(9.2 * s, -11.5 * s);
      c.closePath();
      c.fill();

      // Black leather elf belt + gleaming gold buckle
      c.fillStyle = '#0f172a';
      c.fillRect(-9.2 * s, -16.8 * s, 18.4 * s, 3.1 * s);
      c.fillStyle = '#fbbf24';
      roundRectPath(c, -2.5 * s, -17.3 * s, 5.2 * s, 4.1 * s, 0.9 * s);
      c.fill();
      c.fillStyle = '#0f172a';
      c.fillRect(-1.1 * s, -16.1 * s, 2.4 * s, 1.7 * s);

      // Festive scalloped/pointed elf collar + tiny gold collar bells
      c.fillStyle = t.sweaterTrim;
      c.beginPath();
      c.moveTo(-9.2 * s, -28.2 * s);
      c.lineTo(-5.8 * s, -22.2 * s);
      c.lineTo(-2.6 * s, -26.0 * s);
      c.lineTo(0.4 * s, -21.8 * s);
      c.lineTo(3.4 * s, -26.0 * s);
      c.lineTo(6.6 * s, -22.4 * s);
      c.lineTo(9.2 * s, -28.2 * s);
      c.closePath();
      c.fill();

      c.fillStyle = '#fbbf24';
      for (const bx of [-5.8, 0.4, 6.6]) {
        c.beginPath();
        c.arc(bx * s, -22.0 * s, 1.1 * s, 0, Math.PI * 2);
        c.fill();
      }
    } else {
      c.fillStyle = t.sweater;
      roundRectPath(c, -9.5 * s, -28 * s, 19 * s, 19 * s, 6 * s);
      c.fill();

      // Knit festive chevron/snowflake chest band
      c.fillStyle = t.sweaterTrim;
      c.fillRect(-8.5 * s, -20.5 * s, 17 * s, 3.2 * s);
      c.fillStyle = t.sweater;
      for (let kx = -6; kx <= 6; kx += 4) {
        c.fillRect(kx * s - 0.8 * s, -20 * s, 1.6 * s, 2 * s);
      }

      // 3. Winter Scarf + Fluttering Tail
      const scarfFlutter = actor.isWalking ? Math.sin(actor.walkPhase * 1.1) * 3.5 * s : Math.sin(time * 2 + t.blinkOffset) * 0.8 * s;
      c.fillStyle = t.scarf;
      roundRectPath(c, -9 * s, -29.5 * s, 18 * s, 4.8 * s, 2.2 * s);
      c.fill();
      c.beginPath();
      c.moveTo(-6 * s, -26 * s);
      c.quadraticCurveTo(-11 * s - scarfFlutter * 0.5, -21 * s, -9 * s - scarfFlutter, -15 * s);
      c.lineTo(-5 * s - scarfFlutter * 0.6, -16 * s);
      c.closePath();
      c.fill();
    }

    // 4. Arms (walking swing / typing at desk / warming hands or sipping cocoa by fire)
    c.strokeStyle = t.sweater;
    c.lineWidth = 4 * s;
    c.lineCap = 'round';

    const holdingCocoa = !actor.isWalking && !onStage && (hashString(a.id) % 2 === 0 || !actor.nearFire);

    if (actor.isWalking) {
      const armSwing = Math.sin(actor.walkPhase) * 6.5 * s;
      c.beginPath();
      c.moveTo(-7 * s, -24 * s);
      c.lineTo(-8 * s + armSwing, -13 * s);
      c.moveTo(7 * s, -24 * s);
      c.lineTo(8 * s - armSwing, -13 * s);
      c.stroke();
    } else if (grilling) {
      // Holding clipboard in left hand + roasting skewer bobbing over the chestnut mini-grill!
      const roastBob = Math.sin(time * 3.4 + t.blinkOffset) * 2.2 * s;
      c.beginPath();
      c.moveTo(-7 * s, -24 * s);
      c.lineTo(-10 * s, -16 * s);
      c.moveTo(7 * s, -24 * s);
      c.lineTo(13 * s, -17 * s + roastBob);
      c.stroke();

      // Tiny wooden clipboard with checklist lines
      c.fillStyle = '#92400e';
      roundRectPath(c, -15 * s, -22 * s, 8 * s, 10 * s, 1.4 * s);
      c.fill();
      c.fillStyle = '#fef3c7';
      c.fillRect(-13.8 * s, -20.2 * s, 5.6 * s, 7 * s);
      c.fillStyle = '#64748b';
      c.fillRect(-13 * s, -18.8 * s, 4 * s, 0.9 * s);
      c.fillRect(-13 * s, -16.8 * s, 3.2 * s, 0.9 * s);
      c.fillRect(-13 * s, -14.8 * s, 4 * s, 0.9 * s);

      // Roasting skewer extending forward with a golden chestnut/marshmallow tip
      c.strokeStyle = '#cbd5e1';
      c.lineWidth = 1.4 * s;
      c.beginPath();
      c.moveTo(13 * s, -17 * s + roastBob);
      c.lineTo(24 * s, -14 * s + roastBob * 1.3);
      c.stroke();
      c.fillStyle = '#fef3c7';
      c.beginPath();
      c.arc(24.5 * s, -13.8 * s + roastBob * 1.3, 2.3 * s, 0, Math.PI * 2);
      c.fill();

      // Hands
      c.fillStyle = t.skin;
      c.beginPath();
      c.arc(-10 * s, -16 * s, 2.2 * s, 0, Math.PI * 2);
      c.arc(13 * s, -17 * s + roastBob, 2.2 * s, 0, Math.PI * 2);
      c.fill();
    } else if (working) {
      // Typing / gesturing animation
      const typeL = Math.sin(actor.workPhase * 2.4) * 2.5 * s;
      const typeR = Math.cos(actor.workPhase * 2.4) * 2.5 * s;
      c.beginPath();
      c.moveTo(-7 * s, -24 * s);
      c.lineTo(3 * s, -18 * s + typeL);
      c.moveTo(7 * s, -24 * s);
      c.lineTo(12 * s, -18 * s + typeR);
      c.stroke();

      // Hands
      c.fillStyle = t.skin;
      c.beginPath();
      c.arc(3.5 * s, -18 * s + typeL, 2.2 * s, 0, Math.PI * 2);
      c.arc(12.5 * s, -18 * s + typeR, 2.2 * s, 0, Math.PI * 2);
      c.fill();
    } else if (holdingCocoa) {
      // Sipping steaming cocoa mug!
      const sipLift = Math.max(0, Math.sin(time * 1.1 + t.blinkOffset) - 0.65) * 8 * s;
      c.beginPath();
      c.moveTo(6 * s, -24 * s);
      c.lineTo(11 * s, -18 * s - sipLift);
      c.moveTo(-6 * s, -24 * s);
      c.lineTo(-4 * s, -15 * s);
      c.stroke();

      // Ceramic cocoa mug
      const mugX = 10 * s;
      const mugY = -21 * s - sipLift;
      c.fillStyle = '#dc2626';
      roundRectPath(c, mugX, mugY, 6.5 * s, 6.5 * s, 1.5 * s);
      c.fill();
      c.fillStyle = '#f8fafc';
      c.fillRect(mugX + 1 * s, mugY + 1 * s, 4.5 * s, 1.5 * s);

      // Tiny animated cocoa steam wisp
      const steamPhase = (time * 0.9 + t.blinkOffset) % 1;
      c.strokeStyle = `rgba(248, 250, 252, ${Math.sin(steamPhase * Math.PI) * 0.65})`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(mugX + 3 * s, mugY - 1 * s);
      c.quadraticCurveTo(
        mugX + 5 * s + Math.sin(time * 4) * 2,
        mugY - 6 * s - steamPhase * 6 * s,
        mugX + 2 * s,
        mugY - 10 * s - steamPhase * 8 * s
      );
      c.stroke();
    } else {
      // Warming hands gently toward the crackling open fireplace!
      const warmBob = Math.sin(time * 3.1 + t.blinkOffset) * 1.6 * s;
      c.beginPath();
      c.moveTo(-5 * s, -24 * s);
      c.lineTo(9 * s, -19 * s + warmBob);
      c.moveTo(6 * s, -24 * s);
      c.lineTo(12 * s, -18 * s - warmBob);
      c.stroke();

      c.fillStyle = t.skin;
      c.beginPath();
      c.arc(9.5 * s, -19 * s + warmBob, 2.3 * s, 0, Math.PI * 2);
      c.arc(12.5 * s, -18 * s - warmBob, 2.3 * s, 0, Math.PI * 2);
      c.fill();
    }

    // 5. Head, Hair, Expressive Eyes (with natural blink!) & Rosy Winter Cheeks
    const headY = -37 * s;
    const headR = 9.2 * s;

    // Back hair layer for longer styles
    c.fillStyle = t.hairColor;
    if (t.hairStyle === 'bob') {
      roundRectPath(c, -headR - 1.5 * s, headY - 4 * s, (headR + 1.5 * s) * 2, headR * 1.65, 5 * s);
      c.fill();
    } else if (t.hairStyle === 'bun') {
      c.beginPath();
      c.arc(-headR * 0.85, headY - 3 * s, 4.6 * s, 0, Math.PI * 2);
      c.fill();
    } else if (t.hairStyle === 'curly') {
      for (const ang of [-2.4, -1.8, -1.2, 2.6]) {
        c.beginPath();
        c.arc(Math.cos(ang) * headR, headY + Math.sin(ang) * headR, 4.5 * s, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Pointed elf ears peeking out on both sides of the head
    if (isElf) {
      // Back ear (left/-x side)
      c.fillStyle = t.skin;
      c.beginPath();
      c.moveTo(-headR * 0.78, headY - 2.6 * s);
      c.lineTo(-headR * 1.62, headY - 5.4 * s);
      c.lineTo(-headR * 0.88, headY + 2.4 * s);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(180, 83, 9, 0.35)';
      c.lineWidth = 0.8 * s;
      c.beginPath();
      c.moveTo(-headR * 0.92, headY - 0.6 * s);
      c.lineTo(-headR * 1.38, headY - 3.6 * s);
      c.stroke();

      // Front/far ear (right/+x side)
      c.fillStyle = t.skin;
      c.beginPath();
      c.moveTo(headR * 0.72, headY - 2.4 * s);
      c.lineTo(headR * 1.48, headY - 4.8 * s);
      c.lineTo(headR * 0.82, headY + 2.2 * s);
      c.closePath();
      c.fill();
    }

    // Face circle
    c.fillStyle = t.skin;
    c.beginPath();
    c.arc(0, headY, headR, 0, Math.PI * 2);
    c.fill();

    // Subtle warm firelight glow on face when near hearth OR monitor glow when working
    if (actor.nearFire && a.status !== 'working' && !actor.isWalking) {
      const fGlow = 0.24 + 0.1 * Math.sin(time * 7.4);
      c.fillStyle = `rgba(251, 146, 60, ${fGlow})`;
      c.beginPath();
      c.arc(3 * s, headY, headR * 0.85, -Math.PI * 0.45, Math.PI * 0.45);
      c.fill();
    } else if (working) {
      c.fillStyle = 'rgba(56, 189, 248, 0.16)';
      c.beginPath();
      c.arc(3 * s, headY, headR * 0.8, -Math.PI * 0.45, Math.PI * 0.45);
      c.fill();
    }

    // Front bangs / hair cap
    c.fillStyle = t.hairColor;
    c.beginPath();
    c.arc(0, headY - 1.5 * s, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95);
    c.fill();

    // Rosy winter cheeks
    c.fillStyle = 'rgba(244, 63, 94, 0.34)';
    c.beginPath();
    c.ellipse(0.5 * s, headY + 2.6 * s, 2.2 * s, 1.3 * s, 0, 0, Math.PI * 2);
    c.ellipse(6.5 * s, headY + 2.6 * s, 1.8 * s, 1.2 * s, 0, 0, Math.PI * 2);
    c.fill();

    // Eyes with occasional natural blink
    const blinkCycle = (time + t.blinkOffset) % 3.9;
    const isBlinking = blinkCycle > 3.76;
    c.fillStyle = '#0f172a';
    c.strokeStyle = '#0f172a';
    c.lineWidth = 1.4 * s;
    if (isBlinking) {
      c.beginPath();
      c.moveTo(0.8 * s, headY - 0.2 * s);
      c.lineTo(3.1 * s, headY - 0.2 * s);
      c.moveTo(5.0 * s, headY - 0.2 * s);
      c.lineTo(7.1 * s, headY - 0.2 * s);
      c.stroke();
    } else {
      c.beginPath();
      c.arc(2.0 * s, headY - 0.5 * s, 1.35 * s, 0, Math.PI * 2);
      c.arc(6.0 * s, headY - 0.5 * s, 1.35 * s, 0, Math.PI * 2);
      c.fill();
      // Tiny eye sparkle
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(2.4 * s, headY - 1.0 * s, 0.45 * s, 0, Math.PI * 2);
      c.arc(6.4 * s, headY - 1.0 * s, 0.45 * s, 0, Math.PI * 2);
      c.fill();
    }

    // Warm smile
    c.strokeStyle = '#7b2e13';
    c.lineWidth = 1.2 * s;
    c.beginPath();
    c.arc(4.0 * s, headY + 2.6 * s, 2.2 * s, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();

    // 6. Festive Headwear
    drawFestiveHat(c, t.hat, headY, headR, s, time, t.hatTrim || t.sweaterTrim, t.hatColor || t.sweater, t.blinkOffset || 0);

    c.restore(); // undo facing flip

    // 7. Crisp Name Badge Pill beneath character (keep full baseScale so elf labels stay super legible)
    const label = a.displayName || a.name || a.id;
    const badgeY = 9 * baseScale + bob * 0.5;
    if (!deferNameBadge) {
      drawNamePill(c, 0, badgeY, label, baseScale, onStage, isSelected);
    }

    c.restore();

    // Record screen-space hitbox for click & hover inspection (comfortable min size for little elves)
    const hitHalfW = Math.max(19 * baseScale, 22 * s);
    const hitTop = (isElf ? 56 : 54) * s;
    const hitH = Math.max(58 * baseScale, 72 * s);
    return {
      id: actor.id,
      x: cx - hitHalfW,
      y: cy - hitTop,
      w: hitHalfW * 2,
      h: hitH,
      bubbleAnchorX: cx,
      bubbleAnchorY: cy - (isElf ? 58 : 53) * s,
    };
  }

  function drawFestiveHat(c, hat, headY, headR, s, time, trimColor, hatColor = '#15803d', animOffset = 0) {
    if (hat === 'elf-cap' || hat === 'elf-striped' || hat === 'elf-holly') {
      // Classic jaunty pointed Christmas Workshop Elf hat with animated jingle bell tip!
      const bobTip = Math.sin(time * 4.2 + animOffset) * 1.8 * s;
      const tipX = -headR * 1.48;
      const tipY = headY - headR * 1.62 + bobTip;

      c.fillStyle = hatColor || '#15803d';
      c.beginPath();
      c.moveTo(-headR * 0.98, headY - 4.2 * s);
      c.quadraticCurveTo(-headR * 0.15, headY - headR * 2.45, tipX, tipY);
      c.quadraticCurveTo(-headR * 0.15, headY - headR * 1.38, headR * 0.98, headY - 4.2 * s);
      c.closePath();
      c.fill();

      if (hat === 'elf-striped') {
        // Festive contrasting diagonal stripes across the elf cap
        c.save();
        c.beginPath();
        c.moveTo(-headR * 0.98, headY - 4.2 * s);
        c.quadraticCurveTo(-headR * 0.15, headY - headR * 2.45, tipX, tipY);
        c.quadraticCurveTo(-headR * 0.15, headY - headR * 1.38, headR * 0.98, headY - 4.2 * s);
        c.closePath();
        c.clip();
        c.strokeStyle = trimColor || '#fef3c7';
        c.lineWidth = 2.6 * s;
        for (let i = -2; i <= 2; i += 1) {
          c.beginPath();
          c.moveTo(i * 6.5 * s - 8 * s, headY - 2 * s);
          c.lineTo(i * 6.5 * s + 5 * s, headY - headR * 2.5);
          c.stroke();
        }
        c.restore();
      }

      // Scalloped / jagged elf hat cuff trim
      c.fillStyle = trimColor || '#fef3c7';
      c.beginPath();
      c.moveTo(-headR * 1.08, headY - 4.2 * s);
      c.lineTo(-headR * 1.04, headY - 8.2 * s);
      c.lineTo(-headR * 0.52, headY - 6.0 * s);
      c.lineTo(0, headY - 8.8 * s);
      c.lineTo(headR * 0.52, headY - 6.0 * s);
      c.lineTo(headR * 1.04, headY - 8.2 * s);
      c.lineTo(headR * 1.08, headY - 4.2 * s);
      c.closePath();
      c.fill();

      if (hat === 'elf-holly') {
        // Tiny holly leaves + crimson berries on the elf hat brim
        c.fillStyle = '#22c55e';
        c.beginPath();
        c.ellipse(headR * 0.35, headY - 7.6 * s, 3.2 * s, 1.4 * s, -0.35, 0, Math.PI * 2);
        c.ellipse(headR * 0.68, headY - 6.8 * s, 3.0 * s, 1.3 * s, 0.4, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ef4444';
        c.beginPath();
        c.arc(headR * 0.52, headY - 7.0 * s, 1.35 * s, 0, Math.PI * 2);
        c.arc(headR * 0.38, headY - 6.2 * s, 1.15 * s, 0, Math.PI * 2);
        c.fill();
      }

      // Gleaming golden jingle bell at the pointed tip
      c.fillStyle = '#fbbf24';
      c.beginPath();
      c.arc(tipX, tipY, 2.5 * s, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fef9c3';
      c.beginPath();
      c.arc(tipX - 0.7 * s, tipY - 0.7 * s, 0.85 * s, 0, Math.PI * 2);
      c.fill();
    } else if (hat === 'white-hat') {
      // Iconic Calgary White Cowboy Hat with festive crimson band and gold star
      c.fillStyle = '#f8fafc';
      c.strokeStyle = '#cbd5e1';
      c.lineWidth = 0.9 * s;
      // Curved upturned brim
      c.beginPath();
      c.moveTo(-headR * 1.65, headY - 6.8 * s);
      c.quadraticCurveTo(0, headY - 1.6 * s, headR * 1.65, headY - 6.8 * s);
      c.quadraticCurveTo(headR * 1.32, headY - 3.6 * s, 0, headY - 3.0 * s);
      c.quadraticCurveTo(-headR * 1.32, headY - 3.6 * s, -headR * 1.65, headY - 6.8 * s);
      c.closePath();
      c.fill();
      c.stroke();

      // Classic pinched crown
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.moveTo(-headR * 0.92, headY - 5.2 * s);
      c.lineTo(-headR * 0.72, headY - headR * 1.62);
      c.quadraticCurveTo(-headR * 0.34, headY - headR * 1.88, 0, headY - headR * 1.52);
      c.quadraticCurveTo(headR * 0.34, headY - headR * 1.88, headR * 0.72, headY - headR * 1.62);
      c.lineTo(headR * 0.92, headY - 5.2 * s);
      c.closePath();
      c.fill();
      c.stroke();

      // Festive red ribbon band & glowing gold star
      c.fillStyle = '#dc2626';
      c.fillRect(-headR * 0.88, headY - 8.2 * s, headR * 1.76, 2.8 * s);
      c.fillStyle = '#fef08a';
      drawStar(c, 0, headY - 6.8 * s, 2.6 * s, 1.1 * s, 5);
      c.fill();
    } else if (hat === 'star-cap') {
      // Golden star festive coordinator cap
      c.fillStyle = '#b91c1c';
      c.beginPath();
      c.moveTo(-headR * 1.02, headY - 4 * s);
      c.quadraticCurveTo(0, headY - headR * 2.1, headR * 1.02, headY - 4 * s);
      c.closePath();
      c.fill();

      c.fillStyle = '#fbbf24';
      roundRectPath(c, -headR * 1.06, headY - 7 * s, headR * 2.12, 4.2 * s, 2 * s);
      c.fill();

      // Glowing golden star emblem on cap
      c.fillStyle = '#fef08a';
      drawStar(c, 2 * s, headY - 11.5 * s, 4.2 * s, 1.8 * s, 5);
      c.fill();
    } else if (hat === 'santa') {
      // Classic Santa hat with flopped pom-pom
      const flop = Math.sin(time * 3.5) * 1.5 * s;
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.moveTo(-headR * 0.95, headY - 4 * s);
      c.quadraticCurveTo(-2 * s, headY - headR * 2.2, -headR * 1.25, headY - 8 * s + flop);
      c.lineTo(headR * 0.95, headY - 4 * s);
      c.closePath();
      c.fill();

      // White fluffy trim & pom-pom
      c.fillStyle = '#f8fafc';
      roundRectPath(c, -headR * 1.05, headY - 7 * s, headR * 2.1, 4.2 * s, 2.2 * s);
      c.fill();
      c.beginPath();
      c.arc(-headR * 1.28, headY - 8 * s + flop, 3.2 * s, 0, Math.PI * 2);
      c.fill();
    } else if (hat === 'antlers') {
      // Cute reindeer antlers + tiny red holly berry
      c.strokeStyle = '#78350f';
      c.lineWidth = 2.2 * s;
      c.lineCap = 'round';
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(side * 4 * s, headY - headR * 0.82);
        c.lineTo(side * 7.5 * s, headY - headR * 1.72);
        c.moveTo(side * 5.8 * s, headY - headR * 1.3);
        c.lineTo(side * 10.5 * s, headY - headR * 1.5);
        c.moveTo(side * 6.2 * s, headY - headR * 1.45);
        c.lineTo(side * 3.8 * s, headY - headR * 1.82);
        c.stroke();
      }
      c.fillStyle = '#dc2626';
      c.beginPath();
      c.arc(1 * s, headY - headR * 0.9, 2.2 * s, 0, Math.PI * 2);
      c.fill();
    } else if (hat === 'earmuffs') {
      // Winter headband + cozy earmuffs
      c.strokeStyle = '#dc2626';
      c.lineWidth = 2.4 * s;
      c.beginPath();
      c.arc(0, headY - 1 * s, headR * 1.04, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();

      c.fillStyle = trimColor || '#fde68a';
      c.beginPath();
      c.arc(-headR * 0.98, headY, 3.6 * s, 0, Math.PI * 2);
      c.arc(headR * 0.92, headY, 3.2 * s, 0, Math.PI * 2);
      c.fill();
    } else {
      // Striped winter beanie with fluffy pom-pom
      c.fillStyle = '#0f172a';
      c.beginPath();
      c.arc(0, headY - 4 * s, headR * 0.96, Math.PI, Math.PI * 2);
      c.fill();
      c.fillStyle = trimColor || '#38bdf8';
      c.fillRect(-headR * 0.9, headY - 9 * s, headR * 1.8, 3 * s);
      c.fillStyle = '#f8fafc';
      roundRectPath(c, -headR * 1.02, headY - 6.8 * s, headR * 2.04, 3.8 * s, 1.8 * s);
      c.fill();
      c.beginPath();
      c.arc(0, headY - headR * 1.45, 3.3 * s, 0, Math.PI * 2);
      c.fill();
    }
  }

  // ---------- Anti-Overlap Floating Speech Bubbles ----------
  function formatCompactIdleText(actor) {
    if (actor?.strollState?.phase === 'at_bar') {
      return 'Refilling cocoa';
    }
    const raw = String(actor.agent.activity || '').trim().toLowerCase();
    if (raw.includes('mocha')) return 'Peppermint mocha';
    if (raw.includes('espresso')) return 'Hot espresso';
    if (raw.includes('cocoa')) return 'Hot cocoa';
    if (raw.includes('warm') || raw.includes('hearth') || raw.includes('fire')) return 'By the fire';
    if (raw.includes('wait')) return 'Waiting...';
    return actor.nearFire ? 'By the fire' : 'Hot cocoa';
  }

  function drawSpeechBubbles(c, bubbleItems, layout, hitboxes) {
    if (bubbleItems.length === 0) return;
    const s = layout.scale * (isProjector ? 1.08 : 1.0);
    const fontSize = Math.max(9, Math.round(10 * s));
    c.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;

    // Measure every bubble and clamp cleanly inside its own room zone
    const boxes = bubbleItems.map((item) => {
      const maxChars = item.isWorking ? (layout.isVertical ? 22 : 30) : 16;
      const text = truncateText(item.text, maxChars);
      const tw = c.measureText(text).width;
      const bw = tw + 14;
      const bh = fontSize + 9;
      const zoneMinX = item.isWorking ? layout.stage.x + 6 : layout.coffee.x + 6;
      const zoneMaxX = item.isWorking
        ? layout.stage.x + layout.stage.w - bw - 6
        : layout.coffee.x + layout.coffee.w - bw - 6;
      const bx = Math.max(zoneMinX, Math.min(Math.max(zoneMinX, zoneMaxX), item.anchorX - bw * 0.5));
      const zoneMinY = item.isWorking ? layout.stage.y + 4 : layout.coffee.y + 4;
      const by = Math.max(zoneMinY, item.anchorY - bh - 6);
      return { ...item, text, x: bx, y: by, w: bw, h: bh };
    });

    // Sort left-to-right and stagger vertically when two bubbles collide horizontally
    boxes.sort((a, b) => a.x - b.x || a.y - b.y);
    const placed = [];
    for (const box of boxes) {
      // For non-hovered idle coffee-shop pills, avoid overlapping any neighboring character's head/badge
      if (!box.isWorking && !box.forceShow && Array.isArray(hitboxes)) {
        let overlapsNeighbor = false;
        for (const hb of hitboxes) {
          if (hb.id === box.actorId) continue;
          const ox = box.x < hb.x + hb.w + 4 && box.x + box.w + 4 > hb.x;
          const oy = box.y < hb.y + hb.h + 4 && box.y + box.h + 4 > hb.y;
          if (ox && oy) {
            overlapsNeighbor = true;
            break;
          }
        }
        if (overlapsNeighbor) continue;
      }

      let guard = 0;
      while (guard < 5) {
        let collided = false;
        for (const p of placed) {
          const overlapX = box.x < p.x + p.w + 4 && box.x + box.w + 4 > p.x;
          const overlapY = box.y < p.y + p.h + 4 && box.y + box.h + 4 > p.y;
          if (overlapX && overlapY) {
            box.y = Math.max(4, p.y - box.h - 5);
            collided = true;
          }
        }
        if (!collided) break;
        guard += 1;
      }
      placed.push(box);
    }

    // Draw placed bubbles
    for (const b of placed) {
      c.save();
      if (appState.sketchMode) {
        c.fillStyle = b.isGrilling
          ? '#fed7aa'
          : b.isWorking
            ? '#fef08a'
            : '#ffffff';
        roundRectPath(c, b.x, b.y, b.w, b.h, 8);
        c.fill();
        c.strokeStyle = b.isGrilling ? '#c2410c' : '#1e293b';
        c.lineWidth = b.isGrilling ? 1.8 : 1.4;
        c.stroke();

        const tailX = Math.max(b.x + 8, Math.min(b.x + b.w - 8, b.anchorX));
        c.fillStyle = b.isGrilling ? '#fed7aa' : b.isWorking ? '#fef08a' : '#ffffff';
        c.beginPath();
        c.moveTo(tailX - 4, b.y + b.h - 0.5);
        c.lineTo(tailX + 4, b.y + b.h - 0.5);
        c.lineTo(tailX, b.y + b.h + 5);
        c.closePath();
        c.fill();

        c.fillStyle = '#1e293b';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(b.text, b.x + b.w * 0.5, b.y + b.h * 0.52);
      } else {
        c.fillStyle = b.isGrilling
          ? 'rgba(255, 247, 237, 0.98)'
          : b.isWorking
            ? 'rgba(255, 251, 235, 0.96)'
            : 'rgba(15, 23, 42, 0.84)';
        roundRectPath(c, b.x, b.y, b.w, b.h, 8);
        c.fill();
        c.strokeStyle = b.isGrilling
          ? '#ea580c'
          : b.isWorking
            ? '#f59e0b'
            : 'rgba(251, 146, 60, 0.45)';
        c.lineWidth = b.isGrilling ? 1.8 : b.isWorking ? 1.5 : 1;
        c.stroke();

        // Subtle pointer tail
        const tailX = Math.max(b.x + 8, Math.min(b.x + b.w - 8, b.anchorX));
        c.fillStyle = b.isWorking ? 'rgba(255, 251, 235, 0.96)' : 'rgba(15, 23, 42, 0.84)';
        c.beginPath();
        c.moveTo(tailX - 4, b.y + b.h - 0.5);
        c.lineTo(tailX + 4, b.y + b.h - 0.5);
        c.lineTo(tailX, b.y + b.h + 5);
        c.closePath();
        c.fill();

        c.fillStyle = b.isWorking ? '#1e293b' : '#fde68a';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(b.text, b.x + b.w * 0.5, b.y + b.h * 0.52);
      }
      c.restore();
    }
  }

  // ---------- Particle Updates & Foreground Rendering ----------
  function updateParticles(dt) {
    for (const f of windowSnow) {
      f.v = (f.v + f.speed * dt) % 1;
      f.u = (f.u + f.drift * dt + 1) % 1;
    }

    if (appState.snowEnabled) {
      for (const f of ambientSnow) {
        f.v = (f.v + f.speed * dt) % 1;
      }
    }

    for (let i = 0; i < fireEmbers.length; i += 1) {
      const e = fireEmbers[i];
      e.life += e.speed * dt;
      if (e.life >= 1) {
        fireEmbers[i] = createEmber(0);
      }
    }

    for (const s of espressoSteam) {
      s.life = (s.life + s.speed * dt) % 1;
    }

    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const p = confetti[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        confetti.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 175 * dt; // gentle festive gravity
      p.vx *= 0.985;
      p.rot += p.vrot * dt;
    }
  }

  function drawForegroundEffects(c, layout, time) {
    // 1. Confetti & golden star sparkles
    for (const p of confetti) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.globalAlpha = alpha;
      c.fillStyle = p.color;
      if (p.star) {
        drawStar(c, 0, 0, p.size * 1.15, p.size * 0.48, 4);
        c.fill();
      } else {
        c.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      }
      c.restore();
    }

    // 2. Gentle Ambient Foreground Snow (when Snow toggle is ON)
    if (appState.snowEnabled) {
      c.save();
      for (const f of ambientSnow) {
        const fx = ((f.u + Math.sin(time * f.sway + f.phase) * 0.015 + 1) % 1) * layout.w;
        const fy = f.v * layout.h;
        c.fillStyle = appState.sketchMode
          ? `rgba(56, 189, 248, ${Math.min(0.68, f.alpha + 0.18)})`
          : `rgba(241, 245, 249, ${f.alpha})`;
        c.beginPath();
        c.arc(fx, fy, f.r, 0, Math.PI * 2);
        c.fill();
        if (appState.sketchMode) {
          c.strokeStyle = `rgba(30, 41, 59, ${f.alpha * 0.65})`;
          c.lineWidth = 0.7;
          c.stroke();
        }
      }
      c.restore();
    }
  }

  // ---------- Main 60 FPS Render Loop ----------
  let lastFrameMs = performance.now();
  let lastDemoSyncMs = 0;

  function renderFrame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    appState.time += dt;

    if (appState.demoMode) {
      appState.demoElapsed += dt;
      if (nowMs - lastDemoSyncMs >= 160) {
        lastDemoSyncMs = nowMs;
        applyStateToUI(buildDemoState(appState.demoElapsed));
      }
    }

    updateParticles(dt);
    updateActors(dt);

    const layout = appState.layout;
    if (layout) {
      const state = appState.activeState || appState.liveData;
      const activeStageId = state.currentStage || 'ideate';
      const workingStages = new Set();
      const grillingStages = new Set();
      const completedStages = new Set();
      const stageVisualById = {};
      for (const st of STAGES) {
        const vis = getStageVisualState(state, st.id);
        stageVisualById[st.id] = vis;
        if (vis.isDone) completedStages.add(st.id);
      }
      for (const actor of actors.values()) {
        if (isOnStageStatus(actor.agent.status)) {
          const st = actor.agent.stage || activeStageId;
          workingStages.add(st);
          if (actor.agent.status === 'grilling') {
            grillingStages.add(st);
          }
        }
      }

      // Step 6 fps hand-drawn line boil seed when Sketch Mode is active
      if (appState.sketchMode && sketchBoilEl) {
        const boilSeed = 1 + (Math.floor(appState.time * 6) % 12);
        if (boilSeed !== appState.lastBoilSeed) {
          appState.lastBoilSeed = boilSeed;
          sketchBoilEl.setAttribute('seed', String(boilSeed));
        }
      }

      const activeCtx = appState.sketchMode ? sketchCtx : ctx;
      setSketchOutlines(activeCtx, true);

      activeCtx.save();
      activeCtx.setTransform(appState.dpr, 0, 0, appState.dpr, 0, 0);
      activeCtx.clearRect(0, 0, layout.w, layout.h);

      // Draw both festive zones (each strictly clipped to its own room) + connecting doorway
      drawWorkshopStage(activeCtx, layout, appState.time, activeStageId, workingStages, grillingStages, completedStages);
      lastTokenPosterHitbox = drawTokenPoster(
        activeCtx,
        layout,
        state,
        appState.time,
        appState.selectedTokenPoster,
        appState.hoveredTokenPoster
      );
      lastServerHitboxes = drawLocalServerRack(
        activeCtx,
        layout,
        getActiveLocalServers(state),
        appState.time,
        appState.selectedServerId,
        appState.hoveredServerId
      );
      drawCoffeeShop(activeCtx, layout, appState.time);
      drawConnectingDoorway(activeCtx, layout);

      const hitboxes = [];
      const bubbles = [];
      const allActors = Array.from(actors.values());
      const s = layout.scale * (isProjector ? 1.08 : 1.0);

      // Partition stationary desk workers vs walking/coffee-shop actors for crisp 2.5D desk depth layering
      const deskWorkersByStage = { ideate: [], plan: [], build: [], e2e: [], deck: [] };
      const freeActors = [];
      for (const actor of allActors) {
        if (isOnStageStatus(actor.agent.status) && !actor.isWalking) {
          const stId = STAGE_MAP[actor.agent.stage] ? actor.agent.stage : 'build';
          deskWorkersByStage[stId].push(actor);
        } else {
          freeActors.push(actor);
        }
      }

      // Draw clickable rolling architecture studio whiteboard in the workshop work area
      lastWhiteboardHitbox = drawArchitectureWhiteboard(
        activeCtx,
        layout,
        appState.time,
        appState.hoveredWhiteboard,
        appState.whiteboardOpen
      );

      // Render stage desks row by row: workers behind desk -> desk & desk label in front -> staggered worker name pills
      const deskRows = [
        [STAGES[0], STAGES[1], STAGES[2]],
        [STAGES[3], STAGES[4]],
      ];

      for (const row of deskRows) {
        // 1. Workers standing behind this row's desks
        const rowWorkers = [];
        for (const st of row) {
          for (const actor of deskWorkersByStage[st.id]) {
            const isSel = actor.id === appState.selectedAgentId || isAgentConversationOpen(actor.agent);
            const isHov = actor.id === appState.hoveredAgentId;
            const hb = drawCharacter(activeCtx, actor, layout, appState.time, isSel, isHov, true);
            hitboxes.push(hb);
            rowWorkers.push({ actor, hb, desk: layout.desks[st.id], isSel });
            if (actor.agent.activity) {
              bubbles.push({
                actorId: actor.id,
                anchorX: hb.bubbleAnchorX,
                anchorY: hb.bubbleAnchorY,
                text: actor.agent.activity,
                isWorking: true,
                isGrilling: actor.agent.status === 'grilling',
                forceShow: true,
              });
            }
          }
        }

        // 2. Workstations + crisp desk label pills in front of workers' lower torso/legs
        for (const st of row) {
          const desk = layout.desks[st.id];
          const isGrilling = grillingStages.has(st.id);
          const stageVisual = stageVisualById[st.id] || {};
          const isActive = workingStages.has(st.id) || isGrilling || (st.id === activeStageId && !stageVisual.isDone);
          const stMeta = getStageMeta(state, st.id);
          drawWorkstation(activeCtx, st.id, stMeta.deskLabel, desk.x, desk.y, desk.w, layout.scale, isActive, appState.time, isGrilling, stageVisual);
        }

        // 3. Staggered worker name badge pills cleanly below the desk label (0 overlap even with 3 swarm builders!)
        for (const item of rowWorkers) {
          const { actor, desk, isSel } = item;
          const label = actor.agent.displayName || actor.agent.name || actor.id;
          const staggerRow = actor.deskSlotCount > 1 && actor.deskSlotIndex % 2 === 1 ? 14 * s : 0;
          const pillY = desk.y + 28 * layout.scale + staggerRow;
          drawNamePill(activeCtx, actor.x, pillY, label, s, true, isSel, layout.stage.x + 4, layout.stage.x + layout.stage.w - 4);
        }
      }

      // Render walking characters and Coffee Shop idle regulars in natural Y depth order
      freeActors.sort((a, b) => a.y - b.y);
      const idleSorted = freeActors.filter((ac) => !isOnStageStatus(ac.agent.status) && !ac.isWalking);
      const featuredIdleId =
        idleSorted.length > 0
          ? idleSorted[Math.floor(appState.time / 5.5) % idleSorted.length].id
          : null;

      for (const actor of freeActors) {
        const isSel = actor.id === appState.selectedAgentId || isAgentConversationOpen(actor.agent);
        const isHov = actor.id === appState.hoveredAgentId;
        const hb = drawCharacter(activeCtx, actor, layout, appState.time, isSel, isHov, false);
        hitboxes.push(hb);

        if (!actor.isWalking && (isHov || isSel || actor.id === featuredIdleId)) {
          bubbles.push({
            actorId: actor.id,
            anchorX: hb.bubbleAnchorX,
            anchorY: hb.bubbleAnchorY,
            text: formatCompactIdleText(actor),
            isWorking: false,
            forceShow: isHov || isSel,
          });
        }
      }

      lastRenderedHitboxes = hitboxes;

      // Draw anti-overlap speech bubbles on top of characters
      drawSpeechBubbles(activeCtx, bubbles, layout, hitboxes);

      // Draw confetti & falling winter snow (using base ctx to avoid double-outlining particles)
      drawForegroundEffects(ctx, layout, appState.time);

      activeCtx.restore();
    }

    requestAnimationFrame(renderFrame);
  }

  // ---------- Canvas DPR Sizing & ResizeObserver ----------
  function resizeCanvas() {
    const rect = viewport.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(100, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    if (w === appState.width && h === appState.height && dpr === appState.dpr && appState.layout) {
      return;
    }

    appState.width = w;
    appState.height = h;
    appState.dpr = dpr;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    appState.layout = computeLayout(w, h);
    snapActorsToResizedLayout();
  }

  // ---------- Pointer Hit-Testing & Controls ----------
  function getCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ev.clientX - rect.left,
      y: ev.clientY - rect.top,
    };
  }

  function findHitActor(x, y) {
    // Search top-to-bottom (reverse paint order)
    for (let i = lastRenderedHitboxes.length - 1; i >= 0; i -= 1) {
      const hb = lastRenderedHitboxes[i];
      if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) {
        return hb.id;
      }
    }
    return null;
  }

  function findHitServer(x, y) {
    for (let i = lastServerHitboxes.length - 1; i >= 0; i -= 1) {
      const hb = lastServerHitboxes[i];
      if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) {
        return hb.id;
      }
    }
    return null;
  }

  function isHitTokenPoster(x, y) {
    const hb = lastTokenPosterHitbox;
    if (!hb) return false;
    return x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h;
  }

  function isHitWhiteboard(x, y) {
    const hb = lastWhiteboardHitbox;
    if (!hb) return false;
    return x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h;
  }

  canvas.addEventListener('pointermove', (ev) => {
    const pt = getCanvasCoords(ev);
    const hitId = findHitActor(pt.x, pt.y);
    const hitWb = !hitId && isHitWhiteboard(pt.x, pt.y);
    const hitServerId = hitId || hitWb ? null : findHitServer(pt.x, pt.y);
    const hitPoster = !hitId && !hitWb && !hitServerId && isHitTokenPoster(pt.x, pt.y);
    appState.hoveredAgentId = hitId;
    appState.hoveredWhiteboard = hitWb;
    appState.hoveredServerId = hitServerId;
    appState.hoveredTokenPoster = hitPoster;
    canvas.style.cursor = hitId || hitWb || hitServerId || hitPoster ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerleave', () => {
    appState.hoveredAgentId = null;
    appState.hoveredWhiteboard = false;
    appState.hoveredServerId = null;
    appState.hoveredTokenPoster = false;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('click', (ev) => {
    const pt = getCanvasCoords(ev);
    const hitId = findHitActor(pt.x, pt.y);
    if (hitId) {
      if (ev.altKey || ev.shiftKey) {
        openInspectDrawer(hitId);
      } else {
        openAgentConversation(hitId);
      }
      return;
    }
    if (isHitWhiteboard(pt.x, pt.y)) {
      openWhiteboardModal();
      return;
    }
    const hitServerId = findHitServer(pt.x, pt.y);
    if (hitServerId) {
      if ((ev.shiftKey || ev.altKey) && hitServerId !== '__standby__') {
        const srv = getActiveLocalServers().find((s) => s.id === hitServerId);
        if (srv?.url) {
          window.open(srv.url, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      openServerInspectDrawer(hitServerId);
      return;
    }
    if (isHitTokenPoster(pt.x, pt.y)) {
      openTokenPosterDrawer();
      return;
    }
    closeInspectDrawer();
  });

  canvas.addEventListener('contextmenu', (ev) => {
    const pt = getCanvasCoords(ev);
    const hitId = findHitActor(pt.x, pt.y);
    if (hitId) {
      ev.preventDefault();
      openInspectDrawer(hitId);
      return;
    }
    if (isHitWhiteboard(pt.x, pt.y)) {
      ev.preventDefault();
      openWhiteboardModal();
      return;
    }
    const hitServerId = findHitServer(pt.x, pt.y);
    if (hitServerId) {
      ev.preventDefault();
      openServerInspectDrawer(hitServerId);
      return;
    }
    if (isHitTokenPoster(pt.x, pt.y)) {
      ev.preventDefault();
      openTokenPosterDrawer();
    }
  });

  if (whiteboardModalEl) {
    whiteboardModalEl.addEventListener('click', (ev) => {
      if (ev.target === whiteboardModalEl) {
        closeWhiteboardModal();
      }
    });
    whiteboardModalEl.addEventListener('close', () => {
      appState.whiteboardOpen = false;
    });
  }
  if (whiteboardModalCloseEl) {
    whiteboardModalCloseEl.addEventListener('click', closeWhiteboardModal);
  }
  if (vsmProgressPillEl) {
    vsmProgressPillEl.addEventListener('click', () => {
      if (appState.vsmOpen) {
        closeVsmModal();
      } else {
        openVsmModal();
      }
    });
  }
  if (vsmModalEl) {
    vsmModalEl.addEventListener('click', (ev) => {
      if (ev.target === vsmModalEl) {
        closeVsmModal();
      }
    });
    vsmModalEl.addEventListener('close', () => {
      appState.vsmOpen = false;
    });
  }
  if (vsmModalCloseEl) {
    vsmModalCloseEl.addEventListener('click', closeVsmModal);
  }
  if (vsmPaperToggleEl) {
    vsmPaperToggleEl.addEventListener('click', () => {
      appState.vsmSimulatePaper = !appState.vsmSimulatePaper;
      if (appState.latestValueStream) {
        renderVsmModal(appState.latestValueStream);
        if (vsmProgressPillEl) {
          const eff = computeEffectiveVsm(appState.latestValueStream, appState.vsmSimulatePaper);
          vsmProgressPillEl.textContent = `VSM · ${eff.asIsTouch}m→${eff.toBeTouch}m · ${eff.asIsWait}d→${eff.toBeWait}d`;
        }
      }
    });
  }
  if (btnWbZoomIn) {
    btnWbZoomIn.addEventListener('click', () => stepWhiteboardZoom(1));
  }
  if (btnWbZoomOut) {
    btnWbZoomOut.addEventListener('click', () => stepWhiteboardZoom(-1));
  }
  if (btnWbZoomReset) {
    btnWbZoomReset.addEventListener('click', () => {
      appState.whiteboardZoom = 1;
      applyWhiteboardZoom();
    });
  }
  if (whiteboardModalImgEl) {
    whiteboardModalImgEl.addEventListener('click', () => {
      appState.whiteboardZoom = appState.whiteboardZoom > 1.01 ? 1 : 1.65;
      applyWhiteboardZoom();
    });
    whiteboardModalImgEl.addEventListener('load', () => {
      applyWhiteboardZoom();
    });
  }

  drawerCloseEl.addEventListener('click', closeInspectDrawer);
  if (sliceProgressPillEl) {
    sliceProgressPillEl.addEventListener('click', () => {
      if (appState.selectedSlicePlan && !drawerEl.hidden) {
        closeInspectDrawer();
      } else {
        openSlicePlanDrawer();
      }
    });
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (appState.whiteboardOpen) {
        closeWhiteboardModal();
      }
      if (appState.vsmOpen) {
        closeVsmModal();
      }
      closeInspectDrawer();
      if (projectFilterPopoverEl && !projectFilterPopoverEl.hidden) {
        setFilterPopoverOpen(false);
      }
    }
  });

  document.addEventListener('click', (ev) => {
    if (
      projectFilterPopoverEl &&
      !projectFilterPopoverEl.hidden &&
      projectPinWrapEl &&
      !projectPinWrapEl.contains(ev.target)
    ) {
      setFilterPopoverOpen(false);
    }
  });

  if (btnProjectFilter && projectFilterPopoverEl) {
    btnProjectFilter.addEventListener('click', () => {
      const opening = projectFilterPopoverEl.hidden;
      setFilterPopoverOpen(opening);
    });
  }

  if (btnFilterAll) {
    btnFilterAll.addEventListener('click', async () => {
      await applyProjectFilter('all', []);
      setFilterPopoverOpen(false);
    });
  }

  if (pinPathBarEl && pinPathInputEl) {
    pinPathBarEl.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const val = pinPathInputEl.value.trim();
      if (!val) {
        if (pinPathErrorEl) {
          pinPathErrorEl.textContent = 'Enter a project name (e.g. vibe-testing) or folder path.';
          pinPathErrorEl.hidden = false;
        }
        return;
      }
      const res = await applyProjectFilter('selected', [val]);
      if (res && res.ok) {
        pinPathInputEl.value = '';
        if (pinPathErrorEl) pinPathErrorEl.hidden = true;
        setFilterPopoverOpen(false);
      } else if (pinPathErrorEl) {
        pinPathErrorEl.textContent = (res && res.error) || 'Could not filter to project.';
        pinPathErrorEl.hidden = false;
      }
    });
  }

  if (btnFilterAdd && pinPathInputEl) {
    btnFilterAdd.addEventListener('click', async () => {
      const val = pinPathInputEl.value.trim();
      if (!val) {
        if (pinPathErrorEl) {
          pinPathErrorEl.textContent = 'Enter a project name (e.g. vibe-testing) or folder path.';
          pinPathErrorEl.hidden = false;
        }
        return;
      }
      const existing =
        appState.liveData.filterMode === 'selected'
          ? [...appState.liveData.selectedProjects]
          : [];
      existing.push(val);
      const res = await applyProjectFilter('selected', existing);
      if (res && res.ok) {
        pinPathInputEl.value = '';
        if (pinPathErrorEl) pinPathErrorEl.hidden = true;
      } else if (pinPathErrorEl) {
        pinPathErrorEl.textContent = (res && res.error) || 'Could not add project to filter.';
        pinPathErrorEl.hidden = false;
      }
    });
  }

  btnOpenConv.addEventListener('click', () => {
    if (!appState.selectedAgentId) return;
    openAgentConversation(appState.selectedAgentId, { force: true });
  });

  if (btnCloseConv) {
    btnCloseConv.addEventListener('click', () => {
      closeActiveConversation();
    });
  }

  if (btnCloseChatTop) {
    btnCloseChatTop.addEventListener('click', () => {
      closeActiveConversation();
    });
  }

  if (btnCopyServer) {
    btnCopyServer.addEventListener('click', async () => {
      const url = btnCopyServer.dataset.copyUrl || '';
      if (!url) return;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(url);
        }
        btnCopyServer.textContent = 'Copied!';
        setTimeout(() => {
          if (btnCopyServer && btnCopyServer.textContent === 'Copied!') {
            btnCopyServer.textContent = 'Copy URL';
          }
        }, 1200);
      } catch {
        btnCopyServer.textContent = url;
      }
    });
  }

  function formatStopwatch(ms) {
    const totalSecs = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function renderStopwatch() {
    if (!stopwatchTimeEl) return;
    const now = performance.now();
    const totalMs = appState.stopwatchRunning
      ? appState.stopwatchElapsedMs + (now - appState.stopwatchLastTickMs)
      : appState.stopwatchElapsedMs;
    stopwatchTimeEl.textContent = formatStopwatch(totalMs);
    if (btnStopwatch) {
      btnStopwatch.classList.toggle('is-active', appState.stopwatchRunning);
      btnStopwatch.setAttribute('aria-pressed', String(appState.stopwatchRunning));
      btnStopwatch.title = appState.stopwatchRunning
        ? 'Pause manual stopwatch'
        : 'Start manual stopwatch';
    }
  }

  setInterval(() => {
    if (appState.stopwatchRunning) renderStopwatch();
  }, 500);

  if (btnStopwatch) {
    btnStopwatch.addEventListener('click', () => {
      const now = performance.now();
      if (appState.stopwatchRunning) {
        appState.stopwatchElapsedMs += now - appState.stopwatchLastTickMs;
        appState.stopwatchRunning = false;
      } else {
        appState.stopwatchLastTickMs = now;
        appState.stopwatchRunning = true;
      }
      renderStopwatch();
    });
  }

  if (btnStopwatchReset) {
    btnStopwatchReset.addEventListener('click', () => {
      appState.stopwatchRunning = false;
      appState.stopwatchElapsedMs = 0;
      appState.stopwatchLastTickMs = 0;
      renderStopwatch();
    });
  }

  function syncToggleButtons() {
    btnDemo.classList.toggle('is-active', appState.demoMode);
    btnDemo.setAttribute('aria-pressed', String(appState.demoMode));

    btnStandby.classList.toggle('is-active', appState.showStandby);
    btnStandby.setAttribute('aria-pressed', String(appState.showStandby));

    btnSnow.classList.toggle('is-active', appState.snowEnabled);
    btnSnow.setAttribute('aria-pressed', String(appState.snowEnabled));

    if (btnSketch) {
      btnSketch.classList.toggle('is-active', appState.sketchMode);
      btnSketch.setAttribute('aria-pressed', String(appState.sketchMode));
    }
    document.body.classList.toggle('sketch-mode', appState.sketchMode);
    renderStopwatch();
  }

  btnDemo.addEventListener('click', () => {
    appState.demoMode = !appState.demoMode;
    appState.demoElapsed = 0;
    appState.lastDemoPhase = -1;
    syncToggleButtons();
    if (appState.demoMode) {
      applyStateToUI(buildDemoState(0));
    } else {
      applyStateToUI(appState.liveData);
    }
  });

  btnStandby.addEventListener('click', () => {
    appState.showStandby = !appState.showStandby;
    syncToggleButtons();
    if (appState.activeState) {
      applyStateToUI(appState.activeState);
    }
  });

  btnSnow.addEventListener('click', () => {
    appState.snowEnabled = !appState.snowEnabled;
    syncToggleButtons();
  });

  if (btnSketch) {
    btnSketch.addEventListener('click', () => {
      appState.sketchMode = !appState.sketchMode;
      try {
        window.localStorage.setItem(SKETCH_STORAGE_KEY, appState.sketchMode ? '1' : '0');
      } catch (_) {
        // Ignore storage errors in restricted contexts
      }
      syncToggleButtons();
    });
  }

  function getDefaultLogDrawerHeight(tall) {
    const isCompactWidth = window.innerWidth <= 680;
    if (tall) return isCompactWidth ? 224 : 256;
    return isCompactWidth ? 132 : 148;
  }

  function getLogDrawerBounds() {
    const shellH = appShellEl ? appShellEl.getBoundingClientRect().height : window.innerHeight;
    const topBarH = topBarEl ? topBarEl.getBoundingClientRect().height : 74;
    const tickerH = liveTickerBarEl ? liveTickerBarEl.getBoundingClientRect().height : 32;
    const handleH = dockResizeHandleEl ? dockResizeHandleEl.getBoundingClientRect().height : 10;
    const minStageH = Math.min(160, Math.max(110, Math.round(shellH * 0.22)));
    const maxH = Math.max(
      LOG_DRAWER_MIN_HEIGHT,
      Math.floor(shellH - topBarH - tickerH - handleH - minStageH)
    );
    return {
      min: LOG_DRAWER_MIN_HEIGHT,
      max: maxH,
    };
  }

  function isLogDrawerEffectivelyTall() {
    if (typeof appState.logsHeight === 'number' && Number.isFinite(appState.logsHeight)) {
      return appState.logsHeight >= LOG_DRAWER_TALL_THRESHOLD;
    }
    return appState.logsTall;
  }

  function persistLogDockState() {
    try {
      window.localStorage.setItem(LOGS_OPEN_STORAGE_KEY, appState.logsOpen ? '1' : '0');
      window.localStorage.setItem(LOGS_TALL_STORAGE_KEY, appState.logsTall ? '1' : '0');
      if (typeof appState.logsHeight === 'number' && Number.isFinite(appState.logsHeight)) {
        window.localStorage.setItem(LOGS_HEIGHT_STORAGE_KEY, String(Math.round(appState.logsHeight)));
      } else {
        window.localStorage.removeItem(LOGS_HEIGHT_STORAGE_KEY);
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  function applyLogDrawerHeightStyle() {
    if (!activityDockEl) return;
    const bounds = getLogDrawerBounds();
    let activeHeight = 0;

    if (appState.logsOpen) {
      if (typeof appState.logsHeight === 'number' && Number.isFinite(appState.logsHeight)) {
        const clamped = Math.max(bounds.min, Math.min(bounds.max, Math.round(appState.logsHeight)));
        activityDockEl.style.setProperty('--log-drawer-custom-height', `${clamped}px`);
        activeHeight = clamped;
      } else {
        const preset = getDefaultLogDrawerHeight(appState.logsTall);
        if (preset > bounds.max) {
          activityDockEl.style.setProperty('--log-drawer-custom-height', `${bounds.max}px`);
          activeHeight = bounds.max;
        } else {
          activityDockEl.style.removeProperty('--log-drawer-custom-height');
          activeHeight = preset;
        }
      }
    }

    if (dockResizeHandleEl) {
      dockResizeHandleEl.setAttribute('aria-valuemin', '0');
      dockResizeHandleEl.setAttribute('aria-valuemax', String(bounds.max));
      dockResizeHandleEl.setAttribute('aria-valuenow', String(activeHeight));
    }
  }

  function syncLogDockUI() {
    if (!activityDockEl) return;
    const effectiveTall = isLogDrawerEffectivelyTall();
    activityDockEl.classList.toggle('is-collapsed', !appState.logsOpen);
    activityDockEl.classList.toggle('is-tall', appState.logsOpen && effectiveTall);
    applyLogDrawerHeightStyle();
    if (btnLogToggle) {
      btnLogToggle.setAttribute('aria-expanded', String(appState.logsOpen));
    }
    if (btnLogSize) {
      btnLogSize.classList.toggle('is-active', effectiveTall);
      btnLogSize.setAttribute('aria-pressed', String(effectiveTall));
      btnLogSize.textContent = effectiveTall ? 'Compact' : 'Tall';
    }
    for (const tabBtn of logTabEls) {
      const isActive = tabBtn.getAttribute('data-log-tab') === appState.logTab;
      tabBtn.classList.toggle('is-active', isActive);
      tabBtn.setAttribute('aria-selected', String(isActive));
    }
    appState.lastLogRenderKey = '';
    if (appState.activeState) {
      const doneCount = STAGES.filter((s) => getStageVisualState(appState.activeState, s.id).isDone).length;
      renderActivityLog(appState.activeState, doneCount);
    }
    requestAnimationFrame(resizeCanvas);
  }

  function toggleLogsOpen() {
    appState.logsOpen = !appState.logsOpen;
    persistLogDockState();
    syncLogDockUI();
  }

  if (btnLogToggle) {
    btnLogToggle.addEventListener('click', (ev) => {
      ev.stopPropagation();
      toggleLogsOpen();
    });
  }

  if (liveTickerBarEl) {
    liveTickerBarEl.addEventListener('click', () => {
      toggleLogsOpen();
    });
  }

  if (btnLogSize) {
    btnLogSize.addEventListener('click', () => {
      const currentlyTall = isLogDrawerEffectivelyTall();
      appState.logsTall = !currentlyTall;
      appState.logsHeight = null;
      if (!appState.logsOpen) {
        appState.logsOpen = true;
      }
      persistLogDockState();
      syncLogDockUI();
    });
  }

  if (dockResizeHandleEl && activityDockEl) {
    let dragState = null;

    const finishDockDrag = (ev, cancelled) => {
      if (!dragState) return;
      const state = dragState;
      dragState = null;
      appState.isResizingDock = false;
      activityDockEl.classList.remove('is-resizing');
      document.body.classList.remove('is-resizing-dock');
      if (ev && typeof ev.pointerId === 'number') {
        try {
          if (dockResizeHandleEl.hasPointerCapture(ev.pointerId)) {
            dockResizeHandleEl.releasePointerCapture(ev.pointerId);
          }
        } catch (_) {
          // Ignore pointer capture release errors
        }
      }
      if (cancelled) {
        appState.logsOpen = state.initialOpen;
        appState.logsHeight = state.initialCustomHeight;
        appState.logsTall = state.initialTall;
        syncLogDockUI();
        return;
      }
      if (state.moved) {
        if (!appState.logsOpen) {
          // Preserve pre-drag open height so clicking Logs later restores cleanly
          appState.logsHeight = state.initialCustomHeight;
          appState.logsTall = state.initialTall;
        }
        persistLogDockState();
        syncLogDockUI();
      }
    };

    dockResizeHandleEl.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault();
      const bounds = getLogDrawerBounds();
      const currentDrawerH =
        appState.logsOpen && activityLogDrawerEl
          ? activityLogDrawerEl.getBoundingClientRect().height
          : 0;
      dragState = {
        pointerId: ev.pointerId,
        startY: ev.clientY,
        startHeight: currentDrawerH,
        initialOpen: appState.logsOpen,
        initialCustomHeight: appState.logsHeight,
        initialTall: appState.logsTall,
        min: bounds.min,
        max: bounds.max,
        moved: false,
      };
      appState.isResizingDock = true;
      activityDockEl.classList.add('is-resizing');
      document.body.classList.add('is-resizing-dock');
      try {
        dockResizeHandleEl.setPointerCapture(ev.pointerId);
      } catch (_) {
        // Synthetic events may not have an active pointer to capture
      }
    });

    window.addEventListener('pointermove', (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      const deltaY = dragState.startY - ev.clientY;
      if (!dragState.moved && Math.abs(deltaY) < 3) return;
      dragState.moved = true;

      const rawHeight = dragState.startHeight + deltaY;

      if (!dragState.initialOpen && !appState.logsOpen && rawHeight < LOG_DRAWER_EXPAND_THRESHOLD) {
        return;
      }

      if (rawHeight < LOG_DRAWER_COLLAPSE_THRESHOLD) {
        if (appState.logsOpen) {
          appState.logsOpen = false;
          activityDockEl.classList.add('is-collapsed');
          if (btnLogToggle) btnLogToggle.setAttribute('aria-expanded', 'false');
          dockResizeHandleEl.setAttribute('aria-valuenow', '0');
          resizeCanvas();
        }
        return;
      }

      const clamped = Math.max(dragState.min, Math.min(dragState.max, Math.round(rawHeight)));
      const wasClosed = !appState.logsOpen;
      appState.logsOpen = true;
      appState.logsHeight = clamped;
      appState.logsTall = clamped >= LOG_DRAWER_TALL_THRESHOLD;

      activityDockEl.classList.remove('is-collapsed');
      activityDockEl.classList.toggle('is-tall', appState.logsTall);
      activityDockEl.style.setProperty('--log-drawer-custom-height', `${clamped}px`);
      dockResizeHandleEl.setAttribute('aria-valuenow', String(clamped));
      if (btnLogToggle) btnLogToggle.setAttribute('aria-expanded', 'true');
      if (btnLogSize) {
        btnLogSize.classList.toggle('is-active', appState.logsTall);
        btnLogSize.setAttribute('aria-pressed', String(appState.logsTall));
        btnLogSize.textContent = appState.logsTall ? 'Compact' : 'Tall';
      }
      if (wasClosed && appState.activeState) {
        appState.lastLogRenderKey = '';
        const doneCount = STAGES.filter((s) => getStageVisualState(appState.activeState, s.id).isDone).length;
        renderActivityLog(appState.activeState, doneCount);
      }
      resizeCanvas();
    });

    window.addEventListener('pointerup', (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      finishDockDrag(ev, false);
    });

    window.addEventListener('pointercancel', (ev) => {
      if (!dragState || ev.pointerId !== dragState.pointerId) return;
      finishDockDrag(ev, true);
    });

    window.addEventListener('keydown', (ev) => {
      if (dragState && ev.key === 'Escape') {
        ev.preventDefault();
        finishDockDrag(null, true);
      }
    });

    dockResizeHandleEl.addEventListener('dblclick', (ev) => {
      ev.preventDefault();
      appState.logsOpen = true;
      appState.logsHeight = null;
      appState.logsTall = false;
      persistLogDockState();
      syncLogDockUI();
    });

    dockResizeHandleEl.addEventListener('keydown', (ev) => {
      const bounds = getLogDrawerBounds();
      const currentH =
        appState.logsOpen && activityLogDrawerEl
          ? Math.round(activityLogDrawerEl.getBoundingClientRect().height)
          : 0;
      const step = ev.shiftKey ? 64 : 24;

      if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const nextH = appState.logsOpen
          ? Math.min(bounds.max, currentH + step)
          : Math.min(bounds.max, Math.max(bounds.min, getDefaultLogDrawerHeight(false)));
        appState.logsOpen = true;
        appState.logsHeight = nextH;
        appState.logsTall = nextH >= LOG_DRAWER_TALL_THRESHOLD;
        persistLogDockState();
        syncLogDockUI();
      } else if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (!appState.logsOpen) return;
        const nextH = currentH - step;
        if (nextH < bounds.min) {
          appState.logsOpen = false;
        } else {
          appState.logsHeight = nextH;
          appState.logsTall = nextH >= LOG_DRAWER_TALL_THRESHOLD;
        }
        persistLogDockState();
        syncLogDockUI();
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        appState.logsOpen = true;
        appState.logsHeight = bounds.max;
        appState.logsTall = bounds.max >= LOG_DRAWER_TALL_THRESHOLD;
        persistLogDockState();
        syncLogDockUI();
      } else if (ev.key === 'End') {
        ev.preventDefault();
        appState.logsOpen = false;
        persistLogDockState();
        syncLogDockUI();
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        appState.logsOpen = true;
        appState.logsHeight = null;
        appState.logsTall = false;
        persistLogDockState();
        syncLogDockUI();
      }
    });
  }

  for (const tabBtn of logTabEls) {
    tabBtn.addEventListener('click', () => {
      const nextTab = tabBtn.getAttribute('data-log-tab') || 'all';
      if (nextTab === appState.logTab) return;
      appState.logTab = nextTab;
      syncLogDockUI();
    });
  }

  // ---------- Boot Sequence ----------
  initStaticParticles();
  syncToggleButtons();
  syncLogDockUI();
  resizeCanvas();

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(viewport);
  }
  window.addEventListener('resize', () => {
    applyLogDrawerHeightStyle();
    resizeCanvas();
  });

  if (appState.demoMode) {
    applyStateToUI(buildDemoState(0));
  } else {
    applyStateToUI(appState.liveData);
  }

  // Start live polling every 1200ms
  pollLiveState();
  setInterval(pollLiveState, 1200);

  requestAnimationFrame(renderFrame);
})();
