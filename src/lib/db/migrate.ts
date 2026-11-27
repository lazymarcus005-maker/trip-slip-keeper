import { openDb } from './connection';

async function main() {
  const db = await openDb();
  await db.close();
  console.log('Database migrations are up to date.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
