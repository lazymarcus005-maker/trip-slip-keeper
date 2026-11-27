import { getDb } from '../connection';
export const inviteRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM trip_invites WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM trip_invites WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM trip_invites WHERE id=?`, id); }
};
