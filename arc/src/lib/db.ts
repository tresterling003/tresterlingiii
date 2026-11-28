import "server-only";
import { Pool, type PoolClient } from "pg";
import { AppError } from "./errors";

const g = globalThis as unknown as { arcPool?: Pool };

function pool(): Pool {
  if (!g.arcPool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error("Missing required environment variable DATABASE_URL");
    g.arcPool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  }
  return g.arcPool;
}

export type Db = {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T | undefined>;
};

function mapErr(e: unknown): unknown {
  const err = e as { code?: string };
  if (err?.code === "23514" || err?.code === "22P02" || err?.code === "22001" || err?.code === "22003" || err?.code === "22007")
    return new AppError("invalid", "Some of those values aren't valid.");
  if (err?.code === "23505") return new AppError("conflict", "That already exists.", 409);
  return e;
}

/** Runs work in a single transaction with search_path = arc. */
export async function tx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client: PoolClient = await pool().connect();
  try {
    await client.query("begin");
    await client.query("set local search_path to arc, public");
    const db: Db = {
      query: async (sql, params) => (await client.query(sql, params)).rows,
      one: async (sql, params) => (await client.query(sql, params)).rows[0],
    };
    const out = await fn(db);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw mapErr(e);
  } finally {
    client.release();
  }
}

export const db: Db = {
  query: (sql, params) => tx((d) => d.query(sql, params)),
  one: (sql, params) => tx((d) => d.one(sql, params)),
};
