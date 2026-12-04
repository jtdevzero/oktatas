# Budapesti közlekedési figyelő (`figyelo/`)

Élő oldal: https://jtdevzero.github.io/oktatas/figyelo/

Magyar nyelvű dashboard és egy ütemezett ügynök, amely kb. 10 percenként frissíti az adatokat. A repó gyökéroldalától és a `cluade/` mappától független: **az ügynök kizárólag a `figyelo/data/` könyvtárat írja.**

## Felépítés

| Fájl | Szerep |
|---|---|
| `index.html`, `assets/style.css`, `assets/app.js` | Megjelenítés. Az ügynök nem módosítja. |
| `data/dashboard.json` | Csoportonként: `status`, `data`, `data_time`, `last_success`, `last_attempt`, `error`, `stale_after_min`, `sources`. |
| `data/events.json` | Eseménynapló (új tételek, forráshibák, helyreállás). |
| `data/editorial.json` | Kézi tartalom: kiemelt hír, karácsonyi vásárok, a vasút- és kameravizsgálat eredménye. |
| `data/hungaria.json` | A Hungária körút nyomvonala (OpenStreetMap); az ügynök tölti le, 30 naponta frissíti. |
| `data/cache/` | Letöltött cikkek, PDF-ellenőrzések, értesítési napló, „már látott” tételek. |
| `agent/agent.py`, `agent/hu_dates.py` | Az ügynök (Python standard könyvtár; a `pypdf` opcionális). |
| `agent/notify.py`, `agent/notify-test.txt` | Értesítés GitHub-issue-ban, próbaértesítés. |
| `agent/publish.sh` | Commit és push – csak a `figyelo/data/`, ütközéskor újrapróbál. |
| `../.github/workflows/figyelo-agent.yml` | Ütemezés. |

## Mit tud és mit nem

* A GitHub ütemezője *best effort*: a 10 perces futás késhet (akár 10–30+ percet), ritkán kimarad. Pontos vagy folyamatos frissítést semmi nem garantál; az oldal ezért minden csoportnál kiírja az utolsó sikeres ellenőrzést, és maga számolja a „Friss / Elavult / Nem érhető el” állapotot.
* Fájlt csak érdemi változáskor ír; egyébként legfeljebb 30 percenként rögzíti az ellenőrzés idejét (szívverés). Az időjárás és az átrepülési pillanatkép változása önmagában nem indít commitot. A légi adatot kb. 20 percenként kéri le (a bud.hu `Crawl-delay: 10` betartásával egy lekérdezési kör kb. 2,5 perc).
* Forráshiba esetén a legutóbbi megbízható adat marad, „Elavult – forráshiba” jelöléssel. Az adathiány soha nem jelenti, hogy nincs baleset, késés vagy korlátozás.
* Nem teljes körű megfigyelés: nincs benne valós idejű forgalom, váratlan BKK-zavar (FUTÁR-kulcs kellene), vasúti késés (nincs engedélyezett forrás), kamerakép (nincs gépileg elérhető forrás; a Windy-integráció nincs megépítve, mert nincs kulcs).
* Minden commit Pages-buildet indít; a GitHub branch-alapú Pages-re kb. 10 build/óra puha korlátot ír. A repóban más ügynök is commitol, ezért a buildek torlódhatnak.

## Leállítás, újraindítás, kézi futtatás

* **Leállítás (ajánlott):** GitHub → *Actions* → **figyelo-ugynok** → „…” → **Disable workflow**. Újraindítás: **Enable workflow**.
* **Szüneteltetés fájllal:** hozz létre egy `figyelo/agent/PAUSED` fájlt a `main` ágon; törlésével újraindul.
* **Kézi futtatás:** *Actions* → **figyelo-ugynok** → **Run workflow** (ág: `main`).
* **Automatikus indítás:** a `figyelo/agent/` vagy a workflow-fájl változása a `main` ágon azonnal futtatja az ügynököt (az adat-commitok nem).
* **Helyben:** `python figyelo/agent/agent.py --force` (csak egyes csoportok: `AGENT_ONLY=flights,danube`).
* Nyilvános repóban 60 nap aktivitás nélkül a GitHub letiltja az ütemezett workflow-kat; az *Enable workflow* gombbal kapcsolható vissza.

## Ellenőrzés

1. *Actions* → **figyelo-ugynok**: a napló csoportonként `OK …`, `HIBA …: ok` vagy `KIHAGYVA …` sort ír.
2. Az adat-commitok üzenete `figyelo: adatfrissítés …`, és csak a `figyelo/data/` fájljait érintik.
3. Az oldal fejléce: „Az ügynök működik / késik / nem frissít”; alul a *Források állapota* tábla és az *Eseménynapló*.

## Értesítések

* **GitHub-issue:** naponta legfeljebb egy `figyelo-ertesites` címkéjű issue készül, a további események hozzászólásként kerülnek rá. Események: súlyosnak jelölt Hungária körúti közlemény, új budapesti hajózási hirdetmény, legalább 60 perces légi késés, tartós forráshiba (6 egymást követő hibás ellenőrzés). Hogy erről e-mailt vagy mobilértesítést kapsz-e, a GitHub-fiókod beállításaitól függ (*Settings → Notifications*, a repó *Watch* gombja).
* **Próba:** írd át az `agent/notify-test.txt` tartalmát (pl. `proba-2`); a következő futás próbaüzenetet küld.
* Az állapot „beállítva, kézbesítés nem igazolt”, amíg a tulajdonos meg nem erősíti, hogy megkapta.
* **ntfy (opcionális, nincs beállítva):** `NTFY_TOPIC` repótitok megadása után a `notify.py` oda is küld.

## Titkok

Titkot soha ne írj fájlba vagy csevegésbe: *Settings → Secrets and variables → Actions → New repository secret*. Jelenleg egyik sem kötelező (`NTFY_TOPIC` opcionális).

## Kézi tartalom (`data/editorial.json`)

* `featured`: a kiemelt hír szerkesztői döntés. Csak `"approved": true` mellett jelenik meg; mezők: `title`, `url`, `source`, `summary` (semleges), `published`, `selected_at`.
* `markets`: vásárok időszaka, nyitvatartása, forrása és az ellenőrzés dátuma; a lejártat az oldal a dátum alapján jelöli.
* `rail`, `cameras`: a vizsgálat eredménye és dátuma. Vasúti levélminta: `docs/vasuti-adatigenyles.md`.

## Források

Open-Meteo (CC BY 4.0; a böngésző élőben kéri le, az ügynök pillanatképe a tartalék) · police.hu Útinfo · BKK forgalmi hírek (csak az előre tervezett változások) · PannonRIS hajósoknak szóló hirdetmények és PDF-ek · Budapest Airport járatinformáció · adsb.lol és adsb.fi (ODbL) · Telex RSS · © OpenStreetMap közreműködők (ODbL).
