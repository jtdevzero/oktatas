# Napi ranglista – Cloudflare Worker

A játék statikus (GitHub Pages), a ranglistához ezért kell egy apró szerver. Ez a mappa egy
Cloudflare Workert tartalmaz, ami KV-ben tárolja naponta a legjobb 50 pontszámot.

## Telepítés (kb. 5 perc, a Cloudflare felületén)

1. **Workers & Pages → KV → Create namespace**, név: `nema-allomas-ranglista`.
2. **Workers & Pages → Create → Worker**, név pl. `nema-allomas`, majd a szerkesztőbe másold be a `worker.js` tartalmát.
3. A Worker **Settings → Bindings → Add → KV namespace**: változónév `RANGLISTA`, névtér az 1. lépésben létrehozott.
4. **Deploy**. A Worker címe ilyesmi lesz: `https://nema-allomas.<fiók>.workers.dev`
5. A `jatek/js/data.js` végén írd be a címet: `const LB_URL = 'https://nema-allomas.<fiók>.workers.dev';`

## Amit tudni kell

- Végpont: `POST /pont` `{nap, nev, pont}` → visszaadja a napi listát; `GET /pont?nap=ÉÉÉÉ-HH-NN`.
- A pontszámot a kliens küldi, tehát **csalható** – baráti ranglistának való, nem versenyre.
- Nem tárol személyes adatot, csak a megadott becenevet és a pontot; a napi lista 30 nap után törlődik.
