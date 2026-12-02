// The game's rules and state, with no drawing and no browser in it: the paddle, the ball(s),
// the prism bricks, falling shards and capsules, the Prism Blast meter, combo, score, lives
// and levels. step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sound, announcements) without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.

import {
  BALL, BLAST, BRICK, CAPSULE, FIELD, LAYOUTS, LEVELS, LIVES, PADDLE, SHARD, TIERS,
} from './config.js';

export const EVENT_BRICK = 1;
export const EVENT_SHARD = 2;
export const EVENT_CAPSULE = 4;
export const EVENT_BALL_LOST = 8;
export const EVENT_OVER = 16;
export const EVENT_LEVEL = 32;
export const EVENT_BLAST = 64;
export const EVENT_WIN = 128;
export const EVENT_LAUNCH = 256;

const CAPSULE_TYPES = ['M', 'W', 'L', 'S'];
const BOLT_SPEED = 920;
const PARTICLE_POOL = 96;

function brickAt(layoutRow, col) {
  const ch = layoutRow[col];
  if (ch === '.' || ch === undefined) return 0;
  return ch.charCodeAt(0) - 48; // '1'..'4' -> tier 1..4
}

export function createWorld(random) {
  const paddle = {
    x: (FIELD.width - PADDLE.width) / 2,
    width: PADDLE.width,
    wideTimer: 0,
    laserTimer: 0,
    laserCooldown: 0,
  };
  const balls = [];
  for (let i = 0; i < BALL.maxBalls; i += 1) {
    balls.push({ active: false, stuck: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 });
  }
  const bricks = [];
  const shards = [];
  for (let i = 0; i < SHARD.maxActive; i += 1) {
    shards.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, spin: 0 });
  }
  const capsules = [];
  for (let i = 0; i < 8; i += 1) {
    capsules.push({ active: false, x: 0, y: 0, type: 'M' });
  }
  const bolts = [];
  for (let i = 0; i < 8; i += 1) {
    bolts.push({ active: false, x: 0, y: 0 });
  }
  const particles = [];
  for (let i = 0; i < PARTICLE_POOL; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 3 });
  }
  const state = {
    paddle, balls, bricks, shards, capsules, bolts, particles,
    score: 0, lives: LIVES, level: 1, combo: 0, blast: 0,
    banner: '', bannerTimer: 0, shake: 0, blastFlash: 0,
    slowTimer: 0, over: false, won: false, elapsed: 0,
  };

  /** The combo multiplier: each shard caught in a row adds a quarter, up to x4. */
  function multiplier() {
    return 1 + Math.min(state.combo, 12) * 0.25;
  }

  function ballSpeed() {
    const base = Math.min(BALL.speed + BALL.speedPerLevel * (state.level - 1), BALL.maxSpeed);
    return state.slowTimer > 0 ? base * BALL.slowFactor : base;
  }

  function freeBall() {
    for (const ball of balls) if (!ball.active) return ball;
    return null;
  }

  function activeBalls() {
    let count = 0;
    for (const ball of balls) if (ball.active) count += 1;
    return count;
  }

  function spawnParticles(x, y, color, count, speed) {
    let made = 0;
    for (const p of particles) {
      if (made >= count) break;
      if (p.active) continue;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v - 60;
      p.maxLife = 0.35 + random() * 0.45;
      p.life = p.maxLife;
      p.color = color;
      p.size = 2 + random() * 4;
      made += 1;
    }
  }

  function spawnShard(x, y) {
    for (const shard of shards) {
      if (shard.active) continue;
      shard.active = true;
      shard.x = x;
      shard.y = y;
      shard.vx = (random() * 2 - 1) * SHARD.drift;
      shard.vy = SHARD.speed;
      shard.spin = random() * Math.PI * 2;
      return;
    }
  }

  function spawnCapsule(x, y) {
    for (const capsule of capsules) {
      if (capsule.active) continue;
      capsule.active = true;
      capsule.x = x;
      capsule.y = y;
      capsule.type = CAPSULE_TYPES[Math.floor(random() * CAPSULE_TYPES.length)];
      return;
    }
  }

  function buildLevel(level) {
    bricks.length = 0;
    const layout = LAYOUTS[level - 1];
    for (let row = 0; row < BRICK.rows; row += 1) {
      for (let col = 0; col < BRICK.cols; col += 1) {
        const tier = brickAt(layout[row], col);
        if (tier === 0) continue;
        bricks.push({
          col, row,
          x: BRICK.left + col * (BRICK.width + BRICK.gapX),
          y: BRICK.top + row * (BRICK.height + BRICK.gapY),
          hp: tier, maxHp: tier, active: true,
        });
      }
    }
  }

  function stickBall() {
    const ball = freeBall();
    if (ball === null) return;
    ball.active = true;
    ball.stuck = true;
    ball.x = paddle.x + paddle.width / 2;
    ball.y = PADDLE.y - BALL.radius - 1;
    ball.vx = 0;
    ball.vy = 0;
  }

  function launchBall() {
    let launched = false;
    for (const ball of balls) {
      if (!ball.active || !ball.stuck) continue;
      const speed = ballSpeed();
      const angle = (random() * 2 - 1) * 0.5; // up to ~29 degrees off vertical
      ball.stuck = false;
      ball.vx = Math.sin(angle) * speed;
      ball.vy = -Math.cos(angle) * speed;
      launched = true;
    }
    return launched;
  }

  function resetPowerups() {
    paddle.width = PADDLE.width;
    paddle.wideTimer = 0;
    paddle.laserTimer = 0;
    paddle.laserCooldown = 0;
    state.slowTimer = 0;
  }

  function reset() {
    paddle.x = (FIELD.width - PADDLE.width) / 2;
    resetPowerups();
    for (const ball of balls) ball.active = false;
    for (const shard of shards) shard.active = false;
    for (const capsule of capsules) capsule.active = false;
    for (const bolt of bolts) bolt.active = false;
    for (const p of particles) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.level = 1;
    state.combo = 0;
    state.blast = 0;
    state.banner = '';
    state.bannerTimer = 0;
    state.shake = 0;
    state.blastFlash = 0;
    state.over = false;
    state.won = false;
    state.elapsed = 0;
    buildLevel(1);
    stickBall();
  }

  function bricksLeft() {
    let count = 0;
    for (const brick of bricks) if (brick.active) count += 1;
    return count;
  }

  /** Damage one brick; returns true when it broke. */
  function damageBrick(brick, events) {
    brick.hp -= 1;
    if (brick.hp > 0) {
      spawnParticles(brick.x + BRICK.width / 2, brick.y + BRICK.height / 2, TIERS[brick.hp - 1].color, 4, 160);
      return events | EVENT_BRICK;
    }
    brick.active = false;
    const tier = TIERS[brick.maxHp - 1];
    state.score += tier.score;
    spawnParticles(brick.x + BRICK.width / 2, brick.y + BRICK.height / 2, tier.color, 12, 260);
    spawnShard(brick.x + BRICK.width / 2, brick.y + BRICK.height / 2);
    if (random() < CAPSULE.dropChance) spawnCapsule(brick.x + BRICK.width / 2, brick.y);
    return events | EVENT_BRICK;
  }

  /** Prism Blast: clears the lowest brick row still standing. */
  function fireBlast() {
    if (state.blast < BLAST.max) return 0;
    let lowestRow = -1;
    for (const brick of bricks) if (brick.active && brick.row > lowestRow) lowestRow = brick.row;
    if (lowestRow < 0) return 0;
    let events = EVENT_BLAST;
    let shardBudget = 4;
    for (const brick of bricks) {
      if (!brick.active || brick.row !== lowestRow) continue;
      brick.active = false;
      const tier = TIERS[brick.maxHp - 1];
      state.score += tier.score;
      spawnParticles(brick.x + BRICK.width / 2, brick.y + BRICK.height / 2, tier.color, 10, 300);
      if (shardBudget > 0) {
        spawnShard(brick.x + BRICK.width / 2, brick.y + BRICK.height / 2);
        shardBudget -= 1;
      }
    }
    state.blast = 0;
    state.blastFlash = BLAST.flashSeconds;
    state.shake = 0.35;
    return events;
  }

  function applyCapsule(type) {
    if (type === 'M') {
      const flying = balls.filter((b) => b.active && !b.stuck);
      for (const ball of flying) {
        for (const angle of [-0.45, 0.45]) {
          if (activeBalls() >= BALL.maxBalls) break;
          const extra = freeBall();
          if (extra === null) break;
          const speed = ballSpeed();
          const base = Math.atan2(ball.vy, ball.vx) + angle;
          extra.active = true;
          extra.stuck = false;
          extra.x = ball.x;
          extra.y = ball.y;
          extra.vx = Math.cos(base) * speed;
          extra.vy = Math.sin(base) * speed;
        }
      }
    } else if (type === 'W') {
      paddle.width = PADDLE.wideWidth;
      paddle.wideTimer = PADDLE.wideSeconds;
    } else if (type === 'L') {
      paddle.laserTimer = PADDLE.laserSeconds;
      paddle.laserCooldown = 0;
    } else if (type === 'S') {
      state.slowTimer = BALL.slowSeconds;
    }
  }

  function loseBall() {
    state.lives -= 1;
    state.combo = 0;
    resetPowerups();
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_BALL_LOST | EVENT_OVER;
    }
    state.banner = 'Ball lost!';
    state.bannerTimer = 1.4;
    stickBall();
    return EVENT_BALL_LOST;
  }

  function nextLevel() {
    if (state.level >= LEVELS) {
      state.won = true;
      state.over = true;
      return EVENT_LEVEL | EVENT_WIN | EVENT_OVER;
    }
    state.level += 1;
    buildLevel(state.level);
    resetPowerups();
    for (const ball of balls) ball.active = false;
    for (const bolt of bolts) bolt.active = false;
    stickBall();
    state.banner = `Level ${state.level}!`;
    state.bannerTimer = 1.4;
    return EVENT_LEVEL;
  }

  /**
   * One fixed step. `input` is { move: -1|0|1, mouseX: number|null, launch: bool }.
   * With `harmless` set (the title screen's backdrop) the ball bounces forever, bricks never
   * break and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.blastFlash > 0) state.blastFlash = Math.max(0, state.blastFlash - dt);
    if (state.slowTimer > 0) state.slowTimer = Math.max(0, state.slowTimer - dt);
    if (paddle.wideTimer > 0) {
      paddle.wideTimer = Math.max(0, paddle.wideTimer - dt);
      if (paddle.wideTimer === 0) paddle.width = PADDLE.width;
    }
    if (paddle.laserTimer > 0) paddle.laserTimer = Math.max(0, paddle.laserTimer - dt);

    // Paddle: the mouse steers straight at the pointer, keys steer at paddle speed.
    if (input.mouseX !== null && input.mouseX !== undefined) {
      const target = Math.min(FIELD.width - paddle.width, Math.max(0, input.mouseX - paddle.width / 2));
      const diff = target - paddle.x;
      const maxMove = PADDLE.mouseSpeed * dt;
      paddle.x += Math.max(-maxMove, Math.min(maxMove, diff));
    } else if (input.move !== 0) {
      paddle.x = Math.min(FIELD.width - paddle.width, Math.max(0, paddle.x + input.move * PADDLE.speed * dt));
    }

    // Launch, or fire the Blast when the ball is already flying and the meter is full.
    if (input.launch && !harmless) {
      if (launchBall()) events |= EVENT_LAUNCH;
      else if (state.blast >= BLAST.max) events |= fireBlast();
    }

    // Laser paddle auto-fires while the timer runs.
    if (paddle.laserTimer > 0) {
      paddle.laserCooldown -= dt;
      if (paddle.laserCooldown <= 0) {
        for (const bolt of bolts) {
          if (bolt.active) continue;
          bolt.active = true;
          bolt.x = paddle.x + paddle.width / 2;
          bolt.y = PADDLE.y - 6;
          break;
        }
        paddle.laserCooldown = PADDLE.laserInterval;
      }
    }

    const speed = ballSpeed();
    // On the title backdrop the ball launches itself and bounces forever.
    if (harmless) launchBall();
    for (const ball of balls) {
      if (!ball.active) continue;
      if (ball.stuck) {
        ball.x = paddle.x + paddle.width / 2;
        ball.y = PADDLE.y - BALL.radius - 1;
        continue;
      }
      ball.px = ball.x;
      ball.py = ball.y;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const r = BALL.radius;
      if (ball.x - r < 0) { ball.x = r; ball.vx = Math.abs(ball.vx); }
      if (ball.x + r > FIELD.width) { ball.x = FIELD.width - r; ball.vx = -Math.abs(ball.vx); }
      if (ball.y - r < 0) { ball.y = r; ball.vy = Math.abs(ball.vy); }
      if (harmless && ball.y + r > FIELD.height) { ball.y = FIELD.height - r; ball.vy = -Math.abs(ball.vy); }

      // Paddle: bounce with an angle set by where the ball lands on it.
      if (ball.vy > 0 && ball.y + r >= PADDLE.y && ball.y - r < PADDLE.y + PADDLE.height
        && ball.x > paddle.x - r && ball.x < paddle.x + paddle.width + r) {
        const offset = Math.max(-1, Math.min(1, (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2)));
        const angle = offset * (Math.PI / 3);
        ball.vx = Math.sin(angle) * speed;
        ball.vy = -Math.cos(angle) * speed;
        ball.y = PADDLE.y - r - 0.5;
      }

      // Bricks: one hit per ball per step, bounce off the face the ball came from.
      for (const brick of bricks) {
        if (!brick.active) continue;
        const cx = Math.max(brick.x, Math.min(ball.x, brick.x + BRICK.width));
        const cy = Math.max(brick.y, Math.min(ball.y, brick.y + BRICK.height));
        const dx = ball.x - cx;
        const dy = ball.y - cy;
        if (dx * dx + dy * dy >= r * r) continue;
        if (ball.py + r <= brick.y) { ball.vy = -Math.abs(ball.vy); ball.y = brick.y - r - 0.5; }
        else if (ball.py - r >= brick.y + BRICK.height) { ball.vy = Math.abs(ball.vy); ball.y = brick.y + BRICK.height + r + 0.5; }
        else if (ball.px + r <= brick.x) { ball.vx = -Math.abs(ball.vx); ball.x = brick.x - r - 0.5; }
        else if (ball.px - r >= brick.x + BRICK.width) { ball.vx = Math.abs(ball.vx); ball.x = brick.x + BRICK.width + r + 0.5; }
        else { ball.vy = -ball.vy; }
        if (!harmless) events |= damageBrick(brick, events);
        break;
      }

      // Below the field: the ball is gone.
      if (!harmless && ball.y - r > FIELD.height) {
        ball.active = false;
        if (activeBalls() === 0) events |= loseBall();
      }
    }

    // Bolts fly up and chip the first brick they touch.
    for (const bolt of bolts) {
      if (!bolt.active) continue;
      bolt.y -= BOLT_SPEED * dt;
      if (bolt.y < 0) { bolt.active = false; continue; }
      for (const brick of bricks) {
        if (!brick.active) continue;
        if (bolt.x >= brick.x && bolt.x <= brick.x + BRICK.width && bolt.y >= brick.y && bolt.y <= brick.y + BRICK.height) {
          bolt.active = false;
          if (!harmless) events |= damageBrick(brick, events);
          break;
        }
      }
    }

    // Shards fall; catch them on the paddle, lose the combo when one hits the floor.
    for (const shard of shards) {
      if (!shard.active) continue;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.spin += dt * 6;
      if (shard.x < 0 || shard.x > FIELD.width) shard.vx = -shard.vx;
      const caught = !harmless && shard.y + SHARD.size / 2 >= PADDLE.y && shard.y - SHARD.size / 2 < PADDLE.y + PADDLE.height
        && shard.x > paddle.x - SHARD.size && shard.x < paddle.x + paddle.width + SHARD.size;
      if (caught) {
        shard.active = false;
        state.combo += 1;
        state.score += Math.round(SHARD.points * multiplier());
        state.blast = Math.min(BLAST.max, state.blast + SHARD.blastGain);
        spawnParticles(shard.x, shard.y, TIERS[0].color, 6, 180);
        events |= EVENT_SHARD;
      } else if (shard.y - SHARD.size / 2 > FIELD.height) {
        shard.active = false;
        if (!harmless) state.combo = 0;
      }
    }

    // Capsules fall; catch one to trigger its power.
    for (const capsule of capsules) {
      if (!capsule.active) continue;
      capsule.y += CAPSULE.speed * dt;
      const caught = !harmless && capsule.y + CAPSULE.size / 2 >= PADDLE.y && capsule.y - CAPSULE.size / 2 < PADDLE.y + PADDLE.height
        && capsule.x > paddle.x - CAPSULE.size && capsule.x < paddle.x + paddle.width + CAPSULE.size;
      if (caught) {
        capsule.active = false;
        applyCapsule(capsule.type);
        events |= EVENT_CAPSULE;
      } else if (capsule.y - CAPSULE.size / 2 > FIELD.height) {
        capsule.active = false;
      }
    }

    // Particles fade.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
    }

    // Level cleared: every brick gone. (Never in harmless mode.)
    if (!harmless && !state.over && bricksLeft() === 0) events |= nextLevel();
    return events;
  }

  reset();
  return { state, reset, step, launchBall, fireBlast, multiplier, bricksLeft };
}
