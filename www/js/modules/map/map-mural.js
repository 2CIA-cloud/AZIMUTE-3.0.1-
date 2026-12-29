/**
 * AZIMUTE - Mural Colaborativo Offline-First (Feed da aba Rede)
 * Feed estilo publicacao de grupo com miniatura SVG local, anexos .azmap/KML/KMZ,
 * comentarios persistidos no AzIdb e fonte privada recolhida.
 */
(function (global) {
  'use strict';

  var IDB_STORE_STATE = 'app_state';
  var FEED_KEY = 'az_mural_feed_v1';
  var CFG_KEY = 'az_mural_cfg_v1';

  var _posts = [];
  var _sigCache = {};
  var _expandedThreads = {};
  var _pendingAttachment = null; // { kind: 'pack'|'point', pack?, lat?, lng?, label? }
  var _sourceDrawerOpen = false;
  var _searchOpen = false;
  var _hostEl = null;

  var _cfg = {
    endpointUrl: '',
    authHeaderName: 'Authorization',
    authToken: ''
  };
  var _filters = {
    scope: 'all', // 'all' | 'bpm' | 'cia'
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
    var w = 132, h = 62, pad = 6;
    var fc = pack && pack.features && Array.isArray(pack.features.features) ? pack.features.features : [];
    var bbox = Array.isArray(pack && pack.bbox) && pack.bbox.length === 4 ? pack.bbox : null;
    if (!bbox || !fc.length) return '';
    var minLng = Number(bbox[0]), minLat = Number(bbox[1]), maxLng = Number(bbox[2]), maxLat = Number(bbox[3]);
    var spanX = Math.max(0.0005, maxLng - minLng);
    var spanY = Math.max(0.0005, maxLat - minLat);
    function proj(coord) {
      var x = pad + ((Number(coord[0]) - minLng) / spanX) * (w - pad * 2);
      var y = h - pad - ((Number(coord[1]) - minLat) / spanY) * (h - pad * 2);
      return [x.toFixed(1), y.toFixed(1)];
    }

    var shapes = [];
    fc.slice(0, 100).forEach(function (f) {
      var g = f && f.geometry;
      if (!g || !g.coordinates) return;
      var color = (f.properties && f.properties.color) || '#C5A869';
      if (g.type === 'Point') {
        var pt = proj(g.coordinates);
        shapes.push('<circle cx="' + pt[0] + '" cy="' + pt[1] + '" r="2.5" fill="' + escapeHtml(color) + '" stroke="#0D0D0D" stroke-width="0.8"/>');
      } else if (g.type === 'LineString') {
        var pts = g.coordinates.map(function (c) { return proj(c).join(','); }).join(' ');
        shapes.push('<polyline points="' + pts + '" fill="none" stroke="' + escapeHtml(color) + '" stroke-width="1.5" stroke-linecap="round"/>');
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
    if (!raw) return null;
    var p = raw.pack && raw.pack.features ? raw.pack : null;
    var nowIso = new Date().toISOString();
    var hasCoords = Number.isFinite(Number(raw.lat)) && Number.isFinite(Number(raw.lng));
    if (!p && !sanitizeText(raw.note || raw.title || '', 10) && !hasCoords) return null;
    var sizeBytes = p ? (p.sizeBytes || new TextEncoder().encode(JSON.stringify(p)).length) : 0;
    return {
      postId: sanitizeText(raw.postId || ('post-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5)), 64),
      title: sanitizeText(raw.title || (p && p.title) || '', 64),
      author: sanitizeText(raw.author || (p && p.author) || 'AZIMUTE', 48),
      unit: sanitizeText(raw.unit || (p && p.unit) || '', 40),
      category: sanitizeText(raw.category || (p ? 'Mapa' : 'Aviso'), 28),
      note: sanitizeText(raw.note || (p && p.note) || '', 300),
      version: sanitizeText(raw.version || (p && p.version) || '1.0', 16),
      updatedAt: raw.updatedAt || (p && p.updatedAt) || nowIso,
      syncState: raw.syncState === 'synced' ? 'synced' : 'local',
      lat: hasCoords ? Number(raw.lat) : null,
      lng: hasCoords ? Number(raw.lng) : null,
      comments: Array.isArray(raw.comments) ? raw.comments.map(function (c) {
        return {
          id: sanitizeText(c.id || ('c-' + Date.now()), 32),
          author: sanitizeText(c.author || 'AZIMUTE', 48),
          text: sanitizeText(c.text || '', 220),
          createdAt: c.createdAt || nowIso
        };
      }) : [],
      pack: p ? Object.assign({}, p, { sizeBytes: sizeBytes }) : null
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

  function upsertPostInMemory(post) {
    var idx = _posts.findIndex(function (p) {
      return p.postId === post.postId || (p.pack && post.pack && p.pack.id === post.pack.id);
    });
    if (idx >= 0) _posts[idx] = post;
    else _posts.unshift(post);
  }

  async function syncFromPrivateAdapter() {
    if (!_cfg.endpointUrl) {
      setMuralStatus('Configure a URL privada na opção Fonte do Feed.', true);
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
      var normalized = list.map(function (item) {
        var p = normalizePost(item);
        if (p) p.syncState = 'synced';
        return p;
      }).filter(Boolean);
      if (normalized.length) {
        normalized.forEach(upsertPostInMemory);
        await saveFeed();
        await refreshSignatures();
        renderMural();
      }
      setMuralStatus('Feed sincronizado (' + normalized.length + ').', false);
      return true;
    } catch (err) {
      setMuralStatus('Offline ou erro ao sincronizar: ' + (err && err.message ? err.message : 'sem rede'), true);
      return false;
    }
  }

  function getDynamicCategories() {
    var set = new Set();
    _posts.forEach(function (p) {
      if (p && p.category) set.add(p.category);
    });
    return Array.from(set);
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
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  }

  function getColchaStatusForPost(post) {
    if (!post.pack || !global.AzMapPacks || typeof global.AzMapPacks.listPacks !== 'function') {
      return { state: 'none' };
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

  async function publishQuickPost(noteText, titleText, category) {
    var note = sanitizeText(noteText, 300);
    var title = sanitizeText(titleText, 64);
    var att = _pendingAttachment;
    if (!note && !title && !att) {
      setMuralStatus('Escreva uma nota ou anexe um ponto/pacote.', true);
      return null;
    }

    var pack = (att && att.kind === 'pack' && att.pack) ? Object.assign({}, att.pack) : null;
    if (pack && global.AzMapPacks && typeof global.AzMapPacks.signPackIfPossible === 'function') {
      await global.AzMapPacks.signPackIfPossible(pack);
    }
    var lat = (att && Number.isFinite(Number(att.lat))) ? Number(att.lat) : null;
    var lng = (att && Number.isFinite(Number(att.lng))) ? Number(att.lng) : null;

    var cat = category || (pack ? 'Mapa' : (lat != null ? 'Acesso/Cerca' : 'Aviso'));
    var post = normalizePost({
      postId: 'post-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      title: title || (pack ? pack.title : (att && att.label) || ''),
      author: getLocalAuthor(),
      unit: getLocalUnitCtx().raw,
      category: cat,
      note: note,
      version: (pack && pack.version) || '1.0',
      updatedAt: new Date().toISOString(),
      syncState: 'local',
      lat: lat,
      lng: lng,
      comments: [],
      pack: pack
    });
    if (!post) return null;
    upsertPostInMemory(post);
    _pendingAttachment = null;
    await saveFeed();
    await refreshSignatures();
    renderMural();
    return post;
  }

  function focusPostOnMap(post) {
    if (!post) return;
    if (post.pack && global.AzMapPacks && typeof global.AzMapPacks.previewPackSession === 'function') {
      global.AzMapPacks.previewPackSession(post.pack);
      return;
    }
    if (Number.isFinite(Number(post.lat)) && Number.isFinite(Number(post.lng))) {
      if (typeof global.showView === 'function') {
        try { global.showView('gps'); } catch (_) {}
      }
      var m = global.azGeoMap || global.AzGeoMap;
      if (m && typeof m.flyTo === 'function') {
        try {
          m.resize();
          m.flyTo({ center: [Number(post.lng), Number(post.lat)], zoom: 16, duration: 700 });
        } catch (_) {}
      }
    }
  }

  function sharePostToChat(post) {
    if (!post) return;
    var parts = [];
    if (post.title) parts.push(post.title);
    if (post.note) parts.push(post.note);
    if (Number.isFinite(Number(post.lat)) && Number.isFinite(Number(post.lng))) {
      parts.push('Coord: ' + Number(post.lat).toFixed(5) + ', ' + Number(post.lng).toFixed(5));
    } else if (post.pack && Array.isArray(post.pack.bbox) && post.pack.bbox.length === 4) {
      var cLat = ((Number(post.pack.bbox[1]) + Number(post.pack.bbox[3])) / 2).toFixed(5);
      var cLng = ((Number(post.pack.bbox[0]) + Number(post.pack.bbox[2])) / 2).toFixed(5);
      parts.push('Área: ' + cLat + ', ' + cLng);
    }
    var summary = '[Feed] ' + parts.join(' — ');
    if (global.AzRedeMensagens) {
      if (typeof global.AzRedeMensagens.open === 'function') {
        global.AzRedeMensagens.open('grupo');
      }
      setTimeout(function () {
        var inp = document.getElementById('azRedeMsgInput');
        if (inp) {
          inp.value = summary;
          inp.focus();
        }
      }, 90);
    }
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
    if (!added) throw new Error('Nenhuma publicação válida encontrada.');
    await saveFeed();
    await refreshSignatures();
    renderMural();
    setMuralStatus(added + ' publicação(ões) importada(s).', false);
  }

  async function addCommentToPost(postId, text) {
    var post = _posts.find(function (p) { return p.postId === postId; });
    if (!post) return;
    var cleanText = sanitizeText(text, 220);
    if (!cleanText) return;
    post.comments.push({
      id: 'c-' + Date.now(),
      author: getLocalAuthor(),
      text: cleanText,
      createdAt: new Date().toISOString()
    });
    await saveFeed();
    renderMural();
  }

  function renderInto(targetEl) {
    if (targetEl) _hostEl = targetEl;
    renderMural();
  }

  function renderMural() {
    var root = _hostEl || document.getElementById('azRedeFeedHost');
    if (!root) return;

    var posts = getFilteredPosts();
    var cats = getDynamicCategories();
    if (_filters.category && cats.indexOf(_filters.category) < 0) _filters.category = '';

    var attBadge = '';
    if (_pendingAttachment) {
      var attLabel = _pendingAttachment.kind === 'pack'
        ? ('Pacote: ' + _pendingAttachment.pack.title)
        : ('Ponto: ' + Number(_pendingAttachment.lat).toFixed(4) + ', ' + Number(_pendingAttachment.lng).toFixed(4));
      attBadge =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:6px;background:#141416;border:1px solid rgba(197,168,105,0.45);font-size:10.5px;color:#C5A869;">' +
          '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(attLabel) + '</span>' +
          '<button type="button" id="azMuralClearAttBtn" style="background:transparent;border:0;color:#9CA3AF;font-weight:800;cursor:pointer;">X</button>' +
        '</div>';
    }

    var cardsHtml = '';
    if (!posts.length) {
      cardsHtml = '<div style="padding:14px 4px;text-align:center;font-size:12px;color:#8E8E93;">Nenhuma publicação ainda.</div>';
    } else {
      cardsHtml = posts.map(function (post) {
        var colcha = getColchaStatusForPost(post);
        var packActionHtml = '';
        if (colcha.state === 'new') {
          packActionHtml = '<button type="button" data-mact="install" style="padding:4px 9px;border-radius:6px;border:0;background:#C5A869;color:#0D0D0D;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Importar pacote</button>';
        } else if (colcha.state === 'update') {
          packActionHtml = '<button type="button" data-mact="install" style="padding:4px 9px;border-radius:6px;border:0;background:#C5A869;color:#0D0D0D;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Atualizar (v' + escapeHtml(post.version) + ')</button>';
        } else if (colcha.state === 'installed') {
          packActionHtml = '<button type="button" data-mact="install" style="padding:4px 9px;border-radius:6px;border:1px solid rgba(197,168,105,0.5);background:#141416;color:#C5A869;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Abrir pacote</button>';
        }

        var hasGeo = Boolean(post.pack || (Number.isFinite(Number(post.lat)) && Number.isFinite(Number(post.lng))));
        var svgHtml = post.pack ? generatePreviewSvg(post.pack) : '';
        var statusTxt = post.syncState === 'synced' ? 'Sincronizado' : 'Local';
        var threadOpen = Boolean(_expandedThreads[post.postId]);
        var commentsHtml = post.comments.map(function (c) {
          return '<div style="padding:5px 7px;border-radius:6px;background:#141416;border:1px solid #262629;font-size:10.5px;">' +
            '<div style="display:flex;justify-content:space-between;color:#C5A869;"><strong>' + escapeHtml(c.author) + '</strong><span>' + escapeHtml(formatRelativeTime(c.createdAt)) + '</span></div>' +
            '<div style="color:#E5E7EB;margin-top:2px;">' + escapeHtml(c.text) + '</div>' +
          '</div>';
        }).join('');

        return (
          '<article data-post-id="' + escapeHtml(post.postId) + '" style="background:#141416;border:1px solid #262629;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:7px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;color:#9CA3AF;">' +
              '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong style="color:#F5F5F5;">' + escapeHtml(post.author) + '</strong>' + (post.unit ? ' • ' + escapeHtml(post.unit) : '') + '</span>' +
              '<span style="flex-shrink:0;font-size:10px;">' + escapeHtml(formatRelativeTime(post.updatedAt)) + ' • ' + statusTxt + '</span>' +
            '</div>' +
            '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">' +
              '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">' +
                (post.title ? '<div style="font:700 12.5px system-ui,sans-serif;color:#F5F5F5;">' + escapeHtml(post.title) + '</div>' : '') +
                (post.note ? '<div style="font-size:12px;color:#D1D5DB;line-height:1.35;">' + escapeHtml(post.note) + '</div>' : '') +
              '</div>' +
              svgHtml +
            '</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:6px;padding-top:2px;">' +
              (hasGeo ? '<button type="button" data-mact="map" style="padding:4px 9px;border-radius:6px;border:1px solid rgba(197,168,105,0.5);background:#0D0D0D;color:#C5A869;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Ver no mapa</button>' : '') +
              packActionHtml +
              '<button type="button" data-mact="chat" style="padding:4px 9px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#D1D5DB;font:600 10.5px system-ui,sans-serif;cursor:pointer;">Compartilhar</button>' +
              '<button type="button" data-mact="thread" style="padding:4px 9px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#9CA3AF;font:600 10.5px system-ui,sans-serif;cursor:pointer;">Comentários (' + post.comments.length + ')</button>' +
            '</div>' +
            (threadOpen ? (
              '<div style="border-top:1px solid #262629;padding-top:7px;display:flex;flex-direction:column;gap:5px;">' +
                commentsHtml +
                '<div style="display:flex;gap:5px;">' +
                  '<input type="text" data-mfield="comment" maxlength="220" placeholder="Comentar..." style="flex:1;min-width:0;padding:5px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font-size:11.5px;">' +
                  '<button type="button" data-mact="send-comment" style="padding:5px 10px;border-radius:6px;border:0;background:#C5A869;color:#0D0D0D;font:700 11px system-ui,sans-serif;cursor:pointer;">Enviar</button>' +
                '</div>' +
              '</div>'
            ) : '') +
          '</article>'
        );
      }).join('');
    }

    var pillCss = function (active) {
      return 'padding:4px 9px;border-radius:99px;border:1px solid ' + (active ? '#C5A869' : '#262629') + ';background:' + (active ? '#141416' : '#0D0D0D') + ';color:' + (active ? '#C5A869' : '#9CA3AF') + ';font:700 10.5px system-ui,sans-serif;cursor:pointer;white-space:nowrap;';
    };

    var catPillsHtml = cats.length
      ? ('<button type="button" data-mcat="" style="' + pillCss(!_filters.category) + '">Todas</button>' +
         cats.map(function (c) {
           return '<button type="button" data-mcat="' + escapeHtml(c) + '" style="' + pillCss(_filters.category === c) + '">' + escapeHtml(c) + '</button>';
         }).join(''))
      : '';

    root.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:8px;padding:10px;background:#0D0D0D;">' +
        '<!-- Compositor compacto -->' +
        '<div style="background:#141416;border:1px solid #262629;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
            '<span style="font:800 11px system-ui,sans-serif;color:#C5A869;">Publicar no Mural</span>' +
            '<button type="button" id="azMuralSourceToggleBtn" title="Fonte do Feed" style="padding:3px 7px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#9CA3AF;font:700 10px system-ui,sans-serif;cursor:pointer;">Fonte</button>' +
          '</div>' +
          '<textarea id="azMuralQuickNoteInp" rows="2" maxlength="300" placeholder="Publicar aviso, ponto ou atualização da área..." style="width:100%;box-sizing:border-box;padding:7px 9px;border-radius:8px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font-size:12px;resize:none;outline:none;"></textarea>' +
          attBadge +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
            '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
              '<label style="padding:5px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#C5A869;font:700 10.5px system-ui,sans-serif;cursor:pointer;">+ Arquivo<input id="azMuralAttachFileInp" type="file" accept=".json,.azmap,.kml,.kmz" hidden></label>' +
              '<button type="button" id="azMuralAttachGpsBtn" style="padding:5px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#C5A869;font:700 10.5px system-ui,sans-serif;cursor:pointer;">+ Ponto atual</button>' +
            '</div>' +
            '<button type="button" id="azMuralPublishBtn" style="padding:6px 12px;border-radius:6px;border:0;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;">Publicar</button>' +
          '</div>' +
          '<div id="azMuralStatusMsg" style="font-size:10.5px;min-height:0;"></div>' +
        '</div>' +

        '<!-- Drawer recolhido: Fonte do Feed -->' +
        (_sourceDrawerOpen ? (
          '<div style="background:#141416;border:1px solid rgba(197,168,105,0.45);border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:6px;">' +
            '<div style="font:800 10.5px system-ui,sans-serif;color:#C5A869;">Fonte do Feed (Privada)</div>' +
            '<input id="azMuralCfgUrl" type="url" value="' + escapeHtml(_cfg.endpointUrl) + '" placeholder="URL privada do feed" style="padding:6px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font-size:11px;">' +
            '<input id="azMuralCfgToken" type="password" value="' + escapeHtml(_cfg.authToken) + '" placeholder="Token / Header" style="padding:6px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font-size:11px;">' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              '<button type="button" id="azMuralSyncPrivBtn" style="padding:5px 10px;border-radius:6px;border:0;background:#C5A869;color:#0D0D0D;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Sincronizar</button>' +
              '<label style="padding:5px 10px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#C5A869;font:700 10.5px system-ui,sans-serif;cursor:pointer;">Importar feed<input id="azMuralImportFeedInp" type="file" accept=".json,.azpost,.azmap" hidden></label>' +
            '</div>' +
          '</div>'
        ) : '') +

        '<!-- Filtros compactos -->' +
        '<div style="display:flex;align-items:center;gap:5px;overflow-x:auto;padding-bottom:2px;">' +
          '<button type="button" data-mscope="all" style="' + pillCss(_filters.scope === 'all') + '">RMBH</button>' +
          '<button type="button" data-mscope="bpm" style="' + pillCss(_filters.scope === 'bpm') + '">Meu BPM</button>' +
          '<button type="button" data-mscope="cia" style="' + pillCss(_filters.scope === 'cia') + '">Minha Cia</button>' +
          catPillsHtml +
          '<button type="button" id="azMuralSearchToggleBtn" style="' + pillCss(_searchOpen || Boolean(_filters.query)) + '">Buscar</button>' +
        '</div>' +

        (_searchOpen || _filters.query ? (
          '<input id="azMuralSearchInp" type="search" value="' + escapeHtml(_filters.query) + '" placeholder="Filtrar por título, unidade ou texto..." style="width:100%;box-sizing:border-box;padding:6px 9px;border-radius:8px;border:1px solid #262629;background:#141416;color:#F5F5F5;font-size:11.5px;">'
        ) : '') +

        '<div id="azMuralFeedList" style="display:flex;flex-direction:column;gap:8px;">' + cardsHtml + '</div>' +
      '</div>';

    var srcBtn = document.getElementById('azMuralSourceToggleBtn');
    if (srcBtn) srcBtn.addEventListener('click', function () { _sourceDrawerOpen = !_sourceDrawerOpen; renderMural(); });

    var clearAtt = document.getElementById('azMuralClearAttBtn');
    if (clearAtt) clearAtt.addEventListener('click', function () { _pendingAttachment = null; renderMural(); });

    var attFile = document.getElementById('azMuralAttachFileInp');
    if (attFile) {
      attFile.addEventListener('change', async function () {
        if (!attFile.files || !attFile.files[0] || !global.AzMapPacks) return;
        try {
          var f = attFile.files[0];
          var lower = String(f.name || '').toLowerCase();
          var pack = null;
          if (lower.endsWith('.kmz')) {
            pack = await global.AzMapPacks.importSingleFile(f);
          } else {
            pack = global.AzMapPacks.parsePackFromText(await f.text(), f.name);
          }
          _pendingAttachment = { kind: 'pack', pack: pack };
          renderMural();
        } catch (err) {
          setMuralStatus(err && err.message ? err.message : 'Arquivo inválido.', true);
        }
        attFile.value = '';
      });
    }

    var attGps = document.getElementById('azMuralAttachGpsBtn');
    if (attGps) {
      attGps.addEventListener('click', function () {
        var m = global.azGeoMap || global.AzGeoMap;
        var lat = null, lng = null;
        if (m && typeof m.getCenter === 'function') {
          var c = m.getCenter();
          if (c && isFinite(c.lat) && isFinite(c.lng)) { lat = c.lat; lng = c.lng; }
        }
        if (lat == null && Number.isFinite(Number(global.azimuteLastGeoLat)) && Number.isFinite(Number(global.azimuteLastGeoLon))) {
          lat = Number(global.azimuteLastGeoLat);
          lng = Number(global.azimuteLastGeoLon);
        }
        if (lat == null) {
          setMuralStatus('Sem coordenada GPS/mapa disponível no momento.', true);
          return;
        }
        _pendingAttachment = { kind: 'point', lat: lat, lng: lng, label: 'Ponto no mapa' };
        renderMural();
      });
    }

    var pubBtn = document.getElementById('azMuralPublishBtn');
    if (pubBtn) {
      pubBtn.addEventListener('click', function () {
        var noteInp = document.getElementById('azMuralQuickNoteInp');
        publishQuickPost(noteInp ? noteInp.value : '', '', '');
      });
    }

    var syncBtn = document.getElementById('azMuralSyncPrivBtn');
    if (syncBtn) {
      syncBtn.addEventListener('click', async function () {
        var urlInp = document.getElementById('azMuralCfgUrl');
        var tokInp = document.getElementById('azMuralCfgToken');
        _cfg.endpointUrl = sanitizeText(urlInp ? urlInp.value : '', 300);
        _cfg.authToken = sanitizeText(tokInp ? tokInp.value : '', 200);
        await saveCfg();
        await syncFromPrivateAdapter();
      });
    }

    var impFeed = document.getElementById('azMuralImportFeedInp');
    if (impFeed) {
      impFeed.addEventListener('change', async function () {
        if (!impFeed.files || !impFeed.files[0]) return;
        try { await importLocalFeedFile(impFeed.files[0]); }
        catch (err) { setMuralStatus(err && err.message ? err.message : 'Erro ao importar.', true); }
        impFeed.value = '';
      });
    }

    root.querySelectorAll('[data-mscope]').forEach(function (b) {
      b.addEventListener('click', function () { _filters.scope = b.getAttribute('data-mscope') || 'all'; renderMural(); });
    });
    root.querySelectorAll('[data-mcat]').forEach(function (b) {
      b.addEventListener('click', function () { _filters.category = b.getAttribute('data-mcat') || ''; renderMural(); });
    });
    var sToggle = document.getElementById('azMuralSearchToggleBtn');
    if (sToggle) sToggle.addEventListener('click', function () { _searchOpen = !_searchOpen; renderMural(); });
    var sInp = document.getElementById('azMuralSearchInp');
    if (sInp) sInp.addEventListener('input', function () { _filters.query = sInp.value; renderMural(); });

    root.querySelectorAll('article[data-post-id]').forEach(function (card) {
      var pid = card.getAttribute('data-post-id');
      var post = _posts.find(function (p) { return p.postId === pid; });
      if (!post) return;

      var mapBtn = card.querySelector('[data-mact="map"]');
      if (mapBtn) mapBtn.addEventListener('click', function () { focusPostOnMap(post); });

      var instBtn = card.querySelector('[data-mact="install"]');
      if (instBtn && post.pack) {
        instBtn.addEventListener('click', async function () {
          if (global.AzMapPacks && typeof global.AzMapPacks.incorporatePack === 'function') {
            await global.AzMapPacks.incorporatePack(post.pack);
            renderMural();
          }
        });
      }

      var chatBtn = card.querySelector('[data-mact="chat"]');
      if (chatBtn) chatBtn.addEventListener('click', function () { sharePostToChat(post); });

      var thBtn = card.querySelector('[data-mact="thread"]');
      if (thBtn) thBtn.addEventListener('click', function () { _expandedThreads[pid] = !_expandedThreads[pid]; renderMural(); });

      var sendBtn = card.querySelector('[data-mact="send-comment"]');
      if (sendBtn) {
        sendBtn.addEventListener('click', function () {
          var inp = card.querySelector('[data-mfield="comment"]');
          addCommentToPost(pid, inp ? inp.value : '');
        });
      }
    });
  }

  async function init() {
    await loadPersisted();
    await refreshSignatures();
    global.addEventListener('az:packs_updated', function () {
      if (_hostEl) renderMural();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.AzMapMural = {
    init: init,
    renderInto: renderInto,
    renderMural: renderMural,
    publishQuickPost: publishQuickPost,
    syncFromPrivateAdapter: syncFromPrivateAdapter,
    importLocalFeedFile: importLocalFeedFile,
    focusPostOnMap: focusPostOnMap,
    generatePreviewSvg: generatePreviewSvg,
    listPosts: function () { return _posts.slice(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
