// Boot and the one loop for Wobbleworks: the pointer and keys are read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The toolbar across
// the top picks the tool, lays out a ready-made scene, or runs an action; in the yard the
// pointer builds, drags and erases.
//
// ?seed=N fixes the rain pattern. ?shot=build|collapse|car|result (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { FIELD, STEP, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, toolbarLayout } from './render.js';
import { bodyContains, wake } from './physics.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const BAR_BOTTOM = 67;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  canvas.width = Math.round(FIELD.width * scale * dpr);
  canvas.height = Math.round(FIELD.height * scale * dpr);
}
window.addEventListener('resize', resize);
resize();

const HINTS = {
  drag: 'Drag pieces to move and throw them. Build a car (Scenes) and drive it with A / D.',
  crate: 'Click the yard to drop a crate. Q / E rotates it first.',
  plank: 'Click the yard to drop a plank. Q / E rotates it first.',
  ball: 'Click the yard to drop a ball. Balls bounce — towers beware.',
  wheel: 'Click the yard to drop a wheel. Wheels grip and roll.',
  ramp: 'Click the yard to fix a ramp in place. Q / E tilts it.',
  eraser: 'Click a piece to remove it.',
};

function runShot(name) {
  const staged = stageShot(name, world);
  const ui = {
    tool: staged.tool,
    screen: staged.screen,
    ghost: staged.ghost,
    dragLine: null,
    pieces: world.state.bodies.filter((b) => !b.isStatic).length,
    hint: staged.hint,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const ui = {
    tool: 'drag',
    screen: SCREEN_PLAY,
    ghost: null,
    dragLine: null,
    pieces: 0,
    hint: HINTS.drag,
  };
  let spawnAngle = 0;
  let dragBody = null;
  let dragLocal = { x: 0, y: 0 };
  let wasDown = false;
  let accumulator = 0;
  let last = performance.now();

  // A starter yard, so the first screen already shows what the game is about.
  world.buildTower(950, 4);
  world.buildPyramid(310, 3);
  world.spawnBall(620, 180);

  function announce(message) {
    status.textContent = message;
  }

  function removeBody(body) {
    world.state.bodies = world.state.bodies.filter((b) => b !== body);
    world.state.rods = world.state.rods.filter((rod) => rod.a !== body && rod.b !== body);
    world.state.carWheels = world.state.carWheels.filter((wheel) => wheel !== body);
    if (world.state.carBody === body) world.state.carBody = null;
    if (dragBody === body) dragBody = null;
  }

  function topBodyAt(x, y) {
    const bodies = world.state.bodies;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      if (bodyContains(bodies[i], x, y)) return bodies[i];
    }
    return null;
  }

  function runScene(id) {
    if (id === 'tower') world.buildTower(740, 6);
    else if (id === 'pyramid') world.buildPyramid(640, 5);
    else if (id === 'car') world.buildCar(280);
    else if (id === 'rain') world.buildRain();
    announce(`Scene: ${id}.`);
  }

  function runAction(id) {
    if (id === 'pause') togglePause();
    else if (id === 'flip') {
      world.flipGravity();
      announce(world.state.flipped ? 'Gravity flipped.' : 'Gravity restored.');
    } else if (id === 'clear') {
      world.clearDynamics();
      announce('Yard cleared.');
    }
  }

  function togglePause() {
    ui.screen = ui.screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
    announce(ui.screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
  }

  function pressAt(x, y) {
    if (y < BAR_BOTTOM) {
      const button = toolbarLayout().find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (!button) return;
      if (button.group === 'tool') {
        ui.tool = button.id;
        ui.hint = HINTS[ui.tool];
        spawnAngle = 0;
      } else if (button.group === 'scene') runScene(button.id);
      else runAction(button.id);
      return;
    }
    if (ui.screen === SCREEN_PAUSED) return;
    if (ui.tool === 'drag') {
      const body = topBodyAt(x, y);
      if (body && !body.isStatic) {
        dragBody = body;
        wake(body);
        const c = Math.cos(-body.angle);
        const s = Math.sin(-body.angle);
        const dx = x - body.x;
        const dy = y - body.y;
        dragLocal = { x: dx * c - dy * s, y: dx * s + dy * c };
      }
    } else if (ui.tool === 'eraser') {
      const body = topBodyAt(x, y);
      if (body && body.kind !== 'ground') removeBody(body);
    } else if (ui.tool === 'crate') world.spawnCrate(x, y, spawnAngle);
    else if (ui.tool === 'plank') world.spawnPlank(x, y, spawnAngle);
    else if (ui.tool === 'ball') world.spawnBall(x, y);
    else if (ui.tool === 'wheel') world.spawnWheel(x, y);
    else if (ui.tool === 'ramp') world.spawnRamp(x, y, spawnAngle === 0 ? -0.42 : spawnAngle);
  }

  function handleKeys() {
    if (input.takePressed('KeyG')) runAction('flip');
    if (input.takePressed('KeyC')) runAction('clear');
    if (input.takePressed('KeyR')) {
      world.reset();
      world.buildTower(950, 4);
      world.buildPyramid(310, 3);
      announce('Yard reset.');
    }
    if (input.takePressed('KeyQ')) spawnAngle -= Math.PI / 12;
    if (input.takePressed('KeyE')) spawnAngle += Math.PI / 12;
    TOOLS.forEach((tool, index) => {
      if (input.takePressed(`Digit${index + 1}`)) {
        ui.tool = tool.id;
        ui.hint = HINTS[ui.tool];
        spawnAngle = 0;
      }
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (input.takeActions() & ACTION_PAUSE) togglePause();
    handleKeys();
    world.setCarMotor(input.carDirection());

    const pointer = input.pointer;
    if (pointer.down && !wasDown) pressAt(pointer.downX, pointer.downY);
    if (!pointer.down && wasDown) dragBody = null;
    wasDown = pointer.down;

    let spring = null;
    if (dragBody && pointer.down) {
      spring = { body: dragBody, localX: dragLocal.x, localY: dragLocal.y, targetX: pointer.x, targetY: pointer.y };
      const c = Math.cos(dragBody.angle);
      const s = Math.sin(dragBody.angle);
      ui.dragLine = {
        x1: dragBody.x + dragLocal.x * c - dragLocal.y * s,
        y1: dragBody.y + dragLocal.x * s + dragLocal.y * c,
        x2: pointer.x,
        y2: pointer.y,
      };
    } else {
      ui.dragLine = null;
    }

    const isSpawnTool = ['crate', 'plank', 'ball', 'wheel', 'ramp'].includes(ui.tool);
    ui.ghost = isSpawnTool && pointer.inside && pointer.y >= BAR_BOTTOM && ui.screen !== SCREEN_PAUSED
      ? { x: pointer.x, y: pointer.y, angle: ui.tool === 'ramp' && spawnAngle === 0 ? -0.42 : spawnAngle, tool: ui.tool }
      : null;

    if (ui.screen !== SCREEN_PAUSED) {
      while (accumulator >= STEP) {
        world.step(STEP, spring);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    ui.pieces = world.state.bodies.filter((b) => !b.isStatic).length;
    renderer.draw(world.state, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && ui.screen === SCREEN_PLAY) togglePause();
  });

  announce('Wobbleworks. Pick a tool and build.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
