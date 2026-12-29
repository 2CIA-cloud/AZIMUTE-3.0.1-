/**
 * AZIMUTE - Mural Colaborativo Offline-First (.azpost.json / .azmap.json)
 * Feed estilo forum com miniatura SVG local, revisoes versionadas e adapter privado.
 */
(function (global) {
  'use strict';

  var IDB_STORE_STATE = 'app_state';
  var FEED_KEY = 'az_mural_feed_v1';
  var CFG_KEY = 'az_mural_cfg_v1';
  var CATEGORIES = ['Acesso/Cerco', 'Pontos de Apoio', 'Area de Atencao', 'Evento', 'My Maps'];

  var _posts = [];
  var _sigCache = {};
  var _expandedThreads = {};
  var _cfg = {
    endpointUrl: '',
    authHeaderName: 'Authorization',
    authToken: ''
  };
  var _filters = {
    scope: 'all', // 'bpm' | 'cia' | 'all'
    sort: 'recent', // 'recent' | 'downloads'
    category: '',
    query: ''
  };

  function sanitizeText(str, maxLen) {
    var s = String(str == null ? '' : str);
    s = s.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ');
    s = s.replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ');
    s = s.replace(/on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ' ');
    s = s.replace(/<[^>]+>/g, ' ');
    s = s.replace(/javascript:/gi, '');
    s = s.replace(/\s+/g, ' ').trim();
    if (maxLen && s.length > maxLen) s = s.slice(0, maxLen).trim();
    return s;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeTime(isoStr) {
    var ts = Date.parse(isoStr || '');
    if (!isFinite(ts)) return '--';
    var diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    if (diffMin < 2) return 'agora';
    if (diffMin < 60) return diffMin + ' min';
    var diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return diffH + ' h';
    var diffD = Math.floor(diffH / 24);
    if (diffD < 30) return diffD + ' d';
    return String(isoStr).slice(0, 10);
  }

  function formatKb(bytes) {
    var n = Number(bytes || 0);
    if (n < 1024) return n + ' B';
    return (n / 1024).toFixed(1) + ' KB';
  }

  function getLocalUnitCtx() {
    var txt = '';
    try {
      var el = document.getElementById('azTopUnitBadge');
      if (el && el.textContent) txt = sanitizeText(el.textContent, 48);
    } catch (_) {}
    var bpmMatch = txt.match(/(\d+\s*[oºª]?\s*BPM)/i);
    var ciaMatch = txt.match(/(\d+\s*[aª]?\s*Cia)/i);
    return {
      raw: txt,
      bpm: bpmMatch ? bpmMatch[1].toUpperCase() : '',
      cia: ciaMatch ? ciaMatch[1].toUpperCase() : ''
    };
  }

  function getLocalAuthor() {
    try {
      if (global.AzOperatorAccount && typeof global.AzOperatorAccount.getProfile === 'function') {
        var p = global.AzOperatorAccount.getProfile();
        if (p && p.name) return sanitizeText(p.name, 48);
      }
    } catch (_) {}
    return 'AZIMUTE';
  }

  function generatePreviewSvg(pack) {
    var w = 160, h = 74, pad = 8;
    var fc = pack && pack.features && Array.isArray(pack.features.features) ? pack.features.features : [];
    var bbox = Array.isArray(pack && pack.bbox) && pack.bbox.length === 4 ? pack.bbox : null;
    if (!bbox) {
      return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="background:#0D0D0D;border-radius:6px;border:1px solid #262629;"><text x="80" y="40" text-anchor="middle" fill="#6B7280" font-size="9">Sem geometria</text></svg>';
    }
    var minLng = Number(bbox[0]), minLat = Number(bbox[1]), maxLng = Number(bbox[2]), maxLat = Number(bbox[3]);
    var spanX = Math.max(0.0005, maxLng - minLng);
    var spanY = Math.max(0.0005, maxLat - minLat);
    function proj(coord) {
      var x = pad + ((Number(coord[0]) - minLng) / spanX) * (w - pad * 2);
      var y = h - pad - ((Number(coord[1]) - minLat) / spanY) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    }

    var shapes = [];
    fc.slice(0, 120).forEach(function (f) {
      var g = f && f.geometry;
      if (!g || !g.coordinates) return;
      var color = (f.properties && f.properties.color) || '#C5A869';
      if (g.type === 'Point') {
        var pt = proj(g.coordinates);
        shapes.push('<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="2.6" fill="' + escapeHtml(color) + '" stroke="#0D0D0D" stroke-width="0.8"/>');
      } else if (g.type === 'LineString') {
        var pts = g.coordinates.map(function (c) { return proj(c).join(','); }).join(' ');
        shapes.push('<polyline points="' + pts + '" fill="none" stroke="' + escapeHtml(color) + '" stroke-width="1.6" stroke-linecap="round"/>');
      } else if (g.type === 'Polygon' && Array.isArray(g.coordinates[0])) {
        var ring = g.coordinates[0].map(function (c) { return proj(c).join(','); }).join(' ');
        shapes.push('<polygon points="' + ring + '" fill="' + escapeHtml(color) + '" fill-opacity="0.22" stroke="' + escapeHtml(color) + '" stroke-width="1.2"/>');
      }
    });

    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="background:#0D0D0D;border-radius:6px;border:1px solid #262629;display:block;flex-shrink:0;">' +
      shapes.join('') +
      '</svg>';
  }

  async function loadPersisted() {
    try {
      if (global.AzIdb && typeof global.AzIdb.get === 'function') {
        var feedRec = await global.AzIdb.get(IDB_STORE_STATE, FEED_KEY);
        if (feedRec && Array.isArray(feedRec.value)) _posts = feedRec.value;
        var cfgRec = await global.AzIdb.get(IDB_STORE_STATE, CFG_KEY);
        if (cfgRec && cfgRec.value && typeof cfgRec.value === 'object') {
          _cfg = Object.assign(_cfg, cfgRec.value);
        }
      }
    } catch (_) {}
  }

  async function saveFeed() {
    try {
      if (global.AzIdb && typeof global.AzIdb.put === 'function') {
        await global.AzIdb.put(IDB_STORE_STATE, {
          key: FEED_KEY,
          value: _posts,
          updatedAt: Date.now()
        });
      }
    } catch (_) {}
  }

  async function saveCfg() {
    try {
      if (global.AzIdb && typeof global.AzIdb.put === 'function') {
        await global.AzIdb.put(IDB_STORE_STATE, {
          key: CFG_KEY,
          value: _cfg,
          updatedAt: Date.now()
        });
      }
    } catch (_) {}
  }

  function normalizePost(raw) {
    if (!raw || !raw.pack || !raw.pack.features) return null;
    var p = raw.pack;
    var nowIso = new Date().toISOString();
    var sizeBytes = p.sizeBytes || new TextEncoder().encode(JSON.stringify(p)).length;
    var cat = CATEGORIES.indexOf(raw.category) >= 0 ? raw.category : (p.source === 'mymaps' ? 'My Maps' : 'Area de Atencao');
    return {
      postId: sanitizeText(raw.postId || ('post-' + (p.id || Date.now())), 64),
      title: sanitizeText(raw.title || p.title || 'Publicacao de Campo', 64),
      author: sanitizeText(raw.author || p.author || 'AZIMUTE', 48),
      unit: sanitizeText(raw.unit || p.unit || '', 40),
      category: cat,
      note: sanitizeText(raw.note || p.note || '', 240),
      version: sanitizeText(raw.version || p.version || '1.0', 16),
      updatedAt: raw.updatedAt || p.updatedAt || nowIso,
      downloads: Number(raw.downloads || 0),
      comments: Array.isArray(raw.comments) ? raw.comments.map(function (c) {
        return {
          id: sanitizeText(c.id || ('c-' + Date.now()), 32),
          author: sanitizeText(c.author || 'AZIMUTE', 48),
          text: sanitizeText(c.text || '', 220),
          confirmedDate: sanitizeText(c.confirmedDate || '', 20),
          revisionVersion: sanitizeText(c.revisionVersion || '', 16),
          createdAt: c.createdAt || nowIso
        };
      }) : [],
      pack: Object.assign({}, p, { sizeBytes: sizeBytes })
    };
  }

  async function refreshSignatures() {
    if (!global.AzMapPacks || typeof global.AzMapPacks.verifyPackSignature !== 'function') return;
    for (var i = 0; i < _posts.length; i++) {
      var post = _posts[i];
      if (!post || !post.pack) continue;
      try {
        var res = await global.AzMapPacks.verifyPackSignature(post.pack);
        _sigCache[post.postId] = Boolean(res && res.valid);
      } catch (_) {
        _sigCache[post.postId] = false;
      }
    }
  }

  /*
   * Contrato mural-adapter (fonte privada autenticada):
   *   GET <endpointUrl> com header configuravel (ex.: Authorization: Bearer <token>)
   *   Retorno esperado: { schema: "azmural-feed-v1", posts: [ { postId, title, author, unit, category, note, version, updatedAt, downloads, comments, pack } ] }
   */
  async function syncFromPrivateAdapter() {
    if (!_cfg.endpointUrl) {
      setMuralStatus('Configure uma URL privada autenticada para sincronizar.', true);
      return false;
    }
    try {
      var headers = {};
      if (_cfg.authToken) {
        headers[_cfg.authHeaderName || 'Authorization'] = _cfg.authToken;
      }
      var resp = await fetch(_cfg.endpointUrl, { headers: headers, cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      var data = await resp.json();
      var list = Array.isArray(data && data.posts) ? data.posts : (Array.isArray(data) ? data : []);
      var normalized = list.map(normalizePost).filter(Boolean);
      if (normalized.length) {
        normalized.forEach(upsertPostInMemory);
        await saveFeed();
        await refreshSignatures();
        renderMural();
        setMuralStatus('Feed sincronizado (' + normalized.length + ' publicacoes).', false);
      }
      return true;
    } catch (err) {
      setMuralStatus('Falha ao sincronizar: ' + (err && err.message ? err.message : 'offline'), true);
      return false;
    }
  }

  function upsertPostInMemory(post) {
    var idx = _posts.findIndex(function (p) { return p.postId === post.postId || (p.pack && post.pack && p.pack.id === post.pack.id); });
    if (idx >= 0) _posts[idx] = post;
    else _posts.unshift(post);
  }

  function getFilteredPosts() {
    var ctx = getLocalUnitCtx();
    var q = _filters.query.toLowerCase();
    var list = _posts.filter(function (post) {
      if (_filters.scope === 'bpm' && ctx.bpm && String(post.unit || '').toUpperCase().indexOf(ctx.bpm) < 0) {
        return false;
      }
      if (_filters.scope === 'cia' && ctx.cia && String(post.unit || '').toUpperCase().indexOf(ctx.cia) < 0) {
        return false;
      }
      if (_filters.category && post.category !== _filters.category) return false;
      if (q) {
        var hay = (post.title + ' ' + post.author + ' ' + post.unit + ' ' + post.note).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    list.sort(function (a, b) {
      if (_filters.sort === 'downloads') return Number(b.downloads || 0) - Number(a.downloads || 0);
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  }

  function getColchaStatusForPost(post) {
    if (!global.AzMapPacks || typeof global.AzMapPacks.listPacks !== 'function') {
      return { state: 'new' };
    }
    var packs = global.AzMapPacks.listPacks();
    var found = packs.find(function (p) { return p.id === post.pack.id; });
    if (!found) return { state: 'new' };
    if (found.version !== post.version || (post.pack.sha256 && found.sha256 && found.sha256 !== post.pack.sha256)) {
      return { state: 'update', existing: found };
    }
    return { state: 'installed', existing: found };
  }

  function setMuralStatus(msg, isErr) {
    var el = document.getElementById('azMuralStatusMsg');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isErr ? '#e06c65' : '#C5A869';
  }

  async function publishDraftFromPack(packId, category, note) {
    if (!global.AzMapPacks) return;
    var packs = global.AzMapPacks.listPacks();
    var target = packs.find(function (p) { return p.id === packId; }) || packs[0];
    if (!target) {
      setMuralStatus('Crie ou importe um pacote .azmap antes de publicar rascunho.', true);
      return;
    }
    var clone = Object.assign({}, target);
    if (typeof global.AzMapPacks.signPackIfPossible === 'function') {
      await global.AzMapPacks.signPackIfPossible(clone);
    }
    var post = normalizePost({
      postId: 'post-' + clone.id,
      title: clone.title,
      author: getLocalAuthor(),
      unit: clone.unit || getLocalUnitCtx().raw,
      category: category || 'Area de Atencao',
      note: note || clone.note || '',
      version: clone.version || '1.0',
      updatedAt: new Date().toISOString(),
      downloads: 0,
      comments: [],
      pack: clone
    });
    upsertPostInMemory(post);
    await saveFeed();
    await refreshSignatures();
    renderMural();
    setMuralStatus('Rascunho publicado no Mural local.', false);
  }

  function exportPostJson(postId) {
    var post = _posts.find(function (p) { return p.postId === postId; });
    if (!post) return;
    var payload = Object.assign({ schema: 'azpost-v1' }, post);
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (post.postId || 'post') + '.azpost.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 600);
  }

  async function importLocalFeedFile(file) {
    if (!file) return;
    var text = await file.text();
    var parsed = JSON.parse(text);
    var rawPosts = [];
    if (Array.isArray(parsed && parsed.posts)) rawPosts = parsed.posts;
    else if (Array.isArray(parsed)) rawPosts = parsed;
    else if (parsed && parsed.pack) rawPosts = [parsed];
    else if (parsed && parsed.features) {
      rawPosts = [{ pack: parsed, title: parsed.title, author: parsed.author, unit: parsed.unit }];
    }
    var added = 0;
    rawPosts.map(normalizePost).filter(Boolean).forEach(function (post) {
      upsertPostInMemory(post);
      added++;
    });
    if (!added) throw new Error('Nenhuma publicacao valida encontrada.');
    await saveFeed();
    await refreshSignatures();
    renderMural();
    setMuralStatus(added + ' publicacao(oes) importada(s) para o Mural.', false);
  }

  async function addCommentToPost(postId, text, confirmNow, revisionPack) {
    var post = _posts.find(function (p) { return p.postId === postId; });
    if (!post) return;
    var cleanText = sanitizeText(text, 220);
    var dateStr = confirmNow ? new Date().toLocaleDateString('pt-BR') : '';
    var revVer = '';
    if (revisionPack && revisionPack.features) {
      var parts = String(post.version || '1.0').split('.');
      var minor = (parseInt(parts[1] || '0', 10) || 0) + 1;
      revVer = (parts[0] || '1') + '.' + minor;
      post.version = revVer;
      post.updatedAt = new Date().toISOString();
      post.pack = Object.assign({}, revisionPack, {
        id: post.pack.id,
        version: revVer,
        updatedAt: post.updatedAt
      });
      if (global.AzMapPacks && typeof global.AzMapPacks.signPackIfPossible === 'function') {
        await global.AzMapPacks.signPackIfPossible(post.pack);
      }
      if (!cleanText) cleanText = 'Revisao de campo anexada.';
    }
    if (!cleanText && !dateStr) return;
    post.comments.push({
      id: 'c-' + Date.now(),
      author: getLocalAuthor(),
      text: cleanText || 'Confirmado em campo.',
      confirmedDate: dateStr,
      revisionVersion: revVer,
      createdAt: new Date().toISOString()
    });
    await saveFeed();
    await refreshSignatures();
    renderMural();
  }

  function renderMural() {
    var root = document.getElementById('azMuralPanel');
    if (!root) return;
    var posts = getFilteredPosts();
    var packs = (global.AzMapPacks && typeof global.AzMapPacks.listPacks === 'function')
      ? global.AzMapPacks.listPacks() : [];

    var packOptions = packs.map(function (p) {
      return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.title) + '</option>';
    }).join('');

    var cardsHtml = '';
    if (!posts.length) {
      cardsHtml = '<div class="text-[11px] text-gray-400 p-3 rounded-lg border border-[#262629] bg-[#0D0D0D]">Nenhuma publicacao no Mural ainda. Publique um rascunho local ou importe um catalogo/post (.azpost.json).</div>';
    } else {
      cardsHtml = posts.map(function (post) {
        var isVerified = Boolean(_sigCache[post.postId]);
        var trustBadge = isVerified
          ? '<span class="text-[9px] px-1.5 py-0.5 rounded border border-emerald-500/50 text-emerald-300">Assinado / Verificado</span>'
          : '<span class="text-[9px] px-1.5 py-0.5 rounded border border-[#C5A869]/40 text-[#C5A869]">Origem externa / My Maps</span>';
        var colcha = getColchaStatusForPost(post);
        var mainActionLabel = 'Baixar e Incorporar';
        if (colcha.state === 'update') mainActionLabel = 'Atualizar (v' + escapeHtml(post.version) + ')';
        else if (colcha.state === 'installed') mainActionLabel = 'Já na colcha';

        var featCount = post.pack && post.pack.features && Array.isArray(post.pack.features.features)
          ? post.pack.features.features.length : 0;
        var threadOpen = Boolean(_expandedThreads[post.postId]);
        var commentsHtml = post.comments.map(function (c) {
          return '<div class="p-1.5 rounded bg-[#141416] border border-[#262629] text-[10.5px]">' +
            '<div class="flex items-center justify-between text-[#C5A869]"><strong>' + escapeHtml(c.author) + '</strong><span>' + escapeHtml(formatRelativeTime(c.createdAt)) + '</span></div>' +
            '<div class="text-gray-200">' + escapeHtml(c.text) + '</div>' +
            (c.confirmedDate ? '<div class="text-[9.5px] text-emerald-400">Confirmado em ' + escapeHtml(c.confirmedDate) + '</div>' : '') +
            (c.revisionVersion ? '<div class="text-[9.5px] text-[#C5A869]">Revisao anexada: v' + escapeHtml(c.revisionVersion) + '</div>' : '') +
          '</div>';
        }).join('');

        return (
          '<article class="bg-[#0D0D0D] border border-[#262629] rounded-xl p-2.5 space-y-2" data-post-id="' + escapeHtml(post.postId) + '">' +
            '<div class="flex items-center justify-between gap-2 text-[10.5px] text-gray-400">' +
              '<span class="truncate"><strong class="text-white">' + escapeHtml(post.author) + '</strong> • ' + escapeHtml(post.unit || 'RMBH') + '</span>' +
              '<span class="shrink-0">' + escapeHtml(formatRelativeTime(post.updatedAt)) + '</span>' +
            '</div>' +
            '<div class="flex items-start justify-between gap-2">' +
              '<div class="min-w-0 flex-1 space-y-1">' +
                '<div class="text-xs font-bold text-white leading-snug">' + escapeHtml(post.title) + '</div>' +
                '<div class="flex flex-wrap gap-1">' +
                  '<span class="text-[9px] px-1.5 py-0.5 rounded bg-[#141416] border border-[#262629] text-gray-300">' + escapeHtml(post.category) + '</span>' +
                  trustBadge +
                '</div>' +
                (post.note ? '<div class="text-[11px] text-gray-300">' + escapeHtml(post.note) + '</div>' : '') +
                '<div class="text-[10px] font-mono text-gray-400">' + formatKb(post.pack.sizeBytes) + ' • ' + featCount + ' marcacoes • v' + escapeHtml(post.version) + '</div>' +
              '</div>' +
              generatePreviewSvg(post.pack) +
            '</div>' +
            '<div class="flex flex-wrap gap-1.5 pt-1">' +
              '<button type="button" data-mact="install" class="px-2.5 py-1 rounded-lg bg-[#C5A869] text-[#0D0D0D] text-[11px] font-bold cursor-pointer">' + mainActionLabel + '</button>' +
              '<button type="button" data-mact="preview" class="px-2.5 py-1 rounded-lg bg-[#141416] border border-[#262629] text-[#C5A869] text-[11px] font-bold cursor-pointer">Ver no mapa</button>' +
              '<button type="button" data-mact="thread" class="px-2.5 py-1 rounded-lg bg-[#141416] border border-[#262629] text-gray-200 text-[11px] cursor-pointer">Comentários / Revisões (' + post.comments.length + ')</button>' +
              '<button type="button" data-mact="share" class="px-2.5 py-1 rounded-lg bg-[#141416] border border-[#262629] text-[#C5A869] text-[11px] cursor-pointer">Compartilhar</button>' +
              '<button type="button" data-mact="export" class="px-2 py-1 rounded-lg bg-[#141416] border border-[#262629] text-gray-400 text-[10px] cursor-pointer">.azpost</button>' +
            '</div>' +
            (threadOpen ? (
              '<div class="pt-2 border-t border-[#262629] space-y-1.5">' +
                (commentsHtml || '<div class="text-[10px] text-gray-500">Sem comentarios ou revisoes ainda.</div>') +
                '<div class="flex gap-1.5">' +
                  '<input type="text" data-mfield="comment" maxlength="220" placeholder="Comentario curto..." class="flex-1 min-w-0 px-2 py-1 rounded bg-[#141416] border border-[#262629] text-xs text-white">' +
                  '<button type="button" data-mact="send-comment" class="px-2 py-1 rounded bg-[#C5A869] text-[#0D0D0D] text-[10.5px] font-bold">Enviar</button>' +
                '</div>' +
                '<div class="flex flex-wrap gap-1.5">' +
                  '<button type="button" data-mact="confirm-field" class="px-2 py-1 rounded bg-[#141416] border border-emerald-500/40 text-emerald-300 text-[10px]">Confirmar em campo hoje</button>' +
                  '<label class="px-2 py-1 rounded bg-[#141416] border border-[#C5A869]/40 text-[#C5A869] text-[10px] cursor-pointer">Anexar revisão (.azmap.json)<input type="file" data-mact="attach-rev" accept=".json,.azmap" hidden></label>' +
                '</div>' +
              '</div>'
            ) : '') +
          '</article>'
        );
      }).join('');
    }

    root.innerHTML =
      '<div class="space-y-2">' +
        '<div class="flex flex-wrap gap-1.5">' +
          '<button type="button" data-mscope="bpm" class="px-2 py-1 rounded text-[10.5px] border ' + (_filters.scope === 'bpm' ? 'border-[#C5A869] text-[#C5A869] bg-[#141416]' : 'border-[#262629] text-gray-300 bg-[#0D0D0D]') + '">Meu BPM</button>' +
          '<button type="button" data-mscope="cia" class="px-2 py-1 rounded text-[10.5px] border ' + (_filters.scope === 'cia' ? 'border-[#C5A869] text-[#C5A869] bg-[#141416]' : 'border-[#262629] text-gray-300 bg-[#0D0D0D]') + '">Minha Cia</button>' +
          '<button type="button" data-mscope="all" class="px-2 py-1 rounded text-[10.5px] border ' + (_filters.scope === 'all' ? 'border-[#C5A869] text-[#C5A869] bg-[#141416]' : 'border-[#262629] text-gray-300 bg-[#0D0D0D]') + '">Toda a RMBH</button>' +
          '<select id="azMuralSortSel" class="px-2 py-1 rounded text-[10.5px] bg-[#141416] border border-[#262629] text-gray-200">' +
            '<option value="recent"' + (_filters.sort === 'recent' ? ' selected' : '') + '>Mais recentes</option>' +
            '<option value="downloads"' + (_filters.sort === 'downloads' ? ' selected' : '') + '>Mais baixados</option>' +
          '</select>' +
          '<select id="azMuralCatSel" class="px-2 py-1 rounded text-[10.5px] bg-[#141416] border border-[#262629] text-gray-200">' +
            '<option value="">Todas categorias</option>' +
            CATEGORIES.map(function (c) { return '<option value="' + c + '"' + (_filters.category === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
          '</select>' +
        '</div>' +
        '<input id="azMuralSearchInp" type="search" value="' + escapeHtml(_filters.query) + '" placeholder="Buscar no Mural (titulo, unidade, nota)..." class="w-full px-2.5 py-1.5 rounded-lg bg-[#141416] border border-[#262629] text-xs text-white">' +
        '<div class="bg-[#0D0D0D] border border-[#262629] rounded-xl p-2.5 space-y-1.5">' +
          '<div class="text-[10.5px] font-bold text-[#C5A869]">Publicar rascunho ou importar feed local</div>' +
          '<div class="flex flex-wrap gap-1.5">' +
            '<select id="azMuralDraftPackSel" class="flex-1 min-w-[140px] px-2 py-1 rounded bg-[#141416] border border-[#262629] text-[11px] text-white">' +
              (packOptions || '<option value="">Nenhum pacote na colcha</option>') +
            '</select>' +
            '<select id="azMuralDraftCatSel" class="px-2 py-1 rounded bg-[#141416] border border-[#262629] text-[11px] text-white">' +
              CATEGORIES.map(function (c) { return '<option value="' + c + '">' + c + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div class="flex flex-wrap gap-1.5">' +
            '<button type="button" id="azMuralPublishDraftBtn" class="px-2.5 py-1 rounded bg-[#C5A869] text-[#0D0D0D] text-[11px] font-bold">Publicar rascunho local</button>' +
            '<label class="px-2.5 py-1 rounded bg-[#141416] border border-[#C5A869]/45 text-[#C5A869] text-[11px] font-bold cursor-pointer">Importar catalogo/feed<input id="azMuralImportFeedInp" type="file" accept=".json,.azpost,.azmap" hidden></label>' +
            '<button type="button" id="azMuralSyncPrivBtn" class="px-2.5 py-1 rounded bg-[#141416] border border-[#262629] text-gray-200 text-[11px]">Sincronizar privado</button>' +
          '</div>' +
          '<div class="flex flex-wrap gap-1.5">' +
            '<input id="azMuralCfgUrl" type="url" value="' + escapeHtml(_cfg.endpointUrl) + '" placeholder="URL privada do feed (opcional)" class="flex-1 min-w-[150px] px-2 py-1 rounded bg-[#141416] border border-[#262629] text-[10.5px] text-white">' +
            '<input id="azMuralCfgToken" type="password" value="' + escapeHtml(_cfg.authToken) + '" placeholder="Token / Header" class="w-28 px-2 py-1 rounded bg-[#141416] border border-[#262629] text-[10.5px] text-white">' +
          '</div>' +
          '<div id="azMuralStatusMsg" class="text-[10.5px] min-h-[14px]"></div>' +
        '</div>' +
        '<div id="azMuralFeedList" class="space-y-2">' + cardsHtml + '</div>' +
      '</div>';

    root.querySelectorAll('[data-mscope]').forEach(function (b) {
      b.addEventListener('click', function () {
        _filters.scope = b.getAttribute('data-mscope') || 'all';
        renderMural();
      });
    });
    var sortSel = document.getElementById('azMuralSortSel');
    if (sortSel) sortSel.addEventListener('change', function () { _filters.sort = sortSel.value; renderMural(); });
    var catSel = document.getElementById('azMuralCatSel');
    if (catSel) catSel.addEventListener('change', function () { _filters.category = catSel.value; renderMural(); });
    var searchInp = document.getElementById('azMuralSearchInp');
    if (searchInp) searchInp.addEventListener('input', function () { _filters.query = searchInp.value; renderMural(); });

    var pubBtn = document.getElementById('azMuralPublishDraftBtn');
    if (pubBtn) {
      pubBtn.addEventListener('click', function () {
        var pid = document.getElementById('azMuralDraftPackSel').value;
        var cat = document.getElementById('azMuralDraftCatSel').value;
        publishDraftFromPack(pid, cat, '');
      });
    }
    var impFeed = document.getElementById('azMuralImportFeedInp');
    if (impFeed) {
      impFeed.addEventListener('change', async function () {
        if (!impFeed.files || !impFeed.files[0]) return;
        try {
          await importLocalFeedFile(impFeed.files[0]);
        } catch (err) {
          setMuralStatus(err && err.message ? err.message : 'Erro ao importar feed.', true);
        }
        impFeed.value = '';
      });
    }
    var syncBtn = document.getElementById('azMuralSyncPrivBtn');
    if (syncBtn) {
      syncBtn.addEventListener('click', async function () {
        _cfg.endpointUrl = sanitizeText(document.getElementById('azMuralCfgUrl').value, 300);
        _cfg.authToken = sanitizeText(document.getElementById('azMuralCfgToken').value, 200);
        await saveCfg();
        await syncFromPrivateAdapter();
      });
    }

    root.querySelectorAll('article[data-post-id]').forEach(function (card) {
      var pid = card.getAttribute('data-post-id');
      var post = _posts.find(function (p) { return p.postId === pid; });
      if (!post) return;

      var instBtn = card.querySelector('[data-mact="install"]');
      if (instBtn) {
        instBtn.addEventListener('click', async function () {
          if (global.AzMapPacks && typeof global.AzMapPacks.incorporatePack === 'function') {
            await global.AzMapPacks.incorporatePack(post.pack);
            post.downloads = Number(post.downloads || 0) + 1;
            await saveFeed();
            renderMural();
          }
        });
      }
      var prevBtn = card.querySelector('[data-mact="preview"]');
      if (prevBtn) {
        prevBtn.addEventListener('click', function () {
          if (global.AzMapPacks && typeof global.AzMapPacks.previewPackSession === 'function') {
            global.AzMapPacks.previewPackSession(post.pack);
          }
        });
      }
      var thBtn = card.querySelector('[data-mact="thread"]');
      if (thBtn) {
        thBtn.addEventListener('click', function () {
          _expandedThreads[pid] = !_expandedThreads[pid];
          renderMural();
        });
      }
      var shBtn = card.querySelector('[data-mact="share"]');
      if (shBtn) {
        shBtn.addEventListener('click', function () {
          if (global.AzMapPacks && typeof global.AzMapPacks.sharePack === 'function') {
            global.AzMapPacks.sharePack(post.pack);
          }
        });
      }
      var exBtn = card.querySelector('[data-mact="export"]');
      if (exBtn) exBtn.addEventListener('click', function () { exportPostJson(pid); });

      var sendBtn = card.querySelector('[data-mact="send-comment"]');
      if (sendBtn) {
        sendBtn.addEventListener('click', function () {
          var inp = card.querySelector('[data-mfield="comment"]');
          addCommentToPost(pid, inp ? inp.value : '', false, null);
        });
      }
      var confBtn = card.querySelector('[data-mact="confirm-field"]');
      if (confBtn) {
        confBtn.addEventListener('click', function () {
          addCommentToPost(pid, 'Confirmado em campo.', true, null);
        });
      }
      var revInp = card.querySelector('[data-mact="attach-rev"]');
      if (revInp) {
        revInp.addEventListener('change', async function () {
          if (!revInp.files || !revInp.files[0] || !global.AzMapPacks) return;
          try {
            var revPack = global.AzMapPacks.parsePackFromText(await revInp.files[0].text(), revInp.files[0].name);
            await addCommentToPost(pid, 'Revisao anexada ao post.', false, revPack);
          } catch (err) {
            setMuralStatus(err && err.message ? err.message : 'Revisao invalida.', true);
          }
          revInp.value = '';
        });
      }
    });
  }

  function bindSubTabs() {
    var tabMain = document.getElementById('azGuideSubTabMainBtn');
    var tabMural = document.getElementById('azGuideSubTabMuralBtn');
    var mainBody = document.getElementById('azGuideMainTabBody');
    var muralBody = document.getElementById('azMuralPanel');
    if (!tabMain || !tabMural || !mainBody || !muralBody) return;

    function selectTab(which) {
      var isMural = which === 'mural';
      mainBody.classList.toggle('hidden', isMural);
      muralBody.classList.toggle('hidden', !isMural);
      tabMain.style.borderColor = !isMural ? '#C5A869' : '#262629';
      tabMain.style.color = !isMural ? '#C5A869' : '#9CA3AF';
      tabMural.style.borderColor = isMural ? '#C5A869' : '#262629';
      tabMural.style.color = isMural ? '#C5A869' : '#9CA3AF';
      if (isMural) renderMural();
    }

    tabMain.addEventListener('click', function () { selectTab('main'); });
    tabMural.addEventListener('click', function () { selectTab('mural'); });
  }

  async function init() {
    await loadPersisted();
    await refreshSignatures();
    bindSubTabs();
    renderMural();
    global.addEventListener('az:packs_updated', function () {
      renderMural();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.AzMapMural = {
    init: init,
    renderMural: renderMural,
    publishDraftFromPack: publishDraftFromPack,
    syncFromPrivateAdapter: syncFromPrivateAdapter,
    importLocalFeedFile: importLocalFeedFile,
    exportPostJson: exportPostJson,
    generatePreviewSvg: generatePreviewSvg,
    listPosts: function () { return _posts.slice(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
