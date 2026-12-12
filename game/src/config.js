// Lantern of the Sunken Court — shared tuning constants.
// One place for every number the rest of the game reads, so balancing a
// level never means hunting through the renderer or the world logic.

export const TILE = {
  WALL: 0,
  FLOOR: 1,
};

export const VIEW = {
  designWidth: 1280,
  designHeight: 800,
  hudHeight: 68,
  sidePanelWidth: 268,
  minTileSize: 40,
  maxTileSize: 58,
};

export const PLAYER = {
  hearts: 3,
  walkTilesPerSecond: 5.2,
  dashMultiplier: 1.9,
  staminaMax: 100,
  staminaDrainPerSecond: 42,
  staminaRegenPerSecond: 26,
  invulnerableSeconds: 1.6,
  lanternRadius: 4.6, // in tiles; also the fog-of-war reveal radius
};

export const SCORE = {
  ember: 100,
  oilFlask: 40,
  key: 250,
  levelClear: 500,
  heartLost: -150,
  parSecondBonus: 8, // per second under par, awarded on clearing a level
};

// Five descents. Each court is larger, darker and better guarded than the
// last; `parSeconds` is the time a clean run should beat for bonus score.
export const LEVELS = [
  { name: 'The Drowned Steps', cols: 11, rows: 8, shades: 1, traps: 3, embers: 8, oils: 2, parSeconds: 75 },
  { name: 'Hall of Reeds', cols: 13, rows: 9, shades: 2, traps: 5, embers: 10, oils: 2, parSeconds: 95 },
  { name: 'The Silt Galleries', cols: 15, rows: 10, shades: 3, traps: 8, embers: 12, oils: 3, parSeconds: 120 },
  { name: 'Vault of Cold Bells', cols: 17, rows: 11, shades: 4, traps: 11, embers: 14, oils: 3, parSeconds: 145 },
  { name: 'The Sunken Court', cols: 19, rows: 12, shades: 5, traps: 14, embers: 16, oils: 4, parSeconds: 175 },
];

export const PALETTE = {
  ink: '#07141d',
  deepWater: '#0a2536',
  floorA: '#12394d',
  floorB: '#0f3245',
  floorEdge: '#1d5a73',
  wallTop: '#3d6b7d',
  wallFace: '#22485c',
  wallShadow: '#0b2231',
  moss: '#3f9e7a',
  gold: '#ffc94d',
  goldBright: '#ffe9a8',
  ember: '#ff9a3c',
  exitGreen: '#52ffa8',
  shade: '#8b6ff0',
  shadeDark: '#3b2a6e',
  danger: '#ff5d6c',
  parchment: '#f4e8c8',
  mutedText: '#9fc4d4',
};
