---
name: dashboard-ellenorzes
description: Statikus webes dashboard vagy információs oldal végső ellenőrzése, mielőtt késznek nyilvánítod – asztali (1440 px) és mobil (390 px) böngészőteszt Playwrighttal (JavaScript-hibák, vízszintes túlcsordulás, alap akadálymentesség, billentyűzetes fókusz, fülek, menü, Leaflet-térképjelölők és felugró nevek), képernyőképek átnézése, GitHub Pages-közzététel ellenőrzése, és annak igazolása, hogy más által kezelt fájlok (pl. a repó gyökér index.html-je) érintetlenek. Használd minden olyan alkalommal, amikor weboldalt, dashboardot, térképes vagy grafikonos HTML-t építettél vagy módosítottál, és azt kell mondanod, hogy „kész”, „működik”, „közzétéve” – különösen GitHub Pages-en, és amikor asztali/mobil tesztet vagy záró beszámolót kérnek.
---

# Dashboard-ellenőrzés

A „kész” csak akkor igaz, ha láttad működni. Ez a skill a minimális bizonyítékcsomagot adja: automatikus böngészőteszt, képernyőképek, élő közzététel és a védett fájlok ellenőrzése.

## 1. Helyi böngészőteszt

```bash
python3 -m http.server 8765 --bind 127.0.0.1   # a repó gyökeréből, háttérben
node scripts/check.js http://127.0.0.1:8765/<almappa>/ <kimeneti_mappa>
```

A `scripts/check.js` mindkét nézetben ellenőrzi:

* a HTTP-állapotot és a JavaScript-hibákat (a „Failed to load resource” sorokat külön, INFO-ként listázza: a hiányzó opcionális JSON vagy egy külső API 429-e várt is lehet, de nézd át);
* a vízszintes túlcsordulást;
* a `lang`, `title` és egyetlen `h1` meglétét, az ugrólinket, az alt nélküli képeket, a név nélküli gombokat, a címke nélküli `role="img"` grafikonokat, a duplikált id-ket és a céltalan belső linkeket;
* hogy az első Tab az ugrólinkre kerül-e, látható kerettel;
* a fülek (`role="tab"`) `aria-selected` váltását;
* a Leaflet-térképeket: a jelölőket és vonalakat számolja, asztali nézetben minden jelölő felugrójában név van-e (a kattintás `el.click()`-kel megy, így egymást takaró jelölőknél is működik);
* hogy a menü minden horgonya odagörget-e.

A kilépési kód 0, ha nincs HIBA. A Playwright előre telepítve van; ne telepítsd újra.

**Ezután nézd meg a képernyőképeket** (Read eszközzel). Az automatika nem lát egymásra csúszó szöveget, üres grafikont, olvashatatlan kontrasztot vagy furcsa törést. Mobilon különösen a táblákat, a térképek magasságát és a menüt nézd.

## 2. Tartalmi ellenőrzés (kézzel, a képernyőképeken)

* Minden adatcsoportnál látszik a forrás, az adat időpontja és az utolsó sikeres ellenőrzés (lásd a `megbizhato-adatmegjelenites` skillt).
* Az üres listák nem állítanak nemlegeset („nincs esemény”), hanem a vizsgált kört írják le.
* A „Tervezett”, „Lejárt” és „Előrejelzés” jelvények a dátumoknak megfelelők. A fázisokat számold újra a mai nappal.
* Az ellenőrizetlen funkció (értesítés, kamera) nincs működőnek feltüntetve.
* Teszteld a hibás állapotot is: nevezd át ideiglenesen az adat-JSON-t, és nézd meg, hogy az oldal értelmes hibát mutat-e. Utána állítsd vissza.

Teljesebb akadálymentességi átnézéshez használd a `design:accessibility-review` skillt is.

## 3. Közzététel és védett fájlok

```bash
scripts/pages_check.sh https://<user>.github.io/<repo>/<almappa>/ index.html
```

* Az oldal HTTP 200-at ad-e, és a `data/dashboard.json` `generated_at` értéke friss-e. A Pages-build commit után 1–3 percig tart; a CDN gyorsítótára miatt használj `?t=` paramétert.
* Az utolsó `pages build and deployment` futások `success` állapotúak-e.
* A megadott védett fájlokat (pl. a gyökér `index.html`) a saját változtatásaid nem érintik. Az elágazási ponthoz hasonlít, mert a `main`-en más (pl. egy másik ügynök) jogosan módosíthatja őket.
* A `/pages/builds` API-t a proxy tilthatja; ilyenkor az Actions-futások listája a forrás.

Végül nyisd meg az élő URL-t is a `check.js`-sel. A helyi és az élő változat eltérhet (gyorsítótár, hiányzó fájl a commitban).

## 4. Záró beszámoló – csak ellenőrzött állítással

Rövid táblázat: **ellenőrizve és működik / részben / nem működik vagy nem ellenőrizhető**, mindegyiknél a bizonyítékkal (futás-link, képernyőkép, HTTP-kód). Írd le, mi maradt a felhasználóra (titkok, engedélykérés, kézi workflow-indítás), és hogy a cron best effort. A sikertelen ellenőrzést ne hallgasd el, és ne írd „működik”-nek.
