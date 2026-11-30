---
title: AZIMUTE NEXO VOICE
emoji: 🎙️
colorFrom: gray
colorTo: yellow
sdk: docker
app_port: 7860
pinned: false
---

# NEXO VOICE — Clonagem de Voz Fixa (`MOSS-TTS-Nano 100M ONNX`)

Servidor neural leve em **CPU** (sem precisar de placa de video NVIDIA nem API paga da ElevenLabs), já pré-configurado com a voz fixa oficial do NEXO (`voz_base.mp3`) para falar qualquer resposta em português.

## 1. Testar localmente no Windows

Na pasta `tools/nexo-voice-clone/`:

```powershell
.venv\Scripts\python.exe app.py
```

O serviço sobe em `http://127.0.0.1:7860` (`GET /health`, `POST /tts` e `POST /v1/audio/speech`).
Quando você abre o AZIMUTE localmente no navegador (`127.0.0.1` / `localhost`), ele detecta o servidor na porta `7860` automaticamente.

## 2. Publicação em 3 cliques na nuvem gratuita (Hugging Face Spaces)

1. Acesse [huggingface.co/new-space](https://huggingface.co/new-space), escolha um nome (ex.: `azimute-nexo-voice`), marque **Docker → Blank** e hardware **CPU basic (Free)**.
2. Em **Files → Add file → Upload files**, envie estes arquivos da pasta `tools/nexo-voice-clone/`:
   - `Dockerfile`
   - `requirements.txt`
   - `app.py`
   - `server.py`
   - `voz_base.mp3` (sua voz fixa oficial já incluída aqui)
   - `README.md`
3. Depois que o Space ficar **Running**, copie a **Direct URL** (`https://SEU-USUARIO-azimute-nexo-voice.hf.space`) e atualize `DEFAULT_VOICE_CLOUD_ENDPOINT` em `www/js/modules/voice/voice-tactical.js`.
