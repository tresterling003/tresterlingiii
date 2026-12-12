import * as THREE from 'three';
import { h } from './dom';
import type { Game } from '../game/game';
import { ELEMENTS } from '../data/jutsu';
import { xpToNext, MAX_LEVEL } from '../systems/stats';
import { activeQuest, stepProgressText } from '../systems/quests';
import { formatNumber } from '../core/math';
import { capacity, totalWeight } from '../systems/inventory';

const tmp = new THREE.Vector3();

interface Float {
  el: HTMLElement;
  pos: THREE.Vector3;
  t: number;
  life: number;
  vx: number;
}

const KEY_HINT = { j: ['1', '2', '3', '4', 'R'], pad: ['RB+X', 'RB+Y', 'RB+B', 'RB+A', 'RB+LB'] };

export class Hud {
  readonly root: HTMLElement;
  private g: Game;
  private hpFill: HTMLElement;
  private hpGhost: HTMLElement;
  private hpText: HTMLElement;
  private kiFill: HTMLElement;
  private xpFill: HTMLElement;
  private lvl: HTMLElement;
  private nameEl: HTMLElement;
  private monEl: HTMLElement;
  private portrait: HTMLElement;
  private buffs: HTMLElement;
  private slots: { root: HTMLElement; cd: HTMLElement; key: HTMLElement; cost: HTMLElement; glyph: HTMLElement }[] = [];
  private ultFill: HTMLElement;
  private bar: HTMLElement;
  private mapCanvas: HTMLCanvasElement;
  private mapCtx: CanvasRenderingContext2D;
  private zoneName: HTMLElement;
  private questName: HTMLElement;
  private questStep: HTMLElement;
  private bossEl: HTMLElement;
  private bossFill: HTMLElement;
  private bossGhost: HTMLElement;
  private bossName: HTMLElement;
  private targetEl: HTMLElement;
  private targetFill: HTMLElement;
  private targetName: HTMLElement;
  private comboEl: HTMLElement;
  private comboN: HTMLElement;
  private comboLabel: HTMLElement;
  private promptEl: HTMLElement;
  private toasts: HTMLElement;
  private floatLayer: HTMLElement;
  private floats: Float[] = [];
  private bars: HTMLElement[] = [];
  private tags: HTMLElement[] = [];
  private marker: HTMLElement;
  private avoid: DOMRect[] = [];
  private avoidAge = 0;
  private topEl: HTMLElement;
  private fpsEl: HTMLElement;
  private weightEl: HTMLElement;
  private ghostHp = 1;
  private ghostBoss = 1;
  private comboShown = 0;
  private comboT = 0;
  private lastHp = 0;

  constructor(parent: HTMLElement, g: Game) {
    this.g = g;
    this.root = h('div', 'hud');
    // player frame
    this.portrait = h('div', 'pf-portrait');
    this.lvl = h('div', 'pf-level', '1');
    this.nameEl = h('div', 'pf-name');
    this.monEl = h('div', 'pf-mon');
    this.hpFill = h('div', 'bar-fill hp');
    this.hpGhost = h('div', 'bar-ghost');
    this.hpText = h('div', 'bar-text');
    this.kiFill = h('div', 'bar-fill ki');
    this.xpFill = h('div', 'xp-fill');
    this.buffs = h('div', 'pf-buffs');
    this.weightEl = h('div', 'pf-weight');
    const pf = h('div', 'pframe',
      h('div', 'pf-left', this.portrait, this.lvl),
      h('div', 'pf-right',
        h('div', 'pf-top', this.nameEl, this.monEl),
        h('div', 'bar hpbar', this.hpGhost, this.hpFill, this.hpText),
        h('div', 'bar kibar', this.kiFill),
        h('div', 'xpbar', this.xpFill),
        h('div', 'pf-row', this.buffs, this.weightEl),
      ),
    );
    // jutsu bar
    this.bar = h('div', 'jbar');
    for (let i = 0; i < 5; i++) {
      const cd = h('div', 'j-cd');
      const key = h('div', 'j-key');
      const cost = h('div', 'j-cost');
      const glyph = h('div', 'j-glyph');
      const root = h('div', i === 4 ? 'jslot ult' : 'jslot', glyph, cd, cost, key);
      root.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.g.input.tap((['j1', 'j2', 'j3', 'j4', 'ult'] as const)[i]);
      });
      this.slots.push({ root, cd, key, cost, glyph });
      this.bar.append(root);
    }
    this.ultFill = h('div', 'ult-fill');
    this.slots[4].root.prepend(this.ultFill);
    // minimap + quest
    this.mapCanvas = h('canvas', { class: 'minimap', width: 180, height: 180 });
    this.mapCtx = this.mapCanvas.getContext('2d')!;
    this.zoneName = h('div', 'mm-zone');
    this.questName = h('div', 'q-name');
    this.questStep = h('div', 'q-step');
    const mm = h('div', 'mm', h('div', 'mm-wrap', this.mapCanvas, h('div', 'mm-ring')), this.zoneName);
    mm.addEventListener('click', () => this.g.openMenu('map'));
    const quest = h('div', 'qtrack', this.questName, this.questStep);
    quest.addEventListener('click', () => this.g.openMenu('quests'));
    // boss + target
    this.bossName = h('div', 'boss-name');
    this.bossFill = h('div', 'boss-fill');
    this.bossGhost = h('div', 'boss-ghost');
    this.bossEl = h('div', 'boss', this.bossName, h('div', 'boss-bar', this.bossGhost, this.bossFill));
    this.targetName = h('div', 'tg-name');
    this.targetFill = h('div', 'tg-fill');
    this.targetEl = h('div', 'target', this.targetName, h('div', 'tg-bar', this.targetFill));
    // combo
    this.comboN = h('div', 'combo-n', '0');
    this.comboLabel = h('div', 'combo-l', 'HITS');
    this.comboEl = h('div', 'combo', this.comboN, this.comboLabel);
    this.promptEl = h('div', 'prompt');
    this.promptEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.g.doInteract();
    });
    this.toasts = h('div', 'toasts');
    this.floatLayer = h('div', 'floats');
    this.marker = h('div', 'qmarker', h('div', 'qm-dia'), h('div', 'qm-dist'));
    this.fpsEl = h('div', 'fps');
    // top buttons (always clickable / tappable)
    const btn = (label: string, title: string, tab: string) => {
      const b = h('button', { class: 'topbtn', title }, label);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.g.openMenu(tab);
      });
      return b;
    };
    const top = h('div', 'topbtns', btn('☰', 'Menu (Esc / Start)', 'hub'), btn('🎒', 'Inventory (I)', 'inventory'), btn('🗺️', 'Map (M)', 'map'), btn('✦', 'Jutsu & Skills (K)', 'jutsu'));
    this.topEl = top;
    this.root.append(this.floatLayer, this.marker, pf, h('div', 'tr', mm, quest), top, this.bossEl, this.targetEl, this.comboEl, this.promptEl, this.bar, this.toasts, this.fpsEl);
    parent.append(this.root);
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? '' : 'none';
  }

  toast(text: string, kind: string) {
    const el = h('div', `toast ${kind}`, text);
    this.toasts.prepend(el);
    while (this.toasts.children.length > 5) this.toasts.lastElementChild!.remove();
    setTimeout(() => el.classList.add('out'), kind === 'info' ? 5200 : 3800);
    setTimeout(() => el.remove(), kind === 'info' ? 5800 : 4400);
  }

  floatText(pos: THREE.Vector3, text: string, cls: string) {
    if (this.floats.length > 40) {
      const f = this.floats.shift()!;
      f.el.remove();
    }
    const el = h('div', `ft ${cls}`, text);
    this.floatLayer.append(el);
    this.floats.push({ el, pos: pos.clone(), t: 0, life: cls.includes('perfect') || cls.includes('crit') ? 1.1 : 0.85, vx: (Math.random() - 0.5) * 40 });
  }

  private project(p: THREE.Vector3, out: { x: number; y: number }): boolean {
    tmp.copy(p).project(this.g.cam.cam);
    if (tmp.z > 1 || tmp.z < -1) return false;
    out.x = (tmp.x * 0.5 + 0.5) * innerWidth;
    out.y = (-tmp.y * 0.5 + 0.5) * innerHeight;
    return true;
  }

  update(dt: number) {
    const g = this.g;
    const p = g.player;
    const s = g.save;
    if (!p || !s || this.root.style.display === 'none') return;
    const dev = g.input.device;
    this.root.dataset.device = dev;
    // player frame
    const el = ELEMENTS[s.char.element];
    this.portrait.textContent = el.glyph;
    this.portrait.style.setProperty('--c', el.css);
    this.lvl.textContent = String(s.level);
    this.nameEl.textContent = s.char.name;
    this.monEl.textContent = `${formatNumber(s.mon)} 両`;
    const hpF = Math.max(0, p.hp / p.maxHp);
    if (hpF < this.ghostHp) this.ghostHp = Math.max(hpF, this.ghostHp - dt * 0.5);
    else this.ghostHp = hpF;
    this.hpFill.style.width = `${hpF * 100}%`;
    this.hpGhost.style.width = `${this.ghostHp * 100}%`;
    this.hpFill.classList.toggle('low', hpF < 0.3);
    this.hpText.textContent = `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}`;
    if (p.hp < this.lastHp - 1) this.hpFill.parentElement!.classList.remove('shake'), void this.hpFill.offsetWidth, this.hpFill.parentElement!.classList.add('shake');
    this.lastHp = p.hp;
    this.kiFill.style.width = `${(p.ki / p.maxKi) * 100}%`;
    this.xpFill.style.width = s.level >= MAX_LEVEL ? '100%' : `${(s.xp / xpToNext(s.level)) * 100}%`;
    const buffs: string[] = [];
    if (p.guardT > 0) buffs.push(`🪨${Math.ceil(p.guardT)}`);
    if (p.burn > 0) buffs.push('🔥');
    if (p.healLeft > 0) buffs.push('💚');
    if (p.meditating) buffs.push('🧘');
    if (s.bounty) buffs.push(`📜${s.bounty.progress}/${s.bounty.n}`);
    this.buffs.textContent = buffs.join(' ');
    const w = totalWeight(s.inventory), cap = capacity(s);
    this.weightEl.textContent = w > cap * 0.85 ? `⚖️ ${w.toFixed(0)}/${cap}` : '';
    this.weightEl.classList.toggle('over', w > cap);

    // jutsu bar
    for (let i = 0; i < 5; i++) {
      const j = p.jutsu[i];
      const sl = this.slots[i];
      if (!j) continue;
      const why = p.canCast(g.ctx, i);
      sl.glyph.textContent = i === 4 ? '奥' : j.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
      sl.root.style.setProperty('--c', el.css);
      sl.root.title = `${j.name}: ${j.desc}`;
      sl.root.classList.toggle('locked', why === 'locked');
      sl.root.classList.toggle('noki', why === 'ki');
      sl.root.classList.toggle('oncd', i < 4 && p.cds[i] > 0.05);
      sl.root.classList.toggle('ready', i === 4 ? why === '' : false);
      const cdF = i < 4 && j.cd > 0 ? p.cds[i] / j.cd : 0;
      sl.cd.style.setProperty('--p', String(cdF));
      sl.cd.textContent = p.cds[i] > 0.05 && i < 4 ? p.cds[i].toFixed(p.cds[i] < 1 ? 1 : 0) : why === 'locked' ? (i === 4 ? '🔒' : `Lv${j.unlock}`) : '';
      sl.key.textContent = dev === 'pad' ? KEY_HINT.pad[i] : dev === 'touch' ? '' : KEY_HINT.j[i];
      sl.cost.textContent = i < 4 ? String(j.cost) : '';
    }
    this.ultFill.style.height = `${s.ultUnlocked ? p.ult : 0}%`;

    // quest tracker
    const q = activeQuest(s);
    this.questName.textContent = q ? `${q.chapter} · ${q.name}` : 'All quests complete';
    this.questStep.textContent = q ? stepProgressText(s) : 'Explore, find Spirit Shards and take bounties.';
    this.zoneName.textContent = g.zone ? `${g.zone.name}${g.night ? ' ☾' : ''}` : '';
    this.drawMinimap();

    // boss bar
    const b = g.boss;
    if (b && b.aggro && !b.dead) {
      this.bossEl.classList.add('on');
      this.bossName.innerHTML = `<b>${b.boss!.name}</b> <span>${b.boss!.title} · Lv ${b.level}</span>`;
      const f = Math.max(0, b.hp / b.maxHp);
      if (f < this.ghostBoss) this.ghostBoss = Math.max(f, this.ghostBoss - dt * 0.25);
      else this.ghostBoss = f;
      this.bossFill.style.width = `${f * 100}%`;
      this.bossGhost.style.width = `${this.ghostBoss * 100}%`;
      this.bossEl.classList.toggle('enraged', b.enraged);
    } else this.bossEl.classList.remove('on');
    // target frame
    const t = p.lock ?? p.soft;
    if (t && !t.dead && t !== b && t.def.ai !== 'ally') {
      this.targetEl.classList.add('on');
      this.targetEl.classList.toggle('locked', !!p.lock);
      this.targetName.textContent = `${p.lock ? '◎ ' : ''}${t.name} · Lv ${t.level}`;
      this.targetFill.style.width = `${Math.max(0, t.hp / t.maxHp) * 100}%`;
    } else this.targetEl.classList.remove('on');

    // combo
    if (p.combo >= 2) {
      if (p.combo !== this.comboShown) {
        this.comboShown = p.combo;
        this.comboN.textContent = String(p.combo);
        this.comboEl.classList.remove('pop');
        void this.comboEl.offsetWidth;
        this.comboEl.classList.add('pop');
        this.comboLabel.textContent = p.combo >= 50 ? 'UNSTOPPABLE!' : p.combo >= 30 ? 'LEGENDARY!' : p.combo >= 20 ? 'AMAZING!' : p.combo >= 10 ? 'GREAT!' : 'HITS';
      }
      this.comboT = 1;
    } else if (this.comboT > 0) this.comboT -= dt * 2;
    this.comboEl.style.opacity = String(Math.max(0, Math.min(1, this.comboT)));

    // interact prompt
    const it = g.interact;
    if (it && it.kind !== 'shard' && g.state === 'play') {
      const key = dev === 'pad' ? '<i class="pb up">▲</i>' : dev === 'touch' ? '<i class="pb tap">TAP</i>' : '<i class="kb">E</i>';
      this.promptEl.innerHTML = `${key} ${it.label}`;
      this.promptEl.classList.add('on');
    } else this.promptEl.classList.remove('on');

    this.updateWorldOverlays(dt);
    this.fpsEl.style.display = g.settings.showFps ? '' : 'none';
    if (g.settings.showFps) this.fpsEl.textContent = `${g.fps} fps`;
  }

  private drawMinimap() {
    const g = this.g;
    const z = g.zone;
    const p = g.player!;
    if (!z) return;
    const c = this.mapCtx;
    const S = 180;
    const range = 70; // metres from centre to edge
    const scale = S / 2 / range;
    const camYaw = g.cam.yaw;
    c.save();
    c.clearRect(0, 0, S, S);
    c.beginPath();
    c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#0d1018';
    c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    // rotate so that camera-forward is up
    c.rotate(camYaw - Math.PI);
    const ms = z.mapScale;
    const img = z.map;
    const k = img.width / ms; // pixels per metre in the image
    const sx = (p.pos.x + ms / 2) * k, sy = (p.pos.z + ms / 2) * k;
    const srcR = range * k;
    c.globalAlpha = 0.92;
    c.drawImage(img, sx - srcR, sy - srcR, srcR * 2, srcR * 2, -S / 2, -S / 2, S, S);
    c.globalAlpha = 1;
    const dot = (x: number, zz: number, col: string, r: number) => {
      const dx = (x - p.pos.x) * scale, dy = (zz - p.pos.z) * scale;
      if (dx * dx + dy * dy > (S / 2 - 4) ** 2) return;
      c.fillStyle = col;
      c.beginPath();
      c.arc(dx, dy, r, 0, Math.PI * 2);
      c.fill();
    };
    for (const it of z.interactables) {
      if (it.kind === 'travel') dot(it.pos.x, it.pos.z, '#b9a0ff', 4);
      else if (it.kind === 'forge' || it.kind === 'market') dot(it.pos.x, it.pos.z, '#ffd23f', 3.5);
      else if (it.kind === 'shard' && !g.save.shards.includes(it.id)) dot(it.pos.x, it.pos.z, '#7fd8ff', 2);
    }
    for (const n of g.npcs) dot(n.pos.x, n.pos.z, n.marker === '!' || n.marker === '?' ? '#ffd23f' : '#9fe0a0', n.marker === '!' || n.marker === '?' ? 4 : 2.5);
    for (const e of g.enemies) if (!e.dead) dot(e.pos.x, e.pos.z, e.team === 'player' ? '#5ab8ff' : e.boss ? '#ff2a4a' : e.aggro ? '#ff6a6a' : '#c05050', e.boss ? 5 : 2.5);
    // quest target
    const qt = g.questTarget();
    if (qt) {
      let dx = (qt.x - p.pos.x) * scale, dy = (qt.z - p.pos.z) * scale;
      const d = Math.hypot(dx, dy);
      const maxR = S / 2 - 10;
      if (d > maxR) {
        dx *= maxR / d;
        dy *= maxR / d;
      }
      c.fillStyle = '#ffd23f';
      c.strokeStyle = '#000';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(dx, dy - 6);
      c.lineTo(dx + 5, dy);
      c.lineTo(dx, dy + 6);
      c.lineTo(dx - 5, dy);
      c.closePath();
      c.stroke();
      c.fill();
    }
    c.restore();
    // player arrow (always pointing up relative to camera, rotated by facing)
    c.save();
    c.translate(S / 2, S / 2);
    c.rotate(-(p.yaw - (camYaw - Math.PI)) + Math.PI);
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#000';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -8);
    c.lineTo(6, 6);
    c.lineTo(0, 3);
    c.lineTo(-6, 6);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }

  private updateWorldOverlays(dt: number) {
    const g = this.g;
    const p = g.player!;
    const scr = { x: 0, y: 0 };
    // floating combat text
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) {
        f.el.remove();
        this.floats.splice(i, 1);
        continue;
      }
      if (this.project(f.pos, scr)) {
        const rise = 60 * (1 - (1 - k) * (1 - k));
        const sc = k < 0.12 ? 0.6 + (k / 0.12) * 0.7 : 1.3 - Math.min(0.3, (k - 0.12) * 1.2);
        f.el.style.transform = `translate3d(${scr.x + f.vx * k}px, ${scr.y - rise}px, 0) translate(-50%, -50%) scale(${sc})`;
        f.el.style.opacity = String(k > 0.7 ? (1 - k) / 0.3 : 1);
        f.el.style.display = '';
      } else f.el.style.display = 'none';
    }
    // enemy health bars
    let bi = 0;
    const lockId = p.lock?.id;
    for (const e of g.enemies) {
      if (e.dead || e.boss || e.culled || !e.model.root.visible) continue;
      const d2 = e.pos.distanceToSquared(p.pos);
      const show = (e.aggro || e.hp < e.maxHp || e.id === lockId) && d2 < 30 * 30 && e.def.ai !== 'ally';
      if (!show) continue;
      tmp.set(e.pos.x, e.pos.y + e.height + 0.45, e.pos.z);
      if (!this.project(tmp, scr)) continue;
      let el = this.bars[bi];
      if (!el) {
        el = h('div', 'ebar', h('div', 'eb-name'), h('div', 'eb-track', h('div', 'eb-fill')));
        this.floatLayer.append(el);
        this.bars.push(el);
      }
      bi++;
      el.style.display = '';
      el.style.transform = `translate3d(${scr.x}px, ${scr.y}px, 0) translate(-50%, -100%)`;
      (el.firstChild as HTMLElement).textContent = `${e.level}  ${e.name}`;
      ((el.lastChild as HTMLElement).firstChild as HTMLElement).style.width = `${Math.max(0, e.hp / e.maxHp) * 100}%`;
      el.classList.toggle('locked', e.id === lockId);
      el.classList.toggle('lvlhigh', e.level >= g.save.level + 3);
    }
    for (let i = bi; i < this.bars.length; i++) this.bars[i].style.display = 'none';
    // NPC name tags + quest markers
    let ti = 0;
    for (const n of g.npcs) {
      const d2 = n.pos.distanceToSquared(p.pos);
      if (d2 > 28 * 28 && !n.marker) continue;
      if (d2 > 70 * 70) continue;
      tmp.set(n.pos.x, n.pos.y + 2.25, n.pos.z);
      if (!this.project(tmp, scr)) continue;
      let el = this.tags[ti];
      if (!el) {
        el = h('div', 'ntag', h('div', 'nt-mark'), h('div', 'nt-name'), h('div', 'nt-title'));
        this.floatLayer.append(el);
        this.tags.push(el);
      }
      ti++;
      el.style.display = '';
      el.style.transform = `translate3d(${scr.x}px, ${scr.y}px, 0) translate(-50%, -100%)`;
      const [mk, nm, tt] = el.children as unknown as HTMLElement[];
      mk.textContent = n.marker;
      mk.className = `nt-mark m${n.marker === '!' ? 'q' : n.marker === '?' ? 't' : 's'}`;
      nm.textContent = d2 < 28 * 28 ? n.def.name : '';
      tt.textContent = d2 < 14 * 14 ? n.def.title : '';
    }
    for (let i = ti; i < this.tags.length; i++) this.tags[i].style.display = 'none';
    // quest marker in the world
    const qt = g.questTarget();
    if (qt && g.state === 'play') {
      tmp.set(qt.x, qt.y + 3, qt.z);
      const dist = Math.hypot(qt.x - p.pos.x, qt.z - p.pos.z);
      const vis = this.project(tmp, scr) && dist > 6;
      if (vis) {
        let x = Math.max(30, Math.min(innerWidth - 30, scr.x));
        let y = Math.max(60, Math.min(innerHeight - 90, scr.y));
        // keep clear of the minimap / quest tracker in the top-right corner
        if (x > innerWidth - 300) y = Math.max(y, 270);
        // step out of the menu buttons and (on touch screens) the button cluster, the shortest way
        if (--this.avoidAge <= 0) {
          this.avoidAge = 30;
          const touch = document.body.classList.contains('is-touch');
          this.avoid = [this.topEl.getBoundingClientRect(), touch ? document.querySelector('.t-cluster')?.getBoundingClientRect() : undefined].filter((r): r is DOMRect => !!r && r.width > 0);
        }
        for (const r of this.avoid) {
          const m = 30;
          if (x <= r.left - m || x >= r.right + m || y <= r.top - m || y >= r.bottom + m) continue;
          let bx = 0, by = 0, best = Infinity;
          for (const [dx, dy] of [[r.left - m - x, 0], [r.right + m - x, 0], [0, r.top - m - y], [0, r.bottom + m - y]]) {
            if (x + dx < 30 || x + dx > innerWidth - 30 || y + dy < 40 || y + dy > innerHeight - 40) continue;
            if (Math.abs(dx) + Math.abs(dy) < best) { best = Math.abs(dx) + Math.abs(dy); bx = dx; by = dy; }
          }
          x += bx;
          y += by;
        }
        this.marker.style.display = '';
        this.marker.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
        (this.marker.lastChild as HTMLElement).textContent = `${Math.round(dist)}m`;
      } else this.marker.style.display = 'none';
    } else this.marker.style.display = 'none';
  }
}
