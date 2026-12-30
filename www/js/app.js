/* AZIMUTE — js/app.js (Inicializacao, roteamento entre telas/abas, busca global, clima/CEP e ligacao leve entre modulos) */

        const AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS = [
            {
                id: 'joao23',
                nome: 'Hospital João XXIII',
                selo: 'REFERÊNCIA MÁXIMA • POLITRAUMA & EMERGÊNCIA GRAVE',
                endereco: 'Av. Prof. Alfredo Balena, 400 - Santa Efigênia, Belo Horizonte/MG (Lat: -19.9242, Lng: -43.9317)',
                telefone: '(31) 3239-9200',
                lat: -19.9242,
                lon: -43.9317,
                isMaxReference: true,
                routeUrl: 'https://www.google.com/maps/dir/?api=1&destination=-19.9242,-43.9317&travelmode=driving'
            },
            {
                id: 'hmc',
                nome: 'Hospital Municipal de Contagem (HMC)',
                selo: 'Referência 2ª RPM • Contagem',
                endereco: 'Av. Geraldo Rocha, 3220 - Chácaras Cotia, Contagem/MG',
                telefone: '(31) 3356-6000',
                lat: -19.9322,
                lon: -44.0758
            },
            {
                id: 'odilon',
                nome: 'Hospital Municipal Odilon Behrens',
                selo: 'Referência Urgência & Trauma • Noroeste / BH',
                endereco: 'Rua Formiga, 50 - São Cristóvão, Belo Horizonte/MG',
                telefone: '(31) 3277-6100',
                lat: -19.9048,
                lon: -43.9482
            },
            {
                id: 'risoleta',
                nome: 'Hospital Risoleta Tolentino Neves',
                selo: 'Referência Trauma • Eixo Norte / Venda Nova',
                endereco: 'Rua das Gabirobas, 1 - Vila Clóris, Belo Horizonte/MG',
                telefone: '(31) 3459-3200',
                lat: -19.8195,
                lon: -43.9535
            },
            {
                id: 'jk',
                nome: 'Hospital Júlia Kubitschek',
                selo: 'Referência Urgência • Barreiro / Ibirité',
                endereco: 'Av. Dr. Cristiano Rezende, 2745 - Milionários, Belo Horizonte/MG',
                telefone: '(31) 3389-7800',
                lat: -19.9897,
                lon: -44.0114
            },
            {
                id: 'betim',
                nome: 'Hospital Regional de Betim',
                selo: 'Referência Trauma • Betim (2ª RPM)',
                endereco: 'Av. Edméia Mattos Lazzarotti, 3800 - Jardim Brasília, Betim/MG',
                telefone: '(31) 3539-8100',
                lat: -19.9567,
                lon: -44.1925
            }
        ];

        const AZIMUTE_LAZY_VIEW_URLS = {
            estadios: './data/views/estadios-view.html',
            atalhos: './data/views/atalhos-view.html',
            regioes: './data/views/regioes-view.html',
            rpm1: './data/views/rpm1-view.html',
            rpm2: './data/views/rpm2-view.html',
            rpm3: './data/views/rpm3-view.html',
            especializadas: './data/views/especializadas-view.html',
            skeleton: './data/views/skeleton-view.html',
            '18bpm': './data/views/18bpm-view.html',
            '34bpm': './data/views/34bpm-view.html',
            '5bpm': './data/views/5bpm-view.html',
            '1bpm': './data/views/1bpm-view.html',
  '16bpm': './data/views/16bpm-view.html',
  '16bpm': './data/views/16bpm-view.html',
            '41bpm': './data/views/41bpm-view.html',
            '49bpm': './data/views/49bpm-view.html',
            configuracoes: './data/views/configuracoes-view.html'
        };
        const AZIMUTE_LAZY_FRAGMENT_URLS = {
            qcodeModal: './data/views/qcode-modal.html',
            pcSidebar: './data/views/pc-sidebar.html'
        };
        window._azLazyViewPromises = window._azLazyViewPromises || {};

        window.azInitLazyViewHooks = function(viewId, rootEl) {
            try {
                if (viewId === 'estadios') {
                    if (typeof window.azLoadDroneNotes === 'function') window.azLoadDroneNotes();
                    if (typeof backToEstadiosLobby === 'function') backToEstadiosLobby();
                } else if (viewId === 'regioes') {
                    if (typeof window.azimuteLoadViewModule === 'function') {
                        ['rpm1', 'rpm2', 'rpm3', 'especializadas', 'skeleton'].forEach(v => {
                            window.azimuteLoadViewModule(v).catch(() => {});
                        });
                    }
                } else if (['18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm'].includes(viewId)) {
                    const unitNum = viewId.replace('bpm', '');
                    if (document.getElementById(`notepad${unitNum}`) && typeof window.azLoadUnitNotepad === 'function') {
                        window.azLoadUnitNotepad(unitNum);
                    }
                    if (typeof window.switchBattalionTab === 'function') window.switchBattalionTab(unitNum, 'cias');
                    else if (unitNum === '34' && typeof switch34Tab === 'function') switch34Tab('cias');
                    else if (unitNum === '5' && typeof switch5Tab === 'function') switch5Tab('cias');
                    else if (unitNum === '18' && typeof switch18Tab === 'function') switch18Tab('cias');
                } else if (viewId === 'rpm1') {
                    if (typeof window.azSyncRpm1BattalionCards === 'function') window.azSyncRpm1BattalionCards();
                } else if (viewId === 'atalhos') {
                    try {
                        const savedManutUrl = localStorage.getItem('azimute_notebooklm_manutencao_url');
                        const btn = document.getElementById('btnOpenNotebookLmManutencao');
                        if (savedManutUrl && btn) btn.href = savedManutUrl;
                    } catch (_) {}
                    if (window.AzSafety) {
                        if (typeof window.AzSafety.bindUi === 'function') window.AzSafety.bindUi();
                        if (typeof window.AzSafety.syncStealthUiBadges === 'function') window.AzSafety.syncStealthUiBadges();
                    }
                    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') {
                        window.AzOperatorAccount.syncAccountUiAll();
                    }
                    if (window.AzAlvos && typeof window.AzAlvos.bindFuncoesQuickTargetBar === 'function') {
                        window.AzAlvos.bindFuncoesQuickTargetBar();
                    }
                } else if (viewId === 'saude') {
                    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') {
                        window.AzOperatorAccount.syncAccountUiAll();
                    }
                } else if (viewId === 'configuracoes') {
                    if (typeof window.closeAllAjustesSectionBoxes === 'function') window.closeAllAjustesSectionBoxes();
                    if (typeof window.syncAjustesInputsFromStorage === 'function') window.syncAjustesInputsFromStorage();
                    if (typeof window.renderFooterButtonsCustomizerList === 'function') window.renderFooterButtonsCustomizerList();
                    if (typeof renderQuickAccessCustomizerList === 'function') renderQuickAccessCustomizerList();
                if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
                    if (typeof window.renderHomeBlocksOrderCustomizerList === 'function') window.renderHomeBlocksOrderCustomizerList();
                    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.bindUi === 'function') window.AzVoiceTactical.bindUi();
                    if (window.AzNexoOrchestrator && typeof window.AzNexoOrchestrator.bindAiConfigUi === 'function') window.AzNexoOrchestrator.bindAiConfigUi();
                    if (window.AzShakeAction && typeof window.AzShakeAction.bindUi === 'function') window.AzShakeAction.bindUi();
                    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
                    if (window.AzSafety && typeof window.AzSafety.syncSafetyConfigInputs === 'function') window.AzSafety.syncSafetyConfigInputs();
                    if (window.AzPmtiles && typeof window.AzPmtiles.bindUi === 'function') window.AzPmtiles.bindUi();
                    if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                    if (typeof window.azRefreshMapCacheStats === 'function') window.azRefreshMapCacheStats();
                    if (typeof window.azRefreshDataCleanupStats === 'function') window.azRefreshDataCleanupStats();
                    if (window.AzAppUpdater && typeof window.AzAppUpdater.bindSettingsUi === 'function') window.AzAppUpdater.bindSettingsUi();
                    if (window.AzShortcutsSettings && typeof window.AzShortcutsSettings.render === 'function') window.AzShortcutsSettings.render();
                }
            } catch (_) {}
        };

        window.azimuteLoadViewModule = function(viewId) {
            if (viewId === 'saude' && typeof window.azimuteLoadAphModule === 'function') {
                return window.azimuteLoadAphModule();
            }
            const url = AZIMUTE_LAZY_VIEW_URLS[viewId];
            const sec = document.getElementById('view-' + viewId);
            if (!url || !sec || sec.getAttribute('data-lazy-view') !== '1') {
                return Promise.resolve(true);
            }
            if (window._azLazyViewPromises[viewId]) return window._azLazyViewPromises[viewId];
            window._azLazyViewPromises[viewId] = (async function() {
                try {
                    const res = await fetch(url);
                    if (!res.ok) throw new Error('Falha ao carregar tela ' + viewId + ' (' + res.status + ')');
                    sec.innerHTML = await res.text();
                    sec.setAttribute('data-lazy-view', 'loaded');
                    if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
                        try { lucide.createIcons({ root: sec }); } catch (_) { lucide.createIcons(); }
                    }
                    window.azInitLazyViewHooks(viewId, sec);
                    return true;
                } catch (err) {
                    delete window._azLazyViewPromises[viewId];
                    throw err;
                }
            })();
            return window._azLazyViewPromises[viewId];
        };

        window.azimuteLoadFragment = function(fragmentId) {
            const url = AZIMUTE_LAZY_FRAGMENT_URLS[fragmentId];
            const el = document.getElementById(fragmentId);
            if (!url || !el || el.getAttribute('data-lazy-view') !== '1') {
                return Promise.resolve(true);
            }
            const pKey = 'frag:' + fragmentId;
            if (window._azLazyViewPromises[pKey]) return window._azLazyViewPromises[pKey];
            window._azLazyViewPromises[pKey] = (async function() {
                try {
                    const res = await fetch(url);
                    if (!res.ok) throw new Error('Falha ao carregar fragmento ' + fragmentId);
                    el.innerHTML = await res.text();
                    el.setAttribute('data-lazy-view', 'loaded');
                    if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
                        try { lucide.createIcons({ root: el }); } catch (_) { lucide.createIcons(); }
                    }
                    return true;
                } catch (err) {
                    delete window._azLazyViewPromises[pKey];
                    throw err;
                }
            })();
            return window._azLazyViewPromises[pKey];
        };

        window.azimuteWarmSearchViews = function() {
            if (window._azSearchViewsWarmed) return Promise.resolve();
            window._azSearchViewsWarmed = true;
            return Promise.all(
                ['estadios', 'atalhos', 'regioes', 'rpm1', 'rpm2', 'especializadas', '18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm'].map(v =>
                    window.azimuteLoadViewModule(v).catch(() => {})
                )
            );
        };

        // APH Offline extraído para js/modules/aph/aph-offline.js + aph-view.html (carregado sob demanda)
        window.azimuteLoadAphModule = function() {
            if (window._azAphModPromise) return window._azAphModPromise;
            window._azAphModPromise = (async function() {
                try {
                    const sec = document.getElementById('view-saude');
                    if (sec && sec.getAttribute('data-lazy-aph') === '1' && !sec.querySelector('#offlineAphProtocolModal')) {
                        const res = await fetch('./js/modules/aph/aph-view.html', { cache: 'no-cache' });
                        if (!res.ok) throw new Error('Falha ao carregar modulo APH (' + res.status + ')');
                        sec.innerHTML = await res.text();
                        sec.setAttribute('data-lazy-aph', 'loaded');
                    }
                    if (!window.__azAphOfflineLoaded) {
                        await new Promise(function(resolve, reject) {
                            const s = document.createElement('script');
                            s.src = './js/modules/aph/aph-offline.js';
                            s.onload = resolve;
                            s.onerror = function() { reject(new Error('Falha ao carregar script APH')); };
                            document.body.appendChild(s);
                        });
                    }
                    if (typeof window.azRefreshSaudeHospitals === 'function') window.azRefreshSaudeHospitals();
                    if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') lucide.createIcons();
                } catch (err) {
                    if (!window.__azAphOfflineLoaded) window._azAphModPromise = null;
                    if (typeof showToast === 'function') showToast('Nao foi possivel carregar o modulo APH offline.');
                    throw err;
                }
            })();
            return window._azAphModPromise;
        };
        window.openOfflineAphProtocol = function(protocolKey) {
            return window.azimuteLoadAphModule().then(function() {
                if (window.__azAphOfflineLoaded && typeof window.openOfflineAphProtocol === 'function') {
                    return window.openOfflineAphProtocol(protocolKey);
                }
            });
        };
        window.closeOfflineAphProtocol = function() {
            const modal = document.getElementById('offlineAphProtocolModal');
            if (modal) modal.classList.add('hidden');
        };
        window.toggleRcpMetronome = function(type) {
            return window.azimuteLoadAphModule().then(function() {
                if (window.__azAphOfflineLoaded && typeof window.toggleRcpMetronome === 'function') {
                    return window.toggleRcpMetronome(type);
                }
            });
        };
        window.azOpenAphCamera = function() {
            if (typeof window.showView === 'function' && window.azimuteCurrentViewId !== 'saude') {
                window.window.__azOpenSaudeHospitalOnLoad = true;
                    showView('saude');
            }
            return window.azimuteLoadAphModule().then(function() {
                if (window.AzAphAssist && typeof window.AzAphAssist.openCamera === 'function') {
                    return window.AzAphAssist.openCamera();
                }
                return false;
            });
        };


        // ================= SEÇÃO "VIATURAS" NA ABA APOIO (APENAS ASSISTENTE NOTEBOOKLM DE MANUTENÇÃO) =================
        window.openViaturasManutencaoSubpage = async function() {
            if (typeof window.azimuteLoadViewModule === 'function') {
                await window.azimuteLoadViewModule('atalhos').catch(() => {});
            }
            const modal = document.getElementById('viaturasManutencaoSubpage');
            if (!modal) return;
            modal.classList.remove('hidden');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.closeViaturasManutencaoSubpage = function() {
            const modal = document.getElementById('viaturasManutencaoSubpage');
            if (modal) modal.classList.add('hidden');
        };

        window.toggleConfigNotebookLmManutencaoUrl = function() {
            const box = document.getElementById('notebookLmManutencaoUrlConfigBox');
            const inp = document.getElementById('inputNotebookLmManutencaoUrl');
            if (!box) return;
            box.classList.toggle('hidden');
            if (!box.classList.contains('hidden') && inp) {
                try {
                    inp.value = localStorage.getItem('azimute_notebooklm_manutencao_url') || 'https://notebooklm.google.com/';
                } catch (e) {}
            }
        };

        window.saveNotebookLmManutencaoUrl = function() {
            const inp = document.getElementById('inputNotebookLmManutencaoUrl');
            const btn = document.getElementById('btnOpenNotebookLmManutencao');
            const box = document.getElementById('notebookLmManutencaoUrlConfigBox');
            if (!inp || !btn) return;
            const url = (inp.value || '').trim() || 'https://notebooklm.google.com/';
            btn.href = url;
            try { localStorage.setItem('azimute_notebooklm_manutencao_url', url); } catch (e) {}
            if (box) box.classList.add('hidden');
            if (typeof showToast === 'function') showToast('Link do Assistente de Manutenção NotebookLM salvo!');
        };

        (function initChecklistAndViaturasStorage() {
            document.addEventListener('DOMContentLoaded', () => {
                // Restaura estado do Checklist Pré-Voo se salvo
                try {
                    const savedChk = localStorage.getItem('azimute_rpas_preflight_checklist');
                    if (savedChk) {
                        const parsed = JSON.parse(savedChk);
                        AZIMUTE_RPAS_CHECKLIST_IDS.forEach(id => {
                            const el = document.getElementById(id);
                            if (el && parsed[id]) el.checked = true;
                        });
                        window.updateRpasPreflightChecklist();
                    }
                } catch (e) {}

                // Restaura link do NotebookLM de Manutenção se salvo
                try {
                    const savedManutUrl = localStorage.getItem('azimute_notebooklm_manutencao_url');
                    if (savedManutUrl) {
                        const btn = document.getElementById('btnOpenNotebookLmManutencao');
                        if (btn) btn.href = savedManutUrl;
                    }
                } catch (e) {}
            });
        })();


        // ================= FERRAMENTAS E ENDEREÇOS PERSONALIZADOS DO CARD APOIO MAIS PRÓXIMO =================
        const AZIMUTE_SUPPORT_PREFS_KEY = 'azimute_nearest_support_prefs_v1';
        const AZIMUTE_SUPPORT_PLACES_KEY = 'azimute_nearest_support_custom_places_v1';

        function getNearestSupportPrefs() {
            const defaults = { showPolice: true, showHospital: true, showSaved: true, showFuel: true };
            try {
                const raw = localStorage.getItem(AZIMUTE_SUPPORT_PREFS_KEY);
                if (!raw) return defaults;
                const parsed = JSON.parse(raw);
                return {
                    showPolice: parsed.showPolice !== false,
                    showHospital: parsed.showHospital !== false,
                    showSaved: parsed.showSaved !== false,
                    showFuel: parsed.showFuel !== false
                };
            } catch (e) {
                return defaults;
            }
        }

        function azBindHomeProximityCardClicks() {
            const bindCard = (cardId, handler) => {
                const el = document.getElementById(cardId);
                if (!el || el.dataset.azCardBound === '1') return;
                el.dataset.azCardBound = '1';
                el.addEventListener('click', (ev) => {
                    if (ev && ev.target && ev.target.closest && ev.target.closest('.az-route-btn, a, button')) return;
                    handler();
                });
            };
            bindCard('homeSupportPoliceCard', () => {
                const name = (document.getElementById('homeClosestPoliceName')?.textContent || '').trim();
                const addr = (document.getElementById('homeClosestPoliceAddr')?.textContent || '').trim();
                const bpmMatch = name.match(/(\d+)[º°]?\s*BPM/i);
                const targetUnit = bpmMatch ? (bpmMatch[1] + 'º BPM') : name;
                if (targetUnit && typeof window.openBattalionPlaceholder === 'function') {
                    window.openBattalionPlaceholder(targetUnit, 'RMBH', addr);
                } else if (typeof showView === 'function') {
                    showView('regioes');
                }
            });
            bindCard('homeSupportHospitalCard', () => {
                const hName = (document.getElementById('homeClosestHospitalCardName')?.textContent || '').trim();
                window.__azOpenSaudeHospitalOnLoad = true;
                window.__azTargetHospitalName = hName;
                if (typeof showView === 'function') {
                    showView('saude');
                    setTimeout(() => {
                        if (typeof window.toggleSaudeHospitalNetworkListBox === 'function') window.toggleSaudeHospitalNetworkListBox(true);
                    }, 120);
                }
            });
            bindCard('homeSupportPrimeFuelCard', () => {
                if (typeof window.openPrimePostosDirectory === 'function') {
                    window.openPrimePostosDirectory();
                    return;
                }
                const unitText = (document.getElementById('homeBpmDisplay')?.textContent || '').trim();
                const bpmMatch = unitText.match(/\d+º\s*BPM/i);
                if (bpmMatch && typeof window.openBattalionPlaceholder === 'function') {
                    window.openBattalionPlaceholder(bpmMatch[0], 'RMBH', '', 'apoio');
                } else if (typeof showView === 'function') {
                    showView('regioes');
                }
            });
            bindCard('homeSupportFuelCard', () => {
                const name = (document.getElementById('homeClosestFuelName')?.textContent || '').trim();
                const addr = (document.getElementById('homeClosestFuelAddr')?.textContent || '').trim();
                const bpmMatch = name.match(/(\d+)[º°]?\s*BPM/i) || (document.getElementById('homeBpmDisplay')?.textContent || '').match(/(\d+)[º°]?\s*BPM/i);
                if (bpmMatch && typeof window.openBattalionPlaceholder === 'function') {
                    window.openBattalionPlaceholder(bpmMatch[1] + 'º BPM', 'RMBH', addr, 'apoio');
                } else if (typeof showView === 'function') {
                    showView('regioes');
                }
            });
        }

        function applyNearestSupportPrefsToDom() {
            azBindHomeProximityCardClicks();
            const prefs = getNearestSupportPrefs();
            const cPol = document.getElementById('chkSupportShowPolice');
            const cHosp = document.getElementById('chkSupportShowHospital');
            const cSaved = document.getElementById('chkSupportShowSaved');
            const cFuel = document.getElementById('chkSupportShowFuel');
            if (cPol) cPol.checked = prefs.showPolice;
            if (cHosp) cHosp.checked = prefs.showHospital;
            if (cSaved) cSaved.checked = prefs.showSaved;
            if (cFuel) cFuel.checked = prefs.showFuel;

            const cardPol = document.getElementById('homeSupportPoliceCard');
            const cardHosp = document.getElementById('homeSupportHospitalCard');
            const cardFuel = document.getElementById('homeSupportFuelCard');
            const boxSaved = document.getElementById('homeSupportCustomPlacesContainer');

            if (cardPol) cardPol.classList.toggle('hidden', !prefs.showPolice);
            if (cardHosp) cardHosp.classList.toggle('hidden', !prefs.showHospital);
            if (cardFuel) cardFuel.classList.toggle('hidden', !prefs.showFuel);
            const cardPrimeFuel = document.getElementById('homeSupportPrimeFuelCard');
            if (cardPrimeFuel) cardPrimeFuel.classList.toggle('hidden', !prefs.showFuel);
            if (boxSaved) boxSaved.classList.toggle('hidden', !prefs.showSaved);
        }

        function saveNearestSupportPrefs() {
            const cPol = document.getElementById('chkSupportShowPolice');
            const cHosp = document.getElementById('chkSupportShowHospital');
            const cSaved = document.getElementById('chkSupportShowSaved');
            const cFuel = document.getElementById('chkSupportShowFuel');
            const prefs = {
                showPolice: cPol ? cPol.checked : true,
                showHospital: cHosp ? cHosp.checked : true,
                showSaved: cSaved ? cSaved.checked : true,
                showFuel: cFuel ? cFuel.checked : true
            };
            try {
                localStorage.setItem(AZIMUTE_SUPPORT_PREFS_KEY, JSON.stringify(prefs));
            } catch (e) {}
            applyNearestSupportPrefsToDom();
        }

        function toggleHomeNearestSupportTools(forceState) {
            const panel = document.getElementById('homeNearestSupportToolsPanel');
            if (!panel) return;
            const willOpen = typeof forceState === 'boolean' ? forceState : panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !willOpen);
            if (willOpen) {
                applyNearestSupportPrefsToDom();
                renderCustomSupportSavedManagerList();
                if (typeof renderRastreamentoCategoriesManagerList === 'function') {
                    renderRastreamentoCategoriesManagerList();
                }
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function getSavedCustomSupportPlaces() {
            try {
                const raw = localStorage.getItem(AZIMUTE_SUPPORT_PLACES_KEY);
                const list = raw ? JSON.parse(raw) : [];
                return Array.isArray(list) ? list : [];
            } catch (e) {
                return [];
            }
        }

        function setSavedCustomSupportPlaces(list) {
            try {
                localStorage.setItem(AZIMUTE_SUPPORT_PLACES_KEY, JSON.stringify(list));
            } catch (e) {}
        }

        function fillCustomSupportPlaceWithCurrentGps() {
            const addrInput = document.getElementById('inputCustomSupportAddr');
            const nameInput = document.getElementById('inputCustomSupportName');
            let lat = azimuteLastGeoLat;
            let lon = azimuteLastGeoLon;
            if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) {
                try {
                    lat = parseFloat(localStorage.getItem('azimute_last_lat'));
                    lon = parseFloat(localStorage.getItem('azimute_last_lon'));
                } catch (e) {}
            }
            if (typeof lat === 'number' && typeof lon === 'number' && !isNaN(lat) && !isNaN(lon)) {
                if (addrInput) addrInput.value = lat.toFixed(6) + ', ' + lon.toFixed(6);
                if (nameInput && !nameInput.value.trim()) nameInput.focus();
                if (typeof showToast === 'function') showToast('Coordenada GPS atual preenchida!');
            } else {
                if (typeof showToast === 'function') showToast('Aguardando sinal GPS para capturar coordenada.');
            }
        }

        async function addCustomSupportPlace() {
            const nameEl = document.getElementById('inputCustomSupportName');
            const addrEl = document.getElementById('inputCustomSupportAddr');
            const btnEl = document.getElementById('btnAddCustomSupportPlace');
            const nome = (nameEl ? nameEl.value : '').trim();
            const rawAddr = (addrEl ? addrEl.value : '').trim();

            if (!nome || !rawAddr) {
                if (typeof showToast === 'function') showToast('Preencha o nome e o endereço/coordenada do local.');
                return;
            }

            if (btnEl) btnEl.disabled = true;

            let lat = null;
            let lon = null;
            let resolvedAddr = rawAddr;

            // 1. Verifica se o militar digitou "Lat, Lon" diretamente
            const coordMatch = rawAddr.match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
            if (coordMatch) {
                lat = parseFloat(coordMatch[1]);
                lon = parseFloat(coordMatch[2]);
                const qthCurr = document.getElementById('statusBarQth');
                if (qthCurr && qthCurr.textContent && qthCurr.textContent !== '--' && typeof azimuteLastGeoLat === 'number' && Math.abs(azimuteLastGeoLat - lat) < 0.0005) {
                    resolvedAddr = qthCurr.textContent.trim();
                } else {
                    resolvedAddr = 'Coord: ' + lat.toFixed(5) + ', ' + lon.toFixed(5);
                }
            } else if (navigator.onLine !== false) {
                // 2. Geocodifica o endereço digitado na RMBH / Minas Gerais via Nominatim
                try {
                    const q = encodeURIComponent(rawAddr + ', Minas Gerais, Brasil');
                    const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=' + q);
                    if (res.ok) {
                        const arr = await res.json();
                        if (Array.isArray(arr) && arr.length > 0) {
                            lat = parseFloat(arr[0].lat);
                            lon = parseFloat(arr[0].lon);
                        }
                    }
                } catch (e) {}
            }

            // 3. Fallback para GPS atual caso sem internet ou endereço genérico
            if (lat === null || lon === null || isNaN(lat) || isNaN(lon)) {
                if (typeof azimuteLastGeoLat === 'number' && typeof azimuteLastGeoLon === 'number') {
                    lat = azimuteLastGeoLat;
                    lon = azimuteLastGeoLon;
                } else {
                    try {
                        const cLat = parseFloat(localStorage.getItem('azimute_last_lat'));
                        const cLon = parseFloat(localStorage.getItem('azimute_last_lon'));
                        if (!isNaN(cLat) && !isNaN(cLon)) {
                            lat = cLat;
                            lon = cLon;
                        }
                    } catch (e) {}
                }
            }

            const list = getSavedCustomSupportPlaces();
            list.push({
                id: 'custom_sup_' + Date.now(),
                nome: nome,
                endereco: resolvedAddr,
                lat: lat,
                lon: lon
            });
            setSavedCustomSupportPlaces(list);

            if (nameEl) nameEl.value = '';
            if (addrEl) addrEl.value = '';
            if (btnEl) btnEl.disabled = false;

            renderCustomSupportSavedManagerList();
            renderHomeNearestSupportCustomPlaces(azimuteLastGeoLat, azimuteLastGeoLon);
            if (typeof showToast === 'function') showToast('Endereço "' + nome + '" salvo no Apoio Mais Próximo!');
        }

        function removeCustomSupportPlace(id) {
            const list = getSavedCustomSupportPlaces().filter(item => item.id !== id);
            setSavedCustomSupportPlaces(list);
            renderCustomSupportSavedManagerList();
            renderHomeNearestSupportCustomPlaces(azimuteLastGeoLat, azimuteLastGeoLon);
            if (typeof showToast === 'function') showToast('Endereço removido.');
        }

        function renderCustomSupportSavedManagerList() {
            const container = document.getElementById('customSupportSavedManagerList');
            if (!container) return;
            const list = getSavedCustomSupportPlaces();
            if (!list.length) {
                container.innerHTML = '<p class="text-[12px] text-gray-500 italic">Nenhum endereço personalizado salvo ainda.</p>';
                return;
            }
            container.innerHTML = list.map(item => `
                <div class="bg-pmmg-dark px-2.5 py-1.5 rounded-lg border border-pmmg-border flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0 flex-1">
                        <strong class="text-pmmg-khaki font-bold block truncate">${escapeHtmlSafe(item.nome)}</strong>
                        <span class="text-[12px] text-gray-400 block truncate">${escapeHtmlSafe(item.endereco)}</span>
                    </div>
                    <button type="button" onclick="removeCustomSupportPlace('${item.id}')" class="p-1.5 rounded bg-pmmg-black hover:bg-red-950 text-gray-400 hover:text-red-400 border border-pmmg-border transition-colors cursor-pointer shrink-0" title="Excluir endereço salvo">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `).join('');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function escapeHtmlSafe(str) {
            return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
        }

        function renderHomeNearestSupportCustomPlaces(refLat, refLon) {
            const container = document.getElementById('homeSupportCustomPlacesContainer');
            if (!container) return;
            const list = getSavedCustomSupportPlaces();
            if (!list.length) {
                container.innerHTML = '';
                return;
            }

            let lat = typeof refLat === 'number' && !isNaN(refLat) ? refLat : null;
            let lon = typeof refLon === 'number' && !isNaN(refLon) ? refLon : null;
            if (lat === null || lon === null) {
                try {
                    const cLat = parseFloat(localStorage.getItem('azimute_last_lat'));
                    const cLon = parseFloat(localStorage.getItem('azimute_last_lon'));
                    if (!isNaN(cLat) && !isNaN(cLon)) {
                        lat = cLat;
                        lon = cLon;
                    }
                } catch (e) {}
            }

            container.innerHTML = list.map(item => {
                const hasCoords = typeof item.lat === 'number' && typeof item.lon === 'number' && !isNaN(item.lat) && !isNaN(item.lon);
                let distBadge = '-- km';
                if (hasCoords && lat !== null && lon !== null && typeof azimuteCalcDistKm === 'function' && typeof calcEstimatedDriveMinutes === 'function') {
                    const d = azimuteCalcDistKm(lat, lon, item.lat, item.lon);
                    const est = calcEstimatedDriveMinutes(d);
                    distBadge = '~' + est.roadKm + 'km • ~' + est.mins + 'min';
                }
                const routeHref = hasCoords
                    ? 'https://www.google.com/maps/dir/?api=1&destination=' + item.lat + ',' + item.lon + '&travelmode=driving'
                    : 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(item.endereco) + '&travelmode=driving';

                return `
                    <div class="bg-[#0D0D0D] p-2.5 rounded-xl border border-[#2E2B24] border-l-4 border-l-[#C5A869] flex items-center justify-between gap-2">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="text-[12px] font-bold uppercase text-[#C5A869]">Ponto Salvo</span>
                                <span class="text-[12px] font-mono font-extrabold bg-[#161616] text-[#C5A869] px-1.5 py-0.5 rounded border border-[#C5A869]/40 shrink-0">${distBadge}</span>
                            </div>
                            <strong class="text-xs sm:text-sm font-extrabold text-white block break-words leading-snug mt-0.5">${escapeHtmlSafe(item.nome)}</strong>
                            <span class="text-[12px] text-gray-400 block break-words leading-snug">${escapeHtmlSafe(item.endereco)}</span>
                        </div>
                        <a href="${routeHref}" target="_blank" rel="noopener noreferrer" class="min-h-[44px] min-w-[44px] px-3 py-2 bg-[#161616] hover:bg-pmmg-border text-[#C5A869] border border-[#C5A869] font-extrabold rounded-lg text-[12px] flex items-center justify-center gap-1 shrink-0 shadow transition-all active:scale-95" title="Traçar rota para ${escapeHtmlSafe(item.nome)}">
                            <i data-lucide="navigation" class="w-3.5 h-3.5"></i> <span>Rota</span>
                        </a>
                    </div>
                `;
            }).join('');

            if (typeof lucide !== 'undefined') lucide.createIcons();
        }


        // ================= FUNÇÃO "RASTREAMENTO" CONTÍNUO POR GPS (OVERPASS API / OSM) =================
        const AZIMUTE_RASTREAMENTO_STORAGE_KEY = 'azimute_gps_rastreamento_categories_v1';
        const AZIMUTE_RASTREAMENTO_CACHE_KEY = 'azimute_gps_rastreamento_cache_v1';

        let azimuteRastreamentoLastFetchLat = null;
        let azimuteRastreamentoLastFetchLon = null;
        let azimuteRastreamentoLastFetchTs = 0;
        let azimuteRastreamentoLastSignature = '';
        let azimuteRastreamentoInFlight = false;
        let azimuteRastreamentoResultsMap = {};

        try {
            const cachedRas = localStorage.getItem(AZIMUTE_RASTREAMENTO_CACHE_KEY);
            if (cachedRas) {
                const parsedCache = JSON.parse(cachedRas);
                if (parsedCache && typeof parsedCache === 'object') {
                    azimuteRastreamentoResultsMap = parsedCache;
                }
            }
        } catch (e) {}

        function getRastreamentoCategories() {
            try {
                const raw = localStorage.getItem(AZIMUTE_RASTREAMENTO_STORAGE_KEY);
                const list = raw ? JSON.parse(raw) : [];
                if (!Array.isArray(list)) return [];
                return list.map(item => ({
                    id: String(item.id || ('ras_' + Math.random().toString(36).slice(2, 9))),
                    term: String(item.term || '').trim(),
                    enabled: item.enabled !== false
                })).filter(item => item.term.length > 0);
            } catch (e) {
                return [];
            }
        }

        function setRastreamentoCategories(list) {
            try {
                localStorage.setItem(AZIMUTE_RASTREAMENTO_STORAGE_KEY, JSON.stringify(list));
            } catch (e) {}
        }

        function addRastreamentoCategory() {
            const inputEl = document.getElementById('inputRastreamentoCategoria');
            const term = (inputEl ? inputEl.value : '').trim();
            if (!term) {
                if (typeof showToast === 'function') showToast('Digite uma categoria de comércio ou serviço.');
                return;
            }
            const list = getRastreamentoCategories();
            const exists = list.some(x => x.term.toLowerCase() === term.toLowerCase());
            if (exists) {
                list.forEach(x => {
                    if (x.term.toLowerCase() === term.toLowerCase()) x.enabled = true;
                });
            } else {
                list.push({
                    id: 'ras_' + Date.now(),
                    term: term,
                    enabled: true
                });
            }
            setRastreamentoCategories(list);
            if (inputEl) inputEl.value = '';
            renderRastreamentoCategoriesManagerList();

            const coords = getCurrentRastreamentoCoords();
            renderHomeSupportRastreamentoCards(coords.lat, coords.lon);
            if (coords.lat !== null && coords.lon !== null) {
                updateAzimuteGpsRastreamento(coords.lat, coords.lon, true);
            }
            if (typeof showToast === 'function') showToast('Rastreamento ativado: "' + term + '"');
        }

        function toggleRastreamentoCategoryEnabled(id) {
            const list = getRastreamentoCategories();
            const target = list.find(x => x.id === id);
            if (!target) return;
            target.enabled = !target.enabled;
            setRastreamentoCategories(list);
            renderRastreamentoCategoriesManagerList();

            const coords = getCurrentRastreamentoCoords();
            renderHomeSupportRastreamentoCards(coords.lat, coords.lon);
            if (target.enabled && coords.lat !== null && coords.lon !== null) {
                updateAzimuteGpsRastreamento(coords.lat, coords.lon, true);
            }
        }

        function removeRastreamentoCategory(id) {
            const list = getRastreamentoCategories();
            const target = list.find(x => x.id === id);
            const updated = list.filter(x => x.id !== id);
            setRastreamentoCategories(updated);
            if (target) {
                delete azimuteRastreamentoResultsMap[target.term.toLowerCase()];
                try {
                    localStorage.setItem(AZIMUTE_RASTREAMENTO_CACHE_KEY, JSON.stringify(azimuteRastreamentoResultsMap));
                } catch (e) {}
            }
            renderRastreamentoCategoriesManagerList();
            const coords = getCurrentRastreamentoCoords();
            renderHomeSupportRastreamentoCards(coords.lat, coords.lon);
            if (typeof showToast === 'function') showToast('Categoria removida do rastreamento.');
        }

        function getCurrentRastreamentoCoords() {
            let lat = typeof azimuteLastGeoLat === 'number' && !isNaN(azimuteLastGeoLat) ? azimuteLastGeoLat : null;
            let lon = typeof azimuteLastGeoLon === 'number' && !isNaN(azimuteLastGeoLon) ? azimuteLastGeoLon : null;
            if (lat === null || lon === null) {
                try {
                    const cLat = parseFloat(localStorage.getItem('azimute_last_lat'));
                    const cLon = parseFloat(localStorage.getItem('azimute_last_lon'));
                    if (!isNaN(cLat) && !isNaN(cLon)) {
                        lat = cLat;
                        lon = cLon;
                    }
                } catch (e) {}
            }
            return { lat, lon };
        }

        function renderRastreamentoCategoriesManagerList() {
            const listEl = document.getElementById('rastreamentoCategoriesManagerList');
            const badgeEl = document.getElementById('rastreamentoActiveCountBadge');
            const list = getRastreamentoCategories();
            const activeCount = list.filter(x => x.enabled).length;

            if (badgeEl) {
                badgeEl.textContent = activeCount + (activeCount === 1 ? ' ativo' : ' ativos');
            }
            if (!listEl) return;

            if (!list.length) {
                listEl.innerHTML = '<p class="text-[12px] text-gray-500 italic">Nenhuma categoria cadastrada no rastreamento.</p>';
                return;
            }

            listEl.innerHTML = list.map(item => `
                <div class="bg-[#161616] px-2.5 py-2 rounded-lg border ${item.enabled ? 'border-[#C5A869]/60' : 'border-pmmg-border opacity-70'} flex items-center justify-between gap-2 text-xs min-w-0">
                    <label class="flex items-center gap-2 cursor-pointer select-none min-w-0 flex-1">
                        <input type="checkbox" ${item.enabled ? 'checked' : ''} onchange="toggleRastreamentoCategoryEnabled('${item.id}')" class="w-3.5 h-3.5 accent-[#C5A869] cursor-pointer shrink-0">
                        <span class="font-bold ${item.enabled ? 'text-white' : 'text-gray-400'} truncate">${escapeHtmlSafe(item.term)}</span>
                    </label>
                    <button type="button" onclick="removeRastreamentoCategory('${item.id}')" class="p-1.5 rounded bg-[#0D0D0D] hover:bg-red-950 text-gray-400 hover:text-red-400 border border-pmmg-border transition-colors cursor-pointer shrink-0" title="Excluir categoria">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            `).join('');

            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function buildOverpassTagClausesForTerm(rawTerm, radiusMeters, lat, lon) {
            const norm = rawTerm.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
            const around = `(around:${radiusMeters},${lat},${lon})`;
            const tagPairs = [];

            if (/farmac|drogari|remedio|medicament/.test(norm)) {
                tagPairs.push(['amenity', 'pharmacy'], ['shop', 'chemist']);
            } else if (/borrach|pneu/.test(norm)) {
                tagPairs.push(['shop', 'tyres'], ['craft', 'tyre_repair'], ['shop', 'car_repair']);
            } else if (/chaveir|chave/.test(norm)) {
                tagPairs.push(['craft', 'locksmith'], ['shop', 'locksmith']);
            } else if (/padari|panific|pao/.test(norm)) {
                tagPairs.push(['shop', 'bakery']);
            } else if (/supermercad|mercad|hipermercad|merceari/.test(norm)) {
                tagPairs.push(['shop', 'supermarket'], ['shop', 'convenience'], ['shop', 'grocery']);
            } else if (/oficin|mecanic|auto eletric|auto pecas|autopecas/.test(norm)) {
                tagPairs.push(['shop', 'car_repair'], ['shop', 'car_parts'], ['craft', 'car_repair']);
            } else if (/posto|combustiv|gasolin|etanol|diesel/.test(norm)) {
                tagPairs.push(['amenity', 'fuel']);
            } else if (/banco|caixa|agencia|loteric/.test(norm)) {
                tagPairs.push(['amenity', 'bank'], ['amenity', 'atm'], ['shop', 'lottery']);
            } else if (/hospital|upa|pronto socorro|clinica|medico|saude/.test(norm)) {
                tagPairs.push(['amenity', 'hospital'], ['amenity', 'clinic'], ['healthcare', 'hospital']);
            } else if (/dentist|odonto/.test(norm)) {
                tagPairs.push(['amenity', 'dentist']);
            } else if (/restaurant|almoco|jantar|comida/.test(norm)) {
                tagPairs.push(['amenity', 'restaurant']);
            } else if (/lanchonet|lanche|hamburg|pizz|fast food/.test(norm)) {
                tagPairs.push(['amenity', 'fast_food'], ['amenity', 'cafe']);
            } else if (/cafe|cafeteri/.test(norm)) {
                tagPairs.push(['amenity', 'cafe']);
            } else if (/hotel|pousad|hospedag/.test(norm)) {
                tagPairs.push(['tourism', 'hotel'], ['tourism', 'motel'], ['tourism', 'guest_house']);
            } else if (/pet|veterinar|racao/.test(norm)) {
                tagPairs.push(['shop', 'pet'], ['amenity', 'veterinary']);
            } else if (/ferrag|construc|material|eletric|hidraulic/.test(norm)) {
                tagPairs.push(['shop', 'hardware'], ['shop', 'doityourself']);
            } else if (/lavajato|lava jato|lava rapido|lavagem/.test(norm)) {
                tagPairs.push(['amenity', 'car_wash']);
            } else if (/estacionament|garagem/.test(norm)) {
                tagPairs.push(['amenity', 'parking']);
            } else if (/papelari|livrari|copia|xerox/.test(norm)) {
                tagPairs.push(['shop', 'stationery'], ['shop', 'books'], ['shop', 'copyshop']);
            } else if (/acoug|carne/.test(norm)) {
                tagPairs.push(['shop', 'butcher']);
            } else if (/hortifrut|sacolao|verdura|fruta/.test(norm)) {
                tagPairs.push(['shop', 'greengrocer']);
            } else if (/otic|oculos/.test(norm)) {
                tagPairs.push(['shop', 'optician']);
            } else if (/barbear|cabeleireir|salao/.test(norm)) {
                tagPairs.push(['shop', 'hairdresser']);
            } else if (/polici|delegaci|batalhao|cia pm/.test(norm)) {
                tagPairs.push(['amenity', 'police']);
            } else if (/bombeir/.test(norm)) {
                tagPairs.push(['amenity', 'fire_station']);
            }

            const safeRegex = rawTerm.replace(/[\^$.*+?()[\]{}|]/g, '\$&');
            const clauses = [];
            tagPairs.forEach(([k, v]) => {
                clauses.push(`nwr["${k}"="${v}"]${around};`);
            });
            clauses.push(`nwr["name"~"${safeRegex}",i]${around};`);
            return clauses.join('');
        }

        function formatOverpassElementAddress(tags) {
            if (!tags) return 'Proximidades da posição GPS';
            const street = tags['addr:street'] || tags['addr:place'] || '';
            const num = tags['addr:housenumber'] || '';
            const suburb = tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:district'] || '';
            const city = tags['addr:city'] || '';
            const parts = [];
            if (street) parts.push(num ? `${street}, ${num}` : street);
            if (suburb) parts.push(suburb);
            if (city && !suburb) parts.push(city);
            return parts.length ? parts.join(' - ') : 'Localizado via GPS / OpenStreetMap';
        }

        function formatRastreamentoDistanceLabel(distKm) {
            if (typeof distKm !== 'number' || isNaN(distKm)) return '--';
            if (distKm < 1.0) {
                const meters = Math.max(10, Math.round(distKm * 1000));
                return `${meters} m`;
            }
            return `${distKm.toFixed(1).replace('.', ',')} km`;
        }

        async function queryOverpassSingleCategory(term, lat, lon, radiusMeters) {
            const bodyClauses = buildOverpassTagClausesForTerm(term, radiusMeters, lat, lon);
            const ql = `[out:json][timeout:12];(${bodyClauses});out center 25;`;
            const endpoints = [
                'https://overpass-api.de/api/interpreter',
                'https://overpass.kumi.systems/api/interpreter'
            ];

            for (let i = 0; i < endpoints.length; i++) {
                try {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 11000);
                    const res = await fetch(endpoints[i], {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
                        body: 'data=' + encodeURIComponent(ql),
                        signal: controller.signal
                    });
                    clearTimeout(timer);
                    if (!res.ok) continue;
                    const data = await res.json();
                    const elements = Array.isArray(data && data.elements) ? data.elements : [];
                    if (!elements.length) return null;

                    let best = null;
                    let bestDist = Infinity;

                    elements.forEach(el => {
                        const elLat = typeof el.lat === 'number' ? el.lat : (el.center && typeof el.center.lat === 'number' ? el.center.lat : null);
                        const elLon = typeof el.lon === 'number' ? el.lon : (el.center && typeof el.center.lon === 'number' ? el.center.lon : null);
                        if (elLat === null || elLon === null) return;
                        const d = typeof azimuteCalcDistKm === 'function' ? azimuteCalcDistKm(lat, lon, elLat, elLon) : 0;
                        const tags = el.tags || {};
                        const hasName = Boolean(tags.name || tags.brand);
                        const scoreDist = hasName ? d : d + 0.15;
                        if (scoreDist < bestDist) {
                            bestDist = scoreDist;
                            best = {
                                name: tags.name || tags.brand || (term + ' (OSM)'),
                                address: formatOverpassElementAddress(tags),
                                lat: elLat,
                                lon: elLon,
                                distKm: d,
                                updatedAt: Date.now()
                            };
                        }
                    });
                    return best;
                } catch (e) {}
            }
            return null;
        }

        async function updateAzimuteGpsRastreamento(lat, lon, forceImmediate = false) {
            if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) return;

            const activeCategories = getRastreamentoCategories().filter(x => x.enabled);
            renderHomeSupportRastreamentoCards(lat, lon);

            if (!activeCategories.length) return;
            if (navigator.onLine === false) return;

            const signature = activeCategories.map(x => x.term.toLowerCase()).sort().join('|');
            const now = Date.now();
            let movedKm = Infinity;
            if (azimuteRastreamentoLastFetchLat !== null && azimuteRastreamentoLastFetchLon !== null && typeof azimuteCalcDistKm === 'function') {
                movedKm = azimuteCalcDistKm(azimuteRastreamentoLastFetchLat, azimuteRastreamentoLastFetchLon, lat, lon);
            }

            const needsFetch = forceImmediate
                || signature !== azimuteRastreamentoLastSignature
                || movedKm >= 0.12
                || (now - azimuteRastreamentoLastFetchTs) >= 25000;

            if (!needsFetch || azimuteRastreamentoInFlight) return;

            azimuteRastreamentoInFlight = true;
            azimuteRastreamentoLastFetchLat = lat;
            azimuteRastreamentoLastFetchLon = lon;
            azimuteRastreamentoLastFetchTs = now;
            azimuteRastreamentoLastSignature = signature;

            try {
                await Promise.all(activeCategories.map(async (cat) => {
                    const key = cat.term.toLowerCase();
                    let found = await queryOverpassSingleCategory(cat.term, lat, lon, 3500);
                    if (!found) {
                        found = await queryOverpassSingleCategory(cat.term, lat, lon, 9000);
                    }
                    if (found) {
                        azimuteRastreamentoResultsMap[key] = found;
                    } else if (!azimuteRastreamentoResultsMap[key]) {
                        azimuteRastreamentoResultsMap[key] = {
                            notFound: true,
                            updatedAt: Date.now()
                        };
                    }
                }));

                try {
                    localStorage.setItem(AZIMUTE_RASTREAMENTO_CACHE_KEY, JSON.stringify(azimuteRastreamentoResultsMap));
                } catch (e) {}
            } finally {
                azimuteRastreamentoInFlight = false;
                const latest = getCurrentRastreamentoCoords();
                renderHomeSupportRastreamentoCards(latest.lat !== null ? latest.lat : lat, latest.lon !== null ? latest.lon : lon);
            }
        }

        function toggleHomeQuickCommerceBar(forceOpen = null) {
            const bar = document.getElementById('homeQuickCommerceBar');
            if (!bar) return;
            const shouldOpen = forceOpen !== null ? forceOpen : bar.classList.contains('hidden');
            if (shouldOpen) {
                bar.classList.remove('hidden');
                const inp = document.getElementById('inputHomeQuickCommerce');
                if (inp) setTimeout(() => inp.focus(), 50);
            } else {
                bar.classList.add('hidden');
            }
        }

        function addHomeQuickCommerceCategory() {
            const inp = document.getElementById('inputHomeQuickCommerce');
            const term = (inp ? inp.value : '').trim();
            if (!term) {
                if (typeof showToast === 'function') showToast('Digite o nome do comércio ou serviço.');
                return;
            }
            const list = getRastreamentoCategories();
            const exists = list.some(x => x.term.toLowerCase() === term.toLowerCase());
            if (exists) {
                list.forEach(x => {
                    if (x.term.toLowerCase() === term.toLowerCase()) x.enabled = true;
                });
            } else {
                list.push({
                    id: 'ras_' + Date.now(),
                    term: term,
                    enabled: true
                });
            }
            setRastreamentoCategories(list);
            if (inp) inp.value = '';
            toggleHomeQuickCommerceBar(false);
            if (typeof renderRastreamentoCategoriesManagerList === 'function') renderRastreamentoCategoriesManagerList();

            const coords = getCurrentRastreamentoCoords();
            renderHomeSupportRastreamentoCards(coords.lat, coords.lon);
            if (coords.lat !== null && coords.lon !== null) {
                updateAzimuteGpsRastreamento(coords.lat, coords.lon, true);
            }
            if (typeof showToast === 'function') showToast('Comércio salvo: "' + term + '"');
        }

        function buildNativeGeoSearchUrl(term, refLat, refLon) {
            const cleanTerm = String(term || '').trim();
            const encodedTerm = encodeURIComponent(cleanTerm);
            const hasCoords = (typeof refLat === 'number' && typeof refLon === 'number' && !isNaN(refLat) && !isNaN(refLon));
            if (hasCoords) {
                const latStr = refLat.toFixed(6);
                const lonStr = refLon.toFixed(6);
                const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
                if (isMobile) {
                    return 'geo:0,0?q=' + encodedTerm + encodeURIComponent('@' + latStr + ',' + lonStr);
                }
                return 'https://www.google.com/maps/search/' + encodedTerm + '/@' + latStr + ',' + lonStr + ',15z';
            }
            return 'geo:0,0?q=' + encodedTerm;
        }

        function renderHomeSupportRastreamentoCards(refLat, refLon) {
            const container = document.getElementById('homeSupportRastreamentoContainer');
            if (!container) return;

            const activeCategories = getRastreamentoCategories().filter(x => x.enabled);
            if (!activeCategories.length) {
                container.innerHTML = '';
                return;
            }

            const coords = (typeof refLat === 'number' && typeof refLon === 'number' && !isNaN(refLat) && !isNaN(refLon))
                ? { lat: refLat, lon: refLon }
                : getCurrentRastreamentoCoords();

            container.innerHTML = activeCategories.map(cat => {
                const key = cat.term.toLowerCase();
                const hit = azimuteRastreamentoResultsMap[key];
                const geoHref = buildNativeGeoSearchUrl(cat.term, coords.lat, coords.lon);

                let subtitleHtml = '<span class="text-[12px] text-gray-400 block truncate">Busca direta por GPS atual</span>';
                let badgeHtml = '';
                if (hit && !hit.notFound && hit.name) {
                    let liveDistKm = hit.distKm;
                    if (coords.lat !== null && coords.lon !== null && typeof azimuteCalcDistKm === 'function') {
                        liveDistKm = azimuteCalcDistKm(coords.lat, coords.lon, hit.lat, hit.lon);
                    }
                    const distText = formatRastreamentoDistanceLabel(liveDistKm);
                    badgeHtml = `<span class="text-[12px] font-mono font-extrabold bg-pmmg-card text-pmmg-khaki px-1.5 py-0.5 rounded border border-pmmg-khaki/40 shrink-0">${escapeHtmlSafe(distText)}</span>`;
                    subtitleHtml = `<span class="text-[12px] text-gray-300 block truncate">${escapeHtmlSafe(hit.name)}</span>`;
                }

                return `
                    <div class="bg-pmmg-dark p-2.5 rounded-xl border border-pmmg-border border-l-4 border-l-[#C5A869] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="text-[12px] font-bold uppercase text-pmmg-khaki truncate">Comércio • ${escapeHtmlSafe(cat.term)}</span>
                                ${badgeHtml}
                            </div>
                            <strong class="text-xs sm:text-sm font-extrabold text-white block truncate mt-0.5">${escapeHtmlSafe(cat.term)}</strong>
                            ${subtitleHtml}
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <a href="${geoHref}" class="px-2.5 py-2 bg-[#161616] hover:bg-pmmg-cardHover text-pmmg-khaki border border-[#C5A869] font-extrabold rounded-lg text-[12px] uppercase flex items-center gap-1 shrink-0 shadow transition-all active:scale-95" title="Abrir ${escapeHtmlSafe(cat.term)} no Maps / Waze centrado no GPS atual">
                                <i data-lucide="search" class="w-3.5 h-3.5 text-pmmg-gold shrink-0"></i>
                                <span>Buscar Mais Próximo</span>
                            </a>
                            <button type="button" onclick="removeRastreamentoCategory('${cat.id}')" class="p-1.5 rounded-lg bg-[#161616] hover:bg-red-950 text-gray-400 hover:text-red-300 border border-pmmg-border cursor-pointer shrink-0" title="Remover comércio">
                                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        // Metrônomo RCP extraído para js/modules/aph/aph-offline.js

        // Calcula a lista ordenada de hospitais de referência e aplica a regra de prioridade máxima do Hospital João XXIII (margem de até 3 km)

        function decodeWmoWeather(code) {
            const map = {
                0: 'Céu Limpo ',
                1: 'Predom. Limpo ',
                2: 'Parc. Nublado ',
                3: 'Encoberto ',
                45: 'Neblina ',
                48: 'Nevoeiro ',
                51: 'Garoa Leve ',
                53: 'Garoa Moderada ',
                55: 'Garoa Densa ',
                61: 'Chuva Leve ',
                63: 'Chuva Moderada ',
                65: 'Chuva Forte ',
                80: 'Pancadas de Chuva ',
                81: 'Pancadas Fortes ',
                82: 'Tempestade ',
                95: 'Trovoadas ',
                96: 'Trovoadas c/ Granizo '
            };
            return map[code] || 'Instável ';
        }

        async function fetchRealtimeWeatherDetails(lat, lon) {
            const useLat = lat || azimuteLastGeoLat || -19.9162;
            const useLon = lon || azimuteLastGeoLon || -44.0809;
            try {
                const url = `https://api.open-meteo.com/v1/forecast?latitude=${useLat}&longitude=${useLon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&forecast_days=7&timezone=America%2FSao_Paulo`;
                const res = await fetch(url);
                const data = await res.json();
                if (data) {
                    if (typeof data.elevation === 'number') {
                        const elevStr = Math.round(data.elevation) + 'm';
                        const detAlt = document.getElementById('detAltitude');
                        if (detAlt) detAlt.textContent = elevStr;
                        const altQuick = document.getElementById('hudAltitudeQuickBadge');
                        if (altQuick) altQuick.textContent = 'Altitude: ' + elevStr;
                        try { localStorage.setItem('azimute_last_altitude', elevStr); } catch (e) {}
                    }
                    if (data.current) {
                        const tStr = data.current.temperature_2m + ' °C';
                        const hStr = data.current.relative_humidity_2m + ' %';
                        const wStr = data.current.wind_speed_10m + 'km/h';
                        const gStr = (data.current.wind_gusts_10m !== undefined && data.current.wind_gusts_10m !== null)
                            ? data.current.wind_gusts_10m + 'km/h'
                            : wStr;
                        const cStr = decodeWmoWeather(data.current.weather_code);

                        const detTemp = document.getElementById('detTemp');
                        const detHum = document.getElementById('detHumidity');
                        const detWind = document.getElementById('detWind');
                        const detGusts = document.getElementById('detWindGusts');
                        const detCond = document.getElementById('detCondition');
                        const detUpd = document.getElementById('detWeatherUpdatedAt');
                        if (detTemp) detTemp.textContent = tStr;
                        if (detHum) detHum.textContent = hStr;
                        if (detWind) detWind.textContent = wStr;
                        if (detGusts) detGusts.textContent = gStr;
                        if (detCond) detCond.textContent = cStr;
                        if (detUpd) detUpd.textContent = 'Atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

                        // Atualiza o Cabeçalho Inteligente e o Corpo de "CLIMA LOCAL" na aba Geolocalização
                        const lcTemp = document.getElementById('localClimateTemp');
                        const lcCond = document.getElementById('localClimateCond');
                        const lcWind = document.getElementById('localClimateWind');
                        const lcHdrCond = document.getElementById('localClimateHeaderCond');
                        const lcHdrTemp = document.getElementById('localClimateHeaderTemp');
                        const cleanCondStr = cStr.trim();
                        if (lcTemp) lcTemp.textContent = tStr;
                        if (lcCond) lcCond.textContent = cleanCondStr;
                        if (lcWind) lcWind.textContent = wStr;
                        if (lcHdrCond) lcHdrCond.textContent = cleanCondStr;
                        if (lcHdrTemp) lcHdrTemp.textContent = tStr;

                        // Atualiza também o Modal de Clima do Modo GRID
                        const gmTemp = document.getElementById('gridModalTemp');
                        const gmCond = document.getElementById('gridModalCond');
                        const gmWind = document.getElementById('gridModalWind');
                        const gmHum = document.getElementById('gridModalHum');
                        const gmAlt = document.getElementById('gridModalAlt');
                        const gMiniW = document.getElementById('gridCenterWeatherMini');
                        if (gmTemp) gmTemp.textContent = tStr;
                        if (gmCond) gmCond.textContent = cStr;
                        if (gmWind) gmWind.textContent = wStr;
                        if (gmHum) gmHum.textContent = hStr;
                        if (gmAlt && typeof data.elevation === 'number') gmAlt.textContent = Math.round(data.elevation) + 'm';
                        if (gMiniW) gMiniW.textContent = tStr + ' • ' + cStr;
                    }

                    // Chance de chuva atual + Previsão para as Próximas Horas (8 horas à frente)
                    if (data.hourly && Array.isArray(data.hourly.time)) {
                        const nowMs = Date.now();
                        let startIdx = 0;
                        for (let i = 0; i < data.hourly.time.length; i++) {
                            const tMs = new Date(data.hourly.time[i]).getTime();
                            if (tMs >= nowMs - 3600000) {
                                startIdx = i;
                                break;
                            }
                        }

                        if (data.hourly.precipitation_probability) {
                            const probs = data.hourly.precipitation_probability.slice(startIdx, startIdx + 4);
                            const maxProb = probs.length ? Math.max(...probs) : (data.hourly.precipitation_probability[0] || 0);
                            const detRain = document.getElementById('detRainProb');
                            const gmRain = document.getElementById('gridModalRain');
                            if (detRain) detRain.textContent = maxProb + ' %';
                            if (gmRain) gmRain.textContent = maxProb + ' %';
                        }

                        const hourlyGrid = document.getElementById('geoHourlyForecastGrid');
                        if (hourlyGrid) {
                            let hHtml = '';
                            const sliceEnd = Math.min(startIdx + 8, data.hourly.time.length);
                            for (let i = startIdx; i < sliceEnd; i++) {
                                const rawTime = data.hourly.time[i] || '';
                                const hourLabel = rawTime.includes('T') ? rawTime.split('T')[1].slice(0, 5) : rawTime;
                                const hTemp = (data.hourly.temperature_2m && data.hourly.temperature_2m[i] !== undefined) ? Math.round(data.hourly.temperature_2m[i]) + '°C' : '--';
                                const hRain = (data.hourly.precipitation_probability && data.hourly.precipitation_probability[i] !== undefined) ? data.hourly.precipitation_probability[i] + '%' : '0%';
                                const hWind = (data.hourly.wind_speed_10m && data.hourly.wind_speed_10m[i] !== undefined) ? Math.round(data.hourly.wind_speed_10m[i]) + 'km/h' : '--';
                                const hCond = (data.hourly.weather_code && data.hourly.weather_code[i] !== undefined) ? decodeWmoWeather(data.hourly.weather_code[i]) : '';
                                hHtml += `
                                    <div class="bg-pmmg-card p-2.5 rounded-xl border border-pmmg-border flex flex-col justify-between space-y-1 text-center">
                                        <span class="text-[12px] font-mono font-extrabold text-pmmg-khaki">${i === startIdx ? 'Agora (' + hourLabel + ')' : hourLabel}</span>
                                        <strong class="text-sm font-mono text-white font-extrabold">${hTemp}</strong>
                                        <span class="text-[12px] text-[#C5A869] break-words leading-snug" title="${hCond}">${hCond}</span>
                                        <div class="flex items-center justify-between text-[12px] font-mono pt-1 border-t border-pmmg-border/60">
                                            <span class="text-[#C5A869]" title="Chance de chuva"> ${hRain}</span>
                                            <span class="text-gray-300" title="Vento"> ${hWind}</span>
                                        </div>
                                    </div>
                                `;
                            }
                            if (hHtml) hourlyGrid.innerHTML = hHtml;
                        }
                    }

                    // Previsão para os Próximos Dias (Daily via Open-Meteo)
                    if (data.daily && Array.isArray(data.daily.time)) {
                        const dailyGrid = document.getElementById('geoDailyForecastGrid');
                        if (dailyGrid) {
                            const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
                            let dHtml = '';
                            const maxDays = Math.min(6, data.daily.time.length);
                            for (let j = 0; j < maxDays; j++) {
                                const dateStr = data.daily.time[j];
                                const parts = dateStr.split('-');
                                const dObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
                                const dayName = j === 0 ? 'Hoje' : (j === 1 ? 'Amanhã' : diasSemana[dObj.getDay()]);
                                const shortDate = parts.length === 3 ? `${parts[2]}/${parts[1]}` : dateStr;
                                const tMax = (data.daily.temperature_2m_max && data.daily.temperature_2m_max[j] !== undefined) ? Math.round(data.daily.temperature_2m_max[j]) + '°C' : '--';
                                const tMin = (data.daily.temperature_2m_min && data.daily.temperature_2m_min[j] !== undefined) ? Math.round(data.daily.temperature_2m_min[j]) + '°C' : '--';
                                const rMax = (data.daily.precipitation_probability_max && data.daily.precipitation_probability_max[j] !== undefined) ? data.daily.precipitation_probability_max[j] + '%' : '0%';
                                const wMax = (data.daily.wind_speed_10m_max && data.daily.wind_speed_10m_max[j] !== undefined) ? Math.round(data.daily.wind_speed_10m_max[j]) + 'km/h' : '--';
                                const dCond = (data.daily.weather_code && data.daily.weather_code[j] !== undefined) ? decodeWmoWeather(data.daily.weather_code[j]) : '--';

                                dHtml += `
                                    <div class="bg-pmmg-card p-3 rounded-xl border border-pmmg-border flex items-center justify-between gap-2">
                                        <div class="min-w-0">
                                            <span class="text-xs font-extrabold text-white block">${dayName} <span class="text-[12px] font-mono text-pmmg-khaki font-normal">(${shortDate})</span></span>
                                            <span class="text-[12px] text-[#C5A869] font-semibold block break-words leading-snug mt-0.5">${dCond}</span>
                                        </div>
                                        <div class="text-right shrink-0 space-y-0.5 font-mono">
                                            <div class="text-xs font-extrabold">
                                                <span class="text-gray-300">${tMin}</span>
                                                <span class="text-gray-500 mx-0.5">/</span>
                                                <span class="text-pmmg-gold">${tMax}</span>
                                            </div>
                                            <div class="text-[12px] text-gray-300 flex items-center justify-end gap-2">
                                                <span class="text-[#C5A869]"> ${rMax}</span>
                                                <span> ${wMax}</span>
                                            </div>
                                        </div>
                                    </div>
                                `;
                            }
                            if (dHtml) dailyGrid.innerHTML = dHtml;
                        }
                    }
                }
            } catch (e) {}
        }


        async function resolveExactStreetCep(roadName, suburbName, cityName, stateCode, nominatimData) {
            if (!roadName || roadName === 'Via / Logradouro local') return '';
            const norm = s => (s || '').toString().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
            const stripStreetPrefix = s => (s || '').replace(/^(Rua|Avenida|Av\.?|Praça|Pç\.?|Alameda|Travessa|Tv\.?|Rodovia|Rod\.?|Beco|Viela|Largo|Estrada|Est\.?|Via)\s+/i, '').trim();
            const expandPtAbbr = s => (s || '')
                .replace(/\bDr\.?\b/gi, 'Doutor')
                .replace(/\bDra\.?\b/gi, 'Doutora')
                .replace(/\bProf\.?\b/gi, 'Professor')
                .replace(/\bProfa\.?\b/gi, 'Professora')
                .replace(/\bPres\.?\b/gi, 'Presidente')
                .replace(/\bCel\.?\b/gi, 'Coronel')
                .replace(/\bGen\.?\b/gi, 'General')
                .replace(/\bMal\.?\b/gi, 'Marechal')
                .replace(/\bSgt\.?\b/gi, 'Sargento')
                .replace(/\bTen\.?\b/gi, 'Tenente')
                .replace(/\bCap\.?\b/gi, 'Capitao')
                .replace(/\bMaj\.?\b/gi, 'Major')
                .replace(/\bDep\.?\b/gi, 'Deputado')
                .replace(/\bGov\.?\b/gi, 'Governador')
                .replace(/\bPref\.?\b/gi, 'Prefeito')
                .replace(/\bSta\.?\b/gi, 'Santa')
                .replace(/\bSto\.?\b/gi, 'Santo')
                .replace(/\bN\.?\s*Sra\.?\b/gi, 'Nossa Senhora')
                .trim();

            const isValidSpecificCep = cepStr => {
                const digits = (cepStr || '').replace(/\D/g, '');
                return digits.length === 8 && !digits.endsWith('000');
            };
            const formatCep = cepStr => {
                const d = (cepStr || '').replace(/\D/g, '');
                return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : '';
            };

            const uf = (stateCode || 'MG').trim().toUpperCase();
            const cleanCity = (cityName || '').trim();
            const coreRoadRaw = stripStreetPrefix(roadName);
            const expandedRoad = expandPtAbbr(coreRoadRaw);
            const cepCacheStore = window._azStreetCepCache || (window._azStreetCepCache = new Map());
            const cepCacheKey = norm(`${uf}|${cleanCity}|${suburbName}|${roadName}`);
            if (cepCacheKey && cepCacheStore.has(cepCacheKey)) {
                return cepCacheStore.get(cepCacheKey);
            }

            // Não inventa CEP: exige retorno exato daquela via na base oficial ViaCEP (ou tag explícita da própria via no OSM)
            if (cleanCity && expandedRoad.length >= 3 && navigator.onLine !== false) {
                const queryCandidates = [expandedRoad];
                if (coreRoadRaw !== expandedRoad && coreRoadRaw.length >= 3) {
                    queryCandidates.push(coreRoadRaw);
                } else {
                    const words = expandedRoad.split(/\s+/).filter(w => w.length >= 3);
                    if (words.length >= 3) {
                        queryCandidates.push(words.slice(-2).join(' '));
                    }
                }

                const normFullTarget = norm(expandPtAbbr(roadName));
                const normCoreTarget = norm(expandedRoad);
                const normSuburb = norm(suburbName);

                for (const qStreet of queryCandidates) {
                    try {
                        const vcCtrl = new AbortController();
                        const vcTimer = setTimeout(() => vcCtrl.abort(), 1800);
                        const vcUrl = `https://viacep.com.br/ws/${encodeURIComponent(uf)}/${encodeURIComponent(cleanCity)}/${encodeURIComponent(qStreet)}/json/`;
                        const vcRes = await fetch(vcUrl, { signal: vcCtrl.signal });
                        clearTimeout(vcTimer);

                        if (vcRes.ok) {
                            const list = await vcRes.json();
                            if (Array.isArray(list) && list.length > 0) {
                                const streetMatches = list.filter(item => {
                                    if (!item || !isValidSpecificCep(item.cep)) return false;
                                    const itemFull = norm(expandPtAbbr(item.logradouro));
                                    const itemCore = norm(stripStreetPrefix(expandPtAbbr(item.logradouro)));
                                    return (itemFull && itemFull === normFullTarget) || (itemCore && itemCore === normCoreTarget);
                                });

                                if (streetMatches.length > 0) {
                                    const uniqueAll = [...new Set(streetMatches.map(m => formatCep(m.cep)))];
                                    if (uniqueAll.length === 1) {
                                        const outCep = ' • CEP: ' + uniqueAll[0];
                                        if (cepCacheKey) cepCacheStore.set(cepCacheKey, outCep);
                                        return outCep;
                                    }

                                    if (normSuburb) {
                                        const suburbMatches = streetMatches.filter(m => {
                                            const nb = norm(m.bairro);
                                            return nb && (nb === normSuburb || nb.includes(normSuburb) || normSuburb.includes(nb));
                                        });
                                        const uniqueSub = [...new Set(suburbMatches.map(m => formatCep(m.cep)))];
                                        if (uniqueSub.length === 1) {
                                            const outSub = ' • CEP: ' + uniqueSub[0];
                                            if (cepCacheKey) cepCacheStore.set(cepCacheKey, outSub);
                                            return outSub;
                                        }
                                        const nomCep = nominatimData?.address?.postcode ? formatCep(nominatimData.address.postcode) : '';
                                        if (nomCep && uniqueSub.includes(nomCep)) {
                                            const outNomSub = ' • CEP: ' + nomCep;
                                            if (cepCacheKey) cepCacheStore.set(cepCacheKey, outNomSub);
                                            return outNomSub;
                                        }
                                    }

                                    const nomCepGlobal = nominatimData?.address?.postcode ? formatCep(nominatimData.address.postcode) : '';
                                    if (nomCepGlobal && uniqueAll.includes(nomCepGlobal)) {
                                        const outNom = ' • CEP: ' + nomCepGlobal;
                                        if (cepCacheKey) cepCacheStore.set(cepCacheKey, outNom);
                                        return outNom;
                                    }
                                    // Via possui múltiplos CEPs por faixa de numeração sem identificação exata do trecho -> oculta CEP
                                    if (cepCacheKey) cepCacheStore.set(cepCacheKey, '');
                                    return '';
                                }
                            }
                        }
                    } catch (eVc) {}
                }
            }

            // Fallback estrito offline: aceita apenas se a própria way da rua no OSM tiver tag postal_code / addr:postcode específica
            const extraCep = nominatimData?.extratags?.['addr:postcode'] || nominatimData?.extratags?.['postal_code'];
            if (nominatimData?.osm_type === 'way' && isValidSpecificCep(extraCep)) {
                const outOsm = ' • CEP: ' + formatCep(extraCep);
                if (cepCacheKey) cepCacheStore.set(cepCacheKey, outOsm);
                return outOsm;
            }

            // Sem retorno exato confirmado para aquela rua: oculta o CEP
            if (cepCacheKey) cepCacheStore.set(cepCacheKey, '');
            return '';
        }

        window.toggleGeoWeatherBox = function(forceOpen = null) {
            const box = document.getElementById('localWeatherExpandableBody');
            const icon = document.getElementById('iconGeoWeatherChevron');
            if (!box) return;
            const shouldOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (shouldOpen) {
                box.classList.remove('hidden');
                if (icon) icon.style.transform = 'rotate(180deg)';
                fetchRealtimeWeatherDetails(azimuteLastGeoLat, azimuteLastGeoLon);
            } else {
                box.classList.add('hidden');
                if (icon) icon.style.transform = 'rotate(0deg)';
            }
        };

        window.openGeoWeatherSubpage = function() {
            const card = document.getElementById('geoDetailsCard');
            if (card) {
                card.classList.remove('hidden');
                fetchRealtimeWeatherDetails(azimuteLastGeoLat, azimuteLastGeoLon);
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                if (window.AzAuth && typeof window.AzAuth.syncUi === 'function') window.AzAuth.syncUi();
                if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.syncUiBadges === 'function') window.AzAudioRouteGuard.syncUiBadges();
                if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }
        };

        window.toggleGeoConnectivityBox = function(forceOpen = null) {
            const box = document.getElementById('localConnectivityExpandableBody');
            const icon = document.getElementById('iconGeoConnectivityChevron');
            if (!box) return;
            const shouldOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (shouldOpen) {
                box.classList.remove('hidden');
                if (icon) icon.style.transform = 'rotate(180deg)';
            } else {
                box.classList.add('hidden');
                if (icon) icon.style.transform = 'rotate(0deg)';
            }
        };

        function toggleGeoWeatherDetails() {
            window.toggleGeoWeatherBox();
        }

        window.closeGeoWeatherSubpage = function() {
            const card = document.getElementById('geoDetailsCard');
            if (card) card.classList.add('hidden');
        };

        // ================= MÓDULO DE CONECTIVIDADE E DIAGNÓSTICO REAL VIA REQUISIÇÃO =================
        let azimuteConnTestRunning = false;

        function detectNetworkTechnologyLabel() {
            if (navigator.onLine === false) {
                return { label: 'Offline', detail: 'Sem conexão ativa' };
            }
            const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
            if (conn) {
                const rawType = (conn.type || '').toLowerCase();
                const effType = (conn.effectiveType || '').toLowerCase();
                if (rawType === 'wifi') {
                    return { label: 'Wi-Fi', detail: effType ? 'Wi-Fi (' + effType.toUpperCase() + ')' : 'Rede sem fio Wi-Fi' };
                }
                if (rawType === 'ethernet') {
                    return { label: 'Ethernet / Cabo', detail: 'Conexão cabeada' };
                }
                if (rawType === 'cellular') {
                    if (effType === '4g') return { label: '4G / 5G Móvel', detail: 'Rede celular de alta velocidade' };
                    if (effType === '3g') return { label: '3G Móvel', detail: 'Rede celular intermediária' };
                    if (effType === '2g' || effType === 'slow-2g') return { label: '2G Móvel', detail: 'Rede celular baixa velocidade' };
                    return { label: '4G / 5G Móvel', detail: 'Dados móveis ativos' };
                }
                if (effType === '4g') {
                    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
                    return {
                        label: isMobileUa ? '4G / 5G / Wi-Fi' : 'Wi-Fi / Banda Larga',
                        detail: 'Perfil efetivo: ' + effType.toUpperCase()
                    };
                }
                if (effType === '3g' || effType === '2g' || effType === 'slow-2g') {
                    return { label: effType.toUpperCase() + 'Móvel', detail: 'Perfil efetivo: ' + effType.toUpperCase() };
                }
            }
            const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
            return {
                label: isMobile ? '4G / 5G / Wi-Fi' : 'Wi-Fi / Rede Local',
                detail: 'Conexão de dados ativa'
            };
        }

        // Aplica um dos 4 estados visuais mantendo o resumo direto no cabeçalho da caixa fechada
        function applyConnectivityVisualState(stateKey) {
            const summaryCard = document.getElementById('localConnectivitySummaryCard');
            const summaryIcon = document.getElementById('connSummaryIconBox');
            const summaryBadge = document.getElementById('connSummaryStateBadge');
            const summaryStatusTxt = document.getElementById('connSummaryStatusText');
            const modalBadge = document.getElementById('connModalStateBadge');

            if (stateKey === 'good') {
                if (summaryCard) summaryCard.className = 'bg-[#161616] border border-[#C5A869] rounded-2xl overflow-hidden shadow-xl transition-all';
                if (summaryIcon) summaryIcon.className = 'p-2 rounded-lg bg-[#0D0D0D] text-[#4ADE80] border border-[#4ADE80]/50 transition-colors shrink-0';
                if (summaryBadge) {
                    summaryBadge.textContent = 'Bom';
                    summaryBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold bg-[#0D0D0D] text-[#4ADE80] border border-[#4ADE80]/60 transition-all';
                }
                if (summaryStatusTxt) {
                    summaryStatusTxt.textContent = 'Bom';
                    summaryStatusTxt.className = 'text-xs sm:text-sm font-mono text-[#4ADE80] font-extrabold block mt-0.5';
                }
                if (modalBadge) {
                    modalBadge.textContent = 'BOM';
                    modalBadge.className = 'px-2.5 py-0.5 rounded text-xs font-mono font-extrabold uppercase bg-[#0D0D0D] text-[#4ADE80] border border-[#4ADE80]/60';
                }
            } else if (stateKey === 'moderate') {
                if (summaryCard) summaryCard.className = 'bg-[#161616] border border-[#C5A869] rounded-2xl overflow-hidden shadow-xl transition-all';
                if (summaryIcon) summaryIcon.className = 'p-2 rounded-lg bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869] transition-colors shrink-0';
                if (summaryBadge) {
                    summaryBadge.textContent = 'Moderado';
                    summaryBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869] transition-all';
                }
                if (summaryStatusTxt) {
                    summaryStatusTxt.textContent = 'Moderado';
                    summaryStatusTxt.className = 'text-xs sm:text-sm font-mono text-[#C5A869] font-extrabold block mt-0.5';
                }
                if (modalBadge) {
                    modalBadge.textContent = 'MODERADO';
                    modalBadge.className = 'px-2.5 py-0.5 rounded text-xs font-mono font-extrabold uppercase bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869]';
                }
            } else if (stateKey === 'bad') {
                if (summaryCard) summaryCard.className = 'bg-[#161616] border border-red-500/70 rounded-2xl overflow-hidden shadow-xl transition-all';
                if (summaryIcon) summaryIcon.className = 'p-2 rounded-lg bg-[#1C0C0C] text-red-400 border border-red-500/50 transition-colors shrink-0';
                if (summaryBadge) {
                    summaryBadge.textContent = 'Ruim';
                    summaryBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold bg-[#1C0C0C] text-red-400 border border-red-500/60 transition-all';
                }
                if (summaryStatusTxt) {
                    summaryStatusTxt.textContent = 'Ruim';
                    summaryStatusTxt.className = 'text-xs sm:text-sm font-mono text-red-400 font-extrabold block mt-0.5';
                }
                if (modalBadge) {
                    modalBadge.textContent = 'RUIM';
                    modalBadge.className = 'px-2.5 py-0.5 rounded text-xs font-mono font-extrabold uppercase bg-[#1C0C0C] text-red-400 border border-red-500/60';
                }
            } else {
                if (summaryCard) summaryCard.className = 'bg-[#161616] border border-[#2E2B24] rounded-2xl overflow-hidden shadow-xl transition-all';
                if (summaryIcon) summaryIcon.className = 'p-2 rounded-lg bg-[#0D0D0D] text-gray-300 border border-[#2E2B24] transition-colors shrink-0';
                if (summaryBadge) {
                    summaryBadge.textContent = 'Sem medição';
                    summaryBadge.className = 'px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold bg-[#0D0D0D] text-gray-300 border border-[#2E2B24] transition-all';
                }
                if (summaryStatusTxt) {
                    summaryStatusTxt.textContent = 'Sem medição';
                    summaryStatusTxt.className = 'text-xs sm:text-sm font-mono text-gray-300 font-extrabold block mt-0.5';
                }
                if (modalBadge) {
                    modalBadge.textContent = 'SEM MEDIÇÃO';
                    modalBadge.className = 'px-2.5 py-0.5 rounded text-xs font-mono font-extrabold uppercase bg-[#0D0D0D] text-gray-300 border border-[#2E2B24]';
                }
            }
        }

        window.openGeoConnectivitySubpage = function() {
            const modal = document.getElementById('geoConnectivitySubpage');
            if (modal) {
                modal.classList.remove('hidden');
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                if (window.AzAuth && typeof window.AzAuth.syncUi === 'function') window.AzAuth.syncUi();
                if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.syncUiBadges === 'function') window.AzAudioRouteGuard.syncUiBadges();
                if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }
        };

        window.closeGeoConnectivitySubpage = function() {
            const modal = document.getElementById('geoConnectivitySubpage');
            if (modal) modal.classList.add('hidden');
        };

        window.runRealConnectivityDiagnostic = async function() {
            if (azimuteConnTestRunning) return;
            azimuteConnTestRunning = true;

            const btn = document.getElementById('btnRunConnectivityTest');
            const txtBtn = document.getElementById('txtRunConnTest');
            const iconBtn = document.getElementById('iconRunConnTest');
            const sumBtn = document.getElementById('btnSummaryRunConnTest');
            const sumTxt = document.getElementById('txtSummaryConnTest');
            const sumIcon = document.getElementById('iconSummaryConnTest');
            const sumBadge = document.getElementById('connSummaryStateBadge');
            const sumStatus = document.getElementById('connSummaryStatusText');
            const progBox = document.getElementById('connTestProgressBox');
            const progBar = document.getElementById('connTestProgressBar');
            const progStep = document.getElementById('connTestStepText');
            const progPct = document.getElementById('connTestPercentText');

            if (btn) btn.disabled = true;
            if (txtBtn) txtBtn.textContent = 'Medindo rede...';
            if (iconBtn) iconBtn.classList.add('animate-spin');
            if (sumBtn) sumBtn.disabled = true;
            if (sumTxt) sumTxt.textContent = 'Medindo...';
            if (sumIcon) sumIcon.classList.add('animate-spin');
            if (sumBadge) sumBadge.textContent = 'MEDINDO...';
            if (sumStatus) sumStatus.textContent = 'MEDINDO...';
            if (progBox) progBox.classList.remove('hidden');

            const setProg = (pct, msg) => {
                if (progBar) progBar.style.width = pct + '%';
                if (progPct) progPct.textContent = pct + '%';
                if (progStep) progStep.textContent = msg;
            };

            const techInfo = detectNetworkTechnologyLabel();
            const nowStr = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' (' + new Date().toLocaleDateString('pt-BR') + ')';

            // Verifica se o navegador está totalmente offline
            if (navigator.onLine === false) {
                setProg(100, 'Dispositivo sem conexão de rede (Offline).');
                applyConnectivityVisualState('bad');
                document.getElementById('connDiagDownload').textContent = '0.0 Mbps';
                document.getElementById('connDiagUpload').textContent = '0.0 Mbps';
                document.getElementById('connDiagPing').textContent = 'Sem resposta';
                document.getElementById('connDiagJitter').textContent = '-- ms';
                document.getElementById('connDiagPacketLoss').textContent = '100 %';
                document.getElementById('connDiagTech').textContent = techInfo.label;
                document.getElementById('connDiagTechSub').textContent = techInfo.detail;
                document.getElementById('connDiagLastTime').textContent = 'Horário do último teste: ' + nowStr;
                document.getElementById('connSummaryDownPing').textContent = '0.0 Mbps / Offline';
                document.getElementById('connSummaryTech').textContent = techInfo.label;

                setTimeout(() => {
                    if (progBox) progBox.classList.add('hidden');
                    if (btn) btn.disabled = false;
                    if (txtBtn) txtBtn.textContent = 'Executar novo teste';
                    if (iconBtn) iconBtn.classList.remove('animate-spin');
                    if (sumBtn) sumBtn.disabled = false;
                    if (sumTxt) sumTxt.textContent = 'Novo Teste';
                    if (sumIcon) sumIcon.classList.remove('animate-spin');
                    azimuteConnTestRunning = false;
                }, 600);
                return;
            }

            // ETAPA 1: 5 Sondagens reais de Ping, Jitter e Perda de Pacotes via requisição HTTP sem cache
            const totalProbes = 5;
            const rtts = [];
            let failedProbes = 0;
            const latUse = azimuteLastGeoLat || -19.9162;
            const lonUse = azimuteLastGeoLon || -44.0809;

            for (let i = 0; i < totalProbes; i++) {
                setProg(Math.round(((i + 1) / (totalProbes + 2)) * 100), `Medindo Ping e pacotes (${i + 1}/${totalProbes})...`);
                const probeUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latUse}&longitude=${lonUse}&current=temperature_2m&_cb=${Date.now()}_${i}`;
                const ctrl = new AbortController();
                const timer = setTimeout(() =>ctrl.abort(), 4500);
                const t0 = performance.now();
                try {
                    const res = await fetch(probeUrl, { cache: 'no-store', signal: ctrl.signal });
                    clearTimeout(timer);
                    if (res.ok) {
                        await res.text();
                        const rtt = Math.max(1, Math.round(performance.now() - t0));
                        rtts.push(rtt);
                    } else {
                        failedProbes++;
                    }
                } catch (eProbe) {
                    clearTimeout(timer);
                    failedProbes++;
                }
            }

            const packetLossPct = Math.round((failedProbes / totalProbes) * 100);
            let avgPing = null;
            let jitterMs = null;

            if (rtts.length >0) {
                const sumRtt = rtts.reduce((a, b) =>a + b, 0);
                avgPing = Math.round(sumRtt / rtts.length);
                if (rtts.length >= 2) {
                    let diffSum = 0;
                    for (let k = 1; k < rtts.length; k++) {
                        diffSum += Math.abs(rtts[k] - rtts[k - 1]);
                    }
                    jitterMs = Math.round(diffSum / (rtts.length - 1));
                } else {
                    jitterMs = 0;
                }
            }

            // ETAPA 2: Medição real de Download (Mbps) baixando carga de dados real sem cache
            setProg(82, 'Medindo velocidade real de Download (Mbps)...');
            let measuredDownMbps = 0;
            try {
                const dlCtrl = new AbortController();
                const dlTimer = setTimeout(() =>dlCtrl.abort(), 7000);
                const dlUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latUse}&longitude=${lonUse}&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,wind_speed_10m,surface_pressure,cloud_cover&forecast_days=16&_cb=${Date.now()}`;
                const tStartDl = performance.now();
                const dlRes = await fetch(dlUrl, { cache: 'no-store', signal: dlCtrl.signal });
                if (dlRes.ok) {
                    const buf = await dlRes.arrayBuffer();
                    const elapsedSec = Math.max(0.005, (performance.now() - tStartDl) / 1000);
                    clearTimeout(dlTimer);
                    const bytes = buf.byteLength || 48000;
                    // Desconta metade de um RTT (handshake/TTFB) quando disponível para refletir a taxa de transferência pura do payload
                    const transferSec = avgPing ? Math.max(0.004, elapsedSec - (avgPing / 2000)) : elapsedSec;
                    measuredDownMbps = (bytes * 8) / (transferSec * 1000000);
                } else {
                    clearTimeout(dlTimer);
                }
            } catch (eDl) {}

            // ETAPA 3: Estimativa técnica de Upload (Mbps) via requisição + perfil de latência/link
            setProg(95, 'Calculando Upload estimado e consolidando diagnóstico...');
            let estimatedUpMbps = 0;
            if (measuredDownMbps >0) {
                const isMobileConn = techInfo.label.includes('4G') || techInfo.label.includes('3G') || techInfo.label.includes('2G');
                const upRatio = isMobileConn ? 0.38 : 0.52;
                const jitterPenalty = (jitterMs && jitterMs >50) ? 0.85 : 1.0;
                estimatedUpMbps = Math.max(0.1, measuredDownMbps * upRatio * jitterPenalty);
            }

            setProg(100, 'Diagnóstico concluído!');

            // Determinação do Estado Visual calibrada para rede móvel 4G/5G e Wi-Fi
            let finalState = 'bad';
            if (rtts.length === 0 || packetLossPct > 50 || measuredDownMbps < 0.6 || (avgPing !== null && avgPing > 650)) {
                finalState = 'bad';
            } else if (measuredDownMbps >= 1.8 && avgPing <= 320 && packetLossPct <= 20) {
                finalState = 'good';
            } else {
                finalState = 'moderate';
            }

            applyConnectivityVisualState(finalState);

            const downFmt = measuredDownMbps >0 ? measuredDownMbps.toFixed(1) + 'Mbps' : '0.0 Mbps';
            const upFmt = estimatedUpMbps >0 ? estimatedUpMbps.toFixed(1) + 'Mbps' : '0.0 Mbps';
            const pingFmt = avgPing !== null ? avgPing + 'ms' : 'Falha';
            const jitterFmt = jitterMs !== null ? jitterMs + 'ms' : '-- ms';
            const lossFmt = packetLossPct + ' %';

            document.getElementById('connDiagDownload').textContent = downFmt;
            document.getElementById('connDiagUpload').textContent = upFmt;
            document.getElementById('connDiagPing').textContent = pingFmt;
            document.getElementById('connDiagJitter').textContent = jitterFmt;
            document.getElementById('connDiagPacketLoss').textContent = lossFmt;
            document.getElementById('connDiagTech').textContent = techInfo.label;
            document.getElementById('connDiagTechSub').textContent = techInfo.detail;
            document.getElementById('connDiagLastTime').textContent = 'Horário do último teste: ' + nowStr;

            // Atualiza também o Card Resumido na tela principal da aba Geolocalização
            document.getElementById('connSummaryDownPing').textContent = (measuredDownMbps >0 ? measuredDownMbps.toFixed(1) + 'Mbps' : '-- Mbps') + ' / ' + pingFmt;
            document.getElementById('connSummaryTech').textContent = techInfo.label;

            if (false && typeof showToast === 'function') {
                const labelMap = { good: 'Conectividade BOA', moderate: 'Conectividade MODERADA', bad: 'Conectividade RUIM' };
                showToast(`${labelMap[finalState]} (${downFmt} • ${pingFmt})`);
            }

            setTimeout(() => {
                if (progBox) progBox.classList.add('hidden');
                if (btn) btn.disabled = false;
                if (txtBtn) txtBtn.textContent = 'Executar novo teste';
                if (iconBtn) iconBtn.classList.remove('animate-spin');
                azimuteConnTestRunning = false;
            }, 500);
        };

        window.openGridWeatherModal = function() {
            const modal = document.getElementById('gridQuickWeatherModal');
            if (modal) {
                modal.classList.remove('hidden');
                fetchRealtimeWeatherDetails(azimuteLastGeoLat, azimuteLastGeoLon);
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                if (window.AzAuth && typeof window.AzAuth.syncUi === 'function') window.AzAuth.syncUi();
                if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.syncUiBadges === 'function') window.AzAudioRouteGuard.syncUiBadges();
                if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }
        };

        window.closeGridWeatherModal = function() {
            const modal = document.getElementById('gridQuickWeatherModal');
            if (modal) modal.classList.add('hidden');
        };

        function copyExactCoordinates() {
            const coords = document.getElementById('detailExactCoords') ? document.getElementById('detailExactCoords').textContent : '';
            if (typeof copyToClipboard === 'function') {
                copyToClipboard(coords);
            } else {
                navigator.clipboard.writeText(coords);
            }
        }

        function copyCurrentQth() {
            const street = document.getElementById('hudCurrentStreet').textContent;
            const sub = document.getElementById('hudCurrentSuburb').textContent;
            const coords = document.getElementById('detailExactCoords') ? document.getElementById('detailExactCoords').textContent : '';
            const radio = document.getElementById('hudRadioChannel').textContent;
            const fullQth = 'QTH: ' + street + ' (' + sub + ') | Coords: ' + coords + ' | ' + radio;
            if (typeof copyToClipboard === 'function') {
                copyToClipboard(fullQth);
            } else {
                navigator.clipboard.writeText(fullQth);
            }
        }

        function openPrioritySosModal() {
            document.getElementById('prioritySosModal').classList.remove('hidden');
            if (azimuteWatchId === null) startAzimuteLiveGps();
        }

        function closePrioritySosModal() {
            document.getElementById('prioritySosModal').classList.add('hidden');
        }

        // ABRE O MODAL COM DADOS DETALHADOS DO BATALHÃO / CIAS / BAIRROS AO CLICAR NA REDE NA BARRA DE STATUS

        document.addEventListener('DOMContentLoaded', function() {
            if (typeof lucide !== 'undefined') {
                lucide.createIcons();
            }
        });

        // FUNÇÃO PARA BAIXAR MAPA OFFLINE DE CADA ESTÁDIO (SVG/IMAGEM OFFLINE)
        window.downloadStadiumMap = function(stadiumId) {
            const mapMeta = {
                mineirao: { containerId: 'sub-min-mapa', filename: 'Mapa--Mineirao-AZIMUTE.svg', label: 'Mineirão' },
                arenamrv: { containerId: 'sub-mrv-mapa', filename: 'Mapa--ArenaMRV-AZIMUTE.svg', label: 'Arena MRV' },
                independencia: { containerId: 'sub-ind-mapa', filename: 'Mapa--Independencia-AZIMUTE.svg', label: 'Independência' }
            };
            const cfg = mapMeta[stadiumId];
            if (!cfg) return;
            const container = document.getElementById(cfg.containerId);
            const svgEl = container ? container.querySelector('svg') : null;
            if (!svgEl) {
                if (typeof showToast === 'function') showToast('Mapa não encontrado.');
                return;
            }
            const clone = svgEl.cloneNode(true);
            clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
            if (!clone.getAttribute('width') && svgEl.viewBox && svgEl.viewBox.baseVal && svgEl.viewBox.baseVal.width) {
                clone.setAttribute('width', String(svgEl.viewBox.baseVal.width));
                clone.setAttribute('height', String(svgEl.viewBox.baseVal.height));
            }
            const svgData = '<?xml version="1.0" encoding="UTF-8"?>\n' + clone.outerHTML;
            const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = cfg.filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            if (typeof showToast === 'function') showToast('Mapa do ' + cfg.label + ' baixado para uso offline!');
        };

        // ALTERNADOR DOS 3 MODOS DE VISUALIZAÇÃO E PERSONALIZAÇÃO TOTAL (LOCALSTORAGE)
        const AZIMUTE_UI_SETTINGS_STORAGE_KEY = 'azimute_ui_settings_v3';

        const AZIMUTE_FOOTER_MIN_ACTIVE = 7;
        const AZIMUTE_FOOTER_MAX_ACTIVE = 8;

        const AZIMUTE_FOOTER_NAV_CATALOG = [
            { id: 'home', label: 'Início', icon: 'home', defaultEnabled: true },
            { id: 'regioes', label: 'Unidades', icon: 'shield', defaultEnabled: true },
            { id: 'gps', label: 'Mapa', icon: 'locate-fixed', defaultEnabled: true },
            { id: 'saude', label: 'APH', icon: 'cross', defaultEnabled: true },
            { id: 'rede', label: 'Rede', icon: 'message-square', defaultEnabled: true },
            { id: 'atalhos', label: 'Funções', icon: 'grid', defaultEnabled: true },
            { id: 'configuracoes', label: 'Ajustes', icon: 'settings', defaultEnabled: true }
        ];

        function getDefaultFooterButtonsConfig() {
            return AZIMUTE_FOOTER_NAV_CATALOG.map(item => ({
                id: item.id,
                enabled: item.defaultEnabled
            }));
        }

        function normalizeFooterButtonsConfig(rawList) {
            const def = getDefaultFooterButtonsConfig();
            // Migracao unica para as 7 Abas na ordem oficial (Inicio, Unidades, Mapas, APH, NOMAD, Funcoes, Ajustes)
            try {
                if (localStorage.getItem('az_footer_corridors_v10') !== '1') {
                    localStorage.setItem('az_footer_corridors_v10', '1');
                    try { const rawUi = localStorage.getItem(AZIMUTE_UI_SETTINGS_STORAGE_KEY); if (rawUi) { const parsedUi = JSON.parse(rawUi); if (parsedUi && typeof parsedUi === 'object') { parsedUi.footerButtons = def; localStorage.setItem(AZIMUTE_UI_SETTINGS_STORAGE_KEY, JSON.stringify(parsedUi)); } } } catch (_) {}
                    return def;
                }
            } catch (_) {}
            if (!Array.isArray(rawList) || rawList.length === 0) return def;
            const validIds = new Set(AZIMUTE_FOOTER_NAV_CATALOG.map(c => c.id));
            const seen = new Set();
            const normalized = [];
            rawList.forEach(entry => {
                if (!entry || !validIds.has(entry.id) || seen.has(entry.id)) return;
                seen.add(entry.id);
                normalized.push({
                    id: entry.id,
                    enabled: true
                });
            });
            AZIMUTE_FOOTER_NAV_CATALOG.forEach(c => {
                if (!seen.has(c.id)) {
                    normalized.push({ id: c.id, enabled: c.defaultEnabled });
                }
            });
            return normalized;
        }

        function getDefaultAzimuteUiSettings() {
            return {
                manualMode: 'app',
                contrastProfile: 'pure_black',
                landscapeTacticalKb: true,
                showHeaderClockBattery: true,
                showHeaderRede: true,
                showHeaderHospBtn: true,
                showStatusBarQth: true,
                showSearchBox: true,
                showQuickAccessBlock: true,
                showNearestSupportBlock: true,
                homeBlocksOrder: ['search_box', 'quick_access', 'nearest_support'],
                enableRpasAutoFleetRec: true,
                autoCloseBoxes: true,
                footerButtons: getDefaultFooterButtonsConfig()
            };
        }

        function normalizeContrastProfile(raw) {
            return raw === 'tactical_gray' ? 'tactical_gray' : 'pure_black';
        }

        function getAzimuteUiSettings() {
            const def = getDefaultAzimuteUiSettings();
            try {
                const raw = localStorage.getItem(AZIMUTE_UI_SETTINGS_STORAGE_KEY);
                if (!raw) return def;
                const parsed = JSON.parse(raw);
                if (!parsed || typeof parsed !== 'object') return def;
                return {
                    manualMode: ['app', 'grid', 'web'].includes(parsed.manualMode) ? parsed.manualMode : def.manualMode,
                    contrastProfile: normalizeContrastProfile(parsed.contrastProfile),
                    landscapeTacticalKb: parsed.landscapeTacticalKb !== undefined ? Boolean(parsed.landscapeTacticalKb) : def.landscapeTacticalKb,
                    showHeaderClockBattery: parsed.showHeaderClockBattery !== undefined ? Boolean(parsed.showHeaderClockBattery) : def.showHeaderClockBattery,
                    showHeaderRede: parsed.showHeaderRede !== undefined ? Boolean(parsed.showHeaderRede) : def.showHeaderRede,
                    showHeaderHospBtn: parsed.showHeaderHospBtn !== undefined ? Boolean(parsed.showHeaderHospBtn) : def.showHeaderHospBtn,
                    showStatusBarQth: parsed.showStatusBarQth !== undefined ? Boolean(parsed.showStatusBarQth) : def.showStatusBarQth,
                    showSearchBox: parsed.showSearchBox !== undefined ? Boolean(parsed.showSearchBox) : def.showSearchBox,
                    showQuickAccessBlock: parsed.showQuickAccessBlock !== undefined ? Boolean(parsed.showQuickAccessBlock) : def.showQuickAccessBlock,
                    showNearestSupportBlock: parsed.showNearestSupportBlock !== undefined ? Boolean(parsed.showNearestSupportBlock) : def.showNearestSupportBlock,
                    homeBlocksOrder: (function() {
                        const valid = ['search_box', 'quick_access', 'nearest_support'];
                        if (Array.isArray(parsed.homeBlocksOrder)) {
                            const filtered = parsed.homeBlocksOrder.filter(k => valid.includes(k));
                            // Se ainda não tinha 'search_box' salvo (migração da versão de 2 blocos), insere 'search_box' no TOPO (1º lugar)
                            if (!filtered.includes('search_box')) {
                                filtered.unshift('search_box');
                            }
                            valid.forEach(k => { if (!filtered.includes(k)) filtered.push(k); });
                            if (filtered.length === 3) return filtered;
                        }
                        return def.homeBlocksOrder;
                    })(),
                    enableRpasAutoFleetRec: parsed.enableRpasAutoFleetRec !== undefined ? Boolean(parsed.enableRpasAutoFleetRec) : def.enableRpasAutoFleetRec,
                    autoCloseBoxes: parsed.autoCloseBoxes !== undefined ? Boolean(parsed.autoCloseBoxes) : def.autoCloseBoxes,
                    footerButtons: normalizeFooterButtonsConfig(parsed.footerButtons)
                };
            } catch (e) {
                return def;
            }
        }

        function saveAzimuteUiSettingsToStorage(settingsObj) {
            try {
                localStorage.setItem(AZIMUTE_UI_SETTINGS_STORAGE_KEY, JSON.stringify(settingsObj));
            } catch (e) {}
        }

        function getFooterCatIconHtml(item) {
            if (item.icon === 'settings') {
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 text-pmmg-gold shrink-0"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
            }
            if (item.icon === 'cross') {
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 text-pmmg-gold shrink-0"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/></svg>`;
            }
            if (item.icon === 'drone') {
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="w-4 h-4 text-pmmg-gold shrink-0"><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 9 5.5 5.5"/><path d="M15 9l3.5-3.5"/><path d="M9 15l-3.5 3.5"/><path d="M15 15l3.5 3.5"/><circle cx="4.5" cy="4.5" r="2.5"/><circle cx="19.5" cy="4.5" r="2.5"/><circle cx="4.5" cy="19.5" r="2.5"/><circle cx="19.5" cy="19.5" r="2.5"/></svg>`;
            }
            return `<i data-lucide="${item.icon}" class="w-4 h-4 text-pmmg-gold shrink-0"></i>`;
        }

        const AZIMUTE_AJUSTES_LEGACY_MAP = {
            gesto_sacudir: 'nav_emergencia',
            drones: 'inicio_exibicao',
            sistema_drones: 'inicio_exibicao',
            modo_exibicao: 'inicio_exibicao',
            acesso_rapido: 'inicio_exibicao',
            rodape_topo: 'inicio_exibicao',
            acordeao_global: 'inicio_exibicao',
            mapcache: 'mapas_offline',
            limpeza_dados: 'mapas_offline'
        };

        window.toggleAjustesSectionBox = function(secKey, forceOpen = null) {
            const resolvedKey = AZIMUTE_AJUSTES_LEGACY_MAP[secKey] || secKey;
            let boxEl = document.getElementById(`boxAjustesSec-${resolvedKey}`) || document.getElementById(`boxAjustesSec-${secKey}`);
            if (!boxEl && typeof window.azimuteLoadViewModule === 'function') {
                return window.azimuteLoadViewModule('configuracoes').then(() => window.toggleAjustesSectionBox(secKey, forceOpen)).catch(() => {});
            }
            const lblEl = document.getElementById(`lblAjustesSec-${resolvedKey}`);
            const icoEl = document.getElementById(`icoAjustesSec-${resolvedKey}`);
            if (!boxEl) return;
            const willOpen = forceOpen !== null ? forceOpen : boxEl.classList.contains('hidden');
            if (willOpen) {
                boxEl.classList.remove('hidden');
                if (lblEl) lblEl.textContent = 'Fechar';
                if (icoEl) icoEl.style.transform = 'rotate(180deg)';
                if (resolvedKey === 'conta_medica') {
                    if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') {
                        window.AzOperatorAccount.syncAccountUiAll();
                    }
                    if (window.AzNexoOrchestrator) {
                        if (typeof window.AzNexoOrchestrator.bindAiConfigUi === 'function') window.AzNexoOrchestrator.bindAiConfigUi();
                        if (typeof window.AzNexoOrchestrator.syncAiConfigInputs === 'function') window.AzNexoOrchestrator.syncAiConfigInputs();
                        if (typeof window.AzNexoOrchestrator.syncBrainStatusBadge === 'function') window.AzNexoOrchestrator.syncBrainStatusBadge();
                    }
                } else if (resolvedKey === 'nav_emergencia') {
                    if (window.AzShakeAction && typeof window.AzShakeAction.syncUi === 'function') window.AzShakeAction.syncUi();
                    if (window.AzSafety && typeof window.AzSafety.syncSafetyConfigInputs === 'function') window.AzSafety.syncSafetyConfigInputs();
                } else if (resolvedKey === 'nexo_voz') {
                    if (window.AzNexoOrchestrator && typeof window.AzNexoOrchestrator.syncBrainStatusBadge === 'function') {
                        window.AzNexoOrchestrator.syncBrainStatusBadge();
                    }
                    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.syncVoiceCloneUi === 'function') {
                        window.AzVoiceTactical.syncVoiceCloneUi();
                    }
                } else if (resolvedKey === 'inicio_exibicao') {
                    if (typeof renderQuickAccessCustomizerList === 'function') renderQuickAccessCustomizerList();
                if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
                    if (typeof window.renderFooterButtonsCustomizerList === 'function') window.renderFooterButtonsCustomizerList();
                    if (typeof window.renderHomeBlocksOrderCustomizerList === 'function') window.renderHomeBlocksOrderCustomizerList();
                    if (typeof window.azSyncPerfUi === 'function') window.azSyncPerfUi();
                    if (typeof window.azRefreshPerformanceDiagnostics === 'function') window.azRefreshPerformanceDiagnostics();
                } else if (resolvedKey === 'mapas_offline') {
                    if (typeof window.azRefreshMapCacheStats === 'function') window.azRefreshMapCacheStats();
                    if (typeof window.azRefreshDataCleanupStats === 'function') window.azRefreshDataCleanupStats();
                    if (window.AzAppUpdater && typeof window.AzAppUpdater.bindSettingsUi === 'function') window.AzAppUpdater.bindSettingsUi();
                    if (window.AzShortcutsSettings && typeof window.AzShortcutsSettings.render === 'function') window.AzShortcutsSettings.render();
                    if (typeof window.azSyncMapPrecachePolicyUi === 'function') window.azSyncMapPrecachePolicyUi();
                    if (window.AzPmtiles && typeof window.AzPmtiles.updateStatusBadge === 'function') window.AzPmtiles.updateStatusBadge();
                } else if (resolvedKey === 'sistema_drones') {
                    if (typeof window.azSyncPerfUi === 'function') window.azSyncPerfUi();
                    if (window.AzColeteModular && typeof window.AzColeteModular.syncUi === 'function') window.AzColeteModular.syncUi();
                    if (typeof window.azRefreshPerformanceDiagnostics === 'function') window.azRefreshPerformanceDiagnostics();
                } else if (resolvedKey === 'seguranca_aparelho') {
                    if (window.AzRemoteSecurity) {
                        window.AzRemoteSecurity.ensureRemoteClientConnected();
                        window.AzRemoteSecurity.syncRemoteStatusUi();
                    }
                }
            } else {
                boxEl.classList.add('hidden');
                if (lblEl) lblEl.textContent = 'Abrir';
                if (icoEl) icoEl.style.transform = 'rotate(0deg)';
            }
        };

        window.closeAllAjustesSectionBoxes = function() {
            ['conta_medica', 'nav_emergencia', 'nexo_voz', 'mapas_offline', 'inicio_exibicao', 'seguranca_aparelho'].forEach(secKey => {
                window.toggleAjustesSectionBox(secKey, false);
            });
        };

        window.azRefreshNexoModalData = async function() {
            const alertEl = document.getElementById('azNexoModalAlertVal');
            const qthEl = document.getElementById('azNexoModalQthVal');
            const routeEl = document.getElementById('azNexoModalRouteVal');
            const signalEl = document.getElementById('azNexoModalSignalVal');
            const hospEl = document.getElementById('azNexoModalHospVal');
            const shardsEl = document.getElementById('azNexoModalShardsVal');
            let briefing = null;
            if (window.AzNexo && typeof window.AzNexo.runCycle === 'function') {
                try { briefing = await window.AzNexo.runCycle(); } catch (_) {}
            }
            const v = briefing && briefing.value ? briefing.value : null;
            if (alertEl) alertEl.textContent = (v && v.priorityAlert) || 'OPERACIONAL NORMAL';
            if (qthEl) qthEl.textContent = (v && (v.fullAddress || v.street)) || (document.getElementById('hudCurrentStreet') && document.getElementById('hudCurrentStreet').textContent) || 'Aguardando GPS...';
            if (routeEl) routeEl.textContent = (v && v.route && v.route.active) ? (v.route.percent + '% (' + v.route.remainingM + ' m restantes)') : 'Nenhuma rota ativa';
            if (signalEl) signalEl.textContent = v && v.signal ? (v.signal.label + ' • Fila Outbox: ' + (v.signal.outboxQueued || 0)) : 'ENLACE LOCAL';
            if (hospEl) hospEl.textContent = (v && v.nearestHospital) ? (v.nearestHospital.nome + ' (~' + v.nearestHospital.distanceM + ' m)') : ((document.getElementById('hudClosestHospital') && document.getElementById('hudClosestHospital').textContent) || '--');
            if (shardsEl) {
                if (v && v.packages) {
                    shardsEl.textContent = v.packages.shardCount + ' pacotes IDB • ' + v.packages.pmtilesCount + ' PMTiles';
                } else if (window.AzIdb && typeof window.AzIdb.getAll === 'function') {
                    try {
                        const rows = await window.AzIdb.getAll('shards');
                        shardsEl.textContent = rows.length + ' pacotes IDB';
                    } catch (_) { shardsEl.textContent = '--'; }
                }
            }
        };

        window.azOpenNexoModal = function() {
            const dlg = document.getElementById('azNexoModal');
            if (!dlg) return;
            window.azRefreshNexoModalData();
            if (window.AzNexoCentral && typeof window.AzNexoCentral.refreshOnModalOpen === 'function') {
                try { window.AzNexoCentral.refreshOnModalOpen(); } catch (_) {}
            }
            if (typeof dlg.showModal === 'function') {
                if (!dlg.open) dlg.showModal();
            } else {
                dlg.setAttribute('open', 'open');
            }
        };

        window.azCloseNexoModal = function() {
            const dlg = document.getElementById('azNexoModal');
            if (!dlg) return;
            if (typeof dlg.close === 'function') dlg.close();
            else dlg.removeAttribute('open');
        };

        window.renderFooterButtonsCustomizerList = function() {
            const listEl = document.getElementById('ajustesFooterButtonsList');
            if (!listEl) return;
            const s = getAzimuteUiSettings();
            const cfg = normalizeFooterButtonsConfig(s.footerButtons);
            const catalogMap = {};
            AZIMUTE_FOOTER_NAV_CATALOG.forEach(c => { catalogMap[c.id] = c; });

            const activeCount = cfg.filter(x => x.enabled).length;
            const atMinLimit = activeCount <= AZIMUTE_FOOTER_MIN_ACTIVE;
            const atMaxLimit = activeCount >= AZIMUTE_FOOTER_MAX_ACTIVE;

            const badgeEl = document.getElementById('ajustesFooterCountBadge');
            if (badgeEl) {
                badgeEl.textContent = `${activeCount}/${AZIMUTE_FOOTER_MAX_ACTIVE} ativos (mín. ${AZIMUTE_FOOTER_MIN_ACTIVE} • máx. ${AZIMUTE_FOOTER_MAX_ACTIVE})`;
            }

            listEl.innerHTML = cfg.map((entry, idx) => {
                const item = catalogMap[entry.id];
                if (!item) return '';
                const isFirst = idx === 0;
                const isLast = idx === cfg.length - 1;
                const blockUncheck = entry.enabled && atMinLimit;
                const blockCheck = !entry.enabled && atMaxLimit;
                const isDisabled = blockUncheck || blockCheck;
                const lockHint = blockUncheck
                    ? ' (Mín. 3)'
                    : (blockCheck ? ' (Máx. 7)' : '');

                return `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border ${entry.enabled ? 'bg-[#0D0D0D] border-pmmg-gold' : 'bg-[#0D0D0D] border-pmmg-border opacity-70'} transition-all">
                        <label class="flex items-center gap-2.5 min-h-[44px] ${isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'} select-none min-w-0 flex-1">
                            <input type="checkbox" ${entry.enabled ? 'checked' : ''} ${isDisabled ? 'disabled' : ''} onchange="toggleFooterButtonEnabled('${item.id}')" class="w-5 h-5 rounded border-pmmg-border bg-[#0D0D0D] text-pmmg-khaki focus:ring-pmmg-khaki accent-[#C5A869] ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} shrink-0">
                            <span class="text-[12px] font-mono text-gray-400 w-5 shrink-0">${idx + 1}º</span>
                            ${getFooterCatIconHtml(item)}
                            <span class="text-xs font-bold ${entry.enabled ? 'text-white' : 'text-gray-400'} break-words">${item.label}<span class="text-[12px] font-mono text-pmmg-khaki">${lockHint}</span></span>
                        </label>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="moveFooterButtonItem(${idx}, -1)" ${isFirst ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] px-2 py-1 rounded-lg bg-[#161616] hover:bg-pmmg-border text-pmmg-khaki border border-pmmg-border text-xs font-extrabold flex items-center justify-center ${isFirst ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}" title="Mover para esquerda">
                                ↑
                            </button>
                            <button type="button" onclick="moveFooterButtonItem(${idx}, 1)" ${isLast ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] px-2 py-1 rounded-lg bg-[#161616] hover:bg-pmmg-border text-pmmg-khaki border border-pmmg-border text-xs font-extrabold flex items-center justify-center ${isLast ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}" title="Mover para direita">
                                ↓
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.toggleFooterButtonEnabled = function(btnId) {
            const s = getAzimuteUiSettings();
            const cfg = normalizeFooterButtonsConfig(s.footerButtons);
            const target = cfg.find(x => x.id === btnId);
            if (!target) return;

            const activeCount = cfg.filter(x => x.enabled).length;
            if (target.enabled && activeCount <= AZIMUTE_FOOTER_MIN_ACTIVE) {
                if (typeof showToast === 'function') {
                    showToast('Mínimo obrigatório de 3 botões ativos no rodapé.');
                }
                window.renderFooterButtonsCustomizerList();
                return;
            }
            if (!target.enabled && activeCount >= AZIMUTE_FOOTER_MAX_ACTIVE) {
                if (typeof showToast === 'function') {
                    showToast('Máximo permitido de 7 botões ativos no rodapé.');
                }
                window.renderFooterButtonsCustomizerList();
                return;
            }

            target.enabled = !target.enabled;
            s.footerButtons = cfg;
            saveAzimuteUiSettingsToStorage(s);
            window.applyAzimuteUiSettings();
            window.renderFooterButtonsCustomizerList();
        };

        window.moveFooterButtonItem = function(index, direction) {
            const s = getAzimuteUiSettings();
            const cfg = normalizeFooterButtonsConfig(s.footerButtons);
            const newIdx = index + direction;
            if (newIdx < 0 || newIdx >= cfg.length) return;
            const temp = cfg[index];
            cfg[index] = cfg[newIdx];
            cfg[newIdx] = temp;
            s.footerButtons = cfg;
            saveAzimuteUiSettingsToStorage(s);
            window.applyAzimuteUiSettings();
            window.renderFooterButtonsCustomizerList();
        };

        window.toggleAtalhosModuleBox = function(modKey, forceOpen = null) {
            const isSafety = modKey === 'safety';
            const boxEl = document.getElementById(isSafety ? 'boxAtalhosSafetyBody' : 'boxAtalhosAccountBody');
            const lblEl = document.getElementById(isSafety ? 'lblAtalhosSafetyToggle' : 'lblAtalhosAccountToggle');
            const icoEl = document.getElementById(isSafety ? 'icoAtalhosSafetyChevron' : 'icoAtalhosAccountChevron');
            if (!boxEl) return;
            const willOpen = forceOpen !== null ? forceOpen : boxEl.classList.contains('hidden');
            boxEl.classList.toggle('hidden', !willOpen);
            if (lblEl) lblEl.textContent = willOpen ? 'Fechar' : 'Abrir';
            if (icoEl) icoEl.style.transform = willOpen ? 'rotate(180deg)' : 'rotate(0deg)';
            if (isSafety && willOpen && window.AzFieldSensors && typeof window.AzFieldSensors.init === 'function') {
                window.AzFieldSensors.init();
            }
        };

        window.toggleApoioCategoryBox = function(catKey, forceOpen = null) {
            const boxEl = document.getElementById(`boxApoioCat-${catKey}`);
            const lblEl = document.getElementById(`lblApoioCat-${catKey}`);
            const icoEl = document.getElementById(`icoApoioCat-${catKey}`);
            if (!boxEl) return;
            const willOpen = forceOpen !== null ? forceOpen : boxEl.classList.contains('hidden');
            if (willOpen) {
                boxEl.classList.remove('hidden');
                if (lblEl) lblEl.textContent = 'Fechar';
                if (icoEl) icoEl.style.transform = 'rotate(180deg)';
            } else {
                boxEl.classList.add('hidden');
                if (lblEl) lblEl.textContent = 'Abrir';
                if (icoEl) icoEl.style.transform = 'rotate(0deg)';
            }
        };

        window.toggleApoioQcodeInnerBox = function(forceOpen = null) {
            const boxEl = document.getElementById('boxApoioQcodeInner');
            const lblEl = document.getElementById('lblApoioQcodeInner');
            const icoEl = document.getElementById('icoApoioQcodeInner');
            if (!boxEl) return;
            const willOpen = forceOpen !== null ? forceOpen : boxEl.classList.contains('hidden');
            if (willOpen) {
                boxEl.classList.remove('hidden');
                if (lblEl) lblEl.textContent = 'Fechar';
                if (icoEl) icoEl.style.transform = 'rotate(180deg)';
            } else {
                boxEl.classList.add('hidden');
                if (lblEl) lblEl.textContent = 'Abrir';
                if (icoEl) icoEl.style.transform = 'rotate(0deg)';
            }
        };

        window.toggleApoioAjustesBox = function(forceOpen = null) {
            const bodyEl = document.getElementById('configuracoesMainContainer') || document.getElementById('apoioAjustesExpandableBody');
            const lblEl = document.getElementById('lblApoioAjustesToggle');
            const iconEl = document.getElementById('iconApoioAjustesChevron');
            if (!bodyEl) return;
            const willOpen = forceOpen !== null ? forceOpen : bodyEl.classList.contains('hidden');
            if (willOpen) {
                bodyEl.classList.remove('hidden');
                if (lblEl) lblEl.textContent = 'Fechar';
                if (iconEl) iconEl.style.transform = 'rotate(180deg)';
                window.syncAjustesInputsFromStorage();
                window.renderFooterButtonsCustomizerList();
                if (typeof renderQuickAccessCustomizerList === 'function') renderQuickAccessCustomizerList();
                if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
            } else {
                bodyEl.classList.add('hidden');
                if (lblEl) lblEl.textContent = 'Abrir';
                if (iconEl) iconEl.style.transform = 'rotate(0deg)';
            }
        };

        window.syncAjustesInputsFromStorage = function() {
            const s = getAzimuteUiSettings();
            const badgeMode = document.getElementById('ajustesCurrentModeBadge');
            if (badgeMode) {
                const modeLabel = s.manualMode === 'grid' ? 'GRID' : (s.manualMode === 'web' ? 'PC' : 'App');
                badgeMode.textContent = 'Modo Ativo: ' + modeLabel;
            }

            const mapChecks = {
                chkShowHeaderClockBattery: s.showHeaderClockBattery !== false,
                chkShowHeaderRede: s.showHeaderRede,
                chkShowHeaderHospBtn: s.showHeaderHospBtn,
                chkShowStatusBarQth: s.showStatusBarQth,
                chkShowSearchBox: s.showSearchBox,
                chkShowQuickAccessBlock: s.showQuickAccessBlock,
                chkShowNearestSupportBlock: s.showNearestSupportBlock,
                chkEnableRpasAutoFleetRec: s.enableRpasAutoFleetRec,
                chkAutoCloseBoxes: s.autoCloseBoxes !== false,
                chkLandscapeTacticalKb: s.landscapeTacticalKb !== false
            };
            Object.entries(mapChecks).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) el.checked = Boolean(val);
            });
            if (typeof window.azSyncContrastUi === 'function') {
                window.azSyncContrastUi(s.contrastProfile || 'pure_black');
            }

            const orderLbl = document.getElementById('lblHomeBlocksOrderStatus');
            if (orderLbl) {
                const shortNames = { search_box: 'Pesquisa', quick_access: 'Acesso Rápido', nearest_support: 'Apoio (GPS)' };
                const orderArr = Array.isArray(s.homeBlocksOrder) ? s.homeBlocksOrder : ['search_box', 'quick_access', 'nearest_support'];
                orderLbl.textContent = orderArr.map((k, i) => `${i + 1}º ${shortNames[k] || k}`).join(' • ');
            }
            try {
                if (window.AzNexoOrchestrator && typeof window.AzNexoOrchestrator.syncBrainStatusBadge === 'function') {
                    window.AzNexoOrchestrator.syncBrainStatusBadge();
                }
                if (window.AzPmtiles && typeof window.AzPmtiles.updateStatusBadge === 'function') {
                    window.AzPmtiles.updateStatusBadge();
                }
                const tpSel = document.getElementById('azTenantProfileSelect');
                if (tpSel && typeof window.azGetTenantProfile === 'function') tpSel.value = window.azGetTenantProfile().id;
                if (window.AzTac && typeof window.AzTac.getBrokerConfig === 'function') {
                    const bCfg = window.AzTac.getBrokerConfig();
                    const uInp = document.getElementById('azBrokerWsUrlInput');
                    const pInp = document.getElementById('azBrokerTlsPortInput');
                    const nInp = document.getElementById('azBrokerTenantPrefixInput');
                    const usrInp = document.getElementById('azBrokerUserInput');
                    const pwdInp = document.getElementById('azBrokerPassInput');
                    if (uInp) uInp.value = bCfg.wsUrl || '';
                    if (pInp) pInp.value = String(bCfg.tlsPort || 8883);
                    if (nInp) nInp.value = bCfg.tenantPrefix || 'azimute/v3';
                    if (usrInp) usrInp.value = bCfg.username || '';
                    if (pwdInp) pwdInp.value = bCfg.password || '';
                }
                const autoLbl = document.getElementById('azAjustesAutoSaveHint');
                if (autoLbl) autoLbl.textContent = 'Ajustes aplicados e salvos automaticamente';
            } catch (_) {}
        };

        window.azSaveBrokerConfigFromUi = function(notify) {
            if (!window.AzTac || typeof window.AzTac.saveBrokerConfig !== 'function') return null;
            const curCfg = (typeof window.AzTac.getBrokerConfig === 'function' ? window.AzTac.getBrokerConfig() : null) || {};
            const wsEl = document.getElementById('azBrokerWsUrlInput');
            const portEl = document.getElementById('azBrokerTlsPortInput');
            const prefixEl = document.getElementById('azBrokerTenantPrefixInput');
            const userEl = document.getElementById('azBrokerUserInput');
            const passEl = document.getElementById('azBrokerPassInput');
            const rawWsUrl = wsEl ? (wsEl.value || '').trim() : String(curCfg.wsUrl || '').trim();
            const safeWsUrl = (rawWsUrl && !/broker\.emqx\.io/i.test(rawWsUrl))
                ? rawWsUrl
                : 'wss://gff110ff.aka.us-east-1.emqxsl.com:8084/mqtt';
            const tlsPort = parseInt(portEl ? (portEl.value || '8883') : String(curCfg.tlsPort || 8883), 10) || 8883;
            const tenantPrefix = (prefixEl ? (prefixEl.value || '').trim() : String(curCfg.tenantPrefix || '').trim()) || 'azimute/v3';
            let tlsHost = 'gff110ff.aka.us-east-1.emqxsl.com';
            try {
                const parsedHost = new URL(safeWsUrl).hostname;
                if (parsedHost && !/broker\.emqx\.io/i.test(parsedHost)) tlsHost = parsedHost;
            } catch (_) {}
            const rawUser = userEl ? (userEl.value || '').trim() : String(curCfg.username || '').trim();
            const rawPass = passEl ? (passEl.value || '') : String(curCfg.password || '');
            const isDefaultServer = tlsHost === 'gff110ff.aka.us-east-1.emqxsl.com';
            const username = rawUser || (isDefaultServer ? 'azimute_op' : '');
            const password = rawPass || (isDefaultServer && username === 'azimute_op' ? 'BLACKLIST1' : '');
            const saved = window.AzTac.saveBrokerConfig({
                wsUrl: safeWsUrl,
                tlsHost: tlsHost,
                tlsPort: tlsPort,
                tenantPrefix: tenantPrefix,
                username: username,
                password: password
            });
            const hint = document.getElementById('azBrokerStatusHint');
            if (hint) hint.textContent = (saved.customEnabled ? 'PRIVADO: ' : 'PADRAO: ') + saved.tlsHost + ':' + saved.tlsPort + ' (' + saved.tenantPrefix + ')';
            if (notify && typeof showToast === 'function') showToast('Canal MQTT atualizado (' + saved.tenantPrefix + ').');
            return saved;
        };

        const AZ_CONTRAST_LABELS = {
            pure_black: 'Preto com Cáqui',
            tactical_gray: 'Cinza com Preto'
        };

        window.azSyncContrastUi = function(profile) {
            const clean = normalizeContrastProfile(profile);
            document.documentElement.setAttribute('data-az-contrast', clean);
            const hdrBtn = document.getElementById('btnHeaderContrast');
            if (hdrBtn) {
                hdrBtn.title = 'Contraste: ' + (AZ_CONTRAST_LABELS[clean] || clean) + ' (clique para alternar)';
                hdrBtn.setAttribute('data-contrast', clean);
            }
            const ajBadge = document.getElementById('azContrastActiveBadge');
            if (ajBadge) ajBadge.textContent = AZ_CONTRAST_LABELS[clean] || clean;
            ['pure_black', 'tactical_gray'].forEach(p => {
                const b = document.getElementById('btnContrast-' + p);
                if (!b) return;
                const active = p === clean;
                b.setAttribute('aria-pressed', active ? 'true' : 'false');
                b.className = active
                    ? 'min-h-[44px] px-3 py-2 rounded-lg font-extrabold text-xs bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869] shadow-sm transition-all cursor-pointer'
                    : 'min-h-[44px] px-3 py-2 rounded-lg font-semibold text-xs bg-[#161616] text-gray-400 border border-[#2e2b24] hover:text-gray-200 transition-all cursor-pointer';
            });
        };

        window.azGetContrastProfile = function() {
            return normalizeContrastProfile(getAzimuteUiSettings().contrastProfile);
        };

        window.azSetContrastProfile = function(profile, persist = true) {
            const clean = normalizeContrastProfile(profile);
            if (persist) {
                const s = getAzimuteUiSettings();
                s.contrastProfile = clean;
                saveAzimuteUiSettingsToStorage(s);
            }
            window.azSyncContrastUi(clean);
            return clean;
        };

        window.azCycleContrastProfile = function() {
            const cur = window.azGetContrastProfile();
            const next = cur === 'tactical_gray' ? 'pure_black' : 'tactical_gray';
            return window.azSetContrastProfile(next, true);
        };

        window.applyAzimuteUiSettings = function() {
            const s = getAzimuteUiSettings();
            window.azSyncContrastUi(s.contrastProfile || 'pure_black');
            if (window.AzTacticalKeyboard && typeof window.AzTacticalKeyboard.setEnabled === 'function') {
                window.AzTacticalKeyboard.setEnabled(s.landscapeTacticalKb !== false);
            }
            const isHome = (typeof azimuteCurrentViewId === 'undefined' || azimuteCurrentViewId === 'home');

            // 1. Data, Hora e Bateria no cabeçalho (toggle em Ajustes)
            document.body.classList.toggle('az-hide-header-clock', s.showHeaderClockBattery === false);
            if (typeof updateAzimuteFullscreenClock === 'function') updateAzimuteFullscreenClock();

            // 3. Rede do Batalhão no Topo ("| 5º BPM A")
            const redeBtn = document.getElementById('statusBarBtnRede');
            const redePipe = document.getElementById('headerRedePipe');
            if (redeBtn) redeBtn.style.display = s.showHeaderRede ? '' : 'none';
            if (redePipe) redePipe.style.display = s.showHeaderRede ? '' : 'none';

            // 4. Botão Cruz Vermelha no Topo
            const hospBtn = document.getElementById('statusBarBtnHosp');
            if (hospBtn) hospBtn.style.display = s.showHeaderHospBtn ? '' : 'none';

            // 5. Barra de Localização (GPS | QTH)
            const statusBar = document.getElementById('operationalStatusBar');
            if (statusBar) {
                if (isHome && s.showStatusBarQth) {
                    statusBar.classList.remove('hidden');
                    statusBar.style.removeProperty('display');
                } else {
                    statusBar.classList.add('hidden');
                    statusBar.style.setProperty('display', 'none', 'important');
                }
            }

            // 6. Caixa de Pesquisa Global + Posição Dinâmica nos Blocos da Tela Inicial
            const searchBox = null;
            const searchSlot = document.getElementById('homeSearchBlockSlot');
            if (searchBox) {
                if (isHome && s.showSearchBox) {
                    searchBox.classList.remove('hidden');
                    searchBox.style.removeProperty('display');
                } else {
                    searchBox.classList.add('hidden');
                    searchBox.style.setProperty('display', 'none', 'important');
                }
            }

            // 7. Blocos da Tela Inicial (Barra de Pesquisa, Acesso Rápido e Card de Proximidade/Apoio) + Ordem de Exibição
            const homeView = document.getElementById('view-home');
            const qaSection = document.getElementById('homeQuickAccessSection');
            const nsSection = document.getElementById('homeNearestSupportSection');
            const gridQaCard = document.getElementById('gridQuickAccessBlockCard');
            const gridNsCard = document.getElementById('gridNearestSupportBlockCard');

            if (qaSection) {
                qaSection.style.display = s.showQuickAccessBlock ? '' : 'none';
                qaSection.classList.add('w-full');
            }
            if (nsSection) {
                nsSection.style.display = s.showNearestSupportBlock ? '' : 'none';
                nsSection.classList.add('w-full');
            }
            if (searchSlot) {
                searchSlot.style.display = (isHome && s.showSearchBox) ? '' : 'none';
                if (searchBox && searchSlot && searchBox.parentElement !== searchSlot) {
                    searchSlot.appendChild(searchBox);
                }
            }
            if (gridQaCard) gridQaCard.style.display = s.showQuickAccessBlock ? '' : 'none';
            if (gridNsCard) gridNsCard.style.display = s.showNearestSupportBlock ? '' : 'none';

            const blockMap = {
                search_box: searchSlot,
                quick_access: qaSection,
                nearest_support: nsSection
            };
       const orderArr = ['search_box', ...(Array.isArray(s.homeBlocksOrder) ? s.homeBlocksOrder.filter(k => k !== 'search_box') : ['quick_access', 'nearest_support'])];
            if (homeView) {
                orderArr.forEach((key, idx) => {
                    const el = blockMap[key];
                    if (el) {
                        el.style.setProperty('order', String(idx + 1), 'important');
                        homeView.appendChild(el);
                    }
                });
            }

            const firstIsQa = orderArr.indexOf('quick_access') < orderArr.indexOf('nearest_support');
            const gridCol3 = document.getElementById('gridCol3Container');
            if (gridCol3 && gridQaCard && gridNsCard) {
                if (firstIsQa) {
                    gridCol3.insertBefore(gridQaCard, gridNsCard);
                } else {
                    gridCol3.insertBefore(gridNsCard, gridQaCard);
                }
            }

            if (typeof window.renderHomeBlocksOrderCustomizerList === 'function') {
                window.renderHomeBlocksOrderCustomizerList();
            }

            // 8. Botões do Rodapé (#mobileBottomNavGrid) — Visibilidade, Ordem Exata e Largura Autoajustável (3 a 7 botões)
            const bottomGrid = document.getElementById('mobileBottomNavGrid');
            if (bottomGrid) {
                const footerCfg = normalizeFooterButtonsConfig(s.footerButtons);
                let visibleCount = 0;
                footerCfg.forEach(entry => {
                    const btnEl = document.getElementById(`bnav-${entry.id}`);
                    if (!btnEl) return;
                    bottomGrid.appendChild(btnEl);
                    if (entry.enabled) {
                        btnEl.classList.remove('hidden');
                        btnEl.style.setProperty('display', 'flex', 'important');
                        btnEl.style.setProperty('width', '100%', 'important');
                        btnEl.style.setProperty('min-width', '0', 'important');
                        visibleCount++;
                    } else {
                        btnEl.classList.add('hidden');
                        btnEl.style.setProperty('display', 'none', 'important');
                    }
                });
                const cols = Math.min(AZIMUTE_FOOTER_MAX_ACTIVE, Math.max(AZIMUTE_FOOTER_MIN_ACTIVE, visibleCount));
                bottomGrid.style.setProperty('display', 'grid', 'important');
                bottomGrid.style.setProperty('width', '100%', 'important');
                bottomGrid.style.setProperty('grid-template-columns', `repeat(${cols}, minmax(0, 1fr))`, 'important');
            }

            window.syncAjustesInputsFromStorage();
        };

        window.updateAzimuteUiPreferenceFromInputs = function() {
            const s = getAzimuteUiSettings();
            const getChk = (id, fallback) => {
                const el = document.getElementById(id);
                return el ? Boolean(el.checked) : fallback;
            };
            s.showHeaderClockBattery = getChk('chkShowHeaderClockBattery', s.showHeaderClockBattery !== false);
            s.showHeaderRede = getChk('chkShowHeaderRede', s.showHeaderRede);
            s.showHeaderHospBtn = getChk('chkShowHeaderHospBtn', s.showHeaderHospBtn);
            s.showStatusBarQth = getChk('chkShowStatusBarQth', s.showStatusBarQth);
            s.showSearchBox = getChk('chkShowSearchBox', s.showSearchBox);
            s.showQuickAccessBlock = getChk('chkShowQuickAccessBlock', s.showQuickAccessBlock);
            s.showNearestSupportBlock = getChk('chkShowNearestSupportBlock', s.showNearestSupportBlock);
            s.enableRpasAutoFleetRec = getChk('chkEnableRpasAutoFleetRec', s.enableRpasAutoFleetRec);
            s.autoCloseBoxes = getChk('chkAutoCloseBoxes', s.autoCloseBoxes !== false);
            s.landscapeTacticalKb = getChk('chkLandscapeTacticalKb', s.landscapeTacticalKb !== false);

            saveAzimuteUiSettingsToStorage(s);
            window.applyAzimuteUiSettings();
        };

        window.moveHomeBlockOrder = function(index, delta) {
            const s = getAzimuteUiSettings();
            const arr = [...s.homeBlocksOrder];
            const target = index + delta;
            if (target < 0 || target >= arr.length) return;
            const tmp = arr[index];
            arr[index] = arr[target];
            arr[target] = tmp;
            s.homeBlocksOrder = arr;
            saveAzimuteUiSettingsToStorage(s);
            window.applyAzimuteUiSettings();
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.toggleHomeBlockVisibilityByKey = function(key) {
            const s = getAzimuteUiSettings();
            if (key === 'search_box') s.showSearchBox = !s.showSearchBox;
            if (key === 'quick_access') s.showQuickAccessBlock = !s.showQuickAccessBlock;
            if (key === 'nearest_support') s.showNearestSupportBlock = !s.showNearestSupportBlock;
            saveAzimuteUiSettingsToStorage(s);
            window.syncAjustesInputsFromStorage();
            window.applyAzimuteUiSettings();
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.renderHomeBlocksOrderCustomizerList = function() {
            const container = document.getElementById('ajustesHomeBlocksOrderList');
            const badge = document.getElementById('lblHomeBlocksOrderStatus');
            const s = getAzimuteUiSettings();
            const meta = {
                search_box: {
                    label: 'Barra de Pesquisa Global',
                    desc: 'Campo "Buscar rua, bairro, drone..."',
                    visible: s.showSearchBox
                },
                quick_access: {
                    label: 'Acesso Rápido',
                    desc: 'Grade de atalhos rápidos configuráveis',
                    visible: s.showQuickAccessBlock
                },
                nearest_support: {
                    label: 'Card de Proximidade / Apoio (GPS)',
                    desc: 'Unidade Policial, Hospital, Abastecimento e Comércios',
                    visible: s.showNearestSupportBlock
                }
            };
            const orderArr = Array.isArray(s.homeBlocksOrder) ? s.homeBlocksOrder : ['search_box', 'quick_access', 'nearest_support'];
            if (badge) {
                const shortNames = { search_box: 'Pesquisa', quick_access: 'Acesso Rápido', nearest_support: 'Apoio (GPS)' };
                badge.textContent = orderArr.map((k, i) => `${i + 1}º ${shortNames[k] || k}`).join(' • ');
            }
            if (!container) return;
            container.innerHTML = orderArr.map((key, idx) => {
                const info = meta[key] || { label: key, desc: '', visible: true };
                const isFirst = idx === 0;
                const isLast = idx === orderArr.length - 1;
                return `
                    <div class="bg-[#0D0D0D] p-3 rounded-xl border ${info.visible ? 'border-[#C5A869]' : 'border-pmmg-border opacity-70'} flex items-center justify-between gap-2.5">
                        <label class="flex items-center gap-2.5 min-h-[44px] min-w-0 flex-1 cursor-pointer select-none">
                            <input type="checkbox" ${info.visible ? 'checked' : ''} onchange="toggleHomeBlockVisibilityByKey('${key}')" class="w-5 h-5 rounded border-pmmg-border bg-[#0D0D0D] text-pmmg-khaki accent-[#C5A869] cursor-pointer shrink-0">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-[12px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-[#161616] text-pmmg-gold border border-[#C5A869]">${idx + 1}º</span>
                                    <strong class="text-xs font-extrabold text-white break-words">${info.label}</strong>
                                </div>
                                <span class="text-[12px] text-gray-400 block break-words mt-0.5">${info.desc}</span>
                            </div>
                        </label>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="moveHomeBlockOrder(${idx}, -1)" ${isFirst ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#161616] hover:bg-pmmg-cardHover disabled:opacity-30 text-pmmg-khaki border border-pmmg-border flex items-center justify-center cursor-pointer" title="Subir posição">
                                <i data-lucide="arrow-up" class="w-4 h-4"></i>
                            </button>
                            <button type="button" onclick="moveHomeBlockOrder(${idx}, 1)" ${isLast ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] p-2 rounded-lg bg-[#161616] hover:bg-pmmg-cardHover disabled:opacity-30 text-pmmg-khaki border border-pmmg-border flex items-center justify-center cursor-pointer" title="Descer posição">
                                <i data-lucide="arrow-down" class="w-4 h-4"></i>
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        };

        window.invertHomeBlocksOrder = function() {
            window.moveHomeBlockOrder(0, 1);
        };

        window.saveAllAzimuteSettings = function(notify = true) {
            window.updateAzimuteUiPreferenceFromInputs();
            const s = getAzimuteUiSettings();
            saveAzimuteUiSettingsToStorage(s);
            const qaCfg = getQuickAccessConfig();
            saveQuickAccessConfig(qaCfg);
            try {
                const perfChk = document.getElementById('azPerfNoBlurChk');
                if (perfChk) {
                    localStorage.setItem('az_perf_noblur_v1', perfChk.checked ? 'true' : 'false');
                    document.body.classList.toggle('az-perf-noblur', Boolean(perfChk.checked));
                }
                const hospSel = document.getElementById('azHospPrefSelect');
                if (hospSel) localStorage.setItem('az_hosp_pref_v1', hospSel.value || 'auto');
                const navSel = document.getElementById('azNavAppPrefSelect');
                if (navSel) localStorage.setItem('az_nav_app_mode_v1', navSel.value === 'geo' ? 'geo' : 'gmaps');
                if (window.AzShakeAction && typeof window.AzShakeAction.setConfig === 'function') {
                    const shkEn = document.getElementById('azShakeEnabledToggle');
                    const shkMode = document.getElementById('azShakeModeSelect');
                    const shkSens = document.getElementById('azShakeSensitivitySelect');
                    const curShk = window.AzShakeAction.getConfig ? window.AzShakeAction.getConfig() : {};
                    window.AzShakeAction.setConfig({
                        enabled: shkEn ? Boolean(shkEn.checked) : curShk.enabled,
                        mode: (shkMode && shkMode.value !== 'off') ? shkMode.value : (curShk.mode || 'hospital'),
                        sensitivity: shkSens ? (shkSens.value === 'normal' ? 'normal' : 'firm') : (curShk.sensitivity || 'firm')
                    });
                }
                const immChk = document.getElementById('azChkImmersiveFullscreen');
                if (immChk) localStorage.setItem('az_immersive_fullscreen_v1', immChk.checked ? '1' : '0');
                const dndChk = document.getElementById('azChkBlockExternalNotifs');
                if (dndChk) localStorage.setItem('az_block_ext_notifs_v1', dndChk.checked ? '1' : '0');
                if (window.AzVoiceTactical && typeof window.AzVoiceTactical.setCloneConfig === 'function') {
                    const vEn = document.getElementById('azVoiceCloneEnabledChk');
                    const vAuto = document.getElementById('azVoiceAutoNexoChk');
                    const patch = {};
                    if (vEn) patch.enabled = Boolean(vEn.checked);
                    if (vAuto) {
                        patch.autoReplyNexo = Boolean(vAuto.checked);
                        localStorage.setItem('az_nexo_voice_auto_reply_v1', vAuto.checked ? '1' : '0');
                    }
                    window.AzVoiceTactical.setCloneConfig(patch);
                }
                if (typeof window.azSaveBrokerConfigFromUi === 'function') window.azSaveBrokerConfigFromUi(false);
            } catch (_) {}
            renderQuickAccessGrid();
            renderQuickAccessCustomizerList();
            window.renderFooterButtonsCustomizerList();
            window.applyAzimuteUiSettings();
            if (typeof window.renderRpasFleetSelector === 'function') {
                window.renderRpasFleetSelector();
            }
            if (notify && typeof showToast === 'function') {
                showToast('Ajustes salvos permanentemente no aparelho!');
            }
        };

        window.resetAllAzimuteSettings = function() {
            const def = getDefaultAzimuteUiSettings();
            saveAzimuteUiSettingsToStorage(def);
            try {
                localStorage.removeItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY);
                localStorage.setItem('azimute_layout_mode', 'app');
                localStorage.setItem('az_perf_noblur_v1', 'true');
                localStorage.removeItem('az_hosp_pref_v1');
                localStorage.removeItem('az_nav_app_mode_v1');
                localStorage.removeItem('az_shake_action_v1');
                localStorage.setItem('az_immersive_fullscreen_v1', '1');
                localStorage.setItem('az_block_ext_notifs_v1', '0');
                localStorage.removeItem('az_nexo_voice_clone_v1');
                localStorage.removeItem('az_nexo_voice_auto_reply_v1');
                localStorage.removeItem('az_nexo_copilot_float_v1');
                document.body.classList.add('az-perf-noblur');
                const perfChk = document.getElementById('azPerfNoBlurChk');
                if (perfChk) perfChk.checked = true;
                if (window.AzShakeAction && typeof window.AzShakeAction.setConfig === 'function') {
                    window.AzShakeAction.setConfig({ enabled: true, mode: 'hospital', sensitivity: 'firm' });
                    if (typeof window.AzShakeAction.syncUi === 'function') window.AzShakeAction.syncUi();
                }
                if (window.AzVoiceTactical && typeof window.AzVoiceTactical.syncVoiceCloneUi === 'function') {
                    window.AzVoiceTactical.syncVoiceCloneUi();
                }
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
            } catch (e) {}
            window.setLayoutMode('app', false);
            window.syncAjustesInputsFromStorage();
            window.applyAzimuteUiSettings();
            window.renderFooterButtonsCustomizerList();
            renderQuickAccessGrid();
            renderQuickAccessCustomizerList();
            if (typeof window.renderRpasFleetSelector === 'function') {
                window.renderRpasFleetSelector();
            }
            if (typeof showToast === 'function') {
                showToast('Todas as configurações foram restauradas para o padrão!');
            }
        };

        // TELEMETRIA E EXECUÇÃO DE LIMPEZA DE DADOS DO APARELHO (AJUSTES -> 7. LIMPEZA DE DADOS)
        function azMeasureLocalStorageBytes() {
            let keys = 0;
            let chars = 0;
            try {
                keys = localStorage.length;
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    const v = k ? localStorage.getItem(k) : '';
                    chars += (k ? k.length : 0) + (v ? v.length : 0);
                }
            } catch (_) {}
            return { keys, kb: ((chars * 2) / 1024).toFixed(1) };
        }

        window.azRefreshDataCleanupStats = async function(preloadedTileStats = null) {
            const tilesEl = document.getElementById('azCleanTilesVal');
            const qthEl = document.getElementById('azCleanQthVal');
            const localEl = document.getElementById('azCleanLocalVal');
            const quotaEl = document.getElementById('azCleanQuotaVal');

            const ls = azMeasureLocalStorageBytes();
            if (localEl) localEl.textContent = `${ls.keys} chaves (${ls.kb} KB)`;

            let tileStats = preloadedTileStats;
            if (!tileStats) {
                try {
                    const swRes = await azSwRequest({ type: 'GET_MAP_CACHE_STATS' });
                    if (swRes && swRes.ok && swRes.stats) tileStats = swRes.stats;
                } catch (_) {}
                if (!tileStats && typeof caches !== 'undefined') {
                    try {
                        const c = await caches.open('azimute-map-tiles-v1');
                        const ks = await c.keys();
                        tileStats = { count: ks.length, max: 6000, mb: ((ks.length * 20480) / (1024 * 1024)).toFixed(1) };
                    } catch (_) {}
                }
            }
            if (tilesEl) {
                tilesEl.textContent = tileStats ? `${tileStats.count} blocos (${tileStats.mb} MB)` : '0 blocos (0.0 MB)';
            }

            let idbTotal = 0;
            let addrSamples = 0;
            if (window.AzIdb && typeof window.AzIdb.getStats === 'function') {
                try {
                    const st = await window.AzIdb.getStats();
                    idbTotal = st && typeof st.total === 'number' ? st.total : 0;
                    addrSamples = st && typeof st.addressSamples === 'number' ? st.addressSamples : 0;
                } catch (_) {}
            }
            if (qthEl) qthEl.textContent = `${idbTotal} reg. (${addrSamples} end.)`;

            if (quotaEl) {
                try {
                    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
                        const est = await navigator.storage.estimate();
                        const usedMb = ((est.usage || 0) / (1024 * 1024)).toFixed(1);
                        const quotaMb = est.quota ? ((est.quota || 0) / (1024 * 1024)).toFixed(0) : '--';
                        quotaEl.textContent = `${usedMb} MB / ${quotaMb} MB`;
                    } else {
                        const fallbackMb = (Number(ls.kb) / 1024 + Number(tileStats ? tileStats.mb : 0)).toFixed(1);
                        quotaEl.textContent = `~${fallbackMb} MB est.`;
                    }
                } catch (_) {
                    quotaEl.textContent = `${ls.kb} KB locais`;
                }
            }
        };

        window.azExecuteDataCleanup = async function(scope) {
            const stEl = document.getElementById('azCleanStatusTxt');
            const authPreserve = new Set([
                'azimute_auth', 'azimute_saved_user', 'azimute_pin_hash_v3', 'azimute_tenant_profile', 'azimute_remember',
                'az_operator_account_v1', 'az_operator_device_role_v1', 'az_recurrent_roster_v1', 'az_acct_sync_secret_v1',
                'az_emergency_cfg_v1', 'az_stealth_rec_cfg_v1'
            ]);
            const setStatus = (txt) => {
                if (stEl) stEl.textContent = txt;
                if (typeof showToast === 'function') showToast(txt);
            };

            try {
                if (scope === 'map_tiles') {
                    if (typeof window.azClearMapCache === 'function') window.azClearMapCache();
                    try { localStorage.removeItem('az_map_precache_last_v1'); } catch (_) {}
                    setStatus('Cache de mapas offline limpo com sucesso.');
                } else if (scope === 'offline_qth') {
                    if (window.AzIdb && typeof window.AzIdb.clearAll === 'function') {
                        await window.AzIdb.clearAll();
                    }
                    try {
                        ['azimute_unified_units_cache_v1', 'azimute_unified_units_cache_v2', 'azimute_unified_units_cache_v3', 'azimute_unified_units_cache_v4', 'azimute_unidades_1rpm_v1', 'azimute_last_valid_qth', 'azimute_base_qth_v1'].forEach(k => localStorage.removeItem(k));
                    } catch (_) {}
                    setStatus('Base offline QTH e shards IndexedDB limpos.');
                } else if (scope === 'tactical_state') {
                    const keysToRemove = [
                        'az_geo_pins_v1', 'az_tac_saved_pins_v1', 'az_tac_terrain_traces_v1',
                        'az_tac_passive_pegadas_v1', 'az_recon_qmarks_v1', 'az_recon_reports_v1',
                        'azimute_project_ideas', 'azimute_rpas_preflight_checklist', 'pmmg_18bpm_notepad', 'pmmg_34bpm_notepad', 'pmmg_5bpm_notepad', 'pmmg_1bpm_notepad', 'pmmg_41bpm_notepad', 'pmmg_49bpm_notepad'
                    ];
                    try {
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                            const k = localStorage.key(i);
                            if (k && (keysToRemove.includes(k) || k.startsWith('droneHeight') || k.startsWith('droneSignal') || k.startsWith('droneCollision') || k.startsWith('droneDifficulties') || k.startsWith('droneNotepad') || k.startsWith('az_draft_'))) {
                                localStorage.removeItem(k);
                            }
                        }
                    } catch (_) {}
                    setStatus('Pins táticos, traços, relatórios e notas locais limpos.');
                } else if (scope === 'all_keep_login') {
                    if (typeof window.azClearMapCache === 'function') window.azClearMapCache();
                    if (window.AzIdb && typeof window.AzIdb.clearAll === 'function') {
                        await window.AzIdb.clearAll();
                    }
                    try {
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                            const k = localStorage.key(i);
                            if (k && !authPreserve.has(k)) localStorage.removeItem(k);
                        }
                    } catch (_) {}
                    if (typeof window.resetAllAzimuteSettings === 'function') {
                        window.resetAllAzimuteSettings();
                    }
                    setStatus('Limpeza completa concluída (sessão de login preservada).');
                }
            } catch (_) {
                setStatus('Falha parcial ao limpar armazenamento local.');
            }
            await window.azRefreshDataCleanupStats();
            if (typeof window.azRefreshMapCacheStats === 'function') window.azRefreshMapCacheStats();
        };

        window.setLayoutMode = function(mode, notify = true) {
            const body = document.body;
            const btnApp = document.getElementById('btn-mode-app');
            const btnGrid = document.getElementById('btn-mode-grid');
            const btnWeb = document.getElementById('btn-mode-web');
            const topApp = document.getElementById('top-btn-mode-app');
            const topGrid = document.getElementById('top-btn-mode-grid');
            const topWeb = document.getElementById('top-btn-mode-web');
            const topActive = 'px-1.5 py-1 rounded font-extrabold bg-pmmg-card text-pmmg-khaki border border-pmmg-gold cursor-pointer';
            const topInactive = 'px-1.5 py-1 rounded font-semibold text-gray-400 hover:text-gray-200 border border-transparent cursor-pointer';
            if (topApp) topApp.className = mode === 'app' ? topActive : topInactive;
            if (topGrid) topGrid.className = mode === 'grid' ? topActive : topInactive;
            if (topWeb) topWeb.className = mode === 'web' ? topActive : topInactive;

            const inactiveCls = 'px-3 py-1.5 rounded-lg font-semibold text-gray-400 border border-transparent hover:text-gray-200 transition-all cursor-pointer';
            const activeCls = 'px-3 py-1.5 rounded-lg font-extrabold bg-pmmg-dark text-pmmg-khaki border border-pmmg-gold shadow-sm transition-all cursor-pointer';

            body.classList.remove('mode-app', 'mode-grid', 'mode-web');
            if (btnApp) btnApp.className = inactiveCls;
            if (btnGrid) btnGrid.className = inactiveCls;
            if (btnWeb) btnWeb.className = inactiveCls;

            const s = getAzimuteUiSettings();
            s.manualMode = mode;
            saveAzimuteUiSettingsToStorage(s);
            try {
                localStorage.setItem('azimute_layout_mode', mode);
            } catch (e) {}

            if (mode === 'web') {
                if (typeof window.azimuteLoadFragment === 'function') window.azimuteLoadFragment('pcSidebar').catch(() => {});
                body.classList.add('mode-web');
                body.classList.remove('pc-sidebar-closed');
                if (btnWeb) btnWeb.className = activeCls;
            } else if (mode === 'grid') {
                body.classList.remove('pc-sidebar-closed', 'pc-sidebar-collapsed');
                body.classList.add('mode-grid');
                if (btnGrid) btnGrid.className = activeCls;
                if (typeof syncGridCockpitVisibility === 'function') syncGridCockpitVisibility(azimuteCurrentViewId || 'home');
                if (typeof renderQuickAccessGrid === 'function') renderQuickAccessGrid();
                window.dispatchEvent(new Event('resize'));
            } else {
                body.classList.remove('pc-sidebar-closed', 'pc-sidebar-collapsed');
                body.classList.add('mode-app');
                if (btnApp) btnApp.className = activeCls;
            }

            window.syncAjustesInputsFromStorage();
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        // DATA E HORA EM TEMPO REAL DISCRETA QUANDO EM MODO TELA CHEIA
        function updateAzimuteFullscreenClock() {
            if (document.hidden) return;
            const now = new Date();
            const d = String(now.getDate()).padStart(2, '0');
            const m = String(now.getMonth() + 1).padStart(2, '0');
            const y = now.getFullYear();
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');

            const dEl = document.getElementById('fullscreenDateText');
            const tEl = document.getElementById('fullscreenTimeText');
            if (dEl) dEl.textContent = `${d}/${m}/${y}`;
            if (tEl) tEl.textContent = `${hh}:${mm}`;
        }
        setInterval(updateAzimuteFullscreenClock, 1000);

        (function initHeaderBatteryMonitor() {
            if (typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
            const renderBattery = (bat) => {
                if (!bat) return;
                const badge = document.getElementById('headerBatteryBadge');
                const sep = document.getElementById('headerBatterySep');
                const txt = document.getElementById('headerBatteryText');
                const pct = Math.max(0, Math.min(100, Math.round((bat.level || 0) * 100)));
                if (txt) txt.textContent = pct + '%' + (bat.charging ? '+' : '');
                if (badge) {
                    badge.classList.remove('hidden');
                    badge.classList.add('inline-flex');
                    badge.style.color = pct <= 20 && !bat.charging ? '#F87171' : (pct >= 80 || bat.charging ? '#4ADE80' : '#E5E7EB');
                }
                if (sep) sep.classList.remove('hidden');
            };
            navigator.getBattery().then((bat) => {
                renderBattery(bat);
                try {
                    bat.addEventListener('levelchange', () => renderBattery(bat));
                    bat.addEventListener('chargingchange', () => renderBattery(bat));
                } catch (_) {}
            }).catch(() => {});
        })();

        let azimuteImmersiveMode = false;
        let _azNativeFsActive = false;

        function syncFullscreenButtonsUi() {
            const isFull = azimuteImmersiveMode || !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
            document.body.classList.toggle('is-fullscreen', isFull);
            updateAzimuteFullscreenClock();

            const btnTop = document.getElementById('btnHeaderFullscreen');
            const iconTop = document.getElementById('iconHeaderFullscreen');
            if (iconTop) {
                iconTop.setAttribute('data-lucide', isFull ? 'minimize' : 'maximize');
            }
            if (btnTop) {
                btnTop.setAttribute('aria-pressed', isFull ? 'true' : 'false');
                btnTop.className = isFull
                    ? 'min-h-[44px] px-3 py-2 bg-[#161616] hover:bg-pmmg-cardHover text-pmmg-gold border border-pmmg-gold rounded-lg flex items-center justify-center gap-2 text-xs font-mono font-bold uppercase transition-all cursor-pointer shadow-sm'
                    : 'min-h-[44px] px-3 py-2 bg-[#161616] hover:bg-pmmg-cardHover text-pmmg-khaki border border-pmmg-border hover:border-[#C5A869] rounded-lg flex items-center justify-center gap-2 text-xs font-mono font-bold uppercase transition-all cursor-pointer';
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
            return isFull;
        }

        window.AzFullscreenManager = {
            version: '1.0.0',
            isActive: function() {
                return azimuteImmersiveMode || !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
            },
            enter: async function() {
                azimuteImmersiveMode = true;
                try {
                    const nat = window.AzNexos && window.AzNexos.native;
                    const isNativeApp = Boolean(nat && typeof nat.isNative === 'function' && nat.isNative());
                    if (nat && typeof nat.setImmersiveFullscreen === 'function') {
                        await nat.setImmersiveFullscreen(true);
                    }
                    if (!isNativeApp) {
                        const el = document.documentElement;
                        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
                            if (el.requestFullscreen) el.requestFullscreen().then(() => { _azNativeFsActive = true; }).catch(() => {});
                            else if (el.webkitRequestFullscreen) { _azNativeFsActive = true; el.webkitRequestFullscreen(); }
                        }
                    }
                } catch (_) {}
                syncFullscreenButtonsUi();
                if (typeof window.azSyncExpandedViewportVars === 'function') window.azSyncExpandedViewportVars();
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                return true;
            },
            exit: async function() {
                azimuteImmersiveMode = false;
                try {
                    if (document.fullscreenElement || document.webkitFullscreenElement) {
                        _azNativeFsActive = false;
                        if (document.exitFullscreen) await document.exitFullscreen().catch(() => {});
                        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
                    }
                    const nat = window.AzNexos && window.AzNexos.native;
                    if (nat && typeof nat.setImmersiveFullscreen === 'function') {
                        await nat.setImmersiveFullscreen(false);
                    }
                } catch (_) {}
                syncFullscreenButtonsUi();
                if (typeof window.azSyncExpandedViewportVars === 'function') window.azSyncExpandedViewportVars();
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                return false;
            },
            toggle: function(ev) {
                if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
                return this.isActive() ? this.exit() : this.enter();
            },
            syncUi: syncFullscreenButtonsUi
        };

        document.addEventListener('DOMContentLoaded', () => {
            window.applyAzimuteUiSettings();
            const s = getAzimuteUiSettings();
            window.setLayoutMode(s.manualMode || 'app', false);
            try {
                if (window.AzNav && typeof window.AzNav.bindBackHandlers === 'function') window.AzNav.bindBackHandlers();
                if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.bind === 'function') window.AzAudioRouteGuard.bind();
                if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                if (localStorage.getItem('az_immersive_fullscreen_v1') !== '0' && window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.isNative === 'function' && window.AzNexos.native.isNative()) {
                    azimuteImmersiveMode = true;
                    window.AzFullscreenManager.enter();
                }
            } catch (_) {}
            updateAzimuteFullscreenClock();
            syncFullscreenButtonsUi();
        });

        window.toggleAzimuteFullscreen = function(ev) {
            return window.AzFullscreenManager.toggle(ev);
        };

        function handleNativeFullscreenChange() {
            const hasNative = !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
            if (hasNative) {
                _azNativeFsActive = true;
                azimuteImmersiveMode = true;
            } else if (_azNativeFsActive) {
                _azNativeFsActive = false;
                azimuteImmersiveMode = false;
            }
            syncFullscreenButtonsUi();
        }
        document.addEventListener('fullscreenchange', handleNativeFullscreenChange);
        document.addEventListener('webkitfullscreenchange', handleNativeFullscreenChange);

        window.toggleGpsClosestHospitalBox = function(forceOpen = null) {
            const box = document.getElementById('gpsClosestHospitalExpandableBody');
            const lbl = document.getElementById('lblGpsClosestHospitalToggle');
            const icon = document.getElementById('iconGpsClosestHospitalChevron');
            if (!box) return;
            const shouldOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (shouldOpen) {
                box.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
                if (icon) icon.style.transform = 'rotate(180deg)';
            } else {
                box.classList.add('hidden');
                if (lbl) lbl.textContent = 'Abrir';
                if (icon) icon.style.transform = 'rotate(0deg)';
            }
        };

        window.toggleOfflineMapsGuideBox = function(forceOpen = null) {
            const box = document.getElementById('offlineMapsGuideContent');
            const lbl = document.getElementById('lblOfflineMapsToggle');
            const icon = document.getElementById('iconOfflineMapsChevron');
            if (!box) return;
            const shouldOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (shouldOpen) {
                box.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
                if (icon) icon.style.transform = 'rotate(180deg)';
                setTimeout(() => { try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }, 60);
            } else {
                box.classList.add('hidden');
                if (lbl) lbl.textContent = 'Abrir';
                if (icon) icon.style.transform = 'rotate(0deg)';
            }
        };
        let compassInfoTipTimer = null;


        // ================= PERSONALIZAÇÃO DO ACESSO RÁPIDO (SALVO NO LOCALSTORAGE) =================
        const AZIMUTE_QUICK_ACCESS_STORAGE_KEY = 'azimute_quick_access_config_v1';

        const AZIMUTE_QUICK_ACCESS_CATALOG = [
            {
                id: 'rede_mensagens',
                label: 'REDE / MENSAGENS',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('rede')",
                iconType: 'lucide',
                icon: 'message-square'
            },
            {
                id: 'geolocalizacao',
                label: 'MAPA',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('gps')",
                iconType: 'lucide',
                icon: 'locate-fixed'
            },
            {
                id: 'reds',
                label: 'REDS',
                defaultEnabled: true,
                type: 'link',
                href: 'https://api-sso.sids.mg.gov.br/authenticationendpoint/login.do?client_id=kT8uHiArnyXY4UrLHxYwEcaJsIUa&commonAuthCallerPath=%2Foauth2%2Fauthorize&forceAuth=false&passiveAuth=false&redirect_uri=https%3A%2F%2Fweb.sids.mg.gov.br%2Freds%2Findex.do&response_type=code&scope=openid&tenantDomain=carbon.super&sessionDataKey=0d7a6245-ae7c-4816-a15e-68d8167dfe8d&relyingParty=kT8uHiArnyXY4UrLHxYwEcaJsIUa&type=oidc&sp=REDS&isSaaSApp=false&authenticators=BasicAuthenticator%3ALOCAL',
                iconType: 'lucide',
                icon: 'file-text'
            },
            {
                id: 'imei',
                label: 'IMEI',
                defaultEnabled: true,
                type: 'link',
                href: 'https://www.consultaaparelhoimpedido.com.br/public-web/home?cid=174624',
                iconType: 'lucide',
                icon: 'smartphone'
            },
            {
                id: 'aph',
                label: 'APH',
                defaultEnabled: true,
                type: 'action',
                onClick: "showView('saude')",
                iconType: 'aph_svg'
            },
            {
                id: 'estadios',
                label: 'ESTÁDIOS',
                defaultEnabled: true,
                type: 'action',
                onClick: "showView('estadios')",
                iconType: 'lucide',
                icon: 'trophy'
            },
            {
                id: 'foto_numeros',
                label: 'SCANNER',
                defaultEnabled: true,
                type: 'action',
                onClick: "if (typeof window.azOpenPhotoNumbersModal === 'function') window.azOpenPhotoNumbersModal();",
                iconType: 'lucide',
                icon: 'camera'
            },
            {
                id: 'drones',
                label: 'DRONES',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('rpas')",
                iconType: 'drone_svg'
            },
            {
                id: 'bnmp',
                label: 'BNMP',
                defaultEnabled: true,
                type: 'link',
                href: 'https://portalbnmp.cnj.jus.br/#/captcha/%2Fpesquisa-peca',
                iconType: 'lucide',
                icon: 'scale'
            },
            {
                id: 'codigos_q',
                label: 'CÓDIGOS Q',
                defaultEnabled: false,
                type: 'action',
                onClick: "toggleQCodeModal()",
                iconType: 'lucide',
                icon: 'radio'
            },
            {
                id: 'unidades',
                label: 'UNIDADES',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('regioes')",
                iconType: 'lucide',
                icon: 'shield'
            },
            {
                id: 'nexo',
                label: 'NOMAD',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('nexo')",
                iconType: 'lucide',
                icon: 'cpu'
            },
            {
                id: 'ementario',
                label: 'EMENTÁRIO',
                defaultEnabled: false,
                type: 'link',
                href: 'https://ementario.policiamilitar.mg.gov.br/principal',
                iconType: 'lucide',
                icon: 'book-open'
            },
            {
                id: 'viaturas',
                label: 'VIATURAS',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('atalhos'); openViaturasManutencaoSubpage();",
                iconType: 'lucide',
                icon: 'wrench'
            },
            {
                id: 'assistente_reds',
                label: 'ASSISTENTE REDS',
                defaultEnabled: false,
                type: 'link',
                href: 'https://chatgpt.com/g/g-68a72c60b49081918fe5a2dbb207baae-policial-assistente-reds-pmmg',
                iconType: 'lucide',
                icon: 'pen-tool'
            },
            {
                id: 'sarpas',
                label: 'SARPAS',
                defaultEnabled: false,
                type: 'link',
                href: 'https://sarpas.decea.mil.br/login?expired=true',
                iconType: 'lucide',
                icon: 'plane'
            },
            {
                id: 'apoio',
                label: 'APOIO',
                defaultEnabled: false,
                type: 'action',
                onClick: "showView('atalhos')",
                iconType: 'lucide',
                icon: 'folder'
            },
            {
                id: 'alvos',
                label: 'ALVOS',
                defaultEnabled: false,
                type: 'action',
                onClick: "if (typeof window.azOpenAlvosView === 'function') window.azOpenAlvosView(); else showView('alvos');",
                iconType: 'lucide',
                icon: 'target'
            }
        ];

        function getQuickAccessConfig() {
            const defaultList = AZIMUTE_QUICK_ACCESS_CATALOG.map(item => ({
                id: item.id,
                enabled: Boolean(item.defaultEnabled)
            }));
            try {
                if (localStorage.getItem('az_qa_home_v12') !== '1') {
                    localStorage.setItem('az_qa_home_v12', '1');
                    localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(defaultList));
                    return defaultList;
                }
                const raw = localStorage.getItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY);
                if (!raw) return defaultList;
                const parsed = JSON.parse(raw);
                if (!Array.isArray(parsed) || parsed.length === 0) return defaultList;

                const validIds = new Set(AZIMUTE_QUICK_ACCESS_CATALOG.map(c => c.id));
                const seen = new Set();
                const merged = [];

                parsed.forEach(entry => {
                    if (entry && validIds.has(entry.id) && !seen.has(entry.id)) {
                        seen.add(entry.id);
                        merged.push({
                            id: entry.id,
                            enabled: Boolean(entry.enabled)
                        });
                    }
                });

                AZIMUTE_QUICK_ACCESS_CATALOG.forEach(catItem => {
                    if (!seen.has(catItem.id)) {
                        merged.push({
                            id: catItem.id,
                            enabled: catItem.defaultEnabled
                        });
                    }
                });

                // Migracoes unicas: Estadios padrao e Scanner ativo em Acesso Rapido
                try {
                    if (localStorage.getItem('az_qa_estadios_pref_v1') !== '1') {
                        localStorage.setItem('az_qa_estadios_pref_v1', '1');
                        const dEntry = merged.find(x => x.id === 'drones');
                        const eEntry = merged.find(x => x.id === 'estadios');
                        if (dEntry && eEntry && dEntry.enabled && !eEntry.enabled) {
                            dEntry.enabled = false;
                            eEntry.enabled = true;
                            localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(merged));
                        }
                    }
                    if (localStorage.getItem('az_qa_scanner_6th_v2') !== '1') {
                        localStorage.setItem('az_qa_scanner_6th_v2', '1');
                        const enabledNow = merged.filter(x => x.enabled).length;
                        const scanEntry = merged.find(x => x.id === 'foto_numeros');
                        if (scanEntry && !scanEntry.enabled && enabledNow < 6) {
                            scanEntry.enabled = true;
                            localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(merged));
                        }
                    } else if (false) {
                        localStorage.setItem('az_qa_scanner_pref_v1', '1');
                        const scanEntry = merged.find(x => x.id === 'foto_numeros');
                        if (scanEntry && !scanEntry.enabled) {
                            scanEntry.enabled = true;
                            localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(merged));
                        }
                    }
                } catch (_) {}

                let qaEnabledCount = 0;
                merged.forEach(entry => {
                    if (entry.enabled) {
                        if (qaEnabledCount < 6) qaEnabledCount++;
                        else entry.enabled = false;
                    }
                });

                return merged;
            } catch (e) {
                return defaultList;
            }
        }

        function saveQuickAccessConfig(cfgList) {
            try {
                localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(cfgList));
            } catch (e) {}
        }

        function getQuickAccessIconHtml(catItem, small = false) {
            const sizeCls = small ? 'w-4 h-4 text-pmmg-gold shrink-0' : 'w-5 h-5 sm:w-6 sm:h-6 text-pmmg-gold mb-1.5 group-hover:scale-105 transition-transform';
            if (catItem.iconType === 'aph_svg') {
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="${sizeCls}"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z"/></svg>`;
            }
            if (catItem.iconType === 'drone_svg') {
                return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="${sizeCls}"><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 9 5.5 5.5"/><path d="M15 9l3.5-3.5"/><path d="M9 15l-3.5 3.5"/><path d="M15 15l3.5 3.5"/><circle cx="4.5" cy="4.5" r="2.5"/><circle cx="19.5" cy="4.5" r="2.5"/><circle cx="4.5" cy="19.5" r="2.5"/><circle cx="19.5" cy="19.5" r="2.5"/></svg>`;
            }
            return `<i data-lucide="${catItem.icon}" stroke-width="1.5" class="${sizeCls}"></i>`;
        }

        function renderQuickAccessGrid() {
            const gridEl = document.getElementById('homeQuickAccessGrid');
            const gridModeEl = document.getElementById('gridQuickAccessGrid');

            const cfg = getQuickAccessConfig().filter(entry => entry.id !== 'bussola');
            const catalogMap = {};
            AZIMUTE_QUICK_ACCESS_CATALOG.forEach(c => {
                if (c.id !== 'bussola') catalogMap[c.id] = c;
            });

            const enabledItems = cfg
                .filter(entry => entry.enabled && catalogMap[entry.id])
                .map(entry => catalogMap[entry.id]).slice(0, 6);

            if (enabledItems.length === 0) {
                const emptyHtml = `
                    <div class="bg-pmmg-dark border border-pmmg-border rounded-xl p-2.5 text-center text-xs text-gray-400">
                        Nenhum atalho ativo. Toque em <strong class="text-pmmg-khaki cursor-pointer underline" onclick="toggleQuickAccessCustomizer(true)">Personalizar</strong>.
                    </div>
                `;
                if (gridEl) { gridEl.className = 'grid grid-cols-1 gap-2'; gridEl.innerHTML = emptyHtml; }
                if (gridModeEl) { gridModeEl.className = 'grid grid-cols-1 gap-1.5'; gridModeEl.innerHTML = emptyHtml; }
                return;
            }

            const smColCount = Math.min(Math.max(enabledItems.length, 1), 3);
            const mobileColCount = Math.min(Math.max(enabledItems.length, 1), 3);

            if (gridEl) {
                gridEl.className = 'grid grid-cols-3 sm:grid-cols-3 gap-2.5 sm:gap-3';
                const btnCls = 'az-flat-card min-h-[72px] py-2.5 bg-[#141416] hover:bg-[#1C1C1F] border border-[#262629] rounded-xl flex flex-col items-center justify-center px-2 text-center transition-all active:scale-95 cursor-pointer group font-sans';
                gridEl.innerHTML = enabledItems.map(item => {
                    const iconHtml = getQuickAccessIconHtml(item, false);
                    const qaDisplayLabel = ['REDS','IMEI','APH','BNMP','QR'].includes(item.label) ? item.label : (item.label.charAt(0).toUpperCase() + item.label.slice(1).toLowerCase());
                    const labelHtml = `<span class="text-xs font-semibold text-[#F5F5F5] group-hover:text-[#C5A869] leading-tight whitespace-nowrap w-full mt-1">${qaDisplayLabel}</span>`;
                    if (item.type === 'link') {
                        return `<a href="${item.href}" target="_blank" rel="noopener noreferrer" class="${btnCls}">${iconHtml}${labelHtml}</a>`;
                    }
                    return `<button type="button" onclick="${item.onClick}" class="${btnCls}">${iconHtml}${labelHtml}</button>`;
                }).join('');
            }

            if (gridModeEl) {
                gridModeEl.className = `grid grid-cols-${mobileColCount} sm:grid-cols-${smColCount} gap-1.5`;
                const compactCls = 'min-h-[48px] py-2 px-1.5 bg-[#161616] hover:bg-pmmg-cardHover border border-[#C5A869]/40 hover:border-[#C5A869] rounded-lg flex flex-col items-center justify-center text-center transition-all active:scale-95 cursor-pointer group';
                gridModeEl.innerHTML = enabledItems.map(item => {
                    const iconHtml = getQuickAccessIconHtml(item, true);
                    const labelHtml = `<span class="text-[12px] font-bold uppercase text-gray-200 group-hover:text-pmmg-khaki leading-tight whitespace-nowrap break-normal w-full mt-1">${item.label.toUpperCase()}</span>`;
                    if (item.type === 'link') {
                        return `<a href="${item.href}" target="_blank" rel="noopener noreferrer" class="${compactCls}">${iconHtml}${labelHtml}</a>`;
                    }
                    return `<button type="button" onclick="${item.onClick}" class="${compactCls}">${iconHtml}${labelHtml}</button>`;
                }).join('');
            }

            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function renderQuickAccessCustomizerList() {
            const listEl = document.getElementById('quickAccessCustomizerList');
            const ajustesListEl = document.getElementById('ajustesQuickAccessList');
            if (!listEl && !ajustesListEl) return;

            const cfg = getQuickAccessConfig();
            const catalogMap = {};
            AZIMUTE_QUICK_ACCESS_CATALOG.forEach(c => { catalogMap[c.id] = c; });

            const enabledCountQa = cfg.filter(c => c.enabled).length;
            const limitBannerHtml = `<div class="col-span-full flex items-center justify-between px-2 py-1 rounded-lg bg-[#161616] border border-[#C5A869]/40 text-[12px] font-mono text-[#C5A869]"><span>Atalhos ativos no Início</span><strong>${enabledCountQa}/6 máximo</strong></div>`;
            const htmlItems = limitBannerHtml + cfg.map((entry, idx) => {
                const item = catalogMap[entry.id];
                if (!item) return '';
                const isFirst = idx === 0;
                const isLast = idx === cfg.length - 1;
                return `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl border ${entry.enabled ? 'bg-[#0D0D0D] border-pmmg-gold' : 'bg-[#0D0D0D] border-pmmg-border opacity-70'} transition-all">
                        <label class="flex items-center gap-2.5 min-h-[44px] cursor-pointer select-none min-w-0 flex-1">
                            <input type="checkbox" ${entry.enabled ? 'checked' : ''} ${(!entry.enabled && enabledCountQa >= 6) ? 'disabled' : ''} onchange="toggleQuickAccessItemEnabled('${item.id}')" class="w-5 h-5 rounded border-pmmg-border bg-[#0D0D0D] text-pmmg-khaki focus:ring-pmmg-khaki accent-[#C5A869] cursor-pointer shrink-0">
                            <span class="text-[12px] font-mono text-gray-400 w-5 shrink-0">${idx + 1}º</span>
                            ${getQuickAccessIconHtml(item, true)}
                            <span class="text-xs font-bold ${entry.enabled ? 'text-white' : 'text-gray-400'} break-words">${item.label}</span>
                        </label>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" onclick="moveQuickAccessItem(${idx}, -1)" ${isFirst ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] px-2 py-1 rounded-lg bg-[#161616] hover:bg-pmmg-border text-pmmg-khaki border border-pmmg-border text-xs font-extrabold flex items-center justify-center ${isFirst ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}" title="Mover para cima / esquerda">
                                ↑
                            </button>
                            <button type="button" onclick="moveQuickAccessItem(${idx}, 1)" ${isLast ? 'disabled' : ''} class="min-w-[44px] min-h-[44px] px-2 py-1 rounded-lg bg-[#161616] hover:bg-pmmg-border text-pmmg-khaki border border-pmmg-border text-xs font-extrabold flex items-center justify-center ${isLast ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}" title="Mover para baixo / direita">
                                ↓
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

            if (listEl) listEl.innerHTML = htmlItems;
            if (ajustesListEl) ajustesListEl.innerHTML = htmlItems;

            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        window.toggleQuickAccessCustomizer = function(forceState = null) {
            const panel = document.getElementById('quickAccessCustomizerPanel');
            const lbl = document.getElementById('lblQuickAccessCustomizerBtn');
            if (!panel) return;
            const shouldOpen = forceState !== null ? forceState : panel.classList.contains('hidden');
            if (shouldOpen) {
                renderQuickAccessCustomizerList();
                panel.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
            } else {
                panel.classList.add('hidden');
                if (lbl) lbl.textContent = 'Personalizar';
            }
        };

        window.toggleQuickAccessItemEnabled = function(itemId) {
            const cfg = getQuickAccessConfig();
            const target = cfg.find(c => c.id === itemId); if (target && !target.enabled && cfg.filter(c => c.enabled).length >= 6) { if (typeof showToast === 'function') showToast('Limite de 6 botões no Acesso Rápido (6/6 máximo).'); renderQuickAccessCustomizerList(); return; }
            if (!target) return;
            target.enabled = !target.enabled;
            saveQuickAccessConfig(cfg);
            renderQuickAccessGrid();
            renderQuickAccessCustomizerList();
        };

        window.moveQuickAccessItem = function(index, delta) {
            const cfg = getQuickAccessConfig();
            const newIndex = index + delta;
            if (newIndex < 0 || newIndex >= cfg.length) return;
            const temp = cfg[index];
            cfg[index] = cfg[newIndex];
            cfg[newIndex] = temp;
            saveQuickAccessConfig(cfg);
            renderQuickAccessGrid();
            renderQuickAccessCustomizerList();
        };

        window.resetQuickAccessConfig = function() {
            try {
                localStorage.removeItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY);
            } catch (e) {}
            renderQuickAccessGrid();
            renderQuickAccessCustomizerList();
            if (typeof showToast === 'function') showToast('Acesso Rápido restaurado para o padrão.');
        };

        document.addEventListener('DOMContentLoaded', () => {
            renderQuickAccessGrid();
        });
        let azimuteCurrentViewId = 'home';

        function syncGridCockpitVisibility(viewId) {
            const gridCockpit = document.getElementById('gridModeTacticalCockpit');
            if (!gridCockpit) return;
            if (viewId === 'home') {
                gridCockpit.classList.add('grid-cockpit-active');
                gridCockpit.classList.remove('hidden');
                gridCockpit.style.removeProperty('display');
                if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
                    try { lucide.createIcons({ root: gridCockpit }); } catch (_) {}
                }
            } else {
                gridCockpit.classList.remove('grid-cockpit-active');
                gridCockpit.classList.add('hidden');
                gridCockpit.style.setProperty('display', 'none', 'important');
            }
        }

        window._azViewHistory = window._azViewHistory || ['home'];
        window.azGoBackNavigation = function() {
            const isVisibleOverlay = function(el) {
                if (!el) return false;
                const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
                if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
                const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
                return Boolean(r && r.width > 0 && r.height > 0);
            };
            const groupMod = document.getElementById('azWhatsappGroupModal');
            if (groupMod && (groupMod.classList.contains('is-open') || groupMod.style.display === 'flex') && isVisibleOverlay(groupMod)) {
                groupMod.style.display = 'none';
                groupMod.classList.remove('is-open');
                if (window.AzTac && typeof window.AzTac.syncSinglePttMode === 'function') window.AzTac.syncSinglePttMode();
                return 'closed_whatsapp_group';
            }
            const nexoMod = document.getElementById('azNexoModal');
            if (nexoMod && nexoMod.hasAttribute('open') && isVisibleOverlay(nexoMod) && typeof window.azCloseNexoModal === 'function') {
                window.azCloseNexoModal();
                return 'closed_nexo_modal';
            }
            const deslocMod = document.getElementById('azDeslocamentoModal');
            if (deslocMod && deslocMod.hasAttribute('open') && isVisibleOverlay(deslocMod)) {
                if (typeof deslocMod.close === 'function') deslocMod.close();
                else deslocMod.removeAttribute('open');
                return 'closed_desloc_modal';
            }
            if (window.AzSafety && typeof window.AzSafety.closeEnlargedQthOverlay === 'function' && window.AzSafety.closeEnlargedQthOverlay()) {
                return 'closed_big_qth';
            }
            const aphCamMod = document.getElementById('aphCameraModal');
            if (aphCamMod && !aphCamMod.classList.contains('hidden') && isVisibleOverlay(aphCamMod) && window.AzAphAssist && typeof window.AzAphAssist.closeCamera === 'function') {
                window.AzAphAssist.closeCamera();
                return 'closed_aph_camera';
            }
            const aphProtoMod = document.getElementById('offlineAphProtocolModal');
            if (aphProtoMod && !aphProtoMod.classList.contains('hidden') && isVisibleOverlay(aphProtoMod)) {
                window.closeOfflineAphProtocol();
                return 'closed_aph_protocol';
            }
            if (window.AzExternalViewer && typeof window.AzExternalViewer.closeAnyModalOnBack === 'function') {
                try { if (window.AzExternalViewer.closeAnyModalOnBack()) return 'closed_viewer'; } catch (_) {}
            }
            if (window.AzPhotoNumbers && typeof window.AzPhotoNumbers.closeModal === 'function') {
                const pm = document.getElementById('azPhotoNumbersModal');
                if (pm && pm.classList.contains('is-open') && isVisibleOverlay(pm)) {
                    window.AzPhotoNumbers.closeModal();
                    return 'closed_scanner';
                }
            }
            if (window.AzNexoOrchestrator && typeof window.AzNexoOrchestrator.closeHeadlessHudCard === 'function') {
                const hud = document.getElementById('azNexoHudPopup');
                if (hud && !hud.classList.contains('hidden') && isVisibleOverlay(hud)) {
                    window.AzNexoOrchestrator.closeHeadlessHudCard();
                    return 'closed_nexo_hud';
                }
            }
            const hist = Array.isArray(window._azViewHistory) ? window._azViewHistory : [];
            if (hist.length > 1) {
                hist.pop();
                const prev = hist[hist.length - 1] || 'home';
                showView(prev);
                return 'view_' + prev;
            }
            if (window.azimuteCurrentViewId && window.azimuteCurrentViewId !== 'home') {
                showView('home');
                return 'view_home';
            }
            return 'at_home';
        };
        window.azimuteNavigateBack = window.azGoBackNavigation;

        window.azMapOrientationPref = 'auto';
        window.azCycleMapOrientation = function() {
            const order = ['auto', 'portrait', 'landscape'];
            const idx = order.indexOf(window.azMapOrientationPref || 'auto');
            const next = order[(idx + 1) % order.length];
            window.azMapOrientationPref = next;
            const btn = document.getElementById('azMapOrientationBtn');
            if (btn) {
                btn.textContent = next === 'portrait' ? 'VERT' : (next === 'landscape' ? 'HORIZ' : 'AUTO');
            }
            try {
                if (window.screen && window.screen.orientation) {
                    if (next === 'auto' && typeof window.screen.orientation.unlock === 'function') {
                        window.screen.orientation.unlock();
                    } else if (next === 'portrait' && typeof window.screen.orientation.lock === 'function') {
                        window.screen.orientation.lock('portrait-primary').catch(() => {});
                    } else if (next === 'landscape' && typeof window.screen.orientation.lock === 'function') {
                        window.screen.orientation.lock('landscape-primary').catch(() => {});
                    }
                }
            } catch (_) {}
            if (typeof window.azimuteGeoInvalidate === 'function') setTimeout(window.azimuteGeoInvalidate, 120);
            return next;
        };

        function syncUnifiedBackButton(viewId) {
            if (window.AzNav && typeof window.AzNav.syncBackButtonUi === 'function') {
                window.AzNav.syncBackButtonUi();
            }
            const show = Boolean(window.AzNav && window.AzNav.isSubfolderView && window.AzNav.isSubfolderView(viewId) && viewId !== 'gps');
            document.body.classList.toggle('az-subview-has-back', show);
        }

        function showView(viewId, opts) {
            if (viewId === 'unidades') viewId = 'regioes';
            const prevViewId = window.azimuteCurrentViewId || azimuteCurrentViewId || 'home';
            if (viewId && viewId !== prevViewId) {
                if (!Array.isArray(window._azViewHistory)) window._azViewHistory = [prevViewId];
                if (window._azViewHistory[window._azViewHistory.length - 1] !== viewId) {
                    window._azViewHistory.push(viewId);
                    if (window._azViewHistory.length > 12) window._azViewHistory.shift();
                }
            }
            azimuteCurrentViewId = viewId;
            window.azimuteCurrentViewId = viewId;
            if (window.AzNav && typeof window.AzNav.navigateTo === 'function') {
                window.AzNav.navigateTo(viewId, Object.assign({}, opts || {}, { skipShowView: true }));
            }
            syncUnifiedBackButton(viewId);
            if (viewId !== 'gps') {
                document.body.classList.remove('az-map-expanded', 'az-map-fullscreen', 'az-map-interacting', 'az-gps-scrolled-down');
                const expBtn = document.getElementById('azExpandMapScreenBtn');
                if (expBtn) {
                    if (typeof window.azSyncExpandMapButtonUi === 'function') window.azSyncExpandMapButtonUi(expBtn, false);
                    else expBtn.classList.remove('is-active');
                }
                const topShell = document.getElementById('azTopHudShell');
                const topSlot = document.getElementById('azTopHudSlot');
                if (topShell && topSlot && topShell.parentElement !== topSlot) topSlot.appendChild(topShell);
            } else {
                document.body.classList.add('az-map-fullscreen');
                if (typeof window.azSyncExpandedViewportVars === 'function') window.azSyncExpandedViewportVars();
            }
            document.body.classList.remove('kb-landscape-active');
            if (window.AzTacticalKeyboard && typeof window.AzTacticalKeyboard.close === 'function') {
                window.AzTacticalKeyboard.close(false);
            }
            document.documentElement.style.overflowY = '';
            document.body.style.overflowY = '';
            document.documentElement.style.touchAction = '';
            document.body.style.touchAction = '';
            if (viewId !== 'gps') {
                window.scrollTo(0, 0);
            }
            if (viewId === 'gps' && window.azimuteGeoInvalidate) window.azimuteGeoInvalidate();
            if (typeof window.azimuteCloseSidebarTooltip === 'function') window.azimuteCloseSidebarTooltip();
            if (viewId !== 'gps' && typeof window.azimuteHideDroneUiOnTabLeave === 'function') window.azimuteHideDroneUiOnTabLeave();
            if (viewId !== 'saude' && typeof window.azStopAllAphMetronomes === 'function') window.azStopAllAphMetronomes();
            if (viewId === 'rpas' && typeof window.renderRpasFleetSelector !== 'function' && typeof window.azimuteLoadDronesModule === 'function') { window.azimuteLoadDronesModule().then(function(){ if (typeof window.renderRpasFleetSelector === 'function') window.renderRpasFleetSelector(); }); }
            // No Modo GRID (e geral), exibe os blocos superiores de Telemetria, Orientação e Copiar QTH (#gridModeTacticalCockpit) SOMENTE na Tela Início ('home')
            syncGridCockpitVisibility(viewId);

            // Exibe o cabeçalho superior e a barra GPS/QTH/Pesquisa SOMENTE na Tela Início ('home'), respeitando as preferências de Ajustes
            const mainTopHdr = document.getElementById('mainTopHeader');
            const topStatusBar = document.getElementById('operationalStatusBar');
            const searchContainer = null;
            document.body.classList.toggle('has-home-header', viewId === 'home');
            if (!document.body.classList.contains('pwa-standalone') && ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true)) {
                document.body.classList.add('pwa-standalone');
            }
            if (viewId === 'home') {
                if (mainTopHdr) {
                    mainTopHdr.classList.remove('hidden');
                    mainTopHdr.style.removeProperty('display');
                }
                if (typeof window.applyAzimuteUiSettings === 'function') {
                    window.applyAzimuteUiSettings();
                } else {
                    if (topStatusBar) { topStatusBar.classList.remove('hidden'); topStatusBar.style.removeProperty('display'); }
                    if (searchContainer) { searchContainer.classList.remove('hidden'); searchContainer.style.removeProperty('display'); }
                }
            } else {
                if (mainTopHdr) {
                    mainTopHdr.classList.add('hidden');
                    mainTopHdr.style.setProperty('display', 'none', 'important');
                }
                if (topStatusBar) {
                    topStatusBar.classList.add('hidden');
                    topStatusBar.style.setProperty('display', 'none', 'important');
                }
                if (searchContainer) {
                    searchContainer.classList.add('hidden');
                    searchContainer.style.setProperty('display', 'none', 'important');
                }
            }
            const views = ['home', 'nexo', 'regioes', 'rpm1', 'rpm2', 'rpm3', 'especializadas', 'estadios', 'rpas', 'atalhos', 'alvos', 'saude', 'skeleton', '18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm', 'gps', 'configuracoes'];
            views.forEach(v => {
                const el = document.getElementById(`view-${v}`);
                if (el) {
                    el.classList.add('hidden');
                    el.classList.remove('azimute-active-view', 'app-screen-animate');
                    el.style.setProperty('display', 'none', 'important');
                }
            });

            // Fecha subpáginas/modais flutuantes e dialogs ao trocar de aba principal
            ['geoDetailsCard', 'geoConnectivitySubpage', 'offlineAphProtocolModal', 'viaturasManutencaoSubpage', 'gridQuickWeatherModal', 'networkBattalionModal', 'prioritySosModal', 'qcodeModal'].forEach(mId => {
                const mEl = document.getElementById(mId);
                if (mEl) mEl.classList.add('hidden');
            });
            ['azTeamCommsModal', 'azMapSearchOverlay', 'azPinEditorModal', 'azMateInspectModal', 'azRadioConvModal', 'azPhotoViewerModal', 'azWheelConfigModal'].forEach(mId => {
                const mEl = document.getElementById(mId);
                if (mEl) mEl.classList.remove('is-open');
            });
            const waMod = document.getElementById('azWhatsappGroupModal');
            if (waMod && waMod.style.display === 'flex') waMod.style.display = 'none';
            if (typeof window.closePrimePostosDirectory === 'function') {
                try { window.closePrimePostosDirectory(); } catch (_) {}
            }
            const aprsMod = document.getElementById('azRedeAprsModal');
            if (aprsMod) aprsMod.style.display = 'none';
            const svMod = document.getElementById('azStreetView360Modal');
            if (svMod) {
                svMod.classList.remove('is-open');
                svMod.style.display = 'none';
                if (document.body) document.body.classList.remove('az-sv360-open');
            }
            if (window.AzHybridSearch && typeof window.AzHybridSearch.clearActiveDestination === 'function') {
                try { window.AzHybridSearch.clearActiveDestination(); } catch (_) {}
            }
            if (viewId === 'regioes') {
                document.querySelectorAll('#view-regioes [data-region-box]').forEach(box => {
                    const b = box.querySelector('[data-region-body]');
                    const i = box.querySelector('[data-region-ico]');
                    if (b) b.classList.add('hidden');
                    if (i) i.style.transform = 'rotate(0deg)';
                });
            }
            if (window.AzExternalViewer) {
                try { window.AzExternalViewer.closeAnyModalOnBack(); } catch (_) {}
            }
            if (window.AzPhotoNumbers && typeof window.AzPhotoNumbers.closeModal === 'function') {
                try { window.AzPhotoNumbers.closeModal(); } catch (_) {}
            }
            if (window.AzQualificacao && typeof window.AzQualificacao.closeModal === 'function') {
                try { window.AzQualificacao.closeModal(); } catch (_) {}
            }
            if (window.AzAlvos && typeof window.AzAlvos.closeDossierModal === 'function') {
                try { window.AzAlvos.closeDossierModal(); } catch (_) {}
            }
            if (window.AzAphAssist && typeof window.AzAphAssist.closeCamera === 'function') {
                try { window.AzAphAssist.closeCamera(); } catch (_) {}
            }
            ['azNexoModal', 'azDeslocamentoModal', 'azQrSyncDialog', 'azLockQthDialog', 'azDroneBroadcastDialog', 'azStadiumFullscreenModal'].forEach(dId => {
                const dEl = document.getElementById(dId);
                if (dEl && dEl.open && typeof dEl.close === 'function') dEl.close();
            });

            // Garante que o HUD de GPS apareça exclusivamente na aba 'gps'
            const gpsHud = document.getElementById('azimuteLiveGpsHud');
            if (gpsHud) {
                if (viewId === 'gps') {
                    gpsHud.classList.remove('hidden');
                    // Mantém TODAS as caixas de Mapa fechadas por padrão ao abrir a aba
                    const geoBody = document.getElementById('azGeoDrawerBody');
                    const geoBtn = document.getElementById('azGeoDrawerToggle');
                    const geoArr = document.getElementById('azGeoDrawerArrow');
                    if (geoBody && !document.body.classList.contains('az-map-expanded')) {
                        geoBody.classList.remove('is-open');
                        if (geoBtn) geoBtn.setAttribute('aria-expanded', 'false');
                        if (geoArr) geoArr.textContent = 'ABRIR +';
                    }
                    if (typeof window.toggleGeoWeatherBox === 'function') window.toggleGeoWeatherBox(false);
                    if (typeof window.toggleGeoConnectivityBox === 'function') window.toggleGeoConnectivityBox(false);
                    if (typeof window.toggleGpsClosestHospitalBox === 'function') window.toggleGpsClosestHospitalBox(false);
                    if (typeof window.toggleDigitalCompassBox === 'function') window.toggleDigitalCompassBox(false);
                    if (typeof window.toggleOfflineMapsGuideBox === 'function') window.toggleOfflineMapsGuideBox(false);
                    if (typeof window.azScheduleAutoSectorPrecache === 'function') window.azScheduleAutoSectorPrecache();
                } else {
                    gpsHud.classList.add('hidden');
                }
            }

            if (viewId === 'regioes' || viewId === 'rpm1' || viewId === 'rpm2' || viewId === 'rpm3' || viewId === 'especializadas') {
                window._azLastUnitListView = viewId;
                if (viewId === 'regioes') {
                    const rmbhBody = document.getElementById('rmbhUnitsBody');
                    const rmbhChev = document.getElementById('rmbhChevron');
                    if (rmbhBody) rmbhBody.classList.add('hidden');
                    if (rmbhChev) rmbhChev.style.transform = 'rotate(0deg)';
                }
                if (viewId === 'rpm1' && typeof window.azSyncRpm1BattalionCards === 'function') {
                    window.azSyncRpm1BattalionCards();
                }
            }
            if (viewId === 'saude') {
                const closeAllAphBoxes = function() {
                    if (typeof window.toggleAphProntuarioBox === 'function') window.toggleAphProntuarioBox(false);
                    if (typeof window.toggleAphTacticalAssistBox === 'function') window.toggleAphTacticalAssistBox(false);
                    if (typeof window.toggleSaudeSmartHospitalBox === 'function') window.toggleSaudeSmartHospitalBox(false);
                    if (typeof window.toggleOfflineAphGuideBox === 'function') window.toggleOfflineAphGuideBox(false);
                    if (typeof window.toggleAphMarchProtocolBox === 'function') window.toggleAphMarchProtocolBox(false);
                    if (window.AzAphAssist && typeof window.AzAphAssist.collapseMarchSteps === 'function') window.AzAphAssist.collapseMarchSteps();
                    if (typeof window.toggleRcpMetronomeModuleBox === 'function') window.toggleRcpMetronomeModuleBox(false);
                    if (typeof window.toggleSaudeAssistantIaBox === 'function') window.toggleSaudeAssistantIaBox(false);
                    if (typeof window.toggleSaudeHospitalNetworkListBox === 'function') window.toggleSaudeHospitalNetworkListBox(false);
                };
                if (!window.__azAphOfflineLoaded && typeof window.azimuteLoadAphModule === 'function') {
                    window.azimuteLoadAphModule().then(() => {
                        closeAllAphBoxes();
                        if (window.__azOpenSaudeHospitalOnLoad) { window.__azOpenSaudeHospitalOnLoad = false; if (typeof window.toggleSaudeHospitalNetworkListBox === 'function') window.toggleSaudeHospitalNetworkListBox(true); }
                        if (window.AzAuth && typeof window.AzAuth.renderAphEfetivoHealthCards === 'function') {
                            window.AzAuth.renderAphEfetivoHealthCards();
                        }
                    });
                } else {
                    closeAllAphBoxes();
                    if (window.__azOpenSaudeHospitalOnLoad) { window.__azOpenSaudeHospitalOnLoad = false; if (typeof window.toggleSaudeHospitalNetworkListBox === 'function') window.toggleSaudeHospitalNetworkListBox(true); }
                    if (window.AzAuth && typeof window.AzAuth.renderAphEfetivoHealthCards === 'function') {
                        window.AzAuth.renderAphEfetivoHealthCards();
                    }
                }
            } else if (viewId === 'rpas') {
                if (typeof window.renderRpasFleetSelector === 'function') window.renderRpasFleetSelector();
                if (typeof window.toggleRpasFleetSelectorBox === 'function') window.toggleRpasFleetSelectorBox(false);
                if (typeof window.toggleRpasSpecsDetailsSubtab === 'function') window.toggleRpasSpecsDetailsSubtab(false);
                if (typeof window.toggleRpasAircraftDataBox === 'function') window.toggleRpasAircraftDataBox(false);
                if (typeof window.toggleRpasFlightParamsBox === 'function') window.toggleRpasFlightParamsBox(false);
                if (typeof window.toggleRpasChecklistBox === 'function') window.toggleRpasChecklistBox(false);
                if (typeof window.toggleRpasDjiM3eBox === 'function') window.toggleRpasDjiM3eBox(false);
                if (typeof window.toggleRpasSim3dBox === 'function') window.toggleRpasSim3dBox(false);
                if (typeof window.toggleRpasPilotMaterialsBox === 'function') window.toggleRpasPilotMaterialsBox(false);
            } else if (viewId === 'alvos') {
                if (window.AzAlvos && typeof window.AzAlvos.renderAlvosView === 'function') window.AzAlvos.renderAlvosView();
            } else if (viewId === 'configuracoes') {
                if (typeof window.closeAllAjustesSectionBoxes === 'function') window.closeAllAjustesSectionBoxes();
                if (typeof window.syncAjustesInputsFromStorage === 'function') window.syncAjustesInputsFromStorage();
                if (typeof window.renderFooterButtonsCustomizerList === 'function') window.renderFooterButtonsCustomizerList();
                if (typeof renderQuickAccessCustomizerList === 'function') renderQuickAccessCustomizerList();
                if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
            }

            const target = document.getElementById(`view-${viewId}`);
            if (target && target.getAttribute('data-lazy-view') === '1' && typeof window.azimuteLoadViewModule === 'function') {
                window.azimuteLoadViewModule(viewId).then(() => {
                    if (viewId === 'configuracoes') {
                        if (typeof window.azSyncPerfUi === 'function') window.azSyncPerfUi();
                        if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                        if (typeof window.syncAjustesInputsFromStorage === 'function') window.syncAjustesInputsFromStorage();
                        if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') window.AzOperatorAccount.syncAccountUiAll();
                        if (window.AzShakeAction && typeof window.AzShakeAction.syncUi === 'function') window.AzShakeAction.syncUi();
                        if (window.AzVoiceTactical && typeof window.AzVoiceTactical.syncVoiceCloneUi === 'function') window.AzVoiceTactical.syncVoiceCloneUi();
                        if (window.AzAuth && typeof window.AzAuth.syncUi === 'function') window.AzAuth.syncUi();
                        if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.syncUiBadges === 'function') window.AzAudioRouteGuard.syncUiBadges();
                        if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                    }
                    if (window.azimuteCurrentViewId !== viewId) return;
                    if (['18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm'].includes(viewId) && typeof window.switchBattalionTab === 'function') window.switchBattalionTab(viewId.replace('bpm', ''), 'cias');
                    else if (viewId === '18bpm' && typeof switch18Tab === 'function') switch18Tab('cias');
                    else if (viewId === '34bpm' && typeof switch34Tab === 'function') switch34Tab('cias');
                    else if (viewId === '5bpm' && typeof switch5Tab === 'function') switch5Tab('cias');
                    else if (viewId === 'rpm1' && typeof window.azSyncRpm1BattalionCards === 'function') window.azSyncRpm1BattalionCards();
                    else if (viewId === 'estadios' && typeof backToEstadiosLobby === 'function') backToEstadiosLobby();
                }).catch(() => {});
            }
            if (target) {
                target.classList.remove('hidden');
                target.classList.add('azimute-active-view');
                target.style.setProperty('display', 'block', 'important');
                void target.offsetWidth;
                if (viewId !== 'gps') target.classList.add('app-screen-animate');
                if (viewId === 'gps') {
                    document.body.classList.add('az-map-fullscreen');
                    if (typeof window.azSyncExpandedViewportVars === 'function') window.azSyncExpandedViewportVars();
                    if (window.AzTac && typeof window.AzTac.updateHud === 'function') window.AzTac.updateHud();
                }
                if (typeof lucide !== 'undefined' && typeof lucide.createIcons === 'function') {
                    try { lucide.createIcons({ root: target }); } catch (_) {}
                }
            }
            if (viewId === 'gps' && typeof initAzimuteGeo === 'function') {
                setTimeout(function () {
                    document.body.classList.add('az-map-fullscreen');
                    if (typeof window.azSyncExpandedViewportVars === 'function') window.azSyncExpandedViewportVars();
                    initAzimuteGeo();
                    if (typeof window.azimuteGeoInvalidate === 'function') window.azimuteGeoInvalidate();
                    if (window.azGeoMap && typeof window.azGeoMap.resize === 'function') { try { window.azGeoMap.resize(); window.azGeoMap.triggerRepaint(); } catch (_) {} }
                    setTimeout(function () { if (window.azGeoMap && typeof window.azGeoMap.resize === 'function') { try { window.azGeoMap.resize(); window.azGeoMap.triggerRepaint(); } catch (_) {} } }, 220);
                    ['azGeoLayersBox', 'azGeoMunBox', 'azGeoCfgBox', 'azGeoRouteBox'].forEach(function (bid) {
                        const bx = document.getElementById(bid);
                        if (bx) bx.classList.remove('is-open');
                    });
                    const gm = window.azGeoMap;
                    if (gm) {
                        try {
                            const tacInst = window.AzTac && window.AzTac.tac;
                            const drawLocked = Boolean(tacInst && (tacInst.drawActive || tacInst.eraserActive || tacInst.mapLocked));
                            if (!drawLocked) {
                                if (gm.dragPan && typeof gm.dragPan.isEnabled === 'function' && !gm.dragPan.isEnabled()) gm.dragPan.enable();
                                if (gm.scrollZoom && typeof gm.scrollZoom.isEnabled === 'function' && !gm.scrollZoom.isEnabled()) gm.scrollZoom.enable();
                                if (gm.touchZoomRotate && typeof gm.touchZoomRotate.isEnabled === 'function' && !gm.touchZoomRotate.isEnabled()) gm.touchZoomRotate.enable();
                            }
                            if (window.AzTac && typeof window.AzTac.syncAllMapsToolLocks === 'function') {
                                window.AzTac.syncAllMapsToolLocks();
                            }
                        } catch (_) {}
                    }
                    const tPos = window.azimuteTacState && window.azimuteTacState.myPos;
                    const latC = (tPos && typeof tPos.lat === 'number') ? tPos.lat : (typeof azimuteLastGeoLat === 'number' ? azimuteLastGeoLat : null);
                    const lngC = (tPos && typeof tPos.lng === 'number') ? tPos.lng : (typeof azimuteLastGeoLon === 'number' ? azimuteLastGeoLon : null);
                    if (gm && !gm._azInitialCentered && latC !== null && lngC !== null && typeof gm.jumpTo === 'function') {
                        gm._azInitialCentered = true;
                        gm.jumpTo({ center: [lngC, latC], zoom: Math.max(gm.getZoom ? gm.getZoom() : 14, 15.2) });
                    }
                }, 30);
            }

            const isRegiaoSub = ['regioes', 'estadios', 'rpm1', 'rpm2', 'rpm3', '18bpm', '34bpm', '5bpm', '1bpm', '16bpm', '41bpm', '49bpm', 'skeleton', 'especializadas'].includes(viewId);

            // Atualiza as 7 Abas Restauradas no Menu Inferior
            const activeCorridor = (window.AzNav && typeof window.AzNav.getCorridorForView === 'function')
                ? window.AzNav.getCorridorForView(viewId)
                : (isRegiaoSub ? 'regioes' : (viewId === 'alvos' || viewId === 'rpas' || viewId === 'atalhos' ? 'atalhos' : (viewId === 'nomad' ? 'nexo' : viewId)));
            ['home', 'regioes', 'gps', 'saude', 'nexo', 'atalhos', 'configuracoes', 'rede'].forEach(id => {
                const bBtn = document.getElementById(`bnav-${id}`);
                if (!bBtn) return;
                const isActive = (id === activeCorridor);
                if (isActive) {
                    bBtn.classList.add('bnav-active');
                } else {
                    bBtn.classList.remove('bnav-active');
                }
            });

            const activeBadge = document.getElementById('activeUnitBadge');
            const activeName = document.getElementById('activeUnitName');

            if (viewId === 'home') {
                if (activeBadge) activeBadge.classList.add('hidden');
            } else if (viewId === 'nexo') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'NOMAD • Copiloto';
                if (typeof window.azRefreshNexoCentralView === 'function') window.azRefreshNexoCentralView();
            } else if (viewId === 'rede') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'REDE / MENSAGENS';
                if (window.AzRedeMensagens && typeof window.AzRedeMensagens.onShowView === 'function') {
                    window.AzRedeMensagens.onShowView();
                }
            } else if (isRegiaoSub) {
                if (viewId === '18bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '18º BPM (Contagem)';
                    if (typeof switch18Tab === 'function') switch18Tab('cias');
                } else if (viewId === '34bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '34º BPM (Noroeste / Pampulha)';
                    if (typeof switch34Tab === 'function') switch34Tab('cias');
                } else if (viewId === '5bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '5º BPM (Gameleira / Oeste)';
                    if (typeof switch5Tab === 'function') switch5Tab('cias');
                } else if (viewId === '1bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '1º BPM (Centro / Sta. Efigênia)';
                    if (typeof switch1Tab === 'function') switch1Tab('cias');
                } else if (viewId === '41bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '41º BPM (Barreiro)';
                    if (typeof switch41Tab === 'function') switch41Tab('cias');
                } else if (viewId === '49bpm') {
                    if (activeBadge) activeBadge.classList.remove('hidden');
                    if (activeName) activeName.textContent = '49º BPM (Venda Nova / Pampulha)';
                    if (typeof switch49Tab === 'function') switch49Tab('cias');
                } else {
                    if (activeBadge) activeBadge.classList.add('hidden');
                }
            } else if (viewId === 'saude') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'APH';
            } else if (viewId === 'gps') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'Mapa';
                if (window.azimuteGeoInvalidate) setTimeout(window.azimuteGeoInvalidate, 80);
            } else if (viewId === 'estadios') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'Estádios';
                backToEstadiosLobby();
            } else if (viewId === 'rpas') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'Drones / RPAS';
                if (typeof window.toggleRpasFlightParamsBox === 'function') window.toggleRpasFlightParamsBox(false);
                if (typeof window.toggleRpasChecklistBox === 'function') window.toggleRpasChecklistBox(false);
                if (typeof window.toggleRpasAircraftDataBox === 'function') window.toggleRpasAircraftDataBox(false);
            } else if (viewId === 'atalhos') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'Funções';
                const alvosBody = document.getElementById('boxAtalhosAlvosBody');
                const alvosIco = document.getElementById('icoAtalhosAlvos');
                if (alvosBody) alvosBody.classList.add('hidden');
                if (alvosIco) alvosIco.style.transform = 'rotate(0deg)';
                if (typeof window.toggleAtalhosModuleBox === 'function') {
                    window.toggleAtalhosModuleBox('safety', false);
                    window.toggleAtalhosModuleBox('account', false);
                }
                if (typeof window.toggleApoioCategoryBox === 'function') {
                    window.toggleApoioCategoryBox('abordagem', false);
                    window.toggleApoioCategoryBox('registro', false);
                    window.toggleApoioCategoryBox('gestao', false);
                    window.toggleApoioCategoryBox('viaturas', false);
                }
                if (typeof window.toggleApoioQcodeInnerBox === 'function') {
                    window.toggleApoioQcodeInnerBox(false);
                }
                if (typeof window.syncAjustesInputsFromStorage === 'function') {
                    window.syncAjustesInputsFromStorage();
                }
            } else if (viewId === 'alvos') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'ALVOS • Turno';
                if (window.AzAlvos && typeof window.AzAlvos.renderAlvosView === 'function') window.AzAlvos.renderAlvosView();
            } else if (viewId === 'configuracoes') {
                if (activeBadge) activeBadge.classList.remove('hidden');
                if (activeName) activeName.textContent = 'Ajustes';
                if (typeof window.syncAjustesInputsFromStorage === 'function') {
                    window.syncAjustesInputsFromStorage();
                }
                if (typeof window.renderFooterButtonsCustomizerList === 'function') {
                    window.renderFooterButtonsCustomizerList();
                }
                if (typeof renderQuickAccessCustomizerList === 'function') {
                    renderQuickAccessCustomizerList();
                }
                if (typeof window.azSyncSystemUiPreferences === 'function') window.azSyncSystemUiPreferences();
                if (window.AzAuth && typeof window.AzAuth.syncUi === 'function') window.AzAuth.syncUi();
                if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.syncUiBadges === 'function') window.AzAudioRouteGuard.syncUiBadges();
                if (window.AzNotificationHub && typeof window.AzNotificationHub.syncUiStatus === 'function') window.AzNotificationHub.syncUiStatus();
                if (typeof lucide !== 'undefined') lucide.createIcons();
            }

            // Atualiza estado visual dos itens na Sidebar do Modo PC (#pcSidebar) - Escuro e sóbrio com linha fina dourada/cáqui
            const pcItems = ['home', 'nexo', 'saude', 'rpas', 'atalhos', 'gps', 'configuracoes'];
            pcItems.forEach(id => {
                const btn = document.getElementById(`pcsb-btn-${id}`);
                if (!btn) return;
                if (id === viewId) {
                    btn.className = 'pc-sb-item w-full px-3 py-2.5 rounded-xl bg-pmmg-card text-pmmg-khaki border border-pmmg-gold font-extrabold flex items-center gap-3 transition-all';
                } else {
                    btn.className = 'pc-sb-item w-full px-3 py-2.5 rounded-xl bg-pmmg-dark hover:bg-pmmg-card text-gray-300 border border-pmmg-border font-bold flex items-center gap-3 transition-all';
                }
            });

            const grpRegioes = document.getElementById('pcsb-group-regioes');
            const subRpm1 = document.getElementById('pcsb-sub-rpm1');
            const subRpm2 = document.getElementById('pcsb-sub-rpm2');
            const subEsp = document.getElementById('pcsb-sub-especializadas');
            const subEst = document.getElementById('pcsb-sub-estadios');

            if (grpRegioes) {
                grpRegioes.className = isRegiaoSub
                    ? 'flex items-center rounded-xl bg-pmmg-card border border-pmmg-gold overflow-hidden transition-all'
                    : 'flex items-center rounded-xl bg-pmmg-dark border border-pmmg-border overflow-hidden transition-all';
            }
            if (subRpm1) {
                subRpm1.className = ['rpm1', '16bpm', '34bpm', '5bpm', '1bpm', '41bpm', '49bpm'].includes(viewId)
                    ? 'flex-1 px-2.5 py-2 text-left text-[12px] font-extrabold text-pmmg-khaki flex items-center gap-2 truncate'
                    : 'flex-1 px-2.5 py-2 text-left text-[12px] font-bold text-gray-300 hover:text-pmmg-khaki flex items-center gap-2 truncate';
            }
            if (subRpm2) {
                subRpm2.className = (viewId === 'rpm2' || viewId === '18bpm')
                    ? 'flex-1 px-2.5 py-2 text-left text-[12px] font-extrabold text-pmmg-gold flex items-center gap-2 truncate'
                    : 'flex-1 px-2.5 py-2 text-left text-[12px] font-bold text-gray-300 hover:text-pmmg-gold flex items-center gap-2 truncate';
            }
            if (subEsp) {
                subEsp.className = (viewId === 'especializadas')
                    ? 'w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-pmmg-card border border-pmmg-gold text-left text-[12px] font-extrabold text-pmmg-khaki flex items-center gap-2 transition-all'
                    : 'w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-[#0D0D0D] border border-pmmg-border hover:border-pmmg-khaki text-left text-[12px] font-bold text-gray-300 hover:text-pmmg-khaki flex items-center gap-2 transition-all';
            }
            if (subEst) {
                subEst.className = (viewId === 'estadios')
                    ? 'w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-pmmg-card border border-pmmg-gold text-left text-[12px] font-extrabold text-pmmg-khaki flex items-center gap-2 transition-all'
                    : 'w-full min-h-[44px] px-2.5 py-2 rounded-lg bg-[#0D0D0D] border border-pmmg-border hover:border-pmmg-khaki text-left text-[12px] font-bold text-gray-300 hover:text-pmmg-khaki flex items-center gap-2 transition-all';
            }

            const sbActiveUnit = document.getElementById('pcSidebarActiveUnit');
            if (sbActiveUnit) {
                sbActiveUnit.textContent = (activeName && !activeBadge?.classList.contains('hidden')) ? activeName.textContent : 'Painel Geral';
            }

            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (window.AzNexoOrchestrator && typeof window.AzNexoOrchestrator.syncCopilotWidgetUi === 'function') {
                window.AzNexoOrchestrator.syncCopilotWidgetUi();
            }
            if (window.AzTac && typeof window.AzTac.syncSinglePttMode === 'function') {
                window.AzTac.syncSinglePttMode();
            }
            try {
                if (!window._azPopNavigating && window.history && typeof window.history.pushState === 'function' && window._azLastHistView !== viewId) {
                    window._azLastHistView = viewId;
                    window.history.pushState({ azView: viewId }, '', '#v-' + viewId);
                }
            } catch (_) {}
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        window.azHandleAndroidBack = function() {
            if (window.AzNav && typeof window.AzNav.handleBack === 'function') {
                // Delegates open drawers/modals first while preserving specific runtime closers below
            }
            const closeSelectors = [
                { id: 'azFloatingUndoRedoBar', cls: 'is-open' },
                { id: 'azTeamCommsModal', cls: 'is-open' },
                { id: 'azMapSearchOverlay', cls: 'is-open' },
                { id: 'azPinEditorModal', cls: 'is-open' },
                { id: 'azMateInspectModal', cls: 'is-open' },
                { id: 'azRadioConvModal', cls: 'is-open' },
                { id: 'azPhotoViewerModal', cls: 'is-open' },
                { id: 'azWheelConfigModal', cls: 'is-open' },
                { id: 'azAtakRightDock', cls: 'is-open', fn: function() { if (window.AzTac && window.AzTac._hooks && window.AzTac._hooks.closeDock) window.AzTac._hooks.closeDock(); } }
            ];
            for (let i = 0; i < closeSelectors.length; i++) {
                const s = closeSelectors[i];
                const el = document.getElementById(s.id);
                if (el && el.classList.contains(s.cls)) {
                    if (s.fn) s.fn(); else el.classList.remove(s.cls);
                    return true;
                }
            }
            const waModal = document.getElementById('azWhatsappGroupModal');
            if (waModal && waModal.style.display === 'flex') {
                const closeWa = document.getElementById('azCloseWaGroupBtn');
                if (closeWa) closeWa.click(); else waModal.style.display = 'none';
                return true;
            }
            if (window.AzOperatorAccount && typeof window.AzOperatorAccount.closeAnyModalOnBack === 'function' && window.AzOperatorAccount.closeAnyModalOnBack()) {
                return true;
            }
            const bigQthModal = document.getElementById('azBigQthModal');
            if (bigQthModal && bigQthModal.style.display === 'flex' && window.AzSafety && typeof window.AzSafety.closeEnlargedQthOverlay === 'function') {
                window.AzSafety.closeEnlargedQthOverlay();
                return true;
            }
            const stealthRecModal = document.getElementById('azStealthRecListModal');
            if (stealthRecModal && stealthRecModal.style.display === 'flex') {
                stealthRecModal.style.display = 'none';
                return true;
            }
            if (window.AzExternalViewer && typeof window.AzExternalViewer.closeAnyModalOnBack === 'function' && window.AzExternalViewer.closeAnyModalOnBack()) {
                return true;
            }
            if (window.AzPhotoNumbers && typeof window.AzPhotoNumbers.closeModal === 'function' && window.AzPhotoNumbers.closeModal()) {
                return true;
            }
            const dialogIds = ['azNexoModal', 'azDeslocamentoModal', 'azQrSyncDialog', 'azLockQthDialog', 'azDroneBroadcastDialog', 'azStadiumFullscreenModal'];
            for (let i = 0; i < dialogIds.length; i++) {
                const dlg = document.getElementById(dialogIds[i]);
                if (dlg && dlg.open && typeof dlg.close === 'function') {
                    dlg.close();
                    return true;
                }
            }
            const hiddenModals = [
                { id: 'geoConnectivitySubpage', fn: 'closeGeoConnectivitySubpage' },
                { id: 'geoDetailsCard', fn: 'closeGeoWeatherSubpage' },
                { id: 'offlineAphProtocolModal', fn: 'closeOfflineAphProtocol' },
                { id: 'viaturasManutencaoSubpage', fn: 'closeViaturasManutencaoSubpage' },
                { id: 'gridQuickWeatherModal', fn: 'closeGridQuickWeatherModal' },
                { id: 'networkBattalionModal', fn: 'closeCurrentNetworkBattalionModal' },
                { id: 'prioritySosModal', fn: 'closePrioritySosModal' },
                { id: 'qcodeModal', fn: 'toggleQCodeModal' }
            ];
            for (let i = 0; i < hiddenModals.length; i++) {
                const m = document.getElementById(hiddenModals[i].id);
                if (m && !m.classList.contains('hidden')) {
                    if (typeof window[hiddenModals[i].fn] === 'function') window[hiddenModals[i].fn]();
                    else m.classList.add('hidden');
                    return true;
                }
            }
            if (document.body.classList.contains('az-map-expanded')) {
                const expBtn = document.getElementById('azExpandMapScreenBtn');
                if (expBtn) expBtn.click();
                else document.body.classList.remove('az-map-expanded');
                return true;
            }
            if (azimuteCurrentViewId && azimuteCurrentViewId !== 'home') {
                if (window.AzNav && typeof window.AzNav.handleBack === 'function' && window.AzNav.handleBack()) {
                    return true;
                }
                const isBpmView = ['18bpm', '34bpm', '5bpm', '1bpm', '41bpm', '49bpm', 'skeleton'].includes(azimuteCurrentViewId);
                const isUnitBranch = ['rpm1', 'rpm2', 'rpm3', 'especializadas', 'estadios'].includes(azimuteCurrentViewId);
                const backTarget = isBpmView ? (window._azLastUnitListView || 'regioes') : (isUnitBranch ? 'regioes' : 'home');
                window._azPopNavigating = true;
                try {
                    showView(backTarget);
                } finally {
                    window._azPopNavigating = false;
                }
                return true;
            }
            return false;
        };
        window.addEventListener('popstate', function(ev) {
            if (window.azHandleAndroidBack && window.azHandleAndroidBack()) return;
            if (ev && ev.state && ev.state.azView && ev.state.azView !== azimuteCurrentViewId) {
                window._azPopNavigating = true;
                try { showView(ev.state.azView); } finally { window._azPopNavigating = false; }
            }
        });
        document.addEventListener('DOMContentLoaded', function() {
            document.querySelectorAll('dialog.az-native-dialog').forEach(function(dlg) {
                if (dlg._azBackdropBound) return;
                dlg._azBackdropBound = true;
                dlg.addEventListener('click', function(ev) {
                    if (ev.target === dlg && typeof dlg.close === 'function') dlg.close();
                });
            });
        });

        // FUNÇÕES DE CONTROLE DO MENU LATERAL RETRÁTIL (MODO PC) E ACORDEÃO DE SUBPASTAS
        window.togglePcSidebarCollapse = function() {
            const body = document.body;
            body.classList.remove('pc-sidebar-closed');
            body.classList.toggle('pc-sidebar-collapsed');
            const isCollapsed = body.classList.contains('pc-sidebar-collapsed');
            const icon = document.getElementById('iconPcSidebarToggle');
            const txt = document.getElementById('txtPcSidebarToggle');
            if (icon) {
                icon.setAttribute('data-lucide', isCollapsed ? 'panel-left-open' : 'panel-left-close');
            }
            if (txt) {
                txt.textContent = isCollapsed ? 'Expandir' : 'Recolher';
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.closePcSidebarCompletely = function() {
            const body = document.body;
            body.classList.remove('pc-sidebar-collapsed');
            body.classList.add('pc-sidebar-closed');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.openPcSidebarCompletely = function() {
            const body = document.body;
            body.classList.remove('pc-sidebar-closed', 'pc-sidebar-collapsed');
            const icon = document.getElementById('iconPcSidebarToggle');
            const txt = document.getElementById('txtPcSidebarToggle');
            if (icon) icon.setAttribute('data-lucide', 'panel-left-close');
            if (txt) txt.textContent = 'Recolher';
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.togglePcRegioesAccordion = function(ev) {
            if (ev) ev.stopPropagation();
            if (document.body.classList.contains('pc-sidebar-collapsed')) {
                document.body.classList.remove('pc-sidebar-collapsed');
            }
            const sub = document.getElementById('pcsb-regioes-subfolders');
            const arrow = document.getElementById('pcsb-regioes-arrow');
            if (!sub) return;
            sub.classList.toggle('hidden');
            if (arrow) {
                arrow.style.transform = sub.classList.contains('hidden') ? 'rotate(-90deg)' : 'rotate(0deg)';
            }
        };

        window.handlePcSidebarRegioesClick = function() {
            if (document.body.classList.contains('pc-sidebar-collapsed')) {
                document.body.classList.remove('pc-sidebar-collapsed');
            }
            const sub = document.getElementById('pcsb-regioes-subfolders');
            const arrow = document.getElementById('pcsb-regioes-arrow');
            if (sub && sub.classList.contains('hidden')) {
                sub.classList.remove('hidden');
                if (arrow) arrow.style.transform = 'rotate(0deg)';
            }
            showView('regioes');
        };

        window.togglePcSubfolderUnits = function(rpmKey, ev) {
            if (ev) ev.stopPropagation();
            const listEl = document.getElementById(`pcsb-units-${rpmKey}`);
            const arrowEl = document.getElementById(`pcsb-arrow-${rpmKey}`);
            if (!listEl) return;
            listEl.classList.toggle('hidden');
            if (arrowEl) {
                arrowEl.style.transform = listEl.classList.contains('hidden') ? 'rotate(0deg)' : 'rotate(90deg)';
            }
        };

        // ABRE O ESTÁDIO EM UMA NOVA TELA (COMO NOS BATALHÕES) PARA NÃO PARECER ESTÁTICO NO CELULAR
        window.toggleStadiumCollapsibleBox = function(boxKey, forceOpen = null) {
            const box = document.getElementById('box-stag-' + boxKey);
            const lbl = document.getElementById('lbl-stag-' + boxKey);
            const ico = document.getElementById('ico-stag-' + boxKey);
            if (!box) return;
            const willOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (willOpen) {
                box.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
                if (ico) ico.style.transform = 'rotate(180deg)';
            } else {
                box.classList.add('hidden');
                if (lbl) lbl.textContent = 'Abrir';
                if (ico) ico.style.transform = 'rotate(0deg)';
            }
        };

        function closeAllStadiumInternalBoxes() {
            ['fluxo-mineirao', 'fluxo-arenamrv', 'fluxo-independencia'].forEach(k => {
                window.toggleStadiumCollapsibleBox(k, false);
            });
            ['min', 'mrv', 'ind'].forEach(prefix => {
                document.querySelectorAll(`.sub-${prefix}-content`).forEach(el => el.classList.add('hidden'));
                document.querySelectorAll(`.nav-${prefix}-tab`).forEach(el => {
                    el.className = `nav-${prefix}-tab px-4 py-2 rounded-lg bg-pmmg-dark text-gray-400 border border-pmmg-border hover:text-gray-200 font-medium flex items-center gap-1.5`;
                });
            });
        }

        function openStadiumScreen(stadiumId) {
            const lobby = document.getElementById('estadios-lobby-screen');
            const topbar = document.getElementById('estadios-detail-topbar');
            if (lobby) lobby.classList.add('hidden');
            if (topbar) topbar.classList.remove('hidden');

            document.querySelectorAll('.estadio-panel').forEach(el => {
                el.classList.add('hidden');
                el.classList.remove('app-screen-animate');
            });

            // Mantém o card Fluxo de Torcedores e todas as sub-abas fechados por padrão ao abrir o estádio
            closeAllStadiumInternalBoxes();

            const target = document.getElementById(`estadio-content-${stadiumId}`);
            if (target) {
                target.classList.remove('hidden');
                void target.offsetWidth;
                target.classList.add('app-screen-animate');
            }

            const pMin = document.getElementById('pill-estadio-mineirao');
            const pMrv = document.getElementById('pill-estadio-arenamrv');
            const pInd = document.getElementById('pill-estadio-independencia');
            if (pMin) pMin.className = stadiumId === 'mineirao' ? 'px-2.5 py-1.5 rounded-lg text-xs font-extrabold border border-pmmg-gold bg-pmmg-card text-pmmg-khaki shadow-sm' : 'px-2.5 py-1.5 rounded-lg text-xs font-medium border border-pmmg-border bg-pmmg-dark text-gray-400';
            if (pMrv) pMrv.className = stadiumId === 'arenamrv' ? 'px-2.5 py-1.5 rounded-lg text-xs font-extrabold border border-pmmg-gold bg-pmmg-card text-pmmg-khaki shadow-sm' : 'px-2.5 py-1.5 rounded-lg text-xs font-medium border border-pmmg-border bg-pmmg-dark text-gray-400';
            if (pInd) pInd.className = stadiumId === 'independencia' ? 'px-2.5 py-1.5 rounded-lg text-xs font-extrabold border border-pmmg-gold bg-pmmg-card text-pmmg-khaki shadow-sm' : 'px-2.5 py-1.5 rounded-lg text-xs font-medium border border-pmmg-border bg-pmmg-dark text-gray-400';

            window.scrollTo({ top: 0, behavior: 'smooth' });
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function backToEstadiosLobby() {
            const lobby = document.getElementById('estadios-lobby-screen');
            const topbar = document.getElementById('estadios-detail-topbar');
            document.querySelectorAll('.estadio-panel').forEach(el =>el.classList.add('hidden'));
            if (topbar) topbar.classList.add('hidden');
            if (lobby) {
                lobby.classList.remove('hidden');
                void lobby.offsetWidth;
                lobby.classList.add('app-screen-animate');
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        function switchEstadio(stadiumId) {
            openStadiumScreen(stadiumId);
        }

        function selectStadium(stadiumId) {
            openStadiumScreen(stadiumId);
        }

        function switchMineiraoTab(tabId, forceOpen = null) {
            const target = document.getElementById(`sub-min-${tabId}`);
            const isCurrentlyOpen = target && !target.classList.contains('hidden');
            const shouldOpen = forceOpen !== null ? forceOpen : !isCurrentlyOpen;

            document.querySelectorAll('.sub-min-content').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('.nav-min-tab').forEach(el => {
                el.className = 'nav-min-tab px-4 py-2 rounded-lg bg-pmmg-dark text-gray-400 border border-pmmg-border hover:text-gray-200 font-medium flex items-center gap-1.5';
            });

            if (shouldOpen && target) {
                target.classList.remove('hidden');
                const activeBtn = document.getElementById(`tab-min-${tabId}`);
                if (activeBtn) {
                    activeBtn.className = 'nav-min-tab px-4 py-2 rounded-lg bg-pmmg-card text-pmmg-khaki border border-pmmg-gold font-extrabold flex items-center gap-1.5';
                }
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function switchArenaMrvTab(tabId, forceOpen = null) {
            const target = document.getElementById(`sub-mrv-${tabId}`);
            const isCurrentlyOpen = target && !target.classList.contains('hidden');
            const shouldOpen = forceOpen !== null ? forceOpen : !isCurrentlyOpen;

            document.querySelectorAll('.sub-mrv-content').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('.nav-mrv-tab').forEach(el => {
                el.className = 'nav-mrv-tab px-4 py-2 rounded-lg bg-pmmg-dark text-gray-400 border border-pmmg-border hover:text-gray-200 font-medium flex items-center gap-1.5';
            });

            if (shouldOpen && target) {
                target.classList.remove('hidden');
                const activeBtn = document.getElementById(`tab-mrv-${tabId}`);
                if (activeBtn) {
                    activeBtn.className = 'nav-mrv-tab px-4 py-2 rounded-lg bg-pmmg-card text-pmmg-khaki border border-pmmg-gold font-extrabold flex items-center gap-1.5';
                }
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function switchIndependenciaTab(tabId, forceOpen = null) {
            const target = document.getElementById(`sub-ind-${tabId}`);
            const isCurrentlyOpen = target && !target.classList.contains('hidden');
            const shouldOpen = forceOpen !== null ? forceOpen : !isCurrentlyOpen;

            document.querySelectorAll('.sub-ind-content').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('.nav-ind-tab').forEach(el => {
                el.className = 'nav-ind-tab px-4 py-2 rounded-lg bg-pmmg-dark text-gray-400 border border-pmmg-border hover:text-gray-200 font-medium flex items-center gap-1.5';
            });

            if (shouldOpen && target) {
                target.classList.remove('hidden');
                const activeBtn = document.getElementById(`tab-ind-${tabId}`);
                if (activeBtn) {
                    activeBtn.className = 'nav-ind-tab px-4 py-2 rounded-lg bg-pmmg-card text-pmmg-khaki border border-pmmg-gold font-extrabold flex items-center gap-1.5';
                }
            }
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }


        // ============================================================================
        // MOTOR DE BUSCA INTELIGENTE, SEMÂNTICO E AUTO-ATUALIZÁVEL (INDEXAÇÃO DO DOM)
        // ============================================================================

        // Normaliza texto removendo acentos e caracteres especiais para comparação precisa
        function normalizeSearchText(str) {
            return (str || '')
                .toString()
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim();
        }

        // Dicionário inteligente de sinônimos gerais (associa intenção do policial aos termos técnicos)
        const SMART_SYNONYM_GROUPS = [
            {
                label: 'Abastecimento & Combustível',
                triggers: ['gasolina', 'combustivel', 'diesel', 'etanol', 'alcool', 'posto', 'abastecer', 'abastecimento', 'bomba', 'tanque', 'frota'],
                expandTo: ['abastecimento', 'posto', 'frota', 'rotam', '2º bbm', '18º bpm']
            },
            {
                label: 'Drones / Aeronaves Remotamente Pilotadas (RPAS)',
                triggers: ['drone', 'drones', 'rpas', 'arp', 'mavic', 'dji', 'voo', 'voar', 'piloto', 'sarpas', 'decea', 'aeronave', 'espaco aereo', 'altura', 'sinal', 'colisao'],
                expandTo: ['drone', 'rpas', 'aeronaves remotamente pilotadas', 'sarpas', 'mavic', 'pilotos', 'fluxo aereo']
            },
            {
                label: 'BNMP • Mandados de Prisão',
                triggers: ['bn', 'bnmp', 'mandado', 'prisao', 'foragido', 'captura', 'alvara', 'cnj'],
                expandTo: ['bnmp', 'mandados de prisao', 'cnj']
            },
            {
                label: 'Consulta IMEI • Aparelho Celular',
                triggers: ['imei', 'celular', 'aparelho', 'telefone roubado', 'impedido', 'anatel', '*#06#', '06#'],
                expandTo: ['consulta imei', 'aparelhos impedidos', '*#06#', 'anatel']
            },
            {
                label: 'Sistema REDS & Assistente de Histórico',
                triggers: ['reds', 'bo', 'b.o', 'boletim', 'ocorrencia', 'sids', 'historico', 'redacao', 'ia', 'gpt'],
                expandTo: ['sistema reds', 'assistente reds', 'boletim de ocorrencia', 'sids']
            },
            {
                label: 'Sistemas PMMG (Intranet, SIGOP, Hélios, Stelecom, Ementário, DIAO)',
                triggers: ['intranet', 'sigop', 'escala', 'helios', 'placa', 'lpr', 'camera', 'stelecom', 'ramal', 'ementario', 'natureza', 'diao'],
                expandTo: ['intranet', 'sigop', 'helios', 'stelecom', 'ementario', 'diao']
            },
            {
                label: 'Unidades Especializadas (GER, ROTAM, BOPE, Choque, ROCCA, BEPE, Cavalaria, Rodoviária, Meio Ambiente)',
                triggers: ['ger', 'rotam', 'bope', 'choque', 'bpchq', 'rocca', 'cao', 'caes', 'cachorro', 'canil', 'faro', 'bepe', 'cavalaria', 'rcat', 'cavalo', 'rodoviaria', 'bpmrv', 'meio ambiente', 'ambiental', 'mamb', 'bpgd', 'guarda'],
                expandTo: ['batalhao ger', 'batalhao rotam', 'bope', 'bpchq', 'rocca', 'bepe', 'rcat', 'bpmrv', 'bpm mamb', 'bpgd']
            },
            {
                label: 'Estádios & Futebol (Mineirão, Arena MRV, Independência)',
                triggers: ['estadio', 'estadios', 'mineirao', 'cruzeiro', 'arena mrv', 'mrv', 'galo', 'atletico', 'independencia', 'indepa', 'america', 'coelho', 'jogo', 'torcida', 'visitante', 'mandante', 'camarote', 'esplanada'],
                expandTo: ['mineirao', 'arena mrv', 'independencia', 'estadio', 'torcida visitante', 'camarotes']
            },
            {
                label: 'Concessionárias & Emergência (CEMIG, COPASA, Bombeiros, SAMU, Defesa Civil)',
                triggers: ['luz', 'energia', 'fio', 'poste', 'cemig', 'agua', 'esgoto', 'vazamento', 'copasa', 'bombeiro', 'bombeiros', 'incendio', '193', 'samu', '192', 'ambulancia', 'defesa civil', '199', 'transcon', '118', 'conselho tutelar', 'prefeitura'],
                expandTo: ['cemig', 'copasa', 'cbmmg', 'samu', 'defesa civil', 'transcon', 'conselho tutelar', 'prefeitura']
            },
            {
                label: 'Hospitais, UPAs & Delegacias (PCMG)',
                triggers: ['hospital', 'hmc', 'upa', 'medico', 'socorro', 'delegacia', 'pc', 'pcmg', 'plantao', 'flagrante', 'ceflan', 'dp', '197'],
                expandTo: ['hospital municipal', 'upa', 'delegacia de policia civil', 'plantao']
            },
            {
                label: 'Cerco Bloqueio & Divisas',
                triggers: ['cerco', 'bloqueio', 'fuga', 'divisa', 'divisas', 'limite'],
                expandTo: ['cerco bloqueio', 'divisas territoriais']
            }
        ];

        // Constrói o índice varrendo dinamicamente todo o DOM do aplicativo.
        // Qualquer dado, rua, bairro, contato ou cartão adicionado no HTML entra automaticamente!
        function buildDynamicSearchIndex() {
            const index = [];

            // 1. ATALHOS PRINCIPAIS DE NAVEGAÇÃO E ABAS GERAIS
            index.push({
                title: 'Unidades (1ª RPM, 2ª RPM, Especializadas e 3ª RPM)',
                category: 'Aba Principal • Unidades',
                badgeColor: 'bg-pmmg-khakiBadge text-pmmg-khaki border-pmmg-khaki/40',
                keywords: 'unidades regioes rpm 1 rpm 2 rpm 3 rpm especializadas batalhoes companhias',
                snippet: 'Acesso a todas as Unidades, Batalhões e Companhias Independentes.',
                execute: () => showView('unidades')
            });
            index.push({
                title: 'Aeronaves Remotamente Pilotadas (RPAS / Drones)',
                category: 'Aba Principal • Aeronaves Remotamente Pilotadas',
                badgeColor: 'bg-[#161616] text-[#C5A869] border-[#C5A869]',
                keywords: 'drone drones rpas arp mavic manual materiais para pilotos sarpas voo',
                snippet: 'Manuais Técnicos de Aeronaves (DJI Mavic 3 Enterprise), Materiais para Pilotos (EAD) e SARPAS.',
                execute: () =>showView('rpas')
            });

            index.push({
                title: 'Pontos de Abastecimento Oficial (1ª e 2ª RPM)',
                category: '18º BPM • Apoio & Abastecimento',
                badgeColor: 'bg-pmmg-khakiBadge text-pmmg-gold border-pmmg-gold/40',
                keywords: 'abastecimento gasolina combustivel diesel etanol posto frota 18 bpm 40 bpm 2 bbm rotam',
                snippet: 'Relação completa de postos de abastecimento da PMMG na 2ª RPM (Contagem/Neves) e 1ª RPM (BH).',
                execute: () => { showView('18bpm'); switch18Tab('apoio'); }
            });
            index.push({
                title: 'Scanner (Digitalizador Offline CNH, RG, CPF, IMEI)',
                category: 'Funções • Digitalização Offline',
                badgeColor: 'bg-[#161616] text-[#C5A869] border-[#C5A869]',
                keywords: 'scanner digitalizador foto numero numeros extrair copiar ocr cnh rg nome mae pai filiacao imei cpf chassi placa serial celular camera galeria nitidez',
                snippet: 'Digitalizar CNH, RG, CPF, Nome, Mãe, Pai, IMEI, Placa e Chassi para copiar com 1 toque.',
                execute: () => { if (typeof window.azOpenPhotoNumbersModal === 'function') window.azOpenPhotoNumbersModal(); }
            });

            // 2. VARREDURA DINÂMICA DE ATALHOS & SISTEMAS (#view-atalhos) E RPAS (#view-rpas)
            document.querySelectorAll('#view-atalhos a, #view-rpas a').forEach(linkEl => {
                const isRpas = linkEl.closest('#view-rpas') !== null;
                const titleEl = linkEl.querySelector('h3');
                const descEl = linkEl.querySelector('p');
                const badgeEl = linkEl.querySelector('span');
                const title = titleEl ? titleEl.innerText.trim() : linkEl.innerText.trim();
                const desc = descEl ? descEl.innerText.trim() : '';
                const badge = badgeEl ? badgeEl.innerText.trim() : (isRpas ? 'RPAS / Drones' : 'Atalho');
                const href = linkEl.getAttribute('href');

                index.push({
                    title: title,
                    category: isRpas ? `Drones / RPAS • ${badge}` : `Atalhos & Sistemas • ${badge}`,
                    badgeColor: 'bg-pmmg-khakiBadge text-pmmg-khaki border-pmmg-khaki/40',
                    keywords: `${title} ${desc} ${badge} ${isRpas ? 'drone rpas aeronave piloto manual' : 'atalho sistema link'}`,
                    snippet: desc,
                    externalUrl: href,
                    element: linkEl,
                    execute: () => {
                        showView(isRpas ? 'rpas' : 'atalhos');
                        highlightAndScrollTo(linkEl);
                    }
                });
            });

            // 3, 4 e 5. VARREDURA DINÂMICA UNIFICADA DAS UNIDADES PRIMÁRIAS COMPLETAS (18º BPM E 34º BPM)
            const fullUnitSearchConfigs = [
                { num: '18', view: '18bpm', label: '18º BPM', switchFn: () => typeof switch18Tab === 'function' ? switch18Tab : null },
                { num: '34', view: '34bpm', label: '34º BPM', switchFn: () => typeof switch34Tab === 'function' ? switch34Tab : null },
                { num: '5', view: '5bpm', label: '5º BPM', switchFn: () => typeof switch5Tab === 'function' ? switch5Tab : null },
                { num: '1', view: '1bpm', label: '1º BPM', switchFn: () => typeof switch1Tab === 'function' ? switch1Tab : null },
                { num: '41', view: '41bpm', label: '41º BPM', switchFn: () => typeof switch41Tab === 'function' ? switch41Tab : null },
                { num: '49', view: '49bpm', label: '49º BPM', switchFn: () => typeof switch49Tab === 'function' ? switch49Tab : null }
            ];
            const subUnitTabConfigs = [
                { id: 'apoio', suffix: 'Apoio & Abastecimento', extraKeys: 'abastecimento gasolina combustivel diesel posto apoio base bsc' },
                { id: 'divisas', suffix: 'Divisas & Cerco Bloqueio', extraKeys: 'divisa cerco bloqueio fuga limite' },
                { id: 'orgaos', suffix: 'Saúde, Delegacias & Órgãos', extraKeys: 'saude hospital upa delegacia policia civil bombeiros cemig copasa samu transcon prefeitura conselho tutelar' }
            ];

            fullUnitSearchConfigs.forEach(unitCfg => {
                const openTab = (tabId) => {
                    const fn = unitCfg.switchFn();
                    if (fn) fn(tabId);
                };

                // Companhias (Ruas, Bairros, Sedes, ZQC, Bases)
                document.querySelectorAll(`#sub${unitCfg.num}-cias .bg-pmmg-card`).forEach(cardEl => {
                    const headingEl = cardEl.querySelector('h3, h4');
                    const subEl = cardEl.querySelector('p');
                    const title = headingEl ? headingEl.innerText.trim() : `Companhia ${unitCfg.label}`;
                    const subtitle = subEl ? subEl.innerText.trim() : '';
                    const clickableItems = Array.from(cardEl.querySelectorAll('a')).map(a => a.innerText.trim()).filter(Boolean);
                    const fullCardText = cardEl.innerText.replace(/\s+/g, ' ').trim();

                    index.push({
                        title: `${title}${subtitle ? ' — ' + subtitle : ''}`,
                        category: `${unitCfg.label} • Companhias e Patrulhamento`,
                        badgeColor: 'bg-pmmg-khakiBadge text-pmmg-khaki border-pmmg-khaki/40',
                        keywords: `${fullCardText} ${clickableItems.join(' ')} ${unitCfg.label} cia patrulhamento bairro rua avenida`,
                        snippet: subtitle || fullCardText.slice(0, 120),
                        clickablePlaces: clickableItems,
                        element: cardEl,
                        execute: (rawQuery) => {
                            showView(unitCfg.view);
                            openTab('cias');
                            highlightAndScrollTo(cardEl, rawQuery);
                        }
                    });
                });

                // Apoio, Divisas & Órgãos
                subUnitTabConfigs.forEach(cfg => {
                    const container = document.getElementById(`sub${unitCfg.num}-${cfg.id}`);
                    if (!container) return;
                    container.querySelectorAll('.bg-pmmg-card, .bg-pmmg-dark').forEach(itemEl => {
                        const heading = itemEl.querySelector('h4, h5, strong');
                        if (!heading) return;
                        const title = heading.innerText.trim();
                        if (title.length < 3) return;
                        const fullText = itemEl.innerText.replace(/\s+/g, ' ').trim();

                        index.push({
                            title: title,
                            category: `${unitCfg.label} • ${cfg.suffix}`,
                            badgeColor: 'bg-pmmg-dark text-pmmg-khaki border-pmmg-border',
                            keywords: `${fullText} ${unitCfg.label} ${cfg.extraKeys}`,
                            snippet: fullText.replace(title, '').trim().slice(0, 130),
                            element: itemEl,
                            execute: (rawQuery) => {
                                showView(unitCfg.view);
                                openTab(cfg.id);
                                highlightAndScrollTo(itemEl, rawQuery);
                            }
                        });
                    });
                });

                // Tabela de Contatos & Ramais
                document.querySelectorAll(`#sub${unitCfg.num}-contatos tbody tr`).forEach(rowEl => {
                    const cells = rowEl.querySelectorAll('td');
                    if (cells.length >= 2) {
                        const localName = cells[0].innerText.trim();
                        const phoneNum = cells[1].innerText.trim();
                        index.push({
                            title: `${localName} — ${phoneNum}`,
                            category: `${unitCfg.label} • Contatos & Ramais`,
                            badgeColor: 'bg-pmmg-dark text-gray-300 border-pmmg-border',
                            keywords: `${localName} ${phoneNum} ${unitCfg.label} telefone ramal contato ligar sou p2 p3 sadm`,
                            snippet: `Telefone / Ramal direto: ${phoneNum}`,
                            element: rowEl,
                            execute: () => {
                                showView(unitCfg.view);
                                openTab('contatos');
                                highlightAndScrollTo(rowEl);
                            }
                        });
                    }
                });
            });

            // 6. VARREDURA DINÂMICA DE UNIDADES ESPECIALIZADAS (#view-especializadas)
            document.querySelectorAll('#view-especializadas .bg-pmmg-card').forEach(cardEl => {
                const h3 = cardEl.querySelector('h3');
                const p = cardEl.querySelector('p');
                const title = h3 ? h3.innerText.trim() : 'Unidade Especializada';
                const fullText = cardEl.innerText.replace(/\s+/g, ' ').trim();

                index.push({
                    title: `${title}${p ? ' — ' + p.innerText.trim() : ''}`,
                    category: 'Unidades Especializadas PMMG',
                    badgeColor: 'bg-pmmg-khakiBadge text-pmmg-khaki border-pmmg-khaki/40',
                    keywords: `${fullText} especializada recobrimento cme cpe`,
                    snippet: fullText.replace(title, '').trim().slice(0, 130),
                    element: cardEl,
                    execute: () => {
                        showView('especializadas');
                        highlightAndScrollTo(cardEl);
                    }
                });
            });

            // 7. VARREDURA DINÂMICA DOS 3 ESTÁDIOS E SUAS 4 SUB-ABAS (EXTERNA, INTERNA, MAPA, AÉREO/DRONES)
            const stadiumsMeta = [
                { id: 'mineirao', name: 'Mineirão (34º BPM)', prefix: 'min', switchFn: switchMineiraoTab, extra: 'cruzeiro pampulha caram catalao mineirinho 34 bpm' },
                { id: 'arenamrv', name: 'Arena MRV (5º BPM)', prefix: 'mrv', switchFn: switchArenaMrvTab, extra: 'galo atletico california via expressa 5 bpm' },
                { id: 'independencia', name: 'Arena Independência (16º BPM)', prefix: 'ind', switchFn: switchIndependenciaTab, extra: 'america coelho horto pitangui ismenia 16 bpm' }
            ];

            stadiumsMeta.forEach(st => {
                // Entrada principal do Estádio
                const stPanel = document.getElementById(`estadio-content-${st.id}`);
                if (!stPanel) return;

                index.push({
                    title: `Estádio: ${st.name}`,
                    category: 'Estádios • Painel Principal',
                    badgeColor: 'bg-[#161616] text-[#C5A869] border-[#C5A869]',
                    keywords: `${st.name} ${st.extra} estadio eventos futebol portoes setores`,
                    snippet: `Fluxo de Torcedores, Vias de Acesso, Separação de Torcidas, Portões e Croqui.`,
                    execute: () => {
                        showView('estadios');
                        openStadiumScreen(st.id);
                    }
                });

                // Sub-abas de cada estádio (Externa, Interna, Mapa, Aéreo/Drones)
                const subTabs = [
                    { tab: 'externa', label: '1. Área Externa, Vias & Acessos Mandante x Visitante', keys: 'externa vias ruas estacionamento visitante mandante acesso' },
                    { tab: 'interna', label: '2. Área Interna, Portões & Camarotes VIP', keys: 'interna portao portoes setores camarotes vip jecrim imprensa' },
                    { tab: 'mapa', label: '3. Mapa Ilustrado (Croqui do Estádio)', keys: 'mapa croqui ilustracao desenho setores ruas' },
                    { tab: 'aereo', label: '4. Fluxo Aéreo & Drones (RPAS)', keys: 'drone drones rpas fluxo aereo altura sarpas perda de sinal colisao operador' }
                ];

                subTabs.forEach(stTab => {
                    const subEl = document.getElementById(`sub-${st.prefix}-${stTab.tab}`);
                    if (!subEl) return;
                    const subText = subEl.innerText.replace(/\s+/g, ' ').trim();

                    index.push({
                        title: `${st.name} • ${stTab.label}`,
                        category: `Estádios • ${st.name}`,
                        badgeColor: 'bg-[#161616] text-[#C5A869] border-[#C5A869]',
                        keywords: `${st.name} ${st.extra} ${stTab.label} ${stTab.keys} ${subText}`,
                        snippet: subText.slice(0, 135) + '...',
                        element: subEl,
                        execute: (rawQuery) => {
                            showView('estadios');
                            openStadiumScreen(st.id);
                            st.switchFn(stTab.tab);
                            highlightAndScrollTo(subEl, rawQuery);
                        }
                    });
                });
            });

            // 8. VARREDURA DINÂMICA DOS BATALHÕES DA 1ª RPM E 2ª RPM
            document.querySelectorAll('#view-rpm1 .bg-pmmg-card, #view-rpm2 .bg-pmmg-card').forEach(cardEl => {
                const isRpm1 = cardEl.closest('#view-rpm1') !== null;
                const h3 = cardEl.querySelector('h3');
                const p = cardEl.querySelector('p');
                if (!h3) return;
                const title = h3.innerText.trim();
                const desc = p ? p.innerText.trim() : '';

                index.push({
                    title: `${title} (${isRpm1 ? '1ª RPM - BH' : '2ª RPM - RMBH'})`,
                    category: isRpm1 ? '1ª RPM • Capital' : '2ª RPM • Região Metropolitana',
                    badgeColor: 'bg-pmmg-dark text-pmmg-khaki border-pmmg-border',
                    keywords: `${title} ${desc} ${cardEl.innerText} batalhao rpm`,
                    snippet: desc,
                    element: cardEl,
                    execute: () => {
                        if (title.includes('18º BPM')) {
                            showView('18bpm');
                        } else if (title.includes('34º BPM')) {
                            showView('34bpm');
                        } else if (title.includes('5º BPM')) {
                            showView('5bpm');
                        } else if (title.includes('41º BPM')) {
                            showView('41bpm');
                        } else if (title.includes('49º BPM')) {
                            showView('49bpm');
                        } else if (title.includes('1º BPM')) {
                            showView('1bpm');
                        } else {
                            showView(isRpm1 ? 'rpm1' : 'rpm2');
                            highlightAndScrollTo(cardEl);
                        }
                    }
                });
            });

            // 9. VARREDURA DINÂMICA DOS CÓDIGOS Q E ALFABETO FONÉTICO
            document.querySelectorAll('#qcodeModal .bg-pmmg-dark').forEach(qEl => {
                const text = qEl.innerText.trim();
                if (!text) return;
                index.push({
                    title: `Código / Fonético: ${text}`,
                    category: 'Códigos Q & Alfabeto Fonético',
                    badgeColor: 'bg-pmmg-khakiBadge text-pmmg-khaki border-pmmg-khaki/30',
                    keywords: `${text} codigo q radio fonetico comunicacao`,
                    snippet: 'Referência rápida de comunicação de rádio PMMG.',
                    execute: () => {
                        const modal = document.getElementById('qcodeModal');
                        if (modal && modal.classList.contains('hidden')) {
                            toggleQCodeModal();
                        }
                        highlightAndScrollTo(qEl);
                    }
                });
            });

            return index;
        }

        // Destaca visualmente o cartão encontrado e, se houver um bairro/rua específico, destaca a caixinha dele também!
        function highlightAndScrollTo(targetEl, rawQuery = '') {
            if (!targetEl) return;
            setTimeout(() => {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetEl.classList.add('ring-2', 'ring-pmmg-gold', 'shadow-2xl');

                // Se o policial digitou o nome de uma rua ou bairro (ex: "joao gomes"), destaca também a tag exata da rua/bairro
                if (rawQuery && rawQuery.length >= 2) {
                    const normQ = normalizeSearchText(rawQuery);
                    targetEl.querySelectorAll('a, span, strong, p').forEach(sub => {
                        if (sub.children.length === 0 && normalizeSearchText(sub.innerText).includes(normQ)) {
                            sub.classList.add('ring-2', 'ring-pmmg-gold', 'bg-pmmg-khaki/30', 'text-white');
                            setTimeout(() => {
                                sub.classList.remove('ring-2', 'ring-pmmg-gold', 'bg-pmmg-khaki/30', 'text-white');
                            }, 4000);
                        }
                    });
                }

                setTimeout(() => {
                    targetEl.classList.remove('ring-2', 'ring-pmmg-gold', 'shadow-2xl');
                }, 3500);
            }, 120);
        }

        let currentSearchResults = [];

        function azimuteRefreshIcons(rootEl) {
            if (typeof lucide === 'undefined' || !lucide.createIcons) return;
            try {
                if (rootEl) {
                    lucide.createIcons({ root: rootEl });
                } else {
                    lucide.createIcons();
                }
            } catch (e) {
                lucide.createIcons();
            }
        }

        function azimuteDebounce(fn, waitMs) {
            let timerId = null;
            return function(...args) {
                clearTimeout(timerId);
                timerId = setTimeout(() => fn.apply(this, args), waitMs);
            };
        }

        const debouncedGlobalSearch = azimuteDebounce(() => handleGlobalSearch(), 180);
        const debouncedSyncUnitsSearchWithGlobal = azimuteDebounce((val, localDropId) => {
            window.syncUnitsSearchWithGlobal(val, localDropId);
        }, 180);
        function makeUnitFilterAndSync(unitNum) {
            return azimuteDebounce((val) => {
                if (typeof window.filterBattalionContent === 'function') {
                    window.filterBattalionContent(unitNum);
                } else if (unitNum === '18' && typeof filter18BpmContent === 'function') {
                    filter18BpmContent();
                } else if (unitNum === '34' && typeof filter34BpmContent === 'function') {
                    filter34BpmContent();
                } else if (unitNum === '5' && typeof filter5BpmContent === 'function') {
                    filter5BpmContent();
                }
                window.syncUnitsSearchWithGlobal(val, `internal${unitNum}GlobalDropdown`);
            }, 180);
        }
        const debouncedFilter18AndSync = makeUnitFilterAndSync('18');
        const debouncedFilter34AndSync = makeUnitFilterAndSync('34');
        const debouncedFilter5AndSync = makeUnitFilterAndSync('5');
        const debouncedFilter1AndSync = makeUnitFilterAndSync('1');
        const debouncedFilter41AndSync = makeUnitFilterAndSync('41');
        const debouncedFilter49AndSync = makeUnitFilterAndSync('49');

        function handleGlobalSearch() {
            if (typeof window.azimuteWarmSearchViews === 'function' && !window._azSearchViewsWarmed) {
                window.azimuteWarmSearchViews().then(() => {
                    const el = document.getElementById('globalSearch');
                    if (el && el.value.trim().length >= 2) handleGlobalSearch();
                });
            }
            const inputEl = document.getElementById('globalSearch');
            const dropdown = document.getElementById('globalSearchDropdown');
            const clearBtn = document.getElementById('clearGlobalSearchBtn');
            if (!inputEl || !dropdown) return;

            const rawQuery = inputEl.value.trim();
            const normQuery = normalizeSearchText(rawQuery);

            if (rawQuery.length === 0) {
                clearBtn.classList.add('hidden');
                dropdown.classList.add('hidden');
                return;
            }

            clearBtn.classList.remove('hidden');

            // Permite pesquisas a partir de 2 letras (ex: "bn"para BNMP, "p2", "vp", etc.)
            if (normQuery.length < 2) {
                dropdown.innerHTML = `
                    <div class="p-3 text-xs text-gray-400 flex items-center gap-2">
                        <i data-lucide="info" class="w-4 h-4 text-pmmg-khaki"></i>
                        <span>Digite pelo menos 2 caracteres (ex: <strong>bn</strong>, <strong>drone</strong>, <strong>joao gomes</strong>, <strong>gasolina</strong>)...</span>
                    </div>
                `;
                dropdown.classList.remove('hidden');
                azimuteRefreshIcons(dropdown);
                return;
            }

            // Verifica se o termo digitado aciona algum grupo de sinônimos inteligentes
            const queryTokens = normQuery.split(/\s+/).filter(Boolean);
            let expandedTerms = [];
            let matchedSynonymLabel = '';

            SMART_SYNONYM_GROUPS.forEach(group => {
                const triggered = group.triggers.some(trig => {
                    const normTrig = normalizeSearchText(trig);
                    return normQuery.includes(normTrig) || (normQuery.length >= 2 && normTrig.startsWith(normQuery));
                });
                if (triggered) {
                    expandedTerms.push(...group.expandTo.map(normalizeSearchText));
                    if (!matchedSynonymLabel) matchedSynonymLabel = group.label;
                }
            });

            // Constrói o índice atualizado a partir do DOM atual
            const allItems = buildDynamicSearchIndex();
            const scoredResults = [];

            allItems.forEach(item => {
                const normTitle = normalizeSearchText(item.title);
                const normKeywords = normalizeSearchText(item.keywords);
                const normCategory = normalizeSearchText(item.category);

                let score = 0;
                let matchedPlace = '';

                // 1. Correspondência direta com o que o usuário digitou
                const allTokensMatchDirect = queryTokens.every(t =>normTitle.includes(t) || normKeywords.includes(t));
                if (allTokensMatchDirect) {
                    score += 50;
                    if (normTitle.startsWith(normQuery)) score += 60;
                    else if (normTitle.includes(normQuery)) score += 35;
                    if (normKeywords.includes(normQuery)) score += 20;
                }

                // 2. Verifica se bateu exatamente com alguma rua ou bairro clicável de uma Cia
                if (item.clickablePlaces && item.clickablePlaces.length >0) {
                    const foundPlace = item.clickablePlaces.find(p =>normalizeSearchText(p).includes(normQuery));
                    if (foundPlace) {
                        score += 80;
                        matchedPlace = foundPlace;
                    }
                }

                // 3. Correspondência via Sinônimos Inteligentes (ex: "gasolina" -> "abastecimento")
                if (expandedTerms.length >0) {
                    expandedTerms.forEach(expTerm => {
                        if (normTitle.includes(expTerm)) score += 45;
                        else if (normKeywords.includes(expTerm) || normCategory.includes(expTerm)) score += 25;
                    });
                }

                if (score >0) {
                    scoredResults.push({ item, score, matchedPlace });
                }
            });

            // Ordena pelos resultados mais relevantes
            scoredResults.sort((a, b) =>b.score - a.score);
            currentSearchResults = scoredResults.slice(0, 18);

            // Renderiza o dropdown de resultados
            if (currentSearchResults.length === 0) {
                dropdown.innerHTML = `
                    <div class="p-4 text-center space-y-1">
                        <p class="text-xs text-gray-300 font-bold">Nenhum resultado encontrado para "${rawQuery}"</p>
                        <p class="text-[12px] text-gray-500">Tente buscar por rua, bairro, batalhão, estádio, "drone", "gasolina", "bnmp", "reds"...</p>
                    </div>
                `;
            } else {
                let headerHtml = `
                    <div class="px-3 py-2 bg-[#0D0D0D] flex items-center justify-between text-[12px] sticky top-0 z-10 border-b border-pmmg-border">
                        <span class="text-pmmg-khaki font-bold flex items-center gap-1.5">
                            <i data-lucide="sparkles"class="w-3.5 h-3.5 text-pmmg-gold"></i>
                            ${currentSearchResults.length} resultado(s) encontrado(s)
                        </span>
                        ${matchedSynonymLabel ? `<span class="bg-pmmg-khakiBadge text-pmmg-gold px-2 py-0.5 rounded text-[12px] font-bold border border-pmmg-gold/30">${matchedSynonymLabel}</span>` : ''}
                    </div>
                `;

                const itemsHtml = currentSearchResults.map((entry, idx) => {
                    const { item, matchedPlace } = entry;
                    return `
                        <div onclick="triggerSearchResult(${idx})"class="p-3 min-h-[44px] hover:bg-pmmg-cardHover cursor-pointer transition-colors flex items-start justify-between gap-3 group">
                            <div class="space-y-1 min-w-0 flex-1">
                                <div class="flex items-center gap-1.5 flex-wrap">
                                    <span class="text-[12px] font-bold px-2 py-0.5 rounded border uppercase ${item.badgeColor}">${item.category}</span>
                                    ${matchedPlace ? `<span class="text-[12px] bg-[#161616] text-[#C5A869] border border-[#C5A869] px-2 py-0.5 rounded font-bold flex items-center gap-1"><i data-lucide="map-pin"class="w-3 h-3"></i> ${matchedPlace}</span>` : ''}
                                </div>
                                <h4 class="text-xs sm:text-sm font-bold text-white group-hover:text-pmmg-khaki transition-colors truncate">${item.title}</h4>
                                ${item.snippet ? `<p class="text-[12px] text-gray-400 line-clamp-2 leading-snug">${item.snippet}</p>` : ''}
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0 self-center">
                                ${item.externalUrl ? `
                                    <a href="${item.externalUrl}"target="_blank"onclick="event.stopPropagation()"class="px-2.5 py-1.5 bg-pmmg-khaki text-pmmg-black rounded-lg text-[12px] font-bold hover:bg-pmmg-khakiHover flex items-center gap-1 shadow"title="Abrir Sistema / Link Direto">
                                        <span>Abrir</span>
                                        <i data-lucide="external-link"class="w-3 h-3"></i>
                                    </a>
                                ` : `
                                    <span class="p-1.5 bg-pmmg-card text-pmmg-khaki border border-pmmg-border rounded-lg group-hover:bg-pmmg-khaki group-hover:text-pmmg-black transition-colors">
                                        <i data-lucide="arrow-right"class="w-4 h-4"></i>
                                    </span>
                                `}
                            </div>
                        </div>
                    `;
                }).join('');

                dropdown.innerHTML = headerHtml + itemsHtml;
            }

            dropdown.classList.remove('hidden');
            azimuteRefreshIcons(dropdown);
        }

        function triggerSearchResult(index) {
            const entry = currentSearchResults[index];
            if (!entry) return;
            const rawQuery = document.getElementById('globalSearch').value.trim();
            document.getElementById('globalSearchDropdown').classList.add('hidden');
            entry.item.execute(rawQuery);
        }

        function clearGlobalSearch() {
            const inputEl = document.getElementById('globalSearch');
            const dropdown = document.getElementById('globalSearchDropdown');
            const clearBtn = document.getElementById('clearGlobalSearchBtn');
            if (inputEl) inputEl.value = '';
            if (dropdown) dropdown.classList.add('hidden');
            if (clearBtn) clearBtn.classList.add('hidden');
        }

        // Fecha a lista de resultados ao clicar fora da barra de pesquisa
        document.addEventListener('click', function(e) {
            const dropdown = document.getElementById('globalSearchDropdown');
            const inputEl = document.getElementById('globalSearch');
            if (!dropdown || !inputEl) return;
            if (!dropdown.contains(e.target) && e.target !== inputEl) {
                dropdown.classList.add('hidden');
            }
        });

        function copyToClipboard(text) {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.select();
            try { document.execCommand('copy'); } catch (err) {}
            document.body.removeChild(textArea);
            showToast(`"${text}"copiado!`);
        }

        let azMainToastTimer = null;
        function showToast(message) {
            const msg = String(message || '').trim();
            if (!msg) return;
            // Nunca exibir caixa/toast flutuante ao alternar contraste, tema, camada ou switches visuais
            if (/^(?:Contraste:|Modo (?:App|GRID|PC|Eco|Escuro|Claro)|Camada |Tela 100%|Barras do sistema|Notificacoes externas|Ordem dos blocos|Tema |Ajustes salvos|Todas as configurações foram restauradas)/i.test(msg)) {
                return;
            }
            const toast = document.getElementById('toast');
            const toastText = document.getElementById('toastText');
            if (!toast || !toastText) return;
            toastText.textContent = msg;
            toast.classList.remove('hidden');
            if (azMainToastTimer) clearTimeout(azMainToastTimer);
            azMainToastTimer = setTimeout(() => { toast.classList.add('hidden'); }, 2200);
        }

        function azSaveUnitNotepad(unitNum) {
            const inputEl = document.getElementById(`notepad${unitNum}`);
            if (!inputEl) return;
            const text = inputEl.value;
            try { localStorage.setItem(`pmmg_${unitNum}bpm_notepad`, text); } catch (e) {}
            if (typeof window.syncAllNotesToCloud === 'function') {
                window.syncAllNotesToCloud();
            }
            const statusEl = document.getElementById(`saveStatus${unitNum}`);
            if (statusEl) statusEl.textContent = 'Salvo na nuvem automaticamente.';
        }

        function azLoadUnitNotepad(unitNum) {
            const saved = localStorage.getItem(`pmmg_${unitNum}bpm_notepad`);
            const inputEl = document.getElementById(`notepad${unitNum}`);
            if (saved && inputEl) {
                inputEl.value = saved;
                const statusEl = document.getElementById(`saveStatus${unitNum}`);
                if (statusEl) statusEl.textContent = 'Nota recarregada.';
            }
        }
        window.azLoadUnitNotepad = azLoadUnitNotepad;

        function azCopyUnitNotepad(unitNum) {
            const inputEl = document.getElementById(`notepad${unitNum}`);
            if (inputEl && inputEl.value.trim()) copyToClipboard(inputEl.value);
        }

        function azClearUnitNotepad(unitNum) {
            const inputEl = document.getElementById(`notepad${unitNum}`);
            if (inputEl) inputEl.value = '';
            try { localStorage.removeItem(`pmmg_${unitNum}bpm_notepad`); } catch (_) {}
            const statusEl = document.getElementById(`saveStatus${unitNum}`);
            if (statusEl) statusEl.textContent = 'Rascunho apagado.';
            showToast('Rascunho limpo!');
        }

        function saveNotepadContent() { azSaveUnitNotepad('18'); }
        function loadNotepadContent() { azLoadUnitNotepad('18'); }
        function copyNotepadContent() { azCopyUnitNotepad('18'); }
        function clearNotepadContent() { azClearUnitNotepad('18'); }

        function save34NotepadContent() { azSaveUnitNotepad('34'); }
        function load34NotepadContent() { azLoadUnitNotepad('34'); }
        function copy34NotepadContent() { azCopyUnitNotepad('34'); }
        function clear34NotepadContent() { azClearUnitNotepad('34'); }

        function save5NotepadContent() { azSaveUnitNotepad('5'); }
        function load5NotepadContent() { azLoadUnitNotepad('5'); }
        function copy5NotepadContent() { azCopyUnitNotepad('5'); }
        function clear5NotepadContent() { azClearUnitNotepad('5'); }

        function save1NotepadContent() { azSaveUnitNotepad('1'); }
        function load1NotepadContent() { azLoadUnitNotepad('1'); }
        function copy1NotepadContent() { azCopyUnitNotepad('1'); }
        function clear1NotepadContent() { azClearUnitNotepad('1'); }

        function save41NotepadContent() { azSaveUnitNotepad('41'); }
        function load41NotepadContent() { azLoadUnitNotepad('41'); }
        function copy41NotepadContent() { azCopyUnitNotepad('41'); }
        function clear41NotepadContent() { azClearUnitNotepad('41'); }

        function save49NotepadContent() { azSaveUnitNotepad('49'); }
        function load49NotepadContent() { azLoadUnitNotepad('49'); }
        function copy49NotepadContent() { azCopyUnitNotepad('49'); }
        function clear49NotepadContent() { azClearUnitNotepad('49'); }


        function toggleQCodeModal() {
            const m = document.getElementById('qcodeModal');
            if (!m) return;
            if (m.getAttribute('data-lazy-view') === '1' && typeof window.azimuteLoadFragment === 'function') {
                window.azimuteLoadFragment('qcodeModal').then(() => {
                    document.getElementById('qcodeModal')?.classList.toggle('hidden');
                }).catch(() => {});
                return;
            }
            m.classList.toggle('hidden');
        }

        function saveProjectIdeas(showNotification = false) {
            const el = document.getElementById('projectIdeasInput');
            if (el) {
                try { localStorage.setItem('azimute_project_ideas', el.value); } catch (e) {}
                try {
                    const wn = window.name ? JSON.parse(window.name) : {};
                    wn.azimute_project_ideas = el.value;
                    window.name = JSON.stringify(wn);
                } catch (e) {}
            }
            const statusEl = document.getElementById('ideasSaveStatus');
            if (statusEl) {
                statusEl.textContent = 'Salvando na nuvem...';
            }
            if (typeof window.syncAllNotesToCloud === 'function') {
                window.syncAllNotesToCloud(showNotification);
            } else if (showNotification) {
                showToast('Ideias salvas com sucesso!');
            }
        }

        function copyIdeasToClipboard() {
            const el = document.getElementById('projectIdeasInput');
            if (el && el.value.trim()) {
                copyToClipboard(el.value);
            } else {
                showToast('A caixa de ideias está vazia.');
            }
        }

        function loadProjectIdeas() {
            const el = document.getElementById('projectIdeasInput');
            if (!el) return;
            let saved = '';
            try { saved = localStorage.getItem('azimute_project_ideas') || ''; } catch (e) {}
            if (!saved) {
                try {
                    const wn = window.name ? JSON.parse(window.name) : {};
                    if (wn.azimute_project_ideas) saved = wn.azimute_project_ideas;
                } catch (e) {}
            }
            if (saved && !el.value) {
                el.value = saved;
            }
        }

        window.onload = function() {
            if (typeof handleAutoOrientationMode === 'function') {
                handleAutoOrientationMode();
            }
            loadNotepadContent();
            if (typeof loadDroneNotes === 'function') loadDroneNotes();
            loadProjectIdeas();
            showView('home');
        };
(function(){ if (window.lucide && typeof window.lucide.createIcons === 'function' && !window.lucide._azCoalesced) { const _orig = window.lucide.createIcons.bind(window.lucide); let _raf = 0; window.lucide.createIcons = function(opts){ if (opts && opts.root) return _orig(opts); if (_raf) return; _raf = requestAnimationFrame(function(){ _raf = 0; const seen = new Set(); const addRoot = function(el){ if (el && !seen.has(el)) { seen.add(el); try { _orig({ root: el }); } catch(_) {} } }; ['mainTopHeader', 'mobileBottomNav'].forEach(function(id){ addRoot(document.getElementById(id)); }); document.querySelectorAll('main section:not(.hidden), #gridModeTacticalCockpit:not(.hidden), dialog[open], .is-open').forEach(addRoot); document.querySelectorAll('body > div.fixed:not(.hidden)').forEach(function(el){ if (getComputedStyle(el).display !== 'none') addRoot(el); }); }); }; window.lucide._azCoalesced = true; } })();


(function initHamburgerLongPressTooltips() {
  const TOOL_HELP = {
    "btnTogglePcSidebar": ["RECOLHER / EXPANDIR MENU", "Alterna a barra lateral entre modo compacto e completo."],
    "btnClosePcSidebarFull": ["FECHAR MENU", "Oculta a barra lateral para liberar toda a area da tela."],
    "pcsb-btn-home": ["INICIO", "Exibe painel rapido, unidade/Cia atual por GPS e apoio mais proximo."],
    "pcsb-btn-regioes": ["UNIDADES", "Lista batalhoes, companhias e unidades especializadas com enderecos e telefones."],
    "pcsb-sub-rpm1": ["1a RPM (CAPITAL)", "Batalhoes e companhias de Belo Horizonte com setores e contatos."],
    "pcsb-sub-rpm2": ["2a RPM (RMBH)", "Unidades da Regiao Metropolitana, incluindo 18o BPM, Betim e Contagem."],
    "pcsb-sub-especializadas": ["ESPECIALIZADAS", "Unidades de recobrimento e apoio especializado com enderecos e rotas."],
    "pcsb-btn-saude": ["APH / SAUDE", "Protocolos de atendimento pre-hospitalar, hospitais de referencia e metronomo RCP."],
    "pcsb-btn-rpas": ["DRONES / RPAS", "Painel da aeronave, checklist pre-voo, meteorologia e limites de espaco aereo."],
    "pcsb-btn-atalhos": ["FUNCOES", "Acesso rapido a ferramentas auxiliares, bloco de notas e links uteis."],
    "pcsb-btn-gps": ["MAPA E NAVEGACAO", "Mapa interativo com rotas A PE/CARRO, Cao de Caca (Bloodhound) e Drone Recon."],
    "pcsb-btn-estadios": ["ESTADIOS E ARENAS", "Setores, portoes, acessos e orientacoes de grandes eventos em Mineirao, Arena MRV e Independencia."],
    "pcsb-btn-configuracoes": ["AJUSTES", "Configura visualizacao, alertas de voz, preferencias de interface e cache local."]
  };

  function getCard() { return document.getElementById("azSidebarToolTipCard"); }
  window.azimuteCloseSidebarTooltip = function () {
    const c = getCard();
    if (c) c.style.display = "none";
  };

  function resolveHelp(el) {
    if (!el) return null;
    if (el.dataset && el.dataset.toolHelp) {
      return [el.getAttribute("data-tool-title") || el.textContent.trim(), el.dataset.toolHelp];
    }
    if (el.id && TOOL_HELP[el.id]) return TOOL_HELP[el.id];
    const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (/BPM|Cia|BPTran|BPRTRAN/i.test(txt)) {
      return [txt.replace(/^•\s*/, ""), "Abre a ficha da unidade com endereco, sede e dados cadastrais."];
    }
    if (/Codigos Q|Alfabeto/i.test(el.getAttribute("title") || "")) {
      return ["CODIGOS Q & ALFABETO FONETICO", "Tabela rapida de consulta de codigos Q e soletracao fonetica."];
    }
    return null;
  }

  function showTooltipFor(el, clientX, clientY) {
    const info = resolveHelp(el);
    const card = getCard();
    if (!info || !card) return false;
    const tEl = document.getElementById("azSidebarToolTipTitle");
    const dEl = document.getElementById("azSidebarToolTipDesc");
    if (tEl) tEl.textContent = info[0];
    if (dEl) dEl.textContent = info[1];
    card.style.display = "block";
    const rect = el.getBoundingClientRect();
    const cw = card.offsetWidth || 260;
    const ch = card.offsetHeight || 80;
    let left = Math.min(window.innerWidth - cw - 12, Math.max(12, (clientX || rect.right + 8)));
    if (left + cw > window.innerWidth - 12) left = Math.max(12, window.innerWidth - cw - 12);
    let top = Math.min(window.innerHeight - ch - 12, Math.max(12, (clientY || rect.top) - 10));
    card.style.left = left + "px";
    card.style.top = top + "px";
    return true;
  }

  function bind() {
    const sb = document.getElementById("pcSidebar");
    if (!sb || sb._azLongPressBound) return;
    sb._azLongPressBound = true;
    let pressTimer = 0;
    let longPressedEl = null;

    sb.addEventListener("pointerdown", function (ev) {
      const btn = ev.target && ev.target.closest("button");
      if (!btn || !resolveHelp(btn)) return;
      clearTimeout(pressTimer);
      longPressedEl = null;
      const cx = ev.clientX, cy = ev.clientY;
      pressTimer = setTimeout(function () {
        if (showTooltipFor(btn, cx, cy)) {
          longPressedEl = btn;
        }
      }, 450);
    }, true);

    ["pointerup", "pointercancel", "pointermove"].forEach(function (evName) {
      sb.addEventListener(evName, function (ev) {
        if (evName === "pointermove" && ev.movementX === 0 && ev.movementY === 0) return;
        clearTimeout(pressTimer);
      }, true);
    });

    sb.addEventListener("click", function (ev) {
      const btn = ev.target && ev.target.closest("button");
      if (longPressedEl && btn === longPressedEl) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        longPressedEl = null;
        return false;
      }
    }, true);

    sb.addEventListener("contextmenu", function (ev) {
      const btn = ev.target && ev.target.closest("button");
      if (btn && resolveHelp(btn)) {
        ev.preventDefault();
        showTooltipFor(btn, ev.clientX, ev.clientY);
      }
    });

    document.addEventListener("pointerdown", function (ev) {
      const card = getCard();
      if (!card || card.style.display === "none") return;
      if (!longPressedEl) {
        window.azimuteCloseSidebarTooltip();
      }
    }, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();


window.azimuteBuildRouteBriefing = async function (destLat, destLng, destName, km, min) {
  const card = document.getElementById("azRouteBriefingCard");
  if (!card) return;
  card.style.display = "block";
  card.innerHTML = `<strong style="color:#C5A869;">BRIEFING DO TRAJETO:</strong> ${String(destName || "Destino").replace(/</g,"&lt;")} (${km} km • ~${min} min) • Consultando clima e apoio...`;
  let weatherTxt = "Clima offline — verificar rede";
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 3500);
    const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${Number(destLat).toFixed(4)}&longitude=${Number(destLng).toFixed(4)}&current=temperature_2m,precipitation,wind_speed_10m&timezone=America/Sao_Paulo`;
    const res = await fetch(wUrl, { signal: ctrl.signal });
    clearTimeout(timer);
    if (res.ok) {
      const wj = await res.json();
      const cur = wj && wj.current;
      if (cur) {
        const rainTxt = Number(cur.precipitation) > 0 ? `Chuva ${cur.precipitation}mm` : "Sem chuva";
        weatherTxt = `${Math.round(cur.temperature_2m)}°C • ${rainTxt} • Vento ${Math.round(cur.wind_speed_10m)} km/h`;
      }
    }
  } catch (_) {}
  const areaEl = document.getElementById("homeQuickArea");
  const areaTxt = areaEl ? areaEl.textContent.trim() : "Setor ativo";
  card.innerHTML = `<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;"><strong style="color:#C5A869;">BRIEFING PRE-SAIDA</strong><span>${km} km • ~${min} min</span></div><div><strong>Clima no destino:</strong> ${weatherTxt}</div><div><strong>Area/Unidade:</strong> ${String(areaTxt).replace(/</g,"&lt;")}</div>`;
};

// ============ CONFIGURACAO 100% TELA IMERSIVA + BLOQUEIO DE NOTIFICACOES EXTERNAS ============
(function initAzimuteSystemUiControls() {
  async function syncSystemUiPreferences() {
    const chkImm = document.getElementById("azChkImmersiveFullscreen");
    const chkDnd = document.getElementById("azChkBlockExternalNotifs");
    const badge = document.getElementById("azDndStatusBadge");
    const nat = window.AzNexos && window.AzNexos.native;
    if (nat && typeof nat.getSystemUiStatus === "function") {
      try {
        const st = await nat.getSystemUiStatus();
        if (chkImm) chkImm.checked = st.immersiveFullscreen !== false;
        if (chkDnd) chkDnd.checked = Boolean(st.blockExternalNotifications);
        if (badge) {
          if (st.blockExternalNotifications && st.policyGranted) {
            badge.textContent = "STATUS: BLOQUEANDO EXTERNAS (FOCO ATIVO)";
            badge.style.color = "#4ADE80";
          } else if (st.blockExternalNotifications && st.native && !st.policyGranted) {
            badge.textContent = "STATUS: REQUER PERMISSAO NAO PERTURBE";
            badge.style.color = "#FBBF24";
          } else {
            badge.textContent = "STATUS: DESATIVADO";
            badge.style.color = "#9CA3AF";
          }
        }
        return st;
      } catch (_) {}
    }
    try {
      if (chkImm) chkImm.checked = localStorage.getItem("az_immersive_fullscreen_v1") !== "0";
      if (chkDnd) chkDnd.checked = localStorage.getItem("az_block_ext_notifs_v1") === "1";
    } catch (_) {}
    return null;
  }

  window.azToggleImmersiveFullscreen = async function (enabled) {
    const on = Boolean(enabled);
    if (window.AzFullscreenManager) {
      if (on) await window.AzFullscreenManager.enter();
      else await window.AzFullscreenManager.exit();
    } else {
      const nat = window.AzNexos && window.AzNexos.native;
      if (nat && typeof nat.setImmersiveFullscreen === "function") {
        await nat.setImmersiveFullscreen(on);
      }
    }
    syncSystemUiPreferences();
  };

  window.azToggleExternalNotificationsBlock = async function (enabled, openSettingsIfNeeded) {
    const on = Boolean(enabled);
    const nat = window.AzNexos && window.AzNexos.native;
    const chkDnd = document.getElementById("azChkBlockExternalNotifs");
    if (nat && typeof nat.setExternalNotificationsBlocked === "function") {
      const res = await nat.setExternalNotificationsBlocked(on, { openSettingsIfNeeded: openSettingsIfNeeded !== false });
      if (res && res.permissionRequired) {
        if (chkDnd) chkDnd.checked = false;
        if (typeof showToast === "function") {
          showToast("Autorize o AZIMUTE em 'Acesso a Nao Perturbe' e ative novamente.", 4800);
        }
      }
    }
    syncSystemUiPreferences();
  };

  window.azOpenLockScreenQthConfig = function () {
    const btn = document.getElementById("azOpenLockQthDialogBtn");
    if (btn) {
      try { btn.click(); return true; } catch (_) {}
    }
    const dlg = document.getElementById("azLockQthDialog");
    if (dlg) {
      try {
        if (typeof dlg.showModal === "function") {
          if (!dlg.open) dlg.showModal();
        } else {
          dlg.setAttribute("open", "open");
        }
        return true;
      } catch (_) {}
    }
    return false;
  };
  window.azSyncSystemUiPreferences = syncSystemUiPreferences;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(syncSystemUiPreferences, 200));
  } else {
    setTimeout(syncSystemUiPreferences, 200);
  }
  window.addEventListener("focus", syncSystemUiPreferences);
})();

// ============ VISUALIZADOR FULLSCREEN INTERATIVO DE ESTADIOS (ZOOM + PAN + PINCH) ============
(function initAzimuteStadiumFullscreenViewer() {
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let lastTapMs = 0;

  function applyTransform() {
    const wrap = document.getElementById("azStadiumFsCanvasWrap");
    if (!wrap) return;
    wrap.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale.toFixed(3)})`;
  }

  function resetTransform() {
    scale = 1;
    tx = 0;
    ty = 0;
    applyTransform();
  }

  function stepZoom(delta) {
    scale = Math.min(4.5, Math.max(1, scale + delta));
    if (scale === 1) { tx = 0; ty = 0; }
    applyTransform();
  }

  function bindViewportEvents() {
    const vp = document.getElementById("azStadiumFsViewport");
    const zin = document.getElementById("azStadiumFsZoomInBtn");
    const zout = document.getElementById("azStadiumFsZoomOutBtn");
    const rst = document.getElementById("azStadiumFsResetBtn");
    if (!vp || vp._azBound) return;
    vp._azBound = true;

    if (zin) zin.addEventListener("click", () => stepZoom(0.5));
    if (zout) zout.addEventListener("click", () => stepZoom(-0.5));
    if (rst) rst.addEventListener("click", resetTransform);

    vp.addEventListener("wheel", (ev) => {
      ev.preventDefault();
      stepZoom(ev.deltaY < 0 ? 0.35 : -0.35);
    }, { passive: false });

    vp.addEventListener("touchstart", (ev) => {
      if (ev.touches.length === 2) {
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartScale = scale;
        dragging = false;
      } else if (ev.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapMs < 280) {
          if (scale > 1.2) resetTransform();
          else { scale = 2.2; applyTransform(); }
          lastTapMs = 0;
          return;
        }
        lastTapMs = now;
        dragging = true;
        dragStartX = ev.touches[0].clientX - tx;
        dragStartY = ev.touches[0].clientY - ty;
      }
    }, { passive: true });

    vp.addEventListener("touchmove", (ev) => {
      if (ev.touches.length === 2 && pinchStartDist > 0) {
        ev.preventDefault();
        const dx = ev.touches[0].clientX - ev.touches[1].clientX;
        const dy = ev.touches[0].clientY - ev.touches[1].clientY;
        const d = Math.hypot(dx, dy);
        scale = Math.min(4.5, Math.max(1, pinchStartScale * (d / pinchStartDist)));
        if (scale === 1) { tx = 0; ty = 0; }
        applyTransform();
      } else if (ev.touches.length === 1 && dragging) {
        ev.preventDefault();
        tx = ev.touches[0].clientX - dragStartX;
        ty = ev.touches[0].clientY - dragStartY;
        applyTransform();
      }
    }, { passive: false });

    vp.addEventListener("touchend", () => {
      dragging = false;
      pinchStartDist = 0;
    });

    vp.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "touch") return;
      dragging = true;
      dragStartX = ev.clientX - tx;
      dragStartY = ev.clientY - ty;
      vp.style.cursor = "grabbing";
    });
    vp.addEventListener("pointermove", (ev) => {
      if (!dragging || ev.pointerType === "touch") return;
      tx = ev.clientX - dragStartX;
      ty = ev.clientY - dragStartY;
      applyTransform();
    });
    const endMouseDrag = () => { dragging = false; vp.style.cursor = "grab"; };
    vp.addEventListener("pointerup", endMouseDrag);
    vp.addEventListener("pointercancel", endMouseDrag);
  }

  window.azOpenStadiumFullscreen = function (stadiumId, titleText, svgId) {
    const dlg = document.getElementById("azStadiumFullscreenModal");
    const titleEl = document.getElementById("azStadiumFsTitle");
    const wrap = document.getElementById("azStadiumFsCanvasWrap");
    const srcSvg = document.getElementById(svgId || (
      stadiumId === "mineirao" ? "svgMapaMineirao" : (stadiumId === "arenamrv" ? "svgMapaArenaMrv" : "svgMapaIndependencia")
    ));
    if (!dlg || !wrap || !srcSvg) return false;
    bindViewportEvents();
    resetTransform();
    if (titleEl) titleEl.textContent = titleText || "CROQUI ESTADIO • TELA CHEIA";
    wrap.innerHTML = "";
    const clone = srcSvg.cloneNode(true);
    clone.removeAttribute("id");
    clone.removeAttribute("onclick");
    clone.style.cssText = "width:100%;height:100%;max-width:100%;max-height:100%;min-width:0;display:block;";
    wrap.appendChild(clone);
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
    return true;
  };

  window.azCloseStadiumFullscreen = function () {
    const dlg = document.getElementById("azStadiumFullscreenModal");
    if (!dlg) return;
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  };

  try {
    if (typeof AZIMUTE_QUICK_ACCESS_CATALOG !== "undefined" && Array.isArray(AZIMUTE_QUICK_ACCESS_CATALOG)) {
      AZIMUTE_QUICK_ACCESS_CATALOG.forEach(function (item) {
        if (item.id === "rede_mensagens" || item.id === "foto_numeros") item.defaultEnabled = false;
        if (item.id === "bnmp") item.defaultEnabled = true;
      });
      const rawQa = localStorage.getItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY);
      if (rawQa) {
        const parsedQa = JSON.parse(rawQa);
        if (Array.isArray(parsedQa) && parsedQa.some(function (x) { return x && x.id === "rede_mensagens" && x.enabled; })) {
          parsedQa.forEach(function (x) {
            if (x && (x.id === "rede_mensagens" || x.id === "foto_numeros")) x.enabled = false;
            if (x && x.id === "bnmp") x.enabled = true;
          });
          localStorage.setItem(AZIMUTE_QUICK_ACCESS_STORAGE_KEY, JSON.stringify(parsedQa));
        }
      }
      if (typeof renderQuickAccessGrid === "function") renderQuickAccessGrid();
    }
  } catch (_) {}

  window.AZIMUTE_PRODUCTION_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/#v-gps";

  let _azBgWatcherId = null;
  let _azBgWatcherStarting = false;
  let _azWebBgWatchId = null;
  let _azPostNotifsRequested = false;
  let _azBatteryExemptionPrompted = false;

  async function syncRoomBackgroundGeolocation() {
    const Az = window.AzTac || null;
    const tac = window.azTacState || (Az && Az.tac) || null;
    const active = Boolean(tac && tac.roomCode);
    const bgGeo = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BackgroundGeolocation;
    const isNative = Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    const platform = (window.Capacitor && typeof window.Capacitor.getPlatform === "function") ? window.Capacitor.getPlatform() : "web";
    const isAndroidNative = isNative && platform === "android";

    if (!active) {
      if (_azBgWatcherId && bgGeo && typeof bgGeo.removeWatcher === "function") {
        const wid = _azBgWatcherId;
        _azBgWatcherId = null;
        try { await bgGeo.removeWatcher({ id: wid }); } catch (_) {}
      }
      if (_azWebBgWatchId !== null && navigator.geolocation && typeof navigator.geolocation.clearWatch === "function") {
        try { navigator.geolocation.clearWatch(_azWebBgWatchId); } catch (_) {}
        _azWebBgWatchId = null;
      }
      return;
    }

    // No Android nativo, o AzimuteBgMqttService e o unico Foreground Service de localizacao e transmissao MQTT
    if (isAndroidNative) {
      if (_azBgWatcherId && bgGeo && typeof bgGeo.removeWatcher === "function") {
        const widOld = _azBgWatcherId;
        _azBgWatcherId = null;
        try { await bgGeo.removeWatcher({ id: widOld }); } catch (_) {}
      }
      const nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
      if (nativePlug) {
        if (!_azPostNotifsRequested && typeof nativePlug.requestPostNotificationsPermission === "function") {
          _azPostNotifsRequested = true;
          try { await nativePlug.requestPostNotificationsPermission(); } catch (_) {}
        }
        if (!_azBatteryExemptionPrompted && typeof nativePlug.getBackgroundReadinessJson === "function") {
          _azBatteryExemptionPrompted = true;
          try {
            const readiness = await nativePlug.getBackgroundReadinessJson();
            const ignoringBat = readiness && (readiness.isIgnoringBatteryOptimizations !== undefined ? readiness.isIgnoringBatteryOptimizations : readiness.ignoringBattery);
            if (readiness && ignoringBat === false && typeof nativePlug.requestBatteryExemption === "function") {
              await nativePlug.requestBatteryExemption();
            }
            if (window.AzTransport && typeof window.AzTransport.checkLowBatteryExemptionWarning === "function") {
              let pct = tac && Number.isFinite(Number(tac.myBatteryPct)) ? Number(tac.myBatteryPct) : NaN;
              if (!Number.isFinite(pct) && navigator.getBattery) {
                try { const b = await navigator.getBattery(); if (b && Number.isFinite(b.level)) pct = Math.round(b.level * 100); } catch (_) {}
              }
              if (Number.isFinite(pct)) await window.AzTransport.checkLowBatteryExemptionWarning(pct);
            }
          } catch (_) {}
        }
      }
      return;
    }

    const pushPos = function (lat, lng, acc) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const curTac = window.azTacState || (window.AzTac && window.AzTac.tac) || null;
      if (!curTac || !curTac.roomCode) return;
      curTac.myPos = { lat: lat, lng: lng, accuracy: Number.isFinite(acc) ? acc : null, ts: Date.now() };
      if (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.pushExternalFix === "function") {
        try {
          window.AzRuntime.gps.pushExternalFix({
            latitude: lat,
            longitude: lng,
            accuracy: Number.isFinite(acc) ? acc : undefined,
            timestamp: Date.now()
          }, "capacitor-native");
        } catch (_) {}
      }
      // Quando nativo em 2o plano (tela bloqueada), o AzimuteBgMqttService e a fonte unica de transmissao MQTT (evita duplicidade)
      if (isNative && document.hidden) return;
      if (window.AzTac && typeof window.AzTac.broadcastPacket === "function") {
        try {
          window.AzTac.broadcastPacket({
            kind: "pos",
            lat: lat,
            lng: lng,
            colorId: curTac.myColorId,
            batteryPct: curTac.myBatteryPct,
            urgentQueue: true,
            ts: Date.now()
          });
        } catch (_) {}
      }
    };

    if (isNative && bgGeo && typeof bgGeo.addWatcher === "function") {
      if (!_azPostNotifsRequested) {
        _azPostNotifsRequested = true;
        const nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
        if (nativePlug && typeof nativePlug.requestPostNotificationsPermission === "function") {
          try { await nativePlug.requestPostNotificationsPermission(); } catch (_) {}
        }
      }
      if (!_azBgWatcherId && !_azBgWatcherStarting) {
        _azBgWatcherStarting = true;
        try {
          _azBgWatcherId = await bgGeo.addWatcher({
            backgroundMessage: "AZIMUTE - Compartilhamento de posi\u00E7\u00E3o ativo",
            backgroundTitle: "AZIMUTE",
            requestPermissions: true,
            stale: false,
            distanceFilter: 2
          }, function (location, error) {
            if (error || !location) return;
            pushPos(Number(location.latitude), Number(location.longitude), Number(location.accuracy));
          });
        } catch (_) {
          _azBgWatcherId = null;
        } finally {
          _azBgWatcherStarting = false;
        }
      }
      return;
    }

    if (_azWebBgWatchId === null && navigator.geolocation && typeof navigator.geolocation.watchPosition === "function") {
      try {
        _azWebBgWatchId = navigator.geolocation.watchPosition(function (pos) {
          if (pos && pos.coords) pushPos(Number(pos.coords.latitude), Number(pos.coords.longitude));
        }, function () {}, { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
      } catch (_) {}
    }
  }

  let _azRoomWakeLock = null;
  async function syncRoomScreenWakeLock() {
    const tac = window.azTacState || (window.AzTac && window.AzTac.tac) || null;
    const active = Boolean(tac && tac.roomCode);
    if (!active) {
      if (_azRoomWakeLock) { try { await _azRoomWakeLock.release(); } catch (_) {} _azRoomWakeLock = null; }
      return;
    }
    if (!document.hidden && navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
      try {
        if (!_azRoomWakeLock || _azRoomWakeLock.released) {
          _azRoomWakeLock = await navigator.wakeLock.request("screen");
        }
      } catch (_) {}
    }
  }

  document.addEventListener("visibilitychange", function () {
    const Az = window.AzTac || null;
    const tac = window.azTacState || (Az && Az.tac) || null;
    if (document.hidden === true) {
      if (Az && tac && tac.roomCode && tac.myPos && Number.isFinite(tac.myPos.lat) && Number.isFinite(tac.myPos.lng)) {
        if (typeof Az.broadcastPacket === "function") {
          try {
            Az.broadcastPacket({
              kind: "pos",
              lat: tac.myPos.lat,
              lng: tac.myPos.lng,
              colorId: tac.myColorId,
              batteryPct: tac.myBatteryPct,
              urgentQueue: true,
              ts: Date.now()
            });
          } catch (_) {}
        }
      }
    } else {
      syncRoomScreenWakeLock();
    }
  });
  setInterval(function () {
    syncRoomScreenWakeLock();
    syncRoomBackgroundGeolocation();
  }, 5000);

  window.azPreloadMapEngine = function () {
    if (typeof maplibregl !== "undefined" || document.getElementById("az-maplibre-loader")) return true;
    const pol = typeof window.azGetMapPrecacheDataPolicy === "function" ? window.azGetMapPrecacheDataPolicy() : "wifi_and_mobile";
    if (pol === "off") return false;
    try {
      const s = document.createElement("script");
      s.id = "az-maplibre-loader";
      s.src = "./vendor/maplibre-gl.js";
      s.async = true;
      s.onload = () => {
        if (window.azimuteCurrentViewId === "gps" && typeof initAzimuteGeo === "function") initAzimuteGeo();
      };
      s.onerror = () => { try { s.remove(); } catch (_) {} };
      document.head.appendChild(s);
      return true;
    } catch (_) {
      return false;
    }
  };
})();

;(function () {
  function updateHomeLiveClock() {
    const el = document.getElementById("hudHomeLiveDateTime");
    if (!el) return;
    const now = new Date();
    const d = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const t = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    el.textContent = d + " • " + t;
  }
  updateHomeLiveClock();
  setInterval(updateHomeLiveClock, 1000);
})();
