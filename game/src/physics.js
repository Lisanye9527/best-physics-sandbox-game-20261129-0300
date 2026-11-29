// The Wobbleworks physics engine: a small, stable 2D rigid-body solver written for this game.
// Bodies are circles or oriented boxes. Contacts are found with the separating-axis test for
// boxes and closest-point tests for circles, then resolved with sequential impulses over
// several iterations, with friction, restitution, a little positional slop, and sleeping so
// finished constructions settle and stay put. Distance rods join two bodies (the car's axles)
// and a spring joint lets the mouse drag and throw pieces.

export const SHAPE_CIRCLE = 'circle';
export const SHAPE_BOX = 'box';

let nextBodyId = 1;

/** A dynamic or static rigid body. Static bodies have invMass 0 and never move. */
export function createBody(options) {
  const shape = options.shape;
  const density = options.density ?? 1;
  let mass;
  let inertia;
  if (shape === SHAPE_CIRCLE) {
    const area = Math.PI * options.r * options.r;
    mass = area * density * 0.01;
    inertia = 0.5 * mass * options.r * options.r;
  } else {
    const area = 4 * options.hw * options.hh;
    mass = area * density * 0.01;
    inertia = (mass * ((2 * options.hw) ** 2 + (2 * options.hh) ** 2)) / 12;
  }
  const isStatic = options.isStatic === true;
  return {
    id: nextBodyId++,
    shape,
    r: options.r ?? 0,
    hw: options.hw ?? 0,
    hh: options.hh ?? 0,
    x: options.x,
    y: options.y,
    angle: options.angle ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    va: options.va ?? 0,
    invMass: isStatic ? 0 : 1 / mass,
    invInertia: isStatic ? 0 : 1 / inertia,
    friction: options.friction ?? 0.5,
    restitution: options.restitution ?? 0.1,
    isStatic,
    kind: options.kind ?? shape,
    color: options.color ?? '#cccccc',
    asleep: false,
    sleepTime: 0,
    motor: 0, // wheels of the car: -1, 0 or 1 while A / D are held
  };
}

export function wake(body) {
  body.asleep = false;
  body.sleepTime = 0;
}

function rotate(body, vx, vy) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: vx * c - vy * s, y: vx * s + vy * c };
}

/** The body's four corners in world space (boxes only). */
export function boxCorners(body) {
  const corners = [];
  for (const [lx, ly] of [[-body.hw, -body.hh], [body.hw, -body.hh], [body.hw, body.hh], [-body.hw, body.hh]]) {
    const w = rotate(body, lx, ly);
    corners.push({ x: body.x + w.x, y: body.y + w.y });
  }
  return corners;
}

function pointInBox(px, py, box) {
  const dx = px - box.x;
  const dy = py - box.y;
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= box.hw && Math.abs(ly) <= box.hh ? { lx, ly } : null;
}

/** Push one contact into `out` if the shapes overlap; returns nothing. */
function collideCircleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d;
  const ny = dy / d;
  out.push({ a, b, nx, ny, pen: rr - d, px: a.x + nx * a.r, py: a.y + ny * a.r });
}

function collideCircleBox(circle, box, out, flip) {
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const qx = Math.max(-box.hw, Math.min(box.hw, lx));
  const qy = Math.max(-box.hh, Math.min(box.hh, ly));
  let nx;
  let ny;
  let pen;
  let px;
  let py;
  if (qx === lx && qy === ly) {
    // The centre is inside the box: push out along the shallowest face.
    const left = lx + box.hw;
    const right = box.hw - lx;
    const top = ly + box.hh;
    const bottom = box.hh - ly;
    const m = Math.min(left, right, top, bottom);
    let lnx = 0;
    let lny = 0;
    if (m === left) lnx = -1;
    else if (m === right) lnx = 1;
    else if (m === top) lny = -1;
    else lny = 1;
    const w = rotate(box, lnx, lny);
    nx = w.x;
    ny = w.y;
    pen = m + circle.r;
    px = circle.x;
    py = circle.y;
  } else {
    const ddx = lx - qx;
    const ddy = ly - qy;
    const d2 = ddx * ddx + ddy * ddy;
    if (d2 >= circle.r * circle.r) return;
    const d = Math.sqrt(d2) || 0.0001;
    const w = rotate(box, ddx / d, ddy / d);
    nx = w.x;
    ny = w.y;
    pen = circle.r - d;
    const wp = rotate(box, qx, qy);
    px = box.x + wp.x;
    py = box.y + wp.y;
  }
  // The contact normal must point from a to b in the caller's order: (nx, ny) above points
  // from the box toward the circle, so flip it when the circle is a.
  if (flip) out.push({ a: box, b: circle, nx, ny, pen, px, py });
  else out.push({ a: circle, b: box, nx: -nx, ny: -ny, pen, px, py });
}

function collideBoxBox(a, b, out) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestPen = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of boxCorners(a)) {
      const v = p.x * axis.x + p.y * axis.y;
      if (v < minA) minA = v;
      if (v > maxA) maxA = v;
    }
    for (const p of boxCorners(b)) {
      const v = p.x * axis.x + p.y * axis.y;
      if (v < minB) minB = v;
      if (v > maxB) maxB = v;
    }
    const pen = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (pen <= 0) return;
    if (pen < bestPen) {
      bestPen = pen;
      bestAxis = axis;
    }
  }
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: the corners of each box that lie inside the other (up to two kept).
  const points = [];
  for (const p of boxCorners(a)) if (pointInBox(p.x, p.y, b)) points.push(p);
  for (const p of boxCorners(b)) if (pointInBox(p.x, p.y, a)) points.push(p);
  if (points.length === 0) {
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  points.sort((p, q) => (p.x - q.x) || (p.y - q.y));
  const chosen = points.length <= 2 ? points : [points[0], points[points.length - 1]];
  for (const p of chosen) out.push({ a, b, nx, ny, pen: bestPen, px: p.x, py: p.y });
}

/** Is the world point (px, py) inside this body? Used to pick pieces up with the mouse. */
export function bodyContains(body, px, py) {
  if (body.shape === SHAPE_CIRCLE) {
    const dx = px - body.x;
    const dy = py - body.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  return pointInBox(px, py, body) !== null;
}

export function collide(a, b, out) {
  if (a.shape === SHAPE_CIRCLE && b.shape === SHAPE_CIRCLE) collideCircleCircle(a, b, out);
  else if (a.shape === SHAPE_CIRCLE) collideCircleBox(a, b, out, false);
  else if (b.shape === SHAPE_CIRCLE) collideCircleBox(b, a, out, true);
  else collideBoxBox(a, b, out);
}

/** Velocity of the point (px, py) on a body. */
function pointVelocity(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.va * ry, y: body.vy + body.va * rx };
}

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.va += (rx * iy - ry * ix) * body.invInertia;
}

const ITERATIONS = 10;
const SLOP = 0.5;
const POSITION_PERCENT = 0.2;
const SLEEP_DELAY = 0.45; // seconds of near-stillness before a body sleeps

/** A rigid distance rod between two bodies, fixed at local anchor points. */
export function createRod(a, b, localA, localB) {
  const wa = { x: a.x + rotate(a, localA.x, localA.y).x, y: a.y + rotate(a, localA.x, localA.y).y };
  const wb = { x: b.x + rotate(b, localB.x, localB.y).x, y: b.y + rotate(b, localB.x, localB.y).y };
  return { a, b, localA, localB, length: Math.hypot(wb.x - wa.x, wb.y - wa.y) };
}

function rodAnchors(rod) {
  const ra = rotate(rod.a, rod.localA.x, rod.localA.y);
  const rb = rotate(rod.b, rod.localB.x, rod.localB.y);
  return {
    ax: rod.a.x + ra.x, ay: rod.a.y + ra.y, rax: ra.x, ray: ra.y,
    bx: rod.b.x + rb.x, by: rod.b.y + rb.y, rbx: rb.x, rby: rb.y,
  };
}

function solveRod(rod, dt) {
  const { a, b } = rod;
  if (a.invMass === 0 && b.invMass === 0) return;
  const p = rodAnchors(rod);
  let dx = p.bx - p.ax;
  let dy = p.by - p.ay;
  const d = Math.hypot(dx, dy) || 0.0001;
  dx /= d;
  dy /= d;
  const error = d - rod.length;
  const va = pointVelocity(a, p.ax, p.ay);
  const vb = pointVelocity(b, p.bx, p.by);
  const rel = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  const raCross = p.rax * dy - p.ray * dx;
  const rbCross = p.rbx * dy - p.rby * dx;
  const massSum = a.invMass + b.invMass + a.invInertia * raCross * raCross + b.invInertia * rbCross * rbCross;
  if (massSum === 0) return;
  // A plain velocity-level distance constraint: kill the relative velocity along the rod
  // and lean on the length error only gently. Stiffer biases fight the wheel contacts and
  // the car stops dead; this soft version is what lets it roll.
  const lambda = -(rel + error * 0.35) / massSum;
  applyImpulse(a, -lambda * dx, -lambda * dy, p.ax, p.ay);
  applyImpulse(b, lambda * dx, lambda * dy, p.bx, p.by);
}

function solveContact(contact, dt) {
  const { a, b, nx, ny } = contact;
  const va = pointVelocity(a, contact.px, contact.py);
  const vb = pointVelocity(b, contact.px, contact.py);
  const relN = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const rax = contact.px - a.x;
  const ray = contact.py - a.y;
  const rbx = contact.px - b.x;
  const rby = contact.py - b.y;
  const raCrossN = rax * ny - ray * nx;
  const rbCrossN = rbx * ny - rby * nx;
  const massN = a.invMass + b.invMass + a.invInertia * raCrossN * raCrossN + b.invInertia * rbCrossN * rbCrossN;
  if (massN === 0) return;
  // The bias is a target separating velocity: enough to ease the overlap out over a few
  // steps (0.2 of it per step), or the bounce a fast impact earns, whichever is larger.
  const restitution = relN < -60 ? Math.max(a.restitution, b.restitution) : 0;
  const positionBias = Math.min((Math.max(contact.pen - SLOP, 0) * POSITION_PERCENT) / dt, 500);
  const bias = Math.max(positionBias, restitution > 0 ? -restitution * relN : 0);
  let lambda = -(relN - bias) / massN;
  const oldAccumulated = contact.accumulated ?? 0;
  contact.accumulated = Math.max(oldAccumulated + lambda, 0);
  lambda = contact.accumulated - oldAccumulated;
  applyImpulse(a, -lambda * nx, -lambda * ny, contact.px, contact.py);
  applyImpulse(b, lambda * nx, lambda * ny, contact.px, contact.py);

  // Friction, clamped by the normal impulse just applied.
  const va2 = pointVelocity(a, contact.px, contact.py);
  const vb2 = pointVelocity(b, contact.px, contact.py);
  const tx = -ny;
  const ty = nx;
  const relT = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const raCrossT = rax * ty - ray * tx;
  const rbCrossT = rbx * ty - rby * tx;
  const massT = a.invMass + b.invMass + a.invInertia * raCrossT * raCrossT + b.invInertia * rbCrossT * rbCrossT;
  if (massT === 0) return;
  let lambdaT = -relT / massT;
  const maxFriction = Math.sqrt(a.friction * b.friction) * contact.accumulated;
  const oldT = contact.accumulatedT ?? 0;
  contact.accumulatedT = Math.max(-maxFriction, Math.min(maxFriction, oldT + lambdaT));
  lambdaT = contact.accumulatedT - oldT;
  applyImpulse(a, -lambdaT * tx, -lambdaT * ty, contact.px, contact.py);
  applyImpulse(b, lambdaT * tx, lambdaT * ty, contact.px, contact.py);
}

/**
 * Advance the world one fixed step. `world` is { bodies, rods, gravity }.
 * The mouse spring, when given, is { body, localX, localY, targetX, targetY }.
 */
export function stepWorld(world, dt, mouseSpring) {
  const { bodies, rods } = world;
  for (const body of bodies) {
    if (body.invMass === 0 || body.asleep) continue;
    body.vy += world.gravity * dt;
    if (body.motor !== 0 && body.shape === SHAPE_CIRCLE) {
      // A driven wheel: ease its spin toward the motor speed.
      const target = body.motor * 13;
      body.va += (target - body.va) * Math.min(1, dt * 10);
    }
    body.vx *= 0.999;
    body.vy *= 0.999;
    body.va *= 0.995;
  }
  // The mouse spring pulls its body toward the cursor before the solve.
  if (mouseSpring && mouseSpring.body.invMass > 0) {
    const body = mouseSpring.body;
    wake(body);
    const anchor = rotate(body, mouseSpring.localX, mouseSpring.localY);
    const px = body.x + anchor.x;
    const py = body.y + anchor.y;
    const pv = pointVelocity(body, px, py);
    const stiffness = 700;
    let fx = (mouseSpring.targetX - px) * stiffness - pv.x * 30;
    let fy = (mouseSpring.targetY - py) * stiffness - pv.y * 30;
    const maxForce = 260000;
    fx = Math.max(-maxForce, Math.min(maxForce, fx));
    fy = Math.max(-maxForce, Math.min(maxForce, fy));
    applyImpulse(body, fx * dt, fy * dt, px, py);
  }
  for (const body of bodies) {
    if (body.invMass === 0) continue;
    if (body.asleep) {
      // A driven wheel wakes itself; everything else that sleeps braces like a static.
      if (body.motor !== 0) wake(body);
      else {
        body.vx = 0;
        body.vy = 0;
        body.va = 0;
        continue;
      }
    }
    body.prevX = body.x;
    body.prevY = body.y;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.va * dt;
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.asleep && b.asleep) continue;
      // Cheap bounds check before the real test.
      const ra = a.shape === SHAPE_CIRCLE ? a.r : Math.hypot(a.hw, a.hh);
      const rb = b.shape === SHAPE_CIRCLE ? b.r : Math.hypot(b.hw, b.hh);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
      const before = contacts.length;
      collide(a, b, contacts);
      if (contacts.length > before && (a.asleep || b.asleep)) {
        const other = a.asleep ? b : a;
        const speed = Math.hypot(other.vx, other.vy) + Math.abs(other.va) * 30;
        if (speed > 40) {
          // A real impact wakes the neighbourhood, not just the body touched: a sleeping
          // stack otherwise braces like one infinite mass and swallows the blow.
          const hit = contacts[before];
          for (const body of bodies) {
            if (body.asleep && Math.hypot(body.x - hit.px, body.y - hit.py) < 190) wake(body);
          }
          wake(a);
          wake(b);
        }
      }
    }
  }
  // Warm starting: match each fresh contact to last step's contact at the same spot and
  // re-apply its accumulated impulses up front. Stacks stand far steadier with it.
  const cache = world.cache ?? new Map();
  const freshCache = new Map();
  for (const contact of contacts) {
    const key = `${contact.a.id}|${contact.b.id}|${Math.round(contact.px / 10)}|${Math.round(contact.py / 10)}`;
    contact.key = key;
    const old = cache.get(key);
    if (old) {
      contact.accumulated = old.accumulated;
      contact.accumulatedT = old.accumulatedT;
      const tx = -contact.ny;
      const ty = contact.nx;
      const ix = contact.nx * contact.accumulated + tx * (contact.accumulatedT ?? 0);
      const iy = contact.ny * contact.accumulated + ty * (contact.accumulatedT ?? 0);
      applyImpulse(contact.a, -ix, -iy, contact.px, contact.py);
      applyImpulse(contact.b, ix, iy, contact.px, contact.py);
    }
    freshCache.set(key, contact);
  }
  world.cache = freshCache;
  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    for (const rod of rods) solveRod(rod, dt);
    for (const contact of contacts) solveContact(contact, dt);
  }
  // Position projection for the rods: after the velocity solve, walk each rod's length
  // error off directly, split by inverse mass. It keeps assemblies (the car) at their built
  // shape without the velocity bias having to fight the contacts.
  for (const rod of rods) {
    const p = rodAnchors(rod);
    const dx = p.bx - p.ax;
    const dy = p.by - p.ay;
    const d = Math.hypot(dx, dy) || 0.0001;
    const error = d - rod.length;
    if (Math.abs(error) < 1.5) continue; // a dead zone, so a resting assembly is left alone
    const totalInv = rod.a.invMass + rod.b.invMass;
    if (totalInv === 0) continue;
    const cx = (dx / d) * (error - Math.sign(error) * 1.5) * 0.5;
    const cy = (dy / d) * (error - Math.sign(error) * 1.5) * 0.5;
    rod.a.x += cx * (rod.a.invMass / totalInv);
    rod.a.y += cy * (rod.a.invMass / totalInv);
    rod.b.x -= cx * (rod.b.invMass / totalInv);
    rod.b.y -= cy * (rod.b.invMass / totalInv);
  }
  // Sleeping, judged by movement rather than raw velocity: gravity alone re-adds 25 px/s
  // every step, so a resting body always *looks* fast for one instant. A body that barely
  // moved for a while sleeps and braces the others like a static. Driven wheels never sleep,
  // and neither does anything rodded to one — a sleeping chassis would brick its own car.
  const driven = new Set();
  for (const body of bodies) if (body.motor !== 0) driven.add(body.id);
  for (const rod of rods) {
    if (driven.has(rod.a.id)) driven.add(rod.b.id);
    if (driven.has(rod.b.id)) driven.add(rod.a.id);
  }
  for (const body of bodies) {
    if (body.invMass === 0 || body.asleep) continue;
    if (driven.has(body.id)) {
      body.sleepTime = 0;
      continue;
    }
    const moved = Math.hypot(body.x - (body.prevX ?? body.x), body.y - (body.prevY ?? body.y));
    const speed = Math.hypot(body.vx, body.vy);
    if (moved < 0.9 && speed < 40 && Math.abs(body.va) < 0.4) {
      body.sleepTime += dt;
      if (body.sleepTime > SLEEP_DELAY) {
        body.asleep = true;
        body.vx = 0;
        body.vy = 0;
        body.va = 0;
      }
    } else {
      body.sleepTime = 0;
    }
  }
}
