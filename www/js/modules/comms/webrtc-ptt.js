(function (global) {
  "use strict";

  function getIceServers() {
    return [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
    ];
  }

  function unlockAudioOutput(audioCtxRef) {
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      var ctx = audioCtxRef || (Ctx ? new Ctx() : null);
      if (ctx && ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume().catch(function () {});
      }
      return ctx;
    } catch (_) {
      return audioCtxRef || null;
    }
  }

  function playTone(ctx, f1, f2, dur, vol) {
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f1 || 660, ctx.currentTime);
      if (f2) osc.frequency.linearRampToValueAtTime(f2, ctx.currentTime + (dur || 0.14));
      gain.gain.setValueAtTime(vol || 0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (dur || 0.14));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + (dur || 0.14));
    } catch (_) {}
  }

  global.AzWebRtcPtt = {
    getIceServers: getIceServers,
    unlockAudioOutput: unlockAudioOutput,
    playTone: playTone
  };
})(window);
