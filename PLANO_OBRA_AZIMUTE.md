# PLANO DE OBRA — AZIMUTE v3.0.1

Painel de controle de etapas para vistoria rápida do SD Machado.
Padrão visual: `#0D0D0D`, `#161616`, `#C5A869`, alto contraste e simbologia militar limpa.

## Etapas da Obra

- [x] **Fase 0 (Concluída):** Sincronização `HEAD f0ce5c6` + mapeamento dos ganchos principais (`az-runtime.js`, `map-core.js`, `orientation-orbe.js`, `sw.js`, `syntax-audit.mjs`, `unit-nexos-dji.mjs`).
- [x] **Fase 1 [CONCLUÍDA — 2026-12-13 11:24 -03:00]:**
  - `az-runtime.js`: `watchPosition` mantido ativo em segundo plano + fallback periódico `getCurrentPosition` (`maximumAge: 3000`, `enableHighAccuracy: true`) quando `document.hidden === true`.
  - `nexos-sdk.js` & `group-comms.js`: reaquisição automática de `navigator.wakeLock` ao retornar à tela, drenagem contínua `persistOutbox()`/`flushOutbox()` (15s) e loop de sala ativo com `tac.roomCode`.
  - `map-layers.js` & `notification-audio-hub.js`: `applyReagrupar` / `handleReagruparPacket` e `playUrgentAlert` disparam áudio e `navigator.vibrate` imediatamente mesmo com `document.hidden === true`.
- [x] **Fase 2 [CONCLUÍDA — 2026-12-13 12:15 -03:00]:**
  - `radio-converter.js`: `AzMeshCodec` AFSK 1200/2200 Hz (~0,2 s / 24 B com CRC-16) para `POS`, `REAGRUPAR` e `PONTO_FUTURO`, deduplicação por origem/sequência e salto mesh `TTL=2` com jitter 150–450 ms.
  - `ptt-worklet.js`, `notification-audio-hub.js` & `map-layers.js`: discriminador/gate de rajada digital (-44 dB) protegendo o fone P2 CTIA via USB-C DAC, liberação imediata de voz limpa no PTT e encaminhamento direto ao demodulador.
  - `nexos-sdk.js` & `group-comms.js`: disparo automático de 1 pacote compacto de posição pós-PTT, beacon periódico em frequência livre e ponte bidirecional `radio-aprs-k1` <-> 4G (100% funcional off-grid sem erros bloqueantes).
- [x] **Fase 3 [CONCLUÍDA — 2026-12-13 12:47 -03:00]:**
  - `deslocamento-engine.js`: motor `computePontoFuturoMetrics` (ETA dinâmico pela velocidade real do GPS, comparação com ritmo padrão a pé 5 km/h e embarcado 40 km/h, alerta de parada >= 20 s), `tracePontoFuturoRoute` (OSRM + cache local + corredor geodésico offline) e `resolveStreetViewPreview` (cache offline `localStorage`/`AzIdb` + fallback esquemático vetorial em vielas/becos).
  - `map-core.js`: pontes de leitura em tempo real `azimuteGetLiveMotionSnapshot`, `azimuteInspectSectorRoadContext` (detecção de vielas/escadarias nas camadas MapLibre), `azimuteFetchRouteDirect` e evento `az:gps-motion-tick` preservando integralmente `f0ce5c6` e `ce8cb1a`.
  - `map-layers.js`: marcador "Ponto Futuro" na cor do integrante (`AzTacPontoFuturo` / menu radial `P. FUTURO`), traçado automático da rota na cor do membro, cartão rápido `#0D0D0D`/`#161616`/`#C5A869` sem emojis, estado do enlace (4G + Rádio AFSK/K1) e ação de rota de convergência para toda a equipe (4G + `AzMeshCodec`).
- [x] **Fase 4 [CONCLUÍDA — 2026-12-13 13:02 -03:00]:**
  - `az-runtime.js`: controlador `AzRuntime.background` (`visibilitychange`, `pagehide`, `pageshow`, `freeze`, `resume`, `focus`, `online`), watchdog anti-suspensão de GPS em tela bloqueada (reinício de `watchPosition` > 20 s + `getCurrentPosition` 4 s), batimento `AZ_BG_TELEMETRY_HEARTBEAT` ao Service Worker e `.unref()` em todos os timers.
  - `nexos-sdk.js`: priorização imediata via `radio-aprs-k1` para eventos críticos (`REAGRUPAR`, `SOS`, `CONVERG`) com tela bloqueada/off-grid, deduplicação `rehydrateAndDedupeOutbox()`, reconciliação automática `AzNexos.sync.reconcile` + `getLinkHealth` e `.unref()` no dreno periódico da `outbox`.
  - `group-comms.js`, `notification-audio-hub.js` & `sw.js`: `keepAudioBusAlive` subaudível mantendo WebAudio/`AzMeshCodec` ativo no suporte peitoral, fila `az_comms_bg_outbox_v1` com reconciliação automática ao retomar foco/4G (100% funcional off-grid), registro `az_pending_critical_alerts_v1` e notificações críticas `AZ_BG_CRITICAL_ALERT` + Web Background Sync (`az-outbox-reconcile`) no Service Worker.
- [ ] **Fase 5 (Próxima):** Topologia/saúde do enlace + limpeza rápida local, Visão Dupla (Tela Dividida), Grade de Referência Rápida, Navegação Veicular Offline e Pacotes de Setor.