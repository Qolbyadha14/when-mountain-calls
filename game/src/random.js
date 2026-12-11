// A small seeded random number generator (mulberry32): the same seed gives
// the same pass, which is what makes the game and its screenshot scenes
// repeatable. No Math.random anywhere in game logic.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n). */
export function int(random, n) {
  return Math.floor(random() * n);
}

/** Pick one element of an array. */
export function pick(random, arr) {
  return arr[int(random, arr.length)];
}

/** Fisher-Yates shuffle, in place, driven by the seeded random. */
export function shuffle(random, arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = int(random, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
