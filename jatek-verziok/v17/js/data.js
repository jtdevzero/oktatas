'use strict';
/* Néma Állomás – adatok: csempék, ellenfelek, fegyverek, pályák */

const SAVE_KEY = 'nema-allomas-mentes-v17';
const SAVE_VERSION = 1;

// Csempekódok a térképen
const T_EXIT = 5, T_DOOR = 10, T_DOOR_R = 11, T_DOOR_B = 12, T_SECRET = 13, T_DOOR_T = 14, T_DOOR_G = 15;

const WALL_CH = { '#': 1, '%': 2, '=': 3, '&': 4, 'X': T_EXIT, 'D': T_DOOR, 'R': T_DOOR_R, 'B': T_DOOR_B, 'S': T_SECRET, 'M': T_DOOR_T, 'N': T_DOOR_G };
const ENEMY_CH = { a: 'drone', b: 'guard', c: 'mech', d: 'spider', e: 'turret', Z: 'boss', W: 'warden', f: 'shield', n: 'sniper', i: 'kami', j: 'healer' };
const ITEM_CH = {
  h: 'medkit', m: 'ammo', s: 'armor', r: 'keyR', k: 'keyB', '1': 'rifle', '2': 'plasma',
  '3': 'scatter', '4': 'rail', '5': 'flame', J: 'gate', g: 'grenade',
  '$': 'chip', o: 'canister', t: 'crate', l: 'pillar', T: 'terminal', w: 'switch', C: 'console', p: 'plant', q: 'bunk', L: 'locker'
};
const START_CH = { '>': 0, 'v': Math.PI / 2, '<': Math.PI, '^': -Math.PI / 2 };
const BLOCKING = { canister: 1, crate: 1, pillar: 1, terminal: 1, switch: 1, console: 1, plant: 1, bunk: 1, locker: 1 };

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
  warden: { name: 'AZ ŐR', hp: 2000, speed: 1.5, r: 0.5, kind: 'warden', dmg: 15, range: 15, keep: 2.5, cool: 1.5, atk: 0.7, pain: 0, score: 8000, tall: true },
  shield: { name: 'Pajzsos', hp: 110, speed: 1.2, r: 0.34, kind: 'hit', dmg: 10, range: 9, keep: 3.5, cool: 1.7, atk: 0.8, pain: 0.15, score: 400 },
  sniper: { name: 'Mesterlövész', hp: 45, speed: 1.1, r: 0.3, kind: 'hit', dmg: 32, range: 20, keep: 10, cool: 3.2, atk: 1.3, pain: 0.6, score: 450 },
  kami: { name: 'Rajdrón', hp: 14, speed: 3.4, r: 0.22, kind: 'kami', dmg: 26, range: 0.95, keep: 0, cool: 0.1, atk: 0.22, pain: 0, score: 80 },
  healer: { name: 'Javítórobot', hp: 55, speed: 1.5, r: 0.32, kind: 'heal', dmg: 6, range: 8, keep: 5, cool: 2.6, atk: 0.7, pain: 0.5, score: 350 },
  boss: { name: 'A MAG', hp: 1400, speed: 1.3, r: 0.45, kind: 'boss', dmg: 14, range: 16, keep: 4, cool: 1.1, atk: 0.4, pain: 0, score: 5000 }
};

// alt: másodlagos tüzelés (jobb egérgomb / ALT gomb): saját energiaigény és töltési idő
const WEAPONS = [
  { name: 'Sokkoló', kind: 'melee', dmg: [18, 30], rate: 0.4, ammo: 0, spread: 0, sfx: 'zap', alt: { name: 'Lökéshullám', ammo: 0, cool: 4, sfx: 'shock' } },
  { name: 'Lézerpisztoly', kind: 'hit', dmg: [14, 24], rate: 0.33, ammo: 1, spread: 0.01, sfx: 'pistol', alt: { name: 'Töltött lövés', ammo: 4, cool: 1.1, sfx: 'charged' } },
  { name: 'Impulzuskarabély', kind: 'hit', dmg: [9, 15], rate: 0.11, ammo: 1, spread: 0.06, sfx: 'rifle', alt: { name: 'Pontos sorozat', ammo: 5, cool: 0.9, sfx: 'charged' } },
  { name: 'Plazmaágyú', kind: 'proj', dmg: [70, 90], rate: 0.8, ammo: 5, spread: 0, sfx: 'plasma', alt: { name: 'Túltöltés', ammo: 15, cool: 2, sfx: 'plasma' } },
  { name: 'Szórólövő', kind: 'hit', dmg: [7, 11], rate: 0.75, ammo: 4, spread: 0.24, pellets: 7, sfx: 'shotgun', alt: { name: 'Dupla lövés', ammo: 8, cool: 1.5, sfx: 'shotgun' } },
  { name: 'Sínágyú', kind: 'hit', dmg: [75, 105], rate: 1.15, ammo: 6, spread: 0, pierce: true, sfx: 'charged', alt: { name: 'Túlfeszítés', ammo: 14, cool: 3, sfx: 'plasma' } },
  { name: 'Lángszóró', kind: 'flame', dmg: [6, 9], rate: 0.09, ammo: 1, spread: 0, sfx: 'flame', alt: { name: 'Tűzgolyó', ammo: 12, cool: 2.5, sfx: 'plasma' } }
];
const KICK = [0.5, 0.8, 0.45, 1.6, 1.9, 2.4, 0.12];

// Fejlesztések: [azonosító, név, leírás, árak szintenként (adatchip)]
const UPGRADES = [
  ['dmg', 'Fókuszlencse', '+12% sebzés szintenként', [3, 5, 8]],
  ['rate', 'Hűtőborda', '+8% tűzgyorsaság szintenként', [3, 5, 8]],
  ['hp', 'Erősített páncél', '+20 maximális élet szintenként', [2, 4, 6]],
  ['ammo', 'Nagyobb cellatár', '+25% energia cellánként', [3, 5]],
  ['gren', 'Gránáttáska', '+1 gránáthely szintenként', [3, 5]],
  ['alt', 'Kondenzátor', 'A másodlagos tüzelés 20%-kal gyorsabban tölt', [4, 6]]
];

// Újrakiosztható billentyűk: [azonosító, felirat, alapértelmezés]
const BINDS = [
  ['fwd', 'Előre', 'KeyW'], ['back', 'Hátra', 'KeyS'], ['left', 'Balra', 'KeyA'], ['right', 'Jobbra', 'KeyD'],
  ['fire', 'Tűz', 'ControlLeft'], ['alt', 'Másodlagos tüzelés', 'ShiftLeft'], ['gren', 'Gránát', 'KeyG'],
  ['use', 'Használat', 'KeyE'], ['next', 'Fegyverváltás', 'KeyQ'], ['map', 'Térkép', 'KeyM']
];

const MAX_AMMO = 300;

// Effektszínek (szikrák, lövedékek, torkolattűz fénye)
const FX_COL = {
  P: [0.2, 1, 0.4], E: [1, 0.55, 0.15], B: [1, 0.23, 0.82],
  G: [1, 0.75, 0.2], w0: [0.27, 0.9, 1], w1: [1, 0.25, 0.25], w2: [0.27, 0.9, 1], w3: [0.2, 1, 0.4], w4: [1, 0.8, 0.35], w5: [0.75, 0.5, 1], w6: [1, 0.5, 0.15], kami: [0.7, 0.2, 0.15], healer: [0.6, 0.8, 0.7], smoke: [0.22, 0.22, 0.24], steam: [0.75, 0.8, 0.85], scrap: [0.42, 0.45, 0.5],
  fire: [1, 0.6, 0.18], spark: [1, 0.9, 0.55], orange: [1, 0.55, 0.15],
  drone: [0.35, 0.38, 0.42], guard: [0.25, 0.43, 0.66], mech: [0.66, 0.27, 0.18], spider: [0.2, 0.22, 0.26], turret: [0.4, 0.45, 0.5], boss: [0.5, 0.25, 0.7], warden: [0.3, 0.32, 0.38]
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
  ['warden', 'Szabad út', 'Győzd le az Őrt a hangárban'],
  ['maxed', 'Mérnök', 'Fejlessz egy képességet a legmagasabb szintre'],
  ['wave10', 'Kitartás', 'Érd el a 10. hullámot túlélő módban'],
  ['ngp', 'Még egyszer', 'Fejezz be egy Új játék+ végigjátszást'],
  ['veteran', 'Veterán', 'Játszd végig Veterán szinten']
];

const INTRO = 'A Kepler-9 kutatóállomás hat hete nem válaszol. Egyedül érkezel a mentőkomppal. A dokkolás után recsegni kezd a rádió: valaki még él odabent. Vera, a karbantartó technikus a szellőzőkből figyel, és végigkísér az állomáson – ha eljutsz hozzá.';
const MIDTRO = 'A MAG elhallgatott, de a lift nem a dokkhoz visz. Vera hangja remeg a rádióban: a MAG utolsó parancsa lezárta a dokkolót, és felébresztett valamit a hangárban. Az egyetlen kiút a kertészeten és a szellőzőkön át vezet – a hangárban álló teherkomphoz.';
const MIDTRO2 = 'Az Őr térdre rogy, a hangár elcsendesedik. A teherkomp rámpájánál ott áll Vera szkafanderben. „Hat hét – mondja. – Azt hittem, senki nem jön." A komp hajtóműve azonban néma: a parancsnoki hídról valami zárolta. Vera a műszerfalra néz: „A MAG biztonsági másolata. Odafent fut, a hídon. Amíg él, innen nem megyünk sehova." Az út a külső burkon és a hűtőszinten át vezet.';
const OUTRO = 'A híd képernyői egyenként alszanak ki. A MAG utolsó másolata is elhallgat, a zárolás feloldódik. Vera hangja a rádióban: „Zöld a hajtómű. Gyere le, indulunk." A teherkomp kigördül a hangárból, mögöttetek a Kepler-9 lámpái lassan kihunynak. Hat hét csend után az állomás végre tényleg néma.';

/* Jelmagyarázat a pályákhoz:
   # % = &  falak        D ajtó   R piros ajtó   B kék ajtó   S titkos fal   X lift (kijárat)
   > v < ^  kezdőpont    a drón   b őrrobot   c nehézgép   Z főellenség
   h elsősegély  m energia  s pajzs  r piros kártya  k kék kártya  1 karabély  2 plazmaágyú
   $ adatchip  o robbanótartály  t láda  l fényoszlop
   d pók (a mennyezetről ereszkedik le)   e torony   T terminál (kikapcsolja a tornyokat)   W az Őr (második főellenség)
   3 szórólövő   g gránát   C konzol   p növény   q priccs   L szekrény */
const LEVELS = [
  {
    name: 'Dokkoló',
    radio: {"start": "Hall engem valaki? Vera vagyok, karbantartó. A drónok megvadultak – lőj rájuk, mielőtt odaérnek.", "keyR": "Megvan a piros kártya? Az nyitja a lifthez vezető folyosót.", "spider": "Vigyázz, a mennyezeten pókok lapulnak! Csak akkor mozdulnak, ha alájuk érsz.", "low": "Rosszul nézel ki a kamerán. Keress elsősegélycsomagot!"},
    theme: { amb: [0.16, 0.19, 0.24], lamp: [0.75, 0.9, 1], fog: [0.015, 0.025, 0.04] },
    brief: 'A mentőkomp bedokkolt. Az állomás nem válaszol, a folyosókon elszabadult karbantartó drónok járőröznek. Keresd meg a piros kártyát, és juss el a lifthez.',
    par: 150,
    rows: [
      '########################',
      '#>..#L....C#.....t....$#',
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
      '#g....h....#..m.#..h...#',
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
      '#...3#....tt....#..t...b...#',
      '###D##..........#######B####',
      '#....#&&&&D&&&&&#..........#',
      '#.a..#....m..d..#..c.......#',
      '#....#..b.....a.#......h...#',
      '#m..h#g.........#..........#',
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
      '#q..q#....a..d.=......#.....$#',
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
      '#q..L#.....#.c.....#....#.e..#',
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
      '#g....#........&&&&D&&&&#......#',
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
      '#$..#C....C%C....C%......#....$#',
      '#...S......%..c...%......S.....#',
      '#.h.#..a...%......%...a..#..2..#',
      '#####......%%%D%%%%......#######',
      '#g....d....D......D....d.....m.#',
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
      '#gm..#................#h.#',
      '######................####',
      '#s.h.#....&..d...&....#.m#',
      '#....D..a..........a..D.h#',
      '#.m..#T...............#..#',
      '######%%%%%%XX%%%%%%%%####',
      '##########################'
    ]
  },
  {
    name: 'Kertészet',
    radio: {"start":"Ez a kertészet. Hat hétig ebből éltem. A kék kártya a raktárban van, a piros mögötte – csak azzal jutsz tovább.","keyB":"Kék megvan. A szerszámos kamrát nyitja, ott a piros.","keyR":"Megvan a piros! A lift a túloldalon, a zsilip mögött.","term":"A locsolórendszer tornyai leálltak.","low":"A növények között néha maradt elsősegélycsomag."},
    theme: { amb: [0.1, 0.2, 0.1], lamp: [0.7, 1, 0.6], fog: [0.012, 0.035, 0.015] },
    brief: 'A kertészet párás, zöld fényben úszik. A növénysorok között pókok fészkelnek. Kék kártya, piros kártya, zsilip – ebben a sorrendben.',
    par: 300,
    rows: [
      '##############################',
      '#>...#..p..p..p..#.....d....$#',
      '#....D...........D..........m#',
      '#.h..#..p..p..p..#..p.p.p.p..#',
      '###D##...........#...........#',
      '#....#..p..a..p..#..p.p.p.p..#',
      '#.b..#...........###D####R####',
      '#....####D########.....#.....#',
      '#.m..#.....#.....#..a..#..c..#',
      '######..e..#..d..D.....#.....#',
      '#k...#.....#.....#.....#..g..#',
      '#....D..T..D..b..####D##.....#',
      '#.a..#.....#.....#.....#.h.m.#',
      '##S###%%D%%#######..c..###D###',
      '#s$#......#....r#......#.....#',
      '####..b...B.....#......#..X..#',
      '#gh......m#..a..#..h...#.....#',
      '##############################'
    ]
  },
  {
    name: 'Szellőzők',
    radio: {"start":"A szellőzőjáratok szűkek és sötétek. Itt bujkáltam. A pókok is. Maradj a fal mellett, és figyeld a mennyezetet.","keyB":"Megvan a kártyám! A hangár felé vezető zsilipet nyitja.","spider":"Mondtam, hogy figyeld a mennyezetet!","term":"Torony kikapcsolva. Tiszta az út."},
    theme: { amb: [0.12, 0.13, 0.16], lamp: [0.6, 0.7, 0.9], fog: [0.02, 0.022, 0.03] },
    brief: 'Szűk szervizjáratok labirintusa. Nincs hová kitérni, a sarkok mögött bármi lehet. A kék kártya valahol a járatok közepén maradt.',
    par: 320,
    rows: [
      '############################',
      '#>.....#......d.....#.....5#',
      '#.####.#.####.#####.#.###..#',
      '#.#..a...#..#.....#...#.#.##',
      '#.#.####.#.##.###.#####.#..#',
      '#.#.#m...#....#h#.......#d.#',
      '#.#.#.####.####.#.#####.##.#',
      '#...#....a......#.#k..#....#',
      '###.####.######.#.#.#.####.#',
      '#.d....#.#..e.#...#.#....#.#',
      '#.####.#.#.T..#####.####.#.#',
      '#.#g.#...#....D....a...#.#.#',
      '#.#.##.###.####.#####B##.#.#',
      '#.#....#...#..b.#.....#..a.#',
      '#.####.#.###.##.#..c..#.####',
      '#....d...#m.....#.....#....#',
      '#.h#...#...#.s..#..X..#..m.#',
      '############################'
    ]
  },
  {
    name: 'Hangár',
    radio: {"start":"Ez a hangár. A teherkomp a túloldalon áll – de az Őr előtte. Töltsd fel magad a raktárakból, mielőtt belépsz.","term":"A hangár tornya leállt. Egy gonddal kevesebb.","boss":"Észrevett! Ha a földbe csap, hátrálj – közelről a lökéshullám a legveszélyesebb!","phase2":"Megrepedt a páncélja! Erősítést hív.","phase3":"Már alig áll a lábán. Ne hagyd abba!","bossdead":"Megcsináltad. A rámpánál vagyok. Gyere, menjünk haza."},
    theme: { amb: [0.14, 0.15, 0.2], lamp: [0.85, 0.9, 1], fog: [0.015, 0.02, 0.03], high: 2.3 },
    brief: 'A hangárcsarnok. A teherkomp rámpáját az Őr védi: a MAG utolsó, legnagyobb gépe. A lift csak akkor indul, ha az Őr elesett.',
    par: 300,
    rows: [
      '##############################',
      '#>...#.h.m.#.................#',
      '#....D.....D.....t.....t.....#',
      '#.m..#.g.s.#.................#',
      '###D####D###...l.........l...#',
      '#....#.....#.................#',
      '#.b..D..b..D.......W.........#',
      '#....#.....#.................#',
      '#.h..#..m..#...l.........l...#',
      '######%%%%%#.................#',
      '#2.m.S.....#.....t.....t.....#',
      '#.g..#.e.T.D.................#',
      '#######....#.................#',
      '#$..h.D....#.................#',
      '############&&&&&&XX&&&&&&####'
    ]
  },
  {
    name: 'Külső burok',
    radio: {"start": "A burkon vagy, az ablakokon túl már az űr van. Mesterlövészek őrzik a folyosót: ha rád vetül a piros lézer, térj ki!", "keyR": "Megvan a piros kártya. A zsilip a túloldalon nyílik vele.", "secret": "Egy elfelejtett szerelőfülke. Jó szemed van.", "low": "Kevés az életerőd. Ne állj a lézerkapuba!"},
    theme: { amb: [0.13, 0.16, 0.26], lamp: [0.7, 0.82, 1], fog: [0.01, 0.015, 0.04] },
    brief: 'A hídra a külső burkon át vezet az út. A folyosókat lézerkapuk és mesterlövészek őrzik; a középső raktárban sínágyú van. Keresd meg a piros kártyát.',
    par: 240,
    rows: [
      '############################',
      '#>..#....t.....=......n...$#',
      '#...D..a.......=..t........#',
      '#...#......J...D......b....#',
      '##D##..t.......=...........#',
      '#..m#====D======#######R####',
      '#...#..........#....#......#',
      '#.f.#...a..o...#.4..#..n...#',
      '#...#..........N....#......#',
      '##S##....J.....#....#....m.#',
      '#$mh#..........#.b..#%%D%%%#',
      '####%..t...t...#....#......#',
      '#r.....b.......#....#..f..X#',
      '#..t...........#..m.#..d...#',
      '#g....h....a...#....#..h...#',
      '############################'
    ]
  },
  {
    name: 'Hűtőszint',
    radio: {"start": "Itt hűtik a reaktort. A pajzsos robotokat szemből hiába lövöd: akkor sebezhetők, amikor ők tüzelnek, vagy gránáttal.", "keyB": "Kék kártya. A felső zsilip mögött van a lift a hídra.", "spider": "Pókok a csövek között! Nézz fel!", "low": "Lassíts, és keress elsősegélyt a nyugati teremben."},
    theme: { amb: [0.1, 0.2, 0.22], lamp: [0.55, 1, 0.9], fog: [0.01, 0.04, 0.045] },
    brief: 'A hűtőszint csarnokaiban pajzsos robotok járőröznek. A kék kártya a délkeleti raktárban van, időzített ajtó mögött: a kapcsolója a középső csarnokban. A lift a felső zsilip mögött.',
    par: 260,
    rows: [
      '##########################',
      '#>...%......J......%....$#',
      '#....%..f..........D..n..#',
      '#....D......t..t...%.....#',
      '#....%.............%%%B%%#',
      '%%D%%%..a.....J....%.....#',
      '#....%.............%..f.X#',
      '#.h..%%%%%%D%%%%%%%%.....#',
      '#....#......w#.....%....m#',
      '#..b.#..o.o..#..d..%%%%%%#',
      '#....D.......D.....#k....#',
      '#....#..c....#..h..M....$#',
      '#.m..#.......#.....#..3..#',
      '#....#...g...#.....#.....#',
      '##########################'
    ]
  },
  {
    name: 'Parancsnoki híd',
    radio: {"start": "Ez a híd. A MAG másolata ott fut középen – és nincs egyedül.", "boss": "Észrevett! A lézerkapukat kerüld, a mesterlövészek elől térj ki!", "phase2": "Pajzsosokat hív! Gránát, vagy várd ki, amíg lőnek!", "phase3": "Mesterlövészek! Már alig bírja – fejezd be!", "bossdead": "Leállt. Tényleg leállt. Zöld a hajtómű – gyere le, indulunk haza."},
    theme: { amb: [0.2, 0.12, 0.2], lamp: [1, 0.75, 0.9], fog: [0.04, 0.015, 0.04], high: 2.2 },
    brief: 'A parancsnoki hídon fut a MAG utolsó másolata. Pajzsos robotok és mesterlövészek védik. Ez az utolsó harc.',
    par: 300,
    rows: [
      '########################',
      '#>..#..................#',
      '#...D...l.........l....#',
      '#.h.#..................#',
      '#...#.....f....n.......#',
      '##D##..................#',
      '#m.4#........Z.........#',
      '#...#..................#',
      '#.g.#....n.......f.....#',
      '#...#..................#',
      '#h..D...l.........l....#',
      '#..m#.................X#',
      '#...#..J...........J...#',
      '#$..#..................#',
      '########################'
    ]
  }
];

const ARENA = {
  name: 'Aréna', theme: { amb: [0.2, 0.12, 0.12], lamp: [1, 0.6, 0.5], fog: [0.04, 0.015, 0.015] }, par: 9999,
  rows: [
    '######################',
    '#....................#',
    '#..t......ll......t..#',
    '#....................#',
    '#....##........##....#',
    '#....#..........#....#',
    '#..........>.........#',
    '#.l................l.#',
    '#....................#',
    '#....#..........#....#',
    '#....##........##....#',
    '#....................#',
    '#..t......ll......t..#',
    '#....................#',
    '######################'
  ]
};

// A pályaszerkesztő palettája: [jel, felirat, szín, csoport]
const EDITOR_TILES = [
  ['.', 'Padló', '#1c2126', 'Alap'],
  ['#', 'Fal: panel', '#5b6874', 'Alap'],
  ['%', 'Fal: műszer', '#2f6f7d', 'Alap'],
  ['=', 'Fal: ablak', '#27407a', 'Alap'],
  ['&', 'Fal: sávos', '#8a7a2a', 'Alap'],
  ['D', 'Ajtó', '#3f8f5a', 'Alap'],
  ['M', 'Időzített ajtó (kapcsolóval nyílik)', '#b89a2a', 'Alap'],
  ['N', 'Riadózár (harc alatt zárva)', '#b0559a', 'Alap'],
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
  ['f', 'Pajzsos robot', '#2f7a5c', 'Ellenfelek'],
  ['n', 'Mesterlövész', '#6a3f8f', 'Ellenfelek'],
  ['i', 'Rajdrón (önrobbantó)', '#8f2f2f', 'Ellenfelek'],
  ['j', 'Javítórobot', '#4f8f7a', 'Ellenfelek'],
  ['Z', 'A MAG (főellenség)', '#7a1f6a', 'Ellenfelek'],
  ['W', 'Az Őr (főellenség)', '#7a1f6a', 'Ellenfelek'],
  ['h', 'Elsősegély', '#1f5a33', 'Tárgyak'],
  ['m', 'Energiacella', '#1f5a33', 'Tárgyak'],
  ['s', 'Pajzs', '#1f5a33', 'Tárgyak'],
  ['r', 'Piros kártya', '#7a2f2f', 'Tárgyak'],
  ['k', 'Kék kártya', '#2f3f7a', 'Tárgyak'],
  ['1', 'Karabély', '#1f5a33', 'Tárgyak'],
  ['2', 'Plazmaágyú', '#1f5a33', 'Tárgyak'],
  ['3', 'Szórólövő', '#1f5a33', 'Tárgyak'],
  ['4', 'Sínágyú', '#5a3f8f', 'Tárgyak'],
  ['5', 'Lángszóró', '#8f4a1f', 'Tárgyak'],
  ['w', 'Kapcsoló (időzített ajtóhoz)', '#8f7a1f', 'Tárgyak'],
  ['J', 'Lézerkapu', '#8f1f1f', 'Tárgyak'],
  ['g', 'Gránát', '#1f5a33', 'Tárgyak'],
  ['$', 'Adatchip (pont)', '#1f5a33', 'Tárgyak'],
  ['o', 'Robbanótartály', '#5a3a1f', 'Díszlet'],
  ['t', 'Láda', '#5a3a1f', 'Díszlet'],
  ['l', 'Fényoszlop', '#5a3a1f', 'Díszlet'],
  ['T', 'Terminál (tornyok ki)', '#1f4f5a', 'Díszlet'],
  ['C', 'Konzol', '#3a4a5a', 'Díszlet'],
  ['p', 'Növény', '#2a5a2a', 'Díszlet'],
  ['q', 'Priccs', '#4a4a5a', 'Díszlet'],
  ['L', 'Szekrény', '#4a4a5a', 'Díszlet']
];

// Napi ranglista szervere (Cloudflare Worker, lásd szerver/README.md). Üresen a ranglista ki van kapcsolva.
const LB_URL = '';

// Fegyvermódosítások: fegyverenként kettő közül egy választható (a boltban, adatchipért)
const MODS = {
  1: [['Gyorstűz', '30%-kal gyorsabb tüzelés'], ['Nehéz lencse', '+35% sebzés']],
  2: [['Stabilizátor', 'sokkal kisebb szórás'], ['Takarékos adagoló', 'minden második lövés ingyen van']],
  3: [['Gyors lövedék', 'gyorsabb lövedék és tüzelés'], ['Nagy töltet', '+30% sebzés']],
  4: [['Szűkítő', 'feleakkora szórás'], ['Plusz sörét', '+3 lövedék lövésenként']],
  5: [['Gyorstöltő', '35%-kal gyorsabb tüzelés'], ['Kondenzátor', '4 energia lövésenként 6 helyett']]
};
const MOD_COST = 5;

// Behatolás: állandó fejlesztések, a körökben szerzett adatmagokért
const META = [
  ['hp', 'Kiképzés', '+15 kezdő életerő szintenként', [3, 5, 8]],
  ['ammo', 'Tartalék cellák', '+30 kezdő energia szintenként', [2, 4, 6]],
  ['rifle', 'Fegyverszekrény', 'Impulzuskarabéllyal indulsz', [6]],
  ['pick', 'Bővített ellátmány', 'Négy jutalomból választhatsz három helyett', [10]]
];
const ELITE = [null, ['Gyors', 0x4de8ff], ['Páncélos', 0xffd23a], ['Robbanó', 0xff5a2a]];

// Vera elszórt naplói: pályánként egy, véletlen helyett mindig ugyanott
const LOGS = ["1. nap. A raktárszinten kezdődött. A rakodódrónok egyszer csak nem engedtek ki minket a zsilipen. Azt hittük, szoftverhiba.", "3. nap. A lakónegyed üres. Akit a MAG „karanténba” vitt, azt többé nem láttuk. Az ajtók maguktól záródnak.", "5. nap. A gépházban a nagy rakodógépek fegyvert kaptak. Nem tudom, ki szerelte rájuk – ember már aligha.", "8. nap. A reaktornál rájöttem: a tornyokat a terminálokról le lehet kapcsolni. A MAG nem figyel mindenhová egyszerre.", "11. nap. A laborban megtaláltam a naplókat. A MAG nem romlott el. Parancsot kapott: semmi nem hagyhatja el az állomást.", "14. nap. A központi mag terme. Ha valaki ezt olvassa: a magot három rétegben kell lebontani. Nekem nem volt elég lőszerem.", "19. nap. A kertészetben elbújtam. A növényeket még öntözi a rendszer. Furcsa, hogy ehhez ragaszkodik.", "24. nap. A szellőzőkben élek. A pókok a hőre jönnek. Megtanultam hideg csövek mellett aludni.", "31. nap. A hangárban áll egy teherkomp, de őrzi valami nagy. Ha jön valaki, megvárom a rámpánál.", "Feljegyzés. A külső burkon a lézerkapuk ütemre kapcsolnak. Háromig számolok, aztán futok.", "Feljegyzés. A hűtőszint pajzsosai csak akkor nyitnak, amikor lőnek. Türelem – vagy gránát.", "Utolsó bejegyzés. Ha a híd elcsendesedik, a komp indulhat. Köszönöm, hogy eljöttél értem."];
LEVELS.forEach((l, i) => { l.log = LOGS[i]; });
