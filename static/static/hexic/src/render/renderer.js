// renderer.js — Canvas rendering of the board, pieces, cursor and popups.
//
// Geometry (SPEC §2.1): flat-top hexagons. Cell centres:
//   x = col * 48.45,  y = PIECE_HEIGHT * (row + (col odd ? 0 : 0.5))
// Hexagon vertices at angles 60°*i, radius LEG_LENGTH (=32.3).

import {
  BOARD_WIDTH, BOARD_HEIGHT, PIECE_WIDTH, PIECE_HEIGHT,
  LEG_LENGTH, HALF_HEIGHT, cellX, cellY,
  COLOR_FLOWER, COLOR_PEARL_A, COLOR_PEARL_B,
  FLOWER_FLOWER, FLOWER_PEARL_DOWN, FLOWER_PEARL_UP,
} from '../core/constants.js';

// Colour palette for ordinary colours 1..7.
export const PALETTE = {
  1: '#e8452c', // red
  2: '#f28322', // orange
  3: '#f2ce2d', // yellow
  4: '#54b83c', // green
  5: '#2d9ee0', // blue
  6: '#9248ad', // purple
  7: '#e84a8f', // pink
};

const BOARD_MIN_X = -LEG_LENGTH;
const BOARD_MAX_X = (BOARD_WIDTH - 1) * 1.5 * LEG_LENGTH + LEG_LENGTH;
const BOARD_MIN_Y = -HALF_HEIGHT;
const BOARD_MAX_Y = BOARD_HEIGHT * PIECE_HEIGHT + HALF_HEIGHT;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // Juice state: screen shake + full-screen flash.
    this.shakeMag = 0;
    this.shakeTime = 0;
    this.shakeDur = 1;
    this.flashColor = null;
    this.flashTime = 0;
    this.flashDur = 1;
    this.flashMaxAlpha = 0.5;
    this.resize();
  }

  // ---- juice ----

  // Trigger a screen shake of magnitude 'mag' (px) over 'dur' ms.
  shake(mag, dur = 300) {
    // Don't stack shakes; keep the stronger/longer one.
    if (mag >= this.shakeMag || this.shakeTime <= 0) {
      this.shakeMag = mag;
      this.shakeDur = dur;
      this.shakeTime = dur;
    }
  }

  // Trigger a full-screen colour flash.
  flash(color, dur = 250, maxAlpha = 0.5) {
    this.flashColor = color;
    this.flashDur = dur;
    this.flashTime = dur;
    this.flashMaxAlpha = maxAlpha;
  }

  // Advance shake/flash timers. Call once per frame with dt (ms).
  updateEffects(dt) {
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.flashTime > 0) this.flashTime = Math.max(0, this.flashTime - dt);
  }

  // Wrap board drawing in a shake translate. Pair with endShake().
  beginShake() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shakeTime > 0 && this.shakeMag > 0) {
      const k = this.shakeMag * (this.shakeTime / this.shakeDur);
      ctx.translate((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k);
    }
  }

  endShake() {
    this.ctx.restore();
  }

  // Draw the flash overlay (call after the board, before HUD-ish elements).
  drawFlash() {
    if (this.flashTime <= 0 || !this.flashColor) return;
    const ctx = this.ctx;
    const a = this.flashMaxAlpha * (this.flashTime / this.flashDur);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.restore();
  }

  resize() {
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || this.canvas.clientWidth || 640;
    const h = rect.height || this.canvas.clientHeight || 640;
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cssW = w;
    this.cssH = h;

    const boardW = BOARD_MAX_X - BOARD_MIN_X;
    const boardH = BOARD_MAX_Y - BOARD_MIN_Y;
    const pad = 16;
    this.scale = Math.min((w - 2 * pad) / boardW, (h - 2 * pad) / boardH);
    this.offsetX = (w - boardW * this.scale) / 2 - BOARD_MIN_X * this.scale;
    this.offsetY = (h - boardH * this.scale) / 2 - BOARD_MIN_Y * this.scale;
  }

  // Board cell -> screen pixels.
  toScreen(col, row) {
    return [
      this.offsetX + cellX(col) * this.scale,
      this.offsetY + cellY(col, row) * this.scale,
    ];
  }

  // Screen pixels -> nearest cell (for mouse picking).
  pick(px, py) {
    // Invert the transform, then find the closest cell centre.
    const bx = (px - this.offsetX) / this.scale;
    const by = (py - this.offsetY) / this.scale;
    let best = null, bestD = Infinity;
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        if (row === BOARD_HEIGHT && col % 2 === 0) continue;
        const dx = bx - cellX(col);
        const dy = by - cellY(col, row);
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = [col, row]; }
      }
    }
    return best;
  }

  hexPath(ctx, cx, cy, radius) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const vx = cx + radius * Math.cos(a);
      const vy = cy + radius * Math.sin(a);
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  }

  // Draw one piece centred at screen (px,py). `scaleMul` and `alpha` for animation.
  drawPiece(px, py, piece, opts = {}) {
    const ctx = this.ctx;
    const scaleMul = opts.scaleMul ?? 1;
    const alpha = opts.alpha ?? 1;
    const radius = LEG_LENGTH * 0.96 * this.scale * scaleMul;
    if (radius <= 0) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    const isPearl = piece.flowerType === FLOWER_PEARL_DOWN || piece.flowerType === FLOWER_PEARL_UP;
    const isFlower = piece.flowerType === FLOWER_FLOWER;

    // Base hexagon.
    let fill;
    if (isPearl) fill = '#dfe6ee';
    else if (isFlower) fill = '#ffd23e';
    else fill = PALETTE[piece.color] || '#888';

    this.hexPath(ctx, px, py, radius);
    const grad = ctx.createRadialGradient(px - radius * 0.3, py - radius * 0.4, radius * 0.1, px, py, radius);
    grad.addColorStop(0, this.lighten(fill, 0.45));
    grad.addColorStop(0.65, fill);
    grad.addColorStop(1, this.lighten(fill, -0.35));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1, radius * 0.06);
    ctx.strokeStyle = this.lighten(fill, -0.55);
    ctx.stroke();

    // Decorations.
    if (isPearl) this.drawPearl(px, py, radius, piece);
    else if (isFlower) this.drawFlower(px, py, radius);
    if (piece.fBomb) this.drawBomb(px, py, radius, piece);
    if (piece.fBonus && !isPearl && !isFlower) this.drawStar(px, py, radius);
    if (piece.locked) this.drawLock(px, py, radius);

    ctx.restore();
  }

  lighten(hex, amt) {
    // amt in [-1,1]; positive lightens, negative darkens.
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (amt >= 0) {
      r = Math.round(r + (255 - r) * amt);
      g = Math.round(g + (255 - g) * amt);
      b = Math.round(b + (255 - b) * amt);
    } else {
      r = Math.round(r * (1 + amt));
      g = Math.round(g * (1 + amt));
      b = Math.round(b * (1 + amt));
    }
    return `rgb(${r},${g},${b})`;
  }

  drawStar(px, py, radius) {
    const ctx = this.ctx;
    const r = radius * 0.42;
    ctx.save();
    ctx.fillStyle = '#fff8d0';
    ctx.strokeStyle = '#c9a227';
    ctx.lineWidth = Math.max(1, radius * 0.05);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (Math.PI / 5) * i;
      const x = px + rad * Math.cos(a);
      const y = py + rad * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawFlower(px, py, radius) {
    const ctx = this.ctx;
    ctx.save();
    // Petals.
    const petalR = radius * 0.30;
    const dist = radius * 0.42;
    ctx.fillStyle = '#fff3b0';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const x = px + dist * Math.cos(a);
      const y = py + dist * Math.sin(a);
      ctx.beginPath();
      ctx.arc(x, y, petalR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Centre.
    ctx.fillStyle = '#e8452c';
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPearl(px, py, radius, piece) {
    const ctx = this.ctx;
    ctx.save();
    // Iridescent sphere.
    const r = radius * 0.62;
    const grad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#cdd8e4');
    grad.addColorStop(1, '#8fa3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    // Orientation marker: a small notch indicating up/down pivot.
    ctx.strokeStyle = '#5a6b7d';
    ctx.lineWidth = Math.max(1, radius * 0.07);
    ctx.beginPath();
    if (piece.flowerType === FLOWER_PEARL_UP) {
      ctx.moveTo(px - r * 0.4, py + r * 0.15);
      ctx.lineTo(px, py - r * 0.35);
      ctx.lineTo(px + r * 0.4, py + r * 0.15);
    } else {
      ctx.moveTo(px - r * 0.4, py - r * 0.15);
      ctx.lineTo(px, py + r * 0.35);
      ctx.lineTo(px + r * 0.4, py - r * 0.15);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawBomb(px, py, radius, piece) {
    const ctx = this.ctx;
    ctx.save();
    // Dark bomb body.
    ctx.fillStyle = '#1c1c22';
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = Math.max(1, radius * 0.05);
    ctx.stroke();
    // Countdown number.
    ctx.fillStyle = piece.bombTick <= 1 ? '#ff5544' : '#ffffff';
    ctx.font = `bold ${Math.round(radius * 0.7)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.max(0, piece.bombTick)), px, py + radius * 0.03);
    ctx.restore();
  }

  drawLock(px, py, radius) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.fillStyle = '#9fd4ff';
    // Icy overlay.
    this.hexPath(ctx, px, py, radius);
    ctx.fill();
    ctx.globalAlpha /= 0.55;
    // Padlock.
    const w = radius * 0.5, h = radius * 0.4;
    ctx.strokeStyle = '#2c5d80';
    ctx.fillStyle = '#2c5d80';
    ctx.lineWidth = Math.max(1.5, radius * 0.09);
    ctx.beginPath();
    ctx.arc(px, py - h * 0.35, w * 0.42, Math.PI, 0);
    ctx.stroke();
    ctx.fillRect(px - w / 2, py - h * 0.35, w, h);
    ctx.restore();
  }

  // Fill the background (no shake). Call before beginShake().
  drawBackground() {
    const ctx = this.ctx;
    ctx.fillStyle = '#10141c';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
  }

  // Draw the board pieces. `grid` is a 2D array [col][row] of pieces (or null).
  // The background is drawn separately (drawBackground) so shake can wrap pieces.
  // `pieceScaleFn(col,row)` optionally returns a per-piece scale multiplier (used
  // for the level-up pop-in wave); pieces scaling to ~0 are skipped.
  drawBoard(grid, pieceScaleFn = null) {
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        if (row === BOARD_HEIGHT && col % 2 === 0) continue;
        const piece = grid[col] ? grid[col][row] : null;
        if (!piece) continue;
        const [px, py] = this.toScreen(col, row);
        if (pieceScaleFn) {
          const s = pieceScaleFn(col, row);
          if (s <= 0.02) continue;
          this.drawPiece(px, py, piece, { scaleMul: s });
        } else {
          this.drawPiece(px, py, piece);
        }
      }
    }
  }

  // Highlight the cursor's three cells.
  drawCursor(cells, valid) {
    const ctx = this.ctx;
    ctx.save();
    for (const [col, row] of cells) {
      const [px, py] = this.toScreen(col, row);
      const radius = LEG_LENGTH * this.scale;
      this.hexPath(ctx, px, py, radius);
      ctx.strokeStyle = valid ? '#ffffff' : '#666';
      ctx.lineWidth = Math.max(2, radius * 0.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw a pulsing highlight around the attached pivot cell (§3.2/§5.4).
  drawPivotHighlight(pivot) {
    if (!pivot) return;
    const ctx = this.ctx;
    const [px, py] = this.toScreen(pivot.col, pivot.row);
    const radius = LEG_LENGTH * this.scale;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
    ctx.save();
    // Glow ring around the pivot.
    ctx.beginPath();
    ctx.arc(px, py, radius * 1.15, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 210, 62, ${0.4 + 0.4 * pulse})`;
    ctx.lineWidth = Math.max(2, radius * 0.12);
    ctx.stroke();
    // Faint lines to ring cells.
    if (pivot.ring) {
      ctx.strokeStyle = `rgba(255, 210, 62, ${0.15 + 0.15 * pulse})`;
      ctx.lineWidth = Math.max(1, radius * 0.05);
      for (const [rc, rr] of pivot.ring) {
        const [rx, ry] = this.toScreen(rc, rr);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawPopups(popups) {
    const ctx = this.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of popups) {
      const [px, py] = this.toScreen(p.col, p.row);
      const y = py - p.rise;
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.font = `bold ${Math.round(20 * this.scale + 8)}px sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      const text = p.bonusMult > 1 ? `${p.points} x${p.bonusMult}` : `${p.points}`;
      ctx.strokeText(text, px, y);
      ctx.fillText(text, px, y);
    }
    ctx.restore();
  }
}

export default Renderer;