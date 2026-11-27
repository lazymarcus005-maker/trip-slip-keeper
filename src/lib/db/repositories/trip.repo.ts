import { getDb } from '../connection';
export const tripRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM trips WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM trips WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM trips WHERE id=?`, id); }
};
