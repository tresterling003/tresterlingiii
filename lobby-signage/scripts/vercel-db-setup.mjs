// Lobby TV: prepares the Supabase database during a Vercel build (runs first in `npm run build`).
//
// It only runs for Vercel production builds, and only when Supabase is connected to the Vercel project through the
// Vercel Marketplace (Vercel then gives the build POSTGRES_URL_* and SUPABASE_* values).
// Anywhere else (your computer, the tests) it does nothing.
//
// 1. Applies each file in supabase/migrations/ that is new or has changed, in one transaction per
//    file. The files are written to be safe to run again.
// 2. One-time setup, when LOBBY_SETUP_ADMIN_EMAIL is set on the Vercel project: adds that email to
//    the admin list, creates its login with LOBBY_SETUP_PASSWORD (if the login doesn't exist yet),
//    and sets the time zone to LOBBY_SETUP_TIMEZONE. It runs once per email: later builds skip it,
//    so changes made on the website (time zone, password) are never undone by a deploy.
//    The LOBBY_SETUP_* variables can be deleted afterwards; nothing else depends on them.
// 3. Asks the database to call this site's /api/tick once a minute (Supabase's pg_cron and pg_net),
//    which checks for TVs going offline, sends weather warnings to phones and updates calendar links.
//    If the database can't do that, the build carries on and the TVs work as before.
//
// Nothing secret is printed. If anything fails, the build fails and the live site stays as it was.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const env = process.env;
const log = (msg) => console.log(`[lobby-tv db] ${msg}`);

if (env.VERCEL !== '1') process.exit(0);
if (env.VERCEL_ENV !== 'production') {
  log('Preview build: the database is only changed by production deployments.');
  process.exit(0);
}
const databaseUrls = [env.POSTGRES_URL_NON_POOLING, env.POSTGRES_URL].filter(Boolean);
if (!databaseUrls.length) {
  log('No Supabase database connected to this Vercel project; skipping database setup.');
  process.exit(0);
}

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');

async function connect() {
  let lastError;
  for (const raw of databaseUrls) {
    // Supabase signs its database certificates with its own authority, so certificate checks are
    // relaxed here; the connection is still encrypted.
    const url = new URL(raw);
    url.searchParams.delete('sslmode');
    url.searchParams.delete('supa');
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    const client = new pg.Client({ connectionString: url.toString(), ssl: local ? false : { rejectUnauthorized: false } });
    try {
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      await client.end().catch(() => {});
    }
  }
  throw lastError;
}

async function applyMigrations(db) {
  await db.query(`
    create schema if not exists lobby_private;
    revoke all on schema lobby_private from public;
    create table if not exists lobby_private.migrations (
      name       text primary key,
      checksum   text not null,
      applied_at timestamptz not null default now()
    );`);
  const done = new Map((await db.query('select name, checksum from lobby_private.migrations')).rows.map((r) => [r.name, r.checksum]));
  const files = readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const name of files) {
    const sql = readFileSync(join(migrationsDir, name), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    if (done.get(name) === checksum) continue;
    await db.query('begin');
    try {
      await db.query(sql);
      await db.query(
        `insert into lobby_private.migrations (name, checksum) values ($1, $2)
         on conflict (name) do update set checksum = excluded.checksum, applied_at = now()`,
        [name, checksum],
      );
      await db.query('commit');
      log(`applied ${name}`);
    } catch (error) {
      await db.query('rollback').catch(() => {});
      throw new Error(`${name}: ${error.message}`);
    }
  }
}

async function firstTimeSetup(db) {
  const email = (env.LOBBY_SETUP_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) return;
  // Remembered next to the migrations, by a hash of the email, so this runs once per email.
  const marker = 'first-time-setup';
  const emailHash = createHash('sha256').update(email).digest('hex');
  const seen = await db.query('select 1 from lobby_private.migrations where name = $1 and checksum = $2', [marker, emailHash]);
  if (seen.rowCount) {
    log('first-time setup already done; the LOBBY_SETUP_* variables can be deleted');
    return;
  }
  await db.query('insert into public.admin_emails (email) values ($1) on conflict do nothing', [email]);
  log('admin list checked');

  if (env.LOBBY_SETUP_TIMEZONE) {
    await db.query('update public.settings set timezone = $1', [env.LOBBY_SETUP_TIMEZONE.trim()]);
    log(`time zone set to ${env.LOBBY_SETUP_TIMEZONE.trim()}`);
  }

  const secret = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (env.LOBBY_SETUP_PASSWORD && env.SUPABASE_URL && secret) {
    const admin = createClient(env.SUPABASE_URL, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await admin.auth.admin.createUser({ email, password: env.LOBBY_SETUP_PASSWORD, email_confirm: true });
    if (error && !/already|exists|registered/i.test(error.message)) throw new Error(`creating the login: ${error.message}`);
    log(error ? 'login already exists (password unchanged)' : 'login created');
  }

  await db.query(
    `insert into lobby_private.migrations (name, checksum) values ($1, $2)
     on conflict (name) do update set checksum = excluded.checksum, applied_at = now()`,
    [marker, emailHash],
  );
}

async function scheduleBackgroundChecks(db) {
  const host = (env.VERCEL_PROJECT_PRODUCTION_URL || '').trim().toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(host)) {
    log('no production address known; background checks not scheduled');
    return;
  }
  try {
    await db.query('create extension if not exists pg_net with schema extensions');
    await db.query('create extension if not exists pg_cron with schema pg_catalog');
    const call = `select net.http_post(
      url := 'https://${host}/api/tick',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 55000
    )`;
    await db.query("select cron.schedule('lobby-tv-background-checks', '* * * * *', $1)", [call]);
    log(`background checks run every minute (https://${host}/api/tick)`);
  } catch (error) {
    log(`background checks not scheduled (${error.message}); phone notifications and calendar links will not update by themselves`);
  }
}

const db = await connect();
try {
  await applyMigrations(db);
  await firstTimeSetup(db);
  await scheduleBackgroundChecks(db);
  log('database ready');
} catch (error) {
  console.error(`[lobby-tv db] Database setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await db.end();
}
