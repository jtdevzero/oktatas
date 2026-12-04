---
name: godot-mcp
description: A Godot játékmotor vezérlése Claude-ból a Coding-Solo godot-mcp szerverén át, telepítés, eszközök, munkamenet és hibakeresés. Használd, amikor JT Godot-projektet említ, a böngészős játékot Godotba vinné át, jelenetet vagy node-ot hozna létre, Godot-projektet futtatna és hibakeresne, vagy azt kérdezi, hogyan kösse össze a Claude-ot a Godottal.
---

# Godot MCP

Forrás: [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp) (MIT). MCP-szerver, amellyel Claude megnyitja a Godot szerkesztőt, futtatja a projektet, kiolvassa a hibakimenetet, és jeleneteket szerkeszt. Ettől lesz visszacsatolás: Claude látja, hogy a megírt kód tényleg fut-e.

## Hol működik

Azon a gépen, ahol a Godot telepítve van, tehát JT saját gépén. Felhős Claude Code-munkamenetben nincs Godot, ott csak a projektfájlok szerkeszthetők, futtatni nem lehet. Ha a feladathoz futtatás kell, ezt mondd meg előre.

## Telepítés

Előfeltétel: telepített [Godot](https://godotengine.org/download), Node.js 18 vagy újabb.

```bash
claude mcp add godot -- npx @coding-solo/godot-mcp
```

Utána indítsd újra a Claude Code-ot. Ha nem találja a Godotot:

```bash
claude mcp add godot -e GODOT_PATH=/utvonal/a/godothoz -e DEBUG=true -- npx @coding-solo/godot-mcp
```

Más MCP-kliensben a parancs `npx`, az argumentum `@coding-solo/godot-mcp`, a környezeti változók ugyanezek.

## Eszközök

| Eszköz | Mit csinál |
|---|---|
| `get_godot_version` | a telepített verzió; ezzel ellenőrizd, hogy él a kapcsolat |
| `list_projects` | Godot-projektek keresése egy mappában |
| `get_project_info` | a projekt szerkezete |
| `launch_editor` | a szerkesztő megnyitása egy projekthez |
| `run_project` | futtatás debug módban |
| `get_debug_output` | konzolkimenet és hibák |
| `stop_project` | a futó projekt leállítása |
| `create_scene` | új jelenet megadott gyökér-node-dal |
| `add_node` | node hozzáadása tulajdonságokkal |
| `load_sprite` | textúra betöltése Sprite2D-be |
| `export_mesh_library` | 3D jelenet exportja MeshLibraryként a GridMaphez |
| `save_scene` | mentés, akár változatként |
| `get_uid` | fájl UID-ja (Godot 4.4+) |
| `update_project_uids` | UID-hivatkozások frissítése újramentéssel (Godot 4.4+) |

## Munkamenet

1. `get_godot_version`, majd `get_project_info`, hogy tudd, mivel dolgozol.
2. Jelenetet és node-okat az eszközökkel hozz létre, a GDScriptet fájlszerkesztéssel írd.
3. `run_project`, pár másodperc múlva `get_debug_output`, végül `stop_project`.
4. A hibákat javítsd, és ismételd, amíg a kimenet tiszta. Csak ezután mondd, hogy működik.

A kimenet a konzolt mutatja, a képernyőt nem. Azt, hogy a játék jól néz-e ki és jó-e vele játszani, JT-nek kell megnéznie.

## Hibakeresés

- **Nem találja a Godotot**: állítsd be a `GODOT_PATH`-t.
- **Érvénytelen projektútvonal**: a mappában legyen `project.godot`.
- **Nincsenek eszközök**: indítsd újra a klienst, és ellenőrizd a `claude mcp list` kimenetét.
