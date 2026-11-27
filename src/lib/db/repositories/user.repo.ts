import { getDb } from '../connection';
export const userRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM users WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM users WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM users WHERE id=?`, id); }
};
