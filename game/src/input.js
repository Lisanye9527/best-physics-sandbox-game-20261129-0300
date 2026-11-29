// Input for Wobbleworks: the pointer (position in logical yard coordinates, its buttons and
// the piece it is holding) and the keyboard (held keys plus a small queue of pressed actions).
// The canvas is scaled to the window, so every event is converted through the same fit the
// renderer uses.
import { FIELD } from './config.js';

export const ACTION_PAUSE = 1;

export function createInput(canvas) {
  const pointer = { x: 0, y: 0, down: false, downX: 0, downY: 0, inside: false };
  const held = new Set();
  const pressed = new Set();
  let actions = 0;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    return {
      x: (event.clientX - rect.left) / scale,
      y: (event.clientY - rect.top) / scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.downX = p.x;
    pointer.downY = p.y;
    pointer.down = true;
    canvas.setPointerCapture(event.pointerId);
  });
  function release() {
    pointer.down = false;
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  // The yard, not the page, owns the gestures: no scrolling or context menu over it.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    pressed.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyP') {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  return {
    pointer,
    /** -1 while A is held, 1 while D is held, 0 otherwise: the car's motor direction. */
    carDirection() {
      if (held.has('KeyA') || held.has('ArrowLeft')) return -1;
      if (held.has('KeyD') || held.has('ArrowRight')) return 1;
      return 0;
    },
    /** True once per physical press of the key since the last call. */
    takePressed(code) {
      const was = pressed.has(code);
      pressed.delete(code);
      return was;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
