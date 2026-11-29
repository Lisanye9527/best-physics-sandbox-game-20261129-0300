// The screenshot scenes behind ?shot=build|collapse|car|result. Each one builds a real scene
// with the game's own spawn helpers and scenes, then plays the real physics forward a fixed
// number of steps, so the frame is what the game really looks like mid-play and the same seed
// always gives the same frame.
import { FIELD, STEP } from './config.js';
import { createBody, SHAPE_BOX, SHAPE_CIRCLE, wake } from './physics.js';
import { SCREEN_PLAY } from './render.js';

function run(world, steps) {
  for (let i = 0; i < steps; i += 1) world.step(STEP, null);
}

/** Building in full swing: finished pyramid, a tower going up, pieces still falling. */
function stageBuild(world) {
  world.reset();
  world.buildPyramid(320, 4);
  world.buildTower(930, 5);
  run(world, 30);
  world.spawnBall(560, 150);
  world.spawnBall(640, 90);
  world.spawnCrate(930, 120, 0.4);
  world.spawnWheel(520, 240);
  run(world, 26);
  return {
    screen: SCREEN_PLAY,
    tool: 'plank',
    ghost: { x: 620, y: 330, angle: 0.12, tool: 'plank' },
    hint: 'Pick a tool, click the yard to build — drag any piece to throw it.',
  };
}

/** The tower's leg is knocked out and the wrecking ball rolls in; the frame lands mid-collapse. */
function stageCollapse(world) {
  world.reset();
  world.buildTower(760, 7);
  run(world, 80); // let the tower settle and sleep
  // Remove the bottom-left leg crate: with one leg gone the whole tower gives way.
  world.state.bodies = world.state.bodies.filter(
    (b) => !(Math.abs(b.x - 732) < 4 && Math.abs(b.y - (FIELD.groundY - 26)) < 4),
  );
  for (const body of world.state.bodies) wake(body);
  const ball = createBody({
    shape: SHAPE_CIRCLE, x: 120, y: FIELD.groundY - 36, r: 36, density: 3.2, friction: 0.3, restitution: 0.1,
    kind: 'ball', color: '#118ab2',
  });
  ball.vx = 520;
  world.state.bodies.push(ball);
  run(world, 95);
  return {
    screen: SCREEN_PLAY,
    tool: 'ball',
    ghost: null,
    hint: 'One leg gone, one wrecking ball. Physics does the rest.',
  };
}

/** The rod-and-wheel car drives up a long ramp and is caught mid-flight. */
function stageCar(world) {
  world.reset();
  // A long, thin ramp whose low end meets the ground flush, so the wheels roll onto it.
  const ramp = createBody({
    shape: SHAPE_BOX, x: 860, y: FIELD.groundY - 35, hw: 120, hh: 10, angle: -0.38,
    isStatic: true, friction: 0.5, kind: 'ramp', color: '#8d6e63',
  });
  world.state.bodies.push(ramp);
  world.buildCar(170);
  world.setCarMotor(1);
  run(world, 196);
  return {
    screen: SCREEN_PLAY,
    tool: 'drag',
    ghost: null,
    hint: 'The car is rods and driven wheels — hold A / D to drive it yourself.',
  };
}

/** The finished yard: pyramid, tower and the car, all settled — a construction that stands. */
function stageResult(world) {
  world.reset();
  world.buildPyramid(350, 5);
  world.buildTower(985, 4);
  world.buildCar(620);
  world.spawnBall(120, FIELD.groundY - 21);
  world.spawnBall(90, FIELD.groundY - 62);
  run(world, 220);
  return {
    screen: SCREEN_PLAY,
    tool: 'drag',
    ghost: null,
    hint: 'Built in Wobbleworks: a pyramid, a tower and a car that really drives.',
  };
}

/** Set `world` to the named scene and return the ui overrides to draw it with. */
export function stageShot(name, world) {
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'car') return stageCar(world);
  if (name === 'result') return stageResult(world);
  return stageBuild(world);
}
