# AZIMUTE v3.0.1 — Arquitetura Modular (Web/PWA + Capacitor Android)

Plataforma tática modular construída sob a premissa **Custo Zero (R\$ 0 em APIs e servidores pagos)** e **base única `www/`**:
- **WEB / iPhone (PWA):** servido estaticamente a partir de `www/` via GitHub Pages (`.github/workflows/pages.yml`).
- **Android APK Privado:** empacotado a partir de `www/` via Capacitor (`capacitor.config.json` -> `webDir: "www"`) pelo workflow gratuito `.github/workflows/build-apk.yml`.

## Pilares Atuais (Fase 0 + Entrega Inicial v3.0.1)

- **Barramento Único & Contratos (`www/js/core/`):**
  - `az-runtime.js`: event bus protegido por `try/catch`, provedor único de GPS (`watchPosition` único), bússola e `AzNexosBridge`.
  - `az-contracts.js`: tópicos oficiais congelados (`AzContracts.TOPICS`), wrapper de dados confiáveis (`source`, `updatedAt`, `validUntil`, `confidence`), formatação de QTH completo com numeral e alias `window.AZIMUTE_BUS`.
  - `nexos-sdk.js`: sessão, outbox offline persistente, hardware Capacitor e barramento `drone`.
- **UI/UX v3.0 (`www/css/tokens.css` + `www/js/ui/mission-modes.js`):**
  - Design tokens `OKLCH`/DTCG preservando `#010101` / `#0D0D0D` / `#161616` + `#C5A869`, WCAG 2.2 AA (`:focus-visible`, `prefers-reduced-motion`, `tabular-nums`, alvos principais `>= 44px`) e **Modos de Missão** (*Patrulha*, *Tático*, *AERO M3E*).
- **QTH Completo com Numeral + Confiança (`www/js/modules/territory-units.js`):**
  - Preserva numeral predial mesmo com esquina próxima, usa fallback Overpass `addr:housenumber` (`around:55m`) com selo `NUMERAL EXATO` / `NUMERAL EST.` / `VIA / BAIRRO` e publica `nexo:qth_updated` no barramento.
- **Receptor DJI Mavic 3 Enterprise / Thermal (`www/js/modules/dji-m3e-ingest.js`):**
  - Leitura binária JPEG EXIF GPS + XMP `drone-dji:*` (gimbal, câmera térmica `_T`, alvo laser LRF) e streaming via WebRTC WHEP / HLS / Snapshot / WS OSD.

## Comandos Locais

```bash
npm run check      # Sintaxe JS/MJS + cobertura 100% em www/sw.js + tokens/contratos
npm run test:unit  # Testes unitários do barramento, outbox, contratos QTH e parser DJI M3E/T
npm run test:e2e   # Suíte Chrome headless (mapa WebGL, gestos, GPS único, M3E, Modos de Missão)
npm test           # Executa os 3 portões em sequência
```
