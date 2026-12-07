// Floodlight Cup — keyboard and mouse input.
// One job: turn raw DOM events into a small, stable input state the world
// reads each step: a move vector, edge-triggered pass/shoot presses, and
// the mouse position in canvas pixels. Nothing here knows the rules.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    // Edge-triggered actions, consumed by the world once per step.
    this.passPressed = false;
    this.shootPressed = false;
    this.confirmPressed = false;
    this.restartPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.clicked = false;
    this.clickX = 0;
    this.clickY = 0;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyX') this.passPressed = true;
      if (e.code === 'Space') { this.shootPressed = true; e.preventDefault(); }
      if (e.code === 'Enter') this.confirmPressed = true;
      if (e.code === 'KeyR') this.restartPressed = true;
      if (e.code === 'KeyP') this.pausePressed = true;
      if (e.code === 'KeyM') this.mutePressed = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouse.inside = true;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clickX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.clickY = ((e.clientY - r.top) / r.height) * canvas.height;
      this.clicked = true;
      this.confirmPressed = true;
      // Left click passes toward the click; right click shoots at the goal.
      if (e.button === 0) this.passPressed = true;
      if (e.button === 2) this.shootPressed = true;
      e.preventDefault();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Move vector from WASD / arrows, normalised. Sprint is held Shift. */
  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return { x, y, sprint };
  }

  /** Clear the edge-triggered flags after the world has read them. */
  consume() {
    this.passPressed = false;
    this.shootPressed = false;
    this.confirmPressed = false;
    this.restartPressed = false;
    this.pausePressed = false;
    this.mutePressed = false;
    this.clicked = false;
  }
}
