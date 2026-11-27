import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export type Db = DatabaseSync;
export function openDb(path = process.env.DATABASE_PATH ?? './data/trip-slip-keeper.sqlite'): Db {
  if (path !== ':memory:') mkdirSync(dirname(resolve(/*turbopackIgnore: true*/ path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  runMigrations(db);
  return db;
}
export function runMigrations(db: Db): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = db.prepare('SELECT version FROM schema_migrations WHERE version=?').get('0001_init') as {version:string}|undefined;
  if (!applied) {
    const sql = readFileSync(resolve(process.cwd(), 'src/lib/db/migrations/0001_init.sql'), 'utf8');
    db.exec('BEGIN IMMEDIATE');
    try { db.exec(sql); db.prepare('INSERT INTO schema_migrations(version,applied_at) VALUES(?,?)').run('0001_init', new Date().toISOString()); db.exec('COMMIT'); }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
}
const g = globalThis as typeof globalThis & {__tskDb?:Db};
export function getDb(): Db { return g.__tskDb ??= openDb(); }
export function closeDbForTests(): void { g.__tskDb?.close(); delete g.__tskDb; }
