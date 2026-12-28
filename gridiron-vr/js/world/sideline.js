// Teammates and opponents standing on the sidelines, plus coaches. They celebrate
// your touchdowns. Animated at a reduced rate to save CPU.
import { animPose } from '../actors/humanoid.js';
import { FIELD } from '../core/util.js';
import { uniformColors, PASTE_MODEL_LOOK, modelLook } from '../game/data.js';

export class Sideline {
  constructor(humanoids) {
    this.h = humanoids;
    this.people = [];
    this.t = 0; this.acc = 0;
    this.cel = [0, 0];
  }

  setTeams(userTeam, oppTeam, skins) {
    for (const p of this.people) this.h.free(p.slot);
    this.people = [];
    // your team stands on the +X sideline (where the match puts you between drives)
    const sides = [{ team: userTeam, x: FIELD.halfWidth + 9.5, face: -Math.PI / 2 }, { team: oppTeam, x: -(FIELD.halfWidth + 9.5), face: Math.PI / 2 }];
    sides.forEach((s, si) => {
      for (let i = 0; i < 13; i++) {
        const slot = this.h.alloc(this);
        if (slot < 0) return;
        const coach = i === 0;
        const z = -17 + i * 2.9 + (Math.random() - 0.5) * 0.8;
        const x = s.x + (Math.random() - 0.5) * 2.2 + (coach ? Math.sign(s.x) * -3 : 0);
        this.h.setColors(slot, coach
          ? { jersey: s.team.primary, trim: s.team.secondary, helmet: 0x222222, pants: 0x2b2b2b, socks: 0x111111, cleats: 0x111111, skin: skins[i % skins.length], gloves: skins[i % skins.length], sleeve: s.team.primary, number: -1, coach: true }
          : { ...uniformColors(s.team), skin: skins[(i * 7) % skins.length], gloves: 0xf0f0f0, number: 1 + ((i * 37 + si * 11) % 98), visor: i % 3 === 0, towel: i % 4 === 1,
            ...(PASTE_MODEL_LOOK ? modelLook(s.team, skins[(i * 7) % skins.length]) : {}) });
        const r = Math.random();
        this.people.push({ slot, side: si, x, z, yaw: s.face + (Math.random() - 0.5) * 0.6, phase: Math.random() * 10, mode: coach ? 'coach' : r < 0.3 ? 'handsOnHips' : 'idle', pose: {}, coach, id: i * 7 + si * 3 });
      }
    });
  }

  celebrate(side, seconds) { this.cel[side] = seconds; }

  // a bench answers someone (sideline trash talk): they turn to (x, z) and get loud; frac = how many
  react(side, seconds, x, z, frac = 1) {
    for (const p of this.people) {
      if (p.side !== side || Math.random() > frac) continue;
      p.react = seconds * (0.8 + Math.random() * 0.4);
      p.reactYaw = Math.atan2(x - p.x, z - p.z);
    }
  }

  // look: the ball position, so the benches follow the play
  update(dt, look) {
    this.t += dt;
    this.cel[0] = Math.max(0, this.cel[0] - dt); this.cel[1] = Math.max(0, this.cel[1] - dt);
    this.acc += dt;
    if (this.acc < 1 / 30) return;
    const step = this.acc;
    this.acc = 0;
    for (const p of this.people) {
      const cel = this.cel[p.side] > 0;
      let mode = cel ? (p.coach ? 'clap' : 'celebrate') : p.mode, yaw = p.yaw;
      if (p.react > 0) {
        p.react -= step;
        // turn to whoever is talking; players get loud, coaches put their hands on their hips
        yaw = p.reactYaw; mode = p.coach ? 'handsOnHips' : 'celebrate';
      }
      const a = p.a || (p.a = { x: 0.5, z: 0.5, yaw: 0.5, speed: 0, mode: '', t: 0.5, dt: 0.5, id: 0, look: null });
      a.x = p.x; a.z = p.z; a.yaw = yaw; a.mode = mode; a.t = this.t + p.phase; a.dt = step; a.id = p.id; a.look = look;
      this.h.setPose(p.slot, animPose(a, p.pose));
    }
  }
}
