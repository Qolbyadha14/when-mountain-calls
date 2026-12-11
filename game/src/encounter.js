// The encounter rules: line of sight, beast movement, combat, stamina costs
// and the crumbling ledges. Pure rules over the world state — no drawing,
// no DOM — so the same code runs in the browser and in Node tests.
import { TILES, PLAYER } from './config.js';
import { regionAt } from './pass.js';

const BLOCKS_SIGHT = new Set([TILES.WALL, TILES.SNOW, TILES.RUBBLE]);

/** Bresenham line of sight: walls, snowdrifts and rubble block it. */
export function losClear(grid, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (!(x === x0 && y === y0) && !(x === x1 && y === y1) && BLOCKS_SIGHT.has(grid[y][x])) return false;
    if (x === x1 && y === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}

export function chebyshev(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function hasGear(world, gear) {
  return world.player.gear.includes(gear);
}

/** Stamina to step onto a tile: rough ground costs more. */
export function tileCost(world, x, y) {
  const t = world.grid[y][x];
  if (t === TILES.SCREE || t === TILES.SNOW) return 2;
  if (t === TILES.ICE) return hasGear(world, 'crampons') ? 1 : 2;
  if (world.darkRegion === 8 && regionAt(x, y) === 8 && !hasGear(world, 'torch')) return 2;
  return 1;
}

/** Can the player step onto this tile at all? */
export function canEnter(world, x, y) {
  if (x < 0 || y < 0 || x >= world.grid[0].length || y >= world.grid.length) return false;
  const t = world.grid[y][x];
  if (t === TILES.WALL || t === TILES.RUBBLE) return false;
  if (t === TILES.CHASM) return hasGear(world, 'rope');
  return true;
}

function beastAt(world, x, y) {
  for (const b of world.beasts) if (b.hp > 0 && b.x === x && b.y === y) return b;
  return null;
}

/** The ledge under a creature gives way after two turns standing on it. */
export function crumbleStep(world, creature, isPlayer) {
  const tile = world.grid[creature.y][creature.x];
  if (tile !== TILES.CRUMBLE) {
    creature.crumbleTurns = 0;
    return null;
  }
  creature.crumbleTurns += 1;
  if (creature.crumbleTurns < 2) {
    if (isPlayer) world.log.push('The ledge cracks under your boots…');
    return 'crack';
  }
  world.grid[creature.y][creature.x] = TILES.CHASM;
  creature.crumbleTurns = 0;
  if (isPlayer) {
    world.player.hp -= PLAYER.fallDamage;
    world.lastHitBy = 'a crumbling ledge';
    world.log.push(`The ledge gives way — you fall ${PLAYER.fallDamage} harm!`);
    return 'fall';
  }
  creature.hp = 0;
  world.kills += 1;
  world.log.push(`The ledge gives way — the ${creature.name} falls into the dark!`);
  return 'fall';
}

/** The player's bump attack against an adjacent beast. Returns the beast or null. */
export function playerAttack(world, beast) {
  if (world.player.stamina < PLAYER.attackCost) {
    world.log.push('Too winded to strike — rest (Space) or brace (B).');
    return null;
  }
  world.player.stamina -= PLAYER.attackCost;
  beast.hp -= PLAYER.attack;
  world.log.push(`You strike the ${beast.name} for ${PLAYER.attack}.`);
  if (beast.hp <= 0) {
    world.kills += 1;
    world.log.push(`The ${beast.name} is driven off!`);
    if (beast.kind === 'summit') {
      world.questDone = true;
      world.log.push('The Summit Beast is gone — the pass is yours. Now get home!');
    }
  }
  return beast;
}

/** A signal flare: drive nearby beasts two tiles back. Every climber
 *  carries two; the Storm Lantern adds two more. */
export function useFlare(world) {
  const p = world.player;
  if (p.flares <= 0) {
    world.log.push('No flares left.');
    return false;
  }
  if (p.stamina < PLAYER.torchCost) {
    world.log.push('Too winded to light a flare.');
    return false;
  }
  p.stamina -= PLAYER.torchCost;
  p.flares -= 1;
  let pushed = 0;
  for (const b of world.beasts) {
    if (b.hp <= 0) continue;
    if (chebyshev(b.x, b.y, p.x, p.y) > 2) continue;
    for (let step = 0; step < PLAYER.torchPush; step += 1) {
      const nx = b.x + Math.sign(b.x - p.x);
      const ny = b.y + Math.sign(b.y - p.y);
      if (!canEnter(world, nx, ny) || beastAt(world, nx, ny) || (nx === p.x && ny === p.y)) break;
      b.x = nx;
      b.y = ny;
    }
    pushed += 1;
  }
  world.log.push(pushed > 0
    ? `The flare hisses — ${pushed} beast${pushed > 1 ? 's' : ''} driven back!`
    : 'The flare burns into empty air.');
  return true;
}

// Kept name for the older call site; the flare is the same action.
export const useTorch = useFlare;

function beastStepToward(world, beast, tx, ty) {
  const dx = tx - beast.x;
  const dy = ty - beast.y;
  const tries = [];
  if (Math.abs(dx) >= Math.abs(dy)) tries.push([Math.sign(dx), 0], [0, Math.sign(dy)]);
  else tries.push([0, Math.sign(dy)], [Math.sign(dx), 0]);
  tries.push([Math.sign(dx), 0], [0, Math.sign(dy)]);
  // No more than two beasts crowd the climber at once: the rest hold off,
  // so a fight is never four sets of teeth at the same time.
  const adjacent = world.beasts.filter((b) => b.hp > 0 && b !== beast
    && chebyshev(b.x, b.y, world.player.x, world.player.y) === 1).length;
  for (const [sx, sy] of tries) {
    if (sx === 0 && sy === 0) continue;
    const nx = beast.x + sx;
    const ny = beast.y + sy;
    if (!canEnter(world, nx, ny)) continue;
    if (beastAt(world, nx, ny)) continue;
    if (nx === world.player.x && ny === world.player.y) continue;
    if (chebyshev(nx, ny, world.player.x, world.player.y) === 1 && adjacent >= 2) continue;
    beast.x = nx;
    beast.y = ny;
    return true;
  }
  return false;
}

/** One beast's turn. Attacks when adjacent, chases what it can see, and
 *  otherwise walks to where it last saw you — lose it around a corner and
 *  it gives up after two turns of finding nothing. Beasts move at your
 *  speed, so standing your ground and fighting, bracing or flaring is a
 *  real choice: a beast you meet head-on hits you every turn it stands
 *  next to you, and one you outrun around a corner loses the trail. */
export function beastAct(world, beast) {
  if (beast.hp <= 0 || world.over) return;
  const p = world.player;
  const dist = chebyshev(beast.x, beast.y, p.x, p.y);
  const dark = world.darkRegion === 8 && regionAt(p.x, p.y) === 8 && !hasGear(world, 'torch');
  const sight = dark ? 3 : beast.aggro;
  if (dist === 1) {
    let dmg = beast.dmg;
    if (p.braced) {
      dmg = Math.max(1, Math.ceil(dmg / 2));
      beast.hp -= 2;
      world.log.push(`Braced! The ${beast.name} hits for ${dmg}; your counter lands 2.`);
      if (beast.hp <= 0) {
        world.kills += 1;
        world.log.push(`The ${beast.name} is driven off!`);
      }
    } else {
      world.log.push(`The ${beast.name} hits you for ${dmg}.`);
    }
    p.hp -= dmg;
    world.lastHitBy = `a ${beast.name}`;
    p.braced = false;
    return;
  }
  const sees = dist <= sight && losClear(world.grid, beast.x, beast.y, p.x, p.y);
  if (sees) {
    beast.lastSeen = [p.x, p.y];
    beast.lostTurns = 0;
    beastStepToward(world, beast, p.x, p.y);
  } else if (beast.lastSeen) {
    const [lx, ly] = beast.lastSeen;
    if (beast.x === lx && beast.y === ly) {
      beast.lostTurns += 1;
      if (beast.lostTurns >= 2) beast.lastSeen = null;
    } else {
      beastStepToward(world, beast, lx, ly);
    }
  } else {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [dx, dy] = dirs[Math.floor(world.random() * dirs.length)];
    const nx = beast.x + dx;
    const ny = beast.y + dy;
    if (canEnter(world, nx, ny) && !beastAt(world, nx, ny) && !(nx === p.x && ny === p.y)) {
      beast.x = nx;
      beast.y = ny;
    }
  }
  crumbleStep(world, beast, false);
}
