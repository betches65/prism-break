// The screenshot scenes behind ?shot=start|play|power|over. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (predict where the lowest ball lands and put the paddle there), so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { BLAST, FIELD, PADDLE, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 40;
const POWER_SECONDS = 45;
const END_LIMIT_SECONDS = 600;
const CHECK_EVERY_STEPS = 30;

/** Predict where the lowest ball will cross the paddle line, bouncing off the walls. */
function landingX(state) {
  let ball = null;
  for (const b of state.balls) if (b.active && (!ball || b.y > ball.y)) ball = b;
  if (ball === null) return null;
  if (ball.stuck) return null;
  if (ball.vy <= 0) return ball.x;
  const t = (PADDLE.y - ball.y) / ball.vy;
  let x = ball.x + ball.vx * t;
  const w = FIELD.width;
  const doubled = ((x % (2 * w)) + 2 * w) % (2 * w);
  return doubled > w ? 2 * w - doubled : doubled;
}

/**
 * The steering for one step. A good pilot chases the landing spot, launches a stuck ball
 * and fires the Blast the moment the meter fills. A bad pilot launches too, then runs away
 * from the landing spot, so it loses balls the way a hurried player does.
 */
function autopilot(state, bad) {
  let ball = null;
  for (const b of state.balls) if (b.active && (!ball || b.y > ball.y)) ball = b;
  if (ball === null) return { move: 0, mouseX: null, launch: false };
  if (ball.stuck) return { move: 0, mouseX: null, launch: true };
  const target = landingX(state);
  const centre = state.paddle.x + state.paddle.width / 2;
  let move = target === null ? 0 : target > centre + 6 ? 1 : target < centre - 6 ? -1 : 0;
  if (bad) move = -move;
  return { move, mouseX: null, launch: state.blast >= BLAST.max };
}

/**
 * Set `world` to the named scene (start, play, power or over; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'power' && name !== 'over') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { move: 0, mouseX: null, launch: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'over') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(state, true), false);
      if (state.over) break;
    }
    return { screen: SCREEN_OVER, best: state.score };
  }
  if (name === 'power') {
    for (let index = 0; index < POWER_SECONDS / STEP; index += 1) {
      const before = state.blast;
      world.step(STEP, autopilot(state, false), false);
      // The autopilot fires the Blast the moment the meter fills: capture a beat later,
      // while the flash and the cleared row are still on screen.
      if (before >= BLAST.max && state.blast === 0) {
        for (let j = 0; j < 0.3 / STEP; j += 1) world.step(STEP, autopilot(state, false), false);
        return { screen: SCREEN_PLAY, best: state.score };
      }
      if (state.over) break;
    }
    // The meter never filled on its own: fill it, fire it, and capture the flash.
    state.blast = BLAST.max;
    world.fireBlast();
    for (let j = 0; j < 0.3 / STEP; j += 1) world.step(STEP, autopilot(state, false), false);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  // play: stop at the first frame with broken bricks, points on the board and a shard falling.
  const initialBricks = state.bricks.filter((b) => b.active).length;
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    world.step(STEP, autopilot(state, false), false);
    if (state.over) break;
    if (index % CHECK_EVERY_STEPS !== 0) continue;
    const broken = initialBricks - world.bricksLeft();
    const shardFalling = state.shards.some((s) => s.active);
    if (state.score > 0 && broken >= 3 && shardFalling) {
      return { screen: SCREEN_PLAY, best: state.score };
    }
  }
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
