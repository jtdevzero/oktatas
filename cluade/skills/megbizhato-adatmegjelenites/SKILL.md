---
name: megbizhato-adatmegjelenites
description: Szabályok és eszközök ahhoz, hogy egy (magyar nyelvű) információs dashboard csak ellenőrzött adatot mutasson, átláthatóan – forrás + adat időpontja + utolsó sikeres ellenőrzés minden adatcsoportnál, friss/elavult/nem elérhető állapot, aktuális/előrejelzés/tervezett/lejárt/korábbi pillanatkép megkülönböztetése, magyar dátumok és időszakok kiolvasása közleményekből (szkript), szerkesztői és automatikus tartalom elkülönítése, akadálymentes állapotjelzés és grafikon. Használd minden olyan oldalnál vagy ügynöknél, amely élő vagy rendszeresen frissített adatot (közlekedés, időjárás, hírek, események, késések, hirdetmények) jelenít meg, főleg ha hiányzó vagy hibás forrás is előfordulhat, vagy ha magyar szövegből kell dátumot kinyerni.
---

# Megbízható adatmegjelenítés

A cél, hogy az olvasó minden számról és állításról tudja: honnan származik, mikori, és mennyire bízhat benne. A leggyakoribb kár nem a hiányzó adatból, hanem a **hallgatólagosan félreérthető** adatból jön (pl. üres lista = „nincs baleset”).

## 1. Minden adatcsoporthoz három idő és egy állapot

* **Forrás** (link), **adat időpontja** (amit a forrás mond: mérés, közzététel, érvényesség), **utolsó sikeres ellenőrzés** (amikor az ügynök sikeresen lekérte).
* Állapot (szövegesen is, ne csak színnel):
  * **Friss** – sikeres és nem régebbi, mint a csoport `stale_after_min` értéke;
  * **Elavult** – túl régi, vagy forráshiba után a legutóbbi jó adat látszik („Elavult – forráshiba”);
  * **Nem érhető el** – még sosem volt sikeres adat.
* Az állapotot a **kliens** számolja a mostani időhöz képest, így akkor is „Elavult”-at mutat, ha maga az ügynök állt le.

## 2. Hiány ≠ nemleges állítás

* Ha egy szűrésre nincs találat: „Az ellenőrzött forrásokban (felsorolva) az elmúlt N órában nem jelent meg … – ez nem bizonyítja, hogy nincs ilyen esemény.”
* Ha egy forrás hibás: írd ki a hibát, és **ne** írd, hogy „nincs késés”.
* Szerkezetileg gyanús válasz (0 tétel ott, ahol mindig van) hiba, nem üres eredmény.

## 3. Időbeli kategóriák – vizuálisan és szövegesen elkülönítve

| Kategória | Jelvény | Mikor |
|---|---|---|
| Aktuális | „Aktuális” | most érvényes / ma érintett |
| Előrejelzés | „Előrejelzés” | modell vagy jóslat (pl. órás hőmérséklet) |
| Tervezett | „Tervezett” | jövőbeli kezdés |
| Megtörtént | „Megtörtént” | múltbeli esemény (baleset) |
| Lejárt | „Lejárt” | véget ért; az aktuális nézetből kikerül vagy külön fülre megy, és néhány nap után eltűnik |
| Korábbi pillanatkép | „Korábbi pillanatkép” | mintavételes megfigyelés egy múltbeli pillanatban |

Magyar közleményekhez: `scripts/hu_dates.py` (`extract_dates`, `weekday_dates`, `is_ranged`, `classify_timing`). Önteszt: `python scripts/hu_dates.py`. Különálló napoknál („december 4-én és 5-én”) csak akkor „aktuális”, ha a mai nap köztük van.

## 4. Szerkesztői kontra automatikus tartalom

* A **szerkesztői választást** (pl. „Kiemelt hír”) így jelöld, és ne állítsd objektív ténynek, hogy ez a nap legfontosabb híre. Kell hozzá semleges összefoglaló, közzétételi dátum, közvetlen forráslink és a kiválasztás időpontja. 3 napnál régebbi választásnál jelezd, hogy azóta lehetnek újabb fejlemények.
* Az **automatikus listákat** („Friss címek”) jelöld automatikusnak, nem válogatottnak.
* A kézi tartalmat (vásárok időpontjai, vizsgálati eredmények) külön fájlban tartsd, az ellenőrzés dátumával; a lejártat a kliens a dátum alapján jelölje.

## 5. Összevetés csak összehasonlítható adaton

Két mennyiséget (pl. vasúti és légi késés) csak azonos kör, időszak és mérési mód mellett vess össze. Ha ez nincs meg, mutasd őket külön, és írd le, miért nem összevethetők.

## 6. Akadálymentesség (WCAG AA felé)

* A szín mellett mindig szöveg: a jelvény szövege maga az állapot.
* Kontraszt ≥ 4.5:1 a szövegre; sötét témánál világos, telített jelvény-szövegszín sötét háttéren.
* Billentyűzet: „Ugrás a tartalomra” link, látható `:focus-visible` keret, fülek nyílbillentyűvel, térképjelölők Tab + Enterrel elérhetők (Leaflet: `keyboard: true`, `alt`/`title`).
* Grafikon: a `role="img"` konténer kapjon `aria-label`-t a tényleges értékekkel, és legyen mellette „Táblázatos nézet” (`<details>` + `<table>`).
* Képernyőolvasó: `aria-live="polite"` a betöltött állapotoknál, `role="alert"` a hibáknál.
* Mobil: ne legyen vízszintes túlcsordulás; a táblák görgethető konténerben legyenek.
