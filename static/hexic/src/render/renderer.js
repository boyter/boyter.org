// renderer.js — Canvas rendering of the board, pieces, cursor and popups.
//
// Visual style: matches Hexic HD (Xbox 360) — light blue hex-grid background,
// glossy rounded hexagonal pieces with specular highlights, jewel-tone palette.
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

// Colour palette for ordinary colours 1..7 (vivid jewel tones matching Hexic HD).
export const PALETTE = {
  1: '#e63329', // red
  2: '#f47b20', // orange
  3: '#f5d000', // yellow
  4: '#4db834', // green
  5: '#2196d9', // blue
  6: '#8b3fad', // purple
  7: '#e8478f', // pink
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
    // Pre-rendered background pattern (offscreen canvas).
    this._bgPattern = null;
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

    // Invalidate bg pattern (depends on scale).
    this._bgPattern = null;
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

  // Rounded hexagon path — corners are rounded for the glossy Hexic HD look.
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

  // Rounded hexagon with smoothed corners (quadratic curves at vertices).
  roundedHexPath(ctx, cx, cy, radius, roundness = 0.12) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      pts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
    }
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const prev = pts[(i + 5) % 6];
      const curr = pts[i];
      const next = pts[(i + 1) % 6];
      // Points along the edges near this vertex.
      const dx1 = curr[0] - prev[0], dy1 = curr[1] - prev[1];
      const dx2 = next[0] - curr[0], dy2 = next[1] - curr[1];
      const r = roundness * radius;
      const p1x = curr[0] - dx1 * (r / Math.hypot(dx1, dy1));
      const p1y = curr[1] - dy1 * (r / Math.hypot(dx1, dy1));
      const p2x = curr[0] + dx2 * (r / Math.hypot(dx2, dy2));
      const p2y = curr[1] + dy2 * (r / Math.hypot(dx2, dy2));
      if (i === 0) ctx.moveTo(p1x, p1y);
      else ctx.lineTo(p1x, p1y);
      ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
    }
    ctx.closePath();
  }

  // Draw one piece centred at screen (px,py). `scaleMul` and `alpha` for animation.
  drawPiece(px, py, piece, opts = {}) {
    const ctx = this.ctx;
    const scaleMul = opts.scaleMul ?? 1;
    const alpha = opts.alpha ?? 1;
    const radius = LEG_LENGTH * 0.92 * this.scale * scaleMul;
    if (radius <= 0) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    const isPearl = piece.flowerType === FLOWER_PEARL_DOWN || piece.flowerType === FLOWER_PEARL_UP;
    const isFlower = piece.flowerType === FLOWER_FLOWER;

    // Base colour.
    let fill;
    if (isPearl) fill = '#d8e2ec';
    else if (isFlower) fill = '#ffd23e';
    else fill = PALETTE[piece.color] || '#888';

    // Drop shadow.
    ctx.save();
    ctx.globalAlpha = alpha * 0.25;
    this.roundedHexPath(ctx, px + radius * 0.06, py + radius * 0.08, radius, 0.15);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.restore();

    // Main body with rounded hex path.
    this.roundedHexPath(ctx, px, py, radius, 0.15);

    // Glossy gradient: strong specular highlight top-left, dark rim bottom-right.
    const grad = ctx.createRadialGradient(
      px - radius * 0.35, py - radius * 0.4, radius * 0.05,
      px + radius * 0.1, py + radius * 0.15, radius * 1.1
    );
    grad.addColorStop(0, this.lighten(fill, 0.75));   // bright specular
    grad.addColorStop(0.25, this.lighten(fill, 0.35)); // upper body
    grad.addColorStop(0.6, fill);                       // mid
    grad.addColorStop(1, this.lighten(fill, -0.45));   // dark rim
    ctx.fillStyle = grad;
    ctx.fill();

    // Edge stroke (dark, subtle).
    ctx.lineWidth = Math.max(1, radius * 0.05);
    ctx.strokeStyle = this.lighten(fill, -0.55);
    ctx.stroke();

    // Top-left specular shine (elliptical highlight).
    ctx.save();
    ctx.globalAlpha = alpha * 0.45;
    const shineGrad = ctx.createRadialGradient(
      px - radius * 0.25, py - radius * 0.3, 0,
      px - radius * 0.25, py - radius * 0.3, radius * 0.55
    );
    shineGrad.addColorStop(0, 'rgba(255,255,255,0.9)');
    shineGrad.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    shineGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shineGrad;
    ctx.beginPath();
    ctx.ellipse(px - radius * 0.2, py - radius * 0.25, radius * 0.5, radius * 0.35, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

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
    const r = radius * 0.45;
    ctx.save();
    // Golden star with 3D emboss.
    ctx.fillStyle = '#ffe44d';
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = Math.max(1, radius * 0.04);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.42;
      const a = -Math.PI / 2 + (Math.PI / 5) * i;
      const x = px + rad * Math.cos(a);
      const y = py + rad * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    // Gradient fill for 3D look.
    const sg = ctx.createRadialGradient(px - r * 0.2, py - r * 0.2, 0, px, py, r);
    sg.addColorStop(0, '#fff8b0');
    sg.addColorStop(0.5, '#ffe44d');
    sg.addColorStop(1, '#d4a017');
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.stroke();
    // Small specular on the star.
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(px - r * 0.15, py - r * 0.2, r * 0.2, r * 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawFlower(px, py, radius) {
    const ctx = this.ctx;
    ctx.save();
    // Petals (golden, glossy).
    const petalR = radius * 0.28;
    const dist = radius * 0.40;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const x = px + dist * Math.cos(a);
      const y = py + dist * Math.sin(a);
      const pg = ctx.createRadialGradient(x - petalR * 0.3, y - petalR * 0.3, 0, x, y, petalR);
      pg.addColorStop(0, '#fff8d0');
      pg.addColorStop(0.6, '#ffd23e');
      pg.addColorStop(1, '#c9a227');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(x, y, petalR, 0, Math.PI * 2);
      ctx.fill();
    }
    // Centre (red gem).
    const cg = ctx.createRadialGradient(px - radius * 0.08, py - radius * 0.08, 0, px, py, radius * 0.24);
    cg.addColorStop(0, '#ff8a75');
    cg.addColorStop(0.5, '#e63329');
    cg.addColorStop(1, '#8b1a10');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
    // Specular on centre.
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(px - radius * 0.06, py - radius * 0.08, radius * 0.08, radius * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPearl(px, py, radius, piece) {
    const ctx = this.ctx;
    ctx.save();
    // Iridescent sphere.
    const r = radius * 0.60;
    const grad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.08, px, py, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, '#f0f4f8');
    grad.addColorStop(0.6, '#c8d6e4');
    grad.addColorStop(1, '#7a93ad');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    // Rim highlight.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1, radius * 0.03);
    ctx.beginPath();
    ctx.arc(px, py, r * 0.95, -Math.PI * 0.8, -Math.PI * 0.2);
    ctx.stroke();
    // Orientation marker.
    ctx.strokeStyle = '#4a5b6d';
    ctx.lineWidth = Math.max(1.5, radius * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (piece.flowerType === FLOWER_PEARL_UP) {
      ctx.moveTo(px - r * 0.35, py + r * 0.15);
      ctx.lineTo(px, py - r * 0.30);
      ctx.lineTo(px + r * 0.35, py + r * 0.15);
    } else {
      ctx.moveTo(px - r * 0.35, py - r * 0.15);
      ctx.lineTo(px, py + r * 0.30);
      ctx.lineTo(px + r * 0.35, py - r * 0.15);
    }
    ctx.stroke();
    // Specular dot.
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(px - r * 0.25, py - r * 0.3, r * 0.15, r * 0.10, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawBomb(px, py, radius, piece) {
    const ctx = this.ctx;
    ctx.save();
    // Dark bomb body with gradient.
    const bg = ctx.createRadialGradient(px - radius * 0.15, py - radius * 0.15, 0, px, py, radius * 0.50);
    bg.addColorStop(0, '#3a3a44');
    bg.addColorStop(0.7, '#1c1c22');
    bg.addColorStop(1, '#000');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.50, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = Math.max(1, radius * 0.04);
    ctx.stroke();
    // Specular on bomb.
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(px - radius * 0.15, py - radius * 0.2, radius * 0.12, radius * 0.08, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Countdown number.
    ctx.fillStyle = piece.bombTick <= 1 ? '#ff5544' : '#ffffff';
    ctx.font = `bold ${Math.round(radius * 0.65)}px sans-serif`;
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
    this.roundedHexPath(ctx, px, py, radius, 0.15);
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

  // Fill the background with the Hexic HD style: light blue with a subtle
  // hex-grid pattern and a soft vignette.
  drawBackground() {
    const ctx = this.ctx;
    const w = this.cssW, h = this.cssH;

    // Base gradient (light blue, slightly darker at edges).
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.4, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    bg.addColorStop(0, '#d4e8f7');
    bg.addColorStop(0.6, '#a8cfe8');
    bg.addColorStop(1, '#6ba3c7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle hex-grid pattern overlay.
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#4a7a9e';
    ctx.lineWidth = 1;
    const hexR = 28 * this.scale;
    const hexH = hexR * Math.sqrt(3);
    const hexW = hexR * 2;
    for (let row = -1; row < h / (hexH * 0.75) + 2; row++) {
      for (let col = -1; col < w / (hexW * 0.75) + 2; col++) {
        const cx = col * hexW * 0.75;
        const cy = row * hexH + (col % 2 ? hexH * 0.5 : 0);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const vx = cx + hexR * 0.9 * Math.cos(a);
          const vy = cy + hexR * 0.9 * Math.sin(a);
          if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Soft vignette (darker corners).
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,30,60,0.15)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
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
      this.roundedHexPath(ctx, px, py, radius * 1.05, 0.15);
      ctx.strokeStyle = valid ? 'rgba(255,255,255,0.85)' : 'rgba(150,150,150,0.5)';
      ctx.lineWidth = Math.max(2, radius * 0.09);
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