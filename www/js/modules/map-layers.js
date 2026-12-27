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
    { id: "new_reagrupar", label: "REAGRUPAR", cls: "is-hunt", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/></svg>' },
    { id: "new_ponto_futuro", label: "DESTINO", svg: '<svg viewBox="0 0 24 24"><path d="M12 2l7 7-7 7-7-7 7-7z"/><circle cx="12" cy="9" r="2.2"/><path d="M12 16v6"/></svg>' },
    { id: "clear_route", label: "APG ROTA", cls: "is-trash", svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><path d="M8.5 16.5L13 12"/><line x1="15" y1="5" x2="21" y2="11"/><line x1="21" y1="5" x2="15" y2="11"/></svg>' },
    { id: "orbit_point", label: "ORBITAR", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3.6" y1="9" x2="20.4" y2="9"/><line x1="3.6" y1="15" x2="20.4" y2="15"/><path d="M12 3a13 13 0 0 1 0 18"/><path d="M12 3a13 13 0 0 0 0 18"/></svg>' },
    { id: "drone_mode", label: "DRONE", svg: '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M7 7l3 3"/><path d="M17 7l-3 3"/><path d="M7 17l3-3"/><path d="M17 17l-3-3"/><rect x="10" y="10" width="4" height="4" rx="1"/></svg>' }
  ];

  const DEFAULT_MAP_WHEEL_FAVS = ["new_pin", "new_prio", "new_photo", "new_circle", "new_flag", "orbit_point", "new_ponto_futuro"];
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
    { id: "hexagono", label: "01 · CMT (Hexágono)" },
    { id: "circulo", label: "02 · MPT (Círculo)" },
    { id: "triangulo", label: "03 · P1 (Triângulo)" },
    { id: "losango", label: "04 · P2 (Losango)" },
    { id: "quadrado_cruz", label: "Drone (Quadrado Cruz)" },
    { id: "quadrado", label: "K9 (Quadrado)" }
  ];

  function normalizeOperatorShape(shapeId) {
    const s = String(shapeId || "").trim().toLowerCase();
    if (s === "hexagono" || s === "triangulo" || s === "circulo" || s === "losango" || s === "quadrado_cruz" || s === "quadrado") return s;
    return "triangulo";
  }

  function resolveShapeForFunctionRole(roleRaw, fallbackShape) {
    const r = String(roleRaw || "").trim().toUpperCase();
    if (!r) return normalizeOperatorShape(fallbackShape);
    if (r.indexOf("ADM") >= 0 || r.indexOf("CMT") >= 0 || r.indexOf("01") === 0 || r.indexOf("COMANDANTE") >= 0) return "hexagono";
    if (r.indexOf("MPT") >= 0 || r.indexOf("MOT") >= 0 || r.indexOf("02") === 0 || r.indexOf("VIATURA") >= 0 || r.indexOf("VTR") >= 0) return "circulo";
    if (r.indexOf("P1") >= 0 || r.indexOf("03") === 0 || r.indexOf("PONTA") >= 0) return "triangulo";
    if (r.indexOf("P2") >= 0 || r.indexOf("04") === 0 || r.indexOf("APOIO") >= 0) return "losango";
    if (r.indexOf("DRONE") >= 0 || r.indexOf("RPAS") >= 0) return "quadrado_cruz";
    if (r.indexOf("K9") >= 0) return "quadrado";
    if (r.indexOf("INTEGRANTE") >= 0 || r.indexOf("PE") >= 0) return "circulo";
    return normalizeOperatorShape(fallbackShape);
  }

  function buildOperatorShapeSvg(shapeId, colorHex, sizePx, headingDeg, opts) {
    const o = opts || {};
    const sh = o.funcRole ? resolveShapeForFunctionRole(o.funcRole, shapeId) : normalizeOperatorShape(shapeId);
    const sz = Number(sizePx) || 28;
    const fillCol = o.emergency ? "#EF4444" : (colorHex || "#C5A869");
    const strokeCol = o.emergency ? "#FFFFFF" : (o.strokeColor || "#0D0D0D");
    const rot = Number.isFinite(Number(headingDeg)) ? Number(headingDeg) : 0;
    const tfAttr = rot ? ` style="transform:rotate(${rot}deg);display:block;overflow:visible;"` : ` style="display:block;overflow:visible;"`;
    const showCone = o.visionCone !== false;
    const cone = showCone
      ? `<path d="M16,18 L2,-11 A22,22 0 0,1 30,-11 Z" fill="${fillCol}" fill-opacity="0.14" stroke="${fillCol}" stroke-opacity="0.72" stroke-width="1.15" stroke-linejoin="round"/>`
      : "";
    const tip = `<polygon points="16,0.4 20.6,7.2 11.4,7.2" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1.5" stroke-linejoin="round"/>`;
    let body = "";
    if (sh === "hexagono") {
      body = `${tip}<polygon points="16,8 25.6,13.3 25.6,23.7 16,29 6.4,23.7 6.4,13.3" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2" stroke-linejoin="round"/>`;
    } else if (sh === "circulo") {
      body = `${tip}<circle cx="16" cy="18.5" r="8.8" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/>`;
    } else if (sh === "losango") {
      body = `${tip}<polygon points="16,7.6 26.4,18.5 16,29.4 5.6,18.5" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2" stroke-linejoin="round"/>`;
    } else if (sh === "quadrado_cruz") {
      body = `${tip}<rect x="7" y="9" width="18" height="18" rx="2.2" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/><line x1="16" y1="11.5" x2="16" y2="24.5" stroke="${strokeCol}" stroke-width="2"/><line x1="9.5" y1="18" x2="22.5" y2="18" stroke="${strokeCol}" stroke-width="2"/>`;
    } else if (sh === "quadrado") {
      body = `${tip}<rect x="7" y="9" width="18" height="18" rx="2.5" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2"/>`;
    } else {
      body = `${tip}<polygon points="16,7.8 26.6,27.6 16,22.8 5.4,27.6" fill="${fillCol}" stroke="${strokeCol}" stroke-width="2" stroke-linejoin="round"/>`;
    }
    return `<svg width="${sz}" height="${sz}" viewBox="0 0 32 32" data-shape="${sh}"${tfAttr}>${cone}${body}</svg>`;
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
      if (m.scrollZoom) (panLockTool || fullLock) ? m.scrollZoom.disable() : m.scrollZoom.enable();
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
    if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function" && false) {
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
  document.addEventListener("pointerdown", function () { try { if (typeof localStorage !== "undefined" && localStorage.getItem("az_radio_audio") === "true") unlockAudioOutput(); } catch (_) {} }, { passive: true });

  function playTone(f1, f2, dur, vol, isManual) {
    return false;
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

  function hasHeadphonesForAutoGroupAudio() {
    if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function") {
      return true;
    }
    return true;
  }

  function enqueueWebmChunk(dataUrl, qra, uid, subroomId, scope) {
    if (tac.audioMuted || !dataUrl) return;
    if (uid && tac.audioBlockedUids && tac.audioBlockedUids.has(uid)) return;
    const mate = uid && tac.teammates ? tac.teammates[uid] : null;
    if (!isIncomingCommsAllowed(subroomId || (mate && mate.subroomId), scope, mate && mate.emergency)) return;
    notifyIncomingPttThrottled(qra || (mate && mate.qra), subroomId);
    if (!hasHeadphonesForAutoGroupAudio()) {
      setSpeakerBanner((qra || "OPERADOR") + " (SIGILO SEM FONE)", true);
      clearTimeout(tac._pcmBannerTimer);
      tac._pcmBannerTimer = setTimeout(function () { setSpeakerBanner("", false); }, 1600);
      return;
    }
    tac.rxAudioQueue.push({ dataUrl: dataUrl, qra: qra });
    drainWebmQueue();
  }

  async function drainWebmQueue() {
    if (tac.rxPlaying || tac.rxAudioQueue.length === 0) return;
    tac.rxPlaying = true;
    syncRadioPriorityState();
    const item = tac.rxAudioQueue.shift();
    setSpeakerBanner(item.qra, true);
    let objUrl = null;
    try {
      unlockAudioOutput();
      const blob = dataUrlToBlob(item.dataUrl);
      objUrl = URL.createObjectURL(blob);
      const player = tac.rxAudioEl || new Audio();
      player.src = objUrl;
      player.volume = 1.0;
      await new Promise(function (resolve) {
        const done = function () { player.onended = null; player.onerror = null; resolve(); };
        player.onended = done;
        player.onerror = done;
        const p = player.play();
        if (p && typeof p.catch === "function") p.catch(done);
      });
    } catch (_) {}
    if (objUrl) try { URL.revokeObjectURL(objUrl); } catch (_) {}
    tac.rxPlaying = false;
    if (tac.rxAudioQueue.length > 0) drainWebmQueue();
    else {
      setSpeakerBanner("", false);
      syncRadioPriorityState();
    }
  }

  function recordSingleWebmSegment() {
    if (!tac.isRecordingPtt || !tac.pttStream) return;
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : (MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "");
    const rec = mime ? new MediaRecorder(tac.pttStream, { mimeType: mime, audioBitsPerSecond: 16000 }) : new MediaRecorder(tac.pttStream);
    const chunks = [];
    tac.activeSegmentRec = rec;

    rec.ondataavailable = function (e) { if (e.data && e.data.size > 0) chunks.push(e.data); };
    rec.onstop = function () {
      if (tac.isRecordingPtt) recordSingleWebmSegment();
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (blob.size > 160) {
        const reader = new FileReader();
        reader.onloadend = function () {
          const dataUrl = String(reader.result || "");
          if (dataUrl) broadcastPacket({
            kind: "ptt_chunk",
            audio: dataUrl,
            subroomId: tac.mySubroomId || "geral",
            scope: tac.commsScope || "all"
          });
        };
        reader.readAsDataURL(blob);
      }
    };
    rec.start();
    clearTimeout(tac.pttSegmentTimer);
    tac.pttSegmentTimer = setTimeout(function () {
      if (rec.state !== "inactive") { try { rec.stop(); } catch (_) {} }
    }, 480);
  }

  // --- MOTOR 2: AUDIOCONTEXT 16KHZ MONO BINÁRIO MQTT ---
  function downsampleTo16kInt16(float32Buf, inSampleRate) {
    const outRate = 16000;
    const ratio = inSampleRate / outRate;
    const newLen = Math.round(float32Buf.length / ratio);
    const result = new Int16Array(newLen);
    let offsetResult = 0, offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0, count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Buf.length; i++) {
        accum += float32Buf[i];
        count++;
      }
      const s = Math.max(-1, Math.min(1, count > 0 ? accum / count : 0));
      result[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return new Uint8Array(result.buffer);
  }

  function pushRamPttReplay(qra, pcmBytes) {
    if (!tac.rxRamReplay) tac.rxRamReplay = [];
    tac.rxRamReplay.push({ ts: Date.now(), qra: qra || "OPERADOR", pcm: pcmBytes });
    if (tac.rxRamReplay.length > 250) tac.rxRamReplay.shift();
  }

  function broadcastBinaryPcmFrame(pcmBytes) {
    if (!tac.roomCode || !pcmBytes || !pcmBytes.length) return;
    const header = new Uint8Array(48);
    const enc = new TextEncoder();
    header.set(enc.encode(tac.myId.slice(0, 16)), 0);
    header.set(enc.encode((tac.myQra || "OPERADOR").slice(0, 16)), 16);
    header[32] = 0x41; // 'A'
    header[33] = 0x5A; // 'Z'
    header[34] = tac.commsScope === "subroom" ? 1 : 0;
    header.set(enc.encode(String(tac.mySubroomId || "geral").slice(0, 12)), 35);
    const plainFrame = new Uint8Array(48 + pcmBytes.length);
    plainFrame.set(header, 0);
    plainFrame.set(pcmBytes, 48);

    const sendWire = function (wireFrame) {
      if (!tac.roomCode) return;
      if (tac.bc) {
        tac.bc.postMessage({ room: tac.roomCode.toUpperCase(), pcmFrame: wireFrame });
      }
      if (tac.ws && tac.ws.readyState === 1) {
        const pcmTopic = getTopicPrefix() + "/pcm/" + roomTopicHash(tac.roomCode);
        tac.ws.send(buildMqttPublishFrame(pcmTopic, wireFrame));
      }
    };

    if (window.AzCrypto && typeof window.AzCrypto.encryptBytes === "function") {
      window.AzCrypto.encryptBytes(plainFrame, getRoomSecretKey()).then(sendWire).catch(function () {});
    }
  }

  async function playBinaryPcmFrame(rawBytes) {
    if (tac.audioMuted || !rawBytes || rawBytes.length <= 34) return;
    let frameBytes = rawBytes;
    if (window.AzCrypto && typeof window.AzCrypto.decryptBytes === "function") {
      frameBytes = await window.AzCrypto.decryptBytes(rawBytes, getRoomSecretKey());
      if (!frameBytes || frameBytes.length <= 34) return;
    }
    const dec = new TextDecoder();
    const senderUid = dec.decode(frameBytes.slice(0, 16)).replace(/\0/g, "").trim();
    if (!senderUid || senderUid === tac.myId) return;
    if (tac.audioBlockedUids && tac.audioBlockedUids.has(senderUid)) return;
    const senderQra = dec.decode(frameBytes.slice(16, 32)).replace(/\0/g, "").trim() || "OPERADOR";
    let hdrSize = 32;
    let senderScope = "all";
    let senderSubroomId = (tac.teammates[senderUid] && tac.teammates[senderUid].subroomId) || "geral";
    if (frameBytes.length > 50 && frameBytes[32] === 0x41 && frameBytes[33] === 0x5A) {
      hdrSize = 48;
      senderScope = frameBytes[34] === 1 ? "subroom" : "all";
      const decSub = dec.decode(frameBytes.slice(35, 48)).replace(/\0/g, "").trim();
      if (decSub) senderSubroomId = decSub;
    }
    const mateRef = tac.teammates[senderUid];
    if (!isIncomingCommsAllowed(senderSubroomId, senderScope, mateRef && mateRef.emergency)) return;

    const pcmRaw = frameBytes.slice(hdrSize);
    pushRamPttReplay(senderQra, pcmRaw);
    notifyIncomingPttThrottled(senderQra, senderSubroomId);
    if (!hasHeadphonesForAutoGroupAudio()) {
      setSpeakerBanner(senderQra + " (SIGILO SEM FONE)", true);
      clearTimeout(tac._pcmBannerTimer);
      tac._pcmBannerTimer = setTimeout(function () { setSpeakerBanner("", false); }, 1600);
      return;
    }
    scheduleInt16PcmPlayback(pcmRaw, senderQra);
  }

  function scheduleInt16PcmPlayback(pcmRaw, senderQra) {
    const alignedLen = pcmRaw.byteLength - (pcmRaw.byteLength % 2);
    if (alignedLen <= 0) return;
    const view = new DataView(pcmRaw.buffer, pcmRaw.byteOffset, alignedLen);
    const samples = alignedLen / 2;

    unlockAudioOutput();
    const ctx = tac.audioCtx;
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume().catch(function () {});

    const audioBuf = ctx.createBuffer(1, samples, 16000);
    const ch = audioBuf.getChannelData(0);
    for (let i = 0; i < samples; i++) ch[i] = view.getInt16(i * 2, true) / 32768;

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    if (!tac.pcmNextPlayTime || tac.pcmNextPlayTime < now || tac.pcmNextPlayTime > now + 1.5) {
      tac.pcmNextPlayTime = now + 0.04;
    }
    src.start(tac.pcmNextPlayTime);
    tac.pcmNextPlayTime += audioBuf.duration;

    const holdMs = Math.max(550, Math.round((tac.pcmNextPlayTime - ctx.currentTime) * 1000) + 300);
    tac._pcmRxUntilMs = Date.now() + holdMs;
    syncRadioPriorityState();
    setSpeakerBanner(senderQra, true);
    clearTimeout(tac._pcmBannerTimer);
    tac._pcmBannerTimer = setTimeout(function () {
      tac._pcmRxUntilMs = 0;
      setSpeakerBanner("", false);
      syncRadioPriorityState();
    }, holdMs);
  }

  window.azReplayLastPtt = function () {
    if (!tac.rxRamReplay || !tac.rxRamReplay.length) {
      showToast("Nenhuma transmissão recente na RAM.");
      return 0;
    }
    const cutoff = Date.now() - 30000;
    const items = tac.rxRamReplay.filter(function (it) { return it.ts >= cutoff; });
    if (!items.length) { showToast("Buffer RAM de 30s vazio."); return 0; }
    tac.pcmNextPlayTime = 0;
    items.forEach(function (it) { scheduleInt16PcmPlayback(it.pcm, "REPLAY • " + it.qra); });
    return items.length;
  };

  async function startPcmBinaryStream() {
    unlockAudioOutput();
    const ctx = tac.audioCtx;
    if (!ctx) throw new Error("AudioContext indisponível");
    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch (_) {}
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (!tac.isRecordingPtt || tac._pttCancelRequested) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      return;
    }
    tac.pttStream = stream;
    const source = ctx.createMediaStreamSource(stream);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      try {
        if (!ctx._azPttWorkletReady) {
          await ctx.audioWorklet.addModule("./js/modules/comms/ptt-worklet.js");
          ctx._azPttWorkletReady = true;
        }
        const workletNode = new AudioWorkletNode(ctx, "az-ptt-processor");
        workletNode.port.onmessage = function (ev) {
          if (ev.data && ev.data.pcm) broadcastBinaryPcmFrame(ev.data.pcm); if (ev.data && ev.data.meshBurstPcm && window.AzMeshCodec && typeof window.AzMeshCodec.ingestPcmBurst === "function") window.AzMeshCodec.ingestPcmBurst(ev.data.meshBurstPcm, 16000);
        };
        source.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(ctx.destination);
        tac.pcmSource = source;
        tac.pcmProcessor = workletNode;
        tac.pcmSilentGain = silentGain;
        return;
      } catch (_) {}
    }

    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = function (ev) {
      if (!tac.isRecordingPtt) return;
      const input = ev.inputBuffer.getChannelData(0);
      broadcastBinaryPcmFrame(downsampleTo16kInt16(input, ctx.sampleRate));
    };
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
    tac.pcmSource = source;
    tac.pcmProcessor = processor;
    tac.pcmSilentGain = silentGain;
  }

  function stopPcmBinaryStream() {
    if (tac.pcmProcessor) {
      try {
        if (tac.pcmProcessor.port && typeof tac.pcmProcessor.port.postMessage === "function") {
          tac.pcmProcessor.port.postMessage({ cmd: "flush" });
        }
      } catch (_) {}
      try { tac.pcmProcessor.disconnect(); } catch (_) {}
      tac.pcmProcessor = null;
    }
    if (tac.pcmSource) { try { tac.pcmSource.disconnect(); } catch (_) {} tac.pcmSource = null; }
    if (tac.pcmSilentGain) { try { tac.pcmSilentGain.disconnect(); } catch (_) {} tac.pcmSilentGain = null; }
  }

  // --- MOTOR 3: WEBRTC P2P (TEMPO REAL DIRETO) ---
  function closeAllRtcPeers() {
    Object.values(tac.rtcPeers).forEach(function (pc) { try { pc.close(); } catch (_) {} });
    tac.rtcPeers = {};
    if (tac.rtcLocalStream) {
      try { tac.rtcLocalStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      tac.rtcLocalStream = null;
    }
  }

  async function ensureRtcLocalStream() {
    if (!tac.rtcLocalStream) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (!tac.isRecordingPtt || tac._pttCancelRequested) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
        throw new Error("PTT cancelado durante captura de áudio");
      }
      tac.rtcLocalStream = stream;
    }
    return tac.rtcLocalStream;
  }

  function getOrCreateRtcPeer(remoteUid, remoteQra) {
    if (tac.rtcPeers[remoteUid]) return tac.rtcPeers[remoteUid];
    const pc = new RTCPeerConnection({
      iceServers: getIceServers()
    });
    tac.rtcPeers[remoteUid] = pc;

    pc.onicecandidate = function (ev) {
      if (ev.candidate) {
        broadcastPacket({ kind: "rtc_ice", targetUid: remoteUid, candidate: ev.candidate });
      }
    };

    pc.oniceconnectionstatechange = function () {
      if ((pc.iceConnectionState === "failed" || pc.iceConnectionState === "disconnected") && tac.isRecordingPtt && !tac.activeSegmentRec) {
        recordSingleWebmSegment();
      }
    };
    pc.ontrack = function (ev) {
      if (tac.audioMuted) return;
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(remoteUid)) return;
      const mateRef = tac.teammates && tac.teammates[remoteUid];
      if (!isIncomingCommsAllowed(mateRef && mateRef.subroomId, mateRef && mateRef._lastRtcScope, mateRef && mateRef.emergency)) return;
      const remoteAudio = new Audio();
      remoteAudio.srcObject = ev.streams[0];
      remoteAudio.autoplay = true;
      remoteAudio.play().catch(function () {});
      tac.rtcRemoteTxUntilMs = Date.now() + 8000;
      syncRadioPriorityState();
      setSpeakerBanner(remoteQra || "ALIADO P2P", true);
    };

    return pc;
  }

  async function startWebRtcPtt() {
    const stream = await ensureRtcLocalStream();
    stream.getAudioTracks().forEach(function (t) { t.enabled = true; });
    const mates = Object.values(tac.teammates).filter(function (m) {
      if (!m || (tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid))) return false;
      if (tac.commsScope === "subroom" && !m.emergency) {
        return String(m.subroomId || "geral").toLowerCase() === String(tac.mySubroomId || "geral").toLowerCase();
      }
      return true;
    });
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i];
      const pc = getOrCreateRtcPeer(m.uid, m.qra);
      if (pc.getSenders().length === 0) {
        stream.getTracks().forEach(function (tr) { pc.addTrack(tr, stream); });
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      broadcastPacket({
        kind: "rtc_offer",
        targetUid: m.uid,
        sdp: offer,
        subroomId: tac.mySubroomId || "geral",
        scope: tac.commsScope || "all"
      });
    }
    broadcastPacket({
      kind: "rtc_tx_state",
      speaking: true,
      subroomId: tac.mySubroomId || "geral",
      scope: tac.commsScope || "all"
    });
  }

  function stopWebRtcPtt() {
    if (tac.rtcLocalStream) {
      tac.rtcLocalStream.getAudioTracks().forEach(function (t) { t.enabled = false; });
    }
    broadcastPacket({ kind: "rtc_tx_state", speaking: false });
  }

  let lastMicPermanentDenialAt = 0;

  async function ensureNativePttMicPermission() {
    const cap = window.Capacitor;
    const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!isNative) {
      return { granted: true, permanentlyDenied: false, reason: "" };
    }
    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.ensureMicrophoneAccess === "function") {
      return await window.AzVoiceTactical.ensureMicrophoneAccess();
    }
    const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
    if (!plug || typeof plug.ensureMicrophonePermission !== "function") {
      return {
        granted: false,
        permanentlyDenied: false,
        reason: "Ponte nativa de microfone indisponível no APK."
      };
    }
    try {
      const res = await plug.ensureMicrophonePermission();
      if (!res || res.granted !== true) {
        return {
          granted: false,
          permanentlyDenied: Boolean(res && res.permanentlyDenied),
          reason: (res && res.error) || "Permissão RECORD_AUDIO negada no Android."
        };
      }
      return { granted: true, permanentlyDenied: false, reason: "" };
    } catch (e) {
      return {
        granted: false,
        permanentlyDenied: false,
        reason: (e && e.message) ? String(e.message) : "Falha ao validar permissão nativa de microfone."
      };
    }
  }

  // --- CONTROLADOR UNIFICADO DO BOTÃO PTT ---
  async function startSelectedPtt() {
    const nowPtt = Date.now();
    if (tac._pttStarting && !tac.isRecordingPtt && tac._pttStartTs && (nowPtt - tac._pttStartTs > 6000)) {
      tac._pttStarting = false;
    }
    if (tac.isRecordingPtt || tac._pttStarting) return;
    unlockAudioOutput();
    if (!tac.roomCode) { showToast("Entre na equipe antes de acionar o PTT."); return; }
    if (!tac.ws || tac.ws.readyState !== 1) {
      connectLiveRoom();
      showToast("Rede desconectada — reconectando sala...", 2600, true);
      return;
    }

    tac._pttStarting = true;
    tac._pttStartTs = nowPtt;
    tac._pttCancelRequested = false;
    syncPttUi();

    try {
      const nativeMic = await ensureNativePttMicPermission();
      if (tac._pttCancelRequested) {
        tac._pttStarting = false;
        syncPttUi();
        return;
      }
      if (!nativeMic.granted) {
        tac._pttStarting = false;
        syncPttUi();
        if (nativeMic.permanentlyDenied) {
          const now = Date.now();
          const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
          if (now - lastMicPermanentDenialAt < 8000 && plug && typeof plug.openAppSettings === "function") {
            lastMicPermanentDenialAt = 0;
            try { await plug.openAppSettings(); } catch (_) {}
            showToast("Abrindo Configurações do App para liberar o microfone.", 3200, true);
          } else {
            lastMicPermanentDenialAt = now;
            showToast("Microfone bloqueado no Android. Toque novamente no PTT para abrir Configurações.", 4200, true);
          }
          return;
        }
        showToast(nativeMic.reason || "Autorize o microfone nas configurações do Android.", 3600, true);
        return;
      }
      if (window.AzVoiceTactical && typeof window.AzVoiceTactical.releaseMicrophoneForPtt === "function") {
        await window.AzVoiceTactical.releaseMicrophoneForPtt();
      }
      if (tac._pttCancelRequested) {
        tac._pttStarting = false;
        syncPttUi();
        return;
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        tac._pttStarting = false;
        syncPttUi();
        showToast(window.isSecureContext ? "API de microfone indisponível na WebView." : "Microfone exige acesso seguro (HTTPS).", 3400, true);
        return;
      }

      tac.isRecordingPtt = true;
      tac._pttStarting = false;
      syncPttUi();
      setSpeakerBanner(`${tac.myQra || "VOCÊ"}`, true);
      vibratePattern(35);

      if (tac.pttEngine === "pcm_binary") {
        await startPcmBinaryStream();
      } else if (tac.pttEngine === "webrtc_p2p") {
        await startWebRtcPtt();
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        tac.pttStream = stream;
        if (tac.isRecordingPtt && !tac._pttCancelRequested) {
          recordSingleWebmSegment();
        }
      }

      if (!tac.isRecordingPtt || tac._pttCancelRequested) {
        tac._pttCancelRequested = false;
        if (tac.pttStream) {
          try { tac.pttStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
          tac.pttStream = null;
        }
        if (tac.isRecordingPtt) stopSelectedPtt();
        else syncPttUi();
        return;
      }

      tac.pttAutoStopTimer = setTimeout(stopSelectedPtt, 25000);
    } catch (err) {
      tac._pttStarting = false;
      tac._pttCancelRequested = false;
      tac.isRecordingPtt = false;
      syncPttUi();
      setSpeakerBanner("", false);
      const errName = (err && err.name) || "";
      const errDetail = (err && err.message) ? String(err.message).slice(0, 80) : "";
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[AZIMUTE PTT] getUserMedia/audio error:", errName, errDetail, err);
      }
      let msg = "Microfone indisponível" + (errName ? ` (${errName})` : ".");
      if (!window.isSecureContext) msg = "Microfone exige acesso seguro (HTTPS).";
      else if (errName === "NotAllowedError" || errName === "PermissionDeniedError") msg = "Permissão de microfone negada na WebView/sistema.";
      else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") msg = "Nenhum microfone encontrado no aparelho.";
      else if (errName === "NotReadableError" || errName === "TrackStartError") msg = "Microfone em uso por outro app/chamada.";
      else if (errName === "SecurityError") msg = "Contexto de segurança bloqueou o microfone.";
      showToast(msg, 3600, true);
    }
  }

  function stopSelectedPtt() {
    try { window.AzPttBridge?.resetHardwareHoldState?.(); } catch (_) {}
    if (tac._pttStarting && !tac.isRecordingPtt) {
      tac._pttCancelRequested = true;
      tac._pttStarting = false;
      syncPttUi();
      return;
    }
    if (!tac.isRecordingPtt) return;
    tac._pttStarting = false;
    tac._pttCancelRequested = false;
    tac.isRecordingPtt = false;
    clearTimeout(tac.pttSegmentTimer);
    clearTimeout(tac.pttAutoStopTimer);

    if (tac.pttEngine === "pcm_binary") {
      stopPcmBinaryStream();
    } else if (tac.pttEngine === "webrtc_p2p") {
      stopWebRtcPtt();
    } else if (tac.activeSegmentRec && tac.activeSegmentRec.state !== "inactive") {
      try { tac.activeSegmentRec.stop(); } catch (_) {}
    }
    tac.activeSegmentRec = null;

    if (tac.pttStream) {
      try { tac.pttStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      tac.pttStream = null;
    }
    syncPttUi();
    setSpeakerBanner("", false);
    vibratePattern(20);
  }

  /* =====================================================================
     CAMADAS DO MAPA, CANETA MULTI-TRAÇO, BORRACHA & MIGALHAS DE PÃO
     ===================================================================== */
  const _pendingStyleRehydrateMaps = typeof WeakSet === "function" ? new WeakSet() : null;
  function scheduleStyleRehydrate(m) {
    if (!m || typeof m.once !== "function" || !_pendingStyleRehydrateMaps) return;
    if (_pendingStyleRehydrateMaps.has(m)) return;
    _pendingStyleRehydrateMaps.add(m);
    const retryFn = function () {
      _pendingStyleRehydrateMaps.delete(m);
      if (canDrawOnMap(m)) rehydrateAllMapLayers(m);
    };
    try { m.once("style.load", retryFn); } catch (_) { _pendingStyleRehydrateMaps.delete(m); }
  }

  function canDrawOnMap(m) {
    const ready = Boolean(m && typeof m.getStyle === "function" && m.getStyle());
    if (!ready && m) scheduleStyleRehydrate(m);
    return ready;
  }

  function saveLocalTacJson(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (_) {}
  }

  function readLocalTacJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function applySatelliteLayer(map, enable) {
    if (!canDrawOnMap(map)) return;
    try {
      const srcId = "az-sat-src";
      const layerId = "az-sat-layer";
      const lblLayerId = "az-sat-lbl-layer";
      if (enable) {
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: "raster",
            tiles: ["https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"],
            tileSize: 256,
            maxzoom: 19
          });
        }
        if (!map.getLayer(layerId)) {
          const layers = (map.getStyle() && map.getStyle().layers) || [];
          const firstLine = layers.find(function (l) { return l.type === "line"; });
          const sym = layers.find(function (l) { return l.type === "symbol"; });
          const beforeSatId = (firstLine || sym) ? (firstLine || sym).id : undefined;
          map.addLayer({
            id: layerId,
            type: "raster",
            source: srcId,
            paint: {
              "raster-opacity": 0.98,
              "raster-contrast": 0.22,
              "raster-saturation": 0.14,
              "raster-brightness-min": 0.03,
              "raster-brightness-max": 0.94,
              "raster-fade-duration": 0
            }
          }, beforeSatId);
        } else {
          map.setLayoutProperty(layerId, "visibility", "visible");
          map.setPaintProperty(layerId, "raster-opacity", 0.98);
          map.setPaintProperty(layerId, "raster-contrast", 0.22);
          map.setPaintProperty(layerId, "raster-saturation", 0.14);
          map.setPaintProperty(layerId, "raster-brightness-min", 0.03);
          map.setPaintProperty(layerId, "raster-brightness-max", 0.94);
          map.setPaintProperty(layerId, "raster-fade-duration", 0);
        }
        if (map.getLayer(lblLayerId)) map.setLayoutProperty(lblLayerId, "visibility", "none");
        const allLayers = (map.getStyle() && map.getStyle().layers) || [];
        allLayers.forEach(function (l) {
          if (l.type === "raster" && l.id !== layerId) {
            try { map.setLayoutProperty(l.id, "visibility", "none"); } catch (_) {}
          }
        });
        applyHybridSatVectorStyling(map, true);
      } else {
        if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", "none");
        if (map.getLayer(lblLayerId)) map.setLayoutProperty(lblLayerId, "visibility", "none");
        const allLayers = (map.getStyle() && map.getStyle().layers) || [];
        allLayers.forEach(function (l) {
          if (l.id !== layerId && l.id !== lblLayerId && l.id !== "mapa-claro-osm-layer" && l.id !== "az-waze-dark-layer" && l.id !== "az-3d-buildings" && l.id !== "az-hillshade-layer" && (l.type === "fill" || l.type === "background" || l.type === "raster")) {
            try { map.setLayoutProperty(l.id, "visibility", "visible"); } catch (_) {}
          }
        });
      }
    } catch (_) {}
  }

  function applyClaroOsmLayer(map, enable) {
    if (!canDrawOnMap(map)) return;
    try {
      const srcId = "mapa-claro-osm";
      const layerId = "mapa-claro-osm-layer";
      const layers = (map.getStyle() && map.getStyle().layers) || [];
      const firstLineOrUser = layers.find(function (l) {
        return l.type === "line" || l.type === "symbol" || (l.id && l.id.indexOf("az-") === 0);
      });
      const beforeId = firstLineOrUser ? firstLineOrUser.id : undefined;
      if (enable) {
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19
          });
        }
        if (!map.getLayer(layerId)) {
          map.addLayer({ id: layerId, type: "raster", source: srcId, paint: { "raster-opacity": 1, "raster-fade-duration": 0 } }, beforeId);
        } else {
          map.setLayoutProperty(layerId, "visibility", "visible");
        }
      } else {
        if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", "none");
      }
    } catch (_) {}
  }

  let _azWazeProtocolBound = false;
  let _azWazeScratchCanvas = null;
  let _azWazeLumBuf = null;
  const AZ_WAZE_FILTER = "invert(99%) hue-rotate(199deg) contrast(121%) saturate(150%) brightness(111%)";
  const AZ_WAZE_HOSTS = ["worldtiles1", "worldtiles2", "worldtiles3", "worldtiles4"];

  function _azBoostWazeTile(img) {
    const w = img.width || 256;
    const h = img.height || 256;
    if (!_azWazeScratchCanvas) _azWazeScratchCanvas = document.createElement("canvas");
    if (_azWazeScratchCanvas.width !== w) _azWazeScratchCanvas.width = w;
    if (_azWazeScratchCanvas.height !== h) _azWazeScratchCanvas.height = h;
    const ctx = _azWazeScratchCanvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.filter = AZ_WAZE_FILTER;
    ctx.drawImage(img, 0, 0, w, h);
    ctx.filter = "none";
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const count = w * h;
    if (!_azWazeLumBuf || _azWazeLumBuf.length !== count) _azWazeLumBuf = new Float32Array(count);
    const lum = _azWazeLumBuf;
    for (let i = 0; i < count; i++) {
      const p = i * 4;
      lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const yUp = y > 0 ? row - w : row;
      const yDn = y < h - 1 ? row + w : row;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const p = i * 4;
        if (data[p + 3] === 0) continue;
        const l = lum[i];
        if (l < 9) {
          data[p] = 0; data[p + 1] = 0; data[p + 2] = 0;
        } else if (l <= 92) {
          const lL = lum[x > 0 ? i - 1 : i];
          const lR = lum[x < w - 1 ? i + 1 : i];
          const lU = lum[yUp + x];
          const lD = lum[yDn + x];
          const target = l + (l - (lL + lR + lU + lD) * 0.25) * 2.6;
          if (target <= 0) {
            data[p] = 0; data[p + 1] = 0; data[p + 2] = 0;
          } else {
            const sc = target / l;
            const r = data[p] * sc;
            const g = data[p + 1] * sc;
            const b = data[p + 2] * sc;
            data[p] = r > 255 ? 255 : r;
            data[p + 1] = g > 255 ? 255 : g;
            data[p + 2] = b > 255 ? 255 : b;
          }
        }
      }
    }
    return imgData;
  }

  function registerWazeDarkProtocol() {
    if (_azWazeProtocolBound) return true;
    const ml = typeof window !== "undefined" ? window.maplibregl : null;
    if (!ml || typeof ml.addProtocol !== "function") return false;
    ml.addProtocol("wazedark", async function (params, abortController) {
      const m = String(params.url || "").match(/^wazedark:\/\/(\d+)\/(\d+)\/(\d+)\.png/);
      if (!m) throw new Error("wazedark URL invalida: " + params.url);
      const z = m[1], x = Number(m[2]), y = Number(m[3]);
      const host = AZ_WAZE_HOSTS[(x + y) % AZ_WAZE_HOSTS.length];
      const realUrl = "https://" + host + ".waze.com/tiles/" + z + "/" + x + "/" + y + ".png";
      const resp = await fetch(realUrl, { mode: "cors", credentials: "omit", signal: abortController ? abortController.signal : undefined });
      if (!resp.ok) throw new Error("Waze tile HTTP " + resp.status);
      const buf = await resp.arrayBuffer();
      try {
        const blob = new Blob([buf], { type: "image/png" });
        if (typeof createImageBitmap === "function") {
          const img = await createImageBitmap(blob);
          const processed = _azBoostWazeTile(img);
          if (typeof img.close === "function") img.close();
          return { data: await createImageBitmap(processed) };
        }
        const objUrl = URL.createObjectURL(blob);
        try {
          const img = await new Promise(function (resolve, reject) {
            const el = new Image();
            el.crossOrigin = "anonymous";
            el.onload = function () { resolve(el); };
            el.onerror = reject;
            el.src = objUrl;
          });
          const processed = _azBoostWazeTile(img);
          const ctx = _azWazeScratchCanvas.getContext("2d");
          ctx.putImageData(processed, 0, 0);
          const outBlob = await new Promise(function (res) { _azWazeScratchCanvas.toBlob(res, "image/png"); });
          return { data: outBlob ? await outBlob.arrayBuffer() : buf };
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      } catch (_) {
        return { data: buf };
      }
    });
    _azWazeProtocolBound = true;
    return true;
  }

  function applyWazeDarkLayer(map, enable) {
    if (!canDrawOnMap(map)) return;
    try {
      const srcId = "az-waze-dark-src";
      const layerId = "az-waze-dark-layer";
      if (enable) {
        if (!registerWazeDarkProtocol()) return;
        const layers = (map.getStyle() && map.getStyle().layers) || [];
        const firstAzOverlay = layers.find(function (l) {
          return l.id && l.id.indexOf("az-") === 0 && l.id !== "az-sat-layer" && l.id !== "az-sat-lbl-layer" && l.id !== "az-hillshade-layer" && l.id !== layerId;
        });
        const beforeId = firstAzOverlay ? firstAzOverlay.id : undefined;
        if (!map.getSource(srcId)) {
          map.addSource(srcId, {
            type: "raster",
            tiles: ["wazedark://{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19
          });
        }
        if (!map.getLayer(layerId)) {
          map.addLayer({
            id: layerId,
            type: "raster",
            source: srcId,
            paint: { "raster-opacity": 1, "raster-fade-duration": 0 }
          }, beforeId);
        } else {
          map.setLayoutProperty(layerId, "visibility", "visible");
        }
      } else {
        if (map.getLayer(layerId)) map.setLayoutProperty(layerId, "visibility", "none");
      }
    } catch (_) {}
  }
  window.azApplyWazeDarkLayer = applyWazeDarkLayer;

  function applyHybridSatVectorStyling(m, isSat) {
    try {
      const style = m.getStyle && m.getStyle();
      if (!style || !Array.isArray(style.layers)) return;
      style.layers.forEach(function (layer) {
        const lid = (layer.id || "").toLowerCase();
        const sLayer = (layer["source-layer"] || "").toLowerCase();
        if (layer.type === "symbol" && layer.id !== "az-local-hosp-h") {
          const hasText = Boolean(layer.layout && layer.layout["text-field"] !== undefined);
          if (hasText) {
            const isMajor = lid.includes("motorway") || lid.includes("trunk") || lid.includes("primary") || lid.includes("major");
            try {
              m.setLayoutProperty(layer.id, "visibility", "visible");
              m.setPaintProperty(layer.id, "text-color", isSat ? (isMajor ? "#FDE047" : "#FFFFFF") : "#000000");
              m.setPaintProperty(layer.id, "text-halo-color", isSat ? "#000000" : "#FFFFFF");
              m.setPaintProperty(layer.id, "text-halo-width", 2.8);
              m.setPaintProperty(layer.id, "text-halo-blur", 0);
              m.setPaintProperty(layer.id, "text-opacity", 1);
            } catch (_) {}
          }
        } else if (layer.type === "fill-extrusion" && layer.id !== "az-3d-buildings") {
          try { m.setLayoutProperty(layer.id, "visibility", isSat ? "none" : "visible"); } catch (_) {}
        } else if (isSat && layer.type === "fill" && (sLayer.includes("building") || lid.includes("building") || sLayer.includes("land") || lid.includes("park"))) {
          try { m.setPaintProperty(layer.id, "fill-opacity", 0.06); } catch (_) {}
        } else if (isSat && layer.type === "line" && (sLayer.includes("transportation") || lid.includes("road") || lid.includes("street") || lid.includes("highway"))) {
          try {
            if (lid.includes("casing")) {
              m.setPaintProperty(layer.id, "line-color", "#080808");
              m.setPaintProperty(layer.id, "line-opacity", 0.55);
            } else if (lid.includes("motorway") || lid.includes("trunk") || lid.includes("primary")) {
              m.setPaintProperty(layer.id, "line-color", "#FBBF24");
              m.setPaintProperty(layer.id, "line-opacity", 0.62);
            } else {
              m.setPaintProperty(layer.id, "line-color", "#F8FAFC");
              m.setPaintProperty(layer.id, "line-opacity", 0.36);
            }
          } catch (_) {}
        }
      });
    } catch (_) {}
  }

  window.azSetMapViewMode = function (mode) {
    const m = (mode === "satelite" || mode === "claro" || mode === "escuro") ? mode : "escuro";
    tac.mapViewMode = m;
    tac.satMode = (m === "satelite");
    try { if (typeof localStorage !== "undefined") localStorage.setItem("az_map_view_mode", m); } catch (_) {}
    tac.maps.forEach(function (mp) {
      try {
        applySatelliteLayer(mp, m === "satelite");
        applyClaroOsmLayer(mp, m === "claro");
        applyWazeDarkLayer(mp, m === "escuro");
        if (m === "satelite") {
          applyHybridSatVectorStyling(mp, true);
        } else if (m === "escuro" && typeof window._azEnhanceMapReadability === "function") {
          window._azEnhanceMapReadability(mp);
        } else {
          applyHybridSatVectorStyling(mp, false);
        }
      } catch (_) {}
    });
    const satBtn = document.getElementById("azSatToggleBtn");
    if (satBtn) satBtn.classList.toggle("is-active", m !== "escuro");
    const satTile = document.getElementById("azGridSatTile");
    if (satTile) satTile.classList.toggle("is-on", tac.satMode);
    if (typeof window.azFlashMapLayerTransition === "function") window.azFlashMapLayerTransition();
  };

  function toggleSatelliteMode() {
    tac.satMode = !tac.satMode;
    tac.maps.forEach(function (m) {
      tac.mapViewMode = tac.satMode ? "satelite" : "escuro";
      applySatelliteLayer(m, tac.satMode);
      applyClaroOsmLayer(m, false);
      applyWazeDarkLayer(m, !tac.satMode);
      if (!tac.satMode && typeof window._azEnhanceMapReadability === "function") {
        window._azEnhanceMapReadability(m);
        return;
      }
      const style = m.getStyle && m.getStyle();
      if (style && Array.isArray(style.layers)) {
        style.layers.forEach(function (layer) {
          const lid = (layer.id || "").toLowerCase();
          const sLayer = (layer["source-layer"] || "").toLowerCase();
          if (layer.type === "symbol" && layer.id !== "az-local-hosp-h") {
            const hasText = Boolean(layer.layout && layer.layout["text-field"] !== undefined);
            if (hasText) {
              const isMajor = lid.includes("motorway") || lid.includes("trunk") || lid.includes("primary") || lid.includes("major");
              try {
                m.setLayoutProperty(layer.id, "visibility", "visible");
                m.setPaintProperty(layer.id, "text-color", tac.satMode ? (isMajor ? "#FDE047" : "#FFFFFF") : "#000000");
                m.setPaintProperty(layer.id, "text-halo-color", tac.satMode ? "#000000" : "#FFFFFF");
                m.setPaintProperty(layer.id, "text-halo-width", 2.8);
                m.setPaintProperty(layer.id, "text-halo-blur", 0);
                m.setPaintProperty(layer.id, "text-opacity", 1);
              } catch (_) {}
            }
          } else if (layer.type === "fill-extrusion" && layer.id !== "az-3d-buildings") {
            try { m.setLayoutProperty(layer.id, "visibility", tac.satMode ? "none" : "visible"); } catch (_) {}
          } else if (tac.satMode && layer.type === "fill" && (sLayer.includes("building") || lid.includes("building") || sLayer.includes("land") || lid.includes("park"))) {
            try { m.setPaintProperty(layer.id, "fill-opacity", 0.06); } catch (_) {}
          } else if (tac.satMode && layer.type === "line" && (sLayer.includes("transportation") || lid.includes("road") || lid.includes("street") || lid.includes("highway"))) {
            try {
              if (lid.includes("casing")) {
                m.setPaintProperty(layer.id, "line-color", "#080808");
                m.setPaintProperty(layer.id, "line-opacity", 0.55);
              } else if (lid.includes("motorway") || lid.includes("trunk") || lid.includes("primary")) {
                m.setPaintProperty(layer.id, "line-color", "#FBBF24");
                m.setPaintProperty(layer.id, "line-opacity", 0.62);
              } else {
                m.setPaintProperty(layer.id, "line-color", "#F8FAFC");
                m.setPaintProperty(layer.id, "line-opacity", 0.36);
              }
            } catch (_) {}
          }
        });
      }
    });
    if (tac.grgConfig) renderGrgGridOnMaps(tac.grgConfig);
    if (typeof window.azimuteRefreshTacticalThemeColors === "function") window.azimuteRefreshTacticalThemeColors();
    const satBtn = document.getElementById("azSatToggleBtn");
    if (satBtn) satBtn.classList.toggle("is-active", tac.satMode);
    const satTile = document.getElementById("azGridSatTile");
    if (satTile) satTile.classList.toggle("is-on", tac.satMode);
    if (typeof window.azFlashMapLayerTransition === "function") window.azFlashMapLayerTransition();
  }

  window.azFlashMapLayerTransition = function () {
    const veil = document.getElementById("azMapTransitionVeil");
    const sweep = document.getElementById("azMapSweepLine");
    if (veil) {
      veil.classList.add("is-flash");
      setTimeout(function () { veil.classList.remove("is-flash"); }, 180);
    }
    if (sweep && typeof requestAnimationFrame === "function") {
      const t0 = performance.now();
      const dur = 210;
      const h = window.innerHeight || 720;
      sweep.style.opacity = "0.9";
      const stepSweep = function (now) {
        const p = Math.min(1, (now - t0) / dur);
        sweep.style.transform = `translate3d(0, ${Math.round(p * h)}px, 0)`;
        if (p < 1) {
          requestAnimationFrame(stepSweep);
        } else {
          sweep.style.opacity = "0";
          sweep.style.transform = "translate3d(0, -10px, 0)";
        }
      };
      requestAnimationFrame(stepSweep);
    }
  };
  window.azToggleMonoTechMap = function () {
    window.azFlashMapLayerTransition();
    tac.monoTechMode = !tac.monoTechMode;
    tac.maps.forEach(function (m) {
      const style = m.getStyle && m.getStyle();
      if (!style || !Array.isArray(style.layers)) return;
      style.layers.forEach(function (layer) {
        const lid = (layer.id || "").toLowerCase();
        const sl = (layer["source-layer"] || "").toLowerCase();
        try {
          if (tac.monoTechMode) {
            if (layer.type === "background") m.setPaintProperty(layer.id, "background-color", "#0D0D0D");
            else if (layer.type === "fill" && (sl.includes("building") || lid.includes("building"))) m.setPaintProperty(layer.id, "fill-color", "#161616");
            else if (layer.type === "fill") m.setPaintProperty(layer.id, "fill-color", "#111111");
            else if (layer.type === "line" && (sl.includes("transportation") || lid.includes("road") || lid.includes("street"))) {
              m.setPaintProperty(layer.id, "line-color", (lid.includes("motorway") || lid.includes("primary")) ? "#C5A869" : "#737373");
            } else if (layer.type === "symbol") {
              m.setPaintProperty(layer.id, "text-color", "#F2F0EA");
              m.setPaintProperty(layer.id, "text-halo-color", "#0D0D0D");
            }
          }
        } catch (_) {}
      });
    });
    if (!tac.monoTechMode && typeof setupCustomMapLayers === "function") {
      try {
        const gm = window.azGeoMap;
        if (gm) gm._azLastSetupStyle = null;
        setupCustomMapLayers();
      } catch (_) {}
    }
  };

  function buildCircleGeoJson(lng, lat, rMeters) {
    const pts = 48, coords = [];
    const dLat = rMeters / 111320;
    const dLng = rMeters / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      coords.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
    }
    return { type: "Feature", geometry: { type: "Polygon", coordinates: [coords] } };
  }

  function renderCircleOnMaps(lng, lat, rMeters, fromSync, skipHistory) {
    if (!fromSync && !skipHistory) {
      const prevCircle = tac.circleCenter ? { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius } : null;
      const nextCircle = { center: { lng: lng, lat: lat }, radius: rMeters };
      const topUndo = tac.undoHistory[tac.undoHistory.length - 1];
      if (topUndo && topUndo.type === "circle" && Date.now() - (topUndo._ts || 0) < 1200) {
        topUndo.next = nextCircle;
        topUndo._ts = Date.now();
      } else {
        pushUndoAction({ type: "circle", prev: prevCircle, next: nextCircle, _ts: Date.now() });
      }
    }
    tac.circleCenter = { lng: lng, lat: lat };
    tac.circleRadius = rMeters;
    tac.circleUpdatedAt = Date.now();
    saveLocalTacJson("az_tac_circle_v1", { center: tac.circleCenter, radius: rMeters, updatedAt: tac.circleUpdatedAt });
    const gj = buildCircleGeoJson(lng, lat, rMeters);
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-circle")) m.getSource("az-tac-circle").setData(gj);
        else {
          m.addSource("az-tac-circle", { type: "geojson", data: gj });
          m.addLayer({ id: "az-tac-circle-fill", type: "fill", source: "az-tac-circle", paint: { "fill-color": "#EF4444", "fill-opacity": 0.16 } });
          m.addLayer({ id: "az-tac-circle-line", type: "line", source: "az-tac-circle", paint: { "line-color": "#EF4444", "line-width": 2.5 } });
        }
      } catch (_) {
        scheduleStyleRehydrate(m);
      }
    });
    refreshLeftControls();
    if (typeof checkGeofenceProximityAlerts === "function") checkGeofenceProximityAlerts();
    if (!fromSync) broadcastPacket({ kind: "circle", lng: lng, lat: lat, radius: rMeters });
  }

  function clearCircleFromMaps(fromSync, skipHistory) {
    if (!fromSync && !skipHistory && tac.circleCenter) {
      pushUndoAction({
        type: "del_circle",
        circle: { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius }
      });
    }
    tac.circleCenter = null;
    tac.circleUpdatedAt = Date.now();
    saveLocalTacJson("az_tac_circle_v1", null);
    tac._suppressGeofenceSoundUntil = Date.now() + 800;
    if (tac.geofenceInsideMap) {
      Object.keys(tac.geofenceInsideMap).forEach(function (gk) {
        if (gk.indexOf("circle_main::") === 0) delete tac.geofenceInsideMap[gk];
      });
    }
    document.getElementById("azCircleRadiusPad").classList.remove("is-open");
    const gj = { type: "Feature", geometry: { type: "Polygon", coordinates: [[]] } };
    tac.maps.forEach(function (m) {
      try {
        if (m.getSource && m.getSource("az-tac-circle")) m.getSource("az-tac-circle").setData(gj);
      } catch (_) {}
    });
    refreshLeftControls();
    if (!fromSync) broadcastPacket({ kind: "clear_circle" });
  }

  function renderLineOnMaps(sourceId, layerId, coords, colorHex, dashed, labelText, syncKind, widthPx) {
    const displayCol = resolveSmartDisplayColor(colorHex, "line");
    const wLine = Math.max(2, Number(widthPx) || 4.2);
    const haloId = layerId + "-halo";
    const gj = { type: "Feature", geometry: { type: "LineString", coordinates: coords || [] } };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource(sourceId)) {
          m.getSource(sourceId).setData(gj);
          if (m.getLayer(layerId)) {
            try { m.setPaintProperty(layerId, "line-color", displayCol); } catch (_) {}
            try { m.setPaintProperty(layerId, "line-width", wLine); } catch (_) {}
          }
          if (m.getLayer(haloId)) {
            try { m.setPaintProperty(haloId, "line-width", wLine + 4); } catch (_) {}
          }
        } else if (coords && coords.length > 0) {
          m.addSource(sourceId, { type: "geojson", data: gj });
          m.addLayer({
            id: haloId,
            type: "line",
            source: sourceId,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#010101", "line-width": wLine + 4, "line-opacity": 0.9 }
          });
          const paint = { "line-color": displayCol, "line-width": wLine };
          if (dashed) paint["line-dasharray"] = [2, 1.5];
          m.addLayer({ id: layerId, type: "line", source: sourceId, layout: { "line-cap": "round", "line-join": "round" }, paint: paint });
        }
      } catch (_) {
        scheduleStyleRehydrate(m);
      }
    });
    if (labelText) showToast(labelText, 3600);
    if (syncKind) broadcastPacket({ kind: syncKind, coords: coords });
    refreshLeftControls();
  }

  const STROKES_STORAGE_KEY = "az_tac_strokes_v1";

  function saveDrawStrokesToStorage() {
    try {
      localStorage.setItem(STROKES_STORAGE_KEY, JSON.stringify(tac.drawStrokes || []));
    } catch (_) {}
  }

  function restoreDrawStrokesFromStorage() {
    if (tac.drawStrokes && tac.drawStrokes.length > 0) {
      renderFreehandStrokes(true);
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(STROKES_STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) {
        tac.drawStrokes = saved;
        renderFreehandStrokes(true);
      }
    } catch (_) {}
  }

  function renderFreehandStrokes(fromSync, skipBroadcast) {
    const fallbackColor = getColorHex(tac.myColorId);
    const validStrokes = [];
    (tac.drawStrokes || []).forEach(function (s, idx) {
      const c = Array.isArray(s) ? s : (s && Array.isArray(s.coords) ? s.coords : null);
      if (!c || c.length === 0) return;
      if (Array.isArray(s)) {
        const obj = { id: "stk_legacy_" + idx + "_" + c.length, coords: s, color: fallbackColor, width: 4, strokeWidth: 4 };
        tac.drawStrokes[idx] = obj;
        validStrokes.push(obj);
      } else {
        if (!s.id) s.id = "stk_" + Date.now() + "_" + idx;
        const w = Math.max(2, Math.min(16, Number(s.width || s.strokeWidth) || 4));
        s.width = w;
        s.strokeWidth = w;
        validStrokes.push(s);
      }
    });
    const features = validStrokes.map(function (s) {
      const rawCol = s.color || fallbackColor;
      const dispCol = resolveSmartDisplayColor(rawCol, "stroke");
      const rawCoords = Array.isArray(s.coords) ? s.coords : [];
      const lineCoords = rawCoords.length === 1
        ? [rawCoords[0], [rawCoords[0][0] + 1e-6, rawCoords[0][1]]]
        : rawCoords;
      return {
        type: "Feature",
        geometry: { type: "LineString", coordinates: lineCoords },
        properties: { id: s.id, color: dispCol, width: s.width || 4 }
      };
    });
    const gj = { type: "FeatureCollection", features: features };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-draw")) {
          m.getSource("az-tac-draw").setData(gj);
          if (m.getLayer("az-tac-draw-halo")) {
            try { m.setPaintProperty("az-tac-draw-halo", "line-width", ["+", ["coalesce", ["get", "width"], 4], 4.5]); } catch (_) {}
          }
          if (m.getLayer("az-tac-draw-line")) {
            try { m.setPaintProperty("az-tac-draw-line", "line-width", ["coalesce", ["get", "width"], 4]); } catch (_) {}
          }
        } else if (features.length > 0) {
          m.addSource("az-tac-draw", { type: "geojson", data: gj });
          m.addLayer({
            id: "az-tac-draw-halo",
            type: "line",
            source: "az-tac-draw",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#010101",
              "line-width": ["+", ["coalesce", ["get", "width"], 4], 4.5],
              "line-opacity": 0.92
            }
          });
          m.addLayer({
            id: "az-tac-draw-line",
            type: "line",
            source: "az-tac-draw",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": ["coalesce", ["get", "color"], "#F59E0B"],
              "line-width": ["coalesce", ["get", "width"], 4]
            }
          });
        }
      } catch (_) {
        if (typeof m.once === "function") {
          m.once("idle", function () { renderFreehandStrokes(true, true); });
        }
      }
    });
    if (!fromSync && !skipBroadcast) {
      saveDrawStrokesToStorage();
      scheduleRoomPersist();
    }
    if (!fromSync && !skipBroadcast) broadcastPacket({ kind: "draw_strokes", strokes: validStrokes });
    if (!skipBroadcast) refreshLeftControls();
  }

  function openStrokeEditPopover(strokeObj) {
    if (!strokeObj || !strokeObj.id) return;
    tac.editingStrokeId = strokeObj.id;
    const pop = document.getElementById("azStrokeEditPopover");
    const rng = document.getElementById("azStrokeWidthRange");
    const rd = document.getElementById("azStrokeWidthReadout");
    const w = Math.max(2, Math.min(16, Number(strokeObj.width || strokeObj.strokeWidth) || 4));
    if (rng) rng.value = String(w);
    if (rd) rd.textContent = `${w}px`;
    document.querySelectorAll("[data-st-preset]").forEach(function (btn) {
      btn.classList.toggle("is-active", parseInt(btn.getAttribute("data-st-preset"), 10) === w);
    });
    const colUp = String(strokeObj.color || getColorHex(tac.myColorId)).toUpperCase();
    document.querySelectorAll("[data-st-color]").forEach(function (btn) {
      btn.classList.toggle("is-active", (btn.getAttribute("data-st-color") || "").toUpperCase() === colUp);
    });
    if (pop) pop.classList.add("is-open");
  }

  function getActiveDrawToolLabel() {
    if (tac.drawActive) return "CANETA";
    if (tac.eraserActive) return "BORRACHA";
    if (tac.rulerActive) return "RÉGUA";
    if (tac.crumbRouteActive) return "ROTA / MIGALHAS";
    if (tac.toolMode === "trace_beco") return "TRAÇADO: BECO";
    if (tac.toolMode === "trace_barricada") return "TRAÇADO: BARRICADA";
    if (tac.toolMode === "trace_escada") return "TRAÇADO: ESCADA";
    if (tac.toolMode === "trace_cerca") return "TRAÇADO: CERCA";
    if (tac.toolMode === "flag_pick") return "BANDEIRA";
    if (tac.toolMode === "circle_pick") return "PERÍMETRO";
    if (tac.toolMode === "text_pick") return "TEXTO NO MAPA";
    if (tac.toolMode === "wasp_pick") return "WASP";
    return "CANETA • TINTA";
  }

  function isAnyDrawBarToolArmed() {
    return Boolean(
      tac.drawActive ||
      tac.eraserActive ||
      tac.rulerActive ||
      tac.crumbRouteActive ||
      (tac.toolMode && /^(trace_|flag_pick|circle_pick|text_pick|wasp_pick)/.test(tac.toolMode))
    );
  }

  function syncPenDockUi() {
    const panel = document.getElementById("azPenDockPanel");
    const bar = document.getElementById("azPenActiveChipBar");
    const btn = document.getElementById("azPenQuickToggleBtn");
    const rd = document.getElementById("azPenWidthReadout");
    const barRd = document.getElementById("azPenBarReadout");
    const barTitle = document.getElementById("azPenBarTitle");
    const rng = document.getElementById("azPenWidthRange");
    const barRng = document.getElementById("azPenBarRange");
    const prev = document.getElementById("azPenWidthPreview");
    const barPrev = document.getElementById("azPenBarPreview");
    const w = Math.max(2, Math.min(16, Number(tac.penWidth) || 4));
    const col = tac.activeDrawColor || (tac.toolMode === "trace_barricada" ? "#EF4444" : getColorHex(tac.myColorId));
    const barOpen = isAnyDrawBarToolArmed();
    if (panel) panel.classList.toggle("is-pen-on", Boolean(tac.drawActive));
    if (bar) bar.classList.toggle("is-open", barOpen);
    if (barTitle) barTitle.textContent = getActiveDrawToolLabel();
    if (btn) {
      btn.textContent = tac.drawActive ? "PARAR" : "ATIVAR";
      btn.classList.toggle("is-active", Boolean(tac.drawActive));
    }
    if (rd) rd.textContent = `${w}px`;
    if (barRd) barRd.textContent = `${w}px`;
    if (rng) rng.value = String(w);
    if (barRng) barRng.value = String(w);
    if (prev) { prev.style.height = `${w}px`; prev.style.background = col; }
    if (barPrev) { barPrev.style.height = `${w}px`; barPrev.style.background = col; }
    document.querySelectorAll("[data-pen-preset]").forEach(function (b) {
      b.classList.toggle("is-active", parseInt(b.getAttribute("data-pen-preset"), 10) === w);
    });
    const drawSwWrap = document.getElementById("azDrawColorSwatches");
    if (drawSwWrap) {
      if (barOpen && !drawSwWrap.children.length) {
        drawSwWrap.innerHTML = ["#FFFFFF", "#C5A869", "#F59E0B", "#06B6D4", "#22C55E", "#F97316", "#EF4444"].map(function (hex) {
          return `<button type="button" class="az-draw-col-dot" data-draw-col="${hex}" style="background:${hex};" title="${hex}"></button>`;
        }).join("");
      } else if (!barOpen && drawSwWrap.children.length) {
        drawSwWrap.innerHTML = "";
      }
    }
    const colUp = String(col || "").toUpperCase();
    document.querySelectorAll("#azDrawColorSwatches [data-draw-col]").forEach(function (b) {
      b.classList.toggle("is-active", String(b.getAttribute("data-draw-col") || "").toUpperCase() === colUp);
    });
  }

  function setCanetaMode(enable) {
    scanAndCaptureExistingMaps();
    if (enable) disarmAllTacticalTools("draw_free");
    tac.drawActive = Boolean(enable);
    tac.maps.forEach(function (m) {
      if (m && typeof m._azResetPointers === "function") m._azResetPointers();
      if (tac.drawActive) {
        try { if (m.getLayer("az-tac-draw-line")) m.setLayoutProperty("az-tac-draw-line", "visibility", "visible"); } catch (_) {}
      }
    });
    const tile = document.getElementById("azGridDrawTile");
    if (tile) tile.classList.toggle("is-on", tac.drawActive);
    syncAllMapsToolLocks();
    syncPenDockUi();
    refreshLeftControls();
  }

  function setEraserMode(enable) {
    scanAndCaptureExistingMaps();
    if (enable) disarmAllTacticalTools("eraser_tool");
    tac.eraserActive = Boolean(enable);
    tac.maps.forEach(function (m) {
      if (m && typeof m._azResetPointers === "function") m._azResetPointers();
    });
    const eTile = document.getElementById("azGridEraserTile");
    if (eTile) eTile.classList.toggle("is-on", tac.eraserActive);
    const selErBtn = document.getElementById("azPenBarSelectiveEraserBtn");
    if (selErBtn) selErBtn.classList.toggle("is-active", tac.eraserActive);
    syncAllMapsToolLocks();
    syncPenDockUi();
    refreshLeftControls();
  }

  // Borracha seletiva com registro completo no Desfazer/Refazer
  function eraseAtMapPoint(map, screenX, screenY, lngLat) {
    const HIT_PX = 24;
    const removedBatch = {
      type: "erase_batch",
      pins: [],
      strokes: [],
      crumbs: [],
      circle: null,
      geoms: [],
      flags: [],
      wasps: [],
      texts: []
    };
    let erasedSomething = false;

    // 1. Verifica marcadores (pins) próximos ao toque
    for (let i = tac.pins.length - 1; i >= 0; i--) {
      const p = tac.pins[i];
      if (p.isGhost) continue;
      const pt = map.project([p.lng, p.lat]);
      if (Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX) {
        removedBatch.pins.push({
          id: p.id, type: p.type, label: p.label, rawTitle: p.rawTitle,
          colorHex: p.colorHex, iconId: p.iconId || "padrao", camAngleDeg: p.camAngleDeg || 0,
          photoUrl: p.photoUrl || "", lng: p.lng, lat: p.lat
        });
        deletePinById(p.id, true);
        erasedSomething = true;
      }
    }

    // 2. Verifica traços da caneta próximos ao toque
    const keptStrokes = [];
    tac.drawStrokes.forEach(function (stroke, sIdx) {
      const coords = Array.isArray(stroke) ? stroke : (stroke && stroke.coords) || [];
      const hit = coords.some(function (coord) {
        const pt = map.project(coord);
        return Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX;
      });
      if (hit) {
        removedBatch.strokes.push({ idx: sIdx, stroke: cloneTacData(stroke) });
      } else {
        keptStrokes.push(stroke);
      }
    });
    if (removedBatch.strokes.length > 0) {
      tac.drawStrokes = keptStrokes;
      renderFreehandStrokes(false);
      erasedSomething = true;
    }

    // 3. Verifica migalhas de rota próximas ao toque
    const keptCrumbs = [];
    tac.breadcrumbs.forEach(function (c, cIdx) {
      const pt = map.project([c.lng, c.lat]);
      if (Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX) {
        removedBatch.crumbs.push({ idx: cIdx, crumb: cloneTacData(c) });
      } else {
        keptCrumbs.push(c);
      }
    });
    if (removedBatch.crumbs.length > 0) {
      tac.breadcrumbs = keptCrumbs;
      renderBreadcrumbRoute(false);
      erasedSomething = true;
    }

    // 4. Verifica perímetro (círculo) se tocar na borda ou centro
    if (tac.circleCenter && lngLat) {
      const d = calcDistAndBearing(lngLat.lat, lngLat.lng, tac.circleCenter.lat, tac.circleCenter.lng).dist;
      if (d <= 25 || Math.abs(d - tac.circleRadius) <= 25) {
        removedBatch.circle = { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius };
        clearCircleFromMaps(false, true);
        erasedSomething = true;
      }
    }

    // 5. Verifica formas geométricas táticas (dentro, no centro ou na borda)
    if (tac.tacticalGeoms.length > 0 && lngLat) {
      const keptGeoms = [];
      tac.tacticalGeoms.forEach(function (g) {
        const cpt = map.project([g.lng, g.lat]);
        let hit = Math.hypot(cpt.x - screenX, cpt.y - screenY) <= HIT_PX;
        if (!hit) {
          const dLatM = Math.abs(lngLat.lat - g.lat) * 111320;
          const dLngM = Math.abs(lngLat.lng - g.lng) * 111320 * Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
          if (g.shape === "circle") {
            const r = g.widthM || 150;
            hit = Math.hypot(dLatM, dLngM) <= r + 15;
          } else {
            const halfH = (g.heightM || 150) / 2;
            const halfW = (g.widthM || 250) / 2;
            hit = dLatM <= halfH + 15 && dLngM <= halfW + 15;
          }
        }
        if (hit) removedBatch.geoms.push(cloneTacData(g));
        else keptGeoms.push(g);
      });
      if (removedBatch.geoms.length > 0) {
        tac.tacticalGeoms = keptGeoms;
        renderTacticalGeomsOnMaps();
        if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
        erasedSomething = true;
      }
    }

    // 6. Verifica bandeiras próximas ao toque
    if (Array.isArray(tac.flags) && tac.flags.length > 0) {
      const keptFlags = [];
      tac.flags.forEach(function (f) {
        const pt = map.project([f.lng, f.lat]);
        if (Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX) {
          removedBatch.flags.push(cloneTacData(f));
        } else {
          keptFlags.push(f);
        }
      });
      if (removedBatch.flags.length > 0) {
        tac.flags = keptFlags;
        renderFlagsOnMaps(false);
        erasedSomething = true;
      }
    }

    // 7. Verifica textos no mapa próximos ao toque
    if (Array.isArray(tac.mapTexts) && tac.mapTexts.length > 0) {
      const keptTexts = [];
      tac.mapTexts.forEach(function (t) {
        const pt = map.project([t.lng, t.lat]);
        if (Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX + 10) {
          removedBatch.texts.push(cloneTacData(t));
        } else {
          keptTexts.push(t);
        }
      });
      if (removedBatch.texts.length > 0) {
        tac.mapTexts = keptTexts;
        if (typeof renderMapTextsOnMaps === "function") renderMapTextsOnMaps(false);
        erasedSomething = true;
      }
    }

    // 8. Verifica rastro GPS próximo ao toque
    if (Array.isArray(tac.myTrailCoords) && tac.myTrailCoords.length >= 2) {
      const hitTrail = tac.myTrailCoords.some(function (coord) {
        const pt = map.project(coord);
        return Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX;
      });
      if (hitTrail) {
        removedBatch.trail = cloneTacData(tac.myTrailCoords);
        tac.myTrailCoords = [];
        renderTrailsOnMaps(false);
        erasedSomething = true;
      }
    }

    // 9. Verifica traçados articulados (Escada, Beco, Cerca, Barricada)
    if (Array.isArray(tac.terrainTraces) && tac.terrainTraces.length > 0) {
      removedBatch.traces = [];
      const keptTraces = [];
      const ptToSegPx = function (px, py, x1, y1, x2, y2) {
        const dx = x2 - x1, dy = y2 - y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
        t = Math.max(0, Math.min(1, t));
        return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
      };
      tac.terrainTraces.forEach(function (tr) {
        const cs = tr.coords || [];
        let hit = false;
        for (let i = 0; i < cs.length; i++) {
          const pA = map.project(cs[i]);
          if (Math.hypot(pA.x - screenX, pA.y - screenY) <= HIT_PX) { hit = true; break; }
          if (i > 0) {
            const pPrev = map.project(cs[i - 1]);
            if (ptToSegPx(screenX, screenY, pPrev.x, pPrev.y, pA.x, pA.y) <= HIT_PX) { hit = true; break; }
          }
        }
        if (hit) removedBatch.traces.push(cloneTacData(tr));
        else keptTraces.push(tr);
      });
    if (removedBatch.traces.length > 0) {
      removedBatch.traces.forEach(function (rm) { markTacItemDeleted(rm.id); });
      tac.terrainTraces = keptTraces;
      if (tac.activeTraceId && !keptTraces.some(function (x) { return x.id === tac.activeTraceId; })) {
        tac.activeTraceId = null;
      }
      renderTerrainTracesOnMaps(false);
      erasedSomething = true;
    }
    }

    // 10. Verifica marcadores WASP próximos ao toque
    if (Array.isArray(tac.waspItems) && tac.waspItems.length > 0) {
      const keptWasps = [];
      tac.waspItems.forEach(function (w) {
        const pt = map.project([w.lng, w.lat]);
        if (Math.hypot(pt.x - screenX, pt.y - screenY) <= HIT_PX + 6) {
          removedBatch.wasps.push({
            id: w.id, code: w.code, lat: w.lat, lng: w.lng, state: w.state,
            note: w.note || "", qra: w.qra || "", updatedAtStr: w.updatedAtStr || "",
            floorplanId: w.floorplanId || ""
          });
          (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} });
        } else {
          keptWasps.push(w);
        }
      });
      if (removedBatch.wasps.length > 0) {
        tac.waspItems = keptWasps;
        if (typeof saveWaspsToStorage === "function") saveWaspsToStorage();
        if (tac.roomCode && typeof serializeWaspItems === "function") {
          broadcastPacket({ kind: "wasp_sync_all", items: serializeWaspItems() });
        }
        erasedSomething = true;
      }
    }

    if (erasedSomething) {
      pushUndoAction(removedBatch);
      refreshLeftControls();
      vibratePattern(25);
    }
  }

  /* =====================================================================
     FUNÇÃO DESENHAR ROTA (MIGALHAS DE PÃO CLICÁVEIS PARA SEGUIR)
     ===================================================================== */
  function clearCrumbMarkers() {
    tac.crumbMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    tac.crumbMarkers = [];
  }

  function renderBreadcrumbRoute(fromSync) {
    clearCrumbMarkers();
    const lineCoords = tac.breadcrumbs.map(function (c) { return [c.lng, c.lat]; });
    renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", lineCoords, "#38BDF8", false, null, null, 3.8);

    if (window.maplibregl) {
      tac.maps.forEach(function (m) {
        tac.breadcrumbs.forEach(function (pt, idx) {
          const el = document.createElement("div");
          el.className = "az-crumb-pin" + (tac.activeCrumbIndex === idx ? " is-active" : "");
          el.textContent = `M${idx + 1}`;
          el.title = `Toque para iniciar rota pela migalha M${idx + 1}`;
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (tac.eraserActive) {
              const removedCrumb = cloneTacData(tac.breadcrumbs[idx]);
              tac.breadcrumbs.splice(idx, 1);
              pushUndoAction({ type: "del_crumbs", crumbs: [{ idx: idx, crumb: removedCrumb }] });
              renderBreadcrumbRoute(false);
              return;
            }
            followBreadcrumbsFromIndex(idx);
          });
          const mk = new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([pt.lng, pt.lat]).addTo(m);
          tac.crumbMarkers.push(mk);
        });
      });
    }

    if (!fromSync) saveLocalTacJson("az_tac_crumbs_v1", tac.breadcrumbs || []);
    if (!fromSync) broadcastPacket({ kind: "crumb_route", crumbs: tac.breadcrumbs });
    refreshLeftControls();
  }

  function restoreBreadcrumbsFromStorage() {
    if (tac._crumbsRestoredOnce) return;
    tac._crumbsRestoredOnce = true;
    if (Array.isArray(tac.breadcrumbs) && tac.breadcrumbs.length > 0) return;
    const saved = readLocalTacJson("az_tac_crumbs_v1", []);
    if (Array.isArray(saved) && saved.length > 0) {
      tac.breadcrumbs = saved.filter(function (c) { return c && typeof c.lat === "number" && typeof c.lng === "number"; });
      if (tac.breadcrumbs.length > 0) renderBreadcrumbRoute(true);
    }
  }

  function restoreCircleFromStorage() {
    if (tac._circleRestoredOnce) return;
    tac._circleRestoredOnce = true;
    if (tac.circleCenter) return;
    const saved = readLocalTacJson("az_tac_circle_v1", null);
    if (saved && saved.center && typeof saved.center.lat === "number" && typeof saved.center.lng === "number") {
      tac.circleUpdatedAt = Number(saved.updatedAt || Date.now());
      renderCircleOnMaps(saved.center.lng, saved.center.lat, Number(saved.radius) || 150, true, true);
    }
  }

  async function followBreadcrumbsFromIndex(startIdx) {
    if (startIdx < 0 || startIdx >= tac.breadcrumbs.length) return;
    tac.activeCrumbIndex = startIdx;
    renderBreadcrumbRoute(true);

    const map = getActiveMap();
    const oLat = tac.myPos ? tac.myPos.lat : (map ? map.getCenter().lat : tac.breadcrumbs[startIdx].lat);
    const oLng = tac.myPos ? tac.myPos.lng : (map ? map.getCenter().lng : tac.breadcrumbs[startIdx].lng);

    const chain = [[oLng, oLat]];
    for (let i = startIdx; i < tac.breadcrumbs.length; i++) {
      chain.push([tac.breadcrumbs[i].lng, tac.breadcrumbs[i].lat]);
    }

    tac.hasActiveRoute = true;
    refreshLeftControls();

    try {
      const waypoints = chain.map(function (p) { return `${p[0]},${p[1]}`; }).join(";");
      const url = `https://router.project-osrm.org/route/v1/driving/${waypoints}?overview=full&geometries=geojson`;
      const d = await (await fetch(url)).json();
      if (d && d.routes && d.routes[0]) {
        const r = d.routes[0];
        renderLineOnMaps("az-tac-route", "az-tac-route-line", r.geometry.coordinates, "#22C55E", false, `ROTA MIGALHAS (M${startIdx + 1}→M${tac.breadcrumbs.length}): ${formatDistance(r.distance)}`, null, 4.5);
        return;
      }
    } catch (_) {}

    renderLineOnMaps("az-tac-route", "az-tac-route-line", chain, "#22C55E", true, `SEGUINDO MIGALHAS M${startIdx + 1} → M${tac.breadcrumbs.length}`, null, 4.5);
  }

  function calcDistAndBearing(lat1, lon1, lat2, lon2) {
    const contracts = window.AzContracts;
    if (contracts && typeof contracts.haversineMeters === "function" && typeof contracts.calcBearingDeg === "function") {
      return {
        dist: Math.round(contracts.haversineMeters(lat1, lon1, lat2, lon2)),
        bearing: Math.round(contracts.calcBearingDeg(lat1, lon1, lat2, lon2))
      };
    }
    const R = 6371000;
    const p1 = (lat1 * Math.PI) / 180, p2 = (lat2 * Math.PI) / 180;
    const dp = ((lat2 - lat1) * Math.PI) / 180, dl = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    const dist = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return { dist: Math.round(dist), bearing: Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360) };
  }

  function clearBloodhoundMarker() {
    if (tac.bloodhoundMarker && Array.isArray(tac.bloodhoundMarker)) {
      tac.bloodhoundMarker.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.bloodhoundMarker = null;
  }

  function renderBloodhoundTargetMarker(lat, lng, label) {
    clearBloodhoundMarker();
    if (typeof maplibregl === "undefined") return;
    const list = (tac.bloodhoundList || []).filter(function (t) { return t && t.type !== "mate" && typeof t.lat === "number" && typeof t.lng === "number"; });
    if (!list.length && typeof lat === "number" && typeof lng === "number") {
      list.push({ lat: lat, lng: lng, label: label || "ALVO", color: "#F97316" });
    }
    if (!list.length) return;
    tac.bloodhoundMarker = [];
    list.forEach(function (t) {
      const c = t.color || "#F97316";
      tac.maps.forEach(function (m) {
        try {
          const el = document.createElement("div");
          el.style.cssText = `width:22px;height:22px;border-radius:50%;border:2.5px solid ${c};background:rgba(249,115,22,0.22);box-shadow:0 0 0 3px rgba(13,13,13,0.85);display:flex;align-items:center;justify-content:center;pointer-events:none;`;
          el.innerHTML = `<div style="width:6px;height:6px;border-radius:50%;background:${c};"></div>`;
          const mk = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([t.lng, t.lat]).addTo(m);
          tac.bloodhoundMarker.push(mk);
        } catch (_) {}
      });
    });
  }

  function setBloodhoundTarget(targetObj) {
    if (!targetObj) {
      tac.bloodhoundTarget = null;
      tac.bloodhoundList = [];
      clearBloodhoundMarker();
      if (typeof renderK9DiscreetPill === "function") renderK9DiscreetPill(null);
    } else {
      const obj = Object.assign({}, targetObj);
      if (obj.type === "mate" && tac.teammates[obj.id]) {
        const mate = tac.teammates[obj.id];
        obj.lat = mate.lat;
        obj.lng = mate.lng;
        obj.label = mate.qra || obj.label;
        obj.color = getColorHex(mate.colorId);
      } else if (obj.type === "pin") {
        const pinRef = tac.pins.find(function (p) { return p.id === obj.id; });
        if (pinRef && !obj.color) obj.color = pinRef.colorHex || "#F97316";
      }
      if (!obj.color) obj.color = "#F97316";
      const idx = tac.bloodhoundList.findIndex(function (t) { return t.id === obj.id; });
      if (idx === -1) tac.bloodhoundList.push(obj);
      else tac.bloodhoundList[idx] = obj;
      tac.bloodhoundTarget = tac.bloodhoundList[tac.bloodhoundList.length - 1];
      renderBloodhoundTargetMarker();
    }
    updateBloodhoundVector();
    refreshMatePinsK9State();
    renderOnlineMembersList();
  }

  function removeBloodhoundTargetById(targetId) {
    if (!Array.isArray(tac.bloodhoundList)) tac.bloodhoundList = [];
    tac.bloodhoundList = tac.bloodhoundList.filter(function (t) { return t.id !== targetId; });
    tac.bloodhoundTarget = tac.bloodhoundList.length ? tac.bloodhoundList[tac.bloodhoundList.length - 1] : null;
    renderBloodhoundTargetMarker();
    updateBloodhoundVector();
    refreshMatePinsK9State();
    renderOnlineMembersList();
  }

  function isUidTrackedByBloodhound(uid) {
    if (!uid) return false;
    return Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.some(function (t) { return t && t.id === uid; });
  }

  function refreshMatePinsK9State() {
    Object.values(tac.teammates || {}).forEach(function (mate) {
      if (!mate || !Array.isArray(mate.markers)) return;
      const activeK9 = isUidTrackedByBloodhound(mate.uid);
      mate.markers.forEach(function (item) {
        if (!item || !item.el) return;
        item.el.classList.toggle("is-k9-target", activeK9);
        const k9Btn = item.el.querySelector(".az-pin-k9-chip");
        if (k9Btn) {
          k9Btn.classList.toggle("is-active", activeK9);
          k9Btn.textContent = activeK9 ? "K9 ON" : "K9";
        }
      });
    });
    renderMateInspectorContent();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") {
      window.AzTeamPanel.renderSummary();
    }
  }

  function toggleBloodhoundForMate(mate) {
    if (!mate || !mate.uid) return;
    if (isUidTrackedByBloodhound(mate.uid)) {
      removeBloodhoundTargetById(mate.uid);
      showToast("K9 encerrado para " + (mate.qra || "ALIADO") + ".");
      return false;
    }
    setBloodhoundTarget({
      type: "mate",
      id: mate.uid,
      label: mate.qra || "ALIADO",
      lat: mate.lat,
      lng: mate.lng,
      color: mate.emergency ? "#EF4444" : getColorHex(mate.colorId)
    });
    showToast("CÃO DE BUSCA rastreando aliado: " + (mate.qra || "ALIADO"));
    return true;
  }

  let _lastEdgeSig = "";
  function renderEdgeIndicators() {
    const layer = document.getElementById("azEdgeIndicatorsLayer");
    if (!layer) return;
    if (!layer._azEdgeDelegated) {
      layer._azEdgeDelegated = true;
      layer.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("[data-edge-lat]") : null;
        if (!btn) return;
        const m = getActiveMap();
        if (!m || typeof m.flyTo !== "function") return;
        const lat = parseFloat(btn.getAttribute("data-edge-lat"));
        const lng = parseFloat(btn.getAttribute("data-edge-lng"));
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 16), essential: true });
        }
      });
    }
    const vis = isMapTabVisible() && !document.body.classList.contains("az-map-clean-eye");
    layer.classList.toggle("is-visible", vis);
    if (!vis) {
      if (_lastEdgeSig !== "") { _lastEdgeSig = ""; layer.innerHTML = ""; }
      return;
    }
    const mateVals = Object.values(tac.teammates || {});
    const houndVals = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
    if (!mateVals.length && !houndVals.length) {
      if (_lastEdgeSig !== "" || layer.childElementCount > 0) {
        _lastEdgeSig = "";
        layer.innerHTML = "";
      }
      return;
    }
    const map = getActiveMap();
    if (!map || typeof map.project !== "function") {
      if (_lastEdgeSig !== "") { _lastEdgeSig = ""; layer.innerHTML = ""; }
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const padX = 38, padTop = 64, padBottom = 92;
    const cx = vw / 2, cy = vh / 2;
    const items = [];

    mateVals.forEach(function (m) {
      if (typeof m.lat === "number" && typeof m.lng === "number") {
        items.push({ id: m.uid, label: m.qra || "ALIADO", lat: m.lat, lng: m.lng, color: getColorHex(m.colorId) });
      }
    });
    houndVals.forEach(function (bt) {
      if (bt && bt.type !== "mate" && typeof bt.lat === "number" && typeof bt.lng === "number") {
        items.push({ id: bt.id, label: bt.label || "ALVO", lat: bt.lat, lng: bt.lng, color: bt.color || "#F97316" });
      }
    });

    const pills = [];
    const sigParts = [];
    items.forEach(function (it) {
      const pt = map.project([it.lng, it.lat]);
      if (pt.x >= 16 && pt.x <= vw - 16 && pt.y >= 54 && pt.y <= vh - 78) return;
      const dx = pt.x - cx, dy = pt.y - cy;
      const angle = Math.atan2(dy, dx);
      const halfW = (vw / 2) - padX;
      const halfHTop = cy - padTop;
      const halfHBot = (vh - padBottom) - cy;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const tx = cos !== 0 ? Math.abs(halfW / cos) : 1e9;
      const ty = sin > 0 ? Math.abs(halfHBot / sin) : (sin < 0 ? Math.abs(halfHTop / sin) : 1e9);
      const t = Math.min(tx, ty);
      const ex = Math.max(padX, Math.min(vw - padX, cx + cos * t));
      const ey = Math.max(padTop, Math.min(vh - padBottom, cy + sin * t));
      const deg = Math.round((angle * 180) / Math.PI) + 90;
      const refLat = tac.myPos ? tac.myPos.lat : map.getCenter().lat;
      const refLng = tac.myPos ? tac.myPos.lng : map.getCenter().lng;
      const distStr = formatDistance(calcDistAndBearing(refLat, refLng, it.lat, it.lng).dist);
      const px = ex.toFixed(0), py = ey.toFixed(0);
      sigParts.push(`${it.id}:${px},${py},${deg},${distStr}`);
      pills.push(`<button type="button" class="az-edge-arrow-pill" data-edge-lat="${it.lat}" data-edge-lng="${it.lng}" style="left:${px}px;top:${py}px;border-color:${it.color};"><span style="display:inline-block;transform:rotate(${deg}deg);color:${it.color};">▲</span><span>${it.label} ${distStr}</span></button>`);
    });

    const nextSig = sigParts.join("|");
    if (nextSig === _lastEdgeSig) return;
    _lastEdgeSig = nextSig;
    layer.innerHTML = pills.join("");
  }

  function getGrgContrastColors() {
    const isDarkBg = isCurrentViewerDarkBg();
    const baseLine = isDarkBg ? "#F8FAFC" : "#0F172A";
    const smartLine = resolveSmartDisplayColor(baseLine, "grg");
    return isDarkBg
      ? { line: smartLine, text: smartLine, halo: "#0D0D0D" }
      : { line: smartLine, text: smartLine, halo: "#FFFFFF" };
  }

  function getGrgCellBoundsByCode(cfg, code) {
    if (!cfg || !code) return null;
    const m = String(code).trim().toUpperCase().match(/^([A-Z])(\d+)$/);
    if (!m) return null;
    const r = m[1].charCodeAt(0) - 65;
    const c = parseInt(m[2], 10) - 1;
    if (r < 0 || r >= cfg.dim || c < 0 || c >= cfg.dim) return null;
    const dLat = cfg.cellMeters / 111320;
    const dLng = cfg.cellMeters / (111320 * Math.max(0.2, Math.cos((cfg.centerLat * Math.PI) / 180)));
    const startLat = cfg.centerLat + (cfg.dim / 2) * dLat;
    const startLng = cfg.centerLng - (cfg.dim / 2) * dLng;
    return {
      code: m[1] + (c + 1),
      north: startLat - r * dLat,
      south: startLat - (r + 1) * dLat,
      west: startLng + c * dLng,
      east: startLng + (c + 1) * dLng
    };
  }

  function findGrgCodeAtLatLng(cfg, lat, lng) {
    if (!cfg) return "";
    const dLat = cfg.cellMeters / 111320;
    const dLng = cfg.cellMeters / (111320 * Math.max(0.2, Math.cos((cfg.centerLat * Math.PI) / 180)));
    const startLat = cfg.centerLat + (cfg.dim / 2) * dLat;
    const startLng = cfg.centerLng - (cfg.dim / 2) * dLng;
    const r = Math.floor((startLat - lat) / dLat);
    const c = Math.floor((lng - startLng) / dLng);
    if (r < 0 || r >= cfg.dim || c < 0 || c >= cfg.dim) return "";
    return String.fromCharCode(65 + r) + (c + 1);
  }

  function isLatLngInGrgHome(lat, lng) {
    if (typeof lat !== "number" || typeof lng !== "number") return false;
    if (tac.grgConfig && tac.grgHomeCode) {
      const b = getGrgCellBoundsByCode(tac.grgConfig, tac.grgHomeCode);
      if (b && lat <= b.north && lat >= b.south && lng >= b.west && lng <= b.east) return true;
    }
    return false;
  }

  function getEffectiveMyStatus() {
    if (tac.myPos && isLatLngInGrgHome(tac.myPos.lat, tac.myPos.lng)) {
      return "DENTRO DO LOCAL";
    }
    return tac.myManualStatus || "EM PATRULHA";
  }

  function syncGrgHomeSelectOptions(cfg) {
    const sel = document.getElementById("azGrgHomeSelect");
    if (!sel) return;
    const prevVal = tac.grgHomeCode || "";
    const dim = (cfg && cfg.dim) || parseInt((document.getElementById("azGrgDimSelect") || {}).value, 10) || 6;
    let html = '<option value="">Nenhum (Sem QTH Casa)</option>';
    for (let r = 0; r < dim; r++) {
      const rowChar = String.fromCharCode(65 + r);
      for (let c = 0; c < dim; c++) {
        const code = rowChar + (c + 1);
        html += `<option value="${code}">${code} (CASA)</option>`;
      }
    }
    sel.innerHTML = html;
    sel.value = prevVal;
  }

  function renderTrailsOnMaps(fromSync) {
    const features = [];
    if (Array.isArray(tac.myTrailCoords) && tac.myTrailCoords.length >= 2) {
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: tac.myTrailCoords },
        properties: { color: resolveSmartDisplayColor(getColorHex(tac.myColorId), "line") }
      });
    }
    Object.values(tac.mateTrails || {}).forEach(function (tr) {
      if (tr && Array.isArray(tr.coords) && tr.coords.length >= 2) {
        features.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: tr.coords },
          properties: { color: resolveSmartDisplayColor(tr.colorHex || "#38BDF8", "line") }
        });
      }
    });
    const gj = { type: "FeatureCollection", features: features };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      if (m.getSource("az-tac-trails-src")) m.getSource("az-tac-trails-src").setData(gj);
      else if (features.length > 0) {
        m.addSource("az-tac-trails-src", { type: "geojson", data: gj });
        m.addLayer({
          id: "az-tac-trails-line",
          type: "line",
          source: "az-tac-trails-src",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["coalesce", ["get", "color"], "#C5A869"], "line-width": 3.5, "line-opacity": 0.9 }
        });
      }
    });
    if (!fromSync && tac.trailScope === "team" && tac.roomCode) {
      broadcastPacket({ kind: "trail_sync", coords: tac.myTrailCoords, colorHex: getColorHex(tac.myColorId) });
    }
  }

  function renderGrgGridOnMaps(cfg) {
    tac.grgConfig = cfg || null;
    syncGrgHomeSelectOptions(cfg);
    const pal = getGrgContrastColors();
    const gridFeatures = [];
    const labelFeatures = [];
    const homeFeatures = [];
    if (cfg) {
      const n = cfg.dim;
      const stepM = cfg.cellMeters;
      const dLat = stepM / 111320;
      const dLng = stepM / (111320 * Math.max(0.2, Math.cos((cfg.centerLat * Math.PI) / 180)));
      const startLat = cfg.centerLat + (n / 2) * dLat;
      const startLng = cfg.centerLng - (n / 2) * dLng;
      for (let r = 0; r <= n; r++) {
        const lat = startLat - r * dLat;
        gridFeatures.push({ type: "Feature", geometry: { type: "LineString", coordinates: [[startLng, lat], [startLng + n * dLng, lat]] } });
      }
      for (let c = 0; c <= n; c++) {
        const lng = startLng + c * dLng;
        gridFeatures.push({ type: "Feature", geometry: { type: "LineString", coordinates: [[lng, startLat], [lng, startLat - n * dLat]] } });
      }
      for (let r = 0; r < n; r++) {
        const rowChar = String.fromCharCode(65 + r);
        for (let c = 0; c < n; c++) {
          const code = rowChar + (c + 1);
          const isHome = tac.grgHomeCode && tac.grgHomeCode.toUpperCase() === code;
          if (isHome) {
            const topLat = startLat - r * dLat;
            const botLat = startLat - (r + 1) * dLat;
            const lLng = startLng + c * dLng;
            const rLng = startLng + (c + 1) * dLng;
            homeFeatures.push({
              type: "Feature",
              geometry: { type: "Polygon", coordinates: [[[lLng, topLat], [rLng, topLat], [rLng, botLat], [lLng, botLat], [lLng, topLat]]] }
            });
          }
          labelFeatures.push({
            type: "Feature",
            geometry: { type: "Point", coordinates: [startLng + (c + 0.5) * dLng, startLat - (r + 0.5) * dLat] },
            properties: { code: isHome ? code + " • CASA" : code }
          });
        }
      }
    }
    const gridGeo = { type: "FeatureCollection", features: gridFeatures };
    const lblGeo = { type: "FeatureCollection", features: labelFeatures };
    const homeGeo = { type: "FeatureCollection", features: homeFeatures };
    const homeCol = resolveSmartDisplayColor("#22C55E", "geom");
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      if (map.getSource("az-grg-home-src")) {
        map.getSource("az-grg-home-src").setData(homeGeo);
        if (map.getLayer("az-grg-home-fill")) map.setPaintProperty("az-grg-home-fill", "fill-color", homeCol);
        if (map.getLayer("az-grg-home-line")) map.setPaintProperty("az-grg-home-line", "line-color", homeCol);
      } else if (homeFeatures.length > 0) {
        map.addSource("az-grg-home-src", { type: "geojson", data: homeGeo });
        map.addLayer({ id: "az-grg-home-fill", type: "fill", source: "az-grg-home-src", paint: { "fill-color": homeCol, "fill-opacity": 0.24 } });
        map.addLayer({ id: "az-grg-home-line", type: "line", source: "az-grg-home-src", paint: { "line-color": homeCol, "line-width": 2.6 } });
      }
      if (map.getSource("az-grg-grid-src")) {
        map.getSource("az-grg-grid-src").setData(gridGeo);
        if (map.getLayer("az-grg-grid-line")) map.setPaintProperty("az-grg-grid-line", "line-color", pal.line);
      } else {
        map.addSource("az-grg-grid-src", { type: "geojson", data: gridGeo });
        map.addLayer({ id: "az-grg-grid-line", type: "line", source: "az-grg-grid-src", paint: { "line-color": pal.line, "line-width": 1.8, "line-opacity": 0.9 } });
      }
      if (map.getSource("az-grg-lbl-src")) {
        map.getSource("az-grg-lbl-src").setData(lblGeo);
        if (map.getLayer("az-grg-lbl-sym")) {
          map.setPaintProperty("az-grg-lbl-sym", "text-color", pal.text);
          map.setPaintProperty("az-grg-lbl-sym", "text-halo-color", pal.halo);
        }
      } else {
        map.addSource("az-grg-lbl-src", { type: "geojson", data: lblGeo });
        map.addLayer({
          id: "az-grg-lbl-sym",
          type: "symbol",
          source: "az-grg-lbl-src",
          layout: { "text-field": ["get", "code"], "text-size": 12, "text-allow-overlap": true },
          paint: { "text-color": pal.text, "text-halo-color": pal.halo, "text-halo-width": 2 }
        });
      }
    });
    const tile = document.getElementById("azGridGrgTile");
    if (tile) tile.classList.toggle("is-on", Boolean(cfg));
    if (typeof window.azUpdateSelfStatusBadge === "function") {
      window.azUpdateSelfStatusBadge(tac.emergencyActive ? "PRIORIDADE SOS" : getEffectiveMyStatus(), tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId));
    }
  }
  window.azimuteRefreshTacticalThemeColors = function () {
    if (tac.grgConfig) renderGrgGridOnMaps(tac.grgConfig);
    renderFreehandStrokes(true);
    renderTrailsOnMaps(true);
    if (typeof renderPegadasOnMaps === "function") renderPegadasOnMaps();
    if (typeof updateTerrainTracesGeoJsonOnly === "function") updateTerrainTracesGeoJsonOnly();
    updateTacticalGeomsGeoJsonOnly();
    renderFlagsOnMaps(true);
    if (typeof renderMapTextsOnMaps === "function") renderMapTextsOnMaps(true);
    tac.pins.forEach(function (p) {
      const disp = resolveSmartDisplayColor(p.colorHex || "#C5A869", "pin");
      const txtC = getRelativeLuminance(disp) > 0.42 ? "#0D0D0D" : "#FFFFFF";
      (p.markers || []).forEach(function (it) {
        if (it.el) {
          it.el.style.setProperty("--pin-color", disp);
          it.el.style.setProperty("--pin-text-color", txtC);
          if (p.iconId === "camera") it.el.innerHTML = buildPinVisualHtml(p, disp);
        }
      });
    });
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
    if (tac.breadcrumbs && tac.breadcrumbs.length > 0) {
      const lineCoords = tac.breadcrumbs.map(function (c) { return [c.lng, c.lat]; });
      renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", lineCoords, "#38BDF8", false, null, null, 3.8);
    }
    if (tac.rulerCoords && tac.rulerCoords.length > 0) {
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, null, null);
    }
    updateBloodhoundVector();
  };
  window.azimuteRefreshGrgTheme = function () {
    window.azimuteRefreshTacticalThemeColors();
  };

  const WASPS_STORAGE_KEY = "az_tac_wasps_v1";
  const WASP_STATES = [
    {
      id: "pending", label: "A VERIFICAR", short: "VERIF", color: "#94A3B8",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9" stroke-dasharray="3 2"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.8.8c0 1.6-2.3 2-2.3 3.4"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    },
    {
      id: "progress", label: "EM VARREDURA", short: "VARR", color: "#38BDF8",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/></svg>'
    },
    {
      id: "clear", label: "LIMPO / VERIFICADO", short: "LIMPO", color: "#22C55E",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 16 9.5"/></svg>'
    },
    {
      id: "locked", label: "TRANCADO / OBSTRUÍDO", short: "TRANC", color: "#F59E0B",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
    },
    {
      id: "alert", label: "PERIGO / CONTATO", short: "PERIGO", color: "#EF4444",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    }
  ];

  function serializeWaspItems() {
    return (tac.waspItems || []).map(function (w) {
      return {
        id: w.id,
        code: w.code || "W?",
        lat: w.lat,
        lng: w.lng,
        state: w.state || "pending",
        note: w.note || "",
        qra: w.qra || "",
        updatedAtStr: w.updatedAtStr || "",
        floorplanId: w.floorplanId || ""
      };
    });
  }

  function saveWaspsToStorage() {
    try {
      localStorage.setItem(WASPS_STORAGE_KEY, JSON.stringify(serializeWaspItems()));
    } catch (_) {}
  }

  function restoreWaspsFromStorage() {
    try {
      const saved = JSON.parse(localStorage.getItem(WASPS_STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) {
        saved.forEach(function (it) { upsertWaspMarker(it, true); });
        syncWaspHudBar();
      }
    } catch (_) {}
  }

  function formatWaspStampNow() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function buildWaspPinInnerHtml(item, stObj) {
    const safeCode = (item.code || "W?").replace(/</g, "&lt;");
    const subParts = [];
    if (stObj.id === "clear" && item.qra) subParts.push(`${item.qra} ${item.updatedAtStr || ""}`.trim());
    else if (item.note) subParts.push(item.note);
    else if (item.qra && item.updatedAtStr) subParts.push(`${item.qra} ${item.updatedAtStr}`);
    const subHtml = subParts.length ? `<div class="az-wasp-sub">${subParts[0].replace(/</g, "&lt;")}</div>` : "";
    return `
      <div class="az-wasp-pill" style="border-color:${stObj.color};">
        <span style="color:${stObj.color};display:inline-flex;align-items:center;">${stObj.svg}</span>
        <span>${safeCode} • ${stObj.short}</span>
        <button type="button" class="az-wasp-edit-dot" title="Nota e detalhes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
      </div>
      ${subHtml}`;
  }

  function syncWaspHudBar() {
    const bar = document.getElementById("azWaspHudBar");
    if (!bar) return;
    const isPick = tac.toolMode === "wasp_pick";
    const items = tac.waspItems || [];
    const fpOpen = document.getElementById("azPlantaAdjustBar")?.classList.contains("is-open");
    if ((!isPick && items.length === 0) || fpOpen) {
      bar.classList.remove("is-open");
      return;
    }
    bar.classList.add("is-open");
    const counts = { pending: 0, progress: 0, clear: 0, locked: 0, alert: 0 };
    items.forEach(function (w) {
      counts[w.state] = (counts[w.state] || 0) + 1;
    });
    const total = items.length;
    const pct = total > 0 ? Math.round((counts.clear / total) * 100) : 0;
    const sumEl = document.getElementById("azWaspSummaryText");
    const fillEl = document.getElementById("azWaspProgressFill");
    const brkEl = document.getElementById("azWaspBreakdownText");
    const armBtn = document.getElementById("azWaspToggleArmBtn");
    if (sumEl) {
      const alertTxt = counts.alert > 0 ? ` • ${counts.alert} PERIGO` : "";
      const lockTxt = counts.locked > 0 ? ` • ${counts.locked} TRANC.` : "";
      sumEl.textContent = `WASP: ${counts.clear}/${total} LIMPOS (${pct}%)${lockTxt}${alertTxt}`;
      sumEl.style.color = counts.alert > 0 ? "#EF4444" : (total > 0 && counts.clear === total ? "#4ADE80" : "#C5A869");
    }
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
      fillEl.style.background = counts.alert > 0 ? "#EF4444" : "#22C55E";
    }
    if (brkEl) {
      brkEl.innerHTML = isPick
        ? `<span style="color:#4ADE80;">TOQUE NO MAPA/PLANTA PARA MARCAR • 1 TOQUE AVANÇA STATUS</span>`
        : `<span>Varredura: ${counts.progress} em curso • ${counts.pending} pendentes • ${counts.locked} trancados</span>`;
    }
    if (armBtn) {
      armBtn.textContent = isPick ? "SAIR MODO" : "+ MARCAR";
      armBtn.classList.toggle("is-active", isPick);
    }
  }

  function removeWaspMarkerById(id, fromSync) {
    const idx = (tac.waspItems || []).findIndex(function (w) { return w.id === id; });
    if (idx === -1) return null;
    const w = tac.waspItems[idx];
    const snap = {
      id: w.id, code: w.code, lat: w.lat, lng: w.lng, state: w.state,
      note: w.note || "", qra: w.qra || "", updatedAtStr: w.updatedAtStr || "",
      floorplanId: w.floorplanId || ""
    };
    (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} });
    tac.waspItems.splice(idx, 1);
    saveWaspsToStorage();
    syncWaspHudBar();
    if (!fromSync && tac.roomCode) {
      broadcastPacket({ kind: "wasp_sync", item: { id: id, deleted: true } });
    }
    return snap;
  }

  function openWaspDetailModal(waspObj) {
    if (!waspObj) return;
    tac.editingWaspId = waspObj.id;
    const titleEl = document.getElementById("azWaspModalTitle");
    const auditEl = document.getElementById("azWaspAuditInfo");
    const codeInp = document.getElementById("azWaspCodeInput");
    const noteInp = document.getElementById("azWaspNoteInput");
    const gridEl = document.getElementById("azWaspStateGrid");
    if (titleEl) titleEl.textContent = `PONTO WASP • ${waspObj.code || "SETOR"}`;
    if (auditEl) {
      auditEl.textContent = waspObj.qra
        ? `Última marca: ${waspObj.qra} às ${waspObj.updatedAtStr || "--:--"}`
        : "Toque em um estado ou adicione nota curta.";
    }
    if (codeInp) codeInp.value = waspObj.code || "";
    if (noteInp) noteInp.value = waspObj.note || "";
    if (gridEl) {
      gridEl.innerHTML = WASP_STATES.map(function (st) {
        const act = waspObj.state === st.id ? " is-active" : "";
        return `<button type="button" class="az-wasp-st-btn${act}" data-wasp-pick-st="${st.id}" style="border-color:${waspObj.state === st.id ? st.color : "#2A2A24"};color:${st.color};"><span style="width:13px;height:13px;display:inline-flex;">${st.svg}</span><span>${st.label}</span></button>`;
      }).join("");
      gridEl.querySelectorAll("[data-wasp-pick-st]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const pickedId = btn.getAttribute("data-wasp-pick-st");
          gridEl.setAttribute("data-selected-state", pickedId);
          gridEl.querySelectorAll("[data-wasp-pick-st]").forEach(function (b) {
            const bid = b.getAttribute("data-wasp-pick-st");
            const bSt = WASP_STATES.find(function (x) { return x.id === bid; });
            b.classList.toggle("is-active", bid === pickedId);
            b.style.borderColor = bid === pickedId && bSt ? bSt.color : "#2A2A24";
          });
        });
      });
      gridEl.setAttribute("data-selected-state", waspObj.state || "pending");
    }
    document.getElementById("azWaspDetailModal").classList.add("is-open");
  }

  function upsertWaspMarker(item, fromSync) {
    scanAndCaptureExistingMaps();
    if (!item || !item.id || tac.maps.length === 0 || typeof window.maplibregl === "undefined") return;
    if (item.deleted) {
      removeWaspMarkerById(item.id, true);
      return;
    }
    let ex = tac.waspItems.find(function (w) { return w.id === item.id; });
    const stObj = WASP_STATES.find(function (s) { return s.id === item.state; }) || WASP_STATES[0];
    if (ex) {
      ex.code = item.code || ex.code;
      ex.state = stObj.id;
      if (typeof item.note === "string") ex.note = item.note;
      if (typeof item.qra === "string") ex.qra = item.qra;
      if (typeof item.updatedAtStr === "string") ex.updatedAtStr = item.updatedAtStr;
      if (typeof item.floorplanId === "string") ex.floorplanId = item.floorplanId;
      ex.markers.forEach(function (mk) {
        mk.el.innerHTML = buildWaspPinInnerHtml(ex, stObj);
      });
    } else {
      ex = Object.assign({ note: "", qra: "", updatedAtStr: "", floorplanId: "" }, item, { state: stObj.id, markers: [] });
      tac.maps.forEach(function (m) {
        const el = document.createElement("div");
        el.className = "az-wasp-pin";
        el.innerHTML = buildWaspPinInnerHtml(ex, stObj);
        let holdTimer = null;
        let heldOpen = false;
        el.addEventListener("pointerdown", function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest(".az-wasp-edit-dot")) return;
          heldOpen = false;
          holdTimer = setTimeout(function () {
            heldOpen = true;
            openWaspDetailModal(ex);
          }, 420);
        });
        function cancelHold() {
          if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
        }
        el.addEventListener("pointerup", cancelHold);
        el.addEventListener("pointercancel", cancelHold);
        el.addEventListener("pointermove", cancelHold);

        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (heldOpen) { heldOpen = false; return; }
          if (tac.eraserActive) {
            const snapWasp = removeWaspMarkerById(ex.id, false);
            if (snapWasp) {
              pushUndoAction({ type: "del_wasps", wasps: [snapWasp] });
              refreshLeftControls();
            }
            return;
          }
          if (ev.target && ev.target.closest && ev.target.closest(".az-wasp-edit-dot")) {
            openWaspDetailModal(ex);
            return;
          }
          const prevSnap = {
            id: ex.id, code: ex.code, lat: ex.lat, lng: ex.lng, state: ex.state,
            note: ex.note || "", qra: ex.qra || "", updatedAtStr: ex.updatedAtStr || "",
            floorplanId: ex.floorplanId || ""
          };
          const idx = WASP_STATES.findIndex(function (s) { return s.id === ex.state; });
          const nextSt = WASP_STATES[(idx + 1) % WASP_STATES.length];
          const stampQra = tac.myQra || "OP";
          const stampHr = formatWaspStampNow();
          upsertWaspMarker({
            id: ex.id, code: ex.code, lat: ex.lat, lng: ex.lng, state: nextSt.id,
            note: ex.note || "", qra: stampQra, updatedAtStr: stampHr, floorplanId: ex.floorplanId || ""
          }, false);
          pushUndoAction({
            type: "wasp_edit", waspId: ex.id, prev: prevSnap,
            next: Object.assign({}, prevSnap, { state: nextSt.id, qra: stampQra, updatedAtStr: stampHr })
          });
          vibratePattern(25);
          showToast(`${ex.code}: ${nextSt.label}${nextSt.id === "clear" ? " (" + stampQra + " " + stampHr + ")" : ""}`);
        });
        const marker = new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([ex.lng, ex.lat]).addTo(m);
        ex.markers.push({ marker: marker, el: el });
      });
      tac.waspItems.push(ex);
    }
    if (!fromSync) saveWaspsToStorage();
    syncWaspHudBar();
    if (!fromSync && tac.roomCode) {
      broadcastPacket({
        kind: "wasp_sync",
        item: {
          id: ex.id, code: ex.code, lat: ex.lat, lng: ex.lng, state: ex.state,
          note: ex.note || "", qra: ex.qra || "", updatedAtStr: ex.updatedAtStr || "",
          floorplanId: ex.floorplanId || ""
        }
      });
    }
  }

  function clearGeomHandles() {
    if (Array.isArray(tac.geomHandles)) {
      tac.geomHandles.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.geomHandles = [];
  }

  function updateTacticalGeomsGeoJsonOnly() {
    const polyFeatures = [];
    const lblFeatures = [];
    tac.tacticalGeoms.forEach(function (g) {
      const steps = g.shape === "rect" ? 4 : 40;
      const dLat = (g.heightM / (g.shape === "circle" ? 1 : 2)) / 111320;
      const dLng = (g.widthM / (g.shape === "circle" ? 1 : 2)) / (111320 * Math.max(0.2, Math.cos((g.lat * Math.PI) / 180)));
      let ring = [];
      if (g.shape === "rect") {
        ring = [
          [g.lng - dLng, g.lat + dLat],
          [g.lng + dLng, g.lat + dLat],
          [g.lng + dLng, g.lat - dLat],
          [g.lng - dLng, g.lat - dLat],
          [g.lng - dLng, g.lat + dLat]
        ];
      } else {
        const rx = g.shape === "circle" ? (g.widthM / 111320) / Math.max(0.2, Math.cos((g.lat * Math.PI) / 180)) : dLng;
        const ry = g.shape === "circle" ? (g.widthM / 111320) : dLat;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          ring.push([g.lng + Math.cos(a) * rx, g.lat + Math.sin(a) * ry]);
        }
      }
      polyFeatures.push({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [ring] },
        properties: {
          color: resolveSmartDisplayColor(g.color || "#38BDF8", "geom"),
          width: Math.max(2, Math.min(16, Number(g.width) || 3.5))
        }
      });
      lblFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [g.lng, g.lat] },
        properties: { label: String(g.label || "ÁREA").toUpperCase() }
      });
    });
    const polyGeo = { type: "FeatureCollection", features: polyFeatures };
    const lblGeo = { type: "FeatureCollection", features: lblFeatures };
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      try {
        if (map.getSource("az-tac-geom-src")) map.getSource("az-tac-geom-src").setData(polyGeo);
        else {
          map.addSource("az-tac-geom-src", { type: "geojson", data: polyGeo });
          map.addLayer({ id: "az-tac-geom-fill", type: "fill", source: "az-tac-geom-src", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.22 } });
          map.addLayer({ id: "az-tac-geom-halo", type: "line", source: "az-tac-geom-src", paint: { "line-color": "#010101", "line-width": ["+", ["coalesce", ["get", "width"], 3.5], 4], "line-opacity": 0.92 } });
          map.addLayer({ id: "az-tac-geom-line", type: "line", source: "az-tac-geom-src", paint: { "line-color": ["get", "color"], "line-width": ["coalesce", ["get", "width"], 3.5] } });
        }
        if (map.getSource("az-tac-geom-lbl-src")) map.getSource("az-tac-geom-lbl-src").setData(lblGeo);
        else {
          map.addSource("az-tac-geom-lbl-src", { type: "geojson", data: lblGeo });
          map.addLayer({
            id: "az-tac-geom-lbl-sym",
            type: "symbol",
            source: "az-tac-geom-lbl-src",
            layout: { "text-field": ["get", "label"], "text-size": 11.5, "text-offset": [0, 1.3], "text-allow-overlap": true },
            paint: { "text-color": "#FFFFFF", "text-halo-color": "#010101", "text-halo-width": 2.6 }
          });
        }
      } catch (_) {
        scheduleStyleRehydrate(map);
      }
    });
  }

  function saveTacticalGeomsToStorage() {
    saveLocalTacJson("az_tac_geoms_v1", tac.tacticalGeoms || []);
  }

  function restoreTacticalGeomsFromStorage() {
    if (tac._geomsRestoredOnce) return;
    tac._geomsRestoredOnce = true;
    if (Array.isArray(tac.tacticalGeoms) && tac.tacticalGeoms.length > 0) return;
    const saved = readLocalTacJson("az_tac_geoms_v1", []);
    if (Array.isArray(saved) && saved.length > 0) {
      tac.tacticalGeoms = saved.filter(function (g) { return g && g.id && typeof g.lat === "number" && typeof g.lng === "number"; });
      if (tac.tacticalGeoms.length > 0) renderTacticalGeomsOnMaps();
    }
  }

  function renderTacticalGeomsOnMaps() {
    saveTacticalGeomsToStorage();
    updateTacticalGeomsGeoJsonOnly();
    clearGeomHandles();
    if (!window.maplibregl || !tac.tacticalGeoms.length) return;

    tac.maps.forEach(function (map) {
      tac.tacticalGeoms.forEach(function (g) {
        const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
        const dLat = (g.heightM / (g.shape === "circle" ? 1 : 2)) / 111320;
        const dLng = (g.widthM / (g.shape === "circle" ? 1 : 2)) / (111320 * cosLat);
        const rLat = (g.widthM || 150) / 111320;
        const rLng = rLat / cosLat;

        const handleSpecs = [];
        if (g.shape === "rect") {
          handleSpecs.push({ role: "nw", lng: g.lng - dLng, lat: g.lat + dLat });
          handleSpecs.push({ role: "ne", lng: g.lng + dLng, lat: g.lat + dLat });
          handleSpecs.push({ role: "se", lng: g.lng + dLng, lat: g.lat - dLat });
          handleSpecs.push({ role: "sw", lng: g.lng - dLng, lat: g.lat - dLat });
        } else if (g.shape === "ellipse") {
          handleSpecs.push({ role: "n", lng: g.lng, lat: g.lat + dLat });
          handleSpecs.push({ role: "s", lng: g.lng, lat: g.lat - dLat });
          handleSpecs.push({ role: "e", lng: g.lng + dLng, lat: g.lat });
          handleSpecs.push({ role: "w", lng: g.lng - dLng, lat: g.lat });
        } else {
          handleSpecs.push({ role: "r_e", lng: g.lng + rLng, lat: g.lat });
          handleSpecs.push({ role: "r_n", lng: g.lng, lat: g.lat + rLat });
        }

        const extMarkers = [];
        const placeExt = function (spec) {
          const el = document.createElement("div");
          el.className = "az-geom-handle";
          el.title = "Arraste o ponto branco para ajustar forma";
          const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: true })
            .setLngLat([spec.lng, spec.lat])
            .addTo(map);
          let snapBefore = null;
          mk.on("dragstart", function () {
            snapBefore = { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM };
          });
          mk.on("drag", function () {
            const ll = mk.getLngLat();
            if (!ll) return;
            const cLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
            if (g.shape === "circle") {
              const nr = Math.max(20, Math.round(calcDistAndBearing(g.lat, g.lng, ll.lat, ll.lng).dist));
              g.widthM = nr;
              g.heightM = nr;
            } else {
              if (spec.role.includes("n") || spec.role.includes("s")) {
                g.heightM = Math.max(20, Math.round(Math.abs(ll.lat - g.lat) * 111320 * 2));
              }
              if (spec.role.includes("e") || spec.role.includes("w")) {
                g.widthM = Math.max(20, Math.round(Math.abs(ll.lng - g.lng) * 111320 * cLat * 2));
              }
            }
            updateTacticalGeomsGeoJsonOnly();
          });
          mk.on("dragend", function () {
            g.updatedAt = Date.now();
            if (snapBefore) {
              pushUndoAction({ type: "geom_edit", id: g.id, prev: snapBefore, next: { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM } });
            }
            renderTacticalGeomsOnMaps();
            if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
          });
          tac.geomHandles.push(mk);
          extMarkers.push({ mk: mk, spec: spec });
        };
        handleSpecs.forEach(placeExt);

        // Centro arrastável para MOVER a geometria inteira
        const mEl = document.createElement("div");
        mEl.className = "az-geom-move-grip";
        mEl.title = "Arraste para mover geometria";
        mEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';
        const moveMk = new window.maplibregl.Marker({ element: mEl, anchor: "center", draggable: true })
          .setLngLat([g.lng, g.lat])
          .addTo(map);
        let moveBefore = null;
        moveMk.on("dragstart", function () {
          moveBefore = { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM };
        });
        moveMk.on("drag", function () {
          const ll = moveMk.getLngLat();
          if (!ll) return;
          const dLa = ll.lat - g.lat;
          const dLn = ll.lng - g.lng;
          g.lat = ll.lat;
          g.lng = ll.lng;
          extMarkers.forEach(function (em) {
            const p = em.mk.getLngLat();
            em.mk.setLngLat([p.lng + dLn, p.lat + dLa]);
          });
          updateTacticalGeomsGeoJsonOnly();
        });
        moveMk.on("dragend", function () {
          if (moveBefore) {
            pushUndoAction({ type: "geom_edit", id: g.id, prev: moveBefore, next: { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM } });
          }
          renderTacticalGeomsOnMaps();
          if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
        });
        tac.geomHandles.push(moveMk);
      });
    });
    if (typeof checkGeofenceProximityAlerts === "function") checkGeofenceProximityAlerts();
  }

  /* =====================================================================
     TRAÇADOS ARTICULADOS EDITÁVEIS (ESCADAS, BECOS, CERCAS E BARRICADAS)
     ===================================================================== */
  const TERRAIN_TRACE_META = {
    escada: { prefix: "ESCADA", defaultCol: "#F59E0B", defaultWidth: 5, tags: ["ÍNGREME", "ILUMINADA", "ESCORREGADIA", "ESCURA", "ESTREITA", "LANCES LONGOS"] },
    beco: { prefix: "BECO", defaultCol: "#38BDF8", defaultWidth: 6, tags: ["COM SAÍDA", "SEM SAÍDA", "PASSA MOTO", "SÓ A PÉ", "ESCURO", "ALAGADO"] },
    cerca: { prefix: "CERCA", defaultCol: "#06B6D4", defaultWidth: 5, tags: ["MURO ALTO", "ALAMBRADO", "CERCA ELÉTRICA", "CONCERTINA", "ARROMBADA", "VAZADA"] },
    barricada: { prefix: "BARRICADA", defaultCol: "#EF4444", defaultWidth: 6, tags: ["VIA TOTAL", "MEIA PISTA", "FOGO / ENTULHO", "ARAME / TRONCO", "TRANSPONÍVEL"] }
  };

  function calcTraceDistanceMeters(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < coords.length; i++) {
      total += calcDistAndBearing(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]).dist;
    }
    return Math.round(total);
  }

  function clearTraceVertexHandles() {
    if (Array.isArray(tac.traceVertexHandles)) {
      tac.traceVertexHandles.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.traceVertexHandles = [];
  }

  function saveTerrainTracesToStorage() {
    try {
      const compact = (tac.terrainTraces || []).map(function (t) {
        return {
          id: t.id, kind: t.kind, label: t.label, coords: t.coords,
          distanceM: t.distanceM || 0, color: t.color,
          width: Math.max(2, Math.min(16, Number(t.width) || (TERRAIN_TRACE_META[t.kind]?.defaultWidth || 5))),
          tags: t.tags || [], notes: t.notes || "",
          updatedAt: t.updatedAt || Date.now()
        };
      });
      localStorage.setItem("az_tac_terrain_traces_v1", JSON.stringify(compact));
      scheduleRoomPersist();
    } catch (_) {}
  }

  function exportTerrainTracesGeoJson() {
    const features = (tac.terrainTraces || []).filter(function (t) {
      return t && Array.isArray(t.coords) && t.coords.length >= 2;
    }).map(function (t) {
      return {
        type: "Feature",
        geometry: { type: "LineString", coordinates: t.coords },
        properties: {
          id: t.id,
          kind: t.kind || "beco",
          label: t.label || "",
          color: t.color || "",
          width: Number(t.width) || 5,
          tags: Array.isArray(t.tags) ? t.tags : [],
          notes: t.notes || ""
        }
      };
    });
    return { type: "FeatureCollection", features: features };
  }

  function importTerrainTracesGeoJson(geo) {
    if (!geo || geo.type !== "FeatureCollection" || !Array.isArray(geo.features)) return 0;
    if (!Array.isArray(tac.terrainTraces)) tac.terrainTraces = [];
    const existingIds = new Set(tac.terrainTraces.map(function (x) { return x && x.id; }));
    let added = 0;
    geo.features.forEach(function (f) {
      if (!f || !f.geometry || f.geometry.type !== "LineString" || !Array.isArray(f.geometry.coordinates) || f.geometry.coordinates.length < 2) return;
      const p = f.properties || {};
      const id = String(p.id || ("trc_imp_" + Date.now().toString(36) + "_" + added));
      if (existingIds.has(id)) return;
      existingIds.add(id);
      tac.terrainTraces.push({
        id: id,
        kind: p.kind || "beco",
        label: String(p.label || ""),
        coords: f.geometry.coordinates,
        color: String(p.color || ""),
        width: Math.max(2, Math.min(16, Number(p.width) || 5)),
        tags: Array.isArray(p.tags) ? p.tags : [],
        notes: String(p.notes || ""),
        updatedAt: Date.now()
      });
      added++;
    });
    if (added > 0) {
      saveTerrainTracesToStorage();
      renderTerrainTracesOnMaps(true);
    }
    return added;
  }

  function syncMapeadorTracksToTerrain(geo) {
    if (!Array.isArray(tac.terrainTraces)) tac.terrainTraces = [];
    const manualOnly = tac.terrainTraces.filter(function (t) {
      return t && t.source !== "mapeador";
    });
    const incoming = (geo && geo.type === "FeatureCollection" && Array.isArray(geo.features))
      ? geo.features
      : [];
    const mapped = incoming.filter(function (f) {
      return f && f.geometry && f.geometry.type === "LineString" && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length >= 2;
    }).map(function (f, idx) {
      const p = f.properties || {};
      return {
        id: String(p.id || ("map_" + idx)),
        kind: p.kind || "beco",
        label: String(p.name || p.label || "Caminho"),
        coords: f.geometry.coordinates,
        color: String(p.color || "#C5A869"),
        width: Math.max(2, Math.min(16, Number(p.width) || 5)),
        tags: Array.isArray(p.tags) ? p.tags : [],
        notes: String(p.notes || ""),
        source: "mapeador",
        updatedAt: Date.now()
      };
    });
    tac.terrainTraces = manualOnly.concat(mapped);
    renderTerrainTracesOnMaps(true, true);
    return mapped.length;
  }

  if (typeof window !== "undefined") {
    window.AzTerrainGeoJson = {
      exportGeoJson: exportTerrainTracesGeoJson,
      importGeoJson: importTerrainTracesGeoJson,
      syncMapeadorTracks: syncMapeadorTracksToTerrain
    };
  }

  function restoreTerrainTracesFromStorage() {
    if (tac._tracesRestoredOnce) return;
    tac._tracesRestoredOnce = true;
    try {
      const arr = JSON.parse(localStorage.getItem("az_tac_terrain_traces_v1") || "[]");
      if (Array.isArray(arr) && arr.length > 0) {
        tac.terrainTraces = arr.filter(function (t) { return t && t.id && Array.isArray(t.coords); });
        renderTerrainTracesOnMaps(true);
      }
    } catch (_) {}
    if (window.AzMapeador && typeof window.AzMapeador.syncToMap === "function") {
      try { window.AzMapeador.syncToMap(); } catch (_) {}
    }
  }

  function updateTerrainTracesGeoJsonOnly() {
    const lineFeatures = [];
    const lblFeatures = [];
    const pal = getGrgContrastColors();

    (tac.terrainTraces || []).forEach(function (t) {
      if (!Array.isArray(t.coords) || t.coords.length === 0) return;
      t.distanceM = calcTraceDistanceMeters(t.coords);
      const meta = TERRAIN_TRACE_META[t.kind] || TERRAIN_TRACE_META.beco;
      const dispCol = resolveSmartDisplayColor(t.color || meta.defaultCol, "line");
      const wTrc = Math.max(3, Math.min(16, Number(t.width) || meta.defaultWidth || 5));

      if (t.coords.length >= 2) {
        lineFeatures.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: t.coords },
          properties: { id: t.id, kind: t.kind || "beco", color: dispCol, width: wTrc }
        });
      }
      const midIdx = Math.floor(t.coords.length / 2);
      const midCoord = t.coords[midIdx] || t.coords[0];
      const tagStr = (Array.isArray(t.tags) && t.tags.length > 0) ? (" [" + t.tags[0] + "]") : "";
      lblFeatures.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: midCoord },
        properties: { id: t.id, text: String(`${t.label || meta.prefix} • ${t.distanceM}M${tagStr}`).toUpperCase() }
      });
    });

    const lineGeo = { type: "FeatureCollection", features: lineFeatures };
    const lblGeo = { type: "FeatureCollection", features: lblFeatures };

    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      try {
        if (map.getSource("az-trc-src")) {
          map.getSource("az-trc-src").setData(lineGeo);
        } else {
          map.addSource("az-trc-src", { type: "geojson", data: lineGeo });
          map.addLayer({ id: "az-trc-escada-halo", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "escada"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#010101", "line-width": ["+", ["coalesce", ["get", "width"], 5], 6.5], "line-opacity": 0.94 } });
          map.addLayer({ id: "az-trc-escada-base", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "escada"], layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["*", ["coalesce", ["get", "width"], 5], 0.68] } });
          map.addLayer({ id: "az-trc-escada-steps", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "escada"], paint: { "line-color": ["get", "color"], "line-width": ["+", ["coalesce", ["get", "width"], 5], 5.2], "line-dasharray": [0.35, 0.9] } });

          map.addLayer({ id: "az-trc-beco-halo", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "beco"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#010101", "line-width": ["+", ["coalesce", ["get", "width"], 6], 6], "line-opacity": 0.94 } });
          map.addLayer({ id: "az-trc-beco-bg", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "beco"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["+", ["coalesce", ["get", "width"], 6], 2.5], "line-opacity": 0.42 } });
          map.addLayer({ id: "az-trc-beco-dash", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "beco"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["coalesce", ["get", "width"], 6], "line-dasharray": [2.2, 1.1] } });

          map.addLayer({ id: "az-trc-cerca-halo", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "cerca"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#010101", "line-width": ["+", ["coalesce", ["get", "width"], 5], 6], "line-opacity": 0.94 } });
          map.addLayer({ id: "az-trc-cerca-base", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "cerca"], paint: { "line-color": ["get", "color"], "line-width": ["*", ["coalesce", ["get", "width"], 5], 0.72] } });
          map.addLayer({ id: "az-trc-cerca-posts", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "cerca"], paint: { "line-color": ["get", "color"], "line-width": ["+", ["coalesce", ["get", "width"], 5], 4.8], "line-dasharray": [0.22, 1.25] } });

          map.addLayer({ id: "az-trc-barricada-bg", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "barricada"], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#010101", "line-width": ["+", ["coalesce", ["get", "width"], 6], 6.5], "line-opacity": 0.96 } });
          map.addLayer({ id: "az-trc-barricada-top", type: "line", source: "az-trc-src", filter: ["==", ["get", "kind"], "barricada"], layout: { "line-cap": "butt", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["+", ["coalesce", ["get", "width"], 6], 1.5], "line-dasharray": [1.3, 0.8] } });
        }
        if (map.getSource("az-trc-lbl-src")) {
          map.getSource("az-trc-lbl-src").setData(lblGeo);
          if (map.getLayer("az-trc-lbl-sym")) {
            map.setPaintProperty("az-trc-lbl-sym", "text-color", "#FFFFFF");
            map.setPaintProperty("az-trc-lbl-sym", "text-halo-color", "#010101");
          }
        } else {
          map.addSource("az-trc-lbl-src", { type: "geojson", data: lblGeo });
          map.addLayer({
            id: "az-trc-lbl-sym",
            type: "symbol",
            source: "az-trc-lbl-src",
            layout: { "text-field": ["get", "text"], "text-size": 11.5, "text-offset": [0, -1.25], "text-allow-overlap": true },
            paint: { "text-color": "#FFFFFF", "text-halo-color": "#010101", "text-halo-width": 2.8 }
          });
        }
      } catch (_) {
        scheduleStyleRehydrate(map);
      }
    });
  }

  function renderTerrainTracesOnMaps(skipPersist, fromSync) {
    updateTerrainTracesGeoJsonOnly();
    clearTraceVertexHandles();
    if (!skipPersist) saveTerrainTracesToStorage();
    if (!fromSync && !skipPersist && tac.roomCode) {
      broadcastPacket({ kind: "traces_sync_all", traces: tac.terrainTraces });
    }
    if (!window.maplibregl || !tac.activeTraceId) return;

    const trace = (tac.terrainTraces || []).find(function (t) { return t.id === tac.activeTraceId; });
    if (!trace || !Array.isArray(trace.coords)) return;

    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      trace.coords.forEach(function (coord, idx) {
        const el = document.createElement("div");
        el.className = "az-geom-handle";
        el.title = `Vértice ${idx + 1} (arraste p/ mover • toque 2x p/ remover)`;
        const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: true })
          .setLngLat(coord)
          .addTo(map);
        let prevCoordsSnap = null;
        mk.on("dragstart", function () {
          prevCoordsSnap = cloneTacData(trace.coords);
        });
        mk.on("drag", function () {
          const ll = mk.getLngLat();
          if (!ll) return;
          trace.coords[idx] = [ll.lng, ll.lat];
          updateTerrainTracesGeoJsonOnly();
        });
        mk.on("dragend", function () {
          if (prevCoordsSnap) {
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: prevCoordsSnap }, next: { coords: cloneTacData(trace.coords) } });
          }
          renderTerrainTracesOnMaps(false);
          showToast(`${trace.label}: ${trace.distanceM}m`);
        });
        el.addEventListener("dblclick", function (ev) {
          ev.stopPropagation();
          if (trace.coords.length > 2) {
            const beforeC = cloneTacData(trace.coords);
            trace.coords.splice(idx, 1);
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: beforeC }, next: { coords: cloneTacData(trace.coords) } });
            renderTerrainTracesOnMaps(false);
            showToast(`Vértice removido • ${trace.distanceM}m`);
          }
        });
        tac.traceVertexHandles.push(mk);

        // Ponto médio para inserir curva suave entre vértices
        if (idx < trace.coords.length - 1) {
          const nxt = trace.coords[idx + 1];
          const mid = [(coord[0] + nxt[0]) / 2, (coord[1] + nxt[1]) / 2];
          const mEl = document.createElement("div");
          mEl.className = "az-trace-mid-handle";
          mEl.title = "Toque para inserir ponto de curva";
          const mMk = new window.maplibregl.Marker({ element: mEl, anchor: "center" }).setLngLat(mid).addTo(map);
          mEl.addEventListener("click", function (ev) {
            ev.stopPropagation();
            const beforeC = cloneTacData(trace.coords);
            trace.coords.splice(idx + 1, 0, mid);
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: beforeC }, next: { coords: cloneTacData(trace.coords) } });
            renderTerrainTracesOnMaps(false);
            showToast(`Curva adicionada (${trace.coords.length} pts • ${trace.distanceM}m)`);
          });
          tac.traceVertexHandles.push(mMk);
        }
      });
    });
  }

  function openTraceDetailModal(trace) {
    if (!trace) return;
    tac.editingDetailTraceId = trace.id;
    const meta = TERRAIN_TRACE_META[trace.kind] || TERRAIN_TRACE_META.beco;
    trace.distanceM = calcTraceDistanceMeters(trace.coords);

    const titleEl = document.getElementById("azTraceModalTitle");
    const distEl = document.getElementById("azTraceDistReadout");
    const lblInp = document.getElementById("azTraceLabelInput");
    const notesInp = document.getElementById("azTraceNotesInput");
    const tagsWrap = document.getElementById("azTraceTagsWrap");
    const editVBtn = document.getElementById("azEditTraceVerticesBtn");

    if (titleEl) titleEl.textContent = `${meta.prefix} • FICHA TÁTICA`;
    if (distEl) distEl.textContent = `Distância total: ${trace.distanceM} m (${(trace.coords || []).length} pontos)`;
    if (lblInp) lblInp.value = trace.label || meta.prefix;
    if (notesInp) notesInp.value = trace.notes || "";
    if (editVBtn) {
      editVBtn.textContent = tac.activeTraceId === trace.id ? "CONCLUIR VÉRTICES" : "EDITAR VÉRTICES";
    }
    if (tagsWrap) {
      const selected = Array.isArray(trace.tags) ? trace.tags : [];
      tagsWrap.innerHTML = (meta.tags || []).map(function (tg) {
        const act = selected.includes(tg) ? " is-active" : "";
        return `<button type="button" class="az-trace-tag-chip${act}" data-trc-tag="${tg}">${tg}</button>`;
      }).join("");
      tagsWrap.querySelectorAll("[data-trc-tag]").forEach(function (ch) {
        ch.addEventListener("click", function () {
          ch.classList.toggle("is-active");
        });
      });
    }
    const trcW = Math.max(3, Math.min(16, Number(trace.width) || meta.defaultWidth || 5));
    const trcCol = String(trace.color || meta.defaultCol || "#F59E0B").toUpperCase();
    const trcWidthInp = document.getElementById("azTraceWidthRange");
    const trcWidthVal = document.getElementById("azTraceWidthVal");
    if (trcWidthInp) {
      trcWidthInp.value = String(trcW);
      if (trcWidthVal) trcWidthVal.textContent = trcW + "px";
      trcWidthInp.oninput = function () {
        if (trcWidthVal) trcWidthVal.textContent = this.value + "px";
      };
    }
    const trcSwWrap = document.getElementById("azTraceColorSwatches");
    if (trcSwWrap) {
      if (!trcSwWrap.children.length) {
        trcSwWrap.innerHTML = ["#FFFFFF", "#F59E0B", "#38BDF8", "#22C55E", "#EF4444", "#06B6D4"].map(function (hex) {
          return `<button type="button" class="az-draw-col-dot" data-trc-col="${hex}" style="background:${hex};" title="${hex}"></button>`;
        }).join("");
      }
      trcSwWrap.querySelectorAll("[data-trc-col]").forEach(function (b) {
        const colAttr = String(b.getAttribute("data-trc-col") || "").toUpperCase();
        b.classList.toggle("is-active", colAttr === trcCol);
        b.onclick = function () {
          trcSwWrap.querySelectorAll("[data-trc-col]").forEach(function (x) {
            x.classList.remove("is-active");
          });
          b.classList.add("is-active");
        };
      });
    }
    document.getElementById("azTraceDetailModal").classList.add("is-open");
  }

  // ==================== BLOCO 4: PLANTA BAIXA / CROQUI SOBREPOSTO (RUBBER SHEET ATAK) ====================
  const FLOORPLANS_STORAGE_KEY = "az_tac_floorplans_v1";

  function serializeCompactFloorplans(list) {
    return (list || []).map(function (fp) {
      return {
        id: fp.id,
        label: fp.label || "PLANTA",
        dataUrl: fp.dataUrl,
        origDataUrl: fp.origDataUrl || fp.dataUrl,
        tintColor: fp.tintColor || "orig",
        centerLng: fp.centerLng,
        centerLat: fp.centerLat,
        halfW_m: fp.halfW_m,
        halfH_m: fp.halfH_m,
        angleDeg: fp.angleDeg || 0,
        opacity: typeof fp.opacity === "number" ? fp.opacity : 0.65,
        locked: Boolean(fp.locked),
        visible: fp.visible !== false,
        aspect: fp.aspect || 1.4
      };
    });
  }

  function saveFloorplansToStorage() {
    const compact = serializeCompactFloorplans(tac.floorplans || []);
    if (window.AzIdb && typeof window.AzIdb.saveFloorplans === "function") {
      window.AzIdb.saveFloorplans(compact).then(function (ok) {
        if (!ok) showToast("Armazenamento IndexedDB cheio para plantas. Remova plantas antigas.", 3200, true);
      }).catch(function () {});
      return;
    }
    try {
      localStorage.setItem(FLOORPLANS_STORAGE_KEY, JSON.stringify(compact));
    } catch (_) {
      showToast("Armazenamento local cheio para plantas. Remova plantas antigas.", 3200, true);
    }
  }

  function restoreFloorplansFromStorage() {
    if (tac.floorplans && tac.floorplans.length > 0) {
      renderFloorplansOnMaps(true, true);
      return;
    }
    if (window.AzIdb && typeof window.AzIdb.loadFloorplans === "function") {
      window.AzIdb.loadFloorplans().then(function (saved) {
        if (Array.isArray(saved) && saved.length > 0 && (!tac.floorplans || !tac.floorplans.length)) {
          tac.floorplans = saved;
          renderFloorplansOnMaps(true, true);
        }
      }).catch(function () {});
      return;
    }
    try {
      const saved = JSON.parse(localStorage.getItem(FLOORPLANS_STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.length > 0) {
        tac.floorplans = saved;
        renderFloorplansOnMaps(true, true);
      }
    } catch (_) {}
  }

  function computeFloorplanCorners(fp) {
    const cLat = Number(fp.centerLat) || -19.9245;
    const cLng = Number(fp.centerLng) || -43.9352;
    const hw = Math.max(2, Number(fp.halfW_m) || 22);
    const hh = Math.max(2, Number(fp.halfH_m) || 16);
    const rad = ((Number(fp.angleDeg) || 0) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const mPerLat = 111320;
    const mPerLng = Math.max(1000, 111320 * Math.cos((cLat * Math.PI) / 180));
    function toLngLat(dx, dy) {
      const rx = dx * cosA + dy * sinA;
      const ry = -dx * sinA + dy * cosA;
      return [cLng + rx / mPerLng, cLat + ry / mPerLat];
    }
    // MapLibre image source: [top-left(NW), top-right(NE), bottom-right(SE), bottom-left(SW)]
    return [toLngLat(-hw, hh), toLngLat(hw, hh), toLngLat(hw, -hh), toLngLat(-hw, -hh)];
  }

  function clearFloorplanHandles() {
    if (Array.isArray(tac.floorplanHandles)) {
      tac.floorplanHandles.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.floorplanHandles = [];
  }

  function getFloorplanBeforeLayerId(map) {
    const tacOrder = [
      "az-tac-flag-fill", "az-tac-geom-fill", "az-tac-circle-fill",
      "az-trc-escada-base", "az-tac-draw-line", "az-tac-crumbs-line", "az-tac-ruler-line"
    ];
    return tacOrder.find(function (lid) { return Boolean(map.getLayer(lid)); });
  }

  function updateFloorplanSourceFast(fp) {
    if (!fp) return;
    const coords = computeFloorplanCorners(fp);
    const sId = "az-fp-src-" + fp.id;
    const lId = "az-fp-lyr-" + fp.id;
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      const src = map.getSource(sId);
      if (src && typeof src.setCoordinates === "function") {
        try { src.setCoordinates(coords); } catch (_) {}
      }
      if (map.getLayer(lId)) {
        const op = fp.visible === false ? 0 : Math.max(0.1, Math.min(1, Number(fp.opacity) || 0.65));
        try { map.setPaintProperty(lId, "raster-opacity", op); } catch (_) {}
      }
      const boxSrc = map.getSource("az-fp-box-src");
      if (boxSrc) {
        const ring = coords.concat([coords[0]]);
        boxSrc.setData({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "LineString", coordinates: ring } }] });
      }
      if (typeof map.triggerRepaint === "function") map.triggerRepaint();
    });
    if (tac._activeFpHandles && tac._activeFpHandles.fpId === fp.id) {
      try {
        if (tac._activeFpHandles.moveMk && !tac._activeFpHandles.draggingMove) {
          tac._activeFpHandles.moveMk.setLngLat([fp.centerLng, fp.centerLat]);
        }
        if (tac._activeFpHandles.scaleMk && !tac._activeFpHandles.draggingScale) {
          tac._activeFpHandles.scaleMk.setLngLat(coords[2]);
        }
        if (tac._activeFpHandles.rotMk && !tac._activeFpHandles.draggingRot && typeof tac._activeFpHandles.computeRot === "function") {
          tac._activeFpHandles.rotMk.setLngLat(tac._activeFpHandles.computeRot(fp));
        }
      } catch (_) {}
    }
  }

  function syncFloorplanAdjustBar() {
    const bar = document.getElementById("azPlantaAdjustBar");
    if (!bar) return;
    const fp = (tac.floorplans || []).find(function (x) { return x.id === tac.activeFloorplanId; });
    if (!fp || (!tac.editingFloorplanId && fp.locked)) {
      if (!tac.editingFloorplanId) {
        bar.classList.remove("is-open");
        return;
      }
    }
    const targetFp = (tac.floorplans || []).find(function (x) {
      return x.id === (tac.editingFloorplanId || tac.activeFloorplanId);
    });
    if (!targetFp) {
      bar.classList.remove("is-open");
      return;
    }
    const titleEl = document.getElementById("azFpBarTitle");
    const opRange = document.getElementById("azFpOpacityRange");
    const opVal = document.getElementById("azFpOpacityVal");
    const angRange = document.getElementById("azFpAngleRange");
    const angVal = document.getElementById("azFpAngleVal");
    const lockBtn = document.getElementById("azFpLockToggleBtn");
    const pct = Math.round((typeof targetFp.opacity === "number" ? targetFp.opacity : 0.65) * 100);
    const deg = Math.round(((Number(targetFp.angleDeg) || 0) % 360 + 360) % 360);
    if (titleEl) titleEl.textContent = `${targetFp.label || "PLANTA"} ${targetFp.locked ? "• TRAVADA" : "• AJUSTE"}`;
    if (opRange) opRange.value = String(pct);
    if (opVal) opVal.textContent = `${pct}%`;
    if (angRange) angRange.value = String(deg);
    if (angVal) angVal.textContent = `${deg}°`;
    if (lockBtn) {
      lockBtn.textContent = targetFp.locked ? "DESTRAVAR PLANTA" : "TRAVAR PLANTA";
      lockBtn.classList.toggle("is-active", !targetFp.locked);
    }
    const activeTint = targetFp.tintColor || "orig";
    document.querySelectorAll("[data-fp-tint]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-fp-tint") === activeTint);
    });
  }

  function renderFloorplansListModal() {
    const wrap = document.getElementById("azPlantaListWrap");
    if (!wrap) return;
    const list = tac.floorplans || [];
    if (!list.length) {
      wrap.innerHTML = '<div style="padding:14px;text-align:center;font-size:10px;color:#9E9A8F;background:#0D0D0D;border:1px dashed #2A2A24;border-radius:8px;">Nenhuma planta ou croqui ancorado no mapa.<br>Use os botões abaixo para subir foto ou desenhar.</div>';
      return;
    }
    wrap.innerHTML = list.map(function (fp) {
      const sel = fp.id === tac.activeFloorplanId ? " is-selected" : "";
      const pct = Math.round((typeof fp.opacity === "number" ? fp.opacity : 0.65) * 100);
      const stTxt = fp.locked ? "TRAVADA" : "EDITÁVEL";
      const stCol = fp.locked ? "#4ADE80" : "#F59E0B";
      const visTxt = fp.visible === false ? "MOSTRAR" : "OCULTAR";
      return `
        <div class="az-planta-list-item${sel}" data-fp-row="${fp.id}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="font-size:10px;font-weight:900;color:#C5A869;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${(fp.label || "PLANTA").replace(/</g, "&lt;")}</span>
            <span style="font-size:8.5px;font-weight:900;color:${stCol};">${stTxt} • ${pct}%</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;">
            <button type="button" class="az-atak-tool-btn" data-fp-act="focus" data-fp-id="${fp.id}" style="min-height:44px;font-size:9px;">FOCAR</button>
            <button type="button" class="az-atak-tool-btn is-active" data-fp-act="adjust" data-fp-id="${fp.id}" style="min-height:44px;font-size:9px;">AJUSTAR</button>
            <button type="button" class="az-atak-tool-btn" data-fp-act="toggle_vis" data-fp-id="${fp.id}" style="min-height:44px;font-size:9px;">${visTxt}</button>
            <button type="button" class="az-atak-tool-btn is-danger" data-fp-act="delete" data-fp-id="${fp.id}" style="min-height:44px;font-size:9px;">EXCLUIR</button>
          </div>
        </div>`;
    }).join("");

    wrap.querySelectorAll("[data-fp-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fpId = btn.getAttribute("data-fp-id");
        const act = btn.getAttribute("data-fp-act");
        const fp = (tac.floorplans || []).find(function (x) { return x.id === fpId; });
        if (!fp) return;
        if (act === "focus") {
          tac.activeFloorplanId = fp.id;
          const m = getActiveMap();
          if (m) m.flyTo({ center: [fp.centerLng, fp.centerLat], zoom: Math.max(m.getZoom(), 18.2), duration: 480 });
          document.getElementById("azPlantaModal").classList.remove("is-open");
          document.getElementById("azPlantaAdjustBar").classList.add("is-open");
          syncFloorplanAdjustBar();
        } else if (act === "adjust") {
          const prevSnap = cloneTacData(fp);
          fp.visible = true;
          fp.locked = false;
          tac.activeFloorplanId = fp.id;
          tac.editingFloorplanId = fp.id;
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prevSnap, next: cloneTacData(fp) });
          renderFloorplansOnMaps(false);
          document.getElementById("azPlantaModal").classList.remove("is-open");
          document.getElementById("azPlantaAdjustBar").classList.add("is-open");
          syncFloorplanAdjustBar();
          const m = getActiveMap();
          if (m) m.flyTo({ center: [fp.centerLng, fp.centerLat], zoom: Math.max(m.getZoom(), 18.2), duration: 420 });
          showToast("Arraste as alças (centro, escala, rotação) para alinhar sobre o telhado.");
        } else if (act === "toggle_vis") {
          const prevSnap = cloneTacData(fp);
          fp.visible = fp.visible === false;
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prevSnap, next: cloneTacData(fp) });
          renderFloorplansOnMaps(false);
          renderFloorplansListModal();
        } else if (act === "delete") {
          const removed = cloneTacData(fp);
          tac.floorplans = (tac.floorplans || []).filter(function (x) { return x.id !== fp.id; });
          if (tac.activeFloorplanId === fp.id) tac.activeFloorplanId = null;
          if (tac.editingFloorplanId === fp.id) tac.editingFloorplanId = null;
          pushUndoAction({ type: "del_fps", fps: [removed] });
          renderFloorplansOnMaps(false);
          renderFloorplansListModal();
          syncFloorplanAdjustBar();
          showToast("Planta removida (use DESFAZER para recuperar).");
        }
      });
    });
  }

  function renderFloorplansOnMaps(skipPersist, fromSync) {
    if (!skipPersist) saveFloorplansToStorage();
    if (!fromSync && !skipPersist && tac.roomCode) {
      broadcastPacket({ kind: "floorplans_sync_all", floorplans: tac.floorplans || [] });
    }
    clearFloorplanHandles();

    const activeIds = new Set((tac.floorplans || []).map(function (fp) { return fp.id; }));
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      if (Array.isArray(map._azFpIds)) {
        map._azFpIds.forEach(function (oldId) {
          if (!activeIds.has(oldId)) {
            if (map.getLayer("az-fp-lyr-" + oldId)) try { map.removeLayer("az-fp-lyr-" + oldId); } catch (_) {}
            if (map.getSource("az-fp-src-" + oldId)) try { map.removeSource("az-fp-src-" + oldId); } catch (_) {}
          }
        });
      }
      map._azFpIds = (tac.floorplans || []).map(function (fp) { return fp.id; });

      const beforeId = getFloorplanBeforeLayerId(map);
      (tac.floorplans || []).forEach(function (fp) {
        const sId = "az-fp-src-" + fp.id;
        const lId = "az-fp-lyr-" + fp.id;
        const coords = computeFloorplanCorners(fp);
        const op = fp.visible === false ? 0 : Math.max(0.1, Math.min(1, Number(fp.opacity) || 0.65));
        const existingSrc = map.getSource(sId);
        if (existingSrc) {
          try {
            if (existingSrc._azFpUrl !== fp.dataUrl && typeof existingSrc.updateImage === "function") {
              existingSrc.updateImage({ url: fp.dataUrl, coordinates: coords });
              existingSrc._azFpUrl = fp.dataUrl;
            } else if (typeof existingSrc.setCoordinates === "function") {
              existingSrc.setCoordinates(coords);
            }
          } catch (_) {}
        } else {
          try {
            map.addSource(sId, { type: "image", url: fp.dataUrl, coordinates: coords });
            const newSrc = map.getSource(sId);
            if (newSrc) newSrc._azFpUrl = fp.dataUrl;
          } catch (_) {}
        }
        if (!map.getLayer(lId) && map.getSource(sId)) {
          try {
            map.addLayer({
              id: lId,
              type: "raster",
              source: sId,
              paint: { "raster-opacity": op, "raster-fade-duration": 0 }
            }, beforeId);
          } catch (_) {}
        } else if (map.getLayer(lId)) {
          try { map.setPaintProperty(lId, "raster-opacity", op); } catch (_) {}
        }
      });

      const editFp = (tac.floorplans || []).find(function (fp) {
        return fp.id === tac.editingFloorplanId && !fp.locked && fp.visible !== false;
      });
      const boxGeo = editFp
        ? {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "LineString", coordinates: computeFloorplanCorners(editFp).concat([computeFloorplanCorners(editFp)[0]]) }
            }]
          }
        : { type: "FeatureCollection", features: [] };

      if (map.getSource("az-fp-box-src")) {
        map.getSource("az-fp-box-src").setData(boxGeo);
      } else {
        map.addSource("az-fp-box-src", { type: "geojson", data: boxGeo });
        map.addLayer({
          id: "az-fp-box-line",
          type: "line",
          source: "az-fp-box-src",
          paint: { "line-color": "#C5A869", "line-width": 2, "line-dasharray": [2, 1.5], "line-opacity": 0.9 }
        }, beforeId);
      }
    });

    const editFp = (tac.floorplans || []).find(function (fp) {
      return fp.id === tac.editingFloorplanId && !fp.locked && fp.visible !== false;
    });
    if (editFp && window.maplibregl && tac.maps[0]) {
      const m0 = tac.maps[0];
      const corners = computeFloorplanCorners(editFp);
      // 1. Centro (Mover)
      const moveEl = document.createElement("div");
      moveEl.className = "az-fp-handle";
      moveEl.title = "Arrastar para posicionar planta sobre o imóvel";
      moveEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';
      let movePrev = null;
      const moveMk = new window.maplibregl.Marker({ element: moveEl, draggable: true })
        .setLngLat([editFp.centerLng, editFp.centerLat])
        .addTo(m0);
      moveMk.on("dragstart", function () {
        movePrev = cloneTacData(editFp);
        if (tac._activeFpHandles) tac._activeFpHandles.draggingMove = true;
      });
      moveMk.on("drag", function () {
        const ll = moveMk.getLngLat();
        editFp.centerLng = ll.lng;
        editFp.centerLat = ll.lat;
        updateFloorplanSourceFast(editFp);
      });
      moveMk.on("dragend", function () {
        if (tac._activeFpHandles) tac._activeFpHandles.draggingMove = false;
        if (movePrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: movePrev, next: cloneTacData(editFp) });
        renderFloorplansOnMaps(false);
        refreshLeftControls();
      });

      // 2. Canto SE (Escalar mantendo proporção)
      const scaleEl = document.createElement("div");
      scaleEl.className = "az-fp-handle is-scale";
      scaleEl.title = "Arrastar para redimensionar planta";
      scaleEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
      let scalePrev = null;
      const scaleMk = new window.maplibregl.Marker({ element: scaleEl, draggable: true })
        .setLngLat(corners[2])
        .addTo(m0);
      scaleMk.on("dragstart", function () {
        scalePrev = cloneTacData(editFp);
        if (tac._activeFpHandles) tac._activeFpHandles.draggingScale = true;
      });
      scaleMk.on("drag", function () {
        const ll = scaleMk.getLngLat();
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((editFp.centerLat * Math.PI) / 180));
        const dx = (ll.lng - editFp.centerLng) * mPerLng;
        const dy = (ll.lat - editFp.centerLat) * mPerLat;
        const dist = Math.max(4, Math.hypot(dx, dy));
        const asp = Math.max(0.25, Math.min(4, Number(editFp.aspect) || (editFp.halfW_m / Math.max(1, editFp.halfH_m))));
        const newHalfH = Math.max(3, Math.min(900, dist / Math.hypot(asp, 1)));
        editFp.halfH_m = Number(newHalfH.toFixed(2));
        editFp.halfW_m = Number((newHalfH * asp).toFixed(2));
        updateFloorplanSourceFast(editFp);
      });
      scaleMk.on("dragend", function () {
        if (tac._activeFpHandles) tac._activeFpHandles.draggingScale = false;
        if (scalePrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: scalePrev, next: cloneTacData(editFp) });
        renderFloorplansOnMaps(false);
        refreshLeftControls();
      });

      // 3. Alça Superior (Rotação 0-360° direta por Pointer Capture para funcionar suave no Android)
      function computeRotHandleLngLat(fpObj) {
        const rad = ((Number(fpObj.angleDeg) || 0) * Math.PI) / 180;
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((fpObj.centerLat * Math.PI) / 180));
        const topDist = (fpObj.halfH_m || 16) * 1.25;
        const rx = topDist * Math.sin(rad);
        const ry = topDist * Math.cos(rad);
        return [fpObj.centerLng + rx / mPerLng, fpObj.centerLat + ry / mPerLat];
      }
      const rotEl = document.createElement("div");
      rotEl.className = "az-fp-handle is-rotate";
      rotEl.title = "Arrastar para rotacionar 0°–360°";
      rotEl.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
      const rotMk = new window.maplibregl.Marker({ element: rotEl, draggable: false })
        .setLngLat(computeRotHandleLngLat(editFp))
        .addTo(m0);
      tac._activeFpHandles = { fpId: editFp.id, moveMk: moveMk, scaleMk: scaleMk, rotMk: rotMk, computeRot: computeRotHandleLngLat, draggingMove: false, draggingScale: false, draggingRot: false };
      let rotPrev = null;
      let isRotating = false;
      rotEl.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        isRotating = true;
        tac._activeFpHandles.draggingRot = true;
        rotPrev = cloneTacData(editFp);
        if (m0.dragPan) m0.dragPan.disable();
        try { rotEl.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      rotEl.addEventListener("pointermove", function (ev) {
        if (!isRotating) return;
        ev.preventDefault();
        ev.stopPropagation();
        const r = m0.getContainer().getBoundingClientRect();
        const ll = m0.unproject([ev.clientX - r.left, ev.clientY - r.top]);
        if (!ll) return;
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((editFp.centerLat * Math.PI) / 180));
        const dx = (ll.lng - editFp.centerLng) * mPerLng;
        const dy = (ll.lat - editFp.centerLat) * mPerLat;
        let deg = Math.round((Math.atan2(dx, dy) * 180) / Math.PI);
        deg = ((deg % 360) + 360) % 360;
        editFp.angleDeg = deg;
        rotMk.setLngLat(computeRotHandleLngLat(editFp));
        scaleMk.setLngLat(computeFloorplanCorners(editFp)[2]);
        updateFloorplanSourceFast(editFp);
        syncFloorplanAdjustBar();
      });
      function finishRotDrag(ev) {
        if (!isRotating) return;
        if (ev) ev.stopPropagation();
        isRotating = false;
        if (tac._activeFpHandles) tac._activeFpHandles.draggingRot = false;
        if (m0.dragPan && !tac.drawActive && !tac.eraserActive && !tac.mapLocked) m0.dragPan.enable();
        if (rotPrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: rotPrev, next: cloneTacData(editFp) });
        rotPrev = null;
        renderFloorplansOnMaps(false);
        refreshLeftControls();
      }
      rotEl.addEventListener("pointerup", finishRotDrag);
      rotEl.addEventListener("pointercancel", finishRotDrag);

      tac.floorplanHandles.push(moveMk, scaleMk, rotMk);
    } else if (window.maplibregl && tac.maps[0]) {
      (tac.floorplans || []).forEach(function (fp) {
        if (!fp.locked || fp.visible === false) return;
        const corners = computeFloorplanCorners(fp);
        const chip = document.createElement("div");
        chip.className = "az-fp-lock-chip";
        chip.textContent = `${fp.label || "PLANTA"}`;
        const mk = new window.maplibregl.Marker({ element: chip, anchor: "bottom" })
          .setLngLat(corners[0])
          .addTo(tac.maps[0]);
        tac.floorplanHandles.push(mk);
      });
    }
    syncFloorplanAdjustBar();
    renderFloorplansListModal();
  }

  function clearFlagMarkers() {
    if (Array.isArray(tac.flagMarkers)) {
      tac.flagMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.flagMarkers = [];
  }

  function openFlagActionModal(flagObj) {
    if (!flagObj) return;
    tac.activeFlag = flagObj;
    const titleEl = document.getElementById("azFlagActionTitle");
    if (titleEl) titleEl.textContent = flagObj.label || "BANDEIRA";
    const rad = flagObj.radiusM || 45;
    const slider = document.getElementById("azFlagRadiusSlider");
    const valEl = document.getElementById("azFlagRadiusVal");
    if (slider) slider.value = String(rad);
    if (valEl) valEl.textContent = `${rad}m`;

    const imgEl = document.getElementById("azFlagPhotoPreview");
    const capEl = document.getElementById("azFlagPhotoCapView");
    const photoBtn = document.getElementById("azFlagPhotoBtn");
    if (imgEl && capEl) {
      if (flagObj.photoUrl) {
        imgEl.src = flagObj.photoUrl;
        imgEl.style.display = "block";
        capEl.textContent = flagObj.photoCaption || "";
        capEl.style.display = flagObj.photoCaption ? "block" : "none";
      } else {
        imgEl.style.display = "none";
        capEl.style.display = "none";
      }
    }
    if (photoBtn) {
      photoBtn.lastChild.nodeValue = flagObj.photoUrl ? " TROCAR FOTO" : " INCLUIR FOTO";
    }
    document.getElementById("azFlagActionModal").classList.add("is-open");
  }

  function updateFlagRingsGeoJsonOnly() {
    const ringFeatures = (tac.flags || []).map(function (f) {
      const poly = buildCircleGeoJson(f.lng, f.lat, f.radiusM || 45);
      poly.properties = { color: resolveSmartDisplayColor(f.color || "#C5A869", "flag") };
      return poly;
    });
    const gj = { type: "FeatureCollection", features: ringFeatures };
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      try {
        if (map.getSource("az-tac-flags-src")) map.getSource("az-tac-flags-src").setData(gj);
        else {
          map.addSource("az-tac-flags-src", { type: "geojson", data: gj });
          map.addLayer({ id: "az-tac-flags-fill", type: "fill", source: "az-tac-flags-src", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.14 } });
          map.addLayer({ id: "az-tac-flags-line", type: "line", source: "az-tac-flags-src", paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [2, 1.5] } });
        }
      } catch (_) {
        scheduleStyleRehydrate(map);
      }
    });
  }

  function saveFlagsToStorage() {
    saveLocalTacJson("az_tac_flags_v1", tac.flags || []);
  }

  function restoreFlagsFromStorage() {
    if (tac._flagsRestoredOnce) return;
    tac._flagsRestoredOnce = true;
    if (Array.isArray(tac.flags) && tac.flags.length > 0) return;
    const saved = readLocalTacJson("az_tac_flags_v1", []);
    if (Array.isArray(saved) && saved.length > 0) {
      tac.flags = saved.filter(function (f) { return f && f.id && typeof f.lat === "number" && typeof f.lng === "number"; });
      if (tac.flags.length > 0) renderFlagsOnMaps(true);
    }
  }

  function renderFlagsOnMaps(fromSync) {
    if (!fromSync) saveFlagsToStorage();
    clearFlagMarkers();
    updateFlagRingsGeoJsonOnly();
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      if (window.maplibregl) {
        (tac.flags || []).forEach(function (f) {
          const dispCol = resolveSmartDisplayColor(f.color || "#C5A869", "flag");
          const el = document.createElement("div");
          el.className = "az-flag-pin";
          el.style.setProperty("--flag-color", dispCol);
          el.innerHTML =
            `<div class="az-flag-badge">${f.label} (${f.radiusM || 45}m)</div>` +
            `<svg width="20" height="20" viewBox="0 0 24 24" fill="${dispCol}" stroke="#0D0D0D" stroke-width="2"><path d="M5 21V4"/><path d="M5 4h11l-1.5 4L16 12H5"/></svg>`;
          const isBeingFineTuned = tac.fineTuneTarget && tac.fineTuneTarget.kind === "flag" && tac.fineTuneTarget.ref && tac.fineTuneTarget.ref.id === f.id;
          const mk = new window.maplibregl.Marker({ element: el, anchor: "bottom", draggable: Boolean(isBeingFineTuned) }).setLngLat([f.lng, f.lat]).addTo(map);
          mk.on("drag", function () {
            const ll = mk.getLngLat();
            if (!ll) return;
            f.lat = ll.lat;
            f.lng = ll.lng;
            tac.flagMarkers.forEach(function (m2) {
              if (m2._flagId === f.id && m2 !== mk) m2.setLngLat([f.lng, f.lat]);
            });
            updateFlagRingsGeoJsonOnly();
            updateRemoteCoordReadout();
          });
          mk.on("dragend", function () {
            f.updatedAt = Date.now();
            if (!fromSync) saveFlagsToStorage();
            if (tac.fineTuneTarget && tac.fineTuneTarget.kind === "flag" && tac.fineTuneTarget.ref === f) {
              updateRemoteCoordReadout();
            }
            checkGeofenceProximityAlerts();
          });
          mk._flagId = f.id;
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (tac.eraserActive) {
              const removedFlag = cloneTacData(f);
              tac.flags = tac.flags.filter(function (x) { return x.id !== f.id; });
              pushUndoAction({ type: "del_flags", flags: [removedFlag] });
              renderFlagsOnMaps(false);
              refreshLeftControls();
              return;
            }
            openFlagActionModal(f);
          });
          tac.flagMarkers.push(mk);
        });
      }
    });
    checkGeofenceProximityAlerts();
    if (!fromSync && tac.roomCode) broadcastPacket({ kind: "flags_sync_all", flags: tac.flags });
  }

  function isPointInsideGeomZone(lat, lng, g) {
    const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
    const dLatM = (lat - g.lat) * 111320;
    const dLngM = (lng - g.lng) * 111320 * cosLat;
    if (g.shape === "circle") {
      const r = Math.max(10, g.widthM || 150);
      return Math.hypot(dLatM, dLngM) <= r;
    }
    const halfH = Math.max(10, (g.heightM || 150) / 2);
    const halfW = Math.max(10, (g.widthM || 250) / 2);
    if (g.shape === "rect") {
      return Math.abs(dLatM) <= halfH && Math.abs(dLngM) <= halfW;
    }
    const norm = Math.pow(dLngM / halfW, 2) + Math.pow(dLatM / halfH, 2);
    return norm <= 1.0;
  }

  function checkGeofenceProximityAlerts() {
    const zones = [];
    (tac.flags || []).forEach(function (f) {
      zones.push({ zKey: "flag_" + f.id, kind: "BANDEIRA", name: f.label || "BANDEIRA", shape: "circle", lat: f.lat, lng: f.lng, radius: f.radiusM || 45 });
    });
    if (tac.circleCenter && typeof tac.circleCenter.lat === "number") {
      zones.push({ zKey: "circle_main", kind: "PERÍMETRO", name: "PERÍMETRO", shape: "circle", lat: tac.circleCenter.lat, lng: tac.circleCenter.lng, radius: tac.circleRadius || 150 });
    }
    (tac.tacticalGeoms || []).forEach(function (g) {
      zones.push({ zKey: "geom_" + g.id, kind: "GEOMETRIA", name: g.label || "SETOR", shape: g.shape || "rect", lat: g.lat, lng: g.lng, widthM: g.widthM || 250, heightM: g.heightM || 150, geomRef: g });
    });

    const operators = [];
    if (tac.myPos && typeof tac.myPos.lat === "number") {
      operators.push({ uid: tac.myId, name: tac.myQra || "VOCÊ", lat: tac.myPos.lat, lng: tac.myPos.lng });
    }
    Object.values(tac.teammates || {}).forEach(function (m) {
      if (typeof m.lat === "number" && typeof m.lng === "number") {
        operators.push({ uid: m.uid, name: m.qra || "ALIADO", lat: m.lat, lng: m.lng });
      }
    });

    zones.forEach(function (z) {
      operators.forEach(function (op) {
        const k = z.zKey + "::" + op.uid;
        let inside = false;
        let distInfo = "";
        if (z.geomRef) {
          inside = isPointInsideGeomZone(op.lat, op.lng, z.geomRef);
        } else {
          const d = calcDistAndBearing(op.lat, op.lng, z.lat, z.lng).dist;
          inside = d <= z.radius;
          distInfo = ` (${Math.round(d)}m)`;
        }
        const wasInside = tac.geofenceInsideMap[k] === true;
        if (inside && !wasInside) {
          tac.geofenceInsideMap[k] = true;
          const supAudio = tac._suppressGeofenceSoundUntil && Date.now() < tac._suppressGeofenceSoundUntil;
          if (!tac.stealthSilent && !supAudio) {
            vibratePattern([280, 100, 280, 100, 320]);
            try { playTone(880, 1360, 0.24, 0.18); } catch (_) {}
            if (window.AzVoiceJarvis) window.AzVoiceJarvis.speak(`${op.name} entrou no perímetro.`, "domo_in");
          }
          showToast(`CHEGOU EM ${z.kind}: ${op.name} → ${z.name}${distInfo}`, 4200, true);
        } else if (!inside && wasInside) {
          let outsideConfirm = true;
          if (!z.geomRef) {
            const dOut = calcDistAndBearing(op.lat, op.lng, z.lat, z.lng).dist;
            outsideConfirm = dOut > (z.radius + 8);
          }
          if (outsideConfirm) {
            tac.geofenceInsideMap[k] = false;
            if (!tac.stealthSilent) {
              vibratePattern([180, 80, 180, 80, 260]);
              try { playTone(1040, 520, 0.26, 0.18); } catch (_) {}
              if (window.AzVoiceJarvis) window.AzVoiceJarvis.speak(`${op.name} saiu do perímetro.`, "domo_out");
            }
            showToast(`SAIU DE ${z.kind}: ${op.name} deixou ${z.name}`, 4200, true);
          }
        }
      });
    });
  }

  function exportGrgTacticalPng() {
    if (!tac.grgConfig) { showToast("Gere uma grade GRG antes de exportar."); return; }
    const n = tac.grgConfig.dim;
    const size = 760, pad = 60, cell = (size - pad * 2) / n;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size + 64;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#0D0D0D";
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#C5A869";
    ctx.font = "bold 18px monospace";
    ctx.fillText(`AZIMUTE GRG ${n}x${n} (${tac.grgConfig.cellMeters}m/quad)`, 24, 34);
    ctx.fillStyle = "#9E9A8F";
    ctx.font = "12px monospace";
    ctx.fillText(`CENTRO: ${tac.grgConfig.centerLat.toFixed(5)}, ${tac.grgConfig.centerLng.toFixed(5)} | N ↑`, 24, 54);
    ctx.strokeStyle = "#C5A869";
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(pad, pad + 40 + i * cell); ctx.lineTo(size - pad, pad + 40 + i * cell); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad + i * cell, pad + 40); ctx.lineTo(pad + i * cell, size - pad + 40); ctx.stroke();
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        ctx.fillText(String.fromCharCode(65 + r) + (c + 1), pad + (c + 0.5) * cell, pad + 40 + (r + 0.5) * cell);
      }
    }
    const a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = `AZIMUTE_GRG_${n}x${n}.png`;
    a.click();
    showToast("Grade GRG exportada em imagem PNG.");
  }
  window.azimuteSetBloodhoundTarget = function (label, lat, lng, type, id) {
    if (typeof lat !== "number" || typeof lng !== "number" || isNaN(lat) || isNaN(lng)) return;
    if (typeof window.showView === "function") window.showView("gps");
    scanAndCaptureExistingMaps();
    setBloodhoundTarget({
      type: type || "point",
      id: id || ("bh_" + Date.now()),
      label: (label || "ALVO").toString().toUpperCase(),
      lat: lat,
      lng: lng
    });
    showToast("CÃO DE BUSCA travado: " + (label || "ALVO"));
  };

  function appendPointToPegadasBuffer(arr, lat, lng, ts) {
    if (!Array.isArray(arr) || typeof lat !== "number" || typeof lng !== "number") return false;
    const tStamp = ts || Date.now();
    if (arr.length > 0) {
      const last = arr[arr.length - 1];
      const d = calcDistAndBearing(last[0], last[1], lat, lng).dist;
      if (d < 15) return false;
    }
    arr.push([Number(lat.toFixed(6)), Number(lng.toFixed(6)), tStamp]);
    // Mantém buffer circular dos últimos 2.000 metros (2 km)
    while (arr.length > 2) {
      let totalM = 0;
      for (let i = 1; i < arr.length; i++) {
        totalM += calcDistAndBearing(arr[i - 1][0], arr[i - 1][1], arr[i][0], arr[i][1]).dist;
      }
      if (totalM <= 2000) break;
      arr.shift();
    }
    return true;
  }

  function clearPegadasTimeMarkers() {
    if (Array.isArray(tac.pegadasTimeMarkers)) {
      tac.pegadasTimeMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.pegadasTimeMarkers = [];
  }

  function formatPegadaAgeLabel(ts, isLast) {
    if (isLast) return "último ponto";
    const diffMin = Math.max(0, Math.round((Date.now() - (ts || Date.now())) / 60000));
    if (diffMin < 1) return "agora";
    return `há ${diffMin} min`;
  }

  function renderPegadasOnMaps() {
    clearPegadasTimeMarkers();
    const features = [];
    const markerSamples = [];

    Object.keys(tac.visiblePegadasUids || {}).forEach(function (uid) {
      if (!tac.visiblePegadasUids[uid]) return;
      let pts = [];
      let colorId = tac.myColorId;
      let labelOwner = tac.myQra || "VOCÊ";

      if (uid === tac.myId) {
        pts = tac.myPassivePegadas || [];
      } else {
        const mate = tac.teammates[uid];
        const mirror = tac.matePassivePegadas[uid];
        pts = (mirror && Array.isArray(mirror.points)) ? mirror.points : [];
        colorId = (mate && mate.colorId) || (mirror && mirror.colorId) || "ciano";
        labelOwner = (mate && mate.qra) || (mirror && mirror.qra) || "ALIADO";
      }

      if (pts.length >= 2) {
        const col = resolveSmartDisplayColor(getColorHex(colorId), "line");
        features.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: pts.map(function (p) { return [p[1], p[0]]; })
          },
          properties: { color: col, uid: uid }
        });

        const idxs = [0];
        if (pts.length >= 5) idxs.push(Math.floor(pts.length / 2));
        idxs.push(pts.length - 1);
        idxs.forEach(function (pi, idxPos) {
          const p = pts[pi];
          const isLast = pi === pts.length - 1;
          markerSamples.push({
            lat: p[0],
            lng: p[1],
            col: col,
            text: (idxPos === 0 ? `${labelOwner} • ` : "") + formatPegadaAgeLabel(p[2], isLast)
          });
        });
      }
    });

    const gj = { type: "FeatureCollection", features: features };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      if (m.getSource("az-pegadas-src")) m.getSource("az-pegadas-src").setData(gj);
      else if (features.length > 0) {
        m.addSource("az-pegadas-src", { type: "geojson", data: gj });
        m.addLayer({
          id: "az-pegadas-line",
          type: "line",
          source: "az-pegadas-src",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#C5A869"],
            "line-width": 3.4,
            "line-dasharray": [2, 1.5],
            "line-opacity": 0.92
          }
        });
      }
      if (window.maplibregl) {
        markerSamples.forEach(function (ms) {
          const el = document.createElement("div");
          el.className = "az-pegada-time-pin";
          el.style.setProperty("--peg-col", ms.col);
          el.textContent = ms.text;
          const mk = new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([ms.lng, ms.lat]).addTo(m);
          tac.pegadasTimeMarkers.push(mk);
        });
      }
    });
  }

  function togglePegadasForUid(uid, qra, colorId) {
    if (!uid) return;
    const next = !tac.visiblePegadasUids[uid];
    if (next) tac.visiblePegadasUids[uid] = true;
    else delete tac.visiblePegadasUids[uid];

    if (next && uid !== tac.myId && tac.roomCode) {
      if (!tac.matePassivePegadas[uid]) {
        tac.matePassivePegadas[uid] = { qra: qra || "ALIADO", colorId: colorId || "ciano", points: [] };
      }
      broadcastPacket({ kind: "PEDIR_RASTRO", targetUid: uid });
    }
    renderPegadasOnMaps();
    if (typeof renderK9PopoverList === "function") renderK9PopoverList();

    const ptsLen = uid === tac.myId
      ? (tac.myPassivePegadas || []).length
      : ((tac.matePassivePegadas[uid] && tac.matePassivePegadas[uid].points.length) || 0);
    if (next) {
      showToast(ptsLen >= 2
        ? `Pegadas (2 km) de ${qra || "OPERADOR"} visíveis (${ptsLen} pts).`
        : `Solicitando Pegadas (2 km) de ${qra || "OPERADOR"}...`);
    } else {
      showToast(`Pegadas de ${qra || "OPERADOR"} ocultadas.`);
    }
  }

  function clearAllVisiblePegadas() {
    tac.visiblePegadasUids = {};
    renderPegadasOnMaps();
    if (typeof renderK9PopoverList === "function") renderK9PopoverList();
    showToast("Pegadas ocultadas do mapa.");
  }

  function renderBloodhoundLinesOnMaps(features, labelFeatures) {
    const gj = { type: "FeatureCollection", features: features || [] };
    const lblGj = { type: "FeatureCollection", features: labelFeatures || [] };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) {
        if (m && typeof m.once === "function" && features && features.length > 0 && !m._azBhStyleWait) {
          m._azBhStyleWait = true;
          const retryBh = function () {
            m._azBhStyleWait = false;
            if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) updateBloodhoundVector(true);
          };
          m.once("style.load", retryBh);
          m.once("idle", retryBh);
        }
        return;
      }
      if (m.getSource("az-bloodhound-src")) {
        m.getSource("az-bloodhound-src").setData(gj);
      } else if (features && features.length > 0) {
        m.addSource("az-bloodhound-src", { type: "geojson", data: gj });
        m.addLayer({
          id: "az-bloodhound-outline",
          type: "line",
          source: "az-bloodhound-src",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#010101",
            "line-width": 9.5,
            "line-opacity": 0.96
          }
        });
        m.addLayer({
          id: "az-bloodhound-line",
          type: "line",
          source: "az-bloodhound-src",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#C5A869",
            "line-width": 5,
            "line-opacity": 1
          }
        });
      }
      if (m.getSource("az-bloodhound-labels-src")) {
        m.getSource("az-bloodhound-labels-src").setData(lblGj);
      } else if (labelFeatures && labelFeatures.length > 0) {
        m.addSource("az-bloodhound-labels-src", { type: "geojson", data: lblGj });
        m.addLayer({
          id: "az-bloodhound-labels",
          type: "symbol",
          source: "az-bloodhound-labels-src",
          layout: {
            "text-field": ["get", "labelText"],
            "text-size": 11.5,
            "text-anchor": "center",
            "text-allow-overlap": true,
            "text-ignore-placement": true
          },
          paint: {
            "text-color": "#C5A869",
            "text-halo-color": "#010101",
            "text-halo-width": 2.6
          }
        });
      }
    });
  }

  function renderK9PopoverList() {
    const listEl = document.getElementById("azK9PopoverList");
    if (!listEl) return;
    const list = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
    if (!list.length) {
      listEl.innerHTML = '<div class="az-k9-empty">Nenhum alvo K9 ativo. Toque em "+ PONTO" ou em um aliado/pino.</div>';
      return;
    }
    const map = getActiveMap();
    const oLat = tac.myPos ? tac.myPos.lat : (map ? map.getCenter().lat : list[0].lat);
    const oLng = tac.myPos ? tac.myPos.lng : (map ? map.getCenter().lng : list[0].lng);

    listEl.innerHTML = list.map(function (t) {
      const db = calcDistAndBearing(oLat, oLng, t.lat, t.lng);
      const azStr = String(Math.round(db.bearing)).padStart(3, "0") + "°";
      const distStr = formatDistance(db.dist);
      const modeTag = t._groundModeKey === "vetor" ? "VETOR" : (t._groundModeKey === "foot" ? "A PE" : t._groundModeKey === "driving" ? "CARRO" : "");
      const activeMode = (typeof window.azimuteGetTravelMode === "function" ? window.azimuteGetTravelMode() : "pe") || "pe";
      const spdMps = (t._groundModeKey === "foot" || (t._groundModeKey === "vetor" && activeMode === "pe"))
        ? 1.39
        : (activeMode === "moto" ? 11.5 : (Number(tac.mySpeedMps) > 2 ? Number(tac.mySpeedMps) : 9.4));
      const etaDistM = (Number.isFinite(t._groundDistM) && t._groundDistM > 0) ? t._groundDistM : db.dist;
      const etaMin = Math.max(1, Math.round((etaDistM / spdMps) / 60));
      const hasGround = !tac.k9VectorMode && Number.isFinite(t._groundDistM) && t._groundDistM > 0 && !t._groundFallback;
      const etaTxt = formatEtaMinText(etaMin);
      const statsText = hasGround
        ? `${formatDistance(t._groundDistM)} (${modeTag || "TERRA"}) • AZ ${azStr} • ETA ~${etaTxt}`
        : `${distStr} • AZ ${azStr} • ETA ~${etaTxt}`;
      const col = t.color || "#C5A869";
      const safeName = String(t.label || "ALVO").replace(/</g, "&lt;");
      return `<div class="az-k9-item">
        <div class="az-k9-item-main">
          <span class="az-k9-swatch" style="background:${col};border:1px solid #010101;"></span>
          <div class="az-k9-meta">
            <span class="az-k9-name">${safeName}</span>
            <span class="az-k9-stats">${statsText}</span>
          </div>
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0;">
          ${t.type === "mate" ? `<button type="button" class="az-k9-mini-btn" data-k9-peg="${t.id}" style="${tac.visiblePegadasUids && tac.visiblePegadasUids[t.id] ? "border-color:#38BDF8;color:#38BDF8;" : ""}" title="Ver Pegadas (2 km)">2KM</button>` : ""}
          <button type="button" class="az-k9-mini-btn" data-k9-route="${t.id}" title="Converter em Rota Terrestre (A PE / CARRO)">ROTA</button>
          <button type="button" class="az-k9-mini-btn" data-k9-focus="${t.id}" title="Ver no mapa">VER</button>
          <button type="button" class="az-k9-mini-btn is-danger" data-k9-del="${t.id}" title="Remover rastreamento">✕</button>
        </div>
      </div>`;
    }).join("");

    listEl.querySelectorAll("[data-k9-focus]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const tid = b.getAttribute("data-k9-focus");
        const t = (tac.bloodhoundList || []).find(function (x) { return x.id === tid; });
        const m = getActiveMap();
        if (!t || !m) return;
        if (tac.myPos && typeof maplibregl !== "undefined") {
          const bounds = new maplibregl.LngLatBounds();
          bounds.extend([tac.myPos.lng, tac.myPos.lat]);
          bounds.extend([t.lng, t.lat]);
          m.fitBounds(bounds, { padding: 70, maxZoom: 17, duration: 500 });
        } else {
          m.flyTo({ center: [t.lng, t.lat], zoom: 16, essential: true });
        }
      });
    });

    listEl.querySelectorAll("[data-k9-peg]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const tid = b.getAttribute("data-k9-peg");
        const m = tac.teammates[tid];
        const t = (tac.bloodhoundList || []).find(function (x) { return x.id === tid; });
        togglePegadasForUid(tid, (m && m.qra) || (t && t.label), m && m.colorId);
      });
    });

    listEl.querySelectorAll("[data-k9-route]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const tid = b.getAttribute("data-k9-route");
        const t = (tac.bloodhoundList || []).find(function (x) { return x.id === tid; });
        if (!t) return;
        const pop = document.getElementById("azK9Popover");
        if (pop) pop.classList.remove("is-open");
        const btn = document.getElementById("azK9HudBtn");
        if (btn) btn.classList.remove("is-open");
        generateRouteToTarget(t.lat, t.lng, t.label);
      });
    });

    listEl.querySelectorAll("[data-k9-del]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        removeBloodhoundTargetById(b.getAttribute("data-k9-del"));
      });
    });
  }

  window.azimuteRefreshK9Routes = function () {
    if (Array.isArray(tac.bloodhoundList)) {
      tac.bloodhoundList.forEach(function (t) {
        t._groundRouteLastAt = 0;
        t._groundCoords = null;
        t._groundDistM = null;
        t._groundFallback = false;
      });
      updateBloodhoundVector();
      renderK9PopoverList();
    }
  };

  async function resolveBloodhoundGroundRoute(t, oLat, oLng) {
    if (!t || !Number.isFinite(t.lat) || !Number.isFinite(t.lng)) return;
    let travelMode = "pe";
    t._groundNeedMode = false;

    const { dist } = calcDistAndBearing(oLat, oLng, t.lat, t.lng);
    if (tac.k9VectorMode || dist < 4) {
      t._groundCoords = [[oLng, oLat], [t.lng, t.lat]];
      t._groundDistM = dist;
      t._groundFallback = false;
      t._groundModeKey = tac.k9VectorMode ? "vetor" : "foot";
      return;
    }

    const now = Date.now();
    const movedM = t._groundRouteLastPos
      ? calcDistAndBearing(t._groundRouteLastPos[0], t._groundRouteLastPos[1], oLat, oLng).dist
      : Infinity;
    const targetMoved = t._groundTargetLastPos
      ? (calcDistAndBearing(t._groundTargetLastPos[0], t._groundTargetLastPos[1], t.lat, t.lng).dist > 5)
      : true;
    const preferFoot = true;
    const modeKey = "foot";

    if (t._groundRoutePending) return;
    if (!targetMoved && movedM < 5 && t._groundModeKey === modeKey && (now - (t._groundRouteLastAt || 0)) < 3500) {
      return;
    }

    t._groundRoutePending = true;
    t._groundRouteLastAt = now;
    t._groundRouteLastPos = [oLat, oLng];
    t._groundTargetLastPos = [t.lat, t.lng];
    t._groundModeKey = modeKey;

    const urls = preferFoot
      ? [
          `https://router.project-osrm.org/route/v1/foot/${oLng},${oLat};${t.lng},${t.lat}?overview=full&geometries=geojson&steps=true`,
          `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${oLng},${oLat};${t.lng},${t.lat}?overview=full&geometries=geojson&steps=true`
        ]
      : [
          `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${t.lng},${t.lat}?overview=full&geometries=geojson`,
          `https://routing.openstreetmap.de/routed-car/route/v1/driving/${oLng},${oLat};${t.lng},${t.lat}?overview=full&geometries=geojson`
        ];

    let resolved = false;
    for (const url of urls) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        if (data && Array.isArray(data.routes) && data.routes.length && data.routes[0].geometry && Array.isArray(data.routes[0].geometry.coordinates)) {
          t._groundCoords = data.routes[0].geometry.coordinates;
          t._groundDistM = Number(data.routes[0].distance) || dist;
          t._groundFallback = false;
          t._lastGoodGround = t._groundCoords;
          t._lastGoodGroundDist = t._groundDistM;
          t._lastGoodGroundTarget = [t.lat, t.lng];
          resolved = true;
          break;
        }
      } catch (_) {}
    }

    if (!resolved && Array.isArray(t._lastGoodGround) && t._lastGoodGround.length >= 2 && t._lastGoodGroundTarget
      && calcDistAndBearing(t._lastGoodGroundTarget[0], t._lastGoodGroundTarget[1], t.lat, t.lng).dist < 120) {
      // Fallback local: sem rede/OSRM, mantem a ultima rota terrestre valida (reancorada na posicao atual) em vez da linha aerea
      t._groundCoords = [[oLng, oLat]].concat(t._lastGoodGround.slice(1));
      t._groundDistM = Number.isFinite(t._lastGoodGroundDist) ? t._lastGoodGroundDist : dist;
      t._groundFallback = false;
      resolved = true;
    }
    if (!resolved) {
      t._groundCoords = null;
      t._groundDistM = null;
      t._groundFallback = true;
      const stEl = document.getElementById("azGeoStatus");
      if (stEl) stEl.textContent = "ROTA TERRESTRE INDISPONIVEL - VERIFICAR REDE";
    }
    t._groundRoutePending = false;
    updateBloodhoundVector(true);
    renderK9PopoverList();
  }

  let _lastBhEmptyCleared = false;
  function updateBloodhoundVector() {
    const banner = document.getElementById("azBloodhoundBanner");
    if (banner) banner.classList.remove("is-open");

    if (!Array.isArray(tac.bloodhoundList)) tac.bloodhoundList = [];
    if (tac.bloodhoundTarget && !tac.bloodhoundList.some(function (t) { return t.id === tac.bloodhoundTarget.id; })) {
      tac.bloodhoundList.push(Object.assign({}, tac.bloodhoundTarget));
    }

    const k9Btn = document.getElementById("azK9HudBtn");
    const k9Badge = document.getElementById("azK9CountBadge");

    if (tac.bloodhoundList.length === 0) {
      if (_lastBhEmptyCleared) return;
      _lastBhEmptyCleared = true;
      tac.bloodhoundTarget = null;
      clearBloodhoundMarker();
      renderBloodhoundLinesOnMaps([], []);
      publishK9Share(true);
      if (k9Btn) { k9Btn.classList.remove("has-targets"); k9Btn.classList.remove("is-open"); }
      if (k9Badge) { k9Badge.style.display = "none"; k9Badge.textContent = "0"; }
      const popEmpty = document.getElementById("azK9Popover");
      if (popEmpty) popEmpty.classList.remove("is-open");
      renderK9PopoverList();
      return;
    }
    _lastBhEmptyCleared = false;

    let needsMarkerRefresh = false;
    const map = getActiveMap();
    const first = tac.bloodhoundList[0];
    const oLat = tac.myPos ? tac.myPos.lat : (map ? map.getCenter().lat : first.lat);
    const oLng = tac.myPos ? tac.myPos.lng : (map ? map.getCenter().lng : first.lng);
    const features = [];
    const labelFeatures = [];
    const activeMode = (typeof window.azimuteGetTravelMode === "function" ? window.azimuteGetTravelMode() : "pe") || "pe";

    tac.bloodhoundList.forEach(function (t) {
      if (t.type === "mate" && tac.teammates[t.id]) {
        const mate = tac.teammates[t.id];
        t.lat = mate.lat;
        t.lng = mate.lng;
        if (mate.qra) t.label = mate.qra;
        t.color = getColorHex(mate.colorId);
      } else if (t.type === "pin") {
        const pinRef = tac.pins.find(function (p) { return p.id === t.id; });
        if (pinRef) {
          if (pinRef.lat !== t.lat || pinRef.lng !== t.lng) needsMarkerRefresh = true;
          t.lat = pinRef.lat;
          t.lng = pinRef.lng;
          if (pinRef.label) t.label = pinRef.label;
        }
      }
      if (!t.color) t.color = "#C5A869";

      if (!arguments[0] && !tac.k9VectorMode) {
        resolveBloodhoundGroundRoute(t, oLat, oLng);
      }

      const db = calcDistAndBearing(oLat, oLng, t.lat, t.lng);
      const azStr = String(Math.round(db.bearing)).padStart(3, "0") + "°";
      const useGround = !tac.k9VectorMode && Array.isArray(t._groundCoords) && t._groundCoords.length >= 2 && !t._groundFallback && !t._groundNeedMode;
      const lineCoords = useGround ? t._groundCoords : [[oLng, oLat], [t.lng, t.lat]];
      const activeDistM = (useGround && Number.isFinite(t._groundDistM) && t._groundDistM > 0) ? t._groundDistM : db.dist;
      const spdMps = (t._groundModeKey === "foot" || (!useGround && activeMode === "pe"))
        ? 1.39
        : (activeMode === "moto" ? 11.5 : (Number(tac.mySpeedMps) > 2 ? Number(tac.mySpeedMps) : 9.4));
      const etaMin = Math.max(1, Math.round((activeDistM / spdMps) / 60));

      const creatorCol = (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869";
      features.push({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: lineCoords
        },
        properties: {
          id: t.id,
          color: creatorCol,
          isGroundRoute: useGround
        }
      });

      const midIdx = Math.floor(lineCoords.length / 2);
      const midPt = useGround && lineCoords.length > 2
        ? lineCoords[midIdx]
        : [(oLng + t.lng) / 2, (oLat + t.lat) / 2];

      labelFeatures.push({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: midPt
        },
        properties: {
          id: t.id,
          labelText: `${formatDistance(activeDistM)} • AZ ${azStr} • ~${etaMin}m`
        }
      });
    });

    tac.bloodhoundTarget = tac.bloodhoundList[tac.bloodhoundList.length - 1];
    if (needsMarkerRefresh || !tac.bloodhoundMarker) renderBloodhoundTargetMarker();
    renderBloodhoundLinesOnMaps(features, labelFeatures);
    publishK9Share(false);

    if (typeof renderK9DiscreetPill === "function" && tac.bloodhoundList.length > 0) {
      const f0 = tac.bloodhoundList[0];
      const d0 = calcDistAndBearing(oLat, oLng, f0.lat, f0.lng).dist;
      const dist0 = (!tac.k9VectorMode && Number.isFinite(f0._groundDistM) && f0._groundDistM > 0) ? f0._groundDistM : d0;
      const myCol = (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869";
      const myName = (typeof getMyCallsign === "function" ? getMyCallsign() : (tac.myQra || tac.myName || "EQUIPE"));
      renderK9DiscreetPill(myName, f0.label || "ALVO", formatDistance(dist0), myCol, true);
    }

    if (k9Btn) k9Btn.classList.add("has-targets");
    if (k9Badge) {
      k9Badge.textContent = String(tac.bloodhoundList.length);
      k9Badge.style.display = "inline-block";
    }
    const pop = document.getElementById("azK9Popover");
    if (pop && pop.classList.contains("is-open")) {
      renderK9PopoverList();
    }
  }

  window.azimuteOnOperatorMoved = function (lat, lng, speedMps) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const prevPos = tac.myPos || {};
    const liveAcc = (window.azimuteCurrentGps && typeof window.azimuteCurrentGps.accuracy === "number")
      ? window.azimuteCurrentGps.accuracy
      : (typeof prevPos.accuracy === "number" ? prevPos.accuracy : null);
    tac.myPos = {
      lat: lat,
      lng: lng,
      accuracy: liveAcc,
      coordSource: (window.azimuteCurrentGps && window.azimuteCurrentGps.source) || prevPos.coordSource || ""
    };
    if (Number.isFinite(speedMps) && speedMps >= 0) tac.mySpeedMps = speedMps;
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      updateBloodhoundVector();
    }
  };

  async function generateRouteToTarget(tLat, tLng, name, opts) {
    const label = name || "Alfinete";
    tac.activeRouteTarget = { lat: tLat, lng: tLng, name: label };
    tac.hasActiveRoute = true;
    renderLineOnMaps("az-tac-route", "az-tac-route-line", [], "#C5A869", false);
    refreshLeftControls();
    if (typeof window.azimuteGeoShowDest === "function") {
      window.azimuteGeoShowDest(label, "Destino selecionado", tLat, tLng);
    }
    // Alfinete REAGRUPAR: tocar em GERAR ROTA ate o ponto encerra a vibracao periodica deste operador
    const rg = tac.reagrupar;
    if (rg && rg.active && !rg.ackedByMe && calcDistAndBearing(rg.lat, rg.lng, tLat, tLng).dist <= 30) {
      ackReagrupar("route_click");
    }
    // Sempre exige escolha explicita CARRO / A PE ANTES de calcular e de exibir INICIAR ROTA
    if (typeof window.azimuteRequestRoute === "function") {
      window.azimuteRequestRoute(tLat, tLng, label, { follow: opts && typeof opts.follow === "function" ? opts.follow : null });
    } else if (typeof window.azimuteGeoRouteTo === "function") {
      await window.azimuteGeoRouteTo(tLat, tLng, label, false);
    }
  }

  // Gerar rota ate um militar (destino dinamico = ultima posicao conhecida do operador)
  function generateRouteToMate(uid) {
    const mate = tac.teammates && tac.teammates[uid];
    if (!mate || !Number.isFinite(mate.lat) || !Number.isFinite(mate.lng)) {
      showToast("Posição do militar indisponível.");
      return;
    }
    return generateRouteToTarget(mate.lat, mate.lng, mate.qra || "MILITAR", {
      follow: function () {
        const m = tac.teammates && tac.teammates[uid];
        return m && Number.isFinite(m.lat) && Number.isFinite(m.lng) ? { lat: m.lat, lng: m.lng, name: m.qra || "MILITAR" } : null;
      }
    });
  }

  window._azClearTacRouteOnly = function () {
    tac.hasActiveRoute = false;
    tac.activeRouteTarget = null;
    tac.activeCrumbIndex = -1;
    if (tac.breadcrumbs.length > 0) renderBreadcrumbRoute(true);
    renderLineOnMaps("az-tac-route", "az-tac-route-line", [], "#C5A869", false);
    refreshLeftControls();
  };

  function clearRouteFromMaps() {
    window._azClearTacRouteOnly();
    if (typeof window.azimuteClearDestinationAndRoute === "function") {
      window.azimuteClearDestinationAndRoute(true);
    }
  }

  /* =====================================================================
     MENU RADIAL ATAK (MENU FAVORITOS ATÉ 9 ITENS + CLAMPING)
     ===================================================================== */
  function getWheelGeometry(count) {
    let radius = 78;
    let slotSize = 50;
    let fontSize = 9;
    if (count >= 9) { radius = 96; slotSize = 44; fontSize = 8.2; }
    else if (count === 8) { radius = 94; slotSize = 45; fontSize = 8.4; }
    else if (count === 7) { radius = 90; slotSize = 46; fontSize = 8.6; }
    else if (count === 6) { radius = 86; slotSize = 48; fontSize = 8.8; }
    const diameter = (radius * 2) + slotSize + 16;
    return { radius: radius, slotSize: slotSize, fontSize: fontSize, diameter: diameter };
  }

  function buildRadialWheelSlots(mode) {
    const wheel = document.getElementById("azRadialWheel");
    if (!wheel) return null;
    wheel.innerHTML = "";

    let items = [];
    if (mode === "new_press") {
      const favIds = (Array.isArray(tac.wheelMapFavIds) && tac.wheelMapFavIds.length >= 3)
        ? tac.wheelMapFavIds.slice(0, 9)
        : DEFAULT_MAP_WHEEL_FAVS.slice();
      favIds.forEach(function (fid) {
        const def = ALL_MAP_WHEEL_FAVORITES.find(function (a) { return a.id === fid; });
        if (def) items.push(def);
      });
      if (items.length === 0) items = ALL_MAP_WHEEL_FAVORITES.slice(0, 6);
    } else {
      items = ALL_WHEEL_ACTIONS.filter(function (a) { return tac.wheelEnabledIds.includes(a.id); });
      if (items.length === 0) items = ALL_WHEEL_ACTIONS.slice(0, 4);
    }

    const size = 280;
    const cx = 140, cy = 140, rIn = 46, rOut = 132, rMid = 90;
    wheel.style.width = size + "px";
    wheel.style.height = size + "px";
    wheel.style.marginLeft = -(size / 2) + "px";
    wheel.style.marginTop = -(size / 2) + "px";

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 280 280");
    svg.setAttribute("width", "280");
    svg.setAttribute("height", "280");
    svg.style.display = "block";

    const outerRing = document.createElementNS(ns, "circle");
    outerRing.setAttribute("cx", cx); outerRing.setAttribute("cy", cy); outerRing.setAttribute("r", rOut);
    outerRing.setAttribute("fill", "none"); outerRing.setAttribute("stroke", "#C5A869"); outerRing.setAttribute("stroke-width", "1.4");
    svg.appendChild(outerRing);

    const n = items.length;
    const stepDeg = 360 / n;
    const polar = function (r, deg) {
      const rad = (deg * Math.PI) / 180;
      return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
    };

    items.forEach(function (it, idx) {
      const a0 = -90 - stepDeg / 2 + stepDeg * idx;
      const a1 = a0 + stepDeg;
      const aMid = (a0 + a1) / 2;
      const p1 = polar(rOut, a0), p2 = polar(rOut, a1);
      const p3 = polar(rIn, a1), p4 = polar(rIn, a0);
      const largeArc = stepDeg > 180 ? 1 : 0;
      const d = `M ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2[0].toFixed(2)} ${p2[1].toFixed(2)} L ${p3[0].toFixed(2)} ${p3[1].toFixed(2)} A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4[0].toFixed(2)} ${p4[1].toFixed(2)} Z`;

      const g = document.createElementNS(ns, "g");
      g.setAttribute("class", "az-radial-slice");
      const path = document.createElementNS(ns, "path");
      path.setAttribute("class", "az-slice-bg");
      path.setAttribute("d", d);
      g.appendChild(path);

      const midPt = polar(rMid, aMid);
      const fo = document.createElementNS(ns, "foreignObject");
      fo.setAttribute("x", String(midPt[0] - 28));
      fo.setAttribute("y", String(midPt[1] - 20));
      fo.setAttribute("width", "56");
      fo.setAttribute("height", "40");
      fo.style.pointerEvents = "none";
      const wrap = document.createElement("div");
      wrap.style.cssText = "width:56px;height:40px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#F2F0EA;text-align:center;";
      wrap.innerHTML = `${it.svg}<span style="font-size:11px;font-weight:800;margin-top:2px;line-height:1.05;white-space:nowrap;max-width:54px;overflow:hidden;text-overflow:ellipsis;">${it.label}</span>`;
      const svgIco = wrap.querySelector("svg");
      if (svgIco) { svgIco.style.width = "16px"; svgIco.style.height = "16px"; svgIco.style.stroke = "#C5A869"; svgIco.style.fill = "none"; svgIco.style.strokeWidth = "2"; }
      fo.appendChild(wrap);
      g.appendChild(fo);

      g.addEventListener("click", function (e) {
        e.stopPropagation();
        wheel.classList.remove("is-open");
        executeWheelSlotAction(it.id);
      });
      svg.appendChild(g);
    });

    // Disco central abre CONFIGURAÇÕES (nunca fechar)
    const centerCfg = document.createElementNS(ns, "g");
    centerCfg.setAttribute("class", "az-radial-center-btn");
    const cCircle = document.createElementNS(ns, "circle");
    cCircle.setAttribute("cx", cx); cCircle.setAttribute("cy", cy); cCircle.setAttribute("r", "40");
    centerCfg.appendChild(cCircle);
    const gearFo = document.createElementNS(ns, "foreignObject");
    gearFo.setAttribute("x", String(cx - 32));
    gearFo.setAttribute("y", String(cy - 22));
    gearFo.setAttribute("width", "64");
    gearFo.setAttribute("height", "44");
    gearFo.style.pointerEvents = "none";
    const gearWrap = document.createElement("div");
    gearWrap.style.cssText = "width:64px;height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#C5A869;";
    gearWrap.innerHTML = `${SVG_ICONS.gear}<span style="font-size:10px;font-weight:900;margin-top:2px;letter-spacing:0.04em;color:#F2F0EA;">CONFIG</span>`;
    const gSvg = gearWrap.querySelector("svg");
    if (gSvg) { gSvg.style.width = "16px"; gSvg.style.height = "16px"; gSvg.style.stroke = "#C5A869"; }
    gearFo.appendChild(gearWrap);
    centerCfg.appendChild(gearFo);
    centerCfg.addEventListener("click", function (e) {
      e.stopPropagation();
      wheel.classList.remove("is-open");
      openWheelConfigModal();
    });
    svg.appendChild(centerCfg);

    wheel.appendChild(svg);
    return { radius: rOut, slotSize: 48, fontSize: 11, diameter: size };
  }

  function openRadialWheelAt(clientX, clientY, mode) {
    const geom = buildRadialWheelSlots(mode);
    const w = document.getElementById("azRadialWheel");
    if (!w || !geom) return;
    const margin = Math.max(geom.radius + 36, Math.ceil(geom.diameter / 2) + 8);
    const maxX = Math.max(margin, window.innerWidth - margin);
    const maxY = Math.max(margin, window.innerHeight - margin);
    const cx = Math.min(maxX, Math.max(margin, clientX));
    const cy = Math.min(maxY, Math.max(margin, clientY));
    w.style.left = `${cx}px`;
    w.style.top = `${cy}px`;
    w.classList.add("is-open");
  }

  function executeWheelSlotAction(actId) {
    if (actId === "wheel_cfg") {
      openWheelConfigModal();
      return;
    }
    if (tac.wheelMode === "new_press" && tac.pendingPinCoords) {
      const c = tac.pendingPinCoords;
      if (actId === "new_prio") upsertTacticalPin({ id: "gpe_" + Date.now(), type: "gpe", label: "[PRIO] PRIORIDADE", rawTitle: "PRIORIDADE", colorHex: getColorHex(tac.myColorId), lng: c.lng, lat: c.lat }, false);
      else if (actId === "new_pin") { openPinEditorModal(null, c, "custom"); }
      else if (actId === "new_photo") openPhotoModal(c, null);
      else if (actId === "new_circle") { renderCircleOnMaps(c.lng, c.lat, tac.circleRadius, false); document.getElementById("azCircleRadiusPad").classList.add("is-open"); }
      else if (actId === "new_bloodhound") {
        setBloodhoundTarget({ type: "point", id: "bh_" + Date.now(), label: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`, lat: c.lat, lng: c.lng });
        showToast("Cão de Busca travado no ponto.");
      } else if (actId === "trail_tool") {
        openTrailModal();
      } else if (actId === "new_flag") {
        tac.flagCounter = (tac.flagCounter || 0) + 1;
        const nowFlagTs = Date.now();
        const newFlag = { id: "flag_" + nowFlagTs, label: "BANDEIRA " + tac.flagCounter, lat: c.lat, lng: c.lng, radiusM: 45, color: getColorHex(tac.myColorId), updatedAt: nowFlagTs };
        tac.flags.push(newFlag);
        pushUndoAction({ type: "flag", flag: newFlag });
        renderFlagsOnMaps(false);
        refreshLeftControls();
        showToast(`${newFlag.label} fixada.`);
      } else if (actId === "draw_free") {
        setCanetaMode(!tac.drawActive);
        showToast(tac.drawActive ? "Caneta livre ATIVA" : "Caneta desativada.");
      } else if (actId === "toggle_ruler") {
        disarmAllTacticalTools("toggle_ruler");
        tac.rulerActive = true;
        tac.rulerCoords = [[c.lng, c.lat]];
        pushUndoAction({ type: "ruler_pt", coord: [c.lng, c.lat] });
        refreshLeftControls();
        showToast("Régua: Ponto 1 fixado. Toque no destino.");
      } else if (actId === "trace_escada" || actId === "trace_beco") {
        const kind = actId.slice(6);
        const meta = TERRAIN_TRACE_META[kind] || TERRAIN_TRACE_META.beco;
        disarmAllTacticalTools(actId);
        tac.toolMode = actId;
        tac.traceCounter = (tac.traceCounter || 0) + 1;
        const trc = { id: "trc_" + Date.now() + "_" + tac.traceCounter, kind: kind, label: meta.prefix + " " + tac.traceCounter, coords: [[c.lng, c.lat]], distanceM: 0, color: getColorHex(tac.myColorId), tags: [], notes: "" };
        tac.terrainTraces.push(trc);
        tac.activeTraceId = trc.id;
        pushUndoAction({ type: "trace", trace: cloneTacData(trc) });
        renderTerrainTracesOnMaps(false);
        refreshLeftControls();
        showToast(`${trc.label} iniciado. Toque nos próximos pontos.`);
      } else if (actId === "planta_tool") {
        disarmAllTacticalTools();
        renderFloorplansListModal();
        document.getElementById("azPlantaModal").classList.add("is-open");
        refreshLeftControls();
      } else if (actId === "wasp_tool") {
        disarmAllTacticalTools("wasp_tool");
        (tac.floorplans || []).forEach(function (fp) { fp.locked = true; });
        tac.editingFloorplanId = null;
        renderFloorplansOnMaps(true, true);
        tac.toolMode = "wasp_pick";
        tac.waspCounter = (tac.waspCounter || 0) + 1;
        const wCode = "W" + tac.waspCounter;
        const cw = { id: "wasp_" + Date.now() + "_" + tac.waspCounter, code: wCode, lat: c.lat, lng: c.lng, state: "pending", note: "", qra: tac.myQra || "OP", updatedAtStr: formatWaspStampNow(), floorplanId: tac.activeFloorplanId || "" };
        upsertWaspMarker(cw, false);
        pushUndoAction({ type: "wasp_add", wasp: cloneTacData(cw) });
        refreshLeftControls();
        showToast(`${wCode} marcado • Modo WASP ativo.`);
      } else if (actId === "radio_conv_tool") {
        if (window.AzTac && typeof window.AzTac.openTeamCommsModal === "function") window.AzTac.openTeamCommsModal();
      } else if (actId === "copy_qth") {
        const txt = `${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(function () {});
        }
        showToast("QTH copiado: " + txt);
      } else if (actId === "new_reagrupar") {
        launchReagrupar(c.lat, c.lng);
      } else if (actId === "new_ponto_futuro") {
        launchPontoFuturo(c.lat, c.lng);
      } else if (actId === "route_here") {
        generateRouteToTarget(c.lat, c.lng, "ALVO NO MAPA");
      } else if (actId === "clear_route") {
        clearAllRoutesAction();
      } else if (actId === "orbit_point") {
        window.AzTac.startMapOrbitAround(c.lng, c.lat);
      } else if (actId === "drone_mode") {
        if (window.AzTac && typeof window.AzTac.openDroneMode === "function") window.AzTac.openDroneMode("__FREE__", c);
      }
      return;
    }
    if (tac.wheelMode === "existing_pin" && tac.activePin) {
      const p = tac.activePin;
      if (actId === "fine_tune") openRemoteFineTune(p);
      else if (actId === "trash") deletePinById(p.id);
      else if (actId === "route") generateRouteToTarget(p.lat, p.lng, p.label);
      else if (actId === "bloodhound") {
        setBloodhoundTarget({ type: "pin", id: p.id, label: p.label, lat: p.lat, lng: p.lng });
        showToast(`CÃO DE BUSCA: ${p.label}`);
      } else if (actId === "edit") {
        openPinEditorModal(p, { lng: p.lng, lat: p.lat }, p.type || "custom");
      } else if (actId === "photo") {
        openPhotoModal({ lat: p.lat, lng: p.lng }, null);
      }
    }
  }

  let draftMapFavOrder = [];
  function renderWheelMapFavEditor() {
    const listEl = document.getElementById("azWheelMapFavList");
    const cntEl = document.getElementById("azWheelMapCountBadge");
    if (!listEl) return;
    const selectedSet = new Set(draftMapFavOrder);
    if (cntEl) {
      cntEl.textContent = `${draftMapFavOrder.length} / 9`;
      cntEl.style.color = draftMapFavOrder.length >= 3 && draftMapFavOrder.length <= 9 ? "#4ADE80" : "#EF4444";
    }
    const orderedDefs = [];
    draftMapFavOrder.forEach(function (id) {
      const d = ALL_MAP_WHEEL_FAVORITES.find(function (a) { return a.id === id; });
      if (d) orderedDefs.push(d);
    });
    ALL_MAP_WHEEL_FAVORITES.forEach(function (d) {
      if (!selectedSet.has(d.id)) orderedDefs.push(d);
    });
    listEl.innerHTML = orderedDefs.map(function (a) {
      const on = selectedSet.has(a.id);
      const posIdx = draftMapFavOrder.indexOf(a.id);
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;background:#0D0D0D;padding:5px 7px;border-radius:6px;border:1px solid ${on ? "#C5A869" : "#28271F"};">
        <label style="display:flex;align-items:center;gap:7px;flex:1;cursor:pointer;">
          <input type="checkbox" data-map-fav="${a.id}" ${on ? "checked" : ""}>
          <span style="display:inline-flex;width:14px;height:14px;color:${on ? "#C5A869" : "#9E9A8F"};">${a.svg}</span>
          <span>${a.label}</span>
        </label>
        ${on ? `<div style="display:flex;gap:3px;">
          <button type="button" class="az-org-mini-btn" data-fav-move="-1" data-fav-id="${a.id}" ${posIdx === 0 ? "disabled" : ""}>↑</button>
          <button type="button" class="az-org-mini-btn" data-fav-move="1" data-fav-id="${a.id}" ${posIdx === draftMapFavOrder.length - 1 ? "disabled" : ""}>↓</button>
        </div>` : ""}
      </div>`;
    }).join("");

    listEl.querySelectorAll("[data-map-fav]").forEach(function (chk) {
      chk.addEventListener("change", function () {
        const fid = chk.getAttribute("data-map-fav");
        if (chk.checked) {
          if (draftMapFavOrder.length >= 9) {
            chk.checked = false;
            showToast("Máximo de 9 favoritos no Menu.");
            return;
          }
          if (!draftMapFavOrder.includes(fid)) draftMapFavOrder.push(fid);
        } else {
          if (draftMapFavOrder.length <= 3) {
            chk.checked = true;
            showToast("Mínimo de 3 favoritos no Menu.");
            return;
          }
          draftMapFavOrder = draftMapFavOrder.filter(function (x) { return x !== fid; });
        }
        renderWheelMapFavEditor();
      });
    });

    listEl.querySelectorAll("[data-fav-move]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fid = btn.getAttribute("data-fav-id");
        const delta = parseInt(btn.getAttribute("data-fav-move"), 10);
        const i = draftMapFavOrder.indexOf(fid);
        const ni = i + delta;
        if (i !== -1 && ni >= 0 && ni < draftMapFavOrder.length) {
          const tmp = draftMapFavOrder[i];
          draftMapFavOrder[i] = draftMapFavOrder[ni];
          draftMapFavOrder[ni] = tmp;
          renderWheelMapFavEditor();
        }
      });
    });
  }

  function openWheelConfigModal() {
    draftMapFavOrder = (Array.isArray(tac.wheelMapFavIds) ? tac.wheelMapFavIds : DEFAULT_MAP_WHEEL_FAVS).slice(0, 9);
    renderWheelMapFavEditor();
    const box = document.getElementById("azWheelCfgCheckboxes");
    if (!box) return;
    box.innerHTML = ALL_WHEEL_ACTIONS.map(function (a) {
      const checked = tac.wheelEnabledIds.includes(a.id) ? "checked" : "";
      return `<label style="display:flex;align-items:center;gap:8px;background:#0D0D0D;padding:5px 8px;border-radius:6px;border:1px solid #28271F;">
        <input type="checkbox" value="${a.id}" ${checked}> <span style="display:inline-flex;width:15px;height:15px;">${a.svg}</span> <span>${a.label}</span>
      </label>`;
    }).join("");
    document.getElementById("azWheelConfigModal").classList.add("is-open");
  }

  /* =====================================================================
     TEXTOS NO MAPA (LÁPIS: TEXTO COM TAMANHO E COR)
     ===================================================================== */
  function clearMapTextMarkers() {
    if (Array.isArray(tac.textMarkers)) {
      tac.textMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    }
    tac.textMarkers = [];
  }

  function saveMapTextsToStorage() {
    saveLocalTacJson("az_tac_texts_v1", tac.mapTexts || []);
  }

  function restoreMapTextsFromStorage() {
    if (tac._textsRestoredOnce) return;
    tac._textsRestoredOnce = true;
    if (Array.isArray(tac.mapTexts) && tac.mapTexts.length > 0) return;
    const saved = readLocalTacJson("az_tac_texts_v1", []);
    if (Array.isArray(saved) && saved.length > 0) {
      tac.mapTexts = saved.filter(function (t) { return t && t.id && typeof t.lat === "number" && typeof t.lng === "number"; });
      if (tac.mapTexts.length > 0) renderMapTextsOnMaps(true);
    }
  }

  function renderMapTextsOnMaps(fromSync) {
    if (!fromSync) saveMapTextsToStorage();
    clearMapTextMarkers();
    if (!window.maplibregl) return;
    const isDarkBg = isCurrentViewerDarkBg();
    const defaultBgChip = isDarkBg ? "rgba(13, 13, 13, 0.72)" : "rgba(255, 255, 255, 0.84)";

    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      (tac.mapTexts || []).forEach(function (t) {
        const dispCol = resolveSmartDisplayColor(t.color || getColorHex(tac.myColorId), "text");
        const hasCustomBg = Boolean(t.bgColor && t.bgColor !== "transparent");
        const bgCss = hasCustomBg ? t.bgColor : defaultBgChip;
        const textShadowCss = hasCustomBg
          ? (getRelativeLuminance(t.bgColor) > 0.45 ? "0 1px 1px rgba(255,255,255,0.65)" : "0 1px 2px rgba(0,0,0,0.85)")
          : (isDarkBg ? "0 1px 3px #000000, 0 0 4px #000000" : "0 1px 2px #FFFFFF, 0 0 3px #FFFFFF");
        const angle = typeof t.angleDeg === "number" ? t.angleDeg : 0;

        const el = document.createElement("div");
        el.className = "az-map-text-pin";
        const inner = document.createElement("div");
        inner.className = "az-map-text-inner";
        inner.style.color = dispCol;
        inner.style.fontSize = (t.sizePx || 14) + "px";
        inner.style.background = bgCss;
        inner.style.border = "1px solid " + dispCol;
        inner.style.textShadow = textShadowCss;
        inner.style.transform = `rotate(${angle}deg)`;
        inner.textContent = t.text || "TEXTO";
        inner.title = "Toque para editar texto, girar, aumentar, fundo ou mover";
        el.appendChild(inner);

        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (tac.eraserActive) {
            const removedTxt = cloneTacData(t);
            tac.mapTexts = tac.mapTexts.filter(function (x) { return x.id !== t.id; });
            pushUndoAction({ type: "del_texts", texts: [removedTxt] });
            renderMapTextsOnMaps(false);
            refreshLeftControls();
            return;
          }
          openMapTextComposer({ lat: t.lat, lng: t.lng }, ev.clientX, ev.clientY, t);
        });

        const isFt = tac.fineTuneTarget && tac.fineTuneTarget.kind === "text" && tac.fineTuneTarget.ref === t;
        const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: Boolean(isFt) })
          .setLngLat([t.lng, t.lat])
          .addTo(map);
        mk.on("drag", function () {
          const ll = mk.getLngLat();
          if (!ll) return;
          t.lat = ll.lat;
          t.lng = ll.lng;
          tac.textMarkers.forEach(function (m2) {
            if (m2._textId === t.id && m2 !== mk) m2.setLngLat([t.lng, t.lat]);
          });
          updateRemoteCoordReadout();
        });
        mk.on("dragend", function () {
          t.updatedAt = Date.now();
          saveMapTextsToStorage();
          updateRemoteCoordReadout();
        });
        mk._textId = t.id;
        tac.textMarkers.push(mk);
      });
    });
    if (!fromSync && tac.roomCode) broadcastPacket({ kind: "texts_sync_all", texts: tac.mapTexts });
  }

  function populateTextComposerColors(selectedHex, selectedBgHex) {
    const row = document.getElementById("azTextColorRow");
    const bgRow = document.getElementById("azTextBgColorRow");
    const palette = [
      getColorHex(tac.myColorId),
      "#F8FAFC", "#0D0D0D", "#C5A869", "#EF4444", "#22C55E", "#3B82F6", "#EAB308", "#F97316", "#06B6D4"
    ].filter(function (c, i, arr) {
      return arr.findIndex(function (x) { return x.toUpperCase() === c.toUpperCase(); }) === i;
    });

    if (row) {
      const cur = (selectedHex || getColorHex(tac.myColorId)).toUpperCase();
      row.innerHTML = palette.map(function (hex) {
        const act = hex.toUpperCase() === cur ? " is-active" : "";
        return `<button type="button" class="az-text-color-swatch${act}" data-txt-col="${hex}" style="background:${hex};" title="${hex}"></button>`;
      }).join("");
      row.querySelectorAll("[data-txt-col]").forEach(function (sw) {
        sw.addEventListener("click", function (ev) {
          ev.stopPropagation();
          tac.textColorHex = sw.getAttribute("data-txt-col");
          row.querySelectorAll(".az-text-color-swatch").forEach(function (s2) {
            s2.classList.toggle("is-active", s2 === sw);
          });
        });
      });
    }

    if (bgRow) {
      const bgPalette = ["transparent", "#0D0D0D", "#FFFFFF", "#C5A869", "#EF4444", "#22C55E", "#3B82F6", "#EAB308", "#1E293B"];
      const curBg = (selectedBgHex || "transparent").toUpperCase();
      bgRow.innerHTML = bgPalette.map(function (hex) {
        const act = hex.toUpperCase() === curBg ? " is-active" : "";
        const styleBg = hex === "transparent"
          ? "background:repeating-linear-gradient(45deg,#1f1f1f,#1f1f1f 4px,#3a3a3a 4px,#3a3a3a 8px);"
          : `background:${hex};`;
        const ttl = hex === "transparent" ? "Fundo padrão/sutil" : hex;
        return `<button type="button" class="az-text-color-swatch${act}" data-txt-bg="${hex}" style="${styleBg}" title="${ttl}"></button>`;
      }).join("");
      bgRow.querySelectorAll("[data-txt-bg]").forEach(function (sw) {
        sw.addEventListener("click", function (ev) {
          ev.stopPropagation();
          tac.textBgColor = sw.getAttribute("data-txt-bg");
          bgRow.querySelectorAll(".az-text-color-swatch").forEach(function (s2) {
            s2.classList.toggle("is-active", s2 === sw);
          });
        });
      });
    }
  }

  function syncTextSizeUi(sz) {
    tac.textSizePx = Math.max(10, Math.min(44, parseInt(sz, 10) || 14));
    const lbl = document.getElementById("azTextSizeVal");
    const slider = document.getElementById("azTextSizeSlider");
    if (lbl) lbl.textContent = tac.textSizePx + "px";
    if (slider) slider.value = String(tac.textSizePx);
    document.querySelectorAll("#azTextSizeRow [data-txt-size]").forEach(function (b) {
      b.classList.toggle("is-active", parseInt(b.getAttribute("data-txt-size"), 10) === tac.textSizePx);
    });
  }

  function syncTextAngleUi(deg) {
    let a = parseInt(deg, 10) || 0;
    while (a > 180) a -= 360;
    while (a < -180) a += 360;
    tac.textAngleDeg = a;
    const lbl = document.getElementById("azTextAngleVal");
    const slider = document.getElementById("azTextAngleSlider");
    if (lbl) lbl.textContent = a + "°";
    if (slider) slider.value = String(a);
  }

  function openMapTextComposer(coords, screenX, screenY, editObj) {
    const box = document.getElementById("azMapTextComposer");
    const inp = document.getElementById("azMapTextInput");
    const delBtn = document.getElementById("azDeleteMapTextBtn");
    const moveBtn = document.getElementById("azMoveMapTextBtn");
    const titleEl = document.getElementById("azMapTextComposerTitle");
    if (!box || !inp) return;

    tac.editingTextObj = editObj || null;
    tac.pendingTextCoords = coords ? { lat: coords.lat, lng: coords.lng } : (editObj ? { lat: editObj.lat, lng: editObj.lng } : null);
    tac.textColorHex = (editObj && editObj.color) || getColorHex(tac.myColorId);
    tac.textBgColor = (editObj && editObj.bgColor) || "transparent";
    syncTextSizeUi((editObj && editObj.sizePx) || tac.textSizePx || 14);
    syncTextAngleUi((editObj && typeof editObj.angleDeg === "number") ? editObj.angleDeg : 0);

    if (titleEl) titleEl.textContent = editObj ? "EDITAR TEXTO NO MAPA" : "ESCREVER NO MAPA";
    inp.value = editObj ? (editObj.text || "") : "";
    if (delBtn) delBtn.style.display = editObj ? "inline-flex" : "none";
    if (moveBtn) moveBtn.style.display = editObj ? "inline-flex" : "none";

    populateTextComposerColors(tac.textColorHex, tac.textBgColor);

    const safeLeft = Math.min(Math.max(8, (screenX || window.innerWidth / 2) - 129), Math.max(8, window.innerWidth - 266));
    const safeTop = Math.min(Math.max(50, (screenY || window.innerHeight / 2) - 90), Math.max(50, window.innerHeight - 360));
    box.style.left = safeLeft + "px";
    box.style.top = safeTop + "px";
    box.classList.add("is-open");
    setTimeout(function () { try { inp.focus(); inp.select(); } catch (_) {} }, 40);
  }

  const PIN_SVG_LIBRARY = [
    { id: "padrao", cat: "imoveis", label: "Padrão", svg: "" },
    { id: "casa", cat: "imoveis", label: "Casa/Imóvel", svg: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>' },
    { id: "portao", cat: "imoveis", label: "Portão", svg: '<rect x="3" y="5" width="18" height="14" rx="1"/><line x1="12" y1="5" x2="12" y2="19"/><line x1="7.5" y1="5" x2="7.5" y2="19"/><line x1="16.5" y1="5" x2="16.5" y2="19"/>' },
    { id: "laje", cat: "imoveis", label: "Laje/Alto", svg: '<path d="M4 19h16"/><path d="M6 19V11h12v8"/><path d="M9 11V7l3-3 3 3v4"/>' },
    { id: "galpao", cat: "imoveis", label: "Galpão", svg: '<path d="M2 10l10-5 10 5v10H2z"/><line x1="8" y1="20" x2="8" y2="13"/><line x1="16" y1="20" x2="16" y2="13"/><line x1="8" y1="13" x2="16" y2="13"/>' },
    { id: "fuga", cat: "imoveis", label: "Rota Fuga", svg: '<path d="M5 12h12"/><polyline points="12 6 18 12 12 18"/><line x1="4" y1="5" x2="4" y2="19"/>' },
    { id: "carro", cat: "veiculos", label: "Carro", svg: '<path d="M5 13l2-5h10l2 5"/><rect x="3" y="13" width="18" height="5" rx="1.5"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>' },
    { id: "moto", cat: "veiculos", label: "Moto", svg: '<circle cx="5.5" cy="16.5" r="3"/><circle cx="18.5" cy="16.5" r="3"/><path d="M9 16.5l3-6h4l2 6"/><path d="M12 10.5l-2-3.5H8"/>' },
    { id: "utilitario", cat: "veiculos", label: "Caminhão", svg: '<rect x="2" y="7" width="13" height="9" rx="1"/><path d="M15 10h4l3 3v3h-7z"/><circle cx="6.5" cy="17.5" r="1.5"/><circle cx="18.5" cy="17.5" r="1.5"/>' },
    { id: "camera", cat: "vigilancia", label: "Câmera", svg: '<path d="M3 9h11l5-3v10l-5-3H3z"/><circle cx="8" cy="11" r="1.5"/><path d="M8 15v4"/>' },
    { id: "cao", cat: "vigilancia", label: "Cão/Alerta", svg: '<path d="M5 18v-5l-2-2 2-4 3 1 3-3 2 3h4l2 3-2 2v5"/><line x1="9" y1="18" x2="9" y2="14"/><line x1="15" y1="18" x2="15" y2="14"/>' },
    { id: "olheiro", cat: "vigilancia", label: "Olheiro", svg: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>' },
    { id: "escuro", cat: "vigilancia", label: "Ponto Escuro", svg: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M8 14a5 5 0 1 1 8 0c-.6.7-1 1.5-1 2.2H9c0-.7-.4-1.5-1-2.2z"/><line x1="3" y1="3" x2="21" y2="21"/>' },
    { id: "eletrico", cat: "vigilancia", label: "Risco Elétr.", svg: '<polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/>' },
    { id: "lixeira", cat: "urbano", label: "Caçamba", svg: '<polyline points="4 7 20 7"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>' },
    { id: "abrigo", cat: "urbano", label: "Abrigo", svg: '<path d="M3 12l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>' },
    { id: "bueiro", cat: "urbano", label: "Bueiro", svg: '<circle cx="12" cy="12" r="8"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="7" y1="15" x2="17" y2="15"/>' },
    { id: "material", cat: "urbano", label: "Material/POI", svg: '<polygon points="12 3 21 8 21 16 12 21 3 16 3 8"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="21" y1="8" x2="12" y2="12"/><line x1="3" y1="8" x2="12" y2="12"/>' },
    { id: "biqueira", cat: "urbano", label: "Biqueira", svg: '<rect x="2" y="13" width="16" height="4" rx="1"/><line x1="6" y1="13" x2="6" y2="17"/><path d="M20 13v4"/><path d="M19 10c0-1.5 1.5-1.5 1.5-3"/><path d="M22 10c0-1.5-1.2-2-1.2-3.5"/>' },
    { id: "cracolandia", cat: "urbano", label: "Cracol\u00E2ndia", svg: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><polyline points="3.3 8 12 13 20.7 8"/><line x1="12" y1="13" x2="12" y2="21"/>' }
  ];

  function getPinIconDef(iconId) {
    const norm = String(iconId || "").trim().toLowerCase();
    return PIN_SVG_LIBRARY.find(function (ic) { return ic.id === norm; }) || PIN_SVG_LIBRARY[0];
  }

  function buildPinCircleIconHtml(iconId, strokeCol, sizePx) {
    const def = getPinIconDef(iconId || "padrao");
    const col = strokeCol || "#C5A869";
    const sz = sizePx || 28;
    const svgSz = Math.round(sz * 0.54);
    if (def && def.svg) {
      return `<div class="az-tac-pin-icon-wrap" style="display:flex;align-items:center;justify-content:center;background:#0D0D0D;border:1.5px solid ${col};border-radius:50%;width:${sz}px;height:${sz}px;box-sizing:border-box;"><svg width="${svgSz}" height="${svgSz}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;">${def.svg}</svg></div>`;
    }
    return `<div class="az-tac-pin-icon-wrap" style="display:flex;align-items:center;justify-content:center;background:#0D0D0D;border:1.5px solid ${col};border-radius:50%;width:${sz}px;height:${sz}px;box-sizing:border-box;"><span style="width:${Math.round(sz * 0.34)}px;height:${Math.round(sz * 0.34)}px;border-radius:50%;background:${col};display:block;"></span></div>`;
  }

  function buildPinVisualHtml(pinObj, smartCol) {
    const cleanLabel = String((pinObj && pinObj.label) || "").replace(/^\[FOTO\]\s*/i, "");
    if (pinObj && (pinObj.type === "red_dot" || pinObj.iconId === "red_dot")) {
      return `<div class="az-tac-pin-badge" style="background:rgba(13,13,13,0.92);color:#FCA5A5;border:1px solid rgba(239,68,68,0.65);">${cleanLabel || "A1"}</div><div class="az-tac-pin-dot" style="background:#EF4444;width:14px;height:14px;border:2px solid #FFFFFF;border-radius:50%;box-shadow:0 0 8px rgba(239,68,68,0.85);"></div>`;
    }
    const iconId = (pinObj && pinObj.iconId) || "padrao";
    const strokeCol = smartCol || "#C5A869";
    const innerIcon = buildPinCircleIconHtml(iconId, strokeCol, 28);
    return `<div class="az-tac-pin-badge">${cleanLabel}</div>${innerIcon}`;
  }

  function buildCameraFovFeature(lng, lat, angleDeg, colorHex, spreadDeg, rangeM) {
    const ang = Number.isFinite(Number(angleDeg)) ? Number(angleDeg) : 0;
    const spread = Number.isFinite(Number(spreadDeg)) ? Number(spreadDeg) : 54;
    const dist = Number.isFinite(Number(rangeM)) ? Number(rangeM) : 120;
    const half = spread / 2;
    const steps = 18;
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const ring = [[lng, lat]];
    for (let i = 0; i <= steps; i++) {
      const bearing = ang - half + (spread * i) / steps;
      const rad = (bearing * Math.PI) / 180;
      const dLat = (Math.cos(rad) * dist) / 111320;
      const dLng = (Math.sin(rad) * dist) / (111320 * cosLat);
      ring.push([lng + dLng, lat + dLat]);
    }
    ring.push([lng, lat]);
    return {
      type: "Feature",
      properties: { color: colorHex || "#22C55E" },
      geometry: { type: "Polygon", coordinates: [ring] }
    };
  }

  function updateCameraConesGeoJsonOnly() {
    const features = [];
    const pinModal = document.getElementById("azPinEditorModal");
    const isEditingCamInModal = Boolean(pinModal && pinModal.classList.contains("is-open") && tac.editingPinIconId === "camera");
    let handledEditingId = false;

    (tac.pins || []).forEach(function (p) {
      if (!p || p.isGhost || typeof p.lng !== "number" || typeof p.lat !== "number") return;
      const isTargetEdit = isEditingCamInModal && tac.editingPinObj && tac.editingPinObj.id === p.id;
      if (p.iconId !== "camera" && p.iconId !== "olheiro" && !isTargetEdit) return;
      const ang = isTargetEdit ? (tac.editingPinCamAngle || 0) : (p.camAngleDeg || p.coneDeg || 0);
      const rawCol = isTargetEdit ? (tac.editingPinColorHex || p.colorHex || "#C5A869") : (p.colorHex || "#C5A869");
      const dispCol = resolveSmartDisplayColor(rawCol, "pin");
      if (isTargetEdit) handledEditingId = true;
      const spread = p.iconId === "olheiro" ? (Number(p.coneSpreadDeg) || 60) : 54;
      const range = p.iconId === "olheiro" ? (Number(p.coneRangeM) || 120) : 120;
      features.push(buildCameraFovFeature(p.lng, p.lat, ang, dispCol, spread, range));
    });

    if (isEditingCamInModal && !handledEditingId && tac.pendingPinCoords && typeof tac.pendingPinCoords.lng === "number" && typeof tac.pendingPinCoords.lat === "number") {
      const prevCol = resolveSmartDisplayColor(tac.editingPinColorHex || getColorHex(tac.myColorId), "pin");
      features.push(buildCameraFovFeature(tac.pendingPinCoords.lng, tac.pendingPinCoords.lat, tac.editingPinCamAngle || 0, prevCol, 54, 120));
    }

    const fc = { type: "FeatureCollection", features: features };
    (tac.maps || []).forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-cam-cones-src")) {
          m.getSource("az-tac-cam-cones-src").setData(fc);
        } else {
          m.addSource("az-tac-cam-cones-src", { type: "geojson", data: fc });
          m.addLayer({
            id: "az-tac-cam-cones-fill",
            type: "fill",
            source: "az-tac-cam-cones-src",
            paint: { "fill-color": ["coalesce", ["get", "color"], "#22C55E"], "fill-opacity": 0.34 }
          });
          m.addLayer({
            id: "az-tac-cam-cones-line",
            type: "line",
            source: "az-tac-cam-cones-src",
            paint: { "line-color": ["coalesce", ["get", "color"], "#22C55E"], "line-width": 1.6, "line-opacity": 0.8 }
          });
        }
      } catch (_) {}
    });
  }

  function formatEtaMinText(totalMin) {
    const m = Math.max(1, Math.round(Number(totalMin) || 0));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}min` : `${h}h`;
  }

  function updatePinsCounter() {
    const badge = document.getElementById("azTopPinsCount");
    if (!badge) return;
    const seen = new Set();
    const addId = function (id, lat, lng) {
      if (id) {
        seen.add(String(id));
      } else if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
        seen.add(`${Number(lat).toFixed(5)}_${Number(lng).toFixed(5)}`);
      }
    };
    (tac.pins || []).forEach(function (p) {
      if (p && !p.isGhost) addId(p.id, p.lat, p.lng);
    });
    (tac.pontosFuturos || []).forEach(function (pf) {
      if (pf) addId(pf.id, pf.lat, pf.lng);
    });
    if (window.AzPinsManager && typeof window.AzPinsManager.getAllPins === "function") {
      try {
        window.AzPinsManager.getAllPins().forEach(function (ap) {
          if (ap) addId(ap.id, ap.lat, ap.lng);
        });
      } catch (_) {}
    }
    try {
      const savedTac = JSON.parse(localStorage.getItem("az_tac_saved_pins_v1") || "[]");
      if (Array.isArray(savedTac)) {
        savedTac.forEach(function (sp) { if (sp) addId(sp.id, sp.lat, sp.lng); });
      }
    } catch (_) {}
    try {
      const savedGeo = JSON.parse(localStorage.getItem("az_geo_pins_v1") || "[]");
      if (Array.isArray(savedGeo)) {
        savedGeo.forEach(function (gp) { if (gp) addId(gp.id, gp.lat, gp.lng); });
      }
    } catch (_) {}
    badge.textContent = String(seen.size);
  }
  window.azUpdatePinsCounter = updatePinsCounter;

  function savePinsToStorage() {
    try {
      const compact = (tac.pins || []).filter(function (p) { return p && !p.isGhost; }).map(function (p) {
        return {
          id: p.id, type: p.type, label: p.label, rawTitle: p.rawTitle,
          colorHex: p.colorHex, iconId: p.iconId || "padrao", camAngleDeg: p.camAngleDeg || 0,
          photoUrl: p.photoUrl || "", lng: p.lng, lat: p.lat
        };
      });
      localStorage.setItem("az_tac_saved_pins_v1", JSON.stringify(compact));
    } catch (_) {}
    updatePinsCounter();
  }

  function restoreSavedPinsFromStorage() {
    if (tac._pinsRestoredOnce) return;
    tac._pinsRestoredOnce = true;
    try {
      const arr = JSON.parse(localStorage.getItem("az_tac_saved_pins_v1") || "[]");
      if (Array.isArray(arr) && arr.length > 0) {
        arr.forEach(function (p) {
          if (p && p.id && typeof p.lat === "number" && typeof p.lng === "number") {
            upsertTacticalPin(p, true, true);
          }
        });
      }
    } catch (_) {}
    updatePinsCounter();
  }

  function renderPinIconPickerGrid() {
    const grid = document.getElementById("azPinIconPickerGrid");
    const camBox = document.getElementById("azPinCamAngleBox");
    const camSlider = document.getElementById("azPinCamAngleSlider");
    const camVal = document.getElementById("azPinCamAngleVal");
    if (!grid) return;

    const cat = tac.pinIconCatFilter || "ALL";
    const previewHex = resolveSmartDisplayColor(tac.editingPinColorHex || getColorHex(tac.myColorId), "pin");
    const items = PIN_SVG_LIBRARY.filter(function (ic) { return cat === "ALL" || ic.id === "padrao" || ic.cat === cat; });
    grid.innerHTML = items.map(function (ic) {
      const act = ic.id === (tac.editingPinIconId || "padrao") ? " is-active" : "";
      const iconSvg = ic.svg
        ? `<svg viewBox="0 0 24 24" style="color:${previewHex};">${ic.svg}</svg>`
        : `<svg viewBox="0 0 24 24" style="color:${previewHex};"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>`;
      return `<button type="button" class="az-pin-icon-opt${act}" data-pick-pin-icon="${ic.id}">${iconSvg}<span>${ic.label}</span></button>`;
    }).join("");

    grid.querySelectorAll("[data-pick-pin-icon]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        tac.editingPinIconId = btn.getAttribute("data-pick-pin-icon") || "padrao";
        if (tac.editingPinIconId !== "padrao") {
          const inp = document.getElementById("azPinCustomNameInput");
          if (inp && !inp.value.trim()) {
            const def = getPinIconDef(tac.editingPinIconId);
            if (def) inp.value = def.label.toUpperCase();
          }
        }
        renderPinIconPickerGrid();
      });
    });

    const hdrIcon = document.getElementById("azPinEditorHeaderIcon");
    if (hdrIcon) {
      hdrIcon.innerHTML = buildPinCircleIconHtml(tac.editingPinIconId || "padrao", previewHex, 30);
    }

    if (camBox) {
      const isCam = tac.editingPinIconId === "camera";
      camBox.style.display = isCam ? "flex" : "none";
      if (isCam) {
        const deg = ((tac.editingPinCamAngle || 0) % 360 + 360) % 360;
        if (camSlider) camSlider.value = String(deg);
        if (camVal) camVal.textContent = `${deg}°`;
      }
    }
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
  }

  function getPinPhotos(p) {
    if (!p) return [];
    const arr = Array.isArray(p.photoUrls) ? p.photoUrls.filter(Boolean) : [];
    if (arr.length > 0) return arr.slice();
    return p.photoUrl ? [p.photoUrl] : [];
  }

  function syncPinEditorPhotoUi() {
    const gal = document.getElementById("azPinEditorPhotoGallery");
    const swapBtn = document.getElementById("azPinEditorPhotoSwapBtn");
    const delBtn = document.getElementById("azPinEditorPhotoDelBtn");
    const list = Array.isArray(tac.editingPinPhotoUrls) ? tac.editingPinPhotoUrls.filter(Boolean) : [];
    const hasPhoto = list.length > 0;
    if (gal) {
      gal.innerHTML = list.map(function (src, idx) {
        return `<div style="position:relative;width:60px;height:42px;border-radius:6px;overflow:hidden;border:1px solid #262629;flex-shrink:0;">` +
          `<img src="${src}" alt="Foto ${idx + 1}" style="width:100%;height:100%;object-fit:cover;display:block;">` +
          `<button type="button" data-pin-ed-del-idx="${idx}" style="position:absolute;top:1px;right:1px;width:16px;height:16px;border-radius:50%;border:none;background:rgba(13,13,13,0.85);color:#EF4444;font-size:10px;font-weight:900;line-height:1;cursor:pointer;">×</button>` +
        `</div>`;
      }).join("");
      gal.querySelectorAll("[data-pin-ed-del-idx]").forEach(function (btn) {
        btn.onclick = function (ev) {
          ev.stopPropagation();
          const i = parseInt(btn.getAttribute("data-pin-ed-del-idx"), 10);
          if (!Number.isNaN(i)) {
            tac.editingPinPhotoUrls.splice(i, 1);
            syncPinEditorPhotoUi();
          }
        };
      });
    }
    if (swapBtn) swapBtn.style.display = hasPhoto ? "inline-flex" : "none";
    if (delBtn) delBtn.style.display = hasPhoto ? "inline-flex" : "none";
  }

  function openPinEditorModal(editObj, coords, defaultType) {
    tac.editingPinObj = editObj || null;
    tac.pendingPinCoords = coords || (editObj ? { lng: editObj.lng, lat: editObj.lat } : null);
    tac.pendingPinType = (editObj && editObj.type) || defaultType || "custom";
    tac.editingPinColorHex = (editObj && editObj.colorHex) || getColorHex(tac.myColorId);
    tac.editingPinIconId = (editObj && editObj.iconId) || (tac.pendingPinType === "vtr" ? "carro" : (tac.pendingPinType === "casa" ? "casa" : "padrao"));
    tac.editingPinCamAngle = (editObj && typeof editObj.camAngleDeg === "number") ? editObj.camAngleDeg : 0;
    tac.editingPinPhotoUrls = getPinPhotos(editObj);
    tac._pinPhotoSwapMode = false;

    const hdr = document.getElementById("azPinModalHeader");
    const subId = document.getElementById("azPinModalSubId");
    const inp = document.getElementById("azPinCustomNameInput");
    const obsInp = document.getElementById("azPinObsInput");
    const typeSel = document.getElementById("azPinTypeSelect");
    const delBtn = document.getElementById("azDeletePinEditorBtn");
    const colRow = document.getElementById("azPinColorRow");

    if (hdr) hdr.textContent = editObj ? "EDITAR MARCADOR" : (tac.pendingPinType === "vtr" ? "MARCAR VIATURA" : "NOVO MARCADOR");
    if (subId) subId.textContent = editObj ? ("Marcador ID: #" + String(editObj.id || "").slice(-4)) : "Novo marcador";
    if (inp) inp.value = editObj ? String(editObj.rawTitle || editObj.label || "").replace(/^\[FOTO\]\s*/i, "") : "";
    if (obsInp) obsInp.value = editObj ? String(editObj.observacao || "") : "";
    if (typeSel) typeSel.value = ["custom", "casa", "gpe", "vtr", "photo_pin"].includes(tac.pendingPinType) ? tac.pendingPinType : "custom";
    if (delBtn) delBtn.style.display = editObj ? "inline-flex" : "none";
    syncPinEditorPhotoUi();

    if (colRow) {
      const opts = [getColorHex(tac.myColorId), "#EF4444", "#C5A869", "#3B82F6", "#22C55E", "#F97316", "#06B6D4", "#F8FAFC"]
        .filter(function (c, i, a) { return a.findIndex(function (x) { return x.toUpperCase() === c.toUpperCase(); }) === i; });
      const curHex = (tac.editingPinColorHex || getColorHex(tac.myColorId)).toUpperCase();
      colRow.innerHTML = opts.map(function (hex) {
        const act = hex.toUpperCase() === curHex ? " is-active" : "";
        return `<button type="button" class="az-text-color-swatch${act}" data-pin-col="${hex}" style="background:${hex};width:24px;height:24px;" title="${hex}"></button>`;
      }).join("");
      colRow.querySelectorAll("[data-pin-col]").forEach(function (sw) {
        sw.addEventListener("click", function (ev) {
          ev.stopPropagation();
          tac.editingPinColorHex = sw.getAttribute("data-pin-col");
          colRow.querySelectorAll(".az-text-color-swatch").forEach(function (s2) {
            s2.classList.toggle("is-active", s2 === sw);
          });
          renderPinIconPickerGrid();
        });
      });
    }
    renderPinIconPickerGrid();
    document.getElementById("azPinEditorModal").classList.add("is-open");
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
  }

  function closeMapTextComposer() {
    const box = document.getElementById("azMapTextComposer");
    if (box) box.classList.remove("is-open");
    tac.editingTextObj = null;
    tac.pendingTextCoords = null;
  }

  /* =====================================================================
     AJUSTE FINO QUADRADO (8 DIREÇÕES INCLUINDO DIAGONAIS)
     ===================================================================== */
  function updateRemoteCoordReadout() {
    const el = document.getElementById("azRemoteCoordReadout");
    if (!el) return;
    const tgt = tac.fineTuneTarget;
    if (tgt && (tgt.kind === "flag" || tgt.kind === "text") && tgt.ref) {
      el.textContent = `${tgt.ref.lat.toFixed(6)}, ${tgt.ref.lng.toFixed(6)}`;
    } else if (tgt && tgt.kind === "circle" && tac.circleCenter) {
      el.textContent = `${tac.circleCenter.lat.toFixed(6)}, ${tac.circleCenter.lng.toFixed(6)}`;
    } else if (tac.fineTunePin) {
      el.textContent = `${tac.fineTunePin.lat.toFixed(6)}, ${tac.fineTunePin.lng.toFixed(6)}`;
    }
  }

  function setRemoteFineTunePart(partNum) {
    const p1 = document.getElementById("azRemotePart1Pane");
    const p2 = document.getElementById("azRemotePart2Pane");
    const t1 = document.getElementById("azRemoteTab1Btn");
    const t2 = document.getElementById("azRemoteTab2Btn");
    const isP2 = String(partNum) === "2";
    if (p1) p1.style.display = isP2 ? "none" : "block";
    if (p2) p2.style.display = isP2 ? "flex" : "none";
    if (t1) t1.classList.toggle("is-active", !isP2);
    if (t2) t2.classList.toggle("is-active", isP2);
    if (isP2) renderRemoteFineTunePart2();
  }

  function renderRemoteFineTunePart2() {
    const body = document.getElementById("azRemotePart2Body");
    const tgt = tac.fineTuneTarget;
    if (!body || !tgt) return;

    if (tgt.kind === "pin" && tac.fineTunePin) {
      const p = tac.fineTunePin;
      const curHex = String(p.colorHex || getColorHex(tac.myColorId)).toUpperCase();
      const swatches = [getColorHex(tac.myColorId), "#3B82F6", "#22C55E", "#EF4444", "#C5A869", "#F97316", "#06B6D4", "#F8FAFC"]
        .filter(function (c, i, a) { return a.findIndex(function (x) { return x.toUpperCase() === c.toUpperCase(); }) === i; })
        .map(function (hex) {
          const act = hex.toUpperCase() === curHex ? " is-active" : "";
          return `<button type="button" class="az-text-color-swatch${act}" data-ft-pin-col="${hex}" style="background:${hex};width:20px;height:20px;"></button>`;
        }).join("");
      const camHtml = p.iconId === "camera"
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
             <span style="color:#9E9A8F;">LENTE (<strong id="azFtCamAngVal" style="color:#38BDF8;">${p.camAngleDeg || 0}°</strong>)</span>
             <div style="display:flex;gap:3px;">
               <button type="button" class="az-remote-mini-btn" data-ft-cam="-15">-15°</button>
               <button type="button" class="az-remote-mini-btn" data-ft-cam="15">+15°</button>
               <button type="button" class="az-remote-mini-btn" data-ft-cam="90">↻90°</button>
             </div>
           </div>`
        : "";
      body.innerHTML = `
        <div style="font-size:8.5px;color:#9E9A8F;font-weight:800;">COR DO MARCADOR:</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">${swatches}</div>
        ${camHtml}
        <button type="button" id="azFtOpenPinModalBtn" class="az-atak-tool-btn" style="width:100%;min-height:44px;font-size:9.5px;">TROCAR ÍCONE / RÓTULO</button>`;

      body.querySelectorAll("[data-ft-pin-col]").forEach(function (sw) {
        sw.addEventListener("click", function () {
          p.colorHex = sw.getAttribute("data-ft-pin-col");
          const disp = resolveSmartDisplayColor(p.colorHex, "pin");
          const txtC = getRelativeLuminance(disp) > 0.42 ? "#0D0D0D" : "#FFFFFF";
          p.markers.forEach(function (it) {
            if (it.el) {
              it.el.style.setProperty("--pin-color", disp);
              it.el.style.setProperty("--pin-text-color", txtC);
              if (p.iconId === "camera") it.el.innerHTML = buildPinVisualHtml(p, disp);
            }
          });
          updateCameraConesGeoJsonOnly();
          renderRemoteFineTunePart2();
        });
      });
      body.querySelectorAll("[data-ft-cam]").forEach(function (b) {
        b.addEventListener("click", function () {
          const d = parseInt(b.getAttribute("data-ft-cam"), 10) || 0;
          p.camAngleDeg = (((Number(p.camAngleDeg) || 0) + d) % 360 + 360) % 360;
          const disp = resolveSmartDisplayColor(p.colorHex || "#C5A869", "pin");
          p.markers.forEach(function (it) { if (it.el) it.el.innerHTML = buildPinVisualHtml(p, disp); });
          updateCameraConesGeoJsonOnly();
          const av = document.getElementById("azFtCamAngVal");
          if (av) av.textContent = `${p.camAngleDeg}°`;
        });
      });
      onClick("azFtOpenPinModalBtn", function () {
        closeRemoteFineTune(true);
        openPinEditorModal(p, { lng: p.lng, lat: p.lat }, p.type || "custom");
      });
    } else if ((tgt.kind === "flag" && tgt.ref) || tgt.kind === "circle") {
      const curR = tgt.kind === "flag" ? (tgt.ref.radiusM || 45) : (tac.circleRadius || 150);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;font-weight:800;">RAIO DE ALERTA:</span>
          <strong id="azFtRadVal" style="color:#4ADE80;">${curR} m</strong>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
          <button type="button" class="az-remote-mini-btn" data-ft-rad="-25">-25m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="-5">-5m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="5">+5m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="25">+25m</button>
        </div>`;
      body.querySelectorAll("[data-ft-rad]").forEach(function (b) {
        b.addEventListener("click", function () {
          const delta = parseInt(b.getAttribute("data-ft-rad"), 10) || 0;
          if (tgt.kind === "flag" && tgt.ref) {
            tgt.ref.radiusM = Math.max(10, Math.min(1000, (tgt.ref.radiusM || 45) + delta));
            updateFlagRingsGeoJsonOnly();
            const el = document.getElementById("azFtRadVal");
            if (el) el.textContent = `${tgt.ref.radiusM} m`;
          } else {
            tac.circleRadius = Math.max(20, Math.min(3000, (tac.circleRadius || 150) + delta));
            if (tac.circleCenter) renderCircleOnMaps(tac.circleCenter.lng, tac.circleCenter.lat, tac.circleRadius, true, true);
            const el = document.getElementById("azFtRadVal");
            if (el) el.textContent = `${tac.circleRadius} m`;
          }
        });
      });
    } else if (tgt.kind === "text" && tgt.ref) {
      const tx = tgt.ref;
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;">GIRO (${tx.angleDeg || 0}°)</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="az-remote-mini-btn" data-ft-tang="-15">-15°</button>
            <button type="button" class="az-remote-mini-btn" data-ft-tang="15">+15°</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;">TAMANHO (${tx.sizePx || 14}px)</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="az-remote-mini-btn" data-ft-tsize="-2">-2px</button>
            <button type="button" class="az-remote-mini-btn" data-ft-tsize="2">+2px</button>
          </div>
        </div>`;
      body.querySelectorAll("[data-ft-tang]").forEach(function (b) {
        b.addEventListener("click", function () {
          tx.angleDeg = (((Number(tx.angleDeg) || 0) + parseInt(b.getAttribute("data-ft-tang"), 10)) % 360 + 360) % 360;
          renderMapTextsOnMaps(true);
          renderRemoteFineTunePart2();
        });
      });
      body.querySelectorAll("[data-ft-tsize]").forEach(function (b) {
        b.addEventListener("click", function () {
          tx.sizePx = Math.max(10, Math.min(36, (Number(tx.sizePx) || 14) + parseInt(b.getAttribute("data-ft-tsize"), 10)));
          renderMapTextsOnMaps(true);
          renderRemoteFineTunePart2();
        });
      });
    }
  }

  function openRemoteFineTuneTarget(kind, refObj) {
    if ((kind === "pin" || kind === "flag" || kind === "text") && !refObj) return;
    if (kind === "circle" && !tac.circleCenter) return;

    tac.fineTuneTarget = { kind: kind, ref: refObj || tac.circleCenter };
    if (kind === "pin") {
      tac.fineTunePin = refObj;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, colorHex: refObj.colorHex, camAngleDeg: refObj.camAngleDeg || 0 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: ${refObj.label}`;
      refObj.markers.forEach(function (it) {
        if (it.marker && it.marker.setDraggable) it.marker.setDraggable(true);
      });
    } else if (kind === "flag") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, radiusM: refObj.radiusM || 45 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: ${refObj.label}`;
      tac.flagMarkers.forEach(function (mk) {
        if (mk && mk._flagId === refObj.id && mk.setDraggable) mk.setDraggable(true);
      });
    } else if (kind === "text") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, angleDeg: refObj.angleDeg || 0, sizePx: refObj.sizePx || 14 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: TEXTO`;
      tac.textMarkers.forEach(function (mk) {
        if (mk && mk._textId === refObj.id && mk.setDraggable) mk.setDraggable(true);
      });
    } else if (kind === "circle") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: tac.circleCenter.lat, lng: tac.circleCenter.lng, radius: tac.circleRadius };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: PERÍMETRO (${tac.circleRadius}m)`;
    }

    setRemoteFineTunePart(1);
    updateRemoteCoordReadout();
    document.getElementById("azRemoteFineTunePad").classList.add("is-open");
  }

  function openRemoteFineTune(pinObj) {
    openRemoteFineTuneTarget("pin", pinObj);
  }

  function closeRemoteFineTune(commit) {
    const tgt = tac.fineTuneTarget;
    const p = tac.fineTunePin;

    if (tgt && tgt.kind === "text" && tgt.ref) {
      const tx = tgt.ref;
      if (!commit && tac.fineTuneStartPos) {
        tx.lat = tac.fineTuneStartPos.lat;
        tx.lng = tac.fineTuneStartPos.lng;
      } else if (commit && tac.fineTuneStartPos && (tac.fineTuneStartPos.lat !== tx.lat || tac.fineTuneStartPos.lng !== tx.lng)) {
        pushUndoAction({
          type: "text_edit",
          id: tx.id,
          prev: { lat: tac.fineTuneStartPos.lat, lng: tac.fineTuneStartPos.lng },
          next: { lat: tx.lat, lng: tx.lng }
        });
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderMapTextsOnMaps(!commit);
      if (commit) showToast("Texto reposicionado.");
      refreshLeftControls();
      return;
    }

    if (tgt && tgt.kind === "flag" && tgt.ref) {
      const f = tgt.ref;
      if (!commit && tac.fineTuneStartPos) {
        f.lat = tac.fineTuneStartPos.lat;
        f.lng = tac.fineTuneStartPos.lng;
      } else if (commit && tac.fineTuneStartPos && (tac.fineTuneStartPos.lat !== f.lat || tac.fineTuneStartPos.lng !== f.lng)) {
        pushUndoAction({
          type: "flag_edit",
          id: f.id,
          prev: { lat: tac.fineTuneStartPos.lat, lng: tac.fineTuneStartPos.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption },
          next: { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption }
        });
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderFlagsOnMaps(!commit);
      if (commit) showToast(`${f.label} reposicionada.`);
      renderEdgeIndicators();
      return;
    }

    if (tgt && tgt.kind === "circle") {
      if (!commit && tac.fineTuneStartPos) {
        renderCircleOnMaps(tac.fineTuneStartPos.lng, tac.fineTuneStartPos.lat, tac.fineTuneStartPos.radius || tac.circleRadius, true, true);
      } else if (commit && tac.circleCenter && tac.fineTuneStartPos) {
        pushUndoAction({
          type: "circle",
          prev: { center: { lng: tac.fineTuneStartPos.lng, lat: tac.fineTuneStartPos.lat }, radius: tac.fineTuneStartPos.radius || tac.circleRadius },
          next: { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius },
          _ts: Date.now()
        });
        renderCircleOnMaps(tac.circleCenter.lng, tac.circleCenter.lat, tac.circleRadius, false, true);
        showToast("Perímetro reposicionado.");
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderEdgeIndicators();
      return;
    }

    if (!commit && p && tac.fineTuneStartPos) {
      p.lat = tac.fineTuneStartPos.lat;
      p.lng = tac.fineTuneStartPos.lng;
      if (tac.fineTuneStartPos.colorHex) p.colorHex = tac.fineTuneStartPos.colorHex;
      if (typeof tac.fineTuneStartPos.camAngleDeg === "number") p.camAngleDeg = tac.fineTuneStartPos.camAngleDeg;
      upsertTacticalPin(p, true, true);
    }
    if (p) {
      p.markers.forEach(function (it) { if (it.marker && it.marker.setDraggable) it.marker.setDraggable(false); });
    }
    document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
    tac.fineTuneTarget = null;
    tac.fineTunePin = null;
    tac.fineTuneStartPos = null;
    if (commit && p) {
      upsertTacticalPin(p, false);
    } else if (p && tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === p.id) {
      updateBloodhoundVector();
    }
    renderEdgeIndicators();
  }

  function pushUndoAction(entry) {
    if (!Array.isArray(tac.undoHistory)) tac.undoHistory = [];
    tac.undoHistory.push(entry);
    tac.redoHistory = [];
  }

  /* =====================================================================
     DESFAZER & REFAZER (GERENCIAR EDIÇÃO) + EXCLUSÃO
     ===================================================================== */
  function deletePinById(pinId, skipHistory) {
    const idx = tac.pins.findIndex(function (p) { return p.id === pinId; });
    if (idx === -1) return;
    const removedPin = tac.pins[idx];
    if (removedPin && !removedPin.isGhost) markTacItemDeleted(removedPin.id);
    tac.pins[idx].markers.forEach(function (i) { i.marker.remove(); });
    tac.pins.splice(idx, 1);
    if (!skipHistory && removedPin && !removedPin.isGhost) {
      pushUndoAction({
        type: "del_pin",
        pin: {
          id: removedPin.id,
          type: removedPin.type,
          label: removedPin.label,
          rawTitle: removedPin.rawTitle,
          colorHex: removedPin.colorHex,
          iconId: removedPin.iconId || "padrao",
          camAngleDeg: removedPin.camAngleDeg || 0,
          photoUrl: removedPin.photoUrl || "",
          lng: removedPin.lng,
          lat: removedPin.lat
        }
      });
    }
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.some(function (t) { return t.id === pinId; })) {
      removeBloodhoundTargetById(pinId);
    }
    const activeDest = typeof window.azimuteGetActiveRouteDest === "function" ? window.azimuteGetActiveRouteDest() : null;
    const tacDest = tac.activeRouteTarget;
    const matchGeo = activeDest && removedPin && Math.abs(activeDest.lat - removedPin.lat) < 0.0004 && Math.abs(activeDest.lng - removedPin.lng) < 0.0004;
    const matchTac = tacDest && removedPin && Math.abs(tacDest.lat - removedPin.lat) < 0.0004 && Math.abs(tacDest.lng - removedPin.lng) < 0.0004;
    if (matchGeo || matchTac) {
      clearRouteFromMaps();
    }
    savePinsToStorage();
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
    broadcastPacket({ kind: "del_pin", pinId: pinId });
    refreshLeftControls();
    renderEdgeIndicators();
    if (!skipHistory) showToast("Marcador removido.");
  }

  function undoLastTacticalAction() {
    if (!Array.isArray(tac.undoHistory)) tac.undoHistory = [];
    if (!Array.isArray(tac.redoHistory)) tac.redoHistory = [];

    const entry = tac.undoHistory.pop();
    if (!entry) {
      if (tac.drawStrokes.length > 0) {
        const st = tac.drawStrokes.pop();
        tac.redoHistory.push({ type: "stroke", stroke: st });
        renderFreehandStrokes(false);
        showToast("Traço desfeito.");
        return;
      }
      if (tac.rulerCoords.length > 0) {
        const rp = tac.rulerCoords.pop();
        tac.redoHistory.push({ type: "ruler_pt", coord: rp });
        renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, null, "ruler");
        showToast("Ponto da régua desfeito.");
        return;
      }
      if (tac.breadcrumbs.length > 0) {
        const cb = tac.breadcrumbs.pop();
        tac.redoHistory.push({ type: "crumb", crumb: cb });
        renderBreadcrumbRoute(false);
        showToast("Migalha desfeita.");
        return;
      }
      if (tac.tacticalGeoms.length > 0) {
        const gm = tac.tacticalGeoms.pop();
        tac.redoHistory.push({ type: "geom", geom: gm });
        renderTacticalGeomsOnMaps();
        if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
        refreshLeftControls();
        showToast("Geometria desfeita.");
        return;
      }
      showToast("Nada para desfazer.");
      refreshLeftControls();
      return;
    }

    if (entry.type === "pin") {
      const targetId = entry.pinId || (entry.pin && entry.pin.id);
      const found = tac.pins.find(function (p) { return p.id === targetId; });
      if (found) {
        entry.pin = {
          id: found.id, type: found.type, label: found.label, rawTitle: found.rawTitle,
          colorHex: found.colorHex, photoUrl: found.photoUrl || "", lng: found.lng, lat: found.lat
        };
        deletePinById(found.id, true);
      }
      tac.redoHistory.push(entry);
      showToast("Marcador desfeito.");
    } else if (entry.type === "pin_edit" && entry.prev) {
      upsertTacticalPin(cloneTacData(entry.prev), false, true);
      tac.redoHistory.push(entry);
      showToast("Edição de marcador desfeita.");
    } else if (entry.type === "del_trail" && Array.isArray(entry.trail)) {
      tac.myTrailCoords = cloneTacData(entry.trail);
      renderTrailsOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Rastro restaurado.");
    } else if (entry.type === "trace" && entry.trace) {
      tac.terrainTraces = tac.terrainTraces.filter(function (t) { return t.id !== entry.trace.id; });
      if (tac.activeTraceId === entry.trace.id) tac.activeTraceId = null;
      renderTerrainTracesOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Traçado desfeito.");
    } else if (entry.type === "del_traces" && Array.isArray(entry.traces)) {
      entry.traces.forEach(function (tr) {
        if (tr && !tac.terrainTraces.some(function (x) { return x.id === tr.id; })) tac.terrainTraces.push(cloneTacData(tr));
      });
      renderTerrainTracesOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Traçado restaurado.");
    } else if (entry.type === "trace_edit" && entry.prev) {
      const tr = tac.terrainTraces.find(function (x) { return x.id === (entry.traceId || entry.id); });
      if (tr) Object.assign(tr, cloneTacData(entry.prev));
      renderTerrainTracesOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Edição de traçado desfeita.");
    } else if (entry.type === "fp_add" && entry.fp) {
      tac.floorplans = (tac.floorplans || []).filter(function (x) { return x.id !== entry.fp.id; });
      if (tac.activeFloorplanId === entry.fp.id) tac.activeFloorplanId = null;
      if (tac.editingFloorplanId === entry.fp.id) tac.editingFloorplanId = null;
      renderFloorplansOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Planta adicionada desfeita.");
    } else if (entry.type === "del_fps" && Array.isArray(entry.fps)) {
      entry.fps.forEach(function (fp) {
        if (fp && !tac.floorplans.some(function (x) { return x.id === fp.id; })) tac.floorplans.push(cloneTacData(fp));
      });
      renderFloorplansOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Planta restaurada.");
    } else if (entry.type === "fp_edit" && entry.prev) {
      const fp = (tac.floorplans || []).find(function (x) { return x.id === (entry.fpId || entry.prev.id); });
      if (fp) {
        Object.assign(fp, cloneTacData(entry.prev));
        if (!fp.locked) tac.editingFloorplanId = fp.id;
      }
      renderFloorplansOnMaps(false);
      tac.redoHistory.push(entry);
      showToast("Ajuste de planta desfeito.");
    } else if (entry.type === "del_pin" && entry.pin) {
      upsertTacticalPin(entry.pin, false, true);
      tac.redoHistory.push(entry);
      showToast("Marcador restaurado.");
    } else if (entry.type === "stroke") {
      const idx = tac.drawStrokes.lastIndexOf(entry.stroke);
      if (idx !== -1) tac.drawStrokes.splice(idx, 1);
      else if (tac.drawStrokes.length > 0) entry.stroke = tac.drawStrokes.pop();
      tac.redoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Traço desfeito.");
    } else if (entry.type === "stroke_edit" && entry.prev) {
      const st = (tac.drawStrokes || []).find(function (s) { return s && s.id === entry.strokeId; });
      if (st) Object.assign(st, cloneTacData(entry.prev));
      tac.redoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Edição de traço desfeita.");
    } else if (entry.type === "del_strokes" && Array.isArray(entry.strokes)) {
      entry.strokes.forEach(function (it) {
        const st = it && it.stroke ? cloneTacData(it.stroke) : cloneTacData(it);
        if (typeof it.idx === "number" && it.idx <= tac.drawStrokes.length) tac.drawStrokes.splice(it.idx, 0, st);
        else tac.drawStrokes.push(st);
      });
      tac.redoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Traço restaurado.");
    } else if (entry.type === "ruler_pt") {
      if (tac.rulerCoords.length > 0) entry.coord = tac.rulerCoords.pop();
      tac.redoHistory.push(entry);
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, null, "ruler");
      showToast("Ponto da régua desfeito.");
    } else if (entry.type === "crumb") {
      if (tac.breadcrumbs.length > 0) entry.crumb = tac.breadcrumbs.pop();
      tac.redoHistory.push(entry);
      renderBreadcrumbRoute(false);
      showToast("Migalha desfeita.");
    } else if (entry.type === "del_crumbs" && Array.isArray(entry.crumbs)) {
      entry.crumbs.forEach(function (it) {
        const cb = it && it.crumb ? cloneTacData(it.crumb) : cloneTacData(it);
        if (typeof it.idx === "number" && it.idx <= tac.breadcrumbs.length) tac.breadcrumbs.splice(it.idx, 0, cb);
        else tac.breadcrumbs.push(cb);
      });
      tac.redoHistory.push(entry);
      renderBreadcrumbRoute(false);
      showToast("Migalha restaurada.");
    } else if (entry.type === "geom" && entry.geom) {
      tac.tacticalGeoms = tac.tacticalGeoms.filter(function (g) { return g.id !== entry.geom.id; });
      tac.redoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Geometria desfeita.");
    } else if (entry.type === "del_geoms" && Array.isArray(entry.geoms)) {
      entry.geoms.forEach(function (gm) {
        if (gm && !tac.tacticalGeoms.some(function (x) { return x.id === gm.id; })) {
          tac.tacticalGeoms.push(cloneTacData(gm));
        }
      });
      tac.redoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Geometria restaurada.");
    } else if (entry.type === "geom_edit" && entry.prev) {
      const g = tac.tacticalGeoms.find(function (x) { return x.id === entry.id; });
      if (g) Object.assign(g, entry.prev);
      tac.redoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Ajuste de geometria desfeito.");
    } else if (entry.type === "circle") {
      if (entry.prev && entry.prev.center) {
        renderCircleOnMaps(entry.prev.center.lng, entry.prev.center.lat, entry.prev.radius, false, true);
      } else {
        clearCircleFromMaps(false, true);
      }
      tac.redoHistory.push(entry);
      showToast("Perímetro desfeito.");
    } else if (entry.type === "del_circle" && entry.circle && entry.circle.center) {
      renderCircleOnMaps(entry.circle.center.lng, entry.circle.center.lat, entry.circle.radius || 150, false, true);
      tac.redoHistory.push(entry);
      showToast("Perímetro restaurado.");
    } else if (entry.type === "flag" && entry.flag) {
      tac.flags = tac.flags.filter(function (f) { return f.id !== entry.flag.id; });
      tac.redoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Bandeira desfeita.");
    } else if (entry.type === "del_flags" && Array.isArray(entry.flags)) {
      entry.flags.forEach(function (fl) {
        if (fl && !tac.flags.some(function (x) { return x.id === fl.id; })) tac.flags.push(cloneTacData(fl));
      });
      tac.redoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Bandeira restaurada.");
    } else if (entry.type === "flag_edit" && entry.prev) {
      const fl = tac.flags.find(function (x) { return x.id === entry.id; });
      if (fl) Object.assign(fl, entry.prev);
      tac.redoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Edição de bandeira desfeita.");
    } else if (entry.type === "wasp_add" && entry.wasp) {
      removeWaspMarkerById(entry.wasp.id, false);
      tac.redoHistory.push(entry);
      showToast("Ponto WASP desfeito.");
    } else if (entry.type === "wasp_edit" && entry.prev) {
      upsertWaspMarker(cloneTacData(entry.prev), false);
      tac.redoHistory.push(entry);
      showToast("Status WASP desfeito.");
    } else if (entry.type === "del_wasps" && Array.isArray(entry.wasps)) {
      entry.wasps.forEach(function (w) { upsertWaspMarker(cloneTacData(w), false); });
      tac.redoHistory.push(entry);
      showToast("WASP restaurado.");
    } else if (entry.type === "text" && entry.text) {
      tac.mapTexts = tac.mapTexts.filter(function (t) { return t.id !== entry.text.id; });
      tac.redoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Texto desfeito.");
    } else if (entry.type === "del_texts" && Array.isArray(entry.texts)) {
      entry.texts.forEach(function (tx) {
        if (tx && !tac.mapTexts.some(function (x) { return x.id === tx.id; })) tac.mapTexts.push(cloneTacData(tx));
      });
      tac.redoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Texto restaurado.");
    } else if (entry.type === "text_edit" && entry.prev) {
      const tx = tac.mapTexts.find(function (x) { return x.id === entry.id; });
      if (tx) Object.assign(tx, entry.prev);
      tac.redoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Edição de texto desfeita.");
    } else if (entry.type === "erase_batch") {
      (entry.pins || []).forEach(function (pn) { upsertTacticalPin(cloneTacData(pn), false, true); });
      (entry.strokes || []).forEach(function (it) {
        const st = it && it.stroke ? cloneTacData(it.stroke) : cloneTacData(it);
        tac.drawStrokes.push(st);
      });
      if ((entry.strokes || []).length > 0) renderFreehandStrokes(false);
      (entry.crumbs || []).forEach(function (it) {
        const cb = it && it.crumb ? cloneTacData(it.crumb) : cloneTacData(it);
        tac.breadcrumbs.push(cb);
      });
      if ((entry.crumbs || []).length > 0) renderBreadcrumbRoute(false);
      if (entry.circle && entry.circle.center) {
        renderCircleOnMaps(entry.circle.center.lng, entry.circle.center.lat, entry.circle.radius || 150, false, true);
      }
      (entry.geoms || []).forEach(function (gm) {
        if (gm && !tac.tacticalGeoms.some(function (x) { return x.id === gm.id; })) tac.tacticalGeoms.push(cloneTacData(gm));
      });
      if ((entry.geoms || []).length > 0) {
        renderTacticalGeomsOnMaps();
        if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      }
      (entry.flags || []).forEach(function (fl) {
        if (fl && !tac.flags.some(function (x) { return x.id === fl.id; })) tac.flags.push(cloneTacData(fl));
      });
      if ((entry.flags || []).length > 0) renderFlagsOnMaps(false);
      (entry.texts || []).forEach(function (tx) {
        if (tx && !tac.mapTexts.some(function (x) { return x.id === tx.id; })) tac.mapTexts.push(cloneTacData(tx));
      });
      if ((entry.texts || []).length > 0) renderMapTextsOnMaps(false);
      if (Array.isArray(entry.trail) && entry.trail.length >= 2) {
        tac.myTrailCoords = cloneTacData(entry.trail);
        renderTrailsOnMaps(false);
      }
      if (Array.isArray(entry.traces) && entry.traces.length > 0) {
        entry.traces.forEach(function (tr) {
          if (tr && !tac.terrainTraces.some(function (x) { return x.id === tr.id; })) tac.terrainTraces.push(cloneTacData(tr));
        });
        renderTerrainTracesOnMaps(false);
      }
      tac.redoHistory.push(entry);
      showToast("Item apagado restaurado.");
    } else if (entry.type === "clear_snapshot" && entry.prev) {
      const snap = entry.prev;
      (snap.pins || []).forEach(function (pn) { upsertTacticalPin(cloneTacData(pn), false, true); });
      tac.drawStrokes = cloneTacData(snap.drawStrokes || []);
      renderFreehandStrokes(false);
      tac.breadcrumbs = cloneTacData(snap.breadcrumbs || []);
      renderBreadcrumbRoute(false);
      if (snap.circle && snap.circle.center) {
        renderCircleOnMaps(snap.circle.center.lng, snap.circle.center.lat, snap.circle.radius || 150, false, true);
      }
      tac.tacticalGeoms = cloneTacData(snap.tacticalGeoms || []);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      tac.flags = cloneTacData(snap.flags || []);
      renderFlagsOnMaps(false);
      tac.mapTexts = cloneTacData(snap.mapTexts || []);
      renderMapTextsOnMaps(false);
      tac.myTrailCoords = cloneTacData(snap.myTrailCoords || []);
      renderTrailsOnMaps(false);
      tac.terrainTraces = cloneTacData(snap.terrainTraces || []);
      renderTerrainTracesOnMaps(false);
      tac.floorplans = cloneTacData(snap.floorplans || []);
      renderFloorplansOnMaps(false);
      if (Array.isArray(snap.wasps) && snap.wasps.length > 0) {
        snap.wasps.forEach(function (w) { upsertWaspMarker(cloneTacData(w), true); });
        saveWaspsToStorage();
        if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: serializeWaspItems() });
      }
      syncWaspHudBar();
      tac.rulerCoords = cloneTacData(snap.rulerCoords || []);
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, null, "ruler");
      tac.redoHistory.push(entry);
      showToast("Mapa restaurado antes da limpeza.");
    }
    refreshLeftControls();
    renderEdgeIndicators();
  }

  function redoLastTacticalAction() {
    if (!Array.isArray(tac.redoHistory) || tac.redoHistory.length === 0) {
      showToast("Nada para refazer.");
      refreshLeftControls();
      return;
    }
    const entry = tac.redoHistory.pop();
    if (!Array.isArray(tac.undoHistory)) tac.undoHistory = [];

    if (entry.type === "pin" && entry.pin) {
      upsertTacticalPin(entry.pin, false, true);
      tac.undoHistory.push(entry);
      showToast("Marcador refeito.");
    } else if (entry.type === "pin_edit" && entry.next) {
      upsertTacticalPin(cloneTacData(entry.next), false, true);
      tac.undoHistory.push(entry);
      showToast("Edição de marcador refeita.");
    } else if (entry.type === "del_trail") {
      tac.myTrailCoords = [];
      renderTrailsOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Remoção de rastro refeita.");
    } else if (entry.type === "trace" && entry.trace) {
      if (!tac.terrainTraces.some(function (t) { return t.id === entry.trace.id; })) {
        tac.terrainTraces.push(cloneTacData(entry.trace));
      }
      renderTerrainTracesOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Traçado refeito.");
    } else if (entry.type === "del_traces" && Array.isArray(entry.traces)) {
      const trIds = entry.traces.map(function (t) { return t.id; });
      tac.terrainTraces = tac.terrainTraces.filter(function (t) { return !trIds.includes(t.id); });
      renderTerrainTracesOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Remoção de traçado refeita.");
    } else if (entry.type === "trace_edit" && entry.next) {
      const tr = tac.terrainTraces.find(function (x) { return x.id === (entry.traceId || entry.id); });
      if (tr) Object.assign(tr, cloneTacData(entry.next));
      renderTerrainTracesOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Edição de traçado refeita.");
    } else if (entry.type === "fp_add" && entry.fp) {
      if (!(tac.floorplans || []).some(function (x) { return x.id === entry.fp.id; })) {
        tac.floorplans.push(cloneTacData(entry.fp));
      }
      tac.activeFloorplanId = entry.fp.id;
      if (!entry.fp.locked) tac.editingFloorplanId = entry.fp.id;
      renderFloorplansOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Planta refeita.");
    } else if (entry.type === "del_fps" && Array.isArray(entry.fps)) {
      const fpIds = entry.fps.map(function (f) { return f.id; });
      tac.floorplans = (tac.floorplans || []).filter(function (f) { return !fpIds.includes(f.id); });
      if (fpIds.includes(tac.activeFloorplanId)) tac.activeFloorplanId = null;
      if (fpIds.includes(tac.editingFloorplanId)) tac.editingFloorplanId = null;
      renderFloorplansOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Remoção de planta refeita.");
    } else if (entry.type === "fp_edit" && entry.next) {
      const fp = (tac.floorplans || []).find(function (x) { return x.id === (entry.fpId || entry.next.id); });
      if (fp) {
        Object.assign(fp, cloneTacData(entry.next));
        if (!fp.locked) tac.editingFloorplanId = fp.id;
        else if (tac.editingFloorplanId === fp.id) tac.editingFloorplanId = null;
      }
      renderFloorplansOnMaps(false);
      tac.undoHistory.push(entry);
      showToast("Ajuste de planta refeito.");
    } else if (entry.type === "del_pin" && entry.pin) {
      deletePinById(entry.pin.id, true);
      tac.undoHistory.push(entry);
      showToast("Remoção refeita.");
    } else if (entry.type === "stroke" && entry.stroke) {
      tac.drawStrokes.push(entry.stroke);
      tac.undoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Traço refeito.");
    } else if (entry.type === "stroke_edit" && entry.next) {
      const st = (tac.drawStrokes || []).find(function (s) { return s && s.id === entry.strokeId; });
      if (st) Object.assign(st, cloneTacData(entry.next));
      tac.undoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Edição de traço refeita.");
    } else if (entry.type === "del_strokes" && Array.isArray(entry.strokes)) {
      entry.strokes.forEach(function (it) {
        const ref = it && it.stroke ? it.stroke : it;
        const pos = tac.drawStrokes.findIndex(function (s) { return JSON.stringify(s) === JSON.stringify(ref); });
        if (pos !== -1) tac.drawStrokes.splice(pos, 1);
      });
      tac.undoHistory.push(entry);
      renderFreehandStrokes(false);
      showToast("Remoção de traço refeita.");
    } else if (entry.type === "ruler_pt" && entry.coord) {
      tac.rulerCoords.push(entry.coord);
      tac.undoHistory.push(entry);
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, null, "ruler");
      showToast("Ponto da régua refeito.");
    } else if (entry.type === "crumb" && entry.crumb) {
      tac.breadcrumbs.push(entry.crumb);
      tac.undoHistory.push(entry);
      renderBreadcrumbRoute(false);
      showToast("Migalha refeita.");
    } else if (entry.type === "del_crumbs" && Array.isArray(entry.crumbs)) {
      entry.crumbs.forEach(function (it) {
        const ref = it && it.crumb ? it.crumb : it;
        const pos = tac.breadcrumbs.findIndex(function (c) { return c.lat === ref.lat && c.lng === ref.lng; });
        if (pos !== -1) tac.breadcrumbs.splice(pos, 1);
      });
      tac.undoHistory.push(entry);
      renderBreadcrumbRoute(false);
      showToast("Remoção de migalha refeita.");
    } else if (entry.type === "geom" && entry.geom) {
      if (!tac.tacticalGeoms.some(function (g) { return g.id === entry.geom.id; })) {
        tac.tacticalGeoms.push(entry.geom);
      }
      tac.undoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Geometria refeita.");
    } else if (entry.type === "del_geoms" && Array.isArray(entry.geoms)) {
      const ids = entry.geoms.map(function (g) { return g.id; });
      tac.tacticalGeoms = tac.tacticalGeoms.filter(function (g) { return !ids.includes(g.id); });
      tac.undoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Remoção de geometria refeita.");
    } else if (entry.type === "geom_edit" && entry.next) {
      const g = tac.tacticalGeoms.find(function (x) { return x.id === entry.id; });
      if (g) Object.assign(g, entry.next);
      tac.undoHistory.push(entry);
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      showToast("Ajuste de geometria refeito.");
    } else if (entry.type === "circle") {
      if (entry.next && entry.next.center) {
        renderCircleOnMaps(entry.next.center.lng, entry.next.center.lat, entry.next.radius, false, true);
      } else {
        clearCircleFromMaps(false, true);
      }
      tac.undoHistory.push(entry);
      showToast("Perímetro refeito.");
    } else if (entry.type === "del_circle") {
      clearCircleFromMaps(false, true);
      tac.undoHistory.push(entry);
      showToast("Remoção de perímetro refeita.");
    } else if (entry.type === "flag" && entry.flag) {
      if (!tac.flags.some(function (f) { return f.id === entry.flag.id; })) {
        tac.flags.push(entry.flag);
      }
      tac.undoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Bandeira refeita.");
    } else if (entry.type === "del_flags" && Array.isArray(entry.flags)) {
      const fIds = entry.flags.map(function (f) { return f.id; });
      tac.flags = tac.flags.filter(function (f) { return !fIds.includes(f.id); });
      tac.undoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Remoção de bandeira refeita.");
    } else if (entry.type === "flag_edit" && entry.next) {
      const fl = tac.flags.find(function (x) { return x.id === entry.id; });
      if (fl) Object.assign(fl, entry.next);
      tac.undoHistory.push(entry);
      renderFlagsOnMaps(false);
      showToast("Edição de bandeira refeita.");
    } else if (entry.type === "wasp_add" && entry.wasp) {
      upsertWaspMarker(cloneTacData(entry.wasp), false);
      tac.undoHistory.push(entry);
      showToast("Ponto WASP refeito.");
    } else if (entry.type === "wasp_edit" && entry.next) {
      upsertWaspMarker(cloneTacData(entry.next), false);
      tac.undoHistory.push(entry);
      showToast("Status WASP refeito.");
    } else if (entry.type === "del_wasps" && Array.isArray(entry.wasps)) {
      const wIds = entry.wasps.map(function (w) { return w.id; });
      wIds.forEach(function (wid) { removeWaspMarkerById(wid, true); });
      if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: serializeWaspItems() });
      tac.undoHistory.push(entry);
      showToast("Remoção WASP refeita.");
    } else if (entry.type === "text" && entry.text) {
      if (!tac.mapTexts.some(function (t) { return t.id === entry.text.id; })) {
        tac.mapTexts.push(entry.text);
      }
      tac.undoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Texto refeito.");
    } else if (entry.type === "del_texts" && Array.isArray(entry.texts)) {
      const tIds = entry.texts.map(function (t) { return t.id; });
      tac.mapTexts = tac.mapTexts.filter(function (t) { return !tIds.includes(t.id); });
      tac.undoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Remoção de texto refeita.");
    } else if (entry.type === "text_edit" && entry.next) {
      const tx = tac.mapTexts.find(function (x) { return x.id === entry.id; });
      if (tx) Object.assign(tx, entry.next);
      tac.undoHistory.push(entry);
      renderMapTextsOnMaps(false);
      showToast("Edição de texto refeita.");
    } else if (entry.type === "erase_batch") {
      (entry.pins || []).forEach(function (pn) { deletePinById(pn.id, true); });
      (entry.strokes || []).forEach(function (it) {
        const ref = it && it.stroke ? it.stroke : it;
        const pos = tac.drawStrokes.findIndex(function (s) { return JSON.stringify(s) === JSON.stringify(ref); });
        if (pos !== -1) tac.drawStrokes.splice(pos, 1);
      });
      if ((entry.strokes || []).length > 0) renderFreehandStrokes(false);
      (entry.crumbs || []).forEach(function (it) {
        const ref = it && it.crumb ? it.crumb : it;
        const pos = tac.breadcrumbs.findIndex(function (c) { return c.lat === ref.lat && c.lng === ref.lng; });
        if (pos !== -1) tac.breadcrumbs.splice(pos, 1);
      });
      if ((entry.crumbs || []).length > 0) renderBreadcrumbRoute(false);
      if (entry.circle) clearCircleFromMaps(false, true);
      if ((entry.geoms || []).length > 0) {
        const gIds = entry.geoms.map(function (g) { return g.id; });
        tac.tacticalGeoms = tac.tacticalGeoms.filter(function (g) { return !gIds.includes(g.id); });
        renderTacticalGeomsOnMaps();
        if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
      }
      if ((entry.flags || []).length > 0) {
        const fIds = entry.flags.map(function (f) { return f.id; });
        tac.flags = tac.flags.filter(function (f) { return !fIds.includes(f.id); });
        renderFlagsOnMaps(false);
      }
      if ((entry.texts || []).length > 0) {
        const tIds = entry.texts.map(function (t) { return t.id; });
        tac.mapTexts = tac.mapTexts.filter(function (t) { return !tIds.includes(t.id); });
        renderMapTextsOnMaps(false);
      }
      if (Array.isArray(entry.trail) && entry.trail.length >= 2) {
        tac.myTrailCoords = [];
        renderTrailsOnMaps(false);
      }
      if (Array.isArray(entry.traces) && entry.traces.length > 0) {
        const trIds = entry.traces.map(function (t) { return t.id; });
        tac.terrainTraces = tac.terrainTraces.filter(function (t) { return !trIds.includes(t.id); });
        renderTerrainTracesOnMaps(false);
      }
      if (Array.isArray(entry.wasps) && entry.wasps.length > 0) {
        entry.wasps.forEach(function (w) { removeWaspMarkerById(w.id, true); });
        if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: serializeWaspItems() });
      }
      tac.undoHistory.push(entry);
      showToast("Exclusão refeita.");
    } else if (entry.type === "clear_snapshot") {
      tac.pins.forEach(function (p) { p.markers.forEach(function (i) { i.marker.remove(); }); });
      tac.pins = [];
      tac.drawStrokes = [];
      tac.breadcrumbs = []; tac.activeCrumbIndex = -1;
      clearCrumbMarkers();
      tac.tacticalGeoms = [];
      renderTacticalGeomsOnMaps();
      if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: [] });
      tac.flags = [];
      renderFlagsOnMaps(false);
      tac.mapTexts = [];
      renderMapTextsOnMaps(false);
      tac.myTrailCoords = [];
      renderTrailsOnMaps(false);
      tac.terrainTraces = [];
      tac.activeTraceId = null;
      renderTerrainTracesOnMaps(false);
      tac.floorplans = [];
      tac.activeFloorplanId = null;
      tac.editingFloorplanId = null;
      renderFloorplansOnMaps(false);
      (tac.waspItems || []).forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
      tac.waspItems = [];
      saveWaspsToStorage();
      syncWaspHudBar();
      if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: [] });
      clearCircleFromMaps(false, true);
      tac.rulerCoords = [];
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", [], "#22C55E", true, null, "ruler");
      renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", [], "#38BDF8", false);
      renderFreehandStrokes(false);
      tac.undoHistory.push(entry);
      showToast("Limpeza do mapa refeita.");
    }
    refreshLeftControls();
    renderEdgeIndicators();
  }

  /* =====================================================================
     FOTO + CANETA TELESTRATION
     ===================================================================== */
  function loadImageToCanvas(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      const img = new Image();
      img.onload = function () {
        const c = document.getElementById("azPhotoTelestrateCanvas");
        if (!c) return;
        const sc = Math.min(420 / img.width, 260 / img.height);
        c.width = Math.round(img.width * sc);
        c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        c.style.display = "block";
        tac.hasTelestrationBase = true;
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  (function () {
    const c = document.getElementById("azPhotoTelestrateCanvas");
    if (!c) return;
    let down = false;
    c.addEventListener("pointerdown", function (e) {
      down = true;
      const r = c.getBoundingClientRect();
      const ctx = c.getContext("2d");
      ctx.strokeStyle = getColorHex(tac.myColorId); ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo((e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height));
    });
    c.addEventListener("pointermove", function (e) {
      if (!down) return;
      const r = c.getBoundingClientRect();
      const ctx = c.getContext("2d");
      ctx.lineTo((e.clientX - r.left) * (c.width / r.width), (e.clientY - r.top) * (c.height / r.height));
      ctx.stroke();
    });
    c.addEventListener("pointerup", function () { down = false; });
    c.addEventListener("pointercancel", function () { down = false; });
  })();

  function openPhotoModal(coords, flagRef) {
    tac.photoTargetFlag = flagRef || null;
    tac.hasTelestrationBase = false;
    document.getElementById("azPhotoTelestrateCanvas").style.display = "none";
    document.getElementById("azPhotoCaptionInput").value = flagRef && flagRef.photoCaption ? flagRef.photoCaption : "";
    const cInp = document.getElementById("azPhotoCoordInput");
    if (flagRef) cInp.value = `${flagRef.lat.toFixed(6)}, ${flagRef.lng.toFixed(6)}`;
    else if (coords) cInp.value = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    else if (tac.myPos) cInp.value = `${tac.myPos.lat.toFixed(6)}, ${tac.myPos.lng.toFixed(6)}`;
    else cInp.value = "";
    document.getElementById("azPhotoPinModal").classList.add("is-open");
  }

  /* =====================================================================
     MAPA, CANETA, BORRACHA & MIGALHAS DE PÃO
     ===================================================================== */
  function rehydrateAllMapLayers(mapInst) {
    if (!mapInst || !canDrawOnMap(mapInst)) return;
    try {
      if (tac.satMode) applySatelliteLayer(mapInst, true);
      tac.pins.forEach(function (p) { attachPinToMap(p, mapInst); });
      Object.values(tac.teammates).forEach(function (m) { renderMateOnMap(m, mapInst); });
      if (tac.breadcrumbs.length > 0) renderBreadcrumbRoute(true);
      if (tac.flags.length > 0) renderFlagsOnMaps(true);
      if (tac.mapTexts && tac.mapTexts.length > 0) renderMapTextsOnMaps(true);
      restoreSavedPinsFromStorage();
      if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
      restoreDrawStrokesFromStorage();
      restoreTerrainTracesFromStorage();
      restoreBreadcrumbsFromStorage();
      restoreCircleFromStorage();
      restoreFlagsFromStorage();
      restoreMapTextsFromStorage();
      restoreTacticalGeomsFromStorage();
      restoreFloorplansFromStorage();
      restoreWaspsFromStorage();
      _azApplySavedBaseMode(mapInst);
      if (typeof window.azimuteRefreshK9Routes === "function") {
        window.azimuteRefreshK9Routes();
      }
    } catch (_) {}
  }

  function _azApplySavedBaseMode(targetMap) {
    let m = tac.mapViewMode;
    if (m !== "satelite" && m !== "claro" && m !== "escuro") {
      let saved = "escuro";
      try { if (typeof localStorage !== "undefined") saved = localStorage.getItem("az_map_view_mode") || "escuro"; } catch (_) {}
      m = (saved === "satelite" || saved === "claro" || saved === "escuro") ? saved : "escuro";
      tac.mapViewMode = m;
      tac.satMode = (m === "satelite");
    }
    applySatelliteLayer(targetMap, m === "satelite");
    applyClaroOsmLayer(targetMap, m === "claro");
    applyWazeDarkLayer(targetMap, m === "escuro");
    if (m === "satelite") {
      applyHybridSatVectorStyling(targetMap, true);
    } else if (m === "escuro" && typeof window._azEnhanceMapReadability === "function") {
      window._azEnhanceMapReadability(targetMap);
    } else {
      applyHybridSatVectorStyling(targetMap, false);
    }
    const satBtn = document.getElementById("azSatToggleBtn");
    if (satBtn) satBtn.classList.toggle("is-active", m !== "escuro");
    const satTile = document.getElementById("azGridSatTile");
    if (satTile) satTile.classList.toggle("is-on", tac.satMode);
  }

  function registerCapturedMap(mapInst) {
    if (!mapInst || typeof mapInst.unproject !== "function" || typeof mapInst.getContainer !== "function") return;
    const container = mapInst.getContainer();
    if (container && container.id === "azRadarMiniMap") return;
    if (!tac.maps.includes(mapInst)) {
      tac.maps.push(mapInst);
      bindSingleMap(mapInst);
      if (!mapInst._azStyleRehydrateBound && typeof mapInst.on === "function") {
        mapInst._azStyleRehydrateBound = true;
        mapInst.on("style.load", function () { rehydrateAllMapLayers(mapInst); });
      }
      rehydrateAllMapLayers(mapInst);
      if (!mapInst._azTraceClickBound) {
        mapInst._azTraceClickBound = true;
        mapInst.on("click", function (e) {
          if (tac.drawActive || tac.eraserActive || tac.rulerActive || tac.crumbRouteActive || tac.toolMode) return;
          const trcLayers = ["az-trc-escada-base", "az-trc-escada-steps", "az-trc-beco-bg", "az-trc-beco-dash", "az-trc-cerca-base", "az-trc-cerca-posts", "az-trc-barricada-bg", "az-trc-barricada-top"].filter(function (lid) { return Boolean(mapInst.getLayer(lid)); });
          if (trcLayers.length > 0) {
            const feats = mapInst.queryRenderedFeatures(e.point, { layers: trcLayers });
            if (feats && feats.length > 0 && feats[0].properties && feats[0].properties.id) {
              const trcId = feats[0].properties.id;
              const trc = (tac.terrainTraces || []).find(function (x) { return x.id === trcId; });
              if (trc) {
                if (typeof openTraceDetailModal === "function") {
                  openTraceDetailModal(trc);
                } else {
                  tac.activeTraceId = tac.activeTraceId === trc.id ? null : trc.id;
                  renderTerrainTracesOnMaps(true);
                  showToast(`${trc.label} • ${trc.distanceM}m (${tac.activeTraceId ? "vértices liberados" : "edição fechada"})`);
                }
                return;
              }
            }
          }
          // Toque em traço existente da Caneta -> Popover de espessura/cor/exclusão
          if (Array.isArray(tac.drawStrokes) && tac.drawStrokes.length > 0 && e.point) {
            let hitStroke = null;
            if (mapInst.getLayer("az-tac-draw-line")) {
              const sFeats = mapInst.queryRenderedFeatures(e.point, { layers: ["az-tac-draw-line"] });
              if (sFeats && sFeats.length > 0 && sFeats[0].properties && sFeats[0].properties.id) {
                hitStroke = tac.drawStrokes.find(function (s) { return s && s.id === sFeats[0].properties.id; }) || null;
              }
            }
            if (!hitStroke) {
              const sx = e.point.x, sy = e.point.y;
              const distSeg = function (px, py, x1, y1, x2, y2) {
                const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
                const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
                return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
              };
              let bestD = 16;
              tac.drawStrokes.forEach(function (s) {
                const cs = Array.isArray(s) ? s : (s && s.coords) || [];
                for (let i = 0; i < cs.length; i++) {
                  const p1 = mapInst.project(cs[i]);
                  const dPt = Math.hypot(p1.x - sx, p1.y - sy);
                  if (dPt < bestD) { bestD = dPt; hitStroke = s; }
                  if (i > 0) {
                    const p0 = mapInst.project(cs[i - 1]);
                    const dS = distSeg(sx, sy, p0.x, p0.y, p1.x, p1.y);
                    if (dS < bestD) { bestD = dS; hitStroke = s; }
                  }
                }
              });
            }
            if (hitStroke && typeof openStrokeEditPopover === "function") {
              openStrokeEditPopover(hitStroke);
              return;
            }
          }
          const pop = document.getElementById("azStrokeEditPopover");
          if (pop && pop.classList.contains("is-open")) {
            pop.classList.remove("is-open");
            tac.editingStrokeId = null;
          }
        });
      }
    }
  }

  function scanAndCaptureExistingMaps() {
    if (window.azGeoMap && typeof window.azGeoMap.unproject === "function" && typeof window.azGeoMap.getCanvas === "function") {
      registerCapturedMap(window.azGeoMap);
      return;
    }
    if (tac.maps.length > 0) return;
    for (const k of Object.keys(window)) {
      if (k === "azRadarMap" || k === "azRadarMiniMap") continue;
      try {
        const v = window[k];
        if (v && typeof v === "object" && typeof v.unproject === "function" && typeof v.getCanvas === "function") registerCapturedMap(v);
      } catch (_) {}
    }
  }

  window.addEventListener("az:map-style-load", function (ev) {
    const m = (ev && ev.detail && ev.detail.map) || getActiveMap();
    if (m) {
      registerCapturedMap(m);
      rehydrateAllMapLayers(m);
    }
  });
  if (window.AzRuntime && window.AzRuntime.events) {
    window.AzRuntime.events.on("map:core_ready", function (ev) {
      if (ev && ev.map) registerCapturedMap(ev.map);
    });
  }

  function getActiveMap() { return tac.maps[0] || null; }

  function bindSingleMap(map) {
    if (!map || map._azMapBound) return;
    map._azMapBound = true;
    const container = map.getContainer();

    let holdTimer = null, holdReady = false, sx = 0, sy = 0, downLngLat = null, isFreeDrawing = false, isErasing = false;
    let pendingTextPick = null;
    let drawRafPending = 0;
    const activePointers = new Set();
    const cancelHold = function () {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      holdReady = false;
    };
    map._azResetPointers = function () {
      if (isFreeDrawing) finishFreeStroke();
      if (window.AzDrawCanvas && typeof window.AzDrawCanvas.end === "function") {
        window.AzDrawCanvas.end();
      }
      activePointers.clear();
      pendingTextPick = null;
      isFreeDrawing = false;
      isErasing = false;
      if (drawRafPending) {
        cancelAnimationFrame(drawRafPending);
        drawRafPending = 0;
      }
      cancelHold();
    };
    const capturePointerSafe = function (pid) {
      try {
        if (typeof container.setPointerCapture === "function") container.setPointerCapture(pid);
      } catch (_) {}
    };
    const releasePointerSafe = function (pid) {
      try {
        if (typeof container.releasePointerCapture === "function" && container.hasPointerCapture && container.hasPointerCapture(pid)) {
          container.releasePointerCapture(pid);
        }
      } catch (_) {}
    };
    const finishFreeStroke = function () {
      if (!isFreeDrawing) return;
      isFreeDrawing = false;
      if (window.AzDrawCanvas && typeof window.AzDrawCanvas.end === "function") {
        window.AzDrawCanvas.end();
      }
      if (drawRafPending) {
        cancelAnimationFrame(drawRafPending);
        drawRafPending = 0;
      }
      if (tac.drawStrokes.length > 0) {
        const lastStk = tac.drawStrokes[tac.drawStrokes.length - 1];
        pushUndoAction({ type: "stroke", stroke: lastStk });
      }
      renderFreehandStrokes(false);
    };
    syncMapToolInteractionLock(map);

    container.addEventListener("touchstart", function (ev) {
      if (ev.touches && ev.touches.length > 1) {
        cancelHold();
        return;
      }
      if (ev.touches && ev.touches.length === 1 && isAnyCanvasInputToolArmed()) {
        const tgt = ev.target;
        const onHandleOrPin = tgt && tgt.closest && tgt.closest(".az-fp-handle, .az-geom-handle, .az-trace-mid-handle, .maplibregl-popup, .az-tac-pin, .az-crumb-pin, .az-flag-pin, .az-map-text-pin, .az-wasp-pin");
        if (!onHandleOrPin) ev.stopPropagation();
      }
    }, { passive: true, capture: true });
    container.addEventListener("touchmove", function (ev) {
      if (ev.touches && ev.touches.length === 1 && (isFreeDrawing || isErasing || pendingTextPick || isFreeDrawOrEraseToolArmed())) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    }, { passive: false, capture: true });
    container.addEventListener("contextmenu", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      const rect = container.getBoundingClientRect();
      const ll = map.unproject([ev.clientX - rect.left, ev.clientY - rect.top]);
      if (!ll || !Number.isFinite(ll.lat) || !Number.isFinite(ll.lng)) return;
      tac.wheelMode = "new_press";
      tac.pendingPinCoords = { lng: ll.lng, lat: ll.lat };
      window._azRadialHoldAuthorized = true;
      openRadialWheelAt(ev.clientX, ev.clientY, "new_press");
      setTimeout(function () { window._azRadialHoldAuthorized = false; }, 120);
    });
    if (typeof map.on === "function") {
      map.on("zoomstart", cancelHold);
      map.on("rotatestart", cancelHold);
      let _edgeRaf = 0;
      let _lastEdgeTs = 0;
      map.on("move", function () {
        const hasTargets = Boolean(
          (tac.teammates && Object.keys(tac.teammates).length > 0) ||
          (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0)
        );
        if (!hasTargets && !_lastEdgeSig) return;
        const nowTs = Date.now();
        if (_edgeRaf || nowTs - _lastEdgeTs < 220) return;
        _edgeRaf = requestAnimationFrame(function () {
          _edgeRaf = 0;
          _lastEdgeTs = Date.now();
          renderEdgeIndicators();
        });
      });
    }

    container.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (ev.isPrimary !== false && !isFreeDrawing && !isErasing) {
        activePointers.clear();
      }
      activePointers.add(ev.pointerId);
      if (activePointers.size > 1 || ev.isPrimary === false) {
        cancelHold();
        return;
      }
      const r = container.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const py = ev.clientY - r.top;
      const ll = map.unproject([px, py]);
      if (ev.target && ev.target.closest && ev.target.closest(".az-fp-handle, .az-geom-handle, .az-trace-mid-handle, .maplibregl-popup")) return;

      // Borracha ativa: apaga o que estiver sob o dedo
      if (tac.eraserActive) {
        ev.preventDefault();
        ev.stopPropagation();
        capturePointerSafe(ev.pointerId);
        isErasing = true;
        eraseAtMapPoint(map, px, py, ll);
        return;
      }

      // Caneta livre: inicia novo traço separado na cor e grossura selecionadas (mesmo sobre marcadores)
      if (tac.drawActive && ll) {
        ev.preventDefault();
        ev.stopPropagation();
        capturePointerSafe(ev.pointerId);
        document.getElementById("azRadialWheel").classList.remove("is-open");
        isFreeDrawing = true;
        const wPx = Math.max(2, Math.min(16, Number(tac.penWidth) || 4));
        const initCoords = [[ll.lng, ll.lat], [ll.lng + 1e-6, ll.lat]];
        initCoords._azSeededTwo = true;
        const strokeCol = tac.activeDrawColor || getColorHex(tac.myColorId);
        tac.drawStrokes.push({
          id: "stk_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
          coords: initCoords,
          color: strokeCol,
          width: wPx,
          strokeWidth: wPx,
          updatedAt: Date.now()
        });
        if (window.AzDrawCanvas && typeof window.AzDrawCanvas.begin === "function") {
          const rDown = container.getBoundingClientRect();
          window.AzDrawCanvas.begin(container, {
            x: ev.clientX - rDown.left,
            y: ev.clientY - rDown.top,
            color: resolveSmartDisplayColor(strokeCol, "stroke"),
            width: wPx
          });
        } else {
          renderFreehandStrokes(false, true);
        }
        return;
      }

      if (ev.target && ev.target.closest && ev.target.closest(".az-tac-pin, .az-crumb-pin, .az-flag-pin, .az-map-text-pin, .az-wasp-pin")) return;
      document.getElementById("azRadialWheel").classList.remove("is-open");
      if (!ll) return;

      if (tac.toolMode === "text_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        capturePointerSafe(ev.pointerId);
        pendingTextPick = { ll: { lat: ll.lat, lng: ll.lng }, x: ev.clientX, y: ev.clientY, pointerId: ev.pointerId };
        return;
      }

      if (tac.toolMode && tac.toolMode.startsWith("trace_")) {
        ev.preventDefault();
        ev.stopPropagation();
        const kind = tac.toolMode.slice(6);
        const meta = TERRAIN_TRACE_META[kind] || TERRAIN_TRACE_META.beco;
        let trc = tac.activeTraceId ? (tac.terrainTraces || []).find(function (t) { return t.id === tac.activeTraceId; }) : null;
        if (!trc || trc.kind !== kind) {
          tac.traceCounter = (tac.traceCounter || 0) + 1;
          const nowTrc = Date.now();
          trc = {
            id: "trc_" + nowTrc + "_" + tac.traceCounter,
            kind: kind,
            label: meta.prefix + " " + tac.traceCounter,
            coords: [[ll.lng, ll.lat]],
            distanceM: 0,
            color: tac.activeDrawColor || meta.defaultCol || getColorHex(tac.myColorId),
            width: Math.max(3, Math.min(16, Number(tac.penWidth) || meta.defaultWidth || 5)),
            tags: [],
            notes: "",
            updatedAt: nowTrc
          };
          tac.terrainTraces.push(trc);
          tac.activeTraceId = trc.id;
          pushUndoAction({ type: "trace", trace: cloneTacData(trc) });
        } else {
          trc.coords.push([ll.lng, ll.lat]);
          trc.updatedAt = Date.now();
        }
        renderTerrainTracesOnMaps(false);
        refreshLeftControls();
        showToast(`${trc.label}: ${trc.coords.length} pts • ${trc.distanceM}m (toque FINALIZAR p/ concluir)`);
        return;
      }

      // Desenhar Rota (Migalhas de Pão)
      if (tac.crumbRouteActive) {
        ev.preventDefault();
        ev.stopPropagation();
        const crumbObj = { lng: ll.lng, lat: ll.lat };
        tac.breadcrumbs.push(crumbObj);
        pushUndoAction({ type: "crumb", crumb: crumbObj });
        renderBreadcrumbRoute(false);
        showToast(`Migalha M${tac.breadcrumbs.length} marcada`);
        return;
      }

      if (tac.toolMode === "flag_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.toolMode = null;
        tac.flagCounter = (tac.flagCounter || 0) + 1;
        const nowFlagPick = Date.now();
        const newFlag = {
          id: "flag_" + nowFlagPick,
          label: "BANDEIRA " + tac.flagCounter,
          lat: ll.lat,
          lng: ll.lng,
          radiusM: 45,
          color: getColorHex(tac.myColorId),
          updatedAt: nowFlagPick
        };
        tac.flags.push(newFlag);
        pushUndoAction({ type: "flag", flag: newFlag });
        renderFlagsOnMaps(false);
        refreshLeftControls();
        showToast(`${newFlag.label} fixada (vibra ao passar em ${newFlag.radiusM}m).`);
        return;
      }

      if (tac.toolMode === "grg_home_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.toolMode = null;
        refreshLeftControls();
        if (!tac.grgConfig) {
          showToast("Gere uma grade GRG primeiro.");
          return;
        }
        const pickedCode = findGrgCodeAtLatLng(tac.grgConfig, ll.lat, ll.lng);
        if (!pickedCode) {
          showToast("Toque dentro de um quadrante da grade GRG.");
          return;
        }
        tac.grgHomeCode = pickedCode;
        localStorage.setItem("az_tac_grg_home", pickedCode);
        renderGrgGridOnMaps(tac.grgConfig);
        if (tac.roomCode) broadcastPacket({ kind: "grg_sync", cfg: tac.grgConfig, homeCode: tac.grgHomeCode });
        showToast(`Quadrante ${pickedCode} definido como CASA (DENTRO DO LOCAL).`);
        return;
      }

      if (tac.toolMode === "pin_edit" || tac.toolMode === "vtr_pin") {
        ev.preventDefault();
        ev.stopPropagation();
        const defType = tac.toolMode === "vtr_pin" ? "vtr" : "custom";
        tac.toolMode = null;
        refreshLeftControls();
        openPinEditorModal(null, { lng: ll.lng, lat: ll.lat }, defType);
        return;
      }
      if (tac.toolMode === "wasp_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.waspCounter = (tac.waspCounter || 0) + 1;
        const wCode = "W" + tac.waspCounter;
        const createdWasp = {
          id: "wasp_" + Date.now() + "_" + tac.waspCounter,
          code: wCode,
          lat: ll.lat,
          lng: ll.lng,
          state: "pending",
          note: "",
          qra: tac.myQra || "OP",
          updatedAtStr: formatWaspStampNow(),
          updatedAt: Date.now(),
          floorplanId: tac.activeFloorplanId || ""
        };
        upsertWaspMarker(createdWasp, false);
        pushUndoAction({ type: "wasp_add", wasp: cloneTacData(createdWasp) });
        refreshLeftControls();
        vibratePattern(30);
        showToast(`${wCode} marcado (1 toque muda status • lápis abre nota).`);
        return;
      }
      if (tac.toolMode === "bloodhound_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.toolMode = null;
        refreshLeftControls();
        setBloodhoundTarget({
          type: "point",
          id: "bh_" + Date.now(),
          label: `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`,
          lat: ll.lat,
          lng: ll.lng
        });
        showToast("K9 travado no ponto.");
        return;
      }
      if (tac.toolMode === "gpe") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.toolMode = null;
        refreshLeftControls();
        upsertTacticalPin({ id: "gpe_" + Date.now(), type: "gpe", label: "[PRIO] PRIORIDADE", rawTitle: "PRIORIDADE", colorHex: getColorHex(tac.myColorId), lng: ll.lng, lat: ll.lat }, false);
        return;
      }
      if (tac.toolMode === "circle_pick") {
        ev.preventDefault();
        ev.stopPropagation();
        tac.toolMode = null;
        refreshLeftControls();
        renderCircleOnMaps(ll.lng, ll.lat, tac.circleRadius, false);
        document.getElementById("azCircleRadiusPad").classList.add("is-open");
        return;
      }
      if (tac.rulerActive) {
        ev.preventDefault();
        ev.stopPropagation();
        const rPt = [ll.lng, ll.lat];
        tac.rulerCoords.push(rPt);
        pushUndoAction({ type: "ruler_pt", coord: rPt });
        if (tac.rulerCoords.length >= 2) {
          let total = 0;
          for (let i = 1; i < tac.rulerCoords.length; i++) {
            total += calcDistAndBearing(tac.rulerCoords[i - 1][1], tac.rulerCoords[i - 1][0], tac.rulerCoords[i][1], tac.rulerCoords[i][0]).dist;
          }
          renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", tac.rulerCoords, "#22C55E", true, `RÉGUA: ${formatDistance(total)}`, "ruler");
        } else {
          refreshLeftControls();
          showToast("Régua: Ponto 1 fixado.");
        }
        return;
      }

      holdReady = false;
      sx = ev.clientX; sy = ev.clientY; downLngLat = ll;
      const clientXSnap = ev.clientX;
      const clientYSnap = ev.clientY;
      holdTimer = setTimeout(function () {
        holdTimer = null;
        if (activePointers.size > 1) return;
        holdReady = true;
        vibratePattern(40);
        tac.wheelMode = "new_press";
        tac.pendingPinCoords = { lng: downLngLat.lng, lat: downLngLat.lat };
        window._azRadialHoldAuthorized = true;
        openRadialWheelAt(clientXSnap, clientYSnap, "new_press");
        if (window.AzRadialGesture && typeof window.AzRadialGesture.startDrag === "function") {
          window.AzRadialGesture.startDrag(downLngLat.lat, downLngLat.lng);
        }
        setTimeout(function () { window._azRadialHoldAuthorized = false; }, 120);
      }, 1500);
    }, true);

    container.addEventListener("pointermove", function (ev) {
      if (pendingTextPick && ev.pointerId === pendingTextPick.pointerId) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      if (isErasing && tac.eraserActive) {
        ev.preventDefault();
        ev.stopPropagation();
        const r = container.getBoundingClientRect();
        const px = ev.clientX - r.left;
        const py = ev.clientY - r.top;
        eraseAtMapPoint(map, px, py, map.unproject([px, py]));
        return;
      }
      if (isFreeDrawing && tac.drawActive) {
        ev.preventDefault();
        ev.stopPropagation();
        const r = container.getBoundingClientRect();
        const ll = map.unproject([ev.clientX - r.left, ev.clientY - r.top]);
        if (ll && tac.drawStrokes.length > 0) {
          const curStroke = tac.drawStrokes[tac.drawStrokes.length - 1];
          const pts = Array.isArray(curStroke) ? curStroke : (curStroke && Array.isArray(curStroke.coords) ? curStroke.coords : null);
          if (pts) {
            if (pts._azSeededTwo && pts.length === 2) {
              pts[1] = [ll.lng, ll.lat];
              pts._azSeededTwo = false;
            } else {
              const lastPt = pts[pts.length - 1];
              if (!lastPt || Math.abs(lastPt[0] - ll.lng) > 1e-7 || Math.abs(lastPt[1] - ll.lat) > 1e-7) {
                pts.push([ll.lng, ll.lat]);
              }
            }
          }
          if (window.AzDrawCanvas && typeof window.AzDrawCanvas.addPoint === "function") {
            window.AzDrawCanvas.addPoint(ev.clientX - r.left, ev.clientY - r.top);
          } else if (!drawRafPending) {
            drawRafPending = requestAnimationFrame(function () {
              drawRafPending = 0;
              if (isFreeDrawing) renderFreehandStrokes(false, true);
            });
          }
        }
        return;
      }
      if (holdReady && window.AzRadialGesture && typeof window.AzRadialGesture.updatePointer === "function") {
        ev.preventDefault();
        ev.stopPropagation();
        window.AzRadialGesture.updatePointer(ev.clientX, ev.clientY);
        return;
      }
      if (activePointers.size > 1 || (holdTimer && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 20)) {
        cancelHold();
      }
    }, true);

    container.addEventListener("pointerup", function (ev) {
      activePointers.delete(ev.pointerId);
      releasePointerSafe(ev.pointerId);
      if (pendingTextPick && ev.pointerId === pendingTextPick.pointerId) {
        ev.preventDefault();
        ev.stopPropagation();
        const pick = pendingTextPick;
        pendingTextPick = null;
        tac.toolMode = null;
        refreshLeftControls();
        requestAnimationFrame(function () {
          openMapTextComposer(pick.ll, pick.x, pick.y, null);
        });
        return;
      }
      if (isErasing) { isErasing = false; return; }
      if (isFreeDrawing) {
        ev.preventDefault();
        ev.stopPropagation();
        finishFreeStroke();
        return;
      }
      if (holdReady && window.AzRadialGesture && typeof window.AzRadialGesture.endPointer === "function") {
        ev.preventDefault();
        ev.stopPropagation();
        window.AzRadialGesture.endPointer();
        holdReady = false;
        return;
      }
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (activePointers.size > 0) { holdReady = false; return; }
      holdReady = false;
    }, true);

    container.addEventListener("pointercancel", function (ev) {
      activePointers.delete(ev.pointerId);
      releasePointerSafe(ev.pointerId);
      if (pendingTextPick && ev.pointerId === pendingTextPick.pointerId) {
        pendingTextPick = null;
      }
      isErasing = false;
      if (isFreeDrawing) finishFreeStroke();
      cancelHold();
    }, true);
    window.addEventListener("pointerup", function (ev) { activePointers.delete(ev.pointerId); }, true);
    window.addEventListener("pointercancel", function (ev) { activePointers.delete(ev.pointerId); }, true);
    window.addEventListener("blur", function () { activePointers.clear(); }, false);
    container.addEventListener("lostpointercapture", function (ev) {
      activePointers.delete(ev.pointerId);
      if (isFreeDrawing) finishFreeStroke();
      if (isErasing) isErasing = false;
    });
    container.addEventListener("touchend", function (ev) {
      if (ev.touches && ev.touches.length === 0) activePointers.clear();
    }, { passive: true, capture: true });
  }

  function renderPinLocationInfo(locEl, addressStr, unitStr, loading) {
    if (!locEl) return;
    const addr = String(addressStr || "").trim();
    const unit = String(unitStr || "").trim();
    if (!addr && !unit && !loading) {
      locEl.innerHTML = "";
      locEl.style.display = "none";
      return;
    }
    const addrHtml = addr
      ? `<span class="az-pin-loc-addr">${escapeHtml(addr)}</span>`
      : (loading ? `<span class="az-pin-loc-addr" style="color:#9E9A8F;">Localizando rua e bairro...</span>` : "");
    const unitHtml = unit ? `<span class="az-pin-loc-unit">${escapeHtml(unit)}</span>` : "";
    locEl.innerHTML = addrHtml + unitHtml;
    locEl.style.display = (addrHtml || unitHtml) ? "flex" : "none";
  }

  function resolvePinUnitLabel(addressText, cityText, lat, lng) {
    if (typeof window.azResolveTerritoryBadge === "function") {
      try {
        const res = window.azResolveTerritoryBadge(addressText || "", cityText || "", lat, lng);
        if (res && res.label) return res.label;
      } catch (_) {}
    }
    return "";
  }

  function findClosestPointFromList(list, lat, lng) {
    if (!Array.isArray(list) || !list.length || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    let best = null;
    let bestD = Infinity;
    list.forEach(function (it) {
      const la = Number(it.lat);
      const ln = Number(it.lon !== undefined ? it.lon : it.lng);
      if (!Number.isFinite(la) || !Number.isFinite(ln)) return;
      const d = calcDistAndBearing(lat, lng, la, ln).dist;
      if (d < bestD) {
        bestD = d;
        best = Object.assign({}, it, { distM: d });
      }
    });
    return best;
  }

  function findClosestFuelStation(cityHint, suburbHint, lat, lng) {
    const arr = Array.isArray(window.AZIMUTE_PRIME_POSTOS) ? window.AZIMUTE_PRIME_POSTOS : [];
    if (!arr.length) return null;
    const norm = function (s) {
      return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    };
    const cNorm = norm(cityHint || "belo horizonte");
    const sNorm = norm(suburbHint || "");
    const inCity = arr.filter(function (p) { return norm(p.cidade) === cNorm; });
    const pool = inCity.length ? inCity : arr;
    const inSuburb = sNorm ? pool.filter(function (p) { return norm(p.bairro).includes(sNorm) || sNorm.includes(norm(p.bairro)); }) : [];
    const pick = inSuburb[0] || pool[0];
    if (!pick) return null;
    return `${pick.nomeFantasia || pick.razaoSocial} (${pick.bandeira || "Posto"}) — ${pick.enderecoCompleto || ""}, ${pick.bairro || ""}`;
  }

  function renderPinDetailsBox(pinObj) {
    const box = document.getElementById("azPhotoViewerDetailsBox");
    if (!box || !pinObj) return;
    const latNum = Number(pinObj.lat);
    const lngNum = Number(pinObj.lng);
    const addr = String(pinObj._resolvedAddress || pinObj.endereco || "").trim() || "Aguardando endereço";
    const popName = String(pinObj._resolvedPopular || pinObj.nomePopular || "").trim();
    const cityName = String(pinObj._resolvedCity || "").trim();
    const unitLabel = String(pinObj._resolvedUnit || resolvePinUnitLabel(addr, cityName, latNum, lngNum) || "Batalhão / Cia não identificado").trim();

    const ds = typeof window.azimuteGetGeoDatasets === "function" ? (window.azimuteGetGeoDatasets() || {}) : {};
    const unidadesList = (ds.unidades && ds.unidades.length)
      ? ds.unidades
      : (typeof AZIMUTE_UNIDADES_POLICIAIS !== "undefined" ? AZIMUTE_UNIDADES_POLICIAIS : []);
    const deplansList = (ds.deplans && ds.deplans.length)
      ? ds.deplans
      : (Array.isArray(unidadesList) ? unidadesList.filter(function (u) { return /deplan|delegacia|dp\b/i.test(String(u.nome || u.name || "")); }) : []);

    const nearUnit = findClosestPointFromList(unidadesList, latNum, lngNum);
    const nearDeplan = findClosestPointFromList(deplansList, latNum, lngNum);
    const nearFuel = findClosestFuelStation(cityName, pinObj._resolvedSuburb || "", latNum, lngNum);

    const rows = [
      `<div><strong style="color:#C5A869;">Batalhão / Cia:</strong> ${escapeHtml(unitLabel)}</div>`,
      `<div><strong style="color:#C5A869;">Local / Bairro:</strong> ${escapeHtml(addr)}${popName ? ` (${escapeHtml(popName)})` : ""}</div>`,
      `<div><strong style="color:#C5A869;">Limite de área:</strong> ${escapeHtml(cityName || "RMBH / MG")} • ${escapeHtml(unitLabel)}</div>`,
      nearUnit
        ? `<div><strong style="color:#C5A869;">Unidade mais próxima:</strong> ${escapeHtml(nearUnit.nome || nearUnit.name)} (${formatDistance(nearUnit.distM)})</div>`
        : `<div><strong style="color:#C5A869;">Unidade mais próxima:</strong> Não disponível offline</div>`,
      nearDeplan
        ? `<div><strong style="color:#C5A869;">Delegacia mais próxima:</strong> ${escapeHtml(nearDeplan.nome || nearDeplan.name)} (${formatDistance(nearDeplan.distM)})</div>`
        : `<div><strong style="color:#C5A869;">Delegacia mais próxima:</strong> Consultar base Deplan</div>`,
      nearFuel
        ? `<div><strong style="color:#C5A869;">Combustível:</strong> ${escapeHtml(nearFuel)}</div>`
        : `<div><strong style="color:#C5A869;">Combustível:</strong> Base Prime não carregada</div>`
    ];
    box.innerHTML = rows.join("");
  }

  function openPinDetailCard(pinObj) {
    if (!pinObj) return;
    tac.activePin = pinObj;
    const iconEl = document.getElementById("azPhotoViewerIcon");
    const titleEl = document.getElementById("azPhotoViewerTitle");
    const coordsEl = document.getElementById("azPhotoViewerCoords");
    const locEl = document.getElementById("azPhotoViewerLocationInfo");
    const detailsBtn = document.getElementById("azPhotoViewerDetailsBtn");
    const detailsBox = document.getElementById("azPhotoViewerDetailsBox");
    const imgEl = document.getElementById("azPhotoViewerImg");
    const galEl = document.getElementById("azPhotoViewerGallery");
    const obsWrap = document.getElementById("azPhotoViewerObsWrap");
    const capEl = document.getElementById("azPhotoViewerCaption");

    if (detailsBox) {
      detailsBox.style.display = "none";
      detailsBox.innerHTML = "";
    }
    if (detailsBtn) {
      detailsBtn.classList.remove("is-primary");
      detailsBtn.onclick = function () {
        if (!detailsBox) return;
        const open = detailsBox.style.display === "none";
        if (open) {
          renderPinDetailsBox(pinObj);
          detailsBox.style.display = "block";
          detailsBtn.classList.add("is-primary");
        } else {
          detailsBox.style.display = "none";
          detailsBtn.classList.remove("is-primary");
        }
      };
    }

    const smartCol = resolveSmartDisplayColor(pinObj.colorHex || "#C5A869", "pin");
    if (iconEl) iconEl.innerHTML = buildPinCircleIconHtml(pinObj.iconId || "padrao", smartCol, 30);
    if (titleEl) titleEl.textContent = String(pinObj.rawTitle || pinObj.label || "MARCADOR").replace(/^\[FOTO\]\s*/i, "");
    const latNum = Number(pinObj.lat);
    const lngNum = Number(pinObj.lng);
    if (coordsEl) {
      coordsEl.textContent = (Number.isFinite(latNum) && Number.isFinite(lngNum))
        ? `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}`
        : "--";
    }
    if (locEl && Number.isFinite(latNum) && Number.isFinite(lngNum)) {
      const cachedAddr = String(pinObj._resolvedAddress || pinObj.endereco || "").trim();
      const cachedUnit = String(pinObj._resolvedUnit || resolvePinUnitLabel(cachedAddr, "", latNum, lngNum) || "").trim();
      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
      renderPinLocationInfo(locEl, cachedAddr, cachedUnit, !cachedAddr && isOnline);
      if (!cachedAddr && isOnline) {
        const targetId = pinObj.id;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latNum.toFixed(6)}&lon=${lngNum.toFixed(6)}&zoom=18&addressdetails=1&accept-language=pt-BR`)
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (!data || !data.address) {
              if (tac.activePin && tac.activePin.id === targetId) {
                renderPinLocationInfo(locEl, "", cachedUnit, false);
              }
              return;
            }
            const a = data.address;
            const road = a.road || a.pedestrian || a.footway || a.path || "";
            const suburb = a.suburb || a.neighbourhood || a.quarter || "";
            const city = a.city || a.town || a.municipality || "";
            const pop = a.hamlet || a.village || a.residential || "";
            const fullAddr = [road, suburb].filter(Boolean).join(" - ") || [suburb, city].filter(Boolean).join(" - ") || "";
            const unitLabel = resolvePinUnitLabel(`${suburb} ${fullAddr} ${data.display_name || ""}`, city, latNum, lngNum) || cachedUnit;
            pinObj._resolvedAddress = fullAddr;
            pinObj._resolvedSuburb = suburb;
            pinObj._resolvedCity = city;
            pinObj._resolvedPopular = pop;
            pinObj._resolvedUnit = unitLabel;
            if (fullAddr && !pinObj.endereco) pinObj.endereco = fullAddr;
            if (tac.activePin && tac.activePin.id === targetId) {
              renderPinLocationInfo(locEl, fullAddr + (pop ? ` (${pop})` : ""), unitLabel, false);
              if (detailsBox && detailsBox.style.display !== "none") {
                renderPinDetailsBox(pinObj);
              }
            }
          })
          .catch(function () {
            if (tac.activePin && tac.activePin.id === targetId) {
              renderPinLocationInfo(locEl, cachedAddr, cachedUnit, false);
            }
          });
      }
    } else if (locEl) {
      renderPinLocationInfo(locEl, "", "", false);
    }
    const photos = getPinPhotos(pinObj);
    if (imgEl) {
      if (photos.length > 0) {
        imgEl.src = photos[0];
        imgEl.style.display = "block";
      } else {
        imgEl.removeAttribute("src");
        imgEl.style.display = "none";
      }
    }
    if (galEl) {
      if (photos.length > 1) {
        galEl.style.display = "flex";
        galEl.innerHTML = photos.map(function (src, idx) {
          return `<button type="button" data-card-photo-idx="${idx}" style="width:54px;height:36px;padding:0;border-radius:6px;overflow:hidden;border:1.5px solid ${idx === 0 ? "#C5A869" : "#262629"};background:#0D0D0D;flex-shrink:0;cursor:pointer;"><img src="${src}" alt="Foto ${idx + 1}" style="width:100%;height:100%;object-fit:cover;display:block;"></button>`;
        }).join("");
        galEl.querySelectorAll("[data-card-photo-idx]").forEach(function (btn) {
          btn.onclick = function () {
            const idx = parseInt(btn.getAttribute("data-card-photo-idx"), 10);
            if (imgEl && photos[idx]) imgEl.src = photos[idx];
            galEl.querySelectorAll("[data-card-photo-idx]").forEach(function (b2, j) {
              b2.style.borderColor = j === idx ? "#C5A869" : "#262629";
            });
          };
        });
      } else {
        galEl.innerHTML = "";
        galEl.style.display = "none";
      }
    }
    const obs = String(pinObj.observacao || "").trim();
    if (obsWrap && capEl) {
      if (obs) {
        capEl.textContent = obs;
        obsWrap.style.display = "flex";
      } else {
        capEl.textContent = "";
        obsWrap.style.display = "none";
      }
    }
    const modal = document.getElementById("azPhotoViewerModal");
    if (modal) modal.classList.add("is-open");
  }

  function attachPinToMap(pinObj, mapInst) {
    if (!mapInst || !window.maplibregl) return;
    const el = document.createElement("div");
    el.className = "az-tac-pin" + (pinObj.type === "gpe" ? " is-gpe" : pinObj.type === "photo_pin" ? " is-photo-pin" : "") + (pinObj.isGhost ? " is-ghost" : "");
    const initSmartPin = resolveSmartDisplayColor(pinObj.colorHex || "#C5A869", "pin");
    el.style.setProperty("--pin-color", initSmartPin);
    el.style.setProperty("--pin-text-color", getRelativeLuminance(initSmartPin) > 0.42 ? "#0D0D0D" : "#FFFFFF");
    el.innerHTML = buildPinVisualHtml(pinObj, initSmartPin);
    const marker = new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pinObj.lng, pinObj.lat]).addTo(mapInst);
    pinObj.markers.push({ marker: marker, el: el });
    updatePinsCounter();

    function syncDraggedPin(isEnd) {
      const ll = marker.getLngLat();
      if (!ll) return;
      pinObj.lat = ll.lat;
      pinObj.lng = ll.lng;
      pinObj.markers.forEach(function (it) {
        if (it.marker && it.marker !== marker) it.marker.setLngLat([pinObj.lng, pinObj.lat]);
      });
      if (tac.fineTunePin === pinObj) updateRemoteCoordReadout();
      if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === pinObj.id) {
        updateBloodhoundVector();
      }
      if (isEnd) renderEdgeIndicators();
    }
    marker.on("drag", function () { syncDraggedPin(false); });
    marker.on("dragend", function () { syncDraggedPin(true); });

    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (tac.eraserActive && !pinObj.isGhost) {
        deletePinById(pinObj.id);
        return;
      }
      if (pinObj.isGhost) {
        showToast(`Última posição: ${pinObj.lat.toFixed(5)}, ${pinObj.lng.toFixed(5)} • ${pinObj.lastSeenStr || ""}`, 4500);
        return;
      }
      if (window.AzPinsWebMode && window.AzPinsWebMode.active && typeof window.AzPinsWebMode.togglePin === "function") {
        window.AzPinsWebMode.togglePin(pinObj);
        return;
      }
      openPinDetailCard(pinObj);
    });
  }

  function upsertTacticalPin(data, fromSync, skipHistory) {
    scanAndCaptureExistingMaps();
    if (tac.maps.length === 0 || !window.maplibregl) return;
    const ex = tac.pins.find(function (p) { return p.id === data.id; });
    if (ex) {
      Object.assign(ex, data);
      const smartCol = resolveSmartDisplayColor(ex.colorHex || "#C5A869", "pin");
      const smartTxtCol = getRelativeLuminance(smartCol) > 0.42 ? "#0D0D0D" : "#FFFFFF";
      ex.markers.forEach(function (i) {
        i.marker.setLngLat([data.lng, data.lat]);
        if (i.el) {
          i.el.className = "az-tac-pin" + (ex.type === "gpe" ? " is-gpe" : ex.type === "photo_pin" ? " is-photo-pin" : "") + (ex.isGhost ? " is-ghost" : "");
          i.el.style.setProperty("--pin-color", smartCol);
          i.el.style.setProperty("--pin-text-color", smartTxtCol);
          i.el.innerHTML = buildPinVisualHtml(ex, smartCol);
        }
      });
    } else {
      const obj = Object.assign({}, data, { markers: [] });
      tac.maps.forEach(function (m) { attachPinToMap(obj, m); });
      tac.pins.push(obj);
      if (!data.isGhost && !fromSync && !skipHistory) pushUndoAction({ type: "pin", pinId: data.id });
    }
    savePinsToStorage();
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
    refreshLeftControls();
    if (Array.isArray(tac.bloodhoundList)) {
      const bhItem = tac.bloodhoundList.find(function (t) { return t.id === data.id; });
      if (bhItem) {
        bhItem.lat = data.lat;
        bhItem.lng = data.lng;
        if (data.label) bhItem.label = data.label;
      }
    }
    if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === data.id) {
      updateBloodhoundVector();
    }
    renderEdgeIndicators();
    if (fromSync) {
      vibratePattern([180, 90, 180]);
      showToast(`PONTO: ${data.label}`, 3400, data.type === "gpe");
    } else {
      vibratePattern(35);
      broadcastPacket({ kind: "pin", pin: { id: data.id, type: data.type, label: data.label, rawTitle: data.rawTitle, colorHex: data.colorHex, iconId: data.iconId || "padrao", camAngleDeg: data.camAngleDeg || 0, photoUrl: data.photoUrl || "", lng: data.lng, lat: data.lat } });
      showToast(`Marcado: ${data.label}`);
    }
  }

  function removeGhostForUid(uid) {
    if (!uid) return;
    for (let i = tac.pins.length - 1; i >= 0; i--) {
      const p = tac.pins[i];
      if (p && p.isGhost && p.id === "ghost_" + uid) {
        p.markers.forEach(function (it) { it.marker.remove(); });
        tac.pins.splice(i, 1);
      }
    }
  }

  function formatElapsedDurationPt(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    if (s < 60) return s + "s";
    const totalMin = Math.floor(s / 60);
    if (totalMin < 60) {
      const remS = s % 60;
      return remS > 0 ? (totalMin + " min " + remS + "s") : (totalMin + " min");
    }
    const hrs = Math.floor(totalMin / 60);
    const remM = totalMin % 60;
    return remM > 0 ? (hrs + "h " + remM + "min") : (hrs + "h");
  }

  function isLocalNetworkOffline() {
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    } catch (_) {}
    return false;
  }

  function escapeHtmlTac(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function formatTelHrefTac(phone) {
    const clean = String(phone || "").replace(/[^\d+]/g, "");
    return clean.length >= 3 ? ("tel:" + clean) : "";
  }

  function getSignalVisuals(mate) {
    const m = mate || {};
    const ageSec = Math.max(0, Math.round((Date.now() - (m.ts || Date.now())) / 1000));
    if (isLocalNetworkOffline()) {
      return { color: "#EF4444", opacity: "0.15", speed: "0s", offline: true, localOffline: true, ageSec: ageSec, label: "SEM SINAL (SEU APARELHO SEM REDE / MODO AVIÃO)" };
    }
    if (m.offline || m.enlaceFailed || ageSec >= 90) {
      return {
        color: "#EF4444",
        opacity: "0.15",
        speed: "0s",
        offline: true,
        localOffline: false,
        ageSec: ageSec,
        label: m.enlaceFailed ? "SEM SINAL (OFFLINE • SEM RESPOSTA NO ENLACE)" : "SEM SINAL (OFFLINE • SEM REDE / MODO AVIÃO)"
      };
    }
    if (ageSec < 15) return { color: "#4ADE80", opacity: "0.95", speed: "1.1s", offline: false, localOffline: false, ageSec: ageSec, label: "FORTE (3 ONDAS)" };
    if (ageSec < 45) return { color: "#C5A869", opacity: "0.65", speed: "1.7s", offline: false, localOffline: false, ageSec: ageSec, label: "MÉDIO (2 ONDAS)" };
    return { color: "#F59E0B", opacity: "0.38", speed: "2.4s", offline: false, localOffline: false, ageSec: ageSec, label: "FRACO (1 ONDA)" };
  }

  const _mateRotateBoundMaps = typeof WeakSet === "function" ? new WeakSet() : null;
  function getMapInstBearingDeg(mapInst) {
    try {
      if (mapInst && typeof mapInst.getBearing === "function") {
        const b = mapInst.getBearing();
        if (Number.isFinite(b)) return ((b % 360) + 360) % 360;
      }
    } catch (_) {}
    return 0;
  }
  function computeRelativeMateHeading(absHeading, mapInst) {
    const absDeg = Number.isFinite(Number(absHeading)) ? Number(absHeading) : 0;
    const mapBrg = getMapInstBearingDeg(mapInst);
    return ((absDeg - mapBrg) % 360 + 360) % 360;
  }
  function bindMapRotateMateSync(mapInst) {
    if (!mapInst || typeof mapInst.on !== "function" || !_mateRotateBoundMaps) return;
    if (_mateRotateBoundMaps.has(mapInst)) return;
    _mateRotateBoundMaps.add(mapInst);
    let rafId = 0;
    const sched = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
    mapInst.on("rotate", function () {
      if (rafId) return;
      rafId = sched(function () {
        rafId = 0;
        const brg = getMapInstBearingDeg(mapInst);
        const mates = tac && tac.teammates ? Object.values(tac.teammates) : [];
        for (let i = 0; i < mates.length; i++) {
          const m = mates[i];
          if (!m || !Array.isArray(m.markers)) continue;
          for (let j = 0; j < m.markers.length; j++) {
            const mk = m.markers[j];
            if (mk && mk.map === mapInst && mk.el) {
              const absH = Number.isFinite(mk._absHeading) ? mk._absHeading : (typeof m.heading === "number" ? m.heading : 0);
              const rel = ((absH - brg) % 360 + 360) % 360;
              mk.el.style.setProperty("--mate-heading", `${rel.toFixed(1)}deg`);
            }
          }
        }
      });
    });
  }

  function renderMateOnMap(mate, mapInst) {
    if (!mapInst || !window.maplibregl) return;
    removeGhostForUid(mate.uid);
    bindMapRotateMateSync(mapInst);
    const hex = mate.emergency ? "#EF4444" : getColorHex(mate.colorId);
    const heading = typeof mate.heading === "number" ? mate.heading : 0;
    const relHeading = computeRelativeMateHeading(heading, mapInst);
    const sig = getSignalVisuals(mate);
    const shapeId = mate.funcRole ? resolveShapeForFunctionRole(mate.funcRole, mate.shape) : (mate.crewRole ? resolveShapeForFunctionRole(mate.crewRole, mate.shape) : normalizeOperatorShape(mate.shape || "triangulo"));
    const subTag = (mate.subroomName && mate.subroomId && mate.subroomId !== "geral")
      ? String(mate.subroomName).toUpperCase().slice(0, 10)
      : "";
    const isK9 = isUidTrackedByBloodhound(mate.uid);
    const baseStatus = mate.emergency ? "PRIORIDADE SOCORRO" : (mate.status || "EM PATRULHA");
    const rawEffStatus = isLatLngInGrgHome(mate.lat, mate.lng) && !mate.emergency ? "DENTRO DO LOCAL" : baseStatus;
    const effStatus = sig.offline && !mate.emergency ? (rawEffStatus === "EM PATRULHA" ? "SEM SINAL" : (rawEffStatus + " • OFF")) : rawEffStatus;
    const showPill = Boolean(mate.emergency || sig.offline || (rawEffStatus && rawEffStatus !== "EM PATRULHA"));
    const shapeSvgHtml = buildOperatorShapeSvg(shapeId, hex, 28, 0, { emergency: Boolean(mate.emergency) });
    const visualSig = [
      hex, Math.round(heading), sig.color, sig.opacity, sig.speed,
      effStatus, showPill ? 1 : 0, subTag, isK9 ? 1 : 0,
      (sig.offline && !mate.emergency) ? 1 : 0, mate.emergency ? 1 : 0, shapeId
    ].join("|");
    let ex = mate.markers.find(function (i) { return i.map === mapInst; });
    const formatMateLabel = function (mt) {
      const rawQ = String((mt && mt.qra) || "OPERADOR").replace(/_/g, " - ").replace(/\s*-\s*/g, " - ").trim().toUpperCase();
      if (rawQ.indexOf(" - ") >= 0) return rawQ;
      const roleStr = String((mt && (mt.funcRole || mt.crewRole)) || "").replace(/_/g, " ").trim().toUpperCase();
      return roleStr ? (rawQ + " - " + roleStr) : rawQ;
    };
    const mateLabelText = formatMateLabel(mate);
    if (mate.colorHex && /^#[0-9a-f]{6}$/i.test(String(mate.colorHex).trim())) {
      hex = String(mate.colorHex).trim().toUpperCase();
    }
    if (ex) {
      ex._absHeading = heading;
      if (ex._lastLat !== mate.lat || ex._lastLng !== mate.lng) {
        ex._lastLat = mate.lat;
        ex._lastLng = mate.lng;
        ex.marker.setLngLat([mate.lng, mate.lat]);
      }
      const qraEl = ex.el.querySelector(".az-mate-qra-lbl");
      if (qraEl && qraEl.textContent !== mateLabelText) qraEl.textContent = mateLabelText;
      if (ex._lastVisualSig === visualSig) {
        ex.el.style.setProperty("--mate-heading", `${relHeading.toFixed(1)}deg`);
        return;
      }
      ex._lastVisualSig = visualSig;
      ex.el.classList.toggle("is-emergency-alert", Boolean(mate.emergency));
      ex.el.classList.toggle("is-offline-mate", Boolean(sig.offline && !mate.emergency));
      ex.el.classList.toggle("is-k9-target", isK9);
      ex.el.style.setProperty("--pin-color", hex);
      ex.el.style.setProperty("--pin-text-color", getRelativeLuminance(hex) > 0.42 ? "#0D0D0D" : "#FFFFFF");
      ex.el.style.setProperty("--mate-heading", `${relHeading.toFixed(1)}deg`);
      ex.el.style.setProperty("--sig-color", mate.emergency ? "#EF4444" : sig.color);
      ex.el.style.setProperty("--sig-opacity", mate.emergency ? "0.98" : sig.opacity);
      ex.el.style.setProperty("--sig-speed", mate.emergency ? "0.85s" : sig.speed);
      const pillEl = ex.el.querySelector(".az-mate-status-pill");
      if (pillEl) {
        pillEl.textContent = effStatus;
        pillEl.style.display = showPill ? "block" : "none";
      }
      const subEl = ex.el.querySelector(".az-mate-subroom-tag");
      if (subEl) {
        subEl.textContent = subTag;
        subEl.style.display = subTag ? "inline-block" : "none";
      }
      const k9El = ex.el.querySelector(".az-pin-k9-chip");
      if (k9El) {
        k9El.classList.toggle("is-active", isK9);
        k9El.textContent = isK9 ? "K9 ON" : "K9";
      }
      const shapeWrap = ex.el.querySelector(".az-mate-arrow-svg");
      if (shapeWrap && (ex._lastShapeKey !== `${shapeId}:${hex}:${mate.emergency ? 1 : 0}`)) {
        shapeWrap.innerHTML = shapeSvgHtml;
        ex._lastShapeKey = `${shapeId}:${hex}:${mate.emergency ? 1 : 0}`;
      }
      return;
    }
    const el = document.createElement("div");
    el.className = "az-tac-pin" + (mate.emergency ? " is-emergency-alert" : "") + (sig.offline && !mate.emergency ? " is-offline-mate" : "") + (isK9 ? " is-k9-target" : "");
    el.style.setProperty("--pin-color", hex);
    el.style.setProperty("--pin-text-color", getRelativeLuminance(hex) > 0.42 ? "#0D0D0D" : "#FFFFFF");
    el.style.setProperty("--mate-heading", `${relHeading.toFixed(1)}deg`);
    el.style.setProperty("--sig-color", mate.emergency ? "#EF4444" : sig.color);
    el.style.setProperty("--sig-opacity", mate.emergency ? "0.98" : sig.opacity);
    el.style.setProperty("--sig-speed", mate.emergency ? "0.85s" : sig.speed);
    el.innerHTML =
      `<div class="az-tac-pin-badge">` +
        `<span class="az-mate-qra-lbl">${escapeHtmlTac(mateLabelText)}</span>` +
        `<span class="az-mate-subroom-tag" style="display:${subTag ? "inline-block" : "none"};">${escapeHtmlTac(subTag)}</span>` +
        `<button type="button" class="az-pin-k9-chip${isK9 ? " is-active" : ""}" data-pin-k9-uid="${mate.uid}" title="Ativar/parar K9 direto neste operador">${isK9 ? "K9 ON" : "K9"}</button>` +
        `<span class="az-mate-status-pill" style="display:${showPill ? "block" : "none"};">${effStatus}</span>` +
      `</div>` +
      `<div class="az-mate-arrow-wrap">` +
        `<div class="az-sig-wave"></div>` +
        `<div class="az-sig-wave is-w2"></div>` +
        `<div class="az-sig-wave is-w3"></div>` +
        `<div class="az-mate-arrow-svg">${shapeSvgHtml}</div>` +
      `</div>`;
    const k9Btn = el.querySelector(".az-pin-k9-chip");
    if (k9Btn) {
      k9Btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleBloodhoundForMate(mate);
      });
    }
    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      openMateInspector(mate);
    });
    const marker = new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([mate.lng, mate.lat]).addTo(mapInst);
    mate.markers.push({ map: mapInst, marker: marker, el: el, _absHeading: heading, _lastLat: mate.lat, _lastLng: mate.lng, _lastVisualSig: visualSig, _lastShapeKey: `${shapeId}:${hex}:${mate.emergency ? 1 : 0}` });
  }

  // Inspeção do Aliado com Status Operacional, Distância em m/km, Bateria e Sinal
  function renderMateInspectorContent() {
    const modal = document.getElementById("azMateInspectModal");
    const body = document.getElementById("azMateInspectBody");
    if (!modal || !body || !modal.classList.contains("is-open")) return;
    const mate = tac.teammates[tac.selectedMateUid];
    if (!mate) return;

    const ageSec = Math.max(0, Math.round((Date.now() - (mate.ts || Date.now())) / 1000));
    const staticSec = Math.max(0, Math.round((Date.now() - (mate.staticSince || mate.ts || Date.now())) / 1000));
    const sig = getSignalVisuals(mate);
    const ageLabel = formatElapsedDurationPt(ageSec);
    const staticLabel = formatElapsedDurationPt(staticSec);
    const batStr = typeof mate.batteryPct === "number" ? `${mate.batteryPct}%` : "Aguardando leitura...";
    const mateStatus = isLatLngInGrgHome(mate.lat, mate.lng) ? "DENTRO DO LOCAL" : (mate.status || "EM PATRULHA");
    const stCol = mate.emergency || mateStatus === "ABORDANDO" ? "#EF4444" : (mateStatus === "DENTRO DO LOCAL" ? "#4ADE80" : "#C5A869");
    const unitTxt = mate.unitBpmCia || mate.bpmCia || "--";
    const roleTxt = mate.deviceRole === "bolso" ? "BOLSO (APOIO)" : (mate.deviceRole === "colete" ? "COLETE (OP)" : "");

    let distStr = "Aguardando seu GPS...";
    if (tac.myPos) {
      const prox = formatMateProximity(mate);
      distStr = prox ? prox.fullText : "Aguardando seu GPS...";
    }

    document.getElementById("azMateInspectTitle").textContent = `OPERADOR • ${mate.qra}` + (mate.emergency ? " [SOCORRO]" : (sig.offline ? " [SEM SINAL]" : ""));
    const liveMed = (mate.medicalSummary && typeof mate.medicalSummary === "object") ? mate.medicalSummary : {};
    let cachedOp = null;
    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.readRecurrentRoster === "function") {
      try {
        const qNorm = String(mate.qra || "").trim().toUpperCase();
        cachedOp = window.AzOperatorAccount.readRecurrentRoster().find(function (op) {
          return op && (op.uid === mate.uid || String(op.indicativo || "").trim().toUpperCase() === qNorm);
        }) || null;
      } catch (_) {}
    }
    const resolvedPhone = String(mate.phone || liveMed.phone || (cachedOp && cachedOp.phone) || "").trim();
    const phoneHref = formatTelHrefTac(resolvedPhone);
    const phoneRowHtml = phoneHref
      ? `Telefone: <a href="${escapeHtmlTac(phoneHref)}" style="color:#C5A869;font-weight:900;text-decoration:underline;">${escapeHtmlTac(resolvedPhone)}</a><br>`
      : `Telefone: <span style="color:#9CA3AF;">Nao informado (Ajustes)</span><br>`;
    const mergedMed = {
      bloodType: (liveMed.bloodType && liveMed.bloodType !== "NI") ? liveMed.bloodType : ((cachedOp && cachedOp.bloodType) || "NI"),
      phone: resolvedPhone,
      allergies: liveMed.allergies || (cachedOp && cachedOp.allergies) || "",
      medicalConditions: liveMed.medicalConditions || (cachedOp && cachedOp.medicalConditions) || "",
      emergencyContacts: (Array.isArray(liveMed.emergencyContacts) && liveMed.emergencyContacts.length > 0)
        ? liveMed.emergencyContacts
        : ((cachedOp && Array.isArray(cachedOp.emergencyContacts)) ? cachedOp.emergencyContacts : [])
    };
    const medHtml = (window.AzOperatorAccount && typeof window.AzOperatorAccount.buildMedicalCardHtml === "function")
      ? window.AzOperatorAccount.buildMedicalCardHtml({
          uid: mate.uid,
          indicativo: mate.qra,
          unitBpmCia: mate.unitBpmCia || mate.bpmCia || (cachedOp && cachedOp.unitBpmCia) || "",
          phone: resolvedPhone,
          deviceRole: mate.deviceRole || (cachedOp && cachedOp.deviceRole) || "",
          shareMedicalMode: mate.shareMedicalMode || (cachedOp && cachedOp.shareMedicalMode) || "guarnicao",
          authorizedGuarnicao: true,
          emergency: Boolean(mate.emergency),
          medicalSummary: mergedMed
        }, { inAuthorizedRoom: Boolean(tac.roomCode), isEmergency: Boolean(mate.emergency) })
      : "";
    const hasProxInSense = Boolean(mate.sentidoVia && mate.proxBairro && mate.sentidoVia.toLowerCase().includes(String(mate.proxBairro).toLowerCase()));
    const mateSense = [mate.sentidoVia, (!hasProxInSense && mate.proxBairro) ? ("Próx. " + mate.proxBairro) : ""].filter(Boolean).join(" • ");
    const autoEnlaceLine = mate.autoEnlaceStatusText
      ? `Enlace 60s: <strong style="color:${mate.enlaceFailed ? "#EF4444" : "#4ADE80"};">${escapeHtmlTac(mate.autoEnlaceStatusText)}</strong><br>`
      : "";
    const shapeMeta = TEAM_SHAPES.find(function (s) { return s.id === normalizeOperatorShape(mate.shape); }) || TEAM_SHAPES[0];
    const subroomLbl = mate.subroomName || "GERAL";
    const mateTransport = mate._viaRadioAprsK1 ? "RADIO-P2" : (sig.offline ? "FILA-OFFLINE" : "4G");
    const mateVtrPrefix = mate.viaturaPrefixo || "";
    const mateFuncLabel = mate.funcRole || mate.crewRole || shapeMeta.label;
    const mateEmblemHtml = mate.emblemaDataUrl
      ? `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;padding:5px 7px;background:#0D0D0D;border:1px solid #C5A869;border-radius:7px;"><img src="${escapeHtmlTac(mate.emblemaDataUrl)}" alt="Emblema" style="width:30px;height:30px;border-radius:6px;object-fit:cover;border:1px solid #C5A869;" /><div><strong style="color:#C5A869;">${escapeHtmlTac(mate.qra || "INTEGRANTE")}</strong><div style="font-size:10px;color:#D1D5DB;">${escapeHtmlTac(mateFuncLabel)}${mateVtrPrefix ? " • " + escapeHtmlTac(mateVtrPrefix) : ""}</div></div></div>`
      : "";
    const bio = mate.biometrics && typeof mate.biometrics === "object" ? mate.biometrics : null;
    const bioBorderCol = bio && bio.severity === "critico" ? "#B71C1C" : (bio && bio.severity === "atencao" ? "#C5A869" : "#2E7D32");
    const bioFcTxt = bio && Number.isFinite(bio.fc) ? `${Math.round(bio.fc)} bpm` : "--";
    const bioSpTxt = bio && Number.isFinite(bio.spo2) ? `${Math.round(bio.spo2)}%` : "--";
    const bioTmpTxt = bio && Number.isFinite(bio.temp) ? `${bio.temp.toFixed(1)}°C` : "--";
    const bioStTxt = bio && bio.status ? escapeHtmlTac(bio.status) : "Sem sensor";
    const bioHtml = `<div style="margin:6px 0;padding:6px 8px;background:#141414;border:1px solid ${bio ? bioBorderCol : "#262629"};border-radius:7px;font-size:10.5px;">` +
      `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;"><strong style="color:#C5A869;">SINAIS VITAIS</strong><span style="color:${bio ? bioBorderCol : "#9CA3AF"};font-weight:800;">${bioStTxt}</span></div>` +
      `<div style="color:#F5F5F5;">FC: <strong>${bioFcTxt}</strong> • SpO2: <strong>${bioSpTxt}</strong> • Temp: <strong>${bioTmpTxt}</strong></div>` +
      (bio && bio.reason && bio.severity !== "normal" ? `<div style="color:${bioBorderCol};font-size:10px;margin-top:2px;">${escapeHtmlTac(bio.reason)}</div>` : "") +
      `</div>`;
    const layersInfo = (window.AzIntegrityCheck && typeof window.AzIntegrityCheck.evaluateMateLayers === "function")
      ? window.AzIntegrityCheck.evaluateMateLayers(mate)
      : null;
    const lvlCol = function (lv) { return lv === "red" ? "#B71C1C" : (lv === "amber" ? "#C5A869" : "#2E7D32"); };
    const dualLayerHtml = layersInfo
      ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0;">` +
          `<div style="padding:6px 8px;background:#141414;border:1px solid ${lvlCol(layersInfo.link.level)};border-radius:7px;">` +
            `<div style="font-size:9px;font-weight:900;color:#C5A869;">ENLACE</div>` +
            `<div style="font-size:10.5px;font-weight:800;color:${lvlCol(layersInfo.link.level)};">${escapeHtmlTac(layersInfo.link.label)}</div>` +
            `<div style="font-size:9px;color:#9CA3AF;">${escapeHtmlTac(layersInfo.link.detail)}</div>` +
          `</div>` +
          `<div style="padding:6px 8px;background:#141414;border:1px solid ${lvlCol(layersInfo.integrity.level)};border-radius:7px;">` +
            `<div style="font-size:9px;font-weight:900;color:#C5A869;">INTEGRIDADE</div>` +
            `<div style="font-size:10.5px;font-weight:800;color:${lvlCol(layersInfo.integrity.level)};">${escapeHtmlTac(layersInfo.integrity.label)}</div>` +
            `<div style="font-size:9px;color:#9CA3AF;">${escapeHtmlTac(layersInfo.integrity.detail)}</div>` +
          `</div>` +
        `</div>`
      : "";
    const sosDetailHtml = mate.emergency
      ? `<div style="margin:6px 0;padding:8px;background:#2A0B0B;border:1.5px solid #D32F2F;border-radius:7px;font-size:10.5px;">` +
          `<div style="font-weight:900;color:#EF4444;">MODO DE SOCORRO ATIVO${mate.sosOrigin ? " (" + escapeHtmlTac(mate.sosOrigin) + ")" : ""}</div>` +
          (mate.sosBundle && mate.sosBundle.qth ? `<div style="color:#F5F5F5;margin-top:2px;">QTH: ${escapeHtmlTac(mate.sosBundle.qth)}</div>` : "") +
          `<button type="button" id="azMateSosRouteBtn" style="margin-top:6px;width:100%;padding:6px;border-radius:6px;border:1px solid #C5A869;background:#0D0D0D;color:#C5A869;font-size:10.5px;font-weight:900;cursor:pointer;">ROTA ATE INTEGRANTE</button>` +
        `</div>`
      : "";
    const reqCheckBtnHtml = `<div style="margin-top:6px;display:grid;grid-template-columns:1fr 1fr;gap:6px;">` +
      `<button type="button" id="azMateReqIntegrityBtn" style="width:100%;padding:7px 8px;border-radius:7px;border:1px solid #C5A869;background:#141414;color:#F5F5F5;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Solicitar Checagem</button>` +
      `<button type="button" id="azMateAttendAphBtn" style="width:100%;padding:7px 8px;border-radius:7px;border:1px solid #B71C1C;background:#2A1111;color:#FCA5A5;font:900 10.5px system-ui,sans-serif;cursor:pointer;">APH • ATENDER</button>` +
      `</div>`;
    const dmQuickBtnHtml = `<div style="margin-top:7px;"><button type="button" id="azMateDirectMsgBtn" style="width:100%;padding:7px 10px;border-radius:7px;border:1.5px solid #C5A869;background:#161616;color:#C5A869;font:900 10.5px system-ui,sans-serif;letter-spacing:.5px;cursor:pointer;">MENSAGEM DIRETA (REDE / MENSAGENS)</button></div>`;
    body.innerHTML =
      mateEmblemHtml +
      sosDetailHtml +
      `Status: <strong style="color:${stCol};">${mateStatus}</strong> • Transporte: <strong style="color:#C5A869;">${mateTransport}</strong><br>` +
      `Função / Setor: <strong style="color:#C5A869;">${escapeHtmlTac(mateFuncLabel)} • ${escapeHtmlTac(subroomLbl)}</strong><br>` +
      (mateVtrPrefix ? `Viatura / Prefixo: <strong style="color:#C5A869;">${escapeHtmlTac(mateVtrPrefix)}</strong><br>` : "") +
      (mateSense ? `Desloc.: <strong style="color:#C5A869;">${mateSense}</strong><br>` : "") +
      (unitTxt && unitTxt !== "--" ? `Unidade: <strong>${unitTxt}</strong><br>` : "") +
      (roleTxt ? `Aparelho: <strong>${roleTxt}</strong><br>` : "") +
      phoneRowHtml +
      `Distância: <strong>${distStr}</strong><br>` +
      `Sinal: <strong style="color:${sig.color};">${sig.label}</strong> (${ageLabel})<br>` +
      autoEnlaceLine +
      `Bateria real: <strong>${batStr}</strong><br>` +
      `Estático há: <strong>${staticLabel}</strong><br>` +
      `Coord: <code>${mate.lat.toFixed(5)}, ${mate.lng.toFixed(5)}</code>` +
      dualLayerHtml +
      bioHtml +
      medHtml +
      reqCheckBtnHtml +
      dmQuickBtnHtml;
    const reqChkBtn = document.getElementById("azMateReqIntegrityBtn");
    if (reqChkBtn) { reqChkBtn.onclick = function () { if (window.AzIntegrityCheck && typeof window.AzIntegrityCheck.requestCheck === "function") window.AzIntegrityCheck.requestCheck(mate.uid); }; }
    const attendAphBtn = document.getElementById("azMateAttendAphBtn");
    if (attendAphBtn) {
      attendAphBtn.onclick = function () {
        document.getElementById("azMateInspectModal").classList.remove("is-open");
        if (window.AzAphAssist && typeof window.AzAphAssist.attendOperator === "function") {
          window.AzAphAssist.attendOperator({ uid: mate.uid, qra: mate.qra, phone: resolvedPhone, medicalSummary: mergedMed, biometrics: mate.biometrics || null });
        } else if (typeof window.showView === "function") {
          window.showView("saude");
          setTimeout(function () {
            if (window.AzAphAssist && typeof window.AzAphAssist.attendOperator === "function") {
              window.AzAphAssist.attendOperator({ uid: mate.uid, qra: mate.qra, phone: resolvedPhone, medicalSummary: mergedMed, biometrics: mate.biometrics || null });
            }
          }, 450);
        }
      };
    }
    const sosRouteBtn = document.getElementById("azMateSosRouteBtn");
    if (sosRouteBtn) { sosRouteBtn.onclick = function () { document.getElementById("azMateInspectModal").classList.remove("is-open"); if (typeof window.startAzimuteRouteTo === "function") window.startAzimuteRouteTo(mate.lat, mate.lng, mate.qra || "SOS"); }; }
    const dmBtnEl = document.getElementById("azMateDirectMsgBtn");
    if (dmBtnEl) { dmBtnEl.onclick = function () { document.getElementById("azMateInspectModal").classList.remove("is-open"); if (window.AzRedeMensagens && typeof window.AzRedeMensagens.openDirectChat === "function") window.AzRedeMensagens.openDirectChat(mate.uid, mate.qra); }; }
    const k9InspBtn = document.getElementById("azMateInspectBloodhoundBtn");
    if (k9InspBtn) {
      const k9Active = isUidTrackedByBloodhound(mate.uid);
      k9InspBtn.textContent = k9Active ? "PARAR K9 (ATIVO)" : "ATIVAR CÃO DE BUSCA (K9)";
      k9InspBtn.classList.toggle("is-danger", k9Active);
      k9InspBtn.classList.toggle("is-active", !k9Active);
    }
    const audioBtn = document.getElementById("azMateRemoveAudioBtn");
    if (audioBtn) {
      const blk = tac.audioBlockedUids && tac.audioBlockedUids.has(mate.uid);
      audioBtn.textContent = blk ? "READMITIR NO CANAL DE ÁUDIO" : "REMOVER DO CANAL DE ÁUDIO";
      audioBtn.classList.toggle("is-danger", !blk);
      audioBtn.classList.toggle("is-active", blk);
    }
  }

  function openMateInspector(mate) {
    tac.selectedMateUid = mate.uid;
    document.getElementById("azMateInspectModal").classList.add("is-open");
    renderMateInspectorContent();
    const ageSec = Math.max(0, Math.round((Date.now() - (mate.ts || Date.now())) / 1000));
    const staticSec = Math.max(0, Math.round((Date.now() - (mate.staticSince || mate.ts || Date.now())) / 1000));
    if (staticSec >= 60 || ageSec >= 60) {
      triggerAutoEnlaceCheckForMate(mate, "inspector_open");
    }
  }

  /* =====================================================================
     REDE MQTT + BATERIA REAL + PACOTES JSON E BINÁRIOS (AES-GCM + HKDF + SHA-256)
     ===================================================================== */
  function getBrokerConfig() {
    return window.AzTransport.getBrokerConfig();
  }
  function saveBrokerConfig(nextCfg) {
    return window.AzTransport.saveBrokerConfig(nextCfg);
  }
  function getTopicPrefix() {
    return window.AzTransport.getTopicPrefix();
  }
  const ROOM_META_KEY = "az_tac_room_meta_v1";
  const ROOM_META_TTL_MS = 12 * 3600 * 1000;
  function computeRoomPassHashSync(room, pass) {
    if (window.AzCrypto && typeof window.AzCrypto.hashPassSync === "function") {
      return window.AzCrypto.hashPassSync(room, pass);
    }
    return String(room || "").trim().toUpperCase() + "::" + String(pass || "");
  }
  function getRoomSecretKey() {
    return tac.roomPassHash ? (tac.roomCode + "::" + tac.roomPassHash) : tac.roomCode;
  }
  function readRoomMetaRegistry() {
    try { return JSON.parse(localStorage.getItem(ROOM_META_KEY) || "{}") || {}; } catch (_) { return {}; }
  }
  function writeRoomMetaEntry(room, entry) {
    try {
      const reg = readRoomMetaRegistry();
      reg[String(room || "").trim().toUpperCase()] = entry;
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }
  function clearRoomMetaEntry(room) {
    try {
      const reg = readRoomMetaRegistry();
      delete reg[String(room || "").trim().toUpperCase()];
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }
  function verifyAndJoinRoom(opts) {
    const cfg = opts || {};
    const cleanQra = String(cfg.qra || "").trim().toUpperCase();
    const cleanRoom = String(cfg.room || "").trim().toUpperCase();
    const cleanPass = String(cfg.password || "").trim();
    const setJoinErrUi = function (shortTxt, toastMsg) {
      const stNet = document.getElementById("azLiveNetStatus");
      if (stNet) { stNet.textContent = shortTxt; stNet.style.color = "#EF4444"; }
      const stComms = document.getElementById("azCommsStatusText");
      if (stComms && !isLocalOnlineInRoom()) { stComms.textContent = shortTxt; stComms.style.color = "#EF4444"; }
      showToast(toastMsg, 4200, true);
    };
    if (!cleanQra || !cleanRoom || !cleanPass) {
      const msg = "Preencha Nome, Sala e Senha (quem fizer o grupo cria a senha).";
      setJoinErrUi("PREENCHA NOME, SALA E SENHA", msg);
      return { ok: false, reason: "missing_fields", error: msg };
    }
    const passHash = computeRoomPassHashSync(cleanRoom, cleanPass);
    const reg = readRoomMetaRegistry();
    const existing = reg[cleanRoom];
    const now = Date.now();
    const isFresh = Boolean(existing && existing.passHash && (now - (existing.createdAt || existing.ts || 0) < ROOM_META_TTL_MS));
    if (isFresh && existing.passHash !== passHash) {
      const errMsg = "Senha incorreta para a sala " + cleanRoom + ".";
      setJoinErrUi("SENHA INCORRETA: " + cleanRoom, errMsg);
      return { ok: false, reason: "wrong_password", error: errMsg };
    }
    const prevRoom = String(tac.roomCode || "").trim().toUpperCase();
    if (prevRoom && prevRoom !== cleanRoom && Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      setBloodhoundTarget(null);
    }
    const isCreator = !isFresh;
    if (isCreator) {
      writeRoomMetaEntry(cleanRoom, { passHash: passHash, creatorId: tac.myId, creatorQra: cleanQra, createdAt: now });
    }
    tac.myQra = cleanQra;
    tac.roomCode = cleanRoom;
    tac.roomPassHash = passHash;
    tac.roomJoinedAt = now;
    try {
      localStorage.setItem("az_tac_my_qra", cleanQra);
      localStorage.setItem("az_tac_room", cleanRoom);
      localStorage.setItem("az_tac_room_passhash", passHash);
      try { sessionStorage.setItem("az_tac_room_pass_session", cleanPass); } catch (_) {}
    } catch (_) {}
    ["azMyQraInput", "azWaQraInput", "azCommsQraInput"].forEach(function (id) {
      const el = document.getElementById(id); if (el) el.value = cleanQra;
    });
    ["azRoomCodeInput", "azWaRoomInput", "azCommsRoomInput"].forEach(function (id) {
      const el = document.getElementById(id); if (el) el.value = cleanRoom;
    });
    ["azDockRoomPassInput", "azWaRoomPassInput", "azCommsRoomPassInput"].forEach(function (id) {
      const el = document.getElementById(id); if (el && el.value !== cleanPass) el.value = cleanPass;
    });
    removeGhostForUid(tac.myId);
    if (window.AzTeamPanel && typeof window.AzTeamPanel.onRoomJoined === "function") {
      window.AzTeamPanel.onRoomJoined(cleanRoom, isCreator);
    }
    if (window.AzPttBridge && typeof window.AzPttBridge.armP2HeadsetSession === "function") {
      window.AzPttBridge.armP2HeadsetSession();
    }
    if (typeof window._azRenderAllTeamColorSwatches === "function") window._azRenderAllTeamColorSwatches();
    if (typeof cfg.connect !== "boolean" || cfg.connect) connectLiveRoom();
    return { ok: true, created: isCreator, room: cleanRoom, passHash: passHash };
  }
  function roomTopicHash(room) {
    const ns = getTopicPrefix();
    if (window.AzCrypto && typeof window.AzCrypto.roomTopicHashSync === "function") {
      return window.AzCrypto.roomTopicHashSync(room, ns);
    }
    return String(room || "").trim().toUpperCase();
  }

  function formatMateProximity(mate) {
    if (!tac.myPos || !mate || typeof mate.lat !== "number" || typeof mate.lng !== "number") return null;
    const db = calcDistAndBearing(tac.myPos.lat, tac.myPos.lng, mate.lat, mate.lng);
    const myAcc = typeof tac.myPos.accuracy === "number" && tac.myPos.accuracy > 0 ? Math.round(tac.myPos.accuracy) : 0;
    const mateAcc = typeof mate.accuracyM === "number" && mate.accuracyM > 0 ? Math.round(mate.accuracyM) : 0;
    const marginM = myAcc + mateAcc;
    const samePlaceLikely = marginM > 0 && db.dist <= Math.max(25, Math.round(marginM * 1.15));
    const sameWifiQth = Boolean(samePlaceLikely && (myAcc > 50 || mateAcc > 50));
    const compactDist = sameWifiQth
      ? `Mesmo QTH (Wi-Fi PC) • ~${formatDistance(db.dist)}`
      : (samePlaceLikely ? `~${formatDistance(db.dist)} (±${marginM}m)` : formatDistance(db.dist));
    const fullText = sameWifiQth
      ? `Mesmo QTH (Wi-Fi PC) • ~${formatDistance(db.dist)} (${db.bearing}°) • ±${marginM}m margem GPS/Wi-Fi`
      : (samePlaceLikely
        ? `~${formatDistance(db.dist)} (${db.bearing}°) • ±${marginM}m margem GPS/Wi-Fi (mesmo local provável)`
        : `${formatDistance(db.dist)} (${db.bearing}°)`);
    return { dist: db.dist, bearing: db.bearing, marginM: marginM, samePlaceLikely: samePlaceLikely, sameWifiQth: sameWifiQth, compactDist: compactDist, fullText: fullText };
  }

  function buildMyPosTelemetryPacket(lat, lng, effStatus, mRefLive) {
    let idPayload = {};
    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.getProfile === "function") {
      const prof = window.AzOperatorAccount.getProfile();
      const role = window.AzOperatorAccount.getDeviceRole ? window.AzOperatorAccount.getDeviceRole() : "colete";
      const isEm = Boolean(tac.emergencyActive);
      const allowMed = (prof.shareMedicalMode !== "emergencia_only") || isEm;
      idPayload = {
        unitBpmCia: prof.unitBpmCia || "",
        phone: allowMed ? (prof.phone || "") : "",
        deviceRole: role,
        shareMedicalMode: prof.shareMedicalMode || "guarnicao",
        medicalSummary: allowMed ? {
          bloodType: prof.bloodType || "NI",
          phone: prof.phone || "",
          allergies: prof.allergies || "",
          medicalConditions: prof.medicalConditions || "",
          emergencyContacts: Array.isArray(prof.emergencyContacts) ? prof.emergencyContacts : []
        } : null
      };
    }
    return Object.assign({
      kind: "pos",
      lat: lat,
      lng: lng,
      accuracyM: tac.myPos && typeof tac.myPos.accuracy === "number" ? Math.round(tac.myPos.accuracy) : null,
      coordSource: (tac.myPos && tac.myPos.coordSource) || "",
      colorId: tac.emergencyActive ? "vermelho" : tac.myColorId,
      shape: normalizeOperatorShape(tac.myShape),
      crewRole: tac.myCrewRole || "",
      subroomId: tac.mySubroomId || "geral",
      subroomName: tac.mySubroomName || "GERAL",
      joinedAt: tac.roomJoinedAt || Date.now(),
      batteryPct: tac.myBatteryPct,
      status: tac.emergencyActive ? "PRIORIDADE SOCORRO" : (effStatus || getEffectiveMyStatus()),
      emergency: Boolean(tac.emergencyActive),
      sentidoVia: (mRefLive && mRefLive.sentidoVia) || "",
      proxBairro: (mRefLive && mRefLive.proxBairro) || "",
      moveHeadingDeg: (mRefLive && typeof mRefLive.bearingDeg === "number") ? mRefLive.bearingDeg : null,
      moving: Boolean(mRefLive && mRefLive.moving)
    }, idPayload);
  }

  function renderOnlineMembersList() {
    const list = document.getElementById("azOnlineRosterList");
    const badge = document.getElementById("azLiveCountBadge");
    const mates = Object.values(tac.teammates).filter(function (m) {
      return m && !(tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid));
    });
    const totalOnline = getRoomOnlineCount();
    if (badge) badge.textContent = `${totalOnline} ONLINE`;
    if (typeof syncSinglePttMode === "function") syncSinglePttMode();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") {
      window.AzTeamPanel.renderSummary();
    }
    if (!list) return;
    if (mates.length === 0) {
      const selfCol = tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId);
      const selfSvg = buildOperatorShapeSvg(tac.myShape, selfCol, 14, 0, { emergency: Boolean(tac.emergencyActive) });
      const selfRoleTag = tac.myCrewRole ? ` [${escapeHtmlTac(tac.myCrewRole)}]` : "";
      list.innerHTML = isLocalOnlineInRoom()
        ? `<div class="az-member-row" id="azSelfRosterRow" style="cursor:pointer;border-color:${selfCol};"><span style="display:inline-flex;align-items:center;gap:5px;"><span class="az-self-icon" title="Definir função (CMT, P1, P2, MOT)">${selfSvg}</span><span>${escapeHtmlTac(tac.myQra || "VOCÊ")} (VOCÊ)${selfRoleTag}</span></span><span style="color:${tac.emergencyActive ? "#EF4444" : "#4ADE80"};">${tac.emergencyActive ? "SOS" : (tac.myCrewRole || "FUNÇÃO")}</span></div>`
        : `<div style="font-size:9px;color:#78746A;">Nenhum membro online.</div>`;
      const selfRow = list.querySelector("#azSelfRosterRow");
      if (selfRow) {
        selfRow.addEventListener("click", function () {
          if (typeof window.azOpenMyStatusModal === "function") {
            window.azOpenMyStatusModal();
          } else if (window.AzOperatorAccount && typeof window.AzOperatorAccount.openAccountModal === "function") {
            window.AzOperatorAccount.openAccountModal();
          }
        });
      }
      return;
    }
    const sortedMates = mates.slice().sort(function (a, b) {
      const aScore = a.emergency ? 2 : (a.integrityStatus === "NO_ACK" || a.integrityStatus === "NEED_SUPPORT" ? 1 : 0);
      const bScore = b.emergency ? 2 : (b.integrityStatus === "NO_ACK" || b.integrityStatus === "NEED_SUPPORT" ? 1 : 0);
      return bScore - aScore;
    });
    list.innerHTML = sortedMates.map(function (m) {
      const sig = getSignalVisuals(m);
      const prox = tac.myPos ? formatMateProximity(m) : null;
      const distBadge = prox
        ? (prox.sameWifiQth
          ? `<span style="color:#38BDF8;font-weight:900;">${prox.compactDist}</span>`
          : prox.compactDist)
        : "";
      const bat = typeof m.batteryPct === "number" ? `BAT ${m.batteryPct}%` : "";
      const offTag = sig.offline ? `<strong style="color:#EF4444;">[SEM SINAL] </strong>` : "";
      const noAckTag = (!m.emergency && m.integrityStatus === "NO_ACK") ? `<strong style="color:#EF4444;">[SEM RESPOSTA] </strong>` : "";
      const sosTag = m.emergency ? `<strong style="color:#EF4444;">MODO DE SOCORRO ATIVO • </strong>` : "";
      const mCol = m.emergency ? "#EF4444" : getColorHex(m.colorId);
      const mSvg = buildOperatorShapeSvg(m.shape, mCol, 14, 0, { emergency: Boolean(m.emergency) });
      const subTag = (m.subroomName && m.subroomId !== "geral") ? ` <small style="color:#C5A869;">[${escapeHtmlTac(m.subroomName)}]</small>` : "";
      return `<div class="az-member-row${m.emergency ? " is-emergency-alert" : ""}" data-inspect-uid="${m.uid}" style="cursor:pointer;border-color:${m.emergency || sig.offline || m.integrityStatus === "NO_ACK" ? "#B71C1C" : mCol};"><span style="display:inline-flex;align-items:center;gap:5px;">${mSvg}<span>${sosTag}${noAckTag}${offTag}${escapeHtmlTac(m.qra || "ALIADO")}${subTag}</span></span><span>${distBadge} ${bat}</span></div>`;
    }).join("");
    list.querySelectorAll("[data-inspect-uid]").forEach(function (el) {
      el.addEventListener("click", function () {
        const m = tac.teammates[el.getAttribute("data-inspect-uid")];
        if (m) openMateInspector(m);
      });
    });
  }

  function triggerAutoEnlaceCheckForMate(mate, reason) {
    if (!mate || !mate.uid || !tac.roomCode) return { dispatched: false, reason: "no_room_or_mate" };
    if (isLocalNetworkOffline() || !tac.ws || tac.ws.readyState !== 1) {
      return { dispatched: false, reason: "local_offline" };
    }
    if (!tac._autoEnlacePending) tac._autoEnlacePending = {};
    const now = Date.now();
    const alreadyPending = Object.values(tac._autoEnlacePending).some(function (p) { return p && p.uid === mate.uid; });
    if (alreadyPending) return { dispatched: false, reason: "already_pending" };
    if (mate._lastAutoEnlaceAt && (now - mate._lastAutoEnlaceAt) < 60000) {
      return { dispatched: false, reason: "cooldown" };
    }
    const pingId = "auto_" + now + "_" + String(mate.uid).slice(0, 6);
    mate._lastAutoEnlaceAt = now;
    mate.autoEnlaceStatusText = "Testando enlace automático...";
    const timer = setTimeout(function () {
      if (!tac._autoEnlacePending || !tac._autoEnlacePending[pingId]) return;
      delete tac._autoEnlacePending[pingId];
      const mCur = tac.teammates[mate.uid];
      if (!mCur) return;
      const wasFailed = Boolean(mCur.enlaceFailed && mCur.offline);
      mCur.enlaceFailed = true;
      mCur.offline = true;
      mCur.autoEnlaceStatusText = "ENLACE SEM RESPOSTA (SEM SINAL / MODO AVIÃO)";
      tac.maps.forEach(function (mp) { renderMateOnMap(mCur, mp); });
      renderOnlineMembersList();
      if (tac.selectedMateUid === mCur.uid) renderMateInspectorContent();
      if (!wasFailed) {
        showToast(`SEM RESPOSTA NO ENLACE: ${mCur.qra || "ALIADO"} (MODO AVIÃO / SEM REDE)`, 4200);
      }
    }, 4500);
    tac._autoEnlacePending[pingId] = { uid: mate.uid, reason: reason || "auto_60s", sentAt: now, timer: timer };
    const ok = broadcastPacket({
      kind: "enlace_ping",
      pingId: pingId,
      targetUid: mate.uid,
      autoStaticCheck: true
    });
    if (!ok) {
      clearTimeout(timer);
      delete tac._autoEnlacePending[pingId];
      return { dispatched: false, reason: "broadcast_failed" };
    }
    if (tac.selectedMateUid === mate.uid) renderMateInspectorContent();
    return { dispatched: true, pingId: pingId };
  }

  function runAutoStaticEnlaceSweep() {
    if (!tac.roomCode || isLocalNetworkOffline() || !tac.ws || tac.ws.readyState !== 1) return [];
    const now = Date.now();
    const triggered = [];
    Object.values(tac.teammates).forEach(function (mate) {
      if (!mate || !mate.uid) return;
      const ageSec = Math.max(0, Math.round((now - (mate.ts || now)) / 1000));
      if (ageSec >= 60) {
        const res = triggerAutoEnlaceCheckForMate(mate, "age_60s");
        if (res && res.dispatched) triggered.push(mate.uid);
      }
    });
    return triggered;
  }

  function pruneStaleTeammates() {
    if (document.hidden) return;
    const now = Date.now();
    let changed = false;
    Object.keys(tac.teammates).forEach(function (uid) {
      const m = tac.teammates[uid];
      if (!m) { delete tac.teammates[uid]; changed = true; return; }
      const idleMs = now - (m.ts || now);
      if (idleMs > 7200000) {
        if (m.markers) {
          m.markers.forEach(function (item) { try { item.marker.remove(); } catch (_) {} });
        }
        delete tac.teammates[uid];
        changed = true;
      } else if (idleMs >= 90000 && !m.offline) {
        m.offline = true;
        tac.maps.forEach(function (mp) { renderMateOnMap(m, mp); });
        changed = true;
      }
    });
    if (changed) {
      renderOnlineMembersList();
      if (tac.selectedMateUid && tac.teammates[tac.selectedMateUid]) renderMateInspectorContent();
      if (typeof renderWaOnlineMembers === "function") renderWaOnlineMembers();
    }
  }
  setInterval(pruneStaleTeammates, 15000);

  function handleZombieSocketDetected(statusLabel) {
    clearTimeout(tac._enlaceEchoTimeout);
    tac._enlaceEchoTimeout = null;
    tac._pendingHbEchoId = "";
    tac.roomJoined = false;
    const st = document.getElementById("azLiveNetStatus");
    if (st) {
      st.textContent = statusLabel || "LINK TRAVADO / RECONECTANDO";
      st.style.color = "#EF4444";
    }
    if (tac.ws) {
      const dead = tac.ws;
      tac.ws = null;
      try { dead._manualClose = true; dead.close(); } catch (_) {}
    }
    renderOnlineMembersList();
    if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
    syncSinglePttMode();

    const tries = Math.min((tac._mqttRetryCount || 0) + 1, 5);
    tac._mqttRetryCount = tries;
    const delay = Math.min(8000, tries * 1200);
    clearTimeout(tac._mqttReconnectTimer);
    tac._mqttReconnectTimer = setTimeout(function () {
      if (tac.roomCode && (!tac.ws || tac.ws.readyState !== 1)) connectLiveRoom();
    }, delay);
  }

  function runSilentHeartbeatEcho() {
    if (!tac.roomCode || !tac.ws || tac.ws.readyState !== 1) return;
    if (tac._enlaceEchoTimeout) return;
    const echoId = "hb_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    tac._pendingHbEchoId = echoId;
    const okSent = broadcastPacket({ kind: "hb_echo", echoId: echoId });
    if (!okSent) {
      handleZombieSocketDetected("LINK TRAVADO / RECONECTANDO");
      return;
    }
    const checkAfterMs = function () {
      tac._enlaceEchoTimeout = null;
      if (tac._pendingHbEchoId !== echoId) return;
      if (tac._lastMqttTrafficTs && (Date.now() - tac._lastMqttTrafficTs) < 6000) {
        tac._pendingHbEchoId = "";
        return;
      }
      handleZombieSocketDetected("LINK TRAVADO / RECONECTANDO");
    };
    tac._enlaceEchoTimeout = setTimeout(checkAfterMs, 9000);
  }

  const MQTT_RADIO_ENABLED_KEY = "az_mqtt_radio_enabled_v1";
  function isMqttRadioEnabled() {
    try {
      return localStorage.getItem(MQTT_RADIO_ENABLED_KEY) !== "false";
    } catch (_) {
      return true;
    }
  }
  function setMqttRadioEnabled(flag) {
    const on = Boolean(flag);
    try { localStorage.setItem(MQTT_RADIO_ENABLED_KEY, on ? "true" : "false"); } catch (_) {}
    if (!on) {
      clearTimeout(tac._mqttReconnectTimer);
      clearInterval(tac._mqttPingTimer);
      clearInterval(tac._enlaceHeartbeatTimer);
      clearTimeout(tac._enlaceEchoTimeout);
      tac._enlaceEchoTimeout = null;
      tac._pendingHbEchoId = "";
      tac.roomJoined = false;
      if (tac.ws) {
        try { tac.ws._manualClose = true; tac.ws.close(); } catch (_) {}
        tac.ws = null;
      }
      const st = document.getElementById("azLiveNetStatus");
      if (st) { st.textContent = "PAUSADO (COLETE)"; st.style.color = "#9CA3AF"; }
      renderOnlineMembersList();
      if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
      syncSinglePttMode();
    } else if (tac.roomCode) {
      connectLiveRoom();
    }
    return on;
  }

  function decodeMqttIncomingFrames(buf) {
    return window.AzTransport.decodeMqttIncomingFrames(buf);
  }

  function connectLiveRoom() {
    if (!tac.roomCode) return;
    if (!isMqttRadioEnabled()) {
      const stPaused = document.getElementById("azLiveNetStatus");
      if (stPaused) { stPaused.textContent = "PAUSADO (COLETE)"; stPaused.style.color = "#9CA3AF"; }
      return;
    }
    if (!window.AzCrypto || typeof window.AzCrypto.encryptJson !== "function") {
      showToast("Criptografia WebCrypto indisponível — abra o AZIMUTE em HTTPS ou no APK.", 4800, true);
    }
    clearTimeout(tac._mqttReconnectTimer);
    clearInterval(tac._mqttPingTimer);
    clearInterval(tac._enlaceHeartbeatTimer);
    clearTimeout(tac._enlaceEchoTimeout);
    tac._enlaceEchoTimeout = null;
    tac._pendingHbEchoId = "";
    removeGhostForUid(tac.myId);
    if (tac.ws) {
      try { tac.ws._manualClose = true; tac.ws.close(); } catch (_) {}
      tac.ws = null;
    }
    const st = document.getElementById("azLiveNetStatus");
    if (st) { st.textContent = "CONECTANDO..."; st.style.color = "#F59E0B"; }
    const bCfg = getBrokerConfig();
    const ns = bCfg.tenantPrefix || "azimute/v3";
    const hash = roomTopicHash(tac.roomCode);
    const jsonTopic = ns + "/turno/" + hash;
    const pcmTopic = ns + "/pcm/" + hash;
    const metaTopic = ns + "/meta/" + hash;
    let remoteMetaSeen = false;
    let subscribedSent = false;
    let connackTimer = null;
    const notifyNativeWebSocketReady = function (ready) {
      const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
      if (plug && typeof plug.notifyWebSocketReady === "function") {
        try { plug.notifyWebSocketReady({ ready: Boolean(ready) }); } catch (_) {}
      }
    };
    const cleanUidShort = String(tac.myId || "op").replace(/[^a-zA-Z0-9]/g, "").slice(0, 16) || "op";
    const clientId = (window.AzTransport && typeof window.AzTransport.getWebClientId === "function")
      ? window.AzTransport.getWebClientId(tac.myId)
      : ("azweb_" + cleanUidShort);
    try {
      const ws = new WebSocket(bCfg.wsUrl || window.AzTransport.DEFAULT_WS_URL, "mqtt");
      ws.binaryType = "arraybuffer";
      tac.ws = ws;
      const sendSubscribesOnce = function () {
        if (subscribedSent || ws.readyState !== 1) return;
        subscribedSent = true;
        if (connackTimer) { clearTimeout(connackTimer); connackTimer = null; }
        ws.send(window.AzTransport.buildMqttSubscribeFrame(1, jsonTopic, 0));
        ws.send(window.AzTransport.buildMqttSubscribeFrame(2, pcmTopic, 0));
        ws.send(window.AzTransport.buildMqttSubscribeFrame(3, metaTopic, 0));
        setTimeout(function () {
          if (!remoteMetaSeen && ws.readyState === 1 && tac.roomPassHash && window.AzCrypto && typeof window.AzCrypto.encryptJson === "function") {
            const metaObj = { verifier: "azv3", passHash: tac.roomPassHash, creatorId: tac.myId, creatorQra: tac.myQra || "CRIADOR", ts: Date.now() };
            window.AzCrypto.encryptJson(metaObj, getRoomSecretKey()).then(function (cipherMeta) {
              if (!cipherMeta || ws.readyState !== 1) return;
              try { ws.send(buildMqttPublishFrame(metaTopic, cipherMeta)); } catch (_) {}
            }).catch(function () {});
          }
        }, 520);

        clearInterval(tac._mqttPingTimer);
        tac._mqttPingTimer = setInterval(function () {
          if (tac.ws && tac.ws.readyState === 1) {
            try { tac.ws.send(window.AzTransport.buildMqttPingFrame()); } catch (_) {}
          }
        }, 25000);

        clearInterval(tac._enlaceHeartbeatTimer);
        tac._enlaceHeartbeatTimer = setInterval(runSilentHeartbeatEcho, 22000);

        tac.roomJoined = true;
        tac._lastMqttTrafficTs = Date.now();
        notifyNativeWebSocketReady(true);
        if (!tac.roomJoinedAt) tac.roomJoinedAt = Date.now();
        if (st) { st.textContent = `AO VIVO: ${tac.roomCode}`; st.style.color = "#4ADE80"; }
        if (typeof window._azRenderAllTeamColorSwatches === "function") window._azRenderAllTeamColorSwatches();
        renderOnlineMembersList();
        if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
        if (typeof syncSinglePttMode === "function") syncSinglePttMode();
        if (tac.myPos) {
          const mRefInit = typeof window.azRefreshMovementReferenceUi === "function" ? window.azRefreshMovementReferenceUi() : window.azLatestMovementRef;
          broadcastPacket(buildMyPosTelemetryPacket(tac.myPos.lat, tac.myPos.lng, tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus(), mRefInit));
        }
        if (Array.isArray(tac._pendingLiveQueue) && tac._pendingLiveQueue.length > 0) {
          const qFlush = tac._pendingLiveQueue.splice(0, tac._pendingLiveQueue.length);
          qFlush.forEach(function (qPkt) {
            try { broadcastPacket(qPkt); } catch (_) {}
          });
        }
        setTimeout(function () {
          if (tac.roomJoined && ws.readyState === 1) {
            if (window.AzTeamPanel && typeof window.AzTeamPanel.requestRoomStateSync === "function") {
              window.AzTeamPanel.requestRoomStateSync("ws_open");
            } else {
              broadcastPacket({ kind: "sync_hello", sinceTs: Date.now(), joinedAt: tac.roomJoinedAt });
            }
          }
        }, 380);
        setTimeout(runSilentHeartbeatEcho, 3500);
      };
      ws.onopen = function () {
        tac._mqttRetryCount = 0;
        ws.send(window.AzTransport.buildMqttConnectFrame(clientId, bCfg, 60));
        connackTimer = setTimeout(sendSubscribesOnce, 280);
      };
      ws.onmessage = function (ev) {
        const rawData = ev && ev.data ? new Uint8Array(ev.data) : null;
        if (!rawData || !rawData.length) return;
        tac._lastMqttTrafficTs = Date.now();
        const frames = decodeMqttIncomingFrames(rawData);
        for (let fi = 0; fi < frames.length; fi++) {
          const frm = frames[fi];
          if (frm.type === "CONNACK") {
            if (frm.returnCode === 0) {
              sendSubscribesOnce();
            } else {
              if (connackTimer) { clearTimeout(connackTimer); connackTimer = null; }
              subscribedSent = true;
              tac.roomJoined = false;
              const rejTxt = "SERVIDOR RECUSOU (" + frm.returnCode + ")";
              if (st) { st.textContent = rejTxt; st.style.color = "#EF4444"; }
              showToast("Broker MQTT recusou a conexão (código " + frm.returnCode + "). Tentando reconectar...", 4200, true);
              try { ws.close(); } catch (_) {}
              return;
            }
            continue;
          }
          if (frm.type === "DISCONNECT") {
            try { ws.close(); } catch (_) {}
            return;
          }
          if (frm.type !== "PUBLISH") continue;
          const topicStr = frm.topic;
          const payloadBytes = frm.payload;
          if (topicStr.indexOf("/meta/") !== -1) {
            if (!payloadBytes.length) continue;
            const rawMeta = new TextDecoder().decode(payloadBytes);
            if (rawMeta.indexOf("az1:") !== 0 || !window.AzCrypto || typeof window.AzCrypto.decryptJson !== "function") continue;
            window.AzCrypto.decryptJson(rawMeta, getRoomSecretKey()).then(function (meta) {
              if (!meta || !meta.passHash || (Date.now() - (meta.ts || 0) >= ROOM_META_TTL_MS)) return;
              remoteMetaSeen = true;
              if (tac.roomPassHash && meta.passHash !== tac.roomPassHash) {
                const deniedRoom = tac.roomCode;
                ws._manualClose = true;
                try { ws.close(); } catch (_) {}
                tac.roomCode = "";
                tac.roomPassHash = "";
                tac.roomJoined = false;
                clearRoomMetaEntry(deniedRoom);
                try {
                  localStorage.removeItem("az_tac_room");
                  localStorage.removeItem("az_tac_room_passhash");
                } catch (_) {}
                if (st) { st.textContent = "SENHA INCORRETA"; st.style.color = "#EF4444"; }
                renderOnlineMembersList();
                if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
                showToast("Senha incorreta para a sala " + deniedRoom + " (criada por " + (meta.creatorQra || "criador") + ").", 4800, true);
              } else if (meta.passHash === tac.roomPassHash) {
                writeRoomMetaEntry(tac.roomCode, meta);
              }
            }).catch(function () {});
            continue;
          }
          if (topicStr.indexOf("/pcm/") !== -1) {
            playBinaryPcmFrame(payloadBytes);
            continue;
          }
          const rawJson = new TextDecoder().decode(payloadBytes);
          const handleDecPkt = function (pkt) {
            if (!pkt) return;
            if (pkt.uid === tac.myId) {
              if (pkt.kind === "hb_echo" && pkt.echoId && pkt.echoId === tac._pendingHbEchoId) {
                clearTimeout(tac._enlaceEchoTimeout);
                tac._enlaceEchoTimeout = null;
                tac._pendingHbEchoId = "";
                const netEl = document.getElementById("azLiveNetStatus");
                if (netEl && tac.roomCode) { netEl.textContent = `AO VIVO: ${tac.roomCode}`; netEl.style.color = "#4ADE80"; }
              } else if (pkt.kind === "enlace_ping" && tac.enlaceActivePing && pkt.pingId === tac.enlaceActivePing.pingId) {
                tac.enlaceActivePing.selfEchoMs = Math.max(1, Date.now() - tac.enlaceActivePing.sentAt);
                clearTimeout(tac.enlaceActivePing.selfTimer);
                if (typeof renderEnlaceResultsList === "function") renderEnlaceResultsList();
              }
              return;
            }
            handleIncomingPacket(pkt);
          };
          const secretKey = getRoomSecretKey();
          if (window.AzCrypto && typeof window.AzCrypto.decryptJson === "function") {
            window.AzCrypto.decryptJson(rawJson, secretKey).then(function (pkt) {
              handleDecPkt(pkt);
            }).catch(function () {});
          }
        }
      };
      ws.onerror = function () {
        notifyNativeWebSocketReady(false);
        if (st) {
          st.textContent = isLocalNetworkOffline() ? "SEM REDE (MODO AVIÃO / OFFLINE)" : "OSCILAÇÃO DE REDE";
          st.style.color = "#EF4444";
        }
      };
      ws.onclose = function () {
        notifyNativeWebSocketReady(false);
        clearInterval(tac._mqttPingTimer);
        clearInterval(tac._enlaceHeartbeatTimer);
        clearTimeout(tac._enlaceEchoTimeout);
        tac._enlaceEchoTimeout = null;
        tac.roomJoined = false;
        renderOnlineMembersList();
        if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
        if (typeof syncSinglePttMode === "function") syncSinglePttMode();
        if (ws._manualClose || !tac.roomCode) return;
        if (st) {
          st.textContent = isLocalNetworkOffline() ? "SEM REDE (MODO AVIÃO / OFFLINE)" : "RECONECTANDO...";
          st.style.color = isLocalNetworkOffline() ? "#EF4444" : "#F59E0B";
        }
        const tries = Math.min((tac._mqttRetryCount || 0) + 1, 5);
        tac._mqttRetryCount = tries;
        const delay = Math.min(15000, tries * 2500);
        clearTimeout(tac._mqttReconnectTimer);
        tac._mqttReconnectTimer = setTimeout(function () {
          if (tac.roomCode && (!tac.ws || tac.ws.readyState !== 1)) connectLiveRoom();
        }, delay);
      };
    } catch (_) {
      if (st) { st.textContent = isLocalNetworkOffline() ? "SEM REDE (MODO AVIÃO / OFFLINE)" : "ERRO NA REDE"; st.style.color = "#EF4444"; }
    }
  }

  const _incomingPacketListeners = new Set();
  function onIncomingPacket(fn) {
    if (typeof fn !== "function") return function () {};
    _incomingPacketListeners.add(fn);
    return function () { _incomingPacketListeners.delete(fn); };
  }

  function buildMqttPublishFrame(topic, encodedPayload) {
    return window.AzTransport.buildMqttPublishFrame(topic, encodedPayload);
  }

  function broadcastPacket(pkt, opts) {
    if (!pkt || typeof pkt !== "object") return false;
    pkt.uid = tac.myId; pkt.qra = tac.myQra || "OPERADOR"; pkt.ts = pkt.ts || Date.now();
    if (pkt.kind === "pos" && !pkt._viaRadioAprsK1 && pkt.headingSrc !== "compass" && !Number.isFinite(pkt.heading)) {
      if (typeof window !== "undefined" && typeof window.AzimuteHasCompassFix === "function" && window.AzimuteHasCompassFix() && typeof window.AzimuteGetFinalHeading === "function") {
        const hCal = Number(window.AzimuteGetFinalHeading());
        if (Number.isFinite(hCal)) {
          pkt.heading = ((Math.round(hCal) % 360) + 360) % 360;
          pkt.headingSrc = "compass";
        }
      }
    }
    const cb = (opts && typeof opts.onDispatch === "function") ? opts.onDispatch : null;
    if (!tac.roomCode) {
      if (cb) cb({ ok: false, reason: "no_room" });
      return false;
    }
    const wsReady = Boolean(tac.ws && tac.ws.readyState === 1);
    const hasChan = Boolean(tac.bc || wsReady);
    const isGroupChatPkt = pkt.kind === "msg" || pkt.kind === "photo_msg" || pkt.kind === "photo_chunk" || pkt.kind === "msg_ack" || pkt.kind === "msg_read";
    const canQueue = !wsReady && (
      pkt.kind === "emergency_sos" || isGroupChatPkt || pkt.urgentQueue === true || pkt.emergency === true
    );
    if (!hasChan && !canQueue) {
      if (cb) cb({ ok: false, reason: "offline_no_channel" });
      return false;
    }
    if (canQueue && !wsReady) {
      if (!Array.isArray(tac._pendingLiveQueue)) tac._pendingLiveQueue = [];
      if (pkt.kind === "emergency_sos") {
        tac._pendingLiveQueue = tac._pendingLiveQueue.filter(function (q) { return q.kind !== "emergency_sos"; });
      }
      tac._pendingLiveQueue.push(pkt);
      if (tac._pendingLiveQueue.length > 48) tac._pendingLiveQueue.shift();
      if (!hasChan) {
        if (cb) cb({ ok: false, queued: true, viaWs: false, viaBc: false });
        return true;
      }
    }
    const dispatchEncoded = function (encoded) {
      if (!tac.roomCode || !encoded) {
        if (cb) cb({ ok: false, reason: "empty_or_left_room" });
        return;
      }
      let viaBc = false;
      let viaWs = false;
      try {
        if (tac.bc) {
          tac.bc.postMessage({ room: tac.roomCode.toUpperCase(), data: encoded });
          viaBc = true;
        }
      } catch (errBc) {
        if (typeof console !== "undefined" && console.warn) console.warn("[AZIMUTE] bc.postMessage falhou:", errBc);
      }
      try {
        if (tac.ws && tac.ws.readyState === 1) {
          const topic = getTopicPrefix() + "/turno/" + roomTopicHash(tac.roomCode);
          tac.ws.send(buildMqttPublishFrame(topic, encoded));
          viaWs = true;
        }
      } catch (errWs) {
        if (typeof console !== "undefined" && console.warn) console.warn("[AZIMUTE] ws.send falhou:", errWs);
      }
      if (cb) cb({ ok: Boolean(viaWs || viaBc), queued: Boolean(canQueue && !viaWs), viaWs: viaWs, viaBc: viaBc });
    };
    const secretKey = getRoomSecretKey();
    if (window.AzCrypto && typeof window.AzCrypto.encryptJson === "function") {
      window.AzCrypto.encryptJson(pkt, secretKey)
        .then(dispatchEncoded)
        .catch(function (errEnc) {
          if (typeof console !== "undefined" && console.warn) console.warn("[AZIMUTE] encryptJson falhou:", errEnc);
          if (cb) cb({ ok: false, reason: "encrypt_error", error: String(errEnc && errEnc.message || errEnc) });
        });
      return true;
    }
    if (cb) cb({ ok: false, reason: "crypto_unavailable" });
    return false;
  }

  function broadcastPacketAsync(pkt) {
    return new Promise(function (resolve) {
      let settled = false;
      const done = function (res) {
        if (settled) return;
        settled = true;
        resolve(res || { ok: false });
      };
      const initiated = broadcastPacket(pkt, { onDispatch: done });
      if (!initiated) done({ ok: false, reason: "not_initiated" });
      setTimeout(function () { done({ ok: false, reason: "timeout" }); }, 6000);
    });
  }

  async function handleIncomingPacket(pkt) {
    if (!pkt || pkt.uid === tac.myId) return;
    if (typeof pkt.kind === "string" && (pkt.kind.startsWith("drone_live_") || pkt.kind.startsWith("drone_rtc_"))) {
      if (window.AzDroneLiveRx && typeof window.AzDroneLiveRx.handlePacket === "function") {
        await window.AzDroneLiveRx.handlePacket(pkt);
      }
      return;
    }
    if (pkt.kind === "sos_priority" && window.AzSosPriority && typeof window.AzSosPriority.handleIncomingPacket === "function") {
      window.AzSosPriority.handleIncomingPacket(pkt);
      return;
    }
    if ((pkt.kind === "integrity_ping" || pkt.kind === "integrity_ack") && window.AzIntegrityCheck && typeof window.AzIntegrityCheck.handleIncomingPacket === "function") {
      window.AzIntegrityCheck.handleIncomingPacket(pkt);
      return;
    }
    if (pkt.kind === "biometrics") {
      const target = tac.teammates[pkt.uid];
      const parsedBio = (window.AzBiometrics && typeof window.AzBiometrics.handleIncomingBiometrics === "function")
        ? window.AzBiometrics.handleIncomingBiometrics(pkt)
        : { fc: pkt.fc, spo2: pkt.spo2, temp: pkt.temp, status: pkt.status, severity: pkt.severity || "normal", reason: pkt.reason || "", ts: pkt.ts || Date.now() };
      if (target && parsedBio) {
        target.biometrics = parsedBio;
        if (tac.selectedMateUid === pkt.uid) renderMateInspectorContent();
      }
      return;
    }
    if (pkt.kind === "pos" && typeof pkt.lat === "number") {
      removeGhostForUid(pkt.uid);
      const prev = tac.teammates[pkt.uid];
      const hasPktCompass = pkt.headingSrc === "compass" && Number.isFinite(Number(pkt.heading));
      const hasLegacyHdg = typeof pkt.heading === "number" && Number.isFinite(pkt.heading) && pkt.heading !== 0;
      let heading = prev ? prev.heading : 0;
      let staticSince = prev ? (prev.staticSince || Date.now()) : Date.now();
      let movedNow = false;
      if (prev) {
        const d = calcDistAndBearing(prev.lat, prev.lng, pkt.lat, pkt.lng);
        if (d.dist > 2) { heading = d.bearing; staticSince = Date.now(); movedNow = true; }
      }
      if (hasPktCompass) {
        heading = ((Number(pkt.heading) % 360) + 360) % 360;
      } else if (!movedNow && hasLegacyHdg && (!prev || !Number.isFinite(prev.heading) || prev.heading === 0)) {
        heading = ((Number(pkt.heading) % 360) + 360) % 360;
      }
      const incomingEmergency = typeof pkt.emergency === "boolean" ? pkt.emergency : Boolean(prev && prev.emergency);
      const baseColorId = (pkt.colorId && (pkt.colorId !== "vermelho" || !incomingEmergency))
        ? pkt.colorId
        : ((prev && prev._prevColorId) || (prev && prev.colorId !== "vermelho" && prev.colorId) || "ouro");
      tac.teammates[pkt.uid] = {
        uid: pkt.uid,
        qra: pkt.qra,
        colorId: incomingEmergency ? "vermelho" : baseColorId,
        _prevColorId: incomingEmergency ? baseColorId : undefined,
        shape: normalizeOperatorShape(pkt.shape || (prev && prev.shape) || "triangulo"),
        crewRole: String(pkt.crewRole || (prev && prev.crewRole) || "").trim().slice(0, 20),
        subroomId: pkt.subroomId || (prev && prev.subroomId) || "geral",
        subroomName: pkt.subroomName || (prev && prev.subroomName) || "GERAL",
        joinedAt: typeof pkt.joinedAt === "number" ? pkt.joinedAt : (prev && prev.joinedAt ? prev.joinedAt : Date.now()),
        lat: pkt.lat,
        lng: pkt.lng,
        accuracyM: typeof pkt.accuracyM === "number" ? pkt.accuracyM : (prev ? prev.accuracyM : null),
        coordSource: pkt.coordSource || (prev ? prev.coordSource : ""),
        heading: heading,
        status: incomingEmergency ? "PRIORIDADE SOCORRO" : (pkt.status || (prev && prev.status) || "EM PATRULHA"),
        emergency: incomingEmergency,
        emergencyTs: incomingEmergency ? Date.now() : (prev ? prev.emergencyTs : 0),
        unitBpmCia: pkt.unitBpmCia || pkt.bpmCia || (prev ? prev.unitBpmCia : ""),
        phone: pkt.phone || (pkt.medicalSummary && pkt.medicalSummary.phone) || (prev ? prev.phone : ""),
        deviceRole: pkt.deviceRole || (prev ? prev.deviceRole : ""),
        biometrics: prev ? prev.biometrics : null,
        shareMedicalMode: pkt.shareMedicalMode || (prev ? prev.shareMedicalMode : "guarnicao"),
        medicalSummary: pkt.medicalSummary || (prev ? prev.medicalSummary : null),
        qth: pkt.qth || (prev ? prev.qth : ""),
        sentidoVia: pkt.sentidoVia || (prev ? prev.sentidoVia : ""),
        proxBairro: pkt.proxBairro || (prev ? prev.proxBairro : ""),
        moveHeadingDeg: typeof pkt.moveHeadingDeg === "number" ? pkt.moveHeadingDeg : (prev ? prev.moveHeadingDeg : null),
        moving: typeof pkt.moving === "boolean" ? pkt.moving : Boolean(prev && prev.moving),
        suburb: pkt.suburb || (prev ? prev.suburb : ""),
        staticSince: staticSince,
        batteryPct: typeof pkt.batteryPct === "number" ? pkt.batteryPct : (prev ? prev.batteryPct : null),
        offline: false,
        enlaceFailed: false,
        autoEnlaceStatusText: movedNow ? "" : ((prev && prev.autoEnlaceStatusText && prev.autoEnlaceStatusText.indexOf("SEM RESPOSTA") === -1) ? prev.autoEnlaceStatusText : ""),
        _lastAutoEnlaceAt: movedNow ? 0 : (prev ? (prev._lastAutoEnlaceAt || 0) : 0),
        ts: Date.now(),
        markers: prev ? prev.markers : []
      };
      const mateCol = tac.teammates[pkt.uid].colorId;
      if (mateCol && mateCol !== "vermelho" && tac.myColorId && tac.myColorId !== "vermelho" && mateCol === tac.myColorId) {
        const myJ = Number(tac.roomJoinedAt || 0);
        const mateJ = Number(tac.teammates[pkt.uid].joinedAt || 0);
        const shouldYield = (myJ > mateJ) || (myJ === mateJ && String(tac.myId || "") > String(pkt.uid || ""));
        if (shouldYield) {
          const taken = new Set(Object.values(tac.teammates).map((m) => m && m.colorId).filter(Boolean));
          const paletteOrder = ["azul", "ouro", "verde", "laranja", "ciano", "roxo", "lima", "branco"];
          const freeCid = paletteOrder.find((cid) => !taken.has(cid)) || "ouro";
          if (freeCid !== tac.myColorId) {
            tac.myColorId = freeCid;
            try { localStorage.setItem("az_tac_my_color", freeCid); } catch (_) {}
            const nextHex = typeof getColorHex === "function" ? getColorHex(freeCid) : "#EAB308";
            try { localStorage.setItem("az_geo_arrow_color", nextHex); } catch (_) {}
            if (typeof window.azimuteApplyMyArrowColor === "function") window.azimuteApplyMyArrowColor(nextHex);
            if (typeof window._azRenderAllTeamColorSwatches === "function") window._azRenderAllTeamColorSwatches();
            if (tac.myPos && typeof broadcastPacket === "function") {
              broadcastPacket({ kind: "pos", lat: tac.myPos.lat, lng: tac.myPos.lng, colorId: tac.myColorId, batteryPct: tac.myBatteryPct, status: typeof getEffectiveMyStatus === "function" ? getEffectiveMyStatus() : "EM PATRULHA" });
            }
            if (typeof showToast === "function") showToast("Cor ja em uso na sala — sua cor foi ajustada automaticamente.", 3800);
          }
        }
      }
      if (window.AzOperatorAccount) {
        const opPayload = {
          uid: pkt.uid,
          indicativo: pkt.qra,
          unitBpmCia: tac.teammates[pkt.uid].unitBpmCia,
          phone: tac.teammates[pkt.uid].phone,
          deviceRole: tac.teammates[pkt.uid].deviceRole,
          shareMedicalMode: tac.teammates[pkt.uid].shareMedicalMode,
          authorizedGuarnicao: Boolean(tac.roomCode),
          emergency: tac.teammates[pkt.uid].emergency,
          medicalSummary: tac.teammates[pkt.uid].medicalSummary || {},
          lat: pkt.lat,
          lng: pkt.lng,
          ts: Date.now()
        };
        if (tac.roomCode && typeof window.AzOperatorAccount.recordSharedShiftWithMate === "function") {
          window.AzOperatorAccount.recordSharedShiftWithMate(opPayload);
        } else if (typeof window.AzOperatorAccount.upsertRecurrentOperator === "function") {
          window.AzOperatorAccount.upsertRecurrentOperator(opPayload, { skipSync: true });
        }
      }
      if (window.AzSafety && typeof window.AzSafety.onTeammateTelemetryUpdated === "function") {
        window.AzSafety.onTeammateTelemetryUpdated(tac.teammates[pkt.uid], pkt);
      }
      tac.maps.forEach(function (m) { renderMateOnMap(tac.teammates[pkt.uid], m); });
      if (!tac.matePassivePegadas[pkt.uid]) {
        tac.matePassivePegadas[pkt.uid] = { qra: pkt.qra, colorId: pkt.colorId || "ciano", points: [] };
      } else {
        tac.matePassivePegadas[pkt.uid].qra = pkt.qra;
        tac.matePassivePegadas[pkt.uid].colorId = pkt.colorId || tac.matePassivePegadas[pkt.uid].colorId;
      }
      const addedMirror = appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, pkt.lat, pkt.lng, pkt.ts || Date.now());
      if (tac.teammates[pkt.uid].emergency) tac.visiblePegadasUids[pkt.uid] = true;
      if ((addedMirror || tac.teammates[pkt.uid].emergency) && tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
      renderOnlineMembersList();
      renderMateInspectorContent();
      updateBloodhoundVector();
      checkGeofenceProximityAlerts();
      if (typeof refreshDroneTargetsSelect === "function" && tac.droneMode) refreshDroneTargetsSelect();
      if (typeof followDroneTargetNow === "function" && tac.droneMode && !tac.droneFreeFlight && tac.droneFollowUid === pkt.uid) followDroneTargetNow(false);
    } else if (pkt.kind === "PEDIR_RASTRO") {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        broadcastPacket({
          kind: "DADOS_RASTRO",
          targetUid: pkt.uid,
          colorId: tac.myColorId,
          points: (tac.myPassivePegadas || []).slice(-160)
        });
      }
    } else if (pkt.kind === "DADOS_RASTRO" && Array.isArray(pkt.points)) {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        const cleanPts = pkt.points.filter(function (p) {
          return Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number";
        });
        tac.matePassivePegadas[pkt.uid] = {
          qra: pkt.qra || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].qra) || "ALIADO",
          colorId: pkt.colorId || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].colorId) || "ciano",
          points: cleanPts
        };
        if (tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
        showToast(`Pegadas recebidas: ${cleanPts.length} pontos de ${tac.matePassivePegadas[pkt.uid].qra}`);
      }
    } else if (pkt.kind === "status_update") {
      if (tac.teammates[pkt.uid]) {
        tac.teammates[pkt.uid].status = pkt.status || "EM PATRULHA";
        if (typeof pkt.crewRole === "string") tac.teammates[pkt.uid].crewRole = pkt.crewRole.trim().slice(0, 20);
        tac.maps.forEach(function (m) { renderMateOnMap(tac.teammates[pkt.uid], m); });
        renderMateInspectorContent();
        if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") window.AzTeamPanel.renderSummary();
        if (typeof syncWaGroupHeaderAndMembers === "function") syncWaGroupHeaderAndMembers();
      }
    } else if (pkt.kind === "shape_names_sync") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleShapeNamesSync === "function") {
        window.AzTeamPanel.handleShapeNamesSync(pkt);
      }
    } else if (pkt.kind === "trail_sync" && Array.isArray(pkt.coords)) {
      tac.mateTrails[pkt.uid] = {
        coords: pkt.coords,
        colorHex: pkt.colorHex || getColorHex(pkt.colorId)
      };
      renderTrailsOnMaps(true);
    } else if (pkt.kind === "drone_pos") {
      if (!tac.teammateDrones) tac.teammateDrones = {};
      if (pkt.active && typeof pkt.lng === "number" && typeof pkt.lat === "number") {
        tac.teammateDrones[pkt.uid] = {
          uid: pkt.uid,
          qra: pkt.qra || pkt.uid,
          colorHex: pkt.colorHex || getColorHex(pkt.colorId),
          lng: pkt.lng,
          lat: pkt.lat,
          bearing: Number(pkt.bearing) || 0,
          ts: Date.now()
        };
      } else {
        delete tac.teammateDrones[pkt.uid];
      }
      if (typeof window.renderTeammateDronesOnMaps === "function") window.renderTeammateDronesOnMaps();
    } else if (pkt.kind === "grg_sync") {
      if (typeof pkt.homeCode === "string") {
        tac.grgHomeCode = pkt.homeCode;
        localStorage.setItem("az_tac_grg_home", tac.grgHomeCode);
      }
      renderGrgGridOnMaps(pkt.cfg || null);
    } else if (pkt.kind === "enlace_ping" && pkt.pingId) {
      if (pkt.targetUid && pkt.targetUid !== tac.myId) return;
      const audioReady = Boolean(tac.audioCtx && tac.audioCtx.state === "running") && !tac.audioMuted;
      broadcastPacket({
        kind: "enlace_ack",
        pingId: pkt.pingId,
        targetUid: pkt.uid,
        colorId: tac.myColorId,
        batteryPct: tac.myBatteryPct,
        audioReady: audioReady
      });
    } else if (pkt.kind === "enlace_ack") {
      const autoPending = tac._autoEnlacePending && pkt.pingId ? tac._autoEnlacePending[pkt.pingId] : null;
      const isManualMatch = Boolean(tac.enlaceActivePing && pkt.pingId === tac.enlaceActivePing.pingId);
      if (autoPending) {
        clearTimeout(autoPending.timer);
        delete tac._autoEnlacePending[pkt.pingId];
      }
      const refSentAt = autoPending ? autoPending.sentAt : (isManualMatch ? tac.enlaceActivePing.sentAt : Date.now());
      const latMs = Math.max(1, Date.now() - refSentAt);
      const targetMate = tac.teammates[pkt.uid];
      if (targetMate) {
        targetMate.ts = Date.now();
        targetMate.offline = false;
        targetMate.enlaceFailed = false;
        targetMate.lastEnlaceLatencyMs = latMs;
        targetMate.autoEnlaceStatusText = `ENLACE CONFIRMADO (${latMs}ms)`;
        tac.maps.forEach(function (m) { renderMateOnMap(targetMate, m); });
        renderOnlineMembersList();
        if (tac.selectedMateUid === pkt.uid) renderMateInspectorContent();
      }
      if (isManualMatch) {
        tac.enlaceActivePing.acks[pkt.uid] = {
          uid: pkt.uid,
          qra: pkt.qra || "ALIADO",
          colorId: pkt.colorId || (targetMate && targetMate.colorId) || "ciano",
          latencyMs: latMs,
          batteryPct: typeof pkt.batteryPct === "number" ? pkt.batteryPct : (targetMate ? targetMate.batteryPct : null),
          audioReady: Boolean(pkt.audioReady)
        };
        if (typeof renderEnlaceResultsList === "function") renderEnlaceResultsList();
      }
    } else if (pkt.kind === "pinned_poll_start" && pkt.poll) {
      clearTimeout(tac._pinnedAutoCloseTimer);
      tac.activePinnedPoll = Object.assign({}, pkt.poll, { votes: pkt.poll.votes || {} });
      if (typeof renderPinnedPollBanner === "function") renderPinnedPollBanner();
      vibratePattern([160, 70, 160]);
      try { playTone(760, 1020, 0.15, 0.12); } catch (_) {}
      showToast(`MSG. FIXADA DE ${pkt.poll.authorQra || pkt.qra}: ${pkt.poll.question}`, 3800, true);
    } else if (pkt.kind === "pinned_poll_vote" && tac.activePinnedPoll && pkt.pollId === tac.activePinnedPoll.pollId) {
      tac.activePinnedPoll.votes[pkt.uid] = {
        uid: pkt.uid,
        qra: pkt.qra || "ALIADO",
        colorId: pkt.colorId || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].colorId) || "ciano",
        choice: pkt.choice
      };
      if (typeof renderPinnedPollBanner === "function") renderPinnedPollBanner();
      if (typeof checkPinnedPollAutoComplete === "function") checkPinnedPollAutoComplete();
    } else if (pkt.kind === "pinned_poll_close" && tac.activePinnedPoll && pkt.pollId === tac.activePinnedPoll.pollId) {
      if (typeof finalizeAndClosePinnedPoll === "function") finalizeAndClosePinnedPoll("remote_close");
    } else if (pkt.kind === "ptt_chunk" && pkt.audio) {
      enqueueWebmChunk(pkt.audio, pkt.qra, pkt.uid, pkt.subroomId, pkt.scope);
    } else if (pkt.kind === "rtc_offer" && pkt.targetUid === tac.myId && pkt.sdp) {
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(pkt.uid)) return;
      const offerMate = tac.teammates && tac.teammates[pkt.uid];
      if (!isIncomingCommsAllowed(pkt.subroomId || (offerMate && offerMate.subroomId), pkt.scope, offerMate && offerMate.emergency)) return;
      try {
        const pc = getOrCreateRtcPeer(pkt.uid, pkt.qra);
        await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        broadcastPacket({ kind: "rtc_answer", targetUid: pkt.uid, sdp: ans });
      } catch (_) {}
    } else if (pkt.kind === "rtc_answer" && pkt.targetUid === tac.myId && pkt.sdp) {
      try {
        const pc = tac.rtcPeers[pkt.uid];
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
      } catch (_) {}
    } else if (pkt.kind === "rtc_ice" && pkt.targetUid === tac.myId && pkt.candidate) {
      try {
        const pc = tac.rtcPeers[pkt.uid];
        if (pc) await pc.addIceCandidate(new RTCIceCandidate(pkt.candidate));
      } catch (_) {}
    } else if (pkt.kind === "rtc_tx_state") {
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(pkt.uid)) return;
      const rtcMate = tac.teammates && tac.teammates[pkt.uid];
      if (rtcMate) rtcMate._lastRtcScope = pkt.scope || "all";
      if (!isIncomingCommsAllowed(pkt.subroomId || (rtcMate && rtcMate.subroomId), pkt.scope, rtcMate && rtcMate.emergency)) return;
      tac.rtcRemoteTxUntilMs = pkt.speaking ? (Date.now() + 12000) : 0;
      syncRadioPriorityState();
      setSpeakerBanner(pkt.qra, Boolean(pkt.speaking));
    } else if (pkt.kind === "audio_kick" && pkt.targetUid === tac.myId) {
      if (pkt.kicked) {
        if (tac.isRecordingPtt) stopSelectedPtt();
        if (tac.rtcPeers && tac.rtcPeers[pkt.uid]) {
          try { tac.rtcPeers[pkt.uid].close(); } catch (_) {}
          delete tac.rtcPeers[pkt.uid];
        }
        if (tac.audioBlockedUids) tac.audioBlockedUids.add(pkt.uid);
        if (pkt.roomKick) {
          leaveRoomNow(true);
          showToast(`${pkt.qra || "OPERADOR"} removeu você da sala.`, 4500, true);
        } else {
          showToast(`${pkt.qra || "OPERADOR"} removeu você do canal de áudio.`, 4000, true);
        }
      } else {
        if (tac.audioBlockedUids) tac.audioBlockedUids.delete(pkt.uid);
        showToast(`${pkt.qra || "OPERADOR"} liberou seu canal de áudio.`);
      }
    } else if (pkt.kind === "run") {
      vibratePattern([180, 90, 180]);
      showToast(`${pkt.qra || "OPERADOR"} iniciou uma corrida (6–11 km/h)`, 3800);
    } else if (pkt.kind === "emergency_sos") {
      vibratePattern([240, 80, 240, 80, 320]);
      const mRec = tac.teammates[pkt.uid] || {
        uid: pkt.uid,
        qra: pkt.qra || "OPERADOR",
        colorId: "vermelho",
        shape: normalizeOperatorShape(pkt.shape || "triangulo"),
        subroomId: pkt.subroomId || "geral",
        subroomName: pkt.subroomName || "GERAL",
        joinedAt: pkt.joinedAt || Date.now(),
        lat: typeof pkt.lat === "number" ? pkt.lat : 0,
        lng: typeof pkt.lng === "number" ? pkt.lng : 0,
        heading: 0,
        markers: []
      };
      if (pkt.shape) mRec.shape = normalizeOperatorShape(pkt.shape);
      if (pkt.subroomId) mRec.subroomId = pkt.subroomId;
      if (pkt.subroomName) mRec.subroomName = pkt.subroomName;
      mRec.emergency = pkt.active !== false;
      if (mRec.emergency) {
        if (!mRec._prevColorId) mRec._prevColorId = mRec.colorId || "ciano";
        mRec.colorId = "vermelho";
        tac.visiblePegadasUids[pkt.uid] = true;
      } else if (mRec._prevColorId) {
        mRec.colorId = mRec._prevColorId;
        delete mRec._prevColorId;
      }
      mRec.status = pkt.active !== false ? "PRIORIDADE SOCORRO" : "EM PATRULHA";
      if (typeof pkt.lat === "number" && typeof pkt.lng === "number") {
        mRec.lat = pkt.lat;
        mRec.lng = pkt.lng;
      }
      if (typeof pkt.batteryPct === "number") mRec.batteryPct = pkt.batteryPct;
      if (pkt.unitBpmCia || pkt.bpmCia) mRec.unitBpmCia = pkt.unitBpmCia || pkt.bpmCia;
      if (pkt.phone) mRec.phone = pkt.phone;
      if (pkt.qth) mRec.qth = pkt.qth;
      if (pkt.sentidoVia) mRec.sentidoVia = pkt.sentidoVia;
      if (pkt.proxBairro) mRec.proxBairro = pkt.proxBairro;
      if (typeof pkt.moveHeadingDeg === "number") mRec.moveHeadingDeg = pkt.moveHeadingDeg;
      if (typeof pkt.moving === "boolean") mRec.moving = pkt.moving;
      if (pkt.suburb) mRec.suburb = pkt.suburb;
      if (pkt.medicalSummary) mRec.medicalSummary = pkt.medicalSummary;
      mRec.offline = false;
      mRec.enlaceFailed = false;
      if (!tac.matePassivePegadas[pkt.uid]) {
        tac.matePassivePegadas[pkt.uid] = { qra: mRec.qra, colorId: "vermelho", points: [] };
      } else if (mRec.emergency) {
        tac.matePassivePegadas[pkt.uid].colorId = "vermelho";
      }
      if (Array.isArray(pkt.trail) && pkt.trail.length > 0) {
        pkt.trail.forEach(function (pt) {
          const lt = Array.isArray(pt) ? Number(pt[0]) : Number(pt && pt.lat);
          const lg = Array.isArray(pt) ? Number(pt[1]) : Number(pt && (pt.lng != null ? pt.lng : pt.lon));
          const tsP = Array.isArray(pt) ? Number(pt[2] || 0) : Number((pt && pt.ts) || 0);
          if (Number.isFinite(lt) && Number.isFinite(lg)) {
            appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, lt, lg, tsP || Date.now());
          }
        });
      }
      if (typeof pkt.lat === "number" && typeof pkt.lng === "number") {
        appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, pkt.lat, pkt.lng, pkt.ts || Date.now());
      }
      mRec.trail = tac.matePassivePegadas[pkt.uid].points.slice(-40);
      mRec.ts = Date.now();
      tac.teammates[pkt.uid] = mRec;
      tac.maps.forEach(function (m) { renderMateOnMap(mRec, m); });
      if (mRec.emergency && tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
      renderMateInspectorContent();
      if (window.AzOperatorAccount && typeof window.AzOperatorAccount.upsertRecurrentOperator === "function") {
        window.AzOperatorAccount.upsertRecurrentOperator({
          uid: pkt.uid,
          indicativo: mRec.qra,
          unitBpmCia: mRec.unitBpmCia || "",
          phone: mRec.phone || "",
          shareMedicalMode: "guarnicao",
          authorizedGuarnicao: true,
          emergency: mRec.emergency,
          medicalSummary: mRec.medicalSummary || {},
          lat: mRec.lat,
          lng: mRec.lng,
          ts: Date.now()
        }, { skipSync: true });
      }
      if (window.AzSafety && typeof window.AzSafety.onTeammateTelemetryUpdated === "function") {
        window.AzSafety.onTeammateTelemetryUpdated(mRec, pkt);
      }
      renderOnlineMembersList();
      if (pkt.active !== false) {
        const batTxt = typeof pkt.batteryPct === "number" ? ` • Bat ${pkt.batteryPct}%` : "";
        showToast(`PRIORIDADE SOCORRO: ${pkt.qra || "EQUIPE"}${pkt.qth ? " (" + pkt.qth + ")" : ""}${batTxt}`, 6500, true);
      }
    } else if (pkt.kind === "k9_sync") {
      handleK9Sync(pkt);
    } else if (pkt.kind === "reagrupar" || pkt.kind === "reagrupar_cancel" || pkt.kind === "reagrupar_ack") {
      handleReagruparPacket(pkt);
    } else if (pkt.kind === "ponto_futuro" || pkt.kind === "ponto_futuro_cancel" || pkt.kind === "ponto_futuro_convergir") {
      handlePontoFuturoPacket(pkt);
    } else if (pkt.kind === "pin" && pkt.pin) {
      upsertTacticalPin(pkt.pin, true);
    } else if (pkt.kind === "wasp_sync" && pkt.item) {
      upsertWaspMarker(pkt.item, true);
      saveWaspsToStorage();
    } else if (pkt.kind === "wasp_sync_all" && Array.isArray(pkt.items)) {
      (tac.waspItems || []).forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
      tac.waspItems = [];
      pkt.items.forEach(function (it) { upsertWaspMarker(it, true); });
      saveWaspsToStorage();
      syncWaspHudBar();
    } else if (pkt.kind === "geom_sync" && pkt.geom) {
      if (!pkt.targetUid || pkt.targetUid === "ALL" || pkt.targetUid === tac.myId) {
        tac.tacticalGeoms.push(pkt.geom);
        renderTacticalGeomsOnMaps();
        showToast(`GEOMETRIA RECEBIDA: ${pkt.geom.label}`);
      }
    } else if (pkt.kind === "geom_sync_all" && Array.isArray(pkt.geoms)) {
      tac.tacticalGeoms = pkt.geoms;
      renderTacticalGeomsOnMaps();
    } else if (pkt.kind === "flags_sync_all" && Array.isArray(pkt.flags)) {
      tac.flags = pkt.flags;
      renderFlagsOnMaps(true);
    } else if (pkt.kind === "texts_sync_all" && Array.isArray(pkt.texts)) {
      tac.mapTexts = pkt.texts;
      renderMapTextsOnMaps(true);
    } else if (pkt.kind === "traces_sync_all" && Array.isArray(pkt.traces)) {
      tac.terrainTraces = pkt.traces;
      saveTerrainTracesToStorage();
      renderTerrainTracesOnMaps(true, true);
    } else if (pkt.kind === "floorplans_sync_all" && Array.isArray(pkt.floorplans)) {
      tac.floorplans = pkt.floorplans;
      saveFloorplansToStorage();
      renderFloorplansOnMaps(true, true);
    } else if (pkt.kind === "del_pin" && pkt.pinId) {
      deletePinById(pkt.pinId, true);
    } else if (pkt.kind === "circle") {
      renderCircleOnMaps(pkt.lng, pkt.lat, pkt.radius, true);
    } else if (pkt.kind === "clear_circle") {
      clearCircleFromMaps(true);
    } else if (pkt.kind === "ruler") {
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", pkt.coords || [], "#22C55E", true);
    } else if (pkt.kind === "draw_strokes") {
      tac.drawStrokes = Array.isArray(pkt.strokes) ? pkt.strokes : [];
      renderFreehandStrokes(true);
    } else if (pkt.kind === "crumb_route") {
      tac.breadcrumbs = Array.isArray(pkt.crumbs) ? pkt.crumbs : [];
      renderBreadcrumbRoute(true);
    } else if (pkt.kind === "sync_hello") {
      const now = Date.now();
      if (!tac._lastSnapshotSentAt || now - tac._lastSnapshotSentAt > 4000) {
        tac._lastSnapshotSentAt = now;
        const jitter = 150 + Math.floor(Math.random() * 380);
        setTimeout(function () {
          if (!tac.roomJoined) return;
          const nonGhostPins = (tac.pins || []).filter(function (p) { return !p.isGhost; }).slice(-40).map(function (p) {
            return { id: p.id, type: p.type, label: p.label, rawTitle: p.rawTitle, colorHex: p.colorHex, iconId: p.iconId || "padrao", camAngleDeg: p.camAngleDeg || 0, lng: p.lng, lat: p.lat };
          });
          if (!nonGhostPins.length && !(tac.waspItems || []).length && !(tac.tacticalGeoms || []).length && !(tac.flags || []).length && !(tac.breadcrumbs || []).length) return;
          broadcastPacket({
            kind: "sync_snapshot",
            targetUid: pkt.uid,
            pins: nonGhostPins,
            wasps: cloneTacData((tac.waspItems || []).slice(-35)),
            geoms: cloneTacData((tac.tacticalGeoms || []).slice(-20)),
            flags: cloneTacData((tac.flags || []).slice(-25)),
            crumbs: cloneTacData((tac.breadcrumbs || []).slice(-30))
          });
        }, jitter);
      }
    } else if (pkt.kind === "sync_snapshot") {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        let merged = 0;
        if (Array.isArray(pkt.pins)) {
          const seenPins = new Set((tac.pins || []).map(function (p) { return p.id; }));
          pkt.pins.forEach(function (p) {
            if (p && p.id && !seenPins.has(p.id) && typeof p.lat === "number") {
              seenPins.add(p.id);
              upsertTacticalPin(p, true);
              merged++;
            }
          });
        }
        if (Array.isArray(pkt.wasps)) {
          const seenWasps = new Set((tac.waspItems || []).map(function (w) { return w.id; }));
          pkt.wasps.forEach(function (w) {
            if (w && w.id && !seenWasps.has(w.id)) {
              seenWasps.add(w.id);
              upsertWaspMarker(w, true);
              merged++;
            }
          });
          if (pkt.wasps.length) { saveWaspsToStorage(); syncWaspHudBar(); }
        }
        if (Array.isArray(pkt.geoms)) {
          const seenGeoms = new Set((tac.tacticalGeoms || []).map(function (g) { return g.id; }));
          pkt.geoms.forEach(function (g) {
            if (g && g.id && !seenGeoms.has(g.id)) { tac.tacticalGeoms.push(g); merged++; }
          });
          if (pkt.geoms.length) renderTacticalGeomsOnMaps();
        }
        if (Array.isArray(pkt.flags)) {
          const seenFlags = new Set((tac.flags || []).map(function (f) { return f.id; }));
          pkt.flags.forEach(function (f) {
            if (f && f.id && !seenFlags.has(f.id)) { tac.flags.push(f); merged++; }
          });
          if (pkt.flags.length) renderFlagsOnMaps(true);
        }
        if (Array.isArray(pkt.crumbs) && pkt.crumbs.length && (!tac.breadcrumbs || !tac.breadcrumbs.length)) {
          tac.breadcrumbs = pkt.crumbs;
          renderBreadcrumbRoute(true);
          merged++;
        }
        if (merged > 0) {
          showToast("Snapshot P2P aplicado (" + merged + " itens táticos sincronizados)");
        }
        if (window.AzRuntime && window.AzRuntime.events) {
          window.AzRuntime.events.emit("sync:snapshot_applied", { fromUid: pkt.uid, mergedCount: merged, ts: Date.now() });
        }
      }
    } else if (pkt.kind === "state_sync_req") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleStateSyncReq === "function") {
        window.AzTeamPanel.handleStateSyncReq(pkt);
      }
    } else if (pkt.kind === "state_sync_res") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleStateSyncRes === "function") {
        window.AzTeamPanel.handleStateSyncRes(pkt);
      }
    } else if (pkt.kind === "subrooms_sync") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleSubroomsSync === "function") {
        window.AzTeamPanel.handleSubroomsSync(pkt);
      }
    } else if (pkt.kind === "rede_pkt" || pkt.kind === "rede_profile_sync" || pkt.kind === "rede_member_kick") {
      if (pkt.kind === "rede_profile_sync" && pkt.uid && pkt.uid !== tac.myId) {
        const tm = tac.teammates[pkt.uid] || { uid: pkt.uid, markers: [] };
        if (pkt.qra) tm.qra = String(pkt.qra).toUpperCase().slice(0, 20);
        if (pkt.funcRole) { tm.funcRole = String(pkt.funcRole).slice(0, 28); tm.crewRole = tm.funcRole; tm.shape = resolveShapeForFunctionRole(tm.funcRole, tm.shape); }
        if (pkt.viaturaPrefixo != null) tm.viaturaPrefixo = String(pkt.viaturaPrefixo).slice(0, 24);
        if (pkt.emblemaDataUrl != null) tm.emblemaDataUrl = String(pkt.emblemaDataUrl).slice(0, 85000);
        if (pkt.status) tm.status = String(pkt.status).slice(0, 32);
        tac.teammates[pkt.uid] = tm;
        if (Number.isFinite(tm.lat) && Number.isFinite(tm.lng)) tac.maps.forEach(function (mp) { renderMateOnMap(tm, mp); });
        renderOnlineMembersList();
      }
      if (window.AzRedeMensagens && typeof window.AzRedeMensagens.handlePacket === "function") {
        window.AzRedeMensagens.handlePacket(pkt);
      }
    } else if (pkt.kind === "msg" && pkt.text) {
      const senderMateMsg = tac.teammates && tac.teammates[pkt.uid];
      const isEmMsg = Boolean(pkt.isEmergency || (senderMateMsg && senderMateMsg.emergency) || /\[EMERG[EÊ]NCIA/i.test(String(pkt.text || "")));
      const allowedMsg = isIncomingCommsAllowed(pkt.subroomId || (senderMateMsg && senderMateMsg.subroomId), pkt.scope, isEmMsg);
      if (!pkt._isSyncReplay && allowedMsg) {
        vibratePattern([180, 80, 180]);
        showToast(`[${pkt.qra}]: ${pkt.text}`, 4200);
        speakReceivedTacticalText(`${pkt.qra}: ${pkt.text}`);
      }
    } else if (pkt.kind === "photo_msg" && pkt.dataUrl) {
      const senderMatePh = tac.teammates && tac.teammates[pkt.uid];
      if (isIncomingCommsAllowed(pkt.subroomId || (senderMatePh && senderMatePh.subroomId), pkt.scope, senderMatePh && senderMatePh.emergency)) {
        vibratePattern([180, 80, 180]);
        showToast(`Foto recebida de ${pkt.qra || "ALIADO"}`, 4200);
      }
    } else if (pkt.kind === "leave") {
      const mate = tac.teammates[pkt.uid];
      if (mate) {
        mate.markers.forEach(function (i) { i.marker.remove(); });
        delete tac.teammates[pkt.uid];
        renderOnlineMembersList();
        if (tac.ghostEnabled && typeof mate.lat === "number") {
          const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          upsertTacticalPin({ id: "ghost_" + mate.uid, type: "ghost", isGhost: true, lastSeenStr: nowStr, label: `[OFF] ${mate.qra}`, rawTitle: mate.qra, colorHex: "#9CA3AF", lng: mate.lng, lat: mate.lat }, true);
        }
      }
    }
    if (_incomingPacketListeners.size > 0) {
      const fns = Array.from(_incomingPacketListeners);
      for (let i = 0; i < fns.length; i++) {
        try { await fns[i](pkt); } catch (_) {}
      }
    }
  }

  if (tac.bc) {
    tac.bc.onmessage = function (ev) {
      if (!ev.data || !tac.roomCode || ev.data.room !== tac.roomCode.toUpperCase()) return;
      if (ev.data.pcmFrame) {
        playBinaryPcmFrame(ev.data.pcmFrame);
        return;
      }
      const secretKey = getRoomSecretKey();
      if (window.AzCrypto && typeof window.AzCrypto.decryptJson === "function") {
        window.AzCrypto.decryptJson(ev.data.data, secretKey).then(function (pkt) {
          if (pkt) handleIncomingPacket(pkt);
        }).catch(function () {});
      }
    };
  }

  /* =====================================================================
     GPS CONTÍNUO & CONTENÇÃO ESTRITA DO BOTÃO AZUL NA GEOLOCALIZAÇÃO
     ===================================================================== */
  function readLocalBattery() {
    if (!navigator.getBattery) return;
    navigator.getBattery().then(function (b) {
      tac.myBatteryPct = Math.round((b.level || 0) * 100);
    }).catch(function () {});
  }

  function isMapTabVisible() {
    const viewGps = document.getElementById("view-gps");
    if (document.body.classList.contains("az-map-expanded") && (!viewGps || !viewGps.classList.contains("hidden"))) {
      return true;
    }
    const geo = document.getElementById("azGeoMap");
    if (!geo) return false;
    let cur = geo;
    while (cur && cur !== document.body) {
      const cs = window.getComputedStyle(cur);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      cur = cur.parentElement;
    }
    return true;
  }

  // Controle Único Inteligente de PTT & Visibilidade por Sessão
  function syncSinglePttMode() {
    const group = document.getElementById("azFloatingPttGroup");
    const stage = document.getElementById("azGeoStage");
    const dockPtt = document.getElementById("azPttHoldBtn");
    const waModal = document.getElementById("azWhatsappGroupModal");
    const waPtt = document.getElementById("azWaPttBtn");
    const endBtn = document.getElementById("azEndSessionBtn");
    const waOpen = Boolean(waModal && waModal.style.display === "flex");
    const dockOpen = Boolean(tac.dockOpen);
    const mapVis = isMapTabVisible();
    const inRoom = isLocalOnlineInRoom();

    if (endBtn) endBtn.style.display = inRoom ? "inline-flex" : "none";
    ["azCommsLeaveBtn", "azCommsMuteBtn", "azCommsEnlaceBtn", "azCommsOpenGroupBtn", "azCommsPinnedPollBtn"].forEach(function (cid) {
      const el = document.getElementById(cid);
      if (el) el.style.display = inRoom ? "" : "none";
    });
    if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.setOverlaySessionState === "function") {
      window.AzNexos.native.setOverlaySessionState({
        active: inRoom,
        roomCode: inRoom ? tac.roomCode : "",
        uid: tac.myId,
        qra: tac.myQra || "OPERADOR",
        colorId: tac.emergencyActive ? "vermelho" : (tac.myColorId || "ouro"),
        status: tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus(),
        shape: normalizeOperatorShape(tac.myShape),
        crewRole: tac.myCrewRole || "",
        subroomId: tac.mySubroomId || "geral",
        subroomName: tac.mySubroomName || "GERAL",
        emergency: Boolean(tac.emergencyActive),
        lat: tac.myPos ? tac.myPos.lat : undefined,
        lng: tac.myPos ? tac.myPos.lng : undefined
      });
    }

    if (!inRoom) {
      if (group) {
        if (stage && group.parentElement !== stage) stage.appendChild(group);
        group.classList.remove("is-visible", "is-global-float");
        group.style.left = "";
        group.style.top = "";
      }
      if (dockPtt) dockPtt.style.display = "none";
      if (waPtt) waPtt.style.display = "none";
      return;
    }

    if (waOpen) {
      if (group) group.classList.remove("is-visible", "is-global-float");
      if (dockPtt) dockPtt.style.display = "none";
      if (waPtt) waPtt.style.display = "";
      return;
    }
    if (dockOpen) {
      if (group) group.classList.remove("is-visible", "is-global-float");
      if (dockPtt) dockPtt.style.display = "block";
      if (waPtt) waPtt.style.display = "none";
      return;
    }

    if (dockPtt) dockPtt.style.display = "none";
    if (waPtt) waPtt.style.display = "none";
    if (!group) return;

    if (mapVis) {
      if (stage && group.parentElement !== stage) stage.appendChild(group);
      group.classList.remove("is-global-float");
      group.style.left = "";
      group.style.top = "";
      group.style.right = "";
      group.style.bottom = "";
      group.classList.add("is-visible");
    } else {
      if (group.parentElement !== document.body) document.body.appendChild(group);
      group.classList.add("is-global-float");
      group.classList.add("is-visible");
      const safe = computeSafeFloatingPttPos(group);
      group.style.left = safe.left + "px";
      group.style.top = safe.top + "px";
      group.style.right = "auto";
      group.style.bottom = "auto";
    }
  }

  const _hudDomCache = {
    topShell: null, topSlot: null, lockBtn: null, centerFab: null, stage: null,
    redeText: null, unitLine: null, streetLine: null,
    lastVis: null, lastUnitText: "", lastStreetText: ""
  };
  function updateHud() {
    const vis = isMapTabVisible();
    const visChanged = _hudDomCache.lastVis !== vis;
    _hudDomCache.lastVis = vis;
    document.body.classList.toggle("az-map-fullscreen", vis);
    const topShell = _hudDomCache.topShell || (_hudDomCache.topShell = document.getElementById("azTopHudShell"));
    const topSlot = _hudDomCache.topSlot || (_hudDomCache.topSlot = document.getElementById("azTopHudSlot"));
    if (topShell) {
      if (document.body.classList.contains("az-map-expanded")) {
        if (topShell.parentElement !== document.body) document.body.appendChild(topShell);
      } else if (topSlot && topShell.parentElement !== topSlot) {
        topSlot.appendChild(topShell);
      }
      topShell.classList.toggle("is-visible", vis);
    }
    const lockBtn = _hudDomCache.lockBtn || (_hudDomCache.lockBtn = document.getElementById("azLockMapDrawBtn"));
    if (lockBtn) lockBtn.classList.toggle("is-visible", vis);
    syncSinglePttMode();
    renderEdgeIndicators();

    // Contém #azGeoCenterFab estritamente dentro do mapa (#azGeoStage)
    const centerFab = _hudDomCache.centerFab || (_hudDomCache.centerFab = document.getElementById("azGeoCenterFab"));
    if (centerFab) {
      const stage = _hudDomCache.stage || (_hudDomCache.stage = document.getElementById("azGeoStage"));
      if (stage && centerFab.parentElement !== stage) stage.appendChild(centerFab);
      centerFab.style.setProperty("display", vis ? "inline-flex" : "none", "important");
    }
    if (!vis) closeDock();

    const redeEl = _hudDomCache.redeText || (_hudDomCache.redeText = document.getElementById("statusBarRedeText"));
    const unitEl = _hudDomCache.unitLine || (_hudDomCache.unitLine = document.getElementById("azHudUnitNetLine"));
    const streetEl = _hudDomCache.streetLine || (_hudDomCache.streetLine = document.getElementById("azHudStreetLine"));
    const redeBtnText = (redeEl?.textContent || "").trim() || "Aguardando GPS";
    const nextUnit = tac.roomCode ? `${redeBtnText} • ${tac.roomCode}` : redeBtnText;
    if (unitEl && _hudDomCache.lastUnitText !== nextUnit) {
      _hudDomCache.lastUnitText = nextUnit;
      unitEl.textContent = nextUnit;
    }
    const qthStreet = (typeof azimuteLastStreet === "string" && azimuteLastStreet && !/Sincronizando/i.test(azimuteLastStreet))
      ? ((window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
          ? window.AzContracts.formatUnifiedQthDisplay({
              street: azimuteLastStreet,
              baseVerifiedNoNumber: Boolean(window.azLatestTrustedQth && window.azLatestTrustedQth.value && window.azLatestTrustedQth.value.baseVerifiedNoNumber),
              suburb: typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "",
              city: typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : ""
            })
          : (azimuteLastStreet + (typeof azimuteCurrentSuburb === "string" && azimuteCurrentSuburb ? " • " + azimuteCurrentSuburb : "")))
      : (tac.resolvedAddress || "");
    if (streetEl && qthStreet && _hudDomCache.lastStreetText !== qthStreet) {
      _hudDomCache.lastStreetText = qthStreet;
      streetEl.textContent = qthStreet;
    }
    if (typeof window.azRefreshMovementReferenceUi === "function") {
      window.azRefreshMovementReferenceUi();
    }
    if (vis && visChanged) {
      if (typeof window.azSyncExpandedViewportVars === "function") window.azSyncExpandedViewportVars();
      if (window.azGeoMap && typeof window.azGeoMap.resize === "function") {
        window.azGeoMap.resize();
      }
      tac.maps.forEach(function (m) {
        Object.values(tac.teammates).forEach(function (mate) { renderMateOnMap(mate, m); });
      });
    }
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      updateBloodhoundVector();
    } else if (!_lastBhEmptyCleared) {
      updateBloodhoundVector();
    }
  }

  async function resolveAddr(lat, lng) {
    const hdg = (window.azimuteCurrentGps && typeof window.azimuteCurrentGps.heading === "number") ? window.azimuteCurrentGps.heading : null;
    const vecHit = (typeof window.azResolveInstantLocalStreet === "function")
      ? window.azResolveInstantLocalStreet(lat, lng, hdg)
      : null;
    if (vecHit && vecHit.street && vecHit.distM <= 24) {
      const vecFull = (window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
        ? window.AzContracts.formatUnifiedQthDisplay({
            street: vecHit.street,
            number: vecHit.houseNumber || "",
            suburb: typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "",
            city: typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : ""
          })
        : (vecHit.street + (vecHit.houseNumber ? ", " + vecHit.houseNumber : ""));
      tac.resolvedAddress = vecFull;
      updateHud();
    }
    const k = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (k === tac.lastGeocodeKey && tac.resolvedAddress) return;
    tac.lastGeocodeKey = k;
    if (!tac.resolvedAddress) tac.resolvedAddress = `LAT ${lat.toFixed(5)}, LNG ${lng.toFixed(5)}`;
    try {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2500) : null;
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=pt-BR`, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      const d = await res.json();
      if (d && d.address && d.address.road) {
        let revRoad = String(d.address.road).trim();
        const revSub = d.address.suburb || d.address.neighbourhood || (typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "");
        const revCity = d.address.city || d.address.town || (typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : "");
        let num = (window.AzContracts && typeof window.AzContracts.extractHouseNumberFromReverseData === "function")
          ? window.AzContracts.extractHouseNumberFromReverseData(d, revRoad)
          : (d.address.house_number ? String(d.address.house_number).trim() : "");
        if (!num && vecHit && vecHit.houseNumber) num = String(vecHit.houseNumber).trim();
        if (!num && window.AzIdb && typeof window.AzIdb.lookupOfflineQth === "function") {
          const off = await window.AzIdb.lookupOfflineQth(lat, lng, { preferredRoad: revRoad, maxDistM: 180 }).catch(function () { return null; });
          if (off && off.number) num = String(off.number).trim();
        }
        const trustedVal = window.azLatestTrustedQth && window.azLatestTrustedQth.value ? window.azLatestTrustedQth.value : null;
        if (!num && trustedVal && trustedVal.number && window.AzContracts && typeof window.AzContracts.isSameNormalizedRoad === "function" && window.AzContracts.isSameNormalizedRoad(trustedVal.street, revRoad)) {
          num = String(trustedVal.number).trim();
        }
        if (window.AzContracts && typeof window.AzContracts.applyScopedStreetDictionary === "function") {
          const dictApplied = window.AzContracts.applyScopedStreetDictionary({
            roadName: revRoad,
            title: revRoad,
            subtitle: [revSub, revCity].filter(Boolean).join(" "),
            lat: lat,
            lng: lng,
            houseNumber: num
          });
          if (dictApplied && dictApplied.roadName) revRoad = dictApplied.roadName;
        }
        tac.resolvedAddress = (window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
          ? window.AzContracts.formatUnifiedQthDisplay({
              street: revRoad,
              number: num,
              suburb: revSub,
              city: revCity
            })
          : (revRoad + (num ? ", " + num : "") + (d.address.suburb ? ` • ${d.address.suburb}` : ""));
        updateHud();
      }
    } catch (_) {}
  }

  function onNewPosition(pos) {
    if (!pos || !pos.coords || pos.coords.rejectedSpike) return;
    const now = Date.now();
    const lat = pos.coords.latitude, lng = pos.coords.longitude;
    const stationaryOrSuppressed = Boolean(pos.coords.stationaryLocked || pos.coords.suppressCourse);
    let speedKmh = !stationaryOrSuppressed && typeof pos.coords.speed === "number" && pos.coords.speed >= 0 ? pos.coords.speed * 3.6 : 0;
    if (!stationaryOrSuppressed && !speedKmh && tac.prevPos) {
      const dt = (now - tac.prevPos.ts) / 1000;
      if (dt >= 2 && dt <= 15) speedKmh = (calcDistAndBearing(tac.prevPos.lat, tac.prevPos.lng, lat, lng).dist / dt) * 3.6;
    }
    if (!stationaryOrSuppressed && speedKmh >= 7.0 && speedKmh <= 26.0 && now - tac.lastRunAlert > 25000) {
      tac.lastRunAlert = now;
      broadcastPacket({ kind: "run" });
    }
    tac.prevPos = { lat: lat, lng: lng, ts: now };
    trackShiftGpsFix(lat, lng, speedKmh, pos.coords.accuracy);
    tac.myPos = {
      lat: lat,
      lng: lng,
      accuracy: typeof pos.coords.accuracy === "number" ? pos.coords.accuracy : null,
      coordSource: pos.coords.source || ""
    };
    window.azimuteCurrentGps = {
      seq: pos.coords.seq,
      lat: lat,
      lng: lng,
      rawLat: pos.coords.rawLat,
      rawLng: pos.coords.rawLng,
      filtered: Boolean(pos.coords.filtered),
      moved: pos.coords.moved !== false,
      stationaryLocked: Boolean(pos.coords.stationaryLocked),
      suppressCourse: Boolean(pos.coords.suppressCourse),
      accuracy: pos.coords.accuracy,
      altitude: pos.coords.altitude,
      speed: pos.coords.speed,
      heading: pos.coords.heading,
      ts: pos.coords.ts || now
    };
    if (typeof window.azimuteOnMainGpsFix === "function" && typeof pos.coords.seq !== "number") {
      try { window.azimuteOnMainGpsFix(pos.coords); } catch (_) {}
    }
    if (typeof pos.coords.accuracy !== "number" || pos.coords.accuracy <= 45) {
      const addedPeg = appendPointToPegadasBuffer(tac.myPassivePegadas, lat, lng, now);
      if (addedPeg) {
        if (!window._azPegSaveTimer) {
          window._azPegSaveTimer = setTimeout(function () {
            window._azPegSaveTimer = 0;
            try { localStorage.setItem("az_tac_passive_pegadas_v1", JSON.stringify(tac.myPassivePegadas)); } catch (_) {}
          }, 6000);
        }
        if (tac.visiblePegadasUids && tac.visiblePegadasUids[tac.myId]) renderPegadasOnMaps();
      }
    }
    if (tac.trailActive) {
      const lastPt = tac.myTrailCoords[tac.myTrailCoords.length - 1];
      const stepDist = lastPt ? calcDistAndBearing(lastPt[1], lastPt[0], lat, lng).dist : 999;
      if (stepDist >= 4) {
        tac.myTrailCoords.push([lng, lat]);
        renderTrailsOnMaps(false);
      }
    }
    resolveAddr(lat, lng);
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      updateBloodhoundVector();
    }
    checkGeofenceProximityAlerts();
    if (typeof followDroneTargetNow === "function" && tac.droneMode && !tac.droneFreeFlight && tac.droneFollowUid === "__SELF__") followDroneTargetNow(false);
    const myEffStatus = tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus();
    if (typeof window.azUpdateSelfStatusBadge === "function") {
      window.azUpdateSelfStatusBadge(myEffStatus, tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId));
    }
    const dockGrp = document.getElementById("azDockGroupBox");
    const sumMod = document.getElementById("azTeamSummaryModal");
    if ((dockGrp && dockGrp.open) || (sumMod && sumMod.classList.contains("is-open"))) {
      renderOnlineMembersList();
    }
    const mRefLive = typeof window.azRefreshMovementReferenceUi === "function"
      ? window.azRefreshMovementReferenceUi()
      : (window.azLatestMovementRef || null);
    if (tac.roomCode) {
      broadcastPacket(buildMyPosTelemetryPacket(lat, lng, myEffStatus, mRefLive));
    }
  }

  let _azTacGpsUnsub = null;
  function monitorGps() {
    readLocalBattery();
    if (window.AzRuntime && window.AzRuntime.gps) {
      if (!_azTacGpsUnsub) {
        _azTacGpsUnsub = window.AzRuntime.gps.subscribe(function (fix) {
          onNewPosition({ coords: fix });
        });
      }
      window.AzRuntime.gps.start(false);
      window.AzRuntime.gps.requestImmediateFix();
      return;
    }
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(onNewPosition, function () {}, { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 });
  }

  if (window.AzRuntime && window.AzRuntime.gps) {
    _azTacGpsUnsub = window.AzRuntime.gps.subscribe(function (fix) {
      onNewPosition({ coords: fix });
    });
    window.AzRuntime.gps.start(false);
  } else if (navigator.geolocation) {
    navigator.geolocation.watchPosition(onNewPosition, function () {}, { enableHighAccuracy: true, maximumAge: 0 });
  }

  // Sincronia de Viewport Real + Altura Segura do Cabeçalho em Paisagem/Tela Cheia
  (function () {
    const group = document.getElementById("azFloatingPttGroup");
    const dragHandle = document.getElementById("azPttDragHandle");
    function clampFloatingPttIntoViewport() {
      if (!group) return;
      if (group.classList.contains("is-global-float")) {
        syncSinglePttMode();
        return;
      }
      group.style.left = "";
      group.style.top = "";
      group.style.right = "";
      group.style.bottom = "";
    }
    if (group && dragHandle) {
      let dragging = false, startX = 0, startY = 0, origL = 0, origT = 0;
      dragHandle.addEventListener("pointerdown", function (ev) {
        if (!group.classList.contains("is-global-float")) return;
        ev.preventDefault(); ev.stopPropagation();
        dragging = true;
        const r = group.getBoundingClientRect();
        startX = ev.clientX; startY = ev.clientY;
        origL = r.left; origT = r.top;
        try { dragHandle.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      dragHandle.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        const vvW = window.innerWidth || 360;
        const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        const gW = group.offsetWidth || 96;
        const gH = group.offsetHeight || 38;
        const nx = Math.min(Math.max(8, origL + (ev.clientX - startX)), Math.max(8, vvW - gW - 8));
        const ny = Math.min(Math.max(48, origT + (ev.clientY - startY)), Math.max(48, vvH - gH - 64));
        tac.floatPttPos = { left: nx, top: ny };
        group.style.left = nx + "px";
        group.style.top = ny + "px";
      });
      function endPttDrag() {
        if (dragging && tac.floatPttPos) saveFloatPttPos(tac.floatPttPos);
        dragging = false;
      }
      dragHandle.addEventListener("pointerup", endPttDrag);
      dragHandle.addEventListener("pointercancel", endPttDrag);
    }
    function syncExpandedViewportVars() {
      const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      document.documentElement.style.setProperty("--az-vv-h", Math.round(vvH) + "px");
      const navEl = document.getElementById("mobileBottomNav");
      let bnavH = 0;
      if (navEl && !document.body.classList.contains("az-map-expanded")) {
        const navCs = window.getComputedStyle(navEl);
        if (navCs.display !== "none" && navCs.visibility !== "hidden") {
          const navRect = navEl.getBoundingClientRect();
          if (navRect.height > 0) bnavH = Math.ceil(navRect.height);
        }
      }
      document.documentElement.style.setProperty("--az-bnav-h", bnavH + "px");
      const topShell = document.getElementById("azTopHudShell");
      const csRoot = window.getComputedStyle(document.documentElement);
      const nativeTopPx = parseFloat(csRoot.getPropertyValue("--az-native-top") || "0") || 0;
      let hudSafe = Math.max(54, Math.ceil(54 + nativeTopPx));
      if ((document.body.classList.contains("az-map-fullscreen") || document.body.classList.contains("az-map-expanded")) && topShell) {
        const rect = topShell.getBoundingClientRect();
        if (rect.height > 0) {
          const topRef = rect.top >= 0 && rect.top < 120 ? rect.bottom : (rect.height + nativeTopPx + 10);
          hudSafe = Math.max(hudSafe, Math.ceil(topRef + 12));
        }
      }
      document.documentElement.style.setProperty("--az-top-hud-safe", hudSafe + "px");
      clampFloatingPttIntoViewport();
    }
    window.azSyncExpandedViewportVars = syncExpandedViewportVars;
    syncExpandedViewportVars();
    window.addEventListener("resize", syncExpandedViewportVars);
    window.addEventListener("orientationchange", function () {
      setTimeout(function () {
        syncExpandedViewportVars();
        if (window.azGeoMap && typeof window.azGeoMap.resize === "function") window.azGeoMap.resize();
        renderEdgeIndicators();
      }, 180);
    });

    function syncKbLandscape() {
      syncExpandedViewportVars();
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncKbLandscape);
      window.visualViewport.addEventListener("scroll", syncKbLandscape);
    }
    document.addEventListener("focusin", function (ev) {
      const t = ev.target;
      if (!t || (t.tagName !== "INPUT" && t.tagName !== "TEXTAREA")) return;
      if (t.tagName === "INPUT" && /^(checkbox|radio|range|file|button|submit|color|hidden)$/i.test(String(t.type || ""))) return;
      document.body.classList.add("kb-landscape-active");
      syncKbLandscape();
      setTimeout(function () {
        try { t.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {}
      }, 150);
    });
    document.addEventListener("focusout", function () {
      setTimeout(function () {
        const ae = document.activeElement;
        if (!ae || (ae.tagName !== "INPUT" && ae.tagName !== "TEXTAREA")) {
          document.body.classList.remove("kb-landscape-active");
          clampFloatingPttIntoViewport();
        }
      }, 120);
    });
  })();

  // Municípios de MG personalizados (+ Adicionar município com persistência no localStorage)
  (function () {
    const KEY = "az_custom_cities_v1";
    const box = document.getElementById("azGeoCities");
    const inp = document.getElementById("azAddMunInput");
    const btn = document.getElementById("azAddMunBtn");
    if (!box) return;
    function loadCustom() { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (_) { return []; } }
    function saveCustom(arr) { try { localStorage.setItem(KEY, JSON.stringify(arr)); } catch (_) {} }
    function renderCustomButtons() {
      box.querySelectorAll("[data-custom-city]").forEach(function (n) { n.remove(); });
      loadCustom().forEach(function (c, idx) {
        const wrap = document.createElement("div");
        wrap.setAttribute("data-custom-city", "1");
        wrap.style.cssText = "display:flex;gap:3px;align-items:stretch;";
        const b = document.createElement("button");
        b.type = "button";
        b.className = "az-geo-btn subtle";
        b.style.cssText = "flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        b.textContent = c.name;
        b.addEventListener("click", function () {
          const m = getActiveMap();
          if (m) m.flyTo({ center: [c.lng, c.lat], zoom: 13, essential: true });
          document.getElementById("azGeoMunBox")?.classList.remove("is-open");
        });
        const del = document.createElement("button");
        del.type = "button";
        del.className = "az-geo-btn subtle";
        del.style.cssText = "padding:0 7px;color:#F87171;";
        del.textContent = "✕";
        del.title = "Remover município";
        del.addEventListener("click", function () {
          const arr = loadCustom();
          arr.splice(idx, 1);
          saveCustom(arr);
          renderCustomButtons();
        });
        wrap.appendChild(b);
        wrap.appendChild(del);
        box.appendChild(wrap);
      });
    }
    renderCustomButtons();
    if (btn && inp) {
      btn.addEventListener("click", async function () {
        const q = (inp.value || "").trim();
        if (!q) return;
        btn.disabled = true; btn.textContent = "...";
        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q + ", Minas Gerais, Brazil")}&limit=1`;
          const res = await (await fetch(url)).json();
          if (res && res[0]) {
            const arr = loadCustom();
            const shortN = (res[0].display_name || q).split(",")[0].trim();
            arr.push({ name: shortN, lat: parseFloat(res[0].lat), lng: parseFloat(res[0].lon) });
            saveCustom(arr);
            renderCustomButtons();
            inp.value = "";
            showToast(`Município "${shortN}" adicionado.`);
          } else {
            showToast("Município não encontrado em MG.");
          }
        } catch (_) {
          showToast("Erro ao buscar município.");
        } finally {
          btn.disabled = false; btn.textContent = "+ Adicionar";
        }
      });
    }
  })();

  // Inicialização
  const _elQra = document.getElementById("azMyQraInput"); if (_elQra) _elQra.value = tac.myQra;
  const _elRoom = document.getElementById("azRoomCodeInput"); if (_elRoom) _elRoom.value = tac.roomCode;
  const _elFb = document.getElementById("azFirebaseUrlInput"); if (_elFb) _elFb.value = tac.firebaseUrl;
  const _elGhost = document.getElementById("azToggleGhostExitBtn"); if (_elGhost) _elGhost.textContent = tac.ghostEnabled ? "MARCADOR DE SAÍDA: ATIVADO" : "MARCADOR DE SAÍDA: DESATIVADO";

  const pttSel = document.getElementById("azPttEngineSelect");
  if (pttSel) {
    pttSel.value = tac.pttEngine;
    updateEngineHint();
    pttSel.addEventListener("change", function () {
      if (tac.isRecordingPtt) stopSelectedPtt();
      closeAllRtcPeers();
      tac.pttEngine = this.value;
      localStorage.setItem("az_tac_ptt_engine", tac.pttEngine);
      updateEngineHint();
    });
  }
  renderOnlineMembersList();

  // Travar Mapa (ícone de cadeado abaixo do 2D/3D)
  onClick("azLockMapDrawBtn", function () {
    tac.mapLocked = !tac.mapLocked;
    this.classList.toggle("is-locked", tac.mapLocked);
    document.body.classList.toggle("az-map-pan-locked", Boolean(tac.mapLocked));
    this.title = tac.mapLocked ? "Mapa travado (toque para destravar)" : "Travar / Destravar movimento do mapa";
    const ico = document.getElementById("azLockMapIcon");
    if (ico) {
      ico.innerHTML = tac.mapLocked
        ? '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
        : '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>';
    }
    syncAllMapsToolLocks();
    showToast(tac.mapLocked ? "Mapa travado." : "Mapa destravado.");
  });

  // PTT + Testar Som + Voz de Recepção
  ["azFloatingMapPttBtn", "azPttHoldBtn"].forEach(function (id) {
    onClick(id, function (e) { e.preventDefault(); e.stopPropagation(); tac.isRecordingPtt ? stopSelectedPtt() : startSelectedPtt(); });
  });
  onClick("azTestSpeakerBtn", function () { unlockAudioOutput(); playTone(660, 990, 0.28, 0.24, true); showToast("Áudio de teste emitido.", 2000); });
  // Controles TTS gerenciados por www/js/modules/voice/voice-tactical.js

  // Lupa Busca
  onClick("azHudSearchToggleBtn", function () {
    const ov = document.getElementById("azMapSearchOverlay");
    const open = ov.classList.toggle("is-open");
    this.classList.toggle("is-active", open);
    if (open) {
      if (window.AzHybridSearch && typeof window.AzHybridSearch.resetSearchInputState === "function") {
        window.AzHybridSearch.resetSearchInputState();
      } else {
        const inp = document.getElementById("azMapAddressInput");
        if (inp) {
          inp.value = "";
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      const inp = document.getElementById("azMapAddressInput");
      if (inp) inp.focus();
    }
  });
  const hudAddrInpEl = document.getElementById("azMapAddressInput");
  if (hudAddrInpEl) {
    hudAddrInpEl.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const btn = document.getElementById("azRunAddressSearchBtn");
        if (btn) btn.click();
      }
    });
  }
  onClick("azRunAddressSearchBtn", async function () {
    const q = (document.getElementById("azMapAddressInput").value || "").trim();
    const list = document.getElementById("azAddressResultsList");
    if (!q) return;
    const cm = q.match(/-?\d{1,3}\.\d+/g);
    if (cm && cm.length >= 2) {
      const lat = parseFloat(cm[0]), lng = parseFloat(cm[1]);
      if (!isNaN(lat) && !isNaN(lng)) {
        const m = getActiveMap();
        if (m) m.flyTo({ center: [lng, lat], zoom: 17, essential: true });
        document.getElementById("azMapSearchOverlay").classList.remove("is-open");
        return;
      }
    }
    list.innerHTML = `<div style="font-size:9.5px;color:#C5A869;">Buscando na RMBH/MG...</div>`;
    const refLat = tac.myPos ? tac.myPos.lat : -19.9191;
    const refLng = tac.myPos ? tac.myPos.lng : -43.9386;
    const qNorm = q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const fetchJsonTimeout = async (url, opts) => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      try {
        const r = await fetch(url, Object.assign({}, opts || {}, { signal: ctrl.signal }));
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.json();
      } finally {
        clearTimeout(t);
      }
    };
    try {
      const fullQ = qNorm.includes("minas gerais") || qNorm.includes(" mg") ? q : `${q}, Minas Gerais, Brasil`;
      const qSpec = (window.AzContracts && typeof window.AzContracts.buildScopedAddressQueries === "function")
        ? window.AzContracts.buildScopedAddressQueries(q)
        : { primary: q, scopedAliasQueries: [] };
      const pUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${refLat.toFixed(4)}&lon=${refLng.toFixed(4)}&limit=10`;
      const nUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=10&countrycodes=br&viewbox=-44.55,-19.45,-43.45,-20.30&q=${encodeURIComponent(fullQ)}`;
      const aliasPromises = qSpec.scopedAliasQueries.map((aq) =>
        fetchJsonTimeout(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=br&viewbox=-44.55,-19.45,-43.45,-20.30&q=${encodeURIComponent(aq)}`, { headers: { "Accept-Language": "pt-BR" } })
      );
      const settled = await Promise.allSettled([
        fetchJsonTimeout(pUrl),
        fetchJsonTimeout(nUrl, { headers: { "Accept-Language": "pt-BR" } }),
        ...aliasPromises
      ]);
      const items = [];
      const pushLocalMatch = (name, sub, la, lo, tag) => {
        if (!name || isNaN(la) || isNaN(lo)) return;
        const nName = String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const nSub = String(sub || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (nName.includes(qNorm) || nSub.includes(qNorm)) {
          items.push({
            lat: Number(la),
            lng: Number(lo),
            title: name,
            roadName: name,
            shortName: name,
            subtitle: `[${tag}] ${sub || ""}`.trim(),
            display_name: `[${tag}] ${name}${sub ? " — " + sub : ""}`,
            isLocalDataset: true
          });
        }
      };
      if (typeof window.azimuteGetGeoDatasets === "function") {
        const ds = window.azimuteGetGeoDatasets() || {};
        const tagMap = { unidades: "Unidade", hospitais: "Hospital", bscs: "BSC", deplans: "Deplan" };
        Object.keys(tagMap).forEach((cat) => {
          (ds[cat] || []).forEach((p) => pushLocalMatch(p.name, p.subtitle, p.lat, p.lng, tagMap[cat]));
        });
      }
      if (typeof AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS !== "undefined" && Array.isArray(AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS)) {
        AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS.forEach((h) => pushLocalMatch(h.nome, h.endereco, h.lat, h.lon, "Hospital"));
      }
      if (typeof AZIMUTE_UNIDADES_POLICIAIS !== "undefined" && Array.isArray(AZIMUTE_UNIDADES_POLICIAIS)) {
        AZIMUTE_UNIDADES_POLICIAIS.forEach((u) => pushLocalMatch(u.nome, u.endereco, u.lat, u.lon, u.tipo === "bsc" ? "BSC" : "Unidade"));
      }
      if (settled[0].status === "fulfilled" && settled[0].value && Array.isArray(settled[0].value.features)) {
        settled[0].value.features.forEach(function (f) {
          const pr = f.properties || {};
          const cc = String(pr.countrycode || "").toUpperCase();
          const st = String(pr.state || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          if (cc && cc !== "BR") return;
          if (st && !st.includes("minas gerais") && st !== "mg") return;
          if (window.AzContracts && typeof window.AzContracts.formatPhotonSearchFeature === "function") {
            const fmt = window.AzContracts.formatPhotonSearchFeature(f, q);
            if (fmt) {
              fmt.display_name = [fmt.title, fmt.subtitle].filter(Boolean).join(" — ");
              items.push(fmt);
            }
          } else {
            const coords = (f.geometry && f.geometry.coordinates) || [];
            const lon = parseFloat(coords[0]), lat = parseFloat(coords[1]);
            if (isNaN(lat) || isNaN(lon)) return;
            const head = [pr.street || pr.name, pr.housenumber].filter(Boolean).join(", ");
            const tail = [pr.district || pr.suburb || pr.locality, pr.city || pr.county].filter(Boolean).join(" - ");
            items.push({ lat: lat, lng: lon, title: head || q, roadName: pr.street || "", poiName: pr.name || "", shortName: head || q, subtitle: tail, display_name: [head, tail].filter(Boolean).join(", ") || q });
          }
        });
      }
      const parseNomList = (arr) => {
        arr.forEach(function (it) {
          const addr = it.address || {};
          const rawRoad = addr.road || addr.pedestrian || addr.footway || addr.path || "";
          const rawName = String(it.name || "").trim();
          const category = String(it.category || it.class || "").toLowerCase();
          const isPoi = Boolean(rawRoad && rawName && rawRoad.toLowerCase() !== rawName.toLowerCase() && (/^(?:shop|amenity|healthcare|tourism|leisure|office|craft|building)$/.test(category) || !/^(?:rua|r\.?|avenida|av\.?|beco|viela|travessa|tv\.?|alameda|al\.?|praca|pc\.?)\s+/i.test(rawName)));
          const title = isPoi ? rawName : (rawRoad || rawName || (it.display_name || q).split(",")[0]);
          const tail = [isPoi ? rawRoad : "", addr.suburb || addr.neighbourhood || addr.quarter || "", addr.city || addr.town || ""].filter(Boolean).join(" — ");
          items.push({
            lat: Number(it.lat),
            lng: Number(it.lon),
            title: title,
            roadName: rawRoad || rawName || title,
            poiName: isPoi ? rawName : "",
            shortName: title,
            subtitle: tail || it.display_name || "",
            display_name: [title, tail].filter(Boolean).join(" — ") || it.display_name || q
          });
        });
      };
      if (settled[1].status === "fulfilled" && Array.isArray(settled[1].value)) parseNomList(settled[1].value);
      for (let ai = 2; ai < settled.length; ai++) {
        if (settled[ai].status === "fulfilled" && Array.isArray(settled[ai].value)) parseNomList(settled[ai].value);
      }

      const res = (window.AzContracts && typeof window.AzContracts.rankAndFilterAddressResults === "function")
        ? window.AzContracts.rankAndFilterAddressResults(items, q, { refLat, refLng })
        : items;
      res.forEach(function (it) {
        it._dist = (typeof it.lineKm === "number" ? it.lineKm * 1000 : calcDistAndBearing(refLat, refLng, it.lat, it.lng).dist);
        it.display_name = it.display_name || [it.title, it.subtitle].filter(Boolean).join(" — ") || q;
      });
      if (!res.length) {
        list.innerHTML = `<div style="font-size:9.5px;color:#9E9A8F;">Nenhum endereço correspondente encontrado na RMBH/MG.</div>`;
        return;
      }
      list.innerHTML = res.slice(0, 6).map(function (it, i) {
        const eta = tac.myPos ? ` (${formatDistance(it._dist)} • ~${Math.max(1, Math.round((it._dist / 1000) * 2.2))} min)` : "";
        const terrBadge = (typeof window.azResolveTerritoryBadge === "function")
          ? window.azResolveTerritoryBadge(it.subtitle || it.display_name || it.title, "", it.lat, it.lng !== undefined ? it.lng : it.lon)
          : null;
        const badgeHtml = terrBadge && terrBadge.label
          ? ` <span class="az-bpm-badge">${terrBadge.label}</span>`
          : "";
        return `<div style="display:flex;gap:4px;align-items:stretch;">
          <button type="button" class="az-search-res-item" data-sr="${i}" style="flex:1;display:flex;align-items:center;justify-content:space-between;gap:6px;"><span>${it.display_name}${eta}</span>${badgeHtml}</button>
        </div>`;
      }).join("");
      list.querySelectorAll("[data-sr]").forEach(function (b) {
        b.addEventListener("click", function () {
          const it = res[parseInt(b.getAttribute("data-sr"), 10)];
          if (it) {
            const targetLat = parseFloat(it.lat);
            const targetLng = parseFloat(it.lng !== undefined ? it.lng : it.lon);
            if (window.AzHybridSearch && typeof window.AzHybridSearch.selectDestination2D === "function") {
              window.AzHybridSearch.selectDestination2D({
                title: it.title || it.shortName || q,
                subtitle: it.subtitle || "",
                lat: targetLat,
                lng: targetLng
              });
            } else if (typeof window.azimuteShowSearchDestination === "function") {
              window.azimuteShowSearchDestination(it.title || it.shortName || q, it.subtitle || "", targetLat, targetLng);
            } else {
              if (typeof window.azimuteSetCameraFocus === "function") window.azimuteSetCameraFocus("none");
              tac._searchCameraLock = true;
              const m = getActiveMap();
              if (m) m.flyTo({ center: [targetLng, targetLat], zoom: 17, essential: true });
            }
          }
          document.getElementById("azMapSearchOverlay").classList.remove("is-open");
          const togBtn = document.getElementById("azHudSearchToggleBtn");
          if (togBtn) togBtn.classList.remove("is-active");
        });
      });
    } catch (_) { list.innerHTML = `<div style="font-size:9.5px;color:#EF4444;">Falha na busca.</div>`; }
  });

  // Satélite + Hospital + Menu
  onClick("azSatToggleBtn", function () { const cur = tac.mapViewMode || (tac.satMode ? "satelite" : "escuro"); const next = cur === "escuro" ? "satelite" : (cur === "satelite" ? "claro" : "escuro"); window.azSetMapViewMode(next); showToast("Mapa: " + (next === "satelite" ? "Sat\u00E9lite" : (next === "claro" ? "Claro" : "Escuro")), 1400); });
  onClick("azHudEyeToggleBtn", function () {
    const clean = document.body.classList.toggle("az-map-clean-eye");
    this.classList.toggle("is-active", clean);
    const ico = document.getElementById("azHudEyeIcon");
    if (ico) {
      ico.innerHTML = clean
        ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>'
        : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
    }
    const visVal = clean ? "none" : "visible";
    ["az-tac-draw-line", "az-tac-circle-fill", "az-tac-circle-line", "az-tac-crumbs-line", "az-tac-ruler-line"].forEach(function (lid) {
      tac.maps.forEach(function (m) {
        try { if (m.getLayer(lid)) m.setLayoutProperty(lid, "visibility", visVal); } catch (_) {}
      });
    });
    if (clean) closeDock();
    showToast(clean ? "Modo Tela Limpa: camadas ocultas" : "Camadas táticas restauradas");
  });
  onClick("azQuickHospitalRouteBtn", function () {
    if (typeof window.azOpenHospitalQuickRoute === "function") {
      window.azOpenHospitalQuickRoute("map_cross");
      return;
    }
    generateRouteToTarget(-19.9242, -43.9317, "HPS João XXIII");
  });
  onClick("azAtakHamburgerBtn", function () {
    scanAndCaptureExistingMaps();
    renderOnlineMembersList();
    if (window.AzTac && typeof window.AzTac.renderAllTeamColorSwatches === "function") window.AzTac.renderAllTeamColorSwatches();
    const endBtn = document.getElementById("azEndSessionBtn");
    if (endBtn) endBtn.style.display = isLocalOnlineInRoom() ? "inline-flex" : "none";
    tac.dockOpen = !tac.dockOpen;
    document.getElementById("azAtakRightDock").classList.toggle("is-open", tac.dockOpen);
    this.classList.toggle("is-active", tac.dockOpen);
    syncSinglePttMode();
  });
  onClick("azCloseDockXBtn", closeDock);

  onClick("azFloatUndoBtn", function (e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    undoLastTacticalAction();
  });
  onClick("azFloatRedoBtn", function (e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    redoLastTacticalAction();
  });
  onClick("azFloatUndoCloseBtn", function (e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    const undoBar = document.getElementById("azFloatingUndoRedoBar");
    if (undoBar) undoBar.classList.remove("is-open");
    syncHamburgerAndDockToolsUi();
  });

  // Grade 3x3 (Controla armar e soltar ferramentas diretamente pelo Menu Hambúrguer - 1 por vez)
  document.querySelectorAll("[data-grid-act]").forEach(function (tile) {
    tile.addEventListener("click", function () {
      if (tac.dockOrganizeMode) return;
      const act = tile.getAttribute("data-grid-act");
      scanAndCaptureExistingMaps();
      closeDock();
      if (act === "undo_redo_bar") {
        const undoBar = document.getElementById("azFloatingUndoRedoBar");
        if (undoBar) {
          const nextOpen = !undoBar.classList.contains("is-open");
          undoBar.classList.toggle("is-open", nextOpen);
        }
        syncHamburgerAndDockToolsUi();
        return;
      }
      if (act === "gpe") {
        const arm = tac.toolMode !== "gpe";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "gpe" : null;
        refreshLeftControls();
        showToast(arm ? "Prioridade armada: toque no mapa." : "Prioridade desativada.");
      } else if (act === "pin_edit") {
        const arm = tac.toolMode !== "pin_edit";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "pin_edit" : null;
        refreshLeftControls();
        showToast(arm ? "Marcador armado: toque no mapa." : "Marcador desativado.");
      } else if (act === "vtr_pin") {
        const arm = tac.toolMode !== "vtr_pin";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "vtr_pin" : null;
        refreshLeftControls();
        showToast(arm ? "Viatura armada: toque no mapa." : "Viatura desativada.");
      } else if (act === "draw_free") {
        setCanetaMode(!tac.drawActive);
        showToast(tac.drawActive ? "Caneta livre ATIVA" : "Caneta finalizada.");
      } else if (act === "eraser_tool") {
        setEraserMode(!tac.eraserActive);
        showToast(tac.eraserActive ? "Borracha ATIVA: toque ou deslize sobre o que deseja apagar" : "Borracha desativada.");
      } else if (act === "draw_route") {
        const arm = !tac.crumbRouteActive;
        disarmAllTacticalTools();
        tac.crumbRouteActive = arm;
        refreshLeftControls();
        showToast(arm ? "Desenhar Rota ATIVO: clique nos pontos para lançar migalhas" : "Rota de migalhas concluída.");
      } else if (act === "clear_route_tool") {
        disarmAllTacticalTools();
        clearAllRoutesAction();
      } else if (act === "trail_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        openTrailModal();
      } else if (act === "photo_coord_pin") {
        disarmAllTacticalTools();
        refreshLeftControls();
        openPhotoModal(null, null);
      } else if (act === "ponto_futuro_tool") {
        const mapC = getActiveMap() && getActiveMap().getCenter ? getActiveMap().getCenter() : null;
        if (mapC && Number.isFinite(mapC.lat) && Number.isFinite(mapC.lng)) launchPontoFuturo(mapC.lat, mapC.lng);
        else if (tac.myPos) launchPontoFuturo(tac.myPos.lat, tac.myPos.lng);
        else showToast("Toque e segure no mapa para marcar o Ponto Futuro.");
      } else if (act === "reagrupar_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (tac.reagrupar && tac.reagrupar.active && tac.reagrupar.ownerUid === tac.myId) {
          cancelReagrupar(true);
          showToast("REAGRUPAR cancelado.");
        } else if (tac.myPos) {
          launchReagrupar(tac.myPos.lat, tac.myPos.lng);
        } else {
          showToast("Aguardando GPS para lançar REAGRUPAR (ou use o menu de pressão no mapa).");
        }
      } else if (act === "flag_tool") {
        const arm = tac.toolMode !== "flag_pick";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "flag_pick" : null;
        refreshLeftControls();
        showToast(arm ? "Bandeira armada: toque no mapa para fixar ponto." : "Bandeira desativada.");
      } else if (act === "text_tool") {
        const arm = tac.toolMode !== "text_pick";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "text_pick" : null;
        refreshLeftControls();
        showToast(arm ? "Lápis de Texto ATIVO: toque no mapa para escrever." : "Lápis de Texto desativado.");
      } else if (act === "circle_tool") {
        const arm = tac.toolMode !== "circle_pick";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "circle_pick" : null;
        refreshLeftControls();
        showToast(arm ? "Toque no centro do Perímetro no mapa." : "Perímetro desativado.");
      } else if (act === "bloodhound_pick") {
        const arm = tac.toolMode !== "bloodhound_pick";
        disarmAllTacticalTools();
        tac.toolMode = arm ? "bloodhound_pick" : null;
        refreshLeftControls();
        showToast(arm ? "Toque no mapa para adicionar alvo K9." : "Seleção K9 desativada.");
      } else if (act === "grg_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        document.getElementById("azGrgModal").classList.add("is-open");
      } else if (act === "wasp_tool") {
        const arm = tac.toolMode !== "wasp_pick";
        disarmAllTacticalTools();
        if (arm) {
          (tac.floorplans || []).forEach(function (fp) { fp.locked = true; });
          tac.editingFloorplanId = null;
          const fpBar = document.getElementById("azPlantaAdjustBar");
          if (fpBar) fpBar.classList.remove("is-open");
          renderFloorplansOnMaps(true, true);
        }
        tac.toolMode = arm ? "wasp_pick" : null;
        refreshLeftControls();
        showToast(arm ? "Modo Varredura WASP ATIVO: toque nos cômodos/edificações para marcar." : "Modo Varredura WASP encerrado.");
      } else if (act === "geom_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        const sel = document.getElementById("azGeomTargetSelect");
        if (sel) {
          sel.innerHTML = '<option value="ALL">Toda a Sala (Todos)</option>' +
            Object.values(tac.teammates).map(function (m) {
              return `<option value="${m.uid}">${m.qra || m.uid}</option>`;
            }).join("");
        }
        document.getElementById("azGeomModal").classList.add("is-open");
      } else if (act === "toggle_sat") { toggleSatelliteMode(); }
      else if (act === "drone_mode") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzTac && typeof window.AzTac.openDroneMode === "function") window.AzTac.openDroneMode(tac.droneFollowUid || "__FREE__");
      }
      else if (act === "toggle_ruler") {
        const arm = !tac.rulerActive;
        disarmAllTacticalTools();
        tac.rulerActive = arm;
        if (!tac.rulerActive && tac.rulerCoords.length < 2) {
          tac.rulerCoords = [];
          renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", [], "#22C55E", true, null, "ruler");
        }
        refreshLeftControls();
        showToast(tac.rulerActive ? "Régua ATIVADA: toque nos pontos do mapa" : "Régua desativada.");
      } else if (act === "wheel_settings") {
        openWheelConfigModal();
      } else if (act === "enlace_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        runEnlaceTest();
      } else if (act === "pinned_poll_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        openPinnedComposerModal();
      } else if (act === "radio_conv_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzTac && typeof window.AzTac.openTeamCommsModal === "function") window.AzTac.openTeamCommsModal();
      } else if (act === "qr_sync_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzQrSync && typeof window.AzQrSync.openShareModal === "function") window.AzQrSync.openShareModal();
      } else if (act === "mapeador_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzMapeador && typeof window.AzMapeador.open === "function") window.AzMapeador.open();
      } else if (act === "drone_live_pub_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzDroneLiveRx && typeof window.AzDroneLiveRx.openBroadcastDialog === "function") window.AzDroneLiveRx.openBroadcastDialog();
      } else if (act === "pilot_overlay_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        togglePilotOverlayHud();
      } else if (act === "kml_export_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (window.AzKmlExport && typeof window.AzKmlExport.exportMissionFile === "function") window.AzKmlExport.exportMissionFile("kmz");
      } else if (act === "sim_3d_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (typeof window.azOpenSimulator === "function") window.azOpenSimulator();
        else window.location.href = "./sim/simulador.html";
      } else if (act === "photo_numbers_tool") {
        disarmAllTacticalTools();
        refreshLeftControls();
        if (typeof window.azOpenPhotoNumbersModal === "function") window.azOpenPhotoNumbersModal();
      } else if (act === "planta_tool") {
        disarmAllTacticalTools();
        renderFloorplansListModal();
        document.getElementById("azPlantaModal").classList.add("is-open");
        refreshLeftControls();
      } else if (act && act.startsWith("trace_")) {
        const arm = tac.toolMode !== act;
        disarmAllTacticalTools(arm ? act : null);
        if (arm) {
          tac.toolMode = act;
          tac.activeTraceId = null;
          const labelMap = { trace_escada: "Escada", trace_beco: "Beco/Viela", trace_cerca: "Cerca/Muro", trace_barricada: "Barricada" };
          showToast(`${labelMap[act] || "Traçado"} ativo: toque nos pontos no mapa para traçar curvas.`);
        } else {
          const prevTrc = tac.activeTraceId ? (tac.terrainTraces || []).find(function (t) { return t.id === tac.activeTraceId; }) : null;
          tac.toolMode = null;
          tac.activeTraceId = null;
          renderTerrainTracesOnMaps(false);
          if (prevTrc && typeof openTraceDetailModal === "function" && prevTrc.coords.length >= 2) {
            openTraceDetailModal(prevTrc);
          } else {
            showToast("Traçado concluído.");
          }
        }
        refreshLeftControls();
      } else if (act === "clear_all") {
        const hasAnyData = Boolean(
          tac.pins.some(function (p) { return !p.isGhost; }) ||
          tac.drawStrokes.length || tac.breadcrumbs.length || tac.tacticalGeoms.length ||
          tac.flags.length || (tac.mapTexts && tac.mapTexts.length) ||
          (tac.terrainTraces && tac.terrainTraces.length) || (tac.floorplans && tac.floorplans.length) ||
          (tac.waspItems && tac.waspItems.length) || tac.circleCenter || tac.rulerCoords.length
        );
        if (hasAnyData) {
          pushUndoAction({
            type: "clear_snapshot",
            prev: {
              pins: tac.pins.filter(function (p) { return !p.isGhost; }).map(function (p) {
                return { id: p.id, type: p.type, label: p.label, rawTitle: p.rawTitle, colorHex: p.colorHex, iconId: p.iconId || "padrao", camAngleDeg: p.camAngleDeg || 0, photoUrl: p.photoUrl || "", lng: p.lng, lat: p.lat };
              }),
              drawStrokes: cloneTacData(tac.drawStrokes),
              breadcrumbs: cloneTacData(tac.breadcrumbs),
              tacticalGeoms: cloneTacData(tac.tacticalGeoms),
              flags: cloneTacData(tac.flags),
              mapTexts: cloneTacData(tac.mapTexts || []),
              terrainTraces: cloneTacData(tac.terrainTraces || []),
              floorplans: cloneTacData(tac.floorplans || []),
              wasps: serializeWaspItems(),
              myTrailCoords: cloneTacData(tac.myTrailCoords || []),
              circle: tac.circleCenter ? { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius } : null,
              rulerCoords: cloneTacData(tac.rulerCoords)
            }
          });
        }
        disarmAllTacticalTools();
        tac.pins.forEach(function (p) { p.markers.forEach(function (i) { i.marker.remove(); }); });
        tac.pins = [];
        savePinsToStorage();
        if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
        tac.rulerCoords = [];
        tac.drawStrokes = [];
        tac.breadcrumbs = []; tac.activeCrumbIndex = -1;
        clearCrumbMarkers();
        tac.tacticalGeoms = [];
        renderTacticalGeomsOnMaps();
        if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: [] });
        tac.flags = [];
        tac.geofenceInsideMap = {};
        renderFlagsOnMaps(false);
        tac.mapTexts = [];
        renderMapTextsOnMaps(false);
        tac.terrainTraces = [];
        tac.activeTraceId = null;
        renderTerrainTracesOnMaps(false);
        tac.floorplans = [];
        tac.activeFloorplanId = null;
        tac.editingFloorplanId = null;
        renderFloorplansOnMaps(false);
        (tac.waspItems || []).forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
        tac.waspItems = [];
        saveWaspsToStorage();
        syncWaspHudBar();
        if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: [] });
        tac.myTrailCoords = [];
        renderTrailsOnMaps(false);
        setBloodhoundTarget(null);
        clearBloodhoundMarker();
        if (window.AzTacReagrupar && typeof window.AzTacReagrupar.cancel === "function") {
          window.AzTacReagrupar.cancel();
        }
        if (typeof window.clearReconMapDrawings === "function") window.clearReconMapDrawings();
        clearCircleFromMaps(false, true);
        clearRouteFromMaps();
        renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", [], "#22C55E", true, null, "ruler");
        renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", [], "#38BDF8", false);
        renderFreehandStrokes(false);
        refreshLeftControls();
        showToast("Mapa limpo (use DESFAZER para recuperar).");
      }
    });
  });

  // Controles K9 Popover
  onClick("azK9HudBtn", function (ev) {
    ev.stopPropagation();
    const pop = document.getElementById("azK9Popover");
    if (!pop) return;
    const isOpen = pop.classList.toggle("is-open");
    this.classList.toggle("is-open", isOpen);
    if (isOpen) renderK9PopoverList();
  });
  onClick("azK9ClosePopoverBtn", function (ev) {
    ev.stopPropagation();
    const pop = document.getElementById("azK9Popover");
    const btn = document.getElementById("azK9HudBtn");
    if (pop) pop.classList.remove("is-open");
    if (btn) btn.classList.remove("is-open");
  });
  onClick("azK9PickPointBtn", function (ev) {
    ev.stopPropagation();
    const pop = document.getElementById("azK9Popover");
    const btn = document.getElementById("azK9HudBtn");
    if (pop) pop.classList.remove("is-open");
    if (btn) btn.classList.remove("is-open");
    disarmAllTacticalTools();
    tac.toolMode = "bloodhound_pick";
    refreshLeftControls();
    showToast("Toque no mapa para adicionar alvo K9.");
  });
  onClick("azK9ClearAllBtn", function (ev) {
    ev.stopPropagation();
    setBloodhoundTarget(null);
    showToast("Todos os rastreamentos K9 removidos.");
  });
  onClick("azK9MyPegadasBtn", function (ev) {
    ev.stopPropagation();
    togglePegadasForUid(tac.myId, tac.myQra || "VOCÊ", tac.myColorId);
  });
  onClick("azK9ClearPegadasBtn", function (ev) {
    ev.stopPropagation();
    clearAllVisiblePegadas();
  });

  // Controles inferiores
  onClick("azUndoStepBtn", undoLastTacticalAction);
  onClick("azFinishRulerBtn", function () {
    tac.rulerActive = false;
    tac.rulerCoords = [];
    document.getElementById("azGridRulerTile").classList.remove("is-on");
    renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", [], "#22C55E", true, null, "ruler");
    refreshLeftControls();
    showToast("Régua encerrada e apagada.");
  });
  onClick("azFinishDrawBtn", function () {
    setCanetaMode(false);
    showToast("Caneta finalizada.");
  });
  onClick("azFinishEraserBtn", function () {
    setEraserMode(false);
    showToast("Borracha desativada.");
  });
  onClick("azFinishCrumbRouteBtn", function () {
    tac.crumbRouteActive = false;
    document.getElementById("azGridCrumbRouteTile").classList.remove("is-on");
    refreshLeftControls();
    showToast("Rota de migalhas pronta. Toque em M1, M2... para seguir.");
  });
  onClick("azClearCrumbRouteBtn", function () {
    tac.breadcrumbs = [];
    tac.crumbRouteActive = false;
    tac.activeCrumbIndex = -1;
    clearCrumbMarkers();
    renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", [], "#38BDF8", false);
    broadcastPacket({ kind: "crumb_route", crumbs: [] });
    clearRouteFromMaps();
    refreshLeftControls();
    showToast("Migalhas removidas.");
  });
  onClick("azClearRouteBtn", function () { clearRouteFromMaps(); showToast("Rota encerrada."); });
  onClick("azClearCircleBtn", function () { clearCircleFromMaps(false); showToast("Perímetro removido."); });
  onClick("azFinishWaspBtn", function () {
    tac.toolMode = null;
    document.getElementById("azGridWaspTile").classList.remove("is-on");
    this.style.display = "none";
    refreshLeftControls();
    showToast("Modo Varredura WASP encerrado.");
  });
  onClick("azCloseGeomModalBtn", function () { document.getElementById("azGeomModal").classList.remove("is-open"); });
  function plotTacticalGeomAt(lat, lng) {
    const shape = document.getElementById("azGeomShapeSelect").value || "rect";
    const label = (document.getElementById("azGeomLabelInput").value || "SETOR").trim().toUpperCase();
    const widthM = Math.max(20, parseInt(document.getElementById("azGeomWidthInput").value, 10) || 250);
    const heightM = Math.max(20, parseInt(document.getElementById("azGeomHeightInput").value, 10) || 150);
    const targetUid = document.getElementById("azGeomTargetSelect").value || "ALL";
    const nowGeomTs = Date.now();
    const g = { id: "geom_" + nowGeomTs, shape: shape, label: label, widthM: widthM, heightM: heightM, lat: lat, lng: lng, color: getColorHex(tac.myColorId), updatedAt: nowGeomTs };
    tac.tacticalGeoms.push(g);
    pushUndoAction({ type: "geom", geom: g });
    renderTacticalGeomsOnMaps();
    refreshLeftControls();
    if (tac.roomCode) broadcastPacket({ kind: "geom_sync", targetUid: targetUid, geom: g });
    document.getElementById("azGeomModal").classList.remove("is-open");
    showToast(`Geometria "${label}" plotada (arraste o centro ou pontos brancos).`);
  }
  onClick("azGeomPlotCenterBtn", function () {
    const m = getActiveMap();
    const c = m ? m.getCenter() : (tac.myPos ? { lat: tac.myPos.lat, lng: tac.myPos.lng } : { lat: -19.9245, lng: -43.9352 });
    plotTacticalGeomAt(c.lat, c.lng);
  });
  onClick("azGeomPlotGpsBtn", function () {
    if (!tac.myPos) { showToast("Aguardando posição GPS..."); return; }
    plotTacticalGeomAt(tac.myPos.lat, tac.myPos.lng);
  });
  onClick("azGeomClearBtn", function () {
    if (tac.tacticalGeoms.length > 0) {
      pushUndoAction({ type: "del_geoms", geoms: cloneTacData(tac.tacticalGeoms) });
    }
    tac.tacticalGeoms = [];
    renderTacticalGeomsOnMaps();
    if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: [] });
    document.getElementById("azGeomModal").classList.remove("is-open");
    refreshLeftControls();
    showToast("Geometrias removidas.");
  });
  onClick("azCycleBloodhoundBtn", function () {
    if (!tac.bloodhoundList || tac.bloodhoundList.length < 2) return;
    const curIdx = tac.bloodhoundList.findIndex(function (t) { return tac.bloodhoundTarget && t.id === tac.bloodhoundTarget.id; });
    const next = tac.bloodhoundList[(curIdx + 1) % tac.bloodhoundList.length];
    tac.bloodhoundTarget = next;
    if (next.type !== "mate") renderBloodhoundTargetMarker(next.lat, next.lng, next.label);
    else clearBloodhoundMarker();
    updateBloodhoundVector();
  });
  onClick("azCloseGrgModalBtn", function () { document.getElementById("azGrgModal").classList.remove("is-open"); });
  const grgHomeSel = document.getElementById("azGrgHomeSelect");
  if (grgHomeSel) {
    syncGrgHomeSelectOptions(tac.grgConfig);
    grgHomeSel.addEventListener("change", function () {
      tac.grgHomeCode = (this.value || "").trim().toUpperCase();
      localStorage.setItem("az_tac_grg_home", tac.grgHomeCode);
      if (tac.grgConfig) {
        renderGrgGridOnMaps(tac.grgConfig);
        if (tac.roomCode) broadcastPacket({ kind: "grg_sync", cfg: tac.grgConfig, homeCode: tac.grgHomeCode });
      }
      showToast(tac.grgHomeCode ? `Quadrante ${tac.grgHomeCode} definido como CASA.` : "Quadrante CASA removido.");
    });
  }
  onClick("azGrgPickHomeMapBtn", function () {
    if (!tac.grgConfig) { showToast("Gere uma grade GRG antes."); return; }
    document.getElementById("azGrgModal").classList.remove("is-open");
    disarmAllTacticalTools();
    tac.toolMode = "grg_home_pick";
    refreshLeftControls();
    showToast("Toque no quadrante da grade GRG para definir CASA.");
  });
  onClick("azGrgGenCenterBtn", function () {
    const m = getActiveMap();
    const c = m ? m.getCenter() : (tac.myPos ? { lat: tac.myPos.lat, lng: tac.myPos.lng } : { lat: -19.9245, lng: -43.9352 });
    const dim = parseInt(document.getElementById("azGrgDimSelect").value, 10) || 6;
    const cellMeters = parseInt(document.getElementById("azGrgCellMetersSelect").value, 10) || 100;
    const selHome = document.getElementById("azGrgHomeSelect");
    if (selHome) { tac.grgHomeCode = (selHome.value || "").trim().toUpperCase(); localStorage.setItem("az_tac_grg_home", tac.grgHomeCode); }
    renderGrgGridOnMaps({ dim: dim, cellMeters: cellMeters, centerLat: c.lat, centerLng: c.lng });
    if (tac.roomCode) broadcastPacket({ kind: "grg_sync", cfg: tac.grgConfig, homeCode: tac.grgHomeCode });
    document.getElementById("azGrgModal").classList.remove("is-open");
    showToast(`Grade GRG ${dim}×${dim} (${cellMeters}m) gerada.`);
  });
  onClick("azGrgGenGpsBtn", function () {
    if (!tac.myPos) { showToast("Aguardando posição GPS..."); return; }
    const dim = parseInt(document.getElementById("azGrgDimSelect").value, 10) || 6;
    const cellMeters = parseInt(document.getElementById("azGrgCellMetersSelect").value, 10) || 100;
    const selHome = document.getElementById("azGrgHomeSelect");
    if (selHome) { tac.grgHomeCode = (selHome.value || "").trim().toUpperCase(); localStorage.setItem("az_tac_grg_home", tac.grgHomeCode); }
    renderGrgGridOnMaps({ dim: dim, cellMeters: cellMeters, centerLat: tac.myPos.lat, centerLng: tac.myPos.lng });
    if (tac.roomCode) broadcastPacket({ kind: "grg_sync", cfg: tac.grgConfig, homeCode: tac.grgHomeCode });
    document.getElementById("azGrgModal").classList.remove("is-open");
    showToast(`Grade GRG ${dim}×${dim} gerada no seu GPS.`);
  });
  onClick("azGrgExportPngBtn", exportGrgTacticalPng);
  onClick("azGrgCopyDataBtn", function () {
    if (!tac.grgConfig) { showToast("Gere uma grade GRG antes."); return; }
    const txt = `AZIMUTE GRG ${tac.grgConfig.dim}x${tac.grgConfig.dim} (${tac.grgConfig.cellMeters}m) | Centro: ${tac.grgConfig.centerLat.toFixed(5)}, ${tac.grgConfig.centerLng.toFixed(5)}`;
    if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(function () {});
    showToast("Dados da grade GRG copiados.");
  });
  onClick("azGrgClearBtn", function () {
    renderGrgGridOnMaps(null);
    document.getElementById("azGrgModal").classList.remove("is-open");
    showToast("Grade GRG removida.");
  });
  onClick("azFitBloodhoundBtn", function () {
    const m = getActiveMap();
    if (!m || !tac.bloodhoundTarget) return;
    if (tac.myPos && typeof maplibregl !== "undefined") {
      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([tac.myPos.lng, tac.myPos.lat]);
      bounds.extend([tac.bloodhoundTarget.lng, tac.bloodhoundTarget.lat]);
      m.fitBounds(bounds, { padding: 70, maxZoom: 17, duration: 500 });
    } else {
      m.flyTo({ center: [tac.bloodhoundTarget.lng, tac.bloodhoundTarget.lat], zoom: 16, essential: true });
    }
  });
  onClick("azStopBloodhoundBtn", function () { setBloodhoundTarget(null); showToast("CÃO DE BUSCA encerrado."); });

  // Slider e Mover de Perímetro (Círculo)
  document.getElementById("azCircleRadiusSlider").addEventListener("input", function () {
    const r = parseInt(this.value, 10) || 150;
    document.getElementById("azCircleRadiusVal").textContent = `${r}m`;
    if (tac.circleCenter) renderCircleOnMaps(tac.circleCenter.lng, tac.circleCenter.lat, r, false);
  });
  onClick("azMoveCircleBtn", function () {
    if (!tac.circleCenter) { showToast("Nenhum perímetro ativo para mover."); return; }
    document.getElementById("azCircleRadiusPad").classList.remove("is-open");
    openRemoteFineTuneTarget("circle", tac.circleCenter);
  });
  onClick("azConfirmCircleBtn", function () {
    document.getElementById("azCircleRadiusPad").classList.remove("is-open");
    showToast(`Perímetro de ${tac.circleRadius}m fixado.`);
  });

  // Ajuste Fino Quadrado (8 Direções para Marcador, Bandeira e Perímetro)
  document.querySelectorAll("[data-remote-dir]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      const tgt = tac.fineTuneTarget;
      const coordObj = tgt && (tgt.kind === "flag" || tgt.kind === "text") && tgt.ref
        ? tgt.ref
        : (tgt && tgt.kind === "circle" && tac.circleCenter ? tac.circleCenter : tac.fineTunePin);
      if (!coordObj) return;

      const stepMeters = tac.fineTuneStepM || 2;
      const dir = btn.getAttribute("data-remote-dir") || "";
      let dirX = 0, dirY = 0;
      if (dir.includes("E")) dirX += 1;
      if (dir.includes("W")) dirX -= 1;
      if (dir.includes("N")) dirY += 1;
      if (dir.includes("S")) dirY -= 1;
      const norm = Math.hypot(dirX, dirY) || 1;
      const ux = dirX / norm;
      const uy = dirY / norm;

      const activeM = getActiveMap();
      let moved = false;
      if (activeM && typeof activeM.project === "function" && typeof activeM.unproject === "function") {
        try {
          const pt = activeM.project([coordObj.lng, coordObj.lat]);
          const gRight = activeM.unproject([pt.x + 24, pt.y]);
          const gUp = activeM.unproject([pt.x, pt.y - 24]);
          const rMeters = calcDistAndBearing(coordObj.lat, coordObj.lng, gRight.lat, gRight.lng).dist;
          const uMeters = calcDistAndBearing(coordObj.lat, coordObj.lng, gUp.lat, gUp.lng).dist;
          if (rMeters > 0.01 && uMeters > 0.01) {
            const sr = (ux * stepMeters) / rMeters;
            const su = (uy * stepMeters) / uMeters;
            coordObj.lat += sr * (gRight.lat - coordObj.lat) + su * (gUp.lat - coordObj.lat);
            coordObj.lng += sr * (gRight.lng - coordObj.lng) + su * (gUp.lng - coordObj.lng);
            moved = true;
          }
        } catch (_) {}
      }
      if (!moved) {
        const dLat = (stepMeters * uy) / 111320;
        const dLng = (stepMeters * ux) / (111320 * Math.max(0.2, Math.cos((coordObj.lat * Math.PI) / 180)));
        coordObj.lat += dLat;
        coordObj.lng += dLng;
      }

      if (tgt && tgt.kind === "flag" && tgt.ref) {
        tac.flagMarkers.forEach(function (mk) {
          if (mk && mk._flagId === coordObj.id) mk.setLngLat([coordObj.lng, coordObj.lat]);
        });
        updateFlagRingsGeoJsonOnly();
        checkGeofenceProximityAlerts();
      } else if (tgt && tgt.kind === "text" && tgt.ref) {
        tac.textMarkers.forEach(function (mk) {
          if (mk && mk._textId === coordObj.id) mk.setLngLat([coordObj.lng, coordObj.lat]);
        });
      } else if (tgt && tgt.kind === "circle") {
        renderCircleOnMaps(coordObj.lng, coordObj.lat, tac.circleRadius, true, true);
      } else if (tac.fineTunePin) {
        tac.fineTunePin.markers.forEach(function (it) { if (it.marker) it.marker.setLngLat([coordObj.lng, coordObj.lat]); });
        if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === tac.fineTunePin.id) {
          updateBloodhoundVector();
        }
      }
      updateRemoteCoordReadout();
      renderEdgeIndicators();
    });
  });
  onClick("azRemoteStepBtn", function (e) {
    e.preventDefault(); e.stopPropagation();
    const steps = [0.5, 1, 2, 5, 15];
    tac.fineTuneStepM = steps[(steps.indexOf(tac.fineTuneStepM) + 1) % steps.length];
    this.textContent = `${tac.fineTuneStepM}m`;
  });
  document.querySelectorAll("[data-ft-part]").forEach(function (b) {
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      setRemoteFineTunePart(b.getAttribute("data-ft-part"));
    });
  });
  onClick("azRemoteOkBtn", function (e) { e.preventDefault(); e.stopPropagation(); closeRemoteFineTune(true); });
  onClick("azRemotePart2OkBtn", function (e) { e.preventDefault(); e.stopPropagation(); closeRemoteFineTune(true); });
  onClick("azRemoteCancelBtn", function (e) { e.preventDefault(); e.stopPropagation(); closeRemoteFineTune(false); });

  function clearAllRoutesAction() {
    if (Array.isArray(tac.breadcrumbs) && tac.breadcrumbs.length > 0) {
      pushUndoAction({ type: "del_crumbs", crumbs: tac.breadcrumbs.map(function (c, i) { return { idx: i, crumb: cloneTacData(c) }; }) });
    }
    tac.breadcrumbs = [];
    tac.activeCrumbIndex = -1;
    clearCrumbMarkers();
    renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", [], "#38BDF8", false);
    if (tac.roomCode) broadcastPacket({ kind: "crumb_route", crumbs: [] });
    clearRouteFromMaps();
    refreshLeftControls();
    showToast("Rota e migalhas apagadas.");
  }
  onClick("azActiveRouteClearPill", clearAllRoutesAction);

  // Personalizar Opções da Roda
  onClick("azCloseWheelCfgBtn", function () { document.getElementById("azWheelConfigModal").classList.remove("is-open"); });
  onClick("azSaveWheelCfgBtn", function () {
    if (Array.isArray(draftMapFavOrder) && draftMapFavOrder.length >= 3) {
      tac.wheelMapFavIds = draftMapFavOrder.slice(0, 9);
      localStorage.setItem("az_tac_wheel_map_favs_v1", JSON.stringify(tac.wheelMapFavIds));
    }
    const checks = Array.from(document.querySelectorAll("#azWheelCfgCheckboxes input:checked")).map(function (c) { return c.value; });
    if (checks.length > 0) {
      tac.wheelEnabledIds = checks;
      localStorage.setItem("az_tac_wheel_items", JSON.stringify(checks));
    }
    document.getElementById("azWheelConfigModal").classList.remove("is-open");
    showToast(`Menu salvo (${(tac.wheelMapFavIds || []).length} favoritos).`);
  });

  // Modal Pin / Editar
  document.querySelectorAll("[data-pin-preset]").forEach(function (b) { b.addEventListener("click", function () { document.getElementById("azPinCustomNameInput").value = b.getAttribute("data-pin-preset"); }); });
  onClick("azClosePinEditorBtn", function () {
    tac.editingPinObj = null;
    tac.pendingPinCoords = null;
    document.getElementById("azPinEditorModal").classList.remove("is-open");
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
  });
  onClick("azDeletePinEditorBtn", function () {
    const ed = tac.editingPinObj;
    tac.editingPinObj = null;
    tac.pendingPinCoords = null;
    document.getElementById("azPinEditorModal").classList.remove("is-open");
    if (ed) deletePinById(ed.id);
  });
  document.querySelectorAll("#azPinIconCatsRow [data-pin-cat]").forEach(function (b) {
    b.addEventListener("click", function (ev) {
      ev.stopPropagation();
      tac.pinIconCatFilter = b.getAttribute("data-pin-cat") || "ALL";
      document.querySelectorAll("#azPinIconCatsRow [data-pin-cat]").forEach(function (x) {
        x.classList.toggle("is-active", x === b);
      });
      renderPinIconPickerGrid();
    });
  });
  function syncPinCamAngle(deg) {
    tac.editingPinCamAngle = ((parseInt(deg, 10) || 0) % 360 + 360) % 360;
    const s = document.getElementById("azPinCamAngleSlider");
    const v = document.getElementById("azPinCamAngleVal");
    if (s) s.value = String(tac.editingPinCamAngle);
    if (v) v.textContent = `${tac.editingPinCamAngle}°`;
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
  }
  const pinCamSlider = document.getElementById("azPinCamAngleSlider");
  if (pinCamSlider) pinCamSlider.addEventListener("input", function () { syncPinCamAngle(this.value); });
  onClick("azPinCamMinusBtn", function (ev) { ev.stopPropagation(); syncPinCamAngle((tac.editingPinCamAngle || 0) - 45); });
  onClick("azPinCamPlusBtn", function (ev) { ev.stopPropagation(); syncPinCamAngle((tac.editingPinCamAngle || 0) + 45); });

  onClick("azClosePinEditorCancelBtn", function () {
    tac.editingPinObj = null;
    tac.pendingPinCoords = null;
    document.getElementById("azPinEditorModal").classList.remove("is-open");
  });
  onClick("azPinEditorPhotoCamBtn", function () {
    tac._pinPhotoSwapMode = false;
    const inp = document.getElementById("azPinEditorPhotoCamInp");
    if (inp) {
      inp.setAttribute("accept", "image/*");
      inp.setAttribute("capture", "environment");
      inp.removeAttribute("multiple");
      inp.click();
    }
  });
  onClick("azPinEditorPhotoPickBtn", function () {
    tac._pinPhotoSwapMode = false;
    const inp = document.getElementById("azPinEditorPhotoFileInp");
    if (inp) {
      inp.setAttribute("accept", "image/*");
      inp.removeAttribute("capture");
      inp.click();
    }
  });
  onClick("azPinEditorPhotoSwapBtn", function () {
    tac._pinPhotoSwapMode = true;
    const inp = document.getElementById("azPinEditorPhotoFileInp");
    if (inp) inp.click();
  });
  onClick("azPinEditorPhotoDelBtn", function () {
    tac.editingPinPhotoUrls = [];
    syncPinEditorPhotoUi();
  });
  const handlePinEditorPhotoSelection = function (fileList) {
      const files = fileList ? Array.from(fileList) : [];
      if (!files.length) return;
      if (!Array.isArray(tac.editingPinPhotoUrls)) tac.editingPinPhotoUrls = [];
      if (tac._pinPhotoSwapMode && tac.editingPinPhotoUrls.length > 0) {
        tac.editingPinPhotoUrls = [];
      }
      files.forEach(function (f) {
        const rd = new FileReader();
        rd.onload = function () {
          const raw = String(rd.result || "");
          const im = new Image();
          im.onload = function () {
            try {
              const maxW = 720;
              const sc = im.width > maxW ? (maxW / im.width) : 1;
              const cv = document.createElement("canvas");
              cv.width = Math.max(1, Math.round(im.width * sc));
              cv.height = Math.max(1, Math.round(im.height * sc));
              cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
              tac.editingPinPhotoUrls.push(cv.toDataURL("image/jpeg", 0.72));
            } catch (_) {
              tac.editingPinPhotoUrls.push(raw);
            }
            syncPinEditorPhotoUi();
          };
          im.onerror = function () {
            tac.editingPinPhotoUrls.push(raw);
            syncPinEditorPhotoUi();
          };
          im.src = raw;
        };
        rd.readAsDataURL(f);
      });
      tac._pinPhotoSwapMode = false;
  };
  ["azPinEditorPhotoFileInp", "azPinEditorPhotoCamInp"].forEach(function (inpId) {
    const el = document.getElementById(inpId);
    if (el && !el.dataset.azBound) {
      el.dataset.azBound = "1";
      el.addEventListener("change", function () {
        handlePinEditorPhotoSelection(this.files);
        this.value = "";
      });
    }
  });

  onClick("azConfirmPinSaveBtn", function () {
    const rawName = (document.getElementById("azPinCustomNameInput").value || "MARCADOR").trim().toUpperCase().replace(/^\[FOTO\]\s*/i, "");
    const txt = rawName || "MARCADOR";
    const obsTxt = (document.getElementById("azPinObsInput") && document.getElementById("azPinObsInput").value || "").trim();
    const chosenType = (document.getElementById("azPinTypeSelect") && document.getElementById("azPinTypeSelect").value) || "custom";
    const chosenCol = tac.editingPinColorHex || getColorHex(tac.myColorId);
    const chosenIcon = tac.editingPinIconId || (chosenType === "casa" ? "casa" : "padrao");
    const chosenCamAng = chosenIcon === "camera" ? (tac.editingPinCamAngle || 0) : 0;
    const chosenPhotos = Array.isArray(tac.editingPinPhotoUrls) ? tac.editingPinPhotoUrls.filter(Boolean) : [];
    const chosenPhoto = chosenPhotos[0] || "";
    const fmtLabel = function (tp, name) {
      if (tp === "vtr") return name.startsWith("[VTR]") ? name : `[VTR] ${name}`;
      if (tp === "gpe") return name.startsWith("[PRIO]") ? name : `[PRIO] ${name}`;
      return name;
    };
    if (tac.editingPinObj) {
      const ed = tac.editingPinObj;
      const prevSnap = {
        id: ed.id, type: ed.type, label: ed.label, rawTitle: ed.rawTitle, observacao: ed.observacao || "",
        colorHex: ed.colorHex, iconId: ed.iconId || "padrao", camAngleDeg: ed.camAngleDeg || 0,
        photoUrl: ed.photoUrl || "", photoUrls: getPinPhotos(ed), lng: ed.lng, lat: ed.lat
      };
      const nextSnap = {
        id: ed.id,
        type: chosenType,
        label: fmtLabel(chosenType, txt),
        rawTitle: txt,
        observacao: obsTxt,
        colorHex: chosenCol,
        iconId: chosenIcon,
        camAngleDeg: chosenCamAng,
        photoUrl: chosenPhoto,
        photoUrls: chosenPhotos,
        lng: ed.lng,
        lat: ed.lat
      };
      pushUndoAction({ type: "pin_edit", id: ed.id, prev: prevSnap, next: nextSnap });
      upsertTacticalPin(nextSnap, false, true);
      tac.editingPinObj = null;
      tac.pendingPinCoords = null;
    } else if (tac.pendingPinCoords) {
      const tp = chosenType || tac.pendingPinType || "custom";
      upsertTacticalPin({
        id: (tp === "vtr" ? "vtr_" : (tp === "gpe" ? "gpe_" : (tp === "photo_pin" ? "photo_" : "pin_"))) + Date.now(),
        type: tp,
        label: fmtLabel(tp, txt),
        rawTitle: txt,
        observacao: obsTxt,
        colorHex: chosenCol,
        iconId: chosenIcon,
        camAngleDeg: chosenCamAng,
        photoUrl: chosenPhoto,
        photoUrls: chosenPhotos,
        lng: tac.pendingPinCoords.lng,
        lat: tac.pendingPinCoords.lat
      }, false);
      tac.pendingPinCoords = null;
    }
    document.getElementById("azPinEditorModal").classList.remove("is-open");
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly();
  });

  // Modal Foto + Caneta
  onClick("azClosePhotoPinModalBtn", function () {
    tac.photoTargetFlag = null;
    document.getElementById("azPhotoPinModal").classList.remove("is-open");
  });
  onClick("azModalTakePhotoBtn", function () { document.getElementById("azNativeCameraInput").click(); });
  onClick("azModalPickGalleryBtn", function () { document.getElementById("azNativeGalleryInput").click(); });
  document.getElementById("azNativeCameraInput").addEventListener("change", function () { if (this.files[0]) loadImageToCanvas(this.files[0]); this.value = ""; });
  document.getElementById("azNativeGalleryInput").addEventListener("change", function () { if (this.files[0]) loadImageToCanvas(this.files[0]); this.value = ""; });
  onClick("azClearTelestrateBtn", function () { const c = document.getElementById("azPhotoTelestrateCanvas"); if (c) c.getContext("2d").clearRect(0, 0, c.width, c.height); });
  onClick("azPasteCoordBtn", async function () { try { document.getElementById("azPhotoCoordInput").value = (await navigator.clipboard.readText()).trim(); } catch (_) {} });
  onClick("azUseMyGpsCoordBtn", function () { if (tac.myPos) document.getElementById("azPhotoCoordInput").value = `${tac.myPos.lat.toFixed(6)}, ${tac.myPos.lng.toFixed(6)}`; });
  onClick("azConfirmPhotoPinSaveBtn", function () {
    const cap = (document.getElementById("azPhotoCaptionInput").value || "REGISTRO FOTO").trim().toUpperCase().replace(/^\[FOTO\]\s*/i, "");
    const c = document.getElementById("azPhotoTelestrateCanvas");
    const photoUrl = tac.hasTelestrationBase && c ? c.toDataURL("image/jpeg", 0.62) : "";
    if (tac.photoTargetPin) {
      const p = tac.photoTargetPin;
      const existingPhotos = getPinPhotos(p);
      if (photoUrl) existingPhotos.push(photoUrl);
      const nextSnap = Object.assign({}, p, {
        photoUrl: existingPhotos[0] || "",
        photoUrls: existingPhotos,
        observacao: p.observacao || (cap && cap !== "REGISTRO FOTO" ? cap : "")
      });
      upsertTacticalPin(nextSnap, false, true);
      tac.photoTargetPin = null;
      document.getElementById("azPhotoPinModal").classList.remove("is-open");
      openPinDetailCard(nextSnap);
      showToast("Foto vinculada ao marcador.");
      return;
    }
    if (tac.photoTargetFlag) {
      const f = tac.photoTargetFlag;
      const prevSnap = { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl || "", photoCaption: f.photoCaption || "" };
      if (photoUrl) f.photoUrl = photoUrl;
      f.photoCaption = cap;
      const nextSnap = { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl || "", photoCaption: f.photoCaption || "" };
      pushUndoAction({ type: "flag_edit", id: f.id, prev: prevSnap, next: nextSnap });
      tac.photoTargetFlag = null;
      renderFlagsOnMaps(false);
      refreshLeftControls();
      document.getElementById("azPhotoPinModal").classList.remove("is-open");
      showToast(`Foto vinculada à ${f.label}.`);
      return;
    }
    const m = (document.getElementById("azPhotoCoordInput").value || "").match(/-?\d{1,3}\.\d+/g);
    if (!m || m.length < 2) { showToast("Informe ou cole coordenadas válidas."); return; }
    const lat = parseFloat(m[0]), lng = parseFloat(m[1]);
    upsertTacticalPin({ id: "photo_" + Date.now(), type: "photo_pin", label: cap || "MARCADOR", rawTitle: cap || "MARCADOR", photoUrl: photoUrl, colorHex: getColorHex(tac.myColorId), lng: lng, lat: lat }, false);
    document.getElementById("azPhotoPinModal").classList.remove("is-open");
  });

  // Controles do Menu da Bandeira
  onClick("azCloseFlagActionBtn", function () {
    tac.activeFlag = null;
    document.getElementById("azFlagActionModal").classList.remove("is-open");
  });
  const flagRadSlider = document.getElementById("azFlagRadiusSlider");
  if (flagRadSlider) {
    flagRadSlider.addEventListener("input", function () {
      const rv = parseInt(this.value, 10) || 45;
      const lbl = document.getElementById("azFlagRadiusVal");
      if (lbl) lbl.textContent = `${rv}m`;
    });
  }
  document.querySelectorAll("[data-flag-rad]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      const rv = parseInt(chip.getAttribute("data-flag-rad"), 10) || 45;
      const s = document.getElementById("azFlagRadiusSlider");
      const v = document.getElementById("azFlagRadiusVal");
      if (s) s.value = String(rv);
      if (v) v.textContent = `${rv}m`;
    });
  });
  onClick("azFlagApplyRadiusBtn", function () {
    const f = tac.activeFlag;
    if (!f) return;
    const nextRad = Math.max(10, parseInt(document.getElementById("azFlagRadiusSlider").value, 10) || 45);
    const prevSnap = { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption };
    f.radiusM = nextRad;
    const nextSnap = { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption };
    pushUndoAction({ type: "flag_edit", id: f.id, prev: prevSnap, next: nextSnap });
    renderFlagsOnMaps(false);
    refreshLeftControls();
    document.getElementById("azFlagActionModal").classList.remove("is-open");
    showToast(`${f.label}: perímetro definido para ${nextRad}m.`);
  });
  onClick("azFlagMoveBtn", function () {
    const f = tac.activeFlag;
    document.getElementById("azFlagActionModal").classList.remove("is-open");
    if (f) openRemoteFineTuneTarget("flag", f);
  });
  onClick("azFlagPhotoBtn", function () {
    const f = tac.activeFlag;
    document.getElementById("azFlagActionModal").classList.remove("is-open");
    if (f) openPhotoModal({ lat: f.lat, lng: f.lng }, f);
  });
  onClick("azFlagDeleteBtn", function () {
    const f = tac.activeFlag;
    document.getElementById("azFlagActionModal").classList.remove("is-open");
    tac.activeFlag = null;
    if (!f) return;
    const snap = cloneTacData(f);
    tac.flags = tac.flags.filter(function (x) { return x.id !== f.id; });
    pushUndoAction({ type: "del_flags", flags: [snap] });
    renderFlagsOnMaps(false);
    refreshLeftControls();
    showToast(`${f.label} apagada.`);
  });

  // Controles do Compositor de Texto no Mapa (Tamanho contínuo, Girar no centro, Fundo, Cor e Mover)
  onClick("azCloseTextComposerBtn", closeMapTextComposer);
  document.querySelectorAll("#azTextSizeRow [data-txt-size]").forEach(function (b) {
    b.addEventListener("click", function () {
      syncTextSizeUi(parseInt(b.getAttribute("data-txt-size"), 10) || 14);
    });
  });
  onClick("azTextSizeMinusBtn", function () { syncTextSizeUi((tac.textSizePx || 14) - 2); });
  onClick("azTextSizePlusBtn", function () { syncTextSizeUi((tac.textSizePx || 14) + 2); });
  const txtSzSlider = document.getElementById("azTextSizeSlider");
  if (txtSzSlider) txtSzSlider.addEventListener("input", function () { syncTextSizeUi(this.value); });

  onClick("azTextRotLeftBtn", function () { syncTextAngleUi((tac.textAngleDeg || 0) - 15); });
  onClick("azTextRotZeroBtn", function () { syncTextAngleUi(0); });
  onClick("azTextRotRightBtn", function () { syncTextAngleUi((tac.textAngleDeg || 0) + 15); });
  const txtAngSlider = document.getElementById("azTextAngleSlider");
  if (txtAngSlider) txtAngSlider.addEventListener("input", function () { syncTextAngleUi(this.value); });

  function saveMapTextFromComposer() {
    const raw = (document.getElementById("azMapTextInput").value || "").trim();
    if (!raw) { showToast("Digite o texto para fixar no mapa."); return; }
    const col = tac.textColorHex || getColorHex(tac.myColorId);
    const bgCol = tac.textBgColor || "transparent";
    const sz = tac.textSizePx || 14;
    const ang = tac.textAngleDeg || 0;
    if (tac.editingTextObj) {
      const ed = tac.editingTextObj;
      const prevSnap = { text: ed.text, sizePx: ed.sizePx, angleDeg: ed.angleDeg || 0, color: ed.color, bgColor: ed.bgColor || "transparent" };
      ed.text = raw;
      ed.sizePx = sz;
      ed.angleDeg = ang;
      ed.color = col;
      ed.bgColor = bgCol;
      ed.updatedAt = Date.now();
      pushUndoAction({ type: "text_edit", id: ed.id, prev: prevSnap, next: { text: raw, sizePx: sz, angleDeg: ang, color: col, bgColor: bgCol } });
      renderMapTextsOnMaps(false);
      refreshLeftControls();
      closeMapTextComposer();
      showToast("Texto atualizado.");
      return;
    }
    if (!tac.pendingTextCoords) return;
    const nowTxtTs = Date.now();
    const newTxt = {
      id: "txt_" + nowTxtTs,
      text: raw,
      lat: tac.pendingTextCoords.lat,
      lng: tac.pendingTextCoords.lng,
      sizePx: sz,
      angleDeg: ang,
      color: col,
      bgColor: bgCol,
      updatedAt: nowTxtTs
    };
    tac.mapTexts.push(newTxt);
    pushUndoAction({ type: "text", text: cloneTacData(newTxt) });
    renderMapTextsOnMaps(false);
    refreshLeftControls();
    closeMapTextComposer();
    showToast("Texto plotado no mapa.");
  }
  onClick("azSaveMapTextBtn", saveMapTextFromComposer);
  onClick("azMoveMapTextBtn", function () {
    const ed = tac.editingTextObj;
    closeMapTextComposer();
    if (ed) openRemoteFineTuneTarget("text", ed);
  });
  const txtInpEl = document.getElementById("azMapTextInput");
  if (txtInpEl) {
    txtInpEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); saveMapTextFromComposer(); }
    });
  }
  onClick("azDeleteMapTextBtn", function () {
    const ed = tac.editingTextObj;
    if (!ed) return;
    const snap = cloneTacData(ed);
    tac.mapTexts = tac.mapTexts.filter(function (x) { return x.id !== ed.id; });
    pushUndoAction({ type: "del_texts", texts: [snap] });
    renderMapTextsOnMaps(false);
    refreshLeftControls();
    closeMapTextComposer();
    showToast("Texto removido.");
  });

  // Meu Status Operacional & Funcao na Guarnicao (Ao clicar no proprio icone)
  function applyCrewRole(roleText) {
    const clean = String(roleText || "").trim().toUpperCase().slice(0, 20);
    tac.myCrewRole = clean;
    if (clean) {
      tac.myShape = resolveShapeForFunctionRole(clean, tac.myShape);
      if (typeof window.azimuteApplyMyArrowShape === "function") {
        try { window.azimuteApplyMyArrowShape(tac.myShape); } catch (_) {}
      }
    }
    try { localStorage.setItem("az_tac_crew_role_v1", clean); } catch (_) {}
    if (tac.roomCode) {
      broadcastPacket({ kind: "status_update", status: getEffectiveMyStatus(), crewRole: clean });
      if (tac.myPos) broadcastPacket(buildPositionPacket());
    }
    renderOnlineMembersList();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") window.AzTeamPanel.renderSummary();
    if (typeof window._azSyncWaGroupHeaderAndMembers === "function") window._azSyncWaGroupHeaderAndMembers();
    showToast(clean ? `Função na guarnição: ${clean}` : "Função na guarnição limpa.");
  }

  function applySelfStatus(stText) {
    const clean = (stText || "EM PATRULHA").trim().toUpperCase();
    tac.myManualStatus = clean;
    localStorage.setItem("az_tac_my_status", clean);
    const eff = tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus();
    if (typeof window.azUpdateSelfStatusBadge === "function") {
      window.azUpdateSelfStatusBadge(eff, tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId));
    }
    if (tac.roomCode) broadcastPacket({ kind: "status_update", status: eff, crewRole: tac.myCrewRole || "" });
    showToast(`Seu status: ${eff}`);
  }
  window.azOpenMyStatusModal = function () {
    const cur = getEffectiveMyStatus();
    const roleNow = tac.myCrewRole || "";
    const note = document.getElementById("azMyStatusCurrentNote");
    if (note) {
      const inCasa = tac.myPos && isLatLngInGrgHome(tac.myPos.lat, tac.myPos.lng);
      const rPart = roleNow ? ` • Função: ${roleNow}` : "";
      note.textContent = (inCasa
        ? `Atual: ${cur} (Quadrante CASA ${tac.grgHomeCode})`
        : `Atual: ${cur}`) + rPart;
    }
    document.querySelectorAll("#azMyCrewRoleChips [data-crew-role]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-crew-role") === roleNow);
    });
    const roleInp = document.getElementById("azMyCrewRoleInput");
    if (roleInp) roleInp.value = roleNow;
    document.querySelectorAll("#azMyStatusChips [data-self-status]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-self-status") === tac.myManualStatus);
    });
    const ci = document.getElementById("azMyStatusCustomInput");
    if (ci) ci.value = "";
    document.getElementById("azMyStatusModal").classList.add("is-open");
  };
  onClick("azCloseMyStatusBtn", function () { document.getElementById("azMyStatusModal").classList.remove("is-open"); });
  document.querySelectorAll("#azMyCrewRoleChips [data-crew-role]").forEach(function (b) {
    if (b._azRoleBound) return;
    b._azRoleBound = true;
    b.addEventListener("click", function () {
      applyCrewRole(b.getAttribute("data-crew-role"));
      document.getElementById("azMyStatusModal").classList.remove("is-open");
    });
  });
  onClick("azSaveCrewRoleBtn", function () {
    const v = (document.getElementById("azMyCrewRoleInput")?.value || "").trim();
    applyCrewRole(v);
    document.getElementById("azMyStatusModal").classList.remove("is-open");
  });
  document.querySelectorAll("#azMyStatusChips [data-self-status]").forEach(function (b) {
    b.addEventListener("click", function () {
      applySelfStatus(b.getAttribute("data-self-status"));
      document.getElementById("azMyStatusModal").classList.remove("is-open");
    });
  });
  onClick("azSaveCustomStatusBtn", function () {
    const v = (document.getElementById("azMyStatusCustomInput").value || "").trim();
    if (!v) return;
    applySelfStatus(v);
    document.getElementById("azMyStatusModal").classList.remove("is-open");
  });

  // Modal Função Rastro
  function openTrailModal() {
    const info = document.getElementById("azTrailStatusInfo");
    const stopBtn = document.getElementById("azStopTrailBtn");
    if (info) {
      info.textContent = tac.trailActive
        ? `Gravando (${tac.trailScope === "team" ? "Equipe toda" : "Só para mim"}) • ${tac.myTrailCoords.length} pontos.`
        : `Parado (${tac.myTrailCoords.length} pontos no mapa). Escolha quem visualiza:`;
    }
    if (stopBtn) stopBtn.style.display = tac.trailActive ? "block" : "none";
    document.getElementById("azTrailModal").classList.add("is-open");
  }
  onClick("azCloseTrailModalBtn", function () { document.getElementById("azTrailModal").classList.remove("is-open"); });
  onClick("azStartTrailLocalBtn", function () {
    tac.trailScope = "local";
    tac.trailActive = true;
    if (tac.myPos && tac.myTrailCoords.length === 0) tac.myTrailCoords.push([tac.myPos.lng, tac.myPos.lat]);
    renderTrailsOnMaps(true);
    refreshLeftControls();
    document.getElementById("azTrailModal").classList.remove("is-open");
    showToast("Rastro ativo: SÓ PARA MIM.");
  });
  onClick("azStartTrailTeamBtn", function () {
    tac.trailScope = "team";
    tac.trailActive = true;
    if (tac.myPos && tac.myTrailCoords.length === 0) tac.myTrailCoords.push([tac.myPos.lng, tac.myPos.lat]);
    renderTrailsOnMaps(false);
    refreshLeftControls();
    document.getElementById("azTrailModal").classList.remove("is-open");
    showToast("Rastro ativo: VISÍVEL PARA EQUIPE.");
  });
  onClick("azStopTrailBtn", function () {
    tac.trailActive = false;
    refreshLeftControls();
    document.getElementById("azTrailModal").classList.remove("is-open");
    showToast("Gravação de rastro pausada.");
  });
  onClick("azClearTrailBtn", function () {
    if (tac.myTrailCoords.length > 0) {
      pushUndoAction({ type: "del_trail", trail: cloneTacData(tac.myTrailCoords) });
    }
    tac.trailActive = false;
    tac.myTrailCoords = [];
    renderTrailsOnMaps(false);
    refreshLeftControls();
    document.getElementById("azTrailModal").classList.remove("is-open");
    showToast("Meu rastro apagado.");
  });

  // Diagnóstico de ENLACE (Sinal Real + Áudio Desbloqueado)
  function renderEnlaceResultsList() {
    const selfEl = document.getElementById("azEnlaceSelfStatus");
    const listEl = document.getElementById("azEnlaceList");
    const state = tac.enlaceActivePing;
    if (!state || !listEl || !selfEl) return;

    const myAudioOk = Boolean(tac.audioCtx && tac.audioCtx.state === "running") && !tac.audioMuted;
    if (state.selfFailed) {
      selfEl.textContent = "SEU LINK ESTÁ SEM RETORNO — RECONECTANDO";
      selfEl.style.color = "#FCA5A5";
      selfEl.style.borderColor = "#EF4444";
    } else if (typeof state.selfEchoMs === "number") {
      selfEl.textContent = `SEU LINK OK (${state.selfEchoMs}ms) • Áudio: ${myAudioOk ? "PRONTO" : "TOQUE NA TELA"}`;
      selfEl.style.color = myAudioOk ? "#4ADE80" : "#FBBF24";
      selfEl.style.borderColor = myAudioOk ? "#22C55E" : "#F59E0B";
    } else {
      selfEl.textContent = "Testando retorno no servidor (eco próprio)...";
      selfEl.style.color = "#CBD5E1";
      selfEl.style.borderColor = "#2A2A24";
    }

    const mates = Object.values(tac.teammates || {});
    if (mates.length === 0) {
      listEl.innerHTML = `<div style="font-size:9.5px;color:#9E9A8F;text-align:center;padding:8px;">Nenhum outro operador listado na sala.</div>`;
      return;
    }

    listEl.innerHTML = mates.map(function (m) {
      const ack = state.acks[m.uid];
      const safeName = String(m.qra || "ALIADO").replace(/</g, "&lt;");
      const colHex = getColorHex(m.colorId);
      if (ack) {
        const batStr = typeof ack.batteryPct === "number" ? ` • ${ack.batteryPct}%` : "";
        if (ack.audioReady) {
          return `<div class="az-enlace-row" style="border-left:3px solid ${colHex};"><div><strong>${safeName}</strong><div style="font-size:8.5px;color:#9E9A8F;">${ack.latencyMs}ms${batStr}</div></div><span class="az-enlace-badge is-green">ENLACE OK</span></div>`;
        }
        return `<div class="az-enlace-row" style="border-left:3px solid ${colHex};"><div><strong>${safeName}</strong><div style="font-size:8.5px;color:#9E9A8F;">${ack.latencyMs}ms • Sem áudio${batStr}</div></div><span class="az-enlace-badge is-amber">SÓ DADOS / ÁUDIO BLOQ.</span></div>`;
      }
      if (state.finished) {
        return `<div class="az-enlace-row" style="border-left:3px solid ${colHex};"><div><strong>${safeName}</strong><div style="font-size:8.5px;color:#9E9A8F;">Sem eco em 4.5s</div></div><span class="az-enlace-badge is-red">SEM RESPOSTA</span></div>`;
      }
      return `<div class="az-enlace-row" style="border-left:3px solid ${colHex};"><div><strong>${safeName}</strong><div style="font-size:8.5px;color:#9E9A8F;">Aguardando ACK...</div></div><span class="az-enlace-badge is-wait">TESTANDO...</span></div>`;
    }).join("");
  }

  function runEnlaceTest() {
    if (!tac.roomCode) {
      showToast("Entre em uma sala/equipe antes de testar o ENLACE.");
      return;
    }
    unlockAudioOutput();
    if (tac.enlaceActivePing) {
      clearTimeout(tac.enlaceActivePing.selfTimer);
      clearTimeout(tac.enlaceActivePing.finishTimer);
    }
    const pingId = "enl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const sentAt = Date.now();
    tac.enlaceActivePing = {
      pingId: pingId,
      sentAt: sentAt,
      selfEchoMs: null,
      selfFailed: false,
      finished: false,
      acks: {},
      selfTimer: null,
      finishTimer: null
    };
    document.getElementById("azEnlaceModal").classList.add("is-open");
    renderEnlaceResultsList();

    const sent = broadcastPacket({ kind: "enlace_ping", pingId: pingId });
    if (!sent) {
      tac.enlaceActivePing.selfFailed = true;
      tac.enlaceActivePing.finished = true;
      renderEnlaceResultsList();
      handleZombieSocketDetected("LINK TRAVADO / RECONECTANDO");
      return;
    }

    tac.enlaceActivePing.selfTimer = setTimeout(function () {
      if (!tac.enlaceActivePing || tac.enlaceActivePing.pingId !== pingId) return;
      if (typeof tac.enlaceActivePing.selfEchoMs !== "number") {
        tac.enlaceActivePing.selfFailed = true;
        renderEnlaceResultsList();
        showToast("SEU LINK ESTÁ SEM RETORNO — RECONECTANDO", 4200, true);
        handleZombieSocketDetected("LINK TRAVADO / RECONECTANDO");
      }
    }, 3000);

    tac.enlaceActivePing.finishTimer = setTimeout(function () {
      if (!tac.enlaceActivePing || tac.enlaceActivePing.pingId !== pingId) return;
      tac.enlaceActivePing.finished = true;
      renderEnlaceResultsList();
    }, 4500);
  }

  onClick("azCloseEnlaceModalBtn", function () {
    document.getElementById("azEnlaceModal").classList.remove("is-open");
  });
  onClick("azEnlaceRetestBtn", runEnlaceTest);
  onClick("azDockEnlaceBtn", function () {
    closeDock();
    runEnlaceTest();
  });
  onClick("azWaEnlaceBtn", runEnlaceTest);

  // Mensagem Fixada (Checklist / Enquete Tática com Auto-Fechamento)
  function renderPinnedPollBanner() {
    const banner = document.getElementById("azPinnedPollBanner");
    const poll = tac.activePinnedPoll;
    if (!banner) return;
    if (!poll) {
      banner.classList.remove("is-open");
      return;
    }
    const isAuthor = poll.authorUid === tac.myId;
    const authorEl = document.getElementById("azPinnedPollAuthor");
    const qEl = document.getElementById("azPinnedPollQuestionText");
    const voteGrid = document.getElementById("azPinnedPollVoteGrid");
    const closeBtn = document.getElementById("azPinnedPollCloseAuthorBtn");
    const rosterEl = document.getElementById("azPinnedPollRoster");
    const footEl = document.getElementById("azPinnedPollFootNote");

    const authorCol = getColorHex(poll.authorColorId);
    if (authorEl) {
      authorEl.textContent = `MSG. FIXADA • ${poll.authorQra || "OPERADOR"}`;
      authorEl.style.color = authorCol;
    }
    if (qEl) qEl.textContent = poll.question || "CONFIRMAÇÃO TÁTICA";
    if (voteGrid) {
      voteGrid.style.display = isAuthor ? "none" : "grid";
      const myChoice = poll.votes && poll.votes[tac.myId] ? poll.votes[tac.myId].choice : "";
      voteGrid.querySelectorAll("[data-pinned-choice]").forEach(function (b) {
        b.classList.toggle("is-chosen", b.getAttribute("data-pinned-choice") === myChoice);
      });
    }
    if (closeBtn) closeBtn.style.display = isAuthor ? "inline-flex" : "none";

    const participants = [];
    const seen = new Set();
    if (!isAuthor) {
      seen.add(tac.myId);
      const mv = poll.votes[tac.myId];
      participants.push({
        uid: tac.myId,
        qra: tac.myQra || "VOCÊ",
        colorId: tac.myColorId,
        choice: mv ? mv.choice : "PENDENTE"
      });
    }
    Object.values(tac.teammates || {}).forEach(function (m) {
      if (!m || m.uid === poll.authorUid || seen.has(m.uid)) return;
      seen.add(m.uid);
      const v = poll.votes[m.uid];
      participants.push({
        uid: m.uid,
        qra: m.qra || "ALIADO",
        colorId: m.colorId,
        choice: v ? v.choice : "PENDENTE"
      });
    });
    Object.keys(poll.votes || {}).forEach(function (uid) {
      if (uid === poll.authorUid || seen.has(uid)) return;
      seen.add(uid);
      const v = poll.votes[uid];
      participants.push({
        uid: uid,
        qra: v.qra || "ALIADO",
        colorId: v.colorId || "ciano",
        choice: v.choice || "PENDENTE"
      });
    });

    if (rosterEl) {
      if (participants.length === 0) {
        rosterEl.innerHTML = `<span style="font-size:9px;color:#9E9A8F;">Nenhum outro operador na sala.</span>`;
      } else {
        rosterEl.innerHTML = participants.map(function (pt) {
          const cHex = getColorHex(pt.colorId);
          const safeQ = String(pt.qra || "").replace(/</g, "&lt;");
          const stCol = pt.choice === "SIM" ? "#4ADE80"
            : (pt.choice === "NÃO" ? "#FCA5A5"
              : (pt.choice === "AGUARDE" ? "#FBBF24"
                : (pt.choice === "IMPOSSIBILITADO" ? "#C4B5FD" : "#9E9A8F")));
          return `<span class="az-pinned-chip" style="border-color:${cHex};"><strong style="color:${cHex};">${safeQ}:</strong> <span style="color:${stCol};">${pt.choice}</span></span>`;
        }).join("");
      }
    }

    const totalExpected = participants.length;
    const totalAnswered = participants.filter(function (pt) { return pt.choice && pt.choice !== "PENDENTE"; }).length;
    if (footEl) {
      if (totalExpected > 0 && totalAnswered >= totalExpected) {
        footEl.textContent = "TODOS RESPONDERAM — ENCERRANDO...";
        footEl.style.color = "#4ADE80";
      } else {
        footEl.textContent = `Respostas: ${totalAnswered}/${totalExpected}`;
        footEl.style.color = "#9E9A8F";
      }
    }
    banner.classList.add("is-open");
  }

  function finalizeAndClosePinnedPoll(reason) {
    clearTimeout(tac._pinnedAutoCloseTimer);
    tac._pinnedAutoCloseTimer = null;
    const poll = tac.activePinnedPoll;
    if (!poll) return;

    const voteParts = Object.values(poll.votes || {}).map(function (v) {
      return `${v.qra || "ALIADO"}: ${v.choice}`;
    });
    const summaryText = `CHECKLIST "${poll.question}" — ` + (voteParts.length ? voteParts.join(" | ") : "Encerrada sem respostas.");
    if (typeof appendWaChatMessage === "function") {
      appendWaChatMessage({
        uid: poll.authorUid,
        qra: poll.authorQra || "EQUIPE",
        colorId: poll.authorColorId || tac.myColorId,
        text: summaryText,
        ts: Date.now()
      });
    }
    if (reason === "author" && tac.roomCode) {
      broadcastPacket({ kind: "pinned_poll_close", pollId: poll.pollId });
    }
    tac.activePinnedPoll = null;
    renderPinnedPollBanner();
    showToast(reason === "auto" ? "Todos responderam! Resumo salvo no grupo." : "Mensagem Fixada encerrada.");
  }

  function checkPinnedPollAutoComplete() {
    const poll = tac.activePinnedPoll;
    if (!poll) return;
    const expectedUids = [];
    if (poll.authorUid !== tac.myId) expectedUids.push(tac.myId);
    Object.keys(tac.teammates || {}).forEach(function (uid) {
      if (uid !== poll.authorUid && !expectedUids.includes(uid)) expectedUids.push(uid);
    });
    if (expectedUids.length === 0) return;
    const allAnswered = expectedUids.every(function (uid) {
      return Boolean(poll.votes && poll.votes[uid] && poll.votes[uid].choice);
    });
    if (allAnswered) {
      renderPinnedPollBanner();
      clearTimeout(tac._pinnedAutoCloseTimer);
      tac._pinnedAutoCloseTimer = setTimeout(function () {
        finalizeAndClosePinnedPoll("auto");
      }, 2000);
    }
  }

  function openPinnedComposerModal() {
    if (!tac.roomCode) {
      showToast("Entre em uma sala/equipe antes de fixar uma mensagem.");
      return;
    }
    const inp = document.getElementById("azPinnedQuestionInput");
    if (inp && !inp.value) inp.value = "TODOS PRONTOS?";
    document.getElementById("azPinnedComposerModal").classList.add("is-open");
    setTimeout(function () { if (inp) try { inp.focus(); inp.select(); } catch (_) {} }, 40);
  }

  onClick("azClosePinnedComposerBtn", function () {
    document.getElementById("azPinnedComposerModal").classList.remove("is-open");
  });
  document.querySelectorAll("[data-pinned-preset]").forEach(function (b) {
    b.addEventListener("click", function () {
      const inp = document.getElementById("azPinnedQuestionInput");
      if (inp) inp.value = b.getAttribute("data-pinned-preset") || "";
    });
  });
  onClick("azSendPinnedPollBtn", function () {
    if (!tac.roomCode) { showToast("Entre em uma sala/equipe."); return; }
    const q = (document.getElementById("azPinnedQuestionInput").value || "TODOS PRONTOS?").trim().toUpperCase();
    clearTimeout(tac._pinnedAutoCloseTimer);
    const poll = {
      pollId: "poll_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      authorUid: tac.myId,
      authorQra: tac.myQra || "OPERADOR",
      authorColorId: tac.myColorId,
      question: q,
      votes: {},
      createdAt: Date.now()
    };
    tac.activePinnedPoll = poll;
    document.getElementById("azPinnedComposerModal").classList.remove("is-open");
    renderPinnedPollBanner();
    broadcastPacket({ kind: "pinned_poll_start", poll: poll });
    showToast("Mensagem Fixada enviada à sala.");
  });
  document.querySelectorAll("[data-pinned-choice]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const poll = tac.activePinnedPoll;
      if (!poll || poll.authorUid === tac.myId) return;
      const choice = btn.getAttribute("data-pinned-choice");
      poll.votes[tac.myId] = {
        uid: tac.myId,
        qra: tac.myQra || "VOCÊ",
        colorId: tac.myColorId,
        choice: choice
      };
      renderPinnedPollBanner();
      broadcastPacket({ kind: "pinned_poll_vote", pollId: poll.pollId, choice: choice, colorId: tac.myColorId });
      checkPinnedPollAutoComplete();
      showToast(`Resposta enviada: ${choice}`);
    });
  });
  onClick("azPinnedPollCloseAuthorBtn", function () {
    if (tac.activePinnedPoll && tac.activePinnedPoll.authorUid === tac.myId) {
      finalizeAndClosePinnedPoll("author");
    }
  });
  onClick("azPinnedPollDismissBtn", function () {
    const b = document.getElementById("azPinnedPollBanner");
    if (b) b.classList.remove("is-open");
    if (tac.activePinnedPoll) {
      tac._pinnedDismissedPollId = tac.activePinnedPoll.pollId;
      tac.activePinnedPoll = null;
    }
  });
  onClick("azWaPinnedPollBtn", function () {
    openPinnedComposerModal();
  });

  onClick("azClosePhotoViewerBtn", function () { document.getElementById("azPhotoViewerModal").classList.remove("is-open"); });
  onClick("azPhotoViewerStreetBtn", function () {
    if (!tac.activePin) return;
    if (typeof window.azOpenStreetView360 === "function") {
      window.azOpenStreetView360(tac.activePin.lat, tac.activePin.lng);
      return;
    }
    const svUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${Number(tac.activePin.lat).toFixed(6)},${Number(tac.activePin.lng).toFixed(6)}`;
    window.open(svUrl, "_blank", "noopener,noreferrer");
  });
  onClick("azPhotoViewerPhotoBtn", function () {
    if (!tac.activePin) return;
    document.getElementById("azPhotoViewerModal").classList.remove("is-open");
    tac.photoTargetPin = tac.activePin;
    tac.photoTargetFlag = null;
    if (typeof openPhotoPinModal === "function") openPhotoPinModal(tac.activePin.lat, tac.activePin.lng);
  });
  onClick("azPhotoViewerRouteBtn", function () { document.getElementById("azPhotoViewerModal").classList.remove("is-open"); if (tac.activePin) generateRouteToTarget(tac.activePin.lat, tac.activePin.lng, tac.activePin.label); });
  onClick("azPhotoViewerEditBtn", function () {
    document.getElementById("azPhotoViewerModal").classList.remove("is-open");
    if (tac.activePin) openPinEditorModal(tac.activePin, { lng: tac.activePin.lng, lat: tac.activePin.lat }, tac.activePin.type || "photo_pin");
  });
  onClick("azPhotoViewerMoveBtn", function () {
    document.getElementById("azPhotoViewerModal").classList.remove("is-open");
    if (tac.activePin) openRemoteFineTune(tac.activePin);
  });
  onClick("azPhotoViewerDeleteBtn", function () { document.getElementById("azPhotoViewerModal").classList.remove("is-open"); if (tac.activePin) deletePinById(tac.activePin.id); });

  // Inspeção do Aliado
  onClick("azCloseMateInspectBtn", function () { document.getElementById("azMateInspectModal").classList.remove("is-open"); });
  onClick("azMateInspectBloodhoundBtn", function () {
    const mate = tac.teammates[tac.selectedMateUid];
    if (mate) {
      toggleBloodhoundForMate(mate);
    }
    document.getElementById("azMateInspectModal").classList.remove("is-open");
  });
  onClick("azMateInspectPegadasBtn", function () {
    document.getElementById("azMateInspectModal").classList.remove("is-open");
    const uid = tac.selectedMateUid;
    const mate = tac.teammates[uid] || (tac.matePassivePegadas && tac.matePassivePegadas[uid]);
    if (uid) {
      togglePegadasForUid(uid, (mate && mate.qra) || "ALIADO", mate && mate.colorId);
    }
  });
  onClick("azMateInspectRouteBtn", function () {
    document.getElementById("azMateInspectModal").classList.remove("is-open");
    if (tac.selectedMateUid) generateRouteToMate(tac.selectedMateUid);
  });
  onClick("azMateFollowDroneBtn", function () {
    document.getElementById("azMateInspectModal").classList.remove("is-open");
    const uid = tac.selectedMateUid;
    if (uid && window.AzTac && typeof window.AzTac.openDroneMode === "function") window.AzTac.openDroneMode(uid);
  });
  onClick("azMateRemoveAudioBtn", function () {
    const uid = tac.selectedMateUid;
    const mate = tac.teammates[uid];
    if (!uid || !mate) return;
    const isBlocked = tac.audioBlockedUids && tac.audioBlockedUids.has(uid);
    if (isBlocked) restoreUidToAudioChannel(uid, mate.qra);
    else removeUidFromAudioChannel(uid, mate.qra);
    renderMateInspectorContent();
  });

  // Conexão, Mensagens Rápidas (SEM SOM para quem emite) & Encerrar
  onClick("azConnectNetBtn", function () {
    unlockAudioOutput();
    const qra = (document.getElementById("azMyQraInput")?.value || "").trim().toUpperCase();
    const room = (document.getElementById("azRoomCodeInput")?.value || "").trim().toUpperCase();
    const pass = (document.getElementById("azDockRoomPassInput")?.value || "").trim();
    verifyAndJoinRoom({ qra: qra, room: room, password: pass });
  });

  document.querySelectorAll("[data-quick-msg]").forEach(function (b) {
    b.addEventListener("click", function () {
      const txt = b.getAttribute("data-quick-msg");
      if (!broadcastPacket({ kind: "msg", text: txt })) {
        showToast("Conecte-se a uma sala antes de enviar.");
        return;
      }
      showToast(`Enviado: ${txt}`);
    });
  });

  onClick("azSendSilentMsgBtn", function () {
    const inp = document.getElementById("azSilentMsgInput");
    const txt = (inp.value || "").trim();
    if (!txt) return;
    if (!broadcastPacket({ kind: "msg", text: txt })) {
      showToast("Conecte-se a uma sala antes de enviar.");
      return;
    }
    inp.value = "";
    showToast(`Enviado: ${txt}`);
  });

  onClick("azAudioMuteToggleBtn", function () {
    tac.audioMuted = !tac.audioMuted;
    this.textContent = tac.audioMuted ? "ÁUDIO MUDO" : "ÁUDIO ATIVO";
    this.style.color = tac.audioMuted ? "#EF4444" : "#4ADE80";
  });

  onClick("azToggleGhostExitBtn", function () {
    tac.ghostEnabled = !tac.ghostEnabled;
    localStorage.setItem("az_tac_ghost_exit", tac.ghostEnabled ? "1" : "0");
    this.textContent = tac.ghostEnabled ? "MARCADOR DE SAÍDA: ATIVADO" : "MARCADOR DE SAÍDA: DESATIVADO";
  });

  onClick("azSaveFirebaseBtn", function () {
    tac.firebaseUrl = (document.getElementById("azFirebaseUrlInput").value || "").trim();
    localStorage.setItem("az_tac_fb_url", tac.firebaseUrl);
    showToast("Configuração salva.");
  });

  // Navegacao principal sempre visivel pela barra inferior fixa (sem alternador flutuante sobre os cards)
  try { document.body.classList.remove("az-nav-hidden"); } catch (_) {}

  onClick("azEndSessionBtn", function () {
    if (!window.confirm("Deseja realmente sair?")) return;
    if (window.confirm("Salvar mapas e coordenadas?")) {
      const geojson = {
        type: "FeatureCollection",
        features: tac.pins.map(function (p) {
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [p.lng, p.lat] },
            properties: { id: p.id, type: p.type, label: p.label, caption: p.rawTitle || "", exportedAt: new Date().toISOString() }
          };
        })
      };
      const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: "application/geo+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `azimute_turno_${tac.roomCode || "mapa"}_${Date.now()}.geojson`;
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    if (tac.isRecordingPtt) stopSelectedPtt();
    closeAllRtcPeers();
    if (tac.roomCode) broadcastPacket({ kind: "leave" });
    if (tac.ws) { try { tac.ws._manualClose = true; tac.ws.close(); } catch (_) {} tac.ws = null; }

    Object.keys(tac.teammates || {}).forEach(function (uid) {
      const mate = tac.teammates[uid];
      if (mate && Array.isArray(mate.markers)) {
        mate.markers.forEach(function (it) { try { it.marker.remove(); } catch (_) {} });
      }
      delete tac.teammates[uid];
    });

    const oldRoom = tac.roomCode;
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      setBloodhoundTarget(null);
    }
    tac.roomCode = "";
    tac.roomPassHash = "";
    tac.roomJoined = false;
    tac.roomJoinedAt = 0;
    if (oldRoom) clearRoomMetaEntry(oldRoom);
    try {
      localStorage.removeItem("az_tac_room");
      localStorage.removeItem("az_tac_room_passhash");
    } catch (_) {}
    const rmInp = document.getElementById("azRoomCodeInput");
    if (rmInp) rmInp.value = "";
    const stNet = document.getElementById("azLiveNetStatus");
    if (stNet) {
      stNet.textContent = "DESCONECTADO DA SALA";
      stNet.style.color = "#EF4444";
    }
    const teamModal = document.getElementById("azTeamCommsModal");
    if (teamModal) teamModal.classList.remove("is-open");
    const waModal = document.getElementById("azWhatsappGroupModal");
    if (waModal) waModal.style.display = "none";
    if (typeof window._azRenderAllTeamColorSwatches === "function") window._azRenderAllTeamColorSwatches();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.syncSubroomWidgets === "function") window.AzTeamPanel.syncSubroomWidgets();
    renderOnlineMembersList();
    if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
    syncSinglePttMode();
    closeDock();
    finalizeSessionQuantitativeReport({ roomCode: oldRoom, saveHistory: true, showModal: true });
    showToast("Desconectado da sala. Relatorio quantitativo salvo.");
  });

  // ==================== RASTREIO QUANTITATIVO DE DESLOCAMENTO NA SESSAO ====================
  const SHIFT_HISTORY_KEY = "az_shift_reports_history_v1";
  const shiftStats = {
    startedAt: Date.now(),
    distanceKm: 0,
    lastLat: null,
    lastLng: null,
    lastTs: 0,
    pointsCount: 0,
    qths: []
  };

  function captureCurrentQthSnapshot() {
    try {
      const stEl = document.getElementById("azHudStreetLine") || document.getElementById("statusBarQthText");
      const txt = String(stEl && stEl.textContent || "").trim();
      if (txt && txt !== "--" && !/localizando|aguardando/i.test(txt)) {
        if (shiftStats.qths[shiftStats.qths.length - 1] !== txt && !shiftStats.qths.includes(txt)) {
          shiftStats.qths.push(txt);
          if (shiftStats.qths.length > 60) shiftStats.qths.shift();
        }
      }
    } catch (_) {}
  }

  function trackShiftGpsFix(lat, lng, speedKmh, accuracy) {
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const acc = typeof accuracy === "number" ? accuracy : 20;
    if (acc > 90) return;
    if (!shiftStats.startedAt) shiftStats.startedAt = Date.now();
    shiftStats.pointsCount++;
    if (shiftStats.lastLat !== null && shiftStats.lastLng !== null) {
      const distM = calcDistAndBearing(shiftStats.lastLat, shiftStats.lastLng, lat, lng).dist;
      const dtSec = Math.max(1, (Date.now() - shiftStats.lastTs) / 1000);
      const instKmh = (distM / dtSec) * 3.6;
      if (distM >= 8 && distM <= 2500 && instKmh <= 220) {
        shiftStats.distanceKm += distM / 1000;
        shiftStats.lastLat = lat;
        shiftStats.lastLng = lng;
        shiftStats.lastTs = Date.now();
      }
    } else {
      shiftStats.lastLat = lat;
      shiftStats.lastLng = lng;
      shiftStats.lastTs = Date.now();
    }
    captureCurrentQthSnapshot();
  }

  function getShiftHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(SHIFT_HISTORY_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function formatShiftDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const remS = s % 60;
    if (h > 0) return h + "h " + m + "min";
    if (m > 0) return m + "min " + remS + "s";
    return remS + "s";
  }

  function finalizeSessionQuantitativeReport(opts) {
    const o = opts || {};
    captureCurrentQthSnapshot();
    const endedAt = Date.now();
    const startedAt = Number(o.startedAt || tac.roomJoinedAt || shiftStats.startedAt || endedAt);
    const durationSec = Math.max(1, Math.round((endedAt - startedAt) / 1000));
    const durationHours = durationSec / 3600;
    const totalKm = Number((typeof o.distanceKm === "number" ? o.distanceKm : shiftStats.distanceKm).toFixed(2));
    const avgSpeedKmh = durationHours > 0 ? Number((totalKm / durationHours).toFixed(1)) : 0;
    const report = {
      id: "shift_" + endedAt,
      roomCode: String(o.roomCode || tac.roomCode || "TURNO_LOCAL"),
      startedAt: startedAt,
      endedAt: endedAt,
      durationSec: durationSec,
      durationText: formatShiftDuration(durationSec),
      totalKm: totalKm,
      avgSpeedKmh: avgSpeedKmh,
      pointsCount: shiftStats.pointsCount,
      pinsCount: Array.isArray(tac.pins) ? tac.pins.length : 0,
      qthCount: shiftStats.qths.length,
      qthsVisited: shiftStats.qths.slice()
    };

    if (o.saveHistory !== false) {
      try {
        const hist = getShiftHistory();
        hist.unshift(report);
        if (hist.length > 30) hist.length = 30;
        localStorage.setItem(SHIFT_HISTORY_KEY, JSON.stringify(hist));
      } catch (_) {}
      try {
        if (window.AzIdb && typeof window.AzIdb.put === "function") {
          window.AzIdb.put("sim_logs", { id: report.id, kind: "shift_report", data: report }).catch(function () {});
        }
      } catch (_) {}
    }

    if (o.showModal !== false && typeof document !== "undefined") {
      const dlg = document.getElementById("azShiftReportModal");
      const grid = document.getElementById("azShiftReportMetricsGrid");
      const qBox = document.getElementById("azShiftReportQthsBox");
      const copyBtn = document.getElementById("azShiftReportCopyBtn");
      if (dlg && grid && qBox) {
        grid.innerHTML =
          `<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:8px;"><div style="font-size:9px;color:#9CA3AF;">DISTANCIA TOTAL</div><strong style="font-size:15px;color:#C5A869;">${report.totalKm.toFixed(2)} km</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:9px;color:#9CA3AF;">DURACAO DO TURNO</div><strong style="font-size:15px;color:#FFFFFF;">${report.durationText}</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:9px;color:#9CA3AF;">VELOCIDADE MEDIA</div><strong style="font-size:15px;color:#4ADE80;">${report.avgSpeedKmh.toFixed(1)} km/h</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:9px;color:#9CA3AF;">QTHs / PONTOS</div><strong style="font-size:15px;color:#FFFFFF;">${report.qthCount} QTHs • ${report.pointsCount} pts</strong></div>`;
        qBox.innerHTML = `<div style="font-weight:900;color:#C5A869;margin-bottom:4px;">QTHs REGISTRADOS (${report.qthCount})</div>` +
          (report.qthsVisited.length ? report.qthsVisited.map(function (q, idx) {
            return `<div>${idx + 1}. ${escapeHtmlTac(q)}</div>`;
          }).join("") : `<div>Nenhum logradouro diferente registrado durante este turno.</div>`);
        if (copyBtn && !copyBtn._azBound) {
          copyBtn._azBound = true;
          copyBtn.addEventListener("click", function () {
            const latest = getShiftHistory()[0] || report;
            const summary = `RELATORIO TURNO AZIMUTE (${latest.roomCode})\nDistancia: ${latest.totalKm} km | Duracao: ${latest.durationText} | Vel. Media: ${latest.avgSpeedKmh} km/h\nQTHs (${latest.qthCount}): ${latest.qthsVisited.join(" -> ") || "--"}`;
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(summary).catch(function () {});
            showToast("Relatorio do turno copiado.");
          });
        }
        try {
          if (typeof dlg.showModal === "function" && !dlg.open) dlg.showModal();
          else dlg.setAttribute("open", "open");
        } catch (_) { dlg.setAttribute("open", "open"); }
      }
    }

    if (o.resetAfter !== false) {
      shiftStats.startedAt = Date.now();
      shiftStats.distanceKm = 0;
      shiftStats.lastLat = null;
      shiftStats.lastLng = null;
      shiftStats.pointsCount = 0;
      shiftStats.qths = [];
    }
    return report;
  }

  function leaveRoomNow(silent) {
    if (tac.isRecordingPtt) stopSelectedPtt();
    closeAllRtcPeers();
    if (!silent && tac.roomCode) broadcastPacket({ kind: "leave" });
    if (tac.ws) { try { tac.ws._manualClose = true; tac.ws.close(); } catch (_) {} tac.ws = null; }
    Object.keys(tac.teammates || {}).forEach(function (uid) {
      const mate = tac.teammates[uid];
      if (mate && Array.isArray(mate.markers)) {
        mate.markers.forEach(function (it) { try { it.marker.remove(); } catch (_) {} });
      }
      delete tac.teammates[uid];
    });
    const oldRoom = tac.roomCode;
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) setBloodhoundTarget(null);
    tac.roomCode = "";
    tac.roomPassHash = "";
    tac.roomJoined = false;
    tac.roomJoinedAt = 0;
    if (oldRoom) clearRoomMetaEntry(oldRoom);
    try { localStorage.removeItem("az_tac_room"); localStorage.removeItem("az_tac_room_passhash"); } catch (_) {}
    const rmInp = document.getElementById("azRoomCodeInput");
    if (rmInp) rmInp.value = "";
    const stNet = document.getElementById("azLiveNetStatus");
    if (stNet) { stNet.textContent = "DESCONECTADO DA SALA"; stNet.style.color = "#EF4444"; }
    const teamModal = document.getElementById("azTeamCommsModal");
    if (teamModal) teamModal.classList.remove("is-open");
    const waModal = document.getElementById("azWhatsappGroupModal");
    if (waModal) waModal.style.display = "none";
    renderOnlineMembersList();
    if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
    syncSinglePttMode();
    return true;
  }

  // ================= ROLAGEM DISCRETA NA GEOLOCALIZAÇÃO (DESCER / SUBIR) =================
  let azGeoScrolledDown = false;
  function syncGeoScrollUi() {
    const isMap = isMapTabVisible() && !document.body.classList.contains("az-map-expanded");
    const scrolled = isMap && (window.scrollY || window.pageYOffset || 0) > 60;
    azGeoScrolledDown = scrolled;
    document.body.classList.toggle("az-gps-scrolled-down", scrolled);
    const svg = document.getElementById("azMapScrollDownSvg");
    const sBtn = document.getElementById("azMapScrollDownBtn");
    if (svg) {
      svg.innerHTML = scrolled ? '<polyline points="18 15 12 9 6 15"/>' : '<polyline points="6 9 12 15 18 9"/>';
    }
    if (sBtn) {
      sBtn.title = scrolled ? "Voltar ao Mapa" : "Rolar para Tela Bloqueada e painéis abaixo do mapa";
      sBtn.setAttribute("aria-label", sBtn.title);
    }
  }
  window.addEventListener("scroll", syncGeoScrollUi, { passive: true });

  window.toggleAzGeoQuickScroll = function () {
    const icon = document.getElementById("azGeoQuickScrollIcon");
    const lbl = document.getElementById("azGeoQuickScrollLbl");
    const curY = window.scrollY || window.pageYOffset || 0;
    if (curY <= 60) {
      const target = document.getElementById("azOpenLockQthDialogBtn") || document.getElementById("azimuteLiveGpsHud") || document.getElementById("localWeatherSummaryCard");
      const rect = target ? target.getBoundingClientRect() : null;
      const destY = Math.max(240, rect ? Math.round(curY + rect.top - (window.innerHeight * 0.4)) : 320);
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        window.scrollTo({ top: destY, behavior: "smooth" });
      }
      azGeoScrolledDown = true;
      document.body.classList.add("az-gps-scrolled-down");
      setTimeout(function () {
        if (azGeoScrolledDown && isMapTabVisible() && (window.scrollY || window.pageYOffset || 0) < 90) {
          window.scrollTo(0, destY);
        }
        syncGeoScrollUi();
      }, 220);
      if (icon) icon.setAttribute("data-lucide", "chevrons-up");
      if (lbl) lbl.textContent = "Subir";
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
      azGeoScrolledDown = false;
      document.body.classList.remove("az-gps-scrolled-down");
      if (icon) icon.setAttribute("data-lucide", "chevrons-down");
      if (lbl) lbl.textContent = "Descer";
    }
    const svg = document.getElementById("azMapScrollDownSvg");
    if (svg) {
      svg.innerHTML = azGeoScrolledDown ? '<polyline points="18 15 12 9 6 15"/>' : '<polyline points="6 9 12 15 18 9"/>';
    }
    if (typeof lucide !== "undefined") lucide.createIcons();
  };

  function syncExpandMapButtonUi(btn, expanded) {
    if (!btn) return;
    btn.classList.toggle("is-active", expanded);
    btn.setAttribute("aria-pressed", expanded ? "true" : "false");
    btn.title = expanded ? "Recolher Mapa (Mostrar Rodapé)" : "Expandir Mapa (Tela Cheia)";
    btn.innerHTML = expanded
      ? '<svg viewBox="0 0 24 24"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
      : '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  }
  window.azSyncExpandMapButtonUi = syncExpandMapButtonUi;

  onClick("azExpandMapScreenBtn", function () {
    const expanded = document.body.classList.toggle("az-map-expanded");
    document.body.classList.toggle("az-map-fullscreen", expanded || isMapTabVisible());
    syncExpandMapButtonUi(this, expanded);
    if (expanded) {
      document.body.classList.remove("az-gps-scrolled-down");
      if ((window.scrollY || 0) > 0) window.scrollTo(0, 0);
      const geoBody = document.getElementById("azGeoDrawerBody");
      const geoBtn = document.getElementById("azGeoDrawerToggle");
      const geoArr = document.getElementById("azGeoDrawerArrow");
      if (geoBody) geoBody.classList.remove("is-open");
      if (geoBtn) geoBtn.setAttribute("aria-expanded", "false");
      if (geoArr) geoArr.textContent = "ABRIR +";
    }
    const topShell = document.getElementById("azTopHudShell");
    const topSlot = document.getElementById("azTopHudSlot");
    if (topShell) {
      if (expanded) {
        if (topShell.parentElement !== document.body) document.body.appendChild(topShell);
      } else if (topSlot && topShell.parentElement !== topSlot) {
        topSlot.appendChild(topShell);
      }
    }
    updateHud();
    if (typeof window.azSyncExpandedViewportVars === "function") window.azSyncExpandedViewportVars();
    const doResize = function () {
      if (typeof window.azSyncExpandedViewportVars === "function") window.azSyncExpandedViewportVars();
      if (window.azGeoMap && typeof window.azGeoMap.resize === "function") window.azGeoMap.resize();
      renderEdgeIndicators();
    };
    setTimeout(doResize, 60);
    setTimeout(doResize, 260);
  });



  // ==================== CONTROLES WASP INTEGRADO (BLOCO 5) ====================
  onClick("azWaspToggleArmBtn", function () {
    const arm = tac.toolMode !== "wasp_pick";
    disarmAllTacticalTools(arm ? "wasp_tool" : null);
    if (arm) {
      (tac.floorplans || []).forEach(function (fp) { fp.locked = true; });
      tac.editingFloorplanId = null;
      const fpBar = document.getElementById("azPlantaAdjustBar");
      if (fpBar) fpBar.classList.remove("is-open");
      renderFloorplansOnMaps(true, true);
    }
    tac.toolMode = arm ? "wasp_pick" : null;
    refreshLeftControls();
    showToast(arm ? "Modo WASP ativo: toque nos cômodos para marcar." : "Marcação WASP pausada (toque nos marcadores para avançar status).");
  });

  onClick("azWaspClearAllBtn", function () {
    if (!Array.isArray(tac.waspItems) || tac.waspItems.length === 0) return;
    const snap = serializeWaspItems();
    tac.waspItems.forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
    tac.waspItems = [];
    saveWaspsToStorage();
    pushUndoAction({ type: "del_wasps", wasps: snap });
    if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: [] });
    refreshLeftControls();
    showToast("Marcadores WASP limpos (use DESFAZER para recuperar).");
  });

  onClick("azCloseWaspDetailBtn", function () {
    const m = document.getElementById("azWaspDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingWaspId = null;
  });

  onClick("azSaveWaspDetailBtn", function () {
    const w = (tac.waspItems || []).find(function (x) { return x.id === tac.editingWaspId; });
    if (!w) return;
    const prevSnap = {
      id: w.id, code: w.code, lat: w.lat, lng: w.lng, state: w.state,
      note: w.note || "", qra: w.qra || "", updatedAtStr: w.updatedAtStr || "",
      floorplanId: w.floorplanId || ""
    };
    const newCode = (document.getElementById("azWaspCodeInput")?.value || "").trim().toUpperCase() || w.code;
    const newNote = (document.getElementById("azWaspNoteInput")?.value || "").trim();
    const pickedSt = document.getElementById("azWaspStateGrid")?.getAttribute("data-selected-state") || w.state;
    const stampQra = tac.myQra || "OP";
    const stampHr = formatWaspStampNow();
    const nextObj = {
      id: w.id,
      code: newCode,
      lat: w.lat,
      lng: w.lng,
      state: pickedSt,
      note: newNote,
      qra: stampQra,
      updatedAtStr: stampHr,
      floorplanId: w.floorplanId || ""
    };
    upsertWaspMarker(nextObj, false);
    pushUndoAction({ type: "wasp_edit", waspId: w.id, prev: prevSnap, next: cloneTacData(nextObj) });
    refreshLeftControls();
    const m = document.getElementById("azWaspDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingWaspId = null;
    const stObj = WASP_STATES.find(function (s) { return s.id === pickedSt; }) || WASP_STATES[0];
    showToast(`${newCode}: ${stObj.label}`);
  });

  onClick("azDeleteWaspPointBtn", function () {
    const id = tac.editingWaspId;
    if (!id) return;
    const snap = removeWaspMarkerById(id, false);
    if (snap) pushUndoAction({ type: "del_wasps", wasps: [snap] });
    refreshLeftControls();
    const m = document.getElementById("azWaspDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingWaspId = null;
    showToast("Ponto WASP removido (use DESFAZER para recuperar).");
  });




  async function togglePilotOverlayHud() {
    const nat = window.AzNexos && window.AzNexos.native;
    if (!nat || typeof nat.startPilotOverlay !== "function") return;
    if (nat.isPilotOverlayActive && nat.isPilotOverlayActive()) {
      await nat.stopPilotOverlay();
      showToast("HUD Overlay sobre Pilot 2 encerrado.");
      return;
    }
    const res = await nat.startPilotOverlay();
    if (!res || !res.ok) {
      showToast((res && res.error) || "Não foi possível abrir o HUD Overlay.", 3600, true);
      return;
    }
    if (res.native) {
      showToast("HUD Overlay ATIVO sobre outros apps (Sala " + res.roomCode + " • Modo Eco GPU).");
    } else {
      showToast("Overlay sobre outros apps é exclusivo do APK Android. Modo Eco GPU ativado.");
    }
  }
  window.azTogglePilotOverlayHud = togglePilotOverlayHud;

  /* =====================================================================
     REPUBLICAÇÃO NO RESUME + K9 COMPARTILHADO (MQTT) + ALFINETE REAGRUPAR
     ===================================================================== */
  function vibrateAlertNative(pattern) {
    vibratePattern(pattern);
    try {
      const cap = window.Capacitor;
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plug && typeof plug.vibrateAlert === "function") {
        Promise.resolve(plug.vibrateAlert({ pattern: Array.isArray(pattern) ? pattern : [pattern] })).catch(function () {});
      }
    } catch (_) {}
  }

  // Forca GPS imediato + republica posicao (e reconecta MQTT se o socket caiu com a tela bloqueada)
  function republishMyPositionNow(reason) {
    try {
      if (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.requestImmediateFix === "function") {
        window.AzRuntime.gps.requestImmediateFix();
      }
    } catch (_) {}
    if (!tac.roomCode) return false;
    const wsReady = Boolean(tac.ws && tac.ws.readyState === 1);
    if (!wsReady && typeof connectLiveRoom === "function") {
      try { connectLiveRoom(); } catch (_) {}
    }
    if (!tac.myPos) return false;
    const mRef = typeof window.azRefreshMovementReferenceUi === "function"
      ? window.azRefreshMovementReferenceUi()
      : (window.azLatestMovementRef || null);
    const st = tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus();
    const ok = broadcastPacket(buildMyPosTelemetryPacket(tac.myPos.lat, tac.myPos.lng, st, mRef));
    if (tac.reagrupar && tac.reagrupar.active) reagruparOnResume();
    if (typeof pontoFuturoOnResume === "function") pontoFuturoOnResume();
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length) publishK9Share(true);
    return ok;
  }

  /* ---------- K9 compartilhado ---------- */
  tac.sharedK9 = tac.sharedK9 || {};
  let _k9PubAt = 0, _k9PubSig = "", _k9PubTimer = null, _k9WasEmpty = true, _k9SharedMarkers = [];

  function decimateCoords(coords, maxPts) {
    if (!Array.isArray(coords) || coords.length <= maxPts) {
      return (coords || []).map(function (c) { return [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]; });
    }
    const out = [];
    const step = (coords.length - 1) / (maxPts - 1);
    for (let i = 0; i < maxPts; i++) {
      const c = coords[Math.round(i * step)];
      out.push([Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]);
    }
    return out;
  }

  function publishK9Share(force) {
    if (!tac.roomCode) return;
    const list = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
    if (!list.length && _k9WasEmpty && !force) return;
    const now = Date.now();
    const targets = list.map(function (t) {
      const useGround = !tac.k9VectorMode && Array.isArray(t._groundCoords) && t._groundCoords.length >= 2 && !t._groundFallback;
      return {
        id: String(t.id || ""),
        type: t.type || "point",
        label: String(t.label || "ALVO K9").slice(0, 40),
        lat: Math.round(t.lat * 1e6) / 1e6,
        lng: Math.round(t.lng * 1e6) / 1e6,
        ground: useGround,
        distM: Number.isFinite(t._groundDistM) ? Math.round(t._groundDistM) : null,
        coords: useGround ? decimateCoords(t._groundCoords, 70) : null
      };
    });
    const o = tac.myPos ? [Math.round(tac.myPos.lng * 1e6) / 1e6, Math.round(tac.myPos.lat * 1e6) / 1e6] : null;
    const sig = JSON.stringify(targets.map(function (t) { return [t.id, t.lat, t.lng, t.coords ? t.coords.length : 0, t.distM]; })) + (o ? o.map(function (v) { return v.toFixed(4); }).join() : "");
    if (!force && sig === _k9PubSig && now - _k9PubAt < 20000) return;
    if (!force && now - _k9PubAt < 3000) {
      clearTimeout(_k9PubTimer);
      _k9PubTimer = setTimeout(function () { publishK9Share(false); }, 3200 - (now - _k9PubAt));
      return;
    }
    _k9PubAt = now;
    _k9PubSig = sig;
    _k9WasEmpty = list.length === 0;
    broadcastPacket({
      kind: "k9_sync", colorId: tac.myColorId, creatorColor: (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869", creatorName: (typeof getMyCallsign === "function" ? getMyCallsign() : (tac.myName || "OPERADOR")),
      origin: o,
      mode: tac.k9VectorMode ? "vetor" : "terrestre",
      targets: targets
    });
  }

  function clearSharedK9Markers() {
    _k9SharedMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _k9SharedMarkers = [];
  }

  function renderSharedK9() { const _sharedColFallback = "#C5A869";
    const feats = [];
    clearSharedK9Markers();
    let firstSharedPill = null;
    Object.keys(tac.sharedK9).forEach(function (uid) {
      const s = tac.sharedK9[uid];
      if (!s || !Array.isArray(s.targets)) return;
      const col = s.creatorColor || getColorHex(s.colorId) || _sharedColFallback;
      s.targets.forEach(function (t) {
        if (!firstSharedPill) {
          firstSharedPill = { creatorName: s.creatorName || s.qra || "EQUIPE", targetName: t.label || "ALVO", distText: t.distM ? formatDistance(t.distM) : "--", col: col };
        }
        const line = (Array.isArray(t.coords) && t.coords.length >= 2)
          ? t.coords
          : (s.origin ? [s.origin, [t.lng, t.lat]] : null);
        if (line) feats.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: { color: col, ground: Boolean(t.ground) } });
        tac.maps.forEach(function (m) {
          try {
            const el = document.createElement("div");
            el.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
            el.innerHTML = '<div style="width:22px;height:22px;border-radius:50%;border:2.5px solid ' + col + ';background:rgba(13,13,13,0.85);box-shadow:0 0 0 3px rgba(13,13,13,0.85);display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;border-radius:50%;background:' + col + ';"></div></div>' +
              '<div style="margin-top:2px;padding:1px 5px;border-radius:5px;background:rgba(13,13,13,0.88);color:' + col + ';font:900 9px system-ui;white-space:nowrap;">K9 ' + escapeHtmlTac(s.creatorName || s.qra || "") + " \u2192 " + escapeHtmlTac(t.label || "") + (t.distM ? " \u2022 " + formatDistance(t.distM) : "") + "</div>";
            _k9SharedMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "top" }).setLngLat([t.lng, t.lat]).addTo(m));
          } catch (_) {}
        });
      });
    });
    if ((!Array.isArray(tac.bloodhoundList) || tac.bloodhoundList.length === 0) && typeof renderK9DiscreetPill === "function") {
      if (firstSharedPill) renderK9DiscreetPill(firstSharedPill.creatorName, firstSharedPill.targetName, firstSharedPill.distText, firstSharedPill.col, false);
      else renderK9DiscreetPill(null);
    }
    const gj = { type: "FeatureCollection", features: feats };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-k9-shared")) m.getSource("az-tac-k9-shared").setData(gj);
        else {
          m.addSource("az-tac-k9-shared", { type: "geojson", data: gj });
          m.addLayer({ id: "az-tac-k9-shared-halo", type: "line", source: "az-tac-k9-shared", paint: { "line-color": "#0D0D0D", "line-width": 6.5, "line-opacity": 0.85 }, layout: { "line-cap": "round", "line-join": "round" } });
          m.addLayer({ id: "az-tac-k9-shared-line", type: "line", source: "az-tac-k9-shared", paint: { "line-color": ["coalesce", ["get", "color"], "#F97316"], "line-width": 3.6, "line-dasharray": [2, 1.4] }, layout: { "line-cap": "round", "line-join": "round" } });
        }
      } catch (_) { scheduleStyleRehydrate(m); }
    });
  }

  function handleK9Sync(pkt) {
    if (!pkt || !pkt.uid || pkt.uid === tac.myId) return;
    const targets = Array.isArray(pkt.targets) ? pkt.targets.filter(function (t) {
      return t && Number.isFinite(t.lat) && Number.isFinite(t.lng);
    }) : [];
    if (!targets.length) delete tac.sharedK9[pkt.uid];
    else {
      const mate = tac.teammates[pkt.uid];
      tac.sharedK9[pkt.uid] = {
        qra: pkt.creatorName || pkt.qra || (mate && mate.qra) || "OPERADOR",
        creatorName: pkt.creatorName || pkt.qra || (mate && mate.qra) || "OPERADOR",
        creatorColor: pkt.creatorColor || getColorHex(pkt.colorId || (mate && mate.colorId)) || "#C5A869",
        colorId: pkt.colorId || (mate && mate.colorId) || "dourado",
        origin: Array.isArray(pkt.origin) && pkt.origin.length === 2 ? pkt.origin : null,
        targets: targets,
        ts: Date.now()
      };
      if (!tac._sharedK9Announced) tac._sharedK9Announced = {};
      if (!tac._sharedK9Announced[pkt.uid]) {
        tac._sharedK9Announced[pkt.uid] = true;
        showToast("K9 de " + (pkt.qra || "OPERADOR") + " compartilhado no mapa.", 2600);
      }
    }
    if (!targets.length && tac._sharedK9Announced) delete tac._sharedK9Announced[pkt.uid];
    renderSharedK9();
  }

  setInterval(function () {
    const now = Date.now();
    let changed = false;
    Object.keys(tac.sharedK9).forEach(function (uid) {
      if (now - (tac.sharedK9[uid].ts || 0) > 75000) { delete tac.sharedK9[uid]; changed = true; }
    });
    if (changed) renderSharedK9();
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length && tac.roomCode) publishK9Share(false);
  }, 15000);

  /* ---------- Alfinete REAGRUPAR (onda 1 km + vibracao 30 s) ---------- */
  const REAGRUPAR_RADIUS_M = 800;
if (!document.getElementById('azReagruparSpinStyle') && document.head) { document.head.insertAdjacentHTML('beforeend', '<style id="azReagruparSpinStyle">@keyframes azReagruparSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}</style>'); }

function renderK9DiscreetPill(creatorName, targetName, distText, colorHex, canStop) {
  let pill = document.getElementById("azK9DiscreetPill");
  if (!creatorName && !targetName) {
    if (pill) pill.remove();
    return;
  }
  const col = colorHex || "#C5A869";
  if (!pill) {
    pill = document.createElement("div");
    pill.id = "azK9DiscreetPill";
    pill.style.cssText = "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:9600;background:#0D0D0D;border:1px solid " + col + ";border-radius:999px;padding:6px 12px;display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;color:#F3F4F6;box-shadow:0 4px 14px rgba(0,0,0,0.65);max-width:92vw;white-space:nowrap;";
    document.body.appendChild(pill);
  } else {
    pill.style.borderColor = col;
  }
  const stopBtn = canStop
    ? '<button type="button" id="azK9PillStopBtn" style="background:' + col + ';color:#0D0D0D;border:none;border-radius:999px;padding:3px 9px;font-size:10px;font-weight:800;cursor:pointer;">Encerrar</button>'
    : '';
  pill.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:' + col + ';display:inline-block;"></span>' +
    '<span>K9 &bull; ' + String(creatorName || "EQUIPE").replace(/</g, "&lt;") + ' &rarr; ' + String(targetName || "ALVO").replace(/</g, "&lt;") + ' &bull; ' + String(distText || "--") + '</span>' +
    stopBtn;
  const btn = document.getElementById("azK9PillStopBtn");
  if (btn) {
    btn.onclick = function () {
      if (typeof clearAllK9Targets === "function") {
        clearAllK9Targets();
      } else {
        if (Array.isArray(tac.k9Targets)) tac.k9Targets.length = 0;
        if (Array.isArray(tac.bloodhoundTargets)) tac.bloodhoundTargets.length = 0;
        if (typeof publishK9Share === "function") publishK9Share();
        if (typeof updateBloodhoundVector === "function") updateBloodhoundVector(); if (typeof checkReagruparProximity === "function") checkReagruparProximity();
      }
      renderK9DiscreetPill(null);
    };
  }
}

function checkReagruparProximity() {
  const r = tac.reagrupar;
  if (!r || !r.active || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
  const now = Date.now();
  const createdMs = r.ts || r.createdAt || 0;
  if (createdMs && (now - createdMs) < 4000) return;
  const myId = typeof getMyId === "function" ? getMyId() : (tac.myId || "");
  const ownerId = r.ownerUid || r.ownerId || "";
  let gathered = false;
  if (tac.myPos && Number.isFinite(tac.myPos.lat) && Number.isFinite(tac.myPos.lng)) {
    const isCreator = ownerId && myId && ownerId === myId;
    if (!isCreator) {
      const d = calcDistAndBearing(r.lat, r.lng, tac.myPos.lat, tac.myPos.lng);
      if (d && Number.isFinite(d.dist) && d.dist < 2) gathered = true;
    }
  }
  if (!gathered && tac.teammates && typeof tac.teammates === "object") {
    const peers = Object.values(tac.teammates);
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const pId = p.uid || p.id || "";
      if (ownerId && pId === ownerId) continue;
      const d = calcDistAndBearing(r.lat, r.lng, p.lat, p.lng);
      if (d && Number.isFinite(d.dist) && d.dist < 2) {
        gathered = true;
        break;
      }
    }
  }
  if (gathered) {
    if (typeof cancelReagrupar === "function") cancelReagrupar(true);
    if (typeof showToast === "function") showToast("Reagrupar conclu\u00EDdo", 2800);
  }
}
  const REAGRUPAR_VIBRATE_MS = 30000;
  const REAGRUPAR_TTL_MS = 45 * 60 * 1000;
  const REAGRUPAR_PATTERN = [500, 200, 500, 200, 800];
  tac.reagrupar = tac.reagrupar || null;
  let _reagWaveTimer = null, _reagVibTimer = null, _reagRepubTimer = null, _reagMarkers = [];

  function stopReagruparVibration() {
    if (_reagVibTimer) { clearInterval(_reagVibTimer); _reagVibTimer = null; }
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (_) {}
  }

  function clearReagruparVisuals() {
    if (_reagWaveTimer) { clearInterval(_reagWaveTimer); _reagWaveTimer = null; }
    _reagMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _reagMarkers = [];
    const empty = { type: "FeatureCollection", features: [] };
    tac.maps.forEach(function (m) {
      try { if (m.getSource && m.getSource("az-reagrupar-wave")) m.getSource("az-reagrupar-wave").setData(empty); } catch (_) {}
    });
  }

  function buildReagruparWaveData(r, nowMs) {
    const feats = [];
    const period = 3200;
    const rCol = r.colorHex || "#C5A869";
    for (let i = 0; i < 3; i++) {
      const p = (((nowMs % period) / period) + i / 3) % 1;
      const invP = 1 - p;
      const g = buildCircleGeoJson(r.lng, r.lat, Math.max(8, REAGRUPAR_RADIUS_M * invP));
      g.properties = { op: Math.max(0.02, 0.28 * p), lop: Math.max(0.12, 0.9 * p), col: rCol };
      feats.push(g);
    }
    const edge = buildCircleGeoJson(r.lng, r.lat, REAGRUPAR_RADIUS_M);
    edge.properties = { op: 0, lop: 0.95, edge: 1, col: rCol };
    feats.push(edge);
    return { type: "FeatureCollection", features: feats };
  }

  function drawReagruparWaveFrame() {
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    const rCol = r.colorHex || "#C5A869";
    const gj = buildReagruparWaveData(r, Date.now());
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-reagrupar-wave")) {
          m.getSource("az-reagrupar-wave").setData(gj);
          try {
            m.setPaintProperty("az-reagrupar-wave-fill", "fill-color", rCol);
            m.setPaintProperty("az-reagrupar-wave-line", "line-color", rCol);
          } catch (_) {}
        } else {
          m.addSource("az-reagrupar-wave", { type: "geojson", data: gj });
          m.addLayer({ id: "az-reagrupar-wave-fill", type: "fill", source: "az-reagrupar-wave", paint: { "fill-color": rCol, "fill-opacity": ["coalesce", ["get", "op"], 0.09] } });
          m.addLayer({ id: "az-reagrupar-wave-line", type: "line", source: "az-reagrupar-wave", paint: { "line-color": rCol, "line-width": ["case", ["==", ["get", "edge"], 1], 2.4, 1.5], "line-opacity": ["coalesce", ["get", "lop"], 0.55] } });
        }
      } catch (_) { scheduleStyleRehydrate(m); }
    });
  }

  function renderReagruparMarkers() {
    const rCol = (tac.reagrupar && tac.reagrupar.colorHex) ? tac.reagrupar.colorHex : "#C5A869";
    _reagMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _reagMarkers = [];
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    tac.maps.forEach(function (m) {
      try {
        const el = document.createElement("div");
        el.className = "az-reagrupar-pin";
        el.style.cssText = "display:flex;flex-direction:column;align-items:center;cursor:pointer;z-index:22;";
        el.innerHTML =
          '<div style="padding:3px 8px;border-radius:6px;background:#0D0D0D;border:1.5px solid ' + rCol + ';color:' + rCol + ';font:900 10px system-ui,sans-serif;letter-spacing:.5px;box-shadow:0 3px 12px rgba(0,0,0,0.85);white-space:nowrap;">REAGRUPAR \u2022 ' + escapeHtmlTac(r.qra || "EQUIPE") + '</div>' +
          '<div style="width:2px;height:8px;background:' + rCol + ';"></div>' +
          '<svg width="30" height="30" viewBox="0 0 28 28" style="display:block;overflow:visible;">' +
            '<circle cx="14" cy="14" r="12" fill="#0D0D0D" fill-opacity="0.55" stroke="' + rCol + '" stroke-width="1.6" stroke-dasharray="6 4" style="transform-origin:14px 14px;animation:azReagruparSpin 3.2s linear infinite;"/>' +
            '<circle cx="14" cy="14" r="7.5" fill="none" stroke="' + rCol + '" stroke-width="1.5"/>' +
            '<circle cx="14" cy="14" r="3.2" fill="' + rCol + '" stroke="#0D0D0D" stroke-width="1.4"/>' +
          '</svg>';
        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (r.ownerUid === tac.myId) {
            cancelReagrupar(true);
            showToast("REAGRUPAR encerrado.", 2400);
          } else {
            generateRouteToTarget(r.lat, r.lng, "REAGRUPAR");
          }
        });
        _reagMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([r.lng, r.lat]).addTo(m));
      } catch (_) {}
    });
  }

  function startReagruparVibrationIfNeeded() {
    const r = tac.reagrupar;
    stopReagruparVibration();
    if (!r || !r.active || r.ownerUid === tac.myId || r.ackedByMe) return;
    vibrateAlertNative(REAGRUPAR_PATTERN);
    _reagVibTimer = setInterval(function () {
      const cur = tac.reagrupar;
      if (!cur || !cur.active || cur.ackedByMe || Date.now() - cur.ts > REAGRUPAR_TTL_MS) { stopReagruparVibration(); return; }
      vibrateAlertNative(REAGRUPAR_PATTERN);
    }, REAGRUPAR_VIBRATE_MS);
  }

  function applyReagrupar(data, isOwner) {
    const prev = tac.reagrupar;
    const sameId = prev && prev.id === data.id;
    tac.reagrupar = {
      id: data.id, lat: data.lat, lng: data.lng, ts: data.ts || Date.now(),
      ownerUid: data.ownerUid, qra: data.qra || "OPERADOR",
      colorHex: data.colorHex || "#C5A869", active: true,
      ackedByMe: sameId ? Boolean(prev.ackedByMe) : Boolean(isOwner)
    };
    renderReagruparMarkers();
    if (_reagWaveTimer) clearInterval(_reagWaveTimer);
    drawReagruparWaveFrame();
    _reagWaveTimer = setInterval(drawReagruparWaveFrame, 100);
    if (!sameId) {
      if (!isOwner) {
        showToast("REAGRUPAR: " + tac.reagrupar.qra + " — gere a rota até o ponto de reagrupamento.", 7000, true);
        startReagruparVibrationIfNeeded();
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try { navigator.vibrate(REAGRUPAR_PATTERN); } catch (_) {}
        }
        if (window.AzNotificationHub && typeof window.AzNotificationHub.playUrgentAlert === "function") {
          window.AzNotificationHub.playUrgentAlert({
            alertKind: "REAGRUPAR",
            qra: tac.reagrupar.qra,
            text: "REAGRUPAR acionado — gere a rota até o ponto."
          });
        } else if (window.AzNotificationHub && typeof window.AzNotificationHub.playGroupChimeIfHeadphones === "function") {
          window.AzNotificationHub.playGroupChimeIfHeadphones();
        }
      }
    } else if (!isOwner && !tac.reagrupar.ackedByMe && !_reagVibTimer) {
      startReagruparVibrationIfNeeded();
    }
  }

  function launchReagrupar(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { showToast("Sem posição para lançar REAGRUPAR."); return false; }
    const activeCol = (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869";
    const data = {
      id: "reagr_" + tac.myId + "_" + Date.now(),
      lat: lat, lng: lng, ts: Date.now(), ownerUid: tac.myId, qra: tac.myQra || "OPERADOR", colorHex: activeCol
    };
    applyReagrupar(data, true);
    broadcastPacket({ kind: "reagrupar", id: data.id, lat: lat, lng: lng, radiusM: REAGRUPAR_RADIUS_M, active: true, ownerUid: tac.myId, colorHex: activeCol });
    clearInterval(_reagRepubTimer);
    _reagRepubTimer = setInterval(function () {
      const r = tac.reagrupar;
      if (!r || !r.active || r.ownerUid !== tac.myId || Date.now() - r.ts > REAGRUPAR_TTL_MS) { clearInterval(_reagRepubTimer); return; }
      broadcastPacket({ kind: "reagrupar", id: r.id, lat: r.lat, lng: r.lng, radiusM: REAGRUPAR_RADIUS_M, active: true, ownerUid: r.ownerUid, ts: r.ts, colorHex: r.colorHex || activeCol });
    }, 45000);
    showToast("REAGRUPAR lançado — raio 800 m. Equipe notificada.", 4200, true);
    return true;
  }

  function cancelReagrupar(fromLocal) {
    const r = tac.reagrupar;
    stopReagruparVibration();
    clearReagruparVisuals();
    clearInterval(_reagRepubTimer);
    tac.reagrupar = null;
    if (fromLocal && r) broadcastPacket({ kind: "reagrupar_cancel", id: r.id });
  }

  function ackReagrupar(reason) {
    const r = tac.reagrupar;
    if (!r || !r.active || r.ackedByMe) return;
    r.ackedByMe = true;
    stopReagruparVibration();
    broadcastPacket({ kind: "reagrupar_ack", id: r.id, reason: reason || "route" });
    showToast("REAGRUPAR: rota gerada — alerta de vibração encerrado.", 3200);
  }

  function reagruparOnResume() {
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    if (Date.now() - r.ts > REAGRUPAR_TTL_MS) { cancelReagrupar(false); return; }
    renderReagruparMarkers();
    if (!_reagWaveTimer) _reagWaveTimer = setInterval(drawReagruparWaveFrame, 100);
    if (r.ownerUid !== tac.myId && !r.ackedByMe && !_reagVibTimer) startReagruparVibrationIfNeeded();
  }

  function handleReagruparPacket(pkt) {
    if (pkt.kind === "reagrupar" && pkt.active !== false && Number.isFinite(pkt.lat) && Number.isFinite(pkt.lng)) {
      if (Date.now() - (pkt.ts || Date.now()) > REAGRUPAR_TTL_MS) return;
      applyReagrupar({ id: pkt.id, lat: pkt.lat, lng: pkt.lng, ts: pkt.ts, ownerUid: pkt.ownerUid || pkt.uid, qra: pkt.qra, colorHex: pkt.colorHex || (tac.teammates && tac.teammates[pkt.ownerUid || pkt.uid] ? getColorHex(tac.teammates[pkt.ownerUid || pkt.uid].colorId) : "#C5A869") }, false);
    } else if (pkt.kind === "reagrupar_cancel") {
      if (tac.reagrupar && (!pkt.id || tac.reagrupar.id === pkt.id)) {
        cancelReagrupar(false);
        showToast("REAGRUPAR cancelado por " + (pkt.qra || "OPERADOR") + ".", 3200);
      }
    } else if (pkt.kind === "reagrupar_ack") {
      if (tac.reagrupar && tac.reagrupar.ownerUid === tac.myId && tac.reagrupar.id === pkt.id) {
        showToast((pkt.qra || "OPERADOR") + " a caminho do ponto de REAGRUPAR.", 2800);
      }
    }
  }

  window.addEventListener("az:route-generated", function (ev) {
    const r = tac.reagrupar;
    const d = ev && ev.detail;
    if (!r || !r.active || !d || r.ackedByMe) return;
    if (calcDistAndBearing(r.lat, r.lng, d.lat, d.lng).dist <= 30) ackReagrupar("route_generated");
  });

  window.AzTacReagrupar = { launch: launchReagrupar, cancel: function () { cancelReagrupar(true); }, ack: ackReagrupar, state: function () { return tac.reagrupar; } };
  onClick("azPenBarSelectiveEraserBtn", function () {
    const nextEr = !tac.eraserActive;
    if (nextEr) {
      setEraserMode(true);
      showToast("Borracha seletiva ativa • Toque no traco ou marcador para apagar.");
    } else {
      setEraserMode(false);
      setCanetaMode(true);
    }
  });
  if (typeof document !== "undefined") {
    const legacyGroupBtn = document.getElementById("azWhatsappGroupOpenBtn");
    if (legacyGroupBtn && !legacyGroupBtn._azRedeRedirectBound) {
      legacyGroupBtn._azRedeRedirectBound = true;
      legacyGroupBtn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        const legacyModal = document.getElementById("azWhatsappGroupModal");
        if (legacyModal) legacyModal.style.display = "none";
        if (typeof window.showView === "function") window.showView("rede");
      }, true);
    }
  }

  /* ---------- FASE 3: MARCADOR "PONTO FUTURO" (COR DO INTEGRANTE, ROTA AUTO, ETA DINAMICO, STREET VIEW CACHE/VIELA, ENLACE E CONVERGENCIA) ---------- */
  const PONTO_FUTURO_TTL_MS = 2 * 60 * 60 * 1000;
  tac.pontosFuturos = tac.pontosFuturos || {};
  tac.activePontoFuturoUid = tac.activePontoFuturoUid || null;
  let _pfMarkers = [];
  let _pfTickTimer = null;
  let _pfConvergenceKeys = [];

  function sanitizePfKey(uid) {
    return String(uid || "local").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40) || "local";
  }

  function resolveMemberColorHex(uid, explicitHex, colorId) {
    if (typeof explicitHex === "string" && /^#[0-9A-Fa-f]{6}$/.test(explicitHex.trim())) {
      return explicitHex.trim();
    }
    if (uid && uid === tac.myId) {
      return getColorHex(colorId || tac.myColorId) || "#C5A869";
    }
    const mate = (uid && tac.teammates && tac.teammates[uid]) ? tac.teammates[uid] : null;
    if (mate) {
      if (typeof mate.colorHex === "string" && /^#[0-9A-Fa-f]{6}$/.test(mate.colorHex)) return mate.colorHex;
      if (mate.colorId) return getColorHex(mate.colorId) || "#C5A869";
    }
    return getColorHex(colorId) || "#C5A869";
  }

  function getLiveOperatorSnapshot() {
    const snap = (typeof window.azimuteGetLiveMotionSnapshot === "function") ? window.azimuteGetLiveMotionSnapshot() : null;
    const rtFix = (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.getLastFix === "function") ? window.AzRuntime.gps.getLastFix() : null;
    const lat = (snap && Number.isFinite(snap.lat)) ? snap.lat
      : (tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos.lat
      : (rtFix && Number.isFinite(rtFix.lat)) ? rtFix.lat
      : (typeof window.azimuteLastGeoLat === "number" ? window.azimuteLastGeoLat : null);
    const lng = (snap && Number.isFinite(snap.lng)) ? snap.lng
      : (tac.myPos && Number.isFinite(tac.myPos.lng)) ? tac.myPos.lng
      : (rtFix && Number.isFinite(rtFix.lng)) ? rtFix.lng
      : (typeof window.azimuteLastGeoLon === "number" ? window.azimuteLastGeoLon : null);
    const speedMps = (snap && Number.isFinite(snap.speedMps)) ? snap.speedMps
      : (rtFix && Number.isFinite(rtFix.speed) && rtFix.speed >= 0) ? rtFix.speed : 0;
    const travelMode = (snap && snap.travelMode) || (typeof window.azimuteGetTravelMode === "function" ? window.azimuteGetTravelMode() : null);
    return {
      lat: lat,
      lng: lng,
      speedMps: speedMps,
      stalledSinceMs: (snap && snap.stalledSinceMs) ? snap.stalledSinceMs : 0,
      travelMode: (travelMode === "carro" || travelMode === "moto") ? "embarcado" : (travelMode === "pe" ? "pe" : null)
    };
  }

  function resolveOriginForPontoFuturo(pf) {
    const live = getLiveOperatorSnapshot();
    if (!pf || pf.ownerUid === tac.myId) {
      if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
        return { lat: live.lat, lng: live.lng, speedMps: live.speedMps, stalledSinceMs: live.stalledSinceMs, isSelf: true };
      }
    }
    const mate = (pf && pf.ownerUid && tac.teammates) ? tac.teammates[pf.ownerUid] : null;
    if (mate && Number.isFinite(mate.lat) && Number.isFinite(mate.lng)) {
      const mateSpd = Number.isFinite(Number(mate.speedMps)) ? Number(mate.speedMps)
        : (Number.isFinite(Number(mate.speedKmh)) ? Number(mate.speedKmh) / 3.6 : 0);
      return { lat: mate.lat, lng: mate.lng, speedMps: mateSpd, stalledSinceMs: 0, isSelf: false };
    }
    if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
      return { lat: live.lat, lng: live.lng, speedMps: live.speedMps, stalledSinceMs: live.stalledSinceMs, isSelf: true };
    }
    return null;
  }

  function getPontoFuturoLinkState(pf) {
    const netOffline = isLocalNetworkOffline();
    const wsUp = !netOffline && Boolean(tac.ws && tac.ws.readyState === 1);
    const bcUp = Boolean(tac.bc);
    const hasMeshCodec = Boolean(window.AzMeshCodec);
    const radioBridge = window.AzRadioConverter || window.AzRadioBridge || null;
    const radioActive = Boolean(
      (pf && pf.viaMesh) ||
      (radioBridge && (radioBridge.isActive || radioBridge.connected || (typeof radioBridge.getState === "function" && radioBridge.getState() && radioBridge.getState().active))) ||
      (hasMeshCodec && (window.AzMeshCodec.active || window.AzMeshCodec.rxCount > 0 || window.AzMeshCodec.txCount > 0))
    );
    const mate = (pf && pf.ownerUid && pf.ownerUid !== tac.myId && tac.teammates) ? tac.teammates[pf.ownerUid] : null;
    const mateFailed = Boolean(mate && (mate.enlaceFailed || mate.offline));

    const lteLabel = wsUp ? "4G ATIVO" : (!netOffline && tac.roomCode ? "4G RECONECTANDO" : (bcUp ? "REDE LOCAL" : "4G OFFLINE"));
    const lteColor = wsUp ? "#4ADE80" : (!netOffline && (tac.roomCode || bcUp) ? "#C5A869" : "#EF4444");
    const radioLabel = (pf && pf.viaMesh)
      ? "RADIO AFSK RX (TTL=2)"
      : (radioActive ? "RADIO AFSK K1 ATIVO" : (hasMeshCodec ? "RADIO AFSK PRONTO" : "RADIO EM ESPERA"));
    const radioColor = (radioActive || (pf && pf.viaMesh)) ? "#4ADE80" : (hasMeshCodec ? "#C5A869" : "#9CA3AF");
    const summary = mateFailed
      ? "INTEGRANTE SEM RESPOSTA 60S"
      : (wsUp && hasMeshCodec ? "HIBRIDO 4G + AFSK PRONTO" : (wsUp ? "ENLACE 4G ESTAVEL" : (hasMeshCodec ? "MODO OFF-GRID AFSK" : "MODO LOCAL")));

    return {
      wsUp: wsUp,
      radioReady: hasMeshCodec || radioActive,
      lteLabel: lteLabel,
      lteColor: lteColor,
      radioLabel: radioLabel,
      radioColor: radioColor,
      mateFailed: mateFailed,
      summary: summary
    };
  }

  function dispatchPontoFuturoRadioMesh(pf, actionKind) {
    try {
      const codec = window.AzMeshCodec;
      if (!codec) return false;
      const frame = {
        type: "PONTO_FUTURO",
        kind: actionKind || "PONTO_FUTURO",
        uid: pf.ownerUid || tac.myId,
        qra: pf.qra || tac.myQra || "OP",
        lat: pf.lat,
        lng: pf.lng,
        colorId: pf.colorId || tac.myColorId || "ouro",
        converge: actionKind === "ponto_futuro_convergir",
        ttl: 2,
        ts: pf.ts || Date.now()
      };
      if (typeof codec.transmitPontoFuturo === "function") { codec.transmitPontoFuturo(frame); return true; }
      if (typeof codec.sendPacket === "function") { codec.sendPacket(frame); return true; }
      if (typeof codec.transmitPacket === "function") { codec.transmitPacket(frame); return true; }
      if (typeof codec.encodeFrame === "function" && typeof codec.emitAudioBurst === "function") {
        const pcm = codec.encodeFrame(frame);
        if (pcm) { codec.emitAudioBurst(pcm); return true; }
      }
    } catch (_) {}
    return false;
  }

  function computeMetricsForPf(pf) {
    const orig = resolveOriginForPontoFuturo(pf);
    const directDistM = orig ? calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).dist : (Number(pf.routeDistanceM) || 0);
    const bearingDeg = orig ? Math.round(calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).bearing) : 0;
    const distM = (Number.isFinite(pf.routeDistanceM) && pf.routeDistanceM > 0 && orig && pf._lastRouteOrig
      && calcDistAndBearing(orig.lat, orig.lng, pf._lastRouteOrig.lat, pf._lastRouteOrig.lng).dist < 40)
      ? Math.max(directDistM, pf.routeDistanceM)
      : Math.round(directDistM);
    const spdMps = orig ? orig.speedMps : 0;
    const stalledSinceMs = orig ? orig.stalledSinceMs : 0;
    if (window.AzDeslocamento && typeof window.AzDeslocamento.computePontoFuturoMetrics === "function") {
      const m = window.AzDeslocamento.computePontoFuturoMetrics({
        distanceM: distM,
        gpsSpeedMps: spdMps,
        mode: pf.mode || "pe",
        stalledSinceMs: stalledSinceMs,
        nowMs: Date.now()
      });
      m.bearingDeg = bearingDeg;
      return m;
    }
    const stdMps = (pf.mode === "embarcado") ? 11.11 : 1.39;
    const eff = spdMps >= 0.42 ? spdMps : stdMps;
    const etaSec = distM <= 5 ? 0 : Math.max(1, Math.round(distM / eff));
    const etaMin = Math.max(1, Math.round(etaSec / 60));
    return {
      distanceM: Math.round(distM),
      bearingDeg: bearingDeg,
      mode: pf.mode || "pe",
      realSpeedMps: spdMps,
      realSpeedKmh: Math.round(spdMps * 36) / 10,
      hasMovingSpeed: spdMps >= 0.42,
      etaDynamicSec: etaSec,
      etaDynamicLabel: distM <= 5 ? "NO DESTINO" : (etaMin + " min"),
      etaFootLabel: Math.max(1, Math.round(distM / 1.39 / 60)) + " min",
      etaVehicleLabel: Math.max(1, Math.round(distM / 11.11 / 60)) + " min",
      stopAlert: false,
      stalledSec: 0,
      paceComparisonText: "Ritmo padrao calculado"
    };
  }

  async function traceAndRenderPontoFuturoRoute(pf, forceRetrace) {
    if (!pf || !pf.active) return;
    const orig = resolveOriginForPontoFuturo(pf);
    const sKey = sanitizePfKey(pf.ownerUid);
    if (!orig) {
      renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, [], pf.colorHex, true);
      return;
    }
    if (!forceRetrace && Array.isArray(pf.routeCoords) && pf.routeCoords.length >= 2 && pf._lastRouteOrig) {
      const moved = calcDistAndBearing(orig.lat, orig.lng, pf._lastRouteOrig.lat, pf._lastRouteOrig.lng).dist;
      if (moved < 25 && pf._lastRouteMode === pf.mode) {
        renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
        return;
      }
    }
    pf._lastRouteOrig = { lat: orig.lat, lng: orig.lng };
    pf._lastRouteMode = pf.mode;
    if (window.AzDeslocamento && typeof window.AzDeslocamento.tracePontoFuturoRoute === "function") {
      try {
        const rt = await window.AzDeslocamento.tracePontoFuturoRoute(orig.lat, orig.lng, pf.lat, pf.lng, pf.mode);
        if (rt && rt.ok && Array.isArray(rt.coordsLngLat) && rt.coordsLngLat.length >= 2) {
          pf.routeCoords = rt.coordsLngLat;
          pf.routeDistanceM = rt.distanceM;
          pf.routeSource = rt.source || "osrm";
          renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
          if (tac.activePontoFuturoUid === pf.ownerUid) refreshPontoFuturoCardMetrics();
          renderPontoFuturoMarkers();
          return;
        }
      } catch (_) {}
    }
    pf.routeCoords = [[orig.lng, orig.lat], [pf.lng, pf.lat]];
    pf.routeDistanceM = Math.round(calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).dist);
    pf.routeSource = "direta";
    renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
  }
  function clearConvergenceLines() {
    _pfConvergenceKeys.forEach(function (k) {
      renderLineOnMaps("az-pf-conv-" + k, "az-pf-conv-ln-" + k, [], "#C5A869", true);
    });
    _pfConvergenceKeys = [];
  }

  async function drawTeamConvergenceCorridors(pf) {
    if (!pf || !pf.active) return 0;
    clearConvergenceLines();
    const participants = [];
    const live = getLiveOperatorSnapshot();
    if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
      participants.push({
        uid: tac.myId,
        qra: tac.myQra || "EU",
        lat: live.lat,
        lng: live.lng,
        colorHex: resolveMemberColorHex(tac.myId, null, tac.myColorId)
      });
    }
    if (tac.teammates && typeof tac.teammates === "object") {
      Object.keys(tac.teammates).forEach(function (uid) {
        const m = tac.teammates[uid];
        if (!m || uid === tac.myId || !Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;
        participants.push({
          uid: uid,
          qra: m.qra || "INTEGRANTE",
          lat: m.lat,
          lng: m.lng,
          colorHex: resolveMemberColorHex(uid, m.colorHex, m.colorId)
        });
      });
    }
    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      const cKey = sanitizePfKey(p.uid);
      _pfConvergenceKeys.push(cKey);
      let coords = [[p.lng, p.lat], [pf.lng, pf.lat]];
      if (window.AzDeslocamento && typeof window.AzDeslocamento.tracePontoFuturoRoute === "function") {
        try {
          const rt = await window.AzDeslocamento.tracePontoFuturoRoute(p.lat, p.lng, pf.lat, pf.lng, pf.mode || "pe");
          if (rt && rt.ok && Array.isArray(rt.coordsLngLat) && rt.coordsLngLat.length >= 2) coords = rt.coordsLngLat;
        } catch (_) {}
      }
      renderLineOnMaps("az-pf-conv-" + cKey, "az-pf-conv-ln-" + cKey, coords, p.colorHex, true, "CONV " + p.qra, null, 2.8);
    }
    return participants.length;
  }

  function renderPontoFuturoMarkers() {
    _pfMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _pfMarkers = [];
    const entries = Object.values(tac.pontosFuturos || {}).filter(function (p) {
      return p && p.active && Number.isFinite(p.lat) && Number.isFinite(p.lng) && (Date.now() - (p.ts || 0) <= PONTO_FUTURO_TTL_MS);
    });
    if (!entries.length || !window.maplibregl) return;
    tac.maps.forEach(function (m) {
      entries.forEach(function (pf) {
        try {
          const col = pf.colorHex || "#C5A869";
          const met = computeMetricsForPf(pf);
          const distTxt = formatDistance(met.distanceM);
          const el = document.createElement("div");
          el.className = "az-ponto-futuro-pin";
          el.setAttribute("data-pf-uid", pf.ownerUid || "");
          el.style.cssText = "display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;";
          el.innerHTML =
            '<div style="display:flex;align-items:center;gap:5px;padding:3px 8px;border-radius:6px;background:#0D0D0D;border:1.8px solid ' + col + ';color:#F5F5F5;font:800 10px system-ui,sans-serif;letter-spacing:.5px;box-shadow:0 3px 12px rgba(0,0,0,0.75);">' +
              '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" style="flex-shrink:0;"><polygon points="8,1 15,8 8,15 1,8" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.3"/><circle cx="8" cy="8" r="2" fill="#0D0D0D"/></svg>' +
              '<span style="color:' + col + ';">DESTINO</span>' +
              '<span style="color:#C5A869;font-family:monospace;font-size:9.5px;">' + escapeHtmlTac(distTxt) + ' • ' + escapeHtmlTac(met.etaDynamicLabel) + '</span>' +
            '</div>' +
            '<div style="width:2.5px;height:12px;background:' + col + ';box-shadow:0 0 4px #0D0D0D;"></div>' +
            '<svg width="16" height="16" viewBox="0 0 16 16" style="margin-top:-2px;"><polygon points="8,1 15,8 8,15 1,8" fill="' + col + '" stroke="#0D0D0D" stroke-width="2"/></svg>' +
            '<div style="margin-top:1px;padding:1px 5px;border-radius:4px;background:rgba(13,13,13,0.88);border:1px solid #262626;font:800 9px system-ui,sans-serif;color:' + col + ';letter-spacing:.4px;">' +
              escapeHtmlTac(pf.qra || "INTEGRANTE") +
            '</div>';
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            openPontoFuturoCard(pf.ownerUid);
          });
          _pfMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pf.lng, pf.lat]).addTo(m));
        } catch (_) {}
      });
    });
  }

  function ensurePontoFuturoCardDom() {
    if (typeof document === "undefined") return null;
    let card = document.getElementById("azPontoFuturoCard");
    if (card) return card;
    card = document.createElement("aside");
    card.id = "azPontoFuturoCard";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Cartao Destino");
    card.style.cssText = [
      "position:fixed",
      "right:12px",
      "bottom:calc(78px + env(safe-area-inset-bottom, 0px))",
      "width:min(356px, calc(100vw - 24px))",
      "max-height:calc(100vh - 120px)",
      "overflow-y:auto",
      "z-index:99980",
      "background:#0D0D0D",
      "border:1.5px solid #C5A869",
      "border-radius:12px",
      "padding:11px 12px",
      "color:#F5F5F5",
      "font-family:system-ui,-apple-system,sans-serif",
      "box-shadow:0 12px 34px rgba(0,0,0,0.82)",
      "display:none"
    ].join(";");
    document.body.appendChild(card);
    return card;
  }

  function closePontoFuturoCard() {
    tac.activePontoFuturoUid = null;
    if (typeof document !== "undefined") {
      const card = document.getElementById("azPontoFuturoCard");
      if (card) card.style.display = "none";
    }
  }

  async function loadStreetViewIntoCard(pf, bearingDeg) {
    if (typeof document === "undefined" || !pf) return;
    const imgEl = document.getElementById("azPfStreetViewImg");
    const badgeEl = document.getElementById("azPfStreetViewBadge");
    const roadEl = document.getElementById("azPfStreetViewRoad");
    if (!imgEl) return;

    const roadCtx = (typeof window.azimuteInspectSectorRoadContext === "function")
      ? window.azimuteInspectSectorRoadContext(pf.lat, pf.lng)
      : { roadName: "", isAlley: false };
    pf.roadName = roadCtx.roadName || pf.roadName || "";
    pf.isAlley = Boolean(roadCtx.isAlley);

    if (window.AzDeslocamento && typeof window.AzDeslocamento.resolveStreetViewPreview === "function") {
      const sv = await window.AzDeslocamento.resolveStreetViewPreview(pf.lat, pf.lng, {
        roadName: pf.roadName,
        isAlley: pf.isAlley,
        bearingDeg: bearingDeg || 0,
        colorHex: pf.colorHex
      });
      if (tac.activePontoFuturoUid !== pf.ownerUid) return;
      if (sv && sv.imageUrl) {
        imgEl.onerror = function () {
          if (window.AzDeslocamento && typeof window.AzDeslocamento.buildSectorSchematicSvgDataUrl === "function") {
            imgEl.onerror = null;
            imgEl.src = window.AzDeslocamento.buildSectorSchematicSvgDataUrl(pf.lat, pf.lng, {
              isAlley: true,
              roadName: pf.roadName || "Fallback Viela / Cache Local",
              bearingDeg: bearingDeg || 0,
              colorHex: pf.colorHex
            });
            if (badgeEl) badgeEl.textContent = "FALLBACK VIELA • ESQUEMA LOCAL";
          }
        };
        imgEl.src = sv.imageUrl;
      }
      if (badgeEl) {
        badgeEl.textContent = sv.label || (sv.isAlleyFallback ? "FALLBACK VIELA" : "STREET VIEW");
        badgeEl.style.borderColor = sv.isAlleyFallback ? "#C5A869" : "#4ADE80";
        badgeEl.style.color = sv.isAlleyFallback ? "#C5A869" : "#4ADE80";
      }
      if (roadEl) {
        roadEl.textContent = (sv.roadName || pf.roadName || (pf.lat.toFixed(5) + ", " + pf.lng.toFixed(5)));
      }
    }
  }

  function refreshPontoFuturoCardMetrics() {
    if (typeof document === "undefined" || !tac.activePontoFuturoUid) return;
    const pf = tac.pontosFuturos && tac.pontosFuturos[tac.activePontoFuturoUid];
    const card = document.getElementById("azPontoFuturoCard");
    if (!pf || !pf.active || !card || card.style.display === "none") return;

    const met = computeMetricsForPf(pf);
    const link = getPontoFuturoLinkState(pf);
    const setTxt = function (id, val) { const el = document.getElementById(id); if (el) el.textContent = val; };

    setTxt("azPfDistVal", formatDistance(met.distanceM) + " • AZ " + String(met.bearingDeg || 0).padStart(3, "0") + "°");
    setTxt("azPfEtaVal", met.etaDynamicLabel);
    setTxt("azPfSpeedCompare", met.paceComparisonText);
    setTxt("azPfStdCompare", "Padrao A pe (5 km/h): " + met.etaFootLabel + "  |  Embarcado (40 km/h): " + met.etaVehicleLabel);
    setTxt("azPfRouteSrc", "ROTA: " + String(pf.routeSource || "AUTO").toUpperCase());

    const stopBanner = document.getElementById("azPfStopAlert");
    if (stopBanner) {
      stopBanner.style.display = met.stopAlert ? "flex" : "none";
      if (met.stopAlert) {
        stopBanner.textContent = "ALERTA DE PARADA: SEM DESLOCAMENTO HA " + met.stalledSec + "S";
      }
    }

    const lteEl = document.getElementById("azPfLink4g");
    if (lteEl) { lteEl.textContent = link.lteLabel; lteEl.style.color = link.lteColor; }
    const radEl = document.getElementById("azPfLinkRadio");
    if (radEl) { radEl.textContent = link.radioLabel; radEl.style.color = link.radioColor; }
    const sumEl = document.getElementById("azPfLinkSummary");
    if (sumEl) { sumEl.textContent = link.summary; sumEl.style.color = link.mateFailed ? "#EF4444" : "#C5A869"; }
  }
  function openPontoFuturoCard(ownerUid) {
    const pf = tac.pontosFuturos && tac.pontosFuturos[ownerUid];
    if (!pf || !pf.active) return;
    tac.activePontoFuturoUid = ownerUid;
    const card = ensurePontoFuturoCardDom();
    if (!card) return;

    const col = pf.colorHex || "#C5A869";
    const met = computeMetricsForPf(pf);
    const isMine = pf.ownerUid === tac.myId;
    const distLabel = formatDistance(met.distanceM);

    card.style.borderColor = col;
    card.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid #262626;">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
          '<svg width="16" height="16" viewBox="0 0 20 20" style="flex-shrink:0;"><polygon points="10,1 19,10 10,19 1,10" fill="' + col + '" stroke="#C5A869" stroke-width="1.4"/><circle cx="10" cy="10" r="2.6" fill="#0D0D0D"/></svg>' +
          '<div style="min-width:0;">' +
            '<div style="font-size:11.5px;font-weight:900;letter-spacing:.5px;color:' + col + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">DESTINO • ' + escapeHtmlTac(pf.roadName || pf.qra || "MARCADO") + '</div>' +
            '<div style="font-size:10px;font-family:monospace;color:#8E8E93;">Autor: ' + escapeHtmlTac(pf.qra || "Integrante") + ' • ' + escapeHtmlTac(distLabel) + '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" id="azPfCloseBtn" aria-label="Fechar" style="width:26px;height:26px;border-radius:7px;border:1px solid #2A2A2A;background:#161616;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:900;">×</button>' +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;">' +
        '<button type="button" id="azPfMyRouteBtn" style="flex:1;padding:8px 10px;border-radius:8px;border:none;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;">Tra\u00E7ar rota at\u00E9 aqui</button>' +
        (isMine ? '<button type="button" id="azPfRemoveBtn" style="padding:8px 10px;border-radius:8px;border:1px solid #EF4444;background:#161616;color:#EF4444;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Remover</button>' : '') +
      '</div>';

    card.style.display = "block";

    const closeBtn = document.getElementById("azPfCloseBtn");
    if (closeBtn) closeBtn.onclick = closePontoFuturoCard;

    const myRouteBtn = document.getElementById("azPfMyRouteBtn");
    if (myRouteBtn) {
      myRouteBtn.onclick = function () {
        closePontoFuturoCard();
        generateRouteToTarget(pf.lat, pf.lng, pf.roadName || ("DESTINO • " + (pf.qra || "EQUIPE")));
      };
    }

    const remBtn = document.getElementById("azPfRemoveBtn");
    if (remBtn) {
      remBtn.onclick = function () { cancelPontoFuturo(pf.ownerUid, true); };
    }
  }
  function ensurePontoFuturoTickLoop() {
    if (_pfTickTimer) return;
    _pfTickTimer = setInterval(function () {
      const list = Object.values(tac.pontosFuturos || {});
      const anyActive = list.some(function (p) { return p && p.active; });
      if (!anyActive) {
        clearInterval(_pfTickTimer);
        _pfTickTimer = null;
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      refreshPontoFuturoCardMetrics();
      renderPontoFuturoMarkers();
    }, 2500);
    if (_pfTickTimer && typeof _pfTickTimer.unref === "function") _pfTickTimer.unref();
  }

  function applyPontoFuturo(data, isLocalLaunch) {
    if (!data || !Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return null;
    const ownerUid = data.ownerUid || tac.myId;
    const prev = tac.pontosFuturos[ownerUid];
    const live = getLiveOperatorSnapshot();
    const defaultMode = data.mode || live.travelMode || (live.speedMps >= 3.2 ? "embarcado" : "pe");
    const colorHex = resolveMemberColorHex(ownerUid, data.colorHex, data.colorId);

    const pf = {
      id: data.id || ("pf_" + ownerUid + "_" + Date.now()),
      ownerUid: ownerUid,
      safeKey: sanitizePfKey(ownerUid),
      qra: data.qra || (ownerUid === tac.myId ? (tac.myQra || "EU") : "INTEGRANTE"),
      lat: Number(data.lat),
      lng: Number(data.lng),
      colorId: data.colorId || (ownerUid === tac.myId ? tac.myColorId : null) || "ouro",
      colorHex: colorHex,
      mode: (defaultMode === "carro" || defaultMode === "embarcado") ? "embarcado" : "pe",
      viaMesh: Boolean(data.viaMesh),
      ts: data.ts || Date.now(),
      active: true,
      routeCoords: (prev && prev.id === data.id && prev.routeCoords) ? prev.routeCoords : [],
      routeDistanceM: (prev && prev.id === data.id && prev.routeDistanceM) ? prev.routeDistanceM : 0,
      routeSource: (prev && prev.id === data.id && prev.routeSource) ? prev.routeSource : "calculando"
    };

    tac.pontosFuturos[ownerUid] = pf;
    renderPontoFuturoMarkers();
    traceAndRenderPontoFuturoRoute(pf, true);
    ensurePontoFuturoTickLoop();

    if (isLocalLaunch || data.openCard) {
      openPontoFuturoCard(ownerUid);
    } else if (tac.activePontoFuturoUid === ownerUid) {
      openPontoFuturoCard(ownerUid);
    }
    return pf;
  }

  function launchPontoFuturo(lat, lng, opts) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      showToast("Coordenada indisponivel para marcar Ponto Futuro.");
      return null;
    }
    const o = (opts && typeof opts === "object") ? opts : {};
    const pf = applyPontoFuturo({
      id: "pf_" + tac.myId + "_" + Date.now(),
      ownerUid: tac.myId,
      qra: tac.myQra || "EU",
      lat: lat,
      lng: lng,
      colorId: tac.myColorId,
      colorHex: getColorHex(tac.myColorId),
      mode: o.mode || null,
      ts: Date.now()
    }, o.openCard !== false);

    if (pf) {
      broadcastPacket({
        kind: "ponto_futuro",
        id: pf.id,
        ownerUid: pf.ownerUid,
        qra: pf.qra,
        lat: pf.lat,
        lng: pf.lng,
        colorId: pf.colorId,
        colorHex: pf.colorHex,
        mode: pf.mode,
        active: true,
        urgentQueue: true,
        ts: pf.ts
      });
      dispatchPontoFuturoRadioMesh(pf, "PONTO_FUTURO");
      showToast("Destino compartilhado com a sala.", 2600);
    }
    return pf;
  }

  function cancelPontoFuturo(ownerUid, broadcastCancel) {
    const uid = ownerUid || tac.myId;
    const pf = tac.pontosFuturos && tac.pontosFuturos[uid];
    const sKey = sanitizePfKey(uid);
    renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, [], "#C5A869", true);
    clearConvergenceLines();
    if (pf) {
      pf.active = false;
      delete tac.pontosFuturos[uid];
    }
    if (tac.activePontoFuturoUid === uid) closePontoFuturoCard();
    renderPontoFuturoMarkers();
    if (broadcastCancel && pf) {
      broadcastPacket({ kind: "ponto_futuro_cancel", id: pf.id, ownerUid: uid });
    }
  }

  async function triggerPontoFuturoConvergence(ownerUid) {
    const uid = ownerUid || tac.activePontoFuturoUid || tac.myId;
    const pf = tac.pontosFuturos && tac.pontosFuturos[uid];
    if (!pf || !pf.active) return false;

    const totalCorridors = await drawTeamConvergenceCorridors(pf);
    const pktSent = broadcastPacket({
      kind: "ponto_futuro_convergir",
      id: pf.id,
      ownerUid: pf.ownerUid,
      qra: pf.qra,
      lat: pf.lat,
      lng: pf.lng,
      colorId: pf.colorId,
      colorHex: pf.colorHex,
      mode: pf.mode,
      urgentQueue: true,
      ts: Date.now()
    });
    const meshSent = dispatchPontoFuturoRadioMesh(pf, "ponto_futuro_convergir");
    generateRouteToTarget(pf.lat, pf.lng, "CONVERGENCIA • " + (pf.qra || "PONTO FUTURO"));
    const chanNote = (pktSent && meshSent) ? "4G + Radio AFSK" : (pktSent ? "4G" : (meshSent ? "Radio AFSK" : "mapa local"));
    showToast("Convergencia acionada (" + totalCorridors + " vetor(es) • " + chanNote + ").", 3800);
    return true;
  }

  function handlePontoFuturoPacket(pkt) {
    if (!pkt || typeof pkt !== "object") return;
    const ownerUid = pkt.ownerUid || pkt.uid;
    if (!ownerUid) return;
    if (pkt.kind === "ponto_futuro_cancel") {
      cancelPontoFuturo(ownerUid, false);
      showToast("Destino removido por " + (pkt.qra || "integrante") + ".", 2400);
      return;
    }
    if (!Number.isFinite(Number(pkt.lat)) || !Number.isFinite(Number(pkt.lng))) return;
    if (Date.now() - (pkt.ts || Date.now()) > PONTO_FUTURO_TTL_MS) return;

    const pf = applyPontoFuturo({
      id: pkt.id,
      ownerUid: ownerUid,
      qra: pkt.qra,
      lat: Number(pkt.lat),
      lng: Number(pkt.lng),
      colorId: pkt.colorId,
      colorHex: pkt.colorHex,
      mode: pkt.mode,
      viaMesh: Boolean(pkt.viaMesh),
      ts: pkt.ts || Date.now(),
      openCard: false
    }, false);

    if (pkt.kind === "ponto_futuro_convergir" && pf && ownerUid !== tac.myId) {
      drawTeamConvergenceCorridors(pf);
      showToast("CONVERGENCIA SOLICITADA POR " + (pf.qra || "EQUIPE") + " — selecione o modo para iniciar rota.", 5200, true);
      if (window.AzNotificationHub && typeof window.AzNotificationHub.playGroupChimeIfHeadphones === "function") {
        window.AzNotificationHub.playGroupChimeIfHeadphones();
      }
      generateRouteToTarget(pf.lat, pf.lng, "CONVERGENCIA • " + (pf.qra || "EQUIPE"));
    } else if (pf && ownerUid !== tac.myId) {
      showToast("Destino recebido de " + (pf.qra || "integrante") + ".", 2600);
    }
  }

  function pontoFuturoOnResume() {
    Object.keys(tac.pontosFuturos || {}).forEach(function (uid) {
      const pf = tac.pontosFuturos[uid];
      if (!pf || !pf.active || Date.now() - (pf.ts || 0) > PONTO_FUTURO_TTL_MS) {
        cancelPontoFuturo(uid, false);
      } else {
        traceAndRenderPontoFuturoRoute(pf, false);
      }
    });
    renderPontoFuturoMarkers();
    refreshPontoFuturoCardMetrics();
  }

  window.addEventListener("az:gps-motion-tick", function () {
    const activeList = Object.values(tac.pontosFuturos || {}).filter(function (p) { return p && p.active; });
    if (!activeList.length) return;
    const myPf = tac.pontosFuturos[tac.myId];
    if (myPf && myPf.active) traceAndRenderPontoFuturoRoute(myPf, false);
    refreshPontoFuturoCardMetrics();
  });

  window.addEventListener("az:map-style-load", function () {
    setTimeout(function () {
      Object.values(tac.pontosFuturos || {}).forEach(function (pf) {
        if (pf && pf.active) traceAndRenderPontoFuturoRoute(pf, false);
      });
      renderPontoFuturoMarkers();
    }, 120);
  });

  function ingestMeshPontoFuturoFrame(frame) {
    if (!frame || typeof frame !== "object") return;
    const fType = String(frame.type || frame.kind || "").toUpperCase();
    if (fType !== "PONTO_FUTURO" && fType !== "PONTO_FUTURO_CONVERGIR") return;
    handlePontoFuturoPacket({
      kind: (frame.converge || fType === "PONTO_FUTURO_CONVERGIR") ? "ponto_futuro_convergir" : "ponto_futuro",
      id: frame.id || ("pf_mesh_" + (frame.uid || "rx") + "_" + (frame.seq || Date.now())),
      ownerUid: frame.uid || frame.ownerUid || "mesh_peer",
      qra: frame.qra || "RADIO",
      lat: Number(frame.lat),
      lng: Number(frame.lng),
      colorId: frame.colorId,
      viaMesh: true,
      ts: frame.ts || Date.now()
    });
  }

  window.addEventListener("az:mesh-packet", function (ev) {
    if (ev && ev.detail) ingestMeshPontoFuturoFrame(ev.detail);
  });
  if (window.AzRuntime && window.AzRuntime.events && typeof window.AzRuntime.events.on === "function") {
    window.AzRuntime.events.on("mesh:packet", ingestMeshPontoFuturoFrame);
  }
  if (window.AzMeshCodec && typeof window.AzMeshCodec.onFrame === "function") {
    try { window.AzMeshCodec.onFrame(ingestMeshPontoFuturoFrame); } catch (_) {}
  }

  window.AzTacPontoFuturo = {
    launch: launchPontoFuturo,
    cancel: function (uid) { cancelPontoFuturo(uid || tac.myId, true); },
    openCard: openPontoFuturoCard,
    closeCard: closePontoFuturoCard,
    converge: triggerPontoFuturoConvergence,
    handlePacket: handlePontoFuturoPacket,
    getLinkState: getPontoFuturoLinkState,
    computeMetrics: computeMetricsForPf,
    state: function () { return tac.pontosFuturos; }
  };

  window.azimuteRepublishNow = republishMyPositionNow;
  window.addEventListener("az:app-resume", function (ev) { republishMyPositionNow((ev && ev.detail && ev.detail.reason) || "resume"); });

  // Heartbeat em segundo plano (Web/PWA): no Android nativo o AzimuteBgMqttService assume a transmissao unica
  const _bgPosHeartbeatTimer = setInterval(function () {
    const isNativeCap = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    if (!isNativeCap && document.hidden && tac.roomCode && tac.myPos) republishMyPositionNow("bg_heartbeat");
  }, 30000);
  if (_bgPosHeartbeatTimer && typeof _bgPosHeartbeatTimer.unref === "function") _bgPosHeartbeatTimer.unref();

  window.AzTac = Object.assign(window.AzTac || {}, {
    _hooks: {
      closeDock: closeDock,
      renderFreehandStrokes: renderFreehandStrokes,
      setCanetaMode: setCanetaMode,
      renderFloorplansListModal: renderFloorplansListModal,
      renderFloorplansOnMaps: renderFloorplansOnMaps,
      syncFloorplanAdjustBar: syncFloorplanAdjustBar,
      updateFloorplanSourceFast: updateFloorplanSourceFast,
      syncHamburgerAndDockToolsUi: syncHamburgerAndDockToolsUi,
      hexToRgb: hexToRgb,
      disarmAllTacticalTools: disarmAllTacticalTools
    },
    tac: tac,
    onClick: onClick,
    showToast: showToast,
    getColorHex: getColorHex,
    getActiveMap: getActiveMap,
    broadcastPacket: broadcastPacket,
    broadcastPacketAsync: broadcastPacketAsync,
    onIncomingPacket: onIncomingPacket,
    formatMateProximity: formatMateProximity,
    formatElapsedDurationPt: formatElapsedDurationPt,
    isLocalNetworkOffline: isLocalNetworkOffline,
    getSignalVisuals: getSignalVisuals,
    triggerAutoEnlaceCheckForMate: triggerAutoEnlaceCheckForMate,
    runAutoStaticEnlaceSweep: runAutoStaticEnlaceSweep,
    renderOnlineMembersList: renderOnlineMembersList,
    renderMateInspectorContent: renderMateInspectorContent,
    upsertTacticalPin: upsertTacticalPin,
    deletePinById: deletePinById,
    openPinDetailCard: openPinDetailCard,
    openPinEditorModal: openPinEditorModal,
    buildPinCircleIconHtml: buildPinCircleIconHtml,
    resolveSmartDisplayColor: resolveSmartDisplayColor,
    renderBreadcrumbRoute: renderBreadcrumbRoute,
    updateHud: updateHud,
    syncSinglePttMode: syncSinglePttMode,
    renderMateOnMap: renderMateOnMap,
    handleIncomingPacket: handleIncomingPacket,
    calcDistAndBearing: calcDistAndBearing,
    renderEdgeIndicators: renderEdgeIndicators,
    SVG_ICONS: SVG_ICONS,
    playTone: playTone,
    unlockAudioOutput: unlockAudioOutput,
    startSelectedPtt: startSelectedPtt,
    stopSelectedPtt: stopSelectedPtt,
    isMapTabVisible: isMapTabVisible,
    cloneTacData: cloneTacData,
    pushUndoAction: pushUndoAction,
    refreshLeftControls: refreshLeftControls,
    renderTerrainTracesOnMaps: renderTerrainTracesOnMaps,
    calcTraceDistanceMeters: calcTraceDistanceMeters,
    TERRAIN_TRACE_META: TERRAIN_TRACE_META,
    connectLiveRoom: connectLiveRoom,
    verifyAndJoinRoom: verifyAndJoinRoom,
    leaveRoom: leaveRoomNow,
    applyCrewRole: applyCrewRole,
    normalizeOperatorShape: normalizeOperatorShape,
    resolveShapeForFunctionRole: resolveShapeForFunctionRole,
    buildOperatorShapeSvg: buildOperatorShapeSvg,
    getShiftStats: function () { return Object.assign({}, shiftStats, { qths: shiftStats.qths.slice() }); },
    getShiftHistory: getShiftHistory,
    finalizeSessionQuantitativeReport: finalizeSessionQuantitativeReport,
    decodeMqttIncomingFrames: decodeMqttIncomingFrames,
    computeRoomPassHashSync: computeRoomPassHashSync,
    clearRoomMetaEntry: clearRoomMetaEntry,
    readRoomMetaRegistry: readRoomMetaRegistry,
    formatDistance: formatDistance,
    getEffectiveMyStatus: getEffectiveMyStatus,
    getRoomOnlineCount: getRoomOnlineCount,
    isLocalOnlineInRoom: isLocalOnlineInRoom,
    monitorGps: monitorGps,
    openMateInspector: openMateInspector,
    openPinnedComposerModal: openPinnedComposerModal,
    generateRouteToTarget: generateRouteToTarget,
    launchPontoFuturo: launchPontoFuturo,
    triggerPontoFuturoConvergence: triggerPontoFuturoConvergence,
    removeGhostForUid: removeGhostForUid,
    runEnlaceTest: runEnlaceTest,
    savePinsToStorage: savePinsToStorage,
    scanAndCaptureExistingMaps: scanAndCaptureExistingMaps,
    syncAllMapsToolLocks: syncAllMapsToolLocks,
    syncPenDockUi: syncPenDockUi,
    finishActiveTacticalTool: finishActiveTacticalTool,
    TEAM_PALETTE: TEAM_PALETTE,
    TEAM_SHAPES: TEAM_SHAPES,
    normalizeOperatorShape: normalizeOperatorShape,
    buildOperatorShapeSvg: buildOperatorShapeSvg,
    isIncomingCommsAllowed: isIncomingCommsAllowed,
    toggleBloodhoundForMate: toggleBloodhoundForMate,
    isUidTrackedByBloodhound: isUidTrackedByBloodhound,
    markTacItemDeleted: markTacItemDeleted,
    scheduleRoomPersist: scheduleRoomPersist,
    renderOnlineMembersList: renderOnlineMembersList,
    renderFreehandStrokes: renderFreehandStrokes,
    saveDrawStrokesToStorage: saveDrawStrokesToStorage,
    saveMapTextsToStorage: saveMapTextsToStorage,
    saveFlagsToStorage: saveFlagsToStorage,
    saveTacticalGeomsToStorage: saveTacticalGeomsToStorage,
    renderTacticalGeomsOnMaps: renderTacticalGeomsOnMaps,
    renderFlagsOnMaps: renderFlagsOnMaps,
    renderMapTextsOnMaps: renderMapTextsOnMaps,
    renderCircleOnMaps: renderCircleOnMaps,
    clearCircleFromMaps: clearCircleFromMaps,
    upsertWaspMarker: upsertWaspMarker,
    saveWaspsToStorage: saveWaspsToStorage,
    syncWaspHudBar: syncWaspHudBar,
    serializeWaspItems: serializeWaspItems,
    saveBreadcrumbRouteToStorage: function () { saveLocalTacJson("az_tac_crumbs_v1", tac.breadcrumbs || []); scheduleRoomPersist(); },
    canDrawOnMap: canDrawOnMap,
    applySatelliteLayer: applySatelliteLayer,
    clearBloodhoundMarker: clearBloodhoundMarker,
    openPinEditorModal: openPinEditorModal,
    saveTerrainTracesToStorage: saveTerrainTracesToStorage,
    setBloodhoundTarget: setBloodhoundTarget,
    togglePegadasForUid: togglePegadasForUid,
    clearAllVisiblePegadas: clearAllVisiblePegadas,
    renderPegadasOnMaps: renderPegadasOnMaps,
    toggleSatelliteMode: toggleSatelliteMode,
    getBrokerConfig: getBrokerConfig,
    saveBrokerConfig: saveBrokerConfig,
    isMqttRadioEnabled: isMqttRadioEnabled,
    setMqttRadioEnabled: setMqttRadioEnabled,
    getRoomSecretKey: getRoomSecretKey,
    roomTopicHash: roomTopicHash,
    renderAllTeamColorSwatches: function () { if (typeof window._azRenderAllTeamColorSwatches === 'function') window._azRenderAllTeamColorSwatches(); },
    syncWaGroupHeaderAndMembers: function () { if (typeof window._azSyncWaGroupHeaderAndMembers === 'function') window._azSyncWaGroupHeaderAndMembers(); },
    openTeamCommsModal: function () { if (typeof window._azOpenTeamCommsModal === 'function') window._azOpenTeamCommsModal(); },
    undoLastTacticalAction: undoLastTacticalAction,
    redoLastTacticalAction: redoLastTacticalAction,
    clearActiveBarToolData: function () {
      if (tac.drawActive) {
        if (window.AzTac && typeof window.AzTac.clearFreehandStrokes === "function") window.AzTac.clearFreehandStrokes();
        return;
      }
      if (tac.rulerActive) {
        tac.rulerCoords = [];
        renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", [], "#22C55E", true, null, "ruler");
        refreshLeftControls();
        showToast("Régua limpa.");
        return;
      }
      if (tac.crumbRouteActive) {
        if (Array.isArray(tac.breadcrumbs) && tac.breadcrumbs.length > 0) {
          pushUndoAction({ type: "del_crumbs", crumbs: tac.breadcrumbs.map(function (c, i) { return { idx: i, crumb: cloneTacData(c) }; }) });
          tac.breadcrumbs = [];
          tac.activeCrumbIndex = -1;
          renderBreadcrumbRoute(false);
          showToast("Migalhas limpas (DESFAZER recupera).");
        } else {
          showToast("Nenhuma migalha para limpar.");
        }
        return;
      }
      if (tac.toolMode && tac.toolMode.startsWith("trace_")) {
        const kind = tac.toolMode.slice(6);
        const toDel = (tac.terrainTraces || []).filter(function (t) { return t && (!tac.activeTraceId ? t.kind === kind : t.id === tac.activeTraceId); });
        if (toDel.length > 0) {
          pushUndoAction({ type: "del_traces", traces: cloneTacData(toDel) });
          const ids = new Set(toDel.map(function (t) { markTacItemDeleted(t.id); return t.id; }));
          tac.terrainTraces = (tac.terrainTraces || []).filter(function (t) { return !ids.has(t.id); });
          tac.activeTraceId = null;
          renderTerrainTracesOnMaps(false);
          refreshLeftControls();
          showToast("Traçado limpo (DESFAZER recupera).");
        } else {
          showToast("Nenhum traçado para limpar.");
        }
        return;
      }
      if (tac.toolMode === "circle_pick") {
        clearCircleFromMaps(false);
        showToast("Perímetro removido.");
        return;
      }
      if (tac.toolMode === "flag_pick") {
        if (Array.isArray(tac.flags) && tac.flags.length > 0) {
          pushUndoAction({ type: "del_flags", flags: cloneTacData(tac.flags) });
          tac.flags = [];
          renderFlagsOnMaps(false);
          refreshLeftControls();
          showToast("Bandeiras limpas (DESFAZER recupera).");
        } else {
          showToast("Nenhuma bandeira para limpar.");
        }
        return;
      }
      if (tac.toolMode === "text_pick") {
        if (Array.isArray(tac.mapTexts) && tac.mapTexts.length > 0) {
          pushUndoAction({ type: "del_texts", texts: cloneTacData(tac.mapTexts) });
          tac.mapTexts = [];
          renderMapTextsOnMaps(false);
          refreshLeftControls();
          showToast("Textos limpos (DESFAZER recupera).");
        } else {
          showToast("Nenhum texto para limpar.");
        }
        return;
      }
      if (tac.toolMode === "wasp_pick") {
        if (Array.isArray(tac.waspItems) && tac.waspItems.length > 0) {
          const snap = typeof serializeWaspItems === "function" ? serializeWaspItems() : cloneTacData(tac.waspItems);
          tac.waspItems.forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
          tac.waspItems = [];
          if (typeof saveWaspsToStorage === "function") saveWaspsToStorage();
          if (tac.roomCode) broadcastPacket({ kind: "wasp_sync_all", items: [] });
          pushUndoAction({ type: "del_wasps", wasps: snap });
          refreshLeftControls();
          showToast("Marcações WASP limpas.");
        } else {
          showToast("Nenhum ponto WASP para limpar.");
        }
        return;
      }
      if (window.AzTac && typeof window.AzTac.clearFreehandStrokes === "function") window.AzTac.clearFreehandStrokes();
    },
    clearFreehandStrokes: function () {
      if (Array.isArray(tac.drawStrokes) && tac.drawStrokes.length > 0) {
        const snapshot = tac.drawStrokes.map(function (st, i) { return { idx: i, stroke: cloneTacData(st) }; });
        pushUndoAction({ type: "del_strokes", strokes: snapshot });
        tac.drawStrokes = [];
        renderFreehandStrokes(false);
        showToast("Traços apagados (DESFAZER recupera).");
      } else {
        showToast("Nenhum traço para limpar.");
      }
    },
    startMapOrbitAround: function (lng, lat) {
      if (typeof window._azStartMapOrbitAround === 'function') {
        window._azStartMapOrbitAround(lng, lat);
      } else if (typeof window.azimuteLoadDronesModule === 'function') {
        window.azimuteLoadDronesModule().then(function () {
          if (typeof window._azStartMapOrbitAround === 'function') window._azStartMapOrbitAround(lng, lat);
        });
      }
    },
    openDroneMode: function (uid, coords) {
      if (typeof window._azOpenDroneMode === 'function') {
        window._azOpenDroneMode(uid, coords);
      } else if (typeof window.azimuteLoadDronesModule === 'function') {
        window.azimuteLoadDronesModule().then(function () {
          if (typeof window._azOpenDroneMode === 'function') window._azOpenDroneMode(uid, coords);
        });
      }
    },
    syncStealthUi: function () { if (typeof window._azSyncStealthUi === 'function') window._azSyncStealthUi(); }
  });

  function syncLocalNetworkOfflineState() {
    const st = document.getElementById("azLiveNetStatus");
    if (isLocalNetworkOffline()) {
      if (st) {
        st.textContent = "SEM REDE (MODO AVIÃO / OFFLINE)";
        st.style.color = "#EF4444";
      }
      if (tac.maps && tac.teammates) {
        Object.values(tac.teammates).forEach(function (m) {
          if (m) tac.maps.forEach(function (mp) { renderMateOnMap(m, mp); });
        });
      }
      renderOnlineMembersList();
      renderMateInspectorContent();
      if (typeof syncSinglePttMode === "function") syncSinglePttMode();
    } else if (tac.roomCode) {
      if (!tac.ws || tac.ws.readyState !== 1) connectLiveRoom();
      else setTimeout(runSilentHeartbeatEcho, 250);
    }
  }
  if (window.AzTransport && typeof window.AzTransport.bindResumeLifecycle === "function") {
    window.AzTransport.bindResumeLifecycle({
      debounceMs: 80,
      onHidden: function () {
        tac.maps.forEach(function (m) {
          if (m && typeof m._azResetPointers === "function") m._azResetPointers();
        });
        if (tac.droneRaf) { cancelAnimationFrame(tac.droneRaf); tac.droneRaf = 0; }
        if (tac.reconRaf) { cancelAnimationFrame(tac.reconRaf); tac.reconRaf = 0; }
        if (tac._orbitRaf) { cancelAnimationFrame(tac._orbitRaf); tac._orbitRaf = 0; }
      },
      onOffline: syncLocalNetworkOfflineState,
      onResume: function () {
        if (tac.droneMode && tac.droneFreeFlight && typeof stepDroneFlightLoop === "function") {
          stepDroneFlightLoop();
        }
        if (tac.roomCode && tac.myQra) {
          monitorGps();
        }
        syncLocalNetworkOfflineState();
      }
    });
  }
  setInterval(function () {
    if (document.hidden) return;
    readLocalBattery();
    runAutoStaticEnlaceSweep();
  }, 10000);
  updatePinsCounter();
  setTimeout(updatePinsCounter, 1200);
  setTimeout(updatePinsCounter, 3200);
})();