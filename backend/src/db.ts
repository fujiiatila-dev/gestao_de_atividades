import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export type Client = pg.PoolClient;
export async function transaction<T>(fn: (db: Client) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
  }
}
export async function migrate() {
  await transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(942612)');
    await db.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)',
    );
    const folder = new URL('../migrations/', import.meta.url);
    for (const name of (await readdir(folder))
      .filter((x) => x.endsWith('.sql'))
      .sort()) {
      if (
        (
          await db.query('SELECT 1 FROM schema_migrations WHERE name=$1', [
            name,
          ])
        ).rowCount
      )
        continue;
      await db.query(await readFile(new URL(name, folder), 'utf8'));
      await db.query('INSERT INTO schema_migrations VALUES ($1)', [name]);
    }
  });
}
const derive = promisify(scrypt);
export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString('hex');
  return (
    salt + ':' + ((await derive(value, salt, 64)) as Buffer).toString('hex')
  );
}
export async function verifyPassword(value: string, hash: string) {
  const [salt, expected] = hash.split(':');
  return timingSafeEqual(
    Buffer.from(expected, 'hex'),
    (await derive(value, salt, 64)) as Buffer,
  );
}
export const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
export class Fault extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message);
  }
}
export async function lockOrganization(db: Client, org: string) {
  await db.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE', [org]);
}
