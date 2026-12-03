(() => {
  'use strict';

  // ---------- Constants & Stage Metadata ----------
  const STAGES = [
    { id: 'ideate', label: 'Ideate', deskLabel: '1. Ideate', index: 1 },
    { id: 'plan', label: 'Plan', deskLabel: '2. Plan', index: 2 },
    { id: 'build', label: 'Build', deskLabel: '3. Build', index: 3 },
    { id: 'e2e', label: 'E2E', deskLabel: '4. E2E QA', index: 4 },
    { id: 'deck', label: 'Deck', deskLabel: '5. Deck & Ship', index: 5 },
  ];

  const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));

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
      id: 'standby-cuj-researcher',
      conversationId: null,
      name: 'cuj-researcher',
      displayName: 'cuj-researcher',
      role: 'subagent',
      model: 'antigravity',
      stage: 'ideate',
      status: 'idle',
      activity: 'Warming hands by the open fire',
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
      activity: 'Sketching ADK napkins over hot cocoa',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-e2e-verifier',
      conversationId: null,
      name: 'e2e-verifier',
      displayName: 'e2e-verifier',
      role: 'subagent',
      model: 'antigravity',
      stage: 'e2e',
      status: 'idle',
      activity: 'Checking hot cocoa temperature',
      toolName: '',
      isStandby: true,
      lastSeenMs: 0,
    },
    {
      id: 'standby-deck-auditor',
      conversationId: null,
      name: 'deck-auditor',
      displayName: 'deck-auditor',
      role: 'subagent',
      model: 'antigravity',
      stage: 'deck',
      status: 'idle',
      activity: 'Polishing slide notes by the fire',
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
  const projectSelectEl = document.getElementById('project-select');
  const btnPinCustom = document.getElementById('btn-pin-custom');
  const pinPathBarEl = document.getElementById('pin-path-bar');
  const pinPathInputEl = document.getElementById('pin-path-input');
  const btnPinCancel = document.getElementById('btn-pin-cancel');
  const pinPathErrorEl = document.getElementById('pin-path-error');
  const swarmTagEl = document.getElementById('swarm-tag');
  const counterEl = document.getElementById('stage-counter');
  const stagePillsEl = document.getElementById('stage-pills');
  const btnDemo = document.getElementById('btn-demo');
  const btnStandby = document.getElementById('btn-standby');
  const btnSnow = document.getElementById('btn-snow');
  const btnSketch = document.getElementById('btn-sketch');
  const sketchBoilEl = document.getElementById('sketch-boil-turbulence');

  const tickerStageEl = document.getElementById('ticker-stage');
  const tickerAgentEl = document.getElementById('ticker-agent');
  const tickerTextEl = document.getElementById('ticker-text');
  const tickerTimeEl = document.getElementById('ticker-time');

  const drawerEl = document.getElementById('inspect-drawer');
  const drawerCloseEl = document.getElementById('drawer-close');
  const drawerAvatarEl = document.getElementById('drawer-avatar');
  const drawerNameEl = document.getElementById('drawer-name');
  const drawerRoleEl = document.getElementById('drawer-role');
  const drawerModelEl = document.getElementById('drawer-model');
  const drawerStatusEl = document.getElementById('drawer-status');
  const drawerStageEl = document.getElementById('drawer-stage');
  const drawerProjectEl = document.getElementById('drawer-project');
  const drawerActivityEl = document.getElementById('drawer-activity');
  const drawerToolEl = document.getElementById('drawer-tool');
  const drawerStepsEl = document.getElementById('drawer-steps');
  const btnOpenConv = document.getElementById('btn-open-conv');

  // ---------- URL Params & App State ----------
  const params = new URLSearchParams(window.location.search);
  const urlConv = params.get('conv') || '';
  const urlProject = (params.get('project') || '').trim();
  const isProjector = params.get('mode') === 'projector';
  if (isProjector) {
    document.body.classList.add('projector-mode');
  }

  const SKETCH_STORAGE_KEY = 'vibe-christmas-stage-sketch';
  const urlStyle = (params.get('style') || '').toLowerCase();
  let initialSketchMode = urlStyle === 'sketch';
  if (!urlStyle) {
    try {
      initialSketchMode = window.localStorage.getItem(SKETCH_STORAGE_KEY) === '1';
    } catch (_) {
      initialSketchMode = false;
    }
  }

  const appState = {
    demoMode: params.get('demo') === '1',
    showStandby: true,
    snowEnabled: true,
    sketchMode: initialSketchMode,
    projectOverride: urlProject,
    lastProjectListKey: '',
    lastBoilSeed: 1,
    demoElapsed: 0,
    lastDemoPhase: -1,
    lastDemoStage: 'ideate',
    liveData: {
      mode: 'standby',
      updatedAt: new Date().toISOString(),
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
      stages: STAGES,
      agents: DEFAULT_STANDBY_CREW,
      ticker: [],
    },
    activeState: null,
    selectedAgentId: null,
    hoveredAgentId: null,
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

  function getCharacterTraits(agent) {
    const key = (agent.name || agent.displayName || agent.id || 'agent').toLowerCase();
    const h = hashString(key);

    let sweater = '#3b82f6';
    let sweaterTrim = '#bfdbfe';
    let scarf = '#ef4444';
    let hat = 'beanie';

    if (agent.role === 'coordinator' || key.includes('coordinator')) {
      sweater = '#b91c1c';
      sweaterTrim = '#fbbf24';
      scarf = '#f59e0b';
      hat = 'white-hat';
    } else if (
      key.includes('cuj') ||
      key.includes('research') ||
      key.includes('arch') ||
      key.includes('plan')
    ) {
      const cyanVariant = h % 2 === 0;
      sweater = cyanVariant ? '#0f766e' : '#0284c7';
      sweaterTrim = '#99f6e4';
      scarf = cyanVariant ? '#f59e0b' : '#f43f5e';
      hat = cyanVariant ? 'beanie' : 'earmuffs';
    } else if (
      key.includes('verif') ||
      key.includes('e2e') ||
      key.includes('audit') ||
      key.includes('deck') ||
      key.includes('test')
    ) {
      const violetVariant = h % 2 === 0;
      sweater = violetVariant ? '#7c3aed' : '#d97706';
      sweaterTrim = '#fde68a';
      scarf = violetVariant ? '#fbbf24' : '#38bdf8';
      hat = violetVariant ? 'antlers' : 'beanie';
    } else {
      // Builders / workers
      const builderPalette = [
        { sweater: '#4338ca', trim: '#a5b4fc', scarf: '#ef4444', hat: 'santa' },
        { sweater: '#15803d', trim: '#bbf7d0', scarf: '#f59e0b', hat: 'antlers' },
        { sweater: '#1d4ed8', trim: '#bae6fd', scarf: '#facc15', hat: 'beanie' },
        { sweater: '#047857', trim: '#fde68a', scarf: '#dc2626', hat: 'santa' },
      ];
      const pick = builderPalette[h % builderPalette.length];
      sweater = pick.sweater;
      sweaterTrim = pick.trim;
      scarf = pick.scarf;
      hat = pick.hat;
    }

    return {
      skin: SKIN_TONES[h % SKIN_TONES.length],
      hairColor: HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length],
      hairStyle: HAIR_STYLES[(h >>> 8) % HAIR_STYLES.length],
      sweater,
      sweaterTrim,
      scarf,
      hat,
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
    const scale = Math.max(0.68, Math.min(1.16, Math.min(w, h) / 560));

    if (!isVertical) {
      // Widescreen 64% Workshop Stage (left) | 36% Cocoa & Code Coffee Shop (right)
      const stageW = Math.round(w * 0.64);
      const coffeeX = stageW;
      const coffeeW = w - stageW;
      const wallY = Math.round(h * 0.41);
      const apronY = Math.round(h * 0.935);
      const coffeeFloorH = h - wallY;

      const doorY = Math.round(h * 0.67);
      const doorW = Math.round(Math.max(26, Math.min(44, h * 0.07)));
      const doorH = Math.round(Math.max(76, Math.min(120, h * 0.21)));

      const desks = {
        ideate: { x: stageW * 0.24, y: h * 0.555, w: Math.min(124, stageW * 0.16) },
        plan: { x: stageW * 0.515, y: h * 0.555, w: Math.min(124, stageW * 0.16) },
        build: { x: stageW * 0.785, y: h * 0.555, w: Math.min(132, stageW * 0.17) },
        e2e: { x: stageW * 0.34, y: h * 0.785, w: Math.min(130, stageW * 0.165) },
        deck: { x: stageW * 0.67, y: h * 0.785, w: Math.min(130, stageW * 0.165) },
      };

      const fireplace = {
        cx: coffeeX + coffeeW * 0.35,
        baseY: wallY + 4,
        w: Math.max(104, Math.min(168, coffeeW * 0.38)),
        h: Math.max(106, Math.min(172, wallY * 0.80)),
      };

      const rug = {
        cx: fireplace.cx,
        cy: wallY + coffeeFloorH * 0.25,
        rx: fireplace.w * 0.60,
        ry: Math.max(22, coffeeFloorH * 0.12),
      };

      const counter = {
        x: coffeeX + coffeeW * 0.68,
        y: wallY + 6,
        w: coffeeW * 0.28,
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
        // Priority 2: Espresso bar stool (well above lower-right bistro table)
        {
          id: 'bar-stool',
          kind: 'stool',
          x: coffeeX + coffeeW * 0.83,
          y: wallY + coffeeFloorH * 0.27,
          facing: -1,
          nearFire: false,
        },
        // Priority 3-6: Widely spaced lower bistro table seats (zero pill overlap!)
        { id: 'bistro-1a', kind: 'bistro', x: bistro1.x - bistro1.r - 28, y: bistro1.y + 2, facing: 1, nearFire: false },
        { id: 'bistro-2a', kind: 'bistro', x: bistro2.x - bistro2.r - 28, y: bistro2.y + 2, facing: 1, nearFire: true },
        { id: 'bistro-1b', kind: 'bistro', x: bistro1.x + bistro1.r + 28, y: bistro1.y + 12, facing: -1, nearFire: false },
        { id: 'bistro-2b', kind: 'bistro', x: bistro2.x + bistro2.r + 28, y: bistro2.y + 12, facing: -1, nearFire: false },
        // Priority 7: Cozy middle-right hearth standing spot
        { id: 'hearth-stand', kind: 'stand', x: coffeeX + coffeeW * 0.54, y: wallY + coffeeFloorH * 0.62, facing: -1, nearFire: true },
      ];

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
      e2e: { x: w * 0.31, y: stageH * 0.79, w: Math.min(100, w * 0.24) },
      deck: { x: w * 0.69, y: stageH * 0.79, w: Math.min(100, w * 0.24) },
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
      x: w * 0.63,
      y: coffeeWallY + 2,
      w: w * 0.33,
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
        y: coffeeWallY + coffeeFloorH * 0.25,
        facing: -1,
        nearFire: false,
      },
      // Tier 2 (Lower Coffee Shop floor: >= 24px vertical gap below Tier 1 name pills!)
      { id: 'bistro-1a', kind: 'bistro', x: w * 0.61, y: coffeeWallY + coffeeFloorH * 0.78, facing: 1, nearFire: false },
      { id: 'bistro-1b', kind: 'bistro', x: w * 0.88, y: coffeeWallY + coffeeFloorH * 0.78, facing: -1, nearFire: false },
      { id: 'hearth-stand-1', kind: 'stand', x: w * 0.14, y: coffeeWallY + coffeeFloorH * 0.79, facing: 1, nearFire: true },
      { id: 'hearth-stand-2', kind: 'stand', x: w * 0.38, y: coffeeWallY + coffeeFloorH * 0.79, facing: -1, nearFire: true },
    ];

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
      windows: [{ x: w * 0.33, y: stageWallY * 0.14, w: w * 0.34, h: stageWallY * 0.66 }],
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
  let lastRenderedHitboxes = [];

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

    // Remove actors that are no longer visible
    for (const id of actors.keys()) {
      if (!visibleIds.has(id)) {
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
      const aSeat = aExisting && aExisting.seatIndex >= 0 ? aExisting.seatIndex : 99;
      const bSeat = bExisting && bExisting.seatIndex >= 0 ? bExisting.seatIndex : 99;
      if (aSeat !== bSeat) return aSeat - bSeat;
      return a.id.localeCompare(b.id);
    });

    // Assign Coffee Shop seats (fireside armchairs first!)
    const seatAssignments = new Map();
    const usedSeats = new Set();

    // First preserve existing seats if still idle
    for (const agent of idleAgents) {
      const existing = actors.get(agent.id);
      if (existing && existing.seatIndex >= 0 && existing.seatIndex < layout.seats.length && !usedSeats.has(existing.seatIndex)) {
        seatAssignments.set(agent.id, existing.seatIndex);
        usedSeats.add(existing.seatIndex);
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
          ? (count >= 3 ? 45 : 44)
          : (count >= 3 ? 60 : 62) * layout.scale;
        const offsetX = (idx - (count - 1) / 2) * spread;
        const rawX = desk.x + offsetX;
        const minX = layout.stage.x + 34;
        const maxX = layout.stage.x + layout.stage.w - 34;
        targetX = Math.max(minX, Math.min(maxX, rawX));
        // Stand neatly behind the workstation so head/torso/arms appear above desk and never cover desk label
        targetY = desk.y - 2 * layout.scale;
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
        actor = {
          id: agent.id,
          agent,
          traits: getCharacterTraits(agent),
          x: targetX,
          y: targetY,
          targetX,
          targetY,
          waypoints: [],
          facing: targetFacing,
          targetFacing,
          walkPhase: Math.random() * Math.PI * 2,
          workPhase: Math.random() * Math.PI * 2,
          isWalking: false,
          prevStatus: agent.status,
          prevStage: stageId,
          seatIndex,
          seatKind,
          nearFire,
          deskSlotIndex,
          deskSlotCount,
          celebrateTimer: 0,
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
        if (distToNewTarget > 4) {
          actor.targetX = targetX;
          actor.targetY = targetY;
          actor.waypoints = buildWaypoints(actor.x, actor.y, targetX, targetY, onStage, layout);
        }
      }
    }
  }

  function snapActorsToResizedLayout() {
    const layout = appState.layout;
    if (!layout) return;
    for (const actor of actors.values()) {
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

  function updateActors(dt) {
    const layout = appState.layout;
    if (!layout) return;
    const speed = 150 * layout.scale;

    for (const actor of actors.values()) {
      if (actor.celebrateTimer > 0) {
        actor.celebrateTimer = Math.max(0, actor.celebrateTimer - dt);
      }

      if (actor.waypoints.length > 0) {
        const next = actor.waypoints[0];
        const dx = next.x - actor.x;
        const dy = next.y - actor.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= speed * dt + 1.5) {
          actor.x = next.x;
          actor.y = next.y;
          actor.waypoints.shift();
          if (actor.waypoints.length === 0) {
            actor.isWalking = false;
            actor.facing = actor.targetFacing;
          }
        } else {
          actor.isWalking = true;
          actor.x += (dx / dist) * speed * dt;
          actor.y += (dy / dist) * speed * dt;
          if (Math.abs(dx) > 1) {
            actor.facing = dx >= 0 ? 1 : -1;
          }
          actor.walkPhase += dt * 11.5;
        }
      } else {
        actor.isWalking = false;
        actor.facing = actor.targetFacing;
        actor.workPhase += dt * 6.2;
      }
    }
  }

  // ---------- 45-Second Choreographed Demo Mode ----------
  const DEMO_DURATION = 45;

  function buildDemoState(elapsed) {
    const t = elapsed % DEMO_DURATION;
    const nowIso = new Date().toISOString();

    let currentStage = 'ideate';
    let phase = 0;
    let tickerText = 'Kicking off /grill-me scope discovery at Ideate';
    let tickerAgent = '@coordinator';

    // Base crew roster (all present so spectators watch everyone move between hearth and stage)
    const crew = {
      coordinator: {
        id: 'demo-coordinator',
        conversationId: null,
        name: 'coordinator',
        displayName: '@coordinator',
        role: 'coordinator',
        model: 'gemini-3-pro',
        stage: 'ideate',
        status: 'idle',
        activity: 'Sipping peppermint mocha',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      cuj: {
        id: 'demo-cuj-researcher',
        conversationId: null,
        name: 'cuj-researcher',
        displayName: 'cuj-researcher',
        role: 'subagent',
        model: 'gemini-3-flash',
        stage: 'ideate',
        status: 'idle',
        activity: 'Warming hands by the fire',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      architect: {
        id: 'demo-agent-architect',
        conversationId: null,
        name: 'agent-architect',
        displayName: 'agent-architect',
        role: 'subagent',
        model: 'gemini-3-pro',
        stage: 'plan',
        status: 'idle',
        activity: 'By the fire with hot cocoa',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      backend: {
        id: 'demo-agent-backend',
        conversationId: null,
        name: 'agent-backend',
        displayName: '@agent-backend',
        role: 'worker',
        model: 'gemini-3-pro',
        stage: 'build',
        status: 'idle',
        activity: 'Refilling espresso cup',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      frontend: {
        id: 'demo-frontend-ui',
        conversationId: null,
        name: 'frontend-ui',
        displayName: '@frontend-ui',
        role: 'worker',
        model: 'gemini-3-pro',
        stage: 'build',
        status: 'idle',
        activity: 'Warming up by the hearth',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      verifier: {
        id: 'demo-verifier',
        conversationId: null,
        name: 'verifier',
        displayName: '@verifier',
        role: 'worker',
        model: 'gemini-3-flash',
        stage: 'e2e',
        status: 'idle',
        activity: 'Enjoying spiced cocoa',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      e2eVerifier: {
        id: 'demo-e2e-verifier',
        conversationId: null,
        name: 'e2e-verifier',
        displayName: 'e2e-verifier',
        role: 'subagent',
        model: 'gemini-3-flash',
        stage: 'e2e',
        status: 'idle',
        activity: 'By the fire watching snowflakes',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
      deckAuditor: {
        id: 'demo-deck-auditor',
        conversationId: null,
        name: 'deck-auditor',
        displayName: 'deck-auditor',
        role: 'subagent',
        model: 'gemini-3-pro',
        stage: 'deck',
        status: 'idle',
        activity: 'Sketching slide layout by the fire',
        toolName: '',
        isStandby: false,
        lastSeenMs: Date.now(),
      },
    };

    if (t < 8) {
      // 0-8s: Ideate (0-3.6s /grill-me chestnuts roasting Q&A, then CUJ researcher rushes up!)
      phase = 0;
      currentStage = 'ideate';
      crew.coordinator.stage = 'ideate';

      if (t < 3.6) {
        crew.coordinator.status = 'grilling';
        crew.coordinator.activity = 'Grilling scope (your turn!)';
        crew.coordinator.toolName = 'ask_question';
        tickerAgent = '@coordinator';
        tickerText = 'Roasting chestnuts at Ideate: /grill-me Q&A (your turn!)';
      } else {
        crew.coordinator.status = 'working';
        crew.coordinator.activity = 'Synthesizing 01_BRIEF.md';
        crew.coordinator.toolName = 'write_file';

        crew.cuj.status = 'working';
        crew.cuj.stage = 'ideate';
        crew.cuj.activity = 'Mapping real-world CUJs';
        crew.cuj.toolName = 'write_file';
        tickerAgent = 'cuj-researcher';
        tickerText = 'Answers locked! Mapping real-world CUJs in 02_CUJ.md';
      }
    } else if (t < 16) {
      // 8-16s: Plan
      phase = 1;
      currentStage = 'plan';
      crew.cuj.status = 'done';
      crew.cuj.activity = 'Hot cocoa break after CUJs!';

      crew.coordinator.status = 'working';
      crew.coordinator.stage = 'plan';
      crew.coordinator.activity = 'Preparing /swarm slices';
      crew.coordinator.toolName = 'swarm';

      crew.architect.status = 'working';
      crew.architect.stage = 'plan';
      crew.architect.activity = 'ADK tools + 03_SPEC.md';
      crew.architect.toolName = 'write_file';

      tickerAgent = 'agent-architect';
      tickerText = 'Drafting ADK tools + 03_SPEC.md at Plan desk';
    } else if (t < 28) {
      // 16-28s: Build (Swarm Wave!)
      phase = 2;
      currentStage = 'build';
      crew.architect.status = 'done';
      crew.architect.activity = 'Sipping cocoa by the hearth';

      crew.backend.status = 'working';
      crew.backend.stage = 'build';
      crew.backend.activity = 'Building ADK tool API';
      crew.backend.toolName = 'edit_file';

      crew.frontend.status = 'working';
      crew.frontend.stage = 'build';
      crew.frontend.activity = 'Wiring M3 Expressive UI';
      crew.frontend.toolName = 'write_file';

      crew.coordinator.status = 'working';
      crew.coordinator.stage = 'build';
      crew.coordinator.activity = 'Coordinating Slice 2';
      crew.coordinator.toolName = 'post_message';

      if (t < 22) {
        tickerAgent = '@agent-backend';
        tickerText = 'Swarm wave: Building ADK tool API + Wiring M3 Expressive UI';
      } else {
        tickerAgent = '@coordinator';
        tickerText = '@frontend-ui @agent-backend Coordinating Slice 2 merge';
      }
    } else if (t < 37) {
      // 28-37s: E2E QA
      phase = 3;
      currentStage = 'e2e';
      crew.backend.status = 'done';
      crew.backend.activity = 'Warming up with peppermint cocoa';
      crew.frontend.status = 'done';
      crew.frontend.activity = 'By the fire after Slice 2';
      crew.coordinator.status = 'idle';
      crew.coordinator.activity = 'Reviewing E2E telemetry by the fire';

      crew.verifier.status = 'working';
      crew.verifier.stage = 'e2e';
      crew.verifier.activity = 'Running vibe_browser CUJs';
      crew.verifier.toolName = 'vibe_browser';

      crew.e2eVerifier.status = 'working';
      crew.e2eVerifier.stage = 'e2e';
      crew.e2eVerifier.activity = 'Checking 0 console errors';
      crew.e2eVerifier.toolName = 'run_command';

      tickerAgent = '@verifier';
      tickerText = t > 34 ? 'All CUJs green! 0 console errors verified' : 'Running vibe_browser CUJs & checking 0 console errors';
    } else {
      // 37-45s: Deck & Ship
      phase = 4;
      currentStage = 'deck';
      crew.verifier.status = 'done';
      crew.verifier.activity = 'Toasting hot cocoa by the hearth!';
      crew.e2eVerifier.status = 'done';
      crew.e2eVerifier.activity = 'Celebrating green E2E by the fire';
      crew.backend.activity = 'Celebrating Slice 2 with cocoa';
      crew.frontend.activity = 'Warming hands by the crackling hearth';

      crew.deckAuditor.status = 'working';
      crew.deckAuditor.stage = 'deck';
      crew.deckAuditor.activity = 'Auditing 9 slides 1280x720';
      crew.deckAuditor.toolName = 'vibe_browser';

      crew.coordinator.status = 'working';
      crew.coordinator.stage = 'deck';
      crew.coordinator.activity = 'Publishing GitHub Pages';
      crew.coordinator.toolName = 'run_command';

      tickerAgent = '@coordinator';
      tickerText = t > 41.5 ? 'Shipped to GitHub Pages! Happy Vibe Games!' : 'Auditing 9 slides 1280x720 & Publishing GitHub Pages';
    }

    // Trigger extra festive celebration bursts on key demo beats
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

    // Big finale celebration at t ~ 41.5s
    if (t >= 41.5 && t < 41.7 && appState.layout) {
      spawnCelebration(appState.layout.desks.deck.x, appState.layout.desks.deck.y - 22, 1.5);
    }

    return {
      mode: 'demo',
      updatedAt: nowIso,
      swarmTitle: 'Vibe Games Showcase (45s Loop)',
      currentStage,
      stages: STAGES,
      agents: Object.values(crew),
      ticker: [
        {
          ts: nowIso,
          agent: tickerAgent,
          stage: currentStage,
          text: tickerText,
          kind: 'demo',
        },
      ],
    };
  }

  // ---------- Live API Polling ----------
  function getConversationId() {
    if (urlConv) return urlConv;
    if (window.sidecar && typeof window.sidecar.conversationId === 'string') {
      return window.sidecar.conversationId;
    }
    return '';
  }

  function syncProjectSelector(data) {
    if (!projectSelectEl) return;
    const projects = Array.isArray(data.projects) ? data.projects : [];
    const activeRoot = data.projectRoot || '';
    const isPinned = Boolean(activeRoot && data.pinSource !== 'all');

    const listKey = `${activeRoot}|${data.pinSource}|${projects
      .map((p) => `${p.path}:${p.activeCount}:${p.conversationCount}`)
      .join(',')}`;

    projectSelectEl.classList.toggle('is-pinned', isPinned);
    projectSelectEl.title = activeRoot
      ? `Pinned to ${activeRoot} (${data.conversationCount || 0} conversations)`
      : 'Showing all projects - select one to pin';

    if (listKey === appState.lastProjectListKey) return;
    appState.lastProjectListKey = listKey;

    const prevFocused = document.activeElement === projectSelectEl;
    if (prevFocused) return; // Avoid disrupting an open dropdown menu

    projectSelectEl.textContent = '';

    const allOpt = document.createElement('option');
    allOpt.value = '__all__';
    allOpt.textContent = 'All Projects';
    projectSelectEl.appendChild(allOpt);

    for (const proj of projects) {
      const opt = document.createElement('option');
      opt.value = proj.path;
      const activeTag = proj.activeCount > 0 ? ` (${proj.activeCount} live)` : '';
      opt.textContent = `${proj.name || proj.path}${activeTag}`;
      opt.title = proj.path;
      projectSelectEl.appendChild(opt);
    }

    if (activeRoot && !projects.some((p) => p.path === activeRoot)) {
      const extraOpt = document.createElement('option');
      extraOpt.value = activeRoot;
      extraOpt.textContent = data.projectName || activeRoot;
      projectSelectEl.appendChild(extraOpt);
    }

    projectSelectEl.value = activeRoot || '__all__';
  }

  async function pinProject(projectPath) {
    const clean = typeof projectPath === 'string' ? projectPath.trim() : '';
    const isUnpin = !clean || clean === '__all__';

    try {
      const resp = await fetch('/api/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: isUnpin ? null : clean }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        return { ok: false, error: errData.error || 'Unable to pin project' };
      }
      // Server pin updated successfully; clear URL override so server pin drives all views
      appState.projectOverride = isUnpin ? '__all__' : '';
    } catch (_) {
      appState.projectOverride = isUnpin ? '__all__' : clean;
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
      if (appState.projectOverride) qs.set('project', appState.projectOverride);
      const queryStr = qs.toString();
      const url = queryStr ? `/api/state?${queryStr}` : '/api/state';
      const resp = await fetch(url, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data === 'object') {
          appState.liveData = {
            mode: data.mode || 'standby',
            updatedAt: data.updatedAt || new Date().toISOString(),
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
            stages: Array.isArray(data.stages) && data.stages.length === 5 ? data.stages : STAGES,
            agents: Array.isArray(data.agents) && data.agents.length > 0 ? data.agents : DEFAULT_STANDBY_CREW,
            ticker: Array.isArray(data.ticker) ? data.ticker : [],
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
    const activeStageObj = STAGE_MAP[state.currentStage] || STAGES[0];
    const hasRichStageStatus = !appState.demoMode && state.stageStatus && typeof state.stageStatus === 'object';
    const pillEls = stagePillsEl.querySelectorAll('.stage-pill');
    pillEls.forEach((el) => {
      const stId = el.getAttribute('data-stage');
      const stObj = STAGE_MAP[stId];
      const idxEl = el.querySelector('.pill-idx');

      if (hasRichStageStatus && state.stageStatus[stId]) {
        const info = state.stageStatus[stId];
        const isActive = Boolean(info.isWorking);
        const isDone = Boolean(info.isDone);
        const isInProgress = Boolean(info.isInProgress);
        el.classList.toggle('is-active', isActive);
        el.classList.toggle('is-done', isDone && !isActive);
        el.classList.toggle('is-in-progress', isInProgress && !isActive && !isDone);
        if (idxEl && stObj) {
          idxEl.textContent = isDone && !isActive ? '✓' : String(stObj.index);
        }
        const parts = [`${stObj ? stObj.label : stId}: ${info.status}`];
        if (info.workingCount > 0) parts.push(`${info.workingCount} active`);
        if (Array.isArray(info.artifacts) && info.artifacts.length > 0) {
          parts.push(`Artifacts: ${info.artifacts.join(', ')}`);
        }
        el.title = parts.join(' - ');
      } else {
        const isDone = Boolean(stObj && stObj.index < activeStageObj.index);
        const isActive = stId === activeStageObj.id;
        el.classList.toggle('is-active', isActive);
        el.classList.toggle('is-done', isDone);
        el.classList.toggle('is-in-progress', false);
        if (idxEl && stObj) {
          idxEl.textContent = isDone ? '✓' : String(stObj.index);
        }
        el.title = stObj ? stObj.label : stId;
      }
    });

    // Bottom ticker (ticker[0] is newest-first from server.mjs)
    const latest = state.ticker && state.ticker.length > 0 ? state.ticker[0] : null;
    if (latest) {
      const stLabel = (STAGE_MAP[latest.stage]?.label || activeStageObj.label).toUpperCase();
      tickerStageEl.textContent = stLabel;
      tickerAgentEl.textContent = latest.agent || '@coordinator';
      tickerTextEl.textContent = latest.text || 'Active on stage';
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

    // Keep open inspect drawer live-updated
    if (appState.selectedAgentId) {
      const actor = actors.get(appState.selectedAgentId);
      if (actor) {
        updateInspectDrawer(actor);
      } else {
        closeInspectDrawer();
      }
    }
  }

  function updateInspectDrawer(actor) {
    const a = actor.agent;
    const t = actor.traits;
    const label = a.displayName || a.name || a.id;

    drawerAvatarEl.style.background = `linear-gradient(135deg, ${t.sweater}, ${t.scarf})`;
    drawerAvatarEl.textContent = label.replace(/^@/, '').slice(0, 2).toUpperCase();
    drawerNameEl.textContent = label;
    drawerRoleEl.textContent = a.role || 'agent';
    drawerModelEl.textContent = a.model ? `| ${a.model}` : '';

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

    const stageObj = STAGE_MAP[a.stage] || STAGE_MAP[appState.activeState?.currentStage] || STAGES[0];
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

    const canOpen = Boolean(
      a.conversationId &&
        window.sidecar &&
        window.sidecar.ui &&
        (typeof window.sidecar.ui.openConversation === 'function' || typeof window.sidecar.ui.navigate === 'function')
    );
    btnOpenConv.hidden = !canOpen;
    btnOpenConv.disabled = !canOpen;
    drawerEl.hidden = false;
  }

  function openInspectDrawer(agentId) {
    const actor = actors.get(agentId);
    if (!actor) return;
    appState.selectedAgentId = agentId;
    updateInspectDrawer(actor);
  }

  function closeInspectDrawer() {
    appState.selectedAgentId = null;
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
  function drawWorkshopStage(c, layout, time, activeStageId, workingStages, grillingStages = new Set()) {
    const st = layout.stage;
    c.save();
    c.beginPath();
    c.rect(st.x, st.y, st.w, st.h);
    c.clip();

    // 1. Back Wall (cozy winter timber & dark evergreen wainscoting — or C2 Dot-Grid Sketch)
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
      const isActive = stage.id === activeStageId || workingStages.has(stage.id) || isGrilling;
      drawOverheadSpotlight(c, desk.x, st.y + 14, desk.x, desk.y + 24, desk.w * 0.72, isActive, time, isGrilling);
    }

    // Subtle zone title plaque on back wall
    drawZonePlaque(c, st.x + st.w * 0.5, st.y + 26, 'CHRISTMAS WORKSHOP STAGE', layout.scale, '#fde68a', 'rgba(15, 23, 42, 0.72)');
    c.restore();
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

  function drawOverheadSpotlight(c, topX, topY, deskX, deskY, spreadW, isActive, time, isGrilling = false) {
    c.save();
    const pulse = isGrilling
      ? 0.86 + 0.14 * Math.sin(time * 4.2)
      : isActive
        ? 0.92 + 0.08 * Math.sin(time * 2.6)
        : 1;
    const alphaTop = isGrilling ? 0.3 * pulse : isActive ? 0.22 * pulse : 0.055;
    const alphaBottom = isGrilling ? 0.06 : isActive ? 0.03 : 0.0;

    const grad = c.createLinearGradient(topX, topY, deskX, deskY + 22);
    if (isGrilling) {
      grad.addColorStop(0, `rgba(251, 146, 60, ${alphaTop})`);
      grad.addColorStop(0.55, `rgba(253, 224, 71, ${alphaTop * 0.55})`);
      grad.addColorStop(1, `rgba(249, 115, 22, ${alphaBottom})`);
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
    c.fillStyle = isGrilling ? '#fb923c' : isActive ? '#fef08a' : '#64748b';
    c.beginPath();
    c.arc(topX, topY + 5, 3.2, 0, Math.PI * 2);
    c.fill();

    // Warm golden floor halo under active workstation
    if (isActive) {
      const floorHalo = c.createRadialGradient(deskX, deskY + 12, 8, deskX, deskY + 12, spreadW * (isGrilling ? 1.14 : 1.05));
      if (isGrilling) {
        floorHalo.addColorStop(0, `rgba(251, 146, 60, ${0.34 * pulse})`);
        floorHalo.addColorStop(0.55, `rgba(251, 191, 36, ${0.18 * pulse})`);
        floorHalo.addColorStop(1, 'rgba(249, 115, 22, 0)');
      } else {
        floorHalo.addColorStop(0, `rgba(251, 191, 36, ${0.24 * pulse})`);
        floorHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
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

  function drawWorkstation(c, stageId, label, cx, cy, deskW, scale, isActive, time, isGrilling = false) {
    c.save();
    c.translate(cx, cy);

    const w = deskW;
    const h = 24 * scale;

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
    topGrad.addColorStop(0, isActive ? '#9a5b32' : '#7c4827');
    topGrad.addColorStop(1, '#542f18');
    c.fillStyle = topGrad;
    roundRectPath(c, -w * 0.5, -h * 0.36, w, h * 0.74, 5);
    c.fill();
    c.strokeStyle = isActive ? 'rgba(251, 191, 36, 0.7)' : 'rgba(255, 255, 255, 0.14)';
    c.lineWidth = isActive ? 1.8 : 1;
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
      // Presentation podium slide screen + red-ribbon launch gift box
      const sw = w * 0.46;
      const sh = 18 * scale;
      c.fillStyle = '#0f172a';
      roundRectPath(c, -w * 0.42, -sh - 4, sw, sh, 3);
      c.fill();
      c.strokeStyle = isActive ? '#fbbf24' : '#64748b';
      c.lineWidth = 1.5;
      c.stroke();

      // Mini pitch slide graphic inside screen
      c.fillStyle = '#fbbf24';
      c.fillRect(-w * 0.42 + 4, -sh - 1, sw * 0.55, 2.6 * scale);
      c.fillStyle = '#38bdf8';
      c.fillRect(-w * 0.42 + 4, -sh + 4, sw * 0.32, 7 * scale);
      c.fillStyle = '#4ade80';
      c.fillRect(-w * 0.42 + 4 + sw * 0.38, -sh + 5.5, sw * 0.42, 5.5 * scale);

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

    // Crisp readable desk label badge below front edge
    const fontSize = Math.max(9.5, Math.round(11 * scale));
    c.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const textW = c.measureText(label).width;
    const pillW = textW + 14;
    const pillH = fontSize + 7;
    const pillY = h * 0.44;

    c.fillStyle = isActive ? 'rgba(180, 83, 9, 0.92)' : 'rgba(15, 23, 42, 0.84)';
    roundRectPath(c, -pillW * 0.5, pillY, pillW, pillH, pillH * 0.5);
    c.fill();
    c.strokeStyle = isActive ? '#fde047' : 'rgba(148, 163, 184, 0.4)';
    c.lineWidth = isActive ? 1.4 : 1;
    c.stroke();

    c.fillStyle = isActive ? '#fffbeb' : '#e2e8f0';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 0, pillY + pillH * 0.52);

    c.restore();
  }

  // ---------- Scene Rendering: "Cocoa & Code" Fireplace Coffee Shop ----------
  function drawCoffeeShop(c, layout, time) {
    const cf = layout.coffee;
    c.save();
    c.beginPath();
    c.rect(cf.x, cf.y, cf.w, cf.h);
    c.clip();

    // 1. Cozy Brick & Warm Timber Back Wall — or C2 Dot-Grid Sketch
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

    // 6. Espresso Counter & Brass Espresso Machine with Rising Steam
    drawEspressoCounter(c, layout.counter, layout.scale, time);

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

  function drawEspressoCounter(c, ct, scale, time) {
    c.save();
    // Counter shadow
    c.fillStyle = 'rgba(0, 0, 0, 0.32)';
    c.fillRect(ct.x + 3, ct.y + ct.h - 2, ct.w, 8);

    // Rich timber counter front
    c.fillStyle = '#4a2614';
    roundRectPath(c, ct.x, ct.y, ct.w, ct.h, 4);
    c.fill();
    c.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    c.lineWidth = 1;
    c.stroke();

    // Marble/cream counter top
    c.fillStyle = '#d6c7b2';
    roundRectPath(c, ct.x - 3, ct.y - 4, ct.w + 6, 8, 3);
    c.fill();

    // Gleaming Brass Espresso Machine
    const mx = ct.x + ct.w * 0.28;
    const my = ct.y - 24 * scale;
    const mw = Math.min(34 * scale, ct.w * 0.44);
    const mh = 21 * scale;

    c.fillStyle = '#b45309';
    roundRectPath(c, mx, my, mw, mh, 4);
    c.fill();
    c.fillStyle = '#fbbf24';
    c.fillRect(mx + 3, my + 2, mw - 6, 5 * scale);
    // Espresso dial gauge
    c.fillStyle = '#fef3c7';
    c.beginPath();
    c.arc(mx + mw * 0.5, my + mh * 0.45, 3.2 * scale, 0, Math.PI * 2);
    c.fill();
    // Portafilter spout
    c.fillStyle = '#1e293b';
    c.fillRect(mx + mw * 0.38, my + mh * 0.65, mw * 0.24, 5 * scale);

    // Stacked ceramic cocoa mugs on counter
    const mugX = ct.x + ct.w * 0.72;
    c.fillStyle = '#dc2626';
    roundRectPath(c, mugX, ct.y - 11 * scale, 8 * scale, 8 * scale, 2);
    c.fill();
    c.fillStyle = '#f8fafc';
    roundRectPath(c, mugX + 9 * scale, ct.y - 11 * scale, 8 * scale, 8 * scale, 2);
    c.fill();

    // Animated rising steam wisps from espresso machine
    for (const s of espressoSteam) {
      const sx = mx + mw * 0.5 + s.xOff * 0.6 + Math.sin(time * 2.8 + s.phase) * s.curl;
      const sy = my - 2 - s.life * 28 * scale;
      const alpha = Math.sin(s.life * Math.PI) * 0.34;
      c.fillStyle = `rgba(248, 250, 252, ${alpha})`;
      c.beginPath();
      c.arc(sx, sy, (2.2 + s.life * 4.5) * scale, 0, Math.PI * 2);
      c.fill();
    }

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
    const s = layout.scale * (isProjector ? 1.08 : 1.0);
    const a = actor.agent;
    const t = actor.traits;
    const onStage = isOnStageStatus(a.status);
    const grilling = a.status === 'grilling' && !actor.isWalking;
    const working = a.status === 'working' && !actor.isWalking;
    const seatedInCoffee = !onStage && !actor.isWalking && (actor.seatKind === 'armchair' || actor.seatKind === 'bistro');

    const bob = actor.isWalking ? Math.abs(Math.sin(actor.walkPhase)) * 4.5 * s : Math.sin(time * 2.2 + t.blinkOffset) * 1.0 * s;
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

    // 1. Legs & Winter Boots
    const stride = actor.isWalking ? Math.sin(actor.walkPhase) * 6 * s : 0;
    c.strokeStyle = '#1e293b';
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
    } else {
      c.beginPath();
      c.moveTo(-3.5 * s, -11 * s);
      c.lineTo(-3.5 * s - stride, 3 * s);
      c.moveTo(3.5 * s, -11 * s);
      c.lineTo(3.5 * s + stride, 3 * s);
      c.stroke();
    }

    // Boots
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

    // 2. Cozy Knit Sweater Torso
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
    drawFestiveHat(c, t.hat, headY, headR, s, time, t.sweaterTrim);

    c.restore(); // undo facing flip

    // 7. Crisp Name Badge Pill beneath character (deferred for desk workers so it draws cleanly below desk label)
    const label = a.displayName || a.name || a.id;
    const badgeY = 9 * s + bob * 0.5;
    if (!deferNameBadge) {
      drawNamePill(c, 0, badgeY, label, s, onStage, isSelected);
    }

    c.restore();

    // Record screen-space hitbox for click & hover inspection
    return {
      id: actor.id,
      x: cx - 22 * s,
      y: cy - 54 * s,
      w: 44 * s,
      h: 72 * s,
      bubbleAnchorX: cx,
      bubbleAnchorY: cy - 53 * s,
    };
  }

  function drawFestiveHat(c, hat, headY, headR, s, time, trimColor) {
    if (hat === 'white-hat') {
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
      drawWorkshopStage(activeCtx, layout, appState.time, activeStageId, workingStages, grillingStages);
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
            const isSel = actor.id === appState.selectedAgentId;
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
          const isActive = st.id === activeStageId || workingStages.has(st.id) || isGrilling;
          drawWorkstation(activeCtx, st.id, st.deskLabel, desk.x, desk.y, desk.w, layout.scale, isActive, appState.time, isGrilling);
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
        const isSel = actor.id === appState.selectedAgentId;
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
    const h = Math.max(220, Math.round(rect.height));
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

  canvas.addEventListener('pointermove', (ev) => {
    const pt = getCanvasCoords(ev);
    const hitId = findHitActor(pt.x, pt.y);
    appState.hoveredAgentId = hitId;
    canvas.style.cursor = hitId ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerleave', () => {
    appState.hoveredAgentId = null;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('click', (ev) => {
    const pt = getCanvasCoords(ev);
    const hitId = findHitActor(pt.x, pt.y);
    if (hitId) {
      openInspectDrawer(hitId);
    } else {
      closeInspectDrawer();
    }
  });

  drawerCloseEl.addEventListener('click', closeInspectDrawer);

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      closeInspectDrawer();
      if (pinPathBarEl && !pinPathBarEl.hidden) {
        pinPathBarEl.hidden = true;
        if (btnPinCustom) btnPinCustom.setAttribute('aria-expanded', 'false');
      }
    }
  });

  if (projectSelectEl) {
    projectSelectEl.addEventListener('change', () => {
      pinProject(projectSelectEl.value);
    });
  }

  if (btnPinCustom && pinPathBarEl && pinPathInputEl) {
    btnPinCustom.addEventListener('click', () => {
      const opening = pinPathBarEl.hidden;
      pinPathBarEl.hidden = !opening;
      btnPinCustom.setAttribute('aria-expanded', String(opening));
      if (pinPathErrorEl) pinPathErrorEl.hidden = true;
      if (opening) {
        pinPathInputEl.value = appState.liveData.projectRoot || '';
        pinPathInputEl.focus();
        pinPathInputEl.select();
      }
    });
  }

  if (btnPinCancel && pinPathBarEl) {
    btnPinCancel.addEventListener('click', () => {
      pinPathBarEl.hidden = true;
      if (btnPinCustom) btnPinCustom.setAttribute('aria-expanded', 'false');
      if (pinPathErrorEl) pinPathErrorEl.hidden = true;
    });
  }

  if (pinPathBarEl && pinPathInputEl) {
    pinPathBarEl.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const val = pinPathInputEl.value.trim();
      if (!val || !val.startsWith('/')) {
        if (pinPathErrorEl) {
          pinPathErrorEl.textContent = 'Enter an absolute folder path (starting with /).';
          pinPathErrorEl.hidden = false;
        }
        return;
      }
      const res = await pinProject(val);
      if (res && res.ok) {
        pinPathBarEl.hidden = true;
        if (btnPinCustom) btnPinCustom.setAttribute('aria-expanded', 'false');
        if (pinPathErrorEl) pinPathErrorEl.hidden = true;
      } else if (pinPathErrorEl) {
        pinPathErrorEl.textContent = (res && res.error) || 'Could not pin project.';
        pinPathErrorEl.hidden = false;
      }
    });
  }

  btnOpenConv.addEventListener('click', () => {
    if (!appState.selectedAgentId) return;
    const actor = actors.get(appState.selectedAgentId);
    const convId = actor?.agent?.conversationId;
    if (!convId || !window.sidecar || !window.sidecar.ui) return;
    try {
      if (typeof window.sidecar.ui.openConversation === 'function') {
        window.sidecar.ui.openConversation(convId);
      } else if (typeof window.sidecar.ui.navigate === 'function') {
        window.sidecar.ui.navigate(convId);
      }
    } catch (_) {
      // Ignore host bridge errors gracefully
    }
  });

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

  // ---------- Boot Sequence ----------
  initStaticParticles();
  syncToggleButtons();
  resizeCanvas();

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(viewport);
  } else {
    window.addEventListener('resize', resizeCanvas);
  }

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
