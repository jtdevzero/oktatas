# PROJEKT – oktatas

> Vázlat: a projektvezető ügynök írta 2026-12-08-án a kód, a commitok és a lezárt PR-ek alapján. A kiadás definícióját JT hagyja jóvá. Ezt a fájlt az ügynök soha nem merge-eli automatikusan.

## Mi ez

A repó neve „oktatas”, de oktatási tartalom jelenleg nincs benne. Több, egymástól független webalkalmazás van benne, és mindegyik a GitHub Pages-en fut (`https://jtdevzero.github.io/oktatas/…`):

| Mappa | Mi ez | Állapot |
|---|---|---|
| `jatek/` | **Néma Állomás**: retró sci-fi FPS (Three.js, PWA, szerkesztő, Behatolás mód, kísérleti kétjátékos mód) | v19. A PR-ek többsége (#2–#20) ezen dolgozott |
| `istenek-ostroma/` | **Istenek Ostroma**: mitológiai várépítő és stratégiai játék (Three.js, hadjárat, mentés) | aktív fejlesztés, közvetlenül a main ágon |
| `figyelo/` | Budapesti közlekedési figyelő: dashboard, GitHub Actions ügynökkel, kb. 10 percenként frissül | élő, az ügynök commitol |
| `cluade/` | Ugyanez a figyelő Claude-változatban, saját ügynökkel | élő, az ügynök commitol |
| `index.html` (gyökér) | A figyelő „Codex-változata”, kézzel frissített statikus pillanatkép | 2026-12-05 óta nem frissült |
| `jatek-verziok/` | A Néma Állomás v1–v19 archív másolatai (kb. 61 MB) | archívum |
| `jatek-godot/` | Godot 4.3-as technikai próba a Néma Állomás pályáival (webes export: kb. 35 MB) | kísérlet |

**Fő termék:** ❓ JT döntése. A kódból valószínűleg a **Néma Állomás** (`jatek/`), mert erre jutott a legtöbb PR és a fejlesztési terv. A lenti kiadási definíció ezért elsősorban erre vonatkozik, a többi alkalmazásra csak az alapfeltételek.

## Kiadás definíciója (vázlat, JT jóváhagyására vár)

### Minden alkalmazásra (`jatek/`, `istenek-ostroma/`, `figyelo/`)
- [ ] Elérhető a GitHub Pages-en, és a gyökérből (`/oktatas/`) el lehet jutni hozzá.
- [ ] Mobilon (390px), asztalon és TV-n (1920px) betölt, és nincs konzolhiba.
- [ ] Minden `localStorage`-hozzáférés try/catch-ben van, és privát módban (tiltott tároló mellett) is betölt az oldal.
- [ ] Nincs törött belső link vagy hiányzó fájl (404) a hálózati naplóban.
- [ ] Nincs titkos kulcs, jelszó vagy token a kódban.

### Néma Állomás (`jatek/`)
- [ ] A fő út végigjátszható: főmenü → új játék → első pálya (kiképzés) → kijárat → következő pálya, konzolhiba nélkül.
- [ ] A mentés megmarad újratöltés után (feloldott pályák, beállítások), és a „Mentés törlése” működik.
- [ ] Telefonon fekvő és álló tartásban is irányítható, a játék közben nem nagyít bele véletlenül a képbe.
- [ ] TV-n a menük nyilakkal és Enterrel bejárhatók (a fókusz látszik), és a játék billentyűzettel is irányítható.
- [ ] Offline (PWA) újraindítás működik, a `sw.js` gyorsítótár-verziója egyezik a kiadott verzióval.
- [ ] ❓ JT döntése: a kétjátékos mód (kísérleti, PeerJS) és a napi ranglista (Cloudflare Worker, `LB_URL`) része-e a kiadásnak, vagy maradjon rejtett vagy kísérleti.
- [ ] ❓ JT döntése: kell-e valódi telefonos próbajáték és kiegyensúlyozás a kiadás előtt (a FEJLESZTESI_TERV szerint ez még nem történt meg).

### Istenek Ostroma (`istenek-ostroma/`)
- [ ] Az 1. küldetés (Trója falai) elindítható és megnyerhető, a következő küldetés megnyílik.
- [ ] A félbehagyott játék folytatható újratöltés után.
- [ ] ❓ JT döntése: kiadandó termék, vagy egyelőre csak kísérlet.

### Közlekedési figyelő
- [ ] ❓ JT döntése: melyik változat marad (`figyelo/`, `cluade/` vagy a gyökér `index.html`). Most három párhuzamos változat van, és ebből kettő 10 percenként commitol.
- [ ] Minden kártya kiírja az adat időpontját, és elavult adatnál „Elavult” jelzést mutat.

## Hátralévő lépések

Prioritás szerint (kritikus hiba → kiadást blokkoló hiányzó funkció → fontos hiba → csiszolás). Mindegyik egy PR-nyi feladat.

Kritikus hibát a kód átnézésekor nem találtam. Független QA még nem futott.

1. **[Kiadást blokkoló] Gyökér-nyitóoldal.** A `/oktatas/` most egy 2026-12-05-i statikus közlekedési pillanatképet mutat. Kell helyette egy nyitóoldal, amely a fő termékre és a többi alkalmazásra mutat, vagy átirányítás. ❓ JT döntése: mi legyen a gyökéren. Ez funkciót töröl vagy cserél, ezért jóváhagyással megy.
2. **[Kiadást blokkoló] README.** A `README.md` most csak egy címsor („# oktatas”). Bele kell írni a mappák leírását, az élő linkeket és a leállítás módját az ügynököknél.
3. **[Kiadást blokkoló] Néma Állomás – TV-navigáció.** A menük nyilakkal és Enterrel legyenek bejárhatók, látható fókusszal. Kontrollerrel már van menünavigáció (`jatek/js/game.js` 2004. sor körül), billentyűs nyilas menünavigációt viszont nem találtam (QA erősítse meg).
4. **[Fontos hiba] Párhuzamos figyelő-ügynökök.** A `figyelo-agent.yml` és a `cluade-agent.yml` ugyanazokat a forrásokat kérdezi, és 10 percenként commitol a main ágra. A Pages-buildek torlódnak (a GitHub óránként kb. 10 buildet enged), a git-napló pedig adat-commitokkal telik meg. ❓ JT döntése: melyik maradjon.
5. **[Fontos hiba] Elavult gyökéroldal (ha az 1. lépés halasztódik).** Az `index.html` 11–13. sora 2026-12-05-i „ellenőrizve” időpontokat, a december 6-i rendezvényeket és egy lejárt paksi hajózási rendet mutat aktuálisként. Legalább egy „archív pillanatkép” jelölés kell.
6. **[Csiszolás] Néma Állomás – ranglista.** `LB_URL` üres (`jatek/js/data.js:504`), így a napi ranglista nem működik. Ehhez JT-nek telepítenie kell a Cloudflare Workert (`jatek/szerver/README.md`), vagy el kell rejteni a felületről.
7. **[Csiszolás] Repóméret.** A `jatek-verziok/` (kb. 61 MB) és a `jatek-godot/web/` (kb. 35 MB) a repó nagy részét adja. ❓ JT döntése: maradjanak, külön repóba kerüljenek, vagy kevesebb archív verzió maradjon.
8. **[Csiszolás] Néma Állomás – a FEJLESZTESI_TERV nyitott pontjai:** színtévesztő mód, titkos szobák a Behatolásban, kiegyensúlyozás próbajáték után.

## Ismert hibák

Még nincs független QA. A kód átnézésekor ezeket láttam:

- `index.html:11-13`: a gyökéroldal statikus, 2026-12-05 óta nem frissült. Lejárt információt mutat aktuálisként (paksi hajózási rend, december 6-i lezárások).
- `README.md:1`: a README üres, nem írja le, mi van a repóban.
- `jatek/js/data.js:504`: `LB_URL = ''`, ezért a ranglista funkció nem él.
- `jatek/index.html:5`, `istenek-ostroma/index.html:5`: a `user-scalable=no` és a `maximum-scale=1` letiltja a nagyítást. A Néma Állomásnál ez szándékos (v18, telefonos visszajelzés alapján), de akadálymentességi szempontból a menükben kérdéses.
- A Leaflet a gyökér `index.html`-ben az unpkg-ről töltődik verzióval, de integritás-ellenőrzés (SRI) nélkül. Csiszolás.
- Titkos kulcsot, jelszót vagy tokent a kódban nem találtam. A workflow-k GitHub-titkokra hivatkoznak, értéket nem tartalmaznak.

## Utolsó QA-ítélet

2026-12-08 – **Élesíthető** (a PROJEKT.md-PR, csak dokumentáció). Az app állapota: kritikus hiba nincs; fontos – a Néma Állomás és az Istenek Ostroma menüiben nincs nyilas TV-navigáció, a gyökéroldal érintési célpontjai 44 px alattiak. Részletek: a PR #23 QA-kommentje.

## Mentett adatok formátuma

Ha ezek közül bármelyik kulcs vagy szerkezet megváltozik, a PR-t nem lehet automatikusan merge-elni.

### localStorage
| Kulcs | Alkalmazás | Szerkezet | Hely |
|---|---|---|---|
| `nema-allomas-mentes` | Néma Állomás | `{ v: SAVE_VERSION (=1), unlocked, run, best, custom[], times, ach, surv[], ngp, settings{…} }`. Eltérő `v` esetén alapértékekre áll vissza | `jatek/js/data.js:4-5`, `jatek/js/game.js:7-28` |
| `istenek-ostroma-save` | Istenek Ostroma – félbehagyott játék | `{ v: 1, mi, cam, fow, g: saveGame(g) }` | `istenek-ostroma/js/main.js:5-7` |
| `istenek-ostroma-v1` | Istenek Ostroma – beállítások és hadjárat-haladás | `{ pantheon, diff, mute, camp, map, theme }` | `istenek-ostroma/js/main.js:25-26` |

Minden hozzáférés try/catch-ben van. sessionStorage és IndexedDB nincs a saját kódban (csak a Godot-export `jatek-godot/web/index.js` motorkódjában).

### JSON-adatfájlok (ügynökök írják, az oldal olvassa)
- `figyelo/data/dashboard.json`, `events.json`, `editorial.json`, `hungaria.json`, `cache/*.json` (séma: `figyelo/README.md`)
- `cluade/data/dashboard.json`, `events.json`, `editorial.json`, `hungaria.json`, `cache/*.json` (séma: `cluade/README.md`)
- `jatek-godot/levels.json` (a `jatek/js/data.js` LEVELS tömbjéből készül)

Szervertárolás: a Néma Állomás ranglista-Workere (`jatek/szerver/worker.js`) KV-ben tárolja a `{nap, nev, pont}` rekordokat. Jelenleg nincs bekötve.
