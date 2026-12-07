// Floodlight Cup — configuration: pitch, teams, rules, controls.
// One job: every number the game tunes lives here, so world.js and
// render.js never hard-code a dimension, a speed or a team colour.
export const VIEW = { width: 1280, height: 720 };

// The pitch, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = {
  left: 116, right: 1164, top: 128, bottom: 592,
  goalMouthTop: 292, goalMouthBottom: 428,
  goalDepth: 30, centreX: 640, centreY: 360,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;

// Teams: original names, kits and home colours. Crimson attacks right in
// the first half; the sides swap at half time, like a real match.
export const TEAMS = [
  {
    id: 0, name: 'Crimson Comets', short: 'CRIMSON', kit: '#e63946',
    trim: '#ffffff', skin: '#f2c89b', gkKit: '#ffb703',
    players: [
      { name: 'R. Voss', role: 'GK' },
      { name: 'D. Hale', role: 'DF' },
      { name: 'M. Okafor', role: 'MF' },
      { name: 'J. Lindt', role: 'FW' },
      { name: 'T. Rye', role: 'FW' },
    ],
  },
  {
    id: 1, name: 'Azure Falcons', short: 'AZURE', kit: '#2a6fdb',
    trim: '#ffffff', skin: '#8d5a2b', gkKit: '#06d6a0',
    players: [
      { name: 'K. Marek', role: 'GK' },
      { name: 'S. Ivers', role: 'DF' },
      { name: 'L. Duarte', role: 'MF' },
      { name: 'P. Novak', role: 'FW' },
      { name: 'A. Ferro', role: 'FW' },
    ],
  },
];

// Formation anchors, as fractions of the pitch from the team's own goal
// (x) and from the top touchline (y). GK first, then DF, MF, FW, FW.
export const FORMATION = [
  { x: 0.04, y: 0.50 },
  { x: 0.26, y: 0.30 },
  { x: 0.48, y: 0.62 },
  { x: 0.68, y: 0.28 },
  { x: 0.70, y: 0.72 },
];

// Match rules: two halves of 90 real seconds; the clock shows match
// minutes, 45:00 a half, so a full game is 90:00 on the board.
export const RULES = {
  halfSeconds: 90,
  playersPerTeam: 5,
  playerRadius: 13,
  gkRadius: 14,
  ballRadius: 7,
  walkSpeed: 168,
  sprintSpeed: 238,
  dribbleFactor: 0.86,
  staminaDrain: 26,
  staminaRegen: 13,
  staminaTired: 30,
  passSpeed: 430,
  shootSpeed: 640,
  shootMaxSpeed: 800,
  controlRadius: 26,
  pickupRadius: 17,
  tackleRadius: 25,
  tackleTime: 0.22,
  restartPause: 0.9,
  goalCelebrate: 2.6,
  shotRise: 1.55,
};

// Controls, shown on the title screen and the help line.
export const CONTROLS = [
  ['Move', 'WASD / Arrow keys'],
  ['Sprint', 'Hold Shift (uses stamina)'],
  ['Pass', 'X or left-click (toward the click)'],
  ['Shoot', 'Space (aim with the mouse)'],
  ['Pause', 'P'],
  ['Mute', 'M'],
  ['Restart', 'R (at full time)'],
];
