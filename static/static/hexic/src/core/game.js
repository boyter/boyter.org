// game.js — the Game class: state, cursor, rotation, resolution, scoring, modes.
//
// Architecture note: move processing is synchronous. `attemptRotation(dir)`
// processes a whole move (rotation sequence + resolution + cascades) and returns
// a MoveResult describing what happened, including a list of animation `events`
// the frontend replays. The board is updated to its final state immediately; the
// frontend animates the transitions from the events.

import {
  BOARD_WIDTH, BOARD_HEIGHT, cellExists, cellX, cellY,
  MAX_COLORS, COLOR_FLOWER, COLOR_PEARL_A, COLOR_PEARL_B,
  FLOWER_NONE, FLOWER_FLOWER, FLOWER_PEARL_DOWN, FLOWER_PEARL_UP,
  pearlColor, pearlFlowerType,
  GAME_MARATHON, GAME_TIMED, GAME_SURVIVAL, STATE,
  ROTATE_SPEED, COLLAPSE_SPEED, FLOWER_COLLAPSE_SPEED,
  CLUSTER_BASE, TRIO_BASE, FLOWER_CLUSTER_BASE, PEARL_CLUSTER_BASE, CASCADE_BONUS,
  FLOWER_SCORE, PEARL_SCORE, PEARL_FLOWER_SCORE,
  TIME_MAX, BONUS_TIME, BONUS_MAX,
  SURVIVAL_WIN_LEVEL, SURVIVAL_CLEAR_BONUS,
  HINT_DELAY, HINT_FLOWER_DELAY,
  START_CURSOR, cursorTriple,
} from './constants.js';
import { Board, createPiece } from './board.js';
import { findMatches, mergeClusters, cellKey } from './matching.js';
import { RNG } from './rng.js';
import { getLevel, getSurvivalLevel, DIFFICULTY } from './levels.js';

// Expand a set of cells to include their existing neighbours. Match detection
// needs this because a Flower's centre can be a STATIONARY piece whose ring the
// move completed: the centre is a neighbour of the pieces that moved, so it must
// be checked as a candidate even though it never moved itself.
function expandWithNeighbors(board, cells) {
  const out = [];
  const seen = new Set();
  const add = (c, r) => {
    if (!cellExists(c, r)) return;
    const k = c * 100 + r;
    if (seen.has(k)) return;
    seen.add(k);
    out.push([c, r]);
  };
  for (const [c, r] of cells) {
    add(c, r);
    const ns = board.neighbors(c, r);
    if (ns) for (const n of ns) if (n) add(n[0], n[1]);
  }
  return out;
}

export class Game {
  constructor(gameType, difficulty = 'medium', seed = Date.now()) {
    this.gameType = gameType;
    this.difficulty = difficulty;
    // Rotation mode (a global preference, not per-game; toggled in the UI):
    //   'single' (default) — one 120° step per press; the pieces STAY where they
    //     land, so a no-match press still repositions the group. This is what
    //     makes setting up chains possible.
    //   'auto' — SPEC §3.4 auto-rotation: a press keeps turning (up to 3 steps)
    //     until an arrangement matches or the group comes back home; a full
    //     circle with no match is a failed rotation.
    this.rotationMode = 'single';
    this.rng = new RNG(seed);
    this.board = new Board();

    this.level = DIFFICULTY[difficulty].startLevel;
    this.survivalLevel = 0;
    this.score = 0; // float; displayed floored
    this.combosLeft = 0;
    this.cursor = { ...START_CURSOR };
    // Pivot attachment (§3.2/§5.4): when non-null, the cursor is attached to a
    // Flower/Pearl at {col,row} and rotation spins its ring instead of the triple.
    this.pivot = null;

    // Timed
    this.bonusJars = 0;
    this.currMax = TIME_MAX;
    this.timeCurrent = TIME_MAX;

    // Bombs
    this.bombFreq = 0;
    this.bombGrace = 0;

    // Survival
    this.survivalBonus = 0;
    this.lastFlowerMadeThisLevel = false;

    // Timing / flow
    this.elapsed = 0;          // total play ms
    this.idleMs = 0;           // time since last move (for hints)
    this.busy = false;         // an animation/move is in flight
    this.state = STATE.ACTIVE;
    this.won = false;
    this.loseReason = '';
    this.moveCounter = 0;      // used as passId for flowered exclusion

    // Stats (§13.1)
    this.stats = {
      comboSizes: [0, 0, 0, 0],
      flowers: 0, pearls: 0, bombs: 0, bonusStars: 0, bonusTrios: 0, bombBonusCombos: 0,
      piecesSpawned: 0, rotations: 0, failedRotations: 0,
      elapsedMs: 0, levelReached: this.level, survivalLevel: 0, score: 0, won: false,
    };

    this._lastGeneratedColor = -1;
    this._lastGeneratedWasBonus = false;

    this.start();
  }

  get levelTable() {
    return this.gameType === GAME_SURVIVAL
      ? getSurvivalLevel(this.survivalLevel)
      : getLevel(this.level);
  }

  get mult() {
    return this.gameType === GAME_SURVIVAL ? 1 : this.level + 1;
  }

  get colorsInPlay() {
    if (this.gameType === GAME_SURVIVAL) {
      return DIFFICULTY[this.difficulty].survivalColors;
    }
    return getLevel(this.level).colors;
  }

  // ---- Setup ----

  start() {
    const lt = this.levelTable;
    this.combosLeft = this.gameType === GAME_SURVIVAL ? 0 : lt.combos;

    if (this.gameType !== GAME_SURVIVAL) {
      // Bomb cadence (§8)
      this.bombFreq = lt.bombfreq === 0 ? lt.combos * 1000 : lt.bombfreq;
      const prev = this.level > 0 ? getLevel(this.level - 1) : null;
      this.bombGrace = (this.level > 0 && prev && lt.colors > prev.colors) ? 20 : 0;
      this.bombTimer = lt.bombtimer;
    } else {
      this.bombFreq = 0;
      this.bombGrace = 0;
    }

    this._lastGeneratedColor = -1;
    this._lastGeneratedWasBonus = false;
    this.fillBoard();
  }

  // Fill every live cell with a generated piece.
  fillBoard() {
    const survival = this.gameType === GAME_SURVIVAL;
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= this.board.maxRow(col); row++) {
        const piece = this.generatePiece(col, row, { avoidMatch: survival });
        this.board.set(col, row, piece);
      }
    }
  }

  // Generate one piece at (col,row), applying §7.3 regeneration rules.
  generatePiece(col, row, opts = {}) {
    const avoidMatch = !!opts.avoidMatch;
    const colors = this.colorsInPlay;
    const lt = this.levelTable;
    const bonusPct = lt.bonusfreq || 0;

    for (let attempt = 0; attempt < 64; attempt++) {
      const color = this.rng.range(0, colors - 1) + 1;
      const fBonus = bonusPct > 0 && this.rng.chance(bonusPct / 100);

      // Rule 1: not the same colour as the previously generated piece.
      if (color === this._lastGeneratedColor) continue;
      // Rule 2 (outside Survival): not Bonus if the previous was Bonus too.
      if (this.gameType !== GAME_SURVIVAL && fBonus && this._lastGeneratedWasBonus) continue;

      const piece = createPiece({ color, fBonus });

      // Rule 3 (Survival initial/refill + after lock sweep): no immediate match.
      if (avoidMatch) {
        this.board.set(col, row, piece);
        const m = findMatches(this.board, [[col, row]], { passId: -999 });
        this.board.set(col, row, null);
        if (m.clusters.length || m.trios.length || m.flowers.length) continue;
      }

      // Bomb (§8): only Marathon/Timed.
      if (this.gameType !== GAME_SURVIVAL) {
        if (this.bombFreq <= 0 && this.bombGrace <= 0) {
          piece.fBomb = true;
          piece.bombTick = this.bombTimer;
          this.bombFreq += lt.bombfreq;
          this.stats.bombs++;
        }
      }

      this._lastGeneratedColor = color;
      this._lastGeneratedWasBonus = fBonus;
      this.stats.piecesSpawned++;
      return piece;
    }
    // Fallback (shouldn't happen): plain piece.
    const color = this.rng.range(0, colors - 1) + 1;
    this._lastGeneratedColor = color;
    this._lastGeneratedWasBonus = false;
    this.stats.piecesSpawned++;
    return createPiece({ color });
  }

  // ---- Cursor / navigation (§3.2) ----

  // Check whether a cell holds a Flower or Pearl that is "fully surrounded" and
  // can therefore act as a pivot. Returns the pivot info or null.
  _pivotAt(col, row) {
    if (!cellExists(col, row)) return null;
    const p = this.board.get(col, row);
    if (!p) return null;
    const ft = p.flowerType;
    if (ft !== FLOWER_FLOWER && ft !== FLOWER_PEARL_DOWN && ft !== FLOWER_PEARL_UP) return null;
    const ns = this.board.neighbors(col, row);
    if (!ns) return null;
    if (ft === FLOWER_FLOWER) {
      // Flower needs all 6 neighbours to exist and be non-null.
      for (let i = 0; i < 6; i++) {
        if (!ns[i]) return null;
        if (!this.board.get(ns[i][0], ns[i][1])) return null;
      }
      return { col, row, kind: 'flower', ring: ns.slice() };
    }
    // Pearl: needs the 3 neighbours it pivots about.
    const slots = ft === FLOWER_PEARL_UP ? [0, 2, 4] : [1, 3, 5];
    const ring = [];
    for (const s of slots) {
      if (!ns[s]) return null;
      if (!this.board.get(ns[s][0], ns[s][1])) return null;
      ring.push(ns[s]);
    }
    return { col, row, kind: 'pearl', ring, flowerType: ft };
  }

  navigate(direction) {
    if (this.state !== STATE.ACTIVE || this.busy) return;

    // If attached to a pivot, any directional input detaches and lands on a ring cell.
    if (this.pivot) {
      const piv = this.pivot;
      this.pivot = null;
      // Land on the ring cell nearest the direction pressed.
      const ringCells = piv.ring || this.board.neighbors(piv.col, piv.row) || [];
      let best = null, bestD = Infinity;
      const dirVec = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[direction] || [0, 0];
      for (const [rc, rr] of ringCells) {
        if (!rc && rc !== 0) continue;
        const dx = rc - piv.col, dy = rr - piv.row;
        const d = dx * dirVec[0] + dy * dirVec[1]; // dot product — prefer direction
        if (d > bestD * -1) { /* skip */ }
        // Use negative dot so we pick the cell most in the direction.
        const score = -(dx * dirVec[0] + dy * dirVec[1]);
        if (score < bestD) { bestD = score; best = [rc, rr]; }
      }
      if (best) {
        // Place cursor adjacent to the chosen ring cell (as a normal cursor position).
        this.cursor = { col: best[0], row: best[1] * 2, vertex: 0 };
        // Clamp row to valid range.
        const maxR = this.board.maxRow(best[0]);
        if (this.cursor.row > maxR) this.cursor.row = maxR;
      }
      this.idleMs = 0;
      return;
    }

    const { col, row, vertex } = this.cursor;
    let nc = col, nr = row, nv = vertex;
    if (direction === 'right') {
      if (col < 8) {
        nc = col + 1;
        nr = row + (nc % 2 === 1 ? 2 : -2);
        nv = vertex === 0 ? (nc % 2 === 1 ? 1 : 2) : 0;
      }
    } else if (direction === 'left') {
      if (col > 0) {
        nc = col - 1;
        nr = row + (nc % 2 === 1 ? 2 : -2);
        nv = vertex === 0 ? (nc % 2 === 1 ? 1 : 2) : 0;
      }
    } else if (direction === 'up') {
      if ((col % 2 === 0 && row > 0) || (col % 2 === 1 && row > 2)) {
        nr = row - 1;
        nv = col % 2 === 0 ? 2 - vertex : 1 - vertex;
      }
    } else if (direction === 'down') {
      if ((col % 2 === 0 && row < 14) || (col % 2 === 1 && row < 16)) {
        nr = row + 1;
        nv = col % 2 === 0 ? 2 - vertex : 1 - vertex;
      }
    }

    // Snapping: test the cell the cursor would cross into (§3.2).
    // The "target cell" is the cell at the cursor's new position.
    if (nc !== col || nr !== row) {
      const piv = this._pivotAt(nc, nr);
      if (piv) {
        this.pivot = { col: piv.col, row: piv.row, kind: piv.kind, ring: piv.ring, flowerType: piv.flowerType };
        this.idleMs = 0;
        return;
      }
    }

    this.cursor = { col: nc, row: nr, vertex: nv };
    this.idleMs = 0;
  }

  // The three cells the cursor currently selects.
  selectedCells() {
    return cursorTriple(this.cursor.col, this.cursor.row, this.cursor.vertex);
  }

  // Can the cursor's triple (or pivot ring) be rotated right now?
  canRotate() {
    if (this.state !== STATE.ACTIVE || this.busy) return false;
    // Pivot rotation: check the ring cells are all filled.
    if (this.pivot) {
      const check = this._pivotAt(this.pivot.col, this.pivot.row);
      if (!check) return false;
      for (const [c, r] of check.ring) {
        const p = this.board.get(c, r);
        if (!p) return false;
        if (this.gameType === GAME_SURVIVAL && p.locked) return false;
      }
      return true;
    }
    const cells = this.selectedCells();
    for (const [c, r] of cells) {
      if (!cellExists(c, r)) return false;
      const p = this.board.get(c, r);
      if (!p) return false; // empty/hidden
      if (this.gameType === GAME_SURVIVAL && p.locked) return false;
    }
    return true;
  }

  // ---- Rotation cycle geometry ----

  // Return N cells sorted clockwise (by angle ascending) around their centroid.
  // Generalises the old 3-cell rotationCycle to any N >= 3.
  rotationCycleN(cells) {
    const n = cells.length;
    const centers = cells.map(([c, r]) => [cellX(c), cellY(c, r)]);
    let cx = 0, cy = 0;
    for (const [x, y] of centers) { cx += x; cy += y; }
    cx /= n; cy /= n;
    const angles = centers.map(([x, y]) => Math.atan2(y - cy, x - cx));
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => angles[a] - angles[b]);
    return order.map((i) => cells[i]);
  }

  // Return the 3 cells in clockwise order around their shared vertex.
  rotationCycle(cells) {
    return this.rotationCycleN(cells);
  }

  // Apply one rotation step to the board for N cells. direction: 1 = CW, -1 = CCW.
  applyRotationStepN(cells, direction) {
    const n = cells.length;
    const cycle = this.rotationCycleN(cells);
    const pieces = cycle.map(([c, r]) => this.board.get(c, r));
    for (let k = 0; k < n; k++) {
      const target = direction === 1 ? (k + 1) % n : (k + n - 1) % n;
      const [tc, tr] = cycle[target];
      this.board.set(tc, tr, pieces[k]);
    }
  }

  // Apply one rotation step to the board. direction: 1 = CW, -1 = CCW.
  applyRotationStep(cells, direction) {
    this.applyRotationStepN(cells, direction);
  }

  // ---- A move ----

  attemptRotation(direction) {
    // If attached to a Flower/Pearl pivot, delegate to pivot rotation (§5.4).
    if (this.pivot) return this.attemptPivotRotation(direction);
    if (!this.canRotate()) return { ok: false };
    this.busy = true;
    this.idleMs = 0;
    this.moveCounter++;
    const passId = this.moveCounter;

    const cells = this.selectedCells();
    const events = [];
    this.stats.rotations++;

    // 'single' (default): one 120° step per press; the pieces STAY where they
    // land, so a press that makes no match is a failed rotation but still
    // repositions the group (this is what makes setting up chains possible).
    // 'auto' (SPEC §3.4): a press keeps turning — up to 3 steps — until an
    // arrangement matches or the group comes back home; a full circle with no
    // match is a failed rotation and the pieces end where they started.
    const auto = this.rotationMode === 'auto';
    const maxSteps = auto ? 3 : 1;
    let stepsTaken = 0;
    let matched = false;

    while (stepsTaken < maxSteps) {
      this.applyRotationStep(cells, direction);
      stepsTaken++;
      events.push({ type: 'rotate', cells, direction, step: stepsTaken });
      const m = findMatches(this.board, expandWithNeighbors(this.board, cells), { passId });
      matched = !!(m.clusters.length || m.trios.length || m.flowers.length);
      if (matched) break;
    }

    if (!matched) {
      // Failed rotation. In 'single' mode the pieces remain in their new
      // (one-step) position; in 'auto' mode three steps bring them back home.
      this.stats.failedRotations++;
      this.tickBombs();
      this.bombFreq--;
      if (this.gameType === GAME_TIMED) {
        this.timeCurrent -= getLevel(this.level).t_bad;
        if (this.timeCurrent <= 0) this.endGame(false, 'time expired');
      }
      this.busy = false;
      return {
        ok: true, kind: 'failed', cells, direction, stepsTaken,
        events, scoreDelta: 0, matched: false,
        won: this.won, lost: this.state === STATE.GAMEOVER, loseReason: this.loseReason,
      };
    }

    // Resolution.
    const res = this.resolve(cells, passId, events);

    this.busy = false;
    return {
      ok: true, kind: 'rotation', cells, direction, stepsTaken,
      events, ...res,
      won: this.won, lost: this.state === STATE.GAMEOVER, loseReason: this.loseReason,
    };
  }

  // ---- Pivot rotation (§5.4) ----

  // Rotate the ring of an attached Flower (6 cells, 60°) or Pearl (3 cells, 120°).
  // No retry, no time penalty. One step then stop.
  attemptPivotRotation(direction) {
    if (this.state !== STATE.ACTIVE || this.busy) return { ok: false };
    const piv = this.pivot;
    if (!piv) return { ok: false };

    // Verify the pivot is still valid (piece still there, ring still full).
    const check = this._pivotAt(piv.col, piv.row);
    if (!check) { this.pivot = null; return { ok: false }; }

    this.busy = true;
    this.idleMs = 0;
    this.moveCounter++;
    const passId = this.moveCounter;
    this.stats.rotations++;

    const cells = check.ring; // 6 for Flower, 3 for Pearl
    const angleStep = check.kind === 'flower' ? 60 : 120;
    const events = [];

    // Apply one rotation step.
    this.applyRotationStepN(cells, direction);
    events.push({
      type: 'rotate', cells, direction, step: 1,
      pivot: [piv.col, piv.row], angleStep,
    });

    // Check for matches among the moved cells (expand with neighbours so the
    // pivot centre itself is checked — a pivot rotation can complete a flower).
    const m = findMatches(this.board, expandWithNeighbors(this.board, cells), { passId });
    const matched = !!(m.clusters.length || m.trios.length || m.flowers.length);

    if (!matched) {
      // Failed pivot rotation: no retry, no time penalty (§5.4).
      this.stats.failedRotations++;
      this.tickBombs();
      this.bombFreq--;
      this.busy = false;
      return {
        ok: true, kind: 'failed', cells, direction, stepsTaken: 1,
        pivot: [piv.col, piv.row],
        events, scoreDelta: 0, matched: false,
        won: this.won, lost: this.state === STATE.GAMEOVER, loseReason: this.loseReason,
      };
    }

    // Resolution.
    const res = this.resolve(cells, passId, events);
    this.busy = false;
    return {
      ok: true, kind: 'rotation', cells, direction, stepsTaken: 1,
      pivot: [piv.col, piv.row],
      events, ...res,
      won: this.won, lost: this.state === STATE.GAMEOVER, loseReason: this.loseReason,
    };
  }

  // Resolve matches with cascades. Returns { scoreDelta, combosUsed, levelUp, ... }.
  resolve(firstCells, passId, events) {
    // §8: bombs tick once per completed move, before any refill this move, so a
    // bomb spawned by this move's refill is not decremented until the next move.
    this.tickBombs();
    this.bombFreq--;

    let scoreDelta = 0;
    let combosUsed = 0;
    let cascadeIndex = 0;
    let levelUp = false;

    let candidates = expandWithNeighbors(this.board, firstCells);
    let m = findMatches(this.board, candidates, { passId });

    while (m.clusters.length || m.trios.length || m.flowers.length) {
      const pass = this.resolvePass(m, passId, cascadeIndex, events);
      scoreDelta += pass.score;
      combosUsed += pass.combos;
      if (pass.levelUp) levelUp = true;

      // Collapse + gravity + refill.
      const fallEvents = this.collapseAndRefill(pass.destroy, pass.hasFlower, events);

      // Cascade: re-check matches for everything that changed position — newly
      // spawned pieces AND pieces that fell. (Checking only spawns missed triples
      // formed by fallen pieces landing next to stationary ones.)
      const changed = [
        ...fallEvents.spawns.map((s) => [s.col, s.row]),
        ...fallEvents.moves.map((mv) => [mv.col, mv.toRow]),
      ];
      candidates = expandWithNeighbors(this.board, changed);
      m = findMatches(this.board, candidates, { passId });
      cascadeIndex++;

      if (this.state === STATE.GAMEOVER || this.won) break;
    }

    this.score += scoreDelta;
    this.stats.score = Math.floor(this.score);

    // Marathon/Timed level progression.
    if (this.gameType !== GAME_SURVIVAL && !this.won) {
      this.combosLeft -= combosUsed;
      if (getLevel(this.level).combos > 0 && this.combosLeft <= 0) {
        this.levelUp();
        levelUp = true;
      }
    }

    // Survival (§9.3): clearing the entire board at any point wins.
    if (this.gameType === GAME_SURVIVAL && !this.won && this.board.countPieces() === 0) {
      this.win();
    }

    return { scoreDelta, combosUsed, levelUp, cascades: cascadeIndex };
  }

  // Resolve one cascade pass: score groups/trios/flowers, decide what to destroy.
  resolvePass(m, passId, cascadeIndex, events) {
    const mult = this.mult;
    let score = 0;
    let combos = 0;
    let levelUp = false;
    const destroy = new Set(); // cell keys to remove
    let hasFlower = false;

    // Flowers take precedence (§5.3): a Flower's centre is promoted, not destroyed,
    // so any cluster/trio sharing a piece with a Flower is subsumed by it.
    const flowerPieces = new Set();
    for (const f of m.flowers) {
      flowerPieces.add(cellKey(f.center[0], f.center[1]));
      for (const [c, r] of f.ring) flowerPieces.add(cellKey(c, r));
    }
    const clusters = m.clusters.filter(
      (cl) => !cl.cells.some(([c, r]) => flowerPieces.has(cellKey(c, r))));
    const trios = m.trios.filter(
      (tr) => !tr.cells.some(([c, r]) => flowerPieces.has(cellKey(c, r))));

    // Colour clusters (merged into groups).
    const groups = mergeClusters(clusters);
    groups.forEach((group, gi) => {
      const len = group.cells.length;
      const base = this.clusterBase(group.color);
      const stars = group.cells.reduce((n, [c, r]) => {
        const p = this.board.get(c, r);
        return n + (p && p.fBonus ? 1 : 0);
      }, 0);
      const bonusMult = base === TRIO_BASE ? 1 : Math.pow(2, stars);
      const cascadeBonus = gi > 0 ? CASCADE_BONUS * mult : 0;
      const groupScore = (base * (len - 2) * mult + cascadeBonus) * bonusMult;
      score += groupScore;
      combos++;

      // Stats.
      this.stats.comboSizes[Math.min(len - 3, 3)]++;
      this.stats.bonusStars += stars;

      // §8: a pearl cluster wins the game.
      if (group.color === COLOR_PEARL_A || group.color === COLOR_PEARL_B) {
        this.win();
      }

      // §8: every scored combo decrements bombGrace; at 0, force the next drop to be a bomb.
      if (this.gameType !== GAME_SURVIVAL && this.bombGrace > 0) {
        this.bombGrace--;
        if (this.bombGrace <= 0) this.bombFreq = 0;
      }

      for (const [c, r] of group.cells) destroy.add(cellKey(c, r));

      // §9.3 Survival: a cluster containing at least one Bonus star unlocks every
      // piece adjacent to that cluster.
      if (this.gameType === GAME_SURVIVAL && stars > 0) {
        this.unlockAround(group.cells);
      }

      // Bomb + star blast (§8): cluster contains a Bomb and a Bonus star ->
      // remove every piece of that colour on the whole board.
      const hasBomb = group.cells.some(([c, r]) => this.board.get(c, r)?.fBomb);
      const hasStar = group.cells.some(([c, r]) => this.board.get(c, r)?.fBonus);
      if (hasBomb && hasStar) {
        this.stats.bombBonusCombos++;
        for (let cc = 0; cc < BOARD_WIDTH; cc++) {
          for (let rr = 0; rr <= this.board.maxRow(cc); rr++) {
            const p = this.board.get(cc, rr);
            if (p && p.color === group.color) destroy.add(cellKey(cc, rr));
          }
        }
      }

      events.push({
        type: 'score', kind: 'cluster', cells: group.cells, color: group.color,
        points: groupScore, bonusMult,
      });
    });

    // Bonus trios.
    for (const trio of trios) {
      const trioScore = TRIO_BASE * (3 - 2) * mult * 1; // bonusMult = 1
      score += trioScore;
      combos++;
      this.stats.bonusTrios++;
      this.stats.bonusStars += 3;
      for (const [c, r] of trio.cells) destroy.add(cellKey(c, r));
      // §9.3 Survival: a bonus trio unlocks everything around it.
      if (this.gameType === GAME_SURVIVAL) this.unlockAround(trio.cells);
      events.push({ type: 'score', kind: 'trio', cells: trio.cells, points: trioScore, bonusMult: 1 });
    }

    // Flowers (§5.3).
    for (const flower of m.flowers) {
      const fr = this.resolveFlower(flower, passId, destroy, events);
      score += fr.score;
      combos++;
      if (fr.win) { this.win(); }
      hasFlower = true;
    }

    return { score, combos, levelUp, destroy: [...destroy], hasFlower };
  }

  clusterBase(color) {
    if (color === COLOR_FLOWER) return FLOWER_CLUSTER_BASE;
    if (color === COLOR_PEARL_A || color === COLOR_PEARL_B) return PEARL_CLUSTER_BASE;
    return CLUSTER_BASE;
  }

  // Resolve a 7-piece Flower (§5.3, §6.2). Mutates `destroy` set.
  resolveFlower(flower, passId, destroy, events) {
    const { center, ring, centerColor } = flower;
    const [cc, cr] = center;
    const centre = this.board.get(cc, cr);
    // Capture the centre's flowerType BEFORE promotion mutates it (the stats
    // check below must see the pre-promotion value).
    const centreTypeBefore = centre ? centre.flowerType : FLOWER_NONE;
    const mult = this.mult;
    const survival = this.gameType === GAME_SURVIVAL;

    // Determine ring composition.
    const ringPieces = ring.map(([c, r]) => this.board.get(c, r));
    const ringAllOrdinary = ringPieces.every((p) => p.flowerType === FLOWER_NONE);
    const ringAllFlowers = ringPieces.every((p) => p.flowerType === FLOWER_FLOWER);
    const ringAllPearls = ringPieces.every((p) => p.flowerType === FLOWER_PEARL_DOWN || p.flowerType === FLOWER_PEARL_UP);

    // §6.2 base score.
    let base;
    let win = false;
    if (ringAllOrdinary) {
      if (centre.flowerType === FLOWER_NONE) base = FLOWER_SCORE[0];
      else if (centre.flowerType === FLOWER_FLOWER) base = FLOWER_SCORE[1];
      else base = FLOWER_SCORE[2];
    } else if (ringAllFlowers) {
      base = centre.flowerType === FLOWER_PEARL_DOWN || centre.flowerType === FLOWER_PEARL_UP
        ? PEARL_SCORE[1] : PEARL_SCORE[0];
    } else if (ringAllPearls) {
      base = (centre.flowerType === FLOWER_FLOWER || centre.flowerType === FLOWER_PEARL_DOWN || centre.flowerType === FLOWER_PEARL_UP)
        ? PEARL_FLOWER_SCORE[1] : PEARL_FLOWER_SCORE[0];
      win = true;
    } else {
      base = FLOWER_SCORE[0];
    }

    const ringStars = ringPieces.reduce((n, p) => n + (p.fBonus ? 1 : 0), 0);
    const bonusMult = Math.pow(2, ringStars);
    const points = base * mult * bonusMult;

    // Destroy the ring (and centre in Survival).
    for (const [c, r] of ring) destroy.add(cellKey(c, r));
    if (survival) destroy.add(cellKey(cc, cr));

    // §5.3 step 4: if the centre was a Bonus piece, the blast widens.
    if (centre.fBonus) {
      for (const [rc, rr] of ring) {
        const ns = this.board.neighbors(rc, rr);
        if (!ns) continue;
        for (const n of ns) {
          if (n) destroy.add(cellKey(n[0], n[1]));
        }
      }
    }

    // Promote the centre (not in Survival — the centre is destroyed there).
    let promotion = null;
    if (!survival) {
      if (ringAllOrdinary) {
        if (centre.flowerType === FLOWER_NONE) {
          promotion = { type: 'flower' };
        } else if (centre.flowerType === FLOWER_FLOWER) {
          // Re-flower an existing star (user decision #2 / Wikipedia): the old star
          // is consumed and a new Flower spawns at the top of that column.
          destroy.add(cellKey(cc, cr));
          this._pendingStarSpawns = this._pendingStarSpawns || [];
          this._pendingStarSpawns.push({ col: cc });
        } // else stays Pearl
      } else if (ringAllFlowers) {
        promotion = { type: 'pearl', flowerType: this.rng.chance(0.5) ? FLOWER_PEARL_DOWN : FLOWER_PEARL_UP };
      } else if (ringAllPearls) {
        promotion = { type: 'pearl', flowerType: centre.flowerType === FLOWER_FLOWER ? FLOWER_PEARL_DOWN : centre.flowerType };
      }
      if (promotion) {
        this.applyPromotion(center, promotion);
        const p = this.board.get(cc, cr);
        if (p) p._floweredAt = passId; // excluded from re-match this pass
      }
    }

    if (ringAllFlowers || ringAllPearls || (ringAllOrdinary && centreTypeBefore === FLOWER_NONE)) {
      this.stats.flowers++;
    }
    if (promotion && promotion.type === 'pearl') this.stats.pearls++;
    this.lastFlowerMadeThisLevel = true;

    // Timed: refill clock + bonus jar (§9.2).
    if (this.gameType === GAME_TIMED) {
      this.bonusJars = Math.min(BONUS_MAX, this.bonusJars + 1);
      this.currMax = TIME_MAX + this.bonusJars * BONUS_TIME;
      this.timeCurrent = this.currMax;
    }

    // Survival Flower (§9.3): destroy every piece of the centre's colour anywhere,
    // unlock every locked piece.
    if (survival) {
      for (let c = 0; c < BOARD_WIDTH; c++) {
        for (let r = 0; r <= this.board.maxRow(c); r++) {
          const p = this.board.get(c, r);
          if (p && p.color === centerColor) destroy.add(cellKey(c, r));
          if (p && p.locked) p.locked = false;
        }
      }
    }

    events.push({
      type: 'score', kind: 'flower', cells: [center, ...ring], color: centerColor,
      points, bonusMult, promotion,
    });

    return { score: points, win };
  }

  applyPromotion(center, promotion) {
    const [cc, cr] = center;
    const p = this.board.get(cc, cr);
    if (!p) return;
    if (promotion.type === 'flower') {
      p.flowerType = FLOWER_FLOWER;
      p.color = COLOR_FLOWER;
    } else if (promotion.type === 'pearl') {
      p.flowerType = promotion.flowerType;
      p.color = pearlColor(promotion.flowerType);
    }
  }

  // §9.3 Survival: unlock every piece adjacent to the given cells (used when a
  // star-cluster or bonus trio resolves).
  unlockAround(cells) {
    for (const [c, r] of cells) {
      const ns = this.board.neighbors(c, r);
      if (!ns) continue;
      for (const n of ns) {
        if (!n) continue;
        const p = this.board.get(n[0], n[1]);
        if (p) p.locked = false;
      }
    }
  }

  // Collapse destroyed pieces, apply gravity, refill. Returns { spawns, moves }.
  collapseAndRefill(destroyKeys, hasFlower, events) {
    const destroy = new Set(destroyKeys);
    const collapseDuration = hasFlower ? FLOWER_COLLAPSE_SPEED : COLLAPSE_SPEED;

    // Remove destroyed pieces.
    const collapsedCells = [];
    for (const key of destroy) {
      const [c, r] = [Math.floor(key / 100), key % 100];
      if (this.board.get(c, r)) {
        collapsedCells.push([c, r]);
        this.board.set(c, r, null);
      }
    }
    events.push({ type: 'collapse', cells: collapsedCells, duration: collapseDuration, isFlower: hasFlower });

    // Gravity + refill, column by column.
    const spawns = [];
    const allMoves = [];
    const survival = this.gameType === GAME_SURVIVAL;

    // Re-flower spawn (user decision #2): if a Flower formed around an existing
    // Flower, the old star was consumed; we need to reserve one slot at the top
    // of that column for the new Flower before the normal refill fills everything.
    const starSpawnCols = new Set();
    if (this._pendingStarSpawns && this._pendingStarSpawns.length && !survival) {
      for (const { col } of this._pendingStarSpawns) starSpawnCols.add(col);
      this._pendingStarSpawns = [];
    }

    for (let col = 0; col < BOARD_WIDTH; col++) {
      const { moves, emptyCount, maxRow } = this.board.collapseColumnTracked(col);
      for (const mv of moves) allMoves.push({ col, fromRow: mv.fromRow, toRow: mv.toRow });
      if (!survival) {
        // If this column needs a star spawn, reserve the top row for it.
        const reserveForStar = starSpawnCols.has(col) ? 1 : 0;
        const refillCount = emptyCount - reserveForStar;
        // Refill the top `refillCount` cells with new pieces (skipping the reserved row).
        for (let i = 0; i < refillCount; i++) {
          const row = i; // top cells are rows 0..refillCount-1
          const piece = this.generatePiece(col, row, { avoidMatch: false });
          this.board.set(col, row, piece);
          spawns.push({ col, row, piece });
        }
        // Place the star in the reserved row (after the normal refills).
        if (reserveForStar && emptyCount > 0) {
          const starRow = refillCount; // the row just below the normal refills
          const piece = createPiece({ flowerType: FLOWER_FLOWER, color: COLOR_FLOWER });
          this.board.set(col, starRow, piece);
          spawns.push({ col, row: starRow, piece });
        }
      }
      // In Survival, the top emptyCount cells stay empty (hidden holes).
    }

    const fallDuration = this.estimateFallDuration();
    events.push({ type: 'fall', moves: allMoves, spawns, duration: fallDuration });
    return { spawns, moves: allMoves };
  }

  estimateFallDuration() {
    // y = startY + 5e-7 * t^3 ; a fall of ~1 row (55.8px) takes t = (55.8/5e-7)^(1/3) ≈ 566ms.
    // Use a representative duration for the whole column fall.
    return 600;
  }

  // ---- Win / lose / level ----

  win() {
    if (this.won) return;
    this.won = true;
    this.state = STATE.GAMEOVER;
    this.stats.won = true;
    if (this.gameType === GAME_SURVIVAL) {
      this.score += SURVIVAL_CLEAR_BONUS;
    }
  }

  endGame(won, reason) {
    this.won = won;
    this.state = STATE.GAMEOVER;
    this.loseReason = reason;
    this.stats.won = won;
  }

  levelUp() {
    this.level++;
    this.stats.levelReached = this.level;
    this.state = STATE.LEVELUP;
    const lt = getLevel(this.level);
    this.combosLeft = lt.combos;
    this.bombFreq = lt.bombfreq === 0 ? lt.combos * 1000 : lt.bombfreq;
    const prev = getLevel(this.level - 1);
    this.bombGrace = (lt.colors > prev.colors) ? 20 : 0;
    this.bombTimer = lt.bombtimer;
    this.lastFlowerMadeThisLevel = false;
    // New board.
    this._lastGeneratedColor = -1;
    this._lastGeneratedWasBonus = false;
    this.fillBoard();
    this.state = STATE.ACTIVE;
  }

  // Decrement every bomb on the board by 1 (§8). If one reaches 0 it explodes and
  // ends the game. Only one bomb explodes per move.
  tickBombs() {
    if (this.gameType === GAME_SURVIVAL) return;
    if (this.state === STATE.GAMEOVER) return;
    let exploded = null;
    this.board.forEachCell((c, r, p) => {
      if (p && p.fBomb && !exploded) {
        p.bombTick--;
        if (p.bombTick <= 0) exploded = [c, r];
      }
    });
    if (exploded) {
      this.bombExploding = true;
      this.bombExplodeCell = exploded;
      this.endGame(false, 'bomb exploded');
    }
  }

  // ---- Update loop (time-based) ----

  update(dt) {
    if (this.state !== STATE.ACTIVE) return;
    this.elapsed += dt;
    this.stats.elapsedMs = this.elapsed;
    this.idleMs += dt;

    if (this.gameType === GAME_TIMED) {
      this.timeCurrent -= dt;
      if (this.timeCurrent <= 0) {
        this.timeCurrent = 0;
        this.endGame(false, 'time expired');
      }
    }
  }

  // ---- No legal moves (§12) ----

  hasLegalMove() {
    // Brute force: try rotating every vertex triple in both directions and see
    // if any produces a match. (Expensive but correct; board is small.)
    return this.findHint() !== null;
  }

  findHint() {
    // Returns a candidate {cells} that would produce a match, or null.
    const seen = new Set();
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        for (let vertex = 0; vertex < 3; vertex++) {
          const cells = cursorTriple(col, row, vertex);
          if (!cells.every(([c, r]) => cellExists(c, r))) continue;
          // Only triples that can actually be rotated: every cell filled, and (in
          // Survival) none locked. Otherwise attemptRotation would reject the move.
          let rotatable = true;
          for (const [c, r] of cells) {
            const p = this.board.get(c, r);
            if (!p) { rotatable = false; break; }
            if (this.gameType === GAME_SURVIVAL && p.locked) { rotatable = false; break; }
          }
          if (!rotatable) continue;
          const key = cells.map(([c, r]) => `${c},${r}`).sort().join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          // Try both directions.
          for (const dir of [1, -1]) {
            const snapshot = cells.map(([c, r]) => this.board.get(c, r));
            // Simulate one step.
            this.applyRotationStep(cells, dir);
            const m = findMatches(this.board, cells, { passId: -999 });
            // Undo.
            this.applyRotationStep(cells, -dir);
            if (m.clusters.length || m.trios.length || m.flowers.length) {
              return { cells, direction: dir, cursor: { col, row, vertex } };
            }
          }
        }
      }
    }
    return null;
  }

  // ---- No legal moves (§12) ----

  // Marathon/Timed: re-roll every piece's colour in place, keeping positions and
  // removing Flower/Pearl/Bomb specialness, ending match-free. Score/level/clock/
  // combos are untouched.
  rerollBoard() {
    const colors = this.colorsInPlay;
    const cells = [];
    this.board.forEachCell((c, r) => cells.push([c, r]));
    for (const [c, r] of cells) {
      const p = this.board.get(c, r);
      if (!p) continue;
      p.flowerType = FLOWER_NONE;
      p.fBomb = false;
      p.bombTick = 0;
      for (let attempt = 0; attempt < 32; attempt++) {
        p.color = this.rng.range(0, colors - 1) + 1;
        const m = findMatches(this.board, [[c, r]], { passId: -999 });
        if (!m.clusters.length && !m.trios.length && !m.flowers.length) break;
      }
    }
  }

  // Survival (§9.3 / §12): the lock sweep + refill run when a round has no moves.
  // Locks every unlocked visible piece, pays hiddenCells * survivalLevel, refills the
  // hidden (empty) cells with fresh unlocked pieces, and bumps survivalLevel.
  // Returns { ended } when there is nothing left to fill (lose), else { refilled, bonus }.
  lockSweep() {
    const hidden = [];
    this.board.forEachCell((c, r) => {
      if (!this.board.get(c, r)) hidden.push([c, r]);
    });

    if (hidden.length === 0) {
      this.endGame(false, 'no more moves');
      return { ended: true };
    }

    let lockedCount = 0;
    this.board.forEachCell((c, r, p) => {
      if (p && !p.locked) { p.locked = true; lockedCount++; }
    });

    const bonus = hidden.length * this.survivalLevel;
    this.survivalBonus += bonus;
    this.score += bonus;

    const refilled = [];
    for (const [c, r] of hidden) {
      const piece = this.generatePiece(c, r, { avoidMatch: true });
      piece.locked = false;
      this.board.set(c, r, piece);
      refilled.push({ col: c, row: r, piece });
    }

    this.survivalLevel++;
    this.stats.survivalLevel = this.survivalLevel;

    if (this.survivalLevel >= SURVIVAL_WIN_LEVEL) this.win();

    return { ended: false, lockedCount, bonus, refilled };
  }
}

export default Game;