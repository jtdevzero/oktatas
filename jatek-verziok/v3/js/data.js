'use strict';
/* Néma Állomás – adatok: csempék, ellenfelek, fegyverek, pályák */

const SAVE_KEY = 'nema-allomas-mentes-v3';
const SAVE_VERSION = 1;

// Csempekódok a térképen
const T_EXIT = 5, T_DOOR = 10, T_DOOR_R = 11, T_DOOR_B = 12, T_SECRET = 13;

const WALL_CH = { '#': 1, '%': 2, '=': 3, '&': 4, 'X': T_EXIT, 'D': T_DOOR, 'R': T_DOOR_R, 'B': T_DOOR_B, 'S': T_SECRET };
const ENEMY_CH = { a: 'drone', b: 'guard', c: 'mech', d: 'spider', e: 'turret', Z: 'boss' };
const ITEM_CH = {
  h: 'medkit', m: 'ammo', s: 'armor', r: 'keyR', k: 'keyB', '1': 'rifle', '2': 'plasma',
  '$': 'chip', o: 'canister', t: 'crate', l: 'pillar', T: 'terminal'
};
const START_CH = { '>': 0, 'v': Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 };
const BLOCKING = { canister: 1, crate: 1, pillar: 1, terminal: 1 };

const DIFFS = [
  { id: 'easy', name: 'Kadét', desc: 'Kevesebb sebzés, több energia', dmg: 0.5, hp: 0.8, ammo: 1.4 },
  { id: 'normal', name: 'Tiszt', desc: 'Kiegyensúlyozott kihívás', dmg: 1, hp: 1, ammo: 1 },
  { id: 'hard', name: 'Veterán', desc: 'Erős ellenfelek, szűkös készlet', dmg: 1.6, hp: 1.3, ammo: 0.8 }
];

const ENEMIES = {
  drone: { name: 'Drón', hp: 30, speed: 2.4, r: 0.3, kind: 'melee', dmg: 8, range: 0.95, keep: 0, cool: 0.8, atk: 0.3, pain: 0.6, score: 100 },
  guard: { name: 'Őrrobot', hp: 60, speed: 1.5, r: 0.3, kind: 'hit', dmg: 9, range: 11, keep: 5, cool: 1.4, atk: 0.4, pain: 0.5, score: 200 },
  mech: { name: 'Nehézgép', hp: 170, speed: 1.0, r: 0.38, kind: 'proj', dmg: 18, range: 13, keep: 6, cool: 1.9, atk: 0.9, pain: 0.2, score: 500 },
  spider: { name: 'Pók', hp: 40, speed: 3.1, r: 0.28, kind: 'melee', dmg: 11, range: 0.9, keep: 0, cool: 0.7, atk: 0.25, pain: 0.7, score: 150 },
  turret: { name: 'Torony', hp: 90, speed: 0, r: 0.3, kind: 'hit', dmg: 6, range: 10, keep: 99, cool: 0.55, atk: 0.3, pain: 0, score: 300, fixed: true },
  boss: { name: 'A MAG', hp: 1400, speed: 1.3, r: 0.45, kind: 'boss', dmg: 14, range: 16, keep: 4, cool: 1.1, atk: 0.4, pain: 0, score: 5000 }
};

const WEAPONS = [
  { name: 'Sokkoló', kind: 'melee', dmg: [18, 30], rate: 0.4, ammo: 0, spread: 0, sfx: 'zap', col: '#35e0ff', muzzle: 10 },
  { name: 'Lézerpisztoly', kind: 'hit', dmg: [14, 24], rate: 0.33, ammo: 1, spread: 0.01, sfx: 'pistol', col: '#ff4040', muzzle: 20 },
  { name: 'Impulzuskarabély', kind: 'hit', dmg: [9, 15], rate: 0.11, ammo: 1, spread: 0.06, sfx: 'rifle', col: '#35e0ff', muzzle: 10 },
  { name: 'Plazmaágyú', kind: 'proj', dmg: [70, 90], rate: 0.8, ammo: 5, spread: 0, sfx: 'plasma', col: '#33ff66', muzzle: 12 }
];

const MAX_AMMO = 300;

// Effektszínek (szikrák, lövedékek, torkolattűz fénye)
const FX_COL = {
  P: [0.2, 1, 0.4], E: [1, 0.55, 0.15], B: [1, 0.23, 0.82],
  w0: [0.27, 0.9, 1], w1: [1, 0.25, 0.25], w2: [0.27, 0.9, 1], w3: [0.2, 1, 0.4],
  fire: [1, 0.6, 0.18], spark: [1, 0.9, 0.55], orange: [1, 0.55, 0.15],
  drone: [0.35, 0.38, 0.42], guard: [0.25, 0.43, 0.66], mech: [0.66, 0.27, 0.18], spider: [0.2, 0.22, 0.26], turret: [0.4, 0.45, 0.5], boss: [0.5, 0.25, 0.7]
};

// Teljesítmények
const ACHS = [
  ['first', 'Első lépések', 'Teljesítsd a Dokkolót'],
  ['clean', 'Tiszta munka', 'Egy pályán semmisíts meg minden ellenfelet'],
  ['secrets', 'Kutató', 'Egy pályán találd meg az összes titkos kamrát'],
  ['fast', 'Időn belül', 'Teljesíts egy pályát a szintidőn belül'],
  ['nodmg', 'Érintetlen', 'Teljesíts egy pályát sérülés nélkül'],
  ['crit', 'Gyenge pont', 'Semmisíts meg egy nehézgépet töltés közben'],
  ['hacker', 'Áramtalanítás', 'Kapcsold ki a tornyokat egy terminálról'],
  ['boom', 'Láncreakció', 'Egy robbanással semmisíts meg három ellenfelet'],
  ['mag', 'Csend', 'Győzd le a MAG-ot'],
  ['veteran', 'Veterán', 'Játszd végig Veterán szinten']
];

const INTRO = 'A Kepler-9 kutatóállomás hat hete nem válaszol. Egyedül érkezel a mentőkomppal. A dokkolás után recsegni kezd a rádió: valaki még él odabent. Vera, a karbantartó technikus a szellőzőkből figyel, és végigkísér az állomáson – ha eljutsz hozzá.';
const OUTRO = 'A MAG elhallgatott. A lift ajtaja kinyílik, és ott áll Vera, olajfoltos overallban, kezében egy kiégett vezérlőkártyával. „Hat hét – mondja. – Azt hittem, senki nem jön." Az állomás újra emberi kézben van. Együtt indultok a mentőkomp felé.';

/* Jelmagyarázat a pályákhoz:
   # % = &  falak        D ajtó   R piros ajtó   B kék ajtó   S titkos fal   X lift (kijárat)
   > v < ^  kezdőpont    a drón   b őrrobot   c nehézgép   Z főellenség
   h elsősegély  m energia  s pajzs  r piros kártya  k kék kártya  1 karabély  2 plazmaágyú
   $ adatchip  o robbanótartály  t láda  l fényoszlop
   d pók (a mennyezetről ereszkedik le)   e torony   T terminál (kikapcsolja a tornyokat) */
const LEVELS = [
  {
    name: 'Dokkoló',
    radio: {"start": "Hall engem valaki? Vera vagyok, karbantartó. A drónok megvadultak – lőj rájuk, mielőtt odaérnek.", "keyR": "Megvan a piros kártya? Az nyitja a lifthez vezető folyosót.", "spider": "Vigyázz, a mennyezeten pókok lapulnak! Csak akkor mozdulnak, ha alájuk érsz.", "low": "Rosszul nézel ki a kamerán. Keress elsősegélycsomagot!"},
    theme: { amb: [0.16, 0.19, 0.24], lamp: [0.75, 0.9, 1], fog: [0.015, 0.025, 0.04] },
    brief: 'A mentőkomp bedokkolt. Az állomás nem válaszol, a folyosókon elszabadult karbantartó drónok járőröznek. Keresd meg a piros kártyát, és juss el a lifthez.',
    par: 150,
    rows: [
      '########################',
      '#>..#......#.....t....$#',
      '#...D..a...#..a.....t..#',
      '#...#......D.......b...#',
      '##D##..t...#....o......#',
      '#..m#......####R########',
      '#...#%%%D%%#....#......#',
      '#.a.#......#.h..#..b...#',
      '#...#..a...#....D......#',
      '##S##..o..m#....#....m.#',
      '#$h1#......#.b..#%%D%%%#',
      '####%......#....#......#',
      '#r.....b...#....#..a..X#',
      '#..t.......#....#..d...#',
      '#.....h....#..m.#..h...#',
      '########################'
    ]
  },
  {
    name: 'Raktárszint',
    radio: {"start": "A raktárban őrrobotok vannak. Lövés után oldalra lépnek – ne oda célozz, ahol álltak.", "keyB": "Kék kártya megvan. A hátsó kapu most már nyílik.", "secret": "Szép! Azt a rekeszt én is csak a tervrajzról ismertem.", "low": "Fogy az erőd. A ládák mögött szokott lenni elsősegély."},
    theme: { amb: [0.2, 0.17, 0.13], lamp: [1, 0.82, 0.55], fog: [0.04, 0.03, 0.02] },
    brief: 'A raktárakban őrrobotok tartják a frontot. A kék kártya a hátsó rekeszben van. A fal mögött néha több rejtőzik, mint gondolnád.',
    par: 200,
    rows: [
      '############################',
      '#>...#.......t..#....a....$#',
      '#....D..a.......D.........o#',
      '#....#....tt....#..t...b...#',
      '###D##..........#######B####',
      '#....#&&&&D&&&&&#..........#',
      '#.a..#....m..d..#..c.......#',
      '#....#..b.....a.#......h...#',
      '#m..h#..........#..........#',
      '#S####....o.....###D########',
      '#1$#......t.....#..m.#.....#',
      '####%%%D%%%%%%%%#....#..b..#',
      '#k....#....a....#.b..D.....#',
      '#.....D.........#....#....X#',
      '#..b..#..h..m...#....#.s...#',
      '#.....#....d....#....#.....#',
      '#..o..#...a.....#....#.....#',
      '############################'
    ]
  },
  {
    name: 'Lakónegyed',
    radio: {"start": "A lakónegyed… itt laktunk. A lift előtt őrtorony áll, de a terminálról le tudod kapcsolni.", "term": "Tornyok áramtalanítva. Ezt jól csináltad.", "keyR": "A piros kártya a parancsnoki szárnyat nyitja.", "keyB": "Megvan a kék is. Irány a lift!"},
    theme: { amb: [0.2, 0.2, 0.2], lamp: [1, 0.95, 0.85], fog: [0.03, 0.03, 0.035] },
    brief: 'A legénység kabinjai üresek. A piros kártya nyitja a parancsnoki szárnyat, ott találod a kéket. Az impulzuskarabély a közös helyiségben maradt.',
    par: 260,
    rows: [
      '##############################',
      '#....#....a..d.=......#.....$#',
      '#.>..D.........=..b...D..c...#',
      '#....#...t.....=......#.....m#',
      '#....#.........#......###S####',
      '##D###....1....#..a...#......#',
      '#....#.........D......#..h.s.#',
      '#.a..####D######......#......#',
      '#....#.....#...###D#####%%%%%#',
      '#m...#..b..#.r.#......#.....k#',
      '######.....#...#..o...#...b..#',
      '#....#.....D...#......R......#',
      '#.h..D..a..#####...a..#....c.#',
      '#....#.....#.m.#......#......#',
      '###D##%%D%%#...#####B#########',
      '#....#.....#.c.....#....#.e..#',
      '#.b..#..m..D.......#.a..#..X.#',
      '#....#.....#..h..m.#T...D....#',
      '#..$.#..a..#.......#..h.#....#',
      '##############################'
    ]
  },
  {
    name: 'Reaktor',
    radio: {"start": "A reaktorcsarnokban nehézgépek járnak. Amikor töltenek, kinyílik a páncéljuk: akkor lőj, dupla sebzést kapnak.", "term": "Torony lekapcsolva.", "keyR": "Piros kártya megvan, a kék a túloldalon lesz.", "keyB": "Mindkét kártya megvan. Siess, a hűtés nem bírja sokáig.", "low": "A robbanótartályoktól tartsd távol magad, ha ennyire sérült vagy!"},
    theme: { amb: [0.22, 0.12, 0.09], lamp: [1, 0.55, 0.3], fog: [0.05, 0.02, 0.012] },
    brief: 'A reaktorcsarnokot nehézgépek őrzik. A plazmaágyú a fegyverraktárban van – szükséged lesz rá. A robbanótartályokkal óvatosan!',
    par: 320,
    rows: [
      '################################',
      '#>....#.....d..&........#......#',
      '#.....D...a....&...b....D..c..2#',
      '#.....#........D....m...#......#',
      '###D###..t.....&........####D###',
      '#.....#........&&&&D&&&&#......#',
      '#..a..####D#####.......&#..b...#',
      '#.....#..d.....#...c...&#......#',
      '#h...m#..b.....D.......&###R####',
      '#######........#.......&#.....k#',
      '#.....#...o..o.#&&&D&&&&#..a.a.#',
      '#..s..D........#....e...#......#',
      '#.....#....c...#..a..a..#....h.#',
      '###S###........#........#......#',
      '#$.m.$####D#####........########',
      '#######...b....#...t..m.#......#',
      '#r....#........D........#..c...#',
      '#.....D...h..m.#........B.....X#',
      '#..c..#....m...#..b.....#......#',
      '#.....#..a.....#T.......#.m..h.#',
      '################################'
    ]
  },
  {
    name: 'Kutatólabor',
    radio: {"start": "Ebben a laborban írták át a MAG programját. Én is itt dolgoztam… Mindkét kártya kell a liftaknához.", "term": "A középső terem tornyai leálltak.", "keyR": "A piros a labor közepét nyitja.", "keyB": "Ez az! A liftakna szabad."},
    theme: { amb: [0.12, 0.2, 0.18], lamp: [0.6, 1, 0.85], fog: [0.012, 0.035, 0.03] },
    brief: 'Itt írták át a MAG vezérlőprogramját. A labor közepe piros zár mögött van, a liftakna kék mögött. Mindkét kártya kell.',
    par: 380,
    rows: [
      '################################',
      '#$..#......%......%......#....$#',
      '#...S......%..c...%......S.....#',
      '#.h.#..a...%......%...a..#..2..#',
      '#####......%%%D%%%%......#######',
      '#.....d....D......D....d.....m.#',
      '#.>........%..b...%..........h.#',
      '#....m.....%......%.....m......#',
      '###D####D##%%%R%%%%##D####D#####',
      '#....#....#T.......#....#......#',
      '#.b..#.m..#...c....#.h..#..b...#',
      '#....#....#........#....#......#',
      '#....#..a.#..o..o..#.a..#....k.#',
      '##D####D####.......###D####D####',
      '#..........#e..c..e#...........#',
      '#..a....t..#.......#...t...a...#',
      '#..........#%%%B%%%#...........#',
      '#####D######.......######D######',
      '#r.....#....b...b.......#......#',
      '#......#..m....d.....m..#...c..#',
      '#..c...#.......X........#......#',
      '#......#................#..m.h.#',
      '################################'
    ]
  },
  {
    name: 'A MAG',
    radio: {"start": "Ez a központi csarnok. A MAG ott függ középen. A terminálról a tornyait le tudod kapcsolni – a többi rajtad múlik.", "term": "A tornyok leálltak. Most a MAG!", "boss": "Észrevett! Mozogj, ne állj meg egy pillanatra sem!", "phase2": "Megsérült a burka! Drónokat hív segítségül.", "phase3": "Már csak a magja világít. Minden irányba lő – maradj mozgásban!", "bossdead": "Csend van. Hat hét után először csend van. A liftnél várlak."},
    theme: { amb: [0.17, 0.1, 0.22], lamp: [0.8, 0.5, 1], fog: [0.03, 0.012, 0.045] },
    brief: 'A központi csarnok. Itt lakik a MAG, az állomás elszabadult vezérlőintelligenciája. A lift csak akkor indul, ha a MAG elhallgat.',
    par: 240,
    rows: [
      '##########################',
      '#>...#e..............e#.h#',
      '#....D..........a.....D.m#',
      '#.m..#....&......&....#.h#',
      '#.h.1#................####',
      '######................#m.#',
      '#.2..D..b....Z....b...D.m#',
      '#.m..#................#h.#',
      '######................####',
      '#s.h.#....&..d...&....#.m#',
      '#....D..a..........a..D.h#',
      '#.m..#T...............#..#',
      '######%%%%%%XX%%%%%%%%####',
      '##########################'
    ]
  }
];

// A pályaszerkesztő palettája: [jel, felirat, szín, csoport]
const EDITOR_TILES = [
  ['.', 'Padló', '#1c2126', 'Alap'],
  ['#', 'Fal: panel', '#5b6874', 'Alap'],
  ['%', 'Fal: műszer', '#2f6f7d', 'Alap'],
  ['=', 'Fal: ablak', '#27407a', 'Alap'],
  ['&', 'Fal: sávos', '#8a7a2a', 'Alap'],
  ['D', 'Ajtó', '#3f8f5a', 'Alap'],
  ['R', 'Piros ajtó', '#a83232', 'Alap'],
  ['B', 'Kék ajtó', '#2f55b8', 'Alap'],
  ['S', 'Titkos fal', '#6b5b7a', 'Alap'],
  ['X', 'Lift (kijárat)', '#19a84a', 'Alap'],
  ['>', 'Kezdőpont →', '#d8d8d8', 'Játékos'],
  ['v', 'Kezdőpont ↓', '#d8d8d8', 'Játékos'],
  ['<', 'Kezdőpont ←', '#d8d8d8', 'Játékos'],
  ['^', 'Kezdőpont ↑', '#d8d8d8', 'Játékos'],
  ['a', 'Drón', '#7a2323', 'Ellenfelek'],
  ['b', 'Őrrobot', '#7a2323', 'Ellenfelek'],
  ['c', 'Nehézgép', '#7a2323', 'Ellenfelek'],
  ['d', 'Pók (mennyezeten les)', '#7a2323', 'Ellenfelek'],
  ['e', 'Torony (helyhez kötött)', '#7a2323', 'Ellenfelek'],
  ['Z', 'A MAG (főellenség)', '#7a1f6a', 'Ellenfelek'],
  ['h', 'Elsősegély', '#1f5a33', 'Tárgyak'],
  ['m', 'Energiacella', '#1f5a33', 'Tárgyak'],
  ['s', 'Pajzs', '#1f5a33', 'Tárgyak'],
  ['r', 'Piros kártya', '#7a2f2f', 'Tárgyak'],
  ['k', 'Kék kártya', '#2f3f7a', 'Tárgyak'],
  ['1', 'Karabély', '#1f5a33', 'Tárgyak'],
  ['2', 'Plazmaágyú', '#1f5a33', 'Tárgyak'],
  ['$', 'Adatchip (pont)', '#1f5a33', 'Tárgyak'],
  ['o', 'Robbanótartály', '#5a3a1f', 'Díszlet'],
  ['t', 'Láda', '#5a3a1f', 'Díszlet'],
  ['l', 'Fényoszlop', '#5a3a1f', 'Díszlet'],
  ['T', 'Terminál (tornyok ki)', '#1f4f5a', 'Díszlet']
];
