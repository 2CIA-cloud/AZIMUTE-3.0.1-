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
- [ ] **Fase 3 (Próxima):** Marcador "Ponto futuro" (alfinete colorido por integrante, rota, ETA dinâmico pela velocidade real do GPS + comparação padrão + alerta de parada, prévia visual com cache offline, saúde do enlace e botão "Gerar Rota").
- [ ] **Fase 4 (Seguinte):** Topologia/saúde do enlace + limpeza rápida local, Visão Dupla (Tela Dividida), Grade de Referência Rápida, Navegação Veicular Offline e Pacotes de Setor.