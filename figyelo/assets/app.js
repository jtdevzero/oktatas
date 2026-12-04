/* Budapesti közlekedési figyelő – megjelenítés. Az ügynök ezt a fájlt nem írja. */
(() => {
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Budapest';
const fmtDT = new Intl.DateTimeFormat('hu-HU', { timeZone: TZ, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtD = new Intl.DateTimeFormat('hu-HU', { timeZone: TZ, year: 'numeric', month: 'short', day: 'numeric' });
const fmtT = new Intl.DateTimeFormat('hu-HU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dt = (s) => (s ? fmtDT.format(new Date(s)) : 'nem ismert');
const day = (s) => (s ? fmtD.format(new Date(s + 'T12:00:00')) : '');
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
const ageMin = (s) => (s ? (Date.now() - new Date(s).getTime()) / 60000 : Infinity);
const ago = (s) => { const m = Math.round(ageMin(s)); return !isFinite(m) ? '' : m < 1 ? 'most' : m < 90 ? `${m} perce` : m < 2880 ? `${Math.round(m / 60)} órája` : `${Math.round(m / 1440)} napja`; };
const link = (url, text) => `<a href="${esc(url)}" rel="noopener">${esc(text)}</a>`;
const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;
const fetchJson = async (path) => { const r = await fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`); return r.json(); };

let D = null, ED = {}, EV = { events: [] }, NS = null, map = null;

/* ── állapot: a kliens számolja a mostani időhöz képest ── */
function state(g) {
  if (!g || g.data == null) return { cls: 'b-na', text: 'Nem érhető el', key: 'na' };
  if (g.status === 'error') return { cls: 'b-stale', text: 'Elavult – forráshiba', key: 'stale' };
  if (ageMin(g.last_success) > (g.stale_after_min || 60)) return { cls: 'b-stale', text: 'Elavult', key: 'stale' };
  return { cls: 'b-ok', text: 'Friss', key: 'ok' };
}
function meta(g, extra = '') {
  if (!g) return '';
  const src = (g.sources || []).map(([n, u]) => link(u, n)).join(', ');
  return `<span>Forrás: ${src}</span><span>Adat időpontja: ${esc(dt(g.data_time))}</span><span>Utolsó sikeres ellenőrzés: ${g.last_success ? `${esc(dt(g.last_success))} (${ago(g.last_success)})` : 'még nem volt'}</span>${extra}` +
    (g.status === 'error' ? `<div class="note warn" role="status">A legutóbbi ellenőrzés (${esc(dt(g.last_attempt))}) sikertelen volt: ${esc(g.error)}. ${g.data != null ? 'Alább a legutóbbi megbízható adat látható.' : ''} Az adathiány nem jelenti, hogy nincs esemény.</div>` : '');
}
const partial = (d) => (d && d.partial_errors && d.partial_errors.length ? `<div class="note warn">Részleges ellenőrzés – nem minden forrás volt elérhető: ${d.partial_errors.map(esc).join('; ')}.</div>` : '');
const none = (g, what) => `<div class="note">${g && g.data == null ? 'Ehhez a részhez még nincs sikeresen ellenőrzött adat. ' : ''}${what}</div>`;

/* ── fázis a mai nappal (megegyezik az ügynök hu_dates.classify_timing szabályával) ── */
function phase(it) {
  const t = today();
  if (!it.end) return 'ismeretlen';
  if (it.end < t) return 'lejárt';
  if (it.start <= t) return it.discrete && !(it.dates || []).includes(t) ? 'tervezett' : 'aktuális';
  return 'tervezett';
}
const daysSince = (d) => Math.round((new Date(today()) - new Date(d)) / 864e5);
function when(it) {
  if (!it.end) return 'Az időpont a közleményből nem állapítható meg';
  if (it.discrete) return `Érintett napok (nem folyamatos időszak): ${it.dates.map(day).join('; ')}`;
  return it.start === it.end ? day(it.start) : `${day(it.start)} – ${day(it.end)}`;
}
const PH = { 'aktuális': ['b-bad', 'Aktuális'], 'tervezett': ['b-info', 'Tervezett'], 'lejárt': ['b-na', 'Lejárt'], 'ismeretlen': ['b-stale', 'Időpont nem megállapítható'] };

/* ── grafikonok (SVG, egy tengely, hover-réteg, táblázatos alternatíva mellettük) ── */
function tipLayer(box) { const t = document.createElement('div'); t.className = 'tip'; t.hidden = true; box.appendChild(t); return t; }
function lineChart(box, pts, label) {
  const W = box.clientWidth < 520 ? 400 : 720, H = 220, L = 44, R = 16, T = 22, B = 30;
  const ys = pts.map((p) => p.temp), lo = Math.floor(Math.min(...ys) - 1), hi = Math.ceil(Math.max(...ys) + 1);
  const x = (i) => L + (i * (W - L - R)) / Math.max(1, pts.length - 1), y = (v) => T + ((hi - v) * (H - T - B)) / (hi - lo);
  const step = Math.max(1, Math.ceil((hi - lo) / 4));
  let g = '';
  for (let v = lo; v <= hi; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="c-grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}°</text>`;
  const xl = pts.map((p, i) => (i % 2 === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${p.time.slice(11, 13)} h</text>` : '')).join('');
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.temp).toFixed(1)}`).join(' ');
  const imin = ys.indexOf(Math.min(...ys)), imax = ys.indexOf(Math.max(...ys));
  const lab = [...new Set([0, imin, imax, pts.length - 1])].map((i) => `<text class="val" x="${x(i)}" y="${y(pts[i].temp) - 9}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}">${pts[i].temp.toFixed(1)}°</text>`).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}${xl}<path d="${path}" class="c-line"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.temp)}" r="4" class="c-pt"/>`).join('')}${lab}<line id="xh" y1="${T}" y2="${H - B}" class="c-xh" visibility="hidden"/></svg>`;
  const tip = tipLayer(box), svg = box.querySelector('svg'), xh = svg.querySelector('#xh');
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - L) / (W - L - R)) * (pts.length - 1))));
    xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${pts[i].time.slice(11, 16)} – ${pts[i].temp.toFixed(1)} °C, csapadék esélye ${pts[i].pop ?? '–'}%`;
    tip.style.left = `${(x(i) / W) * r.width}px`; tip.style.top = `${(y(pts[i].temp) / H) * r.height}px`;
  });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); });
}
function barChart(box, rows, label) {
  const W = box.clientWidth < 520 ? 400 : 720, rowH = 26, L = 150, R = 64, T = 6, H = T + rows.length * rowH + 22;
  const max = Math.max(60, ...rows.map((r) => r.delay_min)), x = (v) => L + (v * (W - L - R)) / max;
  const tick = max > 240 ? 120 : max > 120 ? 60 : 30;
  let g = '';
  for (let v = 0; v <= max; v += tick) g += `<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${H - 20}" class="c-grid"/><text x="${x(v)}" y="${H - 5}" text-anchor="middle">${v} p</text>`;
  const bars = rows.map((r, i) => { const yy = T + i * rowH + 4, w = Math.max(2, x(r.delay_min) - L);
    return `<g data-i="${i}"><rect x="0" y="${yy - 4}" width="${W}" height="${rowH}" fill="transparent"/><text x="${L - 8}" y="${yy + 13}" text-anchor="end">${esc(r.flight)} · ${esc(r.city.slice(0, 12))}</text><path d="M${L},${yy} h${w - 4} a4,4 0 0 1 4,4 v10 a4,4 0 0 1 -4,4 h-${w - 4} z" fill="var(${r.airline === 'Ryanair' ? '--s2' : '--s1'})"/><text class="val" x="${x(r.delay_min) + 6}" y="${yy + 13}">${r.delay_min} p</text></g>`; }).join('');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${g}${bars}</svg>`;
  const tip = tipLayer(box), svg = box.querySelector('svg');
  svg.addEventListener('pointermove', (e) => { const gg = e.target.closest('g[data-i]'); if (!gg) { tip.hidden = true; return; }
    const r = rows[+gg.dataset.i], b = svg.getBoundingClientRect();
    tip.hidden = false; tip.textContent = `${r.flight} (${r.airline}, ${r.direction}, ${r.city}): menetrend ${fmtT.format(new Date(r.planned))}, ${r.basis} ${r.expected} – ${r.delay_min} perc`;
    tip.style.left = `${Math.min(b.width - 150, Math.max(150, e.clientX - b.left))}px`; tip.style.top = `${e.clientY - b.top}px`; });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
}

/* ── szekciók ── */
const WMO = { 0: 'Derült', 1: 'Többnyire derült', 2: 'Változóan felhős', 3: 'Borult', 45: 'Köd', 48: 'Zúzmarás köd', 51: 'Gyenge szitálás', 53: 'Szitálás', 55: 'Erős szitálás', 56: 'Ónos szitálás', 57: 'Erős ónos szitálás', 61: 'Gyenge eső', 63: 'Eső', 65: 'Erős eső', 66: 'Ónos eső', 67: 'Erős ónos eső', 71: 'Gyenge havazás', 73: 'Havazás', 75: 'Erős havazás', 77: 'Hódara', 80: 'Gyenge zápor', 81: 'Zápor', 82: 'Erős zápor', 85: 'Hózápor', 86: 'Erős hózápor', 95: 'Zivatar', 96: 'Zivatar jégesővel', 99: 'Erős zivatar jégesővel' };
const WURL = 'https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,precipitation_probability&forecast_hours=14&timezone=Europe%2FBudapest';
let liveW = null;
async function loadLiveWeather() {
  try {
    const r = await fetch(WURL); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json(), c = j.current, h = j.hourly;
    liveW = { fetched: new Date().toISOString(), current: { time: c.time, temp: c.temperature_2m, apparent: c.apparent_temperature, text: WMO[c.weather_code] || `WMO ${c.weather_code}`, wind: c.wind_speed_10m, gust: c.wind_gusts_10m },
      hourly: h.time.map((t, i) => ({ time: t, temp: h.temperature_2m[i], pop: h.precipitation_probability[i] })).filter((p) => p.time.slice(0, 13) >= c.time.slice(0, 13)) };
  } catch (e) { liveW = { error: e.message }; }
}
function weatherView() {
  const g = D.groups.weather, live = liveW && !liveW.error ? liveW : null;
  const w = live || (g && g.data), s = live ? { cls: 'b-ok', text: 'Friss', key: 'ok' } : state(g);
  document.querySelector('[data-badge=weather]').innerHTML = badge(s.cls, s.text);
  const mode = live ? `<span>Mód: élő lekérés a böngésződből (${esc(dt(live.fetched))})</span>` : `<span>Mód: az ügynök pillanatképe${liveW && liveW.error ? ` – az élő lekérés nem sikerült (${esc(liveW.error)})` : ''}</span>`;
  document.querySelector('[data-meta=weather]').innerHTML = live
    ? `<span>Forrás: ${link('https://open-meteo.com/', 'Open-Meteo (modelladat, CC BY 4.0)')}</span><span>Adat időpontja: ${esc(dt(live.current.time))}</span><span>Utolsó sikeres ellenőrzés: ${esc(dt(live.fetched))}</span>${mode}` : meta(g, mode);
  if (!w) { $('#weather').innerHTML = none(g, 'Az időjárási adat sem élőben, sem az ügynöktől nem érhető el most. ' + link('https://www.met.hu/idojaras/veszelyjelzes/', 'HungaroMet veszélyjelzés')); return { tile: '–', sub: 'nem érhető el', s }; }
  const c = w.current, pts = w.hourly;
  $('#weather').innerHTML = `<div class="now"><span class="big">${c.temp.toFixed(1)} °C</span><span>${esc(c.text)} · hőérzet ${c.apparent.toFixed(1)} °C · szél ${Math.round(c.wind)} km/h (lökés ${Math.round(c.gust)} km/h)</span></div>
  <p class="sub">Modellalapú adat Budapest belvárosára, nem állomási mérés. Hivatalos figyelmeztetés: ${link('https://www.met.hu/idojaras/veszelyjelzes/', 'HungaroMet veszélyjelzés')}.</p>
  <h3>Hőmérséklet a következő ${pts.length - 1} órában ${badge('b-fc', 'Előrejelzés')}</h3><div class="chart chart-wrap" id="wchart"></div>
  <details><summary>Táblázatos nézet (hőmérséklet és csapadék esélye)</summary><div class="scroll"><table><thead><tr><th>Idő</th><th class="num">Hőmérséklet</th><th class="num">Csapadék esélye</th></tr></thead><tbody>${pts.map((p) => `<tr><td>${p.time.slice(11, 16)}</td><td class="num">${p.temp.toFixed(1)} °C</td><td class="num">${p.pop ?? '–'}%</td></tr>`).join('')}</tbody></table></div></details>`;
  const ys = pts.map((p) => p.temp);
  lineChart($('#wchart'), pts, `Vonaldiagram: előre jelzett hőmérséklet ${pts[0].time.slice(11, 16)} és ${pts[pts.length - 1].time.slice(11, 16)} között; legalacsonyabb ${Math.min(...ys).toFixed(1)} °C, legmagasabb ${Math.max(...ys).toFixed(1)} °C. A pontos értékek a táblázatos nézetben.`);
  return { tile: `${c.temp.toFixed(1)} °C`, sub: c.text, s };
}

function hungariaView() {
  const g = D.groups.hungaria, d = g.data;
  if (!d) { $('#hungaria-body').innerHTML = none(g, 'Ez nem jelenti, hogy nincs esemény a Hungária körúton.'); return { tile: '–', sub: 'nem érhető el' }; }
  const scope = d.checked.map((c) => `${esc(c.source)} (${c.items} tétel${c.bodies ? `, ebből ${c.bodies} cikk szövege is` : ''})`).join('; ');
  const items = d.items.map((it) => { const acc = it.kind === 'baleset', p = acc ? null : PH[phase(it)];
    return `<li><div>${acc ? badge('b-na', 'Megtörtént') : badge(p[0], p[1])} ${it.severity !== 'nem ismert' ? badge('b-bad', 'Súlyosság a szöveg alapján: ' + it.severity) : badge('b-na', 'Súlyosság: nem ismert')}</div>
    <div class="it-title">${link(it.url, it.title)}</div><div class="sub">${esc(it.source)} · közzétéve: ${esc(dt(it.published))}${it.end ? ' · ' + esc(when(it)) : ''}</div>${it.snippet ? `<div>${esc(it.snippet)}</div>` : ''}</li>`; }).join('');
  $('#hungaria-body').innerHTML = partial(d) + (d.items.length ? `<ul class="items">${items}</ul>` : `<div class="note">A vizsgált forrásokban az elmúlt ${d.window_h} órában nem jelent meg a Hungária körutat említő közlemény, és folyamatban lévő vagy tervezett tétel sincs. <strong>Ez nem bizonyítja, hogy nincs baleset vagy korlátozás.</strong></div>`) +
    `<p class="sub">Vizsgált kör: ${scope}. Keresés a „Hungária” szóra, ${d.window_h} órás ablakkal, valamint minden még aktuális vagy tervezett tétel. A váratlan BKK-zavarok (FUTÁR) és a valós idejű forgalom nem része a vizsgálatnak.</p>`;
  const sev = d.items.filter((i) => i.severity !== 'nem ismert').length;
  return { tile: `${d.items.length} közlemény`, sub: sev ? `${sev} súlyosnak jelölt` : `${d.window_h} órás ablak – nem teljes körű` };
}

function camerasView() {
  const g = D.groups.cameras, d = g.data, inv = (ED.cameras || {});
  $('#cameras-body').innerHTML = `<div class="note">Nincs nyilvános, gépileg elérhető, engedélyezett kamerakép a Hungária körútról. ${esc(inv.summary || '')}</div>` +
    (d ? `<ul class="items">${d.probes.map((p) => `<li><span class="it-title">${esc(p.name)}</span>: ${esc(p.result)} <span class="sub">(vizsgálva: ${esc(dt(g.last_success))})</span></li>`).join('')}${(inv.findings || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : '') +
    `<p class="sub">Kézi vizsgálat dátuma: ${esc(day(inv.checked_at))}. Ingyenes Windy Webcams kulccsal lehetne képeket mutatni; ez nincs beállítva. Kameraképből az oldal soha nem következtet forgalmi helyzetre.</p>`;
}

function closuresView() {
  const g = D.groups.closures, d = g.data;
  if (!d) { $('#closures-body').innerHTML = none(g, 'Ez nem jelenti, hogy nincs lezárás vagy változás.'); return { tile: '–', sub: 'nem érhető el' }; }
  const groups = { 'aktuális': [], 'tervezett': [], 'ismeretlen': [], 'lejárt': [] };
  d.items.forEach((it) => { const p = phase(it); if (p === 'lejárt' && daysSince(it.end) > 3) return; groups[p].push(it); });
  const names = [['aktuális', 'Aktuális'], ['tervezett', 'Tervezett'], ['ismeretlen', 'Időpont nem megállapítható'], ['lejárt', 'Nemrég lejárt']];
  const li = (it) => `<li><div>${badge(PH[phase(it)][0], PH[phase(it)][1])} ${badge('b-na', it.kind)}</div><div class="it-title">${link(it.url, it.title)}</div>
    <div class="sub">${esc(when(it))}${it.date_source ? ` (időpont forrása: ${esc(it.date_source)})` : ''} · ${esc(it.source)} · közzétéve: ${esc(dt(it.published))}</div>${it.lead ? `<div>${esc(it.lead)}</div>` : ''}</li>`;
  $('#closures-body').innerHTML = partial(d) + `<div class="tabs" role="tablist" aria-label="Lezárások és változások időbeli állapota">${names.map(([k, n], i) => `<button role="tab" id="tab-${i}" aria-controls="panel-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${n} (${groups[k].length})</button>`).join('')}</div>` +
    names.map(([k, n], i) => `<div role="tabpanel" id="panel-${i}" aria-labelledby="tab-${i}" tabindex="0" ${i ? 'hidden' : ''}>${groups[k].length ? `<ul class="items">${groups[k].map(li).join('')}</ul>` : `<div class="note">Ebben a kategóriában a vizsgált közleményekben most nincs tétel. Ez nem bizonyítja, hogy nincs ilyen lezárás vagy változás.</div>`}</div>`).join('') +
    `<p class="sub">Vizsgált kör: ${d.checked.map((c) => `${esc(c.source)}: ${c.items} tétel`).join('; ')}. Az időszakot a közlemények szövegéből olvassuk ki; a besorolást az oldal a mai nappal számolja. A lejárt tétel 3 nap után eltűnik. A különálló napok nem jelentenek folyamatos időszakot.</p>`;
  const tabs = [...document.querySelectorAll('#closures-body [role=tab]')];
  const pick = (i, focus) => tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === i); t.tabIndex = j === i ? 0 : -1; $(`#panel-${j}`).hidden = j !== i; if (j === i && focus) t.focus(); });
  tabs.forEach((t, i) => { t.addEventListener('click', () => pick(i)); t.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); pick((i + k + tabs.length) % tabs.length, true); } }); });
  return { tile: `${groups['aktuális'].length} aktuális`, sub: `${groups['tervezett'].length} tervezett` };
}

function railView() {
  const r = ED.rail || {};
  $('#rail-body').innerHTML = `<div class="note warn">${esc(r.summary || '')} <strong>Ez nem jelenti, hogy nincs vasúti késés.</strong></div>
  <p>Hivatalos, élő tájékoztatás: ${link('https://vonatinfo.mav.hu/', 'vonatinfo.mav.hu')} · ${link('https://www.mavcsoport.hu/mavinform', 'MÁVINFORM')} · ${link('https://www.gysev.hu/', 'gysev.hu')}</p>
  <p class="sub">Vizsgálat dátuma: ${esc(day(r.checked_at))}. Adatigénylés állapota: ${esc(r.request_status || '')} ${link('docs/vasuti-adatigenyles.md', 'Levélminta')}.</p>`;
}

function flightsView() {
  const g = D.groups.flights, d = g.data;
  if (!d) { $('#flights-body').innerHTML = none(g, 'Ez nem jelenti, hogy nincs késés vagy törlés.'); return { tile: '–', sub: 'nem érhető el' }; }
  const tot = Object.entries(d.checked_counts).map(([a, n]) => `${a}: ${n}`).join(', ');
  const scope = `Vizsgált kör: Wizz Air és Ryanair induló és érkező járatai Budapesten, menetrend szerint ${fmtT.format(new Date(d.window_from))} és ${dt(d.window_to)} között (${tot} járat). Küszöb: legalább ${d.threshold_min} perc. A repülőtér utolsó frissítése a vizsgált járatoknál: ${esc(d.source_last_update || 'nem ismert')}.`;
  const top = d.delayed.slice(0, 12);
  const row = (r, canc) => `<tr><td>${link(r.url, r.flight)}</td><td>${esc(r.airline)}</td><td>${esc(r.direction)}</td><td>${esc(r.city)}</td><td>${fmtT.format(new Date(r.planned))}</td>${canc ? '' : `<td>${esc(r.expected)} (${esc(r.basis)})</td><td class="num">${r.delay_min} perc</td>`}<td>${esc(r.status)}</td></tr>`;
  $('#flights-body').innerHTML = partial(d) + (d.delayed.length ? `<h3>Legnagyobb késések ${badge('b-na', 'Korábbi pillanatkép: ' + dt(g.data_time))}</h3>
    <div class="legend" aria-hidden="true"><span><i style="background:var(--s1)"></i>Wizz Air</span><span><i style="background:var(--s2)"></i>Ryanair</span></div><div class="chart chart-wrap" id="fchart"></div>
    <details open><summary>Táblázat: mind a ${d.delayed.length} késő járat</summary><div class="scroll"><table><thead><tr><th>Járat</th><th>Légitársaság</th><th>Irány</th><th>Város</th><th>Menetrend</th><th>Várható / tényleges</th><th class="num">Késés</th><th>Állapot</th></tr></thead><tbody>${d.delayed.map((r) => row(r)).join('')}</tbody></table></div></details>`
    : `<div class="note">A vizsgált körben a repülőtér adatai szerint most nincs legalább ${d.threshold_min} perces késés. Ez csak a vizsgált körre és a lekérdezés pillanatára igaz.</div>`) +
    `<h3>Törölt járatok (${d.cancelled.length})</h3>` + (d.cancelled.length ? `<div class="scroll"><table><thead><tr><th>Járat</th><th>Légitársaság</th><th>Irány</th><th>Város</th><th>Menetrend</th><th>Állapot</th></tr></thead><tbody>${d.cancelled.map((r) => row(r, true)).join('')}</tbody></table></div>` : `<p class="sub">A vizsgált körben a repülőtér nem jelez törölt járatot.</p>`) +
    `<p class="sub">${esc(scope)}</p><div class="note">Vasúti és légi késés összevetése: nem készül, mert vasúti késésadat nem érhető el, és a két mennyiség csak azonos kör, időszak és mérési mód mellett lenne összehasonlítható.</div>`;
  if (top.length) barChart($('#fchart'), top, `Sávdiagram: a ${top.length} legnagyobb késés percben. ${top.slice(0, 5).map((r) => `${r.flight} ${r.city} ${r.delay_min} perc`).join(', ')}. A teljes lista a táblázatban.`);
  return { tile: `${d.delayed.length} késő járat`, sub: d.delayed.length ? `legnagyobb: ${d.delayed[0].delay_min} perc · ${d.cancelled.length} törölt` : `${d.cancelled.length} törölt` };
}

function overflightsView() {
  const g = D.groups.overflights, d = g.data;
  const limit = `<p class="sub">Korlát: az ügynök csak a futás pillanatában (kb. 10 percenként) vesz mintát, a közbenső átrepüléseket nem látja; a lefedettség közösségi ADS-B vevőktől függ. Találat: a levegőben lévő gép pozíciója legfeljebb 300 m-re az OpenStreetMap szerinti úttengelytől. Ez nem teljes körű megfigyelés.</p>`;
  if (!d) { $('#overflights-body').innerHTML = none(g, 'Az útgeometriát (OpenStreetMap) és a pillanatképet az ütemezett ügynök tölti le.') + limit; return { tile: '–', sub: 'nem érhető el' }; }
  const tbl = (rows) => `<div class="scroll"><table><thead><tr><th>Időpont</th><th>Hívójel</th><th>Lajstrom</th><th>Típus</th><th class="num">Magasság</th><th class="num">Távolság a tengelytől</th><th>Pozícióbizonytalanság</th></tr></thead><tbody>${rows.map((h) => `<tr><td>${esc(dt(h.time))}</td><td>${esc(h.flight || '–')}</td><td>${esc(h.reg || '–')}</td><td>${esc(h.type || '–')}</td><td class="num">${esc(h.alt_ft)} láb</td><td class="num">${h.dist_m} m</td><td>${esc(h.uncertainty)}</td></tr>`).join('')}</tbody></table></div>`;
  $('#overflights-body').innerHTML = `<p>${badge('b-na', 'Korábbi pillanatkép')} ${esc(dt(d.snapshot_time))}-kor ${d.airborne_checked} levegőben lévő gépet vizsgáltunk a körút környezetében (forrás: ${esc(d.source)}); közülük <strong>${d.hits.length}</strong> volt a körút felett.</p>` +
    (d.hits.length ? tbl(d.hits) : '') + (d.recent.length ? `<details><summary>Az elmúlt 24 óra rögzített pillanatképeinek találatai (${d.recent.length})</summary>${tbl(d.recent)}</details>` : '') + limit;
  return { tile: `${d.hits.length} gép`, sub: `pillanatkép: ${dt(d.snapshot_time)}` };
}

function danubeView() {
  const g = D.groups.danube, d = g.data;
  if (!d) { $('#danube-body').innerHTML = none(g, 'Ez nem jelenti, hogy nincs hajózási korlátozás.'); return { tile: '–', sub: 'nem érhető el' }; }
  const now = Date.now();
  const li = (n) => { const planned = n.valid_from && new Date(n.valid_from) > now;
    return `<li><div>${badge(planned ? 'b-info' : 'b-bad', planned ? 'Tervezett' : 'Aktuális')} ${badge('b-na', n.subject === 'Nincs' ? n.type : n.subject)}</div><div class="it-title">${link(n.pdf, n.id)} – ${esc(n.title)}</div>
    <div class="sub">Érvényes: ${esc(dt(n.valid_from))} – ${n.valid_to ? esc(fmtD.format(new Date(n.valid_to))) : 'visszavonásig'} · közzétéve: ${esc(dt(n.published))} · ${n.fkm.length ? `fkm a címben: ${n.fkm.join(' – ')}` : 'a címben nincs fkm'} · PDF-ellenőrzés: ${esc(n.pdf_check.result)}${n.pdf_check.fkm && n.pdf_check.fkm.length ? ` (${n.pdf_check.fkm.join(', ')} fkm)` : ''}</div></li>`; };
  const list = (a, empty) => (a.length ? `<ul class="items">${a.map(li).join('')}</ul>` : `<p class="sub">${empty}</p>`);
  const bp = d.budapest.filter((n) => !n.wide), r = bp.filter((n) => n.category.startsWith('korl')), rules = bp.filter((n) => !n.category.startsWith('korl')), wide = d.budapest.filter((n) => n.wide);
  $('#danube-body').innerHTML = `<h3>Budapest (kb. ${d.ranges.budapest.join('–')} fkm és a fővárosi mellékágak) – korlátozások, zavarok</h3>${list(r, 'A PannonRIS érvényes hirdetményei között most nincs budapesti korlátozásként besorolt tétel. Ez nem bizonyítja, hogy nincs zavar.')}
  <details><summary>Tartós budapesti közlekedési szabályok (${rules.length})</summary>${list(rules, 'Nincs ilyen tétel.')}</details>
  <details><summary>Hosszabb Duna-szakaszra szóló, Budapestet is érintő hirdetmények (${wide.length})</summary>${list(wide, 'Nincs ilyen tétel.')}</details>
  <h3>Paks térsége (kb. ${d.ranges.paks.join('–')} fkm) ${badge('b-info', 'Nem Budapest')}</h3>${list(d.paks, 'Nincs érvényes paksi tétel a listában.')}
  ${d.paks_extra && d.paks_extra.length ? d.paks_extra.map((t) => `<div class="note">${esc(t)} <span class="sub">(${link('https://pannonris.hu/paks_info', 'PannonRIS – Paks információk')}, lekérve: ${esc(dt(g.last_success))})</span></div>`).join('') : d.paks_extra_error ? `<div class="note warn">A paksi kiegészítő oldal nem volt elérhető: ${esc(d.paks_extra_error)}</div>` : ''}
  <details><summary>Dunai hirdetmények, amelyeknél a hely nem állapítható meg (${d.unknown.length}) – nem soroljuk Budapesthez</summary>${list(d.unknown, 'Nincs ilyen tétel.')}</details>
  <h3>Visszavonások az elmúlt 30 napban (${d.revocations.length})</h3>${d.revocations.length ? `<ul class="items">${d.revocations.map((v) => `<li>${link(v.pdf, v.id)} visszavonja: ${esc(v.revokes.join(', '))} <span class="sub">· ${esc(dt(v.published))}</span></li>`).join('')}</ul>` : '<p class="sub">A listában nincs friss visszavonás.</p>'}
  <p class="sub">Vizsgált kör: a PannonRIS ${d.total_cards} érvényes hirdetménye; ebből ${d.other_count} más szakaszra vagy más folyóra vonatkozik. A visszavont és lejárt tételek kimaradnak. A PDF-ek szövegét futásonként legfeljebb 8 új tételnél ellenőrizzük.</p>`;
  return { tile: `${r.length} budapesti korlátozás`, sub: `Paks: ${d.paks.length} tétel` };
}

function newsView() {
  const f = ED.featured, g = D.groups.news, d = g.data;
  $('#featured').innerHTML = `<h3>Kiemelt hír ${badge('b-info', 'Szerkesztői választás')}</h3>` + (f && f.approved ? `<div class="note"><div class="it-title">${link(f.url, f.title)}</div><p>${esc(f.summary)}</p><div class="sub">${esc(f.source)} · megjelent: ${esc(dt(f.published))} · kiválasztva: ${esc(day(f.selected_at))}. Ez szerkesztői döntés, nem objektív rangsor.${daysSince(f.selected_at) > 3 ? ' <strong>A választás 3 napnál régebbi; azóta lehetnek újabb fejlemények.</strong>' : ''}</div></div>`
    : `<div class="note">Jelenleg nincs jóváhagyott kiemelt hír. A kiemelt hírt az oldal gazdája hagyja jóvá; automatikusan nem kerül ki.</div>`);
  $('#news-body').innerHTML = `<h3>Friss címek ${badge('b-na', 'Automatikus lista, nem válogatás')}</h3>` + (d ? `<ul class="items">${d.items.map((i) => `<li>${link(i.url, i.title)} <span class="sub">· ${esc(i.category)} · ${esc(dt(i.published))}</span></li>`).join('')}</ul>` : none(g, ''));
}

/* ── „Mi változott” sáv: az elmúlt órákban közzétett tételek és az ügynök eseményei ── */
const CHG_H = 6;
function changesView() {
  const cut = Date.now() - CHG_H * 3600e3, rows = [], seen = new Set();
  const add = (time, type, text, url, href) => { const k = url || text; if (!time || new Date(time) < cut || seen.has(k)) return; seen.add(k); rows.push({ time, type, text, url, href }); };
  const G = D.groups, d = (k) => (G[k] && G[k].data) || {};
  (d('hungaria').items || []).forEach((i) => add(i.published, 'Hungária körút', i.title, i.url, '#hungaria'));
  (d('closures').items || []).forEach((i) => add(i.published, i.source === 'BKK' ? 'BKK-változás' : 'Lezárás', i.title, i.url, '#lezarasok'));
  (d('danube').budapest || []).forEach((n) => add(n.published, 'Hajózás – Budapest', `${n.id} – ${n.title}`, n.pdf, '#hajozas'));
  (d('danube').paks || []).forEach((n) => add(n.published, 'Hajózás – Paks', `${n.id} – ${n.title}`, n.pdf, '#hajozas'));
  (d('danube').revocations || []).forEach((v) => add(v.published, 'Visszavonás', `${v.id} visszavonja: ${v.revokes.join(', ')}`, v.pdf, '#hajozas'));
  (EV.events || []).forEach((e) => add(e.time, e.type, e.text, e.url, /légi|törölt/.test(e.type) ? '#legi' : /hajózás/.test(e.type) ? '#hajozas' : /Hungária/.test(e.type) ? '#hungaria' : '#allapot'));
  rows.sort((a, b) => new Date(b.time) - new Date(a.time));
  const bad = Object.values(G).filter((g) => g.status === 'error' || g.data == null).map((g) => g.label);
  const scope = `Vizsgált kör: a Hungária körúti, lezárási, BKK- és hajózási közlemények közzétételi ideje, valamint az ügynök eseménynaplója (új késés ≥60 perc, törlés, forráshiba).${bad.length ? ` Most nem vagy csak elavultan elérhető: ${bad.join(', ')}.` : ''}`;
  $('#changes').innerHTML = `<h2 id="h-chg">Mi változott az elmúlt ${CHG_H} órában <span class="badge b-na">${rows.length} tétel</span></h2>` +
    (rows.length ? `<ol class="chg">${rows.slice(0, 8).map((r) => `<li><time datetime="${esc(r.time)}">${esc(fmtT.format(new Date(r.time)))}</time><a class="chg-type" href="${r.href}">${esc(r.type)}</a><span>${r.url ? link(r.url, r.text) : esc(r.text)}</span></li>`).join('')}</ol>${rows.length > 8 ? `<p class="sub">és még ${rows.length - 8} tétel a szekciókban.</p>` : ''}`
      : `<p class="sub">A vizsgált forrásokban az elmúlt ${CHG_H} órában nem jelent meg új tétel. <strong>Ez nem jelenti, hogy nincs esemény.</strong></p>`) + `<p class="sub">${esc(scope)}</p>`;
}

function marketsView() {
  const m = ED.markets || { items: [] }, t = today();
  $('#markets-meta').innerHTML = `<span>Kézzel karbantartott válogatás, nem teljes lista.</span><span>Ellenőrizve a szervezők oldalain: ${esc(day(m.checked_at))}</span>`;
  const st = (i) => (i.start > t ? ['b-info', 'Még nem nyitott ki'] : i.end && i.end < t ? ['b-na', 'Lejárt'] : i.end ? ['b-ok', 'Az időszakán belül'] : ['b-stale', 'Záró nap nem ismert']);
  $('#markets-list').innerHTML = `<ul class="items">${m.items.map((i) => `<li><div>${badge(...st(i))}</div><div class="it-title">${esc(i.name)}</div><div class="sub">${esc(i.place)}</div>
    <div>Időszak: ${esc(day(i.start))} – ${i.end ? esc(day(i.end)) : 'a szervező nem közli'}</div><div>Nyitvatartás: ${esc(i.hours)}</div>${i.note ? `<div class="sub">${esc(i.note)}</div>` : ''}<div class="sub">Forrás: ${link(i.url, i.source)}</div></li>`).join('')}</ul>`;
  if (!window.L || map) return;
  map = L.map('map', { scrollWheelZoom: false }).setView([47.512, 19.05], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> közreműködők' }).addTo(map);
  m.items.forEach((i) => L.marker([i.lat, i.lon], { title: i.name, alt: i.name, keyboard: true }).addTo(map).bindPopup(`<strong>${esc(i.name)}</strong><br>${esc(i.place)}<br>${esc(st(i)[1])}`));
}

function statusView() {
  const rows = Object.entries(D.groups).map(([k, g]) => { const s = k === 'weather' && liveW && !liveW.error ? { cls: 'b-ok', text: 'Friss (élő lekérés)' } : state(g);
    return `<tr><th scope="row">${esc(g.label)}</th><td>${badge(s.cls, s.text)}</td><td>${esc(dt(g.data_time))}</td><td>${g.last_success ? esc(dt(g.last_success)) : 'még nem volt'}</td><td>${esc(g.error || '–')}</td></tr>`; }).join('');
  $('#status-table').innerHTML = `<caption class="vh">Adatcsoportok állapota</caption><thead><tr><th scope="col">Csoport</th><th scope="col">Állapot</th><th scope="col">Adat időpontja</th><th scope="col">Utolsó siker</th><th scope="col">Hiba</th></tr></thead><tbody>${rows}<tr><th scope="row">Vasút (MÁV, GYSEV)</th><td>${badge('b-na', 'Nem érhető el')}</td><td>–</td><td>–</td><td>nincs engedélyezett, nyilvános valós idejű forrás</td></tr></tbody>`;
  const log = (NS && NS.log) || [];
  $('#notify-body').innerHTML = `<p>${badge('b-stale', 'Beállítva, kézbesítés nem igazolt')} Csatorna: GitHub-issue („figyelo-ertesites” címke). A GitHub a fiókod beállításai szerint küld róla e-mailt vagy mobilértesítést – hogy megérkezik-e, csak a tulajdonos tudja megerősíteni. Események: súlyosnak jelölt Hungária körúti közlemény, új budapesti hajózási hirdetmény, legalább 60 perces légi késés, tartós forráshiba. ntfy push nincs beállítva.</p>` +
    (log.length ? `<ul class="items">${log.slice(0, 5).map((l) => `<li>${esc(dt(l.time))} – ${esc(l.title)} <span class="sub">· ${Object.entries(l.channels).map(([c, r]) => `${esc(c)}: ${/^https?:/.test(r) ? link(r, 'elküldve') : esc(r)}`).join('; ')}</span></li>`).join('')}</ul>` : '<p class="sub">Még nem történt küldés.</p>');
  $('#events-body').innerHTML = EV.events.length ? `<ul class="items">${EV.events.slice(0, 30).map((e) => `<li>${badge('b-na', e.type)} ${e.url ? link(e.url, e.text) : esc(e.text)} <span class="sub">· ${esc(dt(e.time))}</span></li>`).join('')}</ul>` : '<p class="sub">Az ügynök indulása óta még nincs rögzített esemény (új tétel, forráshiba, helyreállás).</p>';
}

function render() {
  const a = ageMin(D.generated_at);
  const as = a <= 45 ? badge('b-ok', 'Az ügynök működik') : a <= 120 ? badge('b-stale', 'Az ügynök késik') : badge('b-bad', 'Az ügynök nem frissít');
  if ($('#agent-state').innerHTML !== as) $('#agent-state').innerHTML = as;   // a képernyőolvasó csak állapotváltáskor szóljon
  $('#agent-time').innerHTML = `Utolsó adatírás: ${esc(dt(D.generated_at))} (${ago(D.generated_at)})${D.agent && D.agent.run_url ? ` · ${link(D.agent.run_url, 'futás naplója')}` : ''}`;
  for (const k of Object.keys(D.groups)) { if (k === 'weather') continue;
    const b = document.querySelector(`[data-badge=${k}]`), m = document.querySelector(`[data-meta=${k}]`), s = state(D.groups[k]);
    if (b) b.innerHTML = badge(s.cls, s.text); if (m) m.innerHTML = meta(D.groups[k]); }
  const t = { weather: weatherView(), hungaria: hungariaView(), closures: closuresView(), flights: flightsView(), danube: danubeView(), overflights: overflightsView() };
  camerasView(); railView(); newsView(); marketsView(); statusView(); changesView();
  const T = [['weather', 'Időjárás', '#idojaras'], ['hungaria', 'Hungária körút', '#hungaria'], ['closures', 'Lezárások, BKK', '#lezarasok'], ['flights', 'Légi késések', '#legi'], ['danube', 'Hajózás', '#hajozas'], ['overflights', 'Átrepülés', '#atrepules']];
  document.querySelectorAll('.scroll').forEach((e) => { e.tabIndex = 0; e.setAttribute('role', 'region'); e.setAttribute('aria-label', 'Vízszintesen görgethető táblázat'); });
  $('#tiles').innerHTML = T.map(([k, n, h]) => { const s = t[k].s || state(D.groups[k]); return `<a class="tile" href="${h}"><span class="k">${n}</span><span class="v">${esc(t[k].tile)}</span><span class="d">${esc(t[k].sub)}</span><span class="badges">${badge(s.cls, s.text)}</span></a>`; }).join('');
}

async function refresh(first) {
  try {
    const [d, ed, ev, ns] = await Promise.all([fetchJson('data/dashboard.json'), fetchJson('data/editorial.json'), fetchJson('data/events.json').catch(() => ({ events: [] })), fetchJson('data/cache/notify_state.json').catch(() => null), loadLiveWeather()]);
    D = d; ED = ed; EV = ev; NS = ns; $('#load-error').hidden = true; render();
  } catch (e) {
    const el = $('#load-error'); el.hidden = false;
    el.textContent = `Az adatok betöltése nem sikerült (${e.message}). ${D ? 'A korábban betöltött adatok láthatók, de elavultak lehetnek.' : 'Jelenleg nincs megjeleníthető adat.'} Ez nem jelenti, hogy nincs esemény.`;
    if (first) $('#agent-state').textContent = 'Az adatok nem érhetők el.';
  }
}
document.addEventListener('DOMContentLoaded', () => { refresh(true); setInterval(() => refresh(false), 600000); setInterval(() => { if (D) render(); }, 60000); });
})();
