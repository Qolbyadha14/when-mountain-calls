// The screenshot scenes behind ?shot=start|play|return|end. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that
// walks the shortest path (breadth-first over tiles the player can enter),
// so every frame is what a short game really looks like and the same seed
// always gives the same frame. No scene is staged by hand.
import { step } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { PLAYER, TILES } from './config.js';
import { canEnter, chebyshev, hasGear, tileCost } from './encounter.js';

const STEPS = [
  ['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0],
];

function nearestBeast(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const b of world.beasts) {
    if (b.hp <= 0) continue;
    const d = chebyshev(b.x, b.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return { beast: best, dist: bestD };
}

/** The weakest beast standing next to the player, or null. Focusing the
 *  weakest first is how a fight against two ends soonest. */
function adjacentBeast(world) {
  const p = world.player;
  let best = null;
  for (const b of world.beasts) {
    if (b.hp <= 0) continue;
    if (chebyshev(b.x, b.y, p.x, p.y) !== 1) continue;
    if (best === null || b.hp < best.hp) best = b;
  }
  return best;
}

/** A step away from the beasts: the neighbouring tile whose nearest beast
 *  is furthest off. Null when no step gains room. */
function retreatStep(world) {
  const p = world.player;
  let best = null;
  let bestScore = 1;
  for (const [name, dx, dy] of STEPS) {
    const nx = p.x + dx;
    const ny = p.y + dy;
    if (!canEnter(world, nx, ny)) continue;
    if (world.beasts.some((b) => b.hp > 0 && b.x === nx && b.y === ny)) continue;
    let minD = Infinity;
    for (const b of world.beasts) {
      if (b.hp <= 0) continue;
      minD = Math.min(minD, chebyshev(nx, ny, b.x, b.y));
    }
    if (minD > bestScore) {
      bestScore = minD;
      best = name;
    }
  }
  return best;
}
export function bfsNext(world, tx, ty, adjacent, avoidBeasts = false, skipCrumble = true) {
  const p = world.player;
  const W = world.grid[0].length;
  const H = world.grid.length;
  const key = (x, y) => y * W + x;
  const beastOn = (x, y) => world.beasts.some((b) => b.hp > 0 && b.x === x && b.y === y);
  const prev = new Map();
  const queue = [[p.x, p.y]];
  prev.set(key(p.x, p.y), null);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    // Adjacent means orthogonally next to the target — a diagonal neighbour
    // cannot be attacked (bump attacks are orthogonal), so a diagonal tile
    // does not count as reached: the search walks on to a real attack tile.
    const reached = adjacent ? (Math.abs(x - tx) + Math.abs(y - ty)) === 1 : x === tx && y === ty;
    if (reached) {
      // Walk back to the first step from the player. When the player is
      // already there (adjacent to the beast), step straight at it.
      let cur = [x, y];
      let step = null;
      while (prev.get(key(cur[0], cur[1])) !== null) {
        step = cur;
        cur = prev.get(key(cur[0], cur[1]));
      }
      if (step === null) {
        const dx = Math.sign(tx - p.x);
        const dy = Math.sign(ty - p.y);
        if (Math.abs(tx - p.x) >= Math.abs(ty - p.y)) return dx > 0 ? 'right' : 'left';
        return dy > 0 ? 'down' : 'up';
      }
      const dx = step[0] - p.x;
      const dy = step[1] - p.y;
      // A slide lands two tiles out: the action is the step onto the ice,
      // one tile in that direction, not the landing tile itself.
      for (const [name, sx, sy] of STEPS) if (sx === Math.sign(dx) && sy === Math.sign(dy)) return name;
      return null;
    }
    for (const [, dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (!canEnter(world, nx, ny)) continue;
      if (avoidBeasts && beastOn(nx, ny)) continue;
      // Crumbling ledges are never the careful route: they are static, so
      // skipping them cannot make the path flip from turn to turn. The
      // caller retries without the skip when no other route exists.
      if (skipCrumble && world.grid[ny][nx] === TILES.CRUMBLE) continue;
      // Ice without crampons slides you one tile further: the path is
      // planned to where you land, not where you step, or the climber
      // slides back and forth across the same ice forever.
      let bx = nx;
      let by = ny;
      if (world.grid[ny][nx] === TILES.ICE && !hasGear(world, 'crampons')) {
        const sx = nx + dx;
        const sy = ny + dy;
        if (canEnter(world, sx, sy) && !beastOn(sx, sy)) {
          bx = sx;
          by = sy;
        }
      }
      if (prev.has(key(bx, by))) continue;
      prev.set(key(bx, by), [x, y]);
      queue.push([bx, by]);
    }
  }
  return null;
}

/**
 * One autopilot turn. `goal` picks the target: 'beast' hunts the nearest
 * beast and fights it (bracing when winded), 'quest' walks at the quest
 * target, 'home' walks at Base Camp. Returns the action, or null.
 */
export function autopilot(world, goal) {
  const action = chooseAction(world, goal);
  if (action === null) return null;
  // Never spend a turn on a move the player cannot afford: a failed move
  // costs no turn, so without this guard the pilot would stall in place.
  if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
    const p = world.player;
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[action];
    const nx = p.x + d[0];
    const ny = p.y + d[1];
    const beastThere = world.beasts.some((b) => b.hp > 0 && b.x === nx && b.y === ny);
    if (beastThere) {
      if (p.stamina < 2) return 'brace';
    } else if (p.stamina < tileCost(world, nx, ny)) {
      return 'wait';
    }
  }
  return action;
}

function chooseAction(world, goal) {
  const p = world.player;
  // Standing on a crumbling ledge: get off it before anything else. The
  // ledge gives way after two turns, and a fight fought standing on it
  // ends in a fall — the mountain does not wait for the duel to finish.
  // Prefer continuing toward the goal over stepping back the way you came:
  // stepping back onto the tile you just left is how a crossing becomes
  // a loop.
  if (world.grid[p.y][p.x] === TILES.CRUMBLE) {
    const goalStep = pathStep(world, goal, true);
    if (goalStep) {
      const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[goalStep];
      const nx = p.x + d[0];
      const ny = p.y + d[1];
      if (world.grid[ny] && world.grid[ny][nx] !== TILES.CRUMBLE) return goalStep;
    }
    for (const [name, dx, dy] of STEPS) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!canEnter(world, nx, ny)) continue;
      if (world.grid[ny][nx] === TILES.CRUMBLE) continue;
      if (world.beasts.some((b) => b.hp > 0 && b.x === nx && b.y === ny)) continue;
      return name;
    }
    return 'wait';
  }
  // On the climb and the way home, the climber goes around beasts: a fight
  // is for when the pass leaves no other way. When hunting, it seeks them.
  const avoid = goal === 'quest' || goal === 'home';
  // A beast next to you is the fight in front of you: never walk past it
  // and take the hit for free. Strike when you can, brace when winded —
  // unless the way around is open, in which case take it.
  const adjacent = adjacentBeast(world);
  if (adjacent) {
    // Two sets of teeth at once: spend a flare and make room.
    const crowd = world.beasts.filter((b) => b.hp > 0
      && chebyshev(b.x, b.y, p.x, p.y) <= 2).length;
    if (crowd >= 2 && p.flares > 0 && p.stamina >= 1) return 'torch';
    // Hurt and cornered: spend a flare to buy room to breathe.
    if (p.hp <= 6 && p.flares > 0 && p.stamina >= 1) return 'torch';
    // Outnumbered and the one beside you will not fall in one blow: give
    // ground instead of standing there taking two sets of teeth.
    if (crowd >= 2 && adjacent.hp > PLAYER.attack) {
      const away = retreatStep(world);
      if (away !== null) return away;
    }
    // A beast next to you is the fight in front of you: strike when you
    // can, brace when winded. Against a hard hitter you cannot finish in
    // one blow, brace first: half the hit, answer with a counter.
    if (p.stamina < 2) return 'brace';
    if (adjacent.hp > PLAYER.attack && adjacent.dmg >= 2 && !p.braced) return 'brace';
    return bfsNext(world, adjacent.x, adjacent.y, true) ?? 'wait';
  }
  // Hurt and nothing close: catch your breath before pressing on. Waiting
  // heals, and a beast three tiles off cannot reach you this turn.
  if ((goal === 'quest' || goal === 'home') && p.hp <= 8) {
    const { dist } = nearestBeast(world);
    if (dist > 3) return 'wait';
  }
  // Hurt and waybread is near: detour to it before pressing on. The target
  // sticks once chosen: a radius test re-run every turn makes the climber
  // bounce on the boundary (in range, walk north; out of range, walk south).
  if (p.hp <= 12 && (goal === 'quest' || goal === 'home')) {
    let target = world._breadTarget;
    if (target && world.grid[target[1]][target[0]] !== '+') target = null;
    if (!target) {
      let bestD = Infinity;
      for (let y = 0; y < world.grid.length; y += 1) {
        for (let x = 0; x < world.grid[y].length; x += 1) {
          if (world.grid[y][x] !== '+') continue;
          const d = chebyshev(x, y, p.x, p.y);
          if (d > 20 || d >= bestD) continue;
          if (pathTo(world, x, y, false) === null) continue;
          bestD = d;
          target = [x, y];
        }
      }
      world._breadTarget = target ?? null;
    }
    if (target) {
      const next = pathTo(world, target[0], target[1], false);
      if (next !== null) return next;
      world._breadTarget = null;
    }
  }
  if (goal === 'beast') {
    const { beast, dist } = nearestBeast(world);
    if (!beast) return null;
    const hunt = (tx, ty) => pathTo(world, tx, ty, true);
    if (dist === 1) {
      if (p.stamina < 2) return 'brace';
      return hunt(beast.x, beast.y) ?? 'wait';
    }
    if (p.stamina < 1) return 'wait';
    return hunt(beast.x, beast.y);
  }
  if (goal === 'quest') {
    // The gear gates the far regions: fetch it before the target, or the
    // target is unreachable (the chasm) or cannot be used (the shrine).
    return pathStep(world, 'quest', avoid);
  }
  if (goal === 'home') {
    return pathStep(world, 'home', avoid);
  }
  return null;
}

/** Next step toward (tx, ty) with the careful route first (no crumbling
 *  ledges) and the direct route when that is the only way through. */
export function pathTo(world, tx, ty, adjacent) {
  return bfsNext(world, tx, ty, adjacent, false, true)
    ?? bfsNext(world, tx, ty, adjacent, false, false);
}

/** Next step toward a goal's target. The path ignores where beasts stand:
 *  they move, so routing around them flips the path from turn to turn and
 *  the climber ping-pongs; a beast met on the way is fought by the
 *  adjacent-beast rule instead. Crumbling ledges are routed around unless
 *  they are the only way through. */
function pathStep(world, goal, avoid) {
  const leg = (tx, ty, adjacent) => pathTo(world, tx, ty, adjacent);
  if (goal === 'quest') {
    if (!hasGear(world, world.quest.gear) && world.gearPos) {
      const next = leg(world.gearPos[0], world.gearPos[1], false);
      if (next !== null) return next;
    }
    if (world.questKey === 'beast' && world.summitBeast && world.summitBeast.hp > 0) {
      const b = world.summitBeast;
      return leg(b.x, b.y, true);
    }
    if (world.questPos) {
      return leg(world.questPos[0], world.questPos[1], false);
    }
    return null;
  }
  if (goal === 'home') {
    return leg(world.camp[0], world.camp[1], false);
  }
  return null;
}

/** Drive the world forward with the autopilot until `stop(world)` is true
 *  or the turn cap is hit. Returns the number of turns played. */
export function drive(world, goal, stop, cap) {
  let n = 0;
  let stuck = 0;
  while (n < cap && !world.over && !stop(world)) {
    const before = [world.player.x, world.player.y, world.turns];
    const action = autopilot(world, goal);
    if (action === null) break;
    step(world, action);
    n += 1;
    // A turn that moves nothing three times running means the pilot is
    // stuck (a beast it cannot reach, a door it cannot open): stop.
    if (world.player.x === before[0] && world.player.y === before[1] && world.turns === before[2]) stuck += 1;
    else stuck = 0;
    if (stuck >= 3) break;
  }
  return n;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * - start: the title screen over a fresh pass.
 * - play: mid-climb, an ordinary encounter in progress — the autopilot has
 *   hunted a beast and stands next to it, stamina spent, a choice to make.
 * - return: the quest done, the pass changed by the avalanche, the climber
 *   part-way home through the new cut.
 * - end: the run played out to its outcome — a death, or a victory.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    drive(world, 'beast', (w) => {
      const { beast, dist } = nearestBeast(w);
      return beast !== null && dist <= 1 && w.player.stamina <= 6;
    }, 400);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'return') {
    drive(world, 'quest', (w) => w.questDone, 600);
    if (!world.questDone) {
      // The pilot could not finish the quest (a door it cannot open): fall
      // back to a mid-climb frame rather than a misleading one.
      return { screen: SCREEN_PLAY };
    }
    drive(world, 'home', (w) => w.player.x < 30 && w.passChanged, 400);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A hurried climber: always attack, never brace, never rest — the
    // mountain usually wins, which is the honest end of a run.
    let n = 0;
    while (n < 900 && !world.over) {
      const { beast, dist } = nearestBeast(world);
      if (!beast) break;
      if (dist === 1) step(world, autopilot(world, 'beast'));
      else {
        const next = bfsNext(world, beast.x, beast.y, true);
        if (next === null) break;
        step(world, next);
      }
      n += 1;
    }
    return { screen: world.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  return { screen: SCREEN_TITLE };
}
