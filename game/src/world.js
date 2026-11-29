// The Wobbleworks yard: the bodies in it, the static ground and walls, the spawn helpers the
// toolbar uses, and the ready-made scenes (tower, pyramid, car, rain). The world owns the body
// list and the rods; physics.js does the solving.
import { BALL_COLORS, CRATE_COLORS, FIELD, GRAVITY } from './config.js';
import { createBody, createRod, SHAPE_BOX, SHAPE_CIRCLE, stepWorld, wake } from './physics.js';

export const KIND_CRATE = 'crate';
export const KIND_PLANK = 'plank';
export const KIND_BALL = 'ball';
export const KIND_WHEEL = 'wheel';
export const KIND_RAMP = 'ramp';
export const KIND_GROUND = 'ground';
export const KIND_CAR_BODY = 'carbody';

const MAX_BODIES = 220;

export function createWorld(random) {
  const state = {
    bodies: [],
    rods: [],
    gravity: GRAVITY,
    flipped: false,
    carWheels: [],
    carBody: null,
    colorIndex: 0,
  };

  function add(body) {
    if (state.bodies.length >= MAX_BODIES) {
      const index = state.bodies.findIndex((b) => !b.isStatic);
      if (index === -1) return body;
      state.bodies.splice(index, 1);
    }
    state.bodies.push(body);
    return body;
  }

  function nextColor(list) {
    const color = list[state.colorIndex % list.length];
    state.colorIndex += 1;
    return color;
  }

  /** The fixed yard: ground, two walls and a ledge to build against. */
  function buildStatics() {
    const ground = createBody({
      shape: SHAPE_BOX, x: FIELD.width / 2, y: FIELD.groundY + 32, hw: FIELD.width / 2 + 80, hh: 32,
      isStatic: true, friction: 0.9, kind: KIND_GROUND, color: '#7a5c3e',
    });
    const left = createBody({
      shape: SHAPE_BOX, x: -24, y: FIELD.height / 2, hw: 24, hh: FIELD.height, isStatic: true, friction: 0.2, kind: KIND_GROUND,
    });
    const right = createBody({
      shape: SHAPE_BOX, x: FIELD.width + 24, y: FIELD.height / 2, hw: 24, hh: FIELD.height, isStatic: true, friction: 0.2, kind: KIND_GROUND,
    });
    state.bodies.push(ground, left, right);
  }

  function spawnCrate(x, y, angle = 0) {
    return add(createBody({
      shape: SHAPE_BOX, x, y, hw: 26, hh: 26, angle, friction: 0.6, restitution: 0.05,
      kind: KIND_CRATE, color: nextColor(CRATE_COLORS),
    }));
  }

  function spawnPlank(x, y, angle = 0) {
    return add(createBody({
      shape: SHAPE_BOX, x, y, hw: 78, hh: 11, angle, friction: 0.55, restitution: 0.05,
      kind: KIND_PLANK, color: '#c98f4e',
    }));
  }

  function spawnBall(x, y) {
    return add(createBody({
      shape: SHAPE_CIRCLE, x, y, r: 20, friction: 0.35, restitution: 0.45,
      kind: KIND_BALL, color: nextColor(BALL_COLORS),
    }));
  }

  function spawnWheel(x, y) {
    return add(createBody({
      shape: SHAPE_CIRCLE, x, y, r: 24, friction: 0.95, restitution: 0.1, density: 1.4,
      kind: KIND_WHEEL, color: '#3a4356',
    }));
  }

  /** A ramp is a fixed (static) wedge-shaped block: a rotated box the player can lean anywhere. */
  function spawnRamp(x, y, angle = -0.42) {
    return add(createBody({
      shape: SHAPE_BOX, x, y, hw: 92, hh: 13, angle, isStatic: true, friction: 0.5,
      kind: KIND_RAMP, color: '#8d6e63',
    }));
  }

  /** A tower of crates and planks at x, `floors` high, ready to be knocked down. */
  function buildTower(x, floors = 6) {
    let top = FIELD.groundY; // the surface the next floor stands on
    for (let floor = 0; floor < floors; floor += 1) {
      spawnCrate(x - 28, top - 26);
      spawnCrate(x + 28, top - 26);
      spawnPlank(x, top - 52 - 11);
      top -= 52 + 22;
    }
  }

  /** A neat pyramid of crates: the "finished construction" scene. */
  function buildPyramid(x, rows = 5) {
    const base = FIELD.groundY;
    for (let row = 0; row < rows; row += 1) {
      const count = rows - row;
      const y = base - 26 - row * 53;
      for (let i = 0; i < count; i += 1) {
        spawnCrate(x + (i - (count - 1) / 2) * 54, y);
      }
    }
    spawnBall(x, base - 26 - rows * 53 - 22);
  }

  /**
   * The car: one chassis box on two driven wheels, each wheel held by two rods. The cabin
   * is drawn onto the chassis by the renderer rather than simulated — a separate cabin body
   * kept jamming the assembly, and a drawn cabin looks the same while the car actually goes.
   */
  function buildCar(x) {
    const base = FIELD.groundY;
    // The chassis floats clear of the wheel tops, held by the rods alone: resting the body
    // on the tyres made their contact friction brake the wheels it sat on.
    const chassis = add(createBody({
      shape: SHAPE_BOX, x, y: base - 67, hw: 74, hh: 15, friction: 0.4, restitution: 0.05,
      kind: KIND_CAR_BODY, color: '#ef476f',
    }));
    const wheelA = spawnWheel(x - 48, base - 24);
    const wheelB = spawnWheel(x + 48, base - 24);
    const joins = [];
    for (const [wheel, side] of [[wheelA, -48], [wheelB, 48]]) {
      joins.push([chassis, wheel, { x: side - 18, y: 10 }, { x: 0, y: 0 }]);
      joins.push([chassis, wheel, { x: side + 18, y: 10 }, { x: 0, y: 0 }]);
    }
    for (const [a, b, localA, localB] of joins) state.rods.push(createRod(a, b, localA, localB));
    state.carWheels = [wheelA, wheelB];
    state.carBody = chassis;
    return state.carWheels;
  }

  /** A rain of balls and crates from the sky, for instant joyful chaos. */
  function buildRain() {
    for (let i = 0; i < 16; i += 1) {
      const x = 90 + random() * (FIELD.width - 180);
      const y = 90 + random() * 130 - i * 6;
      if (i % 3 === 2) spawnCrate(x, y, random() * 0.6);
      else spawnBall(x, y);
    }
  }

  function clearDynamics() {
    state.bodies = state.bodies.filter((b) => b.isStatic && b.kind === KIND_GROUND);
    state.rods = [];
    state.carWheels = [];
    state.carBody = null;
  }

  function reset() {
    state.bodies = [];
    state.rods = [];
    state.carWheels = [];
    state.carBody = null;
    state.gravity = GRAVITY;
    state.flipped = false;
    buildStatics();
  }

  function flipGravity() {
    state.flipped = !state.flipped;
    state.gravity = state.flipped ? -GRAVITY : GRAVITY;
    for (const body of state.bodies) wake(body);
  }

  function setCarMotor(direction) {
    for (const wheel of state.carWheels) {
      wheel.motor = direction;
      if (direction !== 0) {
        wake(wheel);
        // Wake whatever the wheel is rodded to (the chassis and, through it, the cabin).
        for (const rod of state.rods) {
          if (rod.a === wheel) wake(rod.b);
          if (rod.b === wheel) wake(rod.a);
        }
      }
    }
  }

  // One persistent physics world, so the solver's contact cache survives between steps.
  const physWorld = { bodies: [], rods: [], gravity: GRAVITY, cache: new Map() };

  function step(dt, mouseSpring) {
    physWorld.bodies = state.bodies;
    physWorld.rods = state.rods;
    physWorld.gravity = state.gravity;
    // The car's engine, honestly modelled as what it is: a drive force on the whole
    // drivetrain — chassis and both wheels together, so the rods between them are not
    // stretched by one part outrunning the others. (Letting wheel friction alone tow the
    // chassis through the rod solve proved too feeble; the wheels still spin at road speed,
    // driven by the motor in physics.js, and their grip is what the force pushes through.)
    if (state.carBody && state.carWheels.length > 0) {
      const direction = state.carWheels[0].motor;
      if (direction !== 0) {
        const target = direction * 300;
        for (const part of [state.carBody, ...state.carWheels]) {
          wake(part);
          part.vx += (target - part.vx) * Math.min(1, dt * 4);
        }
      }
    }
    stepWorld(physWorld, dt, mouseSpring);
  }

  reset();

  return {
    state,
    spawnCrate, spawnPlank, spawnBall, spawnWheel, spawnRamp,
    buildTower, buildPyramid, buildCar, buildRain,
    clearDynamics, reset, flipGravity, setCarMotor, step,
  };
}
