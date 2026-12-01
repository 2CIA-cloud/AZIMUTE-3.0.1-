/* AZIMUTE v3.0.1 — www/js/modules/aph/aph-offline.js (6 Protocolos APH + Metrônomo RCP carregados sob demanda) */
        // ================= PROTOCOLOS APH 100% OFFLINE (6 PROTOCOLOS OBJETIVOS) & ASSISTENTE NOTEBOOKLM =================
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

        window.toggleAphMarchProtocolBox = function(forceOpen = null) {
            const box = document.getElementById('aphMarchProtocolExpandableBody');
            const lbl = document.getElementById('lblAphMarchProtocolToggle');
            const ico = document.getElementById('icoAphMarchProtocolChevron');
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
                badge: 'APH TÁTICO • PROTOCOLO M.A.R.C.H.',
                title: '1. M.A.R.C.H. & Hemorragia Exsanguinante',
                source: 'Referência: TCCC / MARC1 / Diretrizes APH Tático Offline',
                html: `<div class="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div class="bg-red-950/50 border border-red-500/40 rounded-xl p-3">
                        <strong class="text-red-300 block mb-1 uppercase">Sequência M.A.R.C.H. (Prioridade de Vida)</strong>
                        <ul class="list-disc pl-4 space-y-1">
                            <li><strong>M</strong> — Hemorragia Maciça (controle imediato em &lt; 60s).</li>
                            <li><strong>A</strong> — Vias Aéreas (desobstrução e patência).</li>
                            <li><strong>R</strong> — Respiração / Trauma Torácico (selo valvulado).</li>
                            <li><strong>C</strong> — Circulação / Choque (acesso, reposição e controle de sangramento).</li>
                            <li><strong>H</strong> — Hipotermia / Trauma Craniano (aquecimento ativo/passivo).</li>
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
                badge: 'APH TÁTICO • A & R (M.A.R.C.H.)',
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
                badge: 'APH TÁTICO • LESÃO TÉRMICA & HIPOTERMIA',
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

            if (beatCounter) {
                beatCounter.textContent = beatInCycle + '/' + targetRatio;
            }

            if (type === 'adult') {
                if (orb) {
                    orb.className = 'w-12 h-12 rounded-2xl bg-rose-500 text-white border-2 border-white flex flex-col items-center justify-center transition-all duration-75 scale-110 shadow-[0_0_22px_#f43f5e]';
                }
                if (flashBox) {
                    flashBox.className = 'bg-rose-950/90 p-3 rounded-xl border-2 border-rose-400 flex flex-col justify-between transition-all duration-75 shadow-[0_0_15px_rgba(244,63,94,0.45)]';
                }
                if (card) {
                    card.className = 'bg-pmmg-dark p-4 rounded-2xl border-2 border-rose-400 flex flex-col justify-between space-y-4 transition-all duration-75 relative overflow-hidden shadow-[0_0_25px_rgba(244,63,94,0.3)]';
                }
            } else {
                if (orb) {
                    orb.className = 'w-12 h-12 rounded-2xl bg-pmmg-khaki text-pmmg-black border-2 border-white flex flex-col items-center justify-center transition-all duration-75 scale-110 shadow-[0_0_22px_#C5A869]';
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
        }

        function updateRcpMetronomeControlsUi(type) {
            const st = azimuteRcpMetronomes[type];
            const btn = document.getElementById('btnToggleMetro-' + type);
            const txt = document.getElementById('txtToggleMetro-' + type);
            const stateLbl = document.getElementById('rcpStateLabel-' + type);

            if (st.running) {
                if (stateLbl) {
                    stateLbl.textContent = 'ATIVO • PULSANDO';
                    stateLbl.className = 'text-[10px] font-mono font-extrabold uppercase text-emerald-400 animate-pulse';
                }
                if (btn) {
                    btn.className = 'min-h-[44px] col-span-2 py-3 px-4 bg-pmmg-khaki hover:bg-pmmg-gold active:scale-95 text-pmmg-black font-extrabold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg uppercase tracking-wider transition-all cursor-pointer';
                }
                if (txt) {
                    txt.textContent = (type === 'adult') ? 'PARAR METRÔNOMO ADULTO' : 'PARAR METRÔNOMO PEDIÁTRICO';
                }
            } else {
                if (stateLbl) {
                    stateLbl.textContent = 'PARADO';
                    stateLbl.className = 'text-[10px] font-mono font-bold uppercase text-gray-400';
                }
                if (btn) {
                    btn.className = 'min-h-[44px] col-span-2 py-3 px-4 bg-pmmg-dark hover:bg-pmmg-border active:scale-95 text-pmmg-khaki border border-pmmg-gold/60 font-extrabold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg uppercase tracking-wider transition-all cursor-pointer';
                }
                if (txt) {
                    txt.textContent = (type === 'adult') ? 'INICIAR METRÔNOMO ADULTO' : 'INICIAR METRÔNOMO PEDIÁTRICO';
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
                    b15.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[11px] font-mono font-extrabold bg-pmmg-dark text-pmmg-khaki border border-pmmg-gold';
                    b30.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[11px] font-mono font-bold bg-pmmg-card text-gray-300 border border-pmmg-border hover:text-white';
                } else {
                    b30.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[11px] font-mono font-extrabold bg-pmmg-dark text-pmmg-khaki border border-pmmg-gold';
                    b15.className = 'min-h-[44px] min-w-[44px] px-3 rounded text-[11px] font-mono font-bold bg-pmmg-card text-gray-300 border border-pmmg-border hover:text-white';
                }
            }
            if (beatCounter) beatCounter.textContent = '0/' + st.targetRatio;
        };

window.azStopAllAphMetronomes = function() {
    stopRcpMetronomeInternal('adult');
    stopRcpMetronomeInternal('pediatric');
};

window.__azAphOfflineLoaded = true;
