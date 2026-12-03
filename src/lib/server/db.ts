// Acceso a PostgreSQL (Supabase). Interfaz mínima para poder probar la lógica con PGlite.
import { Pool, types } from 'pg';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  tx<R>(fn: (db: Db) => Promise<R>): Promise<R>;
}

// numeric / bigint llegan como número, no como texto
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

declare global { var __pool: Pool | undefined; var __db: Db | undefined }

function crear(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta la variable de entorno DATABASE_URL');
  const pool = globalThis.__pool ?? new Pool({
    connectionString: url, ssl: { rejectUnauthorized: false }, max: process.env.VERCEL ? 1 : 10, idleTimeoutMillis: 10_000,
  });
  globalThis.__pool = pool;
  return {
    query: (sql, params) => pool.query(sql, params as unknown[]) as never,
    async tx(fn) {
      const c = await pool.connect();
      const db: Db = { query: (s, p) => c.query(s, p as unknown[]) as never, tx: (f) => f(db) };
      try { await c.query('BEGIN'); const r = await fn(db); await c.query('COMMIT'); return r; }
      catch (e) { await c.query('ROLLBACK').catch(() => undefined); throw e; }
      finally { c.release(); }
    },
  };
}

export const getDb = (): Db => (globalThis.__db ??= crear());
