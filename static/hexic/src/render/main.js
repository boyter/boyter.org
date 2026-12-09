// main.js — game loop, input, HUD, menus, sound, juice, save/resume.
// Wires the core Game to the Canvas renderer, the Animator, a particle system,
// a WebAudio synth, and localStorage save/resume.

import { Game } from '../core/game.js';
import { Renderer, PALETTE } from './renderer.js';
import { Animator } from './anim.js';
import { sound } from './sound.js';
import { ParticleSystem } from './particles.js';
import { SAVE_VERSION, serializeGame, deserializeGame } from '../core/save.js';
import {
  GAME_MARATHON, GAME_TIMED, GAME_SURVIVAL, STATE,
  BOARD_WIDTH, BOARD_HEIGHT, HINT_DELAY, LEVEL_UP_LENGTH,
  FLOWER_FLOWER, FLOWER_PEARL_DOWN, FLOWER_PEARL_UP,
  cursorTriple, cellExists, cellX, cellY,
} from '../core/constants.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const renderer = new Renderer(canvas);
const animator = new Animator();
const particles = new ParticleSystem();

const MODE_MAP = { marathon: GAME_MARATHON, timed: GAME_TIMED, survival: GAME_SURVIVAL };

let game = null;
let visualGrid = null;
let screen = 'menu';
let paused = false;
let gameOver = false;
let hint = null;
let hintRescan = 0;
let pendingLevelUp = false;
let selectedDifficulty = 'medium';
let lastTs = 0;
let toastTimer = null;
let vertices = [];
let cascadeCount = 0;      // cascade index within the current move (for pitch)
let victoryAnim = null;    // staged win-collapse (§9.1)
let levelUpAnim = null;    // 2500 ms level-up flourish (§9.1)

const LEVEL_UP_POP_IN = 700; // ms for the new-board pop-in wave
const VICTORY_POP_DUR = 350; // ms per piece pop during the win collapse

// ---- Save / resume (localStorage, one slot per mode — §13.3) ----

const SAVE_PREFIX = 'hexic.save.';
const saveKey = (gameType) => SAVE_PREFIX + gameType;

function saveGameToStorage(g) {
  try { localStorage.setItem(saveKey(g.gameType), JSON.stringify(serializeGame(g))); }
  catch { /* storage unavailable / full */ }
}
function loadSaveFromStorage(gameType) {
  try {
    const raw = localStorage.getItem(saveKey(gameType));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}
function clearSaveFromStorage(gameType) {
  try { localStorage.removeItem(saveKey(gameType)); } catch { /* ignore */ }
}
function autosave() {
  if (game && !game.won && game.state !== STATE.GAMEOVER) saveGameToStorage(game);
}

// ---- Vertex enumeration (for mouse aiming) ----

function enumerateVertices() {
  const seen = new Set();
  const result = [];
  for (let col = 0; col < BOARD_WIDTH; col++) {
    for (let row = 0; row <= 17; row++) {
      for (let vertex = 0; vertex < 3; vertex++) {
        const cells = cursorTriple(col, row, vertex);
        if (!cells.every(([c, r]) => cellExists(c, r))) continue;
        const key = cells.map(([c, r]) => c + ',' + r).sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        let sx = 0, sy = 0;
        for (const [c, r] of cells) { sx += cellX(c); sy += cellY(c, r); }
        result.push({ cursor: { col, row, vertex }, x: sx / 3, y: sy / 3 });
      }
    }
  }
  return result;
}

// ---- Screens ----

function showScreen(name) {
  $('menu').classList.toggle('active', name === 'menu');
  $('game').classList.toggle('active', name === 'game');
  if (name === 'menu') refreshMenu();
  if (name === 'game') requestAnimationFrame(() => renderer.resize());
}

function showToast(msg, duration = 2200) {
  const toast = $('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

// ---- Menu: offer resume when a save exists (§13.3) ----

function refreshMenu() {
  document.querySelectorAll('.card').forEach((card) => {
    const mode = MODE_MAP[card.dataset.mode];
    const save = loadSaveFromStorage(mode);
    const resumeEl = card.querySelector('.resume');
    if (!resumeEl) return;
    if (save && save.version === SAVE_VERSION) {
      const lvl = save.gameType === GAME_SURVIVAL
        ? 'Round ' + (save.survivalLevel + 1)
        : 'Level ' + (save.level + 1);
      resumeEl.querySelector('.resume-info').textContent =
        'Score ' + Math.floor(save.score).toLocaleString() + ' · ' + lvl;
      resumeEl.style.display = '';
    } else {
      resumeEl.style.display = 'none';
    }
  });
}

// ---- Game lifecycle ----

function makeVisualGrid() {
  const grid = [];
  for (let col = 0; col < BOARD_WIDTH; col++) {
    const column = [];
    for (let row = 0; row <= BOARD_HEIGHT; row++) column.push(null);
    grid.push(column);
  }
  return grid;
}

function syncVisualGrid() {
  for (let col = 0; col < BOARD_WIDTH; col++) {
    for (let row = 0; row <= BOARD_HEIGHT; row++) {
      visualGrid[col][row] = game.board.get(col, row);
    }
  }
}

function resetTransientState() {
  paused = false;
  gameOver = false;
  hint = null;
  hintRescan = 0;
  pendingLevelUp = false;
  cascadeCount = 0;
  victoryAnim = null;
  levelUpAnim = null;
  animator.active = false;
  animator.popups = [];
  particles.clear();
  $('overlay-pause').classList.remove('active');
  $('overlay-over').classList.remove('active');
}

function startGame(mode) {
  game = new Game(mode, selectedDifficulty, (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
  game.rotationMode = getRotationMode();
  visualGrid = makeVisualGrid();
  syncVisualGrid();
  resetTransientState();
  screen = 'game';
  setupHUDForMode(mode);
  showScreen('game');
  saveGameToStorage(game); // autosave the initial state
  sound.unlock();
}

function resumeGame(mode) {
  const data = loadSaveFromStorage(mode);
  if (!data) { startGame(mode); return; }
  try {
    game = deserializeGame(data);
    game.rotationMode = getRotationMode();
  } catch {
    clearSaveFromStorage(mode);
    startGame(mode);
    return;
  }
  visualGrid = makeVisualGrid();
  syncVisualGrid();
  resetTransientState();
  screen = 'game';
  setupHUDForMode(game.gameType);
  showScreen('game');
  sound.unlock();
}

function setupHUDForMode(mode) {
  const clockItem = $('hud-clock');
  if (mode === GAME_TIMED) {
    clockItem.style.display = '';
    $('hud-level-label').textContent = 'Level';
    $('hud-mid-label').textContent = 'Combos';
  } else if (mode === GAME_SURVIVAL) {
    clockItem.style.display = 'none';
    $('hud-level-label').textContent = 'Round';
    $('hud-mid-label').textContent = 'Bonus';
  } else {
    clockItem.style.display = 'none';
    $('hud-level-label').textContent = 'Level';
    $('hud-mid-label').textContent = 'Combos';
  }
}

function quitToMenu() {
  if (game && !game.won && game.state !== STATE.GAMEOVER) saveGameToStorage(game);
  screen = 'menu';
  game = null;
  paused = false;
  gameOver = false;
  hint = null;
  victoryAnim = null;
  levelUpAnim = null;
  animator.active = false;
  showScreen('menu');
}

// ---- Juice helpers ----

function pieceColorForParticles(piece) {
  if (!piece) return '#888';
  if (piece.flowerType === FLOWER_FLOWER) return '#ffd23e';
  if (piece.flowerType === FLOWER_PEARL_DOWN || piece.flowerType === FLOWER_PEARL_UP) return '#dfe6ee';
  return PALETTE[piece.color] || '#888';
}

// Wire the animator's phase hooks to sound + particles so effects land in sync
// with the animation.
animator.effects = {
  onCollapse(removed) {
    let count = 0;
    for (const { col, row, piece } of removed) {
      const [px, py] = renderer.toScreen(col, row);
      particles.burst(px, py, pieceColorForParticles(piece), 8,
        { speed: 0.13, life: 500, size: 2.6 });
      count++;
    }
    if (count > 0) {
      sound.pop(cascadeCount % 10);
      if (count >= 6) renderer.shake(3, 160);
    }
  },
  onScore(ev) {
    if (ev.kind === 'cluster') {
      sound.match(ev.cells.length, cascadeCount);
    } else if (ev.kind === 'trio') {
      sound.trio();
      renderer.flash('#fff8d0', 200, 0.25);
    } else if (ev.kind === 'flower') {
      sound.flower();
      renderer.flash('#ffd23e', 300, 0.35);
      renderer.shake(6, 320);
      const [cx, cy] = renderer.toScreen(ev.cells[0][0], ev.cells[0][1]);
      particles.burst(cx, cy, '#ffd23e', 30, { speed: 0.26, life: 800, size: 3.5 });
      if (ev.promotion && ev.promotion.type === 'pearl') {
        sound.pearl();
        renderer.flash('#ffffff', 450, 0.5);
        renderer.shake(9, 420);
        particles.burst(cx, cy, '#dfe6ee', 40, { speed: 0.3, life: 900, size: 4 });
      }
    }
    cascadeCount++;
  },
  onRotate() { /* rotation whoosh is played once per move in doRotate */ },
  onFall() { /* soft landing — intentionally silent */ },
};

// ---- Moves ----

function clearHint() { hint = null; hintRescan = 0; }

function doRotate(direction) {
  if (screen !== 'game' || !game || paused || gameOver || animator.active) return;
  if (victoryAnim || levelUpAnim) return;
  if (!game.canRotate()) return;
  clearHint();
  cascadeCount = 0;
  sound.rotate();
  const beforeGrid = visualGrid.map((col) => col.slice());
  const res = game.attemptRotation(direction);
  if (!res.ok) return;
  if (res.kind === 'failed') sound.fail();
  if (res.levelUp) pendingLevelUp = true;
  if (res.events && res.events.length) {
    animator.start(beforeGrid, res.events, onMoveComplete);
  } else {
    syncVisualGrid();
    onMoveComplete();
  }
}

function onMoveComplete() {
  syncVisualGrid();
  if (game.won) { startVictoryCollapse(); return; }
  if (game.state === STATE.GAMEOVER) { showGameOver(false, game.loseReason); return; }
  if (pendingLevelUp) {
    pendingLevelUp = false;
    startLevelUpFlourish();
  }
  autosave();
}

// ---- Victory: staged 0–8 s collapse, then the victory screen (§9.1) ----

function startVictoryCollapse() {
  const pieces = [];
  for (let col = 0; col < BOARD_WIDTH; col++) {
    for (let row = 0; row <= BOARD_HEIGHT; row++) {
      const p = visualGrid[col] ? visualGrid[col][row] : null;
      if (p) pieces.push({ col, row, piece: p, delay: Math.random() * 8000, popped: false, popStart: 0 });
    }
  }
  victoryAnim = { pieces, startTime: performance.now(), popCount: 0 };
  clearSaveFromStorage(game.gameType); // the game is over — nothing to resume
  sound.win();
  renderer.flash('#ffffff', 500, 0.4);
}

function renderVictory(now) {
  const ctx = renderer.ctx;
  renderer.beginShake();
  let allDone = true;
  for (const vp of victoryAnim.pieces) {
    const elapsed = now - victoryAnim.startTime;
    if (!vp.popped) {
      if (elapsed >= vp.delay) {
        vp.popped = true;
        vp.popStart = now;
        const [px, py] = renderer.toScreen(vp.col, vp.row);
        particles.burst(px, py, pieceColorForParticles(vp.piece), 10,
          { speed: 0.16, life: 600, size: 3 });
        victoryAnim.popCount++;
        if (victoryAnim.popCount % 3 === 0) sound.pop(victoryAnim.popCount % 12);
      } else {
        allDone = false;
        const [px, py] = renderer.toScreen(vp.col, vp.row);
        renderer.drawPiece(px, py, vp.piece);
      }
    }
    if (vp.popped) {
      const pe = now - vp.popStart;
      if (pe < VICTORY_POP_DUR) {
        allDone = false;
        const t = pe / VICTORY_POP_DUR;
        const scaleMul = t < 0.35 ? 1 + 0.9 * (t / 0.35)
          : Math.max(0.001, 1.9 * (1 - (t - 0.35) / 0.65));
        const alpha = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
        const [px, py] = renderer.toScreen(vp.col, vp.row);
        renderer.drawPiece(px, py, vp.piece, { scaleMul, alpha });
      }
    }
  }
  renderer.endShake();
  particles.render(ctx);
  renderer.drawFlash();

  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8b94a7';
  ctx.fillText('click to skip', renderer.cssW / 2, renderer.cssH - 14);
  ctx.restore();

  if (allDone) {
    victoryAnim = null;
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        if (visualGrid[col]) visualGrid[col][row] = null;
      }
    }
    showGameOver(true);
  }
}

// ---- Level-up flourish: 2500 ms banner + new-board pop-in wave (§9.1) ----

function startLevelUpFlourish() {
  levelUpAnim = { startTime: performance.now(), duration: LEVEL_UP_LENGTH, level: game.level + 1 };
  sound.levelUp();
  renderer.flash('#4fc3f7', 350, 0.3);
  // Confetti burst.
  const colors = ['#e8452c', '#f28322', '#f2ce2d', '#54b83c', '#2d9ee0', '#9248ad', '#e84a8f'];
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * renderer.cssW;
    particles.burst(x, renderer.cssH * 0.3, colors[i % colors.length], 12,
      { speed: 0.2, life: 1200, size: 3, gravity: 0.0004, spread: Math.PI * 2 });
  }
}

function easeOutBack(t) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function levelUpPieceScale(col, row, popElapsed) {
  const delay = (col + row) * 18; // diagonal wave
  const t = (popElapsed - delay) / 320;
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return easeOutBack(t);
}

function drawLevelUpBanner(now) {
  const elapsed = now - levelUpAnim.startTime;
  const dur = levelUpAnim.duration;
  if (elapsed >= dur) { levelUpAnim = null; return; }
  const ctx = renderer.ctx;
  let scale = 1, alpha = 1;
  if (elapsed < 300) {
    const t = elapsed / 300;
    scale = 0.5 + 0.5 * easeOutBack(t);
    alpha = t;
  } else if (elapsed > dur - 400) {
    alpha = Math.max(0, (dur - elapsed) / 400);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(renderer.cssW / 2, renderer.cssH / 2);
  ctx.scale(scale, scale);
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#4fc3f7';
  ctx.shadowBlur = 30;
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#06121c';
  ctx.strokeText('LEVEL ' + levelUpAnim.level, 0, 0);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('LEVEL ' + levelUpAnim.level, 0, 0);
  ctx.restore();
}

// ---- Game over ----

function showGameOver(won, reason) {
  gameOver = true;
  clearHint();
  clearSaveFromStorage(game.gameType);
  if (!won && reason === 'bomb exploded' && game.bombExplodeCell) {
    // Explosion juice, then reveal the overlay so the blast is visible.
    const [c, r] = game.bombExplodeCell;
    const [px, py] = renderer.toScreen(c, r);
    sound.explode();
    renderer.shake(14, 600);
    renderer.flash('#ff6b33', 450, 0.6);
    particles.burst(px, py, '#ff6b33', 40, { speed: 0.35, life: 900, size: 4 });
    particles.burst(px, py, '#ffd23e', 30, { speed: 0.25, life: 700, size: 3 });
    setTimeout(() => showGameOverOverlay(won, reason), 700);
  } else {
    if (!won) sound.gameOver();
    showGameOverOverlay(won, reason);
  }
}

function showGameOverOverlay(won, reason) {
  $('over-title').textContent = won ? 'You win!' : 'Game over';
  $('over-score').textContent = Math.floor(game.score).toLocaleString();
  $('over-reason').textContent = won
    ? (game.gameType === GAME_SURVIVAL ? 'You survived.' : 'Pearl cluster — board cleared.')
    : (reason || game.loseReason || '');
  $('overlay-over').classList.add('active');
}

function togglePause() {
  if (screen !== 'game' || !game || gameOver) return;
  paused = !paused;
  if (paused) saveGameToStorage(game); // §13.3: save on pause
  $('overlay-pause').classList.toggle('active', paused);
}

// ---- Hints & no-moves (§12) ----

function updateHint(dt) {
  if (!game || game.state !== STATE.ACTIVE || gameOver) return;
  if (!hint) {
    if (game.idleMs >= HINT_DELAY) {
      const result = game.findHint();
      if (result) { hint = result; hintRescan = 22600; }
      else handleNoMoves();
    }
  } else {
    hintRescan -= dt;
    if (hintRescan <= 0) {
      const result = game.findHint();
      if (result) { hint = result; hintRescan = 22600; }
      else { hint = null; handleNoMoves(); }
    }
  }
}

function showHintNow() {
  if (screen !== 'game' || !game || paused || gameOver) return;
  const result = game.findHint();
  if (result) { hint = result; hintRescan = 22600; }
}

function handleNoMoves() {
  clearHint();
  game.idleMs = 0; // don't re-trigger the (expensive) scan every frame
  if (game.gameType === GAME_SURVIVAL) {
    const result = game.lockSweep();
    if (result.ended) { showGameOver(false); return; }
    syncVisualGrid();
    sound.lockSweep();
    showToast('Lock sweep  +' + result.bonus.toLocaleString());
  } else {
    game.rerollBoard();
    syncVisualGrid();
    showToast('No more moves — resetting pieces…');
  }
  autosave();
}

// ---- Input ----

function setupInput() {
  // Unlock audio on the first user gesture (browser autoplay policy).
  const unlock = () => { sound.unlock(); };
  document.addEventListener('pointerdown', unlock, { once: false });
  document.addEventListener('keydown', unlock, { once: false });

  window.addEventListener('keydown', (e) => {
    if (screen !== 'game' || !game) return;
    const k = e.key;
    if (k === 'ArrowLeft') { if (!levelUpAnim && !victoryAnim) { game.navigate('left'); sound.tick(); clearHint(); } e.preventDefault(); }
    else if (k === 'ArrowRight') { if (!levelUpAnim && !victoryAnim) { game.navigate('right'); sound.tick(); clearHint(); } e.preventDefault(); }
    else if (k === 'ArrowUp') { if (!levelUpAnim && !victoryAnim) { game.navigate('up'); sound.tick(); clearHint(); } e.preventDefault(); }
    else if (k === 'ArrowDown') { if (!levelUpAnim && !victoryAnim) { game.navigate('down'); sound.tick(); clearHint(); } e.preventDefault(); }
    else if (k === 'a' || k === 'A' || k === 'r' || k === 'R') { doRotate(1); e.preventDefault(); }
    else if (k === 'x' || k === 'X' || k === 'l' || k === 'L') { doRotate(-1); e.preventDefault(); }
    else if (k === 'p' || k === 'P' || k === 'Escape') {
      // If attached to a pivot, Escape detaches instead of pausing.
      if (game.pivot && (k === 'Escape')) { game.pivot = null; sound.tick(); }
      else { togglePause(); }
      e.preventDefault();
    }
    else if (k === 'h' || k === 'H') { showHintNow(); e.preventDefault(); }
    else if (k === 'm' || k === 'M') { toggleMute(); e.preventDefault(); }
  });

  canvas.addEventListener('click', (e) => {
    if (screen !== 'game' || !game) return;
    if (victoryAnim) { // skip the win collapse
      const now = performance.now();
      for (const vp of victoryAnim.pieces) {
        if (!vp.popped) { vp.popped = true; vp.popStart = now - VICTORY_POP_DUR - 1; }
      }
      return;
    }
    if (paused || gameOver || levelUpAnim) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const bx = (px - renderer.offsetX) / renderer.scale;
    const by = (py - renderer.offsetY) / renderer.scale;
    let best = null, bestD = Infinity;
    for (const v of vertices) {
      const dx = bx - v.x, dy = by - v.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = v; }
    }
    if (best) { game.cursor = { ...best.cursor }; sound.tick(); clearHint(); }
  });

  $('btn-cw').addEventListener('click', () => doRotate(1));
  $('btn-ccw').addEventListener('click', () => doRotate(-1));
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-quit-pause').addEventListener('click', quitToMenu);
  $('btn-again').addEventListener('click', () => {
    const mode = game ? game.gameType : GAME_MARATHON;
    startGame(mode);
  });
  $('btn-menu').addEventListener('click', quitToMenu);
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-rotation').addEventListener('click', toggleRotationMode);

  // Rotation-mode toggle works from any screen (menu, game, pause).
  window.addEventListener('keydown', (e) => {
    if (e.key === 'o' || e.key === 'O') { toggleRotationMode(); e.preventDefault(); }
  });

  window.addEventListener('resize', () => renderer.resize());
}

function toggleMute() {
  sound.unlock();
  const muted = sound.toggleMute();
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
  $('btn-mute').title = muted ? 'Unmute (M)' : 'Mute (M)';
}

// ---- Rotation mode (global preference) ----
// 'single' (default): one 120° step per press, pieces stay put (chains possible).
// 'auto': SPEC §3.4 auto-rotation — a press keeps turning (up to 3 steps) until
// it matches or comes back home. Toggled with the button or the O key.
const ROTATION_KEY = 'hexic.rotationMode';
function getRotationMode() {
  try { return localStorage.getItem(ROTATION_KEY) === 'auto' ? 'auto' : 'single'; }
  catch { return 'single'; }
}
function setRotationMode(mode) {
  try { localStorage.setItem(ROTATION_KEY, mode); } catch { /* ignore */ }
  if (game) game.rotationMode = mode;
  updateRotationButton();
}
function toggleRotationMode() {
  setRotationMode(getRotationMode() === 'single' ? 'auto' : 'single');
}
function updateRotationButton() {
  const btn = $('btn-rotation');
  if (!btn) return;
  const auto = getRotationMode() === 'auto';
  btn.textContent = auto ? 'Auto 360°' : '1-step';
  btn.title = auto
    ? 'Rotation: auto (SPEC §3.4 — keeps turning until it matches or comes home). Click or press O for 1-step.'
    : 'Rotation: 1 step per press, pieces stay put. Click or press O for auto 360°.';
  btn.classList.toggle('active', auto);
}

function setupMenu() {
  document.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('click', () => startGame(MODE_MAP[card.dataset.mode]));
  });
  document.querySelectorAll('.resume .btn-continue').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mode = MODE_MAP[btn.closest('.card').dataset.mode];
      resumeGame(mode);
    });
  });
  document.querySelectorAll('.diff').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      selectedDifficulty = btn.dataset.diff;
    });
  });
}

// ---- HUD ----

function formatClock(ms) {
  if (ms > 60000) {
    const xx = Math.floor((ms - 60000) / 1000);
    return '1:' + String(xx).padStart(2, '0');
  }
  return (ms / 1000).toFixed(1);
}

let lastClockWarning = 0;
function updateHUD() {
  if (!game) return;
  $('hud-score').textContent = Math.floor(game.score).toLocaleString();
  if (game.gameType === GAME_SURVIVAL) {
    $('hud-level').textContent = game.survivalLevel;
    $('hud-mid').textContent = game.survivalBonus.toLocaleString();
  } else {
    $('hud-level').textContent = game.level + 1;
    $('hud-mid').textContent = game.combosLeft;
  }
  if (game.gameType === GAME_TIMED) {
    $('hud-clock-value').textContent = formatClock(game.timeCurrent);
    const warning = game.timeCurrent < 10000;
    $('hud-clock').classList.toggle('warning', warning);
    // Warning cue when crossing a jar threshold (§9.2).
    if (warning && !paused && !gameOver && performance.now() - lastClockWarning > 1500) {
      sound.clockWarning();
      lastClockWarning = performance.now();
    }
  }
  const canRot = game.canRotate() && !levelUpAnim && !victoryAnim && !paused && !gameOver;
  $('btn-cw').disabled = !canRot;
  $('btn-ccw').disabled = !canRot;
}

// ---- Render ----

function drawHintHighlight(cells) {
  const ctx = renderer.ctx;
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200);
  ctx.save();
  for (const [col, row] of cells) {
    const [px, py] = renderer.toScreen(col, row);
    const radius = 32.3 * renderer.scale;
    renderer.hexPath(ctx, px, py, radius);
    ctx.strokeStyle = `rgba(255, 210, 62, ${0.35 + 0.5 * pulse})`;
    ctx.lineWidth = Math.max(2, radius * 0.09);
    ctx.stroke();
  }
  ctx.restore();
}

function render() {
  if (!game || !visualGrid) return;
  const ctx = renderer.ctx;
  const now = performance.now();

  renderer.drawBackground();

  if (victoryAnim) { renderVictory(now); return; }

  renderer.beginShake();
  let pieceScaleFn = null;
  if (levelUpAnim) {
    const popElapsed = now - levelUpAnim.startTime;
    if (popElapsed < LEVEL_UP_POP_IN + 400) {
      pieceScaleFn = (col, row) => levelUpPieceScale(col, row, popElapsed);
    }
  }
  if (animator.active) {
    animator.render(renderer);
  } else {
    renderer.drawBoard(visualGrid, pieceScaleFn);
  }
  if (!gameOver && game.state === STATE.ACTIVE && !levelUpAnim) {
    if (game.pivot) {
      // Pivot mode: highlight the attached Flower/Pearl instead of the cursor triple.
      renderer.drawPivotHighlight(game.pivot);
    } else {
      renderer.drawCursor(game.selectedCells(), game.canRotate());
    }
    if (hint) drawHintHighlight(hint.cells);
  }
  renderer.endShake();

  if (animator.popups.length) renderer.drawPopups(animator.popups);
  particles.render(ctx);
  renderer.drawFlash();

  if (levelUpAnim) drawLevelUpBanner(now);
}

// ---- Game loop ----

function loop(ts) {
  const dt = Math.min(50, ts - lastTs || 16);
  lastTs = ts;
  if (screen === 'game' && game) {
    renderer.updateEffects(dt);
    particles.update(dt);

    if (!victoryAnim) {
      const wasAnimating = animator.active;
      if (!paused && !gameOver) {
        animator.update(dt);
        if (wasAnimating && !animator.active) {
          onMoveComplete();
        } else if (!wasAnimating && !levelUpAnim) {
          game.update(dt);
          updateHint(dt);
        }
      }
    }
    // Confetti during the level-up flourish.
    if (levelUpAnim && Math.random() < 0.25) {
      const colors = ['#e8452c', '#f28322', '#f2ce2d', '#54b83c', '#2d9ee0', '#9248ad', '#e84a8f'];
      const x = Math.random() * renderer.cssW;
      particles.burst(x, -10, colors[(Math.random() * colors.length) | 0], 2,
        { speed: 0.05, life: 2000, size: 3, gravity: 0.00025, spread: Math.PI * 0.5, angle: Math.PI / 2 });
    }
    render();
    updateHUD();
  }
  requestAnimationFrame(loop);
}

// ---- Init ----

vertices = enumerateVertices();
setupInput();
setupMenu();
$('btn-mute').textContent = sound.muted ? '🔇' : '🔊';
updateRotationButton();
showScreen('menu');
requestAnimationFrame(loop);

// Optional autostart via ?autostart=marathon|timed|survival (handy for testing
// and for jumping straight into a game).
const autostart = new URLSearchParams(window.location.search).get('autostart');
if (autostart && MODE_MAP[autostart] !== undefined) startGame(MODE_MAP[autostart]);

// Read-only debug/testing hook.
window.__hexic = {
  get game() { return game; },
  get screen() { return screen; },
  get paused() { return paused; },
};