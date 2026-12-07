// Floodlight Cup — everything the eye sees.
// One job: draw the night stadium, the pitch, the players, the ball, the
// crowd, the HUD and the screens, from the world's state. No rules live
// here; render only reads world and draws.
import { VIEW, PITCH, TEAMS, RULES, CONTROLS } from './config.js';
import { mulberry32, clamp, range } from './random.js';
import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_HALFTIME, SCREEN_FULLTIME } from './world.js';

const CROWD_COLORS = ['#ffd166', '#ef476f', '#8ecae6', '#ffffff', '#ffb703', '#90be6d', '#f3722c'];

/** Crowd dots for the stands, built once per world seed. */
function crowd(world) {
  if (world._crowd) return world._crowd;
  const rng = mulberry32(world.seed * 7 + 11);
  const dots = [];
  // Top and bottom stands, two bands each, skipping the scoreboard gap.
  for (let band = 0; band < 2; band += 1) {
    for (let i = 0; i < 340; i += 1) {
      const x = range(rng, 40, VIEW.width - 40);
      const y = 8 + band * 26 + range(rng, 0, 18);
      dots.push({ x, y, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, sp: range(rng, 2, 5) });
    }
    for (let i = 0; i < 340; i += 1) {
      const x = range(rng, 40, VIEW.width - 40);
      const y = VIEW.height - 52 + band * 26 + range(rng, 0, 18);
      dots.push({ x, y, c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)], ph: rng() * 6.28, sp: range(rng, 2, 5) });
    }
  }
  world._crowd = dots;
  return dots;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world, time) {
  // Night sky above and below the pitch.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#0b1026');
  sky.addColorStop(0.5, '#141b3d');
  sky.addColorStop(1, '#0b1026');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Floodlight glow from the four corners.
  for (const [fx, fy] of [[90, 30], [1190, 30], [90, 690], [1190, 690]]) {
    const g = ctx.createRadialGradient(fx, fy, 10, fx, fy, 420);
    g.addColorStop(0, 'rgba(255, 244, 200, 0.20)');
    g.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  // Stands: dark tiers with a crowd that bobs harder as excitement rises.
  ctx.fillStyle = '#1b2340';
  ctx.fillRect(20, 0, VIEW.width - 40, 66);
  ctx.fillRect(20, VIEW.height - 66, VIEW.width - 40, 66);
  ctx.fillStyle = '#232c52';
  ctx.fillRect(20, 60, VIEW.width - 40, 6);
  ctx.fillRect(20, VIEW.height - 66, VIEW.width - 40, 6);
  const ex = world.excitement;
  for (const d of crowd(world)) {
    const bob = Math.sin(time * d.sp + d.ph) * (1 + ex * 7);
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(d.x, d.y + bob * 0.4, 3.4, 3.4);
  }
  ctx.globalAlpha = 1;

  // Ad boards along the touchlines.
  const boards = ['FLOODLIGHT CUP', 'MAKE.FUN', 'CRIMSON COMETS', 'AZURE FALCONS', 'NIGHT FOOTBALL'];
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 5; i += 1) {
    const x = 150 + i * 245;
    ctx.fillStyle = i % 2 === 0 ? '#f8f9fa' : '#ffd60a';
    ctx.fillRect(x, PITCH.top - 16, 220, 14);
    ctx.fillStyle = '#14213d';
    ctx.fillText(boards[i], x + 110, PITCH.top - 8);
    ctx.fillStyle = i % 2 === 0 ? '#ffd60a' : '#f8f9fa';
    ctx.fillRect(x, PITCH.bottom + 2, 220, 14);
    ctx.fillStyle = '#14213d';
    ctx.fillText(boards[(i + 2) % 5], x + 110, PITCH.bottom + 10);
  }
}

function drawPitch(ctx) {
  // Mowed stripes.
  const stripeW = PITCH.width / 12;
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8a3e';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
  }
  // Subtle centre glow under the floodlights.
  const g = ctx.createRadialGradient(PITCH.centreX, PITCH.centreY, 60, PITCH.centreX, PITCH.centreY, 560);
  g.addColorStop(0, 'rgba(255, 255, 220, 0.10)');
  g.addColorStop(1, 'rgba(255, 255, 220, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.centreX, PITCH.top);
  ctx.lineTo(PITCH.centreX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.left : PITCH.right;
    const dir = -side;
    const boxW = 148, boxH = 300;
    ctx.strokeRect(side === -1 ? gx : gx - boxW, PITCH.centreY - boxH / 2, boxW, boxH);
    ctx.strokeRect(side === -1 ? gx : gx - 62, PITCH.centreY - 110, 62, 220);
    ctx.beginPath();
    ctx.arc(gx + dir * 104, PITCH.centreY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 104, PITCH.centreY, 62, side === -1 ? -0.93 : Math.PI - 0.93, side === -1 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [PITCH.left, PITCH.top, 0, Math.PI / 2], [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
    [PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5], [PITCH.left, PITCH.bottom, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a1);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const gx = side === -1 ? PITCH.left : PITCH.right;
    const x0 = side === -1 ? gx - PITCH.goalDepth : gx;
    // Net: pale mesh behind the mouth.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, PITCH.goalMouthTop, PITCH.goalDepth, PITCH.goalMouthBottom - PITCH.goalMouthTop);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let x = x0; x <= x0 + PITCH.goalDepth; x += 7) {
      ctx.beginPath(); ctx.moveTo(x, PITCH.goalMouthTop); ctx.lineTo(x, PITCH.goalMouthBottom); ctx.stroke();
    }
    for (let y = PITCH.goalMouthTop; y <= PITCH.goalMouthBottom; y += 7) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + PITCH.goalDepth, y); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, PITCH.goalMouthTop);
    ctx.lineTo(gx + (side === -1 ? -PITCH.goalDepth : PITCH.goalDepth), PITCH.goalMouthTop);
    ctx.lineTo(gx + (side === -1 ? -PITCH.goalDepth : PITCH.goalDepth), PITCH.goalMouthBottom);
    ctx.lineTo(gx, PITCH.goalMouthBottom);
    ctx.stroke();
    ctx.fillStyle = '#ff595e';
    ctx.beginPath(); ctx.arc(gx, PITCH.goalMouthTop, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, PITCH.goalMouthBottom, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPlayer(ctx, world, p, time) {
  const team = TEAMS[p.team];
  const isGK = p.role === 'GK';
  const kit = isGK ? team.gkKit : team.kit;
  const controlled = world.players[world.controlled] === p;
  const hasBall = world.ball.owner === p;
  const r = isGK ? RULES.gkRadius : RULES.playerRadius;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + r * 0.85, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Controlled-player ring, pulsing gently.
  if (controlled) {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Ball carrier gets a white halo so the eye finds the play.
  if (hasBall) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Body: kit circle, trim ring, facing tick.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r - 1, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.facing) * (r - 2), p.y + Math.sin(p.facing) * (r - 2));
  ctx.stroke();

  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.idx + 1), p.x, p.y + 0.5);

  // Tired legs: a small stamina arc under a spent player.
  if (p.stamina < RULES.staminaTired) {
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 9, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
    ctx.stroke();
  }
  // Name tag for the controlled player only, so the pitch stays clean.
  if (controlled) {
    ctx.font = 'bold 12px system-ui, sans-serif';
    const w = ctx.measureText(p.name).width + 12;
    ctx.fillStyle = 'rgba(10,14,30,0.85)';
    roundRect(ctx, p.x - w / 2, p.y - r - 26, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(p.name, p.x, p.y - r - 17);
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  // Speed trail: the ball must read at speed.
  if (speed > 240) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - (b.vx / speed) * 34, b.y - (b.vy / speed) * 34);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Shadow stays on the grass; the ball lifts off it when it rises.
  const lift = b.z * 0.9;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 5, RULES.ballRadius, RULES.ballRadius * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const scale = 1 + (b.z / 220);
  const by = b.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, RULES.ballRadius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(b.x, by, RULES.ballRadius * scale, 0, Math.PI * 2);
  ctx.stroke();
  // Pentagon patches, rotating with travel so spin is visible.
  ctx.fillStyle = '#1d3557';
  const rot = (b.x + b.y) / 26;
  for (let i = 0; i < 3; i += 1) {
    const a = rot + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 3.4 * scale, by + Math.sin(a) * 3.4 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(b.x, by, 1.6 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.7);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, world) {
  const w = 460, h = 46, x = (VIEW.width - w) / 2, y = 8;
  ctx.fillStyle = 'rgba(8,12,28,0.92)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText('CRIMSON', x + 78, y + 16);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText('AZURE', x + w - 78, y + 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, x + w / 2, y + 15);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#ffd60a';
  const half = world.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(`${world.clockText()}  ·  ${half}`, x + w / 2, y + 35);
  // Kit swatches beside the names.
  ctx.fillStyle = TEAMS[0].kit;
  ctx.beginPath(); ctx.arc(x + 22, y + 16, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = TEAMS[1].kit;
  ctx.beginPath(); ctx.arc(x + w - 22, y + 16, 8, 0, Math.PI * 2); ctx.fill();
}

function drawStaminaBar(ctx, world) {
  const p = world.players[world.controlled];
  if (!p) return;
  const w = 210, h = 12, x = 24, y = VIEW.height - 30;
  ctx.fillStyle = 'rgba(8,12,28,0.85)';
  roundRect(ctx, x - 8, y - 18, w + 16, 40, 8);
  ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`STAMINA — ${p.name}`, x, y - 8);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y + 2, w, h, 6);
  ctx.fill();
  const frac = clamp(p.stamina / 100, 0, 1);
  ctx.fillStyle = frac > 0.3 ? '#06d6a0' : '#ffb703';
  if (frac > 0) {
    roundRect(ctx, x, y + 2, Math.max(10, w * frac), h, 6);
    ctx.fill();
  }
  // Controls hint, bottom right, on its own dark pill so it reads over
  // the crowd.
  ctx.textAlign = 'right';
  ctx.font = '12px system-ui, sans-serif';
  const hint = 'WASD move · Shift sprint · X / click pass · Space shoot · P pause · M mute';
  const hw = ctx.measureText(hint).width + 20;
  ctx.fillStyle = 'rgba(8,12,28,0.85)';
  roundRect(ctx, VIEW.width - 24 - hw, VIEW.height - 26, hw, 20, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(hint, VIEW.width - 34, VIEW.height - 15);
}

function drawAim(ctx, world, mouse) {
  const owner = world.ball.owner;
  if (!owner || owner.team !== 0 || owner.role === 'GK' || !mouse || !mouse.inside) return;
  const gx = owner.x > PITCH.centreX ? PITCH.left : PITCH.right;
  ctx.strokeStyle = 'rgba(255,214,10,0.5)';
  ctx.setLineDash([4, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(owner.x, owner.y);
  ctx.lineTo(gx, clamp(mouse.y, PITCH.goalMouthTop, PITCH.goalMouthBottom));
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawBanner(ctx, text, sub, color) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = 520, h = 92, x = (VIEW.width - w) / 2, y = 250;
  ctx.fillStyle = 'rgba(8,12,28,0.88)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText(text, VIEW.width / 2, y + 34);
  if (sub) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(sub, VIEW.width / 2, y + 70);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,9,22,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('MAKE.FUN  ·  NIGHT FOOTBALL UNDER THE LIGHTS', VIEW.width / 2, 132);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('FLOODLIGHT CUP', VIEW.width / 2, 192);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#e63946';
  ctx.fillText('CRIMSON COMETS', VIEW.width / 2 - 190, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('VS', VIEW.width / 2, 250);
  ctx.fillStyle = '#4d9fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('AZURE FALCONS', VIEW.width / 2 + 190, 250);
  ctx.fillStyle = '#d7dce8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Five-a-side. Two 45-minute halves on the match clock. First to the final whistle wins.', VIEW.width / 2, 288);

  // Controls panel.
  const pw = 460, ph = 30 + CONTROLS.length * 26, px = (VIEW.width - pw) / 2, py = 312;
  ctx.fillStyle = 'rgba(8,12,28,0.85)';
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.stroke();
  ctx.font = '15px system-ui, sans-serif';
  CONTROLS.forEach(([k, v], i) => {
    const y = py + 26 + i * 26;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(k, px + 24, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(v, px + pw - 24, y);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  const pulse = 0.65 + Math.sin(Date.now() / 350) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', VIEW.width / 2, py + ph + 36);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('You play Crimson (red). The gold ring is your player — it switches to whoever is nearest the ball.', VIEW.width / 2, py + ph + 62);
}

function drawHalftime(ctx, world) {
  ctx.fillStyle = 'rgba(6,9,22,0.7)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawBanner(ctx, 'HALF TIME', `${TEAMS[0].short} ${world.score[0]} – ${world.score[1]} ${TEAMS[1].short}  ·  sides swap for the second half`, '#ffffff');
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(6,9,22,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('THE FINAL WHISTLE HAS GONE', VIEW.width / 2, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 186);
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].name} ${world.score[0]} – ${world.score[1]} ${TEAMS[1].name}`, VIEW.width / 2, 244);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(world.resultText(), VIEW.width / 2, 284);

  // Scorers and stats.
  const pw = 520, ph = 150, px = (VIEW.width - pw) / 2, py = 320;
  ctx.fillStyle = 'rgba(8,12,28,0.88)';
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, px, py, pw, ph, 12);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('GOALS', px + 24, py + 26);
  ctx.font = '14px system-ui, sans-serif';
  if (world.scorers.length === 0) {
    ctx.fillStyle = '#d7dce8';
    ctx.fillText('No goals — a goalless draw under the lights.', px + 24, py + 52);
  } else {
    world.scorers.slice(0, 4).forEach((s, i) => {
      ctx.fillStyle = TEAMS[s.team].kit;
      ctx.fillText(`${Math.floor(s.minute)}'`, px + 24, py + 52 + i * 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${s.name} (${TEAMS[s.team].short})`, px + 74, py + 52 + i * 22);
    });
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('SHOTS', px + pw - 24, py + 26);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#d7dce8';
  ctx.fillText(`${world.stats.shots[0]} – ${world.stats.shots[1]}`, px + pw - 24, py + 52);
  ctx.fillText(`Possession ${world.possessionPct(0)}% – ${world.possessionPct(1)}%`, px + pw - 24, py + 76);
  ctx.fillText(`Passes ${world.stats.passes[0]} – ${world.stats.passes[1]}`, px + pw - 24, py + 100);
  ctx.fillText(`Tackles ${world.stats.tackles[0]} – ${world.stats.tackles[1]}`, px + pw - 24, py + 124);

  const pulse = 0.65 + Math.sin(Date.now() / 350) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('PRESS R TO PLAY AGAIN', VIEW.width / 2, py + ph + 40);
  ctx.globalAlpha = 1;
}

/** Draw one frame. `time` is seconds since the page loaded. */
export function render(ctx, world, time, mouse) {
  ctx.save();
  if (world.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawStands(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawAim(ctx, world, mouse);
  for (const p of world.players) drawPlayer(ctx, world, p, time);
  drawBall(ctx, world);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  if (world.screen === SCREEN_PLAY) drawStaminaBar(ctx, world);
  if (world.phase === 'goal' && world.announceTimer > 0) {
    drawBanner(ctx, 'GOAL!', `${world.goalScorer} scores for ${TEAMS[world.goalTeam].name} — ${world.score[0]}–${world.score[1]}`, TEAMS[world.goalTeam].kit);
  } else if (world.phase === 'restart' && world.announceTimer > 0) {
    drawBanner(ctx, world.announce, '', '#ffffff');
  }
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (world.screen === SCREEN_HALFTIME) drawHalftime(ctx, world);
  if (world.screen === SCREEN_FULLTIME) drawFulltime(ctx, world);
  ctx.restore();
}
