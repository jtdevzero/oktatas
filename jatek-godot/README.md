# Néma Állomás – Godot-próba

Technikai kísérlet, nem a teljes játék: a webes változat (`../jatek`) pályaadataiból (`levels.json`) Godot 4.3 épít bejárható szinteket.
Nincs benne harc, HUD, mentés; az ellenfelek és tárgyak csak helykitöltő alakok.

- Megnyitás: Godot 4.3 → Import → `project.godot`.
- Asztali gépen a Forward+ megjelenítő fut (SDFGI, térfogati köd, SSAO, SSR). Ezt a fejlesztői környezetben nem lehetett megjeleníteni (nincs Vulkan), csak a kód készült el hozzá.
- A `web/` mappa a kész webes export (Compatibility megjelenítő, kb. 35 MB, tömörítve kb. 8 MB).
- Irányítás: WASD + egér, nyilak, kontroller, érintés (bal fél: mozgás, jobb fél: nézés). PageUp/PageDown vagy a gomb: pályaváltás.
- A `levels.json` a `../jatek/js/data.js` LEVELS tömbjéből készül.
