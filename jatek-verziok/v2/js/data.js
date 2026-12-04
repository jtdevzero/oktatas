'use strict';
/* Néma Állomás – adatok: csempék, ellenfelek, fegyverek, pályák */

const SAVE_KEY = 'nema-allomas-mentes-v2';
const SAVE_VERSION = 1;

// Csempekódok a térképen
const T_EXIT = 5, T_DOOR = 10, T_DOOR_R = 11, T_DOOR_B = 12, T_SECRET = 13;

const WALL_CH = { '#': 1, '%': 2, '=': 3, '&': 4, 'X': T_EXIT, 'D': T_DOOR, 'R': T_DOOR_R, 'B': T_DOOR_B, 'S': T_SECRET };
const ENEMY_CH = { a: 'drone', b: 'guard', c: 'mech', Z: 'boss' };
const ITEM_CH = {
  h: 'medkit', m: 'ammo', s: 'armor', r: 'keyR', k: 'keyB', '1': 'rifle', '2': 'plasma',
  '$': 'chip', o: 'canister', t: 'crate', l: 'pillar'
};
const START_CH = { '>': 0, 'v': Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 };
const BLOCKING = { canister: 1, crate: 1, pillar: 1 };

const DIFFS = [
  { id: 'easy', name: 'Kadét', desc: 'Kevesebb sebzés, több energia', dmg: 0.5, hp: 0.8, ammo: 1.4 },
  { id: 'normal', name: 'Tiszt', desc: 'Kiegyensúlyozott kihívás', dmg: 1, hp: 1, ammo: 1 },
  { id: 'hard', name: 'Veterán', desc: 'Erős ellenfelek, szűkös készlet', dmg: 1.6, hp: 1.3, ammo: 0.8 }
];

const ENEMIES = {
  drone: { name: 'Drón', hp: 30, speed: 2.4, r: 0.3, kind: 'melee', dmg: 8, range: 0.95, keep: 0, cool: 0.8, atk: 0.3, pain: 0.6, score: 100 },
  guard: { name: 'Őrrobot', hp: 60, speed: 1.5, r: 0.3, kind: 'hit', dmg: 9, range: 11, keep: 5, cool: 1.4, atk: 0.4, pain: 0.5, score: 200 },
  mech: { name: 'Nehézgép', hp: 170, speed: 1.0, r: 0.38, kind: 'proj', dmg: 18, range: 13, keep: 6, cool: 1.9, atk: 0.5, pain: 0.2, score: 500 },
  boss: { name: 'A MAG', hp: 1400, speed: 1.3, r: 0.45, kind: 'boss', dmg: 14, range: 16, keep: 4, cool: 1.1, atk: 0.4, pain: 0, score: 5000 }
};

const WEAPONS = [
  { name: 'Sokkoló', kind: 'melee', dmg: [18, 30], rate: 0.4, ammo: 0, spread: 0, sfx: 'zap', col: '#35e0ff', muzzle: 10 },
  { name: 'Lézerpisztoly', kind: 'hit', dmg: [14, 24], rate: 0.33, ammo: 1, spread: 0.01, sfx: 'pistol', col: '#ff4040', muzzle: 20 },
  { name: 'Impulzuskarabély', kind: 'hit', dmg: [9, 15], rate: 0.11, ammo: 1, spread: 0.06, sfx: 'rifle', col: '#35e0ff', muzzle: 10 },
  { name: 'Plazmaágyú', kind: 'proj', dmg: [70, 90], rate: 0.8, ammo: 5, spread: 0, sfx: 'plasma', col: '#33ff66', muzzle: 12 }
];

const MAX_AMMO = 300;

/* Jelmagyarázat a pályákhoz:
   # % = &  falak        D ajtó   R piros ajtó   B kék ajtó   S titkos fal   X lift (kijárat)
   > v < ^  kezdőpont    a drón   b őrrobot   c nehézgép   Z főellenség
   h elsősegély  m energia  s pajzs  r piros kártya  k kék kártya  1 karabély  2 plazmaágyú
   $ adatchip  o robbanótartály  t láda  l fényoszlop */
const LEVELS = [
  {
    name: 'Dokkoló',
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
      '#..t.......#....#......#',
      '#.....h....#..m.#..h...#',
      '########################'
    ]
  },
  {
    name: 'Raktárszint',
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
      '#.a..#....m.....#..c.......#',
      '#....#..b.....a.#......h...#',
      '#m..h#..........#..........#',
      '#S####....o.....###D########',
      '#1$#......t.....#..m.#.....#',
      '####%%%D%%%%%%%%#....#..b..#',
      '#k....#....a....#.b..D.....#',
      '#.....D.........#....#....X#',
      '#..b..#..h..m...#....#.s...#',
      '#.....#.........#....#.....#',
      '#..o..#...a.....#....#.....#',
      '############################'
    ]
  },
  {
    name: 'Lakónegyed',
    theme: { amb: [0.2, 0.2, 0.2], lamp: [1, 0.95, 0.85], fog: [0.03, 0.03, 0.035] },
    brief: 'A legénység kabinjai üresek. A piros kártya nyitja a parancsnoki szárnyat, ott találod a kéket. Az impulzuskarabély a közös helyiségben maradt.',
    par: 260,
    rows: [
      '##############################',
      '#....#....a....=......#.....$#',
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
      '#....#.....#.c.....#....#....#',
      '#.b..#..m..D.......#.a..#..X.#',
      '#....#.....#..h..m.#....D....#',
      '#..$.#..a..#.......#..h.#....#',
      '##############################'
    ]
  },
  {
    name: 'Reaktor',
    theme: { amb: [0.22, 0.12, 0.09], lamp: [1, 0.55, 0.3], fog: [0.05, 0.02, 0.012] },
    brief: 'A reaktorcsarnokot nehézgépek őrzik. A plazmaágyú a fegyverraktárban van – szükséged lesz rá. A robbanótartályokkal óvatosan!',
    par: 320,
    rows: [
      '################################',
      '#>....#........&........#......#',
      '#.....D...a....&...b....D..c..2#',
      '#.....#........D....m...#......#',
      '###D###..t.....&........####D###',
      '#.....#........&&&&D&&&&#......#',
      '#..a..####D#####.......&#..b...#',
      '#.....#........#...c...&#......#',
      '#h...m#..b.....D.......&###R####',
      '#######........#.......&#.....k#',
      '#.....#...o..o.#&&&D&&&&#..a.a.#',
      '#..s..D........#........#......#',
      '#.....#....c...#..a..a..#....h.#',
      '###S###........#........#......#',
      '#$.m.$####D#####........########',
      '#######...b....#...t..m.#......#',
      '#r....#........D........#..c...#',
      '#.....D...h..m.#........B.....X#',
      '#..c..#....m...#..b.....#......#',
      '#.....#..a.....#........#.m..h.#',
      '################################'
    ]
  },
  {
    name: 'Kutatólabor',
    theme: { amb: [0.12, 0.2, 0.18], lamp: [0.6, 1, 0.85], fog: [0.012, 0.035, 0.03] },
    brief: 'Itt írták át a MAG vezérlőprogramját. A labor közepe piros zár mögött van, a liftakna kék mögött. Mindkét kártya kell.',
    par: 380,
    rows: [
      '################################',
      '#$..#......%......%......#....$#',
      '#...S......%..c...%......S.....#',
      '#.h.#..a...%......%...a..#..2..#',
      '#####......%%%D%%%%......#######',
      '#..........D......D..........m.#',
      '#.>........%..b...%..........h.#',
      '#....m.....%......%.....m......#',
      '###D####D##%%%R%%%%##D####D#####',
      '#....#....#........#....#......#',
      '#.b..#.m..#...c....#.h..#..b...#',
      '#....#....#........#....#......#',
      '#....#..a.#..o..o..#.a..#....k.#',
      '##D####D####.......###D####D####',
      '#..........#...c...#...........#',
      '#..a....t..#.......#...t...a...#',
      '#..........#%%%B%%%#...........#',
      '#####D######.......######D######',
      '#r.....#....b...b.......#......#',
      '#......#..m..........m..#...c..#',
      '#..c...#.......X........#......#',
      '#......#................#..m.h.#',
      '################################'
    ]
  },
  {
    name: 'A MAG',
    theme: { amb: [0.17, 0.1, 0.22], lamp: [0.8, 0.5, 1], fog: [0.03, 0.012, 0.045] },
    brief: 'A központi csarnok. Itt lakik a MAG, az állomás elszabadult vezérlőintelligenciája. A lift csak akkor indul, ha a MAG elhallgat.',
    par: 240,
    rows: [
      '##########################',
      '#>...#................#.h#',
      '#....D..........a.....D.m#',
      '#.m..#....&......&....#.h#',
      '#.h.1#................####',
      '######................#m.#',
      '#.2..D..b....Z....b...D.m#',
      '#.m..#................#h.#',
      '######................####',
      '#s.h.#....&......&....#.m#',
      '#....D..a..........a..D.h#',
      '#.m..#................#..#',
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
  ['l', 'Fényoszlop', '#5a3a1f', 'Díszlet']
];
