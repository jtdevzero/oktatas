---
name: jatek-studio
description: Játékötletből egyoldalas brief, egyedi art direction és ellenőrzött első build, a Claude-Code-Game-Studios sablon módszere szerint. Használd mindig, amikor JT új játékot kér ("csináljunk egy játékot", "tervezzünk játékot", "prototípus"), amikor egy meglévő játék kinézetét kifogásolja ("komolyabb grafika kell", "csúnya", "legyen szebb"), vagy amikor a Game Studios sablont (/prototype, /start, /setup-engine) akarja beüzemelni vagy használni. Akkor is, ha a "brief" vagy "art direction" szó el sem hangzik.
---

# Játékstúdió-módszer

Forrás: [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) (MIT). A sablon egy teljes Claude Code projekt: 49 szerepkör-ügynök, 78 skill, hookok és műfaji jegyzetek. Kétféleképp használható: a módszerét átveszed egy meglévő projektben, vagy magát a sablont klónozod új játékhoz.

## Melyik utat válaszd

- **Meglévő projekt (pl. az `oktatas` repó játékai)**: a sablont ne másold be. A hookjai és a `project.yaml`-ja az egész repó működését átírnák. Csak az alábbi módszert alkalmazd.
- **Vadonatúj játék saját repóban**: klónozd a sablont, lásd a „Sablon beüzemelése" részt.

## A módszer négy lépése

1. **Egy kör kérdés.** A műfajból következő néhány döntés: mi formálja a játékot, milyen érzést adjon, hogy nézzen ki, mennyire nehéz, mi a cél. Mindegyiknek legyen szokásos válasza, hogy a „te döntsd el" is működjön. Homályos ötletnél előbb két-három egysoros változatot kínálj.
2. **Egyoldalas brief** a `design/game-brief.md` fájlba: a megrendelő szavai szó szerint, a kinézet, az első perc, a kihívás, a funkciók, és ami későbbre marad. Építés előtt jóváhagyatod.
3. **Első build.** Minden figura rajzolt, nincs emoji-grafika, nem másolata létező játéknak, és nem triviálisan könnyű.
4. **Ellenőrzés átadás előtt.** Fejetlen böngészőben néhány szkriptelt billentyű és kattintás: hiba nélkül megnyílik és reagál. A túl kicsi, egymásra csúszó vagy képernyőn kívüli szöveget javítod. A brief minden sorát megjelölöd: megépült, hiányzik, hibás, vagy nem volt ellenőrizhető. Az átadó összefoglaló vége: „Ember még nem játszott vele."

Utána a játék kérésre változik: minden elfogadott változtatás visszaállási pont, és egy alkalommal egy funkció épül.

## Art direction: játékonként egy, írásban

Ez a rész számít a legtöbbet, amikor a grafika a panasz. A gyenge kinézet oka többnyire az, hogy nincs leírt irány, és a kód az alapértelmezett lapos formákhoz nyúl.

Szabályok:
- **A megrendelő szavai és képei döntenek.** Ha megnevez egy kinézetet, az épül meg. Egy megnevezett játékból a kamerát, az arányokat, a paletta hangulatát és a fényt veszed át, a grafikáját magát soha.
- **Nincs alapértelmezett kinézet.** Ha semmit nem mondott, a műfaj legjobb mai játékai közül válassz irányt, és jelöld *tippnek*.
- **Soha emoji vagy betűjel grafikaként.**
- **Minden egységnek és ellenfélnek saját sziluettje van**, ami játékméretben is felismerhető. Az átszínezés vagy átméretezés nem elég.

A briefbe egy-egy sor kerül ezekről:
- **Hangulat**: a képernyő érzése néhány szóban.
- **Kamera és lépték**: nézet, natív felbontás, skálázási szabály.
- **Formák**: a játékos, a veszélyek és a világ formanyelve.
- **Tónusok**: a játékos és a veszélyek a legvilágosabbak vagy legsötétebbek, a háttér szűkebb tartományban marad.
- **Paletta**: néhány szín szereppel (játékos, fenyegetés, talaj, kiemelés), árnyékban hűvösebb, fényben melegebb.
- **Részlet**: hova kerül (arcok, élek) és hova nem (a játék mögé).
- **Szabályok**: egy pixelsűrűség, egy körvonalszabály, egy árnyalási modell.
- **Védjegy**: egy részlet, ami csak ennek a játéknak van.

Műfajonkénti kiindulópontok és a valós idejű stratégia tervezési alapértékei: `references/mufajok.md`.

## Sablon beüzemelése új játékhoz

Előfeltétel: Git, Claude Code, Python 3, Bash, és Chrome, Edge vagy Chromium a build ellenőrzéséhez. Ajánlott a Node.js és a jq.

```bash
git clone https://github.com/Donchitos/Claude-Code-Game-Studios.git my-game
cd my-game
claude
```

A projekt gyökerében indítsd, mert almappából a hookok és a tiltószabályok nem töltődnek be. A legfontosabb parancsok:

| Parancs | Mire való |
|---|---|
| `/prototype <ötlet>` | kérdések, brief, játszható böngészős build |
| `/prototype --from <útvonal>` | meglévő böngészős játék behozása |
| `/start` | megkérdezi, hol tartasz, és a megfelelő munkamenetre terel |
| `/next-step` | megnevezi az egy következő lépést |
| `/setup-engine web` vagy `godot 4.7` | motor rögzítése; a web az alapértelmezett |
| `/cut` | vágási és csiszolási lista a befejezéshez |

Motorok: Web (alap), Godot 4, Unity, Unreal 5. A sablon saját leírása szerint a motoros út megépült, de játékkal még nem tesztelték úgy, mint a böngészős utat.
