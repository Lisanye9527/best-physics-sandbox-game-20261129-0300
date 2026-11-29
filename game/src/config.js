// Every tuning number and colour for Wobbleworks in one place. The yard is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 656 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Downward pull in px/s^2; G flips its sign. */
export const GRAVITY = 1500;

export const PALETTE = {
  sky: '#aee3f5',
  skyLow: '#e8f7ee',
  hill: '#8fd0a0',
  hillFar: '#bfe6c8',
  ground: '#7a5c3e',
  groundTop: '#5da75d',
  cloud: '#ffffff',
  panel: '#26324a',
  panelEdge: '#f5f7fa',
  text: '#f5f7fa',
  muted: '#9fb2cc',
  accent: '#ffb703',
  danger: '#ef476f',
};

export const CRATE_COLORS = ['#e07a5f', '#f2cc8f', '#81b29a', '#5f8dd3', '#c77dba', '#e76f51'];
export const BALL_COLORS = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#9b5de5'];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Toolbar geometry: the bar across the top of the yard, its tool buttons in order. */
export const TOOLS = [
  { id: 'drag', label: 'Drag' },
  { id: 'crate', label: 'Crate' },
  { id: 'plank', label: 'Plank' },
  { id: 'ball', label: 'Ball' },
  { id: 'wheel', label: 'Wheel' },
  { id: 'ramp', label: 'Ramp' },
  { id: 'eraser', label: 'Erase' },
];

export const SCENES = [
  { id: 'tower', label: 'Tower' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'car', label: 'Car' },
  { id: 'rain', label: 'Rain' },
];

export const ACTIONS = [
  { id: 'pause', label: 'Pause' },
  { id: 'flip', label: 'Gravity' },
  { id: 'clear', label: 'Clear' },
];
