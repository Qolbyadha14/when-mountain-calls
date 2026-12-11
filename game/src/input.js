// Keyboard and pointer input. Held keys give a move direction; one-shot
// presses (confirm, wait, brace, flare, pause) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_WAIT = 4;
export const ACTION_BRACE = 8;
export const ACTION_TORCH = 16;

const MOVES = {
  ArrowUp: 'up', KeyW: 'up', KeyK: 'up',
  ArrowDown: 'down', KeyS: 'down', KeyJ: 'down',
  ArrowLeft: 'left', KeyA: 'left', KeyH: 'left',
  ArrowRight: 'right', KeyD: 'right', KeyL: 'right',
};
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (MOVES[event.code]) {
      held.add(MOVES[event.code]);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space') actions |= ACTION_WAIT;
    else if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    else if (event.code === 'KeyB') actions |= ACTION_BRACE;
    else if (event.code === 'KeyT') actions |= ACTION_TORCH;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (MOVES[event.code]) held.delete(MOVES[event.code]);
  });
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The held move direction, or null. Vertical wins when both are held. */
    direction() {
      if (held.has('up')) return 'up';
      if (held.has('down')) return 'down';
      if (held.has('left')) return 'left';
      if (held.has('right')) return 'right';
      return null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
