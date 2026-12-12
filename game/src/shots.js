// Deterministic screenshot states, selected with ?shot=start|play|deep|end
// (plus &seed=N). Each one poses the real game — same world, same renderer
// — at a moment worth judging: the title, a mid-exploration court with the
// map half inked in, a deep guarded level, and the victory tally. Gameplay
// time is frozen by the shell in shot mode; only light and water animate.

function teleport(actor, tile) {
  actor.tx = actor.toX = actor.fromX = actor.x = tile.x;
  actor.ty = actor.toY = actor.fromY = actor.y = tile.y;
  actor.moveT = 1;
}

// Ink the minimap along a walked route, as real exploration would.
function revealAlong(world, path, fraction = 1, radius = 3.1) {
  const saved = world.lanternBoost;
  world.lanternBoost = 0;
  const count = Math.floor(path.length * fraction);
  for (let i = 0; i < count; i += 2) {
    const tile = path[i];
    const reach = Math.ceil(radius);
    for (let y = tile.y - reach; y <= tile.y + reach; y++) {
      for (let x = tile.x - reach; x <= tile.x + reach; x++) {
        if (x < 0 || y < 0 || x >= world.maze.width || y >= world.maze.height) continue;
        const dx = x - tile.x;
        const dy = y - tile.y;
        if (dx * dx + dy * dy <= radius * radius) {
          world.explored[world.maze.index(x, y)] = 1;
        }
      }
    }
  }
  world.lanternBoost = saved;
}

function collectNearestEmbers(world, count) {
  const sorted = [...world.embers].sort((a, b) =>
    (Math.abs(a.x - world.startTile.x) + Math.abs(a.y - world.startTile.y))
    - (Math.abs(b.x - world.startTile.x) + Math.abs(b.y - world.startTile.y)));
  sorted.slice(0, count).forEach((ember) => { ember.taken = true; });
  world.embersCollected = count;
}

export function applyShot(world, shot) {
  world.banner = null;
  if (shot === 'start') {
    world.levelIndex = 0;
    world.setupLevel(0);
    revealAlong(world, world.solution, 0.55);
    world.phase = 'title';
    return;
  }
  if (shot === 'play') {
    // The cover: whole first court in frame, key held, map well explored,
    // timer and steps running, a shade lurking ahead on the route.
    world.levelIndex = 0;
    world.setupLevel(0);
    const keyPath = world.maze.findPath(world.startTile, world.keyTile) || [];
    revealAlong(world, keyPath, 1);
    revealAlong(world, world.solution, 0.92);
    const spot = world.solution[Math.floor(world.solution.length * 0.52)];
    teleport(world.player, spot);
    world.player.facing = { dx: 1, dy: 0 };
    world.hasKey = true;
    world.levelTime = 83;
    world.totalTime = 83;
    world.levelSteps = 96;
    world.totalSteps = 96;
    world.score = 1150;
    world.stamina = 72;
    collectNearestEmbers(world, 5);
    const shadeSpot = world.solution[Math.min(world.solution.length - 2,
      Math.floor(world.solution.length * 0.52) + 7)];
    if (world.shades[0]) {
      teleport(world.shades[0], shadeSpot);
      world.shades[0].alerted = true;
    }
    world.revealAround(world.player.x, world.player.y);
    world.phase = 'playing';
    return;
  }
  if (shot === 'deep') {
    // A deep court: camera scrolled, key in sight, shades closing in.
    world.levelIndex = 3;
    world.setupLevel(3);
    const keyPath = world.maze.findPath(world.startTile, world.keyTile) || [];
    revealAlong(world, keyPath, 1);
    revealAlong(world, world.solution, 0.4);
    const spot = keyPath[Math.max(0, keyPath.length - 4)];
    teleport(world.player, spot);
    world.player.facing = { dx: 1, dy: 0 };
    world.hearts = 2;
    world.levelTime = 121;
    world.totalTime = 486;
    world.levelSteps = 168;
    world.totalSteps = 612;
    world.score = 3420;
    world.stamina = 58;
    world.lanternBoost = 9;
    collectNearestEmbers(world, 17);
    const dist = world.maze.distancesFrom(spot);
    const nearTiles = world.maze.floorTiles()
      .filter((tile) => {
        const d = dist[world.maze.index(tile.x, tile.y)];
        return d >= 4 && d <= 6
          && !(tile.x === world.keyTile.x && tile.y === world.keyTile.y);
      })
      .sort((a, b) => (a.x + a.y * 3) - (b.x + b.y * 3));
    world.shades.slice(0, 3).forEach((shade, i) => {
      const tile = nearTiles[i * 3] || nearTiles[i];
      if (tile) {
        teleport(shade, tile);
        shade.alerted = i < 2;
        world.explored[world.maze.index(tile.x, tile.y)] = 1;
      }
    });
    world.revealAround(world.player.x, world.player.y);
    world.phase = 'playing';
    return;
  }
  if (shot === 'end') {
    world.levelIndex = 4;
    world.setupLevel(4);
    revealAlong(world, world.solution, 1);
    teleport(world.player, world.exitTile);
    world.hasKey = true;
    world.gateOpen = true;
    world.hearts = 2;
    world.totalTime = 612;
    world.levelTime = 158;
    world.totalSteps = 904;
    world.levelSteps = 231;
    world.embersCollected = 41;
    world.score = 6890;
    world.phase = 'victory';
  }
}
