// How each room is played. common runs first, then a save and reload, then one route.
export const PLAYS = {
  western: {
    async common(x) {
      await x.use('cellDoor'); x.check(!(await x.has('open:cell')), 'cell starts locked'); await x.use('hookLook');
      await x.take('slat', false); await x.use('hook'); await x.did('keys.drop'); await x.step(1); await x.snap('keys'); await x.press('KeyG');
      await x.take('cellkeys', false); await x.use('cellLock'); await x.did('cell.unlock'); await x.press('KeyG'); await x.step(1.5); await x.snap('free');
      await x.take('strip', false); await x.step(0.5); await x.snap('tape'); await x.press('KeyG');
      const W = ['BCDHMPST', 'AEHILORU', 'AEIOULRN', 'DEKNPSTW'], at = [3, 6, 0, 4]; for (let i = 0; i < 4; i++) await x.use('wheel' + i, (W[i].indexOf('CROW'[i]) - at[i] + 8) % 8); await x.did('box.open'); await x.step(1.5); await x.snap('box');
      await x.take('crank'); await x.take('page'); await x.hold('crank'); await x.use('clockHole'); await x.did('clock.wind'); await x.stow(); await x.step(1.5); await x.snap('clock');
      await x.take('doorkey'); await x.take('bag');
      const K = ['moon', 'cactus', 'horseshoe', 'skull', 'star'], want = ['star', 'skull', 'cactus'], b0 = [4, 0, 3]; for (let i = 0; i < 3; i++) await x.use('brand' + i, (K.indexOf(want[i]) - b0[i] + 5) % 5);
      if (!(await x.done('rack.open'))) await x.use('brand0', 5); await x.did('rack.open'); await x.step(1.5); await x.snap('rack');
    },
    async outlaw(x) {
    await x.use('front'); await x.step(6.5); x.check(/church bell/.test(await x.E(() => document.body.innerText)), 'the deputy lets slip what the church bell does'); await x.E(() => { __game.idleT = 149.9; __game.hud.clearCaptions(); }); await x.step(0.6); x.check(/Stuck\?/.test(await x.E(() => document.body.innerText)), 'after a long time without progress the game offers a hint');
      await x.egg('tooth'); await x.egg('cards', async () => { await x.use('poster'); await x.step(1); });
      await x.take('revolver', false); await x.step(0.5); for (const bx of [-2.4, -2.05, -1.7]) { await x.aim([bx, 1.86, 2.48], [-0.75, 1.2]); await x.click(); await x.step(0.5); } await x.step(1); await x.stow(); await x.egg('silver');
      await x.hold('revolver'); await x.aim([-2.1, 4.25, -16], [-1.4, -1.6]); await x.snap('aim'); await x.click(); await x.did('bell.shoot'); await x.step(6); await x.stow();
      await x.hold('doorkey'); await x.use('frontLock'); await x.did('door.unlock'); await x.stow(); await x.step(1.5); await x.snap('open'); await x.walk(1.2, -2.0, 1.2, -4, 1);
    },
    async honest(x) {
      const r = await x.face('telegraphKey'); x.check(r.ok, 'can reach the telegraph'); for (const c of '...---...') { await x.down(); await x.step(c === '-' ? 0.5 : 0.1); await x.up(); await x.step(0.2); } await x.did('wire.sos'); await x.step(10); await x.snap('marshal');
      for (const i of ['page', 'bag']) { await x.hold(i); await x.use('hatch'); await x.did('proof.' + i); await x.step(9); } await x.walk(1.2, -2.0, 1.2, -4, 1);
    },
  },
};
PLAYS.tech = {
  async common(x) {
    await x.use('locker'); await x.use('exit'); await x.take('red'); await x.take('yellow'); await x.use('labDrawer'); await x.step(1); await x.take('blue');
    await x.hold('red'); await x.use('port1'); x.check(!(await x.has('in:red')), 'wrong port refuses'); for (const [c, p] of [['red', 3], ['yellow', 0], ['blue', 4]]) { await x.hold(c); await x.use('port' + p); await x.did('plug.' + c); } await x.did('power.on'); await x.step(6); await x.snap('power');
    await x.use('tile0'); await x.use('confirm'); x.check(!(await x.has('open:locker')), 'a toaster is not human'); await x.step(0.5); for (const t of [1, 3, 5, 8]) await x.use('tile' + t); await x.snap('captcha'); await x.use('confirm'); await x.did('captcha.pass'); await x.step(1.5); await x.snap('locker');
    await x.take('mirror', false); await x.use('stand2'); await x.did('mirror.place');
    for (const [i, n] of [[0, 3], [1, 5], [2, 2]]) { await x.use('turn' + i, 8 - n); await x.step(1); if (i === 1) await x.snap('laser'); } await x.did('laser.align'); await x.step(2); await x.snap('core');
  },
  async dark(x) {
    for (const i of [0, 1, 2]) { await x.use('core' + i); await x.did('core.' + i); await x.press('KeyG'); await x.step(3); } await x.did('shut.down'); await x.step(9); await x.snap('dark'); await x.walk(2.0, 2.3, 2.0, 4, 1.2);
  },
  async free(x) {
    await x.egg('duck'); await x.egg('floppy'); await x.egg('pad');
    await x.take('badge', false); await x.step(0.5); await x.snap('badge'); await x.use('uplink'); await x.did('badge.use'); await x.stow(); await x.use('waveHeight', 4); await x.use('waveSpeed', 4); await x.did('wave.match'); await x.step(1); await x.snap('wave'); await x.use('send'); await x.did('upload'); await x.step(9); await x.walk(2.0, 2.3, 2.0, 4, 1.2);
  },
};
PLAYS.funhouse = {
  async common(x) {
    await x.use('fake'); await x.step(1.5); await x.snap('fake');
    await x.use('red', 8); await x.step(4); x.check(!(await x.has('won:1')), 'eight presses is one too many'); await x.use('red', 7); await x.step(4); await x.did('button.seven'); await x.take('t1'); await x.snap('button');
    for (let i = 0; i < 3; i++) { await x.use('ball' + i); await x.aim([-3.9, 1.62, -1.0], [-1.95, -0.35]); await x.click(); await x.step(1.6); if (!i) await x.snap('toss'); } await x.did('toss.three'); await x.take('t2');
    await x.use('musicbox'); await x.step(4); await x.use('pipe0'); await x.use('pipe1'); x.check(!(await x.has('won:3')), 'a wrong note does nothing'); for (const i of [0, 2, 4, 3, 1]) await x.use('pipe' + i); await x.did('tune.play'); await x.step(1); await x.snap('organ'); await x.take('t3');
  },
  async shop(x) {
    for (const n of [1, 2, 3]) { await x.hold('t' + n); await x.use('slot'); await x.did('pay.t' + n); } await x.did('gate.open'); await x.step(2); await x.snap('gate'); await x.walk(-1.75, 2.3, -1.75, 5, 1.6);
  },
  async slide(x) {
    await x.egg('golden', async () => { if (await x.E(() => Math.abs(__game.find('fake').value) < 0.7)) await x.use('fake'); await x.step(1.5); await x.snap('exit'); await x.use('brick'); await x.step(1); await x.snap('brick'); }); await x.egg('whoopee'); await x.egg('gnome');
    await x.take('cat', false); await x.use('scale'); await x.step(0.5); await x.take('cat', false); x.check(!(await x.has('won:4')), 'one serious cat is not funny enough'); await x.press('KeyG'); await x.step(1);
    for (const i of ['elephant', 'cake', 'bananas']) { await x.take(i, false); await x.use('scale'); await x.step(0.4); } await x.did('scale.balance'); await x.step(2); await x.snap('scale');
    await x.take('nose', false); await x.use('face'); await x.did('nose.place'); await x.step(2); await x.snap('nose'); await x.take('cake', false); await x.aim([-0.35, 1.85, -2.6], [-0.35, -0.9]); await x.click(); await x.step(1.4); await x.did('pie.throw'); await x.snap('cake'); await x.step(2); await x.walk(1.85, -2.4, 1.85, -5, 1.6);
  },
};
const TRAIN_IN = async x => { await x.use('cab'); await x.use('rear'); await x.use('intercom'); await x.did('call.answer'); for (const k of '1111') await x.use('key' + k); x.check(!(await x.has('open:cab')), 'a wrong code is refused'); await x.step(1); for (const k of '3851') await x.use('key' + k); await x.did('cab.open'); await x.step(1.5); await x.snap('cab'); };
PLAYS.train = {
  async common(x) { await TRAIN_IN(x); await x.take('pliers'); await x.take('wrench'); await x.snap('tools'); },
  async brake(x) {
    const t = () => x.E(() => __game.used); await x.hold('pliers'); const before = await t(); await x.use('wire1'); x.check(await t() > before + 40, 'the wrong wire costs time'); await x.use('wire3'); await x.did('wire.cut'); await x.snap('wires'); await x.stow();
    // Let the clock run out: medium gives one more chance.
    await x.E(() => { __game.used = 598.5; }); await x.step(2.5); x.check(await x.E(() => __game.phase === 'play' && __game.rewinds === 1 && __game.left > 150), 'the clock ran out and was wound back once'); await x.step(1); await x.snap('conductor');
    await x.use('glassLook'); await x.take('extinguisher', false); await x.use('glass'); await x.did('glass.break'); await x.stow(); await x.step(0.5); await x.snap('glass'); await x.take('handle', false); await x.use('brakeSocket'); await x.did('handle.fit'); await x.use('brake'); await x.step(1.5); await x.did('brake.pull'); await x.step(3); await x.walk(0, 0.1, 3, 0.1, 0.01); await x.snap('stopping'); await x.step(6); await x.walk(0, 0.1, 3, 0.1, 0.05); await x.snap('platform'); await x.walk(0, 0.1, 3, 0.1, 1.6);
  },
  async ghost(x) {
    await x.egg('rat'); await x.egg('token'); await x.egg('letter', async () => { await x.use('suitcase'); await x.step(1.5); await x.snap('suitcase'); });
    await x.hold('wrench'); await x.use('rearBolt'); await x.did('rear.open'); await x.step(2.5); await x.snap('rear'); await x.stow(); await x.use('pin'); await x.step(0.5); x.check(!(await x.has('loose')), 'the pin holds while the air is on'); await x.use('valve', 3); await x.did('hose.shut'); await x.snap('deck'); await x.use('pin'); await x.step(1.5); await x.did('pin.pull'); await x.snap('loose'); await x.step(8); await x.walk(0, 0.1, 3, 0.1, 0.05); await x.snap('hollow'); await x.walk(0, 0.1, 3, 0.1, 1.6);
  },
};
PLAYS.ward = {
  async common(x) {
    const M = () => x.E(() => { const m = __game.matron; return { v: m.visible, x: m.position.x, z: m.position.z, c: __game.catches }; });
    await x.use('wardDoor'); await x.use('coldDoor'); await x.use('liftButton'); await x.take('torch'); await x.step(7); const a = await M(); x.check(a.v, 'the night nurse appears');
    if (!x.vr) { // Watched, she stands still. Unwatched, she comes.
    await x.E(() => { const d = __game.desktop, m = __game.matron.position; __game.grace = 0; d.pos.set(-1.2, 0, 0.9); d.yaw = Math.atan2(-(m.x + 1.2), -(m.z - 0.9)); d.pitch = 0; }); await x.step(3); const b = await M(); x.check(Math.hypot(b.x - a.x, b.z - a.z) < 0.02 || b.v, 'in place'); const b2 = await M(); await x.step(3); const b3 = await M(); x.check(Math.hypot(b3.x - b2.x, b3.z - b2.z) < 0.001, 'she never moves while you look at her'); await x.snap('nurse'); await x.E(() => { const g = __game, m = g.matron.position; g.far = [m.x, m.z]; m.set(-0.2, 0, 0.3); g.matron.rotation.y = Math.atan2(-1.2 + 0.2, 0.9 - 0.3); g.desktop.yaw = Math.atan2(-(m.x + 1.2), -(m.z - 0.9)); }); await x.step(0.3); await x.snap('close'); await x.E(() => { const g = __game; g.matron.position.set(g.far[0], 0, g.far[1]); });
    await x.E(() => { __game.desktop.yaw += Math.PI; }); await x.step(1.2); const w = await M(); x.check(Math.hypot(w.x - b3.x, w.z - b3.z) < 0.01, 'after a long stare she waits a moment'); await x.step(3.8); const c = await M(); x.check(c.c > w.c || Math.hypot(c.x - b3.x, c.z - b3.z) > 0.5, 'she walks when you look away'); await x.E(() => { __game.desktop.yaw -= Math.PI; }); await x.step(0.2); await x.E(() => { const g = __game, d = g.desktop.pos, m = g.matron.position; g.desktop.yaw = Math.atan2(-(m.x - d.x), -(m.z - d.z)); }); await x.step(0.3); await x.snap('closer');
    // A flicker of the lights may put her in front of the player, so the player keeps turning away.
    for (let i = 0; i < 50 && !(await M()).c; i++) { await x.E(() => { const g = __game, d = g.desktop, m = g.matron.position; d.yaw = Math.atan2(-(m.x - d.pos.x), -(m.z - d.pos.z)) + Math.PI; }); await x.step(0.5); } await x.step(0.5); const d = await M(); x.check(d.c === 1, 'and in the end she catches you'); x.check(await x.E(() => __game.ix.items.get('torch').slot >= 0 && Math.abs(__game.pos.x + 1.45) < 0.1 && __game.phase === 'play'), 'back to bed, nothing lost'); await x.step(1); await x.snap('bed');
    }
    await x.E(() => { __game.grace = 1e9; });
    await x.take('film1', false); await x.snap('film'); await x.use('clip'); await x.did('hang.film1'); await x.take('film2', false); await x.use('clip'); await x.did('xray.read'); await x.step(1); await x.snap('lightbox');
  },
  async lift(x) {
    await x.E(() => { __game.grace = 1e9; }); for (const k of '111') await x.use('pad' + k); x.check(!(await x.has('open:morgue')), 'a wrong code is refused'); await x.step(1); for (const k of '358') await x.use('pad' + k); await x.did('morgue.open'); await x.step(2); await x.snap('cold'); await x.use('slab3'); await x.step(1.5); await x.did('slab.open'); await x.snap('slab'); await x.take('fuse', false); await x.use('fusebox'); await x.did('fuse.place'); await x.use('liftButton'); await x.did('lift.call'); await x.step(7); x.check(!(await x.E(() => __game.liftGo)), 'the lift takes its time'); await x.step(5); await x.snap('lift'); await x.walk(3.0, 0.8, 5, 0.8, 1.2);
  },
  async dawn(x) {
    await x.E(() => { __game.grace = 1e9; }); await x.egg('watch'); await x.snap('statue'); await x.egg('getwell'); for (const k of '358') await x.use('pad' + k); await x.step(2); await x.egg('mask', async () => { await x.use('slab1'); await x.step(1.5); await x.snap('mask'); });
    await x.use('med0'); x.check(await x.E(() => __game.taken.length === 0), 'wrong medicine is refused'); for (const i of [2, 0, 1, 3]) await x.use('med' + i); await x.did('meds.give'); await x.step(1.5); await x.take('card', false); await x.snap('card'); await x.use('punch'); await x.did('card.punch'); await x.step(2); await x.E(() => { const g = __game, d = g.desktop; d.pos.set(-1.3, 0, -0.9); const m = g.matron.position; d.yaw = Math.atan2(-(m.x + 1.3), -(m.z + 0.9)); d.pitch = 0; }); await x.step(0.1); await x.snap('rest'); await x.step(9); await x.use('wardDoor'); await x.step(3); await x.walk(0, 2.4, 0, 6, 0.05); await x.snap('morning'); await x.walk(0, 2.4, 0, 6, 2.2);
  },
};

// The hotel outside Room 614. The porter is kept deaf here so that every step can be checked; tools/porter.mjs is about him.
const deaf = x => x.E(() => { Object.defineProperty(__game, 'grace', { get: () => 1e6, set() {}, configurable: true }); /* he would get his hearing back when he appears */ }), wheel = async (x, id, n) => { for (let i = 0; i < n; i++) { await x.use(id); await x.step(0.1); } };
const ride = async (x, from, to) => { await deaf(x); await x.use(`go${from}.${to}`); await x.step(6.4); x.check(await x.E(f => __game.floor === f && __game.riding < 0 && Math.abs(__game.mover(`lift${f}a`).value) > 0.4, to), `the lift goes to floor ${to} and its doors open`); await deaf(x); };
PLAYS.hotel = {
  async common(x) {
    await deaf(x); await x.step(6); await x.snap('hall'); await x.use('rules'); await x.use('door614'); await x.use('photo611'); await x.take('postcard', false); await x.press('KeyG');
    const r = await x.face('wardrobe'); x.check(r.ok, 'can reach the wardrobe'); await x.click(); await x.step(2.5); if (!(await x.done('wardrobe.push'))) { await x.E(() => { __game.mover('wardrobe').goal = 1.2; }); await x.step(2); } await x.did('wardrobe.push'); await x.step(1.5); x.check(await x.E(() => walkable()(-1.6, -2.6)), 'the hole behind the wardrobe can be walked through'); await x.snap('hole');
    await x.take('notebook', false); await x.press('KeyG'); await x.use('case'); x.check(!(await x.has('open:case')), 'the case starts locked'); await x.use('birds'); await x.did('birds.look');
    for (const [i, n] of [4, 1, 7].entries()) await wheel(x, 'dial' + i, n); await x.did('case.open'); await x.step(1.5); await x.snap('case'); await x.take('handle'); await x.take('ticket');
    await x.use('closet'); await x.step(1.5); await x.use('maids'); await x.hold('handle'); await x.use('panel6'); await x.did('handle.place'); await x.step(4); await ride(x, 0, 1); await x.snap('lobby');
    await x.use('go1.2'); await x.step(1); x.check(await x.E(() => __game.floor === 1), 'the basement button is dead without the key'); await x.use('register'); await x.use('jack.zero'); await x.step(1); await x.snap('exchange');
  },
  async key(x) {
    await x.use('jack.zero'); // the page was closed in the middle of the call, so ring him again
    for (let i = 0; i < 60 && !(await x.done('call.talk')); i++) await x.step(1); await x.did('call.talk'); await x.step(8); await x.use('jack.bar'); await x.did('porter.lure'); await x.take('staffkey'); await x.did('take.staffkey');
  },
  async walked(x) {
    await PLAYS.hotel.key(x); await x.use('gate'); x.check(!(await x.has('open:desk')), 'the desk is locked'); await x.use('frontL'); x.check(!(await x.has('paid')), 'the front doors are chained'); await x.hold('staffkey'); await x.use('flap'); await x.did('flap.open'); await x.press('KeyQ'); await x.step(1.5); await x.take('bill'); await x.snap('bill'); await x.hold('bill'); await x.use('stamp'); await x.did('bill.stamp'); await deaf(x); await x.step(4); await x.snap('open'); await x.walk(0, 22.6, 0, 26, 1.6); await x.did('leave.walked');
  },
  async answered(x) {
    await PLAYS.hotel.key(x); await x.hold('staffkey'); await x.use('liftKey'); await x.did('below.unlock'); await x.stow(); await ride(x, 1, 2); await x.snap('basement');
    await x.use('bag0'); await x.use('bag2'); await x.did('bag.open'); await x.step(0.5); await x.snap('bag'); await x.take('crow'); await x.use('boardLook'); await x.use('valve0'); await wheel(x, 'valve1', 2); await wheel(x, 'valve2', 1); await x.did('steam.off'); await x.step(1); await x.snap('boards');
    await x.hold('crow'); for (let i = 0; i < 3; i++) { await x.use('planks'); await deaf(x); await x.step(1.2); } await x.did('planks.off'); await x.stow(); await x.step(0.5); x.check(await x.E(() => walkable()(-5.2, -22.4)), 'the doorway is open'); await x.snap('zero');
    const r = await x.face('booth'); x.check(r.ok, 'can reach the telephone box'); await x.click(); await x.step(1.5); await x.did('finch.free'); await x.step(9); await x.snap('finch');
    await x.E(() => { __game.desktop.pos.set(-6.2, 0, -21.8); }); await x.step(0.3); await x.walk(-6.2, -21.6, -4.2, -16, 1.4); x.check(await x.E(() => __game.mode === 'hunt'), 'the porter comes running'); await x.snap('chase'); await deaf(x);
    await x.E(() => { __game.leave(); __game.outT = 1.5; }); await x.use('go2.1'); await x.step(6.4); x.check(await x.E(() => __game.floor === 1 && __game.mode === 'hunt'), 'and he is in the lobby as well'); x.check(await x.E(() => __game.finch.position.z > 14 && Math.hypot(__game.finch.position.x - __game.pos.x, __game.finch.position.z - __game.pos.z) < 3), 'Finch came along in the lift'); await deaf(x); await x.snap('last'); await x.walk(0, 22.6, 0, 26, 1.6); await x.did('leave.answered');
  },
};
