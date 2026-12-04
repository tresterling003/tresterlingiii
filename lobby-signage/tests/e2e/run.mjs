// Runs the browser tests in order: TV page first, then the admin website.
// Needs: local Supabase (`supabase start`), demo content (`node tests/seed-demo.mjs`),
// and the built site on :4173 (`npm run build && npm run preview`).
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
let failed = 0;
for (const file of ['display.test.cjs', 'admin.test.cjs']) {
  const result = spawnSync(process.execPath, [path.join(here, file)], { stdio: 'inherit' });
  if (result.status !== 0) failed++;
}
process.exit(failed ? 1 : 0);
