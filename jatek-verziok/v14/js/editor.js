'use strict';
/* Néma Állomás – pályaszerkesztő */
const Editor = (function () {
  const E = { name: 'Saját pálya', w: 20, h: 14, cells: [], tool: '#', cs: 24, pan: false, painting: false, erase: false, ready: false };
  const COLORS = {}, LABELS = {};
  for (const [ch, label, col] of EDITOR_TILES) { COLORS[ch] = col; LABELS[ch] = label; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function blank(w, h) {
    E.w = w; E.h = h; E.cells = [];
    for (let y = 0; y < h; y++) {
      const row = [];
      for (let x = 0; x < w; x++) row.push(x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : '.');
      E.cells.push(row);
    }
    E.cells[1][1] = '>';
  }
  function toDef() { return { name: E.name || 'Saját pálya', par: 300, rows: E.cells.map(r => r.join('')) }; }
  function fromDef(d) {
    if (!d || !Array.isArray(d.rows) || !d.rows.length || d.rows.some(r => typeof r !== 'string')) throw new Error('Hibás pályaformátum');
    const h = clamp(d.rows.length, 8, 48);
    let w = 0;
    for (const r of d.rows) w = Math.max(w, r.length);
    w = clamp(w, 8, 48);
    E.w = w; E.h = h; E.cells = [];
    for (let y = 0; y < h; y++) {
      const row = [], src = d.rows[y] || '';
      for (let x = 0; x < w; x++) { const ch = src[x] || '#'; row.push(COLORS[ch] ? ch : '.'); }
      E.cells.push(row);
    }
    E.name = String(d.name || 'Saját pálya').slice(0, 24);
    syncInputs();
  }
  function syncInputs() { $('ed-name').value = E.name; $('ed-w').value = E.w; $('ed-h').value = E.h; }
  function status(t) { $('ed-status').textContent = t || ''; }

  function fit() {
    const wr = $('ed-wrap');
    E.cs = clamp(Math.floor(Math.min((wr.clientWidth - 4) / E.w, (wr.clientHeight - 4) / E.h)), 10, 40);
  }
  function drawCell(g, x, y) {
    const cs = E.cs, ch = E.cells[y][x];
    g.fillStyle = COLORS[ch] || '#1c2126';
    g.fillRect(x * cs, y * cs, cs, cs);
    g.strokeStyle = '#00000066'; g.lineWidth = 1;
    g.strokeRect(x * cs + 0.5, y * cs + 0.5, cs - 1, cs - 1);
    if (ch !== '.' && ch !== '#') {
      g.fillStyle = '#fff';
      g.font = 'bold ' + Math.max(8, Math.floor(cs * 0.62)) + 'px monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(ch === '>' ? '→' : ch === '<' ? '←' : ch === '^' ? '↑' : ch === 'v' ? '↓' : ch, x * cs + cs / 2, y * cs + cs / 2 + 1);
    }
  }
  function draw() {
    const c = $('ed-cv'), g = c.getContext('2d');
    c.width = E.w * E.cs; c.height = E.h * E.cs;
    for (let y = 0; y < E.h; y++) for (let x = 0; x < E.w; x++) drawCell(g, x, y);
  }
  function paint(e) {
    const c = $('ed-cv'), r = c.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / E.cs), y = Math.floor((e.clientY - r.top) / E.cs);
    if (x < 0 || y < 0 || x >= E.w || y >= E.h) return;
    const ch = E.erase ? '.' : E.tool;
    if (E.cells[y][x] === ch) return;
    const g = c.getContext('2d');
    if (ch in START_CH) {
      for (let yy = 0; yy < E.h; yy++) for (let xx = 0; xx < E.w; xx++) if (E.cells[yy][xx] in START_CH) { E.cells[yy][xx] = '.'; drawCell(g, xx, yy); }
    }
    E.cells[y][x] = ch;
    drawCell(g, x, y);
    status(LABELS[ch] + ' → ' + x + ', ' + y);
  }
  function validate() {
    let starts = 0, exits = 0;
    for (const row of E.cells) for (const ch of row) { if (ch in START_CH) starts++; if (ch === 'X') exits++; }
    if (starts !== 1) return 'Pontosan egy kezdőpont kell a pályára.';
    if (!exits) return 'Legalább egy lift (kijárat) kell a pályára.';
    return '';
  }
  function draft() { Game.Save.data.draft = toDef(); Game.Save.store(); }

  /* ---------- felugró ablakok ---------- */
  function modal(html) { $('ed-modal-box').innerHTML = html; $('ed-modal').classList.remove('hidden'); }
  function closeModal() { $('ed-modal').classList.add('hidden'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function openList() {
    const list = Game.Save.data.custom;
    let html = '<h3>Mentett pályák</h3>';
    if (!list.length) html += '<p>Még nincs mentett pályád.</p>';
    list.forEach((d, i) => {
      html += '<div class="item"><span>' + esc(d.name) + ' (' + d.rows[0].length + '×' + d.rows.length + ')</span>' +
        '<button data-open="' + i + '">Megnyit</button><button data-play="' + i + '">Játék</button><button data-del="' + i + '">Töröl</button></div>';
    });
    html += '<div class="rowb"><button data-close="1">Bezár</button></div>';
    modal(html);
  }
  function openIO() {
    modal('<h3>Export / Import</h3><p>Másold ki a szöveget a megosztáshoz, vagy illessz be egy pályát, és töltsd be.</p>' +
      '<textarea id="ed-io-text" spellcheck="false"></textarea>' +
      '<div class="rowb"><button data-copy="1">Másolás</button><button data-import="1">Betöltés a szövegből</button><button data-close="1">Bezár</button></div>');
    $('ed-io-text').value = JSON.stringify(toDef(), null, 1);
  }
  function modalClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset, list = Game.Save.data.custom;
    if (d.close) closeModal();
    else if (d.open !== undefined) { fromDef(list[+d.open]); fit(); draw(); closeModal(); status('Megnyitva: ' + E.name); }
    else if (d.play !== undefined) { closeModal(); Game.playCustom(list[+d.play]); }
    else if (d.del !== undefined) {
      if (d.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Biztos?'; return; }
      list.splice(+d.del, 1); Game.Save.store(); openList();
    } else if (d.copy) {
      const ta = $('ed-io-text');
      ta.select();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(() => status('Vágólapra másolva.'), () => status('Jelöld ki és másold kézzel.'));
      else { try { document.execCommand('copy'); status('Vágólapra másolva.'); } catch (err) { status('Jelöld ki és másold kézzel.'); } }
    } else if (d.import) {
      try { fromDef(JSON.parse($('ed-io-text').value)); fit(); draw(); closeModal(); status('Betöltve: ' + E.name); }
      catch (err) { status('Nem sikerült betölteni: hibás szöveg.'); }
    }
  }

  function setup() {
    E.ready = true;
    const pal = $('ed-pal');
    let group = '';
    for (const [ch, label, col, grp] of EDITOR_TILES) {
      if (grp !== group) { group = grp; const h = document.createElement('h4'); h.textContent = grp.toUpperCase(); pal.appendChild(h); }
      const b = document.createElement('button');
      b.dataset.ch = ch;
      b.innerHTML = '<i style="background:' + col + '">' + (ch === '.' || ch === '#' ? '' : esc(ch)) + '</i>' + esc(label);
      if (ch === E.tool) b.classList.add('sel');
      b.addEventListener('click', () => {
        E.tool = ch;
        pal.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
        if (E.pan) togglePan();
      });
      pal.appendChild(b);
    }
    const c = $('ed-cv');
    c.addEventListener('pointerdown', e => {
      if (E.pan) return;
      e.preventDefault();
      E.painting = true; E.erase = e.button === 2;
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* nem baj */ }
      paint(e);
    });
    c.addEventListener('pointermove', e => { if (E.painting) paint(e); });
    const end = () => { E.painting = false; };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('contextmenu', e => e.preventDefault());

    $('ed-name').addEventListener('input', e => { E.name = e.target.value.slice(0, 24); });
    $('ed-resize').addEventListener('click', () => {
      const w = clamp(parseInt($('ed-w').value, 10) || E.w, 8, 48), h = clamp(parseInt($('ed-h').value, 10) || E.h, 8, 48);
      const old = E.cells, ow = E.w, oh = E.h;
      E.w = w; E.h = h; E.cells = [];
      for (let y = 0; y < h; y++) {
        const row = [];
        for (let x = 0; x < w; x++) {
          const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
          row.push(edge ? '#' : (y < oh - 1 && x < ow - 1 ? old[y][x] : '.'));
        }
        E.cells.push(row);
      }
      syncInputs(); fit(); draw(); status('Új méret: ' + w + '×' + h);
    });
    $('ed-zoomin').addEventListener('click', () => { E.cs = clamp(E.cs + 4, 10, 48); draw(); });
    $('ed-zoomout').addEventListener('click', () => { E.cs = clamp(E.cs - 4, 10, 48); draw(); });
    $('ed-pan').addEventListener('click', togglePan);
    $('ed-new').addEventListener('click', () => {
      const b = $('ed-new');
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Biztos?'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Új'; }, 2500); return; }
      b.dataset.sure = ''; b.textContent = 'Új';
      E.name = 'Saját pálya'; blank(20, 14); syncInputs(); fit(); draw(); status('Üres pálya.');
    });
    $('ed-save').addEventListener('click', () => {
      const def = toDef(), list = Game.Save.data.custom, i = list.findIndex(d => d.name === def.name);
      if (i >= 0) list[i] = def;
      else { if (list.length >= 30) { status('Legfeljebb 30 pálya menthető. Törölj egyet.'); return; } list.push(def); }
      draft();
      const v = validate();
      status('Elmentve: ' + def.name + (v ? ' (figyelem: ' + v + ')' : ''));
    });
    $('ed-open').addEventListener('click', openList);
    $('ed-io').addEventListener('click', openIO);
    $('ed-test').addEventListener('click', () => {
      const v = validate();
      if (v) { status(v); return; }
      draft();
      Game.playCustom(toDef());
    });
    $('ed-back').addEventListener('click', () => { draft(); Game.mainMenu(); });
    $('ed-modal-box').addEventListener('click', modalClick);
    $('ed-modal').addEventListener('click', e => { if (e.target.id === 'ed-modal') closeModal(); });

    const d = Game.Save.data.draft;
    try { if (d) fromDef(d); else blank(20, 14); } catch (err) { blank(20, 14); }
    syncInputs();
  }
  function togglePan() {
    E.pan = !E.pan;
    $('ed-pan').classList.toggle('sel', E.pan);
    $('ed-cv').classList.toggle('pan', E.pan);
  }
  function open() {
    if (!E.ready) setup();
    closeModal();
    Game.showScreen('s-editor');
    fit(); draw();
    status('Válassz elemet balról, és rajzolj a rácsra. Jobb gomb: törlés.');
  }
  return { open };
})();
