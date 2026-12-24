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
