// Istenek Ostroma – játékadatok (egységek, épületek, korok, pantheonok)
export const TS = 32, MW = 72, MH = 72;

export const RES = ['food', 'wood', 'stone', 'gold', 'favor'];
export const RES_NAME = { food: 'Élelem', wood: 'Fa', stone: 'Kő', gold: 'Arany', favor: 'Kegy' };
// nyersanyag-mező típusok: 1 fa, 2 kő, 3 arany, 4 bogyó
export const RES_OF = [null, 'wood', 'stone', 'gold', 'food', 'food'];
export const RES_TILE_NAME = [null, 'Erdő', 'Kőbánya', 'Aranyér', 'Bogyóbokor', 'Elejtett vad'];

export const AGES = [
  { name: 'Bronzkor', cost: { food: 250 }, time: 25 },
  { name: 'Vaskor', cost: { food: 400, gold: 150 }, time: 35 },
  { name: 'Lovagkor', cost: { food: 800, gold: 450, stone: 150 }, time: 50 },
  { name: 'Lőpor kora', cost: { food: 1200, gold: 800, stone: 300 }, time: 60 },
];
// az első kor sorszáma -1: így a korábbi korok sorszáma (0..3) változatlan
AGES[-1] = { name: 'Őskor' };

export const PANTH = {
  greek: {
    name: 'Görög', god: 'Zeusz', hero: 'herakles', myth: ['minotaur', 'cyclops'], power: 'lightning',
    bonus: 'A kiképzés 15%-kal gyorsabb.',
    pal: { stone: '#e4dfd0', dark: '#b3ad9b', roof: '#c4603a', trim: '#f4f1e6' },
  },
  norse: {
    name: 'Északi', god: 'Odin', hero: 'sigurd', myth: ['troll', 'jotun'], power: 'freeze',
    bonus: 'A közelharcosok 10%-kal nagyobbat sebeznek.',
    pal: { stone: '#8f7150', dark: '#5f4a33', roof: '#40503f', trim: '#c9b28a' },
  },
  egypt: {
    name: 'Egyiptomi', god: 'Ré', hero: 'pharaoh', myth: ['anubite', 'sphinx'], power: 'bless',
    bonus: 'Az épületek és falak 20%-kal szívósabbak.',
    pal: { stone: '#dcc07a', dark: '#b3964f', roof: '#2f8f8a', trim: '#f0dfae' },
  },
};

export const POWERS = {
  lightning: { name: 'Villámcsapás', cost: 80, cd: 60, r: 2.2, age: 0, desc: 'Zeusz villáma: hatalmas sebzés kis területen.' },
  freeze: { name: 'Fimbultél', cost: 80, cd: 60, r: 3.6, age: 0, desc: 'Odin fagya: 8 másodpercre megdermeszti az ellenséget.' },
  bless: { name: 'Ré áldása', cost: 80, cd: 60, r: 3.6, age: 0, desc: 'Gyógyítja a sajátjaidat, és 15 másodpercig +50% sebzést ad.' },
  quake: { name: 'Földrengés', cost: 200, cd: 150, r: 4, age: 3, desc: 'Romba dönti a falakat és épületeket a területen. (Lőpor kora)' },
};

// cls: vil, inf, arch, cav, siege, myth, hero
export const UNITS = {
  villager: { name: 'Munkás', cls: 'vil', hp: 40, atk: 3, cd: 1.5, spd: 2.3, cost: { food: 50 }, pop: 1, time: 11, age: -1, bonus: { wild: 6 }, desc: 'Nyersanyagot gyűjt, vadászik, javít.' },
  club: { name: 'Bunkós', cls: 'inf', hp: 45, atk: 5, cd: 1.2, spd: 2.3, cost: { food: 40 }, pop: 1, time: 9, age: -1, bonus: { wild: 2 }, desc: 'Az őskor harcosa: olcsó, de gyenge.' },
  sling: { name: 'Parittyás', cls: 'arch', hp: 30, atk: 4, rng: 4, cd: 1.6, spd: 2.3, cost: { food: 30, stone: 10 }, pop: 1, time: 10, age: -1, pk: 'bullet', pspd: 11, bonus: { wild: 2 }, desc: 'Követ hajít a távolból.' },
  spear: { name: 'Lándzsás', cls: 'inf', hp: 60, atk: 7, cd: 1.2, spd: 2.3, cost: { food: 40, wood: 20 }, pop: 1, time: 10, age: 0, bonus: { cav: 2.5 }, desc: 'Olcsó gyalogos, lovasság ellen erős.' },
  archer: { name: 'Íjász', cls: 'arch', hp: 40, atk: 6, rng: 5, cd: 1.5, spd: 2.3, cost: { wood: 40, gold: 20 }, pop: 1, time: 12, age: 0, pk: 'arrow', desc: 'Távolsági egység, fal mögül is lő.' },
  sword: { name: 'Kardforgató', cls: 'inf', hp: 95, atk: 12, cd: 1.2, spd: 2.2, cost: { food: 60, gold: 30 }, pop: 1, time: 14, age: 1, desc: 'Szívós közelharcos.' },
  knight: { name: 'Lovag', cls: 'cav', hp: 160, atk: 16, cd: 1.3, spd: 3.5, cost: { food: 90, gold: 70 }, pop: 2, time: 18, age: 2, bonus: { arch: 1.5, siege: 1.5 }, r: 0.36, desc: 'Gyors nehézlovas, íjászok és ostromgépek réme.' },
  musket: { name: 'Muskétás', cls: 'arch', hp: 55, atk: 26, rng: 6, cd: 2.6, spd: 2.1, cost: { food: 60, gold: 80 }, pop: 1, time: 18, age: 3, pk: 'bullet', pspd: 26, desc: 'Lassan tölt, de nagyot lő.' },
  ram: { name: 'Faltörő kos', cls: 'siege', hp: 400, atk: 90, cd: 2.5, spd: 1.5, cost: { wood: 150, gold: 50 }, pop: 3, time: 24, age: 1, onlyBld: true, vsBld: 1, resistRanged: 0.15, r: 0.5, desc: 'Csak épületet támad. A nyilak alig ártanak neki.' },
  catapult: { name: 'Katapult', cls: 'siege', hp: 120, atk: 55, rng: 8, cd: 5, spd: 1.2, cost: { wood: 180, gold: 120 }, pop: 3, time: 28, age: 2, splash: 1.3, vsBld: 1.6, vsUnit: 0.6, pk: 'rock', pspd: 7, r: 0.5, desc: 'Messziről zúzza a falat, területre sebez.' },
  stower: { name: 'Ostromtorony', cls: 'siege', hp: 520, atk: 11, rng: 7.5, cd: 0.8, spd: 1.0, cost: { wood: 220, gold: 80 }, pop: 3, time: 26, age: 1, pk: 'arrow', resistRanged: 0.3, r: 0.55, desc: 'Guruló torony íjászokkal: lelövi a védőket a falról. A nyilak alig ártanak neki.' },
  cannon: { name: 'Ágyú', cls: 'siege', hp: 150, atk: 130, rng: 9, cd: 6, spd: 1.2, cost: { wood: 150, gold: 250 }, pop: 3, time: 32, age: 3, splash: 1, vsBld: 2, vsUnit: 0.6, pk: 'ball', pspd: 16, r: 0.5, desc: 'A lőpor korának falrombolója.' },
  // vadon élő állatok (a 2-es „játékos” a természet)
  deer: { name: 'Szarvas', cls: 'wild', wild: 'prey', hp: 35, atk: 0, cd: 2, spd: 2.5, pop: 0, age: -1, meat: 150, r: 0.3, desc: 'Félénk vad: 150 élelem.' },
  boar: { name: 'Vaddisznó', cls: 'wild', wild: 'giant', hp: 110, atk: 9, cd: 1.4, spd: 2.3, pop: 0, age: -1, meat: 250, r: 0.34, desc: 'Visszatámad, ha bántják: 250 élelem.' },
  mammoth: { name: 'Mamut', cls: 'wild', wild: 'giant', hp: 360, atk: 13, cd: 1.7, spd: 1.6, pop: 0, age: -1, meat: 500, vsBld: 0.3, r: 0.7, desc: 'Hatalmas és veszélyes, de 500 élelmet ad. Csapatban vadássz rá!' },
  wolf: { name: 'Farkas', cls: 'wild', wild: 'pred', hp: 55, atk: 7, cd: 1.1, spd: 3.0, pop: 0, age: -1, r: 0.3, desc: 'Ragadozó: megtámadja, aki a közelébe megy.' },
  // hősök
  herakles: { name: 'Héraklész', cls: 'hero', hp: 650, atk: 30, cd: 1.1, spd: 2.7, pop: 0, age: -1, bonus: { myth: 2 }, vsBld: 0.6, regen: 4, r: 0.36, desc: 'Félisten: magától gyógyul, épületeket is zúz.' },
  sigurd: { name: 'Sigurd', cls: 'hero', hp: 520, atk: 40, cd: 1.0, spd: 2.9, pop: 0, age: -1, bonus: { myth: 3 }, vsBld: 0.4, regen: 1.5, r: 0.36, desc: 'A sárkányölő: mitikus lények ellen háromszoros sebzés.' },
  pharaoh: { name: 'Menész fáraó', cls: 'hero', hp: 480, atk: 22, rng: 4.5, cd: 1.3, spd: 2.5, pop: 0, age: -1, bonus: { myth: 2 }, heal: 5, regen: 1.5, pk: 'sun', r: 0.36, desc: 'Napsugárral támad, és gyógyítja a közeli sajátokat.' },
  // mitikus lények
  minotaur: { name: 'Minótaurusz', cls: 'myth', hp: 280, atk: 24, cd: 1.3, spd: 2.5, cost: { food: 60, favor: 60 }, pop: 2, time: 18, age: 1, r: 0.4, desc: 'Vad közelharcos a labirintusból.' },
  cyclops: { name: 'Küklopsz', cls: 'myth', hp: 560, atk: 42, cd: 1.8, spd: 1.9, cost: { gold: 80, favor: 140 }, pop: 4, time: 28, age: 2, vsBld: 1.2, r: 0.5, desc: 'Óriás, ököllel dönt falat.' },
  troll: { name: 'Troll', cls: 'myth', hp: 240, atk: 18, rng: 4, cd: 1.8, spd: 2.2, cost: { food: 60, favor: 60 }, pop: 2, time: 18, age: 1, pk: 'rock', pspd: 9, r: 0.4, desc: 'Sziklát hajít a távolból.' },
  jotun: { name: 'Jégóriás', cls: 'myth', hp: 600, atk: 34, cd: 1.7, spd: 1.9, cost: { gold: 80, favor: 140 }, pop: 4, time: 28, age: 2, vsBld: 0.9, slow: true, r: 0.5, desc: 'Ütése lelassítja az áldozatot.' },
  anubite: { name: 'Anubisz-őr', cls: 'myth', hp: 210, atk: 24, cd: 1.1, spd: 3.3, cost: { food: 60, favor: 60 }, pop: 2, time: 18, age: 1, r: 0.36, desc: 'Villámgyors sakálfejű harcos.' },
  sphinx: { name: 'Szfinx', cls: 'myth', hp: 500, atk: 30, cd: 1.5, spd: 2.4, cost: { gold: 80, favor: 140 }, pop: 4, time: 28, age: 2, splash: 1.1, vsBld: 0.8, r: 0.5, desc: 'Karmai egyszerre több ellenfelet érnek.' },
};

export const BLDS = {
  keep: { name: 'Citadella', w: 3, h: 3, hp: 4000, time: 1, age: -1, drop: true, atk: 12, rng: 7, cd: 1.2, pk: 'arrow', train: ['villager'], desc: 'A birodalmad szíve. Ha elesik, vesztettél.' },
  house: { name: 'Ház', w: 2, h: 2, hp: 300, cost: { wood: 40 }, time: 8, age: -1, desc: '+5 népességhely.' },
  farm: { name: 'Farm', w: 2, h: 2, hp: 200, cost: { wood: 60 }, time: 8, age: 0, desc: 'Kimeríthetetlen élelem, egy munkásnak.' },
  store: { name: 'Raktár', w: 2, h: 2, hp: 400, cost: { wood: 80 }, time: 10, age: -1, drop: true, desc: 'Ide is leadhatók a nyersanyagok.' },
  barracks: { name: 'Laktanya', w: 3, h: 3, hp: 900, cost: { wood: 150 }, time: 18, age: -1, train: ['club', 'sling', 'spear', 'archer', 'sword', 'knight', 'musket'], desc: 'Katonákat képez.' },
  temple: { name: 'Szentély', w: 3, h: 3, hp: 800, cost: { wood: 100, stone: 80 }, time: 22, age: 0, favor: 0.5, max: 3, train: [], desc: 'Kegyet termel, mitikus lényeket idéz. (Legfeljebb 3)' },
  workshop: { name: 'Ostromműhely', w: 3, h: 3, hp: 800, cost: { wood: 200, gold: 80 }, time: 22, age: 1, train: ['ram', 'stower', 'catapult', 'cannon'], desc: 'Ostromgépeket épít. (Vaskor)' },
  tower: { name: 'Őrtorony', w: 2, h: 2, hp: 650, cost: { wood: 60, stone: 90 }, time: 14, age: 0, atk: 9, rng: 7.5, cd: 1.2, pk: 'arrow', desc: 'Nyilaz minden közeledő ellenségre.' },
  pal: { name: 'Paliszád', w: 1, h: 1, hp: 220, cost: { wood: 6 }, time: 2, age: -1, wall: true, desc: 'Olcsó fafal. Húzd az egeret a vonalhoz.' },
  swall: { name: 'Kőfal', w: 1, h: 1, hp: 680, cost: { stone: 10 }, time: 3, age: 1, wall: true, desc: 'Erős kőfal. (Vaskor)' },
  gate: { name: 'Kapu', w: 1, h: 1, hp: 520, cost: { wood: 30, stone: 20 }, time: 4, age: -1, wall: true, gate: true, desc: 'A sajátjaid átjárnak rajta, az ellenség nem.' },
  mill: { name: 'Malom', w: 2, h: 2, hp: 350, cost: { wood: 110 }, time: 12, age: 0, max: 1, drop: true, desc: 'A farmok 30%-kal gyorsabban teremnek, és ide is leadható a termés.' },
  tavern: { name: 'Fogadó', w: 2, h: 2, hp: 450, cost: { wood: 100, gold: 60 }, time: 14, age: 1, max: 1, desc: 'A közelében pihenő egységek gyógyulnak. (Vaskor)' },
  smith: { name: 'Kovácsműhely', w: 2, h: 2, hp: 600, cost: { wood: 120, stone: 40 }, time: 16, age: 0, research: true, max: 1, desc: 'Fejlesztések: élesebb fegyver, erősebb páncél, kőművesség. Koronként egy-egy újabb szint.' },
  trap: { name: 'Karócsapda', w: 1, h: 1, hp: 1, cost: { wood: 25 }, time: 0.1, age: -1, trap: true, dmg: 70, desc: 'Rejtett csapda: 70 sebzés az első ellenségnek, aki rálép.' },
};

export const UPS = {
  atk: { name: 'Élesebb fegyverek', desc: 'Minden egységed 12%-kal többet sebez szintenként.', cost: l => ({ food: 80 * l, gold: 60 * l }) },
  arm: { name: 'Erősebb páncél', desc: 'Egységeid 10%-kal kevesebb sebzést kapnak szintenként.', cost: l => ({ food: 60 * l, gold: 80 * l }) },
  wall: { name: 'Kőművesség', desc: 'Épületeid és falaid 12%-kal kevesebb sebzést kapnak szintenként.', cost: l => ({ wood: 80 * l, stone: 80 * l }) },
};
export const BUILD_MENU = ['house', 'farm', 'store', 'barracks', 'tower', 'pal', 'swall', 'gate', 'workshop', 'temple', 'smith', 'trap', 'mill', 'tavern'];

export const DIFF = {
  easy: { name: 'Könnyű', trickle: 0.6, army: 0.6, first: 420, every: 180, ageAt: [200, 320, 640, 1000] },
  normal: { name: 'Normál', trickle: 1.0, army: 0.85, first: 300, every: 150, ageAt: [140, 240, 500, 800] },
  hard: { name: 'Nehéz', trickle: 1.6, army: 1.15, first: 210, every: 110, ageAt: [100, 170, 380, 620] },
};
