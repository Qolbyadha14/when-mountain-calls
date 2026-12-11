// Boot and the one loop: input is read every frame, the world advances one
// keyboard turn per press, and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createWorld, step } from './world.js';
import { ACTION_BRACE, ACTION_CONFIRM, ACTION_PAUSE, ACTION_TORCH, ACTION_WAIT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  // Turn-based movement: a held key steps once per press, then repeats
  // slowly while held — never once per frame.
  let lastDir = null;
  let lastMoveAt = 0;
  const REPEAT_MS = 220;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    // The title screen already shows this seed's pass: Enter climbs it as
    // it is, with the same seed, quest and clue the title announced.
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.quest.name}. ${world.quest.brief}`);
  }

  function newRun() {
    // A run that ended gets a fresh seed; the old pass stays behind.
    const fresh = createWorld(Math.floor(Math.random() * 4294967296));
    Object.keys(world).forEach((k) => delete world[k]);
    Object.assign(world, fresh);
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.quest.name}. ${world.quest.brief}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.outcome === 'victory') {
      const score = world.turns;
      if (best === 0 || score < best) {
        best = score;
        saveBest(best);
      }
    }
    announce(world.outcome === 'victory'
      ? `Victory. Home in ${world.turns} turns.`
      : `The mountain keeps you. Slain by ${world.cause}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) {
      newRun();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    if (!dir) lastDir = null;
    if (dir) {
      const now = performance.now();
      if (dir !== lastDir || now - lastMoveAt > REPEAT_MS) {
        lastDir = dir;
        lastMoveAt = now;
        step(world, dir);
      } else {
        return;
      }
    } else if (actions & ACTION_WAIT) {
      step(world, 'wait');
    } else if (actions & ACTION_BRACE) {
      step(world, 'brace');
    } else if (actions & ACTION_TORCH) {
      step(world, 'torch');
    } else {
      return;
    }
    if (world.over) endGame();
    else {
      const last = world.log[world.log.length - 1];
      if (last) announce(last);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    handleActions();
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
