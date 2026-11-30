# NEXO VOICE — Servidor Neural Custo Zero com Voz Clonada (XTTS-v2)

Este módulo opcional permite que o **NEXO Voice** use o seu arquivo de áudio de ~21 segundos (`voz_base.mp3` ou anexado direto na interface do AZIMUTE) para falar **qualquer frase gerada dinamicamente**, sem pré-gravar áudios fixos.

## Como rodar no seu PC ou servidor privado (100% gratuito)

1. Copie o seu áudio de ~21s para esta pasta com o nome `voz_base.mp3` (ou anexe-o diretamente no painel **NEXO → NEXO VOICE**).
2. Instale as dependências (Python 3.10+ recomendado):
   ```bash
   pip install TTS flask flask-cors
   ```
3. Inicie o servidor:
   ```bash
   python server.py
   ```
4. No AZIMUTE, ative **"Usar Voz Clonada (Endpoint Neural)"** e aponte para `http://SEU_IP_OU_127.0.0.1:8765/tts`.
