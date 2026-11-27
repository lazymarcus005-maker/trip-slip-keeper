import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createClient } from '@libsql/client/web';
import { INIT_SQL } from './migrations/0001_init';

export type DbValue = string | number | bigint | boolean | null | Uint8Array;
export type DbRunResult = { changes: number; lastInsertRowid: number | bigint };
export interface AsyncStatement {
  get<T = Record<string, unknown>>(...args: DbValue[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(...args: DbValue[]): Promise<T[]>;
  run(...args: DbValue[]): Promise<DbRunResult>;
}
export interface DbClient {
  readonly driver: 'turso' | 'sqlite';
  get<T = Record<string, unknown>>(sql: string, ...args: DbValue[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...args: DbValue[]): Promise<T[]>;
  run(sql: string, ...args: DbValue[]): Promise<DbRunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  /** Async compatibility wrapper for legacy prepared-statement call sites. */
  prepare(sql: string): AsyncStatement;
}

const splitStatements = (sql: string) => sql.replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean);
const positional = (args: DbValue[]) => args.map(v => typeof v === 'boolean' ? (v ? 1 : 0) : v);

class SqliteClient implements DbClient {
  readonly driver = 'sqlite' as const;
  private transactionContext = new AsyncLocalStorage<boolean>();
  private tail: Promise<void> = Promise.resolve();
  constructor(private readonly db: DatabaseSync) {}
  private async exclusive<T>(fn: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) return fn();
    let release!: () => void;
    const prior = this.tail;
    this.tail = new Promise<void>(resolve => { release = resolve; });
    await prior;
    try { return await fn(); } finally { release(); }
  }
  async get<T>(sql: string, ...args: DbValue[]): Promise<T | undefined> {
    return this.exclusive(async () => this.db.prepare(sql).get(...positional(args) as any[]) as T | undefined);
  }
  async all<T>(sql: string, ...args: DbValue[]): Promise<T[]> {
    return this.exclusive(async () => this.db.prepare(sql).all(...positional(args) as any[]) as T[]);
  }
  async run(sql: string, ...args: DbValue[]): Promise<DbRunResult> {
    return this.exclusive(async () => {
      const result = this.db.prepare(sql).run(...positional(args) as any[]);
      return { changes: Number(result.changes), lastInsertRowid: result.lastInsertRowid };
    });
  }
  async exec(sql: string): Promise<void> { await this.exclusive(async () => { this.db.exec(sql); }); }
  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    return this.exclusive(async () => {
      this.db.exec('BEGIN IMMEDIATE');
      try {
        const result = await this.transactionContext.run(true, () => fn(this));
        this.db.exec('COMMIT');
        return result;
      } catch (error) {
        this.db.exec('ROLLBACK');
        throw error;
      }
    });
  }
  async close(): Promise<void> { await this.exclusive(async () => this.db.close()); }
  prepare(sql: string): AsyncStatement {
    return { get: (...args) => this.get(sql, ...args), all: (...args) => this.all(sql, ...args), run: (...args) => this.run(sql, ...args) };
  }
}

class TursoClient implements DbClient {
  readonly driver = 'turso' as const;
  constructor(private readonly client: any, private readonly transactionClient?: any) {}
  private get executor(): any { return this.transactionClient ?? this.client; }
  async get<T>(sql: string, ...args: DbValue[]): Promise<T | undefined> {
    const result = await this.executor.execute({ sql, args: positional(args) });
    return result.rows[0] as T | undefined;
  }
  async all<T>(sql: string, ...args: DbValue[]): Promise<T[]> {
    const result = await this.executor.execute({ sql, args: positional(args) });
    return result.rows as T[];
  }
  async run(sql: string, ...args: DbValue[]): Promise<DbRunResult> {
    const result = await this.executor.execute({ sql, args: positional(args) });
    return { changes: Number(result.rowsAffected), lastInsertRowid: result.lastInsertRowid ?? 0 };
  }
  async exec(sql: string): Promise<void> {
    for (const statement of splitStatements(sql)) await this.executor.execute(statement);
  }
  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.transactionClient) return fn(this);
    const tx = await this.client.transaction('write');
    const scoped = new TursoClient(this.client, tx);
    try { const result = await fn(scoped); await tx.commit(); return result; }
    catch (error) { await tx.rollback(); throw error; }
  }
  async close(): Promise<void> { if (!this.transactionClient) await this.client.close(); }
  prepare(sql: string): AsyncStatement {
    return { get: (...args) => this.get(sql, ...args), all: (...args) => this.all(sql, ...args), run: (...args) => this.run(sql, ...args) };
  }
}

export async function runMigrations(db: DbClient): Promise<void> {
  await db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = await db.get<{ version: string }>('SELECT version FROM schema_migrations WHERE version=?', '0001_init');
  if (applied) return;
  await db.transaction(async tx => {
    const alreadyApplied = await tx.get('SELECT version FROM schema_migrations WHERE version=?', '0001_init');
    if (alreadyApplied) return;
    for (const statement of splitStatements(INIT_SQL)) await tx.exec(statement);
    await tx.run('INSERT INTO schema_migrations(version,applied_at) VALUES(?,?)', '0001_init', new Date().toISOString());
  });
}

export async function openDb(path = process.env.DATABASE_PATH ?? './data/trip-slip-keeper.sqlite'): Promise<DbClient> {
  if (process.env.TURSO_DATABASE_URL) {
    const client = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
    const db = new TursoClient(client);
    await runMigrations(db);
    return db;
  }
  if (path !== ':memory:') mkdirSync(dirname(resolve(/*turbopackIgnore: true*/ path)), { recursive: true });
  const sqlite = new DatabaseSync(path);
  sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (path !== ':memory:') sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  const db = new SqliteClient(sqlite);
  await runMigrations(db);
  return db;
}

const globalDb = globalThis as typeof globalThis & { __tskDbPromise?: Promise<DbClient> };
export function getDb(): Promise<DbClient> {
  if (!globalDb.__tskDbPromise) globalDb.__tskDbPromise = openDb().catch(error => { delete globalDb.__tskDbPromise; throw error; });
  return globalDb.__tskDbPromise;
}
export async function closeDbForTests(): Promise<void> {
  const db = await globalDb.__tskDbPromise;
  if (db) await db.close();
  delete globalDb.__tskDbPromise;
}
