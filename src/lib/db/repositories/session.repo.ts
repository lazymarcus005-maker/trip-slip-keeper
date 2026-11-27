import { getDb } from '../connection';
export const sessionRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM sessions WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM sessions WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM sessions WHERE id=?`, id); }
};
