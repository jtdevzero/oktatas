# Néma Állomás – fejlesztési terv

Cél: a mostani működő prototípusból olyan böngészős játék legyen, amelyet valaki szívesen végigjátszik, és amelyben a karakterek ránézésre is minőséget mutatnak.

## 1. Hol tartunk most

| Terület | Állapot | Mi hiányzik a „nagyon jó" szinthez |
|---|---|---|
| Motor | Saját WebGL megjelenítő, sütött + dinamikus fények, ragyogás | Árnyékok, csontvázas animáció, modellbetöltés |
| Karakterek | Kockákból rakott robotok, 2 lépésfázis | Valódi modellek, animációk, arc és jellem |
| Játékmenet | 4 fegyver, 4 ellenfél, kulcsok, titkok | Találat-visszajelzés, változatos viselkedés, hangolt nehézség |
| Pályák | 6 kézzel rajzolt rácspálya, egy magasság | Díszletek, eltérő belmagasság, emlékezetes helyszínek |
| Hang | Szintetizált effektek | Zene, térbeli hang, karakterhangok |
| Történet | Pályánként egy bekezdés | Szereplők, cél, fordulat |
| Minőségbiztosítás | Automata bejárhatósági és füstteszt | Emberi végigjátszás, valódi eszközökön mért sebesség |

A legnagyobb rés a karaktereknél van: a kockamodell felső határa a „stilizált low-poly". Ennél jobb karakterhez modellfájl, csontváz és animáció kell, ezt a mostani megjelenítő nem tudja.

## 2. A három döntés, amin minden más múlik

### 2.1 Motor: maradjon a saját megjelenítő, vagy váltsunk Three.js-re?

**Javaslat: váltás Three.js-re.** A jó karakterekhez glTF-betöltés, csontvázas animáció, animációk közti átúsztatás, árnyék és anyagrendszer kell. Ezt mind megírni saját kézből hetekig tartana, és a végeredmény gyengébb lenne, mint a kész könyvtár. A többi játékod (Kart Racer, Étterembirodalom) is Three.js-re épül, tehát a tudás és a minták megvannak.

Ami megmarad: a játéklogika (`game.js`), a pályaformátum, a mentés, a pályaszerkesztő, a hangmodul, a menük. Ami cserélődik: `render.js`, `models.js`, részben `gfx.js`.

Ára: egy külső könyvtár (kb. 170 kB tömörítve), amelyet a repóba másolunk, hogy a játék CDN nélkül is fusson.

### 2.2 Karakterek stílusa és forrása

| Lehetőség | Minőség | Egységesség | Költség | Megjegyzés |
|---|---|---|---|---|
| A. Ingyenes CC0 csomagok (Quaternius, Kenney) | Jó, stilizált | Jó, ha egy csomagból válogatunk | 0 Ft | Kész csontváz és animáció, gyorsan beépíthető |
| B. MI-vel generált modellek (kép → 3D) | Változó, részletes | Közepes, sok utómunka | Kreditalapú | Csontvázat és animációt külön kell hozzáadni |
| C. Egyedi modellek Blenderben | Legjobb | Teljes | Sok munkaóra vagy megbízás | Csak ha saját arculat a cél |

**Javaslat: A-val indulunk, a főszereplőket B-vel vagy C-vel egyedivé tesszük.** Így két hét alatt látszik a minőségi ugrás, és a MAG meg a játékos keze később is kaphat egyedi modellt.

A stílus legyen **stilizált sci-fi**, nem fotórealisztikus. Böngészőben, telefonon is futó játéknál a fotórealizmus drága és könnyen olcsónak hat; a következetes stilizált világ viszont jól öregszik.

### 2.3 Célplatform és teljesítménykeret

**Javaslat:** asztali gépen 60 kép/mp, középkategóriás telefonon 30 kép/mp. Ebből következő keretek:

- letöltés: első pálya 8 MB alatt, a teljes játék 30 MB alatt
- képernyőn egyszerre legfeljebb 150 000 háromszög, 60 rajzolási hívás
- karakterenként 3 000–8 000 háromszög, legfeljebb 40 csont, 1024 px-es textúra
- telefonon árnyék és utóhatások csökkentett minőségben

## 3. Mit jelent a „jó minőségű karakter" – elfogadási feltételek

Minden karakter akkor kész, ha:

1. **Sziluett:** 10 méterről, sötétben is megkülönböztethető a többitől.
2. **Animáció:** áll, jár, támad, találatot kap, meghal – köztük átúsztatás, nem ugrás.
3. **Előrejelzés:** támadás előtt jól látható mozdulat vagy fény (a játékos reagálni tud).
4. **Visszajelzés:** találatkor villanás, szikra, hang és a testrész megrándul.
5. **Hang:** saját észlelési, támadási és halálhang.
6. **Viselkedés:** legalább egy rá jellemző dolog, amit más nem csinál.
7. **Teljesítmény:** a 2.3 kereten belül marad, 15 példány egyszerre is.

Tervezett szereplők:

| Karakter | Szerep | Jellemző viselkedés |
|---|---|---|
| Drón | Gyors közelharcos | Rajban támad, kitér oldalra |
| Őrrobot | Távolsági alapellenfél | Fedezékbe húzódik, onnan lő |
| Nehézgép | Lassú páncélos | Töltés közben sebezhető pont nyílik rajta |
| Pók (új) | Falon mászó, lesből támadó | Mennyezetről ereszkedik le |
| Tornyok (új) | Helyhez kötött | Kikapcsolható a terminálról |
| A MAG | Főellenség | Három fázis, mindegyik más támadásmintával |
| Játékos keze + fegyverek | Mindig látszik | Újratöltés, váltás, visszarúgás animáció |
| Túlélő technikus (új) | Történetmesélő | Rádión beszél, a végén találkoztok |

## 4. Ütemterv

Minden szakasz végén játszható, élesíthető változat van.

### 1. szakasz – Motorcsere (kb. 1 hét)
- Three.js bekötése, a pálya geometriájának és fényeinek átültetése
- glTF-betöltő, előtöltő képernyő folyamatjelzővel
- A mostani kockamodellek ideiglenesen megmaradnak
- **Kész, ha:** mind a 6 pálya ugyanúgy végigjátszható, mint most, és nem lassabb

### 2. szakasz – Karakterek (kb. 2 hét)
- Modellcsomag kiválasztása, egységes színvilág és anyagok
- Animációs állapotgép (áll, jár, támad, sérül, meghal) átúsztatással
- Kéz- és fegyvermodellek animációval
- Drón, őrrobot, nehézgép cseréje, majd a MAG
- **Kész, ha:** mind a 4 meglévő ellenfél teljesíti a 3. pont hét feltételét

### 3. szakasz – Harcérzet (kb. 1 hét)
- Találat-visszajelzés: képernyőrázás, fegyver-visszarúgás, sérülésirány jelzése
- Ellenfél-viselkedés: fedezék, kitérés, csoportos támadás
- Fejlövés vagy gyenge pont, eltérő sebzéssel
- Nehézség hangolása emberi végigjátszások alapján
- **Kész, ha:** három tesztjátékos külön kérés nélkül azt mondja, jó érzés lőni

### 4. szakasz – Világ és pályák (kb. 2 hét)
- Díszletek: csövek, konzolok, ágyak, roncsok, növényház
- Árnyékok, köd, mozgó fények, vészvilágítás
- Eltérő belmagasság, ablakok, nagy terek
- Két új ellenfél (pók, torony) és a hozzájuk illő pályarészek
- Pályaszerkesztő bővítése az új elemekkel
- **Kész, ha:** egy képernyőképről megmondható, melyik pályán készült

### 5. szakasz – Hang és történet (kb. 1 hét)
- Háttérzene pályánként, harc közben erősödő réteggel
- Térbeli hang: hallani, honnan jön az ellenfél
- Rádióüzenetek a technikustól, felolvasva vagy feliratként
- Nyitó- és zárójelenet
- **Kész, ha:** a játék hang nélkül és hanggal is érthető, hanggal viszont érezhetően jobb

### 6. szakasz – Csiszolás és kiadás (kb. 1 hét)
- Sebességmérés valódi telefonokon, minőségi szintek finomítása
- Mentés pálya közben, ellenőrzőpontok
- Teljesítmények, legjobb idők, új játék+ mód
- Hibajavítás, akadálymentesség (színtévesztő mód, feliratméret, újrakioszható gombok)
- **Kész, ha:** öt külső tesztelő elakadás nélkül végigjátssza

Összesen kb. 8 hét folyamatos munkával. A szakaszok külön is megállnak: az 1–3. szakasz után már látványosan jobb játék van.

## 5. Kockázatok

| Kockázat | Hatás | Kezelés |
|---|---|---|
| Vegyes forrású modellek nem illenek össze | Olcsó összhatás | Egy csomagból válogatunk, közös színpaletta és anyagbeállítás |
| Telefonon lassú | Játszhatatlan | Teljesítménykeret az elejétől, minőségi szintek, mérés minden szakasz végén |
| Nagy letöltés | Lassú indulás | Tömörített modellek és textúrák, pályánkénti betöltés |
| Licenc | Jogi gond | Csak CC0 vagy saját anyag; a forrásokat `jatek/assets/FORRASOK.md` rögzíti |
| A terjedelem elszalad | Sosem készül el | Minden szakasz önállóan élesíthető, az új ellenfelek elhagyhatók |

## 6. Amit tőled kérek döntésként

1. **Motor:** mehet a Three.js-váltás? (javaslat: igen)
2. **Karakterek forrása:** CC0 csomag, MI-generálás vagy egyedi modellek? (javaslat: CC0 alapon, a MAG egyedi)
3. **Stílus:** stilizált sci-fi rendben van, vagy valósághűbbet szeretnél?
4. **Elsődleges eszköz:** gép vagy telefon? Ez dönti el, mennyit költhetünk látványra.
5. **Terjedelem:** a teljes 8 hetes terv, vagy először csak az 1–3. szakasz?

## 7. Állapot az 1–6. szakasz után

| Szakasz | Elkészült | Nyitva maradt |
|---|---|---|
| 1. Motorcsere | Three.js r170 (a repóban, CDN nélkül), sütött + dinamikus fények, zseblámpa-árnyék, ragyogás, élsimítás, előtöltő | – |
| 2. Karakterek | Őrrobot és nehézgép: CC0 csontvázas modell, animációk átúsztatással (áll, fut, támad, sérül, meghal). Drón, pók, torony, a MAG és a fegyverek kódból épített modellek | Csak egy CC0 csontvázas modell volt elérhető; a drón, pók, torony és a MAG nem modellfájl. Kézmodell nincs, csak fegyver |
| 3. Harcérzet | Képernyőrázás, visszarúgás, találatjelző, sérülésirány; oldalazó drón, lövés után kitérő őrrobot, töltés közben sebezhető nehézgép | Fedezékhasználat; a nehézség emberi tesztelés alapján nincs hangolva |
| 4. Világ | Eltérő belmagasság, mennyezeti csövek, pók, torony + terminál mind a 6 pályán és a szerkesztőben | Bútorok, ablakon túli látvány, növényház |
| 5. Hang, történet | Generált zene harcra erősödő réteggel, térbeli hang, ellenfelenként észlelési hang, Vera rádióüzenetei feliratként, nyitó- és zárószöveg | Felolvasott hang, képi átvezető jelenet |
| 6. Csiszolás | Ellenőrzőpont pálya közben, 10 teljesítmény, legjobb idők, rázás kikapcsolása, nagy feliratok, zenehangerő | Új játék+, újrakiosztható gombok, mérés valódi telefonon, külső tesztelők |

## 8. Második nagy csomag (látvány, fegyverek, tartalom, módok)

| Blokk | Elkészült | Nyitva maradt |
|---|---|---|
| Látvány és dizájn | Új sávos, ikonos HUD (élet, pajzs, fegyverhelyek, másodlagos tüzelés töltése, gránátok, sérülés-vignetta); főmenü élő 3D háttérrel; kéz + részletesebb fegyverek; részletesebb drón, ízelt lábú pók, lézeres torony, páncélját fázisonként elvesztő MAG; konzol, növény, priccs, szekrény; szikrázó vezetékek; vészvilágítás a főellenség utolsó fázisában | Füst/gőz, mozgó (villogó) lámpák; a kéz az alsó képszélen csak részben látszik |
| Fegyverek és fejlődés | Szórólövő; másodlagos tüzelés mind az 5 fegyveren; gránát; 6 fejlesztés adatchipekből a pályák közti boltban; mellékcélok pályánként (+chip) | Nehézség és árak emberi tesztelés alapján nincsenek hangolva |
| Új tartalom | 3 új pálya (Kertészet, Szellőzők, Hangár), átvezető a MAG után, második főellenség (az Őr, animált modell, 3 fázis), Vera megjelenik a végén, Új játék+ | Vera csak kódból épített szkafanderes alak, animáció nélkül |
| Módok és technika | Túlélő mód hullámokkal és helyi ranglistával, kontroller (játék + menü), újrakiosztható billentyűk, telepíthető/offline változat (PWA) | Kontrollerrel és valódi telefonon nincs kipróbálva; a ranglista csak az adott eszközön él |

## 9. v6 – látvány, hang, telefonos irányítás (kész)

- Valódi (CC0, Poly Haven) fémfelületek a kódból rajzolt panelekkel összedolgozva; környezeti térkép a tükröződéshez; fénykúpok a lámpák alatt; lövésnyomok a falon; „Ultra” fokozat térbeli árnyékolással (GTAO).
- Valódi (CC0, Kenney) hangminták a lövésre, találatra, robbanásra, fegyverváltásra, lépésre; generált visszhang.
- Telefon: célzássegítés, rezgés sérüléskor, állítható gombméret.
- Nem készült el: új, animált modellek a drónhoz, pókhoz, toronyhoz (nem volt stílusban illő szabad forrás); áthúzható gombelrendezés.
- Csak szoftveres megjelenítővel volt tesztelve; valódi telefonon a sebességet ellenőrizni kell (a letöltés kb. 4 MB).

## 10. v7 – irányítás (kész)

- Érintés: magától működő ajtó/terminál/lift, környezetfüggő NYIT gomb, két tűzgomb, dupla koppintásos tűz és kitérés, futás teljesen kitolt karral, gyorsuló forgás külön érzékenységgel, fel-le nézés, koppintható/húzható fegyversáv, nagyítható minitérkép, áthúzható gombok, első indításkor oktató.
- Sebzésszámok, kísérleti giroszkópos célzás (valódi eszközön nem volt tesztelve), kontrolleren X: kitérés, jobb kar: fel-le nézés.
- A fel-le nézés csak látvány: a találatok továbbra is vízszintes síkban számolódnak.
- Nem készült el: balkezes tükrözés (a gombok áthúzhatók, a mozgás/nézés oldala nem cserélhető).

## 11. v8 – letisztított telefonos képernyő (kész)

- „Egyszerű" (alap) és „Teljes" gombkészlet; halvány gombok, amelyek érintésre világosodnak ki; a GRÁNÁT gomb eltűnik, ha nincs gránát; a másodlagos tüzelés töltése az ALT gombon látszik.
- Telefonon kisebb, harc közben elhalványuló minitérkép; kisebb rádiószöveg felül; a pontszám és a chipek játék közben nem látszanak; a fegyversáv pár másodperc után elhalványul.
- Következő (v9): valódi függőleges célzás, gránátív.

## 12. v9 – függőleges célzás, gránátív (kész)

- A találatszámítás magasságot is néz (egér, érintés, kontroller): a padlón futó pókra le, a mennyezeten lógóra fel kell célozni; a lövés a padlón vagy a mennyezeten is megállhat. Csak billentyűzettel a lövés magától igazodik.
- A célzássegítés és az automata tűz magasságban is működik.
- Gránát: nyomva tartva látszik az ív, elengedve dob; felfelé nézve messzebbre, lefelé közelebbre repül.
- A plazmalövedék és az ellenfelek lövései továbbra is vízszintesen repülnek.

## 13. v10 – harmadik felvonás (kész)

- Három új pálya (Külső burok, Hűtőszint, Parancsnoki híd), második közjáték az Őr után, új befejezés; a végső harcban a MAG másolata pajzsosokat és mesterlövészeket hív.
- Új ellenfelek: pajzsos robot (szemből csak tüzelés közben vagy robbanással sebezhető), mesterlövész (látható célzólézer, nagy sebzés, kitéréssel elkerülhető).
- Lézerkapu: ütemre ki-be kapcsol, a terminál ezt is leállítja.
- Sínágyú (6. fegyver, mindenen átüt), fejlövés: a felső ötödbe célzott találat 1,6-szoros (csak ha a magasságot a játékos célozza).
- Napi kihívás: naponta ugyanaz a pálya és módosító mindenkinek, helyi legjobb pontszámmal.
- Automata felbontás: tartósan lassú képnél először a felbontást csökkenti lépcsőkben, csak utána a minőséget.
- Ranglista: a kliens és a Cloudflare Worker (`szerver/`) megvan, de nincs telepítve – a `data.js`-ben az `LB_URL` üres, amíg nincs szervercím. Élő szerverrel nem volt tesztelve.
- Nem készült el: kapcsolók/időzített ajtók, robbanó csövek, kétjátékos mód.

## 14. v11 – Behatolás mód, új ajtók, fegyvermódosítások (kész)

- Behatolás: véletlenszerűen generált szobarács-pályák (kulcsos kijárattal, mélységgel erősödő ellenfelekkel), egy élet, szintenként három jutalom közül egy; a legjobb eredményt helyben tárolja.
- Időzített ajtó (sárga) kapcsolóval: 12 másodpercig marad nyitva; riadózár (rózsaszín): nem nyílik, amíg riadóztatott ellenfél van a közelben. Mindkettő szerepel a 10–11. pályán és a generált pályákon (riadózár).
- Fegyvermódosítások: fegyverenként kettő közül egy vehető (5 chip), a Behatolásban jutalomként is jöhet.
- Nem készült el: új animált modellek (drón, pók, torony) – nem volt elérhető, stílusban illő szabad forrás; robbanó csövek (a robbanó tartály már megvan); a ranglista továbbra is szervercímre vár; kétjátékos mód (külön verzió, élő szerver kell hozzá).
- A pályaszerkesztő palettájába az új ajtók és a kapcsoló nem kerültek be.

## 15. v12 – a Behatolás mélyítése (kész)

- Generátor: oszlopos, térelválasztós és blokkos szobák, összenyitott csarnokok, ablakok a külső falon.
- Elit ellenfelek a 3. szinttől (Gyors, Páncélos, Robbanó), színes jelzővel a fejük fölött; dupla pont, néha ellátmányt ejtenek.
- Minden 5. szinten főellenség őrzi a liftet (Őr, a 10.-en a MAG), a kampánybelinél gyengébb életerővel.
- Adatmag: teljesített szintenként 1, főellenségenként 3; a körök között állandó fejlesztésekre költhető (kezdő élet, energia, karabély, négy jutalom).
- A pályaszerkesztő palettájába bekerült az időzített ajtó, a riadózár, a kapcsoló, a lézerkapu, a sínágyú, a pajzsos robot és a mesterlövész.
- Nem készült el: ranglista (szervercímre vár), kétjátékos mód, új animált modellek.

## 16. v13 – új felület (kész)

- Főmenü három részben: elsődleges gombok (Folytatás, Új játék), játékmód-kártyák ikonnal, alul ikonsor (Pályák, Szerkesztő, Érmek, Beállítások, Irányítás); fekvő telefonon görgetés nélkül kifér.
- Egységes gombstílus minden képernyőn (kiemelt, sima, vissza, veszély), kétoszlopos bolt.
- Érintőgombok: üveghatású körök ikonokkal a feliratok helyett (az elrendezés-szerkesztőben a név is látszik).
- Torkolattűz megvilágítja a környezetet; egyszeri, helyzethez kötött tippek érintőképernyőn (kitérés, gránát, fegyverváltás).
- Nem készült el a tervezett csomagból: új zene (a rétegzett, harcra erősödő zene már megvolt), ellenfélmodellek újrarajzolása (a drón, pók, torony már lekerekített, animált), pályahangulat-effektek, látványosabb eredményképernyő, iránymutató nyíl, darabokra eső robotok.

## 17. v14 – látószög (kész)

- Beállítások → Látószög csúszka (55–95°, alap 68°); álló tartásban a vízszintes látótér megtartásához arányosan igazodik.
- Kitéréskor a látószög rövid időre 8°-kal kitágul (sebességérzet).

## 18. v15 – vegyes nagy csomag (kész, részben)

- Tartalom: lángszóró (7. fegyver, a Szellőzőkben; rövid hatótáv, kúpban mindenkit sebez, a pajzson is áthat), rajdrón (önrobbantó), javítórobot (a társait gyógyítja); mindkettő a Behatolásban a 3–4. szinttől, a szerkesztőben is.
- Behatolás: két kockázatos jutalom (Túlhajtás, Zsoldos alku).
- Felület: célmutató nyíl a kulcshoz/kijárathoz 40 mp eseménytelenség után; csillagos értékelés a pálya végén; egységes csúszkák és jelölőnégyzetek.
- Látvány: füstölgő roncsok, vastagabb és tovább látszó sínágyú-sugár.
- Nem készült el: villódzó lámpák, gőz és por (a világítás előre számolt, ez nagyobb átalakítás); darabokra eső robotok; a beállítások/pályaválasztó/érmek fülekre bontása; álló tartás átnézése; színtévesztő mód; titkos és bolt-szobák a Behatolásban; oktatópálya; naplók; ranglista és kétjátékos mód (szerver kell). Az ablakok mögötti csillagos égbolt és bolygó már korábban megvolt.

## 19. v16 – hangulat (kész)

- Gőzölgő padlórácsok a folyosókon (pályánként 3–6, a pályából számolva).
- Áramingadozás: 14–36 másodpercenként egy pillanatra megvillan-elsötétül a kép (a „képernyőrázás" kapcsolóval együtt kikapcsolható, túlélő módban nincs).
- Szétrepülő törmelék a legyőzött robotokból.
- A lámpák egyenkénti villódzása nem készült el (előre számolt világítás).

## 20. v17 – csiszolás (kész)

- Beállítások három fülön (Játék, Kép és hang, Érintés); pályaválasztó rácsban, felvonásonként; érmek rácsban.
- Képkocka-számláló (kapcsolható) és teljesítményteszt a főmenüből: Magas és Alacsony grafikán mér, és javaslatot ad.
- Kiképzés az első pályán: öt magától pipálódó lépés (mozgás, nézés, lövés, ajtó, első ellenfél).
- Vera naplói: pályánként egy felszedhető napló, a pályaválasztóban jelölve.
- Behatolás: minden 3. szint után ellátóállomás (öt jutalomból kettő választható).
- Álló tartás: a főmenü és a játék képen ellenőrizve, használható; külön elrendezés nem készült.
- Nem készült el: titkos szobák a Behatolásban, színtévesztő mód, kiegyensúlyozás (valódi próbajáték kell hozzá).

## 21. v18 – első valódi visszajelzés javítása (kész)

- Visszajelzés telefonról: álló nézetben fura az irányítás, és játék közben véletlenül belenagyít a képbe.
- Nagyítás tiltása: csippentés, dupla koppintás és a böngésző saját nagyító gesztusai játék közben le vannak tiltva (iOS-en a viewport-beállítás önmagában nem elég).
- Álló tartás: osztott képernyő – a kép a felső 56%-ban, alatta külön irányítópanel a gomboknak és a hüvelykujjaknak, így nem takarják a képet. A HUD a kép aljára került.
- Nem volt valódi telefonon ellenőrizve; az alkalmazásba ágyazott előnézetben a külső keret nagyítását az oldal nem tudja tiltani.

## 22. v19 – kétjátékos mód (kísérleti, kész)

- Főmenü → Kétjátékos: az egyik játékos szobát nyit (négy karakteres kód), a másik beírja. Közvetlen kapcsolat a két böngésző között (WebRTC, PeerJS nyilvános közvetítővel), fiók és saját szerver nélkül.
- Közös Behatolás: ugyanaz a véletlen pálya, közös ellenfelek (a házigazda gépe számolja őket, 40%-kal szívósabbak), közös ajtók, tárgyak, kulcsok; a talált fegyvert mindketten megkapják. Jutalmat mindenki magának választ, a következő szint akkor indul, ha mindketten készen vannak.
- Elesés és felélesztés: aki elesik, azt a társa 2,5 másodperc alatt felélesztheti, ha mellé áll. Ha mindketten elesnek, vége a körnek; a házigazda új kört indíthat.
- Kapcsolatjelző a képen: a társ életereje és a késleltetés; akadozásnál pirosra vált. Ha a kapcsolat megszakad, mindkét játékos egyedül folytatja.
- Szünet kétjátékos módban nem állítja meg a világot, csak a saját irányítást.
- Új fájl: `js/net.js`; könyvtár: `lib/peerjs.min.js` (MIT, csak a Kétjátékos képernyő megnyitásakor töltődik be). Az egyjátékos módok útjai változatlanok.
- Ellenőrzés: két böngészőlappal, helyi tesztcsatornán (`?nettest`) minden fenti lépés; az egyjátékos regressziók hibátlanok. A valódi hálózati út (PeerJS közvetítő, két telefon) innen nem volt kipróbálható.
- Ismert korlátok: csak Behatolás; a pontszám közelítőleg közös; ha a házigazda telefonja háttérbe kerül, az ellenfelek megállnak; újracsatlakozás nincs; szigorú hálózatok (pl. egyes mobilnetek) között a közvetlen kapcsolat nem mindig épül fel.
