/* Közlekedési figyelő – megjelenítés. Az adatokat a data/*.json fájlokból olvassa,
   amelyeket a GitHub Actions-ügynök frissít. Csak tényleges, forrással ellátott adatot rajzol. */
(function () {
  'use strict';
  const TZ = 'Europe/Budapest';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (iso, opts) => {
    if (!iso) return '–';
    const d = new Date(iso);
    if (isNaN(d)) return esc(iso);
    return new Intl.DateTimeFormat('hu-HU', Object.assign({ timeZone: TZ }, opts || { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })).format(d);
  };
  const fmtTime = (iso) => fmt(iso, { hour: '2-digit', minute: '2-digit' });
  const fmtDay = (isoDate, withWeekday) => {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const o = { timeZone: 'UTC', month: 'long', day: 'numeric' };
    if (withWeekday) o.weekday = 'long';
    return new Intl.DateTimeFormat('hu-HU', o).format(Date.UTC(y, m - 1, d));
  };
  const todayISO = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
  const ago = (iso) => {
    if (!iso) return '';
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 1) return 'most';
    if (min < 60) return `${min} perce`;
    const h = Math.floor(min / 60);
    if (h < 48) return `${h} órája`;
    return `${Math.floor(h / 24)} napja`;
  };
  const badge = (cls, text, title) => `<span class="badge ${cls}"${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</span>`;
  const PHASE = {
    'aktuális': ['b-now', 'Aktuális'], 'tervezett': ['b-plan', 'Tervezett'], 'lejárt': ['b-past', 'Lejárt'],
    'megtörtént': ['b-past', 'Megtörtént'], 'ismeretlen': ['b-snap', 'Időpont nem megállapítható']
  };
  const phaseBadge = (p) => badge(...(PHASE[p] || ['b-snap', p]));

  /* ---- adatcsoport-állapot ---- */
  function groupState(g) {
    if (!g) return { cls: 'b-err', text: 'Nem érhető el', level: 'none' };
    const age = g.last_success ? (Date.now() - new Date(g.last_success)) / 60000 : Infinity;
    if (!g.data) return { cls: 'b-err', text: 'Nem érhető el', level: 'none', detail: g.error };
    if (g.status === 'error') return { cls: 'b-warn', text: 'Elavult – forráshiba', level: 'stale', detail: g.error };
    if (age > (g.stale_after_min || 60)) return { cls: 'b-warn', text: 'Elavult', level: 'stale', detail: `Utolsó sikeres ellenőrzés ${ago(g.last_success)}` };
    return { cls: 'b-ok', text: 'Friss', level: 'ok' };
  }
  const stateBadge = (g) => { const s = groupState(g); return badge(s.cls, s.text, s.detail); };
  function metaLine(g, extra) {
    if (!g) return '<span>Adat nem érhető el.</span>';
    const src = (g.sources || []).filter((s) => s.url).map((s) => `<a href="${esc(s.url)}">${esc(s.name)}</a>`).join(', ');
    return [
      `<span><b>Forrás:</b> ${src || '–'}</span>`,
      `<span><b>Adat időpontja:</b> ${fmt(g.data_time)}</span>`,
      `<span><b>Utolsó sikeres ellenőrzés:</b> ${fmt(g.last_success)}${g.last_success ? ` (${ago(g.last_success)})` : ''}</span>`,
      g.status === 'error' ? `<span><b>Utolsó próbálkozás:</b> ${fmt(g.last_attempt)} – hiba: ${esc(g.error)}</span>` : '',
      extra || ''
    ].join('');
  }
  function unavailable(g, what) {
    const s = groupState(g);
    return `<div class="notice err" role="alert"><strong>${esc(what)} jelenleg nem érhető el.</strong> ${g && g.error ? esc(g.error) : ''} Ez nem jelenti azt, hogy nincs esemény vagy változás.</div>` + (s.level === 'none' ? '' : '');
  }
  function staleNote(g) {
    const s = groupState(g);
    if (s.level !== 'stale') return '';
    return `<div class="notice" role="status"><strong>Figyelem: elavult adat.</strong> Az alábbiak a legutóbbi sikeres ellenőrzés (${fmt(g.last_success)}) állapotát mutatják. ${g.error ? 'Hiba: ' + esc(g.error) : ''}</div>`;
  }

  /* ---- adatok betöltése ---- */
  async function loadJSON(path) {
    const r = await fetch(`${path}?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  let DASH = null, EDIT = null, EVENTS = null, GEOM = null, NOTIFY = null;

  async function init() {
    const res = await Promise.allSettled([loadJSON('data/dashboard.json'), loadJSON('data/editorial.json'), loadJSON('data/events.json'), loadJSON('data/hungaria.json'), loadJSON('data/cache/notify_state.json')]);
    DASH = res[0].status === 'fulfilled' ? res[0].value : null;
    EDIT = res[1].status === 'fulfilled' ? res[1].value : {};
    EVENTS = res[2].status === 'fulfilled' ? res[2].value : { events: [] };
    GEOM = res[3].status === 'fulfilled' ? res[3].value : null;
    NOTIFY = res[4].status === 'fulfilled' ? res[4].value : null;
    const G = (DASH && DASH.groups) || {};
    renderAgent(DASH);
    safe(() => renderWeatherFromAgent(G.weather));
    safe(() => renderHungaria(G.hungaria));
    safe(() => renderCameras(EDIT.cameras, G.cameras));
    safe(() => renderNotify(NOTIFY));
    safe(() => renderClosures(G.closures));
    safe(() => renderRail(EDIT.rail));
    safe(() => renderFlights(G.flights));
    safe(() => renderOverflights(G.overflights));
    safe(() => renderComparison(EDIT.comparison));
    safe(() => renderDanube(G.danube));
    safe(() => renderFeatured(G.featured, EDIT.featured));
    safe(() => renderNews(G.news));
    safe(() => renderMarkets(EDIT.markets));
    safe(() => renderSources(G));
    safe(() => renderEvents(EVENTS));
    liveWeather();
  }
  function safe(fn) { try { fn(); } catch (e) { console.error(e); } }

  /* ---- ügynök állapota ---- */
  function renderAgent(d) {
    const pill = $('agent-pill');
    if (!d) { pill.innerHTML = badge('b-err', 'Az adatfájl nem tölthető be'); return; }
    const age = (Date.now() - new Date(d.heartbeat_at || d.generated_at)) / 60000;
    const cls = age <= 45 ? 'b-ok' : age <= 180 ? 'b-warn' : 'b-err';
    const txt = age <= 45 ? 'Ügynök működik' : age <= 180 ? 'Ügynök késik' : 'Ügynök nem frissít';
    pill.innerHTML = `${badge(cls, txt)} <span class="muted small">utolsó adatírás: ${fmt(d.generated_at, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>`;
    $('agent-info').innerHTML = `Ügynök: ${esc(d.agent?.runner || '')}, verzió ${esc(d.agent?.version || '')}. Utolsó adatírás: ${fmt(d.generated_at)}. ${d.agent?.run_url ? `<a href="${esc(d.agent.run_url)}">A futás naplója</a>.` : ''} Az ütemezett futás célja 10 perc, de a GitHub nem garantálja a pontos időzítést.`;
  }

  /* ---- időjárás ---- */
  const WMO = { 0: 'Derült', 1: 'Többnyire derült', 2: 'Változóan felhős', 3: 'Borult', 45: 'Köd', 48: 'Zúzmarás köd', 51: 'Gyenge szitálás', 53: 'Szitálás', 55: 'Erős szitálás', 56: 'Ónos szitálás', 57: 'Erős ónos szitálás', 61: 'Gyenge eső', 63: 'Eső', 65: 'Erős eső', 66: 'Ónos eső', 67: 'Erős ónos eső', 71: 'Gyenge havazás', 73: 'Havazás', 75: 'Erős havazás', 77: 'Hószemcse', 80: 'Gyenge zápor', 81: 'Zápor', 82: 'Heves zápor', 85: 'Hózápor', 86: 'Erős hózápor', 95: 'Zivatar', 96: 'Zivatar jégesővel', 99: 'Erős zivatar jégesővel' };
  const windDir = (deg) => (deg == null ? '' : ['É', 'ÉK', 'K', 'DK', 'D', 'DNy', 'Ny', 'ÉNy'][Math.round(deg / 45) % 8]);
  let wxRenderedLive = false;

  function drawWeather(cur, hourly, mode, g) {
    const n = (v, u) => (typeof v === 'number' ? `${v.toLocaleString('hu-HU')} ${u}` : '–');
    $('wx-temp').textContent = typeof cur.temp === 'number' ? `${cur.temp.toLocaleString('hu-HU')} °C` : '–';
    $('wx-facts').innerHTML = `<dt>Állapot</dt><dd>${esc(cur.condition || WMO[cur.code] || '–')}</dd>
      <dt>Hőérzet</dt><dd>${n(cur.apparent, '°C')}</dd>
      <dt>Szél</dt><dd>${n(cur.wind, 'km/h')} ${esc(windDir(cur.wind_dir))}</dd>
      <dt>Széllökés</dt><dd>${n(cur.gusts, 'km/h')}</dd>`;
    const live = mode === 'live';
    $('wx-badges').innerHTML = (live ? badge('b-now', 'Aktuális – élő lekérdezés') : badge('b-snap', 'Ügynök pillanatképe')) + (g ? ' ' + stateBadge(g) : '');
    $('wx-note').textContent = `Modellalapú adat (Open-Meteo), nem állomási mérés. Adat időpontja: ${cur.time ? cur.time.replace('T', ' ') : '–'} (budapesti idő). ${live ? 'A böngésző most kérte le.' : 'Az élő lekérdezés nem sikerült, ezért az ügynök legutóbbi pillanatképét mutatjuk.'}`;
    $('wx-meta').innerHTML = live
      ? `<span><b>Forrás:</b> <a href="https://open-meteo.com/">Open-Meteo</a> (élő, böngészőből)</span><span><b>Adat időpontja:</b> ${esc(cur.time ? cur.time.replace('T', ' ') : '–')}</span><span><b>Lekérdezve:</b> ${fmt(new Date().toISOString())}</span>`
      : metaLine(g);
    $('ov-wx').textContent = typeof cur.temp === 'number' ? `${Math.round(cur.temp)} °C` : '–';
    $('ov-wx-d').textContent = `${cur.condition || WMO[cur.code] || ''} · hőérzet ${n(cur.apparent, '°C')} · szél ${n(cur.wind, 'km/h')}`;
    $('ov-wx-b').innerHTML = live ? badge('b-now', 'Élő') : badge('b-snap', 'Pillanatkép');
    drawForecast(hourly, cur.time, live ? null : g);
  }

  function drawForecast(hours, curTime, g) {
    const box = $('fc-chart');
    const pts = (hours || []).filter((h) => typeof h.temp === 'number').slice(0, 12);
    if (pts.length < 2) { box.innerHTML = '<p class="muted">Az előrejelzés jelenleg nem érhető el.</p>'; box.setAttribute('aria-label', 'Előrejelzés nem érhető el'); return; }
    const W = 760, H = 230, L = 40, R = 16, T = 30, B = 175;
    let min = Math.min(...pts.map((p) => p.temp)), max = Math.max(...pts.map((p) => p.temp));
    if (max - min < 3) { const m = (max + min) / 2; min = m - 1.5; max = m + 1.5; }
    const x = (i) => L + (i * (W - L - R)) / (pts.length - 1);
    const y = (v) => B - ((v - min) / (max - min)) * (B - T);
    let svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`;
    [min, (min + max) / 2, max].forEach((v) => { svg += `<line class="c-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="c-axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}°</text>`; });
    pts.forEach((p, i) => {
      if (typeof p.precip_prob === 'number' && p.precip_prob > 0) {
        const bh = (p.precip_prob / 100) * 30;
        svg += `<rect x="${x(i) - 9}" y="${B + 32 - bh}" width="18" height="${bh}" fill="#3e7fb1" opacity=".75"/>`;
      }
    });
    svg += `<polyline class="c-line" points="${pts.map((p, i) => `${x(i)},${y(p.temp)}`).join(' ')}"/>`;
    pts.forEach((p, i) => {
      svg += `<circle class="c-pt" cx="${x(i)}" cy="${y(p.temp)}" r="4"/><text class="c-val" x="${x(i)}" y="${y(p.temp) - 10}" text-anchor="middle">${p.temp.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}°</text>`;
      svg += `<text class="c-axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.time.slice(11, 16))}</text>`;
    });
    svg += `<text class="c-axis" x="${W - R}" y="${B + 14}" text-anchor="end">kék oszlop: csapadék valószínűsége</text></svg>`;
    box.innerHTML = svg;
    box.setAttribute('aria-label', `Budapest óránkénti hőmérséklet-előrejelzése: ${pts.map((p) => `${p.time.slice(11, 16)}: ${p.temp} fok${typeof p.precip_prob === 'number' ? `, csapadék esélye ${p.precip_prob}%` : ''}`).join('; ')}`);
    $('fc-table').innerHTML = `<table><caption class="sr-only">Óránkénti előrejelzés</caption><thead><tr><th>Időpont</th><th class="num">Hőmérséklet</th><th class="num">Csapadék valószínűsége</th></tr></thead><tbody>${pts.map((p) => `<tr><td>${esc(p.time.replace('T', ' '))}</td><td class="num">${p.temp} °C</td><td class="num">${typeof p.precip_prob === 'number' ? p.precip_prob + ' %' : '–'}</td></tr>`).join('')}</tbody></table>`;
    $('fc-meta').innerHTML = g ? metaLine(g) : `<span><b>Forrás:</b> <a href="https://open-meteo.com/">Open-Meteo</a> előrejelző modell</span><span><b>Kiindulási időpont:</b> ${esc((curTime || '').replace('T', ' '))}</span>`;
  }

  function renderWeatherFromAgent(g) {
    if (wxRenderedLive) return;
    if (g && g.data) drawWeather(g.data.current, g.data.hourly, 'agent', g);
  }

  async function liveWeather() {
    try {
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,precipitation_probability&forecast_hours=14&timezone=Europe%2FBudapest';
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      const c = j.current;
      if (!c || typeof c.temperature_2m !== 'number' || !c.time) throw new Error('Hiányos adat');
      const hours = (j.hourly?.time || []).map((t, i) => ({ time: t, temp: j.hourly.temperature_2m[i], precip_prob: j.hourly.precipitation_probability?.[i] })).filter((h) => h.time >= c.time.slice(0, 13));
      wxRenderedLive = true;
      drawWeather({ time: c.time, temp: c.temperature_2m, apparent: c.apparent_temperature, code: c.weather_code, condition: WMO[c.weather_code], wind: c.wind_speed_10m, wind_dir: c.wind_direction_10m, gusts: c.wind_gusts_10m }, hours, 'live', null);
    } catch (e) {
      const g = DASH?.groups?.weather;
      if (g && g.data) { drawWeather(g.data.current, g.data.hourly, 'agent', g); return; }
      $('wx-temp').textContent = '–';
      $('wx-facts').innerHTML = '';
      $('wx-badges').innerHTML = badge('b-err', 'Nem érhető el');
      $('wx-note').innerHTML = `<span role="alert">Az időjárási adat jelenleg nem érhető el (${esc(e.message)}). Nézd meg a <a href="https://www.met.hu/">HungaroMet</a> oldalát.</span>`;
      $('fc-chart').innerHTML = '<p class="muted">Az előrejelzés jelenleg nem érhető el.</p>';
      $('ov-wx').textContent = '–'; $('ov-wx-d').textContent = 'Időjárás nem érhető el'; $('ov-wx-b').innerHTML = badge('b-err', 'Hiba');
    }
  }

  /* ---- Hungária körút ---- */
  function renderHungaria(g) {
    $('hu-badges').innerHTML = stateBadge(g);
    $('hu-meta').innerHTML = metaLine(g, g?.data ? `<span><b>Ellenőrzött források:</b> ${esc((g.data.checked_sources || []).join(', '))}</span>` : '');
    if (!g || !g.data) { $('hu-body').innerHTML = unavailable(g, 'A Hungária körúti hírfigyelés'); setOv('hu', 'Nem érhető el', '', badge('b-err', 'Hiba')); return; }
    const d = g.data, items = d.items || [];
    let h = staleNote(g);
    if (d.partial_errors?.length) h += `<p class="small muted">Részleges forráshiba: ${esc(d.partial_errors.join(' · '))}</p>`;
    if (!items.length) {
      h += `<div class="empty"><strong>Az elmúlt ${d.window_hours} órában az ellenőrzött forrásokban nem jelent meg Hungária körúti baleset vagy korlátozás.</strong><br>${esc(d.note)}</div>`;
      setOv('hu', 'Nincs friss közlemény', 'Az ellenőrzött forrásokban – ez nem garancia', stateBadge(g));
    } else {
      h += '<ul class="items">' + items.map((i) => `<li class="item${i.severity === 'súlyos' ? ' severe' : ''}">
        <div class="badges">${phaseBadge(i.timing.phase)}${i.severity === 'súlyos' ? badge('b-alert', 'Súlyos esemény') : ''}${badge('b-snap', i.kind)}</div>
        <h4><a href="${esc(i.url)}">${esc(i.title)}</a></h4>
        <div class="when">Közzétéve: ${fmt(i.published)}${i.timing.start ? ` · érintett nap(ok): ${(i.timing.dates || [i.timing.start]).map((d) => fmtDay(d)).join(', ')}` : ''}</div>
        <p><strong>Hely:</strong> ${esc(i.location)}</p>
        <p><strong>Ismert részletek:</strong> ${esc(i.summary)}</p>
        <div class="src">Forrás: ${esc(i.source)}</div></li>`).join('') + '</ul>';
      const sev = items.filter((i) => i.severity === 'súlyos').length;
      setOv('hu', `${items.length} közlemény`, sev ? `${sev} súlyosnak jelölt esemény` : 'Részletek a közút szekcióban', sev ? badge('b-alert', 'Súlyos') : stateBadge(g));
    }
    h += `<p class="small muted">${esc(d.note)}</p>`;
    $('hu-body').innerHTML = h;
  }
  function setOv(k, v, d, b) { $(`ov-${k}`).textContent = v; $(`ov-${k}-d`).textContent = d; $(`ov-${k}-b`).innerHTML = b || ''; }

  function renderCameras(c, g) {
    const d = g && g.data;
    if (!d) {
      $('cam-badges').innerHTML = badge('b-err', 'Nem érhető el');
      $('cam-body').innerHTML = c ? `<p><strong>${esc(c.summary)}</strong></p><ul>${(c.details || []).map((x) => `<li class="muted">${esc(x)}</li>`).join('')}</ul><div class="meta"><span><b>Kézi vizsgálat:</b> ${esc(c.checked_at)}</span></div>` : '<p class="muted">Nincs adat.</p>';
      return;
    }
    const w = d.windy || {}, cams = w.cameras || [];
    $('cam-badges').innerHTML = cams.length ? stateBadge(g) : badge('b-err', 'Nincs elérhető kamerakép');
    let h = staleNote(g);
    if (cams.length) {
      h += `<ul class="items">${cams.map((k) => `<li class="item"><div class="badges">${badge('b-snap', 'Kamerakép – pillanatkép')}</div><h4><a href="${esc(k.detail_url)}">${esc(k.title || 'Windy kamera ' + k.id)}</a></h4>
        ${k.preview ? `<img src="${esc(k.preview)}" alt="Kamerakép: ${esc(k.title || '')}. A kép tartalmát nem értelmezzük." loading="lazy" style="max-width:100%;border-radius:10px" onerror="this.replaceWith(Object.assign(document.createElement('p'),{className:'small muted',textContent:'A képlink lejárt – nyisd meg a kamera Windy-oldalát.'}))">` : ''}
        <div class="src">A körúttól ${k.distance_m} m · kép frissítése: ${fmt(k.last_updated)} · forrás: Windy Webcams</div></li>`).join('')}</ul>`;
    } else {
      h += `<p><strong>A Hungária körúttól ${d.band_m} m-en belül jelenleg nincs gépileg elérhető, engedélyezett kamerakép.</strong></p>`;
    }
    h += '<ul>';
    h += `<li class="muted small">Windy Webcams API: ${w.configured ? (w.error ? 'hiba – ' + esc(w.error) : `${w.total_nearby ?? 0} kamera a környéken, ebből ${cams.length} a körút mentén`) : 'nincs beállítva (WINDY_API_KEY titok hiányzik)'}.</li>`;
    (d.probes || []).forEach((p) => { h += `<li class="muted small">${esc(p.name)}: ${esc(p.result)} (${esc(p.via || '')}).</li>`; });
    h += '</ul>' + `<p class="small muted">${esc(d.note)}</p>`;
    $('cam-body').innerHTML = h + `<div class="meta">${metaLine(g)}</div>`;
  }

  function renderNotify(st) {
    const log = (st && st.log) || [];
    const el = $('notify-status');
    if (!log.length) { el.innerHTML = `${badge('b-snap', 'Még nem küldött értesítést')} Az értesítő minden futásban fut; kiemelt eseménynél GitHub-issue-t nyit (és ha be van állítva, ntfy push-t küld).`; return; }
    el.innerHTML = '<ul class="small">' + log.slice(0, 5).map((r) => `<li>${fmt(r.time)} – ${esc(r.title)}: ${Object.entries(r.channels).map(([k, v]) => `${esc(k)}: ${/^https?:/.test(v) ? `<a href="${esc(v)}">${esc(v.replace(/^https:\/\/github.com\//, ''))}</a>` : esc(v)}`).join(' · ')}</li>`).join('') + '</ul><p class="small muted">A küldés sikere itt látszik; a kézbesítést (e-mail, telefon) csak a címzett tudja megerősíteni.</p>';
  }

  /* ---- lezárások ---- */
  let closuresPhase = 'aktuális';
  function renderClosures(g) {
    $('cl-badges').innerHTML = stateBadge(g);
    $('cl-meta').innerHTML = metaLine(g, g?.data ? `<span><b>Ellenőrzött források:</b> ${esc((g.data.checked_sources || []).join(', '))}</span>` : '');
    if (!g || !g.data) { $('cl-list').innerHTML = unavailable(g, 'A lezárások figyelése'); setOv('cl', '–', 'Nem érhető el', badge('b-err', 'Hiba')); return; }
    const items = g.data.items || [];
    const today = todayISO();
    // a kliens is újraértékeli az időszakot, ha az ügynök régen futott
    items.forEach((i) => {
      const t = i.timing; if (!t.start) return;
      if (t.end < today) t.phase = 'lejárt';
      else if (t.start <= today) t.phase = (t.discrete && !(t.dates || []).includes(today)) ? 'tervezett' : 'aktuális';
    });
    const counts = items.reduce((a, i) => (a[i.timing.phase] = (a[i.timing.phase] || 0) + 1, a), {});
    document.querySelectorAll('#rendezvenyek .tabs button').forEach((b) => {
      const p = b.dataset.phase;
      b.textContent = `${b.textContent.replace(/\s*\(\d+\)$/, '')} (${counts[p] || 0})`;
      b.onclick = () => { closuresPhase = p; document.querySelectorAll('#rendezvenyek .tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b))); draw(); };
      b.onkeydown = (e) => {
        if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const all = [...document.querySelectorAll('#rendezvenyek .tabs button')]; const i = all.indexOf(b);
        const n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; n.focus(); n.click();
      };
    });
    function draw() {
      const list = items.filter((i) => i.timing.phase === closuresPhase);
      let h = staleNote(g);
      if (g.data.partial_errors?.length) h += `<p class="small muted">Részleges forráshiba: ${esc(g.data.partial_errors.join(' · '))}</p>`;
      if (!list.length) h += `<div class="empty">Ebben a nézetben nincs tétel az ellenőrzött forrásokban.</div>`;
      else h += '<ul class="items">' + list.map((i) => {
        const days = i.timing.discrete ? (i.timing.dates || []).map((d) => fmtDay(d)).join(', ') : (i.timing.start ? (i.timing.start === i.timing.end ? fmtDay(i.timing.start, true) : `${fmtDay(i.timing.start)} – ${fmtDay(i.timing.end)}`) : 'a közlemény alapján nem megállapítható');
        return `<li class="item"><div class="badges">${phaseBadge(i.timing.phase)}${badge('b-snap', i.category)}</div>
          <h4><a href="${esc(i.url)}">${esc(i.title)}</a></h4>
          <div class="when">Érintett időszak: ${esc(days)}</div>
          ${i.summary ? `<p>${esc(i.summary)}</p>` : ''}
          ${i.details && i.details.length > (i.summary || '').length + 20 ? `<details><summary class="small">Érintett helyek a közleményből</summary><p class="small">${esc(i.details)}</p></details>` : ''}
          <div class="src">Forrás: ${esc(i.source)} · közzétéve: ${fmt(i.published)}</div></li>`;
      }).join('') + '</ul>';
      $('cl-list').innerHTML = h;
    }
    draw();
    $('cl-note').textContent = g.data.note || '';
    setOv('cl', `${counts['aktuális'] || 0} aktuális`, `${counts['tervezett'] || 0} tervezett · ${counts['lejárt'] || 0} nemrég lejárt`, stateBadge(g));
  }

  /* ---- vasút, összevetés ---- */
  function renderRail(r) {
    if (!r) return;
    $('rail-badges').innerHTML = badge('b-err', 'Nincs ellenőrizhető adatforrás');
    $('rail-body').innerHTML = `<p><strong>${esc(r.summary)}</strong></p><ul>${(r.details || []).map((x) => `<li class="muted">${esc(x)}</li>`).join('')}</ul>
      <p>Élő információ: ${(r.links || []).map((l) => `<a href="${esc(l.url)}">${esc(l.name)}</a>`).join(' · ')}</p>
      <div class="meta"><span><b>Vizsgálat időpontja:</b> ${esc(r.checked_at)}</span></div>`;
  }
  function renderComparison(c) {
    if (!c) return;
    $('cmp-body').innerHTML = `<p><strong>${esc(c.summary)}</strong> ${esc(c.details)}</p>`;
  }

  /* ---- járatok ---- */
  function renderFlights(g) {
    $('fl-badges').innerHTML = stateBadge(g);
    $('fl-meta').innerHTML = metaLine(g);
    if (!g || !g.data) { $('fl-table').innerHTML = unavailable(g, 'A járatadat'); $('fl-chart').style.display = 'none'; setOv('fl', '–', 'Nem érhető el', badge('b-err', 'Hiba')); return; }
    const d = g.data, rows = d.delayed || [];
    $('fl-summary').innerHTML = `${staleNote(g)}Vizsgált kör: a Budapest Airport listáján szereplő Wizz Air- és Ryanair-járatok (induló és érkező), menetrendi idő ${fmt(d.window.from, { hour: '2-digit', minute: '2-digit' })} és ${fmt(d.window.to, { hour: '2-digit', minute: '2-digit' })} között – Wizz Air: ${d.counts['Wizz Air']} járat, Ryanair: ${d.counts['Ryanair']} járat. Ebből legalább ${d.threshold_min} perccel késik vagy késett: <strong>${rows.length}</strong>.`;
    if (!rows.length) {
      $('fl-chart').style.display = 'none';
      $('fl-table').innerHTML = '<div class="empty">A vizsgált ablakban nincs legalább 30 perces késés a forrás szerint.</div>';
    } else {
      const top = rows.slice(0, 15), W = 760, rowH = 24, L = 120, H = top.length * rowH + 30, maxD = Math.max(...top.map((r) => r.delay_min), 60);
      let svg = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`;
      top.forEach((r, i) => {
        const y = 10 + i * rowH, w = (r.delay_min / maxD) * (W - L - 70);
        svg += `<text class="c-axis" x="${L - 8}" y="${y + 15}" text-anchor="end">${esc(r.flight)}</text><rect class="${r.time_kind === 'tényleges' ? 'c-bar' : 'c-bar2'}" x="${L}" y="${y + 3}" width="${w}" height="16" rx="3"/><text class="c-barlbl" x="${L + w + 6}" y="${y + 15}">${r.delay_min} perc</text>`;
      });
      svg += `<text class="c-axis" x="${L}" y="${H - 4}">kék: tényleges (felszállt/leszállt) · narancs: várható késés</text></svg>`;
      $('fl-chart').style.display = '';
      $('fl-chart').innerHTML = svg;
      $('fl-chart').setAttribute('aria-label', `Késések percben: ${top.map((r) => `${r.flight} ${r.delay_min} perc (${r.time_kind})`).join('; ')}. A részletek az alábbi táblázatban.`);
      $('fl-table').innerHTML = `<table><caption class="sr-only">Legalább 30 perccel késő Wizz Air- és Ryanair-járatok</caption><thead><tr><th>Járat</th><th>Légitársaság</th><th>Útvonal</th><th>Menetrend szerint</th><th>Várható / tényleges</th><th class="num">Késés</th><th>Státusz</th></tr></thead><tbody>${rows.map((r) => `<tr><td><a href="${esc(r.url)}">${esc(r.flight)}</a></td><td>${esc(r.carrier)}</td><td>${esc(r.route)}</td><td>${fmt(r.scheduled, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td><td>${fmtTime(r.time)} <span class="small muted">(${esc(r.time_kind)})</span></td><td class="num">${r.delay_min} perc</td><td>${esc(r.status)}<br><span class="small muted">forrás frissítése: ${esc(r.source_updated || '–')}</span></td></tr>`).join('')}</tbody></table>`;
    }
    if (d.cancelled?.length) $('fl-table').insertAdjacentHTML('beforeend', `<p class="small"><strong>Törölt járatok a vizsgált ablakban:</strong> ${d.cancelled.map((c) => `<a href="${esc(c.url)}">${esc(c.flight)}</a> (${esc(c.route)}, ${fmtTime(c.scheduled)})`).join(', ')}</p>`);
    $('fl-note').textContent = d.note || '';
    setOv('fl', String(rows.length), `Wizz Air/Ryanair, BUD, ${fmtTime(d.window.from)}–${fmtTime(d.window.to)} menetrendi ablak`, stateBadge(g));
  }

  /* ---- átrepülések + térkép ---- */
  let roadMap = null;
  function renderOverflights(g) {
    $('ovf-badges').innerHTML = stateBadge(g);
    $('ovf-meta').innerHTML = metaLine(g, '<span><b>Útgeometria:</b> © OpenStreetMap közreműködők</span>');
    const d = g?.data;
    let h = '';
    if (!d) h = unavailable(g, 'A repüléskövető ellenőrzés');
    else {
      h += staleNote(g);
      const s = d.snapshot;
      h += `<h4>Legutóbbi pillanatkép ${badge('b-snap', 'Pillanatkép')}</h4><p class="small">${fmt(s.time)} – a ${s.radius_nm} tengeri mérföldes körzetben ${s.aircraft_in_radius} légijármű adata volt elérhető (${esc(s.source)}); ebből a körút tengelyétől ${d.threshold_m} m-en belül: <strong>${s.hits.length}</strong>.</p>`;
      const hist = d.history || [];
      h += `<h4 style="margin-top:12px">Észlelt átrepülések az elmúlt 24 órában ${badge('b-past', 'Korábbi pillanatképek')}</h4>`;
      if (!hist.length) h += '<div class="empty">A mintavételek pillanatában nem volt gép a körút felett. Ez nem zárja ki, hogy két mintavétel között gép repült át.</div>';
      else h += `<div class="table-scroll"><table><thead><tr><th>Időpont</th><th>Hívójel / lajstrom</th><th class="num">Magasság</th><th class="num">Távolság</th><th class="num">Pozíció bizonytalansága</th></tr></thead><tbody>${hist.map((x) => `<tr><td>${fmt(x.observed, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td>${esc(x.callsign || '–')} ${x.reg ? '/ ' + esc(x.reg) : ''} ${x.type ? `<span class="small muted">(${esc(x.type)})</span>` : ''}</td><td class="num">${x.alt_m != null ? x.alt_m.toLocaleString('hu-HU') + ' m' : '–'}</td><td class="num">${x.distance_m} m</td><td class="num">${x.position_uncertainty_m != null ? '±' + x.position_uncertainty_m + ' m' : 'ismeretlen'}${x.mlat ? ' (MLAT)' : ''}</td></tr>`).join('')}</tbody></table></div>`;
      $('ovf-note').textContent = d.note || '';
    }
    $('ovf-body').innerHTML = h;
    drawRoadMap(d);
  }
  function drawRoadMap(d) {
    const st = $('road-map-status');
    if (!window.L) { st.textContent = 'A térkép nem érhető el (a térképkönyvtár nem töltődött be).'; return; }
    if (roadMap) { roadMap.remove(); roadMap = null; }
    try {
      roadMap = L.map('road-map', { scrollWheelZoom: false }).setView([47.508, 19.103], 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap közreműködők</a>' }).addTo(roadMap);
      const parts = [];
      if (GEOM && GEOM.lines) {
        const lines = L.polyline(GEOM.lines, { color: '#d9480f', weight: 5, opacity: .85 }).addTo(roadMap).bindTooltip('Hungária körút');
        roadMap.fitBounds(lines.getBounds(), { padding: [20, 20] });
        parts.push('narancs vonal: Hungária körút (OpenStreetMap)');
      } else parts.push('a körút nyomvonala még nem töltődött le');
      (d?.history || []).forEach((x) => {
        const unc = x.position_uncertainty_m || 300;
        L.circle([x.lat, x.lon], { radius: unc, color: '#1c7ed6', weight: 1, fillOpacity: .15 }).addTo(roadMap);
        L.circleMarker([x.lat, x.lon], { radius: 6, color: '#0b3d91', fillColor: '#4dabf7', fillOpacity: .95, keyboard: true })
          .addTo(roadMap).bindPopup(`<strong>${esc(x.callsign || x.reg || x.hex)}</strong><br>${fmt(x.observed)}<br>${x.alt_m != null ? x.alt_m + ' m magasság' : ''}<br>bizonytalanság: ${x.position_uncertainty_m ? '±' + x.position_uncertainty_m + ' m' : 'ismeretlen'}`);
      });
      if (d?.history?.length) parts.push(`kék pontok: ${d.history.length} észlelés (a kör a pozíció bizonytalansága)`);
      st.textContent = 'Jelmagyarázat: ' + parts.join('; ') + '. Görgetéses nagyításhoz kattints a térképre.';
      roadMap.on('focus click', () => roadMap.scrollWheelZoom.enable());
    } catch (e) { st.textContent = 'A térkép nem jeleníthető meg.'; }
  }

  /* ---- hajózás ---- */
  function renderDanube(g) {
    $('dn-badges').innerHTML = stateBadge(g);
    $('dn-meta').innerHTML = metaLine(g, g?.data ? `<span><b>Feldolgozott hirdetmények:</b> ${g.data.parsed_total}</span>` : '');
    if (!g || !g.data) { $('dn-body').innerHTML = unavailable(g, 'A PannonRIS-hirdetmények figyelése'); return; }
    const items = g.data.items || [];
    const card = (i) => {
      const loc = i.fkm_title?.length ? `${i.fkm_title.map((v) => v.toLocaleString('hu-HU')).join(' – ')} fkm (a cím szerint)` : (i.fkm_text?.length ? `${Math.min(...i.fkm_text).toLocaleString('hu-HU')}–${Math.max(...i.fkm_text).toLocaleString('hu-HU')} fkm (a hirdetmény szövege szerint)` : 'a címben megnevezett helyszín');
      const ver = i.text_checked ? (i.location_verified ? badge('b-ok', 'Hely a szövegben ellenőrizve') : badge('b-warn', 'Cím és szöveg eltér')) : badge('b-snap', 'Szöveg nem ellenőrzött');
      return `<li class="item"><div class="badges">${phaseBadge(i.phase)}${badge(i.category.startsWith('korl') ? 'b-warn' : 'b-snap', i.category)}${ver}</div>
        <h4><a href="${esc(i.url)}">${esc(i.title)}</a></h4>
        <div class="when">Érvényes: ${fmt(i.valid_from)} – ${fmt(i.valid_to)}</div>
        <p><strong>Hely:</strong> ${esc(loc)} · ${esc(i.river)} · tárgy: ${esc(i.subject || '–')}</p>
        ${i.excerpt ? `<details><summary class="small">Részlet a hirdetmény szövegéből</summary><p class="small">${esc(i.excerpt)}</p></details>` : ''}
        <div class="src">PannonRIS ${esc(i.type)} ${esc(i.number)} · közzétéve: ${fmt(i.published)}</div></li>`;
    };
    const by = (r, onlyDisrupt) => items.filter((i) => i.region === r && (!onlyDisrupt || i.category.startsWith('korl')));
    const bud = by('budapest'), paks = by('paks'), other = items.filter((i) => ['egyéb', 'ismeretlen'].includes(i.region) && i.category.startsWith('korl'));
    let h = staleNote(g);
    h += `<h3 class="region-title">Budapesti Duna-szakasz és mellékágak ${badge('b-snap', `kb. ${g.data.budapest_fkm.join('–')} fkm`)}</h3>`;
    h += bud.length ? `<ul class="items">${bud.map(card).join('')}</ul>` : '<div class="empty">Nincs érvényes, budapesti szakaszt érintő hirdetmény a PannonRIS listáján.</div>';
    h += `<h3 class="region-title">Paks térsége (nem Budapest!) ${badge('b-snap', 'kb. 1516–1545 fkm')}</h3>`;
    if (g.data.paks_note) h += `<div class="notice">PannonRIS Paks-oldal: ${esc(g.data.paks_note)}</div>`;
    h += paks.length ? `<ul class="items">${paks.map(card).join('')}</ul>` : '<div class="empty">Nincs érvényes Paks térségi hirdetmény.</div>';
    h += `<details style="margin-top:14px"><summary>Más Duna-szakaszok korlátozásai (${other.length})</summary><ul class="items" style="margin-top:10px">${other.map(card).join('')}</ul></details>`;
    $('dn-body').innerHTML = h;
    $('dn-note').textContent = g.data.note || '';
  }

  /* ---- hírek ---- */
  function renderFeatured(g, f) {
    const data = g?.data || f;
    if (!data) { $('ft-body').innerHTML = '<p class="muted">Nincs kiemelt hír.</p>'; return; }
    $('ft-badges').innerHTML = g ? (g.status === 'ok' ? badge('b-ok', 'Forráslink elérhető') : badge('b-warn', 'Forráslink nem ellenőrizhető')) : '';
    const age = (Date.now() - new Date(data.published)) / 86400000;
    $('ft-body').innerHTML = `<h3><a href="${esc(data.url)}">${esc(data.title)}</a></h3><p>${esc(data.summary)}</p>
      <p class="small muted">${esc(data.selection_note || '')}${age > 3 ? ' Régebbi szerkesztői választás – azóta lehetnek fontosabb fejlemények.' : ''}</p>`;
    $('ft-meta').innerHTML = `<span><b>Forrás:</b> <a href="${esc(data.url)}">${esc(data.source_name)}</a></span><span><b>Közzétéve:</b> ${fmt(data.published)}</span><span><b>Kiválasztva:</b> ${fmt(data.selected_at)}</span>${g?.last_success ? `<span><b>Link utoljára ellenőrizve:</b> ${fmt(g.last_success)}</span>` : ''}`;
    setOv('news', data.title, `${data.source_name} · ${fmt(data.published, { month: 'short', day: 'numeric' })}`, badge('b-snap', 'Szerkesztői választás'));
  }
  function renderNews(g) {
    $('hl-badges').innerHTML = stateBadge(g);
    $('hl-meta').innerHTML = metaLine(g);
    if (!g || !g.data) { $('hl-list').innerHTML = `<li>${unavailable(g, 'A hírcsatorna')}</li>`; return; }
    $('hl-list').innerHTML = (g.data.items || []).map((i) => `<li><time datetime="${esc(i.published)}">${fmt(i.published)}</time><a href="${esc(i.url)}">${esc(i.title)}</a></li>`).join('');
    $('hl-note').textContent = g.data.note || '';
  }

  /* ---- vásárok ---- */
  let marketMap = null;
  function renderMarkets(m) {
    if (!m) return;
    const today = todayISO();
    const items = (m.items || []).map((x) => Object.assign({}, x, { state: x.end < today ? 'lejárt' : x.start > today ? 'hamarosan' : 'nyitva' }));
    const stBadge = (s) => s === 'nyitva' ? badge('b-now', 'Aktuális – nyitvatartási időszakban') : s === 'lejárt' ? badge('b-past', 'Lejárt – véget ért') : badge('b-plan', 'Hamarosan nyit');
    $('mk-list').innerHTML = items.map((x) => `<div class="market${x.state === 'lejárt' ? ' expired' : ''}"><div class="badges">${stBadge(x.state)}</div><h3>${esc(x.name)}</h3>
      <p class="small">${esc(x.place)} · ${fmtDay(x.start)} – ${fmtDay(x.end)}</p><p class="small muted">${esc(x.hours)}</p>
      <p class="links"><a href="https://www.openstreetmap.org/?mlat=${x.lat}&amp;mlon=${x.lon}#map=17/${x.lat}/${x.lon}">Helyszín a térképen</a><a href="${esc(x.organizer_url)}">Szervező / nyitvatartás</a></p>
      <p class="small muted">Időpont forrása: ${esc(x.date_source)}</p></div>`).join('');
    const open = items.filter((x) => x.state === 'nyitva').length;
    $('mk-badges').innerHTML = badge(open ? 'b-now' : 'b-past', `${open} vásár nyitva`);
    $('mk-note').textContent = `${m.note || ''} Ellenőrizve: ${m.checked_at}.`;
    const st = $('market-map-status');
    if (!window.L) { st.textContent = 'A térkép nem érhető el. A listában lévő helyszínlinkekkel külön térképen nézheted meg a vásárokat.'; return; }
    if (marketMap) return;
    try {
      const map = marketMap = L.map('market-map', { scrollWheelZoom: false }).setView([47.512, 19.05], 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap közreműködők</a>' }).addTo(map);
      const group = [];
      items.forEach((x) => {
        const mk = L.marker([x.lat, x.lon], { title: x.name, alt: x.name, keyboard: true, opacity: x.state === 'lejárt' ? 0.5 : 1 })
          .addTo(map).bindPopup(`<strong>${esc(x.name)}</strong><br>${esc(x.place)}<br>${x.state === 'lejárt' ? 'Véget ért' : `${fmtDay(x.start)} – ${fmtDay(x.end)}`}<br><a href="${esc(x.organizer_url)}">Szervező oldala</a>`);
        group.push(mk);
      });
      if (group.length) map.fitBounds(L.featureGroup(group).getBounds(), { padding: [30, 30], maxZoom: 14 });
      map.on('focus click', () => map.scrollWheelZoom.enable());
      st.textContent = 'Kattints (vagy Tab + Enter) egy jelölőre a vásár nevéhez. A halványabb jelölő lejárt vásárt jelöl.';
    } catch (e) { st.textContent = 'A térkép nem érhető el. A listában lévő helyszínlinkekkel külön térképen nézheted meg a vásárokat.'; }
  }

  /* ---- források állapota, eseménynapló ---- */
  function renderSources(G) {
    const order = ['weather', 'hungaria', 'closures', 'danube', 'flights', 'overflights', 'cameras', 'news', 'featured'];
    const rows = order.map((k) => G[k] ? `<tr><td>${esc(G[k].title)}</td><td>${stateBadge(G[k])}</td><td>${(G[k].sources || []).filter((s) => s.url).map((s) => `<a href="${esc(s.url)}">${esc(s.name)}</a>`).join(', ')}</td><td>${fmt(G[k].data_time)}</td><td>${fmt(G[k].last_success)}</td><td class="small">${G[k].status === 'error' ? esc(G[k].error) : ''}</td></tr>` : '').join('');
    const extra = `<tr><td>MÁV/GYSEV késések</td><td>${badge('b-err', 'Nincs forrás')}</td><td colspan="4" class="small">Nincs nyilvánosan dokumentált, engedélyezett adatforrás – lásd a Vasút szekciót.</td></tr>
      <tr><td>Értesítések</td><td>${badge('b-snap', NOTIFY && NOTIFY.log && NOTIFY.log.length ? 'Küldés naplózva' : 'Még nem küldött')}</td><td colspan="4" class="small">GitHub-issue kiemelt eseménynél; ntfy push, ha a NTFY_TOPIC titok be van állítva. Lásd az Eseménynapló alatt.</td></tr>`;
    $('src-table').innerHTML = `<table><thead><tr><th>Adatcsoport</th><th>Állapot</th><th>Forrás</th><th>Adat időpontja</th><th>Utolsó sikeres ellenőrzés</th><th>Hiba</th></tr></thead><tbody>${rows}${extra}</tbody></table>`;
  }
  function renderEvents(e) {
    const list = (e && e.events) || [];
    $('ev-list').innerHTML = list.length ? list.slice(0, 40).map((x) => `<li><time datetime="${esc(x.time)}">${fmt(x.time)}</time><span>${x.level === 'alert' ? badge('b-alert', 'Kiemelt') + ' ' : x.level === 'warn' ? badge('b-warn', 'Forráshiba') + ' ' : ''}${x.url ? `<a href="${esc(x.url)}">${esc(x.text)}</a>` : esc(x.text)}</span></li>`).join('') : '<li class="muted">Még nincs rögzített esemény (az első futás csak alapállapotot rögzít).</li>';
  }

  document.addEventListener('DOMContentLoaded', init);
  // a megnyitva hagyott oldal 10 percenként csendben újraolvassa az adatfájlokat
  setInterval(() => { if (document.visibilityState === 'visible') init(); }, 10 * 60 * 1000);
})();
