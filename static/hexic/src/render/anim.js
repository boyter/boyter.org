// anim.js — replays a MoveResult's events as timed animation phases over a
// visual grid. The core board is already in its final state; the Animator owns a
// copy of the pre-move grid and transforms it phase-by-phase so the frontend can
// draw the transitions.

import {
  BOARD_WIDTH, BOARD_HEIGHT, LEG_LENGTH, PIECE_HEIGHT,
  cellX, cellY, cellExists,
  ROTATE_SPEED,
} from '../core/constants.js';

// Same cycle computation as Game.rotationCycleN (cells sorted by angle ascending).
// Works for any N >= 3.
function rotationCycle(cells) {
  const n = cells.length;
  const centers = cells.map(([c, r]) => [cellX(c), cellY(c, r)]);
  let cx = 0, cy = 0;
  for (const [x, y] of centers) { cx += x; cy += y; }
  cx /= n; cy /= n;
  const angles = centers.map(([x, y]) => Math.atan2(y - cy, x - cx));
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => angles[a] - angles[b]);
  return order.map((i) => cells[i]);
}

function applyRotationToGrid(grid, cells, direction) {
  const n = cells.length;
  const cycle = rotationCycle(cells);
  const pieces = cycle.map(([c, r]) => grid[c][r]);
  for (let k = 0; k < n; k++) {
    const target = direction === 1 ? (k + 1) % n : (k + n - 1) % n;
    const [tc, tr] = cycle[target];
    grid[tc][tr] = pieces[k];
  }
}

// Re-stack each column to the bottom (gravity) and place spawn pieces on top.
function applyFallToGrid(grid, spawns) {
  for (let col = 0; col < BOARD_WIDTH; col++) {
    const maxRow = col % 2 === 1 ? BOARD_HEIGHT : BOARD_HEIGHT - 1;
    const pieces = [];
    for (let row = 0; row <= maxRow; row++) {
      if (grid[col][row]) pieces.push(grid[col][row]);
    }
    for (let row = 0; row <= maxRow; row++) grid[col][row] = null;
    const n = pieces.length;
    for (let i = 0; i < n; i++) {
      grid[col][maxRow - (n - 1 - i)] = pieces[i];
    }
  }
  for (const sp of spawns) {
    if (grid[sp.col]) grid[sp.col][sp.row] = sp.piece;
  }
}

export class Animator {
  constructor() {
    this.active = false;
    this.phases = [];
    this.phaseIndex = 0;
    this.phaseTime = 0;
    this.grid = null;
    this.popups = [];
    this.onDone = null;
    // Optional effects hook set by main.js: { onRotate, onCollapse, onScore, onFall }.
    // Called as animation phases land so sound/particles stay in sync.
    this.effects = null;
  }

  // beforeGrid: 2D array [col][row] of piece refs (pre-move state).
  start(beforeGrid, events, onDone) {
    this.grid = beforeGrid.map((col) => col.slice());
    this.phases = [];
    for (const ev of events) {
      if (ev.type === 'rotate') {
        this.phases.push({
          type: 'rotate', cells: ev.cells, direction: ev.direction,
          pivot: ev.pivot || null, angleStep: ev.angleStep || 120,
          duration: ROTATE_SPEED,
        });
      } else if (ev.type === 'score') {
        this.phases.push({ type: 'score', ev, duration: 0 });
      } else if (ev.type === 'collapse') {
        this.phases.push({ type: 'collapse', cells: ev.cells, duration: ev.duration });
      } else if (ev.type === 'fall') {
        this.phases.push({ type: 'fall', moves: ev.moves, spawns: ev.spawns, duration: ev.duration });
      }
    }
    this.phaseIndex = 0;
    this.phaseTime = 0;
    this.active = true;
    this.onDone = onDone;
  }

  update(dt) {
    // Age popups always, even when no move is animating.
    for (const p of this.popups) {
      p.rise += dt * 0.045;
      p.alpha -= dt / 900;
    }
    this.popups = this.popups.filter((p) => p.alpha > 0);

    if (!this.active) return;

    let guard = 0;
    while (this.active && guard++ < 64) {
      const phase = this.phases[this.phaseIndex];
      if (!phase) { this.finish(); return; }
      if (phase.duration <= 0) {
        if (phase.type === 'score') {
          this.spawnScorePopup(phase.ev);
          if (this.effects && this.effects.onScore) this.effects.onScore(phase.ev);
        }
        this.applyPhase(phase);
        this.phaseIndex++;
        this.phaseTime = 0;
        continue;
      }
      this.phaseTime += dt;
      if (this.phaseTime >= phase.duration) {
        this.applyPhase(phase);
        this.phaseIndex++;
        this.phaseTime = 0;
      } else {
        break;
      }
    }
  }

  applyPhase(phase) {
    if (phase.type === 'rotate') {
      applyRotationToGrid(this.grid, phase.cells, phase.direction);
      if (this.effects && this.effects.onRotate) this.effects.onRotate(phase);
    } else if (phase.type === 'collapse') {
      // Capture the removed pieces (with positions, for particle colours) before
      // clearing the cells.
      const removed = [];
      for (const [c, r] of phase.cells) {
        const p = this.grid[c] ? this.grid[c][r] : null;
        if (p) removed.push({ col: c, row: r, piece: p });
        if (this.grid[c]) this.grid[c][r] = null;
      }
      if (this.effects && this.effects.onCollapse) this.effects.onCollapse(removed);
    } else if (phase.type === 'fall') {
      applyFallToGrid(this.grid, phase.spawns);
      if (this.effects && this.effects.onFall) this.effects.onFall(phase);
    }
  }

  spawnScorePopup(ev) {
    let sx = 0, sy = 0;
    for (const [c, r] of ev.cells) { sx += c; sy += r; }
    sx /= ev.cells.length; sy /= ev.cells.length;
    this.popups.push({
      col: sx, row: sy, points: Math.round(ev.points),
      bonusMult: ev.bonusMult || 1, rise: 0, alpha: 1.4,
    });
  }

  finish() {
    this.active = false;
    const cb = this.onDone;
    this.onDone = null;
    if (cb) cb();
  }

  // Draw the board with the current phase animated. The background is drawn by
  // the caller (renderer.drawBackground) so screen shake can wrap the pieces.
  render(renderer) {
    const phase = this.phases[this.phaseIndex];
    const progress = phase && phase.duration > 0
      ? Math.min(1, this.phaseTime / phase.duration) : 1;

    const animating = new Set();
    if (phase) {
      if (phase.type === 'rotate') {
        for (const [c, r] of phase.cells) animating.add(c + ',' + r);
      } else if (phase.type === 'collapse') {
        for (const [c, r] of phase.cells) animating.add(c + ',' + r);
      } else if (phase.type === 'fall') {
        for (const mv of phase.moves) animating.add(mv.col + ',' + mv.fromRow);
      }
    }

    // Static pieces.
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        if (row === BOARD_HEIGHT && col % 2 === 0) continue;
        if (animating.has(col + ',' + row)) continue;
        const piece = this.grid[col] ? this.grid[col][row] : null;
        if (!piece) continue;
        const [px, py] = renderer.toScreen(col, row);
        renderer.drawPiece(px, py, piece);
      }
    }

    // Animated pieces.
    if (phase) {
      if (phase.type === 'rotate') this.renderRotate(renderer, phase, progress);
      else if (phase.type === 'collapse') this.renderCollapse(renderer, phase, progress);
      else if (phase.type === 'fall') this.renderFall(renderer, phase, progress);
    }
  }

  renderRotate(renderer, phase, progress) {
    const cells = phase.cells;
    const n = cells.length;
    const centers = cells.map(([c, r]) => renderer.toScreen(c, r));
    // Use the pivot cell centre if present (for pivot rotations), else centroid.
    let vx, vy;
    if (phase.pivot) {
      [vx, vy] = renderer.toScreen(phase.pivot[0], phase.pivot[1]);
    } else {
      vx = 0; vy = 0;
      for (const [x, y] of centers) { vx += x; vy += y; }
      vx /= n; vy /= n;
    }
    const R = LEG_LENGTH * renderer.scale;
    // Angle step: 120° for normal triples, 60° for Flower pivots, configurable via phase.
    const angleStepDeg = phase.angleStep || 120;
    const angleStepRad = (angleStepDeg * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const [c, r] = cells[i];
      const piece = this.grid[c][r];
      if (!piece) continue;
      const startAngle = Math.atan2(centers[i][1] - vy, centers[i][0] - vx);
      const angle = startAngle + phase.direction * angleStepRad * progress;
      const px = vx + R * Math.cos(angle);
      const py = vy + R * Math.sin(angle);
      renderer.drawPiece(px, py, piece);
    }
  }

  renderCollapse(renderer, phase, progress) {
    // "Pop": inflate briefly, then burst away while fading.
    const scaleMul = progress < 0.35
      ? 1 + 0.9 * (progress / 0.35)
      : Math.max(0.001, 1.9 * (1 - (progress - 0.35) / 0.65));
    const alpha = progress < 0.55 ? 1 : Math.max(0, 1 - (progress - 0.55) / 0.45);
    for (const [c, r] of phase.cells) {
      const piece = this.grid[c][r];
      if (!piece) continue;
      const [px, py] = renderer.toScreen(c, r);
      renderer.drawPiece(px, py, piece, { scaleMul, alpha });
    }
  }

  renderFall(renderer, phase, progress) {
    const eased = progress * progress * progress; // accelerating fall (spec DROP_ACCEL model)
    for (const mv of phase.moves) {
      const piece = this.grid[mv.col][mv.fromRow];
      if (!piece) continue;
      const [px, pyFrom] = renderer.toScreen(mv.col, mv.fromRow);
      const [, pyTo] = renderer.toScreen(mv.col, mv.toRow);
      const py = pyFrom + (pyTo - pyFrom) * eased;
      renderer.drawPiece(px, py, piece);
    }
    for (const sp of phase.spawns) {
      const [px, pyTo] = renderer.toScreen(sp.col, sp.row);
      const pyFrom = pyTo - 4 * PIECE_HEIGHT * renderer.scale;
      const py = pyFrom + (pyTo - pyFrom) * eased;
      renderer.drawPiece(px, py, sp.piece);
    }
  }
}

export default Animator;