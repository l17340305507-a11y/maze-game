// Maze generation and pathfinding for the Sunken Court.
//
// A court is carved on a cell grid with an iterative recursive-backtracker,
// which guarantees every cell is reachable (so a solution always exists),
// then a few extra walls are knocked through ("braiding") so the player can
// loop around a pursuing shade instead of being cornered in a dead end.
// The carved cells are expanded to a tile grid: odd coordinates are rooms,
// even coordinates are walls or doorways.

import { TILE } from './config.js';

const DIRECTIONS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export class Maze {
  constructor(cols, rows, rng) {
    this.cols = cols;
    this.rows = rows;
    this.width = cols * 2 + 1; // tile-grid dimensions
    this.height = rows * 2 + 1;
    this.tiles = new Uint8Array(this.width * this.height).fill(TILE.WALL);
    this.carve(rng);
    this.braid(rng, Math.floor(cols * rows * 0.09));
  }

  index(x, y) {
    return y * this.width + x;
  }

  isFloor(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height
      && this.tiles[this.index(x, y)] === TILE.FLOOR;
  }

  setFloor(x, y) {
    this.tiles[this.index(x, y)] = TILE.FLOOR;
  }

  carve(rng) {
    const visited = new Uint8Array(this.cols * this.rows);
    const stack = [{ cx: 0, cy: 0 }];
    visited[0] = 1;
    this.setFloor(1, 1);
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const neighbours = [];
      for (const { dx, dy } of DIRECTIONS) {
        const nx = current.cx + dx;
        const ny = current.cy + dy;
        if (nx >= 0 && ny >= 0 && nx < this.cols && ny < this.rows
          && !visited[ny * this.cols + nx]) {
          neighbours.push({ cx: nx, cy: ny, dx, dy });
        }
      }
      if (neighbours.length === 0) {
        stack.pop();
        continue;
      }
      const next = rng.pick(neighbours);
      // Knock through the wall tile between the two cells, then open the cell.
      this.setFloor(current.cx * 2 + 1 + next.dx, current.cy * 2 + 1 + next.dy);
      this.setFloor(next.cx * 2 + 1, next.cy * 2 + 1);
      visited[next.cy * this.cols + next.cx] = 1;
      stack.push(next);
    }
  }

  // Open a handful of extra doorways to create loops.
  braid(rng, openings) {
    let opened = 0;
    let guard = openings * 40;
    while (opened < openings && guard-- > 0) {
      const x = rng.int(1, this.width - 2);
      const y = rng.int(1, this.height - 2);
      if (this.isFloor(x, y)) continue;
      const horizontal = this.isFloor(x - 1, y) && this.isFloor(x + 1, y);
      const vertical = this.isFloor(x, y - 1) && this.isFloor(x, y + 1);
      if (horizontal !== vertical) { // exactly one axis: a real doorway, not a pillar
        this.setFloor(x, y);
        opened++;
      }
    }
  }

  floorTiles() {
    const floors = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.isFloor(x, y)) floors.push({ x, y });
      }
    }
    return floors;
  }

  // Breadth-first distances from a tile; -1 where unreachable.
  distancesFrom(start) {
    const dist = new Int32Array(this.width * this.height).fill(-1);
    const queue = [start];
    dist[this.index(start.x, start.y)] = 0;
    for (let head = 0; head < queue.length; head++) {
      const { x, y } = queue[head];
      for (const { dx, dy } of DIRECTIONS) {
        const nx = x + dx;
        const ny = y + dy;
        if (this.isFloor(nx, ny) && dist[this.index(nx, ny)] === -1) {
          dist[this.index(nx, ny)] = dist[this.index(x, y)] + 1;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return dist;
  }

  // Shortest tile path from start to goal (inclusive), or null if none.
  findPath(start, goal) {
    if (!this.isFloor(goal.x, goal.y)) return null;
    const dist = this.distancesFrom(goal);
    if (dist[this.index(start.x, start.y)] === -1) return null;
    const path = [{ x: start.x, y: start.y }];
    let { x, y } = start;
    while (x !== goal.x || y !== goal.y) {
      const here = dist[this.index(x, y)];
      const step = DIRECTIONS
        .map(({ dx, dy }) => ({ x: x + dx, y: y + dy }))
        .find((p) => this.isFloor(p.x, p.y) && dist[this.index(p.x, p.y)] === here - 1);
      if (!step) return null;
      path.push(step);
      x = step.x;
      y = step.y;
    }
    return path;
  }

  // The reachable floor tile farthest (by walking distance) from `from`,
  // skipping tiles in `exclude` (a Set of "x,y"). Used to place the exit
  // and the key at satisfying ends of the court.
  farthestTile(from, exclude = new Set()) {
    const dist = this.distancesFrom(from);
    let best = from;
    let bestDist = -1;
    for (const tile of this.floorTiles()) {
      if (exclude.has(`${tile.x},${tile.y}`)) continue;
      const d = dist[this.index(tile.x, tile.y)];
      if (d > bestDist) {
        bestDist = d;
        best = tile;
      }
    }
    return best;
  }
}

export { DIRECTIONS };
