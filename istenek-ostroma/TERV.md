# Istenek Ostroma – terv

Valós idejű stratégia böngészőben: gazdaság és korszaklépés, mitológiai pantheonok, a közepén pedig a várépítés és a várostrom.

## Mit csinál a játékos

1. **Gazdálkodik**: a munkások élelmet, fát, követ, aranyat gyűjtenek; a szentély kegyet termel.
2. **Várat épít**: falat húz (paliszád, majd kőfal), kaput és őrtornyot rak, csapdát rejt el. Az íjászok és a tornyok átlőnek a fal fölött.
3. **Korszakot lép**: Őskor → Bronzkor → Vaskor → Lovagkor → Lőpor kora. Minden kor új egységet, ostromgépet és erősebb tornyot ad.
4. **Védekezik**: az ellenfél időzített ostromhullámokat küld (a felső sáv visszaszámol), kossal, katapulttal, később ágyúval.
5. **Ostromol**: támadó menetben a sereg magától áttöri a falat. A győzelemhez az ellenséges Citadellát kell lerombolni.

## Pantheonok

| Pantheon | Hős | Mitikus lények | Isteni erő | Bónusz |
|---|---|---|---|---|
| Görög (Zeusz) | Héraklész | Minótaurusz, Küklopsz | Villámcsapás (sebzés) | gyorsabb kiképzés |
| Északi (Odin) | Sigurd | Troll, Jégóriás | Fimbultél (fagyasztás) | erősebb közelharc |
| Egyiptomi (Ré) | Menész fáraó | Anubisz-őr, Szfinx | Ré áldása (gyógyítás, erősítés) | szívósabb épületek |

A Lőpor korában mindenki megkapja a Földrengést, ami falat és épületet dönt.

## Telefonos irányítás

- Koppintás: kijelölés; kijelölt egységgel koppintás a célra: mozgás, támadás, gyűjtés.
- Egy ujjal húzva a térkép mozog, két ujjal nagyítás.
- Csapat kijelölése: hosszan nyomva húzás, vagy a **Keret** gomb. Dupla koppintás: minden azonos egység. **Sereg**: az összes katona.
- Fal: a Paliszád vagy Kőfal gomb után húzással. **Mégse**: kilép az építésből, törli a kijelölést.
- Álló és fekvő telefonra külön elrendezés van; a kamera a felső és alsó sáv közti látható részre igazít.

## Képi irány: valódi 3D, kész modellekkel

- three.js (r170, a `lib/` mappában), döntött perspektivikus kamera, napfény vetett árnyékkal.
- Animált karakterek és csapatszínes épületek a KayKit szabad (CC0) készleteiből (`assets/`, részletek: `assets/FORRASOK.md`); betöltő: `js/models.js`.
- Az egységek futnak, támadnak, dolgoznak és elesnek; az épület állványzattal épül, lerombolva rom marad utána.
- A ház és az őrtorony a Lovagkortól nagyobb modellre vált, a citadella koronként nő.
- Kódból készül: fal, kapu, paliszád, ostromgépek, szfinx, ló, terep, effektek (`js/render3d.js`).
- Ha a készülék lassú, a játék magától visszavesz a felbontásból és az árnyékokból.

## Fejlesztések

- **Kovácsműhely**: élesebb fegyverek (+12% sebzés), erősebb páncél (−10% kapott sebzés), kőművesség (épületek −12% kapott sebzés). Mindhárom három szintű, koronként nyílik a következő; az ellenfél is használja.

## Élő világ, ostrom, hadjárat

- **Látvány**: kéményfüst, égő épület (30% életerő alatt, amíg meg nem javítják; a citadella nem ég le), por a mozgó sereg alatt, fáklyák éjjel, mozgó víz, 6 perces nappal–éjszaka kör, sérüléssel alacsonyodó fal.
- **A harc köde**: csak az látszik, amit saját egység vagy épület lát; a felderített terület félhomályban marad, az ellenséges egység ott nem látszik.
- **Ostrom**: íjász és muskétás beállhat az őrtoronyba (4) és a citadellába (8), bentről többet és messzebbre lő; a kapu forró szurokkal sebzi a közeli ellenséget; munkás javítja a sérült épületet.
- **Hősképességek**: Héraklész földrengető csapása, Sigurd sárkányölő dühe, a fáraó fénye – töltési idővel, az ellenfél hőse is használja.
- **Szörnyek**: szarv, egy szem, agyar, jégkorona, sakálfül a fejre illesztve; a szentély pantheononként más.
- **Hadjárat**: három küldetés (Trója falai, Ragnarök hajnala, A fáraó haragja), egymás után nyílnak meg.
- **Zene**: kódból szól, a pantheon hangsorán; támadás alatt felgyorsul, dobbal.
- **Kőfal és kapu** kész modellből, a szomszédos falak iránya szerint forgatva; kellékek az épületek mellett (ládák, hordók, fegyverállvány), zászló a citadellán és a tornyokon, a Lőpor korában katapultos torony.
- **Új épületek**: Malom (a farmok 30%-kal gyorsabbak), Fogadó (a közelben gyógyulnak az egységek). **Új egység**: Ostromtorony (guruló íjásztorony).
- **Hangulat**: sodródó felhőárnyék, madarak, fűcsomók és virágok, részecske-robbanás a találatoknál, varázslatoknál és összeomlásnál, sötétített képszél. A pantheonok épületei eltérő árnyalatúak.
- **Hadjárat**: öt küldetés, kettőben a cél a kitartás megadott ideig.
- **Építés telefonon**: a kiválasztott épület zöld (vagy piros) előnézete a legközelebbi szabad helyen jelenik meg; koppintással áthelyezhető, a Lerak gomb véglegesíti. **Várfal-gyűrű**: egy húzott téglalap kerületére fal épül, alul középen kapuval. A paliszád egy gombbal kőfalra cserélhető (8 kő / db), a lebontott épület árának fele visszajár, a tétlen munkás magától javít.
- **Figurák**: kisebb fej, nyúlánkabb test, fényszegély a körvonalon; közelebbi nagyítás (2,4×).
- **Tájak**: füves, havas (hóeséssel), sivatagos (homokfúvással) – saját talajjal, égszínnel és fákkal. **Pályatípusok**: vegyes, erdős, nyílt mező, folyó három gázlóval. A szabad csatában mindkettő választható, a küldetéseké rögzített.
- **Ellenfél**: malmot és fogadót épít, a második hullámtól ostromtornyot is küld.
- **Őskor**: új első kor (belső sorszáma -1, így a többi kor sorszáma nem változott). Csak munkás, bunkós, parittyás, ház, raktár, laktanya, paliszád, kapu és csapda érhető el; a Bronzkorba 250 élelemért lehet lépni, farm csak onnan van.
- **Vadon élő állatok** (a 2-es, „természet” játékos egységei): szarvas (menekül), vaddisznó és mamut (visszatámad), farkas (magától támad). Az elejtett vad helyén élelemmező marad, amit a vadászó munkások maguktól begyűjtenek. A szarvasállomány lassan pótlódik; a tornyok és a katonák a békés állatot nem bántják.
- **Nincs még kész**: létra, vizesárok, felvett zene.

## Technika

- Statikus oldal, képfájl nélkül; a 3D megjelenítés a mappába másolt three.js-t használja, CDN nélkül.
- Fix, 30 Hz-es szimuláció, a rajzolás ettől független és interpolált.
- A szimuláció (`js/sim.js`, `js/ai.js`) nem használ DOM-ot, ezért Node-ból is futtatható gyorsított tesztre.
- Útkeresés: A* a 72×72-es rácson. Ha nincs szabad út, „áttörő” útvonalat számol, amelyben az ellenséges fal drága, de járható; az egység a falhoz érve azt támadja.
- Mentés: a beállítások, a hadjárat állása és a félbehagyott csata a localStorage-ba kerül (20 másodpercenként és az oldal elhagyásakor); a kezdőképernyőn „Folytatás” gomb jelenik meg.

## Fájlok

- `index.html`, `css/style.css` – képernyők és HUD
- `js/data.js` – egységek, épületek, korok, pantheonok, nehézségi szintek (itt lehet egyensúlyozni)
- `js/sim.js` – pálya, útkeresés, harc, gyűjtés, építés
- `js/ai.js` – az ellenséges várúr
- `js/render3d.js` – 3D megjelenítés, kijelölés vetítése, minimap
- `js/models.js` – kész modellek betöltése, animáció
- `assets/` – modellek
- `lib/` – three.js
- `js/main.js` – bevitel, HUD, hang, fő ciklus

## Mérföldkövek

- **1. Játszható prototípus (kész)**: egy pálya, egy ellenfél, 3 pantheon, 4 kor, falak és ostrom.
- **2. Ostrom mélyítése**: egységek a falon és a toronyban, ostromtorony és létra, vizesárok, forró szurok, épületjavítás, tűz.
- **3. Tartalom**: korszakonként változó épületkinézet, több mitikus lény és isteni erő, hősképességek, fejlesztések (kovács).
- **4. Játékmódok**: hadjárat mitológiai küldetésekkel, kötetlen várépítő mód, több ellenfél, pályaválasztás, a harc köde.
- **5. Csiszolás**: játékállás mentése, egyensúly, hangok és zene.
