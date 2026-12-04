---
name: budapest-kozlekedesi-adatforrasok
description: Ellenőrzött tudás a budapesti és magyarországi közlekedési adatforrásokról – Open-Meteo időjárás, police.hu baleseti hírek és forgalmirend-változások, BKK forgalmi hírek, PannonRIS hajózási hirdetmények (HSZH), Budapest Airport járatinformáció, adsb.lol/adsb.fi repüléskövetés, Telex RSS, OpenStreetMap/Overpass, valamint a MÁV/GYSEV és a forgalmi kamerák korlátai. Használd mindig, amikor magyar közlekedési, városi, hajózási, repülési vagy vasúti adatot kell gyűjteni, feldolgozni, ütemezetten figyelni vagy dashboardon megjeleníteni – akkor is, ha a felhasználó csak annyit mond, hogy „figyeld a Hungária körutat”, „kellenek a Wizz Air-késések”, „mi van a Dunán” vagy „tedd ki a BKK-változásokat”.
---

# Budapesti közlekedési adatforrások

Ez a skill azt rögzíti, amit a források tényleges lekérdezésével derítettünk ki (2026. december). Gyűjtő írása előtt olvasd el az érintett forrás leírását a `references/` mappában; ott vannak a pontos végpontok, a HTML-szerkezet és a buktatók.

## Alapelvek – miért így

* **Csak dokumentált vagy nyilvánosan kiszolgált adat, engedély szerint.** Belső, dokumentálatlan API-t (pl. a MÁV `emma.mav.hu` / `mavplusz.hu` GraphQL-je, vonatinfo belső végpontjai) ne kérdezz le írásos engedély vagy kulcs nélkül; ezt egy biztonsági ellenőrzés is joggal megtagadja. Ne használj böngészőt utánzó User-Agentet egy tiltás (403) megkerülésére; használj azonosítható UA-t, pl. `projektnev/1.0 (+oldal-URL)`.
* **Udvarias lekérdezés.** Tartsd be a `robots.txt` `Crawl-delay` értékét (bud.hu: 10 s), gyorsítótárazd a cikkeket és PDF-eket, és ne kérd le újra, ami nem változott.
* **A szerkezetváltozás hiba, nem „nincs esemény”.** Ha egy listáról, ahol mindig van tétel, 0 tétel jön vissza, dobj hibát. Az üres lista ugyanis azt sugallná, hogy nincs baleset vagy korlátozás.
* **Megosztott IP-ről jöhet 429 vagy 403** (Open-Meteo napi kvóta, Telex időnként). Ezt kezeld forráshibaként, és tartsd meg a legutóbbi jó adatot.

## Forrástérkép

| Igény | Forrás | Részletek |
|---|---|---|
| Budapest időjárás + órás előrejelzés | Open-Meteo | `references/idojaras.md` |
| Balesetek, forgalmi korlátozások, rendezvények miatti lezárások | police.hu utinfo | `references/kozut.md` |
| Közösségi közlekedési változások | BKK forgalmi hírek | `references/kozut.md` |
| Hungária körút (vagy más útszakasz) eseményei | police.hu + BKK + Telex RSS, kulcsszóval | `references/kozut.md` |
| Duna / Tisza hajózási zavarok | PannonRIS HSZH + PDF | `references/hajozas.md` |
| Wizz Air / Ryanair késések Budapesten | bud.hu járatinformáció | `references/legi.md` |
| Repülők egy útszakasz felett | adsb.lol, adsb.fi + OSM geometria | `references/legi.md` |
| Friss hírcímek | Telex RSS | `references/kozut.md` (a végén) |
| MÁV/GYSEV késés, forgalmi kamerák | jelenleg nincs engedélyezett forrás | `references/korlatok.md` |

## Gyors ellenőrzőlista egy új gyűjtőhöz

1. Van-e a forrásnak dokumentált API-ja vagy nyilvános oldala? Mit ír a `robots.txt` és a felhasználási feltétel?
2. Mi a tétel azonosítója (URL, hirdetményszám, járat-azonosító)? Erre építsd a deduplikálást és az „új tétel” eseményt.
3. Milyen időpontot ad a forrás: a közzétételét, az esemény időszakát vagy az érvényességet? Ezek különböző dolgok; mindet külön mezőben tárold.
4. Hol a hely? Szöveges megnevezés vagy koordináta (fkm, lat/lon)? Ellenőrizd a szövegben is, ne csak a címben.
5. Mikor számít a válasz érvénytelennek (validáció)?
6. Hogyan kell feltüntetni a forrást (attribúció: ODbL, CC BY 4.0 stb.)?
