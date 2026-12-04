# Istenek Ostroma – terv

Valós idejű stratégia böngészőben: gazdaság és korszaklépés, mitológiai pantheonok, a közepén pedig a várépítés és a várostrom.

## Mit csinál a játékos

1. **Gazdálkodik**: a munkások élelmet, fát, követ, aranyat gyűjtenek; a szentély kegyet termel.
2. **Várat épít**: falat húz (paliszád, majd kőfal), kaput és őrtornyot rak, csapdát rejt el. Az íjászok és a tornyok átlőnek a fal fölött.
3. **Korszakot lép**: Bronzkor → Vaskor → Lovagkor → Lőpor kora. Minden kor új egységet, ostromgépet és erősebb tornyot ad.
4. **Védekezik**: az ellenfél időzített ostromhullámokat küld (a felső sáv visszaszámol), kossal, katapulttal, később ágyúval.
5. **Ostromol**: támadó menetben a sereg magától áttöri a falat. A győzelemhez az ellenséges Citadellát kell lerombolni.

## Pantheonok

| Pantheon | Hős | Mitikus lények | Isteni erő | Bónusz |
|---|---|---|---|---|
| Görög (Zeusz) | Héraklész | Minótaurusz, Küklopsz | Villámcsapás (sebzés) | gyorsabb kiképzés |
| Északi (Odin) | Sigurd | Troll, Jégóriás | Fimbultél (fagyasztás) | erősebb közelharc |
| Egyiptomi (Ré) | Menész fáraó | Anubisz-őr, Szfinx | Ré áldása (gyógyítás, erősítés) | szívósabb épületek |

A Lőpor korában mindenki megkapja a Földrengést, ami falat és épületet dönt.

## Technika

- Statikus oldal, külső függőség és képfájl nélkül; minden grafika kódból rajzolódik (Canvas 2D).
- Fix, 30 Hz-es szimuláció, a rajzolás ettől független és interpolált.
- A szimuláció (`js/sim.js`, `js/ai.js`) nem használ DOM-ot, ezért Node-ból is futtatható gyorsított tesztre.
- Útkeresés: A* a 72×72-es rácson. Ha nincs szabad út, „áttörő” útvonalat számol, amelyben az ellenséges fal drága, de járható; az egység a falhoz érve azt támadja.
- Mentés: csak a beállítások (pantheon, nehézség, hang) kerülnek a localStorage-ba. Játékállás-mentés még nincs.

## Fájlok

- `index.html`, `css/style.css` – képernyők és HUD
- `js/data.js` – egységek, épületek, korok, pantheonok, nehézségi szintek (itt lehet egyensúlyozni)
- `js/sim.js` – pálya, útkeresés, harc, gyűjtés, építés
- `js/ai.js` – az ellenséges várúr
- `js/render.js` – rajzolás, minimap
- `js/main.js` – bevitel, HUD, hang, fő ciklus

## Mérföldkövek

- **1. Játszható prototípus (kész)**: egy pálya, egy ellenfél, 3 pantheon, 4 kor, falak és ostrom.
- **2. Ostrom mélyítése**: egységek a falon és a toronyban, ostromtorony és létra, vizesárok, forró szurok, épületjavítás, tűz.
- **3. Tartalom**: korszakonként változó épületkinézet, több mitikus lény és isteni erő, hősképességek, fejlesztések (kovács).
- **4. Játékmódok**: hadjárat mitológiai küldetésekkel, kötetlen várépítő mód, több ellenfél, pályaválasztás, a harc köde.
- **5. Csiszolás**: játékállás mentése, egyensúly, hangok és zene, érintőképernyős kezelés rendbetétele.
