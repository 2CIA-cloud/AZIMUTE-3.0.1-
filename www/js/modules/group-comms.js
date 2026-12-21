/* AZIMUTE — js/modules/group-comms.js (Grupo, envio de fotos, Nome: no lugar de QRA, conversor de radio e comunicacao) */
        // ================= FECHADOR AUTOMÁTICO DE CAIXAS (ACORDEÃO GLOBAL) =================
        (function initAzimuteGlobalAutoCloseBoxes() {
            function isAutoCloseBoxesEnabled() {
                try {
                    const raw = localStorage.getItem('azimute_ui_settings_v3');
                    if (!raw) return true;
                    const parsed = JSON.parse(raw);
                    return parsed.autoCloseBoxes !== false;
                } catch (e) {
                    return true;
                }
            }

            const ACCORDION_GROUPS = [
                // 1. Aba Ajustes (6 blocos consolidados)
                [
                    { box: 'boxAjustesSec-conta_medica', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('conta_medica', false) },
                    { box: 'boxAjustesSec-nav_emergencia', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('nav_emergencia', false) },
                    { box: 'boxAjustesSec-nexo_voz', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('nexo_voz', false) },
                    { box: 'boxAjustesSec-mapas_offline', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('mapas_offline', false) },
                    { box: 'boxAjustesSec-inicio_exibicao', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('inicio_exibicao', false) },
                    { box: 'boxAjustesSec-sistema_drones', close: () => window.toggleAjustesSectionBox && window.toggleAjustesSectionBox('sistema_drones', false) }
                ],
                // 2. Aba Geolocalização
                [
                    { box: 'localWeatherExpandableBody', close: () => window.toggleGeoWeatherBox && window.toggleGeoWeatherBox(false) },
                    { box: 'localConnectivityExpandableBody', close: () => window.toggleGeoConnectivityBox && window.toggleGeoConnectivityBox(false) },
                    { box: 'digitalCompassExpandableBody', close: () => window.toggleDigitalCompassBox && window.toggleDigitalCompassBox(false) },
                    { box: 'offlineMapsGuideContent', close: () => window.toggleOfflineMapsGuideBox && window.toggleOfflineMapsGuideBox(false) },
                    { box: 'gpsClosestHospitalExpandableBody', close: () => window.toggleGpsClosestHospitalBox && window.toggleGpsClosestHospitalBox(false) }
                ],
                // 3. Aba APH / Saúde
                [
                    { box: 'aphProntuarioBody', close: () => window.toggleAphProntuarioBox && window.toggleAphProntuarioBox(false) },
                    { box: 'aphTacticalAssistBody', close: () => window.toggleAphTacticalAssistBox && window.toggleAphTacticalAssistBox(false) },
                    { box: 'saudeSmartHospitalExpandableBody', close: () => window.toggleSaudeSmartHospitalBox && window.toggleSaudeSmartHospitalBox(false) },
                    { box: 'offlineAphGuideExpandableBody', close: () => window.toggleOfflineAphGuideBox && window.toggleOfflineAphGuideBox(false) },
                    { box: 'aphMarchProtocolExpandableBody', close: () => window.toggleAphMarchProtocolBox && window.toggleAphMarchProtocolBox(false) },
                    { box: 'rcpMetronomeExpandableBody', close: () => window.toggleRcpMetronomeModuleBox && window.toggleRcpMetronomeModuleBox(false) },
                    { box: 'saudeAssistantIaExpandableBody', close: () => window.toggleSaudeAssistantIaBox && window.toggleSaudeAssistantIaBox(false) },
                    { box: 'saudeHospitalNetworkListExpandableBody', close: () => window.toggleSaudeHospitalNetworkListBox && window.toggleSaudeHospitalNetworkListBox(false) }
                ],
                // 4. Aba Drones / RPAS (Simulador penúltima caixa)
                [
                    { box: 'rpasFleetSelectorExpandableBody', close: () => window.toggleRpasFleetSelectorBox && window.toggleRpasFleetSelectorBox(false) },
                    { box: 'rpasFlightParamsExpandableBody', close: () => window.toggleRpasFlightParamsBox && window.toggleRpasFlightParamsBox(false) },
                    { box: 'rpasChecklistExpandableBody', close: () => window.toggleRpasChecklistBox && window.toggleRpasChecklistBox(false) },
                    { box: 'rpasDjiM3eExpandableBody', close: () => window.toggleRpasDjiM3eBox && window.toggleRpasDjiM3eBox(false) },
                    { box: 'rpasSim3dExpandableBody', close: () => window.toggleRpasSim3dBox && window.toggleRpasSim3dBox(false) },
                    { box: 'rpasPilotMaterialsExpandableBody', close: () => window.toggleRpasPilotMaterialsBox && window.toggleRpasPilotMaterialsBox(false) }
                ],
                // 5. Aba Funções / Apoio
                [
                    { box: 'boxAtalhosSafetyBody', close: () => window.toggleAtalhosModuleBox && window.toggleAtalhosModuleBox('safety', false) },
                    { box: 'boxAtalhosAccountBody', close: () => window.toggleAtalhosModuleBox && window.toggleAtalhosModuleBox('account', false) },
                    { box: 'boxApoioCat-abordagem', close: () => window.toggleApoioCategoryBox && window.toggleApoioCategoryBox('abordagem', false) },
                    { box: 'boxApoioCat-registro', close: () => window.toggleApoioCategoryBox && window.toggleApoioCategoryBox('registro', false) },
                    { box: 'boxApoioCat-gestao', close: () => window.toggleApoioCategoryBox && window.toggleApoioCategoryBox('gestao', false) },
                    { box: 'boxApoioCat-viaturas', close: () => window.toggleApoioCategoryBox && window.toggleApoioCategoryBox('viaturas', false) }
                ],
                // 6. Tela Início (Painéis retráteis)
                [
                    { box: 'quickAccessCustomizerPanel', close: () => typeof toggleQuickAccessCustomizer === 'function' && toggleQuickAccessCustomizer(false) },
                    { box: 'homeNearestSupportToolsPanel', close: () => typeof toggleHomeNearestSupportTools === 'function' && toggleHomeNearestSupportTools(false) }
                ],
                // 7. Estádios (Fluxo de Torcedores)
                [
                    { box: 'box-stag-fluxo-mineirao', close: () => window.toggleStadiumCollapsibleBox && window.toggleStadiumCollapsibleBox('fluxo-mineirao', false) },
                    { box: 'box-stag-fluxo-arenamrv', close: () => window.toggleStadiumCollapsibleBox && window.toggleStadiumCollapsibleBox('fluxo-arenamrv', false) },
                    { box: 'box-stag-fluxo-independencia', close: () => window.toggleStadiumCollapsibleBox && window.toggleStadiumCollapsibleBox('fluxo-independencia', false) }
                ]
            ];

            let isClosingOthers = false;
            const prevOpenState = new Map();

            function syncAccordionGroups() {
                if (isClosingOthers) return;
                const enabled = isAutoCloseBoxesEnabled();

                ACCORDION_GROUPS.forEach(group => {
                    let newlyOpenedItem = null;
                    group.forEach(item => {
                        const el = document.getElementById(item.box);
                        if (!el) return;
                        const isOpenNow = !el.classList.contains('hidden');
                        const wasOpen = prevOpenState.get(item.box) || false;
                        if (isOpenNow && !wasOpen) {
                            newlyOpenedItem = item;
                        }
                        prevOpenState.set(item.box, isOpenNow);
                    });

                    if (enabled && newlyOpenedItem) {
                        isClosingOthers = true;
                        try {
                            group.forEach(item => {
                                if (item.box !== newlyOpenedItem.box) {
                                    const el = document.getElementById(item.box);
                                    if (el && !el.classList.contains('hidden')) {
                                        item.close();
                                        prevOpenState.set(item.box, false);
                                    }
                                }
                            });
                        } finally {
                            isClosingOthers = false;
                        }
                    }
                });
            }

            document.addEventListener('DOMContentLoaded', () => {
                syncAccordionGroups();
                const observer = new MutationObserver(() => {
                    syncAccordionGroups();
                });
                observer.observe(document.body, {
                    attributes: true,
                    attributeFilter: ['class'],
                    subtree: true
                });
            });
        })();
        // === MOTOR DE TRADUÇÃO DE GPS PARA QTH (BASE PBH OFFLINE) ===
let BASE_QTH_BH = [];

window.carregarBaseQTH = async function () {
  try {
    const cacheLocal = localStorage.getItem('azimute_base_qth_v1');
    if (cacheLocal) {
      const parsed = JSON.parse(cacheLocal);
      if (Array.isArray(parsed)) BASE_QTH_BH = parsed;
    }
    if (!BASE_QTH_BH.length && window.AzIdb && typeof window.AzIdb.get === 'function') {
      const shard = await window.AzIdb.get('shards', 'rmbh-unidades-v1');
      if (shard && shard.data && Array.isArray(shard.data.units)) {
        BASE_QTH_BH = shard.data.units.filter(u => Number.isFinite(u.lat) && Number.isFinite(u.lon)).map(u => ({
          c: 'MARCO', n: u.nome || u.sigla || 'Unidade', b: u.cidade || u.bairro || '', lat: u.lat, lng: u.lon
        }));
      }
    }
  } catch (err) {
    console.warn('Falha ao carregar base QTH:', err);
  }
};

window.obterQTHProximo = function (lat, lng) {
  if (!BASE_QTH_BH.length) return 'Base QTH carregando...';

  let melhorVia = null;
  let distVia = Infinity;
  let melhorMarco = null;
  let distMarco = Infinity;

  for (let i = 0; i < BASE_QTH_BH.length; i++) {
    const item = BASE_QTH_BH[i];
    const dLat = (item.lat - lat) * 111320;
    const dLng = (item.lng - lng) * 104600;
    const dist = Math.sqrt(dLat * dLat + dLng * dLng);

    if (item.c === 'VIA') {
      if (dist < distVia) {
        distVia = dist;
        melhorVia = item;
      }
    } else {
      if (dist < distMarco) {
        distMarco = dist;
        melhorMarco = item;
      }
    }
  }

  const partes = [];
  if (melhorVia && distVia <= 150) {
    partes.push(`${melhorVia.n} (~${Math.round(distVia)}m)`);
  }
  if (melhorMarco && distMarco <= 250) {
    const detalhe = melhorMarco.b ? ` - ${melhorMarco.b}` : '';
    partes.push(`Ref.: ${melhorMarco.n}${detalhe} (~${Math.round(distMarco)}m)`);
  }

  return partes.length
    ? partes.join(' | ')
    : `Coordenada isolada (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
};

carregarBaseQTH();
        // === BASE DE BATALHÕES E COMPANHIAS (1º, 22º E 34º BPM) ===
let UNIDADES_1RPM = {};

window.carregarUnidades1RPM = async function () {
  try {
    const cache = localStorage.getItem('azimute_unidades_1rpm_v1');
    if (cache) UNIDADES_1RPM = JSON.parse(cache);
    if ((!UNIDADES_1RPM || !Object.keys(UNIDADES_1RPM).length) && typeof fetch === 'function') {
      const resp = await fetch('./data/shards/unidades-rmbh.json');
      if (resp && resp.ok) {
        const shard = await resp.json();
        const units = shard && Array.isArray(shard.units) ? shard.units : [];
        if (units.length) {
          UNIDADES_1RPM = { rmbh: { unidade: 'RMBH', companhias: units.map(u => ({ cia: u.sigla || u.nome, nome: u.nome, sede: u.endereco || '', bairros: [u.bairro, u.cidade].filter(Boolean), corredores: [], telefones: u.telefone || '' })) } };
        }
      }
    }
  } catch (err) {
    console.warn('Falha ao carregar unidades RMBH:', err);
  }
};

window.buscarUnidadePorBairro = function (termo) {
  if (!termo || !Object.keys(UNIDADES_1RPM).length) return [];
  const norm = (s) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const alvo = norm(termo);
  const resultados = [];

  Object.values(UNIDADES_1RPM).forEach((bpm) => {
    (bpm.companhias || []).forEach((cia) => {
      const matchBairro = (cia.bairros || []).some((b) => norm(b).includes(alvo));
      const matchCorredor = (cia.corredores || []).some((c) => norm(c).includes(alvo));
      if (matchBairro || matchCorredor) {
        resultados.push({
          batalhao: bpm.unidade,
          companhia: cia.cia,
          nomeCia: cia.nome,
          sedeCia: cia.sede,
          telefones: cia.telefones,
          deplan: bpm.delegacias_apoio?.[0] || null
        });
      }
    });
  });

  return resultados;
};

carregarUnidades1RPM();

(function () {
  "use strict";
  const Az = window.AzTac || {};
  const tac = Az.tac;
  const onClick = Az.onClick;
  const showToast = Az.showToast;
  const getColorHex = Az.getColorHex;
  const getActiveMap = Az.getActiveMap;
  const broadcastPacket = Az.broadcastPacket;
  const broadcastPacketAsync = Az.broadcastPacketAsync || (function (pkt) { return Promise.resolve({ ok: Boolean(broadcastPacket && broadcastPacket(pkt)) }); });
  const updateHud = Az.updateHud;
  const syncSinglePttMode = Az.syncSinglePttMode;
  const playTone = Az.playTone;
  const unlockAudioOutput = Az.unlockAudioOutput;
  const _rawStartSelectedPtt = Az.startSelectedPtt;
  const _rawStopSelectedPtt = Az.stopSelectedPtt;
  function notifyPttVoiceGate(active) {
    try {
      if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.setPttVoiceActive === "function") {
        window.AzAudioRouteGuard.setPttVoiceActive(active);
      } else if (window.AzMeshCodec && typeof window.AzMeshCodec.setPttVoiceBusy === "function") {
        window.AzMeshCodec.setPttVoiceBusy(active);
      }
      if (tac && tac.pcmProcessor && tac.pcmProcessor.port && typeof tac.pcmProcessor.port.postMessage === "function") {
        tac.pcmProcessor.port.postMessage({ cmd: "ptt_voice", active: Boolean(active) });
      }
    } catch (_) {}
  }
  function buildLocalMeshPosPayload(evType) {
    const fix = (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.getLastFix === "function")
      ? window.AzRuntime.gps.getLastFix()
      : null;
    const pos = (tac && tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos : fix;
    if (!pos || !Number.isFinite(Number(pos.lat)) || !Number.isFinite(Number(pos.lng))) return null;
    return {
      eventType: evType || "POS",
      senderId: (tac && tac.myId) || "LOCAL",
      qra: (tac && tac.myQra) || "OPR",
      colorId: (tac && tac.myColorId) || "gold",
      lat: Number(pos.lat),
      lng: Number(pos.lng),
      speedKmh: fix && Number.isFinite(fix.speed) ? (fix.speed * 3.6) : 0,
      heading: (typeof window !== "undefined" && typeof window.AzimuteHasCompassFix === "function" && window.AzimuteHasCompassFix() && typeof window.AzimuteGetFinalHeading === "function") ? (((Math.round(Number(window.AzimuteGetFinalHeading())) % 360) + 360) % 360) : (fix && Number.isFinite(fix.heading) ? fix.heading : 0),
      ttl: 2
    };
  }
  function canAllowPttNow() {
    const incursao = Boolean((tac && tac.incursaoAtiva) || (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.isIncursaoMode === "function" && window.AzAudioRouteGuard.isIncursaoMode()));
    if (!incursao) return true;
    const hasHp = Boolean(window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function" && window.AzAudioRouteGuard.hasHeadphones());
    if (!hasHp) {
      if (typeof showToast === "function") showToast("Incursão ativa: PTT cortado sem fone. Confira/ajuste seu volume do HT", 3400, true);
      return false;
    }
    return true;
  }
  function startSelectedPtt() {
    if (!canAllowPttNow()) return;
    notifyPttVoiceGate(true);
    if (typeof _rawStartSelectedPtt === "function") return _rawStartSelectedPtt.apply(this, arguments);
  }
  if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.onChange === "function") {
    window.AzAudioRouteGuard.onChange(function (st) {
      if (tac && tac.incursaoAtiva && (!st || !st.hasHeadphones) && tac.isRecordingPtt) {
        stopSelectedPtt();
        if (typeof showToast === "function") showToast("Fone desconectado em Incursão: PTT cortado. Confira/ajuste seu volume do HT", 3400, true);
      }
    });
  }
  function stopSelectedPtt() {
    let res;
    if (typeof _rawStopSelectedPtt === "function") res = _rawStopSelectedPtt.apply(this, arguments);
    notifyPttVoiceGate(false);
    if (window.AzMeshCodec && typeof window.AzMeshCodec.queuePostPttPositionBurst === "function") {
      const payload = buildLocalMeshPosPayload("POS");
      if (payload) window.AzMeshCodec.queuePostPttPositionBurst(payload);
    }
    return res;
  }
  const isMapTabVisible = Az.isMapTabVisible;
  const cloneTacData = Az.cloneTacData;
  const pushUndoAction = Az.pushUndoAction;
  const refreshLeftControls = Az.refreshLeftControls;
  const renderTerrainTracesOnMaps = Az.renderTerrainTracesOnMaps;
  const calcTraceDistanceMeters = Az.calcTraceDistanceMeters;
  const TERRAIN_TRACE_META = Az.TERRAIN_TRACE_META;
  const calcDistAndBearing = Az.calcDistAndBearing;
  const connectLiveRoom = Az.connectLiveRoom;
  const formatDistance = Az.formatDistance;
  const formatMateProximity = Az.formatMateProximity;
  const getEffectiveMyStatus = Az.getEffectiveMyStatus;
  const getRoomOnlineCount = Az.getRoomOnlineCount;
  const isLocalOnlineInRoom = Az.isLocalOnlineInRoom;
  const monitorGps = Az.monitorGps;
  const openMateInspector = Az.openMateInspector;
  const openPinnedComposerModal = Az.openPinnedComposerModal;
  const removeGhostForUid = Az.removeGhostForUid;
  const runEnlaceTest = Az.runEnlaceTest;
  const savePinsToStorage = Az.savePinsToStorage;
  const scanAndCaptureExistingMaps = Az.scanAndCaptureExistingMaps;
  const syncPenDockUi = Az.syncPenDockUi;
  const TEAM_PALETTE = Az.TEAM_PALETTE;

  // ================= MENU DE GRUPO ESTILO WHATSAPP + NOTIFICACOES + TICKS =================
  const waChatHistory = [];
  const seenMsgIds = new Set();
  const incomingPhotoChunks = Object.create(null);
  const unreadGroupMsgs = [];
  let loadedRoomKey = "";

  const STATUS_RANK = {
    failed: 0,
    sending: 1,
    queued: 2,
    sent: 3,
    delivered: 4,
    read: 5
  };

  function makeMsgId() {
    return String(tac.myId || "op") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function escapeChatHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isWaModalVisible() {
    const modal = document.getElementById("azWhatsappGroupModal");
    return Boolean(modal && (modal.style.display === "flex" || modal.classList.contains("is-open")));
  }

  function renderWaStatusTicksSvg(status) {
    const st = String(status || "sent");
    if (st === "failed") {
      return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#EF4444" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" title="Falha no envio" aria-label="Falha no envio"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    }
    if (st === "sending" || st === "queued") {
      const col = st === "queued" ? "#F59E0B" : "#9E9A8F";
      const ttl = st === "queued" ? "Na fila (aguardando conexao na sala)" : "Enviando...";
      return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" title="${ttl}" aria-label="${ttl}"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`;
    }
    if (st === "sent") {
      return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9E9A8F" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" title="Enviado (1 tick)" aria-label="Enviado"><polyline points="4 13 9 18 20 6"/></svg>';
    }
    const isRead = st === "read";
    const strokeCol = isRead ? "#C5A869" : "#E5E7EB";
    const ttl = isRead ? "Visualizado no grupo (2 ticks)" : "Entregue no aparelho da equipe (2 ticks)";
    return `<svg width="17" height="15" viewBox="0 0 24 24" fill="none" stroke="${strokeCol}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" title="${ttl}" aria-label="${ttl}"><polyline points="2 13 7 18 16 7"/><polyline points="8.5 13 13 18 22 7"/></svg>`;
  }

  function statusLabelShort(status) {
    if (status === "sending") return "Enviando...";
    if (status === "queued") return "Na fila";
    if (status === "failed") return "Falhou";
    if (status === "sent") return "Enviado";
    if (status === "delivered") return "Entregue";
    if (status === "read") return "Lido";
    return "";
  }

  function chatStorageKey(room) {
    const clean = String(room || tac.roomCode || "").trim().toUpperCase();
    return clean ? ("az_wa_chat_hist_v1_" + clean) : "";
  }

  function saveWaHistoryToStorage() {
    const k = chatStorageKey();
    if (!k || typeof localStorage === "undefined") return;
    try {
      const compact = waChatHistory.slice(-50).map(function (m) {
        return {
          msgId: m.msgId,
          uid: m.uid,
          qra: m.qra,
          colorId: m.colorId,
          text: m.text || "",
          dataUrl: (m.dataUrl && m.dataUrl.length <= 45000) ? m.dataUrl : "",
          lat: typeof m.lat === "number" ? m.lat : null,
          lng: typeof m.lng === "number" ? m.lng : null,
          ts: m.ts || Date.now(),
          status: m.status || "sent"
        };
      });
      localStorage.setItem(k, JSON.stringify(compact));
    } catch (_) {
      try {
        const textOnly = waChatHistory.slice(-30).map(function (m) {
          return { msgId: m.msgId, uid: m.uid, qra: m.qra, colorId: m.colorId, text: m.text || (m.dataUrl ? "[Foto]" : ""), ts: m.ts || Date.now(), status: m.status || "sent" };
        });
        localStorage.setItem(k, JSON.stringify(textOnly));
      } catch (_) {}
    }
  }

  function loadWaHistoryForRoom(room) {
    const norm = String(room || tac.roomCode || "").trim().toUpperCase();
    if (!norm || loadedRoomKey === norm) return;
    loadedRoomKey = norm;
    waChatHistory.length = 0;
    seenMsgIds.clear();
    const box = document.getElementById("azWaChatMessages");
    if (box) {
      box.innerHTML = '<div style="text-align:center;font-size:11.5px;color:#D1D5DB;background:#161616;border:1px solid #28271F;padding:8px 12px;border-radius:10px;align-self:center;">Entre na sala com seu Nome e cor exclusiva para trocar mensagens, fotos, coordenadas e audio PTT com a equipe.</div>';
    }
    try {
      const raw = localStorage.getItem(chatStorageKey(norm));
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        arr.forEach(function (it) {
          if (it && (it.text || it.dataUrl)) {
            appendWaChatMessage(it, { skipPersist: true });
          }
        });
      }
    } catch (_) {}
  }

  function openChatPhotoLightbox(dataUrl, caption, senderQra) {
    if (!dataUrl || typeof document === "undefined") return;
    let ov = document.getElementById("azChatPhotoLightbox");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "azChatPhotoLightbox";
      ov.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.94);flex-direction:column;align-items:center;justify-content:center;padding:max(14px,var(--az-safe-top,0px)) max(14px,var(--az-safe-right,0px)) max(14px,var(--az-safe-bottom,0px)) max(14px,var(--az-safe-left,0px));gap:10px;";
      ov.innerHTML =
        '<div style="width:100%;max-width:640px;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#161616;border:1px solid #C5A869;border-radius:10px;padding:8px 12px;">' +
          '<span id="azChatLightboxTitle" style="font-size:11px;font-weight:900;color:#C5A869;font-family:var(--az-font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">FOTO DO GRUPO</span>' +
          '<button type="button" id="azChatLightboxCloseBtn" class="az-atak-tool-btn" style="min-height:40px;padding:0 12px;">FECHAR</button>' +
        '</div>' +
        '<img id="azChatLightboxImg" alt="Foto ampliada" style="max-width:100%;max-height:76dvh;border-radius:10px;border:1.5px solid #C5A869;object-fit:contain;background:#0D0D0D;">' +
        '<div id="azChatLightboxCap" style="max-width:640px;font-size:11.5px;color:#F2F0EA;font-family:var(--az-font-mono);text-align:center;"></div>';
      document.body.appendChild(ov);
      ov.querySelector("#azChatLightboxCloseBtn").addEventListener("click", function () { ov.style.display = "none"; });
      ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.style.display = "none"; });
    }
    const titleEl = ov.querySelector("#azChatLightboxTitle");
    const imgEl = ov.querySelector("#azChatLightboxImg");
    const capEl = ov.querySelector("#azChatLightboxCap");
    if (titleEl) titleEl.textContent = "FOTO • " + String(senderQra || "GRUPO").toUpperCase();
    if (imgEl) imgEl.src = dataUrl;
    if (capEl) capEl.textContent = caption || "";
    ov.style.display = "flex";
  }

  function updateNotificationBadgesUi() {
    const cnt = unreadGroupMsgs.length;
    const labelCnt = cnt > 99 ? "99+" : String(cnt);
    const topBtn = document.getElementById("azTopNotifBtn");
    const topBadge = document.getElementById("azTopNotifBadge");
    if (topBtn) topBtn.classList.toggle("has-unread", cnt > 0);
    if (topBadge) {
      topBadge.textContent = labelCnt;
      topBadge.classList.toggle("hidden", cnt <= 0);
      topBadge.classList.toggle("is-visible", cnt > 0);
    }
    const bnavBadge = document.getElementById("azBnavMapNotifBadge");
    if (bnavBadge) {
      bnavBadge.textContent = labelCnt;
      bnavBadge.classList.toggle("hidden", cnt <= 0);
      bnavBadge.classList.toggle("is-visible", cnt > 0);
    }
    const pill = document.getElementById("azFloatingNotifPill");
    const pillTxt = document.getElementById("azFloatingNotifText");
    if (pill && pillTxt) {
      const showPill = cnt > 0 && !isWaModalVisible();
      pill.classList.toggle("hidden", !showPill);
      pill.classList.toggle("is-visible", showPill);
      if (cnt > 0) {
        const last = unreadGroupMsgs[unreadGroupMsgs.length - 1];
        pillTxt.textContent = cnt === 1
          ? (`${last.qra}: ${(last.text || "Foto").slice(0, 18)}`)
          : (`${cnt} NOVAS MSGS`);
      }
    }
    const topGroupBadge = document.getElementById("azTopGroupBadge");
    if (topGroupBadge) {
      const totalOnline = getRoomOnlineCount();
      if (cnt > 0) {
        topGroupBadge.textContent = (tac.roomCode ? `${tac.roomCode}` : "GRUPO") + ` • ${cnt} NOVA${cnt > 1 ? "S" : ""}`;
      } else {
        topGroupBadge.textContent = tac.roomCode ? `${tac.roomCode} (${totalOnline})` : "GRUPO";
      }
    }
  }

  function dispatchExternalAndLockscreenNotification(item) {
    if (!item || !item.qra) return;
    const recentHist = waChatHistory
      .filter(function (m) { return m && m.uid !== tac.myId; })
      .slice(-6)
      .map(function (m) {
        return {
          qra: m.qra || "OPERADOR",
          text: m.text || (m.dataUrl ? "Foto recebida" : "Mensagem"),
          ts: m.ts || Date.now()
        };
      });

    const msgTxt = String(item.text || (item.dataUrl ? "Foto enviada no grupo" : "Nova mensagem"));
    const upperTxt = msgTxt.toUpperCase();
    const alertMatch = upperTxt.match(/\b(APOIO|CERCO|QAP|ATEN[ÇC][ÃA]O)\b/);
    const alertKind = alertMatch ? alertMatch[1].replace("ATENCAO", "ATENÇÃO") : "";

    if (window.AzNotificationHub && typeof window.AzNotificationHub.notifyIncomingRoomEvent === "function") {
      window.AzNotificationHub.notifyIncomingRoomEvent({
        kind: alertKind ? "alert" : "chat",
        alertKind: alertKind,
        qra: String(item.qra || "OPERADOR"),
        room: String(tac.roomCode || "GRUPO"),
        subroomId: item.subroomId || "geral",
        text: msgTxt,
        ts: Number(item.ts || Date.now()),
        unreadCount: unreadGroupMsgs.length,
        modalVisible: isWaModalVisible(),
        imageDataUrl: (item.dataUrl && item.dataUrl.length <= 90000) ? item.dataUrl : "",
        historyJson: JSON.stringify(recentHist)
      });
      return;
    }

    const capPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
    const silent = Boolean(tac && (tac.stealthSilent || tac.incursaoAtiva));
    if (capPlugin && typeof capPlugin.showGroupMessageNotification === "function") {
      try {
        capPlugin.showGroupMessageNotification({
          qra: String(item.qra || "OPERADOR"),
          room: String(tac.roomCode || "GRUPO"),
          text: msgTxt,
          ts: Number(item.ts || Date.now()),
          unreadCount: unreadGroupMsgs.length,
          silent: silent,
          imageDataUrl: (item.dataUrl && item.dataUrl.length <= 90000) ? item.dataUrl : "",
          historyJson: JSON.stringify(recentHist)
        }).catch(function () {});
      } catch (_) {}
    }

    if (typeof window.Notification === "function" && window.Notification.permission === "granted" && (document.hidden || !isWaModalVisible())) {
      const title = `${tac.roomCode || "GRUPO AZIMUTE"} • ${unreadGroupMsgs.length > 1 ? (unreadGroupMsgs.length + " msgs") : item.qra}`;
      const bodyText = recentHist.slice(-4).map(function (m) { return `${m.qra}: ${m.text}`; }).join("\n");
      const nOpts = {
        body: bodyText || `${item.qra}: ${item.text || "Foto"}`,
        tag: "az-group-chat-" + String(tac.roomCode || "sala"),
        renotify: true,
        silent: silent,
        requireInteraction: false
      };
      if (navigator.serviceWorker && typeof navigator.serviceWorker.getRegistration === "function") {
        navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && typeof reg.showNotification === "function") {
            return reg.showNotification(title, nOpts);
          }
          const n = new window.Notification(title, nOpts);
          n.onclick = function () { try { window.focus(); } catch (_) {} openWaGroupModalNow(); };
        }).catch(function () {});
      } else {
        try {
          const n = new window.Notification(title, nOpts);
          n.onclick = function () { try { window.focus(); } catch (_) {} openWaGroupModalNow(); };
        } catch (_) {}
      }
    }
  }

  function requestWebNotificationPermissionSafe() {
    if (window.AzNotificationHub && typeof window.AzNotificationHub.requestPermission === "function") {
      window.AzNotificationHub.requestPermission().catch(function () {});
      return;
    }
    try {
      if (typeof window.Notification === "function" && window.Notification.permission === "default" && (!navigator.webdriver)) {
        window.Notification.requestPermission().catch(function () {});
      }
    } catch (_) {}
  }

  function sendReadReceiptsForUnread() {
    if (!tac.roomCode || unreadGroupMsgs.length === 0) return;
    const bySender = Object.create(null);
    unreadGroupMsgs.forEach(function (u) {
      if (!u || !u.msgId || !u.uid) return;
      if (!bySender[u.uid]) bySender[u.uid] = [];
      bySender[u.uid].push(u.msgId);
    });
    Object.keys(bySender).forEach(function (targetUid) {
      broadcastPacket({
        kind: "msg_read",
        targetUid: targetUid,
        msgIds: bySender[targetUid].slice(-30)
      });
    });
  }

  function markAllGroupMessagesRead() {
    if (unreadGroupMsgs.length > 0) {
      sendReadReceiptsForUnread();
      unreadGroupMsgs.length = 0;
    }
    updateNotificationBadgesUi();
    const capPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
    if (capPlugin && typeof capPlugin.clearGroupMessageNotifications === "function") {
      try { capPlugin.clearGroupMessageNotifications().catch(function () {}); } catch (_) {}
    }
  }

  function updateWaMsgStatus(msgId, nextStatus) {
    if (!msgId || !nextStatus) return false;
    const nextRank = STATUS_RANK[nextStatus] ?? 0;
    const rec = waChatHistory.find(function (m) { return m && m.msgId === msgId; });
    if (rec) {
      const curRank = STATUS_RANK[rec.status || "sending"] ?? 0;
      if (nextRank < curRank) return false;
      rec.status = nextStatus;
      saveWaHistoryToStorage();
    }
    const tickWrap = document.querySelector(`[data-wa-ticks-for="${msgId}"]`);
    if (tickWrap) {
      tickWrap.innerHTML = renderWaStatusTicksSvg(nextStatus);
    }
    const lblWrap = document.querySelector(`[data-wa-statuslbl-for="${msgId}"]`);
    if (lblWrap) {
      lblWrap.textContent = statusLabelShort(nextStatus);
    }
    return true;
  }

  function applyOperatorColorChoice(cid) {
    if (isLocalOnlineInRoom()) {
      showToast("Cor travada enquanto você estiver conectado na sala.");
      return;
    }
    const usedColors = new Set(Object.values(tac.teammates).map(function (m) { return m.colorId; }));
    if (usedColors.has(cid) && cid !== tac.myColorId) {
      showToast("Cor já em uso por outro operador da equipe.");
      return;
    }
    const oldHex = getColorHex(tac.myColorId).toUpperCase();
    tac.myColorId = cid;
    localStorage.setItem("az_tac_my_color", cid);
    const pickedHex = getColorHex(cid);
    localStorage.setItem("az_geo_arrow_color", pickedHex); if (typeof window.azSyncOperatorColorOnMap === "function") window.azSyncOperatorColorOnMap();
    (tac.pins || []).forEach(function (p) {
      if (!p || p.isGhost) return;
      const pHex = String(p.colorHex || "").toUpperCase();
      if (!pHex || pHex === oldHex || pHex === "#0F172A" || pHex === "#0D0D0D") {
        p.colorHex = pickedHex;
      }
    });
    if (typeof savePinsToStorage === "function") savePinsToStorage();
    if (typeof window.azimuteApplyMyArrowColor === "function") window.azimuteApplyMyArrowColor(pickedHex);
    if (typeof window.azUpdateSelfStatusBadge === "function") window.azUpdateSelfStatusBadge(getEffectiveMyStatus(), pickedHex);
    if (typeof window.azimuteRefreshTacticalThemeColors === "function") window.azimuteRefreshTacticalThemeColors();
    if (tac.roomCode && tac.myPos) {
      broadcastPacket({ kind: "pos", lat: tac.myPos.lat, lng: tac.myPos.lng, colorId: tac.myColorId, batteryPct: tac.myBatteryPct, status: getEffectiveMyStatus() });
    }
    renderAllTeamColorSwatches();
    if (typeof syncPenDockUi === "function") syncPenDockUi();
    showToast("Sua cor foi alterada para " + (TEAM_PALETTE.find(function (x) { return x.id === cid; }) || { name: cid }).name + ".");
  }

  function isColorWrapContainerOpen(wrapId) {
    if (wrapId === "azDockColorSwatches") {
      const box = document.getElementById("azDockGroupBox");
      return Boolean(box && box.open);
    }
    if (wrapId === "azCommsColorSwatches") {
      const cm = document.getElementById("azTeamCommsModal");
      return Boolean(cm && cm.classList.contains("is-open"));
    }
    if (wrapId === "azWaColorSwatches") {
      const wm = document.getElementById("azWhatsappGroupModal");
      return Boolean(wm && (wm.classList.contains("is-open") || wm.style.display === "flex"));
    }
    return true;
  }

  function renderSwatchesIntoContainer(wrapId, sizePx) {
    const wrap = document.getElementById(wrapId);
    if (!wrap) return;
    if (!isColorWrapContainerOpen(wrapId)) {
      if (wrap.children.length) wrap.innerHTML = "";
      return;
    }
    const lockedInRoom = isLocalOnlineInRoom();
    const usedColors = new Set(Object.values(tac.teammates).map(function (m) { return m.colorId; }));
    wrap.setAttribute("data-color-locked", lockedInRoom ? "1" : "0");
    wrap.innerHTML = TEAM_PALETTE.map(function (c) {
      const taken = usedColors.has(c.id) && c.id !== tac.myColorId;
      const selected = c.id === tac.myColorId;
      const disabled = lockedInRoom || taken;
      const title = lockedInRoom
        ? (selected ? c.name + " (Cor travada na sala)" : "Cor travada enquanto conectado na sala")
        : (taken ? c.name + " (Em uso por aliado)" : c.name);
      const dotSize = Number(sizePx) || 22;
      const op = selected ? "1" : (lockedInRoom ? "0.18" : (taken ? "0.22" : "1"));
      return `<button type="button" data-op-color="${c.id}" ${disabled ? "disabled" : ""} title="${title}" style="width:44px;height:44px;min-width:44px;min-height:44px;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:none;padding:0;cursor:${disabled ? "not-allowed" : "pointer"};"><span style="width:${dotSize}px;height:${dotSize}px;border-radius:50%;background:${c.hex};border:${selected ? "2.5px solid #FFFFFF" : "1.5px solid rgba(255,255,255,0.42)"};box-shadow:${selected ? "0 0 0 2px #C5A869" : "none"};opacity:${op};pointer-events:none;display:block;"></span></button>`;
    }).join("") + (lockedInRoom ? `<span class="az-color-lock-badge" style="display:inline-flex;align-items:center;gap:4px;font-size:8px;font-weight:900;color:#C5A869;background:#161616;border:1px solid #C5A869;border-radius:5px;padding:2px 6px;margin-left:2px;">COR TRAVADA NA SALA</span>` : "");

    wrap.querySelectorAll("[data-op-color]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        applyOperatorColorChoice(btn.getAttribute("data-op-color"));
      });
    });
  }

  function renderAllTeamColorSwatches() {
    const dockBox = document.getElementById("azDockGroupBox");
    if (dockBox && !dockBox._azSwatchToggleBound) {
      dockBox._azSwatchToggleBound = true;
      dockBox.addEventListener("toggle", function () {
        renderSwatchesIntoContainer("azDockColorSwatches", 22);
      });
    }
    renderSwatchesIntoContainer("azDockColorSwatches", 22);
    renderSwatchesIntoContainer("azCommsColorSwatches", 22);
    renderSwatchesIntoContainer("azWaColorSwatches", 22);
  }

  function renderWaColorSwatches() {
    renderAllTeamColorSwatches();
  }

  function appendWaChatMessage(msgObj, opts) {
    if (!msgObj) return null;
    const options = opts || {};
    const msgId = String(msgObj.msgId || makeMsgId());
    if (seenMsgIds.has(msgId)) return null;
    seenMsgIds.add(msgId);

    const normalized = {
      msgId: msgId,
      uid: msgObj.uid,
      qra: msgObj.qra || "OPERADOR",
      colorId: msgObj.colorId || "ciano",
      text: msgObj.text || "",
      dataUrl: msgObj.dataUrl || "",
      lat: typeof msgObj.lat === "number" ? msgObj.lat : null,
      lng: typeof msgObj.lng === "number" ? msgObj.lng : null,
      subroomId: msgObj.subroomId || "geral",
      subroomName: msgObj.subroomName || "GERAL",
      scope: msgObj.scope || "all",
      ts: msgObj.ts || Date.now(),
      status: msgObj.status || (msgObj.uid === tac.myId ? "sending" : "received")
    };
    waChatHistory.push(normalized);
    if (waChatHistory.length > 80) waChatHistory.shift();
    if (!options.skipPersist) saveWaHistoryToStorage();

    const box = document.getElementById("azWaChatMessages");
    if (!box) return normalized;

    const isMine = normalized.uid === tac.myId;
    const hex = getColorHex(normalized.colorId);
    const timeStr = new Date(normalized.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const bubble = document.createElement("div");
    bubble.setAttribute("data-wa-msg-id", msgId);
    bubble.setAttribute("data-wa-subroom", normalized.subroomId || "geral");
    bubble.style.cssText = isMine
      ? "align-self:flex-end;max-width:85%;background:#1C1A14;border:1px solid #C5A869;border-radius:12px 12px 2px 12px;padding:7px 10px;font-size:11.5px;font-family:var(--az-font-mono);"
      : `align-self:flex-start;max-width:85%;background:#161616;border:1px solid ${hex};border-radius:12px 12px 12px 2px;padding:7px 10px;font-size:11.5px;font-family:var(--az-font-mono);`;

    const coordLink = (typeof normalized.lat === "number" && typeof normalized.lng === "number")
      ? `<button type="button" data-focus-lat="${normalized.lat}" data-focus-lng="${normalized.lng}" style="margin-top:5px;display:inline-block;background:#0D0D0D;color:#C5A869;border:1px solid #C5A869;border-radius:6px;padding:3px 8px;font-size:9.5px;font-weight:800;cursor:pointer;">VER NO MAPA (${normalized.lat.toFixed(4)}, ${normalized.lng.toFixed(4)})</button>`
      : "";

    const photoHtml = normalized.dataUrl
      ? `<div style="margin-top:5px;"><img data-wa-chat-photo="1" src="${normalized.dataUrl}" alt="Foto" style="max-width:100%;max-height:210px;border-radius:8px;border:1px solid rgba(197,168,105,0.45);display:block;object-fit:cover;cursor:zoom-in;" /></div>`
      : "";

    const ticksMeta = isMine
      ? `<span data-wa-statuslbl-for="${msgId}" style="font-size:8.5px;color:#9E9A8F;">${statusLabelShort(normalized.status)}</span><span data-wa-ticks-for="${msgId}" style="display:inline-flex;align-items:center;">${renderWaStatusTicksSvg(normalized.status)}</span>`
      : "";
    const scopeTag = normalized.scope === "subroom" && normalized.subroomName
      ? `<span style="font-size:8px;color:#C5A869;background:#0D0D0D;border:1px solid #C5A869;border-radius:4px;padding:1px 4px;margin-left:4px;">${escapeChatHtml(normalized.subroomName)}</span>`
      : "";

    bubble.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px;">` +
        `<strong style="font-size:10.5px;color:${isMine ? "#C5A869" : hex};">${escapeChatHtml(isMine ? (tac.myQra || "VOCE") : normalized.qra)}${scopeTag}</strong>` +
        `<span style="display:inline-flex;align-items:center;gap:4px;font-size:9.5px;color:#9E9A8F;font-family:var(--az-font-mono);"><span>${timeStr}</span>${ticksMeta}</span>` +
      `</div>` +
      (normalized.text ? `<div style="color:#F2F0EA;line-height:1.38;word-break:break-word;">${escapeChatHtml(normalized.text)}</div>` : "") +
      photoHtml +
      coordLink;

    const imgTap = bubble.querySelector("[data-wa-chat-photo]");
    if (imgTap) {
      imgTap.addEventListener("click", function () {
        openChatPhotoLightbox(normalized.dataUrl, normalized.text, isMine ? (tac.myQra || "VOCE") : normalized.qra);
      });
    }

    const mapBtn = bubble.querySelector("[data-focus-lat]");
    if (mapBtn) {
      mapBtn.addEventListener("click", function () {
        const lat = parseFloat(mapBtn.getAttribute("data-focus-lat"));
        const lng = parseFloat(mapBtn.getAttribute("data-focus-lng"));
        document.getElementById("azWhatsappGroupModal").style.display = "none";
        syncSinglePttMode();
        const m = getActiveMap();
        if (m) m.flyTo({ center: [lng, lat], zoom: 17, essential: true });
      });
    }

    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
    return normalized;
  }

  function syncWaGroupHeaderAndMembers() {
    const mates = Object.values(tac.teammates).filter(function (m) {
      return m && !(tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid));
    });
    const totalOnline = getRoomOnlineCount();
    updateNotificationBadgesUi();

    const waModal = document.getElementById("azWhatsappGroupModal");
    if (!waModal || (!waModal.classList.contains("is-open") && waModal.style.display !== "flex")) return;

    const pill = document.getElementById("azWaOnlinePill");
    const title = document.getElementById("azWaGroupTitle");
    const sub = document.getElementById("azWaGroupSubtitle");
    const chips = document.getElementById("azWaMembersChips");

    if (pill) pill.textContent = `${totalOnline} ONLINE`;
    if (title) title.textContent = tac.roomCode ? `GRUPO • ${tac.roomCode}` : "GRUPO AZIMUTE";
    if (sub) {
      sub.textContent = mates.length > 0
        ? "Online: " + (tac.myQra ? tac.myQra + " (VOCÊ), " : "") + mates.map(function (m) { return m.qra; }).join(", ")
        : (isLocalOnlineInRoom() ? `${tac.myQra || "VOCÊ"} conectado (1 online) — aguardando colegas...` : (tac.roomCode ? "Conectando à sala..." : "Informe seu Nome e código da sala"));
    }
    if (chips) {
      const shapeFn = window.AzTac && typeof window.AzTac.buildOperatorShapeSvg === "function" ? window.AzTac.buildOperatorShapeSvg : null;
      const selfCol = tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId);
      const selfSvg = shapeFn ? shapeFn(tac.myShape || "triangulo", selfCol, 12, 0, { emergency: Boolean(tac.emergencyActive) }) : "";
      const selfRoleTag = tac.myCrewRole ? ` [${tac.myCrewRole}]` : "";
      const selfChipHtml = `<button type="button" id="azWaSelfRoleChip" title="Toque para escolher função (CMT, P1, P2, MOT)" style="display:inline-flex;align-items:center;gap:4px;background:#161616;border:1.5px solid ${selfCol};color:#C5A869;border-radius:999px;padding:3px 9px;font-size:9.5px;font-weight:900;white-space:nowrap;cursor:pointer;">${selfSvg}<span>${escapeChatHtml((tac.myQra || "VOCÊ") + selfRoleTag)}</span></button>`;
      const matesChipsHtml = mates.map(function (m) {
        let dStr = "";
        if (tac.myPos) {
          const prox = typeof formatMateProximity === "function" ? formatMateProximity(m) : null;
          dStr = prox ? (" • " + prox.compactDist) : (" • " + formatDistance(calcDistAndBearing(tac.myPos.lat, tac.myPos.lng, m.lat, m.lng).dist));
        }
        const mCol = m.emergency ? "#EF4444" : getColorHex(m.colorId);
        const sSvg = shapeFn ? shapeFn(m.shape || "triangulo", mCol, 12, 0, { emergency: Boolean(m.emergency) }) : "";
        const subBadge = (m.subroomName && m.subroomId !== "geral") ? ` [${m.subroomName}]` : "";
        const roleBadge = m.crewRole ? ` (${m.crewRole})` : "";
        return `<button type="button" data-wa-mate="${m.uid}" style="display:inline-flex;align-items:center;gap:4px;background:#0D0D0D;border:1px solid ${mCol};color:#F2F0EA;border-radius:999px;padding:3px 9px;font-size:9.5px;font-weight:800;white-space:nowrap;cursor:pointer;">${sSvg}<span>${escapeChatHtml(m.qra + roleBadge)}${escapeChatHtml(subBadge)}${escapeChatHtml(dStr)}</span></button>`;
      }).join("");
      chips.innerHTML = selfChipHtml + matesChipsHtml;
      const selfRoleChip = chips.querySelector("#azWaSelfRoleChip");
      if (selfRoleChip) {
        selfRoleChip.addEventListener("click", function () {
          if (typeof window.azOpenMyStatusModal === "function") window.azOpenMyStatusModal();
        });
      }
      chips.querySelectorAll("[data-wa-mate]").forEach(function (b) {
        b.addEventListener("click", function () {
          const m = tac.teammates[b.getAttribute("data-wa-mate")];
          if (m) {
            document.getElementById("azWhatsappGroupModal").style.display = "none";
            syncSinglePttMode();
            openMateInspector(m);
          }
        });
      });
    }
    renderWaColorSwatches();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.syncSubroomWidgets === "function") {
      window.AzTeamPanel.syncSubroomWidgets();
    }
  }

  function processCompletedIncomingChatItem(item, opts) {
    const options = opts || {};
    if (!item || !item.uid || item.uid === tac.myId) return;
    const isEmMsg = Boolean(item.isEmergency || (tac.teammates[item.uid] && tac.teammates[item.uid].emergency) || /\[EMERG[EÊ]NCIA/i.test(String(item.text || "")));
    const allowFn = window.AzTac && typeof window.AzTac.isIncomingCommsAllowed === "function" ? window.AzTac.isIncomingCommsAllowed : null;
    if (allowFn && !allowFn(item.subroomId || (tac.teammates[item.uid] && tac.teammates[item.uid].subroomId), item.scope, isEmMsg)) {
      return;
    }
    const msgId = String(item.msgId || makeMsgId());
    if (seenMsgIds.has(msgId)) return;

    const rec = appendWaChatMessage({
      msgId: msgId,
      uid: item.uid,
      qra: item.qra,
      colorId: isEmMsg ? "vermelho" : (item.colorId || "ciano"),
      subroomId: item.subroomId || "geral",
      subroomName: item.subroomName || "GERAL",
      scope: item.scope || "all",
      text: item.text || (item.dataUrl ? "Registro fotografico" : ""),
      dataUrl: item.dataUrl || "",
      lat: item.lat,
      lng: item.lng,
      ts: item.ts || Date.now(),
      status: "received"
    });
    if (!rec) return;

    if (tac.roomCode && !options.skipAck) {
      broadcastPacket({ kind: "msg_ack", msgId: msgId, targetUid: item.uid });
    }

    const modalOpenAndVisible = isWaModalVisible() && !document.hidden;
    if (modalOpenAndVisible) {
      if (tac.roomCode && !options.skipAck) {
        broadcastPacket({ kind: "msg_read", msgIds: [msgId], targetUid: item.uid });
      }
      updateNotificationBadgesUi();
    } else {
      unreadGroupMsgs.push(rec);
      if (unreadGroupMsgs.length > 50) unreadGroupMsgs.shift();
      updateNotificationBadgesUi();
      if (!options.suppressOsNotify) {
        dispatchExternalAndLockscreenNotification(rec);
      }
    }
    syncWaGroupHeaderAndMembers();
  }

  function respondWithRecentChatHistory(requesterUid) {
    if (!tac.roomCode || !waChatHistory.length) return;
    const msgs = waChatHistory
      .filter(function (m) { return m && (m.text || (m.dataUrl && m.dataUrl.length <= 16000)); })
      .slice(-15)
      .map(function (m) {
        return {
          msgId: m.msgId,
          uid: m.uid,
          qra: m.qra,
          colorId: m.colorId || "ciano",
          text: m.text || "",
          dataUrl: (m.dataUrl && m.dataUrl.length <= 16000) ? m.dataUrl : "",
          lat: m.lat,
          lng: m.lng,
          ts: m.ts || Date.now()
        };
      });
    if (!msgs.length) return;
    broadcastPacket({ kind: "chat_sync_res", targetUid: requesterUid || "", messages: msgs });
  }

  async function onIncomingGroupPacket(pkt) {
    if (!pkt || pkt.uid === tac.myId) return;

    if (pkt.kind === "msg_ack" && pkt.msgId && (!pkt.targetUid || pkt.targetUid === tac.myId)) {
      updateWaMsgStatus(pkt.msgId, "delivered");
      if (window.AzRedeMensagens && typeof window.AzRedeMensagens.onExternalReceipt === "function") {
        window.AzRedeMensagens.onExternalReceipt(pkt.msgId, "delivered", pkt);
      }
      return;
    }

    if (pkt.kind === "msg_read" && (!pkt.targetUid || pkt.targetUid === tac.myId)) {
      const ids = Array.isArray(pkt.msgIds) ? pkt.msgIds : (pkt.msgId ? [pkt.msgId] : []);
      ids.forEach(function (id) {
        updateWaMsgStatus(id, "read");
        if (window.AzRedeMensagens && typeof window.AzRedeMensagens.onExternalReceipt === "function") {
          window.AzRedeMensagens.onExternalReceipt(id, "read", pkt);
        }
      });
      return;
    }

    if (pkt.kind === "sync_hello") {
      setTimeout(function () {
        if (tac.roomCode) respondWithRecentChatHistory(pkt.uid);
      }, 250 + Math.floor(Math.random() * 250));
      return;
    }

    if (pkt.kind === "chat_sync_req") {
      respondWithRecentChatHistory(pkt.uid);
      return;
    }

    if (pkt.kind === "chat_sync_res" && Array.isArray(pkt.messages)) {
      if (pkt.targetUid && pkt.targetUid !== tac.myId) return;
      pkt.messages.forEach(function (m) {
        if (m && m.uid && m.uid !== tac.myId && !seenMsgIds.has(m.msgId)) {
          processCompletedIncomingChatItem(m, { skipAck: false, suppressOsNotify: true });
        }
      });
      return;
    }

    if (pkt.kind === "msg" && pkt.text) {
      processCompletedIncomingChatItem({
        msgId: pkt.msgId,
        uid: pkt.uid,
        qra: pkt.qra,
        colorId: pkt.colorId || "ciano",
        subroomId: pkt.subroomId || "geral",
        subroomName: pkt.subroomName || "GERAL",
        scope: pkt.scope || "all",
        isEmergency: Boolean(pkt.isEmergency),
        text: pkt.text,
        lat: pkt.lat,
        lng: pkt.lng,
        ts: pkt.ts
      });
      return;
    }

    if (pkt.kind === "photo_msg" && pkt.dataUrl) {
      processCompletedIncomingChatItem({
        msgId: pkt.msgId,
        uid: pkt.uid,
        qra: pkt.qra,
        colorId: pkt.colorId || "ciano",
        subroomId: pkt.subroomId || "geral",
        subroomName: pkt.subroomName || "GERAL",
        scope: pkt.scope || "all",
        isEmergency: Boolean(pkt.isEmergency),
        text: pkt.text || "Registro fotografico",
        dataUrl: pkt.dataUrl,
        lat: pkt.lat,
        lng: pkt.lng,
        ts: pkt.ts
      });
      return;
    }

    if (pkt.kind === "photo_chunk" && pkt.msgId && typeof pkt.idx === "number" && typeof pkt.total === "number" && pkt.data) {
      const pid = String(pkt.msgId);
      const total = Math.max(1, Math.min(40, Math.round(pkt.total)));
      if (!incomingPhotoChunks[pid]) {
        incomingPhotoChunks[pid] = {
          uid: pkt.uid,
          qra: pkt.qra || "OPERADOR",
          colorId: pkt.colorId || "ciano",
          subroomId: pkt.subroomId || "geral",
          subroomName: pkt.subroomName || "GERAL",
          scope: pkt.scope || "all",
          isEmergency: Boolean(pkt.isEmergency),
          text: pkt.text || "Registro fotografico",
          lat: pkt.lat,
          lng: pkt.lng,
          ts: pkt.ts || Date.now(),
          total: total,
          parts: new Array(total),
          received: 0,
          timer: setTimeout(function () { delete incomingPhotoChunks[pid]; }, 45000)
        };
      }
      const entry = incomingPhotoChunks[pid];
      if (pkt.idx >= 0 && pkt.idx < entry.total && !entry.parts[pkt.idx]) {
        entry.parts[pkt.idx] = String(pkt.data);
        entry.received++;
      }
      if (entry.received >= entry.total) {
        clearTimeout(entry.timer);
        const fullDataUrl = entry.parts.join("");
        delete incomingPhotoChunks[pid];
        if (fullDataUrl && fullDataUrl.indexOf("data:image/") === 0) {
          showToast(`Foto recebida de ${entry.qra}`, 4200);
          processCompletedIncomingChatItem({
            msgId: pid,
            uid: entry.uid,
            qra: entry.qra,
            colorId: entry.colorId,
            subroomId: entry.subroomId,
            subroomName: entry.subroomName,
            scope: entry.scope,
            isEmergency: entry.isEmergency,
            text: entry.text,
            dataUrl: fullDataUrl,
            lat: entry.lat,
            lng: entry.lng,
            ts: entry.ts
          });
        }
      }
      return;
    }

    if (pkt.kind === "pinned_poll_start" && pkt.poll && !isWaModalVisible()) {
      unreadGroupMsgs.push({
        msgId: pkt.poll.pollId || makeMsgId(),
        uid: pkt.uid,
        qra: pkt.poll.authorQra || pkt.qra || "EQUIPE",
        text: "FIXADA: " + String(pkt.poll.question || "Enquete"),
        ts: Date.now()
      });
      updateNotificationBadgesUi();
      dispatchExternalAndLockscreenNotification(unreadGroupMsgs[unreadGroupMsgs.length - 1]);
    }
  }

  if (typeof Az.onIncomingPacket === "function") {
    Az.onIncomingPacket(onIncomingGroupPacket);
  } else if (window.AzTac && typeof window.AzTac.onIncomingPacket === "function") {
    window.AzTac.onIncomingPacket(onIncomingGroupPacket);
  }

  function openWaGroupModalNow() {
    if (window.AzRedeMensagens && typeof window.AzRedeMensagens.open === "function") {
      window.AzRedeMensagens.open("conversas");
    } else if (typeof window.showView === "function") {
      window.showView("rede");
    }
  }

  onClick("azWhatsappGroupOpenBtn", openWaGroupModalNow);
  onClick("azTopNotifBtn", function () {
    if (window.AzRedeMensagens && typeof window.AzRedeMensagens.open === "function") {
      window.AzRedeMensagens.open("conversas");
    } else if (typeof window.showView === "function") {
      window.showView("rede");
    }
  });
  onClick("azFloatingNotifPill", function () {
    openWaGroupModalNow();
  });
  window.addEventListener("az:open-group-chat", function () {
    openWaGroupModalNow();
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && isWaModalVisible()) {
      markAllGroupMessagesRead();
    }
  });

  onClick("azWaToggleFullBtn", function () {
    const modal = document.getElementById("azWhatsappGroupModal");
    if (!modal) return;
    const isHalf = modal.classList.toggle("is-halfscreen");
    this.textContent = isHalf ? "TELA CHEIA" : "MEIA TELA";
  });

  onClick("azCloseWaGroupBtn", function () {
    const modal = document.getElementById("azWhatsappGroupModal");
    if (modal) {
      modal.classList.remove("is-halfscreen");
      modal.style.display = "none";
    }
    syncSinglePttMode();
  });

  // Gaveta de Controles do Mapa Expandido (mesma mecânica ▲/▼ do rodapé)
  onClick("azMapControlsDrawerBtn", function () {
    const col = document.getElementById("azGeoLeftOverlayCol");
    if (!col) return;
    const collapsed = col.classList.toggle("az-controls-collapsed");
    this.textContent = collapsed ? "▼" : "▲";
  });

  // Helper de Press & Hold reutilizável (60fps, sem poluir clique curto)
  function bindAzPressAndHold(el, onHold, onTap) {
    if (!el) return;
    let holdTimer = null;
    let didHold = false;
    const clearT = function () {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };
    el.addEventListener("pointerdown", function (ev) {
      if (ev.button && ev.button !== 0) return;
      didHold = false;
      clearT();
      holdTimer = setTimeout(function () {
        didHold = true;
        try { onHold(); } catch (_) {}
      }, 450);
    }, { passive: true });
    el.addEventListener("pointerup", clearT, { passive: true });
    el.addEventListener("pointercancel", clearT, { passive: true });
    el.addEventListener("pointerleave", clearT, { passive: true });
    el.addEventListener("click", function (ev) {
      if (didHold) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        didHold = false;
        return;
      }
      if (typeof onTap === "function") onTap.call(this, ev);
    }, true);
  }

  // Camadas: toque curto = Satélite/Comum, Press & Hold = Claro/Escuro
  bindAzPressAndHold(document.getElementById("azSatToggleBtn"), function () {
    if (typeof window.azToggleMapLightDark === "function") window.azToggleMapLightDark();
  });
  bindAzPressAndHold(document.getElementById("azSlimLayersBtn"), function () {
    if (typeof window.azToggleMapLightDark === "function") window.azToggleMapLightDark();
  }, function () {
    const sat = document.getElementById("azSatToggleBtn");
    if (sat) sat.click();
  });



  // Atualiza PTT único e HUD imediatamente ao trocar de aba principal
  if (typeof window.showView === "function" && !window.showView._azPttWrapped) {
    const _origShowView = window.showView;
    window.showView = function () {
      const r = _origShowView.apply(this, arguments);
      setTimeout(function () {
        updateHud();
      }, 20);
      return r;
    };
    window.showView._azPttWrapped = true;
  }

  onClick("azWaJoinBtn", function () {
    unlockAudioOutput();
    requestWebNotificationPermissionSafe();
    const qra = (document.getElementById("azWaQraInput")?.value || "").trim().toUpperCase();
    const room = (document.getElementById("azWaRoomInput")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const pass = (document.getElementById("azWaRoomPassInput")?.value || "").trim();
    if (window.AzOperatorAccountIdentity && typeof window.AzOperatorAccountIdentity.assignAutoRoomColor === "function") {
        const autoCol = window.AzOperatorAccountIdentity.assignAutoRoomColor(tac.myId, room, tac.teammates);
        if (window.AzTac && typeof window.AzTac.setSelfMarkerColor === "function") { try { window.AzTac.setSelfMarkerColor(autoCol); } catch (_) {} }
      }
      if (window.AzTac && typeof window.AzTac.verifyAndJoinRoom === "function") {
      const res = window.AzTac.verifyAndJoinRoom({ qra: qra, room: room, password: pass });
      if (!res || !res.ok) return;
    }
    if (room && window.AzTransport && typeof window.AzTransport.joinRoomChannel === "function") {
      window.AzTransport.joinRoomChannel(room);
      if (typeof window.AzTransport.flushRoomOutbox === "function") window.AzTransport.flushRoomOutbox();
    }
    loadWaHistoryForRoom(room);
    const myHex = getColorHex(tac.myColorId);
    localStorage.setItem("az_geo_arrow_color", myHex);
    if (typeof window.azimuteApplyMyArrowColor === "function") window.azimuteApplyMyArrowColor(myHex);
    syncWaGroupHeaderAndMembers();
    showToast(`Conectado na sala ${room}`);
  });

  function sendWaGroupText(customText, includeCoords, overrideCoords) {
    const inp = document.getElementById("azWaMsgInput");
    const txt = (customText !== undefined ? customText : (inp ? inp.value : "")).trim();
    if (!txt) return false;
    if (!tac.roomCode) { showToast("Entre na sala antes de enviar."); return false; }
    const msgId = makeMsgId();
    const isEmMsg = /\[EMERG[EÊ]NCIA/i.test(txt);
    const payload = {
      kind: "msg",
      msgId: msgId,
      text: txt,
      colorId: isEmMsg ? "vermelho" : tac.myColorId,
      subroomId: tac.mySubroomId || "geral",
      subroomName: tac.mySubroomName || "GERAL",
      scope: isEmMsg ? "all" : (tac.commsScope || "all"),
      isEmergency: isEmMsg
    };
    if (overrideCoords && Number.isFinite(Number(overrideCoords.lat)) && Number.isFinite(Number(overrideCoords.lng))) {
      payload.lat = Number(overrideCoords.lat);
      payload.lng = Number(overrideCoords.lng);
    } else if (includeCoords && tac.myPos) {
      payload.lat = tac.myPos.lat;
      payload.lng = tac.myPos.lng;
    }
    const initiated = broadcastPacket(payload, {
      onDispatch: function (res) {
        if (res && (res.viaWs || res.viaBc)) {
          updateWaMsgStatus(msgId, "sent");
        } else if (res && res.queued) {
          updateWaMsgStatus(msgId, "queued");
          showToast("Sem rede no momento — mensagem na fila para entrega automatica.", 3200);
        } else {
          updateWaMsgStatus(msgId, "failed");
          showToast("Nao foi possivel enviar a mensagem. Verifique sua conexao na sala.", 3600);
        }
      }
    });
    if (!initiated) {
      showToast("Conecte-se a sala antes de enviar.");
      return false;
    }
    appendWaChatMessage({
      msgId: msgId,
      uid: tac.myId,
      qra: tac.myQra || "VOCE",
      colorId: payload.colorId,
      subroomId: payload.subroomId,
      subroomName: payload.subroomName,
      scope: payload.scope,
      text: txt,
      lat: payload.lat,
      lng: payload.lng,
      ts: Date.now(),
      status: "sending"
    });
    if (inp && customText === undefined) inp.value = "";
    return true;
  }

  window.azSendWaBridgeMessage = function (text, lat, lng) {
    if (!tac.roomCode && !window.AzMeshCodec) return false;
    const coords = Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) ? { lat: Number(lat), lng: Number(lng) } : null;
    return sendWaGroupText(String(text || ""), Boolean(coords || tac.myPos), coords);
  };

  onClick("azWaSendTextBtn", function () { sendWaGroupText(); });
  // Envio leve e confiavel de fotos no chat (compressao progressiva + chunks AES-GCM seguros p/ MQTT WSS)
  let _waPendingPhotoDataUrl = null;
  function resizeWaPhotoCanvas(img) {
    const attempts = [
      { maxDim: 640, quality: 0.68 },
      { maxDim: 520, quality: 0.56 },
      { maxDim: 420, quality: 0.48 }
    ];
    let outUrl = "";
    let outW = 0;
    let outH = 0;
    for (let i = 0; i < attempts.length; i++) {
      const a = attempts[i];
      const scale = Math.min(1, a.maxDim / Math.max(img.width || 1, img.height || 1));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round((img.width || 1) * scale));
      cv.height = Math.max(1, Math.round((img.height || 1) * scale));
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      outUrl = cv.toDataURL("image/jpeg", a.quality);
      outW = cv.width;
      outH = cv.height;
      if (outUrl.length <= 42000) break;
    }
    return { dataUrl: outUrl, width: outW, height: outH };
  }

  onClick("azWaPhotoBtn", function () {
    const fi = document.getElementById("azWaPhotoInput");
    if (fi) { fi.value = ""; fi.click(); }
  });
  const waPhotoInp = document.getElementById("azWaPhotoInput");
  if (waPhotoInp) {
    waPhotoInp.addEventListener("change", function () {
      const file = waPhotoInp.files && waPhotoInp.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        const img = new Image();
        img.onload = function () {
          try {
            const comp = resizeWaPhotoCanvas(img);
            _waPendingPhotoDataUrl = comp.dataUrl;
            const pvBar = document.getElementById("azWaPhotoPreviewBar");
            const pvImg = document.getElementById("azWaPhotoPreviewImg");
            const pvMeta = document.getElementById("azWaPhotoPreviewMeta");
            const kb = Math.max(1, Math.round((_waPendingPhotoDataUrl.length * 0.75) / 1024));
            if (pvImg) pvImg.src = _waPendingPhotoDataUrl;
            if (pvMeta) pvMeta.textContent = `${file.name} (${comp.width}x${comp.height} • ~${kb}KB)`;
            if (pvBar) pvBar.style.display = "flex";
          } catch (_) {
            showToast("Falha ao processar imagem.", 3000);
          }
        };
        img.src = String(reader.result || "");
      };
      reader.readAsDataURL(file);
    });
  }
  onClick("azWaPhotoCancelBtn", function () {
    _waPendingPhotoDataUrl = null;
    const pvBar = document.getElementById("azWaPhotoPreviewBar");
    if (pvBar) pvBar.style.display = "none";
  });

  async function sendWaPhotoDataUrl(dataUrl, capText) {
    if (!dataUrl || !tac.roomCode) return { ok: false };
    const msgId = makeMsgId();
    const cleanCap = String(capText || "").trim() || "Registro fotografico";
    appendWaChatMessage({
      msgId: msgId,
      uid: tac.myId,
      qra: tac.myQra || "VOCE",
      colorId: tac.myColorId,
      text: cleanCap,
      dataUrl: dataUrl,
      ts: Date.now(),
      status: "sending"
    });

    const CHUNK_LEN = 9000;
    if (dataUrl.length <= CHUNK_LEN) {
      const res = await broadcastPacketAsync({
        kind: "photo_msg",
        msgId: msgId,
        dataUrl: dataUrl,
        text: cleanCap,
        colorId: tac.myColorId,
        subroomId: tac.mySubroomId || "geral",
        subroomName: tac.mySubroomName || "GERAL",
        scope: tac.commsScope || "all"
      });
      if (res && (res.viaWs || res.viaBc)) {
        updateWaMsgStatus(msgId, "sent");
      } else if (res && res.queued) {
        updateWaMsgStatus(msgId, "queued");
        showToast("Sem rede — foto na fila para envio automatico.", 3400);
      } else {
        updateWaMsgStatus(msgId, "failed");
        showToast("Falha ao enviar foto. Verifique a conexao com a sala.", 3600);
      }
      return res;
    }

    const total = Math.ceil(dataUrl.length / CHUNK_LEN);
    let anyViaChan = false;
    let allQueued = true;
    for (let idx = 0; idx < total; idx++) {
      const part = dataUrl.slice(idx * CHUNK_LEN, (idx + 1) * CHUNK_LEN);
      const cRes = await broadcastPacketAsync({
        kind: "photo_chunk",
        msgId: msgId,
        idx: idx,
        total: total,
        data: part,
        text: idx === 0 ? cleanCap : "",
        colorId: tac.myColorId,
        subroomId: tac.mySubroomId || "geral",
        subroomName: tac.mySubroomName || "GERAL",
        scope: tac.commsScope || "all"
      });
      if (cRes && (cRes.viaWs || cRes.viaBc)) {
        anyViaChan = true;
        allQueued = false;
      } else if (!cRes || !cRes.queued) {
        allQueued = false;
        updateWaMsgStatus(msgId, "failed");
        showToast("Falha parcial ao enviar foto.", 3600);
        return { ok: false, reason: "chunk_failed" };
      }
      if (idx + 1 < total) {
        await new Promise(function (r) { setTimeout(r, 25); });
      }
    }
    if (anyViaChan) {
      updateWaMsgStatus(msgId, "sent");
    } else if (allQueued) {
      updateWaMsgStatus(msgId, "queued");
      showToast("Sem rede — foto enfileirada para entrega automatica.", 3400);
    } else {
      updateWaMsgStatus(msgId, "failed");
    }
    return { ok: anyViaChan || allQueued, viaChan: anyViaChan, queued: allQueued };
  }

  onClick("azWaPhotoSendBtn", function () {
    if (!_waPendingPhotoDataUrl) return;
    if (!tac.roomCode) { showToast("Entre na sala antes de enviar foto."); return; }
    const cap = (document.getElementById("azWaMsgInput")?.value || "").trim();
    const photoCopy = _waPendingPhotoDataUrl;
    _waPendingPhotoDataUrl = null;
    const pvBar = document.getElementById("azWaPhotoPreviewBar");
    if (pvBar) pvBar.style.display = "none";
    const mInp = document.getElementById("azWaMsgInput");
    if (mInp) mInp.value = "";
    sendWaPhotoDataUrl(photoCopy, cap);
  });
  const waInpEl = document.getElementById("azWaMsgInput");
  if (waInpEl) {
    waInpEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); sendWaGroupText(); }
    });
  }
  document.querySelectorAll("[data-wa-quick]").forEach(function (b) {
    b.addEventListener("click", function () {
      sendWaGroupText(b.getAttribute("data-wa-quick"), false);
    });
  });
  onClick("azWaShareQthBtn", function () {
    if (!tac.myPos) { showToast("Aguardando sinal GPS..."); return; }
    const street = document.getElementById("azHudStreetLine")?.textContent || "Posição atual";
    sendWaGroupText(`QTH ATUAL: ${street}`, true);
  });
  onClick("azWaPttBtn", function (e) {
    e.preventDefault();
    tac.isRecordingPtt ? stopSelectedPtt() : startSelectedPtt();
  });

  // Suporte a botão físico de Volume / Fone P2 (toque rápido alterna ON/OFF, segurar >=350ms transmite enquanto pressionado)
  let _hwPttDownAt = 0;
  let _hwPttStartedOnPress = false;
  let _hwPttActiveHoldKey = null;
  let _lastHwKeyDispatchAt = 0;
  let _armSuppressUntilMs = 0;
  let _p2SilentAudioEl = null;
  let _p2ArmedOnce = false;

  function buildP2SilentWavUrl() {
    // WAV 8-bit PCM silencioso real (800 amostras @ 8 kHz = 100 ms) para o Chrome/Android reconhecer foco de MediaSession
    try {
      if (typeof btoa !== "function") return "";
      const samples = 800;
      const total = 44 + samples;
      const bytes = new Uint8Array(total);
      const ascii = function (off, str) {
        for (let i = 0; i < str.length; i++) bytes[off + i] = str.charCodeAt(i);
      };
      const u32 = function (off, val) {
        bytes[off] = val & 0xff;
        bytes[off + 1] = (val >>> 8) & 0xff;
        bytes[off + 2] = (val >>> 16) & 0xff;
        bytes[off + 3] = (val >>> 24) & 0xff;
      };
      const u16 = function (off, val) {
        bytes[off] = val & 0xff;
        bytes[off + 1] = (val >>> 8) & 0xff;
      };
      ascii(0, "RIFF"); u32(4, total - 8); ascii(8, "WAVE");
      ascii(12, "fmt "); u32(16, 16); u16(20, 1); u16(22, 1);
      u32(24, 8000); u32(28, 8000); u16(32, 1); u16(34, 8);
      ascii(36, "data"); u32(40, samples);
      bytes.fill(0x80, 44);
      let bin = "";
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return "data:audio/wav;base64," + btoa(bin);
    } catch (_) {
      return "";
    }
  }
  const P2_SILENT_WAV_URL = buildP2SilentWavUrl();

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("az_radio_beep", "false");
      localStorage.setItem("az_radio_audio_enabled", "false");
    }
  } catch (_) {}

  function playP2RogerCue(isTxStart) {
    return false;
  }

  function armP2HeadsetSession() {
    try {
      const cap = window.Capacitor;
      const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (isNative && plug && typeof plug.armHardwarePtt === "function") {
        plug.armHardwarePtt().catch(function () {});
      }
    } catch (_) {}

    if (typeof navigator === "undefined" || !navigator.mediaSession) return false;
    try {
      if (typeof window.MediaMetadata === "function") {
        navigator.mediaSession.metadata = new window.MediaMetadata({
          title: "AZIMUTE RÁDIO PTT",
          artist: tac.roomCode ? ("SALA " + tac.roomCode) : "BOTÃO FONE P2 ATIVO",
          album: "TX FONE P2 (TOQUE OU SEGURE)"
        });
      }
      navigator.mediaSession.playbackState = (tac.isRecordingPtt || tac._pttStarting) ? "playing" : "paused";
      if (!_p2SilentAudioEl && typeof Audio === "function" && P2_SILENT_WAV_URL) {
        _p2SilentAudioEl = new Audio(P2_SILENT_WAV_URL);
        _p2SilentAudioEl.preload = "auto";
        _p2SilentAudioEl.volume = 0.01;
      }
      if (_p2SilentAudioEl && tac.roomCode && !_p2ArmedOnce) {
        _armSuppressUntilMs = Date.now() + 480;
        const p = _p2SilentAudioEl.play();
        if (p && typeof p.then === "function") {
          p.then(function () {
            _p2ArmedOnce = true;
            try { _p2SilentAudioEl.pause(); } catch (_) {}
            try { navigator.mediaSession.playbackState = (tac.isRecordingPtt || tac._pttStarting) ? "playing" : "paused"; } catch (_) {}
          }).catch(function () {});
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function isP2SupportedKeyCode(kc) {
    return (
      kc === 79 || // KEYCODE_HEADSETHOOK
      kc === 85 || // KEYCODE_MEDIA_PLAY_PAUSE
      kc === 126 || // KEYCODE_MEDIA_PLAY
      kc === 127 || // KEYCODE_MEDIA_PAUSE
      kc === 86 || // KEYCODE_MEDIA_STOP
      kc === 87 || // KEYCODE_MEDIA_NEXT
      kc === 88 || // KEYCODE_MEDIA_PREVIOUS
      kc === 179 || // Browser MediaPlayPause keyCode
      kc === 5 // KEYCODE_CALL (legacy 1-button P2 cables)
    );
  }

  function canTriggerHardwarePtt(allowOutsideMap) {
    if (!tac.roomCode && !window.AzMeshCodec) return false;
    if (allowOutsideMap) return true;
    return isMapTabVisible()
      || document.getElementById("azWhatsappGroupModal")?.style.display === "flex"
      || document.getElementById("azTeamCommsModal")?.classList.contains("is-open");
  }

  function handleHardwarePttEvent(type, keyCode, opts) {
    const cfg = opts || {};
    const now = Date.now();
    if (cfg.source === "mediaSession") {
      if (now < _armSuppressUntilMs) return false;
      if (now - _lastHwKeyDispatchAt < 380) return true;
    }
    if (!tac.roomCode && !window.AzMeshCodec) {
      if (type === "down" || type === "toggle") showToast("Entre em uma sala do grupo para usar o PTT do fone.");
      return false;
    }
    if (!canTriggerHardwarePtt(Boolean(cfg.fromNative || cfg.source === "mediaSession" || isP2SupportedKeyCode(keyCode)))) {
      return false;
    }
    if (type === "down" || type === "up") {
      _lastHwKeyDispatchAt = now;
    }
    const txBusy = Boolean(tac.isRecordingPtt || tac._pttStarting);
    if (type === "toggle") {
      if (txBusy) {
        stopSelectedPtt();
        playP2RogerCue(false);
        showToast("PTT Fone P2: ENCERRADO", 1400);
      } else {
        startSelectedPtt();
        playP2RogerCue(true);
        showToast("PTT Fone P2: TRANSMITINDO (toque novamente p/ parar)", 1800);
      }
      armP2HeadsetSession();
      return true;
    }
    if (type === "down") {
      if (_hwPttActiveHoldKey !== null && !txBusy && (now - _hwPttDownAt > 1500)) {
        _hwPttActiveHoldKey = null;
      }
      if (_hwPttActiveHoldKey !== null) return true;
      _hwPttActiveHoldKey = keyCode;
      _hwPttDownAt = now;
      if (!txBusy) {
        _hwPttStartedOnPress = true;
        startSelectedPtt();
        playP2RogerCue(true);
      } else {
        _hwPttStartedOnPress = false;
        stopSelectedPtt();
        playP2RogerCue(false);
        showToast("PTT Fone P2: ENCERRADO", 1400);
      }
      armP2HeadsetSession();
      return true;
    }
    if (type === "up") {
      const heldMs = now - _hwPttDownAt;
      const startedHere = _hwPttStartedOnPress;
      _hwPttActiveHoldKey = null;
      _hwPttStartedOnPress = false;
      const activeNow = Boolean(tac.isRecordingPtt || tac._pttStarting);
      if (startedHere && heldMs >= 350 && activeNow) {
        stopSelectedPtt();
        playP2RogerCue(false);
        showToast("PTT Fone P2: TRANSMISSÃO ENCERRADA", 1400);
      } else if (startedHere && heldMs < 350 && activeNow && isP2SupportedKeyCode(keyCode)) {
        showToast("PTT Fone P2: TRANSMITINDO (toque novamente para encerrar)", 1800);
      }
      armP2HeadsetSession();
      return true;
    }
    return false;
  }

  window.addEventListener("az:hardware-ptt", function (ev) {
    const d = ev && ev.detail ? ev.detail : {};
    if (!d.type) return;
    handleHardwarePttEvent(d.type, Number(d.keyCode) || 79, { fromNative: true, source: d.source || "android-native" });
  });

  function isP2HeadsetKeyEvent(ev) {
    if (!ev) return false;
    const k = typeof ev.key === "string" ? ev.key : "";
    const code = typeof ev.code === "string" ? ev.code : "";
    const kc = Number(ev.keyCode || ev.which || 0);
    if (
      k === "HeadsetHook"
      || k === "MediaPlayPause"
      || k === "MediaPlay"
      || k === "MediaPause"
      || k === "MediaStop"
      || k === "MediaTrackNext"
      || k === "MediaTrackPrevious"
      || code === "MediaPlayPause"
      || code === "MediaPlay"
      || code === "MediaPause"
      || code === "MediaStop"
      || code === "MediaTrackNext"
      || code === "MediaTrackPrevious"
      || code === "HeadsetHook"
    ) {
      return true;
    }
    // Single printable characters (e.g. 'u'/'U' whose ASCII/DOM keyCode is 85,
    // 'o'/'O' = 79, 'v'/'V' = 86) must never trigger P2 headset PTT.
    if (k.length === 1) {
      return false;
    }
    // Keyboard letter codes (KeyU, KeyO, KeyV, etc.) must never trigger P2 headset PTT.
    if (code && !/^Media|^Headset/i.test(code)) {
      return false;
    }
    if (!k || k === "Unidentified" || k === "Dead") {
      return isP2SupportedKeyCode(kc);
    }
    return false;
  }

  document.addEventListener("keydown", function (ev) {
    const tag = (ev.target && ev.target.tagName) || "";
    const isP2 = isP2HeadsetKeyEvent(ev);
    if (!isP2 && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT")) return;
    if (isP2) {
      if (ev.repeat) return;
      if (handleHardwarePttEvent("down", Number(ev.keyCode) || 79, { fromNative: false })) {
        ev.preventDefault();
      }
      return;
    }
    if (ev.key === "AudioVolumeUp" || ev.key === "AudioVolumeDown") {
      if (canTriggerHardwarePtt(false)) {
        ev.preventDefault();
        if (!tac.isRecordingPtt && !tac._pttStarting) {
          startSelectedPtt();
          playP2RogerCue(true);
        }
      }
    }
  });
  document.addEventListener("keyup", function (ev) {
    if (isP2HeadsetKeyEvent(ev)) {
      if (handleHardwarePttEvent("up", Number(ev.keyCode) || 79, { fromNative: false })) {
        ev.preventDefault();
      }
      return;
    }
    if (ev.key === "AudioVolumeUp" || ev.key === "AudioVolumeDown") {
      if (tac.isRecordingPtt || tac._pttStarting) {
        stopSelectedPtt();
        playP2RogerCue(false);
      }
    }
  });

  if (typeof navigator !== "undefined" && navigator.mediaSession && typeof navigator.mediaSession.setActionHandler === "function") {
    ["play", "pause", "stop", "nexttrack", "previoustrack"].forEach(function (act) {
      try {
        navigator.mediaSession.setActionHandler(act, function () {
          handleHardwarePttEvent(act === "stop" ? "up" : "toggle", 85, { fromNative: false, source: "mediaSession" });
        });
      } catch (_) {}
    });
  }

  document.addEventListener("pointerdown", function () {
    if (tac.roomCode && !_p2ArmedOnce) {
      armP2HeadsetSession();
    }
  }, { passive: true });

  window.AzPttBridge = {
    handleHardwarePttEvent: handleHardwarePttEvent,
    isP2HeadsetKeyEvent: isP2HeadsetKeyEvent,
    armP2HeadsetSession: armP2HeadsetSession,
    isP2Armed: function () { return Boolean(_p2ArmedOnce || tac.roomCode); },
    resetHardwareHoldState: function () {
      _hwPttActiveHoldKey = null;
      _hwPttStartedOnPress = false;
    }
  };

  // Handlers do Modal de Detalhes de Traçado Articulado (Bloco 3)
  onClick("azCloseTraceDetailBtn", function () {
    const m = document.getElementById("azTraceDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingDetailTraceId = null;
  });

  onClick("azSaveTraceMetaBtn", function () {
    const trc = (tac.terrainTraces || []).find(function (t) { return t.id === tac.editingDetailTraceId; });
    if (!trc) return;
    const prevSnap = cloneTacData(trc);
    const meta = TERRAIN_TRACE_META[trc.kind] || TERRAIN_TRACE_META.beco;
    const lblVal = (document.getElementById("azTraceLabelInput")?.value || "").trim() || meta.prefix;
    const notesVal = (document.getElementById("azTraceNotesInput")?.value || "").trim();
    const tags = [];
    document.querySelectorAll("#azTraceTagsWrap .az-trace-tag-chip.is-active").forEach(function (btn) {
      const tg = btn.getAttribute("data-trc-tag");
      if (tg) tags.push(tg);
    });
    trc.label = lblVal;
    trc.notes = notesVal;
    trc.tags = tags;
    const pickedColEl = document.querySelector("#azTraceColorSwatches .az-draw-col-dot.is-active");
    if (pickedColEl) trc.color = pickedColEl.getAttribute("data-trc-col") || trc.color;
    const trcWidthInp = document.getElementById("azTraceWidthRange");
    if (trcWidthInp) trc.width = Math.max(3, Math.min(16, parseInt(trcWidthInp.value, 10) || trc.width || 5));
    trc.updatedAt = Date.now();
    trc.distanceM = calcTraceDistanceMeters(trc.coords);
    pushUndoAction({ type: "trace_edit", traceId: trc.id, prev: prevSnap, next: cloneTacData(trc) });
    renderTerrainTracesOnMaps(false);
    refreshLeftControls();
    const m = document.getElementById("azTraceDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingDetailTraceId = null;
    showToast(`${meta.prefix} atualizado (${trc.distanceM} m).`);
  });

  onClick("azEditTraceVerticesBtn", function () {
    const trc = (tac.terrainTraces || []).find(function (t) { return t.id === tac.editingDetailTraceId; });
    if (!trc) return;
    tac.activeTraceId = tac.activeTraceId === trc.id ? null : trc.id;
    const m = document.getElementById("azTraceDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingDetailTraceId = null;
    renderTerrainTracesOnMaps(true);
    if (tac.activeTraceId) {
      showToast("Arraste os vértices brancos ou pontos médios (+) para ajustar curvas. Duplo clique num vértice remove.");
    } else {
      showToast("Edição de vértices concluída.");
    }
  });

  onClick("azDeleteTraceBtn", function () {
    const idx = (tac.terrainTraces || []).findIndex(function (t) { return t.id === tac.editingDetailTraceId; });
    if (idx === -1) return;
    const removed = cloneTacData(tac.terrainTraces[idx]);
    if (window.AzTac && typeof window.AzTac.markTacItemDeleted === "function") {
      window.AzTac.markTacItemDeleted(removed.id);
    }
    tac.terrainTraces.splice(idx, 1);
    if (tac.activeTraceId === removed.id) tac.activeTraceId = null;
    pushUndoAction({ type: "del_traces", traces: [removed] });
    renderTerrainTracesOnMaps(false);
    refreshLeftControls();
    const m = document.getElementById("azTraceDetailModal");
    if (m) m.classList.remove("is-open");
    tac.editingDetailTraceId = null;
    showToast("Traçado removido (use DESFAZER para recuperar).");
  });


  // ==================== HUB COMUNICAÇÃO DA EQUIPE & CANAL DE ÁUDIO ====================
  function removeUidFromAudioChannel(uid, qra, opts) {
    if (!uid) return;
    const o = opts || {};
    if (!tac.audioBlockedUids) tac.audioBlockedUids = new Set();
    tac.audioBlockedUids.add(uid);
    if (tac.rtcPeers && tac.rtcPeers[uid]) {
      try { tac.rtcPeers[uid].close(); } catch (_) {}
      delete tac.rtcPeers[uid];
    }
    if (o.roomKick && tac.teammates && tac.teammates[uid]) {
      const m = tac.teammates[uid];
      if (Array.isArray(m.markers)) m.markers.forEach(function (mk) { try { mk.marker.remove(); } catch (_) {} });
      delete tac.teammates[uid];
    }
    if (tac.roomCode) broadcastPacket({ kind: "audio_kick", targetUid: uid, kicked: true, roomKick: Boolean(o.roomKick) });
    if (typeof renderTeamCommsModal === "function") renderTeamCommsModal();
    if (typeof window.AzTac?.renderOnlineMembersList === "function") window.AzTac.renderOnlineMembersList();
    syncWaGroupHeaderAndMembers();
    showToast(o.roomKick ? `${qra || "Operador"} removido do grupo.` : `${qra || "Operador"} removido do canal de áudio.`);
  }

  function restoreUidToAudioChannel(uid, qra) {
    if (!uid) return;
    if (tac.audioBlockedUids) tac.audioBlockedUids.delete(uid);
    if (tac.roomCode) broadcastPacket({ kind: "audio_kick", targetUid: uid, kicked: false });
    if (typeof renderTeamCommsModal === "function") renderTeamCommsModal();
    showToast(`${qra || "Operador"} readmitido no canal de áudio.`);
  }

  function renderTeamCommsModal() {
    const stEl = document.getElementById("azCommsStatusText");
    const cntEl = document.getElementById("azCommsOnlineCount");
    const qraInp = document.getElementById("azCommsQraInput");
    const rmInp = document.getElementById("azCommsRoomInput");
    const pttSel = document.getElementById("azCommsPttSelect");
    const muteBtn = document.getElementById("azCommsMuteBtn");
    const roster = document.getElementById("azCommsAudioRoster");
    const online = isLocalOnlineInRoom();
    if (stEl) {
      stEl.textContent = online ? `SALA ATIVA: ${tac.roomCode}` : "FORA DE SALA";
      stEl.style.color = online ? "#4ADE80" : "#F59E0B";
    }
    if (cntEl) cntEl.textContent = `${getRoomOnlineCount()} ONLINE`;
    if (qraInp) qraInp.value = tac.myQra || "";
    if (rmInp) rmInp.value = tac.roomCode || "";
    if (pttSel) pttSel.value = tac.pttEngine || "pcm_binary";
    if (muteBtn) {
      muteBtn.textContent = tac.audioMuted ? "ÁUDIO MUDO" : "ÁUDIO ATIVO";
      muteBtn.style.color = tac.audioMuted ? "#EF4444" : "#4ADE80";
    }
    ["azCommsLeaveBtn", "azCommsMuteBtn", "azCommsEnlaceBtn", "azCommsOpenGroupBtn", "azCommsPinnedPollBtn"].forEach(function (cid) {
      const el = document.getElementById(cid);
      if (el) el.style.display = online ? "" : "none";
    });
    if (roster) {
      const shapeFn = window.AzTac && typeof window.AzTac.buildOperatorShapeSvg === "function" ? window.AzTac.buildOperatorShapeSvg : null;
      const mates = Object.values(tac.teammates || {});
      if (mates.length === 0) {
        roster.innerHTML = `<div style="font-size:9px;color:#9E9A8F;background:#0D0D0D;border:1px solid #28271F;border-radius:7px;padding:8px;text-align:center;">${online ? "Você está na sala (1 online). Aguardando outros operadores." : "Entre em uma sala para gerenciar o canal de áudio da equipe."}</div>`;
      } else {
        roster.innerHTML = mates.map(function (m) {
          const blk = tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid);
          const hex = m.emergency ? "#EF4444" : getColorHex(m.colorId);
          const sSvg = shapeFn ? shapeFn(m.shape || "triangulo", hex, 14, 0, { emergency: Boolean(m.emergency) }) : `<span style="width:9px;height:9px;border-radius:50%;background:${hex};flex-shrink:0;"></span>`;
          const subTxt = (m.subroomName && m.subroomId !== "geral") ? ` • ${m.subroomName}` : "";
          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;background:#0D0D0D;border:1px solid ${blk ? "#7F1D1D" : (m.emergency ? "#EF4444" : "#28271F")};border-radius:7px;padding:6px 8px;">
            <div style="display:flex;align-items:center;gap:6px;min-width:0;">
              ${sSvg}
              <div style="min-width:0;">
                <div style="font-size:9.5px;font-weight:900;color:#FFFFFF;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${(m.qra || "ALIADO").replace(/</g, "&lt;")}${subTxt ? `<span style="color:#C5A869;">${subTxt.replace(/</g, "&lt;")}</span>` : ""}</div>
                <div style="font-size:7.5px;font-weight:800;color:${blk ? "#FCA5A5" : (m.emergency ? "#EF4444" : "#4ADE80")};">${blk ? "REMOVIDO DO ÁUDIO" : (m.emergency ? "PRIORIDADE SOCORRO" : "NO CANAL DE ÁUDIO")}</div>
              </div>
            </div>
            <button type="button" class="az-atak-tool-btn ${blk ? "is-active" : "is-danger"}" data-comms-audio-uid="${m.uid}" style="height:24px !important;padding:0 7px !important;font-size:8px !important;flex-shrink:0;">${blk ? "READMITIR" : "REMOVER ÁUDIO"}</button>
          </div>`;
        }).join("");
        roster.querySelectorAll("[data-comms-audio-uid]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const uid = btn.getAttribute("data-comms-audio-uid");
            const m = tac.teammates[uid];
            if (!m) return;
            if (tac.audioBlockedUids && tac.audioBlockedUids.has(uid)) restoreUidToAudioChannel(uid, m.qra);
            else removeUidFromAudioChannel(uid, m.qra);
          });
        });
      }
    }
    renderAllTeamColorSwatches();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.syncSubroomWidgets === "function") {
      window.AzTeamPanel.syncSubroomWidgets();
    }
  }

  function openTeamCommsModal() {
    const cm = document.getElementById("azTeamCommsModal");
    if (cm) cm.classList.add("is-open");
    renderTeamCommsModal();
  }

  onClick("azCloseTeamCommsBtn", function () {
    document.getElementById("azTeamCommsModal").classList.remove("is-open");
  });
  onClick("azCommsJoinBtn", function () {
    unlockAudioOutput();
    const qra = (document.getElementById("azCommsQraInput")?.value || "").trim().toUpperCase();
    const room = (document.getElementById("azCommsRoomInput")?.value || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const pass = (document.getElementById("azCommsRoomPassInput")?.value || "").trim();
    if (window.AzOperatorAccountIdentity && typeof window.AzOperatorAccountIdentity.assignAutoRoomColor === "function") {
        const autoCol = window.AzOperatorAccountIdentity.assignAutoRoomColor(tac.myId, room, tac.teammates);
        if (window.AzTac && typeof window.AzTac.setSelfMarkerColor === "function") { try { window.AzTac.setSelfMarkerColor(autoCol); } catch (_) {} }
      }
      if (window.AzTac && typeof window.AzTac.verifyAndJoinRoom === "function") {
      const res = window.AzTac.verifyAndJoinRoom({ qra: qra, room: room, password: pass });
      if (!res || !res.ok) return;
    }
    if (room && window.AzTransport && typeof window.AzTransport.joinRoomChannel === "function") {
      window.AzTransport.joinRoomChannel(room);
      if (typeof window.AzTransport.flushRoomOutbox === "function") window.AzTransport.flushRoomOutbox();
    }
    renderTeamCommsModal();
  });
  const commsPttSel = document.getElementById("azCommsPttSelect");
  if (commsPttSel) {
    commsPttSel.addEventListener("change", function () {
      tac.pttEngine = this.value;
      localStorage.setItem("az_tac_ptt_engine", tac.pttEngine);
      const dockSel = document.getElementById("azPttEngineSelect");
      if (dockSel) dockSel.value = tac.pttEngine;
      showToast("Motor de áudio atualizado.");
    });
  }
  onClick("azCommsMuteBtn", function () {
    tac.audioMuted = !tac.audioMuted;
    const dockMute = document.getElementById("azMuteAudioBtn");
    if (dockMute) {
      dockMute.textContent = tac.audioMuted ? "ÁUDIO MUDO" : "ÁUDIO ATIVO";
      dockMute.style.color = tac.audioMuted ? "#EF4444" : "#4ADE80";
    }
    renderTeamCommsModal();
  });
  onClick("azCommsEnlaceBtn", function () {
    document.getElementById("azTeamCommsModal").classList.remove("is-open");
    runEnlaceTest();
  });
  onClick("azCommsOpenGroupBtn", function () {
    const teamModal = document.getElementById("azTeamCommsModal");
    if (teamModal) teamModal.classList.remove("is-open");
    openWaGroupModalNow();
    const waModal = document.getElementById("azWhatsappGroupModal");
    if (waModal) waModal.classList.remove("is-halfscreen");
    const toggleBtn = document.getElementById("azWaToggleFullBtn");
    if (toggleBtn) toggleBtn.textContent = "MEIA TELA";
  });
  onClick("azCommsPinnedPollBtn", function () {
    document.getElementById("azTeamCommsModal").classList.remove("is-open");
    openPinnedComposerModal();
  });
  function buildRoomInviteText() {
    const rm = tac.roomCode || "AZIMUTE";
    const base = (typeof location !== "undefined" && location.origin && location.origin !== "null")
      ? location.origin
      : "https://2CIA-cloud.github.io/AZIMUTE-3.0.1-/";
    return `Convite AZIMUTE — Entre na sala ${rm} com sua conta em ${base}`;
  }

  onClick("azWaSendInviteBtn", function () {
    const txt = buildRoomInviteText();
    const rm = tac.roomCode || "AZIMUTE";
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      navigator.share({ title: "Convite Sala " + rm, text: txt }).catch(function () {});
    } else if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(txt).catch(function () {});
    }
    showToast(`Convite da sala ${rm} copiado/enviado.`);
  });

  onClick("azWaAddMemberBtn", function () {
    const picker = document.getElementById("azWaMemberPickerBox");
    if (!picker) return;
    const opening = picker.style.display === "none" || picker.getAttribute("data-mode") !== "add";
    if (!opening) { picker.style.display = "none"; return; }
    picker.setAttribute("data-mode", "add");
    picker.style.display = "flex";
    const netList = (window.AzOperatorAccount && typeof window.AzOperatorAccount.readRecurrentRoster === "function")
      ? window.AzOperatorAccount.readRecurrentRoster()
      : [];
    const authUsers = (window.AzAuth && typeof window.AzAuth.getRegisteredUsers === "function")
      ? window.AzAuth.getRegisteredUsers("AUTORIZADO")
      : [];
    const combined = new Map();
    netList.forEach(function (op) { combined.set(op.policeNumber || op.indicativo, op); });
    authUsers.forEach(function (u) {
      if (u && !combined.has(u.policeNumber || u.name)) {
        combined.set(u.policeNumber || u.name, { policeNumber: u.policeNumber, indicativo: u.qra || u.name, platoonUnit: "" });
      }
    });
    const candidates = Array.from(combined.values()).slice(0, 10);
    picker.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:10px;font-weight:900;color:#C5A869;">ADICIONAR / CONVIDAR MEMBRO</span><button type="button" id="azWaPickerCloseBtn" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">✕</button></div>` +
      `<div style="display:flex;gap:5px;"><input id="azWaAddPolInp" type="text" class="az-team-input" placeholder="Buscar N. de Policia ou Indicativo..." style="flex:1;"><button type="button" id="azWaAddInviteBtn" class="az-atak-tool-btn is-active">Convidar</button></div>` +
      `<div id="azWaAddCandidates" style="display:flex;flex-wrap:wrap;gap:4px;">` +
        (candidates.length ? candidates.map(function (c) {
          return `<button type="button" class="az-qra-chip" data-add-pol="${escapeChatHtml(c.policeNumber || c.indicativo)}">+ ${escapeChatHtml(c.indicativo || c.policeNumber)}</button>`;
        }).join("") : `<span style="font-size:10px;color:#9CA3AF;">Nenhum perfil salvo. Use Enviar Convite ou busque pelo N. de Policia.</span>`) +
      `</div>`;
    picker.querySelector("#azWaPickerCloseBtn")?.addEventListener("click", function () { picker.style.display = "none"; });
    const getActiveRoomPass = function () {
      return String(
        document.getElementById("azWaRoomPassInput")?.value ||
        document.getElementById("azDockRoomPassInput")?.value ||
        document.getElementById("azCommsRoomPassInput")?.value ||
        sessionStorage.getItem("az_tac_room_pass_session") || ""
      ).trim();
    };
    picker.querySelector("#azWaAddInviteBtn")?.addEventListener("click", function () {
      const target = (picker.querySelector("#azWaAddPolInp")?.value || "").trim();
      const inv = buildRoomInviteText() + (target ? ` (Operador: ${target})` : "");
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(inv).catch(function () {});
      }
      let sentLive = false;
      if (target && window.AzOperatorAccount) {
        if (typeof window.AzOperatorAccount.connectExistingOperatorProfile === "function") window.AzOperatorAccount.connectExistingOperatorProfile(target);
        if (typeof window.AzOperatorAccount.publishRoomInvite === "function") {
          sentLive = window.AzOperatorAccount.publishRoomInvite(target, { roomCode: tac.roomCode, password: getActiveRoomPass(), fromQra: tac.myQra });
        }
      }
      showToast(target ? (sentLive ? `Convite enviado em tempo real para ${target} (Sala ${tac.roomCode || ""}).` : `Convite preparado para ${target}.`) : "Convite da sala copiado.");
      picker.style.display = "none";
    });
    picker.querySelectorAll("[data-add-pol]").forEach(function (b) {
      b.addEventListener("click", function () {
        const who = b.getAttribute("data-add-pol");
        const inv = buildRoomInviteText() + ` (Para: ${who})`;
        if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(inv).catch(function () {});
        }
        let sentLive = false;
        if (who && window.AzOperatorAccount && typeof window.AzOperatorAccount.publishRoomInvite === "function") {
          sentLive = window.AzOperatorAccount.publishRoomInvite(who, { roomCode: tac.roomCode, password: getActiveRoomPass(), fromQra: tac.myQra });
        }
        showToast(sentLive ? `Convite enviado em tempo real para ${who} (Sala ${tac.roomCode || ""}).` : `Convite copiado para ${who}.`);
        picker.style.display = "none";
      });
    });
  });

  onClick("azWaRemoveMemberBtn", function () {
    const picker = document.getElementById("azWaMemberPickerBox");
    if (!picker) return;
    const opening = picker.style.display === "none" || picker.getAttribute("data-mode") !== "remove";
    if (!opening) { picker.style.display = "none"; return; }
    picker.setAttribute("data-mode", "remove");
    picker.style.display = "flex";
    const mates = Object.values(tac.teammates || {});
    picker.innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:10px;font-weight:900;color:#FCA5A5;">REMOVER MEMBRO DA SALA</span><button type="button" id="azWaPickerCloseBtn" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">✕</button></div>` +
      (mates.length ? `<div style="display:flex;flex-wrap:wrap;gap:5px;">${mates.map(function (m) {
        return `<button type="button" class="az-atak-tool-btn is-danger" data-rem-uid="${escapeChatHtml(m.uid)}" style="height:30px !important;padding:0 9px !important;font-size:9.5px !important;">Remover ${escapeChatHtml(m.qra || "Operador")}</button>`;
      }).join("")}</div>` : `<span style="font-size:10px;color:#9CA3AF;">Nenhum outro membro conectado nesta sala no momento.</span>`);
    picker.querySelector("#azWaPickerCloseBtn")?.addEventListener("click", function () { picker.style.display = "none"; });
    picker.querySelectorAll("[data-rem-uid]").forEach(function (b) {
      b.addEventListener("click", function () {
        const uid = b.getAttribute("data-rem-uid");
        const m = tac.teammates && tac.teammates[uid];
        if (m) removeUidFromAudioChannel(uid, m.qra, { roomKick: true });
        picker.style.display = "none";
      });
    });
  });

  onClick("azCommsLeaveBtn", function () {
    document.getElementById("azTeamCommsModal").classList.remove("is-open");
    const endBtn = document.getElementById("azEndSessionBtn");
    if (endBtn) endBtn.click();
  });

  const initMyHex = getColorHex(tac.myColorId);
  localStorage.setItem("az_geo_arrow_color", initMyHex);
  if (typeof window.azimuteApplyMyArrowColor === "function") window.azimuteApplyMyArrowColor(initMyHex);
  if (typeof renderAllTeamColorSwatches === "function") renderAllTeamColorSwatches();
  const redeSpan = document.getElementById("statusBarRedeText");
  if (redeSpan && typeof MutationObserver !== "undefined") {
    new MutationObserver(function () { updateHud(); }).observe(redeSpan, { childList: true, characterData: true, subtree: true });
  }
  if (tac.roomCode) {
    loadWaHistoryForRoom(tac.roomCode);
  }
  updateNotificationBadgesUi();
  if (window.__azPendingOpenGroupChat) {
    window.__azPendingOpenGroupChat = false;
    setTimeout(openWaGroupModalNow, 150);
  }
  if (tac.roomCode && tac.myQra) connectLiveRoom();
  scanAndCaptureExistingMaps();
  updateHud();
  if (typeof syncSinglePttMode === "function") syncSinglePttMode();
  monitorGps();
  const _hudSyncTimer = setInterval(function () {
    const isHidden = typeof document !== "undefined" && document.hidden;
    if (isHidden && !tac.roomCode && !window.AzMeshCodec) return;
    if (!isHidden) {
      if (tac.maps.length === 0) scanAndCaptureExistingMaps();
      updateHud();
    }
    if (tac.roomCode) syncWaGroupHeaderAndMembers();
  }, 3500);
  if (_hudSyncTimer && typeof _hudSyncTimer.unref === "function") _hudSyncTimer.unref();

  window._azRenderAllTeamColorSwatches = renderAllTeamColorSwatches;
  window._azSyncWaGroupHeaderAndMembers = syncWaGroupHeaderAndMembers;
  window._azOpenTeamCommsModal = openTeamCommsModal;
  (function _initRadioAprsHybridBridge() {
    const bridgedKeys = new Map();
    let last4gToRfBySender = new Map();

    function markBridged(key) {
      if (!key) return false;
      const now = Date.now();
      if (bridgedKeys.has(key) && (now - bridgedKeys.get(key) < 300000)) return true;
      bridgedKeys.set(key, now);
      if (bridgedKeys.size > 400) {
        bridgedKeys.forEach(function (ts, k) { if (now - ts > 300000) bridgedKeys.delete(k); });
      }
      return false;
    }

    function is4gAvailable() {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
      if (typeof Az.isLocalNetworkOffline === "function" && Az.isLocalNetworkOffline()) return false;
      return Boolean(tac && tac.roomCode);
    }

    function onRadioMeshPacket(rfPkt) {
      if (!rfPkt || !Number.isFinite(rfPkt.lat) || !Number.isFinite(rfPkt.lng)) return;
      if (markBridged("rx:" + rfPkt.dedupKey)) return;

      let roomPkt = null;
      if (rfPkt.eventType === "REAGRUPAR") {
        roomPkt = {
          kind: "reagrupar",
          id: "rf_reagr_" + rfPkt.senderHash + "_" + rfPkt.tsSec16,
          uid: rfPkt.senderId,
          ownerUid: rfPkt.senderId,
          qra: rfPkt.qra,
          colorId: rfPkt.colorId,
          lat: rfPkt.lat,
          lng: rfPkt.lng,
          radiusM: 1000,
          active: true,
          ts: rfPkt.ts,
          _viaRadioAprsK1: true,
          rfDedupKey: rfPkt.dedupKey
        };
      } else if (rfPkt.eventType === "PONTO_FUTURO") {
        roomPkt = {
          kind: "pin",
          uid: rfPkt.senderId,
          qra: rfPkt.qra,
          ts: rfPkt.ts,
          _viaRadioAprsK1: true,
          rfDedupKey: rfPkt.dedupKey,
          pin: {
            id: "rf_pf_" + rfPkt.senderHash + "_" + rfPkt.seq,
            name: "Ponto futuro",
            category: "ponto_futuro",
            colorId: rfPkt.colorId,
            lat: rfPkt.lat,
            lng: rfPkt.lng,
            ownerUid: rfPkt.senderId,
            qra: rfPkt.qra,
            ts: rfPkt.ts
          }
        };
      } else {
        roomPkt = {
          kind: "pos",
          uid: rfPkt.senderId,
          qra: rfPkt.qra,
          colorId: rfPkt.colorId,
          lat: rfPkt.lat,
          lng: rfPkt.lng,
          speed: (rfPkt.speedKmh || 0) / 3.6,
          heading: rfPkt.heading || 0,
          ts: rfPkt.ts,
          _viaRadioAprsK1: true,
          rfDedupKey: rfPkt.dedupKey
        };
      }

      // 1) Injeta localmente no mapa/equipe (100% off-grid sem internet, inclusive em segundo plano)
      try {
        if (typeof Az.handleIncomingPacket === "function") Az.handleIncomingPacket(roomPkt);
        else if (typeof Az.onIncomingPacket === "function") Az.onIncomingPacket(roomPkt);
      } catch (_) {}

      if (rfPkt.eventType === "PONTO_FUTURO" && window.AzTacPontoFuturo && typeof window.AzTacPontoFuturo.handlePacket === "function") {
        try {
          window.AzTacPontoFuturo.handlePacket({
            kind: "ponto_futuro",
            id: "rf_pf_" + rfPkt.senderHash + "_" + rfPkt.seq,
            ownerUid: rfPkt.senderId,
            qra: rfPkt.qra,
            colorId: rfPkt.colorId,
            lat: rfPkt.lat,
            lng: rfPkt.lng,
            viaMesh: true,
            ts: rfPkt.ts
          });
        } catch (_) {}
      }

      if (rfPkt.eventType === "REAGRUPAR" && typeof document !== "undefined" && document.hidden) {
        if (window.AzNotificationHub && typeof window.AzNotificationHub.playUrgentAlert === "function") {
          try {
            window.AzNotificationHub.playUrgentAlert({
              id: roomPkt.id,
              alertKind: "REAGRUPAR",
              qra: rfPkt.qra || "EQUIPE",
              roomCode: (tac && tac.roomCode) || "RADIO-MESH",
              lat: rfPkt.lat,
              lng: rfPkt.lng,
              text: "REAGRUPAR via Radio AFSK — gere a rota ate o ponto."
            });
          } catch (_) {}
        }
      }

      if (window.AzRuntime && window.AzRuntime.events && typeof window.AzRuntime.events.emit === "function") {
        try { window.AzRuntime.events.emit("mesh:packet_rx", rfPkt); } catch (_) {}
      }

      // 2) Ponte Radio -> 4G quando houver internet e sala ativa; se offline com sala, fila para reconciliacao
      if (is4gAvailable() && is4gSocketReady() && typeof broadcastPacket === "function") {
        try {
          broadcastPacket(Object.assign({}, roomPkt, { bridgedFromRadio: true }));
        } catch (_) {}
      } else if (tac && tac.roomCode) {
        enqueueCommsBgPacket(Object.assign({}, roomPkt, { bridgedFromRadio: true }));
      }
    }

    const COMMS_BG_OUTBOX_KEY = "az_comms_bg_outbox_v1";
    let _codecAttached = false;
    let _reconcileRetryTimer = null;

    function is4gSocketReady() {
      return Boolean(tac && tac.ws && tac.ws.readyState === 1);
    }

    function readCommsBgOutbox() {
      try {
        if (typeof localStorage === "undefined") return [];
        const arr = JSON.parse(localStorage.getItem(COMMS_BG_OUTBOX_KEY) || "[]");
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    function writeCommsBgOutbox(items) {
      try {
        if (typeof localStorage === "undefined") return;
        localStorage.setItem(COMMS_BG_OUTBOX_KEY, JSON.stringify((items || []).slice(-64)));
      } catch (_) {}
    }

    function enqueueCommsBgPacket(pkt) {
      if (!pkt || typeof pkt !== "object") return false;
      const k = String(pkt.kind || "").toLowerCase();
      const trackable = k === "reagrupar" || k === "reagrupar_cancel" || k === "reagrupar_ack" ||
                        k === "ponto_futuro" || k === "ponto_futuro_convergir" || k === "ponto_futuro_cancel" ||
                        k === "emergency_sos" || k === "pin" || k === "pos";
      if (!trackable) return false;
      const list = readCommsBgOutbox();
      const sender = String(pkt.uid || pkt.ownerUid || (tac && tac.myId) || "local");
      let filtered = list;
      if (k === "pos") {
        filtered = list.filter(function (it) {
          return !(String(it.kind || "").toLowerCase() === "pos" && String(it.uid || it.ownerUid || "local") === sender);
        });
      } else if (pkt.id) {
        filtered = list.filter(function (it) { return it.id !== pkt.id; });
      }
      filtered.push(Object.assign({}, pkt, { _queuedAt: Date.now() }));
      writeCommsBgOutbox(filtered);
      return true;
    }

    function flushCommsBgOutbox() {
      const queue = readCommsBgOutbox();
      if (!queue.length) return { flushed: 0, remaining: 0 };
      if (!is4gAvailable() || !is4gSocketReady() || typeof Az.broadcastPacket !== "function") {
        return { flushed: 0, remaining: queue.length, deferred: true };
      }
      const now = Date.now();
      let sent = 0;
      const remaining = [];
      for (let i = 0; i < queue.length; i++) {
        const pkt = queue[i];
        if (!pkt || (now - (Number(pkt.ts || pkt._queuedAt) || now) > 7200000)) continue;
        try {
          const ok = Az.broadcastPacket(Object.assign({}, pkt, { _fromBgReconcile: true }));
          if (ok) sent++;
          else remaining.push(pkt);
        } catch (_) {
          remaining.push(pkt);
        }
      }
      writeCommsBgOutbox(remaining);
      return { flushed: sent, remaining: remaining.length };
    }

    function bridge4gPacketToRadio(pkt) {
      if (!pkt || pkt._viaRadioAprsK1 || pkt.bridgedFromRadio) return;
      if (!window.AzMeshCodec || typeof window.AzMeshCodec.transmitPacket !== "function") return;
      const k = String(pkt.kind || "").toLowerCase();
      if (k !== "pos" && k !== "reagrupar" && k !== "pin" && k !== "ponto_futuro" && k !== "ponto_futuro_convergir") return;

      const target = (k === "pin" && pkt.pin) ? pkt.pin : pkt;
      const lat = Number(target.lat);
      const lng = Number(target.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const sender = String(pkt.uid || target.ownerUid || (tac && tac.myId) || "OPR");
      const now = Date.now();
      if (k === "pos") {
        const lastAt = last4gToRfBySender.get(sender) || 0;
        if (now - lastAt < 8000) return; // controla ocupacao do Canal B
        last4gToRfBySender.set(sender, now);
      }
      const evType = k === "reagrupar"
        ? "REAGRUPAR"
        : ((k === "pin" || k === "ponto_futuro" || k === "ponto_futuro_convergir") ? "PONTO_FUTURO" : "POS");
      try {
        window.AzMeshCodec.transmitPacket({
          eventType: evType,
          senderId: sender,
          qra: pkt.qra || target.qra || (tac && tac.myQra) || "OPR",
          colorId: pkt.colorId || target.colorId || (tac && tac.myColorId) || "gold",
          lat: lat,
          lng: lng,
          speedKmh: Number.isFinite(pkt.speed) ? (pkt.speed * 3.6) : 0,
          heading: Number(pkt.heading) || 0,
          ts: pkt.ts || now,
          ttl: 2
        });
      } catch (_) {}
    }

    function attachCodec() {
      if (!window.AzMeshCodec) return false;
      if (tac && tac.myId && typeof window.AzMeshCodec.setLocalIdentity === "function") {
        window.AzMeshCodec.setLocalIdentity(tac.myId);
      }
      if (!_codecAttached && typeof window.AzMeshCodec.onPacket === "function") {
        window.AzMeshCodec.onPacket(onRadioMeshPacket);
        _codecAttached = true;
      }
      return true;
    }

    if (!attachCodec()) {
      const _attachTimer = setTimeout(attachCodec, 600);
      if (_attachTimer && typeof _attachTimer.unref === "function") _attachTimer.unref();
    }

    // Intercepta broadcastPacket e handleIncomingPacket da sala 4G para ponte 4G <-> Radio e fila em segundo plano
    if (Az && typeof Az.broadcastPacket === "function" && !Az.broadcastPacket._azRfWrapped) {
      const origBp = Az.broadcastPacket;
      const wrappedBp = function (pkt, opts) {
        let r = false;
        try { r = origBp.apply(this, arguments); } catch (_) {}
        if (!pkt || !pkt._fromBgReconcile) {
          bridge4gPacketToRadio(pkt);
          if (!r && pkt && !pkt._fromBgReconcile && !is4gSocketReady()) {
            enqueueCommsBgPacket(pkt);
          }
        }
        return r;
      };
      wrappedBp._azRfWrapped = true;
      Az.broadcastPacket = wrappedBp;
    }
    if (Az && typeof Az.handleIncomingPacket === "function" && !Az.handleIncomingPacket._azRfWrapped) {
      const origIn = Az.handleIncomingPacket;
      const wrappedIn = function (pkt) {
        const r = origIn.apply(this, arguments);
        if (pkt && !pkt._viaRadioAprsK1 && !pkt.bridgedFromRadio) {
          bridge4gPacketToRadio(pkt);
        }
        return r;
      };
      wrappedIn._azRfWrapped = true;
      Az.handleIncomingPacket = wrappedIn;
    }

    function getCommsHybridLinkState() {
      const netUp = typeof navigator === "undefined" ? true : (navigator.onLine !== false);
      const localOff = typeof Az.isLocalNetworkOffline === "function" ? Boolean(Az.isLocalNetworkOffline()) : !netUp;
      const wsUp = !localOff && is4gSocketReady();
      const rfUp = Boolean(window.AzMeshCodec);
      return {
        online4g: wsUp,
        networkPresent: netUp && !localOff,
        radioMeshReady: rfUp,
        offGrid: !netUp || localOff,
        pendingCommsOutbox: readCommsBgOutbox().length,
        reagruparActive: Boolean(tac && tac.reagrupar && tac.reagrupar.active)
      };
    }

    function ensureBackgroundAudioAndRadioContinuity() {
      attachCodec();
      const shouldKeepAlive = Boolean((tac && tac.roomCode) || window.AzMeshCodec || (tac && tac.reagrupar && tac.reagrupar.active));
      if (shouldKeepAlive && window.AzNotificationHub && typeof window.AzNotificationHub.keepAudioBusAlive === "function") {
        window.AzNotificationHub.keepAudioBusAlive(true);
      }
      if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.keepAwake === "function" && shouldKeepAlive) {
        window.AzNexos.native.keepAwake(true).catch(function () {});
      }
    }

    function reconcileCommsAndAlerts(reason) {
      attachCodec();
      const state = getCommsHybridLinkState();
      if (window.AzNotificationHub && typeof window.AzNotificationHub.reconcilePendingAlerts === "function") {
        try { window.AzNotificationHub.reconcilePendingAlerts(reason || "comms_reconcile"); } catch (_) {}
      }
      if (window.AzNexos && window.AzNexos.sync && typeof window.AzNexos.sync.reconcile === "function") {
        try { window.AzNexos.sync.reconcile(reason || "comms_reconcile").catch(function () {}); } catch (_) {}
      }
      if (tac && tac.reagrupar && tac.reagrupar.active && !tac.reagrupar.ackedByMe) {
        if (Date.now() - (tac.reagrupar.ts || 0) <= 2700000) {
          if (typeof window.azimuteRepublishNow === "function") {
            try { window.azimuteRepublishNow("reconcile_reagrupar"); } catch (_) {}
          }
        }
      }
      let drainRes = { flushed: 0, remaining: state.pendingCommsOutbox };
      if (!state.offGrid && tac && tac.roomCode) {
        if (state.online4g) {
          drainRes = flushCommsBgOutbox();
        } else {
          if (typeof Az.connectLiveRoom === "function") {
            try { Az.connectLiveRoom(); } catch (_) {}
          }
          if (!_reconcileRetryTimer && state.pendingCommsOutbox > 0) {
            _reconcileRetryTimer = setTimeout(function () {
              _reconcileRetryTimer = null;
              flushCommsBgOutbox();
            }, 1800);
            if (_reconcileRetryTimer && typeof _reconcileRetryTimer.unref === "function") _reconcileRetryTimer.unref();
          }
        }
      }
      if (typeof document === "undefined" || !document.hidden) {
        if (tac && tac.roomCode) syncWaGroupHeaderAndMembers();
        if (typeof syncSinglePttMode === "function") syncSinglePttMode();
      }
      return {
        ok: true,
        reason: String(reason || "reconcile"),
        link: getCommsHybridLinkState(),
        flushed: drainRes.flushed || 0,
        remaining: drainRes.remaining || 0
      };
    }

    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", function () {
        if (document.hidden) ensureBackgroundAudioAndRadioContinuity();
        else reconcileCommsAndAlerts("visibility_visible");
      });
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("online", function () { reconcileCommsAndAlerts("network_online"); });
      window.addEventListener("az:app-resume", function (ev) {
        reconcileCommsAndAlerts((ev && ev.detail && ev.detail.reason) || "app_resume");
      });
    }
    if (window.AzRuntime && window.AzRuntime.events && typeof window.AzRuntime.events.on === "function") {
      window.AzRuntime.events.on("runtime:background_enter", ensureBackgroundAudioAndRadioContinuity);
      window.AzRuntime.events.on("runtime:background_tick", function () {
        attachCodec();
        if (!window.AzMeshCodec || (tac && (tac.isRecordingPtt || tac._pttStarting))) return;
        const q = readCommsBgOutbox();
        const crit = q.find(function (p) { return p && !p._bgRfReplayed && (p.kind === "reagrupar" || p.kind === "ponto_futuro_convergir"); });
        if (crit) {
          crit._bgRfReplayed = true;
          writeCommsBgOutbox(q);
          bridge4gPacketToRadio(crit);
        }
      });
      window.AzRuntime.events.on("runtime:foreground_reconcile", function (ev) {
        reconcileCommsAndAlerts((ev && ev.reason) || "runtime_reconcile");
      });
    }

    // Beacon periodico off-grid no Canal B quando frequencia e PTT estiverem livres (25s), ativo inclusive com tela bloqueada
    const _rfBeaconTimer = setInterval(function () {
      attachCodec();
      if (!window.AzMeshCodec || (tac && (tac.isRecordingPtt || tac._pttStarting))) return;
      const st = window.AzMeshCodec.getStats ? window.AzMeshCodec.getStats() : null;
      if (st && st.pttVoiceBusy) return;
      const payload = buildLocalMeshPosPayload("POS");
      if (payload) window.AzMeshCodec.transmitPacket(payload);
    }, 25000);
    if (_rfBeaconTimer && typeof _rfBeaconTimer.unref === "function") _rfBeaconTimer.unref();

    window._azCommsReconcile = reconcileCommsAndAlerts;
    window._azCommsFlushBgOutbox = flushCommsBgOutbox;
    window._azCommsReadBgOutbox = readCommsBgOutbox;
    window._azCommsGetHybridLinkState = getCommsHybridLinkState;
  })();
  if (typeof document !== "undefined") {
    const _waNativeInp = document.getElementById("azWaMsgInput");
    if (_waNativeInp && typeof window.azBindNativeAutocorrectInput === "function") {
      window.azBindNativeAutocorrectInput(_waNativeInp);
    }
  }
  window.AzGroupComms = {
    markSpecificMessageRead: function (msgId, senderUid) {
      if (!msgId) return false;
      updateWaMsgStatus(msgId, "read");
      if (tac && tac.roomCode && typeof broadcastPacket === "function") {
        broadcastPacket({ kind: "msg_read", msgIds: [msgId], targetUid: senderUid || "", readerQra: tac.myQra || "OPERADOR", readAt: Date.now() });
      }
      return true;
    },
    getHistory: function () { return waChatHistory.slice(); },
    getUnreadCount: function () { return unreadGroupMsgs.length; },
    markAllRead: markAllGroupMessagesRead,
    openGroupModal: openWaGroupModalNow,
    sendText: sendWaGroupText,
    sendPhotoDataUrl: sendWaPhotoDataUrl,
    renderWaStatusTicksSvg: renderWaStatusTicksSvg,
    updateWaMsgStatus: updateWaMsgStatus,
    reconcile: function (reason) { return typeof window._azCommsReconcile === "function" ? window._azCommsReconcile(reason) : null; },
    flushBgOutbox: function () { return typeof window._azCommsFlushBgOutbox === "function" ? window._azCommsFlushBgOutbox() : { flushed: 0, remaining: 0 }; },
    getBgOutbox: function () { return typeof window._azCommsReadBgOutbox === "function" ? window._azCommsReadBgOutbox() : []; },
    getLinkState: function () { return typeof window._azCommsGetHybridLinkState === "function" ? window._azCommsGetHybridLinkState() : null; }
  };

  /* ---------- K9 TERRESTRE TEMPO REAL, REAGRUPAR CONVERGENTE E ROTAS COMPARTILHADAS ---------- */
  (function initRealtimeK9ReagruparAndSharedRoutes() {
    if (typeof window === "undefined") return;

    function resolveCreatorColorHex() {
      try {
        const ls = typeof localStorage !== "undefined" ? localStorage.getItem("az_geo_arrow_color") : "";
        if (ls && /^#[0-9A-Fa-f]{6}$/.test(ls.trim())) return ls.trim();
      } catch (_) {}
      const c = (tac && tac.myColorId && typeof getColorHex === "function") ? getColorHex(tac.myColorId) : "";
      return /^#[0-9A-Fa-f]{6}$/.test(String(c || "").trim()) ? String(c).trim() : "#C5A869";
    }

    function resolveCreatorName() {
      return (tac && tac.myQra) || (typeof localStorage !== "undefined" && localStorage.getItem("az_tac_my_qra")) || "EQUIPE";
    }

    function haversineDistM(lat1, lng1, lat2, lng2) {
      const R = 6371000;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLng = ((lng2 - lng1) * Math.PI) / 180;
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function formatDistShort(m) {
      if (!Number.isFinite(m)) return "--";
      return m >= 1000 ? ((m / 1000).toFixed(2).replace(".", ",") + " km") : (Math.round(m) + " m");
    }

    /* --- 1. K9 TERRESTRE EM TEMPO REAL (OSRM FOOT + DEBOUNCE 3.5S + > 5M) --- */
    let _k9DebounceTimer = null;
    let _k9LastOrig = null;
    let _k9LastTargetsSig = "";
    let _k9Busy = false;
    let _k9SharedTargetMarkers = [];

    async function fetchK9FootOsrm(origLat, origLng, destLat, destLng) {
      const url = `https://router.project-osrm.org/route/v1/foot/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`;
      try {
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        const tId = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 7000) : null;
        const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (tId) clearTimeout(tId);
        if (res && res.ok) {
          const data = await res.json();
          const rt = data && Array.isArray(data.routes) ? data.routes[0] : null;
          if (rt && rt.geometry && Array.isArray(rt.geometry.coordinates) && rt.geometry.coordinates.length >= 2) {
            return {
              coordsLngLat: rt.geometry.coordinates,
              distanceM: Math.max(1, Math.round(Number(rt.distance) || haversineDistM(origLat, origLng, destLat, destLng)))
            };
          }
        }
      } catch (_) {}
      return {
        coordsLngLat: [[origLng, origLat], [destLng, destLat]],
        distanceM: Math.max(1, Math.round(haversineDistM(origLat, origLng, destLat, destLng)))
      };
    }

    function renderDiscreetK9Pill(creatorName, targetName, distText, colorHex, canStop) {
      if (typeof document === "undefined") return;
      let pill = document.getElementById("azK9DiscreetPill");
      if (!creatorName && !targetName) {
        if (pill) pill.remove();
        return;
      }
      const col = colorHex || "#C5A869";
      if (!pill) {
        pill = document.createElement("div");
        pill.id = "azK9DiscreetPill";
        pill.style.cssText = "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:99960;background:#0D0D0D;border:1.5px solid " + col + ";border-radius:999px;padding:5px 12px;display:flex;align-items:center;gap:8px;font:700 11px system-ui,sans-serif;color:#F5F5F5;box-shadow:0 4px 14px rgba(0,0,0,0.72);max-width:92vw;white-space:nowrap;";
        document.body.appendChild(pill);
      } else {
        pill.style.borderColor = col;
      }
      const stopHtml = canStop
        ? '<button type="button" id="azK9DiscreetStopBtn" style="background:' + col + ';color:#0D0D0D;border:none;border-radius:999px;padding:3px 9px;font:800 10px system-ui,sans-serif;cursor:pointer;">Encerrar</button>'
        : "";
      pill.innerHTML =
        '<span style="width:8px;height:8px;border-radius:50%;background:' + col + ';display:inline-block;flex-shrink:0;"></span>' +
        '<span style="overflow:hidden;text-overflow:ellipsis;">K9 \u2022 ' + escapeChatHtml(creatorName || "EQUIPE") + ' -> ' + escapeChatHtml(targetName || "ALVO") + ' \u2022 ' + escapeChatHtml(distText || "--") + '</span>' +
        stopHtml;
      const stopBtn = document.getElementById("azK9DiscreetStopBtn");
      if (stopBtn) {
        stopBtn.onclick = function () {
          clearLocalK9All(true);
        };
      }
    }

    function drawK9RoutesOnMaps(srcId, lineId, feats, colorHex) {
      const gj = { type: "FeatureCollection", features: feats };
      (tac.maps || []).forEach(function (m) {
        if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return;
        try {
          if (m.getSource(srcId)) {
            m.getSource(srcId).setData(gj);
            if (m.getLayer(lineId) && colorHex) {
              m.setPaintProperty(lineId, "line-color", ["coalesce", ["get", "color"], colorHex]);
            }
          } else {
            m.addSource(srcId, { type: "geojson", data: gj });
            m.addLayer({ id: lineId + "-halo", type: "line", source: srcId, paint: { "line-color": "#0D0D0D", "line-width": 6.5, "line-opacity": 0.9 }, layout: { "line-cap": "round", "line-join": "round" } });
            m.addLayer({ id: lineId, type: "line", source: srcId, paint: { "line-color": ["coalesce", ["get", "color"], colorHex || "#C5A869"], "line-width": 3.8, "line-opacity": 0.98 }, layout: { "line-cap": "round", "line-join": "round" } });
          }
        } catch (_) {}
      });
    }

    function clearSharedK9MarkersLocal() {
      _k9SharedTargetMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
      _k9SharedTargetMarkers = [];
    }

    function renderSharedK9Clean() {
      clearSharedK9MarkersLocal();
      const shared = tac.sharedK9 || {};
      const feats = [];
      let lastPill = null;
      Object.keys(shared).forEach(function (uid) {
        const s = shared[uid];
        if (!s || !Array.isArray(s.targets) || !s.targets.length) return;
        const col = (s.creatorColor && /^#[0-9A-Fa-f]{6}$/.test(s.creatorColor))
          ? s.creatorColor
          : ((s.colorId && typeof getColorHex === "function" && getColorHex(s.colorId)) || "#C5A869");
        const cName = s.creatorName || s.qra || "EQUIPE";
        s.targets.forEach(function (t) {
          const line = (Array.isArray(t.coords) && t.coords.length >= 2)
            ? t.coords
            : (s.origin ? [s.origin, [t.lng, t.lat]] : null);
          if (line) {
            feats.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: { color: col } });
          }
          (tac.maps || []).forEach(function (m) {
            if (!window.maplibregl) return;
            try {
              const el = document.createElement("div");
              el.style.cssText = "width:18px;height:18px;border-radius:50%;border:2.5px solid " + col + ";background:#0D0D0D;box-shadow:0 0 8px rgba(0,0,0,0.85);pointer-events:none;";
              _k9SharedTargetMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([t.lng, t.lat]).addTo(m));
            } catch (_) {}
          });
          lastPill = { creator: cName, target: t.label || "ALVO", dist: formatDistShort(t.distM), color: col };
        });
      });
      drawK9RoutesOnMaps("az-tac-k9-shared", "az-tac-k9-shared-line", feats, "#C5A869");
      if ((!tac.bloodhoundList || !tac.bloodhoundList.length) && lastPill) {
        renderDiscreetK9Pill(lastPill.creator, lastPill.target, lastPill.dist, lastPill.color, false);
      } else if ((!tac.bloodhoundList || !tac.bloodhoundList.length) && !lastPill) {
        renderDiscreetK9Pill(null);
      }
    }

    function clearLocalK9All(broadcastClear) {
      if (Array.isArray(tac.bloodhoundList)) tac.bloodhoundList.length = 0;
      tac.bloodhoundTarget = null;
      if (typeof Az.clearBloodhoundMarker === "function") {
        try { Az.clearBloodhoundMarker(); } catch (_) {}
      }
      drawK9RoutesOnMaps("az-k9-foot-src", "az-k9-foot-line", [], "#C5A869");
      renderDiscreetK9Pill(null);
      if (broadcastClear && tac.roomCode) {
        broadcastPacket({
          kind: "k9_sync",
          colorId: tac.myColorId,
          creatorColor: resolveCreatorColorHex(),
          creatorName: resolveCreatorName(),
          origin: tac.myPos ? [tac.myPos.lng, tac.myPos.lat] : null,
          mode: "terrestre",
          targets: []
        });
      }
    }

    async function refreshK9FootRoutes(force) {
      const list = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
      if (!list.length) {
        drawK9RoutesOnMaps("az-k9-foot-src", "az-k9-foot-line", [], "#C5A869");
        renderSharedK9Clean();
        return;
      }
      if (!tac.myPos || !Number.isFinite(tac.myPos.lat) || !Number.isFinite(tac.myPos.lng)) return;
      if (_k9Busy && !force) return;
      _k9Busy = true;
      try {
        const col = resolveCreatorColorHex();
        const cName = resolveCreatorName();
        const feats = [];
        const syncTargets = [];
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (!item) continue;
          if (item.uid && tac.teammates && tac.teammates[item.uid]) {
            const mate = tac.teammates[item.uid];
            if (Number.isFinite(mate.lat) && Number.isFinite(mate.lng)) {
              item.lat = mate.lat;
              item.lng = mate.lng;
              item.label = mate.qra || item.label || "COLEGA";
            }
          }
          if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue;
          const rt = await fetchK9FootOsrm(tac.myPos.lat, tac.myPos.lng, item.lat, item.lng);
          item._groundCoords = rt.coordsLngLat;
          item._groundDistM = rt.distanceM;
          item._groundFallback = false;
          feats.push({
            type: "Feature",
            geometry: { type: "LineString", coordinates: rt.coordsLngLat },
            properties: { color: col }
          });
          syncTargets.push({
            id: String(item.id || ("k9_" + i)),
            type: item.type || "point",
            label: String(item.label || "ALVO K9").slice(0, 40),
            lat: item.lat,
            lng: item.lng,
            ground: true,
            distM: rt.distanceM,
            coords: rt.coordsLngLat
          });
        }
        drawK9RoutesOnMaps("az-k9-foot-src", "az-k9-foot-line", feats, col);
        if (syncTargets.length) {
          const first = syncTargets[0];
          renderDiscreetK9Pill(cName, first.label, formatDistShort(first.distM), col, true);
        } else {
          renderDiscreetK9Pill(null);
        }
        if (tac.roomCode) {
          broadcastPacket({
            kind: "k9_sync",
            colorId: tac.myColorId,
            creatorColor: col,
            creatorName: cName,
            origin: [tac.myPos.lng, tac.myPos.lat],
            mode: "terrestre",
            targets: syncTargets
          });
        }
        _k9LastOrig = { lat: tac.myPos.lat, lng: tac.myPos.lng };
        _k9LastTargetsSig = syncTargets.map(function (t) { return t.lat.toFixed(5) + "," + t.lng.toFixed(5); }).join("|");
      } finally {
        _k9Busy = false;
      }
    }

    function scheduleK9RecalcIfMoved() {
      const list = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
      if (!list.length || !tac.myPos) return;
      let movedOver5m = !_k9LastOrig || haversineDistM(_k9LastOrig.lat, _k9LastOrig.lng, tac.myPos.lat, tac.myPos.lng) > 5;
      const curSig = list.map(function (item) {
        if (item && item.uid && tac.teammates && tac.teammates[item.uid]) {
          const m = tac.teammates[item.uid];
          if (Number.isFinite(m.lat) && Number.isFinite(m.lng)) {
            if (Number.isFinite(item.lat) && Number.isFinite(item.lng) && haversineDistM(item.lat, item.lng, m.lat, m.lng) > 5) {
              movedOver5m = true;
            }
            item.lat = m.lat;
            item.lng = m.lng;
          }
        }
        return (Number.isFinite(item.lat) && Number.isFinite(item.lng)) ? (item.lat.toFixed(5) + "," + item.lng.toFixed(5)) : "";
      }).join("|");
      if (curSig !== _k9LastTargetsSig) movedOver5m = true;
      if (!movedOver5m) return;
      if (_k9DebounceTimer) clearTimeout(_k9DebounceTimer);
      _k9DebounceTimer = setTimeout(function () {
        _k9DebounceTimer = null;
        refreshK9FootRoutes(true);
      }, 3500);
    }

    window.azimuteRefreshK9Routes = function () {
      tac.k9VectorMode = false;
      refreshK9FootRoutes(true);
    };

    /* --- 2. REAGRUPAR CONVERGENTE (RAIO * 0.8 = 800M, 3 ONDAS 100%->0%, ANEL GIRATORIO, AUTO-DESATIVACAO < 2M) --- */
    const REAGR_RADIUS_M = 1000 * 0.8;
    const REAGR_TTL_MS = 45 * 60 * 1000;
    let _reagWaveLoop = null;
    let _reagRepubLoop = null;
    let _reagPinMarkers = [];

    if (typeof document !== "undefined" && !document.getElementById("azReagruparSpinStyle") && document.head) {
      document.head.insertAdjacentHTML("beforeend", "<style id=\"azReagruparSpinStyle\">@keyframes azReagruparSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}</style>");
    }

    function buildCircleCoordsGeo(cLng, cLat, radM) {
      const pts = [];
      const earth = 6371000;
      const latR = (cLat * Math.PI) / 180;
      for (let i = 0; i <= 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        const dLat = (radM * Math.cos(ang)) / earth;
        const dLng = (radM * Math.sin(ang)) / (earth * Math.cos(latR));
        pts.push([cLng + (dLng * 180) / Math.PI, cLat + (dLat * 180) / Math.PI]);
      }
      return { type: "Feature", geometry: { type: "Polygon", coordinates: [pts] }, properties: {} };
    }

    function removeReagruparCard() {
      if (typeof document === "undefined") return;
      const card = document.getElementById("azReagruparStatusCard");
      if (card) card.remove();
    }

    function renderReagruparCard(r) {
      if (typeof document === "undefined") return;
      if (!r || !r.active) { removeReagruparCard(); return; }
      const col = r.colorHex || "#C5A869";
      let card = document.getElementById("azReagruparStatusCard");
      if (!card) {
        card = document.createElement("div");
        card.id = "azReagruparStatusCard";
        card.style.cssText = "position:fixed;top:106px;left:50%;transform:translateX(-50%);z-index:99962;background:#0D0D0D;border:1.5px solid " + col + ";border-radius:999px;padding:5px 12px;display:flex;align-items:center;gap:8px;font:800 11px system-ui,sans-serif;color:" + col + ";box-shadow:0 4px 16px rgba(0,0,0,0.75);max-width:92vw;white-space:nowrap;";
        document.body.appendChild(card);
      } else {
        card.style.borderColor = col;
        card.style.color = col;
      }
      let dStr = "";
      if (tac.myPos && Number.isFinite(tac.myPos.lat) && Number.isFinite(tac.myPos.lng)) {
        dStr = " \u2022 " + formatDistShort(haversineDistM(tac.myPos.lat, tac.myPos.lng, r.lat, r.lng));
      }
      card.innerHTML =
        '<span style="width:8px;height:8px;border-radius:50%;background:' + col + ';display:inline-block;"></span>' +
        '<span>REAGRUPAR \u2022 ' + escapeChatHtml(r.qra || "EQUIPE") + escapeChatHtml(dStr) + '</span>' +
        '<button type="button" id="azReagruparEncerrarBtn" style="background:' + col + ';color:#0D0D0D;border:none;border-radius:999px;padding:3px 9px;font:800 10px system-ui,sans-serif;cursor:pointer;">Encerrar</button>';
      const btn = document.getElementById("azReagruparEncerrarBtn");
      if (btn) {
        btn.onclick = function () {
          cancelReagruparClean(true);
        };
      }
    }

    function drawConvergingWavesFrame() {
      const r = tac.reagrupar;
      if (!r || !r.active) return;
      const col = r.colorHex || "#C5A869";
      const nowMs = Date.now();
      const period = 3000;
      const feats = [];
      for (let i = 0; i < 3; i++) {
        const p = (((nowMs % period) / period) + i / 3) % 1;
        const frac = 1 - p; // 100% -> 0% convergente de fora para dentro
        const g = buildCircleCoordsGeo(r.lng, r.lat, Math.max(8, REAGR_RADIUS_M * frac));
        g.properties = { op: Math.max(0.03, 0.28 * (1 - frac)), lop: Math.max(0.15, 0.92 * (1 - frac)) };
        feats.push(g);
      }
      const edge = buildCircleCoordsGeo(r.lng, r.lat, REAGR_RADIUS_M);
      edge.properties = { op: 0, lop: 0.9, edge: 1 };
      feats.push(edge);
      const gj = { type: "FeatureCollection", features: feats };
      (tac.maps || []).forEach(function (m) {
        if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return;
        try {
          if (m.getSource("az-reagrupar-wave")) {
            m.getSource("az-reagrupar-wave").setData(gj);
            if (m.getLayer("az-reagrupar-wave-fill")) m.setPaintProperty("az-reagrupar-wave-fill", "fill-color", col);
            if (m.getLayer("az-reagrupar-wave-line")) m.setPaintProperty("az-reagrupar-wave-line", "line-color", col);
          } else {
            m.addSource("az-reagrupar-wave", { type: "geojson", data: gj });
            m.addLayer({ id: "az-reagrupar-wave-fill", type: "fill", source: "az-reagrupar-wave", paint: { "fill-color": col, "fill-opacity": ["coalesce", ["get", "op"], 0.1] } });
            m.addLayer({ id: "az-reagrupar-wave-line", type: "line", source: "az-reagrupar-wave", paint: { "line-color": col, "line-width": ["case", ["==", ["get", "edge"], 1], 2.2, 1.6], "line-opacity": ["coalesce", ["get", "lop"], 0.6] } });
          }
        } catch (_) {}
      });
    }

    function renderReagruparPinMarkers(r) {
      _reagPinMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
      _reagPinMarkers = [];
      if (!r || !r.active || !window.maplibregl) return;
      const col = r.colorHex || "#C5A869";
      (tac.maps || []).forEach(function (m) {
        try {
          const el = document.createElement("div");
          el.className = "az-reagrupar-pin";
          el.style.cssText = "display:flex;flex-direction:column;align-items:center;cursor:pointer;";
          el.innerHTML =
            '<div style="padding:3px 8px;border-radius:6px;background:#0D0D0D;border:1.5px solid ' + col + ';color:' + col + ';font:900 10.5px system-ui,sans-serif;letter-spacing:.6px;box-shadow:0 3px 12px rgba(0,0,0,0.85);">REAGRUPAR</div>' +
            '<div style="width:2px;height:8px;background:' + col + ';"></div>' +
            '<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">' +
              '<svg width="30" height="30" viewBox="0 0 30 30" style="position:absolute;inset:0;animation:azReagruparSpin 2.4s linear infinite;">' +
                '<circle cx="15" cy="15" r="13" fill="none" stroke="' + col + '" stroke-width="2" stroke-dasharray="10 6"/>' +
              '</svg>' +
              '<svg width="20" height="20" viewBox="0 0 20 20" style="position:relative;">' +
                '<circle cx="10" cy="10" r="8" fill="#0D0D0D" fill-opacity="0.75" stroke="' + col + '" stroke-width="1.6"/>' +
                '<circle cx="10" cy="10" r="3.2" fill="' + col + '"/>' +
              '</svg>' +
            '</div>' +
            '<div style="margin-top:2px;padding:1px 5px;border-radius:4px;background:#161616;border:1px solid ' + col + ';font:800 9px system-ui,sans-serif;color:' + col + ';">' + escapeChatHtml(r.qra || "EQUIPE") + '</div>';
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (r.ownerUid === tac.myId) {
              cancelReagruparClean(true);
            } else if (typeof window.azimuteRequestRoute === "function") {
              window.azimuteRequestRoute(r.lat, r.lng, "REAGRUPAR (" + (r.qra || "EQUIPE") + ")", { autoStart: true });
            }
          });
          _reagPinMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([r.lng, r.lat]).addTo(m));
        } catch (_) {}
      });
    }

    function cancelReagruparClean(fromLocal) {
      const r = tac.reagrupar;
      if (_reagWaveLoop) { clearInterval(_reagWaveLoop); _reagWaveLoop = null; }
      if (_reagRepubLoop) { clearInterval(_reagRepubLoop); _reagRepubLoop = null; }
      _reagPinMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
      _reagPinMarkers = [];
      removeReagruparCard();
      const empty = { type: "FeatureCollection", features: [] };
      (tac.maps || []).forEach(function (m) {
        try { if (m && m.getSource && m.getSource("az-reagrupar-wave")) m.getSource("az-reagrupar-wave").setData(empty); } catch (_) {}
      });
      tac.reagrupar = null;
      if (fromLocal && r && tac.roomCode) {
        broadcastPacket({ kind: "reagrupar_cancel", id: r.id, qra: resolveCreatorName() });
      }
    }

    function applyReagruparClean(data, isOwner) {
      const col = (data.colorHex && /^#[0-9A-Fa-f]{6}$/.test(data.colorHex))
        ? data.colorHex
        : ((data.colorId && typeof getColorHex === "function" && getColorHex(data.colorId)) || "#C5A869");
      const r = {
        id: data.id || ("reagr_" + (data.ownerUid || tac.myId) + "_" + Date.now()),
        lat: Number(data.lat),
        lng: Number(data.lng),
        ts: data.ts || Date.now(),
        ownerUid: data.ownerUid || tac.myId,
        qra: data.qra || "EQUIPE",
        colorHex: col,
        radiusM: REAGR_RADIUS_M,
        active: true,
        ackedByMe: Boolean(isOwner)
      };
      tac.reagrupar = r;
      renderReagruparPinMarkers(r);
      renderReagruparCard(r);
      if (_reagWaveLoop) clearInterval(_reagWaveLoop);
      drawConvergingWavesFrame();
      _reagWaveLoop = setInterval(drawConvergingWavesFrame, 100);
    }

    function checkReagruparAutoComplete() {
      const r = tac.reagrupar;
      if (!r || !r.active || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
      if (Date.now() - (r.ts || 0) < 4000) return;
      let arrived = false;
      if (tac.myPos && Number.isFinite(tac.myPos.lat) && Number.isFinite(tac.myPos.lng)) {
        if (r.ownerUid !== tac.myId && haversineDistM(r.lat, r.lng, tac.myPos.lat, tac.myPos.lng) < 2) {
          arrived = true;
        }
      }
      if (!arrived && tac.teammates) {
        const mates = Object.values(tac.teammates);
        for (let i = 0; i < mates.length; i++) {
          const m = mates[i];
          if (!m || m.uid === r.ownerUid || !Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue;
          if (haversineDistM(r.lat, r.lng, m.lat, m.lng) < 2) {
            arrived = true;
            break;
          }
        }
      }
      if (arrived) {
        cancelReagruparClean(true);
        if (typeof showToast === "function") showToast("Reagrupar conclu\u00EDdo", 2800);
      }
    }

    window.AzTacReagrupar = {
      launch: function (lat, lng) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          if (typeof showToast === "function") showToast("Sem posi\u00E7\u00E3o para lan\u00E7ar REAGRUPAR.");
          return false;
        }
        const col = resolveCreatorColorHex();
        const qra = resolveCreatorName();
        const id = "reagr_" + tac.myId + "_" + Date.now();
        applyReagruparClean({ id: id, lat: lat, lng: lng, ts: Date.now(), ownerUid: tac.myId, qra: qra, colorHex: col }, true);
        if (tac.roomCode) {
          broadcastPacket({
            kind: "reagrupar",
            id: id,
            lat: lat,
            lng: lng,
            radiusM: REAGR_RADIUS_M,
            active: true,
            ownerUid: tac.myId,
            qra: qra,
            colorId: tac.myColorId,
            colorHex: col,
            ts: Date.now()
          });
          clearInterval(_reagRepubLoop);
          _reagRepubLoop = setInterval(function () {
            const cur = tac.reagrupar;
            if (!cur || !cur.active || cur.ownerUid !== tac.myId || Date.now() - cur.ts > REAGR_TTL_MS) {
              clearInterval(_reagRepubLoop);
              return;
            }
            broadcastPacket({
              kind: "reagrupar",
              id: cur.id,
              lat: cur.lat,
              lng: cur.lng,
              radiusM: REAGR_RADIUS_M,
              active: true,
              ownerUid: cur.ownerUid,
              qra: cur.qra,
              colorId: tac.myColorId,
              colorHex: cur.colorHex,
              ts: cur.ts
            });
          }, 45000);
        }
        if (typeof showToast === "function") showToast("REAGRUPAR ativo (800 m).", 3000);
        return true;
      },
      cancel: function () { cancelReagruparClean(true); },
      ack: function () { if (tac.reagrupar) tac.reagrupar.ackedByMe = true; },
      state: function () { return tac.reagrupar; }
    };

    /* --- 3. ROTAS COMPARTILHADAS NA COR DO CRIADOR (SEM ABRIR JANELAS NOS COLEGAS) --- */
    tac.sharedRoutes = tac.sharedRoutes || {};
    function renderSharedRoutesOnMaps() {
      const feats = [];
      Object.keys(tac.sharedRoutes).forEach(function (uid) {
        const sr = tac.sharedRoutes[uid];
        if (!sr || !Array.isArray(sr.coords) || sr.coords.length < 2) return;
        feats.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: sr.coords },
          properties: { color: sr.colorHex || "#C5A869" }
        });
      });
      drawK9RoutesOnMaps("az-shared-routes-src", "az-shared-routes-line", feats, "#C5A869");
    }

    window.addEventListener("az:route-generated", function (ev) {
      const d = ev && ev.detail;
      if (!d || !Array.isArray(d.coords) || d.coords.length < 2 || !tac.roomCode) return;
      broadcastPacket({
        kind: "shared_route",
        uid: tac.myId,
        qra: resolveCreatorName(),
        colorHex: d.colorHex || resolveCreatorColorHex(),
        coords: d.coords.slice(0, 180),
        name: d.name || "DESTINO",
        mode: d.mode || "carro",
        ts: Date.now()
      });
    });

    window.addEventListener("az:route-cleared", function () {
      if (tac.roomCode) {
        broadcastPacket({ kind: "shared_route_clear", uid: tac.myId });
      }
    });

    window.addEventListener("az:gps-motion-tick", function () {
      scheduleK9RecalcIfMoved();
      checkReagruparAutoComplete();
      if (tac.reagrupar && tac.reagrupar.active) renderReagruparCard(tac.reagrupar);
    });

    setInterval(function () {
      if (tac.reagrupar && tac.reagrupar.active) checkReagruparAutoComplete();
    }, 2000);

    // Hook Limpar Mapa global para remover Reagrupar e K9 para toda a sala
    if (typeof document !== "undefined") {
      document.addEventListener("click", function (ev) {
        const tgt = ev && ev.target && ev.target.closest ? ev.target.closest("[data-grid-act='clear_all'], #azClearAllBtn") : null;
        if (tgt) {
          cancelReagruparClean(true);
          clearLocalK9All(true);
          tac.sharedRoutes = {};
          renderSharedRoutesOnMaps();
        }
      }, true);
    }

    if (Az && typeof Az.onIncomingPacket === "function") {
      Az.onIncomingPacket(function (pkt) {
        if (!pkt || pkt.uid === tac.myId) return;
        if (pkt.kind === "k9_sync") {
          tac.sharedK9 = tac.sharedK9 || {};
          const targets = Array.isArray(pkt.targets) ? pkt.targets.filter(function (t) { return t && Number.isFinite(t.lat) && Number.isFinite(t.lng); }) : [];
          if (!targets.length) {
            delete tac.sharedK9[pkt.uid];
          } else {
            tac.sharedK9[pkt.uid] = {
              qra: pkt.qra || pkt.creatorName || "EQUIPE",
              creatorName: pkt.creatorName || pkt.qra || "EQUIPE",
              creatorColor: pkt.creatorColor || (typeof getColorHex === "function" ? getColorHex(pkt.colorId) : "") || "#C5A869",
              colorId: pkt.colorId,
              origin: Array.isArray(pkt.origin) ? pkt.origin : null,
              targets: targets,
              ts: Date.now()
            };
          }
          renderSharedK9Clean();
          return;
        }
        if (pkt.kind === "reagrupar" && pkt.active !== false && Number.isFinite(Number(pkt.lat)) && Number.isFinite(Number(pkt.lng))) {
          applyReagruparClean({
            id: pkt.id,
            lat: Number(pkt.lat),
            lng: Number(pkt.lng),
            ts: pkt.ts,
            ownerUid: pkt.ownerUid || pkt.uid,
            qra: pkt.qra || "EQUIPE",
            colorId: pkt.colorId,
            colorHex: pkt.colorHex
          }, false);
          return;
        }
        if (pkt.kind === "reagrupar_cancel") {
          if (tac.reagrupar) {
            cancelReagruparClean(false);
            if (typeof showToast === "function") showToast("REAGRUPAR encerrado.", 2400);
          }
          return;
        }
        if (pkt.kind === "shared_route" && Array.isArray(pkt.coords) && pkt.coords.length >= 2) {
          tac.sharedRoutes[pkt.uid] = {
            coords: pkt.coords,
            colorHex: pkt.colorHex || "#C5A869",
            qra: pkt.qra || "EQUIPE",
            ts: Date.now()
          };
          renderSharedRoutesOnMaps();
          return;
        }
        if (pkt.kind === "shared_route_clear") {
          delete tac.sharedRoutes[pkt.uid];
          renderSharedRoutesOnMaps();
          return;
        }
        if (pkt.kind === "pos") {
          scheduleK9RecalcIfMoved();
          checkReagruparAutoComplete();
        }
      });
    }
  })();
})();