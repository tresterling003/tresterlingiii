// Unified input: Oculus Touch controllers through WebXR gamepads, keyboard/mouse, and the
// phone touch controls (js/ui/touch.js), which drive virtual keys, an analog stick and look.
import * as THREE from 'three';

const BTN = { trigger: 0, grip: 1, stick: 3, a: 4, b: 5 }; // xr-standard mapping (a = A/X, b = B/Y)

class Hand {
  constructor(name) {
    this.name = name;
    this.connected = false;
    this.source = null;
    this.ray = null;     // target-ray space Object3D
    this.grip = null;    // grip space Object3D
    this.now = {}; this.prev = {};
    this.axes = { x: 0, y: 0 };
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.lpos = new THREE.Vector3(); // position in rig space (physical motion only)
    this.hist = [];      // {t, x, y, z} rig-space positions (locomotion cancelled out)
  }
  held(b) { return !!this.now[b]; }
  pressed(b) { return !!this.now[b] && !this.prev[b]; }
  released(b) { return !this.now[b] && !!this.prev[b]; }
}

export class Input {
  constructor(renderer, rig, dom) {
    this.renderer = renderer;
    this.rig = rig;
    this.xr = false;
    this.hands = { left: new Hand('left'), right: new Hand('right') };
    this.time = 0;
    // Controllers (both slots; handedness is resolved from the input source)
    this.slots = [0, 1].map((i) => {
      const ray = renderer.xr.getController(i);
      const grip = renderer.xr.getControllerGrip(i);
      rig.add(ray, grip);
      const slot = { ray, grip, source: null };
      ray.addEventListener('connected', (e) => { slot.source = e.data; });
      ray.addEventListener('disconnected', () => { slot.source = null; });
      return slot;
    });
    // Keyboard / mouse
    this.keys = new Set(); this.keysPrev = new Set();
    this.mouse = { dx: 0, dy: 0, left: false, leftPrev: false, right: false, rightPrev: false, x: 0, y: 0, locked: false, clicked: false };
    addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === dom) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; }
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1; this.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    });
    dom.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouse.left = true; this.mouse.clicked = true; } if (e.button === 2) this.mouse.right = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.mouse.locked = document.pointerLockElement === dom; });
    this.dom = dom;
    this.tmpV = new THREE.Vector3();
    // Touch controls (phones): analog stick, and virtual keys that stay down for at least one
    // frame so a quick tap is never missed.
    this.touchMode = false;
    this.move = { x: 0, y: 0, active: false, sprint: false };
    this.keyUpNext = new Set();
  }

  // Virtual key presses from on-screen buttons.
  press(code) { this.keys.add(code); this.keyUpNext.delete(code); }
  release(code) { if (this.keys.has(code)) this.keyUpNext.add(code); }
  // Virtual left mouse button (the touch THROW button). A release that comes before the
  // press was seen by a frame is held back one frame.
  mouseDown() { this.mouse.left = true; this.mouse.pressSeen = false; this.mouse.upPending = false; }
  mouseUp() { if (this.mouse.pressSeen) this.mouse.left = false; else this.mouse.upPending = true; }

  key(code) { return this.keys.has(code); }
  keyPressed(code) { return this.keys.has(code) && !this.keysPrev.has(code); }
  mousePressed() { return this.mouse.left && !this.mouse.leftPrev; }
  mouseReleased() { return !this.mouse.left && this.mouse.leftPrev; }

  update(dt) {
    this.time += dt;
    this.xr = this.renderer.xr.isPresenting;
    for (const h of Object.values(this.hands)) { h.prev = h.now; h.now = {}; h.connected = false; h.axes.x = 0; h.axes.y = 0; }
    if (this.xr) {
      for (const slot of this.slots) {
        const src = slot.source;
        if (!src || !src.handedness || src.handedness === 'none') continue;
        const h = this.hands[src.handedness];
        if (!h) continue;
        h.connected = true; h.source = src; h.ray = slot.ray; h.grip = slot.grip;
        const gp = src.gamepad;
        if (gp) {
          for (const [name, idx] of Object.entries(BTN)) h.now[name] = !!(gp.buttons[idx] && gp.buttons[idx].pressed);
          h.now.triggerValue = gp.buttons[0] ? gp.buttons[0].value : 0;
          h.axes.x = gp.axes.length >= 4 ? gp.axes[2] : (gp.axes[0] || 0);
          h.axes.y = gp.axes.length >= 4 ? gp.axes[3] : (gp.axes[1] || 0);
        }
        slot.grip.getWorldPosition(h.pos);
        slot.grip.getWorldQuaternion(h.quat);
        h.lpos.copy(slot.grip.position);
        const smp = { t: this.time, x: h.lpos.x, y: h.lpos.y, z: h.lpos.z };
        // the headset's own controller velocity, when it reports one (Quest does)
        if (slot.grip.hasLinearVelocity) { const lv = slot.grip.linearVelocity; smp.lvx = lv.x; smp.lvy = lv.y; smp.lvz = lv.z; }
        h.hist.push(smp);
        while (h.hist.length > 2 && this.time - h.hist[0].t > 0.25) h.hist.shift();
      }
    }
    this.mouse.leftPrev = this.mouse._leftLast === undefined ? false : this.mouse._leftLast;
    this.mouse._leftLast = this.mouse.left;
    if (this.mouse.left) this.mouse.pressSeen = true;
  }

  endFrame() {
    this.keysPrev = new Set(this.keys);
    for (const c of this.keyUpNext) this.keys.delete(c);
    this.keyUpNext.clear();
    if (this.mouse.upPending && this.mouse.pressSeen) { this.mouse.left = false; this.mouse.upPending = false; }
    this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.clicked = false;
  }

  pulse(handName, intensity = 0.5, ms = 60) {
    const h = this.hands[handName];
    if (!h || !h.source || !h.source.gamepad) return;
    const act = h.source.gamepad.hapticActuators && h.source.gamepad.hapticActuators[0];
    try {
      if (act && act.pulse) act.pulse(intensity, ms);
      else if (h.source.gamepad.vibrationActuator) h.source.gamepad.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: intensity, weakMagnitude: intensity });
    } catch (e) { /* haptics unsupported */ }
  }
  pulseBoth(i, ms) { this.pulse('left', i, ms); this.pulse('right', i, ms); }
}
