// The game state and one turn at a time: movement, pickups, the quest, the
// avalanche that changes the pass on the way back, and how a run ends.
// No drawing and no DOM here — the same code runs in the browser and in
// Node tests.
import { TILES, PLAYER, QUESTS } from './config.js';
import { createRandom } from './random.js';
import { generatePass, placeContents, regionAt } from './pass.js';
import { beastAct, canEnter, crumbleStep, hasGear, playerAttack, tileCost, useTorch } from './encounter.js';

const DIRS = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
};

/** Build a fresh run for a seed. */
export function createWorld(seed) {
  const pass = generatePass(seed);
  const placed = placeContents(pass);
  const grid = pass.grid;
  const world = {
    seed,
    grid,
    regions: pass.regions,
    links: pass.links,
    quest: pass.quest,
    questKey: pass.questKey,
    gearRegion: pass.gearRegion,
    darkRegion: pass.darkRegion ?? -1,
    camp: placed.camp,
    cairn: placed.cairn,
    clue: placed.clue,
    gearPos: placed.gear,
    questPos: placed.questPos,
    beasts: placed.beasts,
    summitBeast: placed.summitBeast,
    random: createRandom((seed ^ 0x9e3779b9) >>> 0),
    player: {
      x: placed.camp[0], y: placed.camp[1],
      hp: PLAYER.hp, stamina: PLAYER.stamina,
      gear: [], flares: PLAYER.flares,
      braced: false, crumbleTurns: 0,
    },
    turns: 0,
    kills: 0,
    visited: new Set([0]),
    questDone: false,
    clueRead: false,
    passChanged: false,
    over: false,
    outcome: null,
    cause: null,
    lastHitBy: null,
    log: [`Seed ${seed} — ${pass.quest.name}. ${pass.quest.brief}`],
  };
  return world;
}

/** The avalanche: the pass changes behind you once the quest is done. A
 *  rockfall blocks a mid-region room, a new meltwater cut opens between two
 *  regions that had no direct link, snowdrifts shift, and beasts move. */
export function applyReturnChange(world) {
  const random = world.random;
  const grid = world.grid;
  // Rockfall: a block of rubble across a mid-region room.
  const rockRegion = world.regions[4];
  const rx = rockRegion.x + 1 + Math.floor(random() * Math.max(1, rockRegion.w - 4));
  const ry = rockRegion.y + 1 + Math.floor(random() * Math.max(1, rockRegion.h - 3));
  for (let y = ry; y < Math.min(ry + 2, rockRegion.y + rockRegion.h); y += 1) {
    for (let x = rx; x < Math.min(rx + 3, rockRegion.x + rockRegion.w); x += 1) {
      if (grid[y][x] === TILES.FLOOR || grid[y][x] === TILES.SCREE) grid[y][x] = TILES.RUBBLE;
    }
  }
  // A new cut: join two neighbouring regions that had no direct link.
  const linked = new Set(world.links.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  const candidates = [];
  for (let id = 0; id < 9; id += 1) {
    for (const n of [id + 1, id + 3]) {
      if (n > 8) continue;
      if ((id % 3 === 2 && n === id + 1)) continue;
      const key = `${Math.min(id, n)}-${Math.max(id, n)}`;
      if (!linked.has(key)) candidates.push([id, n]);
    }
  }
  if (candidates.length > 0) {
    const [a, b] = candidates[Math.floor(random() * candidates.length)];
    const A = world.regions[a];
    const B = world.regions[b];
    let x = A.cx;
    let y = A.cy;
    while (x !== B.cx) {
      if (grid[y][x] === TILES.WALL) grid[y][x] = TILES.FLOOR;
      x += x < B.cx ? 1 : -1;
    }
    while (y !== B.cy) {
      if (grid[y][x] === TILES.WALL) grid[y][x] = TILES.FLOOR;
      y += y < B.cy ? 1 : -1;
    }
    world.links.push([a, b]);
  }
  // Snowdrifts shift and beasts stir into new ground.
  let placed = 0;
  let guard = 0;
  while (placed < 6 && guard < 300) {
    guard += 1;
    const x = 1 + Math.floor(random() * (grid[0].length - 2));
    const y = 1 + Math.floor(random() * (grid.length - 2));
    if (grid[y][x] === TILES.FLOOR) {
      grid[y][x] = TILES.SNOW;
      placed += 1;
    }
  }
  for (const beast of world.beasts) {
    if (beast.hp <= 0 || beast.kind === 'summit') continue;
    if (random() < 0.5) continue;
    const region = world.regions[1 + Math.floor(random() * 8)];
    let guard2 = 0;
    while (guard2 < 60) {
      guard2 += 1;
      const x = region.x + Math.floor(random() * region.w);
      const y = region.y + Math.floor(random() * region.h);
      if (grid[y][x] === TILES.FLOOR) {
        beast.x = x;
        beast.y = y;
        break;
      }
    }
  }
  world.passChanged = true;
  world.log.push('An avalanche thunders behind you — rockfall blocks the old way, a meltwater cut opens somewhere new. The pass has changed!');
}

function beastAt(world, x, y) {
  for (const b of world.beasts) if (b.hp > 0 && b.x === x && b.y === y) return b;
  return null;
}

function endRun(world, outcome, cause) {
  world.over = true;
  world.outcome = outcome;
  world.cause = cause;
  if (outcome === 'victory') {
    world.log.push(`You made it home. The mountain lets you go — this time. (${world.turns} turns, ${world.kills} beasts driven off, ${world.visited.size} regions seen.)`);
  } else {
    world.log.push(`The mountain keeps you. (${world.turns} turns, ${world.kills} beasts driven off, ${world.visited.size} regions seen.)`);
  }
}

function onQuestDone(world) {
  if (!world.passChanged) applyReturnChange(world);
}

/** One player action. Returns true when a turn passed (the beasts act). */
export function step(world, action) {
  if (world.over) return false;
  const p = world.player;
  if (action !== 'brace') p.braced = false;

  let tookTurn = false;
  if (action === 'wait') {
    p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.waitRestore);
    p.hp = Math.min(PLAYER.hp, p.hp + 2); // catching your breath steadies you
    world.log.push('You catch your breath.');
    tookTurn = true;
  } else if (action === 'brace') {
    p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.braceRestore);
    p.braced = true;
    world.log.push('You brace — ready to take the hit and answer it.');
    tookTurn = true;
  } else if (action === 'torch') {
    tookTurn = useTorch(world);
  } else if (DIRS[action]) {
    const [dx, dy] = DIRS[action];
    const nx = p.x + dx;
    const ny = p.y + dy;
    const beast = beastAt(world, nx, ny);
    if (beast) {
      tookTurn = playerAttack(world, beast) !== null;
    } else if (!canEnter(world, nx, ny)) {
      const t = world.grid[ny] && world.grid[ny][nx];
      if (t === TILES.CHASM) world.log.push('Black chasm — you need the Climbing Rope to cross.');
      else world.log.push('Rock. No way through.');
    } else {
      const cost = tileCost(world, nx, ny);
      if (p.stamina < cost) {
        world.log.push('Too winded to move — rest (Space) or brace (B).');
      } else {
        p.stamina -= cost;
        p.x = nx;
        p.y = ny;
        // Ice without crampons slides you one tile further.
        const t = world.grid[ny][nx];
        if (t === TILES.ICE && !hasGear(world, 'crampons')) {
          const sx = nx + dx;
          const sy = ny + dy;
          if (canEnter(world, sx, sy) && !beastAt(world, sx, sy)) {
            p.x = sx;
            p.y = sy;
            world.log.push('The ice takes you — you slide on!');
          }
        }
        tookTurn = true;
      }
    }
  }

  if (!tookTurn) return false;
  // A turn passed: catch a breath back.
  p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.staminaRegen);

  // What the tile you stand on holds.
  const tile = world.grid[p.y][p.x];
  if (tile === TILES.GEAR) {
    const gearName = world.quest.gearName;
    p.gear.push(world.quest.gear);
    if (world.quest.gear === 'torch') {
      p.flares += 2;
      world.log.push(`You take the ${gearName} — now you can ${world.quest.gearVerb}. (+2 flares)`);
    } else {
      world.log.push(`You take the ${gearName} — now you can ${world.quest.gearVerb}.`);
    }
    world.grid[p.y][p.x] = TILES.FLOOR;
  } else if (tile === TILES.BREAD) {
    p.hp = Math.min(PLAYER.hp, p.hp + 6);
    world.grid[p.y][p.x] = TILES.FLOOR;
    world.log.push('Waybread. +6 health.');
  } else if (tile === TILES.CAIRN) {
    if (!world.clueRead) {
      world.clueRead = true;
      world.log.push(world.clue);
    }
  } else if (tile === TILES.QUEST) {
    if (world.questKey === 'relic') {
      world.questDone = true;
      world.grid[p.y][p.x] = TILES.FLOOR;
      world.log.push('The Sunken Relic is yours! Now carry it home to Base Camp.');
      onQuestDone(world);
    } else if (world.questKey === 'curse') {
      if (hasGear(world, 'torch')) {
        world.questDone = true;
        world.grid[p.y][p.x] = TILES.FLOOR;
        world.log.push('The lantern burns the shrine clean — the curse breaks! Now get home.');
        onQuestDone(world);
      } else {
        world.log.push('The shrine seethes in the dark — only the Storm Lantern can burn it clean.');
      }
    }
  }

  world.visited.add(regionAt(p.x, p.y));
  world.turns += 1;

  // The beasts answer, then the ledge under your boots is judged. The
  // crumble check runs every turn, on or off a ledge: stepping off a
  // ledge resets its count, or a later ledge would collapse at once.
  for (const beast of world.beasts) beastAct(world, beast);
  crumbleStep(world, p, true);

  if (p.hp <= 0) {
    endRun(world, 'death', world.lastHitBy || 'the mountain');
    return true;
  }
  if (world.questDone && world.grid[p.y][p.x] === TILES.CAMP) {
    endRun(world, 'victory', null);
  }
  return true;
}
