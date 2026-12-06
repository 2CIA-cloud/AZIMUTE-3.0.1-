/* AZIMUTE — js/core/storage-state.js (Persistencia local, estado global, SW/FOUC e bridge modular) */

window.AzCore = window.AzCore || {};

window.AzGeo = window.AzGeo || {};

window.AzTac = window.AzTac || {};

      (function () {
        try {
          if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
            try { window.screen.orientation.unlock(); } catch (_) {}
          }
          window.addEventListener("load", function () {
            try {
              if (window.screen && window.screen.orientation && typeof window.screen.orientation.unlock === "function") {
                window.screen.orientation.unlock();
              }
            } catch (_) {}
          });
          var mLink = document.getElementById("azimuteManifestLink");
          if (mLink && location.protocol.indexOf("http") === 0 && typeof Blob !== "undefined" && URL && URL.createObjectURL) {
            fetch("./manifest.webmanifest", { cache: "no-store" }).then(function (r) {
              return r.ok ? r.json() : null;
            }).then(function (m) {
              if (!m || typeof m !== "object") return;
              m.orientation = "any";
              if (m.start_url) { try { m.start_url = new URL(m.start_url, location.href).href; } catch (_) {} }
              if (m.scope) { try { m.scope = new URL(m.scope, location.href).href; } catch (_) {} }
              if (Array.isArray(m.icons)) {
                m.icons = m.icons.map(function (ic) {
                  var copy = Object.assign({}, ic);
                  try { if (copy.src) copy.src = new URL(copy.src, location.href).href; } catch (_) {}
                  return copy;
                });
              }
              var prevHref = mLink.getAttribute("href");
              if (prevHref && prevHref.indexOf("blob:") === 0) {
                try { URL.revokeObjectURL(prevHref); } catch (_) {}
              }
              var blob = new Blob([JSON.stringify(m)], { type: "application/manifest+json" });
              var nextBlobUrl = URL.createObjectURL(blob);
              mLink.setAttribute("href", nextBlobUrl);
              window.addEventListener("pagehide", function () {
                try { URL.revokeObjectURL(nextBlobUrl); } catch (_) {}
              }, { once: true });
            }).catch(function () {});
          }
        } catch (_) {}
      })();

        (function () {
            var root = document.documentElement;
            try {
                var rawUi = localStorage.getItem('azimute_ui_settings_v3');
                var parsedUi = rawUi ? JSON.parse(rawUi) : null;
                var cProf = parsedUi && (parsedUi.contrastProfile === 'pure_black' || parsedUi.contrastProfile === 'tactical_gray')
                    ? parsedUi.contrastProfile
                    : 'pure_black';
                root.setAttribute('data-az-contrast', cProf);
            } catch (_) {
                root.setAttribute('data-az-contrast', 'pure_black');
            }
            root.classList.add('az-fouc-pending');
            var revealed = false;
            window.__azimuteRevealUI = function () {
                if (revealed) return;
                revealed = true;
                root.classList.remove('az-fouc-pending');
                root.classList.add('az-fouc-ready');
            };
            setTimeout(window.__azimuteRevealUI, 1200);
        })();

        window.azimuteTailwindConfig = {
            theme: {
                extend: {
                    colors: {
                        pmmg: {
                            black: '#0D0D0D',
                            dark: '#161616',
                            card: '#161616',
                            cardHover: '#1f1e1b',
                            border: '#2e2b24',
                            khaki: '#C5A869',
                            khakiHover: '#d4bc84',
                            khakiDark: '#8B7E52',
                            khakiLight: '#f4efe0',
                            khakiBadge: '#26231c',
                            gold: '#C5A869',
                            red: '#dc2626'
                        }
                    },
                    fontFamily: {
                        sans: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
                        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
                        military: ['JetBrains Mono', 'ui-monospace', 'monospace']
                    }
                }
            }
        }

        window.toggleAzimutePasswordEye = function() {
            const pEl = document.getElementById('loginPass');
            const eyeOpen = document.getElementById('svgEyeOpen');
            const eyeClosed = document.getElementById('svgEyeClosed');
            if (!pEl) return;
            if (pEl.type === 'password') {
                pEl.type = 'text';
                if (eyeOpen) eyeOpen.classList.add('hidden');
                if (eyeClosed) eyeClosed.classList.remove('hidden');
            } else {
                pEl.type = 'password';
                if (eyeOpen) eyeOpen.classList.remove('hidden');
                if (eyeClosed) eyeClosed.classList.add('hidden');
            }
        };

        /**
         * Perfis de Vertical / Namespace Multi-Tenant do AZIMUTE.
         * Em campo todos os modulos (Mapa, Unidades, APH M.A.R.C.H., NEXO offline e Drones)
         * ficam sempre ativos no ambiente unificado sem barreira de login na entrada.
         * O perfil apenas parametriza o prefixo de sala MQTT/P2P e metadados de subtitulo:
         * - nomad  : prefixo `azimute/nomad` (orientacao geral, expedicao offline e rotas)
         * - patrol : prefixo `azimute/v3`    (patrulhamento tatico, QTH e rede operacional)
         * - aph    : prefixo `azimute/aph`   (atendimento pre-hospitalar M.A.R.C.H. / RCP / rotas hospitalares)
         * - rpas   : prefixo `azimute/rpas`  (operacao aerea RPAS/drones, FOV e telemetria)
         */
        window.AZIMUTE_TENANT_PROFILES = (window.AzContracts && window.AzContracts.TENANT_PROFILES) || {
            nomad: { id: 'nomad', label: 'Nômade / Expedição', topicPrefix: 'azimute/nomad', appSubtitle: 'ORIENTAÇÃO, ROTAS & APH OFFLINE' },
            patrol: { id: 'patrol', label: 'Segurança / Patrulha', topicPrefix: 'azimute/v3', appSubtitle: 'PATRULHA TÁTICA & QTH OFFLINE' },
            aph: { id: 'aph', label: 'APH / Resgate', topicPrefix: 'azimute/aph', appSubtitle: 'PROTOCOLO APH, RCP & HOSPITAIS' },
            rpas: { id: 'rpas', label: 'UAS / Drones RPAS', topicPrefix: 'azimute/rpas', appSubtitle: 'MISSAO AEREA, FOV & PILOT 2' }
        };

        window.azGetTenantProfile = function() {
            try {
                const rawId = String(localStorage.getItem('azimute_tenant_profile') || 'nomad').trim().toLowerCase();
                return window.AZIMUTE_TENANT_PROFILES[rawId] || window.AZIMUTE_TENANT_PROFILES.nomad;
            } catch (e) {
                return window.AZIMUTE_TENANT_PROFILES.nomad;
            }
        };

        window.azSetTenantProfile = function(profileId) {
            const cleanId = String(profileId || 'nomad').trim().toLowerCase();
            const profile = window.AZIMUTE_TENANT_PROFILES[cleanId] || window.AZIMUTE_TENANT_PROFILES.nomad;
            try {
                localStorage.setItem('azimute_tenant_profile', profile.id);
                const selLogin = document.getElementById('loginVerticalSelect');
                if (selLogin) selLogin.value = profile.id;
                const selAj = document.getElementById('azTenantProfileSelect');
                if (selAj) selAj.value = profile.id;
            } catch (e) {}
            return profile;
        };

        function unlockAzimuteSessionModal(modal, errDiv, toastMsg) {
            if (errDiv) errDiv.classList.add('hidden');
            if (modal) {
                modal.classList.remove('flex');
                modal.classList.add('hidden');
                modal.style.setProperty('display', 'none', 'important');
            }
            if (toastMsg && typeof showToast === 'function') showToast(toastMsg);
        }

        // Entrada direta unificada sem selecao inicial de perfil nem PIN local
        window.handleAzimuteLogin = function(modeArg) {
            const prof = window.azSetTenantProfile(modeArg === 'nomad_guest' ? 'nomad' : (modeArg || window.azGetTenantProfile().id || 'nomad'));
            try {
                localStorage.removeItem('azimute_saved_pass');
                sessionStorage.setItem('azimute_session_auth', 'authenticated');
                localStorage.setItem('azimute_auth', 'authenticated');
                localStorage.setItem('azimute_remember', 'true');
                document.cookie = "azimute_auth=authenticated; max-age=31536000; path=/; SameSite=Lax";
            } catch (e) {}
            unlockAzimuteSessionModal(document.getElementById('azimuteLoginModal'), document.getElementById('loginErrorMsg'), '');
            return prof;
        };

        (function initDirectUnifiedEntry() {
            try {
                localStorage.removeItem('azimute_saved_pass');
                sessionStorage.setItem('azimute_session_auth', 'authenticated');
                localStorage.setItem('azimute_auth', 'authenticated');
                localStorage.setItem('azimute_remember', 'true');
                const savedVertical = localStorage.getItem('azimute_tenant_profile') || 'nomad';
                window.azSetTenantProfile(savedVertical);
                const modal = document.getElementById('azimuteLoginModal');
                if (modal) {
                    modal.classList.remove('flex');
                    modal.classList.add('hidden');
                    modal.style.setProperty('display', 'none', 'important');
                }
            } catch (e) {}
        })();

        function saveLastValidQthToCache(qthObj) {
            try {
                localStorage.setItem('azimute_last_valid_qth', JSON.stringify(qthObj));
            } catch (e) {}
        }

        function loadLastValidQthFromCache() {
            try {
                const raw = localStorage.getItem('azimute_last_valid_qth');
                if (!raw) return null;
                const saved = JSON.parse(raw);
                if (saved && saved.street) {
                    const streetFormatted = (window.AzContracts && typeof window.AzContracts.formatStreetWithNumber === 'function')
                        ? window.AzContracts.formatStreetWithNumber(saved.street, saved.number || '', saved.corner || '', { allowSn: Boolean(saved.baseVerifiedNoNumber) })
                        : String(saved.street || '').trim();
                    azimuteLastStreet = streetFormatted;
                    azimuteLastGeoLat = saved.lat || -19.9162;
                    azimuteLastGeoLon = saved.lon || -44.0809;

                    const stEl = document.getElementById('hudCurrentStreet');
                    const subEl = document.getElementById('hudCurrentSuburb');
                    const tsEl = document.getElementById('hudLastSavedTimestamp');
                    const coordsEl = document.getElementById('detailExactCoords');
                    const mapsBtn = document.getElementById('btnOpenCurrentInMaps');

                    const cleanCachedSuburb = (saved.cepVerified === true)
                        ? (saved.suburb || '')
                        : String(saved.suburb || '').replace(/\s*•\s*CEP:.*$/i, '');
                    const cachedParts = String(cleanCachedSuburb || '').split('•').map(p => p.trim()).filter(Boolean);
                    azimuteCurrentSuburb = saved.suburbRaw || (cachedParts[0] || '');
                    azimuteCurrentCity = saved.cityRaw || (cachedParts[1] && !/^CEP:/i.test(cachedParts[1]) ? cachedParts[1] : '');
                    if (stEl) stEl.textContent = streetFormatted;
                    if (subEl) subEl.textContent = cleanCachedSuburb;
                    const hQth = document.getElementById('homeQuickQth');
                    const hSub = document.getElementById('homeQuickSuburb');
                    const sbQth = document.getElementById('statusBarQth');
                    if (hQth) hQth.textContent = streetFormatted;
                    if (hSub) hSub.textContent = saved.suburb || '';
                    if (sbQth) sbQth.textContent = formatFullStatusBarQth(streetFormatted, cleanCachedSuburb || saved.suburb);
                    const gQth = document.getElementById('gridCenterQth');
                    const gSub = document.getElementById('gridCenterSuburb');
                    const gCoords = document.getElementById('gridCenterCoords');
                    const gMapBtn = document.getElementById('gridBtnExactMap');
                    if (gQth) gQth.textContent = streetFormatted;
                    if (gSub) gSub.textContent = saved.suburb || '';
                    if (gCoords && saved.lat && saved.lon) gCoords.textContent = saved.lat.toFixed(5) + ', ' + saved.lon.toFixed(5);
                    if (gMapBtn && saved.lat && saved.lon) gMapBtn.href = 'https://www.google.com/maps/search/?api=1&query=' + saved.lat + ',' + saved.lon;
                    if (tsEl && saved.timestamp) tsEl.textContent = 'Último QTH registrado: ' + saved.timestamp;
                    if (coordsEl && saved.lat && saved.lon) coordsEl.textContent = saved.lat.toFixed(6) + ', ' + saved.lon.toFixed(6);
                    if (mapsBtn && saved.lat && saved.lon) {
                        mapsBtn.href = 'https://www.google.com/maps/search/?api=1&query=' + saved.lat + ',' + saved.lon;
                    }
                    const cachedAlt = saved.alt || localStorage.getItem('azimute_last_altitude');
                    if (cachedAlt) {
                        const altEl = document.getElementById('detAltitude');
                        const altQuick = document.getElementById('hudAltitudeQuickBadge');
                        if (altEl) altEl.textContent = cachedAlt;
                        if (altQuick) altQuick.textContent = 'Altitude: ' + cachedAlt;
                    }
                    updateOfflineProximityData(azimuteLastGeoLat, azimuteLastGeoLon, saved.acc || 15);
                }
                return saved;
            } catch (e) {
                return null;
            }
        }

        // Hospitais de Referência para Trauma e Emergência Grave (HPM excluído por não ser referência de trauma grave)

        // Registra o Service Worker (Modo Avião e Atualização Automática)
        if ('serviceWorker'in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js').catch(() => {});
            });
        }

        // Persistência de armazenamento: evita que o Android limpe o cache de mapas automaticamente
        window.addEventListener('load', () => {
            try {
                if (navigator.storage && typeof navigator.storage.persist === 'function') {
                    navigator.storage.persisted().then(already => {
                        if (!already) return navigator.storage.persist();
                    }).catch(() => {});
                }
            } catch (e) {}
        });

        // Comunicação com o Service Worker: estatísticas e limpeza do cache de mapas
        function azSwRequest(msg) {
            return new Promise((resolve, reject) => {
                try {
                    const sw = navigator.serviceWorker && navigator.serviceWorker.controller;
                    if (!sw) { reject(new Error('sem-sw')); return; }
                    const ch = new MessageChannel();
                    const timer = setTimeout(() => reject(new Error('timeout')), 15000);
                    ch.port1.onmessage = (ev) => { clearTimeout(timer); resolve(ev.data); };
                    sw.postMessage(msg, [ch.port2]);
                } catch (e) { reject(e); }
            });
        }