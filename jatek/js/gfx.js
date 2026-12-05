'use strict';
/* Néma Állomás – kódból generált felületek (256×256): szín + világító maszk + domborzat (normal map) */
const GFX = (function () {
  const S = 256;
  let seed = 20261204;
  function rnd() {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function ctx2d() { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }); }

  /* ---------- rajzoló segédek ---------- */
  function steel(g, c1, c2) {
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  function R(g, col, x, y, w, h) { g.fillStyle = col; g.fillRect(x, y, w, h); }
  function bevel(g, x, y, w, h, inset) {
    const hi = 'rgba(255,255,255,0.13)', lo = 'rgba(0,0,0,0.38)';
    R(g, inset ? lo : hi, x, y, w, 2); R(g, inset ? lo : hi, x, y, 2, h);
    R(g, inset ? hi : lo, x, y + h - 2, w, 2); R(g, inset ? hi : lo, x + w - 2, y, 2, h);
  }
  function rivet(g, x, y) {
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.5, 0, 7); g.fill();
  }
  function streaks(g, n, a) {
    for (let i = 0; i < n; i++) R(g, 'rgba(0,0,0,' + (rnd() * a).toFixed(3) + ')', rnd() * S, rnd() * S, 1 + rnd() * 2, 20 + rnd() * 90);
  }
  // világító elem: a színes rétegre és a maszkra is felkerül
  function glow(g, e, col, x, y, w, h, power) {
    R(g, col, x, y, w, h);
    const v = Math.round(255 * (power === undefined ? 1 : power));
    R(e, 'rgb(' + v + ',' + v + ',' + v + ')', x, y, w, h);
  }
  function stripes(g, y, h, step) {
    g.save(); g.beginPath(); g.rect(0, y, S, h); g.clip();
    R(g, '#d9a91c', 0, y, S, h);
    g.fillStyle = '#16181b';
    for (let x = -h * 2; x < S + h; x += step) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + step / 2, y + h); g.lineTo(x + step / 2 + h, y); g.lineTo(x + h, y); g.fill(); }
    g.restore();
    R(g, '#101214', 0, y - 2, S, 2); R(g, '#101214', 0, y + h, S, 2);
  }

  /* ---------- felületek ---------- */
  function panel(g, e, secret) {
    steel(g, '#687480', '#4a545e');
    for (let py = 0; py < S; py += 128) for (let px = 0; px < S; px += 128) {
      bevel(g, px + 2, py + 2, 124, 124, false);
      R(g, 'rgba(0,0,0,0.07)', px + 16, py + 16, 96, 96);
      bevel(g, px + 16, py + 16, 96, 96, true);
      if (!secret) for (const [a, b] of [[9, 9], [119, 9], [9, 119], [119, 119]]) rivet(g, px + a, py + b);
    }
    R(g, '#1b2025', 0, 0, S, 2); R(g, '#1b2025', 0, 126, S, 3); R(g, '#1b2025', 126, 0, 3, S); R(g, '#1b2025', 0, 0, 2, S);
    streaks(g, 46, 0.13);
    R(g, '#12161a', 0, 226, S, 16);
    glow(g, e, '#4fe8ff', 0, 231, S, 6);
  }
  function tech(g, e) {
    steel(g, '#323a44', '#1f252b');
    bevel(g, 2, 2, 252, 252, false);
    R(g, '#050d0a', 22, 22, 212, 100); bevel(g, 20, 20, 216, 104, true);
    for (let i = 0; i < 10; i++) glow(g, e, i % 3 ? '#38e27a' : '#4fe8ff', 30, 30 + i * 9, 20 + rnd() * 170, 4, 0.8);
    R(g, '#161b20', 0, 132, S, 22);
    for (let i = 0; i < 11; i++) glow(g, e, ['#4fe8ff', '#ffa530', '#ff4040'][i % 3], 16 + i * 21, 139, 12, 7);
    R(g, '#101418', 20, 166, 130, 70); bevel(g, 20, 166, 130, 70, true);
    for (let y = 172; y < 232; y += 9) { R(g, '#39434d', 26, y, 118, 4); R(g, '#07090b', 26, y + 4, 118, 3); }
    R(g, '#1a2026', 166, 166, 70, 70); bevel(g, 166, 166, 70, 70, false);
    glow(g, e, '#ff4040', 178, 180, 14, 14); glow(g, e, '#38e27a', 206, 180, 14, 14);
    R(g, '#0b0e11', 178, 206, 42, 18);
    streaks(g, 20, 0.1);
  }
  function windowWall(g, e) {
    steel(g, '#57626e', '#3d4650');
    bevel(g, 2, 2, 252, 252, false);
    g.save(); g.beginPath(); g.rect(22, 22, 212, 212); g.clip();
    const sp = g.createLinearGradient(0, 22, 0, 234);
    sp.addColorStop(0, '#02040a'); sp.addColorStop(1, '#0a1230');
    g.fillStyle = sp; g.fillRect(22, 22, 212, 212);
    R(e, '#0c0c0c', 22, 22, 212, 212);
    for (let i = 0; i < 150; i++) { const b = rnd(); glow(g, e, b > 0.8 ? '#ffffff' : '#9fb4dd', 22 + rnd() * 212, 22 + rnd() * 212, b > 0.9 ? 2 : 1, b > 0.9 ? 2 : 1, 0.5 + b * 0.5); }
    const pl = g.createRadialGradient(190, 250, 10, 205, 265, 110);
    pl.addColorStop(0, '#6fb0ff'); pl.addColorStop(0.6, '#2a5fb0'); pl.addColorStop(1, '#10224a');
    g.fillStyle = pl; g.beginPath(); g.arc(205, 265, 104, 0, 7); g.fill();
    e.save(); e.beginPath(); e.rect(22, 22, 212, 212); e.clip();
    e.fillStyle = '#555'; e.beginPath(); e.arc(205, 265, 104, 0, 7); e.fill(); e.restore();
    g.restore();
    bevel(g, 20, 20, 216, 216, true);
    R(g, '#4a545f', 124, 22, 8, 212); R(g, 'rgba(0,0,0,0.4)', 131, 22, 2, 212);
    R(e, '#000', 124, 22, 9, 212);
    for (const [a, b] of [[11, 11], [245, 11], [11, 245], [245, 245], [128, 11], [128, 245]]) rivet(g, a, b);
  }
  function hazard(g, e) {
    panel(g, e, false);
    stripes(g, 96, 62, 44);
    streaks(g, 16, 0.2);
  }
  function exitWall(g, e) {
    steel(g, '#2a323a', '#161b20');
    bevel(g, 2, 2, 252, 252, false);
    R(g, '#03140a', 34, 22, 188, 168); bevel(g, 32, 20, 192, 172, true);
    const c = '#3dff72';
    for (const ctx of [g, e]) {
      ctx.fillStyle = ctx === g ? c : '#fff';
      ctx.beginPath(); ctx.moveTo(128, 34); ctx.lineTo(176, 82); ctx.lineTo(146, 82); ctx.lineTo(146, 116); ctx.lineTo(110, 116); ctx.lineTo(110, 82); ctx.lineTo(80, 82); ctx.fill();
      ctx.font = 'bold 50px Arial, Helvetica, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('LIFT', 128, 174);
    }
    glow(g, e, c, 34, 22, 188, 3); glow(g, e, c, 34, 187, 188, 3); glow(g, e, c, 34, 22, 3, 168); glow(g, e, c, 219, 22, 3, 168);
    stripes(g, 206, 34, 34);
  }
  function door(col) {
    return function (g, e) {
      steel(g, '#808c98', '#5a6570');
      for (const x of [6, 134]) {
        bevel(g, x, 6, 116, 244, false);
        R(g, 'rgba(0,0,0,0.10)', x + 12, 18, 92, 78); bevel(g, x + 12, 18, 92, 78, true);
        R(g, 'rgba(0,0,0,0.10)', x + 12, 150, 92, 88); bevel(g, x + 12, 150, 92, 88, true);
        for (let y = 162; y < 232; y += 12) R(g, 'rgba(0,0,0,0.25)', x + 20, y, 76, 3);
      }
      R(g, '#15181c', 124, 0, 8, S); R(g, 'rgba(255,255,255,0.12)', 132, 0, 1, S);
      R(g, '#15181c', 0, 108, S, 30);
      glow(g, e, col, 12, 118, 90, 10); glow(g, e, col, 154, 118, 90, 10);
      g.fillStyle = '#15181c'; g.beginPath(); g.arc(128, 123, 26, 0, 7); g.fill();
      for (const ctx of [g, e]) { ctx.strokeStyle = ctx === g ? col : '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(128, 123, 16, 0, 7); ctx.stroke(); }
      R(g, '#2a3036', 0, 0, S, 5); R(g, '#2a3036', 0, 251, S, 5);
      streaks(g, 24, 0.1);
    };
  }
  function floorTex(g) {
    steel(g, '#3d444c', '#363c43');
    for (let y = 0; y < S; y += 16) for (let x = 0; x < S; x += 16) {
      const o = ((x + y) / 16) % 2 ? 1 : -1;
      g.save(); g.translate(x + 8, y + 8); g.rotate(o * 0.785);
      R(g, 'rgba(0,0,0,0.28)', -5, -1.5, 10, 3); R(g, 'rgba(255,255,255,0.07)', -5, -2.5, 10, 1);
      g.restore();
    }
    for (const p of [0, 128]) { R(g, '#191d21', p, 0, 3, S); R(g, '#191d21', 0, p, S, 3); R(g, 'rgba(255,255,255,0.08)', p + 3, 0, 1, S); R(g, 'rgba(255,255,255,0.08)', 0, p + 3, S, 1); }
    for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(0,0,0,' + (rnd() * 0.12).toFixed(3) + ')'; g.beginPath(); g.arc(rnd() * S, rnd() * S, 6 + rnd() * 22, 0, 7); g.fill(); }
  }
  function ceilTex(g) {
    steel(g, '#2c3138', '#24282e');
    for (let p = 0; p < S; p += 64) { R(g, '#14171b', p, 0, 3, S); R(g, 'rgba(255,255,255,0.07)', p + 3, 0, 1, S); }
    R(g, '#14171b', 0, 0, S, 3); R(g, '#14171b', 0, 128, S, 2);
  }
  function lampTex(g, e) {
    ceilTex(g);
    R(g, '#111418', 52, 52, 152, 152); bevel(g, 52, 52, 152, 152, true);
    glow(g, e, '#f1fbff', 64, 64, 128, 128);
    for (let y = 80; y < 192; y += 16) glow(g, e, '#cfe6f2', 64, y, 128, 2, 0.8);
  }
  function edgeTex(g) {
    steel(g, '#3c444c', '#2a3037');
    for (let y = 8; y < S; y += 24) R(g, 'rgba(0,0,0,0.3)', 0, y, S, 3);
  }

  /* szín + világító maszk (alfa) és a fényességből számolt normal map */
  function build(draw, grain) {
    const g = ctx2d(), e = ctx2d();
    R(e, '#000', 0, 0, S, S);
    draw(g, e);
    const a = g.getImageData(0, 0, S, S).data, b = e.getImageData(0, 0, S, S).data;
    const n = S * S, rgba = new Uint8Array(n * 4), nrm = new Uint8Array(n * 4), h = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const j = i * 4, k = (rnd() - 0.5) * grain;
      const r = Math.max(0, Math.min(255, a[j] + k)), gg = Math.max(0, Math.min(255, a[j + 1] + k)), bb = Math.max(0, Math.min(255, a[j + 2] + k));
      rgba[j] = r; rgba[j + 1] = gg; rgba[j + 2] = bb;
      rgba[j + 3] = Math.max(b[j], b[j + 1], b[j + 2]);
      h[i] = (a[j] * 0.3 + a[j + 1] * 0.59 + a[j + 2] * 0.11) / 255;
    }
    const M = S - 1;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const l = h[y * S + ((x - 1) & M)], r = h[y * S + ((x + 1) & M)], u = h[((y - 1) & M) * S + x], d = h[((y + 1) & M) * S + x];
      let nx = (l - r) * 3.2, ny = (u - d) * 3.2;
      const il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const j = (y * S + x) * 4;
      nrm[j] = (nx * il * 0.5 + 0.5) * 255; nrm[j + 1] = (ny * il * 0.5 + 0.5) * 255; nrm[j + 2] = (il * 0.5 + 0.5) * 255; nrm[j + 3] = 255;
    }
    return { size: S, rgba, nrm };
  }

  return {
    // kulcs → { size, rgba, nrm }; a számos kulcsok a térkép csempekódjai
    create() {
      seed = 20261204;
      const t = {};
      t[1] = build(panel, 10);
      t[2] = build(tech, 6);
      t[3] = build(windowWall, 4);
      t[4] = build(hazard, 10);
      t[T_EXIT] = build(exitWall, 5);
      t[T_DOOR] = build(door('#3dff72'), 8);
      t[T_DOOR_R] = build(door('#ff3838'), 8);
      t[T_DOOR_B] = build(door('#4d8dff'), 8);
      t[T_DOOR_T] = build(door('#ffd23a'), 8);
      t[T_DOOR_G] = build(door('#ff7ad9'), 8);
      t[T_SECRET] = build((g, e) => panel(g, e, true), 10);
      t.floor = build(floorTex, 12);
      t.ceil = build(ceilTex, 8);
      t.lamp = build(lampTex, 4);
      t.edge = build(edgeTex, 8);
      return t;
    }
  };
})();
