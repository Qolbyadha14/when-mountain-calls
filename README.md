# When the Mountain Calls: The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/qolbyadha14/when-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/qolbyadha14/when-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Entry for [make.fun](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
— an original desktop browser ASCII roguelike, free entry, $8 winner-takes-all.

One adventurer (`@`) crosses a seeded mountain pass of nine connected
regions, one keyboard turn at a time. Each seed sets exactly one quest —
recover a relic, break a curse, or drive out a beast — with one true clue
(a cairn in region 2 names the gear and where it waits), gear found in
the pass that gates the danger, and a pass changed by an avalanche on the
way back. Death ends the run, and the run reports its outcome.

## The game

- **Map that reads at a glance.** A 60×28 ASCII pass: `#` wall, `·`
  floor, `,` scree, `~` snowdrift, `^` ice, ` ` chasm, `=` bridge,
  `░` crumbling ledge, `X` rubble, `<` Base Camp, `?` cairn, `*` gear,
  `+` waybread, `!` quest target. The side panel always shows the seed,
  the region (1–9), the quest, the clue, the gear, health, stamina, and
  the message log.
- **Ordinary encounters are real choices.** Strike, brace (halve the
  hit, answer with a counter), light a flare to drive beasts back, or
  lure a beast onto a crumbling ledge and let the mountain do it.
  Stamina prices every move and every swing, so standing your ground
  costs something.
- **Gear shapes decisions.** The Climbing Rope crosses the black
  chasm, the Storm Lantern burns the shrine clean (and lights the
  gloom of the summit), Crampons hold on the ice field — without the
  right gear the quest target cannot be used.
- **The return journey changes the pass.** Once the quest is done an
  avalanche blocks the old way with rubble, a meltwater cut opens
  somewhere new, snowdrifts shift, and beasts stir into new ground.
- **Original work.** All art is ASCII drawn in code; no external art
  pack is used, and no library is vendored.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080. Arrows / WASD / HJKL move, Space waits,
B braces, T lights a flare, P pauses, Enter starts a new run.
`?seed=N` fixes the pass; `?shot=start|play|return|end&seed=7` stages
the four scenes the screenshots show.

## The entry

`main.ts` (Node 22, standard library only) is the program the bounty
grades. It copies `game/` and `screenshots/` beside it to `/output`
and writes `/output/dossier.json` with the kit's `buildDossier` from
`vendor/makefun-game.ts`. It runs twice and writes the same bytes both
times; it makes no network request.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The screenshots are real renders of the game's own code in a browser
(see `shots.json` and `game/src/shots.js` — each scene plays the real
rules forward from a fresh world, steered by an autopilot, so the same
seed always gives the same frame). The first by name, `1-start.jpg`,
is the cover.

| Shot | Scene (seed 7) |
| --- | --- |
| `1-start.jpg` | Title — the pass, the quest, the choice every encounter offers |
| `2-play.jpg` | Mid-climb — an ordinary encounter in progress, stamina spent, a choice to make |
| `3-return.jpg` | Quest done, the pass changed by the avalanche, part-way home |
| `4-end.jpg` | The run's end — slain by a stone-goat on turn 99 |

## Layout

- `main.ts` — the entry program: copies the game and screenshots to
  `/output`, writes `dossier.json`.
- `serve.ts` — a tiny static server for local play (development only).
- `game/index.html` — the game shell (canvas + status line).
- `game/src/config.js` — tuning numbers, names, colours.
- `game/src/pass.js` — seeded generation of the nine-region pass.
- `game/src/world.js` — game state, one turn at a time, the avalanche.
- `game/src/encounter.js` — line of sight, combat, stamina, ledges.
- `game/src/render.js` — drawing only: map, side panel, log, screens.
- `game/src/shots.js` — the screenshot scenes (autopilot + staging).
- `game/src/input.js` — keyboard input, one turn per press.
- `game/src/random.js` — the seeded RNG (mulberry32).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## Bounty

https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890
— free entry, $8 winner-takes-all, deadline 2026-12-16 13:00 UTC
(20:00 WIB), judged in 3 blind rounds.
