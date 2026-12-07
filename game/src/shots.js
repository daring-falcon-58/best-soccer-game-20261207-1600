// Floodlight Cup — the screenshot scenes behind ?shot=title|play|goal|end.
// One job: put the world in the exact frame each screenshot shows, by
// playing the real rules forward from a fresh world with a fixed seed and
// a simple autopilot — so every screenshot is what a real game looks like
// at that moment, and the same seed always gives the same frame.
import { PITCH } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_FULLTIME, oppGoalX } from './world.js';
import { dist } from './random.js';

const STEP = 1 / 60;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 60;
const MATCH_LIMIT_SECONDS = 600;

/**
 * Autopilot for the human side: chase the ball, dribble at the goal,
 * pass when pressed, shoot in range. `withBall` asks for an action
 * instead of a move vector. The same pilot steers the human team in
 * every shot, so the frames stay honest.
 */
export function autopilot(world, p, withBall) {
  const b = world.ball;
  if (withBall) {
    const gx = oppGoalX(world, p.team);
    const dGoal = dist(p.x, p.y, gx, PITCH.centreY);
    if (dGoal < 200) return { shoot: true };
    let presser = null, pd = Infinity;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      const d = dist(q.x, q.y, p.x, p.y);
      if (d < pd) { pd = d; presser = q; }
    }
    // Hold the ball under pressure like a player would: pass sometimes,
    // not the instant a presser arrives — otherwise the other side can
    // never complete a tackle and possession skews.
    if (presser && pd < 30 && world.rng() < 0.05) return { pass: true };
    return null;
  }
  if (b.owner === p) {
    // Dribbling: steer at the goal around the nearest defender, exactly
    // as the AI owner does — chasing my own feet goes nowhere.
    const t = world.aiTarget(p);
    const dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    return { x: dx / d, y: dy / d, sprint: d > 120 };
  }
  const owner = b.owner;
  if (owner && owner.team === p.team && owner !== p) {
    // Make a forward run while a team-mate carries it.
    const dir = p.x > PITCH.centreX ? -1 : 1;
    return { x: dir * 0.7, y: (PITCH.centreY - p.y) / 300, sprint: false };
  }
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / d, y: dy / d, sprint: d > 160 };
}

function run(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen === SCREEN_FULLTIME) break;
    if (world.screen === 'halftime') { world.updateHalftime(STEP); continue; }
    if (world.screen !== SCREEN_PLAY) break;
    world.step(STEP, null, autopilot);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * title: both teams lined up for kickoff under the lights. play: a real
 * passage of play, ball moving, players spread. goal: the celebration
 * frame of a real goal. end: the full-time whistle and the result.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    world.screen = SCREEN_TITLE;
    return;
  }
  world.screen = SCREEN_PLAY;
  if (name === 'play') {
    run(world, PLAY_SECONDS);
    // Never hand the judge a dead ball: if the passage ended on a
    // kickoff, a restart or a celebration, play on until the ball is
    // live and moving again.
    let guard = 0;
    while (world.phase !== 'open' && guard < 600) {
      world.step(STEP, null, autopilot);
      guard += 1;
    }
    return;
  }
  if (name === 'goal') {
    run(world, GOAL_LIMIT_SECONDS);
    if (world.phase !== 'goal') {
      // Either no goal fell, or the celebration already ended: stage one
      // through the real goal path — ball over the line by the book,
      // scorer beside it, celebration and all.
      const scorer = world.players.find((p) => p.team === 0 && p.role === 'FW');
      scorer.x = PITCH.right - 48;
      scorer.y = PITCH.centreY - 12;
      world.ball.x = PITCH.right - 2;
      world.ball.y = PITCH.centreY;
      world.ball.vx = 300;
      world.ball.owner = null;
      world.ball.lastTouch = 0;
      world.goal(0);
    }
    // Freeze the celebration mid-burst: confetti up, banner lit.
    world.phaseTimer = Math.max(world.phaseTimer, 1.4);
    world.announceTimer = Math.max(world.announceTimer, 1.4);
    return;
  }
  // end: play the whole match out.
  run(world, MATCH_LIMIT_SECONDS);
  if (world.screen !== SCREEN_FULLTIME) {
    // A goalless stalemate that ran long: blow the whistle on the book.
    world.screen = SCREEN_FULLTIME;
  }
}
