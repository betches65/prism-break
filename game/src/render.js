// All drawing: one canvas, a fixed 1280x720 logical field scaled to the window. The renderer
// keeps only its own cosmetics (the ball trail, the starfield); every game fact comes from
// the state it is handed, so a screenshot of a staged state looks exactly like play.
import { BALL, BRICK, FIELD, FONT, LEVELS, PALETTE, PADDLE, SHARD, TIERS } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

const CAPSULE_COLORS = { M: '#f472b6', W: '#22d3ee', L: '#fef08a', S: '#a78bfa' };
const CAPSULE_NAMES = { M: 'MULTI-BALL', W: 'WIDE PADDLE', L: 'LASER', S: 'SLOW BALL' };

// A fixed starfield, seeded once so every frame (and every screenshot) agrees.
const STARS = [];
{
  let a = 1234567;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 80; i += 1) {
    STARS.push({ x: next() * FIELD.width, y: next() * FIELD.height, r: 0.6 + next() * 1.6, tw: next() * Math.PI * 2 });
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawHeart(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.9);
  ctx.bezierCurveTo(x - size, y + size * 0.1, x - size * 0.55, y - size * 0.7, x, y - size * 0.1);
  ctx.bezierCurveTo(x + size * 0.55, y - size * 0.7, x + size, y + size * 0.1, x, y + size * 0.9);
  ctx.closePath();
  ctx.fill();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function frameTransform() {
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    return { scale, ox, oy };
  }

  function drawBackground(elapsed) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.backdrop);
    grad.addColorStop(1, PALETTE.backdrop2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const star of STARS) {
      const alpha = 0.25 + 0.2 * Math.sin(elapsed * 1.5 + star.tw);
      ctx.globalAlpha = Math.max(0.05, alpha);
      ctx.fillStyle = '#c7d2fe';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBricks(state) {
    for (const brick of state.bricks) {
      if (!brick.active) continue;
      const tier = TIERS[brick.maxHp - 1];
      const grad = ctx.createLinearGradient(brick.x, brick.y, brick.x, brick.y + BRICK.height);
      grad.addColorStop(0, tier.color);
      grad.addColorStop(1, tier.dark);
      ctx.fillStyle = grad;
      roundRectPath(ctx, brick.x, brick.y, BRICK.width, BRICK.height, 6);
      ctx.fill();
      // A bright core line, and one pip per hit point left.
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(brick.x + 8, brick.y + 4, BRICK.width - 16, 2);
      for (let i = 0; i < brick.hp; i += 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(brick.x + 12 + i * 10, brick.y + BRICK.height - 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawShards(state) {
    for (const shard of state.shards) {
      if (!shard.active) continue;
      ctx.save();
      ctx.translate(shard.x, shard.y);
      ctx.rotate(shard.spin);
      ctx.shadowColor = PALETTE.shard;
      ctx.shadowBlur = 12;
      ctx.fillStyle = PALETTE.shard;
      const s = SHARD.size / 2;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.7, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCapsules(state) {
    for (const capsule of state.capsules) {
      if (!capsule.active) continue;
      ctx.save();
      ctx.shadowColor = CAPSULE_COLORS[capsule.type];
      ctx.shadowBlur = 10;
      ctx.fillStyle = CAPSULE_COLORS[capsule.type];
      ctx.beginPath();
      ctx.arc(capsule.x, capsule.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b0e1a';
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(capsule.type, capsule.x, capsule.y + 0.5);
      ctx.restore();
    }
  }

  function drawBolts(state) {
    for (const bolt of state.bolts) {
      if (!bolt.active) continue;
      ctx.save();
      ctx.shadowColor = '#fef08a';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(bolt.x - 2, bolt.y - 16, 4, 16);
      ctx.restore();
    }
  }

  function drawBalls(state) {
    for (const ball of state.balls) {
      if (!ball.active) continue;
      trail.push({ x: ball.x, y: ball.y, life: 1 });
    }
    if (trail.length > 42) trail.splice(0, trail.length - 42);
    for (const point of trail) {
      point.life -= 0.09;
      if (point.life <= 0) continue;
      ctx.globalAlpha = point.life * 0.35;
      ctx.fillStyle = PALETTE.ballGlow;
      ctx.beginPath();
      ctx.arc(point.x, point.y, BALL.radius * (0.4 + point.life * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const ball of state.balls) {
      if (!ball.active) continue;
      ctx.save();
      ctx.shadowColor = PALETTE.ballGlow;
      ctx.shadowBlur = 16;
      ctx.fillStyle = PALETTE.ball;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Drop the dead trail points.
    for (let i = trail.length - 1; i >= 0; i -= 1) {
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
  }

  function drawPaddle(state) {
    const paddle = state.paddle;
    ctx.save();
    ctx.shadowColor = PALETTE.paddleGlow;
    ctx.shadowBlur = 14;
    const grad = ctx.createLinearGradient(paddle.x, PADDLE.y, paddle.x + paddle.width, PADDLE.y);
    grad.addColorStop(0, '#67e8f9');
    grad.addColorStop(0.5, PALETTE.paddle);
    grad.addColorStop(1, '#67e8f9');
    ctx.fillStyle = grad;
    roundRectPath(ctx, paddle.x, PADDLE.y, paddle.width, PADDLE.height, 8);
    ctx.fill();
    ctx.restore();
    if (paddle.laserTimer > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(paddle.x + 8, PADDLE.y - 8, 6, 8);
      ctx.fillRect(paddle.x + paddle.width - 14, PADDLE.y - 8, 6, 8);
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best) {
    const mult = 1 + Math.min(state.combo, 12) * 0.25;
    ctx.textBaseline = 'alphabetic';
    // Score, top left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 15px ' + FONT;
    ctx.fillText('SCORE', 32, 34);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 40px ' + FONT;
    ctx.fillText(String(state.score).padStart(6, '0'), 32, 72);
    // Level, top centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 15px ' + FONT;
    ctx.fillText('LEVEL', FIELD.width / 2, 34);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 40px ' + FONT;
    ctx.fillText(`${state.level} / ${LEVELS}`, FIELD.width / 2, 72);
    // Combo under the level when it is running.
    if (state.combo >= 2) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '800 22px ' + FONT;
      ctx.fillText(`COMBO x${mult.toFixed(2).replace(/0$/, '')}`, FIELD.width / 2, 100);
    }
    // Lives, top right, as hearts; best below them.
    ctx.textAlign = 'right';
    for (let i = 0; i < state.lives; i += 1) {
      drawHeart(ctx, FIELD.width - 40 - i * 34, 52, 11, '#fb7185');
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 15px ' + FONT;
    ctx.fillText(`BEST ${best}`, FIELD.width - 32, 84);
    // Prism Blast meter, bottom right above the paddle line.
    const meterW = 190;
    const meterX = FIELD.width - 32 - meterW;
    const meterY = FIELD.height - 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = state.blast >= 100 ? PALETTE.gold : PALETTE.muted;
    ctx.font = '700 13px ' + FONT;
    ctx.fillText(state.blast >= 100 ? 'PRISM BLAST — SPACE!' : 'PRISM BLAST', meterX, meterY - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRectPath(ctx, meterX, meterY, meterW, 12, 6);
    ctx.fill();
    if (state.blast > 0) {
      const fill = ctx.createLinearGradient(meterX, 0, meterX + meterW, 0);
      fill.addColorStop(0, '#22d3ee');
      fill.addColorStop(1, '#f472b6');
      ctx.fillStyle = fill;
      roundRectPath(ctx, meterX, meterY, meterW * (state.blast / 100), 12, 6);
      ctx.fill();
    }
    // The banner: a big centred reason for what just happened.
    if (state.bannerTimer > 0 && state.banner !== '') {
      const pop = 1 + 0.25 * Math.min(1, state.bannerTimer);
      ctx.save();
      ctx.translate(FIELD.width / 2, 380);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, state.bannerTimer * 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = '800 44px ' + FONT;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(state.banner, 0, 0);
      ctx.restore();
    }
  }

  function overlay(alpha) {
    ctx.fillStyle = `rgba(4, 6, 16, ${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, best) {
    overlay(0.55);
    ctx.textAlign = 'center';
    const grad = ctx.createLinearGradient(FIELD.width / 2 - 320, 0, FIELD.width / 2 + 320, 0);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.5, '#f472b6');
    grad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = grad;
    ctx.font = '900 92px ' + FONT;
    ctx.shadowColor = 'rgba(34,211,238,0.5)';
    ctx.shadowBlur = 24;
    ctx.fillText('PRISM BREAK', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 26px ' + FONT;
    ctx.fillText('Bounce the ball, break the prisms, catch the shards', FIELD.width / 2, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '500 20px ' + FONT;
    ctx.fillText('Mouse or ← → to move  ·  Space / click to launch and fire Prism Blast  ·  R to restart', FIELD.width / 2, 352);
    ctx.fillText('Shards charge the Blast — a full meter clears a whole row. Catching shards builds your combo.', FIELD.width / 2, 384);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 24px ' + FONT;
    ctx.fillText('Click or press Space to start', FIELD.width / 2, 448);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 18px ' + FONT;
      ctx.fillText(`BEST ${best}`, FIELD.width / 2, 492);
    }
  }

  function drawOver(state, best, won) {
    overlay(0.72);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? PALETTE.gold : '#fb7185';
    ctx.font = '900 76px ' + FONT;
    ctx.fillText(won ? 'PRISM MASTER!' : 'GAME OVER', FIELD.width / 2, 290);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 20px ' + FONT;
    ctx.fillText(won ? 'You cleared all 5 levels!' : 'FINAL SCORE', FIELD.width / 2, 340);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '900 72px ' + FONT;
    ctx.fillText(String(state.score), FIELD.width / 2, 420);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 20px ' + FONT;
    ctx.fillText(`BEST ${Math.max(best, state.score)}  ·  LEVEL ${state.level}`, FIELD.width / 2, 462);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 22px ' + FONT;
    ctx.fillText('Press R to restart', FIELD.width / 2, 516);
  }

  function drawPaused() {
    overlay(0.6);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '900 64px ' + FONT;
    ctx.fillText('PAUSED', FIELD.width / 2, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 20px ' + FONT;
    ctx.fillText('Press P to resume', FIELD.width / 2, 384);
  }

  function draw(state, screen, best) {
    const { scale, ox, oy } = frameTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04060f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeMag = state.shake > 0 ? 7 * (state.shake / 0.35) : 0;
    const sx = (Math.random() * 2 - 1) * shakeMag;
    const sy = (Math.random() * 2 - 1) * shakeMag;
    ctx.setTransform(scale, 0, 0, scale, ox + sx * scale, oy + sy * scale);
    drawBackground(state.elapsed);
    drawBricks(state);
    drawShards(state);
    drawCapsules(state);
    drawBolts(state);
    drawPaddle(state);
    drawBalls(state);
    drawParticles(state);
    drawHud(state, best);
    // The Blast flash washes the whole field white for a beat.
    if (state.blastFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${(state.blastFlash / 0.45) * 0.45})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best, false);
    else if (screen === SCREEN_WIN) drawOver(state, best, true);
  }

  return { draw };
}
