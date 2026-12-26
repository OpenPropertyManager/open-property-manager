import { Pool, type PoolClient } from "pg";

export const isLive = () => Boolean(process.env.DATABASE_URL);

let shared: Pool | undefined;
export function pool(): Pool {
  // Encryption follows the connection string, for example ?sslmode=require.
  if (!shared) {
    shared = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DATABASE_POOL) || 5, connectionTimeoutMillis: 10_000 });
    // A database that restarts breaks waiting connections. Without this, that would stop the whole app; now the next request opens a new one.
    shared.on("error", (e: Error & { code?: string }) => console.error(`database connection lost: ${e.code ?? "error"}`));
  }
  return shared;
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool().connect();
  let broken: Error | undefined;
  try {
    await db.query("begin");
    const result = await work(db);
    await db.query("commit");
    return result;
  } catch (e) {
    await db.query("rollback").catch((x: Error) => (broken = x));
    throw e;
  } finally {
    db.release(broken);
  }
}

/** A transaction that can only reach one organisation: the database enforces it. */
export const inOrg = <T>(org: string, work: (db: PoolClient) => Promise<T>) =>
  transaction(async (db) => {
    await db.query("select set_config('app.org', $1, true)", [org]);
    await db.query("set local role property_manager_app");
    return work(db);
  });
