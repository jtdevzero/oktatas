// Néma Állomás – napi ranglista (Cloudflare Worker + KV).
// Kötés: egy KV névtér RANGLISTA néven. Telepítés: lásd README.md.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json', ...CORS } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (url.pathname !== '/pont') return json({ hiba: 'nincs ilyen' }, 404);
    if (req.method === 'GET') {
      const nap = url.searchParams.get('nap') || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nap)) return json({ hiba: 'rossz nap' }, 400);
      return json(JSON.parse((await env.RANGLISTA.get('nap:' + nap)) || '[]'));
    }
    if (req.method === 'POST') {
      let b; try { b = await req.json(); } catch (e) { return json({ hiba: 'rossz kérés' }, 400); }
      const nap = String(b.nap || ''), nev = String(b.nev || '').replace(/[<>&]/g, '').trim().slice(0, 12), pont = Math.floor(Number(b.pont));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nap) || !nev || !(pont >= 0 && pont < 1e7)) return json({ hiba: 'rossz adat' }, 400);
      // csak a tegnapi–holnapi napra fogad el pontot (időzónák miatt)
      if (Math.abs(Date.parse(nap) - Date.now()) > 2 * 864e5) return json({ hiba: 'lejárt nap' }, 400);
      const key = 'nap:' + nap, list = JSON.parse((await env.RANGLISTA.get(key)) || '[]');
      const old = list.find(r => r.nev === nev);
      if (old) old.pont = Math.max(old.pont, pont); else list.push({ nev, pont });
      list.sort((a, c) => c.pont - a.pont); list.length = Math.min(list.length, 50);
      await env.RANGLISTA.put(key, JSON.stringify(list), { expirationTtl: 30 * 86400 });
      return json(list);
    }
    return json({ hiba: 'nem támogatott' }, 405);
  }
};
