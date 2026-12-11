// Seeded generation of the mountain pass: nine connected regions, the quest,
// the true clue, the gear that gates the far regions, and the beasts.
// Everything here is deterministic in the seed; no Math.random, no Date.
import { COLS, ROWS, TILES, REGION_NAMES, QUESTS, GEAR_REGIONS, BEASTS } from './config.js';
import { createRandom, int, pick, shuffle } from './random.js';

const CELL_W = 20;
const CELL_H = 9;

/** Region index (0-8) for a tile, or -1 outside the grid. */
export function regionAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return -1;
  const col = Math.min(2, Math.floor(x / CELL_W));
  const row = Math.min(2, Math.floor(y / CELL_H));
  return row * 3 + col;
}

function neighbours(id) {
  const out = [];
  const r = Math.floor(id / 3);
  const c = id % 3;
  if (c > 0) out.push(id - 1);
  if (c < 2) out.push(id + 1);
  if (r > 0) out.push(id - 3);
  if (r < 2) out.push(id + 3);
  return out;
}

/** A random spanning tree over the 9 regions, plus two extra links, so the
 *  pass is always connected but never the same shape twice. */
function regionLinks(random) {
  const seen = new Set([0]);
  const links = [];
  const frontier = [...neighbours(0)];
  while (frontier.length > 0) {
    const id = frontier.splice(int(random, frontier.length), 1)[0];
    if (seen.has(id)) continue;
    const done = neighbours(id).filter((n) => seen.has(n));
    links.push([pick(random, done), id]);
    seen.add(id);
    for (const n of neighbours(id)) if (!seen.has(n)) frontier.push(n);
  }
  // Two extra links: a shortcut and a loop, so the return journey has options.
  const all = [];
  for (let i = 0; i < 9; i += 1) {
    for (const n of neighbours(i)) if (n > i) all.push([i, n]);
  }
  shuffle(random, all);
  for (const [a, b] of all) {
    if (links.length >= 10) break;
    if (!links.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) links.push([a, b]);
  }
  return links;
}

function carveCorridor(grid, x0, y0, x1, y1, corridorTiles) {
  let x = x0;
  let y = y0;
  const stepX = (a, b) => (a < b ? 1 : -1);
  while (x !== x1) {
    grid[y][x] = TILES.FLOOR;
    corridorTiles.push([x, y]);
    x += stepX(x, x1);
  }
  while (y !== y1) {
    grid[y][x] = TILES.FLOOR;
    corridorTiles.push([x, y]);
    y += stepX(y, y1);
  }
  grid[y][x] = TILES.FLOOR;
  corridorTiles.push([x, y]);
}

function scatter(random, grid, tile, count, regions, forbid) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 40) {
    guard += 1;
    const x = int(random, COLS - 2) + 1;
    const y = int(random, ROWS - 2) + 1;
    if (grid[y][x] !== TILES.FLOOR) continue;
    if (regions && !regions.includes(regionAt(x, y))) continue;
    if (forbid && forbid(x, y)) continue;
    grid[y][x] = tile;
    placed += 1;
  }
  return placed;
}

/**
 * Generate the whole pass for `seed`. Returns the tile grid, the regions,
 * the quest, the clue, and the starting placements. The grid is an array of
 * rows; each row is an array of single-character tile glyphs.
 */
export function generatePass(seed) {
  const random = createRandom(seed);
  const grid = [];
  for (let y = 0; y < ROWS; y += 1) grid.push(new Array(COLS).fill(TILES.WALL));

  // One room per region, carved inside its cell with a random inset.
  const regions = [];
  for (let id = 0; id < 9; id += 1) {
    const col = id % 3;
    const row = Math.floor(id / 3);
    const ox = col * CELL_W;
    const oy = row * CELL_H;
    const ix = 2 + int(random, 3);
    const iy = 2 + int(random, 2);
    const w = CELL_W - ix - (2 + int(random, 3));
    const h = CELL_H - iy - (1 + int(random, 2));
    const x0 = ox + ix;
    const y0 = oy + iy;
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) grid[y][x] = TILES.FLOOR;
    }
    regions.push({
      id, name: REGION_NAMES[id], x: x0, y: y0, w, h,
      cx: x0 + Math.floor(w / 2), cy: y0 + Math.floor(h / 2),
    });
  }

  // Corridors along the spanning tree (+2 links) join the rooms.
  const links = regionLinks(random);
  const corridorTiles = [];
  for (const [a, b] of links) {
    carveCorridor(grid, regions[a].cx, regions[a].cy, regions[b].cx, regions[b].cy, corridorTiles);
  }

  // The quest: one per seed, always the same three kinds.
  const questKey = ['relic', 'curse', 'beast'][seed % 3];
  const quest = QUESTS[questKey];
  const gearRegion = pick(random, GEAR_REGIONS); // 1-based region id + 1
  const gearRoom = regions[gearRegion - 1];

  // Terrain: scree and snowdrifts everywhere; ice thick in the far regions
  // for the beast quest; a few crumbling ledges on narrow corridor stretches.
  scatter(random, grid, TILES.SCREE, 26, null, (x, y) => regionAt(x, y) === 0);
  scatter(random, grid, TILES.SNOW, 18, null, (x, y) => regionAt(x, y) === 0);
  if (questKey === 'beast') scatter(random, grid, TILES.ICE, 22, [7, 8]);
  else scatter(random, grid, TILES.ICE, 8, [6, 7, 8]);
  let crumbles = 0;
  let guard = 0;
  while (crumbles < 4 && guard < 400) {
    guard += 1;
    const [x, y] = corridorTiles[int(random, corridorTiles.length)];
    if (grid[y][x] !== TILES.FLOOR) continue;
    if (regionAt(x, y) === 0 || regionAt(x, y) === 8) continue;
    // Never two crumbling tiles side by side: the count is per creature,
    // so a pair in a one-wide corridor would collapse under anyone
    // crossing, with no way through.
    if (grid[y - 1][x] === TILES.CRUMBLE || grid[y + 1][x] === TILES.CRUMBLE
      || grid[y][x - 1] === TILES.CRUMBLE || grid[y][x + 1] === TILES.CRUMBLE) continue;
    grid[y][x] = TILES.CRUMBLE;
    crumbles += 1;
  }
  return {
    grid, regions, links, quest, questKey, gearRegion, gearRoom,
    corridorTiles, random,
  };
}

function roomFloor(random, grid, region, avoid) {
  let guard = 0;
  while (guard < 200) {
    guard += 1;
    const x = region.x + int(random, region.w);
    const y = region.y + int(random, region.h);
    if (grid[y][x] !== TILES.FLOOR) continue;
    if (avoid && avoid(x, y)) continue;
    return [x, y];
  }
  return [region.cx, region.cy];
}

function placeBeast(random, grid, region, kind, forbid) {
  const [x, y] = roomFloor(random, grid, region, forbid);
  const def = BEASTS[kind];
  return { kind, glyph: def.glyph, name: def.name, hp: def.hp, dmg: def.dmg, aggro: def.aggro, x, y, moved: false, crumbleTurns: 0 };
}

/**
 * Place the camp, cairn, gear, quest target, beasts and waybread on a
 * generated pass, and build the true clue. Mutates `pass.grid`.
 * Returns the placements the world needs to start.
 */
export function placeContents(pass) {
  const { grid, regions, quest, questKey, gearRegion } = pass;
  const random = pass.random;
  const summit = regions[8];
  const camp = [regions[0].cx, regions[0].cy];
  grid[camp[1]][camp[0]] = TILES.CAMP;

  // The cairn in region 2 carries the one true clue.
  const cairn = roomFloor(random, grid, regions[1], (x, y) => x === camp[0] && y === camp[1]);
  grid[cairn[1]][cairn[0]] = TILES.CAIRN;
  const gearRoom = regions[gearRegion - 1];
  const clue = `CAIRN: "${quest.targetName} waits in The Summit (region 9). A ${quest.gearName} lies in ${gearRoom.name} (region ${gearRegion}) — without it you cannot ${quest.gearVerb}. Trust this stone, not the wind."`;

  // The gear itself, in its named region.
  const gear = roomFloor(random, grid, gearRoom);
  grid[gear[1]][gear[0]] = TILES.GEAR;

  // The quest target in the summit room.
  let questPos = null;
  if (questKey === 'relic') {
    // A band of black chasm splits the summit room: only a rope crosses it.
    const bandX = summit.x + Math.floor(summit.w * 0.6);
    for (let y = summit.y; y < summit.y + summit.h; y += 1) grid[y][bandX] = TILES.CHASM;
    questPos = [summit.x + summit.w - 1, summit.y + Math.floor(summit.h / 2)];
    grid[questPos[1]][questPos[0]] = TILES.QUEST;
  } else if (questKey === 'curse') {
    questPos = [summit.x + summit.w - 1, summit.y + Math.floor(summit.h / 2)];
    grid[questPos[1]][questPos[0]] = TILES.QUEST;
    pass.darkRegion = 8; // the summit room is gloom without a lantern
  }

  // Beasts: one in each near region, two in the far ones; the summit beast
  // for its quest. Fewer teeth on the lower slopes keeps the climb fair.
  const beasts = [];
  const forbidSpecial = (x, y) => {
    const t = grid[y][x];
    return t !== TILES.FLOOR;
  };
  for (let id = 1; id < 9; id += 1) {
    const kinds = ['cat', 'wraith', 'goat'];
    // One on the lower slopes, two in the high passes, one alone in the
    // summit room — the last climb is a duel, not a pack.
    const count = id < 5 ? 1 : id < 8 ? 2 : 1;
    for (let n = 0; n < count; n += 1) {
      const kind = pick(random, kinds);
      beasts.push(placeBeast(random, grid, regions[id], kind, forbidSpecial));
    }
  }
  let summitBeast = null;
  if (questKey === 'beast') {
    summitBeast = placeBeast(random, grid, summit, 'summit', forbidSpecial);
    beasts.push(summitBeast);
  }

  // Waybread: a little healing, tucked in six mid regions.
  const breads = [];
  for (const id of [1, 2, 3, 4, 5, 6]) {
    const [x, y] = roomFloor(random, grid, regions[id], forbidSpecial);
    grid[y][x] = TILES.BREAD;
    breads.push([x, y]);
  }

  return { camp, cairn, clue, gear, questPos, beasts, summitBeast, breads };
}
