// matching.js — match detection per SPEC.md §5.
//
// Matches are only ever searched around the pieces that just moved (the rotated
// group) plus, separately, newly generated pieces. There is no global scan.
//
// Three match kinds:
//   §5.1 colour cluster (3+ same colour around one vertex)
//   §5.2 bonus trio     (3 pieces all carrying a Bonus star, colour irrelevant)
//   §5.3 flower (7)     (a centre ringed by 6 pieces of ONE colour — ring-only
//                        rule, player-confirmed; the centre's own colour is ignored)
//
// Overlapping colour clusters are merged into one group (groups sharing a piece
// merge). Bonus trios never merge. Flowers are handled per-centre.

import { neighbors } from './constants.js';

// Unique numeric key for a cell.
export function cellKey(col, row) {
  return col * 100 + row;
}
export function keyToCell(key) {
  return [Math.floor(key / 100), key % 100];
}

class UnionFind {
  constructor() { this.parent = new Map(); }
  find(x) {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let p = this.parent.get(x);
    while (p !== this.parent.get(p)) {
      this.parent.set(p, this.parent.get(this.parent.get(p))); // path halving
      p = this.parent.get(p);
    }
    return p;
  }
  union(a, b) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

// A piece is matchable if it exists and is not hidden/void.
function matchable(piece) {
  return piece != null && !piece.hidden;
}

/**
 * Find all matches involving the candidate cells.
 * @param {Board} board
 * @param {Array<[number,number]>} candidates  cells whose pieces just moved/spawned
 * @param {object} opts  { passId } — pieces promoted by a Flower this pass are
 *                        excluded from re-matching (§5.3).
 * @returns {{clusters:Array, trios:Array, flowers:Array}}
 */
export function findMatches(board, candidates, opts = {}) {
  const passId = opts.passId ?? -1;
  const clusters = [];
  const trios = [];
  const flowers = [];

  for (const [col, row] of candidates) {
    const c = board.get(col, row);
    if (!matchable(c)) continue;
    if (c._floweredAt === passId) continue; // just promoted by a Flower this pass
    const ns = board.neighbors(col, row);
    if (!ns) continue;

    // §5.1 / §5.2 — check each vertex (neighbour[i-1], self, neighbour[i]).
    for (let i = 0; i < 6; i++) {
      const A = ns[(i + 5) % 6];
      const B = ns[i];
      if (!A || !B) continue;
      const pa = board.get(A[0], A[1]);
      const pb = board.get(B[0], B[1]);
      if (!matchable(pa) || !matchable(pb)) continue;

      if (pa.fBonus && pb.fBonus && c.fBonus) {
        // §5.2 bonus trio takes precedence (colour irrelevant).
        trios.push({ cells: [A, [col, row], B] });
      } else if (pa.color === c.color && pb.color === c.color) {
        clusters.push({ cells: [A, [col, row], B], color: c.color });
      }
    }

    // §5.3 flower (ring-only rule) — all 6 neighbours exist and share one colour
    // with each other. The centre's own colour is irrelevant (player-confirmed:
    // the spec's "centre must match the ring" rule is near-impossible to hit).
    // The Flower's colour is the ring's colour.
    let allSame = true;
    const ring = [];
    let ringColor = -1;
    for (let i = 0; i < 6; i++) {
      const n = ns[i];
      if (!n) { allSame = false; break; }
      const p = board.get(n[0], n[1]);
      if (!matchable(p)) { allSame = false; break; }
      if (ringColor === -1) ringColor = p.color;
      else if (p.color !== ringColor) { allSame = false; break; }
      ring.push(n);
    }
    if (allSame && ring.length === 6) {
      flowers.push({ center: [col, row], ring, centerColor: ringColor });
    }
  }

  return { clusters, trios, flowers };
}

/**
 * Merge overlapping colour clusters into groups (union-find on shared cells).
 * All members of a merged group share one colour (they overlap through a piece).
 * @returns {Array<{cells:Array<[number,number]>, color:number}>}
 */
export function mergeClusters(clusters) {
  if (clusters.length === 0) return [];
  const uf = new UnionFind();
  const colorByKey = new Map(); // cell key -> colour

  for (const cl of clusters) {
    const keys = cl.cells.map(([c, r]) => cellKey(c, r));
    for (const k of keys) {
      uf.find(k);
      colorByKey.set(k, cl.color);
    }
    uf.union(keys[0], keys[1]);
    uf.union(keys[1], keys[2]);
  }

  // Group every member key by its final root.
  const groups = new Map(); // root -> { keys:Set, color }
  for (const k of colorByKey.keys()) {
    const root = uf.find(k);
    if (!groups.has(root)) groups.set(root, { keys: new Set(), color: colorByKey.get(k) });
    groups.get(root).keys.add(k);
  }

  const out = [];
  for (const { keys, color } of groups.values()) {
    out.push({ cells: [...keys].map(keyToCell), color });
  }
  return out;
}

/**
 * True if `cells` (array of [col,row]) are all mutually adjacent around one vertex.
 * Used by acceptance test 2.
 */
export function triplesAreValid(board, triple) {
  if (triple.length !== 3) return false;
  for (let a = 0; a < 3; a++) {
    for (let b = a + 1; b < 3; b++) {
      const [ca, ra] = triple[a];
      const [cb, rb] = triple[b];
      const ns = board.neighbors(ca, ra);
      if (!ns) return false;
      if (!ns.some((n) => n && n[0] === cb && n[1] === rb)) return false;
    }
  }
  return true;
}