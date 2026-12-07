// Floodlight Cup — entry point: the loop, the screens, the fixed step.
// One job: own the canvas, the animation frame and the screen flow
// (title -> play -> half time -> full time -> play again), and hand the
// world one fixed 60 Hz step at a time. The match lives in world.js,
// the picture in render.js.
import { World, SCREEN_TITLE, SCREEN_PLAY, SCREEN_HALFTIME, SCREEN_FULLTIME } from './world.js';
import { render } from './render.js';
import { Input } from './input.js';
import { stageShot, autopilot } from './shots.js';
import { unlockAudio, toggleMute, whistleSound, clickSound } from './audio.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

const world = new World(seed);
const input = new Input(canvas);
let paused = false;
let last = performance.now();
let acc = 0;
let time = 0;
let lastScreen = '';

function setStatus(text) {
  if (status) status.textContent = text;
}

function kickOff() {
  unlockAudio();
  clickSound();
  world.screen = SCREEN_PLAY;
  whistleSound(1);
  setStatus('Kick off! Crimson Comets against Azure Falcons. First half.');
}

function restartMatch() {
  world.reset();
  world.screen = SCREEN_PLAY;
  whistleSound(1);
  setStatus('Kick off! A new match under the lights.');
}

if (shot) {
  // Screenshot mode: stage the scene, draw it, and stop. The frame the
  // file holds is one render of the real game at that moment.
  stageShot(shot, world);
  render(ctx, world, 1.2, input.mouse);
  document.title = `Floodlight Cup — ${shot}`;
  setStatus(`Screenshot scene: ${shot}.`);
  window.__shotReady = true;
} else {
  world.screen = SCREEN_TITLE;
  setStatus('Floodlight Cup. Press Enter or click to kick off.');

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;

    if (input.mutePressed) {
      const m = toggleMute();
      setStatus(m ? 'Sound muted.' : 'Sound on.');
    }
    if (input.pausePressed && world.screen === SCREEN_PLAY) {
      paused = !paused;
      setStatus(paused ? 'Paused.' : 'Playing.');
    }
    if (world.screen === SCREEN_TITLE && input.confirmPressed) kickOff();
    if (world.screen === SCREEN_FULLTIME && input.restartPressed) restartMatch();
    if (input.confirmPressed) unlockAudio();

    if (!paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 5) {
        if (world.screen === SCREEN_PLAY) world.step(STEP, input, null);
        else if (world.screen === SCREEN_HALFTIME) world.updateHalftime(STEP);
        acc -= STEP;
        n += 1;
      }
      if (n === 5) acc = 0;
    }
    input.consume();

    if (world.screen !== lastScreen) {
      lastScreen = world.screen;
      if (world.screen === SCREEN_HALFTIME) setStatus(`Half time. ${world.score[0]}–${world.score[1]}.`);
      if (world.screen === SCREEN_FULLTIME) setStatus(`Full time. ${world.resultText()}`);
    }

    render(ctx, world, time, input.mouse);
    if (paused && world.screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(6,9,22,0.55)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Press P to resume', canvas.width / 2, canvas.height / 2 + 40);
    }
  }
  requestAnimationFrame(frame);
}

// For play-tests: the world is reachable from the console and from
// automation, so a headless run can drive it and read the score.
window.__world = world;
window.__input = input;
window.__autopilot = autopilot;
