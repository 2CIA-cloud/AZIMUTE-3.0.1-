# ARCHITECTURE — AZIMUTE (Diretriz de Evolução Aditiva)

> Documento canônico de referência arquitetural do **AZIMUTE** (Web/PWA + Capacitor Android APK).
> Qualquer evolução deste repositório deve obedecer estritamente à regra **AGREGAR, INTEGRAR E EVOLUIR**, preservando integralmente funcionalidades, layout, abas, navegação e identidade visual já existentes.

---

## 1. Diretriz Fundamental — Evolução Aditiva

### Preservação Obrigatória
- Preservar integralmente todas as funcionalidades em produção.
- Não modificar sem justificativa técnica o layout, a paleta (`#010101` / `#0D0D0D` / `#161616` + `#C5A869`), as abas ou a navegação principal (`www/index.html`).
- Não renomear nem substituir módulos existentes funcionais (incluindo arquivos estáveis como `orientation-orbe.js`).
- Não reconstruir o projeto do zero e não remover recursos para acomodar capacidades novas.

### Estratégia Aditiva
- Novos módulos (`NOMAD`, `RECON`, `DESLOCAMENTO`, `EVENTOS E LOCAIS`, `CONECTIVIDADE`, `APOIO E SERVIÇOS`, etc.) entram como arquivos complementares isolados em `www/js/modules/` (preferencialmente com carregamento sob demanda), aproveitando a infraestrutura atual (`AzRuntime`, `AzContracts`, `AzIdb`, `AzNexos`, `MapLibre`, `sw.js`).
- O **NEXO** atua como camada de inteligência, orquestração e antecipação entre módulos, sem exigir reestruturação imediata nem proliferação de abas na interface do usuário.

### Método de Implementação em 7 Passos (obrigatório antes de qualquer edição)
1. Identificar os arquivos envolvidos.
2. Verificar dependências (`www/index.html`, `www/sw.js`, `tests/syntax-audit.mjs`, `az-contracts.js`).
3. Aproveitar componentes e utilitários já existentes.
4. Isolar novas funcionalidades em módulos/adaptadores próprios.
5. Implementar a menor alteração necessária.
6. Testar funcionalidades antigas e novas (`syntax-audit.mjs`, `unit-nexos-dji.mjs`, `e2e-map.mjs` e CI GitHub Actions).
7. Documentar o que foi adicionado neste arquivo / `docs/ARCHITECTURE.md`.

---

## 2. Separação Explícita: Existente Hoje vs. Evolução Planejada

| Camada / Nome | Status Atual | Onde Vive Hoje / Situação Real | Evolução Aditiva Planejada |
| :--- | :--- | :--- | :--- |
| **AZIMUTE** (Plataforma Web + App) | **Implementado** | `www/index.html`, `capacitor.config.json`, `native/android/` | Manter base única `www/` para PWA + APK sem alterar navegação principal. |
| **NEXO** (Cérebro / Núcleo) | **Implementado (Núcleo v3.0.2)** | `www/js/modules/nexo/nexo-engine.js`, acessível por `#azNexoStatusPill` e `#azFuncoesNexoBtn` (`#azNexoModal`) | Expandir orquestração gradual entre módulos sem criar novas abas. |
| **NEXO VOZ** | **Implementado** | `www/js/modules/voice/voice-tactical.js` (`AzVoiceTactical`) | Receber gatilhos de antecipação de viagem, conectividade e eventos via `AzRuntime.events`. |
| **MOTOR DE EVENTOS & SINCRONIZAÇÃO** | **Implementado** | `www/js/core/az-runtime.js`, `az-contracts.js`, `nexos-sdk.js`, `firebase-persistence.js` e MQTT cifrado em `map-layers.js` | Novos tópicos aditivos declarados em `az-contracts.js` (`AZIMUTE_BUS`). |
| **RECON** (Drones & Ingestão) | **Parcialmente Implementado** | `dji-m3e-ingest.js`, `drone-live-rx.js`, `drones-reports.js`, `www/sim/simulador.html`, `AzimutePilotOverlayService.java` | Evoluir adaptador de ingestão unificada (fotos, levantamentos, arquivos cartográficos) para alimentar o `NOMAD`. |
| **MAPAS E CAMADAS / MAPAS OFFLINE** | **Implementado** | `www/js/modules/map-core.js`, `map-layers.js`, `pmtiles-adapter.js`, `tac-kml-export.js`, `tac-qr-sync.js`, `www/sw.js` | Somar suporte aditivo a GeoJSON / GeoPackage e empacotamento offline por trajeto. |
| **NOMAD** (Reconhecimento Territorial) | **Parcial / Distribuído** | Funções de QTH/numeração em `territory-units.js`, `az-idb.js` e vetor/quadrantes em `map-core.js` / `map-layers.js` | Criar módulo aditivo `nomad` para análise consolidada de vias, hidrografia, relevo, vegetação e relatórios + alfinetes. |
| **DESLOCAMENTO** (Viagens Rodoviárias) | **Implementado v1.0 (Aditivo)** | `www/js/modules/deslocamento/deslocamento-engine.js` (`#azFuncoesDeslocamentoBtn` / `#azDeslocamentoModal`) integrada a `AzNexo.calcRouteProgressPercent`, `AzVoiceTactical` e `azimuteGeoRouteTo` | Expandir cache de rotas rodoviárias multi-trecho e tarifas exatas de pedágio quando disponíveis |
| **EVENTOS E LOCAIS** | **Parcial (Estádios + Clima)** | Aba `#view-estadios` (`www/index.html`) e consulta Open-Meteo em `drones-reports.js` | Agregar provedor contextual de feriados, calendário esportivo/cultural e condições públicas locais. |
| **CONECTIVIDADE** (Operadoras) | **Parcial (Enlace Local)** | `evaluateSignalShadow()` em `nexo-engine.js` e `#localConnectivityExpandableBody` (`www/index.html`) | Agregar camada estimada de cobertura móvel (TIM, Vivo, Claro) e registro colaborativo de trechos sem sinal. |
| **APOIO E SERVIÇOS** | **Parcial (Hospitais / PMMG / APH)** | `territory-units.js` (`evaluateAzimuteHospitalRanking`), `aph-offline.js` + `aph-view.html`, `shake-action.js` | Expandir diretório geográfico aditivo (postos, oficinas, restaurantes, hotéis e serviços públicos). |
| **HISTÓRICO E MISSÕES & GERENCIADOR DE IA** | **Planejado** | Apenas `sim_logs` / `addressSamples` em `az-idb.js` e notas em `firebase-persistence.js` | Criar gerenciador opcional de histórico de missões/viagens e adaptadores opcionais de IA (mantendo Custo Zero offline). |

---

## 3. Estrutura Atual Identificada no Repositório

```text
azimute-3.0.1/
├── ARCHITECTURE.md                  # Referência oficial da arquitetura evolutiva e diretriz aditiva
├── README.md                        # Visão geral Web/PWA + APK Capacitor e workflows
├── capacitor.config.json            # Empacotamento Capacitor pointing -> www/
├── package.json                     # Scripts de verificação e testes (check, test:unit, test:e2e, test)
├── .github/workflows/
│   ├── build-apk.yml                # Build Gradle Android APK (Capacitor + permissões/foreground services)
│   └── pages.yml                    # Deploy estático da pasta www/ no GitHub Pages
├── docs/
│   ├── APK_SIGNING.md               # Assinatura release com keystore fixa
│   ├── ARCHITECTURE.md              # Espelho/ponte técnica dos pilares implementados
│   └── EVENT_CONTRACTS.md           # Catálogo de tópicos oficiais em AzRuntime.events
├── native/android/                  # MainActivity (PTT Fone P2 + MediaSession), AzimuteNativePlugin,
│                                    # AzimuteQthService (Bairro em destaque na tela bloqueada), Overlay Pilot 2
├── tests/
│   ├── syntax-audit.mjs             # Auditoria sintática, zero-emoji em UI tática e cobertura 100% em www/sw.js
│   ├── unit-nexos-dji.mjs           # Testes unitários: AzRuntime, Outbox, QR, NEXO, DJI XMP/LRF, IDB, Shake 3x, Java
│   └── e2e-map.mjs                  # Suíte E2E em Chromium headless via CDP (MapLibre, gestos, PTT, salas, simulador)
└── www/
    ├── index.html                   # SPA principal + abas (Início, Unidades, Mapa, APH [lazy], Estádios, Drones, Funções, Ajustes)
    ├── sw.js                        # Cache shell + cache de tiles offline (ASSETS auditado automaticamente)
    ├── css/                         # Tokens DTCG/OKLCH, base, layout e componentes
    ├── data/shards/                 # Shards locais (unidades-rmbh.json)
    ├── sim/simulador.html           # Simulador 3D isolado com suporte a Controle USB Modo 2 e ?embed=1
    └── js/
        ├── app.js                   # Shell UI, navegação showView(), temas, limpeza de dados e modais (ex.: #azNexoModal)
        ├── core/                    # az-runtime.js, az-contracts.js, gps-kalman-filter.js, az-crypto.js, az-idb.js,
        │                            # nexos-sdk.js, storage-state.js, firebase-persistence.js
        ├── map/pmtiles-adapter.js   # Leitor PMTiles v3 puro JS (IndexedDB + Range HTTP)
        ├── ui/mission-modes.js      # Modos Patrulha / Tático / AERO + integrador do Simulador 3D em Drones
        └── modules/
            ├── map-core.js          # MapLibre WebGL, bússola/heading-up, botão centralizar, Orbe/Pulso, quadrantes
            ├── map-layers.js        # Sala tática MQTT (cifrada + senha), alfinetes, rotas, geofence, BroadcastChannel
            ├── orientation-orbe.js  # Leitura de bússola e UI do Orbe (módulo estável isolado)
            ├── territory-units.js   # QTH completo (numeral exato/estimado Overpass/IDB), hospitais de referência, jurisdição
            ├── group-comms.js       # Chat/grupo, acordeão global, ponte hardware PTT P2 + Volume
            ├── shake-action.js      # Gesto físico Sacudir 3x -> Hospital de referência (configurável em Ajustes)
            ├── drones-reports.js    # Operações RPAS, meteorologia local Open-Meteo e notificação Web QTH
            ├── dji-m3e-ingest.js    # Parser EXIF/XMP DJI M3E/M3T e plotagem FOV/LRF
            ├── drone-live-rx.js     # Stream opt-in WHEP/HLS/Snapshot/P2P e monitor PiP sobre o mapa
            ├── perf-ui.js           # Controles de performance GPU/sem-blur
            ├── radio-converter.js   # Conversor offline Motorola <-> Baofeng (CTCSS/DCS)
            ├── aph/                 # aph-offline.js + aph-view.html (carregado sob demanda)
            ├── comms/ptt-worklet.js # Captura PCM 16 kHz fora da main thread
            ├── nexo/nexo-engine.js  # Pipeline determinístico 5 estágios (NEXO)
            │   ├── nexo-central.js  # NEXO WEB (Entrega 1): Central de Contexto, Ponte IA, Importador e Histórico
            │   ├── nexo-ai-provider.js # Conexão API direta (Gemini / ChatGPT / Groq / ElevenLabs voz clonada)
            │   ├── az-catalog.js    # Catálogo Interno de Ferramentas do AZIMUTE
            │   └── nexo-orchestrator.js # Orbe Meta-AI, chat unificado e gravação por segurar-para-falar
            ├── deslocamento/        # deslocamento-engine.js (rotas, alternativas, paradas e progresso)
            ├── tac/                 # Dock, caneta, plantas, QR tático e exportador KML/KMZ
            └── voice/voice-tactical.js # NEXO VOZ (síntese e fonética NATO)
```

---

## 4. Responsabilidades e Formas de Integração

### Hierarquia Funcional
- **Plataforma (`AZIMUTE`):** Hospeda navegação, tema matte, armazenamento local/offline e interface única Web + Android.
- **Cérebro (`NEXO`):** Consome estado de GPS, QTH, rota, rede e pacotes offline via `AzRuntime.events` e publica `nexo:briefing_ready`, mantendo regras determinísticas e Custo Zero mesmo sem IA externa.
- **Agentes & Aquisição (`RECON` -> `NOMAD`):** `RECON` ingere mídia e telemetria externa (drones, fotos, KML/KMZ, levantamentos); `NOMAD` consome dados territoriais e do `RECON` para consolidar leitura do terreno e marcadores.
- **Módulos Especializados (`DESLOCAMENTO`, `EVENTOS E LOCAIS`, `CONECTIVIDADE`, `APOIO E SERVIÇOS`, `MAPAS E CAMADAS`):** Expõem apenas as visualizações essenciais ao operador, publicando estado confiável via `AzContracts.createTrustedDatum(...)`.
- **Serviços Internos (`MOTOR DE EVENTOS`, `NEXO VOZ`, `HISTÓRICO`, `SINCRONIZAÇÃO`, `GERENCIADOR DE IA`):** Operam em segundo plano escutando `window.AZIMUTE_BUS` (`window.AzRuntime.events`), sem se tornarem novas abas de menu.

### Contrato de Integração Entre Módulos
1. **Barramento Único:** Comunicação exclusivamente via `window.AzRuntime.events.on/emit` com tópicos registrados em `www/js/core/az-contracts.js` (ex.: `gps:fix`, `compass:heading`, `nexo:qth_updated`, `nexo:briefing_ready`, `drone:telemetry`, `ui:mission_mode`).
2. **Provedor Único de Hardware:** Apenas `az-runtime.js` gerencia `watchPosition` e sensores principais; novos módulos assinam `AzRuntime.gps.subscribe` e `AzRuntime.compass.subscribe`.
3. **Empacotamento Offline (`www/sw.js`):** Todo novo arquivo `.js`, `.html` ou shard `.json` sob `www/` deve ser adicionado ao array `ASSETS` de `www/sw.js` para manter o aplicativo instalável offline e aprovado em `tests/syntax-audit.mjs`.

---

## 5. Dependências e Limitações Atuais

- **Premissa Custo Zero:** APIs pagas ou servidores dedicados obrigatórios são proibidos no núcleo. Recursos com provedores externos (IA comercial, fontes extras, roteadores externos) devem entrar como **adaptadores opcionais** com fallback offline gracioso.
- **Orçamento de Boot e WebGL:** O aplicativo precisa continuar leve para Android de campo e PWA iOS; novos módulos de análise/planejamento devem ser carregados sob demanda (`lazy`), nunca inflando o boot inicial do `www/index.html` nem inserindo `backdrop-filter: blur` sobre o mapa MapLibre.
- **Proteção ao Código Sensível em Campo:** Alterações em `map-core.js`, `orientation-orbe.js`, `map-layers.js`, `MainActivity.java` e `AzimuteQthService.java` exigem preservação explícita de comportamento e validação automatizada nos 3 portões (`npm test`) + build CI no GitHub Actions.
- **Fontes Externas Planejadas:** Integrações futuras com IBGE, ANATEL, INMET, OpenStreetMap/Overpass ou provedores de IA dependem de conectividade eventual, limites de taxa gratuitos e cache local em `AzIdb` para não degradar operação em sombra de sinal.

---

## 6. Comandos de Validação Contínua

```bash
npm run check      # syntax-audit.mjs: sintaxe JS/HTML/MJS, zero emojis em UI tática e cobertura 100% em sw.js
npm run test:unit  # unit-nexos-dji.mjs: barramento, outbox, QR, NEXO, DJI XMP/LRF, IDB, Shake 3x e nativo Java
npm run test:e2e   # e2e-map.mjs: suíte completa no Chromium headless (WebGL, centralizar/giro, salas, PTT P2, estádios, sim 3D)
```

---

## 7. NEXO WEB & Central de Contextualização (4 Entregas Progressivas)

A evolução de pesquisa contextual transforma o NEXO em um orquestrador que recebe **Cidade/Destino + Objetivo** (`cidade`, `deslocamento`, `eventos`, `territorio`) e organiza inteligência verificável e operável dentro do próprio AZIMUTE.

### Central de Inteligência Artificial (Modos 1, 2 e 3)
1. **Modo 1 — Ponte por Prompt (`nexo-central.js` — Ativo / Custo Zero):** Gera um prompt técnico estruturado com o contexto do AZIMUTE, abre **ChatGPT** ou **Gemini** na conta do próprio usuário (ou copia o prompt) e reimporta o retorno em JSON ou texto estruturado. Nenhuma chave de API fica no frontend público.
2. **Modo 2 — Chave Própria do Usuário (Futuro):** Chamadas autenticadas via ponte segura/endpoint configurado pelo usuário, sem embutir segredos no código versionado.
3. **Modo 3 — IA Local Offline (Futuro):** Suporte a modelos locais no computador ou celular em campo sem internet.

### Princípio "IA Não Substitui Fonte Verificável"
- Todo resumo consolidado pelo NEXO distingue **Fatos Verificáveis / Fontes Oficiais** (IBGE, INMET / Open-Meteo, ANATEL, OpenStreetMap, Prefeitura, Concessionárias/ANTT e shards offline `AzIdb`) de **Pendentes de Validação**.
- A **Dupla Análise Comparativa** permite confrontar um parecer do **ChatGPT** com um parecer do **Gemini**, evidenciando pontos de consenso, divergências numéricas/factuais e recomendações de checagem.
- **Histórico Individual:** O painel `MINHAS PESQUISAS` armazena missões localmente por operador (namespace isolado), com exportação de roteiro direto para `DESLOCAMENTO` e marcação de pinos georreferenciados no MapLibre.

### Roteiro em 4 Entregas
| Entrega | Escopo Principal | Status |
| :--- | :--- | :--- |
| **ENTREGA 1 — NEXO WEB** | Central de Contextualização, seleção de cidade/objetivo, preferência ChatGPT/Gemini, Ponte por Prompt (Modo 1), importador JSON/texto, Dupla Análise comparativa, clima Open-Meteo + shard offline local, histórico individual e integração com `DESLOCAMENTO`. | **Implementada (v1.0)** |
| **ENTREGA 2 — FONTES REAIS** | Conectores públicos estruturados (IBGE municípios, INMET alertas, ANATEL ERBs/cobertura, concessionárias e agenda de eventos). | Planejada |
| **ENTREGA 3 — CONECTIVIDADE E CAMPO** | Camadas comparativas TIM/Vivo/Claro, consolidação de reconhecimento `NOMAD`/`RECON` e pacotes regionais offline completos. | Planejada |
| **ENTREGA 4 — APP E VOZ** | Operação guiada proativa via `NEXO VOZ`, histórico sincronizado autenticado do operador e telemetria integrada no APK Android. | Planejada |
