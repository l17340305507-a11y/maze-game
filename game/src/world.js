// Game world: all rules and state for Lantern of the Sunken Court.
// Deliberately free of DOM and canvas code — the renderer only reads this
// state, and the same module runs headlessly in the logic tests. Sound and
// particle cues are pushed onto `events` for the shell to consume.

import { LEVELS, PLAYER, SCORE } from './config.js';
import { Maze, DIRECTIONS } from './maze.js';
import { SeededRandom, levelSeed } from './random.js';

const keyOf = (x, y) => `${x},${y}`;

function makeActor(tile, speed) {
  return {
    tx: tile.x, ty: tile.y, // tile the actor stands on / is leaving
    x: tile.x, y: tile.y, // smooth position in tile units
    fromX: tile.x, fromY: tile.y,
    toX: tile.x, toY: tile.y,
    moveT: 1, // 1 = standing still
    speed, // tiles per second
    facing: { dx: 1, dy: 0 },
  };
}

export class World {
  constructor(runSeed) {
    this.runSeed = runSeed;
    this.phase = 'title'; // title | playing | paused | levelclear | victory | gameover
    this.levelIndex = 0;
    this.score = 0;
    this.hearts = PLAYER.hearts;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.embersCollected = 0;
    this.events = [];
    this.banner = null; // { text, sub, secondsLeft }
    this.floaters = []; // rising "+100" texts in tile space
    this.setupLevel(0);
  }

  // ---- level construction -------------------------------------------------

  setupLevel(levelIndex) {
    const spec = LEVELS[levelIndex];
    const rng = new SeededRandom(levelSeed(this.runSeed, levelIndex));
    this.spec = spec;
    this.maze = new Maze(spec.cols, spec.rows, rng);
    this.startTile = { x: 1, y: 1 };
    this.exitTile = this.maze.farthestTile(this.startTile);
    this.keyTile = this.chooseKeyTile();
    this.solution = this.maze.findPath(this.startTile, this.exitTile) || [];

    const taken = new Set([keyOf(1, 1), keyOf(this.exitTile.x, this.exitTile.y),
      keyOf(this.keyTile.x, this.keyTile.y)]);
    const distFromStart = this.maze.distancesFrom(this.startTile);
    const candidates = rng.shuffle(this.maze.floorTiles().filter((t) =>
      !taken.has(keyOf(t.x, t.y)) && distFromStart[this.maze.index(t.x, t.y)] >= 4));
    const take = (count, filter = () => true) => {
      const chosen = [];
      for (const tile of candidates) {
        if (chosen.length >= count) break;
        if (taken.has(keyOf(tile.x, tile.y)) || !filter(tile)) continue;
        taken.add(keyOf(tile.x, tile.y));
        chosen.push({ x: tile.x, y: tile.y, taken: false });
      }
      return chosen;
    };

    this.embers = take(spec.embers);
    this.oils = take(spec.oils);
    // Spikes sit on junctions (3+ open neighbours) so a careful player can
    // always walk around them; they punish rushing, not exploring.
    this.traps = take(spec.traps, (t) => this.openNeighbours(t.x, t.y) >= 3);
    if (this.traps.length < spec.traps) this.traps.push(...take(spec.traps - this.traps.length));

    this.shades = take(spec.shades, (t) => distFromStart[this.maze.index(t.x, t.y)] >= 9)
      .map((tile, i) => ({
        ...makeActor(tile, 2.55 + levelIndex * 0.22),
        id: i, stunSeconds: 0, alerted: false, lastTile: null,
      }));

    this.player = makeActor(this.startTile, PLAYER.walkTilesPerSecond);
    this.hasKey = false;
    this.gateOpen = false;
    this.stamina = PLAYER.staminaMax;
    this.invulnerable = 0;
    this.lanternBoost = 0;
    this.levelTime = 0;
    this.levelSteps = 0;
    this.clickPath = [];
    this.waypoint = null;
    this.explored = new Uint8Array(this.maze.width * this.maze.height);
    this.revealAround(this.player.x, this.player.y);
  }

  chooseKeyTile() {
    // The key belongs far from both the entrance and the gate, so fetching
    // it is a real detour rather than a step on the obvious route.
    const fromStart = this.maze.distancesFrom(this.startTile);
    const fromExit = this.maze.distancesFrom(this.exitTile);
    let best = this.startTile;
    let bestScore = -1;
    for (const tile of this.maze.floorTiles()) {
      const dStart = fromStart[this.maze.index(tile.x, tile.y)];
      const dExit = fromExit[this.maze.index(tile.x, tile.y)];
      if (dStart < 6 || dExit < 4) continue;
      const score = Math.min(dStart, dExit) * 2 + Math.max(dStart, dExit) * 0.25;
      if (score > bestScore) {
        bestScore = score;
        best = tile;
      }
    }
    return best;
  }

  openNeighbours(x, y) {
    return DIRECTIONS.filter(({ dx, dy }) => this.maze.isFloor(x + dx, y + dy)).length;
  }

  // ---- run flow ------------------------------------------------------------

  startRun() {
    this.levelIndex = 0;
    this.score = 0;
    this.hearts = PLAYER.hearts;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.embersCollected = 0;
    this.setupLevel(0);
    this.phase = 'playing';
    this.showBanner(`Level 1 — ${this.spec.name}`, 'Find the brass key, then reach the Dawn Gate.');
  }

  restartLevel() {
    this.hearts = Math.max(this.hearts, 1);
    this.setupLevel(this.levelIndex);
    this.phase = 'playing';
    this.showBanner(this.spec.name, 'The lantern is lit again. Mind the shades.');
  }

  nextLevel() {
    this.levelIndex++;
    this.hearts = Math.min(PLAYER.hearts, this.hearts + 1);
    this.setupLevel(this.levelIndex);
    this.phase = 'playing';
    this.showBanner(`Level ${this.levelIndex + 1} — ${this.spec.name}`,
      this.levelIndex === LEVELS.length - 1
        ? 'The court itself. One last gate.'
        : 'Deeper, darker, better guarded.');
  }

  showBanner(text, sub = '', seconds = 3.2) {
    this.banner = { text, sub, secondsLeft: seconds };
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  addFloater(x, y, text, colour) {
    this.floaters.push({ x, y, text, colour, age: 0 });
  }

  // ---- fog of war -----------------------------------------------------------

  lanternRadius() {
    return PLAYER.lanternRadius + (this.lanternBoost > 0 ? 1.6 : 0);
  }

  revealAround(px, py) {
    const radius = this.lanternRadius();
    const reach = Math.ceil(radius);
    for (let y = Math.floor(py) - reach; y <= Math.floor(py) + reach; y++) {
      for (let x = Math.floor(px) - reach; x <= Math.floor(px) + reach; x++) {
        if (x < 0 || y < 0 || x >= this.maze.width || y >= this.maze.height) continue;
        const dx = x - px;
        const dy = y - py;
        if (dx * dx + dy * dy <= radius * radius) {
          this.explored[this.maze.index(x, y)] = 1;
        }
      }
    }
  }

  isExplored(x, y) {
    return x >= 0 && y >= 0 && x < this.maze.width && y < this.maze.height
      && this.explored[this.maze.index(x, y)] === 1;
  }

  exploredFraction() {
    let seen = 0;
    for (const v of this.explored) seen += v;
    return seen / this.explored.length;
  }

  // ---- movement --------------------------------------------------------------

  // Advance an actor along its current tile step. Returns true on arrival.
  advanceActor(actor, dt, speedScale = 1) {
    if (actor.moveT >= 1) return false;
    actor.moveT = Math.min(1, actor.moveT + dt * actor.speed * speedScale);
    const t = actor.moveT;
    actor.x = actor.fromX + (actor.toX - actor.fromX) * t;
    actor.y = actor.fromY + (actor.toY - actor.fromY) * t;
    if (actor.moveT >= 1) {
      actor.tx = actor.toX;
      actor.ty = actor.toY;
      return true;
    }
    return false;
  }

  beginStep(actor, dx, dy) {
    actor.fromX = actor.tx;
    actor.fromY = actor.ty;
    actor.toX = actor.tx + dx;
    actor.toY = actor.ty + dy;
    actor.moveT = 0;
    actor.facing = { dx, dy };
  }

  setWaypoint(tile) {
    if (this.phase !== 'playing' || !this.maze.isFloor(tile.x, tile.y)) return;
    const from = { x: this.player.toX, y: this.player.toY };
    const path = this.maze.findPath(from, tile);
    if (path && path.length > 1) {
      this.clickPath = path.slice(1);
      this.waypoint = tile;
      this.emit('waypoint', { x: tile.x, y: tile.y });
    }
  }

  // ---- per-frame update -------------------------------------------------------

  update(dt, input) {
    if (this.banner) {
      this.banner.secondsLeft -= dt;
      if (this.banner.secondsLeft <= 0) this.banner = null;
    }
    for (const floater of this.floaters) floater.age += dt;
    this.floaters = this.floaters.filter((f) => f.age < 1.4);
    if (this.phase !== 'playing') return;

    this.levelTime += dt;
    this.totalTime += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.lanternBoost = Math.max(0, this.lanternBoost - dt);

    this.updatePlayer(dt, input);
    for (const shade of this.shades) this.updateShade(dt, shade);
    this.revealAround(this.player.x, this.player.y);
  }

  updatePlayer(dt, input) {
    const player = this.player;
    const dashing = input.dash && this.stamina > 1 && player.moveT < 1;
    this.playerDashing = dashing; // a dash slips through a shade's grasp
    if (dashing) {
      this.stamina = Math.max(0, this.stamina - PLAYER.staminaDrainPerSecond * dt);
      if (Math.random() < dt * 24) this.emit('dashTrail', { x: player.x, y: player.y });
    } else {
      this.stamina = Math.min(PLAYER.staminaMax, this.stamina + PLAYER.staminaRegenPerSecond * dt);
    }

    if (this.advanceActor(player, dt, dashing ? PLAYER.dashMultiplier : 1)) {
      this.onPlayerArrive();
      if (this.phase !== 'playing') return;
    }
    if (player.moveT < 1) return;

    // Standing still: keyboard direction wins over a queued click path.
    let step = null;
    if (input.dx !== 0 || input.dy !== 0) {
      this.clickPath = [];
      this.waypoint = null;
      step = { dx: input.dx, dy: input.dy };
      player.facing = step;
    } else if (this.clickPath.length > 0) {
      const next = this.clickPath.shift();
      step = { dx: next.x - player.tx, dy: next.y - player.ty };
      if (this.clickPath.length === 0) this.waypoint = null;
    }
    if (!step) return;

    if (this.maze.isFloor(player.tx + step.dx, player.ty + step.dy)) {
      this.beginStep(player, step.dx, step.dy);
      this.levelSteps++;
      this.totalSteps++;
      this.emit('step', { x: player.tx, y: player.ty });
      if (input.dash && this.stamina > 1) this.emit('dash');
    } else if (input.dx !== 0 || input.dy !== 0) {
      this.emit('bump', { x: player.tx + step.dx, y: player.ty + step.dy });
    }
  }

  onPlayerArrive() {
    const { tx, ty } = this.player;

    for (const ember of this.embers) {
      if (!ember.taken && ember.x === tx && ember.y === ty) {
        ember.taken = true;
        this.embersCollected++;
        this.score += SCORE.ember;
        this.addFloater(tx, ty - 0.4, `+${SCORE.ember}`, '#ffc94d');
        this.emit('ember', { x: tx, y: ty });
      }
    }
    for (const oil of this.oils) {
      if (!oil.taken && oil.x === tx && oil.y === ty) {
        oil.taken = true;
        this.score += SCORE.oilFlask;
        this.stamina = PLAYER.staminaMax;
        this.lanternBoost = 14;
        this.addFloater(tx, ty - 0.4, 'LANTERN FLARES', '#ffe9a8');
        this.emit('oil', { x: tx, y: ty });
      }
    }
    if (!this.hasKey && this.keyTile.x === tx && this.keyTile.y === ty) {
      this.hasKey = true;
      this.score += SCORE.key;
      this.addFloater(tx, ty - 0.4, 'BRASS KEY', '#ffc94d');
      this.showBanner('Brass key taken', 'The Dawn Gate will open now — follow its green light.', 2.6);
      this.emit('key', { x: tx, y: ty });
    }
    if (this.traps.some((t) => t.x === tx && t.y === ty)) {
      this.hurtPlayer('The flooded spikes bite!');
    }
    if (this.exitTile.x === tx && this.exitTile.y === ty) {
      if (this.hasKey) this.clearLevel();
      else {
        this.showBanner('The Dawn Gate is locked', 'It needs the brass key. Watch for its golden glint.', 2.4);
        this.emit('locked');
      }
    }
  }

  updateShade(dt, shade) {
    if (shade.stunSeconds > 0) {
      shade.stunSeconds -= dt;
      return;
    }
    const arrived = this.advanceActor(shade, dt);
    this.checkShadeContact(shade);
    if (!arrived || shade.moveT < 1) return;

    // Hunt when the lantern is close (walking distance), otherwise drift.
    const path = this.maze.findPath({ x: shade.tx, y: shade.ty },
      { x: this.player.toX, y: this.player.toY });
    const hunting = path && path.length > 1 && path.length <= 8;
    if (hunting && !shade.alerted) this.emit('shadeNear', { x: shade.tx, y: shade.ty });
    shade.alerted = Boolean(hunting);

    let next = null;
    if (hunting) {
      next = path[1];
    } else {
      const options = DIRECTIONS
        .map(({ dx, dy }) => ({ x: shade.tx + dx, y: shade.ty + dy }))
        .filter((p) => this.maze.isFloor(p.x, p.y)
          && !(shade.lastTile && p.x === shade.lastTile.x && p.y === shade.lastTile.y));
      if (options.length > 0) next = options[Math.floor(Math.random() * options.length)];
    }
    if (next) {
      shade.lastTile = { x: shade.tx, y: shade.ty };
      this.beginStep(shade, next.x - shade.tx, next.y - shade.ty);
    }
  }

  checkShadeContact(shade) {
    if (this.phase !== 'playing' || this.invulnerable > 0 || shade.stunSeconds > 0) return;
    const dx = shade.x - this.player.x;
    const dy = shade.y - this.player.y;
    if (dx * dx + dy * dy < 0.42) {
      shade.stunSeconds = 2.2; // the lantern flare drives it back
      if (this.playerDashing) {
        this.score += 50;
        this.addFloater(this.player.tx, this.player.ty - 0.4, 'DASHED PAST +50', '#57d9c5');
        this.emit('oil', { x: this.player.tx, y: this.player.ty });
      } else {
        this.hurtPlayer('A shade snuffs at your lantern!');
      }
    }
  }

  hurtPlayer(message) {
    if (this.invulnerable > 0 || this.phase !== 'playing') return;
    this.hearts--;
    this.score = Math.max(0, this.score + SCORE.heartLost);
    this.invulnerable = PLAYER.invulnerableSeconds;
    this.clickPath = [];
    this.waypoint = null;
    this.emit('hurt', { x: this.player.x, y: this.player.y });
    if (this.hearts <= 0) {
      this.phase = 'gameover';
      this.emit('gameOver');
    } else {
      this.showBanner(message, `${this.hearts} ${this.hearts === 1 ? 'heart' : 'hearts'} of lantern-light left.`, 2.2);
    }
  }

  clearLevel() {
    const parBonus = Math.max(0, Math.floor(this.spec.parSeconds - this.levelTime)) * SCORE.parSecondBonus;
    this.lastClear = {
      levelName: this.spec.name,
      time: this.levelTime,
      steps: this.levelSteps,
      parBonus,
      clearBonus: SCORE.levelClear,
    };
    this.score += SCORE.levelClear + parBonus;
    this.gateOpen = true;
    this.emit('gateOpen', { x: this.exitTile.x, y: this.exitTile.y });
    if (this.levelIndex >= LEVELS.length - 1) {
      this.phase = 'victory';
      this.emit('victory');
    } else {
      this.phase = 'levelclear';
      this.emit('levelClear');
    }
  }
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
