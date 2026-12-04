'use strict';
/* Néma Állomás – szintetizált hangok (WebAudio), külső fájl nélkül */
const SFX = (function () {
  let ctx = null, master = null, vol = 0.6, noiseBuf = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = vol;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
  }

  function tone(type, f0, f1, dur, v, delay) {
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, v, f0, f1, delay) {
    const t = ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  const defs = {
    zap() { tone('square', 300, 90, 0.12, 0.2); noise(0.1, 0.15, 4000, 800); },
    pistol() { tone('sawtooth', 1100, 180, 0.14, 0.22); },
    rifle() { tone('square', 700, 220, 0.07, 0.16); noise(0.05, 0.1, 5000, 1500); },
    plasma() { tone('sine', 180, 60, 0.35, 0.35); tone('sawtooth', 500, 120, 0.25, 0.12); },
    eshot() { tone('sawtooth', 500, 140, 0.16, 0.14); },
    eproj() { tone('triangle', 260, 90, 0.3, 0.2); },
    hit() { noise(0.06, 0.2, 2500, 600); },
    die() { noise(0.35, 0.3, 1800, 100); tone('sawtooth', 220, 40, 0.35, 0.15); },
    boom() { noise(0.6, 0.55, 1200, 60); tone('sine', 110, 30, 0.5, 0.4); },
    hurt() { tone('sawtooth', 180, 70, 0.2, 0.3); },
    door() { tone('triangle', 90, 180, 0.35, 0.18); noise(0.3, 0.06, 900, 300); },
    deny() { tone('square', 140, 120, 0.12, 0.2); tone('square', 110, 100, 0.16, 0.2, 0.14); },
    pick() { tone('sine', 660, 990, 0.1, 0.2); },
    key() { tone('sine', 520, 520, 0.09, 0.2); tone('sine', 780, 780, 0.09, 0.2, 0.1); tone('sine', 1040, 1040, 0.14, 0.2, 0.2); },
    weapon() { tone('square', 200, 400, 0.12, 0.18); tone('square', 400, 800, 0.14, 0.18, 0.12); },
    secret() { tone('sine', 440, 880, 0.3, 0.2); tone('sine', 660, 1320, 0.3, 0.15, 0.15); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.16)); },
    alert() { tone('square', 900, 600, 0.1, 0.07); }
  };

  return {
    init,
    play(name) { if (!ctx || vol <= 0 || !defs[name]) return; try { defs[name](); } catch (e) { /* hang nélkül megy tovább */ } },
    setVolume(v) { vol = v; if (master) master.gain.value = v; }
  };
})();
