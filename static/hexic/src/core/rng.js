// rng.js — small seedable PRNG (mulberry32) so games are deterministic in tests.

export class RNG {
  constructor(seed = 123456789) {
    this.seed = seed >>> 0;
  }

  // Returns a float in [0, 1).
  next() {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Integer in [0, max).
  int(max) {
    return Math.floor(this.next() * max);
  }

  // Integer in [min, max] inclusive.
  range(min, max) {
    return min + this.int(max - min + 1);
  }

  // True with probability p (p in [0,1]).
  chance(p) {
    return this.next() < p;
  }

  // Pick a random element from a non-empty array.
  pick(arr) {
    return arr[this.int(arr.length)];
  }
}

export default RNG;