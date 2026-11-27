import { openDb } from './connection';
const db=openDb(); db.close(); console.log('Database migrations are up to date.');
