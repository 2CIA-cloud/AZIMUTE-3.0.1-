# Contratos Oficiais de Eventos (`AzRuntime.events` / `AZIMUTE_BUS`)

Todos os módulos devem se comunicar via `window.AzRuntime.events` (ou pelo alias `window.AZIMUTE_BUS`), usando os tópicos declarados em `www/js/core/az-contracts.js`.

| Tópico | Emissor Principal | Payload Mínimo | Observação |
| :--- | :--- | :--- | :--- |
| `gps:fix` | `az-runtime.js` | `{ latitude, longitude, accuracy, speed, heading, source }` | Único fluxo de GPS permitido no sistema. |
| `gps:error` | `az-runtime.js` | `{ code?, message? }` | Permite fallback UI sem quebrar ouvintes. |
| `compass:heading` | `az-runtime.js` | `{ headingDeg, alpha, webkitCompassHeading, ts }` | Fluxo único unificado iOS/Android. |
| `map:core_ready` | `map-core.js` | `{ map }` | Indica instância MapLibre inicializada. |
| `ui:mission_mode` | `mission-modes.js` | `{ mode: "patrol" \| "tactical" \| "aero", ts }` | Alterna revelação progressiva na UI. |
| `nexo:qth_updated` | `territory-units.js` | `TrustedDatum<{ street, number, numberKind, corner, suburb, city, postcode, fullAddress, lat, lon, acc }>` | Consumido pelo HUD, UI e futura notificação em Tela Bloqueada no APK. |
| `nexo:mission_ready` | `nexo-central.js` | `TrustedDatum<{ id, city, objective, aiProvider, weather, sections, sources, unconfirmed, owner }>` | Missão contextual consolidada no NEXO WEB (Ponte de Prompt, importação JSON/texto, fontes verificáveis e histórico individual). |
| `deslocamento:plan_ready` | `deslocamento-engine.js` | `TrustedDatum<{ id, origin, destination, routes, tollHints, stops, supportPoints }>` | Plano de viagem com rotas alternativas, paradas e estimativa de combustível. |
| `deslocamento:progress` | `deslocamento-engine.js` | `{ tripId, destName, progress: { active, percent, remainingM, deviationM }, ts }` | Progresso percentual ao vivo da viagem coordenado com `AzNexo`. |
| `drone:telemetry` | `nexos-sdk.js` | `{ lat, lng, relAltM, absAltM, gimbalYawDeg, gimbalPitchDeg, isThermal, lrfTarget }` | Plota cone FOV e alvo LRF no MapLibre. |
| `drone:frame` | `nexos-sdk.js` | `{ id, filename, cameraType, dataUrl?, telemetry, ts }` | Alimento visual do receptor DJI M3E/M3T. |
| `nexos:command` | `az-runtime.js` | `{ command, payload, ts }` | Canal de comandos externos/Capacitor. |
