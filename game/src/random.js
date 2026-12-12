// Deterministic seeded randomness (mulberry32). Every maze, ember and
// shade spawn comes from one of these streams, so a seed always rebuilds
// the exact same court — that is what makes screenshot mode reproducible
// and lets a player retry a level they have already learned.

export class SeededRandom {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  // Next float in [0, 1).
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Integer in [min, max], both ends included.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  pick(items) {
    return items[Math.floor(this.next() * items.length)];
  }

  // Fisher-Yates shuffle in place; returns the same array for chaining.
  shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
}

// Mix a run seed with a level index so each descent differs while the
// whole five-level run stays reproducible from the one seed.
export function levelSeed(runSeed, levelIndex) {
  let h = (runSeed >>> 0) ^ Math.imul(levelIndex + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

// Stable 0..1 hash of a tile coordinate, used by the renderer for moss
// speckles and stone variation that must not flicker between frames.
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
