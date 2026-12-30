/**
 * AZIMUTE - ANOTE: Normalizador OTAN/Números em PT-BR + Armazenamento Local de Notas
 */
(function (global) {
  "use strict";

  const NOTES_STORAGE_KEY = "az_anote_notes_v1";

  const FILLERS = new Set([
    "eh", "é", "ah", "uh", "hum", "tipo", "entao", "então", "placa",
    "traco", "traço", "hifen", "hífen", "ponto", "virgula", "vírgula",
    "letra", "numero", "número", "digito", "dígito", "anote", "anotar"
  ]);

  const OTAN_MAP = {
    alfa: "A", alpha: "A",
    bravo: "B",
    charlie: "C", charli: "C", xarli: "C", charly: "C",
    delta: "D",
    eco: "E", echo: "E",
    foxtrot: "F", fox: "F", foxtrote: "F",
    golf: "G", golfe: "G",
    hotel: "H",
    india: "I", "índia": "I",
    juliet: "J", juliete: "J", juliett: "J",
    kilo: "K", quilo: "K",
    lima: "L",
    mike: "M", maique: "M", maik: "M",
    november: "N", novembro: "N",
    oscar: "O", "óscar": "O",
    papa: "P", "papá": "P",
    quebec: "Q", quebeque: "Q",
    romeu: "R", romeo: "R",
    sierra: "S", serra: "S",
    tango: "T",
    uniform: "U", uniforme: "U",
    victor: "V", vitor: "V", "vítor": "V",
    whiskey: "W", uisque: "W", "uísque": "W",
    xray: "X", "x-ray": "X", xisrei: "X", xis: "X",
    yankee: "Y", ianque: "Y", yanque: "Y",
    zulu: "Z"
  };

  const SINGLE_NUM_MAP = {
    zero: "0", o: "0", "ó": "0",
    um: "1", uma: "1", primeiro: "1", primeira: "1",
    dois: "2", duas: "2", segundo: "2", segunda: "2",
    tres: "3", "três": "3", terceiro: "3", terceira: "3",
    quatro: "4", quarto: "4", quarta: "4",
    cinco: "5", quinto: "5", quinta: "5",
    seis: "6", meia: "6", sexto: "6", sexta: "6",
    sete: "7", setimo: "7", "sétimo": "7", setima: "7", "sétima": "7",
    oito: "8", oitavo: "8", oitava: "8",
    nove: "9", nono: "9", nona: "9"
  };

  const TENS_MAP = {
    dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14,
    quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
    sessenta: 60, setenta: 70, oitenta: 80, noventa: 90
  };

  const HUNDREDS_MAP = {
    cem: 100, cento: 100, duzentos: 200, trezentos: 300,
    quatrocentos: 400, quinhentos: 500, seiscentos: 600,
    setecentos: 700, oitocentos: 800, novecentos: 900
  };

  function cleanToken(tok) {
    return String(tok || "")
      .toLowerCase()
      .replace(/[.,;:!?()[\]{}"']/g, "")
      .trim();
  }

  function stripAccents(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function parseCompoundNumbers(tokens) {
    const out = [];
    let i = 0;
    while (i < tokens.length) {
      const raw = tokens[i];
      const t = stripAccents(raw);
      if (t === "e" && i > 0 && out.length > 0 && /^\d+$/.test(out[out.length - 1])) {
        i++;
        continue;
      }
      if (HUNDREDS_MAP[t] !== undefined) {
        let val = HUNDREDS_MAP[t];
        let j = i + 1;
        if (j < tokens.length && stripAccents(tokens[j]) === "e") j++;
        if (j < tokens.length && TENS_MAP[stripAccents(tokens[j])] !== undefined) {
          val += TENS_MAP[stripAccents(tokens[j])];
          j++;
          if (j < tokens.length && stripAccents(tokens[j]) === "e") j++;
        }
        if (j < tokens.length && SINGLE_NUM_MAP[stripAccents(tokens[j])] !== undefined) {
          val += Number(SINGLE_NUM_MAP[stripAccents(tokens[j])]);
          j++;
        }
        out.push(String(val));
        i = j;
        continue;
      }
      if (TENS_MAP[t] !== undefined) {
        let val = TENS_MAP[t];
        let j = i + 1;
        if (val >= 20) {
          if (j < tokens.length && stripAccents(tokens[j]) === "e") j++;
          if (j < tokens.length && SINGLE_NUM_MAP[stripAccents(tokens[j])] !== undefined) {
            val += Number(SINGLE_NUM_MAP[stripAccents(tokens[j])]);
            j++;
          }
        }
        out.push(String(val));
        i = j;
        continue;
      }
      out.push(raw);
      i++;
    }
    return out;
  }

  function formatPhoneDigits(d) {
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    if (d.length === 9) return d.slice(0, 5) + "-" + d.slice(5);
    if (d.length === 8) return d.slice(0, 4) + "-" + d.slice(4);
    return d;
  }

  function normalizeAnoteText(rawText) {
    const original = String(rawText || "").trim();
    if (!original) {
      return { extracted: "", kind: "vazio", warning: "", original: "" };
    }
    const rawTokens = original.split(/\s+/).map(cleanToken).filter(Boolean);
    const filtered = rawTokens.filter(function (tok) {
      return !FILLERS.has(tok) && !FILLERS.has(stripAccents(tok));
    });
    const compounded = parseCompoundNumbers(filtered);
    const mapped = compounded.map(function (tok) {
      const noAcc = stripAccents(tok);
      if (OTAN_MAP[tok]) return OTAN_MAP[tok];
      if (OTAN_MAP[noAcc]) return OTAN_MAP[noAcc];
      if (SINGLE_NUM_MAP[tok] !== undefined) return SINGLE_NUM_MAP[tok];
      if (SINGLE_NUM_MAP[noAcc] !== undefined) return SINGLE_NUM_MAP[noAcc];
      if (/^[a-z]$/.test(noAcc)) return noAcc.toUpperCase();
      if (/^\d+$/.test(noAcc)) return noAcc;
      return tok;
    });

    const compactAlnum = mapped.join("").toUpperCase().replace(/[^A-Z0-9]/g, "");
    let extracted = mapped.join(" ").trim();
    let kind = "texto";
    let warning = "";

    if (/^[A-Z]{3}\d{4}$/.test(compactAlnum)) {
      extracted = compactAlnum.slice(0, 3) + "-" + compactAlnum.slice(3);
      kind = "placa_antiga";
    } else if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(compactAlnum)) {
      extracted = compactAlnum;
      kind = "placa_mercosul";
    } else if (/^[A-Z]{3}\d{3}$/.test(compactAlnum)) {
      extracted = compactAlnum.slice(0, 3) + " " + compactAlnum.slice(3);
      kind = "placa_incompleta";
      warning = "Placa incompleta";
    } else if (/^\d{8,11}$/.test(compactAlnum)) {
      extracted = formatPhoneDigits(compactAlnum);
      kind = "telefone";
    }

    return {
      extracted: extracted || original,
      kind: kind,
      warning: warning,
      original: original
    };
  }

  function loadNotes() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(NOTES_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (_) {}
    return [];
  }

  function saveNotes(list) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
      }
    } catch (_) {}
  }

  function addNoteFromNative(item) {
    if (!item || typeof item !== "object") return null;
    const list = loadNotes();
    const nid = String(item.id || ("anote_" + Date.now().toString(36)));
    if (list.some(function (n) { return n && n.id === nid; })) return null;
    const parsed = normalizeAnoteText(item.rawText || item.original || "");
    const note = {
      id: nid,
      extracted: parsed.extracted || "(Áudio salvo sem transcrição)",
      original: parsed.original || "",
      kind: parsed.kind,
      warning: parsed.warning || "",
      audioPath: String(item.audioPath || ""),
      lat: Number.isFinite(Number(item.lat)) ? Number(item.lat) : null,
      lng: Number.isFinite(Number(item.lng)) ? Number(item.lng) : null,
      precisao: Number.isFinite(Number(item.precisao)) ? Math.round(Number(item.precisao)) : null,
      ts: Number(item.ts || Date.now())
    };
    list.unshift(note);
    saveNotes(list.slice(0, 80));
    return note;
  }

  global.AzAnoteParser = {
    normalizeAnoteText: normalizeAnoteText,
    loadNotes: loadNotes,
    saveNotes: saveNotes,
    addNoteFromNative: addNoteFromNative
  };
})(typeof window !== "undefined" ? window : globalThis);
