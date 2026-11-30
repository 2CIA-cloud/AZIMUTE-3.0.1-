#!/usr/bin/env python3
"""
AZIMUTE / NEXO VOICE — Servidor Neural Gratuito de Clonagem de Voz (XTTS-v2)
Recebe POST /tts com texto dinâmico e devolve WAV falado com o timbre exato
da sua amostra de áudio de 21 segundos (ex.: voz_base.mp3).
"""
import base64
import io
import os
import tempfile
from pathlib import Path
from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
from TTS.api import TTS

app = Flask(__name__)
CORS(app)

BASE_DIR = Path(__file__).parent
CANDIDATE_SAMPLES = [
    BASE_DIR / "voz_base.mp3",
    BASE_DIR / "AUDIO JARVIS 21 FALAS.mp3",
    BASE_DIR / "voz_base.wav",
]
MODEL_NAME = os.environ.get("NEXO_TTS_MODEL", "tts_models/multilingual/multi-dataset/xtts_v2")
DEVICE = os.environ.get("NEXO_TTS_DEVICE", "cpu")
os.environ.setdefault("COQUI_TOS_AGREED", "1")


def find_default_sample():
    for cand in CANDIDATE_SAMPLES:
        if cand.exists():
            return cand
    return None


print(f"[NEXO VOICE] Carregando modelo neural {MODEL_NAME} em {DEVICE}...")
tts_model = TTS(MODEL_NAME).to(DEVICE)
print("[NEXO VOICE] Modelo pronto para sintetizar qualquer frase com sua voz!")


@app.get("/")
def index():
    sample = find_default_sample()
    return jsonify({
        "service": "AZIMUTE NEXO VOICE (XTTS-v2)",
        "status": "ready",
        "endpoints": ["/health", "/tts"],
        "defaultSample": sample.name if sample else None
    })


@app.get("/health")
def health():
    sample = find_default_sample()
    return jsonify({
        "ok": True,
        "model": MODEL_NAME,
        "defaultSampleExists": sample is not None,
        "defaultSampleName": sample.name if sample else None
    })


@app.post("/tts")
def synthesize():
    data = request.get_json(silent=True) or {}
    text = str(data.get("text") or "").strip()
    if not text:
        return jsonify({"error": "Campo 'text' obrigatorio"}), 400
    language = str(data.get("language") or "pt").strip() or "pt"
    speed = float(data.get("speed") or 1.0)

    sample_path = None
    temp_sample_file = None
    data_url = data.get("sampleDataUrl")
    if isinstance(data_url, str) and "," in data_url:
        try:
            header, raw_b64 = data_url.split(",", 1)
            ext = ".mp3"
            if "wav" in header:
                ext = ".wav"
            elif "ogg" in header:
                ext = ".ogg"
            elif "mp4" in header or "m4a" in header:
                ext = ".m4a"
            audio_bytes = base64.b64decode(raw_b64)
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=ext)
            tmp.write(audio_bytes)
            tmp.close()
            temp_sample_file = tmp.name
            sample_path = temp_sample_file
        except Exception:
            sample_path = None

    if not sample_path:
        default_sample = find_default_sample()
        if default_sample is not None:
            sample_path = str(default_sample)
        else:
            return jsonify({"error": "Envie 'sampleDataUrl' pelo AZIMUTE ou coloque 'voz_base.mp3' / 'AUDIO JARVIS 21 FALAS.mp3' nesta pasta."}), 400

    out_tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".wav")
    out_tmp.close()
    try:
        tts_model.tts_to_file(
            text=text,
            speaker_wav=sample_path,
            language=language,
            speed=speed,
            file_path=out_tmp.name
        )
        with open(out_tmp.name, "rb") as fh:
            buf = io.BytesIO(fh.read())
        buf.seek(0)
        return send_file(buf, mimetype="audio/wav")
    finally:
        if os.path.exists(out_tmp.name):
            os.unlink(out_tmp.name)
        if temp_sample_file and os.path.exists(temp_sample_file):
            os.unlink(temp_sample_file)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
