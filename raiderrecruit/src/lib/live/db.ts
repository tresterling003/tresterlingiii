/**
 * Live-mode database (server only).
 *
 * Production: PostgreSQL on Neon (free tier), connected through Vercel, read
 * from DATABASE_URL / POSTGRES_URL. Local development and tests: an in-process
 * PGlite database (RR_DB_DRIVER=pglite), so everything runs without a server.
 *
 * The schema is created on first use, so there is no migration step to run.
 */
export interface Statement { text: string; params?: unknown[] }
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs all statements in one transaction. */
  batch(statements: Statement[]): Promise<void>;
}

export const SCHEMA = `
create table if not exists rr_programs (
  id          text primary key,
  name        text not null,
  join_code   text not null unique,
  coach_code  text not null unique,
  rev         bigint not null default 0,
  created_at  timestamptz not null default now()
);
alter table rr_programs add column if not exists rev bigint not null default 0;
create table if not exists rr_credentials (
  user_id     text primary key,
  program_id  text not null references rr_programs(id) on delete cascade,
  email       text not null unique,
  salt        text not null,
  hash        text not null,
  iterations  integer not null,
  created_at  timestamptz not null default now()
);
create table if not exists rr_sessions (
  token_hash  text primary key,
  user_id     text not null,
  program_id  text not null references rr_programs(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists rr_sessions_user on rr_sessions (user_id);
create table if not exists rr_records (
  program_id  text not null references rr_programs(id) on delete cascade,
  kind        text not null,
  id          text not null,
  athlete_id  text,
  user_id     text,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (program_id, kind, id)
);
create index if not exists rr_records_athlete on rr_records (program_id, athlete_id);
create index if not exists rr_records_user on rr_records (program_id, kind, user_id);
create table if not exists rr_attempts (
  key         text primary key,
  count       integer not null,
  first_at    timestamptz not null
);
`;

/** Every write bumps the program's revision so clients can skip unchanged refreshes. */
export const bumpRev = (programId: string): Statement => ({ text: "update rr_programs set rev = rev + 1 where id = $1", params: [programId] });

let instance: Promise<Db> | null = null;

export function liveConfigured(): boolean {
  return !!(process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.RR_DB_DRIVER === "pglite");
}

async function neonDb(url: string): Promise<Db> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(url);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    batch: async (statements) => {
      if (!statements.length) return;
      await sql.transaction(statements.map((s) => sql.query(s.text, s.params ?? [])));
    },
  };
}

async function pgliteDb(): Promise<Db> {
  // Loaded only for local development and tests; never in production.
  const name = "@electric-sql/pglite";
  const { PGlite } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name)) as typeof import("@electric-sql/pglite");
  const db = new PGlite(process.env.RR_PGLITE_DIR || undefined);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await db.query<T>(text, params)).rows,
    batch: async (statements) => {
      if (!statements.length) return;
      await db.transaction(async (tx) => {
        for (const s of statements) await tx.query(s.text, s.params ?? []);
      });
    },
  };
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const db = process.env.RR_DB_DRIVER === "pglite" || !url ? await pgliteDb() : await neonDb(url);
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await db.query(stmt);
  return db;
}

export function getDb(): Promise<Db> {
  if (!instance) instance = open().catch((e) => { instance = null; throw e; });
  return instance;
}

/** For tests: use a specific database. */
export function setDbForTests(db: Db | null) {
  instance = db ? Promise.resolve(db) : null;
}
