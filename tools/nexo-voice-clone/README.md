---
title: AZIMUTE NEXO VOICE
emoji: 🎙️
colorFrom: gray
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# NEXO VOICE — Deploy Gratuito em Nuvem (Hugging Face Spaces • XTTS-v2)

Este pacote deixa o motor neural de clonagem de voz **100% pronto** para rodar gratuitamente em nuvem (**Hugging Face Spaces**), mantendo a interface do aplicativo AZIMUTE limpa para o operador (sem campos de IP/URL na tela).

## Publicação em 3 Cliques (Hugging Face Spaces — Custo Zero)

1. **Crie o Space gratuito:** acesse [huggingface.co/new-space](https://huggingface.co/new-space), dê um nome (ex.: `azimute-nexo-voice`), selecione **Docker → Blank**, hardware **CPU basic (Free)** e clique em **Create Space**.
2. **Envie os arquivos desta pasta:** na aba **Files → Add file → Upload files** do seu Space, arraste os arquivos desta pasta:
   - `Dockerfile`
   - `requirements.txt`
   - `app.py`
   - `server.py`
   - `README.md` (este arquivo)
   - Opcional (voz padrão permanente sem depender de upload do celular): seu arquivo de áudio de ~21s salvo como `voz_base.mp3` (ou `AUDIO JARVIS 21 FALAS.mp3`).
3. **Copie a URL HTTPS definitiva:** após o build ficar **Running** (`200 OK` na porta `7860`), clique no menu **⋮ → Embed this Space → Direct URL** (ex.: `https://SEU-USUARIO-azimute-nexo-voice.hf.space`).
   - Cole `https://SEU-USUARIO-azimute-nexo-voice.hf.space/tts` na constante `DEFAULT_VOICE_CLOUD_ENDPOINT` em `www/js/modules/voice/voice-tactical.js`.
   - Pronto: todos os usuários do APK/PWA já passam a usar esse servidor de forma transparente quando houver internet e com fallback silencioso offline para a voz natural do aparelho (ou reprodução instantânea de `AUDIO JARVIS 21 FALAS.mp3` se presente localmente).

## Execução Local Opcional (PC)

```bash
pip install -r requirements.txt
COQUI_TOS_AGREED=1 python app.py
```
O serviço responderá em `http://127.0.0.1:7860/tts` e `/health`.
