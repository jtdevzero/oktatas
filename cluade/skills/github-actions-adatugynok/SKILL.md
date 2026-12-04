---
name: github-actions-adatugynok
description: Ütemezett, önállóan futó adatfrissítő ügynök tervezése és üzemeltetése GitHub Actions-szel egy GitHub Pages-en közzétett statikus oldalhoz – cron-korlátok, párhuzamos futások és push-ütközések kezelése, csak egy adatkönyvtár commitolása, szívverés, szüneteltetés, értesítés (GitHub-issue, ntfy), leállítás/újraindítás/ellenőrzés leírása. Használd, amikor egy weboldal adatait rendszeresen (pl. 5–60 percenként) frissíteni kell akkor is, amikor senki nem nézi; amikor „figyelő ügynököt”, „automatikus frissítést”, „cron jobot”, „ütemezett workflow-t” kérnek GitHub-repóhoz; vagy amikor egy meglévő Actions-ütemezés késik, nem fut, túl sok commitot csinál vagy értesítést kell hozzá adni.
---

# Ütemezett adatügynök GitHub Actions-szel

## 1. Előbb mérd fel – ne feltételezz

Mielőtt bármit építesz, derítsd ki és írd le:

* **Hogyan közzétett az oldal?** `gh api repos/{o}/{r}/actions/workflows` – ha csak `pages-build-deployment` (dynamic) van, akkor branch-alapú Pages (pl. `main` / gyökér). Ezt ne cseréld Actions-alapú közzétételre, mert az a többi oldal közzétételét is megváltoztatja.
* **Ki ír még a repóba?** Nézd meg a commit-történetet (pl. egy másik ügynök 10 percenként commitol a gyökérbe) – ebből jön az ütközéskezelés és a Pages-buildkorlát kérdése.
* **Mihez van jogod?** Pusholhatsz-e a `main`-re? Indíthatsz-e `workflow_dispatch`-et (a futtató tokenje ezt gyakran nem engedi: HTTP 403)? Létrehozhatsz-e titkot? Amit nem tudsz, azt a felhasználónak kell megtennie – mondd ki.
* **Fontos:** az ütemezett (`schedule`) workflow **csak az alapértelmezett ágon** fut. Egy feature-ágon lévő workflow-fájl nem indul el.

## 2. Az ütemező valós képességei (ezt mondd el a felhasználónak)

* A legrövidebb cron-intervallum 5 perc; a 10 perc megengedett.
* A futás **best effort**: terheléskor 5–30+ percet késhet, ritkán ki is maradhat; az óra elején a legrosszabb. Használj eltolt percet: `3-59/10 * * * *`.
* Egy új ütemezett workflow első futása is késhet (akár egy órát is).
* Nyilvános repóban 60 nap aktivitás nélkül a GitHub letiltja az ütemezett workflow-kat.
* A branch-alapú Pages-buildre puha korlát vonatkozik (~10 build/óra); minden commit buildet indít.

Ezért: soha ne ígérj pontos vagy folyamatos frissítést. Az oldal mutassa minden adatcsoportnál az utolsó sikeres ellenőrzést, és jelezze, ha az túl régi.

## 3. Architektúra

* **Szétválasztás:** a megjelenítés (HTML/CSS/JS) és az adat (`data/*.json`) külön fájlban. Az ügynök csak a JSON-t írja, így nem ronthatja el a dizájnt, a térképeket vagy a grafikonokat, és a diffek kicsik maradnak.
* **Csoportonkénti eredmény:** `status`, `data`, `data_time`, `last_success`, `last_attempt`, `error`, `stale_after_min`, `sources`. Hibánál az előző `data` marad (lásd a `megbizhato-adatmegjelenites` skillt).
* **Commit csak érdemi változáskor:** ujjlenyomat az adatokról, a gyorsan változó, alacsony prioritású csoportok (időjárás, pillanatképek) nélkül; ezeket egy **szívverés** viszi legfeljebb 30 percenként.
* **Gyorsítótár** (`data/cache/`): letöltött cikkek, PDF-elemzések – csökkenti a terhelést és a futásidőt (első futás kb. 3–4 perc, utána kb. 1–2 perc).

Sablonok: `assets/workflow.yml` (workflow), `assets/publish.sh` (csak az adatkönyvtár commitolása, ütközéskezeléssel), `assets/notify.py` (GitHub-issue + ntfy).

## 4. Párhuzamosság és ütközések

* `concurrency: { group: <név>, cancel-in-progress: false }` – egyszerre egy futás.
* A push előtt más is pusholhat (másik ügynök, ember). A `publish.sh`:
  1. lementi az új adatkönyvtárat,
  2. commitol és pushol,
  3. elutasítás esetén `fetch` + `reset --hard origin/main`, visszamásolja **csak a saját adatkönyvtárát**, és újrapróbálja (4×, növekvő várakozással).
* A `git add` csak az adatkönyvtárra vonatkozzon – soha ne `git add -A`.
* Fejlesztéskor saját pushnál is `git fetch` + `merge` (ne force push), és ellenőrizd, hogy a más által kezelt fájlok (pl. a gyökér `index.html`) változatlanok: `git diff origin/main -- index.html`.

## 5. Vezérlés

* **Leállítás:** Actions → workflow → „…” → Disable workflow (ajánlott), vagy egy `PAUSED` fájl a repóban, amelyet az első lépés ellenőriz.
* **Újraindítás:** Enable workflow / a `PAUSED` törlése.
* **Kézi futtatás:** `workflow_dispatch` → Run workflow (a felhasználó a webes felületen).
* Írd le mindezt egy README-ben, a napló értelmezésével együtt (csoportonként `OK …` / `HIBA …` sorok).

## 6. Értesítések – csak ellenőrzötten

* **GitHub-issue** (`permissions: issues: write`, `GITHUB_TOKEN`): kiemelt eseménynél egy címkézett issue. A tulajdonost a GitHub a saját beállításai szerint értesíti (e-mail, mobilalkalmazás).
* **ntfy push:** `POST https://ntfy.sh/<téma>?title=…&priority=…&click=…`, a téma titokként (`NTFY_TOPIC`). A nem latin-1 karaktereket (ő, ű) query-paraméterben küldd, ne HTTP-fejlécben.
* **Próba:** egy `notify-test.txt` tartalmának változása próbaüzenetet küld; az eredmény egy állapotfájlba kerül, amelyet az oldal megjelenít.
* A „működik” állítás feltétele: a küldés sikeres a naplóban **és** a felhasználó megerősítette, hogy megkapta. Addig: „beállítva, kézbesítés nem igazolt”.
* A sikertelen workflow-futásokról a GitHub maga is küldhet e-mailt – ez a felhasználó beállításaitól függ, ne állítsd ellenőrzés nélkül.

## 7. Ellenőrzés a végén

1. `gh api repos/{o}/{r}/actions/workflows/<fájl>/runs` – van-e `completed` / `success` futás? Linkeld.
2. Van-e a futás után adat-commit, és csak az adatkönyvtárat érinti-e?
3. A Pages-címről letöltve (`curl …/data/dashboard.json`) az új `generated_at` látszik-e? A Pages-build 1–3 percig tart.
4. Ha nincs futás: ne állíts működést. Írd le, mi hiányzik (pl. „az ütemezett futás még nem indult el, kézi indításhoz: Actions → Run workflow”).
