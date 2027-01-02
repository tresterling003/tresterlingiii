// Keeps the game smooth on whatever runs it. On the Auto graphics setting it watches the frame
// rate and, when frames keep arriving too slowly, turns the costliest effects down one step at a
// time: screen-space shading first, then resolution and extras, finally a lighter profile. It
// never steps back up during a session, so the picture doesn't pump up and down.
import { GFX } from './gfx.js';

const LOWER = { high: 'quest', quest: 'low' };

export class PerfGovernor {
  constructor(app) {
    this.app = app;
    this.done = []; // steps taken, in order (shown by ?perf=1 and window.__perf)
    this.reset(5);
  }

  // Start a fresh measurement, ignoring the next `wait` seconds (loading, a world rebuild).
  reset(wait = 3) { this.acc = 0; this.n = 0; this.worst = 0; this.bad = 0; this.wait = wait; }

  get active() {
    const app = this.app;
    return app.settings.quality === 'auto' && !new URLSearchParams(location.search).get('q');
  }

  // frame: seconds since the previous frame, as the display delivered it
  tick(frame, xr) {
    if (!this.active || !(frame > 0)) return;
    if (frame > 1 || document.hidden) { this.reset(1); return; } // a pause or a tab switch, not slowness
    if (this.wait > 0) { this.wait -= frame; return; }
    this.acc += Math.min(frame, 0.25); this.n++;
    if (this.acc < 1.5) return;
    const fps = this.n / this.acc;
    this.acc = 0; this.n = 0;
    const s = xr && this.app.renderer.xr.getSession && this.app.renderer.xr.getSession();
    const rate = (s && s.frameRate) || 72;
    const target = xr ? rate * 0.86 : 48;
    this.fps = Math.round(fps);
    if (fps >= target) { this.bad = 0; return; }
    // two slow windows in a row (4 s) before acting; at once when it's really struggling
    if (++this.bad < 2 && fps > target * 0.6) return;
    this.bad = 0;
    if (this.stepDown(xr)) this.wait = fps > target * 0.6 ? 3 : 1;
  }

  // The next thing to turn down; false when nothing is left.
  stepDown(xr) {
    const app = this.app, r = app.renderer, post = app.post, H = [app.humanoids, app.sideHumanoids].filter(Boolean);
    const steps = [
      ['ambient occlusion', () => !xr && post && post.aoOn, () => post.setAO(false)],
      ['sun shafts', () => !xr && post && post.raysOn, () => { post.raysOn = false; }],
      ['player self-shadows', () => H.some((h) => !h.selfShOff), () => H.forEach((h) => h.limitSelfShadow(true))],
      ['resolution', () => !xr && r.getPixelRatio() > 0.85, () => { app.perfPR = Math.max(0.75, r.getPixelRatio() * 0.8); r.setPixelRatio(app.perfPR); if (app.post) app.post.setSize(innerWidth, innerHeight, app.perfPR); }],
      ['bloom', () => !xr && post && post.bloom.enabled, () => { post.bloom.enabled = false; }],
      ['foveation', () => xr && !this.fov && (app.gfx.foveation ?? 0) < 1, () => { this.fov = true; r.xr.setFoveation(1); }],
      ['detailed players', () => H.some((h) => (h.nearScale ?? 1) > 0.5), () => H.forEach((h) => { h.nearScale = 0.5; })],
      ['post-processing', () => !xr && !!app.post, () => { app.perfNoPost = true; app.post.dispose(); app.post = null; }],
      ['resolution', () => !xr && r.getPixelRatio() > 0.85, () => { app.perfPR = Math.max(0.75, r.getPixelRatio() * 0.8); r.setPixelRatio(app.perfPR); }],
      ['lighter profile', () => !!LOWER[app.gfx.name], () => { app.perfProfile = LOWER[app.gfx.name]; app.applyGfx(GFX[app.perfProfile]); }],
    ];
    for (const [name, ok, run] of steps) {
      if (!ok()) continue;
      run();
      this.done.push(name);
      window.__perf = { fps: this.fps, steps: this.done.slice() };
      if (!this.toasted && app.hud) { this.toasted = true; app.hud.toast('SMOOTHER GRAPHICS', 'Tuned for this device', '#38d996', 1.6); }
      return true;
    }
    return false;
  }
}
