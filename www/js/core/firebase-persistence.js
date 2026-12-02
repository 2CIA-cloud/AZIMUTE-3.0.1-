/* AZIMUTE — js/core/firebase-persistence.js (Persistencia em nuvem opcional) */

        import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
        import { getAuth, signInAnonymously, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
        import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

        const ALL_PERSISTENT_FIELD_IDS = [
            'projectIdeasInput',
            'notepad18',
            'notepad34',
            'notepad5',
            'notepad1',
            'notepad41',
            'notepad49',
            'droneNotepadMineirao',
            'droneHeightMineirao',
            'droneSignalMineirao',
            'droneCollisionMineirao',
            'droneDifficultiesMineirao',
            'droneNotepadArenaMrv',
            'droneHeightArenaMrv',
            'droneSignalArenaMrv',
            'droneCollisionArenaMrv',
            'droneDifficultiesArenaMrv',
            'droneNotepadIndependencia',
            'droneHeightIndependencia',
            'droneSignalIndependencia',
            'droneCollisionIndependencia',
            'droneDifficultiesIndependencia'
        ];

        let db = null;
        let auth = null;
        let currentUser = null;
        let saveTimeout = null;
        let isApplyingRemote = false;
        const appId = typeof __app_id !== 'undefined' ? __app_id : 'azimute-multi-tenant';

        async function initCloudPersistence() {
            try {
                if (typeof __firebase_config === 'undefined' || !__firebase_config) return;
                const firebaseConfig = JSON.parse(__firebase_config);
                const app = initializeApp(firebaseConfig);
                db = getFirestore(app);
                auth = getAuth(app);

                // REGRA 3: Autenticar ANTES de qualquer consulta
                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                    await signInWithCustomToken(auth, __initial_auth_token);
                } else {
                    await signInAnonymously(auth);
                }
                currentUser = auth.currentUser;
                if (!currentUser) return;

                // REGRA 1: Caminho estrito para persistência contínua entre recarregamentos da Prévia
                const sharedDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'azimute_workspace_data', 'main_state');

                // Busca imediata ao abrir a pré-visualização
                const snap = await getDoc(sharedDocRef);
                if (snap.exists()) {
                    applyCloudDataToFields(snap.data());
                } else {
                    // Se ainda não existe na nuvem, salva o que estiver preenchido localmente
                    await pushFieldsToCloud(false);
                }

                // Escuta em tempo real com callback de erro obrigatório
                onSnapshot(
                    sharedDocRef,
                    (docSnap) => {
                        if (docSnap.exists()) {
                            applyCloudDataToFields(docSnap.data());
                        }
                    },
                    (err) => {
                        console.warn('Aviso de leitura em nuvem:', err);
                    }
                );
            } catch (e) {
                console.warn('Persistência local ativa:', e);
            }
        }

        function applyCloudDataToFields(data) {
            if (!data) return;
            isApplyingRemote = true;
            ALL_PERSISTENT_FIELD_IDS.forEach(fieldId => {
                const el = document.getElementById(fieldId);
                if (el && typeof data[fieldId] === 'string') {
                    // Não sobrescreve se o usuário estiver digitando neste exato campo agora
                    if (document.activeElement !== el || !el.value) {
                        el.value = data[fieldId];
                    }
                }
            });
            const statusEl = document.getElementById('ideasSaveStatus');
            if (statusEl) statusEl.textContent = 'Sincronizado na Nuvem';
            isApplyingRemote = false;
        }

        async function pushFieldsToCloud(notifyUser = false) {
            if (!db || !currentUser || isApplyingRemote) return;
            try {
                const payload = { updatedAt: Date.now() };
                ALL_PERSISTENT_FIELD_IDS.forEach(fieldId => {
                    const el = document.getElementById(fieldId);
                    if (el) {
                        payload[fieldId] = el.value || '';
                    }
                });

                const sharedDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'azimute_workspace_data', 'main_state');
                await setDoc(sharedDocRef, payload, { merge: true });

                const statusEl = document.getElementById('ideasSaveStatus');
                if (statusEl) statusEl.textContent = 'Salvo na Nuvem ';
                if (notifyUser && typeof showToast === 'function') {
                    showToast('Salvo na nuvem! Não será apagado nas próximas atualizações.');
                }
            } catch (err) {
                const statusEl = document.getElementById('ideasSaveStatus');
                if (statusEl) statusEl.textContent = 'Salvo no navegador';
            }
        }

        window.syncAllNotesToCloud = function(immediateNotify = false) {
            if (saveTimeout) clearTimeout(saveTimeout);
            if (immediateNotify) {
                pushFieldsToCloud(true);
            } else {
                saveTimeout = setTimeout(() => {
                    pushFieldsToCloud(false);
                }, 400);
            }
        };

        
        document.addEventListener('DOMContentLoaded', () => {
            if (typeof lucide !== 'undefined') lucide.createIcons();
        });
