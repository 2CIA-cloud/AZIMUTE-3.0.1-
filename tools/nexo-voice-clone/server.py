#!/usr/bin/env python3
"""
AZIMUTE / NEXO VOICE — Servidor Neural de Clonagem de Voz Fixa (MOSS-TTS-Nano 100M ONNX)
Roda 100% em CPU (Windows local ou Hugging Face Spaces Free), sem GPU nem chave paga.
Carrega e pre-codifica sua voz fixa (`voz_base.mp3`) na inicializacao para sintetizar
qualquer frase dinamica do NEXO em portugues com latencia baixa e qualidade consistente.
"""
from __future__ import annotations

import base64
import hashlib
import io
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path
from typing import Any

try:
    import truststore
    truststore.inject_into_ssl()
except Exception:
    pass

import json
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
ENGINE_DIR = BASE_DIR / "engine"
MODELS_DIR = BASE_DIR / "models"
PROMPT_CACHE_WAV = BASE_DIR / "voz_base_prompt.wav"
CPU_THREADS = int(os.environ.get("NEXO_TTS_THREADS", str(min(6, max(1, (os.cpu_count() or 4))))))
MAX_NEW_FRAMES = int(os.environ.get("NEXO_TTS_MAX_FRAMES", "320"))

CANDIDATE_SAMPLES = [
    BASE_DIR / "voz_base.mp3",
    BASE_DIR / "AUDIO JARVIS 21 FALAS.mp3",
    BASE_DIR / "voz_base.wav",
]


def _ensure_engine_present() -> None:
    if (ENGINE_DIR / "onnx_tts_runtime.py").is_file():
        return
    print("[NEXO VOICE] Clonando engine MOSS-TTS-Nano...")
    subprocess.run(
        ["git", "clone", "--depth", "1", "https://github.com/OpenMOSS/MOSS-TTS-Nano.git", str(ENGINE_DIR)],
        check=True,
    )


def _get_ffmpeg() -> str:
    try:
        import imageio_ffmpeg
        exe = imageio_ffmpeg.get_ffmpeg_exe()
        if exe and Path(exe).exists():
            return exe
    except Exception:
        pass
    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg
    raise RuntimeError("ffmpeg nao encontrado para converter amostra de audio.")


def _find_default_sample() -> Path | None:
    for cand in CANDIDATE_SAMPLES:
        if cand.exists():
            return cand
    return None


def _convert_to_prompt_wav(src_path: Path, dst_wav: Path, duration_sec: float = 8.2) -> Path:
    ffmpeg = _get_ffmpeg()
    subprocess.run(
        [
            ffmpeg, "-y", "-i", str(src_path),
            "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-38dB:stop_periods=-1:stop_duration=0.14:stop_threshold=-38dB,highpass=f=60,lowpass=f=11500,loudnorm=I=-16:TP=-1.5:LRA=8",
            "-t", str(duration_sec),
            "-ar", "48000", "-ac", "2", str(dst_wav),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return dst_wav


def _waveform_to_wav_bytes(waveform: np.ndarray, sample_rate: int) -> bytes:
    audio = np.asarray(waveform, dtype=np.float32)
    if audio.ndim == 1:
        audio = audio.reshape(-1, 1)
    clipped = np.clip(audio, -1.0, 1.0)
    pcm16 = np.round(clipped * 32767.0).astype(np.int16)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(int(pcm16.shape[1]))
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(pcm16.tobytes())
    return buf.getvalue()


_ensure_engine_present()
sys.path.insert(0, str(ENGINE_DIR))
from onnx_tts_runtime import (  # noqa: E402
    OnnxTtsRuntime,
    _concat_waveforms,
    _download_default_browser_onnx_assets,
    ensure_browser_onnx_model_dir,
)

if not (MODELS_DIR / "MOSS-TTS-Nano-100M-ONNX" / "browser_poc_manifest.json").exists():
    _download_default_browser_onnx_assets(MODELS_DIR)

RESOLVED_MODEL_DIR = ensure_browser_onnx_model_dir(MODELS_DIR)
print(f"[NEXO VOICE] Carregando MOSS-TTS-Nano ONNX (threads={CPU_THREADS})...")
TTS_RUNTIME = OnnxTtsRuntime(
    model_dir=RESOLVED_MODEL_DIR,
    thread_count=CPU_THREADS,
    max_new_frames=MAX_NEW_FRAMES,
    execution_provider="cpu",
)
SAMPLE_RATE = int(TTS_RUNTIME.codec_meta["codec_config"]["sample_rate"])
CHANNELS = int(TTS_RUNTIME.codec_meta["codec_config"]["channels"])

DEFAULT_SAMPLE_PATH = _find_default_sample()
DEFAULT_PROMPT_CODES: list[list[int]] | None = None
PROMPT_CODE_CACHE: dict[str, list[list[int]]] = {}
SYNTH_LOCK = threading.Lock()

if DEFAULT_SAMPLE_PATH is not None:
    _convert_to_prompt_wav(DEFAULT_SAMPLE_PATH, PROMPT_CACHE_WAV, duration_sec=8.2)
    t_enc = time.perf_counter()
    DEFAULT_PROMPT_CODES = TTS_RUNTIME.encode_reference_audio(PROMPT_CACHE_WAV)
    print(
        f"[NEXO VOICE] Voz fixa '{DEFAULT_SAMPLE_PATH.name}' pre-codificada "
        f"({len(DEFAULT_PROMPT_CODES)} frames limpos) em {time.perf_counter() - t_enc:.2f}s!"
    )
    try:
        t_warm = time.perf_counter()
        gen_def_warm = TTS_RUNTIME.manifest.get("generation_defaults", {})
        gen_def_warm["max_new_frames"] = 24
        TTS_RUNTIME.synthesize_single_chunk(
            text="Pronto.",
            prompt_audio_codes=DEFAULT_PROMPT_CODES,
            streaming=False,
        )
        print(f"[NEXO VOICE] ONNX warm-up concluido em {time.perf_counter() - t_warm:.2f}s!")
    except Exception as warm_err:
        print(f"[NEXO VOICE] Aviso warm-up ONNX: {warm_err}")
else:
    print("[NEXO VOICE] Aviso: nenhuma amostra voz_base.mp3 encontrada; usando voz embutida ate envio de amostra.")


app = FastAPI(title="AZIMUTE NEXO VOICE (MOSS-TTS-Nano ONNX)")


@app.middleware("http")
async def cors_and_pna_middleware(request: Request, call_next):
    if request.method == "OPTIONS":
        resp = Response(status_code=204)
    else:
        resp = await call_next(request)
    req_hdrs = request.headers.get("access-control-request-headers", "*")
    resp.headers["Access-Control-Allow-Origin"] = request.headers.get("origin") or "*"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = req_hdrs or "*"
    resp.headers["Access-Control-Allow-Private-Network"] = "true"
    resp.headers["Access-Control-Max-Age"] = "86400"
    resp.headers["Vary"] = "Origin"
    return resp


class TtsRequest(BaseModel):
    text: str
    language: str = "pt"
    speed: float = 1.0
    sampleDataUrl: str | None = None


class OpenAiSpeechRequest(BaseModel):
    input: str
    model: str = "moss-tts-nano"
    voice: str = "nexo-jarvis"
    response_format: str = "wav"
    speed: float = 1.0


def _resolve_custom_prompt_codes(sample_data_url: str | None) -> list[list[int]] | None:
    if not sample_data_url or "," not in sample_data_url:
        return DEFAULT_PROMPT_CODES
    key = hashlib.sha256(sample_data_url.encode("utf-8")).hexdigest()[:24]
    cached = PROMPT_CODE_CACHE.get(key)
    if cached is not None:
        return cached
    try:
        header, raw_b64 = sample_data_url.split(",", 1)
        ext = ".mp3"
        if "wav" in header:
            ext = ".wav"
        elif "ogg" in header:
            ext = ".ogg"
        elif "mp4" in header or "m4a" in header:
            ext = ".m4a"
        audio_bytes = base64.b64decode(raw_b64)
        if len(audio_bytes) < 512:
            return DEFAULT_PROMPT_CODES
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as src_tmp:
            src_tmp.write(audio_bytes)
            src_name = src_tmp.name
        wav_name = src_name + ".prompt.wav"
        try:
            _convert_to_prompt_wav(Path(src_name), Path(wav_name), duration_sec=8.2)
            codes = TTS_RUNTIME.encode_reference_audio(Path(wav_name))
            PROMPT_CODE_CACHE[key] = codes
            return codes
        finally:
            for p in (src_name, wav_name):
                if os.path.exists(p):
                    os.unlink(p)
    except Exception:
        return DEFAULT_PROMPT_CODES


def _dedupe_spoken_sentences(text: str) -> str:
    raw_parts = re.split(r"(?<=[.!?])\s+|\n+", str(text or "").strip())
    kept: list[str] = []
    seen: set[str] = set()
    for part in raw_parts:
        clean = " ".join(part.split()).strip()
        if not clean:
            continue
        fp = re.sub(r"[^a-z0-9à-ÿ]+", " ", clean.lower()).strip()
        if fp and fp in seen:
            continue
        if fp:
            seen.add(fp)
        kept.append(clean)
    return " ".join(kept)


def _prepare_spoken_portuguese(text: str) -> str:
    s = " ".join(str(text or "").strip().split())
    if not s:
        return ""
    s = re.sub(r"\bNEXO\b", "Nexo", s, flags=re.IGNORECASE)
    s = re.sub(r"\bAZIMUTE\b", "Azimute", s, flags=re.IGNORECASE)
    s = re.sub(r"\bQTH\b", "localização atual", s, flags=re.IGNORECASE)
    s = re.sub(r"\bAPH\b", "socorro médico", s, flags=re.IGNORECASE)
    s = re.sub(r"\bBR-(\d+)\b", r"rodovia B R \1", s, flags=re.IGNORECASE)
    s = re.sub(r"\bMG-(\d+)\b", r"rodovia MG \1", s, flags=re.IGNORECASE)
    s = re.sub(r"\bRPM\b", "região", s, flags=re.IGNORECASE)
    s = re.sub(r"\bBPM\b", "batalhão", s, flags=re.IGNORECASE)
    s = re.sub(r"(\d+)\s*km\b", r"\1 quilômetros", s, flags=re.IGNORECASE)
    # Cadencia seca e neutra: remover pontuacao efusiva e pausas alongadas
    s = s.replace("...", ".").replace("!", ".")
    s = re.sub(r"\.{2,}", ".", s)
    s = _dedupe_spoken_sentences(s)
    accent_map = [
        (r"\bmissao\b", "missão"),
        (r"\bregiao\b", "região"),
        (r"\bprevisao\b", "previsão"),
        (r"\boperacao\b", "operação"),
        (r"\bpermanencia\b", "permanência"),
        (r"\breferencia\b", "referência"),
        (r"\bamanha\b", "amanhã"),
        (r"\bnao\b", "não"),
        (r"\bSao\b", "São"),
        (r"\bTeofilo\b", "Teófilo"),
        (r"\bMuriae\b", "Muriaé"),
        (r"\bAracuai\b", "Araçuaí"),
        (r"\bUberlandia\b", "Uberlândia"),
        (r"\bPocos\b", "Poços"),
        (r"\bJoao\b", "João"),
        (r"\bSabara\b", "Sabará"),
        (r"\bMariana\b", "Mariana"),
        (r"\bTimoteo\b", "Timóteo"),
        (r"\bManhuacu\b", "Manhuaçu"),
        (r"\bUnai\b", "Unaí"),
        (r"\bDivinopolis\b", "Divinópolis"),
        (r"\bUba\b", "Ubá"),
        (r"\bRosalia\b", "Rosália"),
        (r"\bMarcio\b", "Márcio"),
        (r"\bAntonio\b", "Antônio"),
        (r"\brodoviario\b", "rodoviário"),
        (r"\bmeteorologica\b", "meteorológica"),
        (r"\btatico\b", "tático"),
        (r"\bestadios\b", "estádios"),
        (r"\binformacoes\b", "informações"),
        (r"\batalhos\b", "atalhos"),
    ]
    for pat, rep in accent_map:
        s = re.sub(pat, rep, s, flags=re.IGNORECASE)
    if s[-1].isalnum():
        s += "."
    return s


def _trim_waveform_edges(waveform: np.ndarray, sample_rate: int, threshold: float = 0.006) -> np.ndarray:
    audio = np.asarray(waveform, dtype=np.float32)
    if audio.size == 0:
        return audio
    mono = np.max(np.abs(audio), axis=1) if audio.ndim > 1 else np.abs(audio)
    idx = np.where(mono > threshold)[0]
    if idx.size == 0:
        return audio[: min(len(audio), int(sample_rate * 0.05))]
    pad = max(1, int(sample_rate * 0.035))
    start = max(0, int(idx[0]) - pad)
    end = min(len(audio), int(idx[-1]) + pad + 1)
    return audio[start:end]


def _configure_tts_gen_defaults() -> dict[str, Any]:
    TTS_RUNTIME.rng = np.random.default_rng(42)
    gen_def = TTS_RUNTIME.manifest.get("generation_defaults", {})
    gen_def["sample_mode"] = "fixed"
    gen_def["do_sample"] = True
    # Temperaturas menores estabilizam entonacao seca, firme e uniforme sem oscilacao alegre
    gen_def["audio_temperature"] = 0.22
    gen_def["text_temperature"] = 0.30
    gen_def["audio_top_k"] = 8
    gen_def["audio_top_p"] = 0.76
    gen_def["audio_repetition_penalty"] = 1.18
    return gen_def


def _split_fast_first_chunks(prepared_text: str) -> list[str]:
    base_chunks = TTS_RUNTIME.split_voice_clone_text(prepared_text, max_tokens=56)
    if not base_chunks:
        return []
    first = base_chunks[0]
    if len(first) > 58:
        sub_chunks = TTS_RUNTIME.split_voice_clone_text(first, max_tokens=16)
        if len(sub_chunks) > 1:
            return [sub_chunks[0]] + TTS_RUNTIME.split_voice_clone_text(" ".join(sub_chunks[1:] + base_chunks[1:]), max_tokens=56)
    return base_chunks


def _synthesize_wav_bytes(text: str, sample_data_url: str | None = None) -> bytes:
    clean_text = _prepare_spoken_portuguese(text)
    if not clean_text:
        raise HTTPException(status_code=400, detail="Campo 'text' obrigatorio")

    with SYNTH_LOCK:
        codes = _resolve_custom_prompt_codes(sample_data_url)
        if codes is None:
            codes = TTS_RUNTIME.resolve_prompt_audio_codes(voice=None, prompt_audio_path=None)

        gen_def = _configure_tts_gen_defaults()
        prepared = TTS_RUNTIME.prepare_synthesis_text(
            text=clean_text,
            voice="",
            enable_wetext=False,
            enable_normalize_tts_text=True,
        )
        prepared_text = str(prepared["text"])
        chunks = TTS_RUNTIME.split_voice_clone_text(prepared_text, max_tokens=56)
        waveforms: list[np.ndarray] = []
        for idx, chunk_text in enumerate(chunks):
            est_frames = min(MAX_NEW_FRAMES, max(56, int(len(chunk_text.split()) * 11 + 34)))
            gen_def["max_new_frames"] = est_frames
            chunk_res = TTS_RUNTIME.synthesize_single_chunk(
                text=chunk_text,
                prompt_audio_codes=codes,
                streaming=False,
            )
            trimmed = _trim_waveform_edges(chunk_res["waveform"], SAMPLE_RATE)
            if trimmed.ndim == 1:
                trimmed = trimmed.reshape(-1, 1)
            waveforms.append(trimmed)
            if idx < len(chunks) - 1:
                raw_pause_s = TTS_RUNTIME.estimate_voice_clone_inter_chunk_pause_seconds(chunk_text)
                pause_s = min(0.08, max(0.02, float(raw_pause_s)))
                pause_samples = int(round(SAMPLE_RATE * pause_s))
                if pause_samples > 0:
                    waveforms.append(np.zeros((pause_samples, CHANNELS), dtype=np.float32))
        merged = _concat_waveforms(waveforms)
        return _waveform_to_wav_bytes(merged, SAMPLE_RATE)


def _iter_tts_ndjson_stream(text: str, sample_data_url: str | None = None):
    clean_text = _prepare_spoken_portuguese(text)
    if not clean_text:
        return
    with SYNTH_LOCK:
        codes = _resolve_custom_prompt_codes(sample_data_url)
        if codes is None:
            codes = TTS_RUNTIME.resolve_prompt_audio_codes(voice=None, prompt_audio_path=None)
        gen_def = _configure_tts_gen_defaults()
        prepared = TTS_RUNTIME.prepare_synthesis_text(
            text=clean_text,
            voice="",
            enable_wetext=False,
            enable_normalize_tts_text=True,
        )
        chunks = _split_fast_first_chunks(str(prepared["text"]))
        for idx, chunk_text in enumerate(chunks):
            est_frames = min(MAX_NEW_FRAMES, max(48, int(len(chunk_text.split()) * 11 + 30)))
            gen_def["max_new_frames"] = est_frames
            chunk_res = TTS_RUNTIME.synthesize_single_chunk(
                text=chunk_text,
                prompt_audio_codes=codes,
                streaming=False,
            )
            trimmed = _trim_waveform_edges(chunk_res["waveform"], SAMPLE_RATE)
            wav_bytes = _waveform_to_wav_bytes(trimmed, SAMPLE_RATE)
            line = json.dumps({
                "idx": idx,
                "total": len(chunks),
                "text": chunk_text,
                "wav_b64": base64.b64encode(wav_bytes).decode("ascii"),
            }) + "\n"
            yield line.encode("utf-8")


@app.get("/")
def index() -> JSONResponse:
    return JSONResponse({
        "service": "AZIMUTE NEXO VOICE (MOSS-TTS-Nano 100M ONNX)",
        "status": "ready",
        "endpoints": ["/health", "/tts", "/tts/stream", "/v1/audio/speech"],
        "defaultSample": DEFAULT_SAMPLE_PATH.name if DEFAULT_SAMPLE_PATH else None,
        "cachedPromptFrames": len(DEFAULT_PROMPT_CODES) if DEFAULT_PROMPT_CODES else 0,
    })


@app.get("/health")
def health() -> JSONResponse:
    return JSONResponse({
        "ok": True,
        "engine": "MOSS-TTS-Nano-100M-ONNX",
        "language": "pt",
        "streaming": True,
        "defaultSampleExists": DEFAULT_SAMPLE_PATH is not None,
        "defaultSampleName": DEFAULT_SAMPLE_PATH.name if DEFAULT_SAMPLE_PATH else None,
        "cachedPromptFrames": len(DEFAULT_PROMPT_CODES) if DEFAULT_PROMPT_CODES else 0,
    })


@app.post("/tts")
def synthesize_tts(req: TtsRequest) -> Response:
    wav_bytes = _synthesize_wav_bytes(req.text, req.sampleDataUrl)
    return Response(content=wav_bytes, media_type="audio/wav")


@app.post("/tts/stream")
def synthesize_tts_stream(req: TtsRequest) -> StreamingResponse:
    if not _prepare_spoken_portuguese(req.text):
        raise HTTPException(status_code=400, detail="Campo 'text' obrigatorio")
    return StreamingResponse(_iter_tts_ndjson_stream(req.text, req.sampleDataUrl), media_type="application/x-ndjson")


@app.post("/v1/audio/speech")
def synthesize_openai_compat(req: OpenAiSpeechRequest) -> Response:
    wav_bytes = _synthesize_wav_bytes(req.input, None)
    return Response(content=wav_bytes, media_type="audio/wav")
