---
name: unreal-claude
description: Claude Code beépítése az Unreal Engine 5.7 szerkesztőbe a Natfii UnrealClaude pluginnal, telepítés, MCP-eszközök, beállítások és hibakeresés. Használd, amikor JT Unrealt, UE5-öt, Blueprintet vagy AAA-szintű 3D grafikát említ, a pluginnal akad el, vagy azt mérlegeli, megéri-e Unrealre váltani egy játékkal.
---

# UnrealClaude

Forrás: [Natfii/UnrealClaude](https://github.com/Natfii/UnrealClaude) (a README szerint MIT). Plugin az Unreal Engine 5.7 szerkesztőhöz: beépített csevegőpanel, amely a Claude Code CLI-t hívja, és egy MCP-szerver több mint 20 eszközzel, amelyet külső Claude Code is elér.

## Mielőtt belevágtok

- Csak **UE 5.7**, Windows (Win64), Linux és Apple Silicon Mac. Előre fordított bináris nincs, forrásból kell fordítani.
- Az Unreal nagy lépés: több tíz GB telepítés, erős videókártya, C++ fordítókörnyezet. Böngészőben futó, statikus hosztolású játékhoz nem való. Ha a cél csak szebb grafika egy webes játékban, előbb az art direction és a sprite-ok vagy a three.js jöjjön szóba.
- A README maga jelzi, hogy a Blueprint-szerkesztésben vannak még hibák, ne erre épüljön minden.
- Felhős munkamenetből a szerkesztő nem érhető el; a plugin JT gépén fut.

## Telepítés

1. Claude Code CLI és bejelentkezés:
   ```bash
   npm install -g @anthropic-ai/claude-code
   claude auth login
   claude --version
   ```
2. Klónozás almodullal együtt:
   ```bash
   git clone --recurse-submodules https://github.com/Natfii/UnrealClaude.git
   ```
3. Fordítás (Windows; Linuxon és Macen `RunUAT.sh`, a célplatform `Linux` vagy `Mac`):
   ```bash
   Engine\Build\BatchFiles\RunUAT.bat BuildPlugin -Plugin="UTVONAL\UnrealClaude\UnrealClaude\UnrealClaude.uplugin" -Package="KIMENET" -TargetPlatforms=Win64
   ```
4. A kimenetet másold a projekt `Plugins/UnrealClaude/` mappájába. Ez az ajánlott; minden projekthez a motor `Engine/Plugins/Marketplace/` mappája való.
5. Az MCP-híd függőségei, enélkül a Blueprint-eszközök nem jelennek meg:
   ```bash
   cd <Projekt>/Plugins/UnrealClaude/Resources/mcp-bridge
   npm install
   ```
6. Indítsd a szerkesztőt. A panel: **Tools > Claude Assistant**.

## Mit tud

- **Színészek**: létrehozás, mozgatás, törlés, tulajdonságok.
- **Pályák**: megnyitás, új pálya sablonból.
- **Blueprint és Animation Blueprint**: változók, függvények, node-ok, állapotgépek.
- **Assetek**: keresés, függőségek és hivatkozók.
- **Karakter, anyagok, Enhanced Input**.
- **Segédeszközök**: kimeneti napló, nézetablak-kép, aszinkron feladatsor hosszú műveletekhez.
- **UE 5.7 dokumentáció igény szerint**: `unreal_get_ue_context` kategóriával (animation, blueprint, slate, actor, assets, replication) vagy kulcsszóval. Az állapot az `unreal_status` kimenetében látszik. API-kérdésnél ezt hívd, mielőtt emlékezetből válaszolnál.

Az MCP-szerver a szerkesztővel együtt indul, alapból a 3000-es porton.

## Biztonság

- A szkriptfuttatás (Python, C++ Live Codinggal, konzol, Editor Utility) engedélykérő ablak mögött van, alapból tiltva. A `execute_script` és a `run_console_command` eszközt a híd nem is hirdeti, csak pontos névvel hívhatók.
- **Project Settings > Plugins > Unreal Claude > Auto-approve script execution** alapból ki van kapcsolva. Csak megbízható, saját projektben kapcsold be, és akkor is a `LogUnrealClaude` naplózza a futtatásokat.
- A szerkesztőbeli panel a README szerint `--skip-permissions` kapcsolóval hívja a Claude-ot, a projektmappában írási joggal. Verziókezelt projektben használd, hogy minden változás visszavonható legyen.

## Projektre szabás

A projekt gyökerébe tett `CLAUDE.md` bekerül a kontextusba: ide írd az architektúrát és a kódolási szabályokat.

## Hibakeresés

- **„Claude CLI not found"**: `claude --version`, legyen a PATH-on, majd indítsd újra a szerkesztőt.
- **Az MCP-eszközök nem látszanak**: `npm install` a `mcp-bridge` mappában, szerkesztő újraindítása, majd `curl http://localhost:3000/mcp/status`. A naplóban a `MCP Server started` és a `Registered X MCP tools` sort keresd.
- **Lassú válasz**: túl sok globális Claude Code plugin akár percekkel is lassíthat.
- **Beragadt kérés**: a projekt ne legyen OneDrive vagy Dropbox által szinkronizált mappában.
- **Nem fordul**: ellenőrizd, hogy tényleg 5.7-es a motor.
