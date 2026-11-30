/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/modules/comms/ptt-worklet.js
   AudioWorkletProcessor fora da thread principal: downsample 16kHz Int16 + VAD.
   Evita engasgos de UI / WebGL causados pelo antigo ScriptProcessor(4096).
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

    this.port.onmessage = (ev) => {
      if (ev.data && ev.data.cmd === "flush") {
        this.flushCurrent();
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

  process(inputs) {
    const inputList = inputs[0];
    if (!inputList || !inputList[0] || !inputList[0].length) return true;
    const ch = inputList[0];

    let energySum = 0;
    for (let i = 0; i < ch.length; i++) energySum += ch[i] * ch[i];
    const rms = Math.sqrt(energySum / ch.length);
    if (rms >= this.vadThreshold) {
      this.hangoverFrames = 140; // ~370ms cauda apos fim da fala
    } else if (this.hangoverFrames > 0) {
      this.hangoverFrames--;
    } else {
      return true;
    }

    const inRate = typeof sampleRate === "number" && sampleRate > 0 ? sampleRate : 48000;
    const ratio = inRate / this.outRate;
    const outLen = Math.max(1, Math.round(ch.length / ratio));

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
