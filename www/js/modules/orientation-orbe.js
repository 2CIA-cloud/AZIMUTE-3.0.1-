/* AZIMUTE — js/modules/orientation-orbe.js (Modulo isolado de orientacao, bussola, direcao do mapa e ORBE) */

window.AzOrbeConfig = { minTickMs: 65, rawDeadzoneDeg: 3, visualDeadzoneDeg: 0.8 };

        // ================= BÚSSOLA DIGITAL REAL (DeviceOrientationEvent) =================
        let azimuteCompassActive = false;
        let azimuteCompassLastValidTime = 0;
        let azimuteCompassListenersAttached = false;

        const AZIMUTE_CARDINAIS_PT = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
        const AZIMUTE_CARDINAIS_NOMES_PT = {
            'N': 'Norte (0°)',
            'NE': 'Nordeste (45°)',
            'L': 'Leste (90°)',
            'SE': 'Sudeste (135°)',
            'S': 'Sul (180°)',
            'SO': 'Sudoeste (225°)',
            'O': 'Oeste (270°)',
            'NO': 'Noroeste (315°)'
        };

        // Obtém o ângulo de compensação da tela a partir do navegador/SO
        function getAzimuteScreenOrientationOffset() {
            let angle = 0;
            if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
                angle = ((window.screen.orientation.angle % 360) + 360) % 360;
            } else if (typeof window.orientation === 'number') {
                angle = ((window.orientation % 360) + 360) % 360;
            }
            const badge = document.getElementById('compassAxisCompBadge');
            if (badge) {
                if (angle !== 0) {
                    badge.textContent = 'Eixo: Rotação de Tela (+' + angle + '°)';
                    badge.className = 'text-[12px] font-mono bg-pmmg-khakiBadge text-pmmg-gold px-2.5 py-1 rounded-lg border border-pmmg-gold/40';
                } else {
                    badge.textContent = 'Eixo: Vertical Padrão (0°)';
                    badge.className = 'text-[12px] font-mono bg-pmmg-dark text-gray-300 px-2.5 py-1 rounded-lg border border-pmmg-border';
                }
            }
            return angle;
        }

        function setCompassSensorUnavailable(reasonText) {
            azimuteCompassActive = false;
            const stateBadge = document.getElementById('compassSensorStateBadge');
            const unavailBox = document.getElementById('compassUnavailableAlert');
            const unavailSub = document.getElementById('compassUnavailableSubtext');
            const activeBox = document.getElementById('compassActiveReadout');
            const dialSvg = document.getElementById('compassDialSvg');

            if (stateBadge) {
                stateBadge.textContent = 'SENSOR INDISPONÍVEL';
                stateBadge.className = 'px-2 py-0.5 rounded text-[12px] font-extrabold uppercase bg-red-950 text-red-400 border border-red-500/50';
            }
            if (unavailBox) unavailBox.classList.remove('hidden');
            if (activeBox) activeBox.classList.add('hidden');
            if (unavailSub && reasonText) unavailSub.textContent = reasonText;
            if (dialSvg) dialSvg.style.transform = 'rotate(0deg)';
        }

        let orbeSmoothedHeading = null;

        function updateCompassUiWithValidHeading(headingDeg) {
            azimuteCompassActive = true;
            azimuteCompassLastValidTime = Date.now();

            const rawNorm = ((headingDeg % 360) + 360) % 360;
            if (orbeSmoothedHeading === null) {
                orbeSmoothedHeading = rawNorm;
            } else {
                let delta = rawNorm - orbeSmoothedHeading;
                if (delta > 180) delta -= 360;
                if (delta < -180) delta += 360;
                if (Math.abs(delta) < 1.2) {
                    return;
                }
                orbeSmoothedHeading = ((orbeSmoothedHeading + delta * 0.35) % 360 + 360) % 360;
            }

            const normDeg = orbeSmoothedHeading;
            const roundedDeg = Math.round(normDeg) % 360;
            const idx = Math.round(normDeg / 45) % 8;
            const cardinalPt = AZIMUTE_CARDINAIS_PT[idx];
            const cardinalFull = AZIMUTE_CARDINAIS_NOMES_PT[cardinalPt] || cardinalPt;

            const stateBadge = document.getElementById('compassSensorStateBadge');
            const unavailBox = document.getElementById('compassUnavailableAlert');
            const activeBox = document.getElementById('compassActiveReadout');
            const degEl = document.getElementById('compassDegreeValue');
            const cardEl = document.getElementById('compassCardinalPt');
            const fullEl = document.getElementById('compassCardinalFullPt');
            const dialSvg = document.getElementById('compassDialSvg');

            if (stateBadge) {
                stateBadge.textContent = 'SENSOR ATIVO';
                stateBadge.className = 'px-2 py-0.5 rounded text-[12px] font-extrabold uppercase bg-emerald-950 text-emerald-400 border border-emerald-500/50';
            }
            if (unavailBox) unavailBox.classList.add('hidden');
            if (activeBox) activeBox.classList.remove('hidden');
            if (degEl) degEl.textContent = roundedDeg + '°';
            if (cardEl) cardEl.textContent = cardinalPt;
            const compHdrLbl = document.getElementById('lblDigitalCompassToggle');
            if (compHdrLbl) compHdrLbl.textContent = roundedDeg + '° ' + cardinalPt;
            if (fullEl) fullEl.textContent = 'Direção: ' + cardinalFull;
            if (dialSvg) dialSvg.style.transform = 'rotate(' + (-normDeg).toFixed(1) + 'deg)';
        }

        function computeOrbeTiltCompensatedHeading(ev, screenOffset) {
            if (!ev || typeof ev.alpha !== 'number' || isNaN(ev.alpha)) return null;
            if (window.AzRuntime && window.AzRuntime.compass && typeof window.AzRuntime.compass.computeHeading === 'function') {
                return window.AzRuntime.compass.computeHeading(ev, screenOffset);
            }
            return ((360 - ev.alpha + (Number(screenOffset) || 0)) % 360 + 360) % 360;
        }

        function handleAzimuteDeviceOrientation(ev) {
            let screenHeading = null;
            const screenOffset = getAzimuteScreenOrientationOffset();

            // 1. iOS (webkitCompassHeading)
            if (typeof ev.webkitCompassHeading === 'number' && !isNaN(ev.webkitCompassHeading)) {
                if (typeof ev.webkitCompassAccuracy === 'number' && ev.webkitCompassAccuracy > 45) return;
                window._azimuteHasAbsoluteOrientation = true;
                screenHeading = ((ev.webkitCompassHeading + screenOffset) % 360 + 360) % 360;
            }
            // 2. Android / Padrão W3C (somente referencial magnético absoluto)
            else if (ev.alpha !== null && ev.alpha !== undefined && typeof ev.alpha === 'number' && !isNaN(ev.alpha)) {
                const isAbs = ev.type === 'deviceorientationabsolute' || ev.absolute === true;
                if (!isAbs) {
                    return;
                }
                window._azimuteHasAbsoluteOrientation = true;
                screenHeading = computeOrbeTiltCompensatedHeading(ev, screenOffset);
            }

            if (screenHeading === null || isNaN(screenHeading)) {
                if (!azimuteCompassActive) {
                    setCompassSensorUnavailable('Dispositivo sem magnetômetro ativo ou leitura inválida.');
                }
                return;
            }

            updateCompassUiWithValidHeading(getAzimuteFinalHeadingOr(((screenHeading + 180) % 360 + 360) % 360));
        }

        let _azOrbeCompassUnsub = null;
        function attachAzimuteCompassListeners() {
            if (window.AzRuntime && window.AzRuntime.compass) {
                if (!_azOrbeCompassUnsub) {
                    _azOrbeCompassUnsub = window.AzRuntime.compass.subscribe(function(data) {
                        if (!data || data.isAbsolute === false) return;
                        const screenOffset = getAzimuteScreenOrientationOffset();
                        const headingVal = typeof data.headingDeg === 'number'
                            ? data.headingDeg
                            : (typeof data.compensatedDeg === 'number'
                                ? data.compensatedDeg
                                : (typeof data.rawDeg === 'number' ? ((data.rawDeg + screenOffset + 360) % 360) : NaN));
                        if (typeof headingVal !== 'number' || isNaN(headingVal)) return;
                        updateCompassUiWithValidHeading(getAzimuteFinalHeadingOr(headingVal));
                    });
                }
                if (!window.AzRuntime.compass.start()) {
                    setCompassSensorUnavailable('Este navegador/dispositivo não suporta DeviceOrientationEvent.');
                    return;
                }
                azimuteCompassListenersAttached = true;
            } else {
                if (typeof window.DeviceOrientationEvent === 'undefined') {
                    setCompassSensorUnavailable('Este navegador/dispositivo não suporta DeviceOrientationEvent.');
                    return;
                }
                if (!azimuteCompassListenersAttached) {
                    azimuteCompassListenersAttached = true;
                    if ('ondeviceorientationabsolute'in window) {
                        window.addEventListener('deviceorientationabsolute', handleAzimuteDeviceOrientation, true);
                    }
                    window.addEventListener('deviceorientation', handleAzimuteDeviceOrientation, true);
                }
            }
            // Verifica após 2.5s se alguma leitura real chegou; caso contrário, mantém o aviso claro SENSOR INDISPONÍVEL
            setTimeout(() => {
                if (!azimuteCompassActive && !window._azSensorsDisabled) {
                    setCompassSensorUnavailable('Nenhuma leitura magnética recebida do hardware (Sensor Indisponível neste aparelho).');
                }
            }, 2500);
        }

        // Rumo final (sensor + 180 nativo + offset CAL) vindo do map-core; fallback = leitura crua
        function getAzimuteFinalHeadingOr(fallbackDeg) {
            try {
                if (typeof window.AzimuteGetFinalHeading === 'function') {
                    const v = window.AzimuteGetFinalHeading();
                    if (typeof v === 'number' && isFinite(v)) return v;
                }
            } catch (_) {}
            return fallbackDeg;
        }

        // Pulso do ORBE: le o mesmo rumo final compensado, atualiza o dial e dispara o sonar do map-core
        window.azOrbePulse = function() {
            const h = getAzimuteFinalHeadingOr(null);
            if (h !== null) updateCompassUiWithValidHeading(h);
            if (typeof window.AzimuteOrbePulse === 'function') window.AzimuteOrbePulse();
        };

        window.azSetCompassEnabled = function(enabled) {
            const on = Boolean(enabled);
            window._azSensorsDisabled = !on;
            if (!on) {
                if (window.AzRuntime && window.AzRuntime.compass && typeof window.AzRuntime.compass.stop === 'function') {
                    window.AzRuntime.compass.stop();
                }
                if (azimuteCompassListenersAttached) {
                    try { window.removeEventListener('deviceorientationabsolute', handleAzimuteDeviceOrientation, true); } catch (_) {}
                    try { window.removeEventListener('deviceorientation', handleAzimuteDeviceOrientation, true); } catch (_) {}
                    azimuteCompassListenersAttached = false;
                }
                azimuteCompassActive = false;
                return false;
            }
            attachAzimuteCompassListeners();
            return true;
        };

        window.requestAzimuteCompassPermission = async function() {
            getAzimuteScreenOrientationOffset();
            if (typeof window.DeviceOrientationEvent === 'undefined') {
                setCompassSensorUnavailable('Dispositivo sem suporte ao sensor de bússola.');
                if (typeof showToast === 'function') showToast('SENSOR INDISPONÍVEL neste aparelho.');
                return;
            }
            // iOS 13+ exige solicitação explícita de permissão via gesto do usuário
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                try {
                    const permState = await DeviceOrientationEvent.requestPermission();
                    if (permState === 'granted') {
                        attachAzimuteCompassListeners();
                        if (typeof showToast === 'function') showToast('Permissão de sensor concedida! Gire o aparelho.');
                    } else {
                        setCompassSensorUnavailable('Permissão negada pelo sistema para leitura do sensor.');
                        if (typeof showToast === 'function') showToast('Permissão do sensor negada.');
                    }
                } catch (err) {
                    setCompassSensorUnavailable('Não foi possível ativar o sensor (requer HTTPS ou sensor ausente).');
                }
            } else {
                // Android e demais navegadores
                attachAzimuteCompassListeners();
                if (azimuteCompassActive) {
                    if (typeof showToast === 'function') showToast('Bússola digital ativa e calibrada!');
                } else {
                    if (typeof showToast === 'function') showToast('Verificando sensor magnético do aparelho...');
                }
            }
        };

        window.addEventListener('orientationchange', () =>setTimeout(getAzimuteScreenOrientationOffset, 150));
        window.addEventListener('resize', getAzimuteScreenOrientationOffset);

        // Inicia o GPS continuamente e mantém somente busca de Hospitais em segundo plano (Clima/Conectividade sob demanda)
        document.addEventListener('DOMContentLoaded', () => {
            updateOfflineProximityData(azimuteLastGeoLat || -19.9162, azimuteLastGeoLon || -44.0809, 15);
            setInterval(() => {
                if (document.hidden) return;
                updateOfflineProximityData(azimuteLastGeoLat || -19.9162, azimuteLastGeoLon || -44.0809, 15);
            }, 30000);
            startAzimuteLiveGps();
            getAzimuteScreenOrientationOffset();
            if (typeof window.DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function') {
                attachAzimuteCompassListeners();
            } else {
                setCompassSensorUnavailable('Toque em "Ativar / Permitir Sensor"para habilitar a bússola.');
            }
        });

        window.toggleDigitalCompassBox = function(forceOpen = null) {
            const body = document.getElementById('digitalCompassExpandableBody');
            const lbl = document.getElementById('lblDigitalCompassToggle');
            const icon = document.getElementById('iconDigitalCompassChevron');
            if (!body) return;
            const shouldOpen = forceOpen !== null ? forceOpen : body.classList.contains('hidden');
            if (shouldOpen) {
                body.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
                if (icon) icon.style.transform = 'rotate(180deg)';
            } else {
                body.classList.add('hidden');
                if (lbl) lbl.textContent = 'Abrir';
                if (icon) icon.style.transform = 'rotate(0deg)';
            }
        };

        window.showCompassHorizontalInfoTip = function(ev) {
            if (ev && typeof ev.stopPropagation === 'function') {
                ev.stopPropagation();
            }
            const tipEl = document.getElementById('compassHorizontalInfoToast');
            if (!tipEl) return;
            tipEl.classList.remove('hidden');
            if (compassInfoTipTimer) clearTimeout(compassInfoTipTimer);
            compassInfoTipTimer = setTimeout(() => {
                tipEl.classList.add('hidden');
            }, 5000);
        };
