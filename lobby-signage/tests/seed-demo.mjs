// Fills a Lobby TV database with realistic demo content (for local testing and screenshots).
//   node tests/seed-demo.mjs            (uses the local `supabase start` stack)
// Env: SUPABASE_URL, SUPABASE_SECRET_KEY. Never run this against a real facility's project.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localEnv } from './local-env.cjs';

const here = dirname(fileURLToPath(import.meta.url));
const { url: URL, secret: SECRET } = localEnv();
const TZ = 'America/Chicago';
const db = createClient(URL, SECRET, { auth: { persistSession: false } });

function must({ data, error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

function blurOf(file) {
  const jpg = execFileSync('convert', [`${file}[0]`, '-resize', '32x32', '-resize', '128x128', '-quality', '70', 'jpg:-']);
  return `data:image/jpeg;base64,${jpg.toString('base64')}`;
}

function thumbOf(file) {
  return execFileSync('convert', [`${file}[0]`, '-resize', '480x480', '-quality', '75', 'jpg:-']);
}

function today() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 };
}
const addDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const hh = (h, m = 0) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

async function upload(name, contentType) {
  const file = join(here, 'fixtures', name);
  const path = `media/demo-${name}`;
  must(await db.storage.from('media').upload(path, readFileSync(file), { contentType, upsert: true, cacheControl: '31536000' }), `upload ${name}`);
  let thumbPath = null;
  if (contentType.startsWith('image/')) {
    thumbPath = `thumbs/demo-${name}.jpg`;
    must(await db.storage.from('media').upload(thumbPath, thumbOf(file), { contentType: 'image/jpeg', upsert: true }), 'thumb');
  } else {
    const still = join(here, 'fixtures', 'video-still.jpg');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '1', '-i', file, '-frames:v', '1', still]);
    thumbPath = `thumbs/demo-${name}.jpg`;
    must(await db.storage.from('media').upload(thumbPath, thumbOf(still), { contentType: 'image/jpeg', upsert: true }), 'thumb');
  }
  return { path, thumbPath, file };
}

const { date, hour } = today();

// Clean slate (demo only)
for (const t of ['playlist_items', 'media', 'events', 'itinerary_items', 'announcements', 'screens']) {
  must(await db.from(t).delete().neq('id', '00000000-0000-0000-0000-000000000000'), `clear ${t}`);
}

const logo = await upload('logo.png', 'image/png');
must(
  await db
    .from('settings')
    .update({
      facility_name: 'Riverside Sports Complex',
      tagline: 'Home of the Riverside Raptors',
      logo_path: logo.path,
      primary_color: '#0B1F3A',
      secondary_color: '#1D4E89',
      accent_color: '#FFB81C',
      timezone: TZ,
      default_image_seconds: 8,
      alert_active: false,
      alert_text: '',
    })
    .eq('id', 1),
  'settings',
);

const promo = await upload('promo-landscape.jpg', 'image/jpeg');
const flyer = await upload('flyer-portrait.jpg', 'image/jpeg');
const video = await upload('highlights.mp4', 'video/mp4');
const media = must(
  await db
    .from('media')
    .insert([
      { kind: 'image', storage_path: promo.path, thumb_path: promo.thumbPath, file_name: 'Winter Classic.jpg', mime_type: 'image/jpeg', size_bytes: 79272, width: 1920, height: 1080, blur: blurOf(promo.file) },
      { kind: 'image', storage_path: flyer.path, thumb_path: flyer.thumbPath, file_name: 'Spring League flyer.jpg', mime_type: 'image/jpeg', size_bytes: 61183, width: 1080, height: 1350, blur: blurOf(flyer.file) },
      { kind: 'video', storage_path: video.path, thumb_path: video.thumbPath, file_name: 'Game highlights.mp4', mime_type: 'video/mp4', size_bytes: 1_300_000, width: 1920, height: 1080, duration_seconds: 8, blur: blurOf(join(here, 'fixtures', 'video-still.jpg')) },
    ], { defaultToNull: false })
    .select(),
  'media rows',
);

const playlist = must(await db.from('playlists').select('*').order('created_at').limit(1).single(), 'playlist');
must(await db.from('playlist_items').insert([
  { playlist_id: playlist.id, position: 0, kind: 'text', title: 'Welcome, Raptors fans!', body: 'Wi-Fi: Riverside-Guest · Concessions open until 9 PM', duration_seconds: 8 },
  { playlist_id: playlist.id, position: 1, kind: 'media', media_id: media[0].id, duration_seconds: 8 },
  { playlist_id: playlist.id, position: 2, kind: 'media', media_id: media[2].id },
  { playlist_id: playlist.id, position: 3, kind: 'media', media_id: media[1].id, duration_seconds: 8 },
  { playlist_id: playlist.id, position: 4, kind: 'schedule', duration_seconds: 12 },
], { defaultToNull: false }), 'playlist items');

must(await db.from('screens').insert([
  { name: 'Front Lobby', code: '246810', playlist_id: playlist.id },
  { name: 'Gym Hallway', code: '135791', playlist_id: playlist.id, layout: 'fullscreen', show_ticker: false },
], { defaultToNull: false }), 'screens');

const cats = Object.fromEntries(must(await db.from('categories').select('*'), 'categories').map((c) => [c.name, c.id]));
must(await db.from('events').insert([
  { title: 'U12 Girls Practice', location: 'Court 2', category_id: cats.Practice, event_date: addDays(date, -14), start_time: '17:30', end_time: '19:00', repeat_weekly: true, repeat_days: [1, 3, 4] },
  { title: 'Varsity vs. Lakeside', location: 'Main Gym', category_id: cats.Game, event_date: addDays(date, 1), start_time: '19:00', end_time: '21:00' },
  { title: 'Winter Classic Tournament', location: 'All courts', category_id: cats.Tournament, event_date: addDays(date, 3), all_day: true },
  { title: 'Shooting Clinic (ages 8–12)', location: 'Court 1', category_id: cats['Camp / Clinic'], event_date: addDays(date, 2), start_time: '10:00', end_time: '12:00' },
  { title: 'Parent Meeting', location: 'Room B', category_id: cats.Meeting, event_date: addDays(date, 4), start_time: '18:30', end_time: '19:30' },
  { title: 'Open Gym', location: 'Main Gym', category_id: cats['Special Event'], event_date: date, start_time: hh(hour + 2), end_time: hh(hour + 4) },
], { defaultToNull: false }), 'events');

must(await db.from('itinerary_items').insert([
  { item_date: date, start_time: hh(hour - 2), end_time: hh(hour - 1), title: 'Youth Skills Camp', location: 'Court 1' },
  { item_date: date, start_time: hh(hour - 1), end_time: hh(hour + 1), title: 'U10 Boys vs. Eagles', location: 'Court 3' },
  { item_date: date, start_time: hh(hour, 30), end_time: hh(hour + 2), title: 'Adult Volleyball League', location: 'Court 1' },
  { item_date: date, start_time: hh(hour + 1), end_time: null, title: 'Team Photos', location: 'Lobby' },
], { defaultToNull: false }), 'itinerary');

must(await db.from('announcements').insert([
  { text: 'Winter Classic registration closes Friday — sign up at the front desk', position: 0 },
  { text: 'Lost & found is behind the front desk', position: 1 },
  { text: 'Concession stand open until 9 PM tonight', position: 2 },
]), 'announcements');

console.log(`Demo content ready for ${date} (${TZ}). TV codes: 246810 (Front Lobby), 135791 (Gym Hallway).`);
