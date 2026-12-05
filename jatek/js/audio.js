'use strict';
/* Néma Állomás – szintetizált hangok és generált zene (WebAudio), külső fájl nélkül */
const SFX = (function () {
  let ctx = null, master = null, vol = 0.6, noiseBuf = null, out = null;
  // zene
  let mGain = null, mVol = 0.5, mTimer = null, mNext = 0, mStep = 0, mRoot = 55, mInt = 0, mTarget = 0, pad = [], mWant = null;
  const SCALE = [1, 1.2, 1.3333, 1.5, 1.8, 2, 2.4, 3];
  // valódi hangminták (CC0, Kenney): ha betöltődnek, ezek szólnak a szintetizált hang helyett
  const SAMPLES = { pistol: ['blaster', 0.55], rifle: ['blaster_repeater', 0.45], die: ['enemy_destroy', 0.8], hit: ['enemy_hurt', 0.5], eshot: ['enemy_attack', 0.5], weapon: ['weapon_change', 0.7], swap: ['weapon_change', 0.35], step: ['land', 0.16] };
  const bufs = {};
  const ARP = [0, 3, 2, 4, 1, 3, 5, 2, 0, 4, 3, 6, 2, 3, 1, 4];

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = vol;
      master.connect(ctx.destination);
      // térhatás: generált visszhang, mintha fémfolyosón szólna
      try {
        const len = Math.floor(ctx.sampleRate * 1.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
        const conv = ctx.createConvolver(), wet = ctx.createGain();
        conv.buffer = ir; wet.gain.value = 0.16;
        master.connect(conv); conv.connect(wet); wet.connect(ctx.destination);
      } catch (e) { /* visszhang nélkül is megy */ }
      const files = {};
      for (const k in SAMPLES) files[SAMPLES[k][0]] = 1;
      for (const f in files) {
        fetch('assets/snd/' + f + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(ab => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej))).then(b => { bufs[f] = b; }).catch(() => { /* marad a szintetizált hang */ });
      }
      out = master;
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (mWant !== null) musicStart(mWant);
    } catch (e) { ctx = null; }
  }

  function tone(type, f0, f1, dur, v, delay, at) {
    const t = at || ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, v, f0, f1, delay, at) {
    const t = at || ctx.currentTime + (delay || 0);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t); s.stop(t + dur + 0.02);
  }

  function sample(name) {
    const sm = SAMPLES[name], b = sm && bufs[sm[0]];
    if (!b) return false;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = 0.93 + Math.random() * 0.14;
    g.gain.value = sm[1];
    src.connect(g); g.connect(out); src.start();
    return true;
  }
  const defs = {
    flame() { noise(0.12, 0.13, 1400, 300); },
    step() { noise(0.05, 0.05, 500, 150); },
    zap() { tone('square', 300, 90, 0.12, 0.2); noise(0.1, 0.15, 4000, 800); },
    pistol() { tone('sawtooth', 1100, 180, 0.14, 0.22); noise(0.05, 0.08, 6000, 2000); },
    rifle() { tone('square', 700, 220, 0.07, 0.16); noise(0.05, 0.1, 5000, 1500); },
    plasma() { tone('sine', 180, 60, 0.35, 0.35); tone('sawtooth', 500, 120, 0.25, 0.12); },
    eshot() { tone('sawtooth', 500, 140, 0.16, 0.14); },
    tshot() { tone('square', 820, 300, 0.06, 0.12); noise(0.04, 0.08, 5000, 2000); },
    eproj() { tone('triangle', 260, 90, 0.3, 0.2); },
    charge() { tone('sawtooth', 90, 420, 0.42, 0.14); },
    hit() { noise(0.06, 0.2, 2500, 600); tone('square', 1400, 900, 0.04, 0.06); },
    crit() { noise(0.1, 0.25, 4000, 500); tone('square', 1800, 600, 0.12, 0.14); },
    die() { noise(0.35, 0.3, 1800, 100); tone('sawtooth', 220, 40, 0.35, 0.15); },
    squish() { noise(0.2, 0.3, 900, 150); tone('square', 600, 80, 0.18, 0.1); },
    boom() { noise(0.6, 0.55, 1200, 60); tone('sine', 110, 30, 0.5, 0.4); },
    hurt() { tone('sawtooth', 180, 70, 0.2, 0.3); },
    door() { tone('triangle', 90, 180, 0.35, 0.18); noise(0.3, 0.06, 900, 300); },
    deny() { tone('square', 140, 120, 0.12, 0.2); tone('square', 110, 100, 0.16, 0.2, 0.14); },
    pick() { tone('sine', 660, 990, 0.1, 0.2); },
    key() { tone('sine', 520, 520, 0.09, 0.2); tone('sine', 780, 780, 0.09, 0.2, 0.1); tone('sine', 1040, 1040, 0.14, 0.2, 0.2); },
    weapon() { tone('square', 200, 400, 0.12, 0.18); tone('square', 400, 800, 0.14, 0.18, 0.12); },
    swap() { noise(0.05, 0.08, 3000, 1200); tone('triangle', 300, 380, 0.05, 0.08); },
    secret() { tone('sine', 440, 880, 0.3, 0.2); tone('sine', 660, 1320, 0.3, 0.15, 0.15); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.16)); },
    shock() { tone('sine', 90, 40, 0.5, 0.45); noise(0.35, 0.3, 3000, 200); tone('square', 900, 120, 0.3, 0.1); },
    charged() { tone('sawtooth', 1600, 200, 0.25, 0.25); tone('sine', 300, 80, 0.3, 0.25); noise(0.1, 0.15, 7000, 1500); },
    shotgun() { noise(0.28, 0.5, 3500, 250); tone('sine', 160, 45, 0.22, 0.4); },
    throw() { noise(0.14, 0.1, 1200, 3000); },
    spark() { for (let i = 0; i < 3; i++) noise(0.03, 0.14, 9000, 4000, i * 0.05 + Math.random() * 0.03); },
    radio() { noise(0.12, 0.1, 5000, 3000); tone('sine', 1250, 1250, 0.06, 0.08, 0.1); },
    power() { tone('sawtooth', 400, 50, 0.6, 0.2); },
    // észlelési hangok: minden ellenfélnek saját
    aDrone() { tone('square', 900, 1400, 0.08, 0.08); tone('square', 1400, 900, 0.08, 0.08, 0.09); },
    aGuard() { tone('sawtooth', 300, 300, 0.09, 0.12); tone('sawtooth', 400, 400, 0.12, 0.12, 0.11); },
    aMech() { tone('sawtooth', 70, 120, 0.4, 0.25); noise(0.3, 0.1, 400, 100); },
    aSpider() { for (let i = 0; i < 5; i++) tone('square', 2200, 1600, 0.02, 0.07, i * 0.035); },
    aTurret() { tone('triangle', 500, 1000, 0.15, 0.12); },
    aBoss() { tone('sawtooth', 55, 40, 1.1, 0.4); tone('sine', 220, 110, 1.0, 0.2); }
  };

  /* ---------- zene: lebegő alap + harc közben erősödő ritmus ---------- */
  function musicStop() {
    if (mTimer) { clearInterval(mTimer); mTimer = null; }
    for (const o of pad) { try { o.stop(); } catch (e) { /* már leállt */ } }
    pad = [];
    if (mGain) { try { mGain.disconnect(); } catch (e) { /* nem baj */ } mGain = null; }
  }
  function musicStart(root) {
    musicStop();
    mWant = root;
    if (!ctx) return;
    mRoot = root; mInt = 0; mStep = 0;
    mGain = ctx.createGain(); mGain.gain.value = mVol; mGain.connect(master);
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0.1;
    f.connect(g); g.connect(mGain);
    pad = [root, root * 1.006, root * 1.5, root * 0.5].map(fr => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); return o; });
    mNext = ctx.currentTime + 0.1;
    mTimer = setInterval(sched, 110);
  }
  function sched() {
    if (!ctx || ctx.state !== 'running' || !mGain) return;
    if (mNext < ctx.currentTime) mNext = ctx.currentTime + 0.05;
    mInt += (mTarget - mInt) * 0.06;
    const prev = out; out = mGain;
    try {
      while (mNext < ctx.currentTime + 0.3) {
        const t = mNext, s = mStep, k = mInt;
        if (s % 8 === 0) { const n = mRoot * 4 * SCALE[ARP[(s / 8) % 16]]; tone('sine', n, n, 1.6, 0.07, 0, t); }
        if (s % 16 === 12) { const n = mRoot * 8 * SCALE[ARP[(s / 4 + 3) % 16]]; tone('triangle', n, n, 0.9, 0.025, 0, t); }
        if (k > 0.12) {
          if (s % 4 === 0) tone('sine', 130, 38, 0.2, 0.5 * k, 0, t);
          if (s % 2 === 0) { const n = mRoot * 2 * SCALE[[0, 0, 2, 0, 3, 0, 2, 1][(s / 2) % 8]]; tone('square', n, n, 0.14, 0.09 * k, 0, t); }
          if (k > 0.5 && s % 2 === 1) noise(0.04, 0.09 * k, 8000, 5000, 0, t);
          if (k > 0.7 && s % 8 === 4) noise(0.12, 0.16 * k, 2500, 600, 0, t);
        }
        mNext += 0.17; mStep++;
      }
    } catch (e) { /* zene nélkül megy tovább */ }
    out = prev;
  }

  return {
    init,
    // pan: -1 (bal) … 1 (jobb), gain: távolság szerinti hangerő
    play(name, pan, gain) {
      if (!ctx || vol <= 0 || !defs[name]) return;
      try {
        if ((pan || (gain !== undefined && gain < 1)) && ctx.createStereoPanner) {
          const g = ctx.createGain(), pn = ctx.createStereoPanner();
          g.gain.value = gain === undefined ? 1 : gain; pn.pan.value = pan || 0;
          g.connect(pn); pn.connect(master);
          out = g; if (!sample(name)) defs[name](); out = master;
          setTimeout(() => { try { pn.disconnect(); } catch (e) { /* nem baj */ } }, 2000);
        } else { out = master; if (!sample(name)) defs[name](); }
      } catch (e) { out = master; }
    },
    setVolume(v) { vol = v; if (master) master.gain.value = v; },
    music(root) { if (root) musicStart(root); else { mWant = null; musicStop(); } },
    intensity(x) { mTarget = Math.max(0, Math.min(1, x)); },
    setMusicVolume(v) { mVol = v; if (mGain) mGain.gain.value = v; }
  };
})();
