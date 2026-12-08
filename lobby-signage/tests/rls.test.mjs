// Security test for the database rules, run against a local Supabase stack:
//   supabase start && npm run test:rls   (safe to run on a database with content in it)
// Reads SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY from the env
// (otherwise it asks the Supabase CLI for the local values: see tests/local-env.cjs).
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { localEnv } from './local-env.cjs';

const { url: URL, publishable: PUBLISHABLE, secret: SECRET } = localEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const service = createClient(URL, SECRET, opts);
const anon = createClient(URL, PUBLISHABLE, opts);

let passed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}\n       ${err.message}`);
    process.exitCode = 1;
  }
}

async function ensureUser(email, password) {
  const { data } = await service.auth.admin.listUsers({ perPage: 200 });
  const existing = data?.users?.find((u) => u.email === email);
  if (existing) await service.auth.admin.deleteUser(existing.id);
  const { error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(URL, PUBLISHABLE, opts);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return client;
}

const admin = await ensureUser('secretary@example.com', 'test-password-1');
const stranger = await ensureUser('stranger@example.com', 'test-password-2');

console.log('Lobby TV security checks');

// Start from a clean state (an earlier interrupted run may have left the alert on).
await service.from('settings').update({ alert_active: false, alert_text: '' }).eq('id', 1);
// Only touches its own rows, so it can run next to real or demo content.
const SCREEN_NAME = 'RLS Test Screen';
const NOTE = 'RLS test announcement';
await service.from('screens').delete().eq('name', SCREEN_NAME);
await service.from('announcements').delete().eq('text', NOTE);

const tables = ['settings', 'playlists', 'screens', 'screen_status', 'media', 'playlist_items',
  'categories', 'events', 'itinerary_items', 'announcements', 'admin_emails'];

await check('anonymous visitors cannot read any table', async () => {
  for (const t of tables) {
    const { data, error } = await anon.from(t).select('*').limit(1);
    assert.ok(error || (data && data.length === 0), `${t} was readable by anon`);
  }
});

await check('a signed-in user who is not an admin sees nothing', async () => {
  for (const t of tables) {
    const { data, error } = await stranger.from(t).select('*').limit(1);
    assert.ok(error || (data && data.length === 0), `${t} was readable by a non-admin`);
  }
  const { data: isAdmin } = await stranger.rpc('is_admin');
  assert.equal(isAdmin, false);
});

await check('a non-admin cannot change anything', async () => {
  const { error: e1 } = await stranger.from('screens').insert({ name: 'Hacked' });
  assert.ok(e1, 'insert into screens should fail');
  const { error: e2 } = await stranger.from('settings').update({ alert_active: true, alert_text: 'x' }).eq('id', 1).select();
  const { data: s } = await service.from('settings').select('alert_active').eq('id', 1).single();
  assert.equal(s.alert_active, false, 'alert must not be switched on by a non-admin');
  void e2;
  const { error: e3 } = await anon.from('announcements').insert({ text: 'spam' });
  assert.ok(e3, 'anon insert should fail');
});

let screen;
await check('an admin can read and write', async () => {
  const { data: isAdmin, error } = await admin.rpc('is_admin');
  assert.ifError(error);
  assert.equal(isAdmin, true);
  const { data: playlists } = await admin.from('playlists').select('*').order('created_at');
  assert.ok(playlists.length >= 1, 'the starter playlist exists');
  const { data, error: insErr } = await admin.from('screens').insert({ name: SCREEN_NAME, playlist_id: playlists[0].id }).select().single();
  assert.ifError(insErr);
  assert.match(data.code, /^[1-9][0-9]{5}$/);
  screen = data;
});

await check('content version goes up on every change', async () => {
  const { data: before } = await anon.from('content_version').select('version').single();
  await admin.from('announcements').insert({ text: NOTE });
  const { data: after } = await anon.from('content_version').select('version').single();
  assert.ok(after.version > before.version, `${after.version} should be > ${before.version}`);
});

await check('TV payload works with the right code, and only that', async () => {
  const { data, error } = await anon.rpc('display_payload', { p_code: screen.code });
  assert.ifError(error);
  assert.equal(data.found, true);
  assert.equal(data.screen.name, SCREEN_NAME);
  const { data: own } = await service.from('playlist_items').select('id').eq('playlist_id', screen.playlist_id);
  const ownIds = new Set(own.map((r) => r.id));
  assert.ok(data.items.length >= 1, 'has slides');
  assert.ok(data.items.every((i) => ownIds.has(i.id)), 'only slides from its own playlist');
  assert.ok(data.announcements.some((a) => a.text === NOTE));
  assert.ok(data.settings.facility_name);
  const { data: missing } = await anon.rpc('display_payload', { p_code: '000000' });
  assert.equal(missing.found, false);
});

await check('TV check-in records "last seen" without changing the content version', async () => {
  const { data: v1 } = await anon.from('content_version').select('version').single();
  const { data, error } = await anon.rpc('display_ping', { p_code: screen.code, p_info: { app: 'test' } });
  assert.ifError(error);
  assert.equal(data.found, true);
  assert.equal(Number(data.version), Number(v1.version));
  const { data: status } = await admin.from('screen_status').select('*').eq('screen_id', screen.id).single();
  assert.equal(status.info.app, 'test');
  const { data: v2 } = await anon.from('content_version').select('version').single();
  assert.equal(v2.version, v1.version);
});

await check('invites: only admins make links; only the server can use them', async () => {
  const INVITEE = 'rls-invitee@example.com';
  await service.from('admin_emails').delete().eq('email', INVITEE);

  for (const [who, client] of [['anon', anon], ['non-admin', stranger]]) {
    const made = await client.rpc('create_invite', { p_email: INVITEE });
    assert.ok(made.error, `${who} could make an invite`);
    const people = await client.rpc('admin_people');
    assert.ok(people.error, `${who} could list people`);
    const removed = await client.rpc('remove_person', { p_email: 'secretary@example.com' });
    assert.ok(removed.error, `${who} could remove someone`);
  }

  const { data: code, error } = await admin.rpc('create_invite', { p_email: `  ${INVITEE.toUpperCase()} ` });
  assert.ifError(error);
  assert.match(code, /^[0-9a-f]{40}$/);
  const { data: list } = await service.from('admin_emails').select('email').eq('email', INVITEE);
  assert.equal(list.length, 1, 'invitee was added to the admin list');

  // The join page may look a link up; nobody but the server may use it.
  const info = await anon.rpc('invite_info', { p_code: code });
  assert.equal(info.data.status, 'ok');
  assert.equal(info.data.email, INVITEE);
  assert.equal((await anon.rpc('invite_info', { p_code: 'nope' })).data.status, 'invalid');
  for (const client of [anon, stranger, admin]) {
    assert.ok((await client.rpc('invite_for_join', { p_code: code })).error, 'invite_for_join was callable from a browser');
    assert.ok((await client.rpc('invite_used', { p_code: code })).error, 'invite_used was callable from a browser');
  }
  const forJoin = await service.rpc('invite_for_join', { p_code: code });
  assert.ifError(forJoin.error);
  assert.equal(forJoin.data[0].email, INVITEE);

  // A newer link replaces the old one.
  const { data: code2 } = await admin.rpc('create_invite', { p_email: INVITEE });
  assert.equal((await service.rpc('invite_for_join', { p_code: code })).data.length, 0, 'old link still worked');
  assert.equal((await service.rpc('invite_for_join', { p_code: code2 })).data.length, 1);

  const people = await admin.rpc('admin_people');
  assert.ifError(people.error);
  const row = people.data.find((p) => p.email === INVITEE);
  assert.equal(row.joined, false);
  assert.ok(row.invite_expires_at);
  assert.equal(people.data.find((p) => p.email === 'secretary@example.com').is_you, true);

  // Bad input, removing yourself, and removing someone.
  assert.ok((await admin.rpc('create_invite', { p_email: 'not-an-email' })).error);
  assert.ok((await admin.rpc('remove_person', { p_email: 'secretary@example.com' })).error, 'admin removed themselves');
  assert.ifError((await admin.rpc('remove_person', { p_email: INVITEE })).error);
  assert.equal((await service.rpc('invite_for_join', { p_code: code2 })).data.length, 0, 'link still worked after removal');
  assert.equal((await anon.rpc('invite_info', { p_code: code2 })).data.status, 'invalid');
});

await check('anonymous visitors cannot call admin-only functions', async () => {
  const { error } = await anon.rpc('new_screen_code');
  assert.ok(error, 'new_screen_code should not be callable by anon');
});

await check('slide designs and look settings reach the TV; bad values are refused', async () => {
  const photo = { kind: 'image', storage_path: 'media/rls-design-bg.jpg', mime_type: 'image/jpeg', width: 1600, height: 900 };
  const { data: media, error: mErr } = await admin.from('media').insert(photo).select().single();
  assert.ifError(mErr);
  const base = { playlist_id: screen.playlist_id, kind: 'text', position: 9999, title: 'RLS design test' };
  const { data: item, error } = await admin
    .from('playlist_items')
    .insert({ ...base, template: 'game', design: { away: 'Wildcats', icon: 'basketball', bg: media.id, background: 'photo' } })
    .select()
    .single();
  assert.ifError(error);
  try {
    const { data } = await anon.rpc('display_payload', { p_code: screen.code });
    const shown = data.items.find((i) => i.id === item.id);
    assert.equal(shown.template, 'game');
    assert.equal(shown.design.away, 'Wildcats');
    assert.deepEqual(shown.bg, { path: photo.storage_path, width: 1600, height: 900 });
    assert.ok('font_heading' in data.settings && 'transition' in data.settings && 'panel_style' in data.settings);

    const { error: badTemplate } = await admin.from('playlist_items').insert({ ...base, template: 'marquee' });
    assert.ok(badTemplate, 'unknown template must be refused');
    for (const template of ['bigtype', 'spotlight', 'score', 'minimal']) {
      const { error: newTemplate } = await admin.from('playlist_items').insert({ ...base, template, design: { away: 'Wildcats', home_score: '56', away_score: '48' } });
      assert.ifError(newTemplate);
    }
    // Text on top of a picture: a few words with animations, kept in design.layers.
    const credits = Array.from({ length: 80 }, (_, i) => `Player number ${i + 1}`).join('\n');
    const layers = [
      { id: 'a1', text: 'PACK\nTHE GYM', style: 'headline', anim: 'stack', pos: 'bl', size: 120, delay: 0, box: 'shade' },
      { id: 'a2', text: credits, style: 'credits', anim: 'credits', pos: 'bc', size: 100, delay: 1, box: 'none' },
    ];
    const { data: pic, error: picErr } = await admin
      .from('playlist_items')
      .insert({ playlist_id: screen.playlist_id, kind: 'media', media_id: media.id, position: 9998, title: 'RLS design test', design: { layers } })
      .select()
      .single();
    assert.ifError(picErr);
    const { data: withLayers } = await anon.rpc('display_payload', { p_code: screen.code });
    const shownPic = withLayers.items.find((i) => i.id === pic.id);
    assert.equal(shownPic.design.layers.length, 2);
    assert.equal(shownPic.design.layers[0].anim, 'stack');
    assert.equal(shownPic.media.path, photo.storage_path);

    const { error: bigDesign } = await admin.from('playlist_items').insert({ ...base, design: { kicker: 'x'.repeat(17000) } });
    assert.ok(bigDesign, 'oversized design must be refused');
    const { error: listDesign } = await admin.from('playlist_items').insert({ ...base, design: ['x'] });
    assert.ok(listDesign, 'a design must be an object');
    const { error: badFont } = await admin.from('settings').update({ font_heading: 'comic-sans' }).eq('id', 1).select();
    assert.ok(badFont, 'unknown font must be refused');
    const { error: badLayout } = await admin.from('settings').update({ layout: 'mosaic' }).eq('id', 1).select();
    assert.ok(badLayout, 'unknown layout must be refused');
    const { error: frameErr } = await admin.from('screens').update({ layout: 'frame' }).eq('id', screen.id);
    assert.ifError(frameErr);
    const { error: longLabel } = await admin.from('settings').update({ ticker_label: 'x'.repeat(30) }).eq('id', 1).select();
    assert.ok(longLabel, 'overlong ticker label must be refused');
    const { error: strangerErr } = await stranger.from('playlist_items').update({ design: { away: 'Hacked' } }).eq('id', item.id);
    void strangerErr;
    const { data: after } = await service.from('playlist_items').select('design').eq('id', item.id).single();
    assert.equal(after.design.away, 'Wildcats', 'a non-admin must not change a design');
  } finally {
    await admin.from('playlist_items').delete().eq('title', 'RLS design test');
    await admin.from('media').delete().eq('id', media.id);
  }
});

await check('only admins can upload files; anyone can view a file by its link', async () => {
  const bytes = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const { error: anonErr } = await anon.storage.from('media').upload('media/anon.jpg', bytes, { contentType: 'image/jpeg' });
  assert.ok(anonErr, 'anon upload should fail');
  const { error: strangerErr } = await stranger.storage.from('media').upload('media/stranger.jpg', bytes, { contentType: 'image/jpeg' });
  assert.ok(strangerErr, 'non-admin upload should fail');
  const { error: adminErr } = await admin.storage.from('media').upload('media/rls-test.jpg', bytes, { contentType: 'image/jpeg', upsert: true });
  assert.ifError(adminErr);
  const url = anon.storage.from('media').getPublicUrl('media/rls-test.jpg').data.publicUrl;
  const res = await fetch(url);
  assert.equal(res.status, 200);
  const { error: delErr } = await stranger.storage.from('media').remove(['media/rls-test.jpg']);
  const stillThere = await fetch(url);
  assert.equal(stillThere.status, 200, 'non-admin must not delete');
  void delErr;
  await admin.storage.from('media').remove(['media/rls-test.jpg']);
});

await check('urgent alert reaches a TV over Realtime', async () => {
  const tv = createClient(URL, PUBLISHABLE, opts);
  let target = Infinity;
  const got = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('no realtime event within 20s')), 20000);
    tv.channel('lobbytv-test')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'content_version' }, (payload) => {
        if (payload.new.version >= target) {
          clearTimeout(timer);
          resolve(payload);
        }
      })
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return;
        // Realtime needs a moment after joining before changes flow, so nudge until one arrives.
        for (let i = 0; i < 8; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          await admin.from('settings').update({ alert_active: true, alert_text: 'Weather delay' }).eq('id', 1);
          const { data } = await anon.from('content_version').select('version').single();
          target = Math.min(target, data.version);
        }
      });
  });
  const payload = await got;
  assert.ok(payload.new.version > 0);
  const { data } = await tv.rpc('display_payload', { p_code: screen.code });
  assert.equal(data.settings.alert_active, true);
  assert.equal(data.settings.alert_text, 'Weather delay');
  assert.ok(data.settings.alert_started_at);
  await tv.removeAllChannels();
});

await check('cleanup', async () => {
  await new Promise((r) => setTimeout(r, 2000));
  await service.from('settings').update({ alert_active: false, alert_text: '' }).eq('id', 1);
  await admin.from('screens').delete().eq('id', screen.id);
  await admin.from('announcements').delete().eq('text', NOTE);
});

console.log(`${passed} checks passed${process.exitCode ? ', some FAILED' : ''}`);
process.exit(process.exitCode ?? 0);
