// Connection details for the local Supabase started with `npx supabase start`.
// Uses SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY when they are set;
// otherwise asks the Supabase CLI (so no keys are written into the code).
const { execSync } = require('node:child_process');
const path = require('node:path');

let cached;
function localEnv() {
  if (cached) return cached;
  const status = {};
  if (!process.env.SUPABASE_SECRET_KEY || !process.env.SUPABASE_PUBLISHABLE_KEY) {
    try {
      const out = execSync('npx supabase status -o env', {
        cwd: path.join(__dirname, '..'),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      for (const line of out.split('\n')) {
        const m = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim());
        if (m) status[m[1]] = m[2];
      }
    } catch {
      /* handled below */
    }
  }
  cached = {
    url: process.env.SUPABASE_URL || status.API_URL || 'http://127.0.0.1:54321',
    publishable: process.env.SUPABASE_PUBLISHABLE_KEY || status.PUBLISHABLE_KEY || status.ANON_KEY,
    secret: process.env.SUPABASE_SECRET_KEY || status.SECRET_KEY || status.SERVICE_ROLE_KEY,
  };
  if (!cached.secret || !cached.publishable) {
    throw new Error('Local Supabase is not running. Start it with "npx supabase start" (or set SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY).');
  }
  return cached;
}

module.exports = { localEnv };
