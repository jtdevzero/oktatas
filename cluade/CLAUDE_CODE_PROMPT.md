# Claude Code feladat: közlekedési és városi figyelőügynök

Dolgozz a `jtdevzero/oktatas` repóban, a meglévő `cluade/` almappában. Magyarul kommunikálj. Készíts továbbfejleszthető, ténylegesen működő figyelőügynököt és hozzá átlátható, reszponzív dashboardot. A meglévő megoldásra építs: először olvasd el a projekt dokumentációját, vizsgáld meg a `cluade/agent/`, `cluade/data/`, `cluade/index.html` tartalmát, az adatfrissítést és a telepítést. Azonosítsd, mi működik ténylegesen, mi mintaadat és mi hiányzik. Őrizd meg a működő funkciókat. Ne írd felül a repó gyökerében lévő oldalt, és ne módosíts más projekteket indok nélkül.

## Cél és megfigyelési kör

1. **Hungária körút:** forgalmi akadályok, súlyos balesetek, lezárások. Ha jogszerűen és technikailag hozzáférhető közúti kamerakép, jelenítsd meg vagy hivatkozd a forrást; csak ténylegesen elemzett képről állíts bármit. Kamerakép hiánya nem bizonyítja, hogy nincs baleset.
2. **Légi közlekedés:** Budapest induló és érkező Wizz Air- és Ryanair-járatai legalább 30 perces késéssel; járatszám, útvonal, tervezett és becsült idő, késés, állapot és forrás. Ha hozzáférhető, jelenítsd meg a Hungária körút felett repülő gépeket helyzet, magasság és időpont szerint; a repüléskövető szolgáltatások hozzáférési feltételeit és korlátait tartsd be. Repülő felettünk állításhoz használj megadott földrajzi területet, friss pozíciót és egyértelmű időbélyeget.
3. **Vasút:** országos MÁV-késések és jelentős zavarok elérhető hiteles adatokból. Vesd össze a légi késésekkel, de csak összehasonlítható idősáv, lefedettség, mértékegység és adatminta mellett. Az eltérő lefedettséget írd ki; megbízható adat nélkül ne számíts országos átlagot.
4. **Dunai hajózás:** budapesti Duna-szakaszt érintő hajózási zavarok, korlátozások; a közlemény érvényességi idejét és helyszínét különítsd el a közzétételtől.
5. **Budapesti rendezvények:** városszerte a közlekedést számottevően érintő rendezvények, lezárások, időintervallummal és térképpel.
6. **Időjárás:** aktuális budapesti adatok és releváns riasztások hiteles forrásból.
7. **A nap fontos híre:** időbélyeggel, rövid saját összefoglalóval és közvetlen forráslinkkel; jelöld, milyen szempont alapján választottad.
8. **Karácsonyi vásárok:** ellenőrzött budapesti helyszínek térképen, címekkel és érvényes nyitvatartással. Szezonon kívül vagy meg nem erősített időpont esetén ezt jelezd.

## Adatok, megbízhatóság és jelzések

- Először az elsődleges, hivatalos vagy engedéllyel használható adatforrásokat keresd, dokumentáld az URL-t, hozzáférést, frissítési lehetőséget, licencet, korlátokat és költséget. Ne kerüld meg a bejelentkezést, hozzáférési korlátozásokat vagy szolgáltatási feltételeket.
- Külön kezeld az esemény idejét, az adatforrás frissítési idejét és a saját utolsó sikeres ellenőrzést. Időzóna: Europe/Budapest; számításnál használj egyértelmű időbélyegeket.
- Minden panel tüntesse fel a forrást, időpontot és állapotot: friss, elavult, nem elérhető vagy nem ellenőrzött. Egy sikertelen lekérésnél az utolsó sikeres adat csak egyértelműen elavultként jelenjen meg; soha ne állítsd át a régi adat idejét frissre.
- Tilos kitalált járatot, balesetet, kameraképet vagy nyitvatartást élő adatként megjeleníteni. Tesztadat csak világosan megjelölt demó módban szerepelhet.
- Az ügynök célzottan ellenőrizze a súlyos eseményeket és a legalább 30 perces járatkéséseket. Riasztást csak friss, forrással alátámasztott információ alapján adjon; különböztesse meg a megerősített és nem megerősített híreket. Ismétlődő értesítéseket deduplikálja, jelentős változásnál újra jelezzen. Dokumentáld a riasztás tényleges csatornáját és annak beállítását; ha nincs konfigurálva, ezt közöld.
- Kezeld a források hibáját, időtúllépést, újrapróbálkozást, lekérési korlátokat és hiányzó adatokat. Titkos kulcsokat kizárólag környezeti változóban vagy a futtatókörnyezet titoktárában kezelj, ne kerüljenek a repóba vagy a böngészőbe.

## Működés és frissítés

- Tervezd meg és valósítsd meg a megfigyelési ciklust: kritikus közlekedési és járatellenőrzés célja 5 percenként, a dashboard adatainak frissítése célja 10 percenként. Az időzítés a szolgáltatók korlátaihoz és a tényleges futtatókörnyezethez igazodjon.
- A böngésző automatikus frissítése önmagában nem háttérben futó ügynök. Válassz és dokumentálj tényleges ütemezőt és futtatási módot; ha GitHub Actions-t használsz, jelezd, hogy az ütemezés nem garantáltan pontos, és a tárhely nem futtat állandó háttérfolyamatot. Mutasd be az egyszeri futtatást, a folyamatos üzemeltetést és a hiba ellenőrzését. Ha hiányzik szolgáltatás, kulcs vagy engedély, a hozzá tartozó részt jelöld beállítandónak, és pontosan írd le a következő lépést.
- Nyilvános, statikus tárhely esetén a megfelelően védett háttérfolyamat generáljon közzétehető adatokat; ne tegyél titkokat a statikus oldalba. Vizsgáld a CORS-korlátokat és az adatforrások felhasználhatóságát.
- Ne állítsd, hogy az ügynök folyamatosan fut vagy értesít, amíg ezt ténylegesen nem állítottad be és nem ellenőrizted.

## Dashboard és infografika

- Készíts korszerű magyar nyelvű, mobilon és asztali gépen is kényelmes dashboardot: fontos helyzetek felül, külön panelek és szűrők, akadálymentes színek, billentyűzetes használat és szöveges állapotjelzések.
- Használj térképet a forgalmi eseményekhez, rendezvényekhez, hajózási helyszínekhez és vásárokhoz; a légijárműveket csak ténylegesen rendelkezésre álló koordinátákkal ábrázold. Legyen jelmagyarázat, forrásmegjelölés és dátum.
- Adj hasznos grafikonokat a ténylegesen rendelkezésre álló késési adatokból, az adatok korlátainak jelzésével. Hiányzó adatoknál informatív üres állapot jelenjen meg.
- Készíts a helyzetről megosztható, időbélyegzett vizuális összefoglalót vagy infografikát, a források és az adatállapot feltüntetésével. Automatizáld a frissítését, amennyiben a futtatókörnyezet és a források ezt valóban lehetővé teszik.

## Javasolt fejlesztési döntések

Értékeld és ahol célszerű valósítsd meg: moduláris adatforrás-adapterek és egységes adatséma; forrásonkénti állapotpanel; konfigurálható késési küszöb; eseményazonosító és duplikációszűrés; helyi gyorsítótár és lejárat; historikus adatok csak valós, időbélyegzett mintákból; költség- és hibamonitorozás; térképrétegek ki-be kapcsolása; megosztható infografika. Röviden indokold, mit vezettél be és mit halasztottál el.

## Munkamenet és átadás

1. Térképezd fel a meglévő kódot és adatokat, válassz a jelenlegi projekthez illő megoldást.
2. Valósítsd meg az elérhető részeket és a világos, őszinte hiányzóadat-állapotokat. Ne helyettesíts valódi integrációt látszatmegoldással.
3. Ellenőrizd a frissítést, a forráshibát, az elavult adat jelzését, a 30 perces küszöböt, az ismétlődő riasztások kezelését, valamint a dashboard és térkép működését mobil- és asztali nézetben. Írd le, amit ténylegesen teszteltél, és amit nem tudtál.
4. Frissítsd a `cluade/README.md` fájlt egyszerű magyar használati útmutatóval, konfigurációval, forráslistával, telepítéssel, ütemezéssel, értesítésekkel és hibaelhárítással.
5. Végül magyarul foglald össze: mi készült el, hol érhető el, mely források élnek, mi hiányzik, hogyan indítható és mit kell a felhasználónak beállítania. Adj konkrét linkeket vagy fájlútvonalakat.
