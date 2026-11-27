import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, runMigrations } from '../../src/lib/db/connection';

test('async DbClient migrations are idempotent and transaction errors roll back', async () => {
  const db = await openDb(':memory:');
  try {
    await runMigrations(db);
    await runMigrations(db);
    const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'");
    assert.ok(tables.some(row => row.name === 'expenses'));
    await assert.rejects(db.transaction(async tx => {
      await tx.run("INSERT INTO users(id,name,email,password_hash,created_at,updated_at) VALUES(?,?,?,?,?,?)", 'rollback-user', 'Rollback', 'rollback@test.local', 'x', 'now', 'now');
      throw new Error('rollback');
    }), /rollback/);
    assert.equal(await db.get('SELECT id FROM users WHERE id=?', 'rollback-user'), undefined);
  } finally { await db.close(); }
});
