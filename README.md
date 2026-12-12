# Lantern of the Sunken Court

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/l17340305507-a11y/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/l17340305507-a11y/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A maze game of five flooded courts. You are **Wren, the lantern-keeper**, descending beneath the tide to open five Dawn Gates. Every court is a procedurally generated maze hidden in fog: your lantern reveals the stone around you, and the map inks itself in as you explore.

## How to play

- **Goal each level:** find the **brass key** (watch for its golden glint and the KEY arrow), then reach the green **EXIT — Dawn Gate**. The gate stays chained until you hold the key.
- **Move:** WASD or arrow keys, with smooth tile-to-tile gliding.
- **Dash:** hold Shift or Space — faster, but it drains the stamina bar. Dashing straight through a shade slips its grasp for +50.
- **Mouse:** click any floor tile and Wren walks there; a key press takes back control.
- **Pause / restart / mute:** P or Esc · R · M.
- **Embers** (+100) reward detours; **lamp oil** refills stamina and flares your lantern wider for a while.
- **Shades** drift the halls and hunt when your light comes close — a touch costs a heart and 150 points, though the flare stuns the shade so you can slip away.
- **Flooded spikes** sit on junctions: walk around them, or pay a heart for rushing.
- Five levels grow larger, darker and better guarded. Beat each level's par time for bonus score; clearing a level restores a heart. Lose all three hearts and the lantern goes out.

The HUD always shows level, hearts, dash stamina, time, steps, score and embers. The side panel holds the filling map, a legend and the controls. Mazes are seeded, so `?seed=7` rebuilds the same run every time; screenshot poses live at `?shot=start|play|deep|end&seed=7`.

## Run it

Play locally (Node 22+, no dependencies, no build step):

```sh
node serve.ts
# then open http://localhost:8080
```

Build the make.fun submission output:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`.

## Structure

- `game/index.html` — the page; everything is drawn on one canvas.
- `game/src/config.js` — tuning: levels, scoring, palette.
- `game/src/random.js` — seeded RNG so runs are reproducible.
- `game/src/maze.js` — recursive-backtracker generation (always solvable), braiding for escape loops, BFS pathfinding.
- `game/src/world.js` — all game rules and state, DOM-free and testable headlessly.
- `game/src/render.js` — canvas art: flooded stone, lantern glow, fog of war, minimap, HUD, screens.
- `game/src/input.js` — keyboard and click-to-walk mouse control.
- `game/src/audio.js` — WebAudio-synthesised sound effects; no audio files.
- `game/src/shots.js` — deterministic screenshot poses.
- `game/src/main.js` — shell: canvas, clock, event wiring.
- `main.ts` / `serve.ts` / `vendor/` — make.fun kit scaffolding for submission and local serving.

No network requests, no external fonts, images or sounds: the game runs fully offline in a desktop browser.

## License

MIT — see [LICENSE](LICENSE).
