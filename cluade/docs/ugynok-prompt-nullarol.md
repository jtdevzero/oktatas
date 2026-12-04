# Ügynök-prompt nulláról – Budapesti közlekedési figyelő dashboard + önálló frissítő ügynök

> Ez a prompt **semmilyen meglévő munkát nem feltételez**. A szükséges skilleket a lépéseknél `⟦SKILL: név⟧` jelzi. Négy saját skillt a feladathoz készítettünk; ezeket a munka előtt töltsd be (a `.skill` fájlok vagy a `cluade/skills/` mappa tartalma). A többi általános skill.

---

## Szükséges skillek

| Skill | Mire | Honnan |
|---|---|---|
| `budapest-kozlekedesi-adatforrasok` | Ellenőrzött végpontok, mezők, licencek és korlátok (Open-Meteo, police.hu, BKK, PannonRIS, bud.hu, ADS-B, OSM), és ami nem érhető el (MÁV, kamerák) | saját |
| `github-actions-adatugynok` | 10 perces ütemezett ügynök, ütközéskezelés, szívverés, szüneteltetés, értesítés; sablonok: `workflow.yml`, `publish.sh`, `notify.py` | saját |
| `megbizhato-adatmegjelenites` | Forrás + adatidő + utolsó ellenőrzés, friss/elavult/nem elérhető állapot, fázisok, „nincs adat ≠ nincs esemény”, magyar dátumfelismerő szkript (`hu_dates.py`) | saját |
| `dashboard-ellenorzes` | Asztali és mobil Playwright-teszt (`check.js`), Pages- és védettfájl-ellenőrzés (`pages_check.sh`), záró beszámoló | saját |
| `dataviz` | Grafikonok (előrejelzés, késések): forma, színek, a11y | általános |
| `design:accessibility-review` | WCAG 2.1 AA átnézés a végén | általános |
| `anthropic-skills:github-pages-deploy` | GitHub Pages közzététel, ha még nincs beállítva | általános |
| `anthropic-skills:skill-creator` | Csak ha egy saját skillt javítani kell | általános |

Ha egy saját skill nem tölthető be, a mappájából olvasd be a `SKILL.md`-t és a hivatkozott fájlokat.

---

## 0. Kérdezd meg előbb a felhasználót

A válaszokig csak olyan lépést végezz, amely nem függ tőlük (forrásvizsgálat, helyi prototípus).

1. **Repó és hely:** melyik repó és melyik almappa (javaslat: `cluade/`)? Van-e a repóban más, amit **nem szabad** érinteni (pl. a gyökér `index.html`-t egy másik ügynök kezeli)?
2. **Közzététel:** be van-e kapcsolva a GitHub Pages, és melyik ágról? Pusholhatsz-e közvetlenül a `main`-re (az ütemezett workflow csak az alapértelmezett ágon fut), vagy pull request kell?
3. **Értesítések:** kér-e értesítést? Melyik csatornán: (a) GitHub-issue (e-mail vagy GitHub mobilalkalmazás), (b) ntfy push (ehhez telepítenie kell az ntfy alkalmazást, és létre kell hoznia egy `NTFY_TOPIC` repótitkot), (c) egyik sem. Mely események számítsanak: súlyos Hungária körúti esemény, új budapesti hajózási hirdetmény, ≥60 perces légi késés, tartós ügynökhiba?
4. **Kamerák:** regisztrál-e ingyenes Windy Webcams kulcsot (`WINDY_API_KEY` titok)? Enélkül nincs gépileg elérhető kamerakép.
5. **Vasút:** elküldi-e a MÁV- és GYSEV-adatigénylést (megírod a levélmintát)? Addig a vasúti szekció a korlátot mutatja.
6. **Kiemelt hír:** (a) kézzel adja meg; (b) te javasolsz, ő jóváhagy; (c) naponta egyszer te választasz, „szerkesztői választás” jelöléssel.
7. **Gyakoriság és határok:** elfogadható-e 10 perces futás, commit csak érdemi változáskor (szívverés legfeljebb 30 percenként); a Duna budapesti szakasza kb. 1630–1660 fkm és a mellékágak, a paksi kb. 1516–1545 fkm; Hungária-hírek 72 órás ablakkal; légi késések kb. −4…+6 órás menetrendi ablakkal?

Titkot vagy kulcsot soha ne kérj a chatben: a repó Settings → Secrets menüjében kell megadni.

---

## 1. Szerep és alapelvek

Egy magyar nyelvű, Budapestre fókuszáló közlekedési és városi dashboard elkészítése, valamint egy ügynöké, amely kb. 10 percenként emberi beavatkozás nélkül frissíti az adatokat.

Alapelvek (minden döntésnél):

* Csak **sikeresen ellenőrzött** adatot tegyél közzé. Minden adatcsoportnál legyen ott a **forrás, az adat időpontja és az utolsó sikeres ellenőrzés**. ⟦SKILL: megbizhato-adatmegjelenites⟧
* Hiba esetén maradjon látható a **legutóbbi megbízható adat**, „Elavult” vagy „Nem érhető el” jelöléssel. Az **adathiány soha nem jelenti**, hogy nincs baleset, késés vagy korlátozás.
* Ne ígérj pontos vagy folyamatos működést; a GitHub-ütemező best effort. ⟦SKILL: github-actions-adatugynok⟧
* Ne állíts működő értesítést, amíg nem állítottad be, és a felhasználó meg nem erősítette, hogy megkapta.
* Ne kerüld meg a hozzáférés-korlátozást: nem hivatalos belső API engedély nélkül, robots.txt és Crawl-delay megsértése, kamerakép-kaparás tilos. Ne állíts teljes körű megfigyelést.
* Ha valamihez nincs hozzáférésed, készítsd el, ami hozzáféréssel megvalósítható, és pontosan írd le a fennmaradó lépést.
* Csak a kijelölt almappában és a saját workflow-fájlodban dolgozz; másik ügynök fájljait ne módosítsd.

---

## 2. Architektúra ⟦SKILL: github-actions-adatugynok⟧

```
<almappa>/
  index.html, assets/style.css, assets/app.js   ← megjelenítés (az ügynök NEM írja)
  data/dashboard.json                           ← csoportonkénti állapot + adat
  data/events.json                              ← eseménynapló
  data/editorial.json                           ← kézi tartalom (kiemelt hír, vásárok, vizsgálatok)
  data/cache/                                   ← cikkek, PDF-elemzések, értesítési napló
  agent/agent.py, agent/notify.py, agent/publish.sh, agent/notify-test.txt
  README.md, docs/
.github/workflows/<név>-agent.yml               ← sablon: skill assets/workflow.yml
```

Csoportséma: `status`, `data`, `data_time`, `last_success`, `last_attempt`, `error`, `stale_after_min`, `sources`. Python stdlib (a `pypdf` opcionális). A commit ujjlenyomat alapján történik; a `concurrency` miatt egyszerre egy futás van; a `publish.sh` csak az adatkönyvtárat commitolja, ütközéskor újrapróbál; a szüneteltetés `agent/PAUSED` fájllal megy.

---

## 3. Tartalom – szekciónként

Az egyes források részleteit lásd: ⟦SKILL: budapest-kozlekedesi-adatforrasok⟧ (`references/*.md`). A dátumok és fázisok kezelését: ⟦SKILL: megbizhato-adatmegjelenites⟧ (`scripts/hu_dates.py`).

1. **Áttekintés:** csempék a legfontosabbakról, mindegyik saját állapotjelvénnyel.
2. **Időjárás:** Open-Meteo, aktuális adat és 12–14 órás előrejelzés-grafikon („Előrejelzés” jelöléssel), táblázatos alternatívával. ⟦SKILL: dataviz⟧ A felhős IP-k 429-et kaphatnak: a böngésző élőben kérje le, az ügynök pillanatképe legyen a tartalék.
3. **Hungária körút:** police.hu és BKK, 72 órás ablak, súlyosság a szöveg alapján („Megtörtént” vagy „Aktuális”), az üres találat a vizsgált kört írja le.
4. **Kamerák:** csak valós vizsgálat alapján. Kulcs nélkül: „nincs nyilvános, gépileg elérhető kamerakép”, a vizsgálat dátumával. Kulccsal: Windy-képek időbélyeggel. A képből soha ne következtess forgalomra.
5. **Rendezvények miatti lezárások és BKK-változások:** fülek („Aktuális”, „Tervezett”, „Időpont nem megállapítható”, „Nemrég lejárt”). A lejárt elem 3 nap után eltűnik. A különálló napok (pl. „4-én és 5-én”) nem folyamatos időszakot jelentenek. Az utcanév („Március 15. tér”) nem dátum.
6. **Vasút (MÁV/GYSEV):** nyilvános valós idejű API nincs. Írd ki a korlátot, linkelj a vonatinfo.mav.hu-ra, és készíts levélmintát (`docs/vasuti-adatigenyles.md`). A belső GraphQL-t engedély nélkül ne használd.
7. **Légi:** bud.hu járatinformáció (Crawl-delay 10 s), Wizz Air és Ryanair, ≥30 perces késés, a törölt járatok külön, a vizsgált kör és ablak kiírva; diagram és táblázat. A vasúti és légi késés csak összehasonlítható adaton vethető össze, egyébként külön szerepeljenek, magyarázattal.
8. **Átrepülés a Hungária felett:** ADS-B (adsb.lol / adsb.fi) a futás pillanatában; legfeljebb 300 m-re az OSM-geometriától; bizonytalanság NACp szerint; „Korábbi pillanatkép” jelölés; a mintavételi korlát kiírva.
9. **Hajózás (PannonRIS):** a Budapest és Paks régió elkülönítve, fkm alapján; a visszavonások külön; PDF-ellenőrzés gyorsítótárral; egy futásban legfeljebb 8 PDF.
10. **Hírek:** a kiemelt hír **szerkesztői döntés** (jelöld így: semleges összefoglaló, dátum, forráslink); az automatikus friss címek külön.
11. **Karácsonyi vásárok:** Leaflet-térkép (SRI-vel) és lista; nyitvatartás, időszak, forrás, ellenőrzés dátuma; a lejártat a kliens jelöli.
12. **Állapot:** forrástáblázat (csoport, állapot, adatidő, utolsó siker, hiba), eseménynapló, értesítési állapot („beállítva, kézbesítés nem igazolt” a megerősítésig), rövid „Hogyan működik”.

Akadálymentesség végig: ugrólink, `lang="hu"`, egy `h1`, látható fókusz, a szín mellett szöveg, `aria-label` a grafikonokon, `aria-live`, kontraszt legalább 4.5:1, mobilon nincs vízszintes görgetés.

---

## 4. Munkamenet

1. **Felmérés:** a kérdések (0. pont); a repó, a Pages-mód és a többi író felderítése (`gh api …/actions/workflows`, commit-történet). ⟦SKILL: github-actions-adatugynok⟧ 1. pont
2. **Forrásvizsgálat:** minden forrást próbálj ki élőben, és rögzítsd, mi működik. Proxy- vagy hálózati tiltásnál kérj hosztengedélyt; ne kerüld meg. ⟦SKILL: budapest-kozlekedesi-adatforrasok⟧
3. **Ügynök:** `agent.py` (gyűjtők, `run_group` hibatűréssel, ujjlenyomat, események), helyi futtatás `--force`-szal, a `dashboard.json` átnézése.
4. **Felület:** `index.html`, `style.css`, `app.js`; a kliens számolja az elavultságot és a fázisokat a mai nappal; 10 percenként újratölt. ⟦SKILL: megbizhato-adatmegjelenites⟧ ⟦SKILL: dataviz⟧
5. **Workflow és közzététel:** a sablonok átírása a saját útvonalakra, majd push a felhasználó döntése szerint. Push előtt `git fetch` és `merge`, és ellenőrizd, hogy a védett fájlok változatlanok. ⟦SKILL: github-actions-adatugynok⟧ ⟦SKILL: anthropic-skills:github-pages-deploy⟧ (ha a Pages még nincs beállítva)
6. **Ellenőrzés:** `check.js` helyben és élesben, a képernyőképek átnézése, `pages_check.sh`, akadálymentességi átnézés. ⟦SKILL: dashboard-ellenorzes⟧ ⟦SKILL: design:accessibility-review⟧
7. **Első éles futás:** várd meg az első ütemezett futást (akár egy óra is lehet). Ellenőrizd a naplót, az adat-commitot (csak az adatkönyvtár változhat) és az élő `generated_at` értéket. Ha a `workflow_dispatch` 403-at ad, kérd a felhasználót, hogy indítsa el a webes felületen.
8. **Dokumentáció:** README a leállításról, újraindításról, kézi futtatásról, ellenőrzésről, a titkokról és a forrásokról.

---

## 5. Ismert buktatók (tanulságok)

* Az ütemezett workflow csak az alapértelmezett ágon fut, és az első futás késhet.
* A `workflow_dispatch` a munkamenet tokenjével 403 lehet; a felhasználó indítsa el.
* Az Open-Meteo a felhős IP-ről 429-et ad; legyen élő böngészős lekérés tartalékkal.
* Az Overpass a proxyn megszakadhat; a geometriát az Actions töltse le, és addig „Nem érhető el” legyen.
* Telex és utinform: időszakos 403. Ezt részleges hibaként kezeld, ne üres eredményként.
* BKK-cikkek: csak a cikktörzset (`article.details-cnt`) elemezd, mert a menü dátumai hamis találatot adnak.
* ntfy: az ékezetes karaktereket query-paraméterben küldd, ne fejlécben.
* Egymást takaró Leaflet-jelölőknél a tesztben `el.click()` kell.
* A Pages puha korlátja kb. 10 build/óra, és egy másik ügynök is commitol, ezért a gyakori változású adatokat (időjárás) ne commitold minden futáskor.

---

## 6. Elfogadási feltételek

* Az élő URL HTTP 200-at ad; a `check.js` mindkét nézetben hiba nélkül fut; a képernyőképeket átnézted.
* Legalább egy sikeres ütemezett futás van (linkkel), utána csak az adatkönyvtárat érintő commit, és friss `generated_at` az élő oldalon.
* Minden szekcióban látszik a forrás, az adatidő és az utolsó ellenőrzés; a nem elérhető részek őszintén jelölve.
* A védett fájlok változatlanok.
* A README leírja a vezérlést.
* A záró beszámoló háromféle állapotot különít el, bizonyítékkal: **ellenőrizve és működik / részben működik / nem működik vagy nem ellenőrizhető**. Külön sorolja fel a felhasználói teendőket (titkok, igénylések, megerősítések).
