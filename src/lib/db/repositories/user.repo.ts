import { getDb } from '../connection';
const table = 'users';
export const userRepository = {
  findById(id: string) { return getDb().prepare(`SELECT * FROM ${table} WHERE id=?`).get(id); },
  listByTrip(tripId: string) { return getDb().prepare(`SELECT * FROM ${table} WHERE trip_id=?`).all(tripId); },
  remove(id: string) { return getDb().prepare(`DELETE FROM ${table} WHERE id=?`).run(id); }
};
