// The Wobbleworks renderer: paints the yard (sky, hills, clouds, ground), every body with its
// own little drawing (crates with a cross brace, planks with grain, wheels with spokes), the
// rods, the toolbar across the top, a ghost of the piece about to drop, and the overlays.
// It also owns the toolbar layout, so the drawing and the click handling never disagree.
import { ACTIONS, FIELD, FONT, PALETTE, SCENES, TOOLS } from './config.js';
import { boxCorners, SHAPE_CIRCLE } from './physics.js';
import { KIND_BALL, KIND_CAR_BODY, KIND_CRATE, KIND_PLANK, KIND_RAMP, KIND_WHEEL } from './world.js';

export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

const BAR_HEIGHT = 64;

/** Button rectangles in logical coordinates: tools, then scenes, then actions. */
export function toolbarLayout() {
  const buttons = [];
  let x = 158;
  for (const tool of TOOLS) {
    buttons.push({ group: 'tool', id: tool.id, label: tool.label, x, y: 12, w: 78, h: 40 });
    x += 84;
  }
  x += 4;
  for (const scene of SCENES) {
    buttons.push({ group: 'scene', id: scene.id, label: scene.label, x, y: 12, w: 66, h: 40 });
    x += 71;
  }
  x += 4;
  for (const action of ACTIONS) {
    buttons.push({ group: 'action', id: action.id, label: action.label, x, y: 12, w: 62, h: 40 });
    x += 67;
  }
  return buttons;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    // main.js keeps the backing store proportional to the field, so this is the draw scale.
    return canvas.width / FIELD.width;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawScenery(state) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.sky);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Clouds: fixed, friendly blobs.
    ctx.fillStyle = PALETTE.cloud;
    for (const [cx, cy, s] of [[170, 120, 1], [520, 84, 0.7], [880, 132, 1.15], [1150, 92, 0.8]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 30 * s, cy + 6 * s, 34 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 32 * s, cy + 6 * s, 36 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rolling hills behind the yard.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      ctx.lineTo(x, FIELD.groundY - 60 - Math.sin(x * 0.006 + 1.2) * 34);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.hill;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      ctx.lineTo(x, FIELD.groundY - 22 - Math.sin(x * 0.009 + 4.1) * 18);
    }
    ctx.lineTo(FIELD.width, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    // The ground itself: grass strip over soil.
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 12);
    if (state.flipped) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText('GRAVITY IS UPSIDE DOWN', FIELD.width - 14, FIELD.groundY - 14);
    }
  }

  function drawBody(body) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.shape === SHAPE_CIRCLE) {
      ctx.beginPath();
      ctx.arc(0, 0, body.r, 0, Math.PI * 2);
      ctx.fillStyle = body.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.stroke();
      if (body.kind === KIND_WHEEL) {
        ctx.strokeStyle = '#cfd8e3';
        ctx.lineWidth = 5;
        for (let i = 0; i < 4; i += 1) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos((i * Math.PI) / 2) * (body.r - 4), Math.sin((i * Math.PI) / 2) * (body.r - 4));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd166';
        ctx.fill();
      } else if (body.kind === KIND_BALL) {
        ctx.beginPath();
        ctx.arc(-body.r * 0.35, -body.r * 0.35, body.r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fill();
      }
    } else {
      const w = body.hw * 2;
      const h = body.hh * 2;
      roundRect(-body.hw, -body.hh, w, h, body.kind === KIND_CAR_BODY ? 8 : 4);
      ctx.fillStyle = body.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.stroke();
      if (body.kind === KIND_CRATE) {
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-body.hw + 4, -body.hh + 4);
        ctx.lineTo(body.hw - 4, body.hh - 4);
        ctx.moveTo(body.hw - 4, -body.hh + 4);
        ctx.lineTo(-body.hw + 4, body.hh - 4);
        ctx.stroke();
      } else if (body.kind === KIND_PLANK || body.kind === KIND_RAMP) {
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 2;
        for (const gy of [-0.4, 0, 0.4]) {
          ctx.beginPath();
          ctx.moveTo(-body.hw + 6, gy * body.hh);
          ctx.lineTo(body.hw - 6, gy * body.hh);
          ctx.stroke();
        }
      } else if (body.kind === KIND_CAR_BODY) {
        // The cabin is part of the chassis drawing: a yellow cab with a window, in body space.
        roundRect(-42, -body.hh - 24, 64, 24, 7);
        ctx.fillStyle = '#ffd166';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.stroke();
        roundRect(-34, -body.hh - 19, 42, 13, 4);
        ctx.fillStyle = '#bde0fe';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawRods(state) {
    ctx.strokeStyle = 'rgba(38,50,74,0.65)';
    ctx.lineWidth = 3;
    for (const rod of state.rods) {
      const ax = rod.a.x + (rod.localA.x * Math.cos(rod.a.angle) - rod.localA.y * Math.sin(rod.a.angle));
      const ay = rod.a.y + (rod.localA.x * Math.sin(rod.a.angle) + rod.localA.y * Math.cos(rod.a.angle));
      const bx = rod.b.x + (rod.localB.x * Math.cos(rod.b.angle) - rod.localB.y * Math.sin(rod.b.angle));
      const by = rod.b.y + (rod.localB.x * Math.sin(rod.b.angle) + rod.localB.y * Math.cos(rod.b.angle));
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  function drawToolbar(ui) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, BAR_HEIGHT);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, BAR_HEIGHT, FIELD.width, 3);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('WOBBLE', 14, 30);
    ctx.fillText('WORKS', 14, 50);
    ctx.font = `600 10px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    // (the two-word logo stacks; the tagline sits under the bar's buttons instead)
    for (const button of toolbarLayout()) {
      const active = (button.group === 'tool' && ui.tool === button.id)
        || (button.group === 'action' && button.id === 'pause' && ui.screen === SCREEN_PAUSED);
      roundRect(button.x, button.y, button.w, button.h, 9);
      ctx.fillStyle = active ? PALETTE.accent : '#3b4a68';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.stroke();
      ctx.fillStyle = active ? '#26324a' : PALETTE.text;
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(button.label, button.x + button.w / 2, button.y + 25);
    }
  }

  function drawGhost(ui) {
    if (!ui.ghost) return;
    const { x, y, angle, tool } = ui.ghost;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#26324a';
    ctx.lineWidth = 2;
    if (tool === 'crate') ctx.fillRect(-26, -26, 52, 52);
    else if (tool === 'plank' || tool === 'ramp') ctx.fillRect(-(tool === 'ramp' ? 92 : 78), -11, tool === 'ramp' ? 184 : 156, 22);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, tool === 'wheel' ? 24 : 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.stroke();
    ctx.restore();
  }

  /** ui: { tool, screen, ghost, dragLine, pieces, hint } */
  function draw(state, ui) {
    const scale = fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawScenery(state);
    drawRods(state);
    for (const body of state.bodies) {
      if (body.kind === 'ground') continue;
      drawBody(body);
    }
    drawGhost(ui);
    if (ui.dragLine) {
      ctx.strokeStyle = 'rgba(38,50,74,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(ui.dragLine.x1, ui.dragLine.y1);
      ctx.lineTo(ui.dragLine.x2, ui.dragLine.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawToolbar(ui);
    // The hint line along the bottom.
    ctx.fillStyle = 'rgba(38,50,74,0.82)';
    roundRect(10, FIELD.height - 34, 700, 26, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(ui.hint, 20, FIELD.height - 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(38,50,74,0.82)';
    roundRect(FIELD.width - 150, FIELD.height - 34, 140, 26, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${ui.pieces} pieces`, FIELD.width - 20, FIELD.height - 16);
    if (ui.screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(20,26,40,0.45)';
      ctx.fillRect(0, BAR_HEIGHT, FIELD.width, FIELD.height - BAR_HEIGHT);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 54px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText('Space or the Pause button to play again', FIELD.width / 2, FIELD.height / 2 + 34);
    }
  }

  return { draw };
}

export { boxCorners };
