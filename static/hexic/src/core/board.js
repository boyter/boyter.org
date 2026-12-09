// board.js — the board model: cells, pieces, neighbours, column gravity.

import {
  BOARD_WIDTH, BOARD_HEIGHT, cellExists, neighbors,
  FLOWER_NONE, FLOWER_FLOWER, FLOWER_PEARL_DOWN, FLOWER_PEARL_UP,
  pearlColor, pearlFlowerType, COLOR_FLOWER, COLOR_PEARL_A, COLOR_PEARL_B,
  ANIM,
} from './constants.js';

// A Piece is a plain object. `hidden` cells have no piece (grid entry null).
export function createPiece(overrides = {}) {
  return {
    color: 1,
    flowerType: FLOWER_NONE,
    fBonus: false,
    fBomb: false,
    bombTick: 0,
    locked: false,
    animState: ANIM.IDLE,
    // bookkeeping used during resolution
    _floweredAt: -1, // timestamp this piece was produced by a Flower (excluded from re-match)
    ...overrides,
  };
}

export class Board {
  constructor() {
    // grid[col][row] = Piece | null. Non-existent cells are null.
    this.grid = [];
    for (let col = 0; col < BOARD_WIDTH; col++) {
      const column = [];
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        column.push(cellExists(col, row) ? null : undefined);
      }
      this.grid.push(column);
    }
  }

  exists(col, row) {
    return cellExists(col, row);
  }

  inBounds(col, row) {
    return col >= 0 && col < BOARD_WIDTH && row >= 0 && row <= BOARD_HEIGHT;
  }

  get(col, row) {
    if (!this.inBounds(col, row)) return null;
    const cell = this.grid[col][row];
    return cell === undefined ? null : cell;
  }

  set(col, row, piece) {
    this.grid[col][row] = piece;
  }

  // Is this cell a live (existing) cell?
  isLive(col, row) {
    return this.inBounds(col, row) && this.grid[col][row] !== undefined;
  }

  neighbors(col, row) {
    return neighbors(col, row);
  }

  // Iterate every live cell. fn(col, row, piece).
  forEachCell(fn) {
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        if (this.grid[col][row] !== undefined) {
          fn(col, row, this.grid[col][row]);
        }
      }
    }
  }

  // Column height (number of live cells in a column): 9 for odd, 8 for even.
  columnHeight(col) {
    return col % 2 === 1 ? BOARD_HEIGHT + 1 : BOARD_HEIGHT; // 9 or 8
  }

  maxRow(col) {
    return this.columnHeight(col) - 1; // 8 for odd, 7 for even
  }

  clone() {
    const b = new Board();
    for (let col = 0; col < BOARD_WIDTH; col++) {
      for (let row = 0; row <= BOARD_HEIGHT; row++) {
        const p = this.grid[col][row];
        b.grid[col][row] = p === undefined ? undefined : (p === null ? null : { ...p });
      }
    }
    return b;
  }

  // Count pieces currently on the board (non-null, non-hidden).
  countPieces() {
    let n = 0;
    this.forEachCell((c, r, p) => { if (p) n++; });
    return n;
  }

  // Collapse one column: shift every piece straight down so pieces settle to the
  // bottom and empty cells accumulate at the top, recording where each piece came
  // from (for animation).
  //   moves: [{ fromRow, toRow, piece }]
  //   emptyCount: number of cells now empty at the top
  //   maxRow: the column's bottom row index
  collapseColumnTracked(col) {
    const maxRow = this.maxRow(col);
    const entries = []; // { piece, fromRow }
    for (let row = 0; row <= maxRow; row++) {
      const p = this.grid[col][row];
      if (p !== null && p !== undefined) entries.push({ piece: p, fromRow: row });
    }
    for (let row = 0; row <= maxRow; row++) this.grid[col][row] = null;
    const n = entries.length;
    const moves = [];
    for (let i = 0; i < n; i++) {
      const toRow = maxRow - (n - 1 - i);
      this.grid[col][toRow] = entries[i].piece;
      if (entries[i].fromRow !== toRow) {
        moves.push({ fromRow: entries[i].fromRow, toRow, piece: entries[i].piece });
      }
    }
    return { moves, emptyCount: (maxRow + 1) - n, maxRow };
  }
}

export default Board;