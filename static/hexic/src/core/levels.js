// levels.js — level tables from SPEC.md Appendix A, loaded as data.

// Marathon / Timed levels (§11.1). `level` is 0-based internally, shown as level+1.
export const LEVELS = [
  { combos: 50,  colors: 5, bombfreq: 0,  bombtimer: 5, bonusfreq: 0,  mult: 1, t_bonus: 50000, t_good: 400, t_bad: 300 },
  { combos: 60,  colors: 5, bombfreq: 0,  bombtimer: 5, bonusfreq: 15, mult: 2, t_bonus: 40000, t_good: 400, t_bad: 400 },
  { combos: 70,  colors: 5, bombfreq: 15, bombtimer: 9, bonusfreq: 10, mult: 3, t_bonus: 30000, t_good: 300, t_bad: 400 },
  { combos: 80,  colors: 6, bombfreq: 10, bombtimer: 8, bonusfreq: 8,  mult: 4, t_bonus: 20000, t_good: 300, t_bad: 400 },
  { combos: 90,  colors: 6, bombfreq: 10, bombtimer: 7, bonusfreq: 7,  mult: 5, t_bonus: 15000, t_good: 300, t_bad: 500 },
  { combos: 100, colors: 7, bombfreq: 10, bombtimer: 6, bonusfreq: 6,  mult: 6, t_bonus: 10000, t_good: 200, t_bad: 500 },
  { combos: 0,   colors: 7, bombfreq: 10, bombtimer: 5, bonusfreq: 5,  mult: 7, t_bonus: 10000, t_good: 200, t_bad: 500 },
];

// Survival levels (§11.2). colors is null -> taken from difficulty. combos unused.
// No bombs, no clock. mult column is unused in Survival (mult is always 1, §9.3).
export const SURVIVAL_LEVELS = [
  { colors: null, bonusfreq: 20, mult: 1 },
  { colors: null, bonusfreq: 15, mult: 2 },
  { colors: null, bonusfreq: 10, mult: 3 },
  { colors: null, bonusfreq: 8,  mult: 4 },
  { colors: null, bonusfreq: 7,  mult: 5 },
  { colors: null, bonusfreq: 6,  mult: 6 },
  { colors: null, bonusfreq: 5,  mult: 7 },
];

// Difficulty -> starting level & Survival colours (§11.3).
export const DIFFICULTY = {
  easy:   { startLevel: 0, survivalColors: 4 },
  medium: { startLevel: 2, survivalColors: 5 },
  hard:   { startLevel: 4, survivalColors: 6 },
};

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export function getLevel(level) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level))];
}

export function getSurvivalLevel(level) {
  return SURVIVAL_LEVELS[Math.max(0, Math.min(SURVIVAL_LEVELS.length - 1, level))];
}