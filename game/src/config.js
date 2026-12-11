// Every tuning number, name and colour in one place. The map is a fixed
// 60x28 tile grid; the renderer scales it to the window, so no rule below
// depends on the screen size. All names are original to this game.
export const COLS = 60;
export const ROWS = 28;
export const TILE = 16;

export const PLAYER = {
  hp: 20,
  attack: 3,
  flares: 3,
  stamina: 10,
  staminaRegen: 1,
  moveCost: 1,
  attackCost: 2,
  braceRestore: 2,
  waitRestore: 3,
  torchCost: 1,
  torchPush: 3,
  fallDamage: 6,
};

// Tile glyphs. '#' wall, '.' floor, ',' scree, '~' snowdrift (blocks sight),
// '^' ice (slides you on), ' ' chasm (needs rope), '=' bridge, '░' crumbling
// ledge, 'X' avalanche rubble, '<' base camp, '?' cairn (the true clue),
// '*' gear, '+' waybread, '!' quest target.
export const TILES = {
  WALL: '#',
  FLOOR: '.',
  SCREE: ',',
  SNOW: '~',
  ICE: '^',
  CHASM: ' ',
  BRIDGE: '=',
  CRUMBLE: '░',
  RUBBLE: 'X',
  CAMP: '<',
  CAIRN: '?',
  GEAR: '*',
  BREAD: '+',
  QUEST: '!',
};

export const REGION_NAMES = [
  'Base Camp', "Shepherd's Stair", "Goat's Shelf",
  'The Tarn', 'Old Hut Hollow', 'Windcut Col',
  'The White Throat', 'Crumbling Ledge', 'The Summit',
];

export const QUESTS = {
  relic: {
    key: 'relic',
    name: 'Recover the Relic',
    targetName: 'the Sunken Relic',
    gear: 'rope',
    gearName: 'Climbing Rope',
    gearVerb: 'cross the black chasm',
    hazardName: 'black chasm',
    brief: 'Bring the Sunken Relic back down to Base Camp.',
  },
  curse: {
    key: 'curse',
    name: 'Break the Curse',
    targetName: 'the Cursed Shrine',
    gear: 'torch',
    gearName: 'Storm Lantern',
    gearVerb: 'burn the shrine clean',
    hazardName: 'gloom',
    brief: 'Burn the Cursed Shrine clean, then come home.',
  },
  beast: {
    key: 'beast',
    name: 'Drive Out the Beast',
    targetName: 'the Summit Beast',
    gear: 'crampons',
    gearName: 'Crampons',
    gearVerb: 'stand on the ice field',
    hazardName: 'ice field',
    brief: 'Drive the Summit Beast from its lair, then come home.',
  },
};

export const GEAR_REGIONS = [4, 5, 6]; // gear waits in one of these (1-based)

export const BEASTS = {
  cat: { glyph: 'c', name: 'crag-cat', hp: 6, dmg: 1, aggro: 6, xp: 1 },
  wraith: { glyph: 'w', name: 'snow-wraith', hp: 6, dmg: 2, aggro: 6, xp: 1 },
  goat: { glyph: 'g', name: 'stone-goat', hp: 9, dmg: 2, aggro: 5, xp: 1 },
  summit: { glyph: 'B', name: 'Summit Beast', hp: 10, dmg: 2, aggro: 8, xp: 1 },
};

export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161c26',
  panelEdge: '#2c3648',
  text: '#e8e4d8',
  muted: '#9aa3b2',
  dim: '#6b7484',
  accent: '#f2c94c',
  hp: '#e5534b',
  stamina: '#4fc3f7',
  player: '#ffd23f',
  wall: '#4a5568',
  floor: '#232a38',
  scree: '#5a4a35',
  snow: '#cdd6e4',
  ice: '#7fd4e8',
  chasm: '#05070a',
  bridge: '#8a6d3b',
  crumble: '#b08954',
  rubble: '#3a3f4a',
  camp: '#7ee787',
  cairn: '#f2c94c',
  gear: '#ff9f43',
  bread: '#7ee787',
  quest: '#ff6b9d',
  cat: '#e8a33d',
  wraith: '#b8c7e0',
  goat: '#a89a7a',
  summit: '#ff5c5c',
  log: '#c9d1d9',
};

export const FONT = '"IBM Plex Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace';
export const BEST_KEY = 'when-mountain-calls.best';
