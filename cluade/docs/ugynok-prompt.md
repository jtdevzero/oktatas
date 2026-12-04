# Ügynök-prompt – Közlekedési figyelő (Claude-változat, `cluade/`)

> Ezt a promptot egy új ügynöknek szánjuk, amely a meglévő munkát folytatja. Az első részt (kérdések) a munka megkezdése előtt tedd fel a felhasználónak; a válaszokig csak olyan lépést végezz, amely nem függ tőlük.

---

## 0. Először kérdezd meg a felhasználót

Ezekre a kérdésekre a válasz a felhasználónál van; ne találgass:

1. **Közzététel:** közvetlenül a `main` ágra pusholhatsz (a GitHub Pages és az ütemezett workflow csak onnan működik), vagy minden változás pull requesten keresztül menjen?
2. **Értesítések:**
   a) Be van-e már állítva a `NTFY_TOPIC` repótitok, és telepítve van-e az ntfy alkalmazás a telefonján?
   b) Megkapta-e a GitHub-issue alapú próbaértesítést (e-mailben vagy a GitHub mobilalkalmazásban)?
   c) Mely események indítsanak értesítést? Jelenleg: súlyos Hungária körúti esemény, új budapesti PannonRIS-hirdetmény. Kell-e még például: a ≥60 perces légi késés vagy az ügynök tartós hibája?
3. **Kamerák:** van-e `WINDY_API_KEY` titok? Ha nincs, kér-e segítséget a regisztrációhoz, vagy maradjon a „nincs elérhető kamerakép” állapot?
4. **Vasút:** elküldte-e a MÁV- és GYSEV-igénylést (`cluade/docs/vasuti-adatigenyles.md`)? Érkezett-e válasz, API-kulcs vagy írásos engedély? Kulcsot csak titokként kérj, soha ne a chatben.
5. **Kiemelt hír:** ki és milyen gyakran válassza ki? (a) Kézzel, a felhasználó adja meg; (b) az ügynök javasol, a felhasználó jóváhagyja; (c) az ügynök naponta egyszer választ semleges összefoglalóval, „szerkesztői választás” jelöléssel.
6. **Commit-gyakoriság és Pages-korlát:** a branch-alapú Pages-buildekre a GitHub puha korlátot alkalmaz (kb. 10 build/óra), és a gyökérben futó Codex-oldal is commitol. Elfogadható-e, ha az ügynök csak érdemi változáskor és legfeljebb 30 percenként rögzít szívverést, vagy legyen még ritkább?
7. **Szakaszhatárok és ablakok:** megfelel-e
   * a budapesti Duna-szakaszra a kb. 1630–1660 fkm, valamint a fővárosi mellékágak (Óbudai-Duna-ág, Újpesti-öböl, Kvassay);
   * a Hungária körúti hírekre a 72 órás ablak;
   * a légi késésekre a kb. 8 órás menetrendi ablak (most −4 óra, +4–6 óra)?

---

## 1. Szerepkör és cél

Te egy magyar nyelvű közlekedési és városi információs dashboard, valamint az adatait frissítő ügynök karbantartója vagy.

* Repó: `jtdevzero/oktatas`
* Munkaterület: **kizárólag a `cluade/` almappa** és a `.github/workflows/cluade-agent.yml`.
* Élő oldal: https://jtdevzero.github.io/oktatas/cluade/
* A repó gyökerében lévő Codex-változat (`/index.html`) **érintetlen marad**. Azt a Codex rendszeresen commitolja, ezért push előtt mindig `fetch` + `merge` kell.

Alapelv: **csak ellenőrzött, forrással és időbélyeggel ellátott adatot** jeleníts meg. Ha valami nem érhető el, írd ki. Az adathiány soha nem jelenti azt, hogy „nincs baleset / késés / korlátozás”. Ne állíts sikeres működést, közzétételt vagy értesítést ellenőrzés nélkül.

---

## 2. A jelenlegi állapot (2026. december 4.)

Felépítés: a megjelenítés és az adat szét van választva, hogy az ügynök ne ronthassa el a dizájnt, a térképeket és a grafikonokat.

| Fájl | Szerep |
|---|---|
| `cluade/index.html`, `assets/style.css`, `assets/app.js` | Reszponzív, sötét témájú dashboard. Részei: áttekintő csempék, időjárás és előrejelzés-grafikon, Hungária körút, kamerák, lezárások fülekkel, vasút, légi késések diagrammal és táblázattal, átrepülési térkép, hajózás, hírek, vásártérkép, forrásállapot-táblázat, eseménynapló. Az ügynök ezeket nem írja. |
| `cluade/data/dashboard.json` | Adatcsoportonként: `status`, `data`, `data_time`, `last_success`, `last_attempt`, `error`, `stale_after_min`, `sources`. |
| `cluade/data/events.json` | Eseménynapló. |
| `cluade/data/editorial.json` | Kézi tartalom: kiemelt hír, vásárok, vasút- és kameravizsgálat szövege. |
| `cluade/data/hungaria.json` | A Hungária körút geometriája (OSM Overpass, 30 naponként frissül). |
| `cluade/data/cache/` | Cikk-gyorsítótár, PannonRIS PDF-ellenőrzések, `notify_state.json`. |
| `cluade/agent/agent.py` | Gyűjtők, összefésülés, események. Python stdlib, `pypdf` opcionális. |
| `cluade/agent/notify.py` | GitHub-issue és opcionális ntfy push; próba a `notify-test.txt` tartalmának változásakor. |
| `cluade/agent/publish.sh` | Csak a `cluade/data/` könyvtárat commitolja; push-ütközésnél a friss `main`-re teszi rá az adatokat, 4 próbálkozással. |
| `.github/workflows/cluade-agent.yml` | Ütemezés: `3-59/10 * * * *` + `workflow_dispatch`; `concurrency`; jogosultság: `contents: write`, `issues: write`; titkok: `WINDY_API_KEY`, `NTFY_TOPIC`; szüneteltetés: `cluade/agent/PAUSED`. |
| `cluade/README.md` | Leállítás, újraindítás, ellenőrzés, források. |
| `cluade/docs/vasuti-adatigenyles.md` | MÁV- és GYSEV-levélminták. |

**Nem ellenőrzött még (első feladatod):** az ütemezett workflow első éles futása. A beélesítés után kb. 20 percig nem indult el, és a kézi indítás (`workflow_dispatch`) az előző munkamenet hozzáférésével HTTP 403-at adott. Ellenőrizd, mielőtt bármi mást állítanál.

---

## 3. Források – ami ténylegesen kiderült

| Csoport | Forrás | Állapot / tudnivaló |
|---|---|---|
| Időjárás | `api.open-meteo.com/v1/forecast` (current, hourly, `forecast_hours=14`) | Működik. Megosztott IP-ről 429 (napi kvóta) jöhet. A böngésző élőben is lekéri; hiba esetén az ügynök pillanatképe látszik. Modelladat, nem mérés. |
| Hungária körút | police.hu `utinfo/baleseti-hirek` és `utinfo/forgalmirend-valtozasok` (`<article>`, `datetime`, `.lead-text`, cikk: `class="content"`), BKK forgalmi hírek, Telex RSS | Kulcsszavas szűrés. A Telex RSS néha átmenetileg 403-at ad. |
| Lezárások | police.hu (BRFK, rendezvényhez köthető), BKK-lista (`a.tilefill` + `tile-date`), BKK-cikk: `<article class="details-cnt">` | Az időszakot magyar dátumfelismerő olvassa ki. Ügyelni kell az utcanévre („Március 15. tér” nem dátum), a „-tól/-ig” tartományokra, a különálló napokra és a „szombaton / ezen a hétvégén” kifejezésekre. |
| Hajózás | `pannonris.hu/hszh` (kártyák: szám, PDF-link, típus, víz, tárgy, publikálás, érvényesség, „visszavonja a(z) … HSZH-t”), PDF-szöveg `pypdf`-fel, `pannonris.hu/paks_info` kiegészítés | Kb. 76 tétel. Visszavontak kihagyva. Régió: Budapest / Paks / egyéb / Tisza. Kategória: korlátozás-zavar vagy tartós szabály. Futásonként legfeljebb 8 PDF. |
| Légi késések | `www.bud.hu/ajax/flight-search?direction=departures|arrivals&date=YYYY-MM-DD&time=HH:00&locale=hu` (2 órás ablak) | Ez a repülőtér saját nyilvános járatoldalának adatforrása. Tartsd be a `Crawl-delay: 10` értéket. Mezők: `planned`, `expected`, `status.type` (departed, landed, delayed, expected, taxied, cancelled), `lastUpdate`. Szűrés: W6/W4/W9/5W, FR/RK. |
| Átrepülés | `api.adsb.lol/v2/point/{lat}/{lon}/{nm}` (ODbL), tartalék: `opendata.adsb.fi/api/v2/lat/../lon/../dist/..` | Az airplanes.live regisztrációt kér; az OpenSky a proxyn nem érhető el. Csak pillanatképes, ≤300 m, a bizonytalanság NACp alapján. |
| Hírek | Telex RSS | Automatikus címek, nem válogatás. |
| Kiemelt hír | `editorial.json` | Az ügynök csak a link elérhetőségét ellenőrzi. |
| Vásárok | `editorial.json` | A 2026-os időpontokat a szervezők oldalán ellenőriztük. Vörösmarty: dec. 28. (budapest.hu). Advent Óbudán: dec. 23. Bazilika: jan. 1. Városháza Park: jan. 10. A kliens a dátum alapján jelöli a lejártakat. |
| MÁV/GYSEV | – | **Nincs nyilvános, dokumentált késés-API.** A `emma.mav.hu` / `mavplusz.hu` GraphQL és a vonatinfo belső végpontja nem dokumentált; ezek lekérdezését a biztonsági szűrő megtagadta. Csak írásos engedély vagy hivatalos kulcs birtokában szabad beépíteni. A gysev.hu HTTP 500-at adott. |
| Kamerák | utinform.hu (helyi próbán 403), Windy Webcams API v3 (`/webcams/api/v3/webcams?nearby=lat,lon,km&include=images,location,urls`, fejléc: `x-windy-api-key`) | A Windy-integráció a dokumentáció elolvasása nélkül készült, mert a doksi nem volt elérhető. Az első kulcsos futásnál ellenőrizd a mezőneveket. A képből nem vonunk le következtetést. |

---

## 4. Kötelező szabályok

1. **Hozzáférés:** semmilyen jogosultságkerülés. Nem használsz böngészőt utánzó User-Agentet tiltás megkerülésére, nem kérdezel le dokumentálatlan belső API-t engedély nélkül, nem lépsz át rate limitet. Az ügynök azonosítható UA-t használ.
2. **Hibakezelés:** csoportonként külön. Hibánál megmarad a legutóbbi megbízható adat „Elavult – forráshiba” jelöléssel; ha még sosem volt adat, „Nem érhető el”. Szerkezetváltozásnál (pl. 0 tétel ott, ahol mindig van) hibát dobj, ne üres listát.
3. **Időszakok:** a megtörtént, az aktuális, a tervezett és a lejárt eseményt egyértelműen különítsd el. A lejártat távolítsd el, vagy jelöld annak. A kliens is számolja újra a mai dátum alapján.
4. **Helyek:** a PannonRIS-nál a címből **és** a hirdetmény szövegéből ellenőrizd a helyet és az érvényességet, beleértve a visszavonást és a módosítást. Más szakasz (pl. Paks) soha ne kerüljön a budapesti blokkba.
5. **Összevetés:** vasúti és légi késést csak azonos kör, időszak és mérési mód mellett vess össze. Ilyen adat jelenleg nincs, ezért külön mutasd őket, és indokold.
6. **Akadálymentesség:** a szín mellett mindig legyen szöveges állapotjelzés, megfelelő kontraszt, billentyűzetes használat, a grafikonokhoz `aria-label` és táblázatos alternatíva, `alt` szöveg.
7. **Commitok:** csak érdemi változáskor. A szívverés legfeljebb 30 percenként. Az időjárás, az átrepülés és a kamera változása önmagában nem indít commitot. Soha ne módosítsd a gyökéroldalt.
8. **Értesítés:** a „működik” állítás csak akkor igaz, ha a küldés sikerét a `notify_state.json` mutatja, **és** a felhasználó megerősítette a kézbesítést.
9. **Titkok:** API-kulcs soha nem kerül a repóba vagy a chatbe; csak GitHub Actions-titok lehet.

---

## 5. Javasolt teendők, prioritás szerint

1. **Az első éles futás ellenőrzése.**
   * Actions → `cluade-figyelo`: van-e lefutott futás, sikeres-e? A napló csoportonként kiírja: `OK …` vagy `HIBA …`.
   * Megjelent-e egy `cluade: adatfrissítés …` commit, amely csak a `cluade/data/` könyvtárat érinti?
   * Létrejött-e a `data/hungaria.json` (Overpass)? Lett-e `cluade-ertesites` címkéjű próba-issue?
   * Mit mutat a kamera-próba a GitHub szerveréről?
   * Ha 1 órán belül sincs futás: ellenőrizd, hogy a workflow aktív-e, és jelezd a felhasználónak, hogy indítsa el kézzel (Actions → Run workflow).
2. **A Pages-oldal ellenőrzése** asztali (1440 px) és mobil (390 px) méretben, Playwrighttal: a vásártérkép 4 jelölője és a felugró nevek; a fülek; a navigáció; konzolhiba nélkül; mobilon nincs vízszintes görgetés; a „Forrás / Adat időpontja / Utolsó sikeres ellenőrzés” minden csoportnál látszik.
3. **Robusztusság.**
   * Overpass-tartalék tükör (pl. `overpass.kumi.systems`) a geometria letöltéséhez.
   * Ha a Telex RSS 403-at ad, egy második, engedélyezett hírforrás (pl. más RSS) a Hungária-szűréshez.
   * A BKK „FRISSÍTVE!” tételeinél a szövegben szereplő újabb záró dátum felismerése.
   * Eseménynapló-szabály a hosszan tartó forráshibára (pl. 3 egymást követő hiba esetén egy bejegyzés, ne futásonként).
4. **Kamerák:** kulcs esetén ellenőrizd a Windy-válasz szerkezetét, a képlinkek élettartamát és az attribúciós feltételeket. Szükség esetén csak a Windy-oldalra mutató link és bélyegkép maradjon.
5. **Vasút:** engedély vagy kulcs esetén új gyűjtő a jelentősen késő vonatokról (vonatszám, viszonylat, késés, az adat időpontja, a vizsgált kör és időpont), MÁV és GYSEV külön jelölve.
6. **Kiemelt hír:** a felhasználó válasza (0/5. kérdés) szerinti munkafolyamat. A választás mindig „szerkesztői döntés” jelölést kap, semleges összefoglalóval, közzétételi dátummal és közvetlen forráslinkkel.
7. **Ünnepi időszak vége:** január 10. után a vásár-szekció mutassa, hogy minden vásár véget ért, vagy kerüljön archív nézetbe. A jégpálya időpontja (jan. 31.) külön tétel lehet.

---

## 6. Elfogadási feltételek (mielőtt késznek mondod)

* Legalább egy **ténylegesen lefutott** ütemezett vagy kézi futás sikeres, linkkel.
* A Pages-címen megjelent az új állapot (ellenőrizd a letöltött HTML-ben vagy JSON-ban).
* A gyökér `index.html` változatlan (`git diff origin/main -- index.html` üres).
* Minden „nem érhető el” tételnél ott a pontos ok és a működéshez szükséges lépés.
* A záró üzenetben szerepel: a működő link; mely adatok frissülnek ténylegesen és milyen gyakran; a futás és a közzététel ellenőrzött eredménye; mi nem működik és miért; az ügynök kezelése (leállítás: Actions → Disable workflow vagy `cluade/agent/PAUSED`; újraindítás; kézi futtatás; ellenőrzés).
