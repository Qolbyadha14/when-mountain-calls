// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred. Monospace
// ASCII map on the left, a legible side panel on the right: seed, region,
// quest, clue, gear, health and stamina, the message log, and a credits line.
import { COLS, ROWS, TILE, TILES, PALETTE, FONT, REGION_NAMES } from './config.js';
import { regionAt } from './pass.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MAP_X = 16;
const MAP_Y = 56;
const PANEL_X = 992;
const PANEL_W = 272;
const LOG_Y = 516;

const TILE_COLOR = {
  [TILES.WALL]: PALETTE.wall,
  [TILES.FLOOR]: PALETTE.floor,
  [TILES.SCREE]: PALETTE.scree,
  [TILES.SNOW]: PALETTE.snow,
  [TILES.ICE]: PALETTE.ice,
  [TILES.CHASM]: PALETTE.chasm,
  [TILES.BRIDGE]: PALETTE.bridge,
  [TILES.CRUMBLE]: PALETTE.crumble,
  [TILES.RUBBLE]: PALETTE.rubble,
  [TILES.CAMP]: PALETTE.camp,
  [TILES.CAIRN]: PALETTE.cairn,
  [TILES.GEAR]: PALETTE.gear,
  [TILES.BREAD]: PALETTE.bread,
  [TILES.QUEST]: PALETTE.quest,
};

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 26);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 720;

  function fit() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.width = Math.floor(W * scale);
    canvas.height = Math.floor(H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawMap(world) {
    const p = world.player;
    const dark = world.darkRegion === 8 && regionAt(p.x, p.y) === 8 && !world.player.gear.includes('torch');
    ctx.font = `${TILE}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const t = world.grid[y][x];
        const px = MAP_X + x * TILE;
        const py = MAP_Y + y * TILE;
        const dist = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
        const dimmed = dark && dist > 3;
        ctx.fillStyle = t === TILES.FLOOR ? PALETTE.floor : '#141a24';
        if (t !== TILES.CHASM) ctx.fillRect(px, py, TILE, TILE);
        if (dimmed) continue;
        const glyph = t === TILES.FLOOR ? '·' : t;
        ctx.fillStyle = TILE_COLOR[t] ?? PALETTE.text;
        if (t === TILES.FLOOR) ctx.fillStyle = '#39445a';
        ctx.fillText(glyph, px + TILE / 2, py + TILE / 2 + 1);
      }
    }
    // Beasts, then the adventurer on top.
    for (const b of world.beasts) {
      if (b.hp <= 0) continue;
      const dist = Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y));
      if (dark && dist > 3) continue;
      ctx.fillStyle = PALETTE[b.kind === 'summit' ? 'summit' : b.kind] ?? PALETTE.text;
      ctx.fillText(b.glyph, MAP_X + b.x * TILE + TILE / 2, MAP_Y + b.y * TILE + TILE / 2 + 1);
    }
    ctx.fillStyle = PALETTE.player;
    ctx.font = `bold ${TILE}px ${FONT}`;
    ctx.fillText('@', MAP_X + p.x * TILE + TILE / 2, MAP_Y + p.y * TILE + TILE / 2 + 1);
  }

  function drawTop(world) {
    const region = regionAt(world.player.x, world.player.y);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, 30);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Seed ${world.seed}  ·  Region ${region + 1}/9 — ${REGION_NAMES[region]}  ·  Turn ${world.turns}`, 430, 30);
  }

  function drawPanel(world) {
    const p = world.player;
    const px = PANEL_X + 14;
    const pw = PANEL_W - 28;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(PANEL_X, MAP_Y, PANEL_W, 454);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(PANEL_X, MAP_Y, PANEL_W, 454);
    // The panel is laid out from the text it actually holds: every wrapped
    // block reports how many lines it drew, and the next section starts
    // below the last line it drew. Fixed gaps after a wrapped block used to
    // let a long clue run over the GEAR heading and a two-line gear list
    // run over the Flares line, and the stamina bar was called with its
    // arguments shifted, so its label read "undefined" and no bar showed.
    let y = MAP_Y + 24;
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('QUEST', px, y);
    y += 20;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(world.quest.name, px, y);
    y += 18;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    y += (wrapText(world.questDone ? 'Done! Return to Base Camp (<).' : world.quest.brief, px, y, pw, 16) - 1) * 16 + 18;
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('CLUE', px, y);
    y += 18;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    y += (wrapText(world.clueRead ? world.clue : 'Find the cairn (?) in region 2 — it tells the truth.', px, y, pw, 15) - 1) * 15 + 18;
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('GEAR', px, y);
    y += 18;
    ctx.fillStyle = PALETTE.text;
    ctx.font = `15px ${FONT}`;
    const gearText = p.gear.length === 0
      ? `none yet — ${world.quest.gearName} waits in region ${world.gearRegion}`
      : p.gear.map((g) => (g === 'torch' ? 'Storm Lantern' : g === 'rope' ? 'Climbing Rope' : 'Crampons')).join(', ');
    y += (wrapText(gearText, px, y, pw, 17) - 1) * 17 + 20;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    y += (wrapText(`Flares: ${p.flares} (press T to drive beasts back)`, px, y, pw, 16) - 1) * 16 + 18;
    bar(ctx, px, y, pw, p.hp / 20, PALETTE.hp, `Health ${p.hp}/20`);
    y += 42;
    bar(ctx, px, y, pw, p.stamina / 10, PALETTE.stamina, `Stamina ${p.stamina}/10`);
    y += 40;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`Beasts driven off: ${world.kills}`, px, y);
    y += 18;
    ctx.fillText(`Regions seen: ${world.visited.size}/9`, px, y);
    if (world.passChanged) {
      y += 20;
      ctx.fillStyle = PALETTE.quest;
      ctx.fillText('The pass has changed!', px, y);
    }
  }

  function wrapText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    let yy = y;
    let lines = 1;
    for (const word of words) {
      const test = line === '' ? word : `${line} ${word}`;
      if (ctx.measureText(test).width > maxWidth && line !== '') {
        ctx.fillText(line, x, yy);
        line = word;
        yy += lineHeight;
        lines += 1;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, x, yy);
    return lines;
  }

  function drawLog(world) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(MAP_X, LOG_Y, 960, 150);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(MAP_X, LOG_Y, 960, 150);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.log;
    ctx.font = `14px ${FONT}`;
    const lines = world.log.slice(-5);
    lines.forEach((line, i) => {
      ctx.fillText(line.length > 118 ? `${line.slice(0, 115)}…` : line, MAP_X + 12, LOG_Y + 24 + i * 20);
    });
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Move: arrows / WASD / HJKL · Wait: Space · Brace: B · Flare: T · Pause: P', MAP_X + 12, LOG_Y + 136);
  }

  function drawCredits() {
    // Under the log box, full width: at the panel's x the lines ran past
    // the canvas edge and were clipped.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('When the Mountain Calls — an original ASCII roguelike. All art is original ASCII drawn in code; no external art pack used.', MAP_X, LOG_Y + 168);
    ctx.fillText('A make.fun entry — seeded, keyboard turns, one quest per seed.', MAP_X, LOG_Y + 186);
  }

  function drawTitle(world) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.snow;
    ctx.font = `16px ${FONT}`;
    const mountain = [
      '               /\\',
      '              /  \\      /\\',
      '             /    \\    /  \\   /\\',
      '            /      \\  /    \\ /  \\',
      '           /  /\\    \\/      \\    \\',
      '          /  /  \\        /\\  \\    \\',
      '         /__/    \\______/  \\__\\____\\',
    ];
    mountain.forEach((line, i) => ctx.fillText(line, 640, 120 + i * 22));
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('WHEN THE MOUNTAIN CALLS', 640, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('An ASCII roguelike — nine regions, one @, one quest, one true clue.', 640, 372);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`Seed ${world.seed} — ${world.quest.name}: ${world.quest.brief}`, 640, 410);
    ctx.fillText('Every ordinary encounter is a choice: strike, brace, light a flare,', 640, 448);
    ctx.fillText('or lure the beast onto a crumbling ledge (░) and let the mountain do it.', 640, 474);
    ctx.fillStyle = PALETTE.player;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Press Enter to climb  ·  Arrows/WASD move  ·  Space wait  ·  B brace  ·  T flare', 640, 540);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('Original work — all art is ASCII drawn in code; no external art pack used.', 640, 620);
  }

  function drawOver(world) {
    // The board underneath is already drawn by draw(); dim it and report.
    ctx.fillStyle = 'rgba(5, 7, 10, 0.82)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    const won = world.outcome === 'victory';
    ctx.fillStyle = won ? PALETTE.camp : PALETTE.hp;
    ctx.font = `bold 48px ${FONT}`;
    ctx.fillText(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    const line = won
      ? `Quest complete — ${world.quest.name} — and home safe.`
      : `Slain by ${world.cause ?? 'the mountain'} on turn ${world.turns}.`;
    ctx.fillText(line, 640, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`${world.turns} turns · ${world.kills} beasts driven off · ${world.visited.size}/9 regions seen · seed ${world.seed}`, 640, 340);
    ctx.fillText(world.questDone ? 'The quest was done — the way home is the hard part.' : 'The quest was left undone.', 640, 372);
    ctx.fillStyle = PALETTE.player;
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('Press Enter for a new seed', 640, 440);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 7, 10, 0.75)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Enter to carry on.', 640, 380);
  }

  function draw(world, screen) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, 1280, 720);
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    drawTop(world);
    drawMap(world);
    drawPanel(world);
    drawLog(world);
    drawCredits();
    if (screen === SCREEN_OVER) drawOver(world);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw };
}
