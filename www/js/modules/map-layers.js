/* AZIMUTE — js/modules/map-layers.js (Camada Tática AzTac: K9, Pins, Desenho, Traçados, MQTT/PTT, WASP, GRG) */

(function () {
  "use strict";

  function onClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  }

  const SVG_ICONS = {
    fine_tune: '<svg viewBox="0 0 24 24"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>',
    route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>',
    bloodhound: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="2"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    photo: '<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    prio: '<svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
  };

  const TEAM_PALETTE = [
    { id: "ouro", name: "OURO", hex: "#C5A869" },
    { id: "verde", name: "VERDE", hex: "#22C55E" },
    { id: "ciano", name: "CIANO", hex: "#06B6D4" },
    { id: "laranja", name: "LARANJA", hex: "#F97316" },
    { id: "vermelho", name: "VERMELHO", hex: "#EF4444" },
    { id: "branco", name: "BRANCO", hex: "#F8FAFC" },
    { id: "azul", name: "AZUL", hex: "#3B82F6" },
    { id: "amarelo", name: "AMARELO", hex: "#EAB308" }
  ];

  const ALL_WHEEL_ACTIONS = [
    { id: "fine_tune", svg: SVG_ICONS.fine_tune, label: "AJUSTE" },
    { id: "trash", svg: SVG_ICONS.trash, label: "LIXEIRA", cls: "is-trash" },
    { id: "route", svg: SVG_ICONS.route, label: "ROTA" },
    { id: "bloodhound", svg: SVG_ICONS.bloodhound, label: "CÃO BUSCA", cls: "is-hunt" },
    { id: "edit", svg: SVG_ICONS.edit, label: "EDITAR" },
    { id: "photo", svg: SVG_ICONS.photo, label: "FOTO" }
  ];

  const ALL_MAP_WHEEL_FAVORITES = [
    { id: "new_pin", label: "PIN", svg: '<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' },
    { id: "new_prio", label: "PRIO", cls: "is-trash", svg: SVG_ICONS.prio },
    { id: "new_photo", label: "FOTO", svg: SVG_ICONS.photo },
    { id: "new_bloodhound", label: "CÃO K9", cls: "is-hunt", svg: SVG_ICONS.bloodhound },
    { id: "trail_tool", label: "PEGADAS", svg: '<svg viewBox="0 0 24 24"><path d="M7 11c-1.4 0-2.4-1.3-2.4-3.3C4.6 5.5 5.8 4 7.3 4s2.5 1.3 2.5 3.3c0 1.9-1.1 3.7-2.8 3.7z"/><path d="M16.7 15c-1.4 0-2.4-1.3-2.4-3.3 0-2.2 1.2-3.7 2.7-3.7s2.5 1.3 2.5 3.3c0 1.9-1.1 3.7-2.8 3.7z"/></svg>' },
    { id: "new_circle", label: "DOMO", svg: SVG_ICONS.circle },
    { id: "new_flag", label: "BANDEIRA", svg: '<svg viewBox="0 0 24 24"><path d="M4 21V4"/><path d="M4 4h11l-1.5 4L15 12H4"/></svg>' },
    { id: "draw_free", label: "CANETA", svg: '<svg viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>' },
    { id: "toggle_ruler", label: "RÉGUA", svg: '<svg viewBox="0 0 24 24"><path d="M21.3 8.7L8.7 21.3c-1 1-2.5 1-3.4 0l-2.6-2.6c-1-1-1-2.5 0-3.4L15.3 2.7c1-1 2.5-1 3.4 0l2.6 2.6c1 1 1 2.5 0 3.4z"/></svg>' },
    { id: "trace_escada", label: "ESCADA", svg: '<svg viewBox="0 0 24 24"><path d="M4 20h4v-4h4v-4h4V8h4V4"/><path d="M4 14l10-10"/></svg>' },
    { id: "trace_beco", label: "BECO", svg: '<svg viewBox="0 0 24 24"><path d="M5 20c0-6 6-4 6-10s6-4 6-6"/><path d="M9 20c0-5 5-3 5-9s5-3 5-6" stroke-dasharray="2 2"/></svg>' },
    { id: "planta_tool", label: "PLANTA", svg: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 11h8v9"/><path d="M15 4v7h6"/></svg>' },
    { id: "wasp_tool", label: "WASP", svg: '<svg viewBox="0 0 24 24"><path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>' },
    { id: "radio_conv_tool", label: "RÁDIO", svg: '<svg viewBox="0 0 24 24"><rect x="6" y="7" width="12" height="14" rx="2"/><path d="M9 7V2"/><rect x="9" y="10" width="6" height="4"/></svg>' },
    { id: "copy_qth", label: "QTH", svg: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' },
    { id: "route_here", label: "ROTA", svg: SVG_ICONS.route },
    { id: "clear_route", label: "APG ROTA", cls: "is-trash", svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><path d="M8.5 16.5L13 12"/><line x1="15" y1="5" x2="21" y2="11"/><line x1="21" y1="5" x2="15" y2="11"/></svg>' },
    { id: "orbit_point", label: "ORBITAR", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3.6" y1="9" x2="20.4" y2="9"/><line x1="3.6" y1="15" x2="20.4" y2="15"/><path d="M12 3a13 13 0 0 1 0 18"/><path d="M12 3a13 13 0 0 0 0 18"/></svg>' },
    { id: "drone_mode", label: "DRONE", svg: '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7 7l3 3"/><path d="M17 7l-3 3"/><path d="M7 17l3-3"/><path d="M17 17l-3-3"/><rect x="10" y="10" width="4" height="4" rx="1"/></svg>' }
  ];

  const DEFAULT_MAP_WHEEL_FAVS = ["new_pin", "new_prio", "new_photo", "new_circle", "new_flag", "orbit_point"];
  let savedMapWheelFavIds = (function () {
    try {
      const raw = JSON.parse(localStorage.getItem("az_tac_wheel_map_favs_v1") || "null");
      if (Array.isArray(raw)) {
        const valid = raw.filter(function (id) { return ALL_MAP_WHEEL_FAVORITES.some(function (a) { return a.id === id; }); });
        if (valid.length >= 3) return valid.slice(0, 9);
      }
    } catch (_) {}
    return DEFAULT_MAP_WHEEL_FAVS.slice();
  })();

  const savedWheelIds = JSON.parse(localStorage.getItem("az_tac_wheel_items") || "null") ||
    ["fine_tune", "trash", "route", "bloodhound", "edit", "photo"];

  const savedQra = (localStorage.getItem("az_tac_my_qra") || "").trim();
  const cleanQra = savedQra.toUpperCase() === "SGT PABLO" ? "" : savedQra;
  if (!cleanQra) localStorage.removeItem("az_tac_my_qra");

  const tac = {
    maps: [],
    myId: localStorage.getItem("az_tac_uid") || ("u_" + Math.random().toString(36).slice(2, 8)),
    myQra: cleanQra,
    myColorId: localStorage.getItem("az_tac_my_color") || "azul",
    roomCode: localStorage.getItem("az_tac_room") || "",
    roomPassHash: localStorage.getItem("az_tac_room_passhash") || "",
    firebaseUrl: localStorage.getItem("az_tac_fb_url") || "",
    ghostEnabled: localStorage.getItem("az_tac_ghost_exit") !== "0",
    wheelEnabledIds: savedWheelIds,
    wheelMapFavIds: savedMapWheelFavIds,
    dockOrganizeMode: false,
    penWidth: Math.max(2, Math.min(16, parseInt(localStorage.getItem("az_tac_pen_width_v1") || "4", 10) || 4)),
    activeDrawColor: localStorage.getItem("az_tac_draw_color_v1") || "",
    myShape: localStorage.getItem("az_tac_my_shape") || "triangulo",
    myCrewRole: localStorage.getItem("az_tac_crew_role_v1") || "",
    mySubroomId: localStorage.getItem("az_tac_my_subroom_id") || "geral",
    mySubroomName: localStorage.getItem("az_tac_my_subroom_name") || "GERAL",
    commsScope: localStorage.getItem("az_tac_comms_scope") === "subroom" ? "subroom" : "all",
    subrooms: (function () {
      try {
        const arr = JSON.parse(localStorage.getItem("az_tac_subrooms_v1") || "null");
        if (Array.isArray(arr) && arr.length > 0) return arr;
      } catch (_) {}
      return [
        { id: "geral", name: "GERAL" },
        { id: "alfa", name: "EQUIPE 1 (ALFA)" },
        { id: "bravo", name: "EQUIPE 2 (BRAVO)" }
      ];
    })(),
    subroomsUpdatedAt: 0,
    roomJoinedAt: 0,
    deletedIds: {},
    editingStrokeId: null,
    pttEngine: localStorage.getItem("az_tac_ptt_engine") || "pcm_binary", // webm_blocks | pcm_binary | webrtc_p2p
    satMode: false,
    teammates: {},
    selectedMateUid: "",
    toolMode: null,
    rulerActive: false,
    rulerCoords: [],
    drawActive: false,
    drawStrokes: [],
    eraserActive: false,
    crumbRouteActive: false,
    breadcrumbs: [],
    crumbMarkers: [],
    activeCrumbIndex: -1,
    hasActiveRoute: false,
    circleCenter: null,
    circleRadius: 150,
    bloodhoundTarget: null,
    bloodhoundList: [],
    grgConfig: null,
    grgHomeCode: localStorage.getItem("az_tac_grg_home") || "",
    trailActive: false,
    trailScope: "local",
    myTrailCoords: [],
    mateTrails: {},
    myPassivePegadas: (function () {
      try {
        const arr = JSON.parse(localStorage.getItem("az_tac_passive_pegadas_v1") || "[]");
        return Array.isArray(arr) ? arr : [];
      } catch (_) { return []; }
    })(),
    matePassivePegadas: {},
    visiblePegadasUids: {},
    pegadasTimeMarkers: [],
    waspItems: [],
    waspCounter: 0,
    tacticalGeoms: [],
    geomHandles: [],
    terrainTraces: [],
    traceVertexHandles: [],
    activeTraceId: null,
    activeTraceKind: null,
    editingDetailTraceId: null,
    editingWaspId: null,
    traceCounter: 0,
    floorplans: [],
    floorplanHandles: [],
    activeFloorplanId: null,
    editingFloorplanId: null,
    flags: [],
    flagMarkers: [],
    flagCounter: 0,
    activeFlag: null,
    photoTargetFlag: null,
    mapTexts: [],
    textMarkers: [],
    textSizePx: 14,
    textAngleDeg: 0,
    textColorHex: "",
    textBgColor: "",
    editingTextObj: null,
    pendingTextCoords: null,
    editingPinColorHex: "",
    editingPinIconId: "padrao",
    editingPinCamAngle: 0,
    pinIconCatFilter: "ALL",
    myManualStatus: localStorage.getItem("az_tac_my_status") || "EM PATRULHA",
    geofenceInsideMap: {},
    pins: [],
    undoHistory: [],
    redoHistory: [],
    pendingPinCoords: null,
    pendingPinType: "custom",
    editingPinObj: null,
    activePin: null,
    fineTunePin: null,
    fineTuneTarget: null,
    fineTuneStartPos: null,
    fineTuneStepM: 2,
    wheelMode: "new_press",
    ws: null,
    roomJoined: false,
    floatPttPos: null,
    enlaceActivePing: null,
    activePinnedPoll: null,
    _pinnedAutoCloseTimer: null,
    _enlaceHeartbeatTimer: null,
    _enlaceEchoTimeout: null,
    _pendingHbEchoId: "",
    bc: ("BroadcastChannel" in window) ? new BroadcastChannel("azimute_tac_sync") : null,
    myPos: null,
    prevPos: null,
    myBatteryPct: null,
    lastRunAlert: 0,
    lastGeocodeKey: "",
    resolvedAddress: "",
    dockOpen: false,
    audioMuted: false,
    audioCtx: null,
    // Motor 1: WebM Blocks
    pttStream: null,
    pttSegmentTimer: null,
    activeSegmentRec: null,
    isRecordingPtt: false,
    pttAutoStopTimer: null,
    rxAudioQueue: [],
    rxPlaying: false,
    rxAudioEl: null,
    // Motor 2: AudioContext PCM 16kHz Binário
    pcmProcessor: null,
    pcmSource: null,
    pcmNextPlayTime: 0,
    // Motor 3: WebRTC P2P
    rtcPeers: {},
    rtcLocalStream: null,
    audioBlockedUids: new Set(),
    _orbitActive: false,
    _orbitPaused: false,
    _orbitRaf: 0,
    _orbitDir: 1,
    _orbitSpeedDeg: 26,
    _orbitCenter: null,
    droneMode: false,
    droneFollowUid: "__FREE__",
    droneFreeFlight: false,
    dronePrevPitch: 0,
    droneRaf: 0,
    hasTelestrationBase: false,
    mapLocked: false
  };
  if (window.azTacState && typeof window.azTacState === "object" && window.azTacState !== tac) {
    Object.keys(window.azTacState).forEach(function (k) {
      if (!(k in tac)) tac[k] = window.azTacState[k];
    });
  }
  window.azTacState = tac;
  window.azimuteTacState = tac;
  localStorage.setItem("az_tac_uid", tac.myId);

  const TEAM_SHAPES = [
    { id: "triangulo", label: "Triângulo" },
    { id: "quadrado", label: "Quadrado" },
    { id: "circulo", label: "Círculo" }
  ];

  function normalizeOperatorShape(shapeId) {
    return shapeId === "quadrado" || shapeId === "circulo" ? shapeId : "triangulo";
  }

  function buildOperatorShapeSvg(shapeId, colorHex, sizePx, headingDeg, opts) {
    const sh = normalizeOperatorShape(shapeId);
    const sz = Number(sizePx) || 26;
    const o = opts || {};
    const fillCol = o.emergency ? "#EF4444" : (colorHex || "#C5A869");
    const strokeCol = o.emergency ? "#FFFFFF" : (o.strokeColor || "#0D0D0D");
    const rot = Number.isFinite(Number(headingDeg)) ? Number(headingDeg) : 0;
    const tfAttr = rot ? ` style="transform:rotate(${rot}deg);display:block;"` : ` style="display:block;"`;
    let body = "";
    if (sh === "quadrado") {
      body = `<polygon points="16,1 21,8 11,8" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.6" stroke-linejoin="round"/><rect x="7" y="9" width="18" height="18" rx="2.5" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/>`;
    } else if (sh === "circulo") {
      body = `<polygon points="16,1 21,8 11,8" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="16" cy="18.5" r="9" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/>`;
    } else {
      body = `<polygon points="16,2 27,28 16,22 5,28" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    return `<svg width="${sz}" height="${sz}" viewBox="0 0 32 32"${tfAttr}>${body}</svg>`;
  }

  function isIncomingCommsAllowed(senderSubroomId, senderScope, senderIsEmergency) {
    if (senderIsEmergency) return true;
    const sId = String(senderSubroomId || "geral").trim().toLowerCase() || "geral";
    const myId = String(tac.mySubroomId || "geral").trim().toLowerCase() || "geral";
    const txScope = String(senderScope || "all").toLowerCase();
    if (txScope === "subroom" && sId !== myId) return false;
    if (tac.commsScope === "subroom" && sId !== myId) return false;
    return true;
  }

  function markTacItemDeleted(id) {
    if (!id) return;
    if (!tac.deletedIds || typeof tac.deletedIds !== "object") tac.deletedIds = {};
    tac.deletedIds[String(id)] = Date.now();
  }

  function scheduleRoomPersist() {
    if (window.AzTeamPanel && typeof window.AzTeamPanel.scheduleSaveRoomState === "function") {
      window.AzTeamPanel.scheduleSaveRoomState();
    }
  }

  function getColorHex(id) {
    if (id === "vermelho") return "#EF4444";
    const f = TEAM_PALETTE.find(function (c) { return c.id === id; });
    return f ? f.hex : "#C5A869";
  }

  function isLocalOnlineInRoom() {
    return Boolean(tac.roomCode && (tac.roomJoined || (tac.ws && tac.ws.readyState === 1)));
  }

  function loadSavedFloatPttPos() {
    if (tac.floatPttPos && Number.isFinite(tac.floatPttPos.left) && Number.isFinite(tac.floatPttPos.top)) {
      return tac.floatPttPos;
    }
    try {
      const raw = localStorage.getItem("az_tac_float_ptt_pos_v1");
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Number.isFinite(p.left) && Number.isFinite(p.top)) {
          tac.floatPttPos = { left: p.left, top: p.top };
          return tac.floatPttPos;
        }
      }
    } catch (_) {}
    return null;
  }

  function saveFloatPttPos(pos) {
    if (!pos || !Number.isFinite(pos.left) || !Number.isFinite(pos.top)) return;
    tac.floatPttPos = { left: Math.round(pos.left), top: Math.round(pos.top) };
    try { localStorage.setItem("az_tac_float_ptt_pos_v1", JSON.stringify(tac.floatPttPos)); } catch (_) {}
  }

  function computeSafeFloatingPttPos(group) {
    const vvW = window.innerWidth || document.documentElement.clientWidth || 360;
    const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const vvTop = window.visualViewport ? (window.visualViewport.offsetTop || 0) : 0;
    const gW = Math.max(44, group.offsetWidth || 104);
    const gH = Math.max(44, group.offsetHeight || 44);
    const navEl = document.getElementById("mobileBottomNav");
    const navRect = (navEl && window.getComputedStyle(navEl).display !== "none") ? navEl.getBoundingClientRect() : null;
    const bottomReserve = (navRect && navRect.height > 0 && navRect.top < vvH) ? Math.max(72, vvH - navRect.top + 10) : 72;
    const maxY = Math.max(52, vvH - gH - bottomReserve);
    const defX = 12;
    const defY = maxY;
    const saved = loadSavedFloatPttPos() || { left: defX, top: defY };
    let x = Math.min(Math.max(8, saved.left), Math.max(8, vvW - gW - 8));
    let y = Math.min(Math.max(vvTop + 48, saved.top), maxY);

    const avoidIds = ["azNexoCopilotWidget"];
    const ae = document.activeElement;
    const avoidRects = [];
    avoidIds.forEach(function (id) {
      const el = document.getElementById(id);
      if (el && window.getComputedStyle(el).display !== "none") {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) avoidRects.push(r);
      }
    });
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT")) {
      const ar = ae.getBoundingClientRect();
      if (ar.width > 0 && ar.height > 0) avoidRects.push(ar);
    }

    const overlaps = function (px, py, r) {
      return px < (r.right + 8) && (px + gW) > (r.left - 8) && py < (r.bottom + 8) && (py + gH) > (r.top - 8);
    };
    for (let i = 0; i < avoidRects.length; i++) {
      const r = avoidRects[i];
      if (!overlaps(x, y, r)) continue;
      const aboveY = r.top - gH - 12;
      if (aboveY >= vvTop + 48) {
        y = aboveY;
      } else {
        const rightX = r.right + 12;
        if (rightX + gW <= vvW - 8) x = rightX;
        else x = Math.max(8, Math.min(vvW - gW - 8, r.left - gW - 12));
      }
    }
    x = Math.min(Math.max(8, x), Math.max(8, vvW - gW - 8));
    y = Math.min(Math.max(vvTop + 48, y), maxY);
    return { left: Math.round(x), top: Math.round(y) };
  }

  function getRoomOnlineCount() {
    const mateCount = Object.keys(tac.teammates || {}).length;
    return isLocalOnlineInRoom() ? (1 + mateCount) : mateCount;
  }

  function hexToRgb(hex) {
    let h = String(hex || "").trim().replace(/^#/, "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function getRelativeLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return 0.5;
    const ch = rgb.map(function (v) {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  function calcContrastRatio(lumA, lumB) {
    const hi = Math.max(lumA, lumB);
    const lo = Math.min(lumA, lumB);
    return (hi + 0.05) / (lo + 0.05);
  }

  function isCurrentViewerDarkBg() {
    const theme = localStorage.getItem("az_geo_map_theme") || "light";
    return Boolean(tac.satMode || theme !== "light");
  }

  function getUsedTeamHexSet() {
    const used = new Set();
    used.add(getColorHex(tac.myColorId).toUpperCase());
    Object.values(tac.teammates || {}).forEach(function (m) {
      if (m && m.colorId) used.add(getColorHex(m.colorId).toUpperCase());
    });
    return used;
  }

  function isColorNearUsed(candidateHex, usedSet) {
    const candUp = String(candidateHex || "").toUpperCase();
    if (usedSet.has(candUp)) return true;
    const cRgb = hexToRgb(candUp);
    if (!cRgb) return false;
    let conflict = false;
    usedSet.forEach(function (uHex) {
      const uRgb = hexToRgb(uHex);
      if (!uRgb) return;
      const dist = Math.hypot(cRgb[0] - uRgb[0], cRgb[1] - uRgb[1], cRgb[2] - uRgb[2]);
      if (dist < 42) conflict = true;
    });
    return conflict;
  }

  // Preserva sempre a cor escolhida do operador (Azul, Verde, Dourado, etc.) nos marcadores, ícones e linhas;
  // ajusta apenas quando a cor ficaria praticamente invisível contra o fundo (ex.: branco no claro / preto no escuro).
  function resolveSmartDisplayColor(origHex, role) {
    const raw = (origHex || "#C5A869").trim();
    const rgb = hexToRgb(raw);
    if (!rgb) return raw;
    const isDarkBg = isCurrentViewerDarkBg();
    const bgLum = isDarkBg ? 0.035 : 0.78;
    const colLum = getRelativeLuminance(raw);
    const ratio = calcContrastRatio(colLum, bgLum);
    const minRatio = role === "grg" ? 2.8 : 1.28;
    if (ratio >= minRatio) return raw;

    const lightBgSafe = ["#1D4ED8", "#991B1B", "#047857", "#B45309", "#9A3412", "#0F766E", "#0369A1", "#374151"];
    const darkBgSafe = ["#38BDF8", "#F8FAFC", "#FDE047", "#C5A869", "#06B6D4", "#4ADE80", "#FB923C", "#2DD4BF"];
    const pool = isDarkBg ? darkBgSafe : lightBgSafe;
    const used = getUsedTeamHexSet();

    for (let i = 0; i < pool.length; i++) {
      if (!isColorNearUsed(pool[i], used)) return pool[i];
    }
    for (let i = 0; i < pool.length; i++) {
      if (!used.has(pool[i].toUpperCase())) return pool[i];
    }
    return pool[0];
  }

  function cloneTacData(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return obj; }
  }

  function showToast(msg, ms, isAlert) {
    const el = document.getElementById("azTacHudToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("is-alert", Boolean(isAlert));
    el.style.display = "block";
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = "none"; }, ms || 3400);
  }

  function vibratePattern(pat) {
    if (navigator.vibrate) { try { navigator.vibrate(pat); } catch (_) {} }
  }

  function formatDistance(meters) {
    if (meters >= 1000) return (meters / 1000).toFixed(2) + " km";
    return Math.round(meters) + " m";
  }

  function closeDock() {
    tac.dockOpen = false;
    document.getElementById("azAtakRightDock").classList.remove("is-open");
    document.getElementById("azAtakHamburgerBtn").classList.remove("is-active");
    if (typeof syncSinglePttMode === "function") syncSinglePttMode();
  }

  function syncHamburgerAndDockToolsUi() {
    const anyArmed = Boolean(
      tac.drawActive || tac.eraserActive || tac.rulerActive || tac.crumbRouteActive || tac.toolMode
    );
    const hBtn = document.getElementById("azAtakHamburgerBtn");
    if (hBtn) hBtn.classList.toggle("has-armed-tool", anyArmed);

    const tileStates = {
      draw_free: Boolean(tac.drawActive),
      eraser_tool: Boolean(tac.eraserActive),
      toggle_ruler: Boolean(tac.rulerActive),
      draw_route: Boolean(tac.crumbRouteActive),
      trail_tool: Boolean(tac.trailActive),
      wasp_tool: tac.toolMode === "wasp_pick",
      flag_tool: tac.toolMode === "flag_pick",
      text_tool: tac.toolMode === "text_pick",
      gpe: tac.toolMode === "gpe",
      pin_edit: tac.toolMode === "pin_edit",
      vtr_pin: tac.toolMode === "vtr_pin",
      circle_tool: tac.toolMode === "circle_pick",
      bloodhound_pick: tac.toolMode === "bloodhound_pick",
      trace_escada: tac.toolMode === "trace_escada",
      trace_beco: tac.toolMode === "trace_beco",
      trace_cerca: tac.toolMode === "trace_cerca",
      trace_barricada: tac.toolMode === "trace_barricada",
      planta_tool: Boolean(tac.editingFloorplanId || document.getElementById("azPlantaModal")?.classList.contains("is-open"))
    };
    Object.keys(tileStates).forEach(function (actKey) {
      const tile = document.querySelector(`[data-grid-act="${actKey}"]`);
      if (tile) tile.classList.toggle("is-on", tileStates[actKey]);
    });
    const undoBtn = document.getElementById("azFloatUndoBtn");
    const redoBtn = document.getElementById("azFloatRedoBtn");
    if (undoBtn) {
      const hasU = Array.isArray(tac.undoHistory) && tac.undoHistory.length > 0;
      undoBtn.style.opacity = hasU ? "1" : "0.45";
    }
    if (redoBtn) {
      const hasR = Array.isArray(tac.redoHistory) && tac.redoHistory.length > 0;
      redoBtn.style.opacity = hasR ? "1" : "0.45";
    }
    const barTile = document.querySelector('[data-grid-act="undo_redo_bar"]');
    const undoBar = document.getElementById("azFloatingUndoRedoBar");
    if (barTile && undoBar) {
      barTile.classList.toggle("is-on", undoBar.classList.contains("is-open"));
    }
  }

  function isFreeDrawOrEraseToolArmed() {
    return Boolean(tac.drawActive || tac.eraserActive);
  }

  function isPickOrTraceToolArmed() {
    return Boolean(
      tac.rulerActive ||
      tac.crumbRouteActive ||
      (tac.toolMode && tac.toolMode !== "null")
    );
  }

  function isAnyCanvasInputToolArmed() {
    return isFreeDrawOrEraseToolArmed() || isPickOrTraceToolArmed();
  }

  function syncMapToolInteractionLock(m) {
    if (!m) return;
    const drawOrErase = isFreeDrawOrEraseToolArmed();
    const isTextPick = tac.toolMode === "text_pick";
    const panLockTool = drawOrErase || isTextPick;
    const anyCanvasTool = isAnyCanvasInputToolArmed();
    const fullLock = Boolean(tac.mapLocked);
    try {
      if (m.dragPan) (panLockTool || fullLock) ? m.dragPan.disable() : m.dragPan.enable();
      if (m.touchZoomRotate) {
        if (panLockTool || fullLock) {
          m.touchZoomRotate.disable();
        } else {
          m.touchZoomRotate.enable();
          if (typeof m.touchZoomRotate.enableRotation === "function") m.touchZoomRotate.enableRotation();
        }
      }
      if (m.doubleClickZoom) (panLockTool || fullLock) ? m.doubleClickZoom.disable() : m.doubleClickZoom.enable();
      if (m.dragRotate) fullLock ? m.dragRotate.disable() : m.dragRotate.enable();
      if (m.scrollZoom) fullLock ? m.scrollZoom.disable() : m.scrollZoom.enable();
      if (m.touchPitch) (drawOrErase || fullLock) ? m.touchPitch.disable() : m.touchPitch.enable();
      if (m.boxZoom) fullLock ? m.boxZoom.disable() : m.boxZoom.enable();
      const c = typeof m.getContainer === "function" ? m.getContainer() : null;
      const cv = typeof m.getCanvas === "function" ? m.getCanvas() : null;
      const ta = anyCanvasTool ? "none" : "";
      if (c) c.style.touchAction = ta;
      if (cv) cv.style.touchAction = ta;
    } catch (_) {}
  }

  function syncAllMapsToolLocks() {
    if (typeof scanAndCaptureExistingMaps === "function") {
      try { scanAndCaptureExistingMaps(); } catch (_) {}
    }
    if (document.body) {
      document.body.classList.toggle("az-pen-drawing", isFreeDrawOrEraseToolArmed());
      document.body.classList.toggle("az-tool-armed", isAnyCanvasInputToolArmed());
    }
    tac.maps.forEach(syncMapToolInteractionLock);
  }

  // Garante exclusividade estrita: apenas UMA ferramenta armada por vez
  function disarmAllTacticalTools(exceptAct) {
    if (exceptAct !== "draw_free") tac.drawActive = false;
    if (exceptAct !== "eraser_tool") tac.eraserActive = false;
    if (exceptAct !== "toggle_ruler") tac.rulerActive = false;
    if (exceptAct !== "draw_route") tac.crumbRouteActive = false;
    const toolMap = {
      wasp_tool: "wasp_pick",
      flag_tool: "flag_pick",
      text_tool: "text_pick",
      gpe: "gpe",
      pin_edit: "pin_edit",
      vtr_pin: "vtr_pin",
      circle_tool: "circle_pick",
      bloodhound_pick: "bloodhound_pick",
      grg_home_pick: "grg_home_pick",
      trace_escada: "trace_escada",
      trace_beco: "trace_beco",
      trace_cerca: "trace_cerca",
      trace_barricada: "trace_barricada"
    };
    if (!exceptAct || toolMap[exceptAct] !== tac.toolMode) {
      tac.toolMode = null;
      if (tac.activeTraceId && (!exceptAct || !String(exceptAct).startsWith("trace_"))) {
        tac.activeTraceId = null;
        tac.activeTraceKind = null;
        if (typeof renderTerrainTracesOnMaps === "function") renderTerrainTracesOnMaps(true);
      }
    }
    tac.maps.forEach(function (m) {
      if (m && typeof m._azResetPointers === "function") m._azResetPointers();
    });
    syncAllMapsToolLocks();
    if (typeof syncHamburgerAndDockToolsUi === "function") syncHamburgerAndDockToolsUi();
    if (typeof syncPenDockUi === "function") syncPenDockUi();
  }

  function finishActiveTacticalTool() {
    const wasTrace = Boolean(tac.toolMode && tac.toolMode.startsWith("trace_"));
    const prevTrc = wasTrace && tac.activeTraceId
      ? (tac.terrainTraces || []).find(function (t) { return t.id === tac.activeTraceId; })
      : null;
    if (prevTrc) prevTrc.updatedAt = Date.now();
    disarmAllTacticalTools(null);
    tac.activeTraceId = null;
    tac.activeTraceKind = null;
    if (wasTrace && typeof renderTerrainTracesOnMaps === "function") {
      renderTerrainTracesOnMaps(false);
    }
    if (typeof syncPenDockUi === "function") syncPenDockUi();
    if (typeof refreshLeftControls === "function") refreshLeftControls();
    scheduleRoomPersist();
    if (typeof showToast === "function") showToast("Ferramenta finalizada e salva.");
  }

  function refreshLeftControls() {
    const row = document.getElementById("azLeftControlsRow");
    if (row) row.classList.remove("is-visible");
    const routePill = document.getElementById("azActiveRouteClearPill");
    if (routePill) {
      const hasAnyRoute = Boolean(tac.hasActiveRoute || (Array.isArray(tac.breadcrumbs) && tac.breadcrumbs.length > 0));
      routePill.classList.toggle("is-open", hasAnyRoute);
    }
    syncAllMapsToolLocks();
    syncHamburgerAndDockToolsUi();
    if (typeof syncPenDockUi === "function") syncPenDockUi();
    if (typeof syncWaspHudBar === "function") syncWaspHudBar();
    scheduleRoomPersist();
  }

  function getIceServers() {
    if (window.AzTransport && typeof window.AzTransport.getIceServers === "function") {
      return window.AzTransport.getIceServers();
    }
    return [];
  }

  function speakReceivedTacticalText(text) {
    if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function" && !window.AzAudioRouteGuard.hasHeadphones()) {
      return;
    }
    if (typeof window.azSpeakTacticalText === "function") window.azSpeakTacticalText(text);
  }

  /* =====================================================================
     MOTORES DE RÁDIO PTT (3 OPÇÕES ISOLADAS: WEBM | PCM 16KHZ | WEBRTC P2P)
     ===================================================================== */
  function unlockAudioOutput() {
    if (!tac.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) tac.audioCtx = new AudioCtx();
    }
    if (tac.audioCtx && tac.audioCtx.state === "suspended") {
      tac.audioCtx.resume().catch(function () {});
    }
    if (!tac.rxAudioEl) {
      tac.rxAudioEl = new Audio();
      tac.rxAudioEl.preload = "auto";
    }
  }
  document.addEventListener("pointerdown", unlockAudioOutput, { passive: true });

  function playTone(f1, f2, dur, vol) {
    if (tac.audioMuted) return;
    try {
      unlockAudioOutput();
      const ctx = tac.audioCtx;
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      gain.gain.value = vol || 0.2;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(f1, now);
      if (f2) osc.frequency.setValueAtTime(f2, now + dur / 2);
      osc.start(now);
      osc.stop(now + dur);
    } catch (_) {}
  }

  function syncRadioPriorityState() {
    const now = Date.now();
    const active = Boolean(
      tac.isRecordingPtt ||
      tac.rxPlaying ||
      (tac._pcmRxUntilMs && now < tac._pcmRxUntilMs) ||
      (tac.rtcRemoteTxUntilMs && now < tac.rtcRemoteTxUntilMs)
    );
    if (window.AzVoiceJarvis && typeof window.AzVoiceJarvis.setRadioActive === "function") {
      window.AzVoiceJarvis.setRadioActive(active);
    }
    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.syncRadioMuteState === "function") {
      window.AzVoiceTactical.syncRadioMuteState(active);
    }
  }

  function setSpeakerBanner(qra, show) {
    const b = document.getElementById("azActiveSpeakerBanner");
    const t = document.getElementById("azActiveSpeakerText");
    if (!b || !t) return;
    if (show && qra) { t.textContent = `${qra} TRANSMITINDO`; b.classList.add("is-on"); }
    else b.classList.remove("is-on");
  }

  function updateEngineHint() {
    const hint = document.getElementById("azPttEngineHint");
    if (!hint) return;
    if (tac.pttEngine === "pcm_binary") {
      hint.textContent = "Modo 2 ativo: AudioWorklet 16kHz + VAD cifrado AES-GCM fora da UI.";
    } else if (tac.pttEngine === "webrtc_p2p") {
      hint.textContent = "Modo 3 ativo: WebRTC P2P Opus com fallback automático Opus AES-GCM.";
    } else {
      hint.textContent = "Modo 1 ativo: blocos curtos Opus WebM cifrados em AES-GCM.";
    }
  }

  function syncPttUi() {
    const fb = document.getElementById("azFloatingMapPttBtn");
    const db = document.getElementById("azPttHoldBtn");
    const wb = document.getElementById("azWaPttBtn");
    const txActive = Boolean(tac.isRecordingPtt || tac._pttStarting);
    if (fb) { fb.classList.toggle("is-tx", txActive); fb.textContent = txActive ? "TX ATIVO" : "PTT"; }
    if (db) { db.classList.toggle("is-tx", txActive); db.textContent = txActive ? "NO AR • CLIQUE P/ ENCERRAR" : "TRANSMITIR PTT (OU FONE P2)"; }
    if (wb) { wb.classList.toggle("is-tx", txActive); wb.textContent = txActive ? "TX ATIVO" : "PTT"; }
    try {
      if (typeof navigator !== "undefined" && navigator.mediaSession && tac.roomCode) {
        navigator.mediaSession.playbackState = txActive ? "playing" : "paused";
      }
    } catch (_) {}
    syncRadioPriorityState();
  }

  // --- MOTOR 1: BLOCOS WEBM (ATUAL) ---
  function dataUrlToBlob(dataUrl) {
    const parts = dataUrl.split(",");
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "audio/webm";
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function notifyIncomingPttThrottled(qra, subroomId) {
    if (!window.AzNotificationHub || typeof window.AzNotificationHub.notifyIncomingRoomEvent !== "function") return;
    if (typeof document === "undefined" || !document.hidden) return;
    const now = Date.now();
    if (tac._lastPttNotifAt && now - tac._lastPttNotifAt < 5000) return;
    tac._lastPttNotifAt = now;
    window.AzNotificationHub.notifyIncomingRoomEvent({
      kind: "ptt",
      qra: qra || "OPERADOR",
      room: tac.roomCode || "SALA",
      subroomId: subroomId || "geral",
      text: "Transmissao de Voz PTT"
    });
  }

  function hasHeadphonesForAutoGroupAudio() { return true; })();