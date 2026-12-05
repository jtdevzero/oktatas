'use strict';
/* Néma Állomás – kétjátékos (kísérleti) mód.
   Közvetlen kapcsolat két böngésző között (WebRTC, PeerJS közvetítővel), szobakóddal.
   A házigazda számolja az ellenfeleket; mindkét játékos a saját mozgását és sebződését.
   Az egyjátékos kód változatlan: minden itteni ág csak NET.on mellett él. */
const NET = (() => {
  const VER = 19, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', STATES = ['idle', 'walk', 'atk', 'pain', 'dead'];
  const N = { on: false, host: false, conn: false, mate: null, ping: 0, over: false };
  let peer = null, tr = null, code = '', sendT = 0, pingT = 0, lastRx = 0, revT = 0, shots = 0, shotSfx = '', mateShots = -1;
  let meReady = false, mateReady = false, nextId = 10000, TYPES = null, lastE = [], warnT = 0, joinTimer = 0, matePaused = false;
  const now = () => performance.now();
  const r2 = v => Math.round(v * 100) / 100;

  /* ---------- felület ---------- */
  function ui(mode, text) {
    $('coop-lobby').classList.toggle('hidden', mode !== 'lobby');
    $('b-coop-start').classList.toggle('hidden', mode !== 'ready');
    $('coop-code').classList.toggle('hidden', !(N.host && code && mode !== 'lobby' && !G.rogue));
    $('coop-code').textContent = code;
    $('coop-status').textContent = text || '';
  }
  function hudNet() {
    const el = $('nethud');
    if (!N.on) { el.classList.add('hidden'); return; }
    const lag = now() - lastRx, m = N.mate;
    el.classList.remove('hidden');
    el.classList.toggle('bad', lag > 3000 || N.ping > 350);
    el.textContent = lag > 3000 ? 'TÁRS: a kapcsolat akadozik…' : 'TÁRS ' + (m.down ? 'ELESETT' : '♥ ' + Math.max(0, Math.ceil(m.hp))) + ' · ' + Math.round(N.ping) + ' ms' + (matePaused ? ' · szünetel' : '');
  }

  /* ---------- átvitel: PeerJS, teszthez BroadcastChannel (?nettest) ---------- */
  function send(m) { if (tr && N.conn) { try { tr.send(m); } catch (e) { /* a lezárást a close esemény kezeli */ } } }
  function opened() {
    clearTimeout(joinTimer);
    N.conn = true; lastRx = now(); N.ping = 0;
    send({ t: 'hello', v: VER });
  }
  function closed() {
    if (!N.conn && !tr) return;
    const was = N.on;
    shut();
    if (was) solo('A kapcsolat megszakadt – egyedül folytatod.');
    else if (G.state === 'dead') { /* a kör már véget ért */ }
    else if (!$('s-coop').classList.contains('hidden')) {
      if (G.rogue) { G.rogue.depth++; rogueLevel(); msg('A társad kilépett – egyedül folytatod.'); } // a jutalomválasztás utáni várakozásból
      else ui('lobby', 'A kapcsolat megszakadt.');
    }
  }
  function shut() {
    clearTimeout(joinTimer);
    const t = tr, p = peer;
    tr = null; peer = null; N.conn = false; N.on = false; meReady = mateReady = false; matePaused = false;
    if (t) try { t.close(); } catch (e) { /* már zárva */ }
    if (p) try { p.destroy(); } catch (e) { /* már zárva */ }
    $('nethud').classList.add('hidden');
    $('b-retry').classList.remove('hidden'); $('b-retry').textContent = 'Pálya újrakezdése';
  }
  // a kapcsolat megszűnt játék közben: a helyi gép átveszi az ellenfelek számolását
  function solo(text) {
    N.on = false; G.softPause = false;
    if (G.L) G.L.mates = [];
    if (G.state !== 'play') return;
    showScreen(null);
    if (G.p.down) { N.over = true; G.p.down = false; G.p.hp = 0.01; damagePlayer(1e6); N.over = false; return; }
    msg(text);
  }
  function bcOpen(asHost) {
    const ch = new BroadcastChannel('nema-net-' + code);
    let up = false;
    ch.onmessage = ev => {
      const m = ev.data;
      if (m.sys === 'hi') { if (up) return; up = true; if (asHost) ch.postMessage({ sys: 'hi' }); opened(); return; }
      if (m.sys === 'bye') { if (up) { up = false; closed(); } return; }
      if (up) recv(m.d);
    };
    tr = { send: d => ch.postMessage({ d }), close: () => { ch.postMessage({ sys: 'bye' }); ch.close(); } };
    if (asHost) ui('wait', 'Mondd meg a kódot a társadnak, és várj, amíg csatlakozik.');
    else ch.postMessage({ sys: 'hi' });
  }
  function loadLib(cb) {
    if (window.Peer) { cb(); return; }
    const s = document.createElement('script');
    s.src = 'lib/peerjs.min.js'; s.onload = cb;
    s.onerror = () => ui('lobby', 'A hálózati modul nem töltődött be. Ellenőrizd az internetkapcsolatot.');
    document.head.appendChild(s);
  }
  function wire(c) {
    c.on('open', () => { tr = { send: d => c.send(d), close: () => c.close() }; opened(); });
    c.on('data', recv); c.on('close', closed); c.on('error', closed);
  }
  function pjOpen(asHost) {
    loadLib(() => {
      const mine = peer = asHost ? new Peer('nema-allomas-' + code) : new Peer();
      peer.on('error', err => {
        if (peer !== mine || N.conn) return;
        const ty = err && err.type;
        if (ty === 'unavailable-id' && asHost) { try { mine.destroy(); } catch (e) { /* – */ } peer = null; N.hostRoom(); return; }
        shut();
        ui('lobby', ty === 'peer-unavailable' ? 'Nincs ilyen szoba. Ellenőrizd a kódot, és hogy a társad megnyitotta-e a szobát.'
          : ty === 'browser-incompatible' ? 'Ez a böngésző nem támogatja a közvetlen kapcsolatot.'
            : 'A kapcsolatközvetítő most nem érhető el. Próbáld újra kicsit később.');
      });
      if (asHost) {
        peer.on('open', () => ui('wait', 'Mondd meg a kódot a társadnak, és várj, amíg csatlakozik.'));
        peer.on('connection', c => { if (N.conn) { c.close(); return; } wire(c); });
      } else {
        peer.on('open', () => wire(mine.connect('nema-allomas-' + code, { reliable: true, serialization: 'json' })));
        joinTimer = setTimeout(() => { if (!N.conn) { shut(); ui('lobby', 'Nem sikerült csatlakozni. Lehet, hogy a két hálózat között nem építhető közvetlen kapcsolat.'); } }, 20000);
      }
    });
  }
  function openTransport(asHost) {
    if (/[?&]nettest/.test(location.search)) bcOpen(asHost); else pjOpen(asHost);
  }

  /* ---------- előszoba ---------- */
  N.open = () => { if (N.conn || tr || peer) shut(); code = ''; N.host = false; ui('lobby', ''); showScreen('s-coop'); };
  N.hostRoom = () => {
    code = ''; for (let k = 0; k < 4; k++) code += ABC[(Math.random() * ABC.length) | 0];
    N.host = true; ui('wait', 'Szoba nyitása…'); openTransport(true);
  };
  N.join = () => {
    const c = $('coop-in').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length !== 4) { ui('lobby', 'A szobakód négy karakter.'); return; }
    code = c; N.host = false; ui('wait', 'Csatlakozás…'); openTransport(false);
  };
  N.leave = () => { if (N.conn) send({ t: 'bye' }); shut(); };
  N.start = () => { // csak a házigazda: új kör az elejéről
    if (!N.conn || !N.host) return;
    rogueInit((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    launch(true);
  };
  function launch(fresh) {
    if (!fresh) G.rogue.depth++;
    meReady = mateReady = false;
    rogueLevel();
    send({ t: 'level', f: fresh ? 1 : 0, depth: G.rogue.depth, seed: G.rogue.seed, es: G.L.enemies.map(e => [e.elite || 0, Math.round(e.max)]) });
    levelStart();
  }
  function levelStart() {
    const L = G.L, st = L.start;
    N.on = true; N.over = false; revT = 0; nextId = 10000; mateShots = -1; lastE = []; sendT = 0; matePaused = false; G.softPause = false;
    if (!TYPES) TYPES = Object.keys(ENEMIES);
    L.items.forEach((it, i) => { it.id = i; });
    N.mate = { type: 'mate', x: st.x, y: st.y, nx: st.x, ny: st.y, face: st.a, state: 'idle', moving: false, walkT: 0, hitT: 0, t: 0, hang: 0, hp: 100, down: false, dashT: 0, seed: 1, phase: 1, cur: 1, score: 0 };
    L.mates = [N.mate];
    $('b-retry').classList.remove('hidden'); $('b-retry').textContent = 'Pálya újrakezdése';
    lastRx = now(); hudNet();
    msg(L.name + ' · kétjátékos');
  }
  // jutalomválasztás után: várakozás, amíg a társ is kész
  N.ready = () => {
    meReady = true; send({ t: 'ready' });
    if (N.host && mateReady) { launch(false); return; }
    ui('wait', mateReady || N.host ? 'Várakozás a társadra…' : 'Kész. Várakozás a társadra…');
    showScreen('s-coop', true);
  };

  /* ---------- játék közbeni horgok (a game.js hívja) ---------- */
  N.target = e => { // a házigazdánál: melyik játékost támadja az ellenfél
    const p = G.p, m = N.mate;
    if (m.down) return p;
    if (p.down) return m;
    return Math.hypot(m.x - e.x, m.y - e.y) < Math.hypot(p.x - e.x, p.y - e.y) ? m : p;
  };
  N.send = send;
  N.shot = sfx => { shots++; shotSfx = sfx; };
  N.downed = () => { // elfogyott az életerő: a társ még feléleszthet
    const p = G.p;
    p.hp = 0; p.down = true; resetInput(); SFX.play('hurt'); shake(0.9);
    msg('Elestél! A társad feléleszthet, ha melléd áll.');
    sendState();
    if (N.host && N.mate.down) gameOver(true);
  };
  N.exit = () => { // valaki a lifthez ért: mindkettőnknek vége a szintnek
    if (N.host) { send({ t: 'done' }); finish(); } else send({ t: 'exit' });
  };
  function finish() {
    const p = G.p;
    if (G.state !== 'play') return;
    if (p.down) { p.down = false; p.hp = 30; }
    N.on = false; G.softPause = false; $('nethud').classList.add('hidden');
    showScreen(null); levelDone();
  }
  function gameOver(tell) {
    if (tell) send({ t: 'over' });
    const p = G.p;
    N.over = true; N.on = false; G.softPause = false; p.down = false; p.hp = 0.01; G.god = false;
    showScreen(null);
    damagePlayer(1e6);
    N.over = false; $('nethud').classList.add('hidden');
    $('dead-text').textContent = 'Mindketten elestetek. ' + $('dead-text').textContent;
    if (N.conn) { $('b-retry').textContent = 'Új kör a társsal'; $('b-retry').classList.toggle('hidden', !N.host); if (!N.host) $('dead-text').textContent += ' · A házigazda indíthat új kört.'; }
  }
  N.lerp = dt => { // vendég: az ellenfelek a házigazda pillanatképei felé simulnak
    for (const e of G.L.enemies) {
      if (e.state === 'dead') { e.t += dt; continue; }
      if (e.hitT > 0) e.hitT -= dt;
      if (e.nx !== undefined) { const k = Math.min(1, dt * 12); e.x += (e.nx - e.x) * k; e.y += (e.ny - e.y) * k; }
      if (e.moving) e.walkT += dt;
      if (e.state === 'atk' || e.state === 'pain') e.t -= dt;
    }
  };
  function sendState() {
    const p = G.p, m = { t: N.host ? 's' : 'p', p: [r2(p.x), r2(p.y), r2(p.a), Math.ceil(p.hp), p.down ? 1 : 0, p.cur, shots, p.dashT > 0 ? 1 : 0, p.score, shotSfx] };
    if (N.host) {
      const L = G.L, out = [];
      for (let i = 0; i < L.enemies.length; i++) {
        const e = L.enemies[i];
        if (e.state === 'dead') { out.push(0); continue; }
        const a = [TYPES.indexOf(e.type), r2(e.x), r2(e.y), r2(e.face), STATES.indexOf(e.state), Math.round(e.hp), (e.alert ? 1 : 0) | (e.moving ? 2 : 0) | (e.fired ? 4 : 0) | (e.stomp ? 8 : 0) | (e.see ? 16 : 0) | (e.drop ? 32 : 0), r2(e.t), r2(e.hang), e.phase];
        const s = a.join();
        if (lastE[i] === s) out.push(1); else { lastE[i] = s; out.push(a); }
      }
      m.e = out; m.k = L.kills; m.to = L.turretsOff ? 1 : 0;
      for (const it of L.items) if (it.id === undefined) { it.id = nextId++; send({ t: 'drop', id: it.id, ty: it.type, x: r2(it.x), y: r2(it.y), sm: it.small ? 1 : 0 }); }
    }
    send(m);
  }
  N.tick = dt => {
    const t = now();
    pingT -= dt;
    if (pingT <= 0) { pingT = 1; send({ t: 'pi', ts: t }); hudNet(); }
    if (!N.on) return;
    if (t - lastRx > 20000) { closed(); return; }
    if (G.state !== 'play') return;
    const p = G.p, m = N.mate;
    const dx = m.nx - m.x, dy = m.ny - m.y, k = Math.min(1, dt * 14);
    m.moving = !m.down && Math.hypot(dx, dy) > 0.03;
    m.x += dx * k; m.y += dy * k;
    if (m.moving) m.walkT += dt;
    if (m.hitT > 0) m.hitT -= dt;
    sendT -= dt;
    if (sendT <= 0) { sendT = N.host ? 0.085 : 0.066; sendState(); }
    // felélesztés: a társ mellett állva pár másodperc
    if (m.down && !p.down && Math.hypot(m.x - p.x, m.y - p.y) < 1.5) {
      revT += dt;
      msg('Felélesztés… ' + Math.min(100, Math.round(revT / 2.5 * 100)) + '%');
      if (revT >= 2.5) { revT = 0; m.down = false; m.state = 'idle'; m.hp = 40; send({ t: 'rev' }); SFX.play('power'); msg('Felélesztetted a társadat!'); }
    } else revT = Math.max(0, revT - dt * 2);
    if (p.down) { warnT -= dt; if (warnT <= 0) { warnT = 2; msg(m.down ? 'Mindketten elestetek…' : 'Elestél! A társad feléleszthet, ha melléd áll.'); } }
    if (N.host && p.down && m.down) gameOver(true);
  };

  /* ---------- bejövő üzenetek ---------- */
  function atkSfx(e) {
    const kind = ENEMIES[e.type].kind;
    if (kind === 'kami') return;
    sfxAt(kind === 'melee' ? 'zap' : kind === 'heal' ? 'power' : kind === 'hit' ? (e.type === 'turret' ? 'tshot' : 'eshot') : 'eproj', e.x, e.y);
  }
  function killFx(e) {
    const L = G.L;
    e.state = 'dead'; e.t = 0;
    sfxAt(e.type === 'spider' ? 'squish' : e.type === 'drone' || e.type === 'guard' || e.type === 'healer' ? 'die' : 'boom', e.x, e.y);
    burst(e.x, 0.5, e.y, e === L.boss ? 40 : 16, 3.2, FX_COL[e.type], 0.045, 0.3, 0.9);
    flash(e.x, e.y, e.type !== 'mech' && e !== L.boss, FX_COL.orange);
    if (e === L.boss) { shake(1.2); msg('A főellenség megsemmisült! Irány a lift!'); }
  }
  function applySnap(m) {
    const L = G.L, es = L.enemies;
    for (let i = 0; i < m.e.length; i++) {
      const d = m.e[i];
      let e = es[i];
      if (d === 1) continue;
      if (!e) { // a házigazdánál menet közben született ellenfél (erősítés)
        e = mkEnemy(d ? TYPES[d[0]] : 'drone', d ? d[1] : 1, d ? d[2] : 1);
        e.hang = 0; es.push(e);
        if (!d) { e.state = 'dead'; e.t = 99; continue; }
        e.hp = e.max = d[5]; flash(e.x, e.y, true, FX_COL.B);
      }
      if (d === 0) { if (e.state !== 'dead') killFx(e); continue; }
      if (e.state === 'dead') continue;
      e.nx = d[1]; e.ny = d[2];
      if (Math.abs(e.nx - e.x) + Math.abs(e.ny - e.y) > 3) { e.x = e.nx; e.y = e.ny; }
      e.face = d[3];
      if (d[5] < e.hp - 0.5 && e.hitT <= 0) e.hitT = 0.12;
      e.hp = d[5]; if (e.hp > e.max) e.max = e.hp;
      const st = STATES[d[4]], fl = d[6], fired = !!(fl & 4);
      if (fired && !e.fired && st === 'atk') atkSfx(e);
      e.fired = fired; e.alert = !!(fl & 1); e.moving = !!(fl & 2); e.stomp = !!(fl & 8); e.see = !!(fl & 16); e.drop = !!(fl & 32);
      e.state = st; e.t = d[7]; e.hang = d[8];
      if (d[9] > e.phase) { e.phase = d[9]; if (e === L.boss) { shake(0.8); SFX.play('aBoss'); } }
    }
    L.kills = m.k;
    if (m.to) L.turretsOff = true;
  }
  function applyMate(a) {
    const m = N.mate, p = G.p;
    m.nx = a[0]; m.ny = a[1]; m.face = a[2]; m.hp = a[3]; m.cur = a[5]; m.dashT = a[7] ? 0.2 : 0;
    if (Math.abs(m.nx - m.x) + Math.abs(m.ny - m.y) > 4) { m.x = m.nx; m.y = m.ny; }
    const down = !!a[4];
    if (down && !m.down) { msg('A társad elesett! Állj mellé, hogy felélesszd.'); SFX.play('deny'); }
    m.down = down; m.state = down ? 'dead' : 'idle';
    if (mateShots >= 0 && a[6] > mateShots) { flash(m.x + Math.cos(m.face) * 0.4, m.y + Math.sin(m.face) * 0.4, true, FX_COL['w' + m.cur] || FX_COL.w1); if (a[9]) sfxAt(a[9], m.x, m.y); }
    mateShots = a[6];
    if (a[8] > p.score) p.score = a[8]; // közös pontszám: a nagyobbik érvényes
  }
  const SHARED = { rifle: 2, plasma: 3, scatter: 4, rail: 5, flame: 6 };
  function recv(m) {
    lastRx = now();
    if (!m || !m.t) return;
    const L = G.L, p = G.p, live = N.on && G.state === 'play';
    switch (m.t) {
      case 'pi': send({ t: 'po', ts: m.ts }); break;
      case 'po': N.ping = N.ping ? N.ping * 0.7 + (now() - m.ts) * 0.3 : now() - m.ts; break;
      case 'hello':
        if (m.v !== VER) { ui('wait', 'A két játék verziója eltér. Frissítsétek mindketten az oldalt, és próbáljátok újra.'); break; }
        if (N.host) ui('ready', 'A társad csatlakozott. Indíthatod a kört.');
        else ui('wait', 'Csatlakozva. A házigazda indítja a kört.');
        SFX.play('key');
        break;
      case 'bye': closed(); break;
      case 'level':
        if (N.host) break;
        if (m.f || !G.rogue) rogueInit(m.seed);
        G.rogue.depth = m.depth; G.rogue.seed = m.seed;
        meReady = mateReady = false;
        rogueLevel();
        G.L.enemies.forEach((e, i) => { const s = m.es[i]; if (s) { e.elite = s[0] || undefined; e.hp = e.max = s[1]; } });
        levelStart();
        break;
      case 'ready': mateReady = true; if (N.host && meReady) launch(false); break;
      case 's': if (live && !N.host) { applyMate(m.p); applySnap(m); } break;
      case 'p': if (live && N.host) applyMate(m.p); break;
      case 'hit': { if (!live || !N.host) break; const e = L.enemies[m.i]; if (e) damageEnemy(e, m.d, m.s, true); break; }
      case 'dmg': if (live) damagePlayer(m.d, m.sx, m.sy); break;
      case 'pj': if (live) L.proj.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy, dmg: m.d, fp: !!m.fp, kind: m.k, life: 5, max: 5, big: false, gren: false, net: !!m.fp }); break;
      case 'ex': if (live) explode(m.x, m.y, m.r, m.d, m.pm * 0.5, true); break;
      case 'door': if (live) openDoor(m.i, !!m.bp, true); break;
      case 'term':
        if (!live || L.turretsOff) break;
        L.turretsOff = true; SFX.play('power'); msg('A társad kikapcsolta a tornyokat');
        for (const e of L.enemies) if (e.type === 'turret' && e.state !== 'dead') e.state = 'idle';
        break;
      case 'pick': {
        if (!live) break;
        const it = L.items.find(q => q.id === m.id);
        if (it) it.gone = true;
        if (m.ty === 'keyR' && !p.keyR) { p.keyR = true; msg('A társad megszerezte a piros kulcskártyát'); SFX.play('key'); }
        else if (m.ty === 'keyB' && !p.keyB) { p.keyB = true; msg('A társad megszerezte a kék kulcskártyát'); SFX.play('key'); }
        else if (SHARED[m.ty] && !p.weapons[SHARED[m.ty]]) { p.weapons[SHARED[m.ty]] = true; msg('A társad fegyvert talált – te is megkaptad: ' + WEAPONS[SHARED[m.ty]].name); SFX.play('weapon'); G.hudSig = null; }
        break;
      }
      case 'drop': if (live && !N.host) L.items.push({ type: m.ty, x: m.x, y: m.y, gone: false, fuse: -1, small: !!m.sm, id: m.id }); break;
      case 'rev': if (live && p.down) { p.down = false; p.hp = 40; p.hurtT = 0.2; SFX.play('power'); msg('A társad felélesztett!'); } break;
      case 'exit': if (live && N.host) { send({ t: 'done' }); finish(); } break;
      case 'done': if (N.on && !N.host) finish(); break;
      case 'over': if (N.on) gameOver(false); break;
      case 'pz': matePaused = !!m.on; hudNet(); break;
    }
  }
  return N;
})();
