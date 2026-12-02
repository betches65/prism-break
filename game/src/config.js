// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** 3 lives: a lost ball costs one, and the reason is always shown on screen. */
export const LIVES = 3;

/** 5 levels: the last one cleared is a win. */
export const LEVELS = 5;

export const PADDLE = {
  width: 120,
  wideWidth: 184,
  height: 16,
  y: 668,
  speed: 760,
  mouseSpeed: 1700,
  wideSeconds: 10,
  laserSeconds: 8,
  laserInterval: 0.7,
};

export const BALL = {
  radius: 9,
  speed: 540,
  speedPerLevel: 26,
  maxSpeed: 790,
  slowFactor: 0.68,
  slowSeconds: 8,
  maxBalls: 4,
};

export const BRICK = {
  cols: 10,
  rows: 5,
  width: 112,
  height: 26,
  gapX: 8,
  gapY: 10,
  top: 104,
  left: 40,
};

/** A falling light shard: catch it for points, combo and Prism Blast charge. */
export const SHARD = {
  size: 13,
  speed: 205,
  drift: 40,
  points: 25,
  blastGain: 13,
  maxActive: 14,
};

/** A falling power capsule. One in six broken bricks drops one. */
export const CAPSULE = {
  size: 17,
  speed: 175,
  dropChance: 0.16,
};

/** Prism Blast: full meter (100) clears the lowest brick row still standing. */
export const BLAST = { max: 100, flashSeconds: 0.45 };

/** Brick tiers: colour, hit points and break score. */
export const TIERS = [
  { hp: 1, color: '#22d3ee', dark: '#0e7490', score: 50 },
  { hp: 2, color: '#a78bfa', dark: '#6d28d9', score: 100 },
  { hp: 3, color: '#f472b6', dark: '#be185d', score: 150 },
  { hp: 4, color: '#fbbf24', dark: '#b45309', score: 200 },
];

/**
 * One layout per level: 5 rows of 10 characters. '.' is empty, '1'..'4' are tiers.
 * The patterns are readable at a glance and get denser and tougher as levels rise.
 */
export const LAYOUTS = [
  // Level 1 — FIRST LIGHT: a gentle wall, mostly one-hit prisms.
  [
    '..........',
    '.11111111.',
    '.11111111.',
    '.12222221.',
    '.11111111.',
  ],
  // Level 2 — CHECKER: alternating tiers, gaps to shoot through.
  [
    '1.2.2.2.1',
    '.21212121.',
    '1212121212',
    '.21212121.',
    '1.2.2.2.1',
  ],
  // Level 3 — DIAMOND: a hard heart in the middle.
  [
    '....11....',
    '...1221...',
    '..1233321..',
    '.123444321.',
    '..1233321..',
  ],
  // Level 4 — COLUMNS: tall stacks with lanes between them.
  [
    '13.13.13.1',
    '13.23.23.1',
    '13.33.33.1',
    '13.23.23.1',
    '13.13.13.1',
  ],
  // Level 5 — PRISM HEART: dense, mostly two hits and up.
  [
    '2234444322',
    '2344444432',
    '3444444443',
    '2344444432',
    '2234444322',
  ],
];

export const PALETTE = {
  backdrop: '#070a18',
  backdrop2: '#120a2e',
  panel: '#131a2e',
  text: '#f2f5ff',
  muted: '#8b93b8',
  paddle: '#e8f6ff',
  paddleGlow: '#22d3ee',
  ball: '#ffffff',
  ballGlow: '#67e8f9',
  shard: '#7df9ff',
  bolt: '#fef08a',
  danger: '#fb7185',
  gold: '#fbbf24',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'prism-break.best';
