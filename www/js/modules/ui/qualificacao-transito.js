/* AZIMUTE — Modo Qualificacao (Dossie de Abordagem, Envolvidos, PDF, DIAO, Alarme) & Inteligencia de Transito */
(function initAzQualificacaoTransito(global) {
  "use strict";

  const doc = global.document;
  const DOSSIERS_KEY = "az_qualificacao_dossiers_v1";
  const ALARMS_KEY = "az_qualificacao_alarms_v1";
  const CUSTOM_PATIOS_KEY = "az_transito_patios_v1";
  const CTB_FAVORITES_KEY = "az_ctb_favorites_v1";
  let ctbFilterMode = "all";
  const MAX_DOSSIERS = 40;
  const MAX_PDF_BYTES = 1800000;

  const SYSTEM_URLS = {
    diao: "https://diao.sids.mg.gov.br/",
    reds: "https://api-sso.sids.mg.gov.br/authenticationendpoint/login.do?client_id=kT8uHiArnyXY4UrLHxYwEcaJsIUa&commonAuthCallerPath=%2Foauth2%2Fauthorize&forceAuth=false&passiveAuth=false&redirect_uri=https%3A%2F%2Fweb.sids.mg.gov.br%2Freds%2Findex.do&response_type=code&scope=openid&tenantDomain=carbon.super&sessionDataKey=0d7a6245-ae7c-4816-a15e-68d8167dfe8d&relyingParty=kT8uHiArnyXY4UrLHxYwEcaJsIUa&type=oidc&sp=REDS&isSaaSApp=false&authenticators=BasicAuthenticator%3ALOCAL",
    ementario: "https://ementario.policiamilitar.mg.gov.br/principal"
  };

  const CTB_CATALOG = [
    { art: "Art. 162 I", desc: "Dirigir veiculo sem possuir CNH, PPD ou ACC", grav: "Gravissima (3x)", valorMulta: "R$ 880,41", competencia: "Estadual / Federal", medida: "Retencao do veiculo ate apresentacao de condutor habilitado", keywords: ["cnh", "habilitacao", "sem carteira", "inabilitado", "ppd"] },
    { art: "Art. 162 V", desc: "Dirigir com CNH ou PPD vencida ha mais de 30 dias", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual / Federal", medida: "Retencao do veiculo ate apresentacao de condutor habilitado", keywords: ["vencida", "cnh vencida", "validade"] },
    { art: "Art. 165", desc: "Dirigir sob influencia de alcool ou substancia psicoativa", grav: "Gravissima (10x)", valorMulta: "R$ 2.934,70", competencia: "Estadual / Federal", medida: "Recolhimento da CNH e retencao do veiculo", keywords: ["alcool", "embriaguez", "bafometro", "etilometro"] },
    { art: "Art. 165-A", desc: "Recusar-se a ser submetido a teste de alcoolemia", grav: "Gravissima (10x)", valorMulta: "R$ 2.934,70", competencia: "Estadual / Federal", medida: "Recolhimento da CNH e retencao do veiculo", keywords: ["recusa", "etilometro", "bafometro"] },
    { art: "Art. 175", desc: "Utilizar veiculo para demonstrar ou exibir manobra perigosa (arrancada, derrapagem)", grav: "Gravissima (10x)", valorMulta: "R$ 2.934,70", competencia: "Estadual", medida: "Recolhimento do documento e remocao do veiculo", keywords: ["manobra", "racha", "borrachao", "grau", "empinar"] },
    { art: "Art. 209", desc: "Transpor bloqueio viario policial ou evadir-se para nao efetuar pagamento de pedagio", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Federal / Estadual", medida: "Autuacao direta (Art. 209-A: R$ 195,23 pedagio)", keywords: ["bloqueio", "pedagio", "evasao", "rodovia", "prf"] },
    { art: "Art. 230 I", desc: "Conduzir veiculo com lacre, inscricao do chassi ou placa violado/falsificado", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Remocao do veiculo (verificar crime Art. 311 CP)", keywords: ["lacre", "adulterado", "chassi", "placa adulterada", "clonado"] },
    { art: "Art. 230 IV", desc: "Conduzir veiculo sem qualquer uma das placas de identificacao", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Remocao do veiculo", keywords: ["sem placa", "faltando placa", "placa ausente"] },
    { art: "Art. 230 V", desc: "Conduzir veiculo nao registrado ou nao devidamente licenciado (CRLV vencido)", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Remocao do veiculo", keywords: ["licenciamento", "crlv", "documento atrasado", "nao licenciado", "atrasado"] },
    { art: "Art. 230 VI", desc: "Conduzir veiculo com placas ilegíveis ou sem condicoes de visibilidade", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Remocao do veiculo", keywords: ["ilegivel", "suja", "dobrada", "raspada", "visibilidade", "apagada"] },
    { art: "Art. 230 VII", desc: "Conduzir veiculo com cor ou caracteristica alterada sem autorizacao", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Estadual", medida: "Retencao do veiculo para regularizacao", keywords: ["cor alterada", "rebaixado", "suspensao", "envelopado", "xenon", "led", "alterada"] },
    { art: "Art. 230 IX", desc: "Conduzir veiculo sem equipamento obrigatorio ou ineficiente/inoperante", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Estadual", medida: "Retencao do veiculo para regularizacao", keywords: ["retrovisor", "cinto", "estepe", "seta", "luz de freio", "equipamento", "silencioso"] },
    { art: "Art. 230 XI", desc: "Conduzir veiculo com descarga livre ou silenciador defeituoso", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Estadual", medida: "Retencao do veiculo para regularizacao", keywords: ["escapamento", "descarga livre", "barulho", "cano aberto", "kadron"] },
    { art: "Art. 230 XVI", desc: "Conduzir veiculo com vidros cobertos por pelicula em desacordo (insulfilm)", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Estadual", medida: "Retencao do veiculo para regularizacao", keywords: ["insulfilm", "pelicula", "vidro escuro", "parabrisa"] },
    { art: "Art. 230 XVIII", desc: "Conduzir veiculo em mau estado de conservacao comprometendo seguranca (pneu careca)", grav: "Grave", valorMulta: "R$ 195,23", competencia: "Estadual", medida: "Retencao do veiculo para regularizacao", keywords: ["pneu", "careca", "liso", "trincado", "parabrisa trincado", "conservacao", "freio"] },
    { art: "Art. 230 XXII", desc: "Conduzir veiculo com defeito no sistema de iluminacao/sinalizacao ou lampada queimada", grav: "Media", valorMulta: "R$ 130,16", competencia: "Estadual", medida: "Autuacao (atentar para risco noturno / retencao se aplicavel)", keywords: ["farol", "lanterna", "queimado", "apagado", "iluminacao", "luz"] },
    { art: "Art. 231 V", desc: "Transitar com excesso de peso ou dimensoes sem autorizacao em rodovia", grav: "Media (+ acrescimo)", valorMulta: "R$ 130,16+", competencia: "Federal", medida: "Retencao do veiculo e transbordo da carga excedente", keywords: ["excesso peso", "balanca", "caminhao", "carga", "rodovia", "federal", "prf"] },
    { art: "Art. 244 I", desc: "Conduzir motocicleta sem capacete de seguranca ou viseira/oculos", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Recolhimento da CNH / retencao ou remocao conforme situacao", keywords: ["capacete", "moto", "motocicleta", "viseira"] },
    { art: "Art. 244 II", desc: "Conduzir motocicleta transportando passageiro sem capacete", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Recolhimento da CNH / retencao", keywords: ["garupa", "passageiro", "capacete", "moto"] },
    { art: "Art. 252 PU", desc: "Dirigir segurando ou manuseando telefone celular", grav: "Gravissima", valorMulta: "R$ 293,47", competencia: "Estadual", medida: "Autuacao direta em campo", keywords: ["celular", "telefone", "digitando", "manuseando"] },
    { art: "Art. 309 CTB", desc: "Dirigir sem CNH ou cassado gerando perigo de dano (Crime de Transito)", grav: "Crime (Detencao)", valorMulta: "Judicial / Detencao", competencia: "Estadual / Federal", medida: "Conducao / TCO ou Flagrante conforme dinamica + Art. 162 I", keywords: ["crime", "perigo", "fuga", "colisao", "sem cnh"] }
  ];

  const DEFAULT_PATIOS = [
    { id: "patio-bh-central", nome: "Patio Detran-MG Gameleira (Polo Central)", regiao: "BH Oeste / 5o BPM / Centro", endereco: "Av. Amazonas, 5580 - Gameleira, Belo Horizonte - MG", telefone: "(31) 3371-4100", horario: "24h Plantao" },
    { id: "patio-bh-norte", nome: "Patio Credenciado Venda Nova / Pampulha", regiao: "BH Norte / 13o BPM / 49o BPM", endereco: "Av. Vilarinho, 4100 - Venda Nova, Belo Horizonte - MG", telefone: "(31) 3451-2200", horario: "24h Plantao" },
    { id: "patio-bh-barreiro", nome: "Patio Credenciado Barreiro", regiao: "BH Barreiro / 41o BPM", endereco: "Av. Olinto Meireles, 1850 - Barreiro, Belo Horizonte - MG", telefone: "(31) 3384-6500", horario: "24h Plantao" },
    { id: "patio-bh-leste", nome: "Patio Credenciado Leste / Floresta", regiao: "BH Leste / 16o BPM / 22o BPM", endereco: "Av. dos Andradas, 3420 - Santa Efigenia, Belo Horizonte - MG", telefone: "(31) 3241-8890", horario: "24h Plantao" },
    { id: "patio-contagem", nome: "Patio Credenciado Contagem (CEASA / Industrial)", regiao: "Contagem / 18o BPM / 39o BPM", endereco: "BR-040 Km 688 - Guanabara, Contagem - MG", telefone: "(31) 3352-7740", horario: "24h Plantao" },
    { id: "patio-betim", nome: "Patio Credenciado Betim", regiao: "Betim / 33o BPM / 66o BPM", endereco: "Av. Marco Tulio Isaac, 2900 - Betim - MG", telefone: "(31) 3532-1900", horario: "24h Plantao" },
    { id: "patio-neves", nome: "Patio Credenciado Ribeirao das Neves", regiao: "Ribeirao das Neves / 40o BPM", endereco: "Rod. LMG-806 Km 4 - Justinopolis, Ribeirao das Neves - MG", telefone: "(31) 3638-5100", horario: "24h Plantao" },
    { id: "patio-santa-luzia", nome: "Patio Credenciado Santa Luzia / Sabara", regiao: "Santa Luzia / 35o BPM / 61o BPM", endereco: "Av. Brasilia, 2140 - Sao Benedito, Santa Luzia - MG", telefone: "(31) 3641-9020", horario: "Plantao 24h" }
  ];

  let draftDossier = null;
  let alarmTimerHandle = null;
  let activeTransitoPhoto = { dataUrl: "", base64: "", mimeType: "image/jpeg" };

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeJsonParse(raw, fallback) {
    try {
      const parsed = JSON.parse(raw);
      return parsed != null ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function readStorageList(key) {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(key) : "";
      const arr = raw ? safeJsonParse(raw, []) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeStorageList(key, arr) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify(arr || []));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function captureQthSnapshot() {
    const now = new Date();
    const pad = function (n) { return String(n).padStart(2, "0"); };
    const dateStr = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear();
    const timeStr = pad(now.getHours()) + ":" + pad(now.getMinutes()) + ":" + pad(now.getSeconds());
    let qth = "";
    try {
      if (global.azLatestTrustedQth) qth = String(global.azLatestTrustedQth);
      else if (global.hudCurrentStreet) qth = String(global.hudCurrentStreet);
    } catch (_) {}
    if (!qth && doc) {
      const el = doc.getElementById("qth-street") || doc.getElementById("headerQthBannerText");
      if (el) qth = String(el.textContent || "").trim();
    }
    const lat = global.lastGpsPos && typeof global.lastGpsPos.lat === "number" ? global.lastGpsPos.lat : null;
    const lng = global.lastGpsPos && typeof global.lastGpsPos.lng === "number" ? global.lastGpsPos.lng : null;
    const coords = (lat !== null && lng !== null) ? (lat.toFixed(5) + ", " + lng.toFixed(5)) : "";
    return {
      timestamp: now.toISOString(),
      dateStr: dateStr,
      timeStr: timeStr,
      qth: qth || "QTH nao resolvido",
      coords: coords
    };
  }

  function createEmptyDossier() {
    const geo = captureQthSnapshot();
    return {
      id: "qual_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
      createdAt: geo.timestamp,
      updatedAt: geo.timestamp,
      dateStr: geo.dateStr,
      timeStr: geo.timeStr,
      qth: geo.qth,
      coords: geo.coords,
      obs: "",
      envolvidos: [],
      veiculos: [],
      fotos: [],
      pdfs: []
    };
  }

  function ensureDraft() {
    if (!draftDossier) draftDossier = createEmptyDossier();
    return draftDossier;
  }

  async function copyTextSafe(text, btnEl) {
    const val = String(text || "").trim();
    if (!val) return false;
    if (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.copyNumberToClipboard === "function") {
      return global.AzPhotoNumbers.copyNumberToClipboard(val, btnEl);
    }
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(val);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function openExternalSystem(url, toolId, title) {
    if (global.AzExternalViewer && typeof global.AzExternalViewer.openUrl === "function") {
      global.AzExternalViewer.openUrl(url, { toolId: toolId, title: title });
    } else if (typeof global.azOpenExternalUrl === "function") {
      global.azOpenExternalUrl(url);
    } else if (typeof global.open === "function") {
      try { global.open(url, "_blank", "noopener,noreferrer"); } catch (_) {}
    }
  }

  function computeAgeFromBrDate(brDate) {
    const m = String(brDate || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!m) return "";
    const d = Number(m[1]), mo = Number(m[2]) - 1, y = Number(m[3]);
    if (y < 1900 || y > new Date().getFullYear()) return "";
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() < mo || (now.getMonth() === mo && now.getDate() < d)) age--;
    return age >= 0 && age <= 125 ? String(age) : "";
  }

  function mapScannerPayloadToForm(scannerData) {
    const data = scannerData || (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.getLastExtraction === "function" ? global.AzPhotoNumbers.getLastExtraction() : null);
    if (!data) return null;
    const cards = Array.isArray(data.cards) ? data.cards : [];
    const mapped = {
      nome: "",
      mae: "",
      pai: "",
      idade: "",
      doc: "",
      placa: "",
      chassi: "",
      obsParts: [],
      thumbs: []
    };
    cards.forEach(function (c) {
      const val = String((c && c.value) || "").trim();
      if (!val) return;
      const t = String(c.type || "").toLowerCase();
      const lbl = String(c.label || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if ((t === "nome" || (t === "texto" && /titular|nome/.test(lbl) && !/mae|pai/.test(lbl))) && !mapped.nome) {
        mapped.nome = val;
      } else if (t === "nome_mae" || t === "mae" || /mae/.test(lbl)) {
        mapped.mae = val;
      } else if (t === "nome_pai" || t === "pai" || /pai/.test(lbl)) {
        mapped.pai = val;
      } else if (t === "cpf" || t === "rg" || t === "cnh" || t === "cnh_reg") {
        mapped.doc = mapped.doc ? (mapped.doc + " | " + (c.label || t.toUpperCase()) + ": " + val) : ((c.label || t.toUpperCase()) + ": " + val);
      } else if (t === "placa") {
        mapped.placa = val;
      } else if (t === "chassi") {
        mapped.chassi = val;
      } else if (t === "date" && /nasc/.test(lbl) && !mapped.idade) {
        const age = computeAgeFromBrDate(val);
        if (age) mapped.idade = age;
        mapped.obsParts.push("Nascimento: " + val);
      } else {
        mapped.obsParts.push((c.label || t.toUpperCase()) + ": " + val);
      }
    });
    if (data.photoThumb) mapped.thumbs.push({ name: "Scanner", dataUrl: data.photoThumb });
    if (data.faceProbeThumb) mapped.thumbs.push({ name: "Abordado (Facial)", dataUrl: data.faceProbeThumb });
    if (data.faceRefThumb) mapped.thumbs.push({ name: "Referencia (Facial)", dataUrl: data.faceRefThumb });
    return mapped;
  }

  function importFromScanner(scannerData) {
    const modal = ensureModalDom();
    const d = ensureDraft();
    const mapped = mapScannerPayloadToForm(scannerData);
    if (!mapped) {
      if (typeof global.showToast === "function") global.showToast("Nenhuma leitura recente no Scanner para importar.");
      return false;
    }
    if (doc) {
      const setVal = function (id, v) { const el = doc.getElementById(id); if (el && v) el.value = v; };
      setVal("azQualifNome", mapped.nome);
      setVal("azQualifMae", mapped.mae);
      setVal("azQualifPai", mapped.pai);
      setVal("azQualifIdade", mapped.idade);
      setVal("azQualifDoc", mapped.doc);
      setVal("azQualifPlaca", mapped.placa);
      setVal("azQualifChassi", mapped.chassi);
      if (mapped.obsParts.length > 0) {
        const obsEl = doc.getElementById("azQualifObs");
        const cur = obsEl ? String(obsEl.value || "").trim() : "";
        const extra = mapped.obsParts.join(" | ");
        if (obsEl) obsEl.value = cur ? (cur + "\n" + extra) : extra;
      }
    }
    mapped.thumbs.forEach(function (th) {
      if (d.fotos.length < 12) d.fotos.push({ id: "img_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6), name: th.name, dataUrl: th.dataUrl });
    });
    if (modal) renderDraftUi();
    if (typeof global.showToast === "function") global.showToast("Dados do Scanner importados para Qualificacao.");
    return true;
  }

  function addInvolvedFromForm() {
    if (!doc) return null;
    const d = ensureDraft();
    const g = function (id) { const el = doc.getElementById(id); return el ? String(el.value || "").trim() : ""; };
    const nome = g("azQualifNome");
    const docVal = g("azQualifDoc");
    if (!nome && !docVal) {
      if (typeof global.showToast === "function") global.showToast("Informe ao menos o Nome ou Documento do envolvido.");
      return null;
    }
    const person = {
      id: "env_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
      papel: g("azQualifRole") || "Abordado",
      nome: nome || "Nao identificado",
      mae: g("azQualifMae"),
      pai: g("azQualifPai"),
      idade: g("azQualifIdade"),
      sexo: g("azQualifSexo") || "NI",
      doc: docVal,
      telefone: g("azQualifTel"),
      endereco: g("azQualifEndereco"),
      email: g("azQualifEmail")
    };
    d.envolvidos.push(person);
    ["azQualifNome", "azQualifMae", "azQualifPai", "azQualifIdade", "azQualifDoc", "azQualifTel", "azQualifEndereco", "azQualifEmail"].forEach(function (id) {
      const el = doc.getElementById(id);
      if (el) el.value = "";
    });
    renderDraftUi();
    return person;
  }

  function addVehicleFromForm() {
    if (!doc) return null;
    const d = ensureDraft();
    const g = function (id) { const el = doc.getElementById(id); return el ? String(el.value || "").trim() : ""; };
    const placa = g("azQualifPlaca").toUpperCase();
    const chassi = g("azQualifChassi").toUpperCase();
    const modeloCor = g("azQualifModeloCor");
    if (!placa && !chassi && !modeloCor) {
      if (typeof global.showToast === "function") global.showToast("Informe Placa, Chassi ou Modelo/Cor do veiculo.");
      return null;
    }
    const lastEnv = d.envolvidos.length > 0 ? d.envolvidos[d.envolvidos.length - 1] : null;
    const veh = {
      id: "veh_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
      placa: placa || "--",
      modeloCor: modeloCor || "--",
      chassi: chassi,
      condutorVinculado: g("azQualifCondutorNome") || (lastEnv ? lastEnv.nome : "")
    };
    d.veiculos.push(veh);
    ["azQualifPlaca", "azQualifModeloCor", "azQualifChassi", "azQualifCondutorNome"].forEach(function (id) {
      const el = doc.getElementById(id);
      if (el) el.value = "";
    });
    renderDraftUi();
    return veh;
  }

  function handleDossierPhotosInput(files) {
    const d = ensureDraft();
    const list = Array.from(files || []).slice(0, 6);
    if (!list.length) return Promise.resolve(0);
    return Promise.all(list.map(function (file) {
      return new Promise(function (resolve) {
        const reader = new FileReader();
        reader.onload = function () {
          const img = new Image();
          img.onload = function () {
            try {
              const sc = Math.min(1, 720 / Math.max(1, img.width, img.height));
              const cv = doc.createElement("canvas");
              cv.width = Math.max(32, Math.round(img.width * sc));
              cv.height = Math.max(32, Math.round(img.height * sc));
              cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
              d.fotos.push({
                id: "img_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
                name: file.name || "foto.jpg",
                dataUrl: cv.toDataURL("image/jpeg", 0.55)
              });
            } catch (_) {}
            resolve(true);
          };
          img.onerror = function () { resolve(false); };
          img.src = String(reader.result || "");
        };
        reader.onerror = function () { resolve(false); };
        reader.readAsDataURL(file);
      });
    })).then(function (res) {
      renderDraftUi();
      return res.filter(Boolean).length;
    });
  }

  function attachPdfFile(file) {
    const d = ensureDraft();
    if (!file) return Promise.resolve({ ok: false, reason: "missing_file" });
    if (file.size > MAX_PDF_BYTES) {
      const msg = "PDF acima de 1.8 MB para armazenamento offline local (" + Math.round(file.size / 1024) + " KB).";
      if (typeof global.showToast === "function") global.showToast(msg);
      return Promise.resolve({ ok: false, reason: "too_large", message: msg });
    }
    return new Promise(function (resolve) {
      const reader = new FileReader();
      reader.onload = function () {
        const rec = {
          id: "pdf_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
          name: file.name || "documento.pdf",
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
          dataUrl: String(reader.result || ""),
          addedAt: new Date().toISOString()
        };
        d.pdfs.push(rec);
        renderDraftUi();
        if (typeof global.showToast === "function") global.showToast("PDF anexado: " + rec.name);
        resolve({ ok: true, pdf: rec });
      };
      reader.onerror = function () { resolve({ ok: false, reason: "read_error" }); };
      reader.readAsDataURL(file);
    });
  }

  function buildDossierSummaryText(d) {
    const dos = d || ensureDraft();
    const lines = [
      "QUALIFICACAO DE ABORDAGEM — AZIMUTE",
      "Data/Hora: " + (dos.dateStr || "--") + " " + (dos.timeStr || "--"),
      "QTH: " + (dos.qth || "--") + (dos.coords ? (" (" + dos.coords + ")") : "")
    ];
    if (Array.isArray(dos.envolvidos) && dos.envolvidos.length) {
      lines.push("--- ENVOLVIDOS (" + dos.envolvidos.length + ") ---");
      dos.envolvidos.forEach(function (p, idx) {
        lines.push(
          (idx + 1) + ". [" + String(p.papel || "ABORDADO").toUpperCase() + "] " + p.nome +
          (p.idade ? (" | Idade: " + p.idade) : "") +
          (p.sexo && p.sexo !== "NI" ? (" | Sexo: " + p.sexo) : "") +
          (p.doc ? (" | Doc: " + p.doc) : "") +
          (p.mae ? (" | Mae: " + p.mae) : "") +
          (p.pai ? (" | Pai: " + p.pai) : "") +
          (p.telefone ? (" | Tel: " + p.telefone) : "") +
          (p.endereco ? (" | End: " + p.endereco) : "") +
          (p.email ? (" | E-mail: " + p.email) : "")
        );
      });
    }
    if (Array.isArray(dos.veiculos) && dos.veiculos.length) {
      lines.push("--- VEICULOS (" + dos.veiculos.length + ") ---");
      dos.veiculos.forEach(function (v, idx) {
        lines.push((idx + 1) + ". Placa: " + v.placa + " | Modelo/Cor: " + v.modeloCor + (v.chassi ? (" | Chassi: " + v.chassi) : "") + (v.condutorVinculado ? (" | Vinculo: " + v.condutorVinculado) : ""));
      });
    }
    if (dos.obs) lines.push("Observacoes: " + dos.obs);
    if (dos.pdfs && dos.pdfs.length) lines.push("PDFs anexados: " + dos.pdfs.map(function (p) { return p.name; }).join(", "));
    return lines.join("\n");
  }

  function saveCurrentDossier() {
    const d = ensureDraft();
    if (doc) {
      const obsEl = doc.getElementById("azQualifObs");
      const qthEl = doc.getElementById("azQualifQthInput");
      if (obsEl) d.obs = String(obsEl.value || "").trim();
      if (qthEl && String(qthEl.value || "").trim()) d.qth = String(qthEl.value || "").trim();
      // Se o militar preencheu o formulario mas esqueceu de clicar em "+ Envolvido", inclui automaticamente
      const nomePending = String((doc.getElementById("azQualifNome") || {}).value || "").trim();
      const docPending = String((doc.getElementById("azQualifDoc") || {}).value || "").trim();
      if (nomePending || docPending) addInvolvedFromForm();
      const placaPending = String((doc.getElementById("azQualifPlaca") || {}).value || "").trim();
      if (placaPending) addVehicleFromForm();
    }
    d.updatedAt = new Date().toISOString();
    const list = readStorageList(DOSSIERS_KEY).filter(function (x) { return x && x.id !== d.id; });
    list.unshift(JSON.parse(JSON.stringify(d)));
    if (list.length > MAX_DOSSIERS) list.length = MAX_DOSSIERS;
    writeStorageList(DOSSIERS_KEY, list);
    renderSavedDossiersList();
    if (typeof global.showToast === "function") global.showToast("Dossie salvo para registro posterior (" + list.length + ").");
    return d;
  }

  function loadDossiersList() {
    return readStorageList(DOSSIERS_KEY);
  }

  function deleteDossier(id) {
    const next = readStorageList(DOSSIERS_KEY).filter(function (x) { return x && x.id !== id; });
    writeStorageList(DOSSIERS_KEY, next);
    renderSavedDossiersList();
    return next;
  }

  function reopenDossier(id) {
    const found = readStorageList(DOSSIERS_KEY).find(function (x) { return x && x.id === id; });
    if (!found) return false;
    draftDossier = JSON.parse(JSON.stringify(found));
    renderDraftUi();
    return true;
  }

  function playAlarmChime() {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [880, 1174].forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.08, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.15);
      });
    } catch (_) {}
  }

  function scheduleAlarm(minutesOrTimeStr, noteText, opts) {
    const o = opts || {};
    const now = Date.now();
    let triggerMs = now + 15 * 60000;
    const raw = String(minutesOrTimeStr || "").trim();
    if (typeof o.triggerAtMs === "number") {
      triggerMs = o.triggerAtMs;
    } else if (/^\d{1,3}$/.test(raw)) {
      triggerMs = now + Math.max(1, Number(raw)) * 60000;
    } else if (/^\d{2}:\d{2}$/.test(raw)) {
      const parts = raw.split(":");
      const dt = new Date();
      dt.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
      if (dt.getTime() <= now) dt.setDate(dt.getDate() + 1);
      triggerMs = dt.getTime();
    }

    const rec = {
      id: "alm_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
      triggerAtMs: triggerMs,
      triggerLabel: new Date(triggerMs).toTimeString().slice(0, 5),
      note: String(noteText || "").trim() || ("Concluir registro DIAO/REDS — " + (ensureDraft().qth || "Abordagem")),
      fired: false
    };
    const list = readStorageList(ALARMS_KEY);
    list.push(rec);
    writeStorageList(ALARMS_KEY, list);
    renderAlarmsList();
    if (global.Notification && global.Notification.permission === "default" && typeof global.Notification.requestPermission === "function") {
      try { global.Notification.requestPermission(); } catch (_) {}
    }
    if (typeof global.showToast === "function") {
      global.showToast("Lembrete agendado para " + rec.triggerLabel + ".");
    }
    return rec;
  }

  function checkDueAlarms(nowMsOverride) {
    const now = typeof nowMsOverride === "number" ? nowMsOverride : Date.now();
    const list = readStorageList(ALARMS_KEY);
    let changed = false;
    const firedList = [];
    list.forEach(function (alm) {
      if (!alm || alm.fired) return;
      if (Number(alm.triggerAtMs || 0) <= now) {
        alm.fired = true;
        alm.firedAt = new Date(now).toISOString();
        changed = true;
        firedList.push(alm);
      }
    });
    if (changed) {
      writeStorageList(ALARMS_KEY, list);
      renderAlarmsList();
      const silencedByGroup = Boolean(global.AzNomadCalendar && typeof global.AzNomadCalendar.isOperatorInActiveGroup === "function" && global.AzNomadCalendar.isOperatorInActiveGroup());
      firedList.forEach(function (alm) {
        if (!silencedByGroup) {
          playAlarmChime();
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
            try { global.AzVoiceTactical.speakDynamic("Lembrete de qualificacao: " + alm.note); } catch (_) {}
          }
          if (global.Notification && global.Notification.permission === "granted") {
            try { new global.Notification("AZIMUTE • Lembrete Qualificacao", { body: alm.note }); } catch (_) {}
          }
        }
        const alertMsg = (silencedByGroup ? "[SILENCIADO EM GRUPO] " : "") + "LEMBRETE QUALIFICACAO (" + alm.triggerLabel + "): " + alm.note;
        if (typeof global.showToast === "function") global.showToast(alertMsg, 7000);
      });
    }
    return firedList;
  }

  function startAlarmWatcher() {
    if (alarmTimerHandle) return;
    alarmTimerHandle = global.setInterval(function () { checkDueAlarms(); }, 10000);
    if (alarmTimerHandle && typeof alarmTimerHandle.unref === "function") {
      try { alarmTimerHandle.unref(); } catch (_) {}
    }
  }

  function searchCtbArticles(queryStr) {
    const q = String(queryStr || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (!q) return CTB_CATALOG.slice();
    const rawTokens = q.split(/\s+/).filter(Boolean);
    const tokens = rawTokens.filter(function (t) { return t.length >= 2 || /^\d+$/.test(t); });
    const useTokens = tokens.length ? tokens : rawTokens;
    const scored = [];
    CTB_CATALOG.forEach(function (item) {
      const hay = (item.art + " " + item.desc + " " + item.grav + " " + item.medida + " " + item.keywords.join(" "))
        .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let score = 0;
      useTokens.forEach(function (t) {
        if (hay.indexOf(t) >= 0) score += (t.length >= 4 ? 2 : 1);
      });
      if (score > 0) scored.push({ item: item, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.map(function (s) { return s.item; });
  }

  function getPatiosList(queryStr) {
    const custom = readStorageList(CUSTOM_PATIOS_KEY);
    const combined = custom.concat(DEFAULT_PATIOS);
    const q = String(queryStr || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (!q) return combined;
    return combined.filter(function (p) {
      const hay = ((p.nome || "") + " " + (p.regiao || "") + " " + (p.endereco || "")).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return hay.indexOf(q) >= 0;
    });
  }

  function addCustomPatio(nome, regiao, endereco, telefone) {
    const n = String(nome || "").trim();
    const e = String(endereco || "").trim();
    if (!n || !e) return null;
    const item = {
      id: "patio_usr_" + Date.now().toString(36),
      nome: n,
      regiao: String(regiao || "Unidade local").trim(),
      endereco: e,
      telefone: String(telefone || "--").trim(),
      horario: "Plantao",
      custom: true
    };
    const arr = readStorageList(CUSTOM_PATIOS_KEY);
    arr.unshift(item);
    writeStorageList(CUSTOM_PATIOS_KEY, arr);
    renderPatiosList();
    return item;
  }

  async function analyzeVehiclePhotoAi(opts) {
    const o = opts || {};
    const notesEl = doc ? doc.getElementById("azTransitoNotesInput") : null;
    const outBox = doc ? doc.getElementById("azTransitoAiResultBox") : null;
    const outText = doc ? doc.getElementById("azTransitoAiResultText") : null;
    const notes = String(o.notes !== undefined ? o.notes : (notesEl ? notesEl.value : "")).trim();
    const dataUrl = String(o.imageDataUrl || activeTransitoPhoto.dataUrl || "").trim();
    const base64 = String(o.imageBase64 || activeTransitoPhoto.base64 || "").trim();

    if (!notes && !dataUrl && !base64) {
      if (typeof global.showToast === "function") global.showToast("Adicione uma foto do veiculo ou descreva os indícios visuais.");
      return { ok: false, reason: "empty_input" };
    }

    if (outBox) outBox.style.display = "flex";
    if (outText) outText.textContent = "Analisando veiculo e cruzando com CTB (apoio ao militar)...";

    const hasGeminiKey = Boolean(
      global.AzNexoAi &&
      typeof global.AzNexoAi.loadConfig === "function" &&
      global.AzNexoAi.loadConfig().geminiKey
    );
    const isOnline = global.navigator ? global.navigator.onLine !== false : true;

    if (hasGeminiKey && isOnline && typeof global.AzNexoAi.askAi === "function") {
      try {
        const prompt = [
          "Voce e apoio tecnico de transito para policial militar em campo no Brasil (CTB).",
          "Analise a imagem do veiculo e as observacoes: '" + (notes || "sem observacoes adicionais") + "'.",
          "Liste objetivamente APENAS enquadramentos cabiveis do CTB (numero do artigo, descricao curta, medida administrativa: retencao/remocao) que apresentem indicios visuais ou descritos.",
          "Se houver duvida visual, diga explicitamente o que o militar deve confirmar presencialmente (lacre, sulco pneu TWI, CRLV, luzes).",
          "Finalize reforçando: Apoio ao militar — conferencia presencial obrigatoria."
        ].join(" ");
        const res = await global.AzNexoAi.askAi({
          prompt: prompt,
          imageBase64: base64 || undefined,
          imageDataUrl: !base64 ? dataUrl : undefined,
          imageMime: activeTransitoPhoto.mimeType || "image/jpeg",
          context: { modo: "transito_apoio" }
        });
        if (res && res.ok && res.text) {
          const finalMsg = "APOIO AO MILITAR (IA " + (res.providerLabel || "Gemini") + "):\n" + res.text;
          if (outText) outText.textContent = finalMsg;
          return { ok: true, mode: "ai", text: finalMsg, provider: res.provider };
        }
      } catch (_) {}
    }

    // Fallback 100% offline deterministico por palavras-chave CTB + orientacao de vistoria visual
    const matched = notes ? searchCtbArticles(notes).slice(0, 5) : CTB_CATALOG.filter(function (c) {
      return ["Art. 230 IV", "Art. 230 VI", "Art. 230 XVIII", "Art. 230 XXII", "Art. 230 V"].indexOf(c.art) >= 0;
    });
    const offlineLines = [
      "APOIO AO MILITAR (Analise Offline — Conferencia presencial obrigatoria):"
    ];
    if (dataUrl || base64) {
      offlineLines.push("Foto recebida no dispositivo. Sem chave Gemini ativa ou sem internet, use o roteiro de enquadramentos sugeridos abaixo:");
    }
    matched.forEach(function (c) {
      offlineLines.push("- " + c.art + ": " + c.desc + " (" + c.grav + " | " + c.medida + ")");
    });
    offlineLines.push("Dica: Cadastre sua chave Gemini em Ajustes > Integracao IA para leitura visual multimodal da foto.");
    const txt = offlineLines.join("\n");
    if (outText) outText.textContent = txt;
    return { ok: true, mode: "offline", text: txt, matches: matched };
  }

  /* ==================== RENDERIZACAO DA INTERFACE ==================== */
  function renderDraftUi() {
    if (!doc || !doc.getElementById("azQualificacaoModal")) return;
    const d = ensureDraft();
    const qthEl = doc.getElementById("azQualifQthInput");
    const dtLbl = doc.getElementById("azQualifDateTimeBadge");
    if (qthEl && !qthEl.value) qthEl.value = d.qth || "";
    if (dtLbl) dtLbl.textContent = (d.dateStr || "--") + " • " + (d.timeStr || "--");

    // Envolvidos
    const envBox = doc.getElementById("azQualifEnvolvidosList");
    if (envBox) {
      if (!d.envolvidos.length) {
        envBox.innerHTML = '<div style="font-size:12px;color:#9A968B;padding:8px;border:1px dashed #332E24;border-radius:8px;text-align:center;">Nenhum envolvido vinculado ainda.</div>';
      } else {
        envBox.innerHTML = "";
        d.envolvidos.forEach(function (p) {
          const item = doc.createElement("div");
          item.style.cssText = "background:#0D0D0D;border:1px solid #C5A869;border-radius:9px;padding:8px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;";
          item.innerHTML =
            '<div style="min-width:0;flex:1;font-size:12px;color:#F2F0EA;line-height:1.4;">' +
              '<div><span style="color:#010101;background:#C5A869;font-weight:900;font-size:12px;padding:1px 6px;border-radius:5px;margin-right:6px;">' + escapeHtml(String(p.papel || "ABORDADO").toUpperCase()) + '</span><strong>' + escapeHtml(p.nome) + '</strong></div>' +
              '<div style="color:#B0ACA1;font-size:12px;margin-top:3px;">' +
                (p.doc ? ("Doc: " + escapeHtml(p.doc) + " • ") : "") +
                (p.idade ? ("Idade: " + escapeHtml(p.idade) + " • ") : "") +
                (p.sexo && p.sexo !== "NI" ? ("Sexo: " + escapeHtml(p.sexo) + " • ") : "") +
                (p.mae ? ("Mae: " + escapeHtml(p.mae)) : "") +
              '</div>' +
              ((p.telefone || p.endereco || p.email) ? ('<div style="color:#9A968B;font-size:12px;">' + [p.telefone, p.endereco, p.email].filter(Boolean).map(escapeHtml).join(" | ") + '</div>') : '') +
            '</div>';
          const rm = doc.createElement("button");
          rm.type = "button";
          rm.textContent = "X";
          rm.style.cssText = "min-width:34px;min-height:34px;border-radius:7px;background:#161616;border:1px solid #EF4444;color:#FCA5A5;font-weight:900;cursor:pointer;";
          rm.addEventListener("click", function () {
            d.envolvidos = d.envolvidos.filter(function (x) { return x.id !== p.id; });
            renderDraftUi();
          });
          item.appendChild(rm);
          envBox.appendChild(item);
        });
      }
    }

    // Veiculos e Correlacao
    const vehBox = doc.getElementById("azQualifVeiculosList");
    if (vehBox) {
      if (!d.veiculos.length) {
        vehBox.innerHTML = '<div style="font-size:12px;color:#9A968B;padding:8px;border:1px dashed #332E24;border-radius:8px;text-align:center;">Nenhum veiculo vinculado.</div>';
      } else {
        vehBox.innerHTML = "";
        d.veiculos.forEach(function (v) {
          const item = doc.createElement("div");
          item.style.cssText = "background:#0D0D0D;border:1px solid #3A362C;border-radius:9px;padding:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;";
          item.innerHTML =
            '<div style="min-width:0;flex:1;font-size:12px;color:#F2F0EA;">' +
              '<strong style="color:#C5A869;">' + escapeHtml(v.placa) + '</strong> • ' + escapeHtml(v.modeloCor) +
              (v.chassi ? ('<div style="font-size:12px;color:#B0ACA1;">Chassi: ' + escapeHtml(v.chassi) + '</div>') : '') +
              (v.condutorVinculado ? ('<div style="font-size:12px;color:#4ADE80;">Correlacionado a: ' + escapeHtml(v.condutorVinculado) + '</div>') : '') +
            '</div>';
          const rm = doc.createElement("button");
          rm.type = "button";
          rm.textContent = "X";
          rm.style.cssText = "min-width:34px;min-height:34px;border-radius:7px;background:#161616;border:1px solid #EF4444;color:#FCA5A5;font-weight:900;cursor:pointer;";
          rm.addEventListener("click", function () {
            d.veiculos = d.veiculos.filter(function (x) { return x.id !== v.id; });
            renderDraftUi();
          });
          item.appendChild(rm);
          vehBox.appendChild(item);
        });
      }
    }

    // Fotos + PDFs
    const mediaBox = doc.getElementById("azQualifMediaList");
    if (mediaBox) {
      mediaBox.innerHTML = "";
      d.fotos.forEach(function (f) {
        const chip = doc.createElement("div");
        chip.style.cssText = "display:inline-flex;align-items:center;gap:6px;background:#0D0D0D;border:1px solid #3A362C;border-radius:8px;padding:4px;";
        chip.innerHTML = '<img src="' + f.dataUrl + '" alt="Anexo" style="width:42px;height:42px;object-fit:cover;border-radius:6px;">';
        const rm = doc.createElement("button");
        rm.type = "button";
        rm.textContent = "X";
        rm.style.cssText = "min-width:26px;min-height:26px;border-radius:6px;background:#161616;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;";
        rm.addEventListener("click", function () {
          d.fotos = d.fotos.filter(function (x) { return x.id !== f.id; });
          renderDraftUi();
        });
        chip.appendChild(rm);
        mediaBox.appendChild(chip);
      });
      d.pdfs.forEach(function (pdf) {
        const pill = doc.createElement("div");
        pill.style.cssText = "display:inline-flex;align-items:center;gap:6px;background:#0D0D0D;border:1px solid #C5A869;border-radius:8px;padding:6px 8px;font-size:12px;color:#F2F0EA;";
        pill.innerHTML = '<strong style="color:#C5A869;">PDF</strong> <span>' + escapeHtml(pdf.name) + ' (' + pdf.sizeKb + ' KB)</span>';
        const rm = doc.createElement("button");
        rm.type = "button";
        rm.textContent = "X";
        rm.style.cssText = "min-width:26px;min-height:26px;border-radius:6px;background:#161616;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;";
        rm.addEventListener("click", function () {
          d.pdfs = d.pdfs.filter(function (x) { return x.id !== pdf.id; });
          renderDraftUi();
        });
        pill.appendChild(rm);
        mediaBox.appendChild(pill);
      });
    }
  }

  function renderSavedDossiersList() {
    if (!doc) return;
    const box = doc.getElementById("azQualifSavedList");
    if (!box) return;
    const list = loadDossiersList();
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12px;color:#9A968B;padding:10px;border:1px dashed #332E24;border-radius:8px;text-align:center;">Nenhum dossie salvo ainda.</div>';
      return;
    }
    box.innerHTML = "";
    list.forEach(function (rec) {
      const card = doc.createElement("div");
      card.style.cssText = "background:#0D0D0D;border:1px solid #3A362C;border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:6px;";
      const envCount = (rec.envolvidos || []).length;
      const vehCount = (rec.veiculos || []).length;
      const pdfCount = (rec.pdfs || []).length;
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<strong style="font-size:12px;color:#C5A869;">' + escapeHtml((rec.dateStr || "--") + " " + (rec.timeStr || "--")) + '</strong>' +
          '<span style="font-size:12px;color:#B0ACA1;">' + envCount + ' env • ' + vehCount + ' veic • ' + pdfCount + ' PDF</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#F2F0EA;">' + escapeHtml(rec.qth || "--") + '</div>';
      const rowBtns = doc.createElement("div");
      rowBtns.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
      const loadBtn = doc.createElement("button");
      loadBtn.type = "button";
      loadBtn.textContent = "Reabrir";
      loadBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;";
      loadBtn.addEventListener("click", function () { reopenDossier(rec.id); });

      const diaoBtn = doc.createElement("button");
      diaoBtn.type = "button";
      diaoBtn.textContent = "Copiar + DIAO";
      diaoBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;";
      diaoBtn.addEventListener("click", function () {
        copyTextSafe(buildDossierSummaryText(rec), diaoBtn);
        openExternalSystem(SYSTEM_URLS.diao, "diao", "DIAO");
      });

      const delBtn = doc.createElement("button");
      delBtn.type = "button";
      delBtn.textContent = "Excluir";
      delBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:800;cursor:pointer;";
      delBtn.addEventListener("click", function () { deleteDossier(rec.id); });

      rowBtns.appendChild(loadBtn);
      rowBtns.appendChild(diaoBtn);
      rowBtns.appendChild(delBtn);
      card.appendChild(rowBtns);
      box.appendChild(card);
    });
  }

  function renderAlarmsList() {
    if (!doc) return;
    const box = doc.getElementById("azQualifAlarmsList");
    if (!box) return;
    const list = readStorageList(ALARMS_KEY).slice(-6).reverse();
    if (!list.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = "";
    list.forEach(function (alm) {
      const row = doc.createElement("div");
      row.style.cssText = "background:#0D0D0D;border:1px solid " + (alm.fired ? "#3A362C" : "#C5A869") + ";border-radius:8px;padding:6px 8px;display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px;";
      row.innerHTML = '<span style="color:' + (alm.fired ? "#9A968B" : "#F2F0EA") + ';"><strong style="color:#C5A869;">' + escapeHtml(alm.triggerLabel) + '</strong> • ' + escapeHtml(alm.note) + (alm.fired ? " [DISPARADO]" : " [ATIVO]") + '</span>';
      const rm = doc.createElement("button");
      rm.type = "button";
      rm.textContent = "X";
      rm.style.cssText = "min-width:28px;min-height:28px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#D1D5DB;font-size:12px;cursor:pointer;";
      rm.addEventListener("click", function () {
        const next = readStorageList(ALARMS_KEY).filter(function (x) { return x && x.id !== alm.id; });
        writeStorageList(ALARMS_KEY, next);
        renderAlarmsList();
      });
      row.appendChild(rm);
      box.appendChild(row);
    });
  }

  function loadCtbFavorites() {
    return readStorageList(CTB_FAVORITES_KEY).map(function (x) { return String(x); });
  }

  function toggleCtbFavorite(artCode) {
    const code = String(artCode || "").trim();
    if (!code) return [];
    const cur = loadCtbFavorites();
    const idx = cur.indexOf(code);
    if (idx >= 0) cur.splice(idx, 1);
    else cur.unshift(code);
    writeStorageList(CTB_FAVORITES_KEY, cur);
    return cur;
  }

  function renderCtbList() {
    if (!doc) return;
    const inp = doc.getElementById("azTransitoCtbSearch");
    const box = doc.getElementById("azTransitoCtbList");
    if (!box) return;
    const favs = loadCtbFavorites();
    const favSet = new Set(favs);
    let rows = searchCtbArticles(inp ? inp.value : "");
    if (ctbFilterMode === "favorites") {
      rows = rows.filter(function (item) { return favSet.has(item.art); });
    } else if (ctbFilterMode === "estadual") {
      rows = rows.filter(function (item) { return String(item.competencia || "").toLowerCase().includes("estadual"); });
    } else if (ctbFilterMode === "federal") {
      rows = rows.filter(function (item) { return String(item.competencia || "").toLowerCase().includes("federal"); });
    }
    rows.sort(function (a, b) {
      const af = favSet.has(a.art) ? 0 : 1;
      const bf = favSet.has(b.art) ? 0 : 1;
      return af - bf;
    });

    box.innerHTML = "";
    const bar = doc.createElement("div");
    bar.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px;";
    [
      { id: "all", label: "Todas" },
      { id: "estadual", label: "Estadual" },
      { id: "federal", label: "Federal" },
      { id: "favorites", label: "Favoritas (" + favs.length + ")" }
    ].forEach(function (modeObj) {
      const active = ctbFilterMode === modeObj.id;
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = modeObj.label;
      b.style.cssText = "min-height:34px;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;"
        + (active ? "background:#C5A869;color:#0D0D0D;border:1px solid #C5A869;" : "background:#161616;color:#A8A8A8;border:1px solid rgba(255,255,255,0.08);");
      b.addEventListener("click", function () {
        ctbFilterMode = modeObj.id;
        renderCtbList();
      });
      bar.appendChild(b);
    });
    box.appendChild(bar);

    if (!rows.length) {
      const emptyEl = doc.createElement("div");
      emptyEl.style.cssText = "font-size:12px;color:#8A8A8A;padding:10px 4px;";
      emptyEl.textContent = ctbFilterMode === "favorites" ? "Nenhuma infração favoritada ainda." : "Nenhuma infração encontrada.";
      box.appendChild(emptyEl);
      return;
    }

    rows.slice(0, 18).forEach(function (item) {
      const isFav = favSet.has(item.art);
      const el = doc.createElement("div");
      el.style.cssText = "background:#0D0D0D;border:1px solid " + (isFav ? "#C5A869" : "#3A362C") + ";border-radius:8px;padding:8px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;";
      el.innerHTML =
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:12px;font-weight:900;color:#C5A869;">' + escapeHtml(item.art) + ' • <span style="color:#F2F0EA;">' + escapeHtml(item.grav) + '</span>' + (item.valorMulta ? ' • <span style="color:#4ADE80;">' + escapeHtml(item.valorMulta) + '</span>' : '') + '</div>' +
          '<div style="font-size:12px;color:#F2F0EA;margin-top:2px;">' + escapeHtml(item.desc) + '</div>' +
          '<div style="font-size:12px;color:#9A968B;margin-top:2px;">Competencia: ' + escapeHtml(item.competencia || "Estadual") + ' • Medida: ' + escapeHtml(item.medida) + '</div>' +
        '</div>';
      const actionsWrap = doc.createElement("div");
      actionsWrap.style.cssText = "display:flex;align-items:center;gap:6px;flex-shrink:0;";

      const favBtn = doc.createElement("button");
      favBtn.type = "button";
      favBtn.title = isFav ? "Remover dos favoritos" : "Favoritar infração";
      favBtn.setAttribute("aria-label", favBtn.title);
      favBtn.style.cssText = "min-width:36px;min-height:36px;padding:0;border-radius:7px;background:#161616;border:1px solid " + (isFav ? "#C5A869" : "rgba(255,255,255,0.08)") + ";display:inline-flex;align-items:center;justify-content:center;cursor:pointer;";
      favBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (isFav ? '#C5A869' : 'none') + '" stroke="' + (isFav ? '#C5A869' : '#8A8A8A') + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
      favBtn.addEventListener("click", function () {
        toggleCtbFavorite(item.art);
        renderCtbList();
      });

      const cp = doc.createElement("button");
      cp.type = "button";
      cp.textContent = "COPIAR";
      cp.style.cssText = "min-height:36px;padding:0 9px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;";
      cp.addEventListener("click", function () {
        copyTextSafe(item.art + " - " + item.desc + " (" + item.medida + ")", cp);
      });
      actionsWrap.appendChild(favBtn);
      actionsWrap.appendChild(cp);
      el.appendChild(actionsWrap);
      box.appendChild(el);
    });
  }

  function renderPatiosList() {
    if (!doc) return;
    const inp = doc.getElementById("azTransitoPatioSearch");
    const box = doc.getElementById("azTransitoPatiosList");
    if (!box) return;
    const patios = getPatiosList(inp ? inp.value : "");
    box.innerHTML = "";
    patios.forEach(function (p) {
      const el = doc.createElement("div");
      el.style.cssText = "background:#0D0D0D;border:1px solid #C5A869;border-radius:9px;padding:8px;display:flex;flex-direction:column;gap:5px;";
      el.innerHTML =
        '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<strong style="font-size:12px;color:#FFFFFF;">' + escapeHtml(p.nome) + '</strong>' +
          '<span style="font-size:12px;font-weight:800;color:#4ADE80;background:#0B1910;border:1px solid #4ADE80;padding:1px 6px;border-radius:5px;">' + escapeHtml(p.horario || "24h") + '</span>' +
        '</div>' +
        '<div style="font-size:12px;color:#C5A869;">' + escapeHtml(p.regiao || "") + '</div>' +
        '<div style="font-size:12px;color:#D6D3C9;">' + escapeHtml(p.endereco || "") + '</div>' +
        '<div style="font-size:12px;color:#9A968B;">Tel: ' + escapeHtml(p.telefone || "--") + '</div>';
      const btns = doc.createElement("div");
      btns.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
      const cp = doc.createElement("button");
      cp.type = "button";
      cp.textContent = "Copiar Endereco";
      cp.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;font-weight:800;cursor:pointer;";
      cp.addEventListener("click", function () {
        copyTextSafe(p.nome + " - " + p.endereco + " Tel: " + p.telefone, cp);
      });
      const routeBtn = doc.createElement("button");
      routeBtn.type = "button";
      routeBtn.textContent = "Rota GPS";
      routeBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;";
      routeBtn.addEventListener("click", function () {
        const url = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.endereco || p.nome);
        openExternalSystem(url, "maps_patio", p.nome);
      });
      btns.appendChild(cp);
      btns.appendChild(routeBtn);
      el.appendChild(btns);
      box.appendChild(el);
    });
  }

  function toggleTransitoSection(sectionKey, forceOpen) {
    if (!doc) return;
    const map = {
      ai: { body: "azTransitoAiCardBody", arrow: "azTransitoAiCardArrow" },
      ctb: { body: "azTransitoCtbCardBody", arrow: "azTransitoCtbCardArrow" },
      patios: { body: "azTransitoPatiosCardBody", arrow: "azTransitoPatiosCardArrow" }
    };
    const cfg = map[sectionKey];
    if (!cfg) return;
    const bodyEl = doc.getElementById(cfg.body);
    const arrowEl = doc.getElementById(cfg.arrow);
    if (!bodyEl) return;
    const isClosed = bodyEl.style.display === "none";
    const willOpen = typeof forceOpen === "boolean" ? forceOpen : isClosed;
    bodyEl.style.display = willOpen ? "flex" : "none";
    if (arrowEl) arrowEl.textContent = willOpen ? "Fechar" : "Abrir";
  }

  function collapseAllTransitoSections() {
    toggleTransitoSection("ai", false);
    toggleTransitoSection("ctb", false);
    toggleTransitoSection("patios", false);
  }

  function switchModalTab() {
    if (!doc) return;
    const pD = doc.getElementById("azQualifDossiePane");
    const pT = doc.getElementById("azQualifTransitoPane");
    if (pD) pD.style.display = "none";
    if (pT) pT.style.display = "flex";
    renderCtbList();
    renderPatiosList();
  }

  function ensureModalDom() {
    if (!doc) return null;
    let modal = doc.getElementById("azQualificacaoModal");
    if (modal) return modal;

    modal = doc.createElement("div");
    modal.id = "azQualificacaoModal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:max(10px,var(--az-safe-top,0px)) max(10px,var(--az-safe-right,0px)) max(10px,var(--az-safe-bottom,0px)) max(10px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";

    const inputCss = "width:100%;min-height:42px;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #3A362C;border-radius:8px;padding:6px 9px;font-size:12px;font-family:'JetBrains Mono',monospace;";
    modal.innerHTML = [
      '<div style="width:100%;max-width:620px;max-height:92dvh;background:var(--az-surface,#141414);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));border-radius:var(--az-radius-card,14px);display:flex;flex-direction:column;overflow:hidden;color:var(--az-text-primary,#F3F3F3);">',
        '<div class="az-modal-hdr">',
          '<div>',
            '<div style="font-size:12px;font-weight:700;color:var(--az-accent,#C5A869);text-transform:uppercase;">CTB • Legislacao, Competencia &amp; Patios</div>',
            '<h3 class="az-modal-hdr-title">Transito &amp; CTB</h3>',
          '</div>',
          '<button type="button" id="azQualifCloseBtn" aria-label="Fechar" class="az-modal-close-btn"><span>X</span></button>',
        '</div>',

        '<div id="azQualifDossiePane" style="display:none;">',
          '<div style="background:#0D0D0D;border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));border-radius:var(--az-radius-control,10px);padding:8px;display:flex;flex-direction:column;gap:6px;">',
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">',
              '<span id="azQualifDateTimeBadge" style="font-size:12px;font-weight:700;color:var(--az-accent,#C5A869);">--/--/---- • --:--:--</span>',
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">',
                '<button type="button" id="azQualifImportScannerBtn" style="min-height:42px;padding:0 10px;border-radius:var(--az-radius-chip,6px);background:var(--az-accent,#C5A869);border:1px solid var(--az-accent,#C5A869);color:#0D0D0D;font-size:12px;font-weight:700;cursor:pointer;">Importar do Scanner</button>',
                '<button type="button" id="azQualifRefreshQthBtn" style="min-height:42px;padding:0 10px;border-radius:var(--az-radius-chip,6px);background:var(--az-surface-elevated,#1E1E1E);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));color:var(--az-accent,#C5A869);font-size:12px;font-weight:700;cursor:pointer;">Atualizar QTH</button>',
                '<button type="button" id="azQualifNewDossierBtn" style="min-height:42px;padding:0 10px;border-radius:var(--az-radius-chip,6px);background:var(--az-surface-elevated,#1E1E1E);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));color:var(--az-text-primary,#F3F3F3);font-size:12px;font-weight:700;cursor:pointer;">Novo Dossie</button>',
              '</div>',
            '</div>',
            '<input id="azQualifQthInput" type="text" placeholder="QTH da abordagem" style="' + inputCss + '">',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:7px;">',
            '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Dados do Envolvido</strong>',
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">',
              '<select id="azQualifRole" style="' + inputCss + '"><option value="Autor">Autor</option><option value="Vitima">Vitima</option><option value="Testemunha">Testemunha</option><option value="Abordado" selected>Abordado</option><option value="Condutor">Condutor</option></select>',
              '<input id="azQualifIdade" type="number" min="0" max="125" placeholder="Idade" style="' + inputCss + '">',
              '<select id="azQualifSexo" style="' + inputCss + '"><option value="NI">Sexo: N/I</option><option value="M">Masculino</option><option value="F">Feminino</option></select>',
            '</div>',
            '<input id="azQualifNome" type="text" placeholder="Nome completo" style="' + inputCss + '">',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<input id="azQualifMae" type="text" placeholder="Nome da mae" style="' + inputCss + '">',
              '<input id="azQualifPai" type="text" placeholder="Nome do pai" style="' + inputCss + '">',
            '</div>',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<input id="azQualifDoc" type="text" placeholder="CPF / RG / CNH" style="' + inputCss + '">',
              '<input id="azQualifTel" type="tel" placeholder="Telefone" style="' + inputCss + '">',
            '</div>',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<input id="azQualifEndereco" type="text" placeholder="Endereco" style="' + inputCss + '">',
              '<input id="azQualifEmail" type="email" placeholder="E-mail" style="' + inputCss + '">',
            '</div>',
            '<button type="button" id="azQualifAddEnvolvidoBtn" style="min-height:42px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:900;cursor:pointer;">+ Vincular Envolvido na Abordagem</button>',
            '<div id="azQualifEnvolvidosList" style="display:flex;flex-direction:column;gap:6px;"></div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:7px;">',
            '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Veiculos &amp; Correlacao</strong>',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<input id="azQualifPlaca" type="text" placeholder="Placa (ABC1D23)" style="' + inputCss + '">',
              '<input id="azQualifModeloCor" type="text" placeholder="Modelo / Cor" style="' + inputCss + '">',
            '</div>',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<input id="azQualifChassi" type="text" placeholder="Chassi (opcional)" style="' + inputCss + '">',
              '<input id="azQualifCondutorNome" type="text" placeholder="Nome vinculado (opcional)" style="' + inputCss + '">',
            '</div>',
            '<button type="button" id="azQualifAddVeiculoBtn" style="min-height:42px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;font-weight:900;cursor:pointer;">+ Vincular Veiculo</button>',
            '<div id="azQualifVeiculosList" style="display:flex;flex-direction:column;gap:6px;"></div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:7px;">',
            '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Fotos, Anexo PDF &amp; Observacoes</strong>',
            '<input type="file" id="azQualifPhotosInput" accept="image/*" multiple style="display:none;">',
            '<input type="file" id="azQualifPdfInput" accept="application/pdf,.pdf" style="display:none;">',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
              '<button type="button" id="azQualifAddPhotosBtn" style="min-height:40px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;font-weight:800;cursor:pointer;">+ Anexar Fotos</button>',
              '<button type="button" id="azQualifAddPdfBtn" style="min-height:40px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;">+ Anexar PDF</button>',
            '</div>',
            '<div id="azQualifMediaList" style="display:flex;flex-wrap:wrap;gap:6px;"></div>',
            '<textarea id="azQualifObs" rows="2" placeholder="Observacoes da abordagem / historico para DIAO e REDS..." style="width:100%;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #3A362C;border-radius:8px;padding:7px 9px;font-size:12px;font-family:\'JetBrains Mono\',monospace;"></textarea>',
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">',
              '<button type="button" id="azQualifSaveBtn" style="min-height:44px;border-radius:9px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Salvar Dossie</button>',
              '<button type="button" id="azQualifOpenDiaoBtn" style="min-height:44px;border-radius:9px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:900;cursor:pointer;">Copiar + DIAO</button>',
              '<button type="button" id="azQualifOpenCtbBtn" style="min-height:44px;border-radius:9px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;font-weight:800;cursor:pointer;">CTB / Ementario</button>',
            '</div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">',
            '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Alarme / Lembrete de Registro</strong>',
            '<div style="display:grid;grid-template-columns:1fr 2fr auto;gap:6px;">',
              '<input id="azQualifAlarmWhen" type="text" value="15" placeholder="Min ou HH:MM" style="' + inputCss + '">',
              '<input id="azQualifAlarmNote" type="text" placeholder="Ex.: Concluir REDS abordagem" style="' + inputCss + '">',
              '<button type="button" id="azQualifAlarmSetBtn" style="min-height:42px;padding:0 10px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Agendar</button>',
            '</div>',
            '<div id="azQualifAlarmsList" style="display:flex;flex-direction:column;gap:5px;"></div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">',
            '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Dossies Salvos</strong>',
            '<div id="azQualifSavedList" style="display:flex;flex-direction:column;gap:6px;"></div>',
          '</div>',
        '</div>',

        '<div id="azQualifTransitoPane" style="display:flex;padding:12px;overflow-y:auto;overscroll-behavior:contain;flex-direction:column;gap:10px;flex:1;">',
          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">',
            '<button type="button" id="azTransitoAiToggleBtn" style="width:100%;min-height:36px;background:transparent;border:0;padding:0;display:flex;justify-content:space-between;align-items:center;gap:6px;cursor:pointer;text-align:left;">',
              '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Analise Visual de Veiculo (Apoio IA)</strong>',
              '<span id="azTransitoAiCardArrow" style="font-size:12px;color:#A8A8A8;font-weight:700;">Abrir</span>',
            '</button>',
            '<div id="azTransitoAiCardBody" style="display:none;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">',
              '<div style="display:flex;justify-content:flex-end;">',
                '<button type="button" id="azTransitoOpenEmentarioBtn" style="min-height:36px;padding:0 9px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;">Abrir Ementario PMMG</button>',
              '</div>',
              '<div style="font-size:12px;color:#FCA5A5;background:#1A1010;border:1px solid #EF4444;border-radius:7px;padding:6px 8px;">Apoio ao militar: sugestoes de enquadramento exigem conferencia fisica e documental pelo policial.</div>',
              '<input type="file" id="azTransitoPhotoInput" accept="image/*" style="display:none;">',
              '<img id="azTransitoPhotoPreview" alt="Veiculo" style="display:none;max-width:100%;max-height:170px;object-fit:contain;border-radius:8px;background:#010101;border:1px solid #3A362C;">',
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
                '<button type="button" id="azTransitoPickPhotoBtn" style="min-height:42px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;font-weight:800;cursor:pointer;">Selecionar Foto Veiculo</button>',
                '<button type="button" id="azTransitoAnalyzeBtn" style="min-height:42px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Analisar Enquadramentos</button>',
              '</div>',
              '<input id="azTransitoNotesInput" type="text" placeholder="Indicios observados (ex.: pneu careca, farol queimado, escapamento)" style="' + inputCss + '">',
              '<div id="azTransitoAiResultBox" style="display:none;background:#161616;border:1px solid #C5A869;border-radius:8px;padding:8px;flex-direction:column;gap:6px;">',
                '<pre id="azTransitoAiResultText" style="margin:0;white-space:pre-wrap;font-size:12px;color:#F2F0EA;font-family:\'JetBrains Mono\',monospace;"></pre>',
              '</div>',
            '</div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">',
            '<button type="button" id="azTransitoCtbToggleBtn" style="width:100%;min-height:36px;background:transparent;border:0;padding:0;display:flex;justify-content:space-between;align-items:center;gap:6px;cursor:pointer;text-align:left;">',
              '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">CTB Rapido Offline</strong>',
              '<span id="azTransitoCtbCardArrow" style="font-size:12px;color:#A8A8A8;font-weight:700;">Abrir</span>',
            '</button>',
            '<div id="azTransitoCtbCardBody" style="display:none;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">',
              '<input id="azTransitoCtbSearch" type="search" placeholder="Filtrar CTB por artigo ou termo (pneu, capacete, crlv, alcool)..." style="' + inputCss + '">',
              '<div id="azTransitoCtbList" style="display:flex;flex-direction:column;gap:6px;max-height:240px;overflow-y:auto;"></div>',
            '</div>',
          '</div>',

          '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">',
            '<button type="button" id="azTransitoPatiosToggleBtn" style="width:100%;min-height:36px;background:transparent;border:0;padding:0;display:flex;justify-content:space-between;align-items:center;gap:6px;cursor:pointer;text-align:left;">',
              '<strong style="font-size:12px;color:#C5A869;text-transform:uppercase;">Patios de Plantao (Offline)</strong>',
              '<span id="azTransitoPatiosCardArrow" style="font-size:12px;color:#A8A8A8;font-weight:700;">Abrir</span>',
            '</button>',
            '<div id="azTransitoPatiosCardBody" style="display:none;flex-direction:column;gap:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">',
              '<input id="azTransitoPatioSearch" type="search" placeholder="Buscar patio por cidade, regiao ou BPM..." style="' + inputCss + '">',
              '<div id="azTransitoPatiosList" style="display:flex;flex-direction:column;gap:6px;"></div>',
            '</div>',
          '</div>',
        '</div>',
      '</div>'
    ].join("");
    doc.body.appendChild(modal);

    doc.getElementById("azQualifCloseBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", function (ev) { if (ev.target === modal) closeModal(); });
    const aiTog = doc.getElementById("azTransitoAiToggleBtn");
    const ctbTog = doc.getElementById("azTransitoCtbToggleBtn");
    const patTog = doc.getElementById("azTransitoPatiosToggleBtn");
    if (aiTog) aiTog.addEventListener("click", function () { toggleTransitoSection("ai"); });
    if (ctbTog) ctbTog.addEventListener("click", function () { toggleTransitoSection("ctb"); });
    if (patTog) patTog.addEventListener("click", function () { toggleTransitoSection("patios"); });
    doc.getElementById("azQualifImportScannerBtn").addEventListener("click", function () { importFromScanner(); });
    doc.getElementById("azQualifRefreshQthBtn").addEventListener("click", function () {
      const geo = captureQthSnapshot();
      const d = ensureDraft();
      d.qth = geo.qth; d.coords = geo.coords; d.dateStr = geo.dateStr; d.timeStr = geo.timeStr;
      doc.getElementById("azQualifQthInput").value = d.qth;
      renderDraftUi();
    });
    doc.getElementById("azQualifNewDossierBtn").addEventListener("click", function () {
      draftDossier = createEmptyDossier();
      doc.getElementById("azQualifQthInput").value = draftDossier.qth;
      doc.getElementById("azQualifObs").value = "";
      renderDraftUi();
    });
    doc.getElementById("azQualifAddEnvolvidoBtn").addEventListener("click", addInvolvedFromForm);
    doc.getElementById("azQualifAddVeiculoBtn").addEventListener("click", addVehicleFromForm);

    const photosIn = doc.getElementById("azQualifPhotosInput");
    const pdfIn = doc.getElementById("azQualifPdfInput");
    doc.getElementById("azQualifAddPhotosBtn").addEventListener("click", function () { photosIn.click(); });
    doc.getElementById("azQualifAddPdfBtn").addEventListener("click", function () { pdfIn.click(); });
    photosIn.addEventListener("change", function () { if (this.files && this.files.length) handleDossierPhotosInput(this.files); this.value = ""; });
    pdfIn.addEventListener("change", function () { if (this.files && this.files[0]) attachPdfFile(this.files[0]); this.value = ""; });

    doc.getElementById("azQualifSaveBtn").addEventListener("click", saveCurrentDossier);
    doc.getElementById("azQualifOpenDiaoBtn").addEventListener("click", function () {
      const saved = saveCurrentDossier();
      copyTextSafe(buildDossierSummaryText(saved), this);
      openExternalSystem(SYSTEM_URLS.diao, "diao", "DIAO");
    });
    doc.getElementById("azQualifOpenCtbBtn").addEventListener("click", function () { switchModalTab("transito"); });
    doc.getElementById("azQualifAlarmSetBtn").addEventListener("click", function () {
      scheduleAlarm(doc.getElementById("azQualifAlarmWhen").value, doc.getElementById("azQualifAlarmNote").value);
    });

    const tPhotoIn = doc.getElementById("azTransitoPhotoInput");
    doc.getElementById("azTransitoPickPhotoBtn").addEventListener("click", function () { tPhotoIn.click(); });
    tPhotoIn.addEventListener("change", function () {
      const file = this.files && this.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        const dUrl = String(reader.result || "");
        const m = dUrl.match(/^data:([^;]+);base64,(.+)$/i);
        activeTransitoPhoto = { dataUrl: dUrl, mimeType: m ? m[1] : "image/jpeg", base64: m ? m[2] : "" };
        const prev = doc.getElementById("azTransitoPhotoPreview");
        if (prev) { prev.src = dUrl; prev.style.display = "block"; }
      };
      reader.readAsDataURL(file);
      this.value = "";
    });
    doc.getElementById("azTransitoAnalyzeBtn").addEventListener("click", function () { analyzeVehiclePhotoAi(); });
    doc.getElementById("azTransitoOpenEmentarioBtn").addEventListener("click", function () {
      openExternalSystem(SYSTEM_URLS.ementario, "ementario", "Ementario PMMG");
    });
    doc.getElementById("azTransitoCtbSearch").addEventListener("input", renderCtbList);
    doc.getElementById("azTransitoPatioSearch").addEventListener("input", renderPatiosList);

    renderDraftUi();
    renderSavedDossiersList();
    renderAlarmsList();
    renderCtbList();
    renderPatiosList();
    return modal;
  }

  function openModal() {
    if (!doc) return null;
    const modal = ensureModalDom();
    modal.style.display = "flex";
    modal.classList.add("is-open");
    collapseAllTransitoSections();
    switchModalTab();
    startAlarmWatcher();
    return modal;
  }

  function closeModal() {
    if (!doc) return false;
    const modal = doc.getElementById("azQualificacaoModal");
    if (!modal || modal.style.display === "none") return false;
    modal.style.display = "none";
    modal.classList.remove("is-open");
    return true;
  }

  function openWithScannerData(scannerData) {
    openModal("dossie");
    return importFromScanner(scannerData);
  }

  startAlarmWatcher();

  global.AzQualificacao = {
    openModal: openModal,
    openTransitoTab: function () { return openModal("transito"); },
    closeModal: closeModal,
    openWithScannerData: openWithScannerData,
    importFromScanner: importFromScanner,
    mapScannerPayloadToForm: mapScannerPayloadToForm,
    addInvolvedFromForm: addInvolvedFromForm,
    addVehicleFromForm: addVehicleFromForm,
    attachPdfFile: attachPdfFile,
    saveCurrentDossier: saveCurrentDossier,
    loadDossiersList: loadDossiersList,
    deleteDossier: deleteDossier,
    reopenDossier: reopenDossier,
    buildDossierSummaryText: buildDossierSummaryText,
    scheduleAlarm: scheduleAlarm,
    checkDueAlarms: checkDueAlarms,
    searchCtbArticles: searchCtbArticles,
    loadCtbFavorites: loadCtbFavorites,
    toggleCtbFavorite: toggleCtbFavorite,
    getPatiosList: getPatiosList,
    addCustomPatio: addCustomPatio,
    analyzeVehiclePhotoAi: analyzeVehiclePhotoAi
  };
  global.azOpenQualificacaoModal = openModal;
})(typeof window !== "undefined" ? window : globalThis);
