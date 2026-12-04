# Légi közlekedés

## Budapest Airport – járatinformáció

A repülőtér nyilvános járatoldala (`https://www.bud.hu/jaratok-es-utazas/jaratinformacio/indulo-jaratok` és `/erkezo-jaratok`) ezt a végpontot használja:

```
GET https://www.bud.hu/ajax/flight-search?direction=departures|arrivals&date=YYYY-MM-DD&time=HH:00&locale=hu
Accept: application/json, X-Requested-With: XMLHttpRequest
```

* `time` páros óra (00:00, 02:00, … 22:00), a válasz a kezdőidőtől számított **2 órás ablak**. `date` csak tegnap / ma / holnap lehet (az oldal `dateOptions` szerint).
* `robots.txt`: `Crawl-delay: 10` – tarts legalább 10 s szünetet két kérés között. 8 kérés (4 ablak × 2 irány) ≈ 80 s.
* Elem: `flightNumber` („W6 2485”), `airline.name`, `destination`/`city`, `date` („2026.12.04.”), `planned` („12:00”), `expected` („12:45” vagy null), `status.type` + `status.text` (departed/Felszállt, landed/Leszállt, delayed/Késik, expected/Várható, scheduled, taxied/Elgurult, cancelled/Törölve), `lastUpdate` („13:03”, a forrás frissítési ideje), `url` (járatoldal), `uniqueAutoId`.
* Késés = `expected − planned` percben; éjfélátlépésnél ±24 óra korrekció. A departed/landed állapotnál ez a repülőtér által közölt **tényleges**, egyébként **várható** idő – jelöld.
* Légitársaság-szűrés: Wizz Air = név vagy W6/W4/W9/5W előtag; Ryanair = név vagy FR/RK előtag (a Malta Air / Buzz is FR számmal repülhet).
* A törölt járatokat külön listázd, ne késésként.
* Mindig írd ki a vizsgált kört (légitársaságok, irányok, menetrendi ablak) és az adatok frissességét.

## Repüléskövetés (ADS-B)

| Forrás | Végpont | Feltétel |
|---|---|---|
| adsb.lol | `https://api.adsb.lol/v2/point/{lat}/{lon}/{radius_nm}` → `ac[]`, `now` (ms) | ODbL, attribúció kell; jövőben kulcs lehet |
| adsb.fi | `https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{nm}` → `aircraft[]`, `now` (s) | személyes, nem kereskedelmi; ~1 kérés/s |
| airplanes.live | – | regisztrációt / kapcsolatfelvételt kér (403) |
| OpenSky | `opensky-network.org/api/states/all` | felhős IP-kről gyakran nem érhető el |

Mezők: `hex`, `flight` (hívójel), `r` (lajstrom), `t` (típus), `lat`, `lon`, `alt_baro` (láb vagy „ground”), `seen_pos` (s), `nac_p`, `mlat`.

**Átrepülés megállapítása:** csak a lekérdezés pillanatában, `seen_pos ≤ 30 s`, a levegőben, és a pozíció az útszakasz tengelyétől ≤ 300 m-re. Pozíció-bizonytalanság NACp szerint (11: <3 m, 10: <10 m, 9: <30 m, 8: <93 m, 7: <185 m, 6: <556 m). A 10 perces mintavétel a közbenső átrepüléseket nem látja; a lefedettség közösségi vevőktől függ. Ezt mindig írd ki, és soha ne állíts teljes körű megfigyelést.

## Útgeometria (OpenStreetMap, Overpass)

```
[out:json][timeout:40];way["highway"]["name"="Hungária körút"](47.47,19.05,47.55,19.15);out geom;
```

POST `https://overpass-api.de/api/interpreter` (`data=` form mező). Validáld (≥2 vonal, ésszerű hossz), tárold, és csak 30 naponta frissítsd. Tartalék tükör: `https://overpass.kumi.systems/api/interpreter`. Attribúció: © OpenStreetMap közreműködők (ODbL).
