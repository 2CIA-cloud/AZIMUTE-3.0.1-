/**
 * AZIMUTE / NOMAD - Conversor de Anúncio de Escala (PDF / Print -> Texto)
 * Módulo isolado em www/js/modules/nexo/ para futura separação de app.
 * Regras: trava anti-alucinação, aprendizado local (lido -> correto),
 * ordenação por antiguidade, ordem/renomeação de equipes e prefixos manuais.
 */
(function (global) {
  "use strict";

  const SENIORITY_KEY = "az_nomad_anuncio_seniority_v1";
  const DICT_KEY = "az_nomad_anuncio_dict_v1";
  const HISTORY_KEY = "az_nomad_anuncio_history_v1";

  function normStr(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9\s/.-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadJson(key, fallback) {
    try {
      const raw = global.localStorage && global.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed != null) return parsed;
      }
    } catch (_) {}
    return fallback;
  }

  function saveJson(key, val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify(val));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadSeniorityList() {
    const arr = loadJson(SENIORITY_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function parseAndSaveSeniorityInput(rawInput) {
    const text = String(rawInput || "").trim();
    if (!text) return [];
    let list = [];
    if (text.startsWith("[")) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          list = parsed.map(function (it) {
            if (typeof it === "string") return { nome: it.trim(), posto: "", matricula: "" };
            return {
              nome: String((it && (it.nome || it.name || it.qra)) || "").trim(),
              posto: String((it && it.posto) || "").trim(),
              matricula: String((it && (it.matricula || it.id)) || "").trim()
            };
          }).filter(function (x) { return Boolean(x.nome); });
        }
      } catch (_) {}
    }
    if (!list.length) {
      list = text.split(/\r?\n/).map(function (line) {
        const clean = line.replace(/^\d+[\s.)-]+/, "").trim();
        if (!clean) return null;
        return { nome: clean, posto: "", matricula: "" };
      }).filter(Boolean);
    }
    saveJson(SENIORITY_KEY, list);
    return list;
  }

  function loadDictionary() {
    const d = loadJson(DICT_KEY, { names: {}, teams: {} });
    return {
      names: d && d.names && typeof d.names === "object" ? d.names : {},
      teams: d && d.teams && typeof d.teams === "object" ? d.teams : {}
    };
  }

  function learnNameCorrection(readText, correctName) {
    const k = normStr(readText);
    const v = String(correctName || "").trim();
    if (!k || !v) return loadDictionary();
    const d = loadDictionary();
    d.names[k] = v;
    saveJson(DICT_KEY, d);
    return d;
  }

  function learnTeamAlias(aliasText, targetTeamOrPrefix) {
    const k = normStr(aliasText);
    const v = String(targetTeamOrPrefix || "").trim();
    if (!k || !v) return loadDictionary();
    const d = loadDictionary();
    d.teams[k] = v;
    saveJson(DICT_KEY, d);
    return d;
  }

  function removeDictRule(kind, key) {
    const d = loadDictionary();
    if (kind === "teams") delete d.teams[key];
    else delete d.names[key];
    saveJson(DICT_KEY, d);
    return d;
  }

  function findSeniorityMatch(candidateName, seniorityList) {
    const nCand = normStr(candidateName);
    if (!nCand) return { index: -1, matchedName: "", confidence: 0 };
    for (let i = 0; i < seniorityList.length; i++) {
      const refName = String(seniorityList[i].nome || "");
      const nRef = normStr(refName);
      if (!nRef) continue;
      if (nRef === nCand) return { index: i, matchedName: refName, confidence: 1.0 };
      const candTokens = nCand.split(" ").filter(function (t) { return t.length >= 2; });
      const refTokens = nRef.split(" ").filter(function (t) { return t.length >= 2; });
      if (candTokens.length >= 2 && candTokens.every(function (t) { return refTokens.indexOf(t) >= 0; })) {
        return { index: i, matchedName: refName, confidence: 0.9 };
      }
    }
    return { index: -1, matchedName: "", confidence: 0 };
  }

  function parseScheduleText(rawText, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const seniorityList = Array.isArray(options.seniorityList) ? options.seniorityList : loadSeniorityList();
    const dict = options.dictionary || loadDictionary();
    const lines = String(rawText || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);

    const teams = [];
    let currentTeam = null;

    function ensureTeam(rawName, prefix) {
      const nKey = normStr(rawName);
      const mapped = dict.teams[nKey] || rawName;
      let existing = teams.find(function (t) { return normStr(t.nome) === normStr(mapped); });
      if (!existing) {
        existing = {
          nomeOriginal: rawName,
          nome: mapped || "Equipe 1",
          prefixo: prefix || "",
          integrantes: []
        };
        teams.push(existing);
      } else if (prefix && !existing.prefixo) {
        existing.prefixo = prefix;
      }
      return existing;
    }

    lines.forEach(function (line) {
      const teamMatch = line.match(/^(?:EQUIPE|GUARNICAO|GUARNIÇÃO|PATRULHA|VTR|SETOR)\s*[:\-]?\s*(.+)$/i);
      if (teamMatch) {
        const rest = teamMatch[1].trim();
        const prefMatch = rest.match(/^(.*?)(?:\s*\(([^)]+)\)|\s+-\s*PFX\s*[:=]?\s*(\S+))$/i);
        const tName = prefMatch ? prefMatch[1].trim() : rest;
        const tPref = prefMatch ? (prefMatch[2] || prefMatch[3] || "").trim() : "";
        currentTeam = ensureTeam(tName, tPref);
        return;
      }
      const prefixLine = line.match(/^PREFIXO\s*[:\-]\s*(.+)$/i);
      if (prefixLine && currentTeam) {
        currentTeam.prefixo = prefixLine[1].trim();
        return;
      }

      if (!currentTeam) currentTeam = ensureTeam("Equipe 1", "");

      const cleanMember = line.replace(/^[-*•\d.)]+\s*/, "").trim();
      if (!cleanMember) return;

      const nKey = normStr(cleanMember);
      const dictMapped = dict.names[nKey] || "";
      const lookupName = dictMapped || cleanMember;
      const sen = findSeniorityMatch(lookupName, seniorityList);
      const isIllegible = /\[ILEGIVEL\]|\?\?\?/i.test(cleanMember);
      const pending = isIllegible || (seniorityList.length > 0 && sen.index < 0);

      currentTeam.integrantes.push({
        rawLido: cleanMember,
        nome: sen.matchedName || dictMapped || cleanMember,
        seniorityIndex: sen.index,
        pendenteRevisao: pending
      });
    });

    return teams;
  }

  function applyTeamsAndSeniority(parsedTeams, config) {
    const cfg = config && typeof config === "object" ? config : {};
    const teamRules = Array.isArray(cfg.teamRules) ? cfg.teamRules : [];
    const cloned = JSON.parse(JSON.stringify(Array.isArray(parsedTeams) ? parsedTeams : []));

    cloned.forEach(function (team, idx) {
      const rule = teamRules[idx] || teamRules.find(function (r) { return normStr(r.from) === normStr(team.nomeOriginal || team.nome); });
      if (rule) {
        if (rule.to && String(rule.to).trim()) team.nome = String(rule.to).trim();
        if (rule.prefixo !== undefined) team.prefixo = String(rule.prefixo).trim();
        team._order = Number.isFinite(Number(rule.order)) ? Number(rule.order) : idx;
      } else {
        team._order = idx;
      }

      team.integrantes.sort(function (a, b) {
        const ai = a.seniorityIndex >= 0 ? a.seniorityIndex : 999999;
        const bi = b.seniorityIndex >= 0 ? b.seniorityIndex : 999999;
        if (ai !== bi) return ai - bi;
        return String(a.nome).localeCompare(String(b.nome), "pt-BR");
      });
    });

    cloned.sort(function (a, b) { return a._order - b._order; });
    return cloned;
  }

  function formatAnuncioText(orderedTeams, headerTitle) {
    const lines = [];
    if (headerTitle && String(headerTitle).trim()) {
      lines.push(String(headerTitle).trim());
      lines.push("");
    }
    (Array.isArray(orderedTeams) ? orderedTeams : []).forEach(function (team) {
      const prefStr = team.prefixo ? (" (" + team.prefixo + ")") : "";
      lines.push(team.nome + prefStr);
      (team.integrantes || []).forEach(function (m) {
        const tag = m.pendenteRevisao ? " [Pendente de revisão]" : "";
        lines.push("- " + m.nome + tag);
      });
      lines.push("");
    });
    return lines.join("\n").trim();
  }

  async function extractPdfTextLocal(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let ascii = "";
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i];
      ascii += (c >= 32 && c <= 126) || c === 10 || c === 13 ? String.fromCharCode(c) : " ";
    }
    const matches = [];
    const rx = /\(([^()]{2,120})\)\s*Tj/g;
    let m;
    while ((m = rx.exec(ascii)) !== null) {
      matches.push(m[1].replace(/\\([()\\])/g, "$1"));
    }
    if (matches.length >= 3) return matches.join("\n");
    return ascii
      .replace(/[^\x20-\x7E\n]/g, " ")
      .split(/\r?\n/)
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l.length >= 3 && !/^(obj|endobj|stream|endstream|xref|trailer)/.test(l); })
      .slice(0, 180)
      .join("\n");
  }

  async function extractImageTextViaNomad(file) {
    if (global.AzNexoAiProvider && typeof global.AzNexoAiProvider.analyzeImage === "function") {
      const reader = new FileReader();
      const b64 = await new Promise(function (resolve, reject) {
        reader.onload = function () { resolve(String(reader.result || "").split(",")[1] || ""); };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const prompt = "Extraia APENAS o texto legível desta escala (equipes, prefixos e nomes). NUNCA invente nomes, números ou horários. Se algo estiver ilegível, escreva [ILEGIVEL].";
      const res = await global.AzNexoAiProvider.analyzeImage({ base64: b64, mimeType: file.type || "image/jpeg", prompt: prompt });
      return (res && (res.text || res.output)) || "";
    }
    throw new Error("OCR indisponível offline. Cole o texto da escala manualmente.");
  }

  function saveHistoryEntry(text) {
    const hist = loadJson(HISTORY_KEY, []);
    const arr = Array.isArray(hist) ? hist : [];
    arr.unshift({ id: "an_" + Date.now(), ts: Date.now(), text: String(text || "") });
    saveJson(HISTORY_KEY, arr.slice(0, 20));
  }

  function openModal() {
    if (typeof document === "undefined") return;
    const old = document.getElementById("azNomadAnuncioModal");
    if (old && old.parentNode) old.parentNode.removeChild(old);

    const wrap = document.createElement("div");
    wrap.id = "azNomadAnuncioModal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:99996;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;padding:12px;";

    let rawScheduleText = "";
    let currentTeams = [];

    function render() {
      const senList = loadSeniorityList();
      const dict = loadDictionary();
      const dictEntries = Object.keys(dict.names).map(function (k) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:#161616;padding:6px 8px;border-radius:8px;font-size:12px;">'
          + '<span style="color:#F2F2F2;">' + escapeHtml(k) + ' → <strong style="color:#C5A869;">' + escapeHtml(dict.names[k]) + '</strong></span>'
          + '<button type="button" data-del-dict="' + escapeHtml(k) + '" style="color:#C95B5B;font-size:12px;background:transparent;border:none;cursor:pointer;">Remover</button>'
          + '</div>';
      }).join("");

      const pendingHtml = currentTeams.map(function (team, tIdx) {
        const items = (team.integrantes || []).map(function (m, mIdx) {
          if (!m.pendenteRevisao) {
            return '<div style="font-size:12px;color:#F2F2F2;padding:2px 0;">• ' + escapeHtml(m.nome) + '</div>';
          }
          return '<div style="display:flex;gap:6px;align-items:center;margin-top:4px;background:#1F1A10;border:1px solid #C5A869;border-radius:8px;padding:6px;">'
            + '<span style="font-size:12px;color:#C5A869;font-weight:700;">Pendente de revisão:</span>'
            + '<input type="text" data-fix-t="' + tIdx + '" data-fix-m="' + mIdx + '" value="' + escapeHtml(m.nome) + '" style="flex:1;min-width:100px;background:#0D0D0D;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:4px 8px;font-size:12px;" />'
            + '<button type="button" data-save-fix-t="' + tIdx + '" data-save-fix-m="' + mIdx + '" style="padding:4px 8px;border-radius:6px;background:#C5A869;color:#0D0D0D;font-size:12px;font-weight:700;cursor:pointer;">Corrigir</button>'
            + '</div>';
        }).join("");

        return '<div style="background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:8px;space-y:4px;">'
          + '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">'
          + '<input type="number" data-team-ord="' + tIdx + '" value="' + (tIdx + 1) + '" style="width:48px;background:#0D0D0D;color:#C5A869;border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:4px;font-size:12px;font-weight:700;" title="Ordem" />'
          + '<input type="text" data-team-name="' + tIdx + '" value="' + escapeHtml(team.nome) + '" placeholder="Nome da equipe" style="flex:1;background:#0D0D0D;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:4px 8px;font-size:12px;font-weight:700;" />'
          + '<input type="text" data-team-pfx="' + tIdx + '" value="' + escapeHtml(team.prefixo || "") + '" placeholder="Prefixo" style="width:92px;background:#0D0D0D;color:#C5A869;border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:4px 8px;font-size:12px;" />'
          + '</div>'
          + '<div style="margin-top:4px;">' + items + '</div>'
          + '</div>';
      }).join("");

      const orderedNow = applyTeamsAndSeniority(currentTeams, {
        teamRules: currentTeams.map(function (t, i) { return { from: t.nomeOriginal || t.nome, to: t.nome, prefixo: t.prefixo, order: i }; })
      });
      const finalOut = formatAnuncioText(orderedNow, "ANÚNCIO DE ESCALA");

      wrap.innerHTML = [
        '<div style="width:100%;max-width:640px;max-height:90vh;background:#0D0D0D;border:1px solid #C5A869;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;">',
        '  <div style="display:flex;justify-content:space-between;align-items:center;">',
        '    <span style="font-size:14px;font-weight:800;color:#C5A869;">NOMAD • Conversor de Anúncio</span>',
        '    <button type="button" id="azAnuncioCloseBtn" style="padding:6px 10px;border-radius:8px;background:#161616;color:#A8A8A8;font-size:12px;cursor:pointer;">Fechar</button>',
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:8px;">',
        '    <label style="min-height:38px;padding:8px 12px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:700;cursor:pointer;">Importar PDF / Print<input type="file" id="azAnuncioFileInp" accept=".pdf,image/*" style="display:none;" /></label>',
        '    <button type="button" id="azAnuncioParseBtn" style="min-height:38px;padding:8px 12px;border-radius:8px;background:#C5A869;color:#0D0D0D;font-size:12px;font-weight:800;cursor:pointer;">Processar Escala</button>',
        '  </div>',
        '  <textarea id="azAnuncioRawInput" rows="4" placeholder="Cole o texto da escala ou importe PDF/Print..." style="width:100%;background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:8px;font-size:12px;">' + escapeHtml(rawScheduleText) + '</textarea>',
        '  <details style="background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:8px;">',
        '    <summary style="font-size:12px;font-weight:700;color:#C5A869;cursor:pointer;">Lista de Antiguidade (' + senList.length + ' cadastrados) &amp; Dicionário</summary>',
        '    <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">',
        '      <textarea id="azAnuncioSenInput" rows="3" placeholder="Cole um nome por linha (do mais antigo ao mais moderno) ou JSON..." style="width:100%;background:#0D0D0D;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);border-radius:6px;padding:6px;font-size:12px;">' + escapeHtml(senList.map(function (x) { return x.nome; }).join("\n")) + '</textarea>',
        '      <button type="button" id="azAnuncioSaveSenBtn" style="align-self:flex-start;padding:6px 10px;border-radius:6px;background:#C5A869;color:#0D0D0D;font-size:12px;font-weight:700;cursor:pointer;">Salvar Antiguidade</button>',
        '      <div style="font-size:12px;color:#A8A8A8;margin-top:4px;">Regras aprendidas:</div>',
        dictEntries || '<div style="font-size:12px;color:#8A8A8A;">Nenhuma regra salva ainda.</div>',
        '    </div>',
        '  </details>',
        pendingHtml ? ('<div style="display:flex;flex-direction:column;gap:8px;">' + pendingHtml + '</div>') : '',
        '  <div style="font-size:12px;font-weight:700;color:#C5A869;">Texto Final</div>',
        '  <textarea id="azAnuncioFinalOut" rows="6" style="width:100%;background:#161616;color:#F2F2F2;border:1px solid #C5A869;border-radius:8px;padding:8px;font-size:12px;">' + escapeHtml(finalOut) + '</textarea>',
        '  <div style="display:flex;gap:8px;">',
        '    <button type="button" id="azAnuncioCopyBtn" style="flex:1;min-height:40px;border-radius:8px;background:#C5A869;color:#0D0D0D;font-size:12px;font-weight:800;cursor:pointer;">Copiar texto</button>',
        '    <button type="button" id="azAnuncioShareBtn" style="flex:1;min-height:40px;border-radius:8px;background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);font-size:12px;font-weight:700;cursor:pointer;">Compartilhar</button>',
        '  </div>',
        '</div>'
      ].join("");

      wrap.querySelector("#azAnuncioCloseBtn").addEventListener("click", function () {
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      });
      wrap.querySelector("#azAnuncioFileInp").addEventListener("change", async function (ev) {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        try {
          rawScheduleText = (f.type === "application/pdf" || /\.pdf$/i.test(f.name))
            ? await extractPdfTextLocal(f)
            : await extractImageTextViaNomad(f);
          currentTeams = parseScheduleText(rawScheduleText);
          render();
        } catch (err) {
          if (typeof global.showToast === "function") global.showToast(err.message || "Falha ao ler arquivo.");
        }
      });
      wrap.querySelector("#azAnuncioParseBtn").addEventListener("click", function () {
        rawScheduleText = wrap.querySelector("#azAnuncioRawInput").value;
        currentTeams = parseScheduleText(rawScheduleText);
        render();
      });
      wrap.querySelector("#azAnuncioSaveSenBtn").addEventListener("click", function () {
        parseAndSaveSeniorityInput(wrap.querySelector("#azAnuncioSenInput").value);
        if (rawScheduleText) currentTeams = parseScheduleText(rawScheduleText);
        render();
      });
      wrap.querySelectorAll("button[data-del-dict]").forEach(function (b) {
        b.addEventListener("click", function () {
          removeDictRule("names", b.getAttribute("data-del-dict"));
          if (rawScheduleText) currentTeams = parseScheduleText(rawScheduleText);
          render();
        });
      });
      wrap.querySelectorAll("button[data-save-fix-t]").forEach(function (b) {
        b.addEventListener("click", function () {
          const ti = Number(b.getAttribute("data-save-fix-t"));
          const mi = Number(b.getAttribute("data-save-fix-m"));
          const inp = wrap.querySelector('input[data-fix-t="' + ti + '"][data-fix-m="' + mi + '"]');
          if (!inp || !currentTeams[ti] || !currentTeams[ti].integrantes[mi]) return;
          const mObj = currentTeams[ti].integrantes[mi];
          const newName = inp.value.trim();
          if (!newName) return;
          learnNameCorrection(mObj.rawLido, newName);
          mObj.nome = newName;
          const sen = findSeniorityMatch(newName, loadSeniorityList());
          mObj.seniorityIndex = sen.index;
          mObj.pendenteRevisao = false;
          render();
        });
      });
      wrap.querySelectorAll("input[data-team-name], input[data-team-pfx], input[data-team-ord]").forEach(function (inp) {
        inp.addEventListener("change", function () {
          const tIdx = Number(inp.getAttribute("data-team-name") ?? inp.getAttribute("data-team-pfx") ?? inp.getAttribute("data-team-ord"));
          if (!currentTeams[tIdx]) return;
          if (inp.hasAttribute("data-team-name")) currentTeams[tIdx].nome = inp.value.trim();
          if (inp.hasAttribute("data-team-pfx")) currentTeams[tIdx].prefixo = inp.value.trim();
          if (inp.hasAttribute("data-team-ord")) {
            const targetPos = Math.max(0, Math.min(currentTeams.length - 1, Number(inp.value) - 1));
            const moved = currentTeams.splice(tIdx, 1)[0];
            currentTeams.splice(targetPos, 0, moved);
          }
          render();
        });
      });
      wrap.querySelector("#azAnuncioCopyBtn").addEventListener("click", function () {
        const txt = wrap.querySelector("#azAnuncioFinalOut").value;
        saveHistoryEntry(txt);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).catch(function () {});
        }
        if (typeof global.showToast === "function") global.showToast("Anúncio copiado.");
      });
      wrap.querySelector("#azAnuncioShareBtn").addEventListener("click", function () {
        const txt = wrap.querySelector("#azAnuncioFinalOut").value;
        saveHistoryEntry(txt);
        if (navigator.share) {
          navigator.share({ title: "Anúncio de Escala", text: txt }).catch(function () {});
        }
      });
    }

    document.body.appendChild(wrap);
    render();
  }

  global.AzNomadAnuncio = {
    SENIORITY_KEY: SENIORITY_KEY,
    DICT_KEY: DICT_KEY,
    HISTORY_KEY: HISTORY_KEY,
    loadSeniorityList: loadSeniorityList,
    parseAndSaveSeniorityInput: parseAndSaveSeniorityInput,
    loadDictionary: loadDictionary,
    learnNameCorrection: learnNameCorrection,
    learnTeamAlias: learnTeamAlias,
    removeDictRule: removeDictRule,
    parseScheduleText: parseScheduleText,
    applyTeamsAndSeniority: applyTeamsAndSeniority,
    formatAnuncioText: formatAnuncioText,
    openModal: openModal
  };
})(typeof window !== "undefined" ? window : globalThis);
