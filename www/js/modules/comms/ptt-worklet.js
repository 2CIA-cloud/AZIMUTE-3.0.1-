/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/modules/comms/ptt-worklet.js
   AudioWorkletProcessor fora da thread principal: downsample 16kHz Int16 + VAD
   + Detector/Gate de rajada digital AFSK (~0.2s APRS-K1) p/ protecao auditiva P2 CTIA.
   ========================================================================== */
class AzPttWorkletProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.outRate = 16000;
    this.chunkSamples = 1920; // ~120ms a 16kHz
    this.ring = new Int16Array(this.chunkSamples);
    this.ringPos = 0;
    this.hangoverFrames = 0;
    this.vadThreshold = 0.0022;
    this.flushRequested = false;

    // Filtro digital P2 CTIA / APRS-K1 (~0.2s AFSK 1200/2200Hz)
    this.pttVoiceActive = false;
    this.burstRing = new Int16Array(4800); // ate 300ms @ 16kHz
    this.burstPos = 0;
    this.burstGateHold = 0;

    this.port.onmessage = (ev) => {
      if (!ev || !ev.data) return;
      if (ev.data.cmd === "flush") {
        this.flushCurrent();
        this.flushBurstIfReady(true);
      } else if (ev.data.cmd === "ptt_voice") {
        this.pttVoiceActive = Boolean(ev.data.active);
        if (this.pttVoiceActive) {
          this.burstGateHold = 0;
          this.burstPos = 0;
        }
      }
    };
  }

  flushCurrent() {
    if (this.ringPos > 0) {
      const slice = new Uint8Array(this.ring.slice(0, this.ringPos).buffer);
      this.ringPos = 0;
      this.port.postMessage({ pcm: slice }, [slice.buffer]);
    }
  }

  flushBurstIfReady(force) {
    // Minimo ~110ms (1760 amostras @ 16kHz) para quadro compacto AFSK valido
    if (this.burstPos >= 1760 || (force && this.burstPos >= 512)) {
      const durMs = Math.round((this.burstPos / this.outRate) * 1000);
      const burstBytes = new Uint8Array(this.burstRing.slice(0, this.burstPos).buffer);
      this.burstPos = 0;
      this.port.postMessage({ meshBurstPcm: burstBytes, burstDurationMs: durMs }, [burstBytes.buffer]);
    } else if (force) {
      this.burstPos = 0;
    }
  }

  process(inputs, outputs) {
    const inputList = inputs[0];
    if (!inputList || !inputList[0] || !inputList[0].length) return true;
    const ch = inputList[0];
    const inRate = typeof sampleRate === "number" && sampleRate > 0 ? sampleRate : 48000;

    let energySum = 0;
    let peak = 0;
    let zc = 0;
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      const av = v < 0 ? -v : v;
      energySum += v * v;
      if (av > peak) peak = av;
      if (i > 0 && ((ch[i - 1] >= 0 && v < 0) || (ch[i - 1] < 0 && v >= 0))) zc++;
    }
    const rms = Math.sqrt(energySum / ch.length);

    // Discriminador AFSK 1200/2200Hz (~0.2s) quando PTT de voz nao esta pressionado
    let isDigitalFrame = false;
    if (!this.pttVoiceActive && rms >= 0.014) {
      const crest = peak / (rms || 1e-6);
      const estHz = (zc * inRate) / (2 * ch.length);
      if (estHz >= 950 && estHz <= 2550 && crest < 2.38) {
        isDigitalFrame = true;
        this.burstGateHold = 16; // mantem gate ~42ms contra cauda de squelch
      }
    }

    const gateActive = !this.pttVoiceActive && (isDigitalFrame || this.burstGateHold > 0);
    if (!isDigitalFrame && this.burstGateHold > 0) {
      this.burstGateHold--;
      if (this.burstGateHold === 0 && this.burstPos > 0) {
        this.flushBurstIfReady(true);
      }
    }

    // Atenuacao de monitoracao (-44 dB) p/ nao enviar chiado digital ao fone P2 CTIA
    if (outputs && outputs[0] && outputs[0][0]) {
      const outCh = outputs[0][0];
      const monitorGain = gateActive ? 0.006 : (this.pttVoiceActive ? 0.0 : 1.0);
      for (let i = 0; i < outCh.length; i++) {
        outCh[i] = (i < ch.length ? ch[i] : 0) * monitorGain;
      }
    }

    const ratio = inRate / this.outRate;
    const outLen = Math.max(1, Math.round(ch.length / ratio));

    if (gateActive) {
      let inIdx = 0;
      for (let i = 0; i < outLen; i++) {
        const nextIdx = Math.min(ch.length, Math.round((i + 1) * ratio));
        let sum = 0, count = 0;
        for (let j = inIdx; j < nextIdx; j++) { sum += ch[j]; count++; }
        inIdx = nextIdx;
        const sample = Math.max(-1, Math.min(1, count > 0 ? sum / count : ch[Math.min(inIdx, ch.length - 1)]));
        if (this.burstPos < this.burstRing.length) {
          this.burstRing[this.burstPos++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        }
        if (this.burstPos >= 3840) { // ~240ms fecha rajada de ~0.2s
          this.flushBurstIfReady(true);
        }
      }
      return true;
    }

    if (rms >= this.vadThreshold) {
      this.hangoverFrames = 140; // ~370ms cauda apos fim da fala
    } else if (this.hangoverFrames > 0) {
      this.hangoverFrames--;
    } else {
      return true;
    }

    let inIdx = 0;
    for (let i = 0; i < outLen; i++) {
      const nextIdx = Math.min(ch.length, Math.round((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = inIdx; j < nextIdx; j++) {
        sum += ch[j];
        count++;
      }
      inIdx = nextIdx;
      const sample = Math.max(-1, Math.min(1, count > 0 ? sum / count : ch[Math.min(inIdx, ch.length - 1)]));
      this.ring[this.ringPos++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;

      if (this.ringPos >= this.chunkSamples) {
        const out = new Uint8Array(this.ring.buffer.slice(0));
        this.ringPos = 0;
        this.port.postMessage({ pcm: out }, [out.buffer]);
      }
    }
    return true;
  }
}

registerProcessor("az-ptt-processor", AzPttWorkletProcessor);