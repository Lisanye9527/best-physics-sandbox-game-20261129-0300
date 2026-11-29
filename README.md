# Wobbleworks — a physics sandbox game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Lisanye9527/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Lisanye9527/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

An entry for the make.fun bounty **“Make the best physics sandbox game”**
([best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)).

**Wobbleworks** is a build-and-topple physics sandbox that runs entirely from static
files in a desktop browser — no build step, no network. It has its own small rigid-body
engine (circles and boxes, stacking, friction, restitution, rods and a mouse spring),
written for this game.

## Play

Serve the folder and open the page:

```sh
node serve.ts          # then open http://localhost:8080
```

- **Toolbar** (top of the screen): pick a tool — Drag, Crate, Plank, Ball, Wheel,
  Ramp, Eraser — then click in the yard to build. Drag throws pieces with the mouse.
- **Scenes**: Tower, Pyramid, Car and Rain lay out ready-made constructions;
  drive the car with **A** / **D** once it exists.
- **Keys**: Space or P pauses, G flips gravity, C clears the yard, R resets.
- Scroll or Q / E rotates the piece you are about to drop.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from the kit unchanged.
- `game/` — the game itself: `index.html` plus ES modules under `game/src/`
  (`physics.js` the engine, `world.js` the bodies and scenes, `render.js` the drawing,
  `input.js`, `shots.js` the staged screenshot scenes).
- `screenshots/` — real renders of the game, staged with `shots.json`.

## License

MIT — see `LICENSE`.
