/* AZIMUTE — www/js/modules/nexo/az-catalog.js
 * Etapa 3 (NEXO PDF): Catalogo Interno Declarativo de Funcionalidades do AZIMUTE.
 * Permite ao NEXO explicar onde fica cada ferramenta, como usar, se roda offline e abri-la direto.
 */
(function (global) {
  "use strict";

  const INITIAL_CATALOG = [
    {
      id: "nexo",
      name: "NEXO (Copiloto Central)",
      location: "Rodape principal -> NEXO (ou Copiloto Flutuante)",
      purpose: "Interpretar sua necessidade em linguagem simples e acionar os modulos do AZIMUTE.",
      howToUse: "Digite ou fale o que pretende fazer (ex.: viajar para Juiz de Fora, ir ao estadio, achar hospital).",
      inputs: "Pergunta, cidade, destino ou comando de voz.",
      outputs: "Plano contextual com fontes verificaveis, atalhos diretos e avisos de voz.",
      permissions: "Microfone (opcional para voz), GPS (opcional).",
      offlineReady: true,
      keywords: ["nexo", "copiloto", "assistente", "ajuda", "pesquisa", "ia"],
      open: function () { if (typeof global.showView === "function") global.showView("nexo"); }
    },
    {
      id: "estadios",
      name: "Estadios e Arenas (Mineirao, Arena MRV, Independencia)",
      location: "Aba Unidades -> Card Estadios e Arenas (ou Acesso Rapido -> Estadios)",
      purpose: "Consultar croquis em tela cheia, setores, portoes mandante/visitante e acessos de eventos.",
      howToUse: "Entre em Unidades -> Estadios e toque no estadio. Toque no croqui para zoom em tela cheia.",
      inputs: "Selecao de estadio e sub-aba (Mapa, Portoes, Fluxo).",
      outputs: "Croqui interativo com zoom/pan, fluxos de torcida e rotas externas.",
      permissions: "Nenhuma.",
      offlineReady: true,
      keywords: ["estadio", "estadios", "mineirao", "arena mrv", "mrv", "independencia", "jogo", "portao", "setor", "evento", "futebol"],
      open: function () { if (typeof global.showView === "function") global.showView("estadios"); }
    },
    {
      id: "regioes",
      name: "Unidades (Batalhoes RMBH, Especializadas e Estadios)",
      location: "Rodape principal -> Unid.",
      purpose: "Listar batalhoes (1a e 2a RPM), cias, unidades especializadas, telefones e estadios.",
      howToUse: "Toque em Unid. no rodape, escolha a RPM/Especializada/Estadios ou busque por bairro.",
      inputs: "Nome de bairro, rua, unidade ou sigla.",
      outputs: "Contatos, enderecos, cias responsaveis e setores.",
      permissions: "Nenhuma.",
      offlineReady: true,
      keywords: ["unidade", "unidades", "batalhao", "bpm", "cia", "especializada", "rotam", "bope", "choque", "bptran", "telefone"],
      open: function () { if (typeof global.showView === "function") global.showView("regioes"); }
    },
    {
      id: "gps",
      name: "Mapa Tatico WebGL & Orbe",
      location: "Rodape principal -> Mapa (ou Acesso Rapido -> Mapa)",
      purpose: "Navegacao tatica em tempo real com giro por bussola, QTH, quadrantes, alfinetes e rotas.",
      howToUse: "Toque em Mapa. Use o botao centralizar ou o Orbe para alinhar a direcao.",
      inputs: "GPS e sensores de bussola/orientacao.",
      outputs: "Posicao filtrada (anti-drift), ruas de esquina, rotas e camadas locais.",
      permissions: "Localizacao (GPS).",
      offlineReady: true,
      keywords: ["mapa", "gps", "orbe", "rota", "alfinete", "pin", "rua", "bairro", "qth", "satelite", "numero", "casas"],
      open: function () { if (typeof global.showView === "function") global.showView("gps"); }
    },
    {
      id: "deslocamento",
      name: "DESLOCAMENTO (Planejador de Viagem)",
      location: "Aba Funcoes -> DESLOCAMENTO • Planejador de Viagem",
      purpose: "Comparar rotas alternativas, paradas recomendadas, consumo e acompanhar progresso ao vivo.",
      howToUse: "Informe origem e destino (ex.: BH -> Juiz de Fora) para gerar rota, pedagios e paradas.",
      inputs: "Cidade de origem, destino e consumo km/L.",
      outputs: "Distancia, tempo estimado, pontos de apoio no trajeto e acompanhamento percentual.",
      permissions: "GPS (opcional para progresso ao vivo).",
      offlineReady: true,
      keywords: ["deslocamento", "viagem", "viajar", "estrada", "rodovia", "combustivel", "pedagio", "parada", "trajeto"],
      open: function () {
        if (typeof global.azOpenDeslocamentoModal === "function") {
          global.azOpenDeslocamentoModal();
        } else if (typeof global.showView === "function") {
          global.showView("atalhos");
        }
      }
    },
    {
      id: "saude",
      name: "APH / Saude e Hospitais",
      location: "Rodape principal -> APH (ou Cruz Vermelha no topo / Sacudir 3x)",
      purpose: "Traçar rota rapida para o hospital mais proximo ou preferencial e consultar protocolos APH offline.",
      howToUse: "Toque na Cruz Vermelha no topo para rota externa imediata ou abra APH para ranking e protocolos.",
      inputs: "Coordenadas GPS ou preferencia de hospital nos Ajustes.",
      outputs: "Horario estimado de saida/chegada e abertura direta no Google Maps (Android) ou Apple Maps (iOS).",
      permissions: "Localizacao (GPS).",
      offlineReady: true,
      keywords: ["aph", "saude", "hospital", "socorro", "cruz vermelha", "emergencia", "upa", "joao xxiii", "odilon", "rcp", "protocolo"],
      open: function () { if (typeof global.showView === "function") global.showView("saude"); }
    },
    {
      id: "rpas",
      name: "Drones (RPAS) & Simulador 3D USB",
      location: "Aba Funcoes -> RPAS / Simulador (ou Personalizar Acesso Rapido)",
      purpose: "Avaliar vento e condicoes de voo (Open-Meteo), ingerir fotos DJI M3E/M3T e treinar no Simulador 3D.",
      howToUse: "Abra Drones para checar janela meteorologica ou inicie o Simulador 3D com controle USB Modo 2.",
      inputs: "GPS, telemetria climatica, fotos XMP DJI ou joystick USB.",
      outputs: "Parecer tecnico de voo, plotagem de alvo LRF/FOV no mapa e treino de pilotagem.",
      permissions: "Localizacao e USB (opcional).",
      offlineReady: true,
      keywords: ["drone", "drones", "rpas", "voo", "simulador", "controle", "usb", "m3e", "m3t", "vento", "meteorologia", "clima"],
      open: function () { if (typeof global.showView === "function") global.showView("rpas"); }
    },
    {
      id: "lock_qth",
      name: "QTH na Tela Bloqueada",
      location: "Aba Mapa -> Botao Tela Bloqueada (ou QTH ao Vivo)",
      purpose: "Exibir Bairro e Rua em tempo real como notificacao publica visivel na tela bloqueada ao apertar Power.",
      howToUse: "Toque no botao Tela Bloqueada para ligar o servico nativo no Android e aceitar notificacoes.",
      inputs: "GPS continuo do dispositivo.",
      outputs: "Cartao fixo visivel na lockscreen mesmo com bloqueio de pop-ups externos ativo.",
      permissions: "Notificacoes e Localizacao.",
      offlineReady: true,
      keywords: ["qth", "tela bloqueada", "bloqueio", "power", "notificacao", "bairro", "lockscreen"],
      open: function () {
        if (typeof global.showView === "function") global.showView("gps");
        const b = typeof document !== "undefined" && document.getElementById("azOpenLockQthDialogBtn");
        if (b) b.click();
      }
    },
    {
      id: "nexo_web",
      name: "NEXO WEB / IA Ponte (Modo 1) & Pesquisas",
      location: "Aba NEXO -> Pesquisas & IA Ponte (ou Funcoes -> NEXO)",
      purpose: "Montar prompts contextuais para ChatGPT/Gemini, comparar duas respostas e salvar missoes por usuario.",
      howToUse: "Escolha a cidade, gere o prompt Modo 1 ou cole o retorno da IA para consolidar fatos e pendencias.",
      inputs: "Municipio, objetivo e resposta JSON ou texto da IA.",
      outputs: "Relatorio por categorias, consenso/divergencia, pinos no mapa e historico pessoal.",
      permissions: "Internet apenas para clima/abertura de IA externa.",
      offlineReady: true,
      keywords: ["ponte", "chatgpt", "gemini", "prompt", "dupla", "analise", "relatorio", "pesquisas", "historico"],
      open: function () {
        if (typeof global.azOpenNexoModal === "function") global.azOpenNexoModal();
      }
    },
    {
      id: "radio_conv",
      name: "Conversor de Radio & Sala de Grupo PTT",
      location: "Aba Funcoes -> Conversor de Radio / Grupo PTT no Mapa",
      purpose: "Converter canais/subtons Motorola <-> Baofeng e operar PTT por fone P2 em sala cifrada.",
      howToUse: "Entre em Funcoes -> Conversor de Radio ou abra Grupo no Mapa informando nome, sala e senha.",
      inputs: "Canal/frequencia ou nome/sala/senha da equipe.",
      outputs: "Subtons CTCSS/DCS e canal de voz/texto cifrado.",
      permissions: "Microfone para PTT.",
      offlineReady: true,
      keywords: ["radio", "motorola", "baofeng", "ptt", "fone", "p2", "grupo", "sala", "comunicacao", "ctcss"],
      open: function () {
        if (typeof global.azOpenRadioConvModal === "function") global.azOpenRadioConvModal();
        else if (typeof global.showView === "function") global.showView("atalhos");
      }
    },
    {
      id: "configuracoes",
      name: "Ajustes (Tela 100%, Nao Perturbe, Sacudir 3x e Voz)",
      location: "Rodape principal -> Ajustes",
      purpose: "Configurar tela 100% imersiva, bloqueio de notificacoes externas (WhatsApp), hospital alvo, Sacudir 3x e NEXO Voice.",
      howToUse: "Abra Ajustes no rodape, expanda a secao desejada e salve.",
      inputs: "Preferencias do operador.",
      outputs: "Comportamento persistido localmente por aparelho.",
      permissions: "Acesso Nao Perturbe (opcional para DND) e sensor de movimento.",
      offlineReady: true,
      keywords: ["ajuste", "ajustes", "configuracao", "configuracoes", "tela cheia", "imersivo", "whatsapp", "notificacao", "sacudir", "shake", "voz", "limpeza"],
      open: function () { if (typeof global.showView === "function") global.showView("configuracoes"); }
    }
  ];

  const dynamicEntries = [];

  function getCatalog() {
    const map = Object.create(null);
    INITIAL_CATALOG.concat(dynamicEntries).forEach(function (item) {
      if (item && item.id) map[item.id] = item;
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function registerTool(entry) {
    if (!entry || !entry.id || !entry.name) return false;
    const idx = dynamicEntries.findIndex(function (x) { return x.id === entry.id; });
    if (idx !== -1) dynamicEntries[idx] = entry;
    else dynamicEntries.push(entry);
    return true;
  }

  function norm(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  const STOP_WORDS = new Set([
    "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas",
    "me", "te", "se", "lhe", "um", "uma", "uns", "umas", "o", "a", "os", "as",
    "e", "ou", "por", "pra", "para", "com", "sem", "sob", "sobre",
    "que", "qual", "quais", "quem", "como", "onde", "quando", "porque",
    "isso", "isto", "aquilo", "este", "esta", "esse", "essa", "aquele", "aquela",
    "eu", "tu", "ele", "ela", "eles", "elas", "voce", "meu", "minha", "meus", "minhas",
    "seu", "sua", "seus", "suas", "ter", "ser", "estar", "haver", "fazer",
    "poder", "pode", "poderia", "quero", "queria", "preciso", "precisar",
    "conte", "fale", "falar", "diga", "dizer", "saber", "sabe", "sei",
    "curiosidade", "assunto", "qualquer", "coisa", "algo", "muito", "muita",
    "pouco", "pouca", "bem", "bom", "boa", "aqui", "ali", "hoje", "agora",
    "mais", "menos", "nao", "sim", "fica", "esta"
  ]);
  const SHORT_KEYWORDS = new Set(["ia", "p2", "k9", "qr", "bh", "3d", "uf", "mg", "1a", "2a"]);

  function findTools(query) {
    const q = norm(query);
    if (!q) return getCatalog();
    const tokens = q.split(/[^a-z0-9]+/).filter(function (t) {
      return !STOP_WORDS.has(t) && (t.length >= 3 || SHORT_KEYWORDS.has(t));
    });
    if (!tokens.length) return [];
    const scored = [];
    getCatalog().forEach(function (item) {
      let score = 0;
      const nameN = norm(item.name);
      const purpN = norm(item.purpose + " " + item.location);
      const kws = (item.keywords || []).map(norm);
      const nameTokens = nameN.split(/[^a-z0-9]+/).filter(Boolean);
      const purpTokens = purpN.split(/[^a-z0-9]+/).filter(Boolean);
      if (q.length >= 4 && nameN.indexOf(q) !== -1) score += 10;
      tokens.forEach(function (tok) {
        if (kws.indexOf(tok) !== -1) score += 6;
        else if (tok.length >= 4 && kws.some(function (k) { return k.indexOf(tok) !== -1 || (k.length >= 4 && tok.indexOf(k) !== -1); })) score += 3;
        if (nameTokens.indexOf(tok) !== -1) score += 4;
        else if (tok.length >= 4 && nameN.indexOf(tok) !== -1) score += 2;
        if (tok.length >= 4 && purpTokens.indexOf(tok) !== -1) score += 2;
      });
      if (score > 0) scored.push({ item, score });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.map(function (s) { return s.item; });
  }

  function openToolById(toolId) {
    const hit = getCatalog().find(function (t) { return t.id === toolId; });
    if (!hit || typeof hit.open !== "function") return false;
    try {
      hit.open();
      return true;
    } catch (_) {
      return false;
    }
  }

  const api = {
    getCatalog,
    registerTool,
    findTools,
    openToolById
  };

  global.AzCatalog = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
