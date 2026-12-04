---
name: ace-step-zene
description: Játékzene és hangulatzene generálása helyben az ACE-Step 1.5 nyílt forrású zenemodellel, telepítés, modellválasztás VRAM szerint, promptírás és a REST API használata. Használd, amikor JT zenét, háttérzenét, főcímdalt, csatazenét, loopot vagy soundtracket kér egy játékhoz vagy apphoz, amikor az ACE-Stepet említi, vagy amikor egy játék hangja szegényes és zene kellene bele.
---

# ACE-Step 1.5 játékzenéhez

Forrás: [ace-step/ACE-Step-1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT). Helyben futó zenegeneráló modell: 10 másodperctől 10 percig, több mint 50 nyelvű dalszöveggel vagy tisztán hangszeresen. Tud borítót, részleges újragenerálást és sávszétválasztást is.

## Hol fut

JT gépén vagy bármely gépen, ahol a szerver elindítható. Felhős Claude Code-munkamenetben nincs GPU és nincs futó szerver, ott csak a promptokat és a beillesztő kódot tudod előkészíteni. Telepítés nélküli lehetőség a fejlesztők ingyenes webes felülete, az [acemusic.ai](https://acemusic.ai).

## Telepítés

Előfeltétel: Python 3.11 vagy 3.12. CUDA-s GPU ajánlott, de megy Apple Siliconon (MLX), AMD-n (ROCm), Intel GPU-n és CPU-n is.

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh   # macOS / Linux
git clone https://github.com/ACE-Step/ACE-Step-1.5.git
cd ACE-Step-1.5
uv sync
uv run acestep       # Gradio felület: http://localhost:7860
uv run acestep-api   # REST API: http://localhost:8001
```

A modellek az első indításkor töltődnek le. Windowsra és macOS-re van előre összerakott hordozható csomag is, a repó `docs/en/INSTALL.md` fájlja írja le. Tartós beállítások a `.env` fájlba kerülnek (`cp .env.example .env`), például `ACESTEP_CONFIG_PATH=acestep-v15-turbo`.

## Modellválasztás

| GPU VRAM | DiT modell | LM modell |
|---|---|---|
| 6 GB-ig | 2B turbo | nincs |
| 6–8 GB | 2B turbo | `acestep-5Hz-lm-0.6B` |
| 8–16 GB | 2B turbo vagy sft | 0.6B (8–12 GB) vagy 1.7B (12–16 GB) |
| 16–20 GB | 2B sft vagy XL turbo | 1.7B |
| 20–24 GB | XL turbo vagy sft | 1.7B |
| 24 GB fölött | XL sft | 4B |

A felület magától kiválasztja a GPU-hoz illő beállítást. A turbo 8 lépéssel dolgozik és a leggyorsabb; játékzenéhez ezzel kezdj.

## Prompt játékzenéhez

A `prompt` a stílust írja le, a `lyrics` az időbeli szerkezetet. Hangszeres zenéhez a `lyrics` értéke `[Instrumental]`, vagy szerkezeti címkék:

```
[Intro - ambient]
[Main Theme - war drums and horns]
[Climax - powerful]
[Outro - fade out]
```

Ami a játékzenénél számít:
- **Egy sáv, egy helyzet.** Külön kérj menüzenét, építkezős alapzenét, csatazenét és győzelmi szignált. A helyzetek között a játék vált, a modell egy sávon belül nem fog megbízhatóan hangulatot váltani.
- **Add meg a tempót és a hangnemet** (`bpm`, `key_scale`), ha több sávnak össze kell illenie. Azonos hangnem és rokon tempó mellett az átúsztatás nem zavaró.
- **A loop nem jön magától.** A generált sáv eleje és vége nem illeszkedik. Kérj a szükségesnél hosszabbat, és a játékban úsztasd át a végét az elejébe, vagy vágd ütemhatárra.
- **Kérj többet egyszerre** (`batch_size`, legfeljebb 8), és hallgatás után válassz. A kimenet változó minőségű; a kiválasztás emberi feladat.
- **Rögzítsd a seedet** a jó változatnál, hogy később reprodukálható legyen.

Példa egy mitológiai stratégia csatazenéjére:

```json
{
  "prompt": "epic orchestral battle music, war drums, low brass, male choir, ancient greek lyre accents, driving and tense",
  "lyrics": "[Instrumental]",
  "bpm": 120,
  "key_scale": "D Minor",
  "audio_duration": 90,
  "batch_size": 4,
  "audio_format": "mp3"
}
```

## Generálás a REST API-n

A folyamat három lépés: `POST /release_task` visszaad egy `task_id`-t, `POST /query_result` mutatja az állapotot (0 fut, 1 kész, 2 hiba), a kész fájl a válaszban kapott `/v1/audio?path=...` címről tölthető le.

A csomagolt szkript mindhármat elvégzi:

```bash
python scripts/generalj.py --prompt "calm medieval village, lute and flute, warm" \
  --duration 120 --bpm 84 --key "G Major" --batch 2 --out ./zene
```

Kapcsolók: `--lyrics` (alapból `[Instrumental]`), `--format` (mp3, wav, flac, opus, aac), `--seed`, `--thinking` (az LM is tervez; lassabb, néha jobb), `--url` (alapból `http://localhost:8001`). Ha a szerver API-kulccsal fut, az `ACESTEP_API_KEY` környezeti változóból olvassa. A szkript a letöltött fájlok mellé egy JSON-t is ír a használt beállításokkal és seeddel.

A fontosabb kérésmezők: `prompt`, `lyrics`, `audio_duration` (10–600 mp), `bpm` (30–300), `key_scale`, `time_signature`, `inference_steps` (turbo: 8), `batch_size`, `seed` a `use_random_seed: false` mellett, `audio_format`, `thinking`, `task_type` (`text2music`, `cover`, `repaint`, `lego`, `extract`, `complete`). A teljes lista a repó `docs/en/API.md` fájljában van.

## Beillesztés webes játékba

Statikus hosztolásnál a kész mp3 a játék mappájába kerül. Tartsd kicsin: mono vagy alacsonyabb bitráta háttérzenéhez elég. A lejátszás felhasználói kattintás után induljon, mert a böngészők addig tiltják a hangot, és legyen némítás gomb.

## Jogok

A kód MIT licencű. A generált zene felhasználási feltételeit és a modellek licencét a Hugging Face modellkártyákon kell megnézni, mielőtt a zene eladott játékba kerül; ezt ne állítsd biztosra helyette.
