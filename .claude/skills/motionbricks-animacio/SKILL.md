---
name: motionbricks-animacio
description: Valós idejű 3D karakteranimáció generálása az NVIDIA MotionBricks modellel, követelmények, telepítés, a négy alkalmazás, integráció és licenc. Használd, amikor JT 3D karakter mozgását, járás-, futás- vagy interakció-animációt, motion capture kiváltását, humanoid robotmozgást vagy a MotionBricksot említi, és akkor is, ha azt kérdezi, mitől mozognának élethűbben a figurák egy játékban.
---

# MotionBricks

Forrás: [NVlabs/motionbricks](https://github.com/NVlabs/motionbricks), a SIGGRAPH 2026-os cikk hivatalos megvalósítása. Generatív modell, amely valós időben (30 Hz) tölti ki a mozgást a karakter négy legutóbbi póza és egy-négy célpóz között. Egy generálás nagyjából 0,6 és 1,9 másodperc közötti mozgást ad; a folyamatos mozgás generálások láncolásából áll össze.

## Mire jó és mire nem

Jó: 3D humanoid karakter járása, futása, oldalazása, guggolása, átugrása, leülése, tárgyakkal való interakciója kézzel animált klipek nélkül. Két csontvázra van betanított modell: a SOMA emberi testmodellre és a Unitree G1 robotra.

Nem jó:
- **2D-s vagy felülnézetes sprite-os játékhoz** (ilyen az Istenek Ostroma). Csontváz-pózokat ad, képet nem.
- **Böngészőben futó játékhoz közvetlenül.** A futtatókörnyezet TensorRT-re épül, ami NVIDIA GPU-t kér.
- **Más csontvázra átalakítás nélkül.** A kimenet SOMA vagy G1 elrendezésű; saját karakterre retargeting kell.

Ha JT animációt kér egy webes játékhoz, mondd meg ezt, mielőtt telepítésbe kezdtek.

## Követelmények

- NVIDIA GPU. A demókat Windowson és Linuxon (x86-64), RTX 4090-en tesztelték.
- [Git LFS](https://git-lfs.com/) és [uv](https://docs.astral.sh/uv/).
- Felhős munkamenetben nem futtatható, csak a kód és a dokumentáció olvasható.

## Telepítés és futtatás

```bash
git clone https://github.com/NVlabs/motionbricks.git
cd motionbricks
git lfs pull
uv sync
```

Minden modell és pontosság első indítása TensorRT-tervet épít, ez pár perc. A terv a `.trt-cache/` mappába kerül, utána gyors az indulás.

| Alkalmazás | Parancs | Mire való |
|---|---|---|
| Inbetweener | `uv run python -m app.inbetweener_demo` | pózokat helyezel el, a modell mozgást generál köztük; ezzel érdemes kezdeni |
| Scene Preview (SOMA) | `uv run python -m app.scene_preview --scene assets/scenes/soma_gym.scene.json` | karakter irányítása jelenetben, hat stílusmóddal |
| Scene Preview (G1) | `uv run python -m app.scene_preview --scene assets/scenes/g1_gym.scene.json` | ugyanez a robottal |
| Smart Primitive Editor | `uv run python -m app.smart_primitive_editor` | egy cselekvés leírása célpózokkal egy tárgy körül |
| Scene Editor | `uv run python -m app.scene_editor` | primitívek elhelyezése jelenetben |

Az alkalmazások a repóval szállított ONNX-modelleket használják, külön letöltés nem kell.

## Integráció saját alkalmazásba

Olvasási sorrend a repó `docs/` mappájában:
1. `guided_tutorial.md`: az alapfogalmak és egy interakciós jelenet felépítése mind a négy alkalmazással.
2. `runtime_api.md`: motorok, pózelrendezések, klipek, generálások láncolása, két futtatható példával.
3. `onnx_inference.md`: tenzoralakok és kötegelés, ha a szállított motorok nélkül, más futtatóval használnád.
4. `soma_model.md` és `unitree_g1_model.md`: a modellek bemenete, kimenete és korlátai.

A működés lényege: a futtatókörnyezet lejátssza a generált mozgást, rögzíti, amit lejátszott, és az utolsó négy rögzített póz lesz a következő generálás kontextusa. Azt, hogy honnan jönnek a célpózok, az alkalmazás dönti el.

Saját ONNX-exporthoz a súlyok a Hugging Face-en vannak (`hf download nvidia/MotionBricks`), az exportáló a `tools/onnx` mappában.

## Licenc

A forráskód Apache-2.0, a dokumentáció és az assetek CC-BY-4.0, a betanított modellek az NVIDIA Open Model Agreement alá esnek. Kereskedelmi felhasználás előtt a modellkártyán lévő feltételeket el kell olvasni; ezt JT-nek kell megtennie, ne jelentsd ki helyette, hogy szabad.
