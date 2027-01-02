/* AZIMUTE v3.0.1 — www/js/modules/aph/aph-offline.js (6 Protocolos APH + Metrônomo RCP carregados sob demanda) */
        // ================= PROTOCOLOS APH 100% OFFLINE (6 PROTOCOLOS OBJETIVOS) & ASSISTENTE NOTEBOOKLM =================
        function toggleGenericAphBox(bodyId, lblId, icoId, forceOpen = null) {
            const body = document.getElementById(bodyId);
            const lbl = document.getElementById(lblId);
            const icon = document.getElementById(icoId);
            if (!body) return;
            const shouldOpen = forceOpen !== null ? forceOpen : body.classList.contains('hidden');
            body.classList.toggle('hidden', !shouldOpen);
            if (lbl) lbl.textContent = shouldOpen ? 'Fechar' : 'Abrir';
            if (icon) icon.style.transform = shouldOpen ? 'rotate(180deg)' : 'rotate(0deg)';
        }

        window.toggleAphProntuarioBox = function(forceOpen = null) {
            toggleGenericAphBox('aphProntuarioBody', 'lblAphProntuarioToggle', 'icoAphProntuarioChevron', forceOpen);
        };

        window.toggleAphIfakBox = function(forceOpen = null) {
            toggleGenericAphBox('aphIfakBody', 'lblAphIfakToggle', 'icoAphIfakChevron', forceOpen);
        };

        window.toggleAphPharmacyBox = function(forceOpen = null) {
            toggleGenericAphBox('aphPharmacyBody', 'lblAphPharmacyToggle', 'icoAphPharmacyChevron', forceOpen);
        };

        window.toggleAphTacticalAssistBox = function(forceOpen = null) {
            toggleGenericAphBox('aphTacticalAssistBody', 'lblAphTacticalAssistToggle', 'icoAphTacticalAssistChevron', forceOpen);
            if (typeof renderVictimsTabs === 'function') renderVictimsTabs();
            if (typeof renderMannequin === 'function') renderMannequin();
        };

        window.toggleSaudeSmartHospitalBox = function(forceOpen = null) {
            const body = document.getElementById('saudeSmartHospitalExpandableBody');
            const lbl = document.getElementById('lblSaudeSmartHospitalToggle');
            const icon = document.getElementById('iconSaudeSmartHospitalChevron');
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

        window.toggleSaudeAssistantIaBox = function(forceOpen = null) {
            const body = document.getElementById('saudeAssistantIaExpandableBody');
            const lbl = document.getElementById('lblSaudeAssistantIaToggle');
            const icon = document.getElementById('iconSaudeAssistantIaChevron');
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

        window.toggleSaudeHospitalNetworkListBox = function(forceOpen = null) {
            const body = document.getElementById('saudeHospitalNetworkListExpandableBody');
            const lbl = document.getElementById('lblSaudeHospitalNetworkListToggle');
            const icon = document.getElementById('iconSaudeHospitalNetworkListChevron');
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

        function renderCanonicalMarchDidacticList() {
            const listEl = document.getElementById('aphMarchDidacticStepsList');
            if (!listEl) return;
            const steps = (window.AzContracts && Array.isArray(window.AzContracts.MARCH_PROTOCOL_STEPS))
                ? window.AzContracts.MARCH_PROTOCOL_STEPS
                : [];
            if (!steps.length) return;
            listEl.innerHTML = steps.map(function (st) {
                return '<div class="bg-[#161616] p-3.5 rounded-xl border border-[#C5A869]/45 space-y-1.5">' +
                    '<div class="flex items-center gap-2.5">' +
                    '<span class="w-7 h-7 rounded-lg bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869]/60 font-military text-xl font-bold flex items-center justify-center shrink-0 leading-none">' + st.code + '</span>' +
                    '<strong class="text-[#C5A869] font-extrabold uppercase tracking-wide text-xs sm:text-sm">' + st.title + '</strong>' +
                    '</div>' +
                    '<p class="text-xs text-[#F0F0F0] leading-relaxed pl-0.5">' + st.body + '</p>' +
                    '</div>';
            }).join('');
        }

        window.toggleAphMarchProtocolBox = function(forceOpen = null) {
            const box = document.getElementById('aphMarchProtocolExpandableBody');
            const lbl = document.getElementById('lblAphMarchProtocolToggle');
            const ico = document.getElementById('icoAphMarchProtocolChevron');
            if (!box) return;
            const willOpen = forceOpen !== null ? forceOpen : box.classList.contains('hidden');
            if (willOpen) {
                renderCanonicalMarchDidacticList();
                box.classList.remove('hidden');
                if (lbl) lbl.textContent = 'Fechar';
                if (ico) ico.style.transform = 'rotate(180deg)';
            } else {
                box.classList.add('hidden');
                if (lbl) lbl.textContent = 'Abrir';
                if (ico) ico.style.transform = 'rotate(0deg)';
            }
        };

        renderCanonicalMarchDidacticList();

        window.toggleOfflineAphGuideBox = function(forceOpen = null) {
            const body = document.getElementById('offlineAphGuideExpandableBody');
            const lbl = document.getElementById('lblOfflineAphGuideToggle');
            const icon = document.getElementById('iconOfflineAphGuideChevron');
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

        window.toggleRcpMetronomeModuleBox = function(forceOpen = null) {
            const body = document.getElementById('rcpMetronomeExpandableBody');
            const lbl = document.getElementById('lblRcpMetronomeModuleToggle');
            const icon = document.getElementById('iconRcpMetronomeModuleChevron');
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

        const AZIMUTE_APH_OFFLINE_PROTOCOLS = {
            hemorragia: {
                badge: 'APH OFFLINE • PROTOCOLO M.A.R.C.H.',
                title: '1. M.A.R.C.H. & Hemorragia Exsanguinante',
                source: 'Referência: Fonte Única AzContracts M.A.R.C.H. / TCCC',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-red-950/50 border border-red-500/40 rounded-xl p-3">
                        <strong class="text-red-300 block mb-1 uppercase">Sequência M.A.R.C.H. (Fonte Única AZIMUTE)</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            ${(window.AzContracts && Array.isArray(window.AzContracts.MARCH_PROTOCOL_STEPS) ? window.AzContracts.MARCH_PROTOCOL_STEPS : []).map(function (st) {
                                return '<li><strong>' + st.code + '</strong> — ' + st.shortBullet + '</li>';
                            }).join('')}
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">Torniquete (Extremidades)</strong>
                        <p><strong>Indicação:</strong> Sangramento arterial pulsátil, jato contínuo, poça em expansão ou amputação.</p>
                        <p><strong>Aplicação:</strong> 5 a 7 cm acima da lesão (ou <em>alto e apertado</em> sobre a roupa se sob fogo), evitando articulações. Aperte a fita até cessar o sangramento distal e o pulso distal; trave a haste e registre o horário.</p>
                        <p><strong>Regra crítica:</strong> Nunca afrouxe o torniquete em campo. Se persistir sangramento, aplique um 2º torniquete imediatamente acima do 1º.</p>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">Áreas Juncionais (Pescoço, Axila, Virilha)</strong>
                        <p>Realize <strong>empacotamento (wound packing)</strong> profundo com gaze hemostática (ou gaze estéril) direto no foco vascular e mantenha <strong>pressão direta contínua por 3 a 5 minutos</strong>, seguida de bandagem compressiva.</p>
                    </div>
                </div>`
            },
            vias_aereas: {
                badge: 'APH • A & R (M.A.R.C.H.)',
                title: '2. Vias Aéreas & Trauma Torácico',
                source: 'Referência: TCCC / PHTLS / Diretrizes APH Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-sky-950/40 border border-sky-500/40 rounded-xl p-3 space-y-1.5">
                        <strong class="text-sky-300 block uppercase">A — Desobstrução e Manutenção de Vias Aéreas</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li>Inspecione cavidade oral (sangue, vômito, dentes, corpos estranhos) e remova com pinça ou aspiração.</li>
                            <li><strong>Sem suspeita cervical:</strong> inclinação da cabeça e elevação do mento (<em>Chin Lift</em>).</li>
                            <li><strong>Com suspeita cervical:</strong> anteriorização da mandíbula (<em>Jaw Thrust</em>).</li>
                            <li><strong>Cânula Nasofaríngea (CNF):</strong> medir da ponta do nariz ao lóbulo da orelha; lubrificar e inserir perpendicularmente. <em>Contraindicada</em> se suspeita de fratura de base de crânio (rinorreia/otorreia liquórica).</li>
                            <li><strong>Vítima inconsciente respirando:</strong> posição lateral de segurança (recuperação) se coluna estável.</li>
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">R — Trauma Torácico (Pneumotórax Aberto / Hipertensivo)</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li><strong>Ferimento torácico soprante:</strong> aplique <strong>Selo de Tórax Valvulado</strong> (ou curativo oclusivo de 3 pontas como contingência) na expiração, cobrindo entrada e saída.</li>
                            <li><strong>Sinais de Pneumotórax Hipertensivo:</strong> dispneia severa, turgência jugular, ausência de murmúrio vesicular unilateral, desvio de traqueia (tardio) e choque. Requer descompressão torácica por equipe habilitada e evacuação imediata (<em>Load and Go</em>).</li>
                        </ul>
                    </div>
                </div>`
            },
            queimaduras: {
                badge: 'APH • LESÃO TÉRMICA & HIPOTERMIA',
                title: '3. Queimaduras & Controle de Hipotermia',
                source: 'Referência: PHTLS / ABLS / Diretrizes APH Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-orange-950/40 border border-orange-500/40 rounded-xl p-3 space-y-1.5">
                        <strong class="text-orange-300 block uppercase">Conduta Imediata</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li>Interrompa o processo de queima (afaste fonte térmica/elétrica com segurança; em química, escove pó seco antes de irrigar).</li>
                            <li>Remova anéis, relógios, cintos e roupas <strong>não aderidas</strong> à pele.</li>
                            <li><strong>Resfriamento:</strong> água corrente limpa em temperatura ambiente por até 10 min apenas em queimaduras pequenas (&lt; 10% SCQ). <strong>Nunca</strong> use gelo, pasta de dente, manteiga ou pomadas.</li>
                            <li><strong>Cobertura:</strong> envolva com plástico estéril (PVC) ou gaze seca limpa e não aderente; mantenha bolhas íntegras.</li>
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">Via Aérea Inalatória & Prevenção de Hipotermia (H)</strong>
                        <p><strong>Alerta de via aérea:</strong> fuligem nasal/oral, vibrissas queimadas, rouquidão ou estridor exigem evacuação prioritária.</p>
                        <p><strong>Prevenção de hipotermia:</strong> grandes queimados perdem calor rapidamente. Após cobrir as lesões, proteja o paciente com <strong>manta térmica aluminizada</strong> e mantenha-o seco e abrigado do vento.</p>
                    </div>
                </div>`
            },
            rcp: {
                badge: 'APH • CIRCULAÇÃO, CHOQUE & PCR',
                title: '4. RCP & Manejo do Choque / Hipotermia',
                source: 'Referência: AHA BLS / PHTLS / Diretrizes APH Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 space-y-1.5">
                        <strong class="text-rose-300 block uppercase">Suporte Básico de Vida (PCR Não Traumática)</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li>Garanta segurança da cena; cheque responsividade e respiração/pulso carotídeo em até <strong>10 segundos</strong>.</li>
                            <li>Acione apoio/DEA imediatamente e inicie compressões torácicas no centro do tórax (metade inferior do esterno).</li>
                            <li><strong>Frequência:</strong> 100 a 120 compressões/min • <strong>Profundidade:</strong> 5 a 6 cm (adulto), permitindo retorno total do tórax.</li>
                            <li><strong>Relação:</strong> 30 compressões : 2 ventilações (com barreira/BVM) ou compressões contínuas até chegada do DEA.</li>
                            <li>Ligue o DEA assim que disponível e siga os comandos de voz sem interromper compressões além de 10s.</li>
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">C & H — Choque Hipovolêmico e Tríade Letal</strong>
                        <p><strong>Sinais de choque:</strong> taquicardia, pulso radial fraco/ausente, pele fria/pegajosa, rebaixamento do nível de consciência.</p>
                        <p><strong>Conduta:</strong> controle toda hemorragia externa, mantenha decúbito dorsal, isole do solo frio, seque roupas molhadas e aplique <strong>manta térmica</strong> para evitar a tríade letal (hipotermia + acidose + coagulopatia).</p>
                    </div>
                </div>`
            },
            ovace: {
                badge: 'APH • OBSTRUÇÃO DE VIAS AÉREAS',
                title: '5. Desengasgamento (OVACE)',
                source: 'Referência: AHA / Protocolos de Emergência Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 space-y-1.5">
                        <strong class="text-amber-300 block uppercase">Adulto e Criança (&gt; 1 ano) — Obstrução Grave</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li><strong>Tosse eficaz:</strong> apenas incentive a continuar tossindo; não bata nas costas.</li>
                            <li><strong>Obstrução grave (sem som/tosse, cianose, mãos no pescoço):</strong> alterne <strong>5 golpes interescapulares</strong> firmes com <strong>5 compressões abdominais (Heimlich)</strong> em "J" para dentro e para cima, acima da cicatriz umbilical.</li>
                            <li><strong>Gestantes / Obesos:</strong> substitua por compressões torácicas no centro do esterno.</li>
                            <li><strong>Se ficar inconsciente:</strong> apoie no solo, acione apoio e inicie <strong>RCP</strong> (inspecione a boca antes de ventilar).</li>
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">Lactente (&lt; 1 ano)</strong>
                        <p>Apoie em decúbito ventral sobre o antebraço (cabeça mais baixa que o tronco, sustentando a mandíbula): <strong>5 tapas interescapulares</strong> + gire em bloco e aplique <strong>5 compressões torácicas</strong> com dois dedos na linha intermamilar. Nunca faça compressão abdominal em lactentes.</p>
                    </div>
                </div>`
            },
            parto: {
                badge: 'APH • EMERGÊNCIA OBSTÉTRICA',
                title: '6. Gestantes / Parto de Emergência',
                source: 'Referência: PHTLS / Protocolos Obstétricos Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3 space-y-1.5">
                        <strong class="text-emerald-300 block uppercase">Gestante Traumatizada ou em Trabalho de Parto</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li><strong>Posição:</strong> se &ge; 20 semanas, incline o tronco/prancha <strong>15° a 30° para a esquerda</strong> (ou desloque manualmente o útero para a esquerda) para evitar compressão da veia cava inferior.</li>
                            <li><strong>Sinais de parto iminente:</strong> contrações &lt; 2 min, ruptura de bolsa, sensação de evacuação ou coroamento (cabeça visível). Não tente retardar o parto.</li>
                        </ul>
                    </div>
                    <div class="bg-pmmg-card border border-pmmg-border rounded-xl p-3 space-y-1.5">
                        <strong class="text-pmmg-khaki block uppercase">Assistência ao Parto & Recém-Nascido</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li>Amparar a cabeça fetal suavemente sem puxar; verificar se há circular de cordão no pescoço e deslizar com delicadeza.</li>
                            <li>Após saída dos ombros e corpo, segure firme (bebê é escorregadio), seque vigorosamente, aspire boca/nariz apenas se obstruído e <strong>aqueça imediatamente</strong> junto ao tórax materno com manta térmica/panos secos.</li>
                            <li>Não puxe o cordão nem a placenta; transporte mãe e RN aquecidos e monitore sangramento pós-parto (massagem uterina suave se atonia).</li>
                        </ul>
                    </div>
                </div>`
            }
        };

        window.AzAphProtocols = Object.freeze({
            version: '3.0.2',
            keys: Object.freeze(['hemorragia', 'vias_aereas', 'queimaduras', 'rcp', 'ovace', 'parto']),
            items: Object.freeze(Object.assign({}, AZIMUTE_APH_OFFLINE_PROTOCOLS))
        });

        window.openOfflineAphProtocol = function(protocolKey) {
            const modal = document.getElementById('offlineAphProtocolModal');
            const badgeEl = document.getElementById('aphModalBadge');
            const titleEl = document.getElementById('aphModalTitle');
            const bodyEl = document.getElementById('aphModalBody');
            const sourceEl = document.getElementById('aphModalSourceFooter');
            const proto = AZIMUTE_APH_OFFLINE_PROTOCOLS[protocolKey];
            if (!modal || !proto) return;

            if (badgeEl) badgeEl.textContent = proto.badge;
            if (titleEl) titleEl.textContent = proto.title;
            if (bodyEl) bodyEl.innerHTML = proto.html;
            if (sourceEl) sourceEl.textContent = proto.source;

            ['hemorragia', 'vias_aereas', 'queimaduras', 'rcp', 'ovace', 'parto'].forEach(k => {
                const pill = document.getElementById('aph-pill-' + k);
                if (!pill) return;
                pill.className = (k === protocolKey)
                    ? 'px-2.5 py-1 rounded-lg font-extrabold border border-pmmg-khaki bg-pmmg-khaki text-pmmg-black shrink-0'
                    : 'px-2.5 py-1 rounded-lg font-bold border border-pmmg-border bg-pmmg-card text-gray-300 hover:text-white shrink-0';
            });

            modal.classList.remove('hidden');
            if (typeof lucide !== 'undefined') lucide.createIcons();
        };

        window.closeOfflineAphProtocol = function() {
            const modal = document.getElementById('offlineAphProtocolModal');
            if (modal) modal.classList.add('hidden');
        };

        const DEFAULT_APH_NOTEBOOKLM_URL = 'https://notebook.google.com/notebook/1a62ae4d-eed3-405b-bfb7-f3cdf3fd961e';

        window.toggleConfigNotebookLmUrl = function() {
            const box = document.getElementById('notebookLmUrlConfigBox');
            const inp = document.getElementById('inputNotebookLmAphUrl');
            if (!box) return;
            box.classList.toggle('hidden');
            if (!box.classList.contains('hidden') && inp) {
                try {
                    inp.value = localStorage.getItem('azimute_notebooklm_aph_url_v2') || DEFAULT_APH_NOTEBOOKLM_URL;
                } catch (e) {}
            }
        };

        window.saveNotebookLmAphUrl = function() {
            const inp = document.getElementById('inputNotebookLmAphUrl');
            const btn = document.getElementById('btnOpenNotebookLmAph');
            const box = document.getElementById('notebookLmUrlConfigBox');
            if (!inp || !btn) return;
            const url = (inp.value || '').trim() || DEFAULT_APH_NOTEBOOKLM_URL;
            btn.href = url;
            try { localStorage.setItem('azimute_notebooklm_aph_url_v2', url); } catch (e) {}
            if (box) box.classList.add('hidden');
            if (typeof showToast === 'function') showToast('Link do Assistente NotebookLM salvo!');
        };

        (function initSavedNotebookLmUrl() {
            try {
                const savedUrl = localStorage.getItem('azimute_notebooklm_aph_url_v2') || DEFAULT_APH_NOTEBOOKLM_URL;
                const apply = () => {
                    const btn = document.getElementById('btnOpenNotebookLmAph');
                    if (btn) btn.href = savedUrl;
                };
                if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
                else apply();
            } catch (e) {}
        })();

        let azimuteAudioCtx = null;

        function getAzimuteAudioContext() {
            if (!azimuteAudioCtx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) {
                    azimuteAudioCtx = new AudioCtx();
                }
            }
            if (azimuteAudioCtx && azimuteAudioCtx.state === 'suspended') {
                azimuteAudioCtx.resume();
            }
            return azimuteAudioCtx;
        }

        const azimuteRcpMetronomes = {
            adult: {
                running: false,
                bpm: 110,
                targetRatio: 30,
                beatInCycle: 0,
                totalBeats: 0,
                secondsLeft: 120,
                cycleNumber: 1,
                beatIntervalId: null,
                timerIntervalId: null
            },
            pediatric: {
                running: false,
                bpm: 110,
                targetRatio: 15,
                beatInCycle: 0,
                totalBeats: 0,
                secondsLeft: 120,
                cycleNumber: 1,
                beatIntervalId: null,
                timerIntervalId: null
            }
        };

        let azimuteRcpAudioMuted = false;
        window.azToggleRcpAudioMute = function() {
            azimuteRcpAudioMuted = !azimuteRcpAudioMuted;
            const btn = document.getElementById('btnToggleRcpAudioMute');
            if (btn) {
                btn.textContent = azimuteRcpAudioMuted ? 'SOM APH: MUDO' : 'SOM APH: ATIVO';
                btn.classList.toggle('border-red-500/60', azimuteRcpAudioMuted);
                btn.classList.toggle('text-red-300', azimuteRcpAudioMuted);
                btn.classList.toggle('border-pmmg-gold/60', !azimuteRcpAudioMuted);
                btn.classList.toggle('text-pmmg-khaki', !azimuteRcpAudioMuted);
            }
            if (typeof showToast === 'function') {
                showToast(azimuteRcpAudioMuted ? 'Bipes do metrônomo APH silenciados (pulso visual ativo).' : 'Bipes do metrônomo APH ativados.');
            }
        };
        window.azIsRcpAudioMuted = function() {
            return Boolean(azimuteRcpAudioMuted);
        };

        // Emite o bipe sonoro de cada compressão via Web Audio API (100% offline)
        function playRcpCompressionBeep(type, isCycleEndBeat) {
            if (azimuteRcpAudioMuted) return;
            try {
                const ctx = getAzimuteAudioContext();
                if (!ctx) return;
                const now = ctx.currentTime;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                // Frequência audível e nítida em ambiente externo; tom levemente mais agudo no fechamento do subciclo (30 ou 15)
                if (type === 'adult') {
                    osc.frequency.setValueAtTime(isCycleEndBeat ? 1180 : 880, now);
                } else {
                    osc.frequency.setValueAtTime(isCycleEndBeat ? 1320 : 980, now);
                }
                osc.type = 'triangle';

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.exponentialRampToValueAtTime(0.45, now + 0.008);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 0.08);
            } catch (e) {}
        }

        // Emite som diferenciado (alarme triplo ascendente) ao fechar cada ciclo de 2 minutos
        function playRcpTwoMinuteCycleAlarm() {
            if (azimuteRcpAudioMuted) return;
            try {
                const ctx = getAzimuteAudioContext();
                if (!ctx) return;
                const now = ctx.currentTime;
                const notes = [660, 880, 1320, 1760];
                notes.forEach((freq, idx) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const startT = now + idx * 0.14;
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(freq, startT);

                    gain.gain.setValueAtTime(0.001, startT);
                    gain.gain.exponentialRampToValueAtTime(0.5, startT + 0.015);
                    gain.gain.exponentialRampToValueAtTime(0.001, startT + 0.12);

                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(startT);
                    osc.stop(startT + 0.13);
                });
            } catch (e) {}
        }

        // Gera o pulso luminoso na tela sincronizado com o bipe sonoro
        function triggerRcpVisualPulse(type, beatInCycle, targetRatio) {
            const orb = document.getElementById('rcpPulseOrb-' + type);
            const flashBox = document.getElementById('rcpVisualFlashBox-' + type);
            const card = document.getElementById('rcpMetroCard-' + type);
            const beatCounter = document.getElementById('rcpBeatCounter-' + type);
            const led = document.getElementById('rcpBeatLed-' + type);

            if (led) {
                const isEnd = (beatInCycle === targetRatio);
                const ledColor = isEnd ? '#EF4444' : '#C5A869';
                const ledGlow = isEnd ? '0 0 12px rgba(239,68,68,0.85)' : '0 0 12px rgba(197,168,105,0.85)';
                requestAnimationFrame(() => {
                    led.style.backgroundColor = ledColor;
                    led.style.borderColor = '#FFFFFF';
                    led.style.boxShadow = ledGlow;
                    led.style.transform = 'scale(1.22)';
                });
                if (led._dimTimer) clearTimeout(led._dimTimer);
                led._dimTimer = setTimeout(() => {
                    led.style.backgroundColor = 'rgba(255,255,255,0.08)';
                    led.style.borderColor = '#3A3A40';
                    led.style.boxShadow = 'none';
                    led.style.transform = 'scale(1)';
                }, 130);
            }

            if (beatCounter) {
                beatCounter.textContent = beatInCycle + '/' + targetRatio;
            }

            if (type === 'adult') {
                if (orb) {
                    orb.className = 'w-12 h-12 rounded-2xl bg-rose-500 text-white border-2 border-[rgba(255,255,255,0.06)] flex flex-col items-center justify-center transition-all duration-75 scale-110 shadow-[0_0_22px_#f43f5e]';
                }
                if (flashBox) {
                    flashBox.className = 'bg-rose-950/90 p-3 rounded-xl border-2 border-rose-400 flex flex-col justify-between transition-all duration-75 shadow-[0_0_15px_rgba(244,63,94,0.45)]';
                }
                if (card) {
                    card.className = 'bg-pmmg-dark p-4 rounded-2xl border-2 border-rose-400 flex flex-col justify-between space-y-4 transition-all duration-75 relative overflow-hidden shadow-[0_0_25px_rgba(244,63,94,0.3)]';
                }
            } else {
                if (orb) {
                    orb.className = 'w-12 h-12 rounded-2xl bg-pmmg-khaki text-pmmg-black border-2 border-[rgba(255,255,255,0.06)] flex flex-col items-center justify-center transition-all duration-75 scale-110 shadow-[0_0_22px_#C5A869]';
                }
                if (flashBox) {
                    flashBox.className = 'bg-pmmg-khakiBadge p-3 rounded-xl border-2 border-pmmg-gold flex flex-col justify-between transition-all duration-75 shadow-[0_0_15px_rgba(197,168,105,0.45)]';
                }
                if (card) {
                    card.className = 'bg-pmmg-dark p-4 rounded-2xl border-2 border-pmmg-gold flex flex-col justify-between space-y-4 transition-all duration-75 relative overflow-hidden shadow-[0_0_25px_rgba(197,168,105,0.3)]';
                }
            }

            setTimeout(() => {
                if (type === 'adult') {
                    if (orb) orb.className = 'w-12 h-12 rounded-2xl bg-pmmg-card border-2 border-red-500/60 flex flex-col items-center justify-center transition-all duration-75 shadow-inner';
                    if (flashBox) flashBox.className = 'bg-pmmg-card p-3 rounded-xl border border-pmmg-border flex flex-col justify-between transition-all duration-75';
                    if (card) card.className = 'bg-pmmg-dark p-4 rounded-2xl border-2 border-red-500/60 flex flex-col justify-between space-y-4 transition-all duration-100 relative overflow-hidden';
                } else {
                    if (orb) orb.className = 'w-12 h-12 rounded-2xl bg-pmmg-card border-2 border-pmmg-gold/60 flex flex-col items-center justify-center transition-all duration-75 shadow-inner';
                    if (flashBox) flashBox.className = 'bg-pmmg-card p-3 rounded-xl border border-pmmg-border flex flex-col justify-between transition-all duration-75';
                    if (card) card.className = 'bg-pmmg-dark p-4 rounded-2xl border-2 border-pmmg-gold/60 flex flex-col justify-between space-y-4 transition-all duration-100 relative overflow-hidden';
                }
            }, 135);
        }

        function formatRcpSeconds(sec) {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
        }

        window.triggerRcpReevaluationAlert = function(type) {
            playRcpTwoMinuteCycleAlarm();
            const banner = document.getElementById('rcpCycleAlertBanner-' + type);
            if (banner) banner.classList.remove('hidden');
            if (typeof showToast === 'function') {
                showToast('MOMENTO DE REAVALIAÇÃO / TROCAR SOCORRISTA');
            }
        };

        window.acknowledgeRcpAlert = function(type) {
            const banner = document.getElementById('rcpCycleAlertBanner-' + type);
            if (banner) banner.classList.add('hidden');
        };

        function executeRcpBeatTick(type) {
            const saudeSec = document.getElementById('view-saude');
            if (saudeSec && saudeSec.classList.contains('hidden')) {
                if (typeof window.stopAllRcpMetronomes === 'function') window.stopAllRcpMetronomes();
                return;
            }
            const st = azimuteRcpMetronomes[type];
            if (!st || !st.running) return;
            st.beatInCycle = (st.beatInCycle % st.targetRatio) + 1;
            st.totalBeats += 1;
            const isEndBeat = (st.beatInCycle === st.targetRatio);
            playRcpCompressionBeep(type, isEndBeat);
            triggerRcpVisualPulse(type, st.beatInCycle, st.targetRatio);
        }

        function startRcpMetronomeLoops(type) {
            const st = azimuteRcpMetronomes[type];
            if (!st) return;
            if (st.beatIntervalId) clearInterval(st.beatIntervalId);
            if (st.timerIntervalId) clearInterval(st.timerIntervalId);

            const intervalMs = Math.round(60000 / st.bpm);
            // Primeira batida imediata ao iniciar
            executeRcpBeatTick(type);
            st.beatIntervalId = setInterval(() => {
                executeRcpBeatTick(type);
            }, intervalMs);

            st.timerIntervalId = setInterval(() => {
                if (!st.running) return;
                st.secondsLeft -= 1;
                if (st.secondsLeft <= 0) {
                    // Fechou ciclo de 2 minutos: emite som diferenciado e alerta visual obrigatório
                    window.triggerRcpReevaluationAlert(type);
                    st.cycleNumber += 1;
                    st.secondsLeft = 120;
                    const cycEl = document.getElementById('rcpCycleCount-' + type);
                    if (cycEl) cycEl.textContent = 'Ciclo #' + st.cycleNumber;
                }
                const tDisp = document.getElementById('rcpTimerDisplay-' + type);
                if (tDisp) tDisp.textContent = formatRcpSeconds(st.secondsLeft);
            }, 1000);
        }

        window.toggleRcpMetronome = function(type) {
            const otherType = (type === 'adult') ? 'pediatric' : 'adult';
            if (azimuteRcpMetronomes[otherType] && azimuteRcpMetronomes[otherType].running) {
                stopRcpMetronomeInternal(otherType);
            }

            const st = azimuteRcpMetronomes[type];
            if (!st) return;

            if (st.running) {
                stopRcpMetronomeInternal(type);
            } else {
                getAzimuteAudioContext();
                st.running = true;
                updateRcpMetronomeControlsUi(type);
            const led = document.getElementById('rcpBeatLed-' + type);
            if (led) {
                if (led._dimTimer) clearTimeout(led._dimTimer);
                led.style.backgroundColor = 'rgba(255,255,255,0.08)';
                led.style.borderColor = '#3A3A40';
                led.style.boxShadow = 'none';
                led.style.transform = 'scale(1)';
            }
                startRcpMetronomeLoops(type);
            }
        };

        function stopRcpMetronomeInternal(type) {
            const st = azimuteRcpMetronomes[type];
            if (!st) return;
            st.running = false;
            if (st.beatIntervalId) {
                clearInterval(st.beatIntervalId);
                st.beatIntervalId = null;
            }
            if (st.timerIntervalId) {
                clearInterval(st.timerIntervalId);
                st.timerIntervalId = null;
            }
            updateRcpMetronomeControlsUi(type);
            const led = document.getElementById('rcpBeatLed-' + type);
            if (led) {
                if (led._dimTimer) clearTimeout(led._dimTimer);
                led.style.backgroundColor = 'rgba(255,255,255,0.08)';
                led.style.borderColor = '#3A3A40';
                led.style.boxShadow = 'none';
                led.style.transform = 'scale(1)';
            }
        }

        function updateRcpMetronomeControlsUi(type) {
            const st = azimuteRcpMetronomes[type];
            const btn = document.getElementById('btnToggleMetro-' + type);
            const txt = document.getElementById('txtToggleMetro-' + type);
            const stateLbl = document.getElementById('rcpStateLabel-' + type);

            if (st.running) {
                if (stateLbl) {
                    stateLbl.textContent = 'ATIVO';
                    stateLbl.className = 'text-[12px] font-mono font-bold uppercase text-emerald-400 animate-pulse';
                }
                if (btn) {
                    btn.className = 'min-h-[36px] px-3 py-1.5 rounded-lg bg-[#C5A869] text-[#0D0D0D] text-xs font-bold cursor-pointer';
                }
                if (txt) {
                    txt.textContent = 'Parar';
                }
            } else {
                if (stateLbl) {
                    stateLbl.textContent = 'PARADO';
                    stateLbl.className = 'text-[12px] font-mono font-bold uppercase text-gray-400';
                }
                if (btn) {
                    btn.className = 'min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1C1C1F] border border-[rgba(255,255,255,0.06)] text-white text-xs font-semibold cursor-pointer';
                }
                if (txt) {
                    txt.textContent = 'Iniciar';
                }
            }
        }

        window.setRcpMetronomeBpm = function(type, newBpm) {
            const st = azimuteRcpMetronomes[type];
            if (!st) return;
            const clamped = Math.min(120, Math.max(100, parseInt(newBpm, 10) || 110));
            st.bpm = clamped;

            const slider = document.getElementById('rcpBpmSlider-' + type);
            const readout = document.getElementById('rcpBpmReadout-' + type);
            if (slider) slider.value = clamped;
            if (readout) {
                const colorClass = (type === 'adult') ? 'text-red-400' : 'text-pmmg-khaki';
                readout.innerHTML = `${clamped} <span class="text-xs font-normal ${colorClass}">BPM</span>`;
            }

            if (st.running) {
                if (st.beatIntervalId) clearInterval(st.beatIntervalId);
                const intervalMs = Math.round(60000 / st.bpm);
                st.beatIntervalId = setInterval(() => {
                    executeRcpBeatTick(type);
                }, intervalMs);
            }
        };

        window.stepRcpMetronomeBpm = function(type, delta) {
            const st = azimuteRcpMetronomes[type];
            if (!st) return;
            window.setRcpMetronomeBpm(type, st.bpm + delta);
        };

        window.resetRcpMetronome = function(type) {
            stopRcpMetronomeInternal(type);
            const st = azimuteRcpMetronomes[type];
            if (!st) return;
            st.beatInCycle = 0;
            st.totalBeats = 0;
            st.secondsLeft = 120;
            st.cycleNumber = 1;

            const beatCounter = document.getElementById('rcpBeatCounter-' + type);
            const led = document.getElementById('rcpBeatLed-' + type);

            if (led) {
                const isEnd = (beatInCycle === targetRatio);
                const ledColor = isEnd ? '#EF4444' : '#C5A869';
                const ledGlow = isEnd ? '0 0 12px rgba(239,68,68,0.85)' : '0 0 12px rgba(197,168,105,0.85)';
                requestAnimationFrame(() => {
                    led.style.backgroundColor = ledColor;
                    led.style.borderColor = '#FFFFFF';
                    led.style.boxShadow = ledGlow;
                    led.style.transform = 'scale(1.22)';
                });
                if (led._dimTimer) clearTimeout(led._dimTimer);
                led._dimTimer = setTimeout(() => {
                    led.style.backgroundColor = 'rgba(255,255,255,0.08)';
                    led.style.borderColor = '#3A3A40';
                    led.style.boxShadow = 'none';
                    led.style.transform = 'scale(1)';
                }, 130);
            }
            const tDisp = document.getElementById('rcpTimerDisplay-' + type);
            const cycEl = document.getElementById('rcpCycleCount-' + type);
            const banner = document.getElementById('rcpCycleAlertBanner-' + type);

            if (beatCounter) beatCounter.textContent = '0/' + st.targetRatio;
            if (tDisp) tDisp.textContent = '02:00';
            if (cycEl) cycEl.textContent = 'Ciclo #1';
            if (banner) banner.classList.add('hidden');
        };

        window.setPediatricCycleRatio = function(ratioNum) {
            const st = azimuteRcpMetronomes.pediatric;
            if (!st) return;
            st.targetRatio = (ratioNum === 30) ? 30 : 15;
            st.beatInCycle = 0;

            const b15 = document.getElementById('btnPedRatio15');
            const b30 = document.getElementById('btnPedRatio30');
            const beatCounter = document.getElementById('rcpBeatCounter-pediatric');

            if (b15 && b30) {
                if (st.targetRatio === 15) {
                    b15.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[12px] font-mono font-extrabold bg-pmmg-dark text-pmmg-khaki border border-pmmg-gold';
                    b30.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[12px] font-mono font-bold bg-pmmg-card text-gray-300 border border-pmmg-border hover:text-white';
                } else {
                    b30.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[12px] font-mono font-extrabold bg-pmmg-dark text-pmmg-khaki border border-pmmg-gold';
                    b15.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[12px] font-mono font-bold bg-pmmg-card text-gray-300 border border-pmmg-border hover:text-white';
                }
            }
            if (beatCounter) beatCounter.textContent = '0/' + st.targetRatio;
        };

window.azStopAllAphMetronomes = function() {
    stopRcpMetronomeInternal('adult');
    stopRcpMetronomeInternal('pediatric');
};

(function initAzAphAssist() {
    const TOURNIQUET_KEY = 'az_aph_tourniquet_v1';
    const CASE_STORE_ID = 'az_aph_case_records_v1';
    const MAX_CASE_RECORDS = 24;

    function readAphStore(key, fallback) {
        try {
            const raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(key) : null;
            return raw ? JSON.parse(raw) : fallback;
        } catch (_) { return fallback; }
    }
    function writeAphStore(key, value) {
        if (window.AzIdb && typeof window.AzIdb.saveState === 'function') {
            window.AzIdb.saveState(key, value, false);
        }
        try {
            if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
        } catch (_) {}
    }

    const MARCH_STEPS = (window.AzContracts && Array.isArray(window.AzContracts.MARCH_PROTOCOL_STEPS))
        ? window.AzContracts.MARCH_PROTOCOL_STEPS
        : [];

    let activeStepIdx = 0;
    let isMarchBoxOpen = false;
    let tourniquetIntervalId = null;
    let tourniquetState = { running: false, startedAtMs: 0, elapsedBeforeSec: 0, region: 'MSD', alertIntervalMin: 15 };
    let tourniquetsList = [];
    let _tourniquetsMutated = false;
    const TQ_REGIONS = ['MSD', 'MSE', 'MID', 'MIE', 'Juncional'];
    try {
        const rawT = localStorage.getItem(TOURNIQUET_KEY);
        if (rawT) {
            const p = JSON.parse(rawT);
            if (p && typeof p === 'object') {
                tourniquetState = Object.assign(tourniquetState, p);
                if (Array.isArray(p.items)) {
                    tourniquetsList = p.items.map((it, idx) => Object.assign({
                        id: 'tq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                        name: 'TQ #' + (idx + 1),
                        patientName: it.patientName || it.name || ('Vítima ' + String(idx + 1).padStart(2, '0')),
                        region: it.region || 'MSD',
                        running: false,
                        startedAtMs: 0,
                        appliedAtMs: 0,
                        elapsedBeforeSec: 0,
                        lastAlertMin: 0,
                        lastAlertMilestoneSec: 0
                    }, it));
                }
            }
        }
    } catch (_) {}

    let aphCamStream = null;
    let aphCamFacing = 'environment';
    let aphCamTorchOn = false;
    let aphCaseRecords = [];
    try {
        const rawC = localStorage.getItem(CASE_STORE_ID);
        if (rawC) {
            const arr = JSON.parse(rawC);
            if (Array.isArray(arr)) aphCaseRecords = arr;
        }
    } catch (_) {}

    function escHtml(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function readCurrentQthContext() {
        const trusted = window.azLatestTrustedQth && window.azLatestTrustedQth.value ? window.azLatestTrustedQth.value : null;
        const gps = window.azimuteCurrentGps || (window.AzRuntime && window.AzRuntime.gps ? window.AzRuntime.gps.getLastFix() : null);
        const sb = document.getElementById('statusBarQth');
        const qthText = (trusted && trusted.displayText)
            || (sb && sb.textContent && sb.textContent.trim() !== '--' ? sb.textContent.trim() : '')
            || (typeof window.azimuteLastStreet === 'string' ? window.azimuteLastStreet : '')
            || 'QTH em apuracao';
        const lat = gps && Number.isFinite(Number(gps.lat)) ? Number(gps.lat).toFixed(5) : null;
        const lng = gps && Number.isFinite(Number(gps.lng)) ? Number(gps.lng).toFixed(5) : null;
        return { qth: qthText, lat: lat, lng: lng };
    }

    function speakAphGuidance(text) {
        if (!text || !window.AzVoiceTactical || (navigator && navigator.webdriver)) return;
        try {
            if (typeof window.AzVoiceTactical.speakDynamic === 'function') {
                window.AzVoiceTactical.speakDynamic(text);
            } else if (typeof window.AzVoiceTactical.speak === 'function') {
                window.AzVoiceTactical.speak(text);
            }
        } catch (_) {}
    }

    function collapseMarchSteps() {
        isMarchBoxOpen = false;
        const box = document.getElementById('aphMarchActiveStepBox');
        if (box) box.classList.add('hidden');
        MARCH_STEPS.forEach((s) => {
            const btn = document.getElementById('btnAphMarchStep-' + s.code);
            if (!btn) return;
            btn.className = 'min-h-[42px] rounded-xl bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 text-sm font-bold cursor-pointer';
        });
    }

    function selectMarchStep(codeOrIdx, opts) {
        const o = opts || {};
        if (o.init) {
            collapseMarchSteps();
            return MARCH_STEPS[0];
        }
        let idx = (typeof codeOrIdx === 'number' && Number.isFinite(codeOrIdx))
            ? ((Math.trunc(codeOrIdx) % MARCH_STEPS.length) + MARCH_STEPS.length) % MARCH_STEPS.length
            : MARCH_STEPS.findIndex(s => s.code === String(codeOrIdx || '').toUpperCase().trim());
        if (!Number.isFinite(idx) || idx < 0) idx = 0;

        if (isMarchBoxOpen && idx === activeStepIdx && !o.forceOpen && !o.speak) {
            collapseMarchSteps();
            return MARCH_STEPS[idx];
        }

        activeStepIdx = idx;
        isMarchBoxOpen = true;
        const step = MARCH_STEPS[idx];
        const box = document.getElementById('aphMarchActiveStepBox');
        const titleEl = document.getElementById('aphMarchStepTitle');
        const progEl = document.getElementById('aphMarchStepProgress');
        const bodyEl = document.getElementById('aphMarchStepBody');
        if (box) box.classList.remove('hidden');
        if (titleEl) titleEl.textContent = step.title;
        if (progEl) progEl.textContent = `Etapa ${idx + 1}/${MARCH_STEPS.length}`;
        if (bodyEl) bodyEl.textContent = step.body;

        MARCH_STEPS.forEach((s, i) => {
            const btn = document.getElementById('btnAphMarchStep-' + s.code);
            if (!btn) return;
            const active = i === idx;
            btn.className = active
                ? 'min-h-[42px] rounded-xl bg-[#2A1414] border border-red-500/70 text-white text-sm font-extrabold cursor-pointer'
                : 'min-h-[42px] rounded-xl bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 text-sm font-bold cursor-pointer';
        });
        if (o.speak) {
            if (typeof window.toggleAphTacticalAssistBox === 'function') window.toggleAphTacticalAssistBox(true);
            speakAphGuidance(step.speechText);
        }
        const code = String(step.code || '').toUpperCase();
        if (code === 'M') selectAtendimentoStage('tq');
        else if (code === 'A' || code === 'R') selectAtendimentoStage('triage');
        else if (code === 'C' || code === 'H') selectAtendimentoStage('rcp');
        return step;
    }

    function nextMarchStep(opts) {
        return selectMarchStep((activeStepIdx + 1) % MARCH_STEPS.length, opts);
    }

    function speakActiveStep() {
        const step = MARCH_STEPS[activeStepIdx] || MARCH_STEPS[0];
        speakAphGuidance(step.speechText);
        return step;
    }

    function formatMmSs(totalSec) {
        const s = Math.max(0, Math.floor(totalSec));
        const hrs = Math.floor(s / 3600);
        const mins = Math.floor((s % 3600) / 60);
        const secs = s % 60;
        if (hrs > 0) return String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
        return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }

    function triggerAphHaptic(pattern) {
        const arr = Array.isArray(pattern) ? pattern : [0, Number(pattern) || 70];
        try {
            if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative && typeof window.Capacitor.Plugins.AzimuteNative.vibrateHaptic === 'function') {
                window.Capacitor.Plugins.AzimuteNative.vibrateHaptic({ pattern: arr }).catch(() => {});
                return;
            }
        } catch (_) {}
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(arr);
            }
        } catch (_) {}
    }

    function getItemElapsedSec(item) {
        if (!item) return 0;
        let total = item.elapsedBeforeSec || 0;
        if (item.running && item.startedAtMs > 0) {
            total += Math.max(0, Math.floor((Date.now() - item.startedAtMs) / 1000));
        }
        return total;
    }

    function syncPrimaryFromList() {
        if (tourniquetsList.length > 0) {
            const p = tourniquetsList[0];
            tourniquetState.running = !!p.running;
            tourniquetState.startedAtMs = p.startedAtMs || 0;
            tourniquetState.elapsedBeforeSec = p.elapsedBeforeSec || 0;
        } else {
            tourniquetState.running = false;
            tourniquetState.startedAtMs = 0;
            tourniquetState.elapsedBeforeSec = 0;
        }
    }

    let _lastNativeNotifKey = '';
    function syncNativeAphTourniquetNotification(force) {
        try {
            const plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
            if (!plugin || typeof plugin.updateAphTourniquetNotification !== 'function') return;
            const runningItems = tourniquetsList.filter(it => it.running && it.startedAtMs > 0);
            if (runningItems.length === 0) {
                if (_lastNativeNotifKey !== 'off' || force) {
                    _lastNativeNotifKey = 'off';
                    plugin.updateAphTourniquetNotification({ active: false }).catch(() => {});
                }
                return;
            }
            const earliestStartedAtMs = runningItems.reduce((min, it) => Math.min(min, it.startedAtMs - ((it.elapsedBeforeSec || 0) * 1000)), Infinity);
            const namesText = runningItems.map(it => {
                const hhmm = new Date(it.appliedAtMs || it.startedAtMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                return `${it.name || 'Torniquete'} (${hhmm})`;
            }).join(' • ');
            const key = `${runningItems.length}|${earliestStartedAtMs}|${namesText}`;
            if (key !== _lastNativeNotifKey || force) {
                _lastNativeNotifKey = key;
                const title = runningItems.length === 1
                    ? `APH • ${runningItems[0].name || 'Torniquete Ativo'}`
                    : `APH • ${runningItems.length} Torniquetes Ativos`;
                plugin.updateAphTourniquetNotification({
                    active: true,
                    title: title,
                    text: namesText,
                    startedAtMs: Math.max(1, Math.floor(earliestStartedAtMs))
                }).catch(() => {});
            }
        } catch (_) {}
    }

    function getTourniquetElapsedSec() {
        if (tourniquetsList.length > 0) return getItemElapsedSec(tourniquetsList[0]);
        let total = tourniquetState.elapsedBeforeSec || 0;
        if (tourniquetState.running && tourniquetState.startedAtMs > 0) {
            total += Math.max(0, Math.floor((Date.now() - tourniquetState.startedAtMs) / 1000));
        }
        return total;
    }

    function persistTourniquet() {
        syncPrimaryFromList();
        const payload = Object.assign({}, tourniquetState, { items: tourniquetsList });
        writeAphStore(TOURNIQUET_KEY, payload);
    }
    const saveTourniquetsList = persistTourniquet;

    function formatElapsedTourniquet(sec) {
        const s = Math.max(0, Math.floor(sec || 0));
        const hrs = Math.floor(s / 3600);
        const mins = Math.floor((s % 3600) / 60);
        const secs = s % 60;
        if (hrs > 0) {
            return String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
        }
        return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }

    function sendAphLockscreenNotification(title, body) {
        try {
            if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
                navigator.serviceWorker.ready.then(function (reg) {
                    if (reg && typeof reg.showNotification === 'function' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                        reg.showNotification(title, {
                            body: body,
                            tag: 'az-aph-tq-alert',
                            renotify: true,
                            requireInteraction: true,
                            vibrate: [200, 100, 200, 100, 250]
                        });
                    }
                }).catch(function () {});
            } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                new Notification(title, { body: body, tag: 'az-aph-tq-alert', requireInteraction: true });
            }
        } catch (_) {}
    }

    function checkTourniquetMilestones() {
        let changed = false;
        const intervalMin = Math.max(15, Number(tourniquetState.alertIntervalMin) || 15);
        tourniquetsList.forEach(it => {
            if (!it.running) return;
            const sec = getItemElapsedSec(it);
            const mins = Math.floor(sec / 60);
            if (mins <= 0) return;
            const prevMin = Number(it.lastAlertMin || 0);
            const hitPeriodic = mins >= intervalMin && Math.floor(mins / intervalMin) > Math.floor(prevMin / intervalMin);
            const hit120 = mins >= 120 && prevMin < 120;
            const hit180 = mins >= 180 && prevMin < 180;
            if (hitPeriodic || hit120 || hit180) {
                it.lastAlertMin = mins;
                changed = true;
                triggerAphHaptic([0, 180, 90, 180, 90, 220]);
                const pName = it.patientName || it.name || 'Paciente';
                const pReg = it.region || 'MSD';
                const msg = `Conferir torniquete ${pName} — ${pReg} — ${mins} min decorridos.`;
                sendAphLockscreenNotification('Reavaliação de Torniquete', msg);
                if (typeof showToast === 'function') {
                    showToast(msg, 5000, mins >= 180);
                }
            }
        });
        if (changed) persistTourniquet();
    }

    function renderTourniquetUi() {
        checkTourniquetMilestones();
        const alertEl = document.getElementById('aphTourniquetAlertLine');
        const listEl = document.getElementById('aphTourniquetsList');
        const intSel = document.getElementById('aphTqAlertIntervalSelect');
        const hdrLbl = document.getElementById('aphMultiTqHeaderLabel');
        if (intSel) intSel.value = String(tourniquetState.alertIntervalMin || 15);
        if (hdrLbl) hdrLbl.textContent = `Gestão Multi-Torniquete (${tourniquetsList.length} ativos)`;

        const anyCritical = tourniquetsList.some(it => getItemElapsedSec(it) >= 10800);
        if (alertEl) alertEl.classList.toggle('hidden', !anyCritical);

        if (listEl) {
            if (!tourniquetsList.length) {
                listEl.innerHTML = '<div class="rounded-xl border border-[rgba(255,255,255,0.06)] bg-[#0D0D0D] px-3 py-2.5 text-xs text-gray-400">Nenhum torniquete aplicado. Use + Adicionar Torniquete ou toque no mapa anatômico.</div>';
            } else {
                listEl.innerHTML = tourniquetsList.map((it, idx) => {
                const itSec = getItemElapsedSec(it);
                const mins = Math.floor(itSec / 60);
                const hhmm = (it.appliedAtMs || it.startedAtMs)
                    ? new Date(it.appliedAtMs || it.startedAtMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                    : '--:--';

                const intervalMin = Math.max(15, Number(tourniquetState.alertIntervalMin) || 15);
                const secIntoInterval = itSec % (intervalMin * 60);
                const isRecheckWindow = it.running && mins >= intervalMin && secIntoInterval <= 60 && (!it.lastRecheckAt || (Date.now() - it.lastRecheckAt) > 90000);

                let cardStyle = 'border-[#2E7D32] bg-[#2E7D32]/12';
                let statusLbl = 'Janela segura (0-119m)';
                let timerCls = 'text-[#4ADE80]';
                if (mins >= 180) {
                    cardStyle = 'border-[#B71C1C] bg-[#B71C1C]/25 az-aph-blink-red';
                    statusLbl = 'Crítico (>= 180m) — decisão médica';
                    timerCls = 'text-red-300';
                } else if (mins >= 120) {
                    cardStyle = 'border-[#C5A869] bg-[#C5A869]/15';
                    statusLbl = 'Atenção / risco isquemia (120-179m)';
                    timerCls = 'text-[#C5A869]';
                } else if (isRecheckWindow) {
                    cardStyle = 'border-[#C5A869] bg-[#C5A869]/15 az-aph-blink-yellow';
                    statusLbl = 'Hora de conferir e reapertar';
                    timerCls = 'text-[#C5A869]';
                } else if (!it.running && itSec === 0) {
                    cardStyle = 'border-[rgba(255,255,255,0.06)] bg-[#0D0D0D]';
                    statusLbl = 'Pronto';
                    timerCls = 'text-[#F5F5F5]';
                }

                const regionPills = TQ_REGIONS.map(reg => {
                    const active = (it.region || 'MSD') === reg;
                    return `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.setTourniquetRegion('${escHtml(it.id)}', '${reg}')" class="px-2 py-0.5 rounded-md text-[12px] font-bold cursor-pointer border ${active ? 'bg-[#C5A869] text-[#0D0D0D] border-[#C5A869]' : 'bg-[#161616] text-gray-300 border-[rgba(255,255,255,0.06)]'}">${reg}</button>`;
                }).join('');

                const tqCode = 'TQ-' + String(idx + 1).padStart(2, '0');
                const woundAreaVal = it.woundArea || ('Ferimento ' + (it.region || 'MSD'));

                return `
                <div class="rounded-xl border p-2.5 space-y-1.5 transition-colors ${cardStyle}">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[12px] font-black text-[#C5A869] shrink-0">${tqCode}</span>
                        <input type="text" value="${escHtml(it.patientName || it.name || ('Vítima ' + String(idx + 1).padStart(2, '0')))}" onchange="window.AzAphAssist && window.AzAphAssist.setTourniquetPatient('${escHtml(it.id)}', this.value)" placeholder="Nome / ID do paciente" class="flex-1 min-w-0 h-7 px-2 rounded-lg bg-[#0D0D0D]/80 border border-[rgba(255,255,255,0.06)] text-xs font-bold text-[#F5F5F5] focus:outline-none focus:border-[#C5A869]" />
                        <span class="text-[12px] font-mono text-gray-300 tabular-nums shrink-0">${hhmm}</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1">${regionPills}</div>
                    <div class="flex items-center gap-1.5">
                        <span class="text-[12px] text-gray-400 shrink-0">Ferimento:</span>
                        <input type="text" value="${escHtml(woundAreaVal)}" onchange="window.AzAphAssist && window.AzAphAssist.setTourniquetWoundArea('${escHtml(it.id)}', this.value)" placeholder="Área do ferimento" class="flex-1 min-w-0 h-7 px-2 rounded bg-[#0D0D0D]/70 border border-[rgba(255,255,255,0.06)] text-[12px] text-gray-200 focus:outline-none focus:border-[#C5A869]" />
                    </div>
                    <div class="flex items-center justify-between gap-2 pt-0.5">
                        <div>
                            <span class="text-base font-mono font-extrabold tabular-nums ${timerCls}">${formatElapsedTourniquet(itSec)}</span>
                            <span class="text-[12px] text-gray-300 block">${statusLbl}</span>
                        </div>
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.recheckTourniquetById('${escHtml(it.id)}')" class="min-h-[30px] px-2 py-1 rounded-lg bg-[#0D0D0D] border border-[#C5A869]/60 text-[#C5A869] text-[12px] font-bold cursor-pointer">Conferir/Reapertar</button>
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.toggleTourniquetById('${escHtml(it.id)}')" class="min-h-[30px] px-2.5 py-1 rounded-lg ${it.running ? 'bg-[#B71C1C] border-[#B71C1C] text-white' : 'bg-[#C5A869] border-[#C5A869] text-[#0D0D0D]'} border text-[12px] font-bold cursor-pointer">${it.running ? 'Pausar' : 'Iniciar'}</button>
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removeTourniquetById('${escHtml(it.id)}')" class="min-h-[30px] px-2 py-1 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 hover:text-red-400 text-[12px] font-bold cursor-pointer">Remover</button>
                        </div>
                    </div>
                </div>`;
                }).join('');
            }
        }
        if (typeof renderMannequin === 'function') renderMannequin();
        if (typeof updateAphNavBadge === 'function') updateAphNavBadge();
    }

    function ensureTourniquetTick() {
        if (tourniquetIntervalId) { clearInterval(tourniquetIntervalId); tourniquetIntervalId = null; }
        const anyRunning = tourniquetsList.some(it => it.running) || tourniquetState.running;
        if (anyRunning) {
            tourniquetIntervalId = setInterval(renderTourniquetUi, 1000);
            if (tourniquetIntervalId && typeof tourniquetIntervalId.unref === 'function') tourniquetIntervalId.unref();
        }
        renderTourniquetUi();
        syncNativeAphTourniquetNotification(false);
    }

    function addTourniquetItem(customName, autoStart) {
        const cleanName = String(customName || '').trim() || ('TQ #' + (tourniquetsList.length + 1));
        const now = Date.now();
        const item = {
            id: 'tq_' + now + '_' + Math.random().toString(36).slice(2, 6),
            name: cleanName,
            running: !!autoStart,
            startedAtMs: autoStart ? now : 0,
            appliedAtMs: autoStart ? now : 0,
            elapsedBeforeSec: 0,
            lastAlertMilestoneSec: 0
        };
        _tourniquetsMutated = true;
        tourniquetsList.push(item);
        persistTourniquet();
        ensureTourniquetTick();
        if (autoStart) {
            triggerAphHaptic([0, 80]);
            syncNativeAphTourniquetNotification(true);
        }
        return item;
    }

    function toggleAddTourniquetForm(forceOpen) {
        const form = document.getElementById('aphAddTourniquetForm');
        const inp = document.getElementById('aphNewTourniquetNameInput');
        if (!form) return;
        const willOpen = forceOpen !== undefined ? !!forceOpen : form.classList.contains('hidden');
        form.classList.toggle('hidden', !willOpen);
        if (willOpen && inp) {
            inp.value = '';
            inp.focus();
        }
    }

    function fillNewTourniquetSuggestion(label) {
        const inp = document.getElementById('aphNewTourniquetNameInput');
        if (inp) {
            inp.value = String(label || '');
            inp.focus();
        }
    }

    function confirmAddTourniquet() {
        const inp = document.getElementById('aphNewTourniquetNameInput');
        const name = inp ? inp.value.trim() : '';
        addTourniquetItem(name || ('TQ #' + (tourniquetsList.length + 1)), true);
        toggleAddTourniquetForm(false);
    }

    function toggleTourniquetById(id) {
        const it = tourniquetsList.find(x => x.id === id);
        if (!it) return;
        if (it.running) {
            it.elapsedBeforeSec = getItemElapsedSec(it);
            it.running = false;
            it.startedAtMs = 0;
        } else {
            const now = Date.now();
            it.running = true;
            it.startedAtMs = now;
            if (!it.appliedAtMs) it.appliedAtMs = now;
        }
        triggerAphHaptic([0, 75]);
        persistTourniquet();
        ensureTourniquetTick();
        syncNativeAphTourniquetNotification(true);
    }

    function addNewTourniquetCard() {
        const activeV = getActiveVictim();
        const idx = tourniquetsList.length + 1;
        const pName = (activeV && activeV.name) ? activeV.name : ('Vítima ' + String(idx).padStart(2, '0'));
        const now = Date.now();
        _tourniquetsMutated = true;
        tourniquetsList.push({
            id: 'tq_' + now + '_' + Math.random().toString(36).slice(2, 6),
            name: pName,
            patientName: pName,
            region: (selectedMannequinZone && ['MSD', 'MSE', 'MID', 'MIE', 'Juncional'].includes(selectedMannequinZone)) ? selectedMannequinZone : 'MSD',
            running: false,
            startedAtMs: 0,
            appliedAtMs: 0,
            elapsedBeforeSec: 0,
            lastAlertMin: 0,
            lastAlertMilestoneSec: 0
        });
        persistTourniquet();
        ensureTourniquetTick();
        renderMannequin();
        renderVictimsTabs();
    }

    function setTourniquetPatient(id, val) {
        const it = tourniquetsList.find(x => x.id === id);
        if (!it) return;
        const clean = String(val || '').trim() || it.name || 'Paciente';
        it.patientName = clean;
        it.name = clean;
        persistTourniquet();
    }

    function setTourniquetRegion(id, reg) {
        const it = tourniquetsList.find(x => x.id === id);
        if (!it) return;
        it.region = TQ_REGIONS.includes(reg) ? reg : 'MSD';
        persistTourniquet();
        renderTourniquetUi();
    }

    function setTourniquetAlertInterval(mins) {
        tourniquetState.alertIntervalMin = Number(mins) === 30 ? 30 : 15;
        persistTourniquet();
    }

    function removeTourniquetById(id) {
        _tourniquetsMutated = true;
        tourniquetsList = tourniquetsList.filter(x => x.id !== id);
        if (selectedTqId === id) selectedTqId = null;
        triggerAphHaptic([0, 50]);
        persistTourniquet();
        ensureTourniquetTick();
        syncNativeAphTourniquetNotification(true);
        renderTourniquetUi();
        renderMannequin();
        updateAphNavBadge();
    }

    function startTourniquetTimer(opts) {
        if (typeof window.toggleAphTacticalAssistBox === 'function') window.toggleAphTacticalAssistBox(true);
        const regEl = document.getElementById('aphTourniquetRegionSelect');
        if (opts && opts.region) tourniquetState.region = String(opts.region);
        else if (regEl && regEl.value) tourniquetState.region = regEl.value;
        if (tourniquetsList.length === 0) {
            addTourniquetItem((opts && opts.name) || ('TQ Principal (' + (tourniquetState.region || 'MSD') + ')'), true);
        } else if (!tourniquetsList[0].running) {
            const now = Date.now();
            tourniquetsList[0].running = true;
            tourniquetsList[0].startedAtMs = now;
            if (!tourniquetsList[0].appliedAtMs) tourniquetsList[0].appliedAtMs = now;
            triggerAphHaptic([0, 80]);
            persistTourniquet();
            ensureTourniquetTick();
            syncNativeAphTourniquetNotification(true);
        }
        return getTourniquetState();
    }

    function stopTourniquetTimer() {
        if (tourniquetsList.length > 0 && tourniquetsList[0].running) {
            tourniquetsList[0].elapsedBeforeSec = getItemElapsedSec(tourniquetsList[0]);
            tourniquetsList[0].running = false;
            tourniquetsList[0].startedAtMs = 0;
            triggerAphHaptic([0, 70]);
            persistTourniquet();
        }
        ensureTourniquetTick();
        syncNativeAphTourniquetNotification(true);
        return getTourniquetState();
    }

    function toggleTourniquetTimer() {
        const isRunning = tourniquetsList.length > 0 ? tourniquetsList[0].running : tourniquetState.running;
        return isRunning ? stopTourniquetTimer() : startTourniquetTimer();
    }

    function resetTourniquetTimer() {
        _tourniquetsMutated = true;
        tourniquetsList = [];
        tourniquetState = { running: false, startedAtMs: 0, elapsedBeforeSec: 0, region: tourniquetState.region || 'MSD' };
        selectedTqId = null;
        triggerAphHaptic([0, 50]);
        persistTourniquet();
        ensureTourniquetTick();
        syncNativeAphTourniquetNotification(true);
        renderTourniquetUi();
        renderMannequin();
        updateAphNavBadge();
        return getTourniquetState();
    }

    function getTourniquetState() {
        return {
            running: tourniquetsList.length > 0 ? tourniquetsList[0].running : tourniquetState.running,
            elapsedSec: getTourniquetElapsedSec(),
            formatted: formatMmSs(getTourniquetElapsedSec()),
            startedAtMs: tourniquetsList.length > 0 ? tourniquetsList[0].startedAtMs : tourniquetState.startedAtMs,
            region: tourniquetState.region,
            items: tourniquetsList.slice()
        };
    }

    async function persistCaseRecords() {
        try {
            if (window.AzIdb && typeof window.AzIdb.put === 'function') {
                await window.AzIdb.put('sim_logs', { id: CASE_STORE_ID, items: aphCaseRecords });
            }
        } catch (_) {}
        try {
            const compact = aphCaseRecords.slice(0, 8).map((it, idx) => idx < 4 ? it : Object.assign({}, it, { imageDataUrl: '' }));
            localStorage.setItem(CASE_STORE_ID, JSON.stringify(compact));
        } catch (_) {}
    }

    async function loadCaseRecords() {
        try {
            if (window.AzIdb && typeof window.AzIdb.get === 'function') {
                const row = await window.AzIdb.get('sim_logs', CASE_STORE_ID);
                if (row && Array.isArray(row.items) && row.items.length) {
                    aphCaseRecords = row.items;
                }
            }
        } catch (_) {}
        renderCaseRecords();
        return aphCaseRecords.slice();
    }

    function renderCaseRecords() {
        const listEl = document.getElementById('aphCaseEntriesList');
        const cntEl = document.getElementById('aphCaseCountLabel');
        if (cntEl) cntEl.textContent = `${aphCaseRecords.length} registro(s) salvo(s) localmente`;
        if (!listEl) return;
        if (!aphCaseRecords.length) {
            listEl.innerHTML = '<div class="text-[12px] text-gray-400">Nenhuma foto ou nota registrada nesta ocorrencia ainda.</div>';
            return;
        }
        listEl.innerHTML = aphCaseRecords.map((rec, idx) => {
            const imgHtml = rec.imageDataUrl
                ? `<img src="${escHtml(rec.imageDataUrl)}" alt="Registro APH" class="w-16 h-16 rounded-lg object-cover border border-[#C5A869]/50 shrink-0 bg-[#161616]" />`
                : '';
            const trqTxt = rec.tourniquetSec > 0 ? ` | Torniquete ${formatMmSs(rec.tourniquetSec)} (${escHtml(rec.tourniquetRegion || 'MSD')})` : '';
            return [
                '<div class="bg-[#0D0D0D] border border-[#3A362C] rounded-xl p-2.5 flex items-start gap-2.5">',
                    imgHtml,
                    '<div class="flex-1 min-w-0 space-y-1">',
                        `<div class="text-[12px] font-extrabold text-[#C5A869]">${escHtml(rec.dateStr)} • ${escHtml(rec.timeStr)} • Etapa ${escHtml(rec.marchStep || 'M')}${trqTxt}</div>`,
                        `<div class="text-[12px] font-bold text-white break-words">${escHtml(rec.qth)}${rec.lat ? ` (${escHtml(rec.lat)}, ${escHtml(rec.lng)})` : ''}</div>`,
                        rec.note ? `<div class="text-[12px] text-gray-200 bg-[#161616] px-2 py-1 rounded border border-[#2A2820]">Nota: ${escHtml(rec.note)}</div>` : '',
                        '<div class="flex flex-wrap gap-1.5 pt-1">',
                            `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.recordVoiceCaseNote('${escHtml(rec.id)}')" class="min-h-[36px] px-2.5 rounded bg-[#161616] border border-[#C5A869] text-[#C5A869] text-[12px] font-extrabold uppercase cursor-pointer">Adicionar Voz</button>`,
                            `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removeCaseRecord(${idx})" class="min-h-[36px] px-2.5 rounded bg-[#161616] border border-[#3A362C] text-gray-300 text-[12px] font-bold uppercase cursor-pointer">Excluir</button>`,
                        '</div>',
                    '</div>',
                '</div>'
            ].join('');
        }).join('');
    }

    async function appendCaseRecord(data) {
        const d = data || {};
        const now = new Date();
        const qCtx = readCurrentQthContext();
        const tState = getTourniquetState();
        const rec = {
            id: 'aph_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999),
            ts: now.getTime(),
            dateStr: now.toLocaleDateString('pt-BR'),
            timeStr: now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            qth: d.qth || qCtx.qth,
            lat: d.lat || qCtx.lat,
            lng: d.lng || qCtx.lng,
            marchStep: (MARCH_STEPS[activeStepIdx] && MARCH_STEPS[activeStepIdx].code) || 'M',
            tourniquetSec: tState.elapsedSec || 0,
            tourniquetRegion: tState.region || 'MSD',
            note: String(d.note || '').trim(),
            imageDataUrl: String(d.imageDataUrl || '')
        };
        aphCaseRecords.unshift(rec);
        if (aphCaseRecords.length > MAX_CASE_RECORDS) aphCaseRecords = aphCaseRecords.slice(0, MAX_CASE_RECORDS);
        renderCaseRecords();
        await persistCaseRecords();
        return rec;
    }

    async function removeCaseRecord(idx) {
        if (idx >= 0 && idx < aphCaseRecords.length) {
            aphCaseRecords.splice(idx, 1);
            renderCaseRecords();
            await persistCaseRecords();
        }
    }

    async function clearCaseRecords() {
        aphCaseRecords = [];
        renderCaseRecords();
        await persistCaseRecords();
    }

    function stopAphStreamOnly() {
        if (aphCamStream && typeof aphCamStream.getTracks === 'function') {
            aphCamStream.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
        }
        aphCamStream = null;
        aphCamTorchOn = false;
        const vid = document.getElementById('aphCamVideo');
        if (vid) vid.srcObject = null;
    }

    async function startAphCameraStream() {
        const statusEl = document.getElementById('aphCamStatusMsg');
        const vid = document.getElementById('aphCamVideo');
        const prev = document.getElementById('aphCamPreviewImg');
        if (prev) prev.classList.add('hidden');
        if (vid) vid.classList.remove('hidden');
        stopAphStreamOnly();

        if (!navigator || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || navigator.webdriver) {
            if (statusEl) statusEl.textContent = 'Camera direta via getUserMedia indisponivel neste modo; use "Capturar e Anexar" ou "Foto Nativa / Arquivo".';
            return false;
        }
        try {
            // Solicita exclusivamente video (audio: false) para nao disputar microfone com NEXO/PTT/Gravacao Discreta
            aphCamStream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: aphCamFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false
            });
            if (vid) {
                vid.srcObject = aphCamStream;
                try { await vid.play(); } catch (_) {}
            }
            if (statusEl) statusEl.textContent = `Camera APH ativa (${aphCamFacing === 'user' ? 'Frontal' : 'Traseira'}) • Microfone livre para notas por voz.`;
            return true;
        } catch (_) {
            if (statusEl) statusEl.textContent = 'Camera bloqueada ou ocupada por outra midia. Use "Foto Nativa / Arquivo".';
            return false;
        }
    }

    async function openCamera() {
        const modal = document.getElementById('aphCameraModal');
        const qthEl = document.getElementById('aphCamQthLine');
        const switchBtn = document.getElementById('btnAphCamSwitch');
        const ctx = readCurrentQthContext();
        if (qthEl) qthEl.textContent = `QTH: ${ctx.qth}${ctx.lat ? ` • ${ctx.lat}, ${ctx.lng}` : ''}`;
        if (switchBtn) switchBtn.textContent = `Trocar Lente (${aphCamFacing === 'user' ? 'Frontal' : 'Traseira'})`;
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.display = 'flex';
        }
        await startAphCameraStream();
        return Boolean(modal);
    }

    function closeCamera() {
        stopAphStreamOnly();
        const modal = document.getElementById('aphCameraModal');
        if (modal) {
            modal.classList.add('hidden');
            modal.style.display = 'none';
        }
        return true;
    }

    async function switchCameraFacing() {
        aphCamFacing = (aphCamFacing === 'environment') ? 'user' : 'environment';
        const switchBtn = document.getElementById('btnAphCamSwitch');
        if (switchBtn) switchBtn.textContent = `Trocar Lente (${aphCamFacing === 'user' ? 'Frontal' : 'Traseira'})`;
        return startAphCameraStream();
    }

    async function toggleCameraTorch() {
        const btn = document.getElementById('btnAphCamTorch');
        if (!aphCamStream) return false;
        const track = aphCamStream.getVideoTracks && aphCamStream.getVideoTracks()[0];
        if (!track || typeof track.applyConstraints !== 'function') return false;
        aphCamTorchOn = !aphCamTorchOn;
        try {
            await track.applyConstraints({ advanced: [{ torch: aphCamTorchOn }] });
        } catch (_) {
            aphCamTorchOn = false;
        }
        if (btn) btn.textContent = aphCamTorchOn ? 'Lanterna: ON' : 'Lanterna: OFF';
        return aphCamTorchOn;
    }

    function renderSnapshotDataUrl() {
        const canvas = document.getElementById('aphCamCanvas') || document.createElement('canvas');
        const vid = document.getElementById('aphCamVideo');
        const prev = document.getElementById('aphCamPreviewImg');
        if (prev && !prev.classList.contains('hidden') && prev.src && prev.src.startsWith('data:image/')) {
            return prev.src;
        }
        if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
            const scale = Math.min(1, 1024 / vid.videoWidth);
            canvas.width = Math.max(1, Math.round(vid.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(vid.videoHeight * scale));
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
                return canvas.toDataURL('image/jpeg', 0.82);
            }
        }
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            const q = readCurrentQthContext();
            ctx.fillStyle = '#0D0D0D';
            ctx.fillRect(0, 0, 480, 270);
            ctx.strokeStyle = '#C5A869';
            ctx.lineWidth = 4;
            ctx.strokeRect(8, 8, 464, 254);
            ctx.fillStyle = '#C5A869';
            ctx.font = 'bold 18px monospace';
            ctx.fillText('REGISTRO VISUAL APH OFFLINE', 24, 44);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '14px monospace';
            ctx.fillText(new Date().toLocaleString('pt-BR'), 24, 80);
            ctx.fillText(String(q.qth || '').slice(0, 46), 24, 114);
            return canvas.toDataURL('image/png');
        }
        return '';
    }

    async function capturePhotoToCase(extraNote) {
        const noteInp = document.getElementById('aphCamVoiceNoteInput');
        const noteTxt = String(extraNote !== undefined ? extraNote : (noteInp ? noteInp.value : '')).trim();
        const dataUrl = renderSnapshotDataUrl();
        const rec = await appendCaseRecord({ imageDataUrl: dataUrl, note: noteTxt });
        if (noteInp && extraNote === undefined) noteInp.value = '';
        const statusEl = document.getElementById('aphCamStatusMsg');
        if (statusEl) statusEl.textContent = `Foto e QTH anexados a ficha (${rec.timeStr}).`;
        if (typeof showToast === 'function') showToast('Foto anexada na ficha APH com QTH e hora.');
        return rec;
    }

    function dictateIntoCameraNote() {
        const noteInp = document.getElementById('aphCamVoiceNoteInput');
        const statusEl = document.getElementById('aphCamStatusMsg');
        if (!window.AzVoiceTactical || typeof window.AzVoiceTactical.startListening !== 'function') {
            if (typeof showToast === 'function') showToast('Reconhecimento de voz indisponivel.');
            return false;
        }
        if (statusEl) statusEl.textContent = 'Ouvindo nota por voz para o registro...';
        return window.AzVoiceTactical.startListening({
            onResult: function (txt) {
                const clean = String(txt || '').trim();
                if (noteInp) noteInp.value = noteInp.value ? (noteInp.value + ' | ' + clean) : clean;
                if (statusEl) statusEl.textContent = 'Nota por voz preenchida: "' + clean + '"';
            },
            onError: function (msg) {
                if (statusEl) statusEl.textContent = String(msg || 'Nao foi possivel capturar voz.');
            }
        });
    }

    function recordVoiceCaseNote(existingRecordId) {
        if (!window.AzVoiceTactical || typeof window.AzVoiceTactical.startListening !== 'function') {
            if (typeof showToast === 'function') showToast('Reconhecimento de voz indisponivel.');
            return false;
        }
        if (typeof showToast === 'function') showToast('Dite a observacao para anexar na ficha APH...');
        return window.AzVoiceTactical.startListening({
            onResult: async function (txt) {
                const clean = String(txt || '').trim();
                if (!clean) return;
                if (existingRecordId) {
                    const hit = aphCaseRecords.find(r => r.id === existingRecordId);
                    if (hit) {
                        hit.note = hit.note ? (hit.note + ' | ' + clean) : clean;
                        renderCaseRecords();
                        await persistCaseRecords();
                        if (typeof showToast === 'function') showToast('Nota por voz adicionada ao anexo.');
                        return;
                    }
                }
                await appendCaseRecord({ note: clean });
                if (typeof showToast === 'function') showToast('Nota por voz salva na ficha APH.');
            }
        });
    }

    function bindAphCameraEvents() {
        const regSel = document.getElementById('aphTourniquetRegionSelect');
        if (regSel && !regSel._azBound) {
            regSel._azBound = true;
            regSel.addEventListener('change', function () {
                tourniquetState.region = regSel.value || 'MSD';
                persistTourniquet();
                renderTourniquetUi();
            });
        }
        const fInp = document.getElementById('aphCamFileInput');
        if (fInp && !fInp._azBound) {
            fInp._azBound = true;
            fInp.addEventListener('change', function () {
                const f = fInp.files && fInp.files[0];
                if (!f || typeof FileReader === 'undefined') return;
                const fr = new FileReader();
                fr.onload = function () {
                    const res = typeof fr.result === 'string' ? fr.result : '';
                    if (!res) return;
                    const vid = document.getElementById('aphCamVideo');
                    const prev = document.getElementById('aphCamPreviewImg');
                    if (vid) vid.classList.add('hidden');
                    if (prev) { prev.src = res; prev.classList.remove('hidden'); }
                    capturePhotoToCase();
                };
                fr.readAsDataURL(f);
                fInp.value = '';
            });
        }
        selectMarchStep('M', { speak: false, forceOpen: true });
        selectAtendimentoStage('tq');
        renderVictimsTabs();
        bindMannequinLongPress();
        renderMannequin();
        ensureTourniquetTick();
        ensureRescueTick();
        loadCaseRecords();
        renderIfakGrid();
        renderPharmacyGrid();
        evaluateTriage();
        if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncAccountUiAll === 'function') {
            window.AzOperatorAccount.syncAccountUiAll();
        }
    }

    /* ==================== VÍTIMAS & MANEQUIM ANATÔMICO INTERATIVO ==================== */
    const VICTIMS_KEY = 'az_aph_victims_v1';
    const MAN_ZONES = ['Cabeca', 'Juncional', 'Torax', 'Abdome', 'MSD', 'MSE', 'MID', 'MIE'];
    const APH_ZONE_KNOWLEDGE = {
        Cabeca: {
            title: 'Cabeça / Via Aérea',
            action: 'Checar via aérea (Chin Lift ou Jaw Thrust se trauma cervical). Curativo sem comprimir globo ocular.',
            items: ['canula_nasofaringea', 'gaze_hemostatica', 'luvas']
        },
        Juncional: {
            title: 'Área Juncional (Pescoço / Axila / Virilha)',
            action: 'Não usar torniquete comum. Empacotamento profundo com gaze hemostática + pressão direta por 3 a 5 min + bandagem.',
            items: ['gaze_hemostatica', 'bandagem_israelense', 'luvas']
        },
        Torax: {
            title: 'Tórax',
            action: 'Inspecionar ferimento soprante; aplicar Selo de Tórax Valvulado na expiração (entrada e saída) e monitorar SpO2.',
            items: ['selo_torax', 'manta_aluminizada', 'luvas']
        },
        Abdome: {
            title: 'Abdome / Pelve',
            action: 'Não reintroduzir vísceras; cobrir com curativo estéril/úmido sem apertar e prevenir hipotermia com manta.',
            items: ['bandagem_israelense', 'manta_aluminizada', 'luvas']
        },
        MSD: {
            title: 'Membro Superior Direito (MSD)',
            action: 'Em sangramento pulsátil/intenso, aplicar Torniquete 5–7 cm acima da lesão; se persistir, 2º torniquete acima.',
            items: ['torniquete', 'gaze_hemostatica', 'bandagem_israelense']
        },
        MSE: {
            title: 'Membro Superior Esquerdo (MSE)',
            action: 'Em sangramento pulsátil/intenso, aplicar Torniquete 5–7 cm acima da lesão; se persistir, 2º torniquete acima.',
            items: ['torniquete', 'gaze_hemostatica', 'bandagem_israelense']
        },
        MID: {
            title: 'Membro Inferior Direito (MID)',
            action: 'Em sangramento pulsátil/intenso, aplicar Torniquete alto e apertado; se persistir, 2º torniquete acima.',
            items: ['torniquete', 'gaze_hemostatica', 'bandagem_israelense']
        },
        MIE: {
            title: 'Membro Inferior Esquerdo (MIE)',
            action: 'Em sangramento pulsátil/intenso, aplicar Torniquete alto e apertado; se persistir, 2º torniquete acima.',
            items: ['torniquete', 'gaze_hemostatica', 'bandagem_israelense']
        }
    };
    let victimsList = [];
    let activeVictimId = '';
    let _mannequinPreviewSide = 'front';
    let _victimsMutated = false;
    let selectedMannequinZone = '';
    let manHoldTimer = 0;
    let manHoldTriggered = false;

    function isGhostDefaultVictim(v) {
        if (!v || typeof v !== 'object') return false;
        const hasWounds = Array.isArray(v.wounds) && v.wounds.length > 0;
        const hasZones = (v.frontZones && Object.keys(v.frontZones).length > 0) || (v.backZones && Object.keys(v.backZones).length > 0);
        const hasVitals = Boolean(v.bloodType || v.weightKg || v.age || v.spo2 || v.bpm || v.pa || v.policeNumber || v.allergies);
        return v.id === 'v_1' && v.name === 'Vítima 01' && !hasWounds && !hasZones && !hasVitals;
    }

    function bindMannequinLongPress() {
        // Substituido pelo mapa anatomico interativo com marcadores x%/y%
    }
    try {
        const rawV = localStorage.getItem(VICTIMS_KEY);
        if (rawV) {
            const parsedV = JSON.parse(rawV);
            if (Array.isArray(parsedV)) {
                victimsList = parsedV.filter(v => !(parsedV.length === 1 && isGhostDefaultVictim(v)));
            }
        }
    } catch (_) {}
    activeVictimId = victimsList.length ? victimsList[0].id : '';

    function getActiveVictim() {
        if (!victimsList.length) return null;
        return victimsList.find(v => v.id === activeVictimId) || victimsList[0];
    }

    function ensureActiveVictimForEdit() {
        let v = getActiveVictim();
        if (!v) {
            const idx = victimsList.length + 1;
            v = {
                id: 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                name: 'Vítima ' + String(idx).padStart(2, '0'),
                side: _mannequinPreviewSide || 'front',
                frontZones: {},
                backZones: {},
                wounds: []
            };
            _victimsMutated = true;
            victimsList.push(v);
            activeVictimId = v.id;
            saveVictimsList();
            renderVictimsTabs();
        }
        return v;
    }

    function saveVictimsList() {
        _victimsMutated = true;
        writeAphStore(VICTIMS_KEY, victimsList);
    }

    function addVictimProfile() {
        const idx = victimsList.length + 1;
        const v = {
            id: 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            name: 'Vítima ' + String(idx).padStart(2, '0'),
            side: 'front',
            frontZones: {},
            backZones: {}
        };
        victimsList.push(v);
        activeVictimId = v.id;
        selectedMannequinZone = '';
        saveVictimsList();
        renderVictimsTabs();
        renderMannequin();
    }

    function selectVictimProfile(id) {
        if (!victimsList.some(v => v.id === id)) return;
        activeVictimId = id;
        selectedMannequinZone = '';
        renderVictimsTabs();
        renderMannequin();
    }

    function renderVictimsTabs() {
        const row = document.getElementById('aphVictimsTabsRow');
        const lblText = document.getElementById('aphMannequinVictimLabelText');
        const lbl = lblText || document.getElementById('aphMannequinVictimLabel');
        const sub = document.getElementById('aphAtendimentoSummarySub');
        const activeV = getActiveVictim();
        if (lbl) lbl.textContent = activeV ? activeV.name : 'Sem vítima';
        if (sub) {
            const runCount = tourniquetsList.filter(t => t.running).length;
            sub.textContent = `${victimsList.length} vítima(s) • ${runCount} torniquete(s) ativo(s)`;
        }
        if (!row) return;
        if (!victimsList.length) {
            row.innerHTML = '<span class="text-[12px] text-gray-400">Nenhuma vítima cadastrada. Toque no corpo ou em + Vítima.</span>';
            return;
        }
        row.innerHTML = victimsList.map(v => {
            const act = v.id === activeVictimId;
            return `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.selectVictimProfile('${escHtml(v.id)}')" class="min-h-[32px] px-2.5 py-1 rounded-lg border text-[12px] font-bold cursor-pointer shrink-0 ${act ? 'bg-[#C5A869] border-[#C5A869] text-[#0D0D0D]' : 'bg-[#161616] border-[rgba(255,255,255,0.06)] text-gray-300'}">${escHtml(v.name)}</button>`;
        }).join('');
    }

    function startInlineVictimNameEdit() {
        const btn = document.getElementById('aphMannequinVictimLabel');
        const inp = document.getElementById('aphMannequinVictimInlineInput');
        const v = getActiveVictim();
        if (!inp) {
            toggleVictimEditor(true);
            return;
        }
        if (!inp._azInlineBound) {
            inp._azInlineBound = true;
            inp.addEventListener('keydown', function (ev) {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    commitInlineVictimNameEdit();
                } else if (ev.key === 'Escape') {
                    ev.preventDefault();
                    cancelInlineVictimNameEdit();
                }
            });
            inp.addEventListener('blur', function () {
                commitInlineVictimNameEdit();
            });
        }
        inp.value = (v && v.name) ? v.name : 'Vítima 01';
        if (btn) btn.classList.add('hidden');
        inp.classList.remove('hidden');
        if (typeof inp.focus === 'function') inp.focus();
        if (typeof inp.select === 'function') inp.select();
    }

    function cancelInlineVictimNameEdit() {
        const btn = document.getElementById('aphMannequinVictimLabel');
        const inp = document.getElementById('aphMannequinVictimInlineInput');
        if (inp) inp.classList.add('hidden');
        if (btn) btn.classList.remove('hidden');
    }

    function commitInlineVictimNameEdit(explicitValue) {
        const btn = document.getElementById('aphMannequinVictimLabel');
        const inp = document.getElementById('aphMannequinVictimInlineInput');
        const rawVal = explicitValue !== undefined ? explicitValue : (inp ? inp.value : '');
        const clean = String(rawVal || '').trim();
        if (inp) inp.classList.add('hidden');
        if (btn) btn.classList.remove('hidden');
        if (!clean) return;
        const v = ensureActiveVictimForEdit();
        if (!v) return;
        v.name = clean;
        saveVictimsList();
        renderVictimsTabs();
        renderMannequin();
    }

    function setMannequinSide(side) {
        const nextSide = side === 'back' ? 'back' : 'front';
        _mannequinPreviewSide = nextSide;
        const v = getActiveVictim();
        if (v) {
            v.side = nextSide;
            saveVictimsList();
        }
        const imgEl = document.getElementById('aphAnatomyImg');
        if (imgEl) {
            imgEl.setAttribute('src', nextSide === 'back' ? './assets/aph/anatomy-body-back.png' : './assets/aph/anatomy-body-front.png');
        }
        const fBtn = document.getElementById('btnAphManViewFront');
        const bBtn = document.getElementById('btnAphManViewBack');
        if (fBtn) fBtn.className = nextSide === 'front' ? 'px-2.5 py-0.5 rounded-md bg-[#C5A869] text-[#0D0D0D] text-[12px] font-bold cursor-pointer' : 'px-2.5 py-0.5 rounded-md text-gray-300 text-[12px] font-semibold cursor-pointer';
        if (bBtn) bBtn.className = nextSide === 'back' ? 'px-2.5 py-0.5 rounded-md bg-[#C5A869] text-[#0D0D0D] text-[12px] font-bold cursor-pointer' : 'px-2.5 py-0.5 rounded-md text-gray-300 text-[12px] font-semibold cursor-pointer';
        renderMannequin();
    }

    function toggleVictimEditor(forceOpen) {
        const p = document.getElementById('aphVictimEditPanel');
        if (!p) return;
        const show = typeof forceOpen === 'boolean' ? forceOpen : p.classList.contains('hidden');
        p.classList.toggle('hidden', !show);
        if (show) {
            const v = getActiveVictim();
            const inp = document.getElementById('aphVictimNameInput');
            if (inp && v) inp.value = v.name || '';
        }
    }

    function updateActiveVictimName(val) {
        const v = getActiveVictim();
        if (!v) return;
        v.name = String(val || '').trim() || 'Vítima 01';
        saveVictimsList();
        renderVictimsTabs();
    }

    function updateWatchReadingMeta(bio) {
        const metaEl = document.getElementById('aphWatchReadingMeta');
        if (!metaEl) return;
        if (!bio || (!Number.isFinite(Number(bio.fc)) && !Number.isFinite(Number(bio.spo2)) && !Number.isFinite(Number(bio.temp)))) {
            metaEl.innerHTML = '<span>Relógio: <strong class="text-gray-400">Indisponível</strong></span><span class="text-gray-400">Aferição: Sem registro</span>';
            return;
        }
        const fcTxt = Number.isFinite(Number(bio.fc)) ? (Math.round(Number(bio.fc)) + ' bpm') : 'Indisponível';
        const spTxt = Number.isFinite(Number(bio.spo2)) ? (Math.round(Number(bio.spo2)) + '%') : 'Indisponível';
        const tmpTxt = Number.isFinite(Number(bio.temp)) ? (Number(bio.temp).toFixed(1) + '°C') : 'Indisponível';
        let timeStr = 'Sem horário';
        if (bio.ts) {
            const d = new Date(Number(bio.ts));
            const secAgo = Math.max(0, Math.round((Date.now() - Number(bio.ts)) / 1000));
            const agoTxt = secAgo < 60 ? (secAgo + 's') : (Math.floor(secAgo / 60) + 'm');
            timeStr = 'Aferido às ' + d.toLocaleTimeString('pt-BR') + ' (há ' + agoTxt + ')';
        }
        metaEl.innerHTML = `<span>Relógio: <strong class="text-[#C5A869]">FC ${fcTxt} • SpO2 ${spTxt} • Temp ${tmpTxt}</strong></span><span class="text-gray-300">${escHtml(timeStr)}</span>`;
    }

    function applyRosterRecordToTriage(rec) {
        if (!rec) return false;
        const v = getActiveVictim();
        if (v && (rec.indicativo || rec.qra)) {
            v.name = String(rec.indicativo || rec.qra).trim();
            saveVictimsList();
            renderVictimsTabs();
        }
        const bloodSel = document.getElementById('aphTriageBloodSelect');
        const allInp = document.getElementById('aphTriageAllergyInput');
        const hrInp = document.getElementById('aphTriageHr');
        const spInp = document.getElementById('aphTriageSpo2');
        const med = rec.medicalSummary || rec;
        if (bloodSel && med.bloodType) bloodSel.value = med.bloodType;
        if (allInp && med.allergies !== undefined) allInp.value = med.allergies || '';
        const bio = rec.biometrics || null;
        if (hrInp && bio && Number.isFinite(Number(bio.fc))) hrInp.value = String(Math.round(Number(bio.fc)));
        if (spInp && bio && Number.isFinite(Number(bio.spo2))) spInp.value = String(Math.round(Number(bio.spo2)));
        updateWatchReadingMeta(bio);
        evaluateTriage();
        renderMannequin();
        return true;
    }

    function pullVictimFromRoster() {
        const inp = document.getElementById('aphVictimLookupInput');
        const q = String((inp && inp.value) || '').trim().toLowerCase();
        if (!q) {
            if (typeof showToast === 'function') showToast('Informe ID, indicativo ou telefone.');
            return false;
        }
        const qDigits = q.replace(/\D/g, '');
        let found = null;
        try {
            const mates = (window.AzTac && window.AzTac.tac && window.AzTac.tac.teammates) ? Object.values(window.AzTac.tac.teammates) : [];
            found = mates.find(m => m && (
                String(m.uid || '').toLowerCase() === q ||
                String(m.qra || '').toLowerCase().includes(q) ||
                (qDigits && String(m.phone || '').replace(/\D/g, '').includes(qDigits))
            )) || null;
        } catch (_) {}
        if (!found && window.AzOperatorAccount && typeof window.AzOperatorAccount.readRecurrentRoster === 'function') {
            try {
                const roster = window.AzOperatorAccount.readRecurrentRoster() || [];
                found = roster.find(op => op && (
                    String(op.uid || '').toLowerCase() === q ||
                    String(op.indicativo || '').toLowerCase().includes(q) ||
                    (qDigits && String(op.phone || '').replace(/\D/g, '').includes(qDigits))
                )) || null;
            } catch (_) {}
        }
        if (!found) {
            if (typeof showToast === 'function') showToast('Integrante não encontrado no prontuário.');
            return false;
        }
        applyRosterRecordToTriage(found);
        if (typeof showToast === 'function') showToast('Dados do prontuário carregados.');
        return true;
    }

    async function attendOperator(info) {
        try {
            if (typeof window.showView === 'function') {
                window.showView('saude');
            } else {
                const saudeBtn = document.querySelector('[data-tab="saude"], [data-view="saude"], #navBtnSaude');
                if (saudeBtn && typeof saudeBtn.click === 'function') saudeBtn.click();
            }
            if (typeof window.azimuteLoadAphModule === 'function') await window.azimuteLoadAphModule();
            const bodyEl = document.getElementById('aphTacticalAssistBody');
            if (bodyEl && bodyEl.classList.contains('hidden') && typeof window.toggleAphTacticalAssistBox === 'function') {
                window.toggleAphTacticalAssistBox();
            }
            const name = String((info && (info.qra || info.indicativo)) || 'Operador').trim();
            let v = victimsList.find(item => String(item.name || '').toLowerCase() === name.toLowerCase());
            if (!v) {
                v = { id: 'v_' + Date.now(), name: name, side: 'front', frontZones: {}, backZones: {}, wounds: [] };
                victimsList.push(v);
                saveVictimsList();
            }
            activeVictimId = v.id;
            renderVictimsTabs();
            applyRosterRecordToTriage(info || {});
        } catch (_) {}
    }

    function selectMannequinZone(zone) {
        if (manHoldTriggered) {
            manHoldTriggered = false;
            return;
        }
        if (!MAN_ZONES.includes(zone)) return;
        selectedMannequinZone = zone;
        renderMannequin();
    }

    function markMannequinZone(kind) {
        const v = getActiveVictim();
        if (!v || !selectedMannequinZone) {
            if (typeof showToast === 'function') showToast('Toque primeiro em uma região do manequim.');
            return;
        }
        const zMap = v.side === 'back' ? (v.backZones = v.backZones || {}) : (v.frontZones = v.frontZones || {});
        if (kind === 'clear') {
            delete zMap[selectedMannequinZone];
        } else {
            zMap[selectedMannequinZone] = kind;
        }
        saveVictimsList();
        renderMannequin();
    }

    const anatomyView = { zoom: 1, panX: 0, panY: 0, tapMode: 'wound', bound: false };
    let selectedWoundId = null;
    let selectedTqId = null;

    function defaultCoordsForRegion(reg) {
        if (reg === 'MSD') return { xPct: 24, yPct: 33 };
        if (reg === 'MSE') return { xPct: 76, yPct: 33 };
        if (reg === 'MID') return { xPct: 38, yPct: 62 };
        if (reg === 'MIE') return { xPct: 62, yPct: 62 };
        return { xPct: 50, yPct: 50 };
    }

    function inferRegionFromPct(xPct, yPct, side) {
        if (yPct < 15) return 'Cabeca';
        if (yPct < 24) return 'Juncional';
        if (yPct < 54 && xPct < 33) return side === 'back' ? 'MSE' : 'MSD';
        if (yPct < 54 && xPct > 67) return side === 'back' ? 'MSD' : 'MSE';
        if (yPct < 38) return 'Torax';
        if (yPct < 52) return 'Abdome';
        if (yPct < 58) return 'Juncional';
        return xPct < 50 ? (side === 'back' ? 'MIE' : 'MID') : (side === 'back' ? 'MID' : 'MIE');
    }

    function clampAnatomyPan() {
        if (anatomyView.zoom <= 1) {
            anatomyView.panX = 0;
            anatomyView.panY = 0;
            return;
        }
        const vp = document.getElementById('aphAnatomyViewport');
        const layer = document.getElementById('aphAnatomyTransformLayer');
        const vpW = vp && vp.clientWidth ? vp.clientWidth : 320;
        const vpH = vp && vp.clientHeight ? vp.clientHeight : 450;
        const layerW = layer && layer.offsetWidth ? layer.offsetWidth : 270;
        const layerH = layer && layer.offsetHeight ? layer.offsetHeight : 420;
        const maxPanX = Math.max(0, (layerW * anatomyView.zoom - vpW) / 2 + 28);
        const maxPanY = Math.max(0, (layerH * anatomyView.zoom - vpH) / 2 + 28);
        anatomyView.panX = Math.max(-maxPanX, Math.min(maxPanX, anatomyView.panX));
        anatomyView.panY = Math.max(-maxPanY, Math.min(maxPanY, anatomyView.panY));
    }

    function applyAnatomyTransform() {
        clampAnatomyPan();
        const layer = document.getElementById('aphAnatomyTransformLayer');
        if (layer) {
            layer.style.transformOrigin = 'center center';
            layer.style.transform = `translate(${anatomyView.panX.toFixed(1)}px, ${anatomyView.panY.toFixed(1)}px) scale(${anatomyView.zoom})`;
        }
    }

    function zoomAnatomy(delta, clientX, clientY) {
        const oldZoom = anatomyView.zoom || 1;
        const newZoom = Math.max(1, Math.min(4, Number((oldZoom + delta).toFixed(2))));
        if (newZoom <= 1) {
            anatomyView.zoom = 1;
            anatomyView.panX = 0;
            anatomyView.panY = 0;
            applyAnatomyTransform();
            return;
        }
        const vp = document.getElementById('aphAnatomyViewport');
        if (vp && Number.isFinite(clientX) && Number.isFinite(clientY) && typeof vp.getBoundingClientRect === 'function') {
            const vpRect = vp.getBoundingClientRect();
            const vpCx = vpRect.left + vpRect.width / 2;
            const vpCy = vpRect.top + vpRect.height / 2;
            const fx = clientX - vpCx;
            const fy = clientY - vpCy;
            const scaleRatio = newZoom / oldZoom;
            anatomyView.panX = fx - scaleRatio * (fx - anatomyView.panX);
            anatomyView.panY = fy - scaleRatio * (fy - anatomyView.panY);
        }
        anatomyView.zoom = newZoom;
        applyAnatomyTransform();
    }

    function resetAnatomyView() {
        anatomyView.zoom = 1;
        anatomyView.panX = 0;
        anatomyView.panY = 0;
        applyAnatomyTransform();
    }

    function setAnatomyTapMode(mode) {
        anatomyView.tapMode = mode === 'tq' ? 'tq' : 'wound';
        const isWound = anatomyView.tapMode === 'wound';
        const wBtn = document.getElementById('btnAphModeWound');
        const tBtn = document.getElementById('btnAphModeTq');
        if (wBtn) {
            wBtn.className = isWound ? 'px-2 py-1 rounded-md bg-[#B71C1C] text-white font-bold cursor-pointer' : 'px-2 py-1 rounded-md text-gray-300 font-semibold cursor-pointer';
            wBtn.style.backgroundColor = isWound ? '#B71C1C' : 'transparent';
            wBtn.style.border = isWound ? '1px solid #EF4444' : '1px solid transparent';
            wBtn.style.color = isWound ? '#FFFFFF' : '#D1D5DB';
            wBtn.style.fontWeight = isWound ? '700' : '600';
            wBtn.setAttribute('aria-pressed', isWound ? 'true' : 'false');
        }
        if (tBtn) {
            tBtn.className = !isWound ? 'px-2 py-1 rounded-md bg-[#C5A869] text-[#0D0D0D] font-bold cursor-pointer' : 'px-2 py-1 rounded-md text-gray-300 font-semibold cursor-pointer';
            tBtn.style.backgroundColor = !isWound ? '#C5A869' : 'transparent';
            tBtn.style.border = !isWound ? '1px solid #C5A869' : '1px solid transparent';
            tBtn.style.color = !isWound ? '#0D0D0D' : '#D1D5DB';
            tBtn.style.fontWeight = !isWound ? '700' : '600';
            tBtn.setAttribute('aria-pressed', !isWound ? 'true' : 'false');
        }
    }

    function removeWoundMarker(woundId) {
        const v = getActiveVictim();
        if (!v || !Array.isArray(v.wounds)) return;
        v.wounds = v.wounds.filter(w => w.id !== woundId);
        if (selectedWoundId === woundId) selectedWoundId = null;
        saveVictimsList();
        renderMannequin();
        updateAphNavBadge();
    }

    function clearAllAnatomyMarkers() {
        _victimsMutated = true;
        victimsList = [];
        activeVictimId = '';
        saveVictimsList();
        _tourniquetsMutated = true;
        tourniquetsList = [];
        tourniquetState = { running: false, startedAtMs: 0, elapsedBeforeSec: 0, region: tourniquetState.region || 'MSD', alertIntervalMin: tourniquetState.alertIntervalMin || 15 };
        selectedWoundId = null;
        selectedTqId = null;
        selectedMannequinZone = '';
        persistTourniquet();
        ensureTourniquetTick();
        syncNativeAphTourniquetNotification(true);
        renderVictimsTabs();
        renderTourniquetUi();
        renderMannequin();
        updateAphNavBadge();
    }

    function setTourniquetWoundArea(id, val) {
        const it = tourniquetsList.find(x => x.id === id);
        if (!it) return;
        it.woundArea = String(val || '').trim();
        saveTourniquetsList();
        renderMannequin();
    }

    function recheckTourniquetById(id) {
        const it = tourniquetsList.find(x => x.id === id);
        if (!it) return;
        it.lastRecheckAt = Date.now();
        saveTourniquetsList();
        renderTourniquetUi();
        if (typeof showToast === 'function') showToast('Torniquete conferido e reapertado.');
    }

    function isAnatomyBodyHit(clientX, clientY) {
        const layer = document.getElementById('aphAnatomyTransformLayer');
        if (!layer) return null;
        const rect = layer.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
            return null;
        }
        const xPct = ((clientX - rect.left) / rect.width) * 100;
        const yPct = ((clientY - rect.top) / rect.height) * 100;

        // Verificacao de silhueta via canvas offscreen (evita cliques fora do avatar)
        const imgEl = document.getElementById('aphAnatomyImg');
        if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
            try {
                const srcKey = imgEl.getAttribute('src') || 'default';
                if (!isAnatomyBodyHit._cache || isAnatomyBodyHit._cache.src !== srcKey) {
                    const cw = 96;
                    const ch = Math.max(96, Math.round((imgEl.naturalHeight / imgEl.naturalWidth) * cw));
                    const c = document.createElement('canvas');
                    c.width = cw;
                    c.height = ch;
                    const ctx = c.getContext('2d', { willReadFrequently: true });
                    if (ctx) {
                        ctx.drawImage(imgEl, 0, 0, cw, ch);
                        isAnatomyBodyHit._cache = { src: srcKey, cw: cw, ch: ch, data: ctx.getImageData(0, 0, cw, ch).data };
                    }
                }
                const cache = isAnatomyBodyHit._cache;
                if (cache && cache.data) {
                    const px = Math.max(0, Math.min(cache.cw - 1, Math.floor((xPct / 100) * cache.cw)));
                    const py = Math.max(0, Math.min(cache.ch - 1, Math.floor((yPct / 100) * cache.ch)));
                    const idx = (py * cache.cw + px) * 4;
                    const r = cache.data[idx];
                    const g = cache.data[idx + 1];
                    const b = cache.data[idx + 2];
                    const a = cache.data[idx + 3];
                    if (a < 24 || (r > 240 && g > 240 && b > 240)) {
                        return null;
                    }
                }
            } catch (_) {}
        } else {
            if (xPct < 14 || xPct > 86 || yPct < 4 || yPct > 97) return null;
        }
        return {
            xPct: Math.max(5, Math.min(95, xPct)),
            yPct: Math.max(5, Math.min(95, yPct))
        };
    }

    function bindAnatomyViewportEvents() {
        const vp = document.getElementById('aphAnatomyViewport');
        if (!vp || vp._azAnatomyBound) return;
        vp._azAnatomyBound = true;

        let dragTarget = null; // { kind: 'pan'|'wound'|'tq', id, startX, startY, origPanX, origPanY, moved }
        let pinchDist0 = 0;
        let pinchZoom0 = 1;
        let pinchPanX0 = 0;
        let pinchPanY0 = 0;
        let pinchMid0X = 0;
        let pinchMid0Y = 0;
        let wasPinching = false;

        vp.addEventListener('wheel', function (ev) {
            ev.preventDefault();
            zoomAnatomy(ev.deltaY < 0 ? 0.25 : -0.25, ev.clientX, ev.clientY);
        }, { passive: false });

        vp.addEventListener('dblclick', function (ev) {
            ev.preventDefault();
            if (anatomyView.zoom > 1.05) {
                resetAnatomyView();
            } else {
                zoomAnatomy(1.2, ev.clientX, ev.clientY);
            }
        });

        vp.addEventListener('touchstart', function (ev) {
            if (ev.touches && ev.touches.length === 2) {
                ev.preventDefault();
                const dx = ev.touches[0].clientX - ev.touches[1].clientX;
                const dy = ev.touches[0].clientY - ev.touches[1].clientY;
                pinchDist0 = Math.hypot(dx, dy);
                pinchZoom0 = anatomyView.zoom || 1;
                pinchPanX0 = anatomyView.panX || 0;
                pinchPanY0 = anatomyView.panY || 0;
                pinchMid0X = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
                pinchMid0Y = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
                wasPinching = true;
                dragTarget = null;
            }
        }, { passive: false });

        vp.addEventListener('touchmove', function (ev) {
            if (ev.touches && ev.touches.length === 2 && pinchDist0 > 0) {
                ev.preventDefault();
                const dx = ev.touches[0].clientX - ev.touches[1].clientX;
                const dy = ev.touches[0].clientY - ev.touches[1].clientY;
                const ratio = Math.hypot(dx, dy) / pinchDist0;
                const newZoom = Math.max(1, Math.min(4, Number((pinchZoom0 * ratio).toFixed(2))));
                if (newZoom <= 1) {
                    anatomyView.zoom = 1;
                    anatomyView.panX = 0;
                    anatomyView.panY = 0;
                } else {
                    const vpRect = vp.getBoundingClientRect();
                    const vpCx = vpRect.left + vpRect.width / 2;
                    const vpCy = vpRect.top + vpRect.height / 2;
                    const midNowX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
                    const midNowY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
                    const lx = (pinchMid0X - vpCx - pinchPanX0) / pinchZoom0;
                    const ly = (pinchMid0Y - vpCy - pinchPanY0) / pinchZoom0;
                    anatomyView.zoom = newZoom;
                    anatomyView.panX = (midNowX - vpCx) - newZoom * lx;
                    anatomyView.panY = (midNowY - vpCy) - newZoom * ly;
                }
                applyAnatomyTransform();
            }
        }, { passive: false });

        vp.addEventListener('touchend', function (ev) {
            if (!ev.touches || ev.touches.length < 2) {
                pinchDist0 = 0;
                if (wasPinching && (!ev.touches || ev.touches.length === 0)) {
                    setTimeout(function () { wasPinching = false; }, 120);
                }
            }
        }, { passive: true });

        vp.addEventListener('pointerdown', function (ev) {
            if (wasPinching) return;
            if (ev.target && ev.target.closest && ev.target.closest('[data-marker-remove]')) return;
            const markerEl = ev.target && ev.target.closest ? ev.target.closest('[data-marker-kind]') : null;
            if (markerEl) {
                dragTarget = {
                    kind: markerEl.getAttribute('data-marker-kind'),
                    id: markerEl.getAttribute('data-marker-id'),
                    startX: ev.clientX,
                    startY: ev.clientY,
                    moved: false
                };
                return;
            }
            dragTarget = {
                kind: 'pan',
                startX: ev.clientX,
                startY: ev.clientY,
                origPanX: anatomyView.panX,
                origPanY: anatomyView.panY,
                moved: false
            };
        });

        window.addEventListener('pointermove', function (ev) {
            if (!dragTarget || wasPinching) return;
            const dx = ev.clientX - dragTarget.startX;
            const dy = ev.clientY - dragTarget.startY;
            if (Math.hypot(dx, dy) > 6) dragTarget.moved = true;
            if (!dragTarget.moved) return;

            if (dragTarget.kind === 'pan' && anatomyView.zoom > 1) {
                anatomyView.panX = dragTarget.origPanX + dx;
                anatomyView.panY = dragTarget.origPanY + dy;
                applyAnatomyTransform();
            } else if (dragTarget.kind === 'wound' || dragTarget.kind === 'tq') {
                const layer = document.getElementById('aphAnatomyTransformLayer');
                if (!layer) return;
                const rect = layer.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const xPct = Math.max(4, Math.min(96, ((ev.clientX - rect.left) / rect.width) * 100));
                const yPct = Math.max(4, Math.min(96, ((ev.clientY - rect.top) / rect.height) * 100));
                if (dragTarget.kind === 'wound') {
                    const v = getActiveVictim();
                    const w = v && Array.isArray(v.wounds) ? v.wounds.find(item => item.id === dragTarget.id) : null;
                    if (w) {
                        w.xPct = xPct;
                        w.yPct = yPct;
                        w.region = inferRegionFromPct(xPct, yPct, v.side);
                    }
                } else {
                    const tq = tourniquetsList.find(item => item.id === dragTarget.id);
                    if (tq) {
                        tq.xPct = xPct;
                        tq.yPct = yPct;
                        const v = getActiveVictim();
                        tq.region = inferRegionFromPct(xPct, yPct, v ? v.side : 'front');
                        if (!TQ_REGIONS.includes(tq.region)) tq.region = 'Juncional';
                    }
                }
                renderMannequin();
            }
        });

        window.addEventListener('pointerup', function (ev) {
            if (!dragTarget) return;
            const dTarget = dragTarget;
            const wasTap = !dTarget.moved && dTarget.kind === 'pan' && !wasPinching;
            if (!dTarget.moved && dTarget.kind === 'wound') {
                const vSel = getActiveVictim();
                const wSel = vSel && Array.isArray(vSel.wounds) ? vSel.wounds.find(item => item.id === dTarget.id) : null;
                selectedWoundId = dTarget.id;
                selectedTqId = null;
                if (wSel) selectedMannequinZone = wSel.region;
                dragTarget = null;
                renderMannequin();
                return;
            }
            if (!dTarget.moved && dTarget.kind === 'tq') {
                const tqSel = tourniquetsList.find(item => item.id === dTarget.id);
                selectedTqId = dTarget.id;
                selectedWoundId = null;
                if (tqSel) selectedMannequinZone = tqSel.region;
                dragTarget = null;
                renderMannequin();
                return;
            }
            if (dTarget.moved && (dTarget.kind === 'wound' || dTarget.kind === 'tq')) {
                saveVictimsList();
                persistTourniquet();
                renderTourniquetUi();
            }
            dragTarget = null;
            if (!wasTap) return;

            const hit = isAnatomyBodyHit(ev.clientX, ev.clientY);
            if (!hit) {
                const titleEl = document.getElementById('aphMannequinZoneTitle');
                if (titleEl) titleEl.textContent = 'Toque diretamente sobre o corpo para marcar';
                return;
            }
            const xPct = hit.xPct;
            const yPct = hit.yPct;
            const v = ensureActiveVictimForEdit();
            if (!v) return;
            const region = inferRegionFromPct(xPct, yPct, v.side);
            selectedMannequinZone = region;

            if (anatomyView.tapMode === 'wound') {
                v.wounds = Array.isArray(v.wounds) ? v.wounds : [];
                const newWId = 'w_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
                v.wounds.push({
                    id: newWId,
                    side: v.side || 'front',
                    xPct: xPct,
                    yPct: yPct,
                    region: region,
                    label: 'Ferimento ' + region
                });
                selectedWoundId = newWId;
                selectedTqId = null;
                saveVictimsList();
                renderMannequin();
            } else {
                const tqReg = TQ_REGIONS.includes(region) ? region : 'Juncional';
                const now = Date.now();
                const newTqId = 'tq_' + now + '_' + Math.random().toString(36).slice(2, 5);
                _tourniquetsMutated = true;
                tourniquetsList.push({
                    id: newTqId,
                    name: v.name || ('Vítima ' + String(tourniquetsList.length + 1).padStart(2, '0')),
                    patientName: v.name || ('Vítima ' + String(tourniquetsList.length + 1).padStart(2, '0')),
                    region: tqReg,
                    woundArea: 'Ferimento ' + region,
                    side: v.side || 'front',
                    xPct: xPct,
                    yPct: yPct,
                    running: true,
                    startedAtMs: now,
                    appliedAtMs: now,
                    elapsedBeforeSec: 0,
                    lastAlertMin: 0,
                    lastAlertMilestoneSec: 0
                });
                selectedTqId = newTqId;
                selectedWoundId = null;
                persistTourniquet();
                ensureTourniquetTick();
                renderTourniquetUi();
                renderMannequin();
            }
        });
    }

    const outdoorVitalsState = {
        slideIdx: 0,
        editing: false,
        timerId: null,
        manualSpo2: null,
        manualHr: null
    };

    function getOutdoorVitalsSlides() {
        const spo2InputVal = Number((document.getElementById('aphTriageSpo2') || {}).value || 0);
        const hrInputVal = Number((document.getElementById('aphTriageHr') || {}).value || 0);
        const bio = (window.AzBiometrics && typeof window.AzBiometrics.getSnapshot === 'function')
            ? window.AzBiometrics.getSnapshot()
            : null;
        const bioConnected = Boolean(bio && bio.status === 'Conectado');
        const spo2Val = spo2InputVal > 0 ? spo2InputVal
            : (outdoorVitalsState.manualSpo2 > 0 ? outdoorVitalsState.manualSpo2
            : (bio && Number.isFinite(Number(bio.spo2)) && Number(bio.spo2) > 0 ? Math.round(Number(bio.spo2)) : null));
        const hrVal = hrInputVal > 0 ? hrInputVal
            : (outdoorVitalsState.manualHr > 0 ? outdoorVitalsState.manualHr
            : (bio && Number.isFinite(Number(bio.fc)) && Number(bio.fc) > 0 ? Math.round(Number(bio.fc)) : null));

        const slides = [
            { key: 'spo2', label: spo2Val ? `SpO2: ${spo2Val}%` : 'SpO2: --%' },
            { key: 'fc', label: hrVal ? `FC: ${hrVal} bpm` : 'FC: -- bpm' }
        ];
        if (bio && Number.isFinite(Number(bio.temp)) && Number(bio.temp) > 0) {
            slides.push({ key: 'temp', label: `Temp: ${Number(bio.temp).toFixed(1)}°C` });
        }
        if (bioConnected) {
            const batTxt = Number.isFinite(Number(bio.batteryPct)) ? `${Math.round(Number(bio.batteryPct))}%` : 'Ativo';
            slides.push({ key: 'watch', label: `Relógio: ${batTxt}` });
        }
        return { slides, bioConnected, spo2Val, hrVal };
    }

    function renderOutdoorVitalsBox() {
        const textEl = document.getElementById('aphOutdoorVitalsText');
        const dotEl = document.getElementById('aphOutdoorWatchDot');
        const info = getOutdoorVitalsSlides();
        const slides = info.slides;
        const idx = slides.length ? (outdoorVitalsState.slideIdx % slides.length) : 0;
        const cur = slides[idx] || { label: 'SpO2: --%' };
        if (textEl) textEl.textContent = cur.label;
        if (dotEl) {
            dotEl.style.backgroundColor = info.bioConnected
                ? '#4ADE80'
                : ((info.spo2Val || info.hrVal) ? '#C5A869' : '#6B7280');
        }
        return cur;
    }

    function stepOutdoorVitalsSlide() {
        if (outdoorVitalsState.editing) return false;
        const info = getOutdoorVitalsSlides();
        if (info.slides.length > 1) {
            outdoorVitalsState.slideIdx = (outdoorVitalsState.slideIdx + 1) % info.slides.length;
        }
        renderOutdoorVitalsBox();
        return true;
    }

    function ensureOutdoorVitalsCarousel() {
        if (outdoorVitalsState.timerId) return;
        outdoorVitalsState.timerId = setInterval(function () {
            stepOutdoorVitalsSlide();
        }, 2800);
    }

    function openOutdoorVitalsEditor() {
        outdoorVitalsState.editing = true;
        const ed = document.getElementById('aphOutdoorVitalsEditor');
        const spInp = document.getElementById('aphOutdoorSpo2Input');
        const hrInp = document.getElementById('aphOutdoorHrInput');
        const info = getOutdoorVitalsSlides();
        if (spInp) spInp.value = info.spo2Val ? String(info.spo2Val) : '';
        if (hrInp) hrInp.value = info.hrVal ? String(info.hrVal) : '';
        if (ed) ed.classList.remove('hidden');
        if (spInp && typeof spInp.focus === 'function') spInp.focus();
    }

    function cancelOutdoorVitalsEditor() {
        outdoorVitalsState.editing = false;
        const ed = document.getElementById('aphOutdoorVitalsEditor');
        if (ed) ed.classList.add('hidden');
        renderOutdoorVitalsBox();
    }

    function saveOutdoorVitals(explicitSpo2, explicitHr) {
        const spInp = document.getElementById('aphOutdoorSpo2Input');
        const hrInp = document.getElementById('aphOutdoorHrInput');
        const rawSpo2 = explicitSpo2 !== undefined ? explicitSpo2 : (spInp ? spInp.value : '');
        const rawHr = explicitHr !== undefined ? explicitHr : (hrInp ? hrInp.value : '');
        const spo2Num = Number(rawSpo2);
        const hrNum = Number(rawHr);
        outdoorVitalsState.manualSpo2 = (Number.isFinite(spo2Num) && spo2Num > 0) ? Math.min(100, Math.max(40, Math.round(spo2Num))) : null;
        outdoorVitalsState.manualHr = (Number.isFinite(hrNum) && hrNum > 0) ? Math.min(240, Math.max(20, Math.round(hrNum))) : null;

        const triSpo2 = document.getElementById('aphTriageSpo2');
        const triHr = document.getElementById('aphTriageHr');
        if (triSpo2) triSpo2.value = outdoorVitalsState.manualSpo2 ? String(outdoorVitalsState.manualSpo2) : '';
        if (triHr) triHr.value = outdoorVitalsState.manualHr ? String(outdoorVitalsState.manualHr) : '';

        const v = getActiveVictim();
        if (v) {
            v.spo2 = outdoorVitalsState.manualSpo2 || '';
            v.bpm = outdoorVitalsState.manualHr || '';
            saveVictimsList();
        }
        outdoorVitalsState.editing = false;
        const ed = document.getElementById('aphOutdoorVitalsEditor');
        if (ed) ed.classList.add('hidden');
        if (typeof evaluateTriage === 'function') evaluateTriage();
        renderOutdoorVitalsBox();
        renderMannequin();
        return getOutdoorVitalsState();
    }

    function getOutdoorVitalsState() {
        const info = getOutdoorVitalsSlides();
        return {
            editing: outdoorVitalsState.editing,
            slideIdx: outdoorVitalsState.slideIdx,
            slides: info.slides.slice(),
            spo2: info.spo2Val,
            hr: info.hrVal,
            bioConnected: info.bioConnected
        };
    }

    function buildTourniquetSvg(color, widthPx, heightPx, isSelected) {
        const shadow = isSelected ? 'filter:drop-shadow(0 0 3px #C5A869);' : 'filter:drop-shadow(0 1px 2px rgba(0,0,0,0.85));';
        return `<svg viewBox="0 0 40 18" width="${widthPx}" height="${heightPx}" xmlns="http://www.w3.org/2000/svg" style="display:block;background:transparent;overflow:visible;${shadow}" aria-hidden="true">` +
            `<rect x="1.5" y="5" width="37" height="8" rx="2" fill="#161616" stroke="#0D0D0D" stroke-width="1.2"/>` +
            `<rect x="3" y="6.3" width="34" height="5.4" rx="1.2" fill="${color}"/>` +
            `<rect x="4.5" y="4" width="5.5" height="10" rx="1.2" fill="#0D0D0D" stroke="${color}" stroke-width="1"/>` +
            `<rect x="16.5" y="3.5" width="7" height="11" rx="1.4" fill="#0D0D0D" stroke="${color}" stroke-width="1"/>` +
            `<line x1="12" y1="2.2" x2="28" y2="15.8" stroke="#E5E5E5" stroke-width="2" stroke-linecap="round"/>` +
            `<circle cx="20" cy="9" r="1.7" fill="${color}"/>` +
        `</svg>`;
    }

    function renderMannequin() {
        bindAnatomyViewportEvents();
        ensureOutdoorVitalsCarousel();
        setAnatomyTapMode(anatomyView.tapMode);
        const v = getActiveVictim();
        const curSide = v ? (v.side || 'front') : (_mannequinPreviewSide || 'front');

        const imgEl = document.getElementById('aphAnatomyImg');
        if (imgEl) {
            const targetSrc = curSide === 'back' ? './assets/aph/anatomy-body-back.png' : './assets/aph/anatomy-body-front.png';
            if (!imgEl.getAttribute('src') || !imgEl.getAttribute('src').includes(curSide === 'back' ? 'back' : 'front')) {
                imgEl.setAttribute('src', targetSrc);
            }
        }
        applyAnatomyTransform();

        const titleEl = document.getElementById('aphMannequinZoneTitle');
        const badgeEl = document.getElementById('aphMannequinZoneBadge');
        if (titleEl) titleEl.textContent = selectedMannequinZone ? ('Região: ' + selectedMannequinZone) : 'Selecione uma região no mapa corporal';
        if (badgeEl) badgeEl.textContent = anatomyView.tapMode === 'tq' ? 'Modo: + Torniquete' : 'Modo: + Ferimento';

        const intervalMin = Math.max(15, Number(tourniquetState.alertIntervalMin) || 15);
        let worstRank = 0; // 0: Neutro/Estável, 1: Atenção, 2: Limite, 3: Crítico
        let frameBlink = '';

        const overlayEl = document.getElementById('aphAnatomyOverlay');
        const overlayItems = [];

        const wounds = (v && Array.isArray(v.wounds) ? v.wounds : []).filter(w => (w.side || 'front') === curSide);
        wounds.forEach(w => {
            worstRank = Math.max(worstRank, 1);
            const isSelW = selectedWoundId === w.id;
            overlayItems.push(
                `<div data-marker-kind="wound" data-marker-id="${escHtml(w.id)}" title="${escHtml(w.label || ('Ferimento ' + w.region))}" style="position:absolute;left:${w.xPct.toFixed(1)}%;top:${w.yPct.toFixed(1)}%;transform:translate(-50%,-50%);cursor:grab;z-index:11;pointer-events:auto;padding:4px;">` +
                    `<span style="display:block;width:10px;height:10px;border-radius:9999px;background:#EF4444;border:1.5px solid #0D0D0D;box-shadow:${isSelW ? '0 0 0 2px #C5A869, 0 0 8px rgba(239,68,68,0.85)' : '0 1px 4px rgba(0,0,0,0.7)'};"></span>` +
                `</div>`
            );
        });

        tourniquetsList.forEach((it, idx) => {
            const sec = getItemElapsedSec(it);
            const mins = Math.floor(sec / 60);
            const isRecheck = it.running && mins >= intervalMin && (sec % (intervalMin * 60)) <= 60 && (!it.lastRecheckAt || (Date.now() - it.lastRecheckAt) > 90000);
            let col = '#C5A869';
            if (mins >= 180) {
                col = '#D32F2F';
                worstRank = Math.max(worstRank, 3);
                frameBlink = 'az-aph-blink-red';
            } else if (mins >= 120) {
                col = '#D32F2F';
                worstRank = Math.max(worstRank, 2);
            } else if (isRecheck) {
                col = '#C5A869';
                worstRank = Math.max(worstRank, 1);
                if (!frameBlink) frameBlink = 'az-aph-blink-yellow';
            }

            if ((it.side || 'front') === curSide) {
                const def = defaultCoordsForRegion(it.region || 'MSD');
                const xPct = Number.isFinite(Number(it.xPct)) ? Number(it.xPct) : def.xPct;
                const yPct = Number.isFinite(Number(it.yPct)) ? Number(it.yPct) : def.yPct;
                const tqShort = 'TQ-' + String(idx + 1);
                const isSelTq = selectedTqId === it.id;
                const isLeg = it.region === 'MID' || it.region === 'MIE';
                const isArm = it.region === 'MSD' || it.region === 'MSE';
                const strapW = isLeg ? 34 : (isArm ? 24 : 30);
                const strapH = isLeg ? 15 : (isArm ? 12 : 14);
                overlayItems.push(
                    `<div data-marker-kind="tq" data-marker-id="${escHtml(it.id)}" title="${escHtml(tqShort + ' • ' + (it.region || 'MSD') + ' • ' + formatElapsedTourniquet(sec))}" style="position:absolute;left:${xPct.toFixed(1)}%;top:${yPct.toFixed(1)}%;transform:translate(-50%,-50%);cursor:grab;z-index:12;pointer-events:auto;padding:2px;background:transparent;" class="flex items-center justify-center">` +
                        buildTourniquetSvg(col, strapW, strapH, isSelTq) +
                    `</div>`
                );
            }
        });

        if (overlayEl) overlayEl.innerHTML = overlayItems.join('');

        const outdoorInfo = getOutdoorVitalsSlides();
        const spo2Val = Number(outdoorInfo.spo2Val || 0);
        const hrVal = Number(outdoorInfo.hrVal || 0);
        const pasVal = Number((document.getElementById('aphTriagePas') || {}).value || 0);
        const hasRealVitals = spo2Val > 0 || hrVal > 0 || pasVal > 0;
        if ((spo2Val > 0 && spo2Val < 90) || (pasVal > 0 && pasVal < 90) || hrVal >= 120 || triageSigns.inconsciente || triageSigns.pulso_ausente) {
            worstRank = 3;
            frameBlink = 'az-aph-blink-red';
        } else if (spo2Val >= 90 && spo2Val <= 94) {
            worstRank = Math.max(worstRank, 2);
        } else if (triageSigns.hemorragia || triageSigns.torax) {
            worstRank = Math.max(worstRank, 1);
        }

        const frameEl = document.getElementById('aphMannequinFrame');
        const frameStatusEl = document.getElementById('aphMannequinFrameStatus');
        if (frameEl) {
            let borderCls = hasRealVitals ? 'border-[#2E7D32]' : 'border-[rgba(255,255,255,0.14)]';
            let statusTxt = hasRealVitals ? 'Estável' : 'A avaliar';
            let statusTxtCls = hasRealVitals ? 'text-[12px] font-bold text-[#4ADE80]' : 'text-[12px] font-bold text-gray-300';
            if (worstRank === 3) {
                borderCls = 'border-[#B71C1C]';
                statusTxt = 'Crítico';
                statusTxtCls = 'text-[12px] font-bold text-red-400';
            } else if (worstRank === 2) {
                borderCls = 'border-[#C5A869]';
                statusTxt = 'Atenção / Limite';
                statusTxtCls = 'text-[12px] font-bold text-[#C5A869]';
            } else if (worstRank === 1) {
                borderCls = 'border-[#C5A869]';
                statusTxt = frameBlink === 'az-aph-blink-yellow' ? 'Conferir TQ' : 'Atenção';
                statusTxtCls = 'text-[12px] font-bold text-[#C5A869]';
            }
            frameEl.className = `bg-[#161616] border-2 ${borderCls} ${frameBlink} rounded-xl p-2.5 flex flex-col gap-2 transition-colors`;
            if (frameStatusEl) {
                frameStatusEl.textContent = statusTxt;
                frameStatusEl.className = statusTxtCls;
            }
        }

        const adviceEl = document.getElementById('aphMannequinAdviceBox');
        if (adviceEl) {
            const k = selectedMannequinZone ? APH_ZONE_KNOWLEDGE[selectedMannequinZone] : null;
            if (!k) {
                adviceEl.classList.add('hidden');
                adviceEl.innerHTML = '';
            } else {
                const itemsHtml = k.items.map(id => {
                    const cat = getAllIfakCatalog().find(c => c.id === id);
                    const lbl = cat ? cat.label : id;
                    const qty = Number(ifakInventory[id] || 0);
                    if (qty > 0) return `<span class="px-1.5 py-0.5 rounded bg-[#0D0D0D] border border-[#2E7D32]/60 text-[#4ADE80]">${escHtml(lbl)} (${qty})</span>`;
                    const ally = findTeamMemberWithIfakItem(id);
                    return ally
                        ? `<span class="px-1.5 py-0.5 rounded bg-[#1F1809] border border-[#C5A869]/60 text-[#C5A869]">${escHtml(lbl)} (c/ ${escHtml(ally)})</span>`
                        : `<span class="px-1.5 py-0.5 rounded bg-[#2A1010] border border-[#B71C1C] text-red-300 font-bold">${escHtml(lbl)} (0)</span>`;
                }).join(' ');
                const selWound = selectedWoundId && v && Array.isArray(v.wounds) ? v.wounds.find(w => w.id === selectedWoundId) : null;
                const selTq = selectedTqId ? tourniquetsList.find(t => t.id === selectedTqId) : null;
                const removeBtnHtml = selWound
                    ? `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removeWoundMarker('${escHtml(selWound.id)}')" class="px-2 py-0.5 rounded bg-[#2A1010] border border-[#B71C1C] text-red-300 text-[12px] font-bold cursor-pointer">Remover Ferimento (×)</button>`
                    : (selTq
                        ? `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removeTourniquetById('${escHtml(selTq.id)}')" class="px-2 py-0.5 rounded bg-[#2A1010] border border-[#B71C1C] text-red-300 text-[12px] font-bold cursor-pointer">Remover TQ (×)</button>`
                        : '');
                adviceEl.innerHTML =
                    `<div class="flex items-center justify-between gap-2"><span class="font-bold text-[#C5A869]">${escHtml(k.title)}</span>${removeBtnHtml}</div>` +
                    `<div class="text-gray-200"><strong class="text-[#F5F5F5]">Conduta / Uso:</strong> ${escHtml(k.action)}</div>` +
                    `<div class="flex flex-wrap gap-1 pt-0.5 text-[12px]">${itemsHtml}</div>`;
                adviceEl.classList.remove('hidden');
            }
        }
        renderOutdoorVitalsBox();
        if (typeof updateAphNavBadge === 'function') updateAphNavBadge();
    }

    /* ==================== ATENDIMENTO M.A.R.C.H. + CRONÔMETRO DE SOCORRO ==================== */
    let activeAtendimentoStage = null;
    function selectAtendimentoStage(stage) {
        const map = {
            tq: { panel: 'aphTourniquetCard', tab: 'btnAphStageTab-tq' },
            triage: { panel: 'aphTriagePanel', tab: 'btnAphStageTab-triage' },
            rcp: { panel: 'aphRcpStagePanel', tab: 'btnAphStageTab-rcp' }
        };
        if (!stage || !map[stage] || activeAtendimentoStage === stage) {
            activeAtendimentoStage = null;
        } else {
            activeAtendimentoStage = stage;
        }
        Object.keys(map).forEach(k => {
            const pEl = document.getElementById(map[k].panel);
            const tEl = document.getElementById(map[k].tab);
            const isAct = k === activeAtendimentoStage;
            if (pEl) pEl.classList.toggle('hidden', !isAct);
            if (tEl) {
                tEl.className = isAct
                    ? 'min-h-[38px] px-2 py-1.5 rounded-xl bg-[#C5A869]/15 border border-[#C5A869] text-[#C5A869] text-[12px] font-bold cursor-pointer'
                    : 'min-h-[38px] px-2 py-1.5 rounded-xl bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 text-[12px] font-semibold cursor-pointer';
            }
        });
    }

    const RESCUE_KEY = 'az_aph_rescue_timer_v1';
    let rescueState = { running: false, startedAtMs: 0, elapsedBeforeSec: 0 };
    let rescueIntervalId = 0;
    try {
        const rawR = localStorage.getItem(RESCUE_KEY);
        if (rawR) rescueState = Object.assign(rescueState, JSON.parse(rawR) || {});
    } catch (_) {}

    function getRescueElapsedSec() {
        let s = Number(rescueState.elapsedBeforeSec || 0);
        if (rescueState.running && rescueState.startedAtMs > 0) {
            s += Math.max(0, Math.floor((Date.now() - rescueState.startedAtMs) / 1000));
        }
        return s;
    }

    function persistRescueTimer() {
        try { localStorage.setItem(RESCUE_KEY, JSON.stringify(rescueState)); } catch (_) {}
    }

    function renderRescueTimer() {
        const el = document.getElementById('aphRescueTimerText');
        const btn = document.getElementById('btnAphRescueToggle');
        if (el) el.textContent = formatElapsedTourniquet(getRescueElapsedSec());
        if (btn) {
            btn.textContent = rescueState.running ? 'Pausar' : 'Iniciar';
            btn.className = rescueState.running
                ? 'min-h-[32px] px-2.5 py-1 rounded-lg bg-[#B71C1C] text-white text-xs font-bold cursor-pointer'
                : 'min-h-[32px] px-2.5 py-1 rounded-lg bg-[#C5A869] text-[#0D0D0D] text-xs font-bold cursor-pointer';
        }
    }

    function ensureRescueTick() {
        if (rescueIntervalId) { clearInterval(rescueIntervalId); rescueIntervalId = 0; }
        if (rescueState.running) {
            rescueIntervalId = setInterval(renderRescueTimer, 1000);
        }
        renderRescueTimer();
    }

    function toggleRescueTimer() {
        if (rescueState.running) {
            rescueState.elapsedBeforeSec = getRescueElapsedSec();
            rescueState.running = false;
            rescueState.startedAtMs = 0;
        } else {
            rescueState.running = true;
            rescueState.startedAtMs = Date.now();
        }
        persistRescueTimer();
        ensureRescueTick();
    }

    function resetRescueTimer() {
        rescueState = { running: false, startedAtMs: 0, elapsedBeforeSec: 0 };
        persistRescueTimer();
        ensureRescueTick();
    }

    /* ==================== IFAK & TRIAGEM INTELIGENTE (M.A.R.C.H.) ==================== */
    const IFAK_KEY = 'az_aph_ifak_v1';
    const IFAK_CUSTOM_KEY = 'az_aph_ifak_custom_v1';
    const IFAK_REVIEW_KEY = 'az_aph_ifak_reviewed_at';
    const IFAK_CATALOG = [
        { id: 'torniquete', label: 'Torniquete' },
        { id: 'gaze_hemostatica', label: 'Gaze Hemostática' },
        { id: 'bandagem_israelense', label: 'Bandagem Israelense' },
        { id: 'selo_torax', label: 'Selo de Tórax' },
        { id: 'manta_aluminizada', label: 'Manta Aluminizada' },
        { id: 'canula_nasofaringea', label: 'Cânula Nasofaríngea' },
        { id: 'luvas', label: 'Luvas' },
        { id: 'tesoura', label: 'Tesoura' }
    ];
    let customIfakItems = [];
    try {
        const rawCust = localStorage.getItem(IFAK_CUSTOM_KEY);
        if (rawCust) {
            const parsedCust = JSON.parse(rawCust);
            if (Array.isArray(parsedCust)) customIfakItems = parsedCust;
        }
    } catch (_) {}
    let newIfakDraftQty = 1;
    let ifakInventory = {};
    try {
        const rawIfak = localStorage.getItem(IFAK_KEY);
        if (rawIfak) ifakInventory = JSON.parse(rawIfak) || {};
    } catch (_) {}
    IFAK_CATALOG.forEach(it => {
        if (typeof ifakInventory[it.id] !== 'number') {
            ifakInventory[it.id] = 1;
        }
    });

    function getAllIfakCatalog() {
        return IFAK_CATALOG.concat(customIfakItems.map(c => Object.assign({}, c, { isCustom: true })));
    }

    const triageSigns = { hemorragia: false, torax: false, pulso_ausente: false, hipotermia: false, inconsciente: false };

    function saveIfakInventory() {
        writeAphStore(IFAK_KEY, ifakInventory);
        writeAphStore(IFAK_CUSTOM_KEY, customIfakItems);
        if (window.AzOperatorAccount && typeof window.AzOperatorAccount.syncIfakSummary === 'function') {
            window.AzOperatorAccount.syncIfakSummary(getIfakSummary());
        }
    }

    function getIfakSummary() {
        return getAllIfakCatalog().map(it => ({ id: it.id, label: it.label, qty: Math.max(0, Number(ifakInventory[it.id] || 0)) }));
    }

    function adjustIfakQty(itemId, delta) {
        ifakInventory[itemId] = Math.max(0, Number(ifakInventory[itemId] || 0) + delta);
        saveIfakInventory();
        renderIfakGrid();
        evaluateTriage();
    }

    function adjustNewIfakQty(delta) {
        newIfakDraftQty = Math.max(1, newIfakDraftQty + delta);
        const el = document.getElementById('aphIfakNewQtyVal');
        if (el) el.textContent = String(newIfakDraftQty);
    }

    function addCustomIfakItem() {
        const inp = document.getElementById('aphIfakNewNameInput');
        const label = inp ? inp.value.trim() : '';
        if (!label) {
            if (typeof showToast === 'function') showToast('Informe o nome do item.');
            return;
        }
        const id = 'cust_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
        customIfakItems.push({ id, label });
        ifakInventory[id] = newIfakDraftQty;
        newIfakDraftQty = 1;
        if (inp) inp.value = '';
        const qEl = document.getElementById('aphIfakNewQtyVal');
        if (qEl) qEl.textContent = '1';
        saveIfakInventory();
        renderIfakGrid();
        if (typeof showToast === 'function') showToast(`Item "${label}" adicionado ao IFAK.`);
    }

    function removeCustomIfakItem(itemId) {
        customIfakItems = customIfakItems.filter(c => c.id !== itemId);
        delete ifakInventory[itemId];
        saveIfakInventory();
        renderIfakGrid();
    }

    function confirmIfakReview() {
        try {
            localStorage.setItem(IFAK_REVIEW_KEY, String(Date.now()));
        } catch (_) {}
        renderIfakGrid();
        if (typeof showToast === 'function') showToast('Revisão do IFAK registrada.');
    }

    /* ==================== FARMÁCIA (MEDICAMENTOS COMIGO) ==================== */
    const PHARMACY_KEY = 'az_aph_pharmacy_v1';
    let pharmacyItems = [];
    let newPharmacyDraftQty = 1;
    try {
        const rawPh = localStorage.getItem(PHARMACY_KEY);
        if (rawPh) {
            const parsedPh = JSON.parse(rawPh);
            if (Array.isArray(parsedPh)) pharmacyItems = parsedPh;
        }
    } catch (_) {}

    function savePharmacyItems() {
        writeAphStore(PHARMACY_KEY, pharmacyItems);
    }

    function adjustNewPharmacyQty(delta) {
        newPharmacyDraftQty = Math.max(1, newPharmacyDraftQty + delta);
        const el = document.getElementById('aphPharmacyNewQtyVal');
        if (el) el.textContent = String(newPharmacyDraftQty);
    }

    function addPharmacyItem() {
        const inp = document.getElementById('aphPharmacyNewNameInput');
        const label = inp ? inp.value.trim() : '';
        if (!label) {
            if (typeof showToast === 'function') showToast('Informe o nome do medicamento.');
            return;
        }
        pharmacyItems.push({
            id: 'med_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            label,
            qty: newPharmacyDraftQty
        });
        newPharmacyDraftQty = 1;
        if (inp) inp.value = '';
        const qEl = document.getElementById('aphPharmacyNewQtyVal');
        if (qEl) qEl.textContent = '1';
        savePharmacyItems();
        renderPharmacyGrid();
        if (typeof showToast === 'function') showToast(`Medicamento "${label}" salvo.`);
    }

    function adjustPharmacyQty(itemId, delta) {
        const it = pharmacyItems.find(x => x.id === itemId);
        if (!it) return;
        it.qty = Math.max(0, Number(it.qty || 0) + delta);
        savePharmacyItems();
        renderPharmacyGrid();
    }

    function removePharmacyItem(itemId) {
        pharmacyItems = pharmacyItems.filter(x => x.id !== itemId);
        savePharmacyItems();
        renderPharmacyGrid();
    }

    function updateAphNavBadge() {
        const badgeEl = document.getElementById('azBnavAphNotifBadge');
        if (!badgeEl) return;
        let count = 0;
        const cat = getAllIfakCatalog();
        cat.forEach(it => {
            if (Number(ifakInventory[it.id] || 0) <= 0) count += 1;
        });
        (Array.isArray(pharmacyItems) ? pharmacyItems : []).forEach(it => {
            if (Number(it.qty || 0) <= 0) count += 1;
        });
        const intervalMin = Math.max(15, Number(tourniquetState.alertIntervalMin) || 15);
        tourniquetsList.forEach(it => {
            const sec = getItemElapsedSec(it);
            const mins = Math.floor(sec / 60);
            const isRecheck = it.running && mins >= intervalMin && (sec % (intervalMin * 60)) <= 60 && (!it.lastRecheckAt || (Date.now() - it.lastRecheckAt) > 90000);
            if (mins >= 120 || isRecheck) count += 1;
        });
        const v = getActiveVictim();
        if (v && Array.isArray(v.wounds) && v.wounds.length > 0) count += v.wounds.length;

        if (count > 0) {
            badgeEl.textContent = '';
            badgeEl.classList.remove('hidden');
        } else {
            badgeEl.textContent = '';
            badgeEl.classList.add('hidden');
        }
    }

    function renderPharmacyGrid() {
        const grid = document.getElementById('aphPharmacyItemsGrid');
        const subEl = document.getElementById('aphPharmacyCountSub');
        if (subEl) {
            subEl.textContent = pharmacyItems.length
                ? `${pharmacyItems.length} medicamento(s) registrado(s)`
                : 'Toque para anotar medicamentos que carrega';
        }
        if (grid) {
            if (!pharmacyItems.length) {
                grid.innerHTML = '<div class="text-xs text-gray-400 col-span-full">Nenhum medicamento anotado.</div>';
            } else {
                grid.innerHTML = pharmacyItems.map(it => {
                    const qty = Math.max(0, Number(it.qty || 0));
                    const has = qty > 0;
                    return `
                    <div class="${has ? 'bg-[#161616] border-[rgba(255,255,255,0.06)]' : 'bg-[#1A0B0B] border-red-500/70'} border rounded-xl px-2.5 py-2 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <span class="text-xs font-semibold ${has ? 'text-[#F5F5F5]' : 'text-red-300'} block truncate">${escHtml(it.label)}</span>
                            <span class="text-[12px] ${has ? 'text-[#C5A869]' : 'text-red-400 font-bold'}">${has ? 'Comigo' : 'Zerado (0)'}</span>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.adjustPharmacyQty('${escHtml(it.id)}', -1)" class="w-7 h-7 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 text-xs font-bold cursor-pointer">-</button>
                            <span class="w-6 text-center text-xs font-mono font-bold ${has ? 'text-[#F5F5F5]' : 'text-red-300'} tabular-nums">${qty}</span>
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.adjustPharmacyQty('${escHtml(it.id)}', 1)" class="w-7 h-7 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-[#C5A869] text-xs font-bold cursor-pointer">+</button>
                            <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removePharmacyItem('${escHtml(it.id)}')" class="w-6 h-7 rounded-lg bg-[#161616] border border-[rgba(255,255,255,0.06)] text-gray-400 hover:text-red-400 text-[12px] font-bold cursor-pointer" title="Excluir">✕</button>
                        </div>
                    </div>`;
                }).join('');
            }
        }
        renderLeftIfakSummary();
        updateAphNavBadge();
    }

    function renderIfakGrid() {
        const grid = document.getElementById('aphIfakItemsGrid');
        const revEl = document.getElementById('aphIfakReviewStatus');
        if (revEl) {
            let lastTs = 0;
            try { lastTs = Number(localStorage.getItem(IFAK_REVIEW_KEY) || 0); } catch (_) {}
            if (!lastTs) {
                revEl.textContent = 'Revisão pendente — conferir validades e quantidades.';
                revEl.className = 'text-xs text-[#D4A017] truncate mt-0.5';
            } else {
                const days = Math.floor((Date.now() - lastTs) / 86400000);
                if (days >= 30) {
                    revEl.textContent = `Revisar IFAK (${days} dias desde a última conferência).`;
                    revEl.className = 'text-xs text-red-300 truncate mt-0.5';
                } else {
                    revEl.textContent = `Revisado há ${days} dia(s) • Próxima em ${30 - days} dia(s).`;
                    revEl.className = 'text-xs text-gray-400 truncate mt-0.5';
                }
            }
        }
        if (grid) {
            grid.innerHTML = getAllIfakCatalog().map(it => {
                const qty = Math.max(0, Number(ifakInventory[it.id] || 0));
                const has = qty > 0;
                const delBtn = it.isCustom
                    ? `<button type="button" onclick="window.AzAphAssist && window.AzAphAssist.removeCustomIfakItem('${escHtml(it.id)}')" class="w-6 h-7 rounded-lg bg-[#161616] border border-[rgba(255,255,255,0.06)] text-gray-400 hover:text-red-400 text-[12px] font-bold cursor-pointer" title="Excluir item">✕</button>`
                    : '';
                return `
                <div class="${has ? 'bg-[#161616] border-[rgba(255,255,255,0.06)]' : 'bg-[#1A0B0B] border-red-500/70'} border rounded-xl px-2.5 py-2 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <span class="text-xs font-semibold ${has ? 'text-[#F5F5F5]' : 'text-red-300'} block truncate">${escHtml(it.label)}</span>
                        <span class="text-[12px] ${has ? 'text-[#C5A869]' : 'text-red-400 font-bold'}">${has ? 'Disponível' : 'Em falta (0)'}</span>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.adjustIfakQty('${escHtml(it.id)}', -1)" class="w-7 h-7 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-gray-300 text-xs font-bold cursor-pointer">-</button>
                        <span class="w-6 text-center text-xs font-mono font-bold ${has ? 'text-[#F5F5F5]' : 'text-red-300'} tabular-nums">${qty}</span>
                        <button type="button" onclick="window.AzAphAssist && window.AzAphAssist.adjustIfakQty('${escHtml(it.id)}', 1)" class="w-7 h-7 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.06)] text-[#C5A869] text-xs font-bold cursor-pointer">+</button>
                        ${delBtn}
                    </div>
                </div>`;
            }).join('');
        }
        renderLeftIfakSummary();
        updateAphNavBadge();
    }

    function renderLeftIfakSummary() {
        const chipsEl = document.getElementById('aphLeftIfakChips');
        const netEl = document.getElementById('aphLeftIfakNetworkNotice');
        const cat = getAllIfakCatalog();
        if (chipsEl) {
            chipsEl.innerHTML = cat.map(it => {
                const qty = Math.max(0, Number(ifakInventory[it.id] || 0));
                const cls = qty > 0
                    ? 'bg-[#0D0D0D] border-[rgba(255,255,255,0.06)] text-[#F5F5F5]'
                    : 'bg-[#1A0B0B] border-[#B71C1C]/70 text-red-300';
                return `<span class="px-2 py-1 rounded-lg border ${cls} font-semibold">${escHtml(it.label)} (${qty})</span>`;
            }).join('');
        }
        if (netEl) {
            const missing = cat.filter(it => Number(ifakInventory[it.id] || 0) <= 0);
            if (!missing.length) {
                netEl.textContent = 'IFAK completo. Todos os itens essenciais disponíveis.';
                netEl.className = 'text-[12px] text-[#4ADE80] font-semibold';
            } else {
                const allies = missing.map(it => {
                    const ally = findTeamMemberWithIfakItem(it.id);
                    return ally ? `${it.label}: ${ally}` : null;
                }).filter(Boolean);
                netEl.textContent = allies.length
                    ? (`REDE DE APOIO: ${allies.join(' • ')}`)
                    : (`Em falta no seu IFAK: ${missing.map(m => m.label).join(', ')}`);
                netEl.className = 'text-[12px] text-[#C5A869] font-semibold';
            }
        }
    }

    function toggleTriageSign(signKey) {
        triageSigns[signKey] = !triageSigns[signKey];
        if (signKey === 'inconsciente') {
            const uBtn = document.getElementById('btnAphUnconsciousToggle');
            const uLbl = document.getElementById('lblAphUnconsciousState');
            if (uBtn) {
                uBtn.className = triageSigns.inconsciente
                    ? 'bg-[#B71C1C]/25 border border-[#B71C1C] rounded-xl p-2.5 flex items-center justify-between gap-2 cursor-pointer text-left'
                    : 'bg-[#161616] border border-[rgba(255,255,255,0.06)] rounded-xl p-2.5 flex items-center justify-between gap-2 cursor-pointer text-left';
            }
            if (uLbl) {
                uLbl.textContent = triageSigns.inconsciente ? 'INCONSCIENTE' : 'Consciente';
                uLbl.className = triageSigns.inconsciente ? 'text-xs font-bold text-red-300' : 'text-xs font-bold text-[#F5F5F5]';
            }
        } else {
            const btn = document.querySelector(`[data-aph-sign="${signKey}"]`);
            if (btn) {
                btn.className = triageSigns[signKey]
                    ? 'min-h-[32px] px-2.5 py-1 rounded-lg bg-[#C5A869] border border-[#C5A869] text-[12px] font-bold text-[#0D0D0D] cursor-pointer'
                    : 'min-h-[32px] px-2.5 py-1 rounded-lg bg-[#161616] border border-[rgba(255,255,255,0.06)] text-[12px] font-semibold text-gray-300 cursor-pointer';
            }
        }
        evaluateTriage();
    }

    function findTeamMemberWithIfakItem(itemId) {
        const teamMap = window.AzIfakTeamMap || {};
        for (const uid of Object.keys(teamMap)) {
            const entry = teamMap[uid];
            if (!entry || !Array.isArray(entry.items)) continue;
            const found = entry.items.find(x => x.id === itemId && Number(x.qty) > 0);
            if (found) return entry.qra || uid;
        }
        return '';
    }

    function evaluateTriage() {
        const badge = document.getElementById('aphTriageStatusBadge');
        const conductEl = document.getElementById('aphTriageConductText');
        const ifakBox = document.getElementById('aphTriageIfakMatchBox');
        if (!badge || !conductEl) return;

        const spo2El = document.getElementById('aphTriageSpo2');
        const spo2 = Number((spo2El || {}).value || 0);
        if (spo2El) {
            let spo2Cls = 'w-full h-9 px-2 rounded-lg bg-[#0D0D0D] border text-xs font-mono tabular-nums ';
            if (spo2 > 0 && spo2 < 90) spo2Cls += 'border-[#EF4444] text-red-300 az-aph-blink-red';
            else if (spo2 >= 90 && spo2 <= 92) spo2Cls += 'border-[#F97316] text-[#FB923C]';
            else if (spo2 >= 93 && spo2 <= 94) spo2Cls += 'border-[#EAB308] text-[#FACC15]';
            else if (spo2 >= 95) spo2Cls += 'border-[#2E7D32] text-[#4ADE80]';
            else spo2Cls += 'border-[rgba(255,255,255,0.06)] text-[#F5F5F5]';
            spo2El.className = spo2Cls;
        }
        const hr = Number((document.getElementById('aphTriageHr') || {}).value || 0);
        const pas = Number((document.getElementById('aphTriagePas') || {}).value || 0);
        const blood = String((document.getElementById('aphTriageBloodSelect') || {}).value || 'NI');
        const allergy = String((document.getElementById('aphTriageAllergyInput') || {}).value || '').trim();
        const hasVitalNumber = spo2 > 0 || hr > 0 || pas > 0;
        const hasAnyVital = hasVitalNumber || blood !== 'NI' || allergy.length > 0 || Object.values(triageSigns).some(Boolean);

        if (!hasAnyVital) {
            badge.textContent = 'A avaliar';
            badge.className = 'px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#1C1C1F] border border-[rgba(255,255,255,0.06)] text-gray-300';
            conductEl.textContent = 'Informe sinais rápidos ou dados vitais para gerar conduta M.A.R.C.H. imediata.';
            if (ifakBox) ifakBox.classList.add('hidden');
            return;
        }

        let level = hasVitalNumber ? 'Estável / Normal' : 'A avaliar';
        let badgeCls = hasVitalNumber
            ? 'px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#2E7D32]/25 border border-[#2E7D32] text-[#4ADE80]'
            : 'px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#1C1C1F] border border-[rgba(255,255,255,0.06)] text-gray-300';
        const actions = [];
        const neededIds = new Set();

        if (triageSigns.hemorragia) {
            level = 'Crítico';
            actions.push('M: Controle imediato de hemorragia (torniquete em extremidade ou empacotamento com gaze hemostática em juncional).');
            neededIds.add('torniquete');
            neededIds.add('gaze_hemostatica');
            neededIds.add('bandagem_israelense');
        }
        if (spo2 > 0 && spo2 < 90) {
            level = 'Crítico';
            actions.push(`A/R: SpO2 ${spo2}% crítico — intervir imediatamente na via aérea e ventilação.`);
            neededIds.add('canula_nasofaringea');
            if (triageSigns.torax) neededIds.add('selo_torax');
        } else if (spo2 >= 90 && spo2 <= 94) {
            if (level !== 'Crítico') level = 'Atenção';
            actions.push(`A/R: SpO2 ${spo2}% em atenção — checar via aérea, posicionamento e vedação de tórax se houver lesão.`);
            if (triageSigns.torax) neededIds.add('selo_torax');
        } else if (spo2 >= 95) {
            actions.push(`R: SpO2 ${spo2}% adequado.`);
        }

        if (triageSigns.torax) {
            if (level !== 'Crítico') level = 'Atenção';
            actions.push('R: Lesão torácica — aplicar selo de tórax valvulado na expiração.');
            neededIds.add('selo_torax');
        }
        if (triageSigns.inconsciente) {
            level = 'Crítico';
            actions.push('A: Inconsciente — desobstruir via aérea e considerar cânula nasofaríngea (se sem suspeita de base de crânio).');
            neededIds.add('canula_nasofaringea');
        }
        if ((pas > 0 && pas < 90) || triageSigns.pulso_ausente || hr >= 120) {
            level = 'Crítico';
            actions.push('C/H: Sinais de choque (PAS < 90 mmHg ou pulso radial ausente) — controlar hemorragia, prevenir hipotermia com manta aluminizada, estabilizar e priorizar transporte.');
            neededIds.add('manta_aluminizada');
        }
        if (triageSigns.hipotermia) {
            if (level !== 'Crítico') level = 'Atenção';
            actions.push('H: Prevenir hipotermia — isolar do solo e cobrir com manta aluminizada.');
            neededIds.add('manta_aluminizada');
        }

        if (level === 'Crítico') {
            badgeCls = 'px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#B71C1C]/30 border border-[#B71C1C] text-red-200';
        } else if (level === 'Atenção') {
            badgeCls = 'px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#D4A017]/25 border border-[#D4A017] text-[#FDE047]';
        }
        badge.textContent = level;
        badge.className = badgeCls;
        conductEl.innerHTML = actions.length ? actions.map(a => `<div>• ${escHtml(a)}</div>`).join('') : 'Parâmetros dentro da faixa esperada. Manter monitorização.';

        if (ifakBox) {
            const needed = Array.from(neededIds);
            if (!needed.length) {
                ifakBox.classList.add('hidden');
            } else {
                const lines = needed.map(id => {
                    const cat = IFAK_CATALOG.find(c => c.id === id);
                    const label = cat ? cat.label : id;
                    const myQty = Number(ifakInventory[id] || 0);
                    if (myQty > 0) {
                        return `<div class="text-[12px] text-[#4ADE80]">• Seu IFAK: ${escHtml(label)} disponível (${myQty})</div>`;
                    }
                    const ally = findTeamMemberWithIfakItem(id);
                    if (ally) {
                        return `<div class="text-[12px] text-[#C5A869]">• Seu IFAK sem ${escHtml(label)} — disponível com ${escHtml(ally)}</div>`;
                    }
                    return `<div class="text-[12px] text-red-300">• Seu IFAK sem ${escHtml(label)} (nenhum integrante próximo informou estoque)</div>`;
                });
                ifakBox.innerHTML = `<div class="text-[12px] font-bold uppercase text-[#C5A869]">Materiais M.A.R.C.H. / IFAK</div>` + lines.join('');
                ifakBox.classList.remove('hidden');
            }
        }
        if (typeof renderMannequin === 'function') renderMannequin();
    }

    function toggleWatchPatientMode(forceState) {
        if (!window.AzBiometrics || typeof window.AzBiometrics.setPatientMode !== 'function') return false;
        const cur = window.AzBiometrics.getSnapshot ? Boolean(window.AzBiometrics.getSnapshot().patientMode) : false;
        const next = typeof forceState === 'boolean' ? forceState : !cur;
        window.AzBiometrics.setPatientMode(next);
        const banner = document.getElementById('aphPatientModeBanner');
        const btn = document.getElementById('btnAphWatchPatientMode');
        if (banner) banner.classList.toggle('hidden', !next);
        if (btn) {
            btn.textContent = next ? 'Encerrar Modo Paciente' : 'Aferir com Meu Relógio';
            btn.style.background = next ? '#C5A869' : '#0D0D0D';
            btn.style.color = next ? '#0D0D0D' : '#C5A869';
        }
        return next;
    }

    bindAphCameraEvents();
    renderTourniquetUi();
    renderIfakGrid();
    renderPharmacyGrid();
    renderMannequin();
    updateAphNavBadge();
    if (window.AzBiometrics && typeof window.AzBiometrics.subscribe === 'function' && !window._azAphBioSubscribed) {
        window._azAphBioSubscribed = true;
        window.AzBiometrics.subscribe(function () {
            renderOutdoorVitalsBox();
            renderMannequin();
        });
    }
    if (window.AzIdb && typeof window.AzIdb.loadState === 'function') {
        window.AzIdb.loadState(VICTIMS_KEY, VICTIMS_KEY).then(function (vSaved) {
            if (!_victimsMutated && Array.isArray(vSaved) && vSaved.length > 0 && victimsList.length === 0) {
                const filtered = vSaved.filter(v => !(vSaved.length === 1 && isGhostDefaultVictim(v)));
                if (filtered.length > 0) {
                    victimsList = filtered;
                    activeVictimId = victimsList[0].id;
                    renderVictimsTabs();
                    renderMannequin();
                    updateAphNavBadge();
                }
            }
        }).catch(function () {});
        window.AzIdb.loadState(TOURNIQUET_KEY, TOURNIQUET_KEY).then(function (tSaved) {
            if (!_tourniquetsMutated && tSaved && Array.isArray(tSaved.items) && tSaved.items.length > 0 && tourniquetsList.length === 0) {
                tourniquetsList = tSaved.items;
                renderTourniquetUi();
                renderMannequin();
                updateAphNavBadge();
            }
        }).catch(function () {});
        window.AzIdb.loadState(IFAK_KEY, IFAK_KEY).then(function (iSaved) {
            if (iSaved && typeof iSaved === 'object') {
                Object.assign(ifakInventory, iSaved);
                renderIfakGrid();
            }
        }).catch(function () {});
        window.AzIdb.loadState(PHARMACY_KEY, PHARMACY_KEY).then(function (pSaved) {
            if (Array.isArray(pSaved) && pSaved.length > 0 && pharmacyItems.length === 0) {
                pharmacyItems = pSaved;
                renderPharmacyGrid();
            }
        }).catch(function () {});
    }

    window.AzAphAssist = {
        updateAphNavBadge: updateAphNavBadge,
        isAnatomyBodyHit: isAnatomyBodyHit,
        MARCH_STEPS: MARCH_STEPS,
        selectMarchStep: selectMarchStep,
        collapseMarchSteps: collapseMarchSteps,
        nextMarchStep: nextMarchStep,
        speakActiveStep: speakActiveStep,
        getActiveMarchStep: function () { return MARCH_STEPS[activeStepIdx] || MARCH_STEPS[0]; },
        startTourniquetTimer: startTourniquetTimer,
        stopTourniquetTimer: stopTourniquetTimer,
        toggleTourniquetTimer: toggleTourniquetTimer,
        resetTourniquetTimer: resetTourniquetTimer,
        getTourniquetState: getTourniquetState,
        toggleAddTourniquetForm: toggleAddTourniquetForm,
        fillNewTourniquetSuggestion: fillNewTourniquetSuggestion,
        confirmAddTourniquet: confirmAddTourniquet,
        toggleTourniquetById: toggleTourniquetById,
        removeTourniquetById: removeTourniquetById,
        addNewTourniquetCard: addNewTourniquetCard,
        setTourniquetPatient: setTourniquetPatient,
        setTourniquetRegion: setTourniquetRegion,
        setTourniquetWoundArea: setTourniquetWoundArea,
        recheckTourniquetById: recheckTourniquetById,
        setTourniquetAlertInterval: setTourniquetAlertInterval,
        addVictimProfile: addVictimProfile,
        selectVictimProfile: selectVictimProfile,
        toggleVictimEditor: toggleVictimEditor,
        startInlineVictimNameEdit: startInlineVictimNameEdit,
        commitInlineVictimNameEdit: commitInlineVictimNameEdit,
        cancelInlineVictimNameEdit: cancelInlineVictimNameEdit,
        updateActiveVictimName: updateActiveVictimName,
        pullVictimFromRoster: pullVictimFromRoster,
        attendOperator: attendOperator,
        setMannequinSide: setMannequinSide,
        selectMannequinZone: selectMannequinZone,
        markMannequinZone: markMannequinZone,
        zoomAnatomy: zoomAnatomy,
        resetAnatomyView: resetAnatomyView,
        getAnatomyViewState: function () { return Object.assign({}, anatomyView); },
        setAnatomyTapMode: setAnatomyTapMode,
        clearAllAnatomyMarkers: clearAllAnatomyMarkers,
        removeWoundMarker: removeWoundMarker,
        renderMannequin: renderMannequin,
        openOutdoorVitalsEditor: openOutdoorVitalsEditor,
        saveOutdoorVitals: saveOutdoorVitals,
        cancelOutdoorVitalsEditor: cancelOutdoorVitalsEditor,
        stepOutdoorVitalsSlide: stepOutdoorVitalsSlide,
        getOutdoorVitalsState: getOutdoorVitalsState,
        buildTourniquetSvg: buildTourniquetSvg,
        selectAtendimentoStage: selectAtendimentoStage,
        toggleRescueTimer: toggleRescueTimer,
        resetRescueTimer: resetRescueTimer,
        evaluateTriage: evaluateTriage,
        toggleWatchPatientMode: toggleWatchPatientMode,
        toggleTriageSign: toggleTriageSign,
        renderIfakGrid: renderIfakGrid,
        adjustIfakQty: adjustIfakQty,
        adjustNewIfakQty: adjustNewIfakQty,
        addCustomIfakItem: addCustomIfakItem,
        removeCustomIfakItem: removeCustomIfakItem,
        confirmIfakReview: confirmIfakReview,
        adjustNewPharmacyQty: adjustNewPharmacyQty,
        addPharmacyItem: addPharmacyItem,
        adjustPharmacyQty: adjustPharmacyQty,
        removePharmacyItem: removePharmacyItem,
        renderPharmacyGrid: renderPharmacyGrid,
        getIfakSummary: getIfakSummary,
        openCamera: openCamera,
        closeCamera: closeCamera,
        switchCameraFacing: switchCameraFacing,
        toggleCameraTorch: toggleCameraTorch,
        capturePhotoToCase: capturePhotoToCase,
        appendCaseRecord: appendCaseRecord,
        removeCaseRecord: removeCaseRecord,
        clearCaseRecords: clearCaseRecords,
        loadCaseRecords: loadCaseRecords,
        dictateIntoCameraNote: dictateIntoCameraNote,
        recordVoiceCaseNote: recordVoiceCaseNote
    };
})();

window.__azAphOfflineLoaded = true;
