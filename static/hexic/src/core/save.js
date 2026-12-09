// save.js — serialise / deserialise a Game for save-resume (§13.3).
//
// Pure functions: no DOM, no localStorage. The browser layer (main.js) is
// responsible for persisting the returned object (localStorage) and for
// reconstructing a Game from a loaded object.
//
// Board serialisation follows SPEC §13.3: one fixed-width record per existing
// cell, column-major. The spec's record is 7 characters with a 1-digit colour,
// but Pearl colours are 9 AND 10 (§2.3) and 10 does not fit in one digit — this
// is FIXES.md finding A2. We therefore use the spec's *recommended* fix: an
// 8-character record with a two-digit colour (00–10).
//
//   [ color 2 digits 00-10 ][ locked t/f ][ hidden t/f ][ flowerType 0-3 ]
//   [ fBonus t/f ][ fBomb t/f ][ bombTick digit 0-9 or 'u' ]
//
// A hidden cell (Survival hole) is recorded as colour `00` + hidden `t`; on load
// it becomes a null grid entry (the current board model represents holes as
// null, which the renderer already skips).

import { BOARD_WIDTH, STATE } from './constants.js';
import { Board, createPiece } from './board.js';
import { RNG } from './rng.js';
import { Game } from './game.js';

export const SAVE_VERSION = 1;

// ---- Board ----

// Returns an array of 8-char records, one per existing cell, column-major.
export function serializeBoard(board) {
  const records = [];
  for (let col = 0; col < BOARD_WIDTH; col++) {
    for (let row = 0; row <= board.maxRow(col); row++) {
      const p = board.get(col, row);
      if (!p) {
        // Hidden / empty cell.
        records.push('00' + 'f' + 't' + '0' + 'f' + 'f' + 'u');
      } else {
        const color = String(Math.max(0, Math.min(10, p.color))).padStart(2, '0');
        const locked = p.locked ? 't' : 'f';
        const ft = String(p.flowerType | 0);
        const fBonus = p.fBonus ? 't' : 'f';
        const fBomb = p.fBomb ? 't' : 'f';
        const tick = p.fBomb ? String(Math.max(0, Math.min(9, p.bombTick | 0))) : 'u';
        records.push(color + locked + 'f' + ft + fBonus + fBomb + tick);
      }
    }
  }
  return records;
}

// Rebuild a Board from records (must have been produced by serializeBoard).
export function deserializeBoard(records) {
  const board = new Board();
  let i = 0;
  for (let col = 0; col < BOARD_WIDTH; col++) {
    for (let row = 0; row <= board.maxRow(col); row++) {
      const rec = records[i++];
      if (typeof rec !== 'string' || rec.length !== 8) {
        throw new Error('bad save record: ' + rec);
      }
      const color = parseInt(rec.slice(0, 2), 10);
      const locked = rec[2] === 't';
      const hidden = rec[3] === 't';
      const flowerType = parseInt(rec[4], 10);
      const fBonus = rec[5] === 't';
      const fBomb = rec[6] === 't';
      const tickChar = rec[7];
      if (hidden || color === 0) {
        board.set(col, row, null);
      } else {
        board.set(col, row, createPiece({
          color,
          flowerType,
          fBonus,
          fBomb,
          bombTick: tickChar === 'u' ? 0 : parseInt(tickChar, 10),
          locked,
        }));
      }
    }
  }
  return board;
}

// ---- Whole game ----

// Capture everything needed to resume a game (§13.3 + the internal generation
// state required for the resumed game to behave identically to an uninterrupted
// one: RNG position, generation history, bomb cadence, move counter).
export function serializeGame(game) {
  return {
    version: SAVE_VERSION,
    gameType: game.gameType,
    difficulty: game.difficulty,
    level: game.level,
    survivalLevel: game.survivalLevel,
    score: game.score,
    combosLeft: game.combosLeft,
    bonusJars: game.bonusJars,
    currMax: game.currMax,
    timeCurrent: game.timeCurrent,
    elapsed: game.elapsed,
    bombFreq: game.bombFreq,
    bombGrace: game.bombGrace,
    bombTimer: game.bombTimer,
    survivalBonus: game.survivalBonus,
    lastFlowerMadeThisLevel: game.lastFlowerMadeThisLevel,
    moveCounter: game.moveCounter,
    cursor: { ...game.cursor },
    rngSeed: game.rng.seed,
    lastGeneratedColor: game._lastGeneratedColor,
    lastGeneratedWasBonus: game._lastGeneratedWasBonus,
    stats: JSON.parse(JSON.stringify(game.stats)),
    board: serializeBoard(game.board),
  };
}

// Reconstruct a Game from a serialised object. Bypasses the constructor (which
// would fill a fresh board and advance the RNG) and restores every field.
export function deserializeGame(data) {
  if (!data || data.version !== SAVE_VERSION) {
    throw new Error('unsupported save version');
  }
  const g = Object.create(Game.prototype);

  g.gameType = data.gameType;
  g.difficulty = data.difficulty;
  g.rng = new RNG(0);
  // NB: RNG.next() grows `seed` past 32 bits unmasked; the output only depends on
  // seed mod 2^32, but we restore the exact value so the stream is bit-identical.
  g.rng.seed = data.rngSeed;
  g.board = deserializeBoard(data.board);

  g.level = data.level;
  g.survivalLevel = data.survivalLevel;
  g.score = data.score;
  g.combosLeft = data.combosLeft;
  g.cursor = { ...data.cursor };

  g.bonusJars = data.bonusJars;
  g.currMax = data.currMax;
  g.timeCurrent = data.timeCurrent;

  g.bombFreq = data.bombFreq;
  g.bombGrace = data.bombGrace;
  g.bombTimer = data.bombTimer;

  g.survivalBonus = data.survivalBonus;
  g.lastFlowerMadeThisLevel = data.lastFlowerMadeThisLevel;

  g.elapsed = data.elapsed;
  g.idleMs = 0;
  g.busy = false;
  g.state = STATE.ACTIVE;
  g.won = false;
  g.loseReason = '';
  g.moveCounter = data.moveCounter;

  g.stats = data.stats;

  g._lastGeneratedColor = data.lastGeneratedColor;
  g._lastGeneratedWasBonus = data.lastGeneratedWasBonus;

  return g;
}

export default { SAVE_VERSION, serializeBoard, deserializeBoard, serializeGame, deserializeGame };