# Közlekedési figyelő – Claude-változat (`cluade/`)

Élő oldal: https://jtdevzero.github.io/oktatas/cluade/

A repó gyökerében lévő oldal (Codex-változat) ettől független; az itteni ügynök **csak a `cluade/data/` könyvtárat írja**.

## Felépítés

| Fájl | Szerep |
|---|---|
| `index.html`, `assets/style.css`, `assets/app.js` | Megjelenítés (dizájn, térképek, grafikonok). Az ügynök ezeket soha nem módosítja. |
| `data/dashboard.json` | Az ügynök által frissített adatok, adatcsoportonként: forrás, adat időpontja, utolsó sikeres ellenőrzés, állapot, hiba. |
| `data/events.json` | Eseménynapló (új tételek, súlyos események, forráshibák). |
| `data/editorial.json` | Kézzel karbantartott tartalom: kiemelt hír, karácsonyi vásárok, vasút/kamera vizsgálat eredménye. |
| `data/hungaria.json` | A Hungária körút nyomvonala (OpenStreetMap, az ügynök 30 naponta frissíti). |
| `data/cache/` | Gyorsítótár (letöltött közlemények, PDF-ellenőrzések), hogy ne kérjük le újra ugyanazt. |
| `agent/agent.py` | Az ügynök (Python standard könyvtár + opcionális `pypdf`). |
| `agent/publish.sh` | Commit + push, csak a `cluade/data/` könyvtárra, ütközéskezeléssel. |
| `../.github/workflows/cluade-agent.yml` | Ütemezés (GitHub Actions). |

Miért szétválasztva? Az ügynök így csak JSON-adatot cserél: nem tudja elrontani a dizájnt, a térképeket vagy a grafikonokat, és a változások kicsik, jól követhetők.

## Mit csinál az ügynök?

* GitHub Actions cron szerint **kb. 10 percenként** fut (`3-59/10 * * * *`). A GitHub ütemezője *best effort*: a futás késhet (terheléskor akár 10–30 percet is), ritkán ki is maradhat. Pontos, folyamatos működés nem garantált – ezért az oldal minden adatcsoportnál kiírja az utolsó sikeres ellenőrzést, és „Elavult” jelzést ad, ha az túl régi.
* Minden adatcsoport külön ellenőrzött. Hiba esetén a legutóbbi megbízható adat marad, „Elavult – forráshiba” jelöléssel; ha még sosem volt adat, „Nem érhető el”. Adathiányból nem következtet arra, hogy nincs esemény.
* Csak akkor ír (és commitol), ha érdemi változás van, vagy ha 30 perce nem rögzítette az ellenőrzés idejét (szívverés). Az időjárás és az átrepülési pillanatkép változása önmagában nem indít commitot.
* Párhuzamos futás ellen: `concurrency` csoport; push-ütközésnél a friss `main`-re teszi rá a saját adatfájljait és újrapróbál.
* Minden commit újraépíti a GitHub Pages oldalt. A GitHub a branch-alapú Pages-buildekre óránként kb. 10-es puha korlátot ír; ha a gyökéroldal frissítései és ez az ügynök együtt túllépik, a buildek sorba állhatnak / késhetnek.

## Leállítás, újraindítás, kézi futtatás

**Leállítás (ajánlott):** GitHub → *Actions* → bal oldalt **cluade-figyelo** → jobb felső „…” → **Disable workflow**.
Újraindítás ugyanott: **Enable workflow**.

**Szüneteltetés fájllal (alternatíva):** hozz létre egy `cluade/agent/PAUSED` fájlt (bármilyen tartalommal) a `main` ágon. Amíg létezik, a futások azonnal kilépnek. Törlésével újraindul.

**Kézi futtatás:** *Actions* → **cluade-figyelo** → **Run workflow** (ág: `main`).

**Helyi futtatás:** `pip install pypdf` (opcionális), majd `python cluade/agent/agent.py` (kényszerített írás: `--force`; csak egyes csoportok: `AGENT_ONLY=flights,danube`).

## Ellenőrzés

1. *Actions* → **cluade-figyelo**: zöld pipa = sikeres futás. A futás naplója csoportonként kiírja: `OK weather`, `HIBA flights: …` stb.
2. Az oldalon a fejlécben: „Ügynök működik / késik / nem frissít”, alul a **Források állapota** táblázat és az **Eseménynapló**.
3. A commitok: `cluade: adatfrissítés …` üzenettel, csak a `cluade/data/` fájljait érintik.

Megjegyzés: nyilvános repóban a GitHub 60 nap repó-aktivitás nélkül automatikusan letiltja az ütemezett workflow-kat; ilyenkor az *Enable workflow* gombbal kapcsolható vissza.

## Értesítések

* **GitHub-issue (be van kötve):** kiemelt eseménynél (súlyos Hungária körúti esemény, új budapesti hajózási hirdetmény) az ügynök egy `cluade-ertesites` címkéjű issue-t nyit. A GitHub erről a beállításaid szerint értesít (e-mail és/vagy GitHub mobilalkalmazás; *Settings → Notifications*, illetve a repó *Watch* gombja).
* **ntfy push (opcionális):** telepítsd az ntfy alkalmazást (https://ntfy.sh), iratkozz fel egy hosszú, kitalálhatatlan témanévre, és add meg titokként: *Settings → Secrets and variables → Actions → New repository secret*, név: `NTFY_TOPIC`.
* **Próbaértesítés:** írj új tartalmat a `cluade/agent/notify-test.txt` fájlba (pl. `proba-2`). A következő futás próbaüzenetet küld minden beállított csatornán.
* A küldések eredményét a `data/cache/notify_state.json` rögzíti, és az oldal Eseménynapló része mutatja. A kézbesítést csak te tudod megerősíteni.
* Kikapcsolás: töröld a workflow „Értesítések” lépését, vagy a `NTFY_TOPIC` titkot.

## Kamerák – Windy-kulcs

Ingyenes kulcs: https://api.windy.com/keys (Webcams API). Titokként add meg: `WINDY_API_KEY`. Kulcs nélkül a kamera-szekció azt jelzi, hogy nincs elérhető kamerakép.

## Források és korlátok

| Adatcsoport | Forrás | Megjegyzés |
|---|---|---|
| Időjárás | Open-Meteo | Böngészőből élőben is lekérjük; hiba esetén az ügynök pillanatképe látszik. Modelladat, nem mérés. |
| Hungária körút | police.hu (baleseti hírek, forgalmirend-változások), BKK, Telex RSS | Kulcsszavas szűrés („Hungária”), 72 órás ablak. |
| Lezárások, BKK | police.hu (BRFK), BKK forgalmi hírek | Az időszakot a közlemény szövegéből olvassuk ki; lejárt tételek külön fülön, 3 nap után eltűnnek. |
| Hajózás | PannonRIS HSZH lista + PDF-szöveg | Budapest ≈ 1630–1660 fkm + fővárosi mellékágak; Paks (≈1516–1545 fkm) külön. Visszavont hirdetmények kihagyva. |
| Légi késések | Budapest Airport járatinformáció (bud.hu) | Wizz Air (W6/W4…) és Ryanair (FR/RK), ≥30 perc, kb. ±4 órás ablak; a bud.hu `Crawl-delay: 10` értékét betartjuk. |
| Átrepülés | adsb.lol (ODbL), tartalék: adsb.fi; OSM útgeometria | Csak a lekérdezés pillanatában a körúttól ≤300 m-re lévő gépek; a közbenső átrepülések kimaradnak. |
| Friss címek | Telex RSS | Automatikus, nem válogatott. |
| Kiemelt hír | `data/editorial.json` | Szerkesztői döntés; az ügynök csak a link elérhetőségét ellenőrzi. Új hírhez ezt a fájlt kell szerkeszteni. |
| MÁV/GYSEV | – | Nincs nyilvánosan dokumentált, engedélyezett késésadat-forrás; hivatalos API-hozzáférés kellene. |
| Forgalmi kamerák | Windy Webcams API (`WINDY_API_KEY` titokkal), utinform.hu elérhetőségi próba | Csak a körúttól ≤400 m-re lévő kamerák képe + időbélyege; a képből nem vonunk le következtetést. Kulcs nélkül: „Nincs elérhető kamerakép”. |
| MÁV/GYSEV | – | Igénylőlevelek: `docs/vasuti-adatigenyles.md`. |
