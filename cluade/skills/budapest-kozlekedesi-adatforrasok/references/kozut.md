# Közút és közösségi közlekedés

## police.hu – Utinfo

Listák (Drupal, `?page=1`, `?page=2` lapozással):

* Baleseti hírek: `https://www.police.hu/hu/hirek-es-informaciok/utinfo/baleseti-hirek` (jellemzően országos, főúti teljes lezárások)
* Forgalmirend-változások: `https://www.police.hu/hu/hirek-es-informaciok/utinfo/forgalmirend-valtozasok` (BRFK: rendezvények, delegációk, mérkőzések, futóversenyek; plusz napi „Pénteki forgalomkorlátozások Budapesten” útfelújítási listák)
* Van még: `utinfo/teruletlezarasok`

Egy listaelem szerkezete:

```html
<article>
  <header><h1><a href="/hu/hirek-es-informaciok/utinfo/forgalmirend-valtozasok/ideiglenes-forgalomkorlatozas-kispesten-15">Cím</a></h1></header>
  <footer><time datetime="2026-12-04 11:31">…</time>
    <span class="location">Budapesti Rendőr-főkapitányság</span></footer>
  <div class="content"><div class="lead-text"><p>Lead…</p></div></div>
</article>
```

A cikk teljes szövege az első `<div class="content">` blokkban van; a „A megjelenítéshez nyissa meg a térképet…” mondattól kezdve vágd le. A szöveg tartalmazza az utcákat és az időszakot („2026. december 6-án 14 órától 22 óráig … Temető közt”).

Budapest-szűrés: a cím vagy a `location` tartalmazza „Budapest” / kerületnév / „Budapesti Rendőr-főkapitányság”. Rendezvény-szűrés kulcsszavakkal: rendezvény, futóverseny, mérkőzés, delegáció, felvonulás, koncert, ünnep, megemlékezés, demonstráció, vásár, verseny, advent, mikulás stb. A napi útfelújítási listákat (`^(hétfői|…|vasárnapi) forgalomkorlátozások`) külön kezeld.

## BKK forgalmi hírek

* Lista: `https://bkk.hu/menetrend-utazastervezes/forgalmi-hirek/` – csempék: `<a aria-label="Cím" class="tilefill boxfill" href="https://bkk.hu/menetrend-utazastervezes/forgalmi-hirek/<slug>.<id>/">` belül `<span class="tile-date">2026.12.04. 12:18</span>`. Ez az **előre tervezett** változások listája.
* Cikk: `<article class="details-cnt …">…</article>` (a `<h1 class="content-title">` és `<p class="content-date">` levágandó). Ne a `<main>`-t vedd: abban kapcsolódó hírek vannak, amelyek hamis dátumokat adnak.
* A váratlan zavarok BKK FUTÁR API-ja kulcsot igényel – kulcs nélkül ne használd.

## Időszak kiolvasása (magyar szöveg)

Használd a `megbizhato-adatmegjelenites` skill `scripts/hu_dates.py` szkriptjét. Buktatók, amelyekbe ténylegesen belefutottunk:

* „Március 15. tér” – utcanév, nem dátum (ha a dátumot tér/utca/út/híd/rakpart követi, hagyd ki).
* „november 30-tól december 18-ig” – tartomány; „december 4-én és 5-én” – különálló napok (ma akkor aktuális, ha a mai nap köztük van).
* „szombaton”, „ezen a hétvégén” – a közzététel napjához viszonyítva oldd fel, és csak akkor, ha a címben nincs explicit dátum.
* BKK-nál a cím dátumai a legmegbízhatóbbak; a szövegben korábbi, már lezárult időszakok is szerepelhetnek.
* „FRISSÍTVE!” jelölésű BKK-cikk: a szöveg hosszabbított záró dátumot tartalmazhat a címben szereplőnél.
* Évváltás: decemberben közzétett „január 6-ig” → következő év.

## Útszakasz (pl. Hungária körút) figyelése

Kulcsszó („hungária”) a police.hu két listájának címében/leadjében és cikkszövegében, a BKK-címekben és a Telex RSS cím/leírás mezőiben. 72 órás ablak + minden még aktuális/tervezett tétel. Súlyosság csak a szövegben szereplő szavak alapján (halálos, súlyos, teljes útlezárás, lezárták…) – egyébként „nem ismert”. Ha nincs találat: „az ellenőrzött forrásokban nem jelent meg” – ez nem bizonyítja, hogy nincs esemény.

## Telex RSS

`https://telex.hu/rss` – RSS 2.0, `pubDate` RFC 822 (`%a, %d %b %Y %H:%M:%S %z`), kb. 50 tétel. Időnként 403 – kezeld forráshibaként. Automatikus címlista; nem szerkesztői válogatás.
