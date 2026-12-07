// Floodlight Cup — the match itself: state, physics, AI and the rules.
// One job: everything that makes it soccer. Rendering lives in render.js,
// input in input.js; this file owns players, the ball, the clock, goals,
// restarts, stamina, AI decisions and the stats the full-time screen shows.
import { PITCH, TEAMS, FORMATION, RULES } from './config.js';
import { mulberry32, clamp, dist, range } from './random.js';
import { kickSound, passSound, whistleSound, goalSound, oohSound } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_HALFTIME = 'halftime';
export const SCREEN_FULLTIME = 'fulltime';

const STEP = 1 / 60;
const GRAVITY = 900;

/** Which way team 0 attacks this half: +1 is right, -1 is left. */
function attackSign(world, team) {
  const flip = world.half === 2 ? -1 : 1;
  return team === 0 ? flip : -flip;
}

function ownGoalX(world, team) {
  // The goal the team defends: team 0 defends left in half 1.
  return attackSign(world, team) === 1 ? PITCH.left : PITCH.right;
}

function oppGoalX(world, team) {
  return attackSign(world, team) === 1 ? PITCH.right : PITCH.left;
}

export { oppGoalX };

export class World {
  constructor(seed) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    this.rng = mulberry32(this.seed);
    this.screen = SCREEN_TITLE;
    this.half = 1;
    this.clock = 0;
    this.score = [0, 0];
    this.phase = 'kickoff';
    this.phaseTimer = 0;
    this.restart = null;
    this.goalScorer = null;
    this.goalTeam = -1;
    this.stats = { shots: [0, 0], passes: [0, 0], possession: [0, 0], tackles: [0, 0] };
    this.scorers = [];
    this.excitement = 0.15;
    this.shake = 0;
    this.confetti = [];
    this.announce = '';
    this.announceTimer = 0;
    this.controlled = 3;
    this.pickupCooldown = 0;
    this.switchTimer = 0;
    this.players = [];
    for (let t = 0; t < 2; t += 1) {
      for (let i = 0; i < RULES.playersPerTeam; i += 1) {
        const def = TEAMS[t].players[i];
        this.players.push({
          team: t, idx: i, role: def.role, name: def.name,
          x: 0, y: 0, vx: 0, vy: 0, facing: t === 0 ? 0 : Math.PI,
          stamina: 100, tackleTimer: 0, tackleCooldown: 0,
          homeX: 0, homeY: 0, sprinting: false, targetX: 0, targetY: 0,
        });
      }
    }
    this.ball = { x: PITCH.centreX, y: PITCH.centreY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 };
    this.placeKickoff(0);
  }

  /** Put both teams on their formation anchors for a kickoff by `team`. */
  placeKickoff(team) {
    for (const p of this.players) {
      const a = FORMATION[p.idx];
      const sign = attackSign(this, p.team);
      const gx = ownGoalX(this, p.team);
      const baseX = gx === PITCH.left ? PITCH.left : PITCH.right;
      const fx = baseX + sign * a.x * PITCH.width;
      p.x = clamp(fx, PITCH.left + 20, PITCH.right - 20);
      p.y = PITCH.top + a.y * PITCH.height;
      p.vx = 0; p.vy = 0;
      p.homeX = p.x; p.homeY = p.y;
      p.facing = sign > 0 ? 0 : Math.PI;
    }
    // The kicking team's centre forward takes the ball at the spot.
    const kicker = this.players.find((p) => p.team === team && p.role === 'FW');
    kicker.x = PITCH.centreX - attackSign(this, team) * 26;
    kicker.y = PITCH.centreY;
    this.ball.x = PITCH.centreX;
    this.ball.y = PITCH.centreY;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.z = 0; this.ball.vz = 0;
    this.ball.owner = kicker;
    this.ball.lastTouch = team;
    this.phase = 'kickoff';
    this.phaseTimer = 0.6;
    // The human always controls a Crimson outfielder: the kicker when we
    // kick off, else the nearest outfielder to the spot.
    this.controlled = 3;
    this.autoSwitch();
  }

  /** Match minute for the clock: 0:00 to 45:00 a half. */
  matchMinute() {
    return (this.half - 1) * 45 + (this.clock / RULES.halfSeconds) * 45;
  }

  clockText() {
    const m = this.matchMinute();
    const mm = Math.floor(m);
    const ss = Math.floor((m - mm) * 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  /** The player the human controls right now (team 0, outfield). */
  controlledPlayer() {
    return this.players[this.controlled];
  }

  /** Re-pick the controlled player: the owner when we have the ball, else the nearest outfielder to it. */
  autoSwitch() {
    const owner = this.ball.owner;
    if (owner && owner.team === 0 && owner.role !== 'GK') {
      this.controlled = this.players.indexOf(owner);
      return;
    }
    let best = null, bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) this.controlled = this.players.indexOf(best);
  }

  /** Formation anchor for a player, shifted by where the ball is. */
  anchorOf(p) {
    const a = FORMATION[p.idx];
    const sign = attackSign(this, p.team);
    const gx = ownGoalX(this, p.team);
    const baseX = gx === PITCH.left ? PITCH.left : PITCH.right;
    let x = baseX + sign * a.x * PITCH.width;
    // The whole shape leans toward the ball: up when attacking, back when defending.
    const lean = (this.ball.x - PITCH.centreX) / PITCH.width * 0.35 * PITCH.width;
    x += this.ball.lastTouch === p.team ? lean * 0.6 : lean * 0.25;
    const y = PITCH.top + a.y * PITCH.height + (this.ball.y - PITCH.centreY) * 0.18;
    return { x: clamp(x, PITCH.left + 24, PITCH.right - 24), y: clamp(y, PITCH.top + 24, PITCH.bottom - 24) };
  }

  /** Where an AI player wants to be this step. */
  aiTarget(p) {
    const b = this.ball;
    const gx = ownGoalX(this, p.team);
    const ox = oppGoalX(this, p.team);
    if (p.role === 'GK') {
      // Stand on the line between ball and goal centre, ready to rush a loose ball in the box.
      const inBox = b.owner === null && Math.abs(b.x - gx) < 150 && b.y > PITCH.top + 60 && b.y < PITCH.bottom - 60;
      if (inBox && dist(p.x, p.y, b.x, b.y) < 170) return { x: b.x, y: b.y, speed: 1 };
      // Dive: a fast loose ball heading for my goal gets a sprint to
      // where it will cross the line, not a shuffle along it.
      if (b.owner === null && Math.abs(b.vx) > 300 && Math.sign(b.vx) === Math.sign(gx - b.x) && Math.abs(b.x - gx) < 340) {
        const t = (gx - b.x) / b.vx;
        const yCross = clamp(b.y + b.vy * t, PITCH.goalMouthTop + 6, PITCH.goalMouthBottom - 6);
        return { x: gx + (gx === PITCH.left ? 14 : -14), y: yCross, speed: 1.9 };
      }
      const t = clamp((b.y - PITCH.centreY) / (PITCH.height / 2), -1, 1) * 0.85;
      const dir = gx === PITCH.left ? 1 : -1;
      return { x: gx + dir * 26, y: PITCH.centreY + t * 105, speed: 0.9 };
    }
    const owner = b.owner;
    if (owner === p) {
      // I have it: dribble at the goal, steer around the nearest defender.
      let tx = ox, ty = PITCH.centreY;
      let nearest = null, nd = Infinity;
      for (const q of this.players) {
        if (q.team === p.team) continue;
        const d = dist(q.x, q.y, p.x, p.y);
        if (d < nd) { nd = d; nearest = q; }
      }
      if (nearest && nd < 90) {
        const away = Math.atan2(p.y - nearest.y, p.x - nearest.x);
        tx = p.x + Math.cos(away) * 120 + (ox - p.x) * 0.4;
        ty = p.y + Math.sin(away) * 120;
      }
      return { x: clamp(tx, PITCH.left + 20, PITCH.right - 20), y: clamp(ty, PITCH.top + 20, PITCH.bottom - 20), speed: 1 };
    }
    if (owner && owner.team === p.team) {
      // My team has it: hold the shape, push up, offer a lane.
      const a = this.anchorOf(p);
      const push = attackSign(this, p.team) * 46;
      return { x: clamp(a.x + push, PITCH.left + 24, PITCH.right - 24), y: a.y, speed: 0.75 };
    }
    if (owner) {
      // They have it: the two nearest press, the rest stay goal-side.
      const pressers = this.players
        .filter((q) => q.team === p.team && q.role !== 'GK')
        .sort((u, v) => dist(u.x, u.y, b.x, b.y) - dist(v.x, v.y, b.x, b.y))
        .slice(0, 2);
      if (pressers.includes(p)) return { x: b.x, y: b.y, speed: 1 };
      const a = this.anchorOf(p);
      const midX = (b.x + gx) / 2;
      return { x: clamp((a.x + midX) / 2, PITCH.left + 24, PITCH.right - 24), y: clamp((a.y + b.y) / 2, PITCH.top + 24, PITCH.bottom - 24), speed: 0.7 };
    }
    // Loose ball: the nearest chases, the rest hold.
    const chasers = this.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((u, v) => dist(u.x, u.y, b.x, b.y) - dist(v.x, v.y, b.x, b.y))
      .slice(0, 1);
    if (chasers.includes(p)) return { x: b.x, y: b.y, speed: 1 };
    return { ...this.anchorOf(p), speed: 0.7 };
  }

  /** Move a player toward a target at up to `speed` (fraction of full pace). */
  moveToward(p, tx, ty, speedFrac, dt, sprint) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
    let speed = RULES.walkSpeed * speedFrac;
    if (sprint && p.stamina > 0) speed = Math.max(speed, RULES.sprintSpeed);
    if (p.stamina < RULES.staminaTired) speed *= 0.85;
    if (this.ball.owner === p) speed *= RULES.dribbleFactor;
    // Ease off when arriving — unless this is a dive or a sprint chase,
    // where braking at the intercept point would kill the save.
    if (d < 40 && speedFrac < 1) speed *= d / 40 + 0.25;
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    p.facing = Math.atan2(dy, dx);
    p.sprinting = sprint && p.stamina > 0;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  /** Keep players inside the pitch and apart from each other. */
  separate() {
    for (let i = 0; i < this.players.length; i += 1) {
      const a = this.players[i];
      a.x = clamp(a.x, PITCH.left - 6, PITCH.right + 6);
      a.y = clamp(a.y, PITCH.top - 6, PITCH.bottom + 6);
      for (let j = i + 1; j < this.players.length; j += 1) {
        const b = this.players[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const min = RULES.playerRadius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d, ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  }

  /** The human's pass: toward the click, or the best lane if no click. */
  doPass(p, clickX, clickY) {
    // Never pass back to the keeper unless there is nobody else: a ball
    // at the keeper's feet invites a press and a cheap goal.
    let mates = this.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
    if (mates.length === 0) mates = this.players.filter((q) => q.team === p.team && q !== p);
    let target = null;
    if (clickX !== undefined && clickX !== null) {
      let bd = Infinity;
      for (const q of mates) {
        const d = dist(q.x, q.y, clickX, clickY);
        if (d < bd) { bd = d; target = q; }
      }
    } else {
      // Best lane: open, and ahead of the ball — forward progress is
      // worth far more than space behind it.
      let bestScore = -Infinity;
      for (const q of mates) {
        let open = 0;
        for (const o of this.players) {
          if (o.team !== p.team) open += dist(o.x, o.y, q.x, q.y);
        }
        const forward = (q.x - this.ball.x) * attackSign(this, p.team);
        const score = open * 0.5 + forward * 2.0 - dist(p.x, p.y, q.x, q.y) * 0.5;
        if (score > bestScore) { bestScore = score; target = q; }
      }
    }
    if (!target) return;
    const lead = 0.22;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const d = dist(this.ball.x, this.ball.y, tx, ty);
    const speed = Math.min(RULES.passSpeed + d * 0.55, 620);
    this.ball.vx = ((tx - this.ball.x) / d) * speed;
    this.ball.vy = ((ty - this.ball.y) / d) * speed;
    this.ball.vz = 60;
    this.ball.owner = null;
    this.ball.lastTouch = p.team;
    this.pickupCooldown = 0.14;
    this.stats.passes[p.team] += 1;
    passSound();
  }

  /** A shot at the opponent's goal, aimed with the mouse's height. */
  doShoot(p, aimY, isAI) {
    const gx = oppGoalX(this, p.team);
    const dir = gx > PITCH.centreX ? 1 : -1;
    // Aim at the far post from the shooter's line, nudged by the mouse.
    const post = p.y < PITCH.centreY ? PITCH.goalMouthBottom - 14 : PITCH.goalMouthTop + 14;
    let ty = clamp(post * 0.65 + (aimY ?? PITCH.centreY) * 0.35, PITCH.goalMouthTop + 8, PITCH.goalMouthBottom - 8);
    // Nobody is that accurate: AI sprays it wide sometimes, the human less so.
    ty += range(this.rng, isAI ? -28 : -18, isAI ? 28 : 18);
    const tx = gx + dir * 12;
    const dx = tx - this.ball.x, dy = ty - this.ball.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const power = clamp(1.15 - d / 900, 0.75, 1.15) * (p.stamina < RULES.staminaTired ? 0.9 : 1);
    const speed = Math.min(RULES.shootSpeed * power, RULES.shootMaxSpeed);
    this.ball.vx = (dx / d) * speed;
    this.ball.vy = (dy / d) * speed;
    this.ball.vz = 250 + this.rng() * 60;
    this.ball.owner = null;
    this.ball.lastTouch = p.team;
    this.pickupCooldown = 0.3;
    this.stats.shots[p.team] += 1;
    this.excitement = Math.min(1, this.excitement + 0.35);
    kickSound(power);
  }

  /** AI owner decides: shoot in range, pass when pressed, else dribble. */
  aiWithBall(p, dt) {
    if (p.role === 'GK') {
      // A keeper never holds the ball: distribute upfield at once.
      if (this.rng() < 0.25) this.doPass(p, null, null);
      return;
    }
    const gx = oppGoalX(this, p.team);
    const dGoal = dist(p.x, p.y, gx, PITCH.centreY);
    let presser = null, pd = Infinity;
    for (const q of this.players) {
      if (q.team === p.team) continue;
      const d = dist(q.x, q.y, p.x, p.y);
      if (d < pd) { pd = d; presser = q; }
    }
    if (dGoal < 240 && this.rng() < 0.06) {
      this.doShoot(p, PITCH.centreY + range(this.rng, -70, 70), true);
      return;
    }
    if (presser && pd < 46 && this.rng() < 0.06) {
      this.doPass(p, null, null);
    }
  }

  /** Tackle: a defender glued to the carrier for long enough wins the ball. */
  tackles(dt) {
    const owner = this.ball.owner;
    if (!owner) return;
    if (owner.tackleCooldown > 0) return;
    for (const q of this.players) {
      if (q.team === owner.team || q.tackleCooldown > 0) continue;
      if (dist(q.x, q.y, this.ball.x, this.ball.y) < RULES.tackleRadius) {
        q.tackleTimer += dt;
        if (q.tackleTimer > RULES.tackleTime) {
          q.tackleTimer = 0;
          q.tackleCooldown = 0.5;
          owner.tackleCooldown = 0.9;
          // The tackle wins possession outright: the ball is at the
          // tackler's feet, and the old carrier gets a grace period.
          this.ball.owner = q;
          this.ball.lastTouch = q.team;
          this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
          this.stats.tackles[q.team] += 1;
          kickSound(0.4);
        }
      } else {
        q.tackleTimer = 0;
      }
    }
  }

  /** A loose ball close to a player, low enough, is theirs. */
  pickups() {
    if (this.ball.owner || this.pickupCooldown > 0) return;
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.tackleCooldown > 0.2) continue;
      // A keeper dives on a fast ball heading for his goal: a wider
      // catch radius and a higher ball still count as savable.
      const isGKSave = p.role === 'GK' && this.ball.z < 46 &&
        Math.sign(this.ball.vx) === Math.sign(ownGoalX(this, p.team) - this.ball.x) &&
        Math.abs(this.ball.x - ownGoalX(this, p.team)) < 170;
      const radius = isGKSave ? 44 : RULES.pickupRadius;
      const maxZ = isGKSave ? 46 : 14;
      if (this.ball.z > maxZ) continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < radius && d < bd) { bd = d; best = p; }
    }
    if (best) {
      this.ball.owner = best;
      this.ball.lastTouch = best.team;
      this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
      if (best.team === 0 && best.role !== 'GK') this.controlled = this.players.indexOf(best);
    }
  }

  /** Goals, throw-ins, corners and goal kicks. */
  bounds() {
    const b = this.ball;
    if (b.owner) return;
    const inMouth = b.y > PITCH.goalMouthTop && b.y < PITCH.goalMouthBottom;
    if (b.x < PITCH.left - 4) {
      if (inMouth) return this.goal(oppGoalX(this, 0) === PITCH.left ? 0 : 1);
      return this.outOfPlay('end', 0, b.x, b.y);
    }
    if (b.x > PITCH.right + 4) {
      if (inMouth) return this.goal(oppGoalX(this, 0) === PITCH.right ? 0 : 1);
      return this.outOfPlay('end', 1, b.x, b.y);
    }
    if (b.y < PITCH.top - 4) return this.outOfPlay('side', 0, b.x, PITCH.top);
    if (b.y > PITCH.bottom + 4) return this.outOfPlay('side', 1, b.x, PITCH.bottom);
  }

  goal(team) {
    // Scorer: the scoring team's player nearest the ball as it crossed.
    let scorer = null, sd = Infinity;
    for (const p of this.players) {
      if (p.team !== team) continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < sd) { sd = d; scorer = p; }
    }
    this.score[team] += 1;
    this.goalTeam = team;
    this.goalScorer = scorer ? scorer.name : TEAMS[team].short;
    this.scorers.push({ team, name: this.goalScorer, minute: this.matchMinute() });
    this.phase = 'goal';
    this.phaseTimer = RULES.goalCelebrate;
    this.excitement = 1;
    this.shake = 7;
    this.announce = 'GOAL!';
    this.announceTimer = RULES.goalCelebrate;
    const gx = oppGoalX(this, team);
    for (let i = 0; i < 130; i += 1) {
      this.confetti.push({
        x: gx + range(this.rng, -40, 40), y: range(this.rng, PITCH.goalMouthTop, PITCH.goalMouthBottom),
        vx: range(this.rng, -90, 90), vy: range(this.rng, -260, -60),
        color: ['#e63946', '#2a6fdb', '#ffd60a', '#ffffff', '#06d6a0'][i % 5],
        life: range(this.rng, 1.2, 2.2), size: range(this.rng, 3, 6),
      });
    }
    goalSound();
  }

  outOfPlay(kind, side, x, y) {
    const b = this.ball;
    const last = b.lastTouch;
    b.vx = 0; b.vy = 0; b.vz = 0;
    this.phase = 'restart';
    this.phaseTimer = RULES.restartPause;
    if (kind === 'side') {
      const team = 1 - last;
      const taker = this.nearestOutfielder(team, clamp(x, PITCH.left + 30, PITCH.right - 30), y);
      b.x = clamp(x, PITCH.left + 30, PITCH.right - 30);
      b.y = y < PITCH.centreY ? PITCH.top + 14 : PITCH.bottom - 14;
      this.restart = { kind: 'throw', team, taker, x: b.x, y: b.y };
      this.announce = 'THROW-IN';
      this.announceTimer = RULES.restartPause;
    } else {
      // Crossed an end line outside the mouth. Which goal is this?
      const crossedLeft = b.x < PITCH.centreX;
      const lineX = crossedLeft ? PITCH.left : PITCH.right;
      const defending = ownGoalX(this, 0) === lineX ? 0 : 1;
      const nearTop = b.y < PITCH.centreY;
      if (last === 1 - defending) {
        // Attacker touched it last: goal kick for the defending side.
        const gk = this.players.find((p) => p.team === defending && p.role === 'GK');
        const gx = ownGoalX(this, defending);
        const dir = gx === PITCH.left ? 1 : -1;
        b.x = gx + dir * 120;
        b.y = PITCH.centreY + (nearTop ? -70 : 70);
        this.restart = { kind: 'goalkick', team: defending, taker: gk, x: b.x, y: b.y };
        this.announce = 'GOAL KICK';
      } else {
        // Defender touched it last: corner for the attackers.
        const team = 1 - defending;
        b.x = crossedLeft ? PITCH.left + 16 : PITCH.right - 16;
        b.y = nearTop ? PITCH.top + 16 : PITCH.bottom - 16;
        const taker = this.nearestOutfielder(team, b.x, b.y);
        this.restart = { kind: 'corner', team, taker, x: b.x, y: b.y };
        this.announce = 'CORNER';
      }
      this.announceTimer = RULES.restartPause;
    }
    if (this.restart && this.restart.taker) {
      const t = this.restart.taker;
      t.x = clamp(this.restart.x + (this.restart.kind === 'corner' ? (this.restart.x < PITCH.centreX ? 26 : -26) : 0), PITCH.left, PITCH.right);
      t.y = clamp(this.restart.y + (this.restart.kind === 'corner' ? (this.restart.y < PITCH.centreY ? 26 : -26) : 0), PITCH.top, PITCH.bottom);
    }
  }

  nearestOutfielder(team, x, y) {
    let best = null, bd = Infinity;
    for (const p of this.players) {
      if (p.team !== team || p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  finishRestart() {
    if (!this.restart) { this.phase = 'open'; return; }
    const { taker, kind } = this.restart;
    this.ball.owner = taker || null;
    if (taker) this.ball.lastTouch = taker.team;
    if (kind === 'goalkick' && taker) {
      // The keeper boots it upfield at once.
      this.doPass(taker, null, null);
      this.ball.owner = null;
    }
    this.restart = null;
    this.phase = 'open';
  }

  /** One fixed step of the match. `input` is the human Input, or null for autopilot. */
  step(dt, input, autopilot) {
    if (this.screen !== SCREEN_PLAY) return;
    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this.updateFx(dt);
      if (this.phaseTimer <= 0) {
        this.placeKickoff(1 - this.goalTeam);
        this.announce = '';
      }
      return;
    }
    if (this.phase === 'restart') {
      this.phaseTimer -= dt;
      this.updateFx(dt);
      if (this.phaseTimer <= 0) this.finishRestart();
      return;
    }
    // The clock runs in open play and at kickoff.
    this.clock += dt;
    if (this.clock >= RULES.halfSeconds) {
      if (this.half === 1) {
        this.half = 2;
        this.clock = 0;
        this.screen = SCREEN_HALFTIME;
        this.halfTimer = 3.2;
        whistleSound(2);
        return;
      }
      this.clock = RULES.halfSeconds;
      this.screen = SCREEN_FULLTIME;
      whistleSound(3);
      return;
    }
    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.phase = 'open';
    }
    this.pickupCooldown = Math.max(0, this.pickupCooldown - dt);
    this.switchTimer -= dt;
    if (this.switchTimer <= 0) { this.autoSwitch(); this.switchTimer = 0.5; }

    const owner = this.ball.owner;
    for (const p of this.players) {
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      const isControlled = this.players[this.controlled] === p;
      if (isControlled && input) {
        // The human always steers their player: with the ball, chasing it,
        // or making a run while a team-mate has it.
        const mv = input.moveVector();
        this.moveToward(p, p.x + mv.x * 60, p.y + mv.y * 60, 1, dt, mv.sprint);
        if (mv.sprint && (mv.x !== 0 || mv.y !== 0)) p.stamina = Math.max(0, p.stamina - RULES.staminaDrain * dt);
      } else if (isControlled && autopilot) {
        const mv = autopilot(this, p);
        this.moveToward(p, p.x + mv.x * 60, p.y + mv.y * 60, 1, dt, mv.sprint);
      } else if (p === owner) {
        // Whoever owns it dribbles at the goal, steers around defenders,
        // and shoots or passes when the moment comes — the human takes
        // over a team-mate's carry at the next auto-switch.
        const t = this.aiTarget(p);
        this.moveToward(p, t.x, t.y, t.speed, dt, false);
        this.aiWithBall(p, dt);
      } else {
        const t = this.aiTarget(p);
        const sprint = t.speed >= 1 && dist(p.x, p.y, this.ball.x, this.ball.y) < 200;
        this.moveToward(p, t.x, t.y, t.speed, dt, sprint);
        if (sprint) p.stamina = Math.max(0, p.stamina - RULES.staminaDrain * 0.6 * dt);
      }
      if (!p.sprinting) p.stamina = Math.min(100, p.stamina + RULES.staminaRegen * dt);
      p.sprinting = false;
    }

    // The human's actions on the ball.
    if (input && this.ball.owner && this.ball.owner.team === 0 && this.ball.owner.role !== 'GK') {
      const p = this.ball.owner;
      if (input.shootPressed) this.doShoot(p, input.mouse.y);
      else if (input.passPressed) this.doPass(p, input.clicked ? input.clickX : null, input.clicked ? input.clickY : null);
    }
    if (autopilot && this.ball.owner && this.ball.owner.team === 0 && this.ball.owner.role !== 'GK') {
      const p = this.ball.owner;
      const act = autopilot(this, p, true);
      if (act && act.shoot) this.doShoot(p, PITCH.centreY);
      else if (act && act.pass) this.doPass(p, null, null);
    }

    this.tackles(dt);
    this.separate();

    // Ball physics.
    const b = this.ball;
    if (b.owner) {
      const o = b.owner;
      b.x = o.x + Math.cos(o.facing) * 20;
      b.y = o.y + Math.sin(o.facing) * 20;
      b.z = 0;
      b.vx = 0; b.vy = 0;
      if (this.stats) this.stats.possession[o.team] += dt;
    } else {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const damp = Math.exp(-0.55 * dt);
      b.vx *= damp; b.vy *= damp;
      if (b.z > 0 || b.vz > 0) {
        b.vz -= GRAVITY * dt;
        b.z += b.vz * dt;
        if (b.z <= 0) { b.z = 0; b.vz = -b.vz * 0.4; if (Math.abs(b.vz) < 60) b.vz = 0; }
      }
      if (Math.abs(b.vx) < 6 && Math.abs(b.vy) < 6) { b.vx = 0; b.vy = 0; }
    }
    this.pickups();
    this.bounds();
    this.updateFx(dt);
  }

  updateFx(dt) {
    this.excitement = Math.max(0.15, this.excitement - 0.05 * dt);
    this.shake = Math.max(0, this.shake - 22 * dt);
    if (this.announceTimer > 0) this.announceTimer -= dt;
    for (let i = this.confetti.length - 1; i >= 0; i -= 1) {
      const c = this.confetti[i];
      c.vy += 300 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }
  }

  /** Halftime pause, then the second half kicks off with sides swapped. */
  updateHalftime(dt) {
    if (this.screen !== SCREEN_HALFTIME) return;
    this.halfTimer -= dt;
    this.updateFx(dt);
    if (this.halfTimer <= 0) {
      this.placeKickoff(0);
      this.screen = SCREEN_PLAY;
      whistleSound(1);
    }
  }

  resultText() {
    if (this.score[0] > this.score[1]) return `${TEAMS[0].name} win ${this.score[0]}–${this.score[1]}!`;
    if (this.score[1] > this.score[0]) return `${TEAMS[1].name} win ${this.score[1]}–${this.score[0]}!`;
    return `Honours even — ${this.score[0]}–${this.score[1]} draw`;
  }

  possessionPct(team) {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (total <= 0) return 50;
    return Math.round((this.stats.possession[team] / total) * 100);
  }
}
