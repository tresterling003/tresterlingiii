/**
 * Applies db/migrations/*.sql in order, once each, inside the `arc` schema.
 *   MIGRATION_DATABASE_URL  owner connection (direct, not pooled). Falls back to DATABASE_URL / POSTGRES_URL.
 */
import { config } from "dotenv";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

config({ path: ".env.local" });
config();

async function migrate(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("create schema if not exists arc");
    await client.query(
      "create table if not exists arc.arc_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const dir = join(__dirname, "..", "migrations");
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const done = new Set((await client.query("select name from arc.arc_migrations")).rows.map((r) => r.name as string));
    for (const f of files) {
      if (done.has(f)) continue;
      await client.query("begin");
      try {
        await client.query("set local search_path to arc, public");
        await client.query(readFileSync(join(dir, f), "utf8"));
        await client.query("insert into arc.arc_migrations (name) values ($1)", [f]);
        await client.query("commit");
        console.log(`applied ${f}`);
      } catch (e) {
        await client.query("rollback");
        throw new Error(`migration ${f} failed: ${(e as Error).message}`);
      }
    }
    // If the database has the restricted app role from the other app on this account, let it use arc.
    const app = await client.query("select 1 from pg_roles where rolname = 'rival_app'");
    if (app.rowCount) {
      await client.query("grant usage on schema arc to rival_app");
      await client.query("grant select, insert, update, delete on all tables in schema arc to rival_app");
      await client.query("grant usage, select on all sequences in schema arc to rival_app");
      console.log("granted arc access to rival_app");
    }
  } finally {
    await client.end();
  }
}

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.error("DATABASE_URL (or MIGRATION_DATABASE_URL) is required");
  process.exit(1);
}
migrate(url).then(
  () => console.log("migrations complete"),
  (e) => {
    console.error(e.message);
    process.exit(1);
  },
);
