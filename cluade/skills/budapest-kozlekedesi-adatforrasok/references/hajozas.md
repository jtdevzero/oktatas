# Hajózás – PannonRIS

## Hirdetménylista (HSZH)

`https://pannonris.hu/hszh` – egyetlen oldal, kb. 75–85 érvényes tétel (Duna, Tisza, mellékágak). Egy kártya:

```html
<div class="card" id="117/Du/2026">
  … <a href="https://pannonris.hu/pdf/117_Du_2026" …><p class="card-title">117/Du/2026 - Ideiglenes közlekedési rend a Duna 1542,5 fkm és 1516 fkm közötti szakaszán</p></a>
  <p class="card-text">Hirdetmény | Duna | Tárgy: Forgalmi rend | Publikálás ideje: 2026.11.26 17:50:14</p>
  <p class="card-text"><small>Érvényesség: 2026.11.26 17:55:00 - 2029.11.26 17:00:00</small></p>
  [opcionális] A Hatóság ezzel a HSZH-val visszavonja a(z) 021/Ti/2026 HSZH-t
</div>
```

* Típus: Hirdetmény / Tájékoztató / Visszavonó. Tárgy: Nincs / Forgalmi rend / Gázlók / Munkavégzés / Esemény / Zárlat.
* A szám lehet összetett: `075/Du/2026,024/DuM/2026`. A `DuM` a mellékágakat jelöli (Óbudai-Duna-ág, Újpesti-öböl, Ráckevei-Soroksári-Duna-ág stb.); a `Ti` a Tiszát.
* **Visszavonás:** gyűjtsd ki a „visszavonja a(z) X HSZH-t” számokat, és a visszavont tételeket hagyd ki.
* **Validáció:** 10-nél kevesebb felismert kártya = szerkezeti hiba.

## Hely: folyamkilométer (fkm)

Formák a címekben: `1542,5 fkm`, `1527 fkm – 1526 fkm`, `1447+950 fkm` (= 1447,95), `1554,0 – 1555,0 fkm` (az első szám után nincs „fkm”), `1639,4 fkm`. A Duna magyar szakasza kb. 1433 (déli határ) – 1850 (Rajka).

* **Budapest:** kb. 1630–1660 fkm, valamint a fővárosi mellékágak kulcsszavai: Óbudai-Duna-ág, Újpesti-öböl, Kvassay(-zsilip), Budapest-Csepel, Csepeli Szabadkikötő, Hajógyári-sziget. A „budapesti” szó a **címben** jó jel; a **PDF-szövegben** viszont nem, mert ott a hatóság (BFKH, Budapest) címe mindig szerepel.
* **Paks:** kb. 1516–1545 fkm, vagy „Paks” a címben. Mindig külön jelenjen meg, egyértelmű „nem Budapest” jelzéssel.
* Ha sem a cím, sem a szöveg nem ad helyet: „hely nem megállapítható” – ne sorold Budapesthez.

## PDF-szöveg ellenőrzése

`https://pannonris.hu/pdf/<szám_alulvonással>` – kb. 1 MB-os, 2–6 oldalas PDF. `pypdf`-fel olvasható (`PdfReader(io.BytesIO(raw)).pages[i].extract_text()`). Vedd ki belőle az fkm-értékeket, és vesd össze a címmel (±1 km): így „hely a szövegben ellenőrizve” vagy „cím és szöveg eltér”. A szöveg tartalmazza a pontos időszakokat és feltételeket is (pl. a 115/Du/2026 a Paks melletti zárlat ideiglenes feloldása). Gyorsítótárazd a `szám|publikálás ideje` kulcson, futásonként legfeljebb ~8 új PDF-et tölts le, a budapesti/paksi tételeket előre véve.

## Kiegészítő oldal

`https://pannonris.hu/paks_info` – „Kiegészítés a 117/Du/2026 számú hajózási hirdetményhez: …” jellegű rövid szöveg (pl. alacsony vízállás miatt nem áll rendelkezésre az előfogat-hajó). Mutasd a paksi blokkban, a lekérés idejével.

## Besorolás a megjelenítéshez

* „korlátozás / zavar”: tárgy Zárlat/Esemény/Munkavégzés/Gázlók, vagy a címben zárlat, korlátoz, szűkítés, lezár, alacsony vízállás, kotrás, hídépítés, felújítás, ideiglenes.
* „tartós közlekedési szabály”: több éves érvényességű általános rendelkezések. Budapestnél ezeket is mutasd, de külön jelölve.
* Kizárható zaj: kikötőrendek, üzemeltetési szabályzatok, ERI/utaslista-tájékoztatók.
* Fázis: `valid_from ≤ most ≤ valid_to` → aktuális; `valid_from > most` → tervezett; lejárt → kihagyva.
