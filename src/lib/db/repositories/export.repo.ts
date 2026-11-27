import { getDb } from '../connection';
export const exportRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM exports WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM exports WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM exports WHERE id=?`, id); }
};
