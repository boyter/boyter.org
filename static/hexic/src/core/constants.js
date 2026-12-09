// constants.js — every constant from SPEC.md, in one place.
// Values are decisions from the spec; implement verbatim.

// ---- Board geometry (§2.1) ----
export const BOARD_WIDTH = 10;   // columns 0..9
export const BOARD_HEIGHT = 8;   // even cols rows 0..7, odd cols rows 0..8
export const MAX_COLORS = 7;

// A cell exists unless row == BOARD_HEIGHT && col is even.
export function cellExists(col, row) {
  if (col < 0 || col >= BOARD_WIDTH) return false;
  if (row < 0 || row > BOARD_HEIGHT) return false;
  if (row === BOARD_HEIGHT && col % 2 === 0) return false;
  return true;
}

export const LIVE_CELLS = 85; // 5 odd cols * 9 + 5 even cols * 8

// Reference metrics (scale together).
export const PIECE_WIDTH = 64.6;
export const PIECE_HEIGHT = 55.8;
export const LEG_LENGTH = PIECE_WIDTH / 2;          // 32.3
export const HALF_HEIGHT = PIECE_HEIGHT / 2;        // 27.9
export const QUARTER_WIDTH = LEG_LENGTH / 2;        // 16.15
export const THREE_QUARTER_WIDTH = LEG_LENGTH + QUARTER_WIDTH; // 48.45

// Cell centre in pixels.
export function cellX(col) {
  return col * 1.5 * LEG_LENGTH; // = col * 48.45
}
export function cellY(col, row) {
  return PIECE_HEIGHT * (row + (col % 2 === 1 ? 0 : 0.5));
}

// ---- Colours (§2.3) ----
// 1..7 normal, 8 = Flower, 9/10 = Pearl (two orientations).
export const COLOR_FLOWER = MAX_COLORS + 1; // 8
export const COLOR_PEARL_A = MAX_COLORS + 2; // 9
export const COLOR_PEARL_B = MAX_COLORS + 3; // 10

// ---- flowerType (§2.3) ----
export const FLOWER_NONE = 0;
export const FLOWER_FLOWER = 1;
export const FLOWER_PEARL_DOWN = 2; // down-facing pivot
export const FLOWER_PEARL_UP = 3;   // up-facing pivot

// Map a Pearl's flowerType to its colour, and back. The spec does not pin which
// orientation is colour 9 vs 10; we choose down->9, up->10 and stay consistent.
export function pearlColor(flowerType) {
  return flowerType === FLOWER_PEARL_DOWN ? COLOR_PEARL_A : COLOR_PEARL_B;
}
export function pearlFlowerType(color) {
  return color === COLOR_PEARL_A ? FLOWER_PEARL_DOWN : FLOWER_PEARL_UP;
}

export function isSpecialColor(color) {
  return color >= COLOR_FLOWER; // 8, 9, 10
}

// ---- Neighbours (§2.2) ----
// Index order runs counter-clockwise starting at "up".
// deltas[idx] = [dcol, drow] with p = col % 2.
export const NEIGHBOR_DELTAS = [
  [0, -1],   // 0 up
  [-1, -1],  // 1 up-left   (row - p)
  [-1, 1],   // 2 down-left (row + 1 - p)
  [0, 1],    // 3 down
  [1, 1],    // 4 down-right(row + 1 - p)
  [1, -1],   // 5 up-right  (row - p)
];

// Return the 6 neighbour coordinates for (col,row); entry is null if it doesn't exist.
// p-dependent deltas: up-left/up-right use row-p, down-left/down-right use row+1-p.
export function neighbors(col, row) {
  if (!cellExists(col, row)) return null;
  const p = col % 2;
  const deltas = [
    [0, -1],
    [-1, -p],
    [-1, 1 - p],
    [0, 1],
    [1, 1 - p],
    [1, -p],
  ];
  const out = [];
  for (const [dc, dr] of deltas) {
    const nc = col + dc, nr = row + dr;
    out.push(cellExists(nc, nr) ? [nc, nr] : null);
  }
  return out;
}

// ---- Cursor (§3.1) ----
export const START_CURSOR = { col: 4, row: 8, vertex: 0 };

// The three cells selected by cursor (col,row,vertex).
export function cursorTriple(col, row, vertex) {
  const k = Math.floor(row / 2);
  const adj = col % 2 === 1 ? -1 : 0;
  switch (vertex) {
    case 0:
      return [[col, k], [col + 1, k + adj], [col + 1, k + 1 + adj]];
    case 1:
      return [[col, k - 1], [col + 1, k + adj], [col, k]];
    case 2:
      return [[col, k], [col + 1, k + 1 + adj], [col, k + 1]];
    default:
      throw new Error('bad vertex ' + vertex);
  }
}

// ---- Timings (§7.2) — ms ----
export const ROTATE_SPEED = 200;        // per 120° step (60° for Flower pivots, same duration)
export const COLLAPSE_SPEED = 300;
export const FLOWER_COLLAPSE_SPEED = 1000;
export const DROP_ACCEL = 5e-7;         // fall: y = startY + 5e-7 * t^3
export const JIGGLE_LENGTH = 1000;
export const LEVEL_UP_LENGTH = 2500;
export const BOMB_EXPLODE_LENGTH = 3000;
export const HINT_DELAY = 8500;         // idle ms
export const HINT_FLOWER_DELAY = 700;   // if no Flower made yet this level
export const ROTATE_RETRIES = 3;        // steps before a failed rotation
export const SWEEP_INTERVAL = 40;       // Survival lock sweep, ms per cell
export const PLUME_TIME = 1500;         // score popup fade
export const POPUP_DRIFT = 0.03;        // px per ms upward
export const MAX_POPUPS = 20;

// ---- Scoring (§6) ----
export const CLUSTER_BASE = 5;
export const TRIO_BASE = 100;
export const FLOWER_CLUSTER_BASE = 2500;
export const PEARL_CLUSTER_BASE = 25000;
export const CASCADE_BONUS = 10;
export const FLOWER_SCORE = [1000, 1500, 2500];   // [ordinary centre, Flower centre, Pearl centre]
export const PEARL_SCORE = [10000, 15000];        // [centre not Pearl, centre was Pearl]
export const PEARL_FLOWER_SCORE = [200000, 250000]; // [centre not Flower/Pearl, else]

// ---- Survival (§9.3) ----
export const SURVIVAL_WIN_LEVEL = 50;
export const SURVIVAL_CLEAR_BONUS = 250000;

// ---- Timed (§9.2) ----
export const TIME_MAX = 50000;
export const BONUS_TIME = 10000;
export const BONUS_MAX = 5;

// ---- Game types (§9) ----
export const GAME_MARATHON = 0;
export const GAME_TIMED = 1;
export const GAME_SURVIVAL = 2;

// ---- States (§10) ----
export const STATE = {
  LOADING: 'Loading',
  SPLASH: 'Splash',
  MENU: 'Menu',
  DIFFICULTY: 'DifficultySelection',
  GAMESTART: 'GameStart',
  ACTIVE: 'Active',
  PAUSE: 'Pause',
  LEVELUP: 'LevelUp',
  NOMOVES: 'NoMoves',
  GAMEOVER: 'GameOver',
  CONFIRMQUIT: 'Confirm(quit)',
};

// ---- animState (§2.3) ----
export const ANIM = {
  IDLE: 'Idle',
  ROTATING: 'Rotating',
  FALLING: 'Falling',
  COLLAPSING: 'Collapsing',
  FLOWER_COLLAPSE: 'FlowerCollapse',
  JIGGLE: 'Jiggle',
  CHECKED: 'Checked',
};