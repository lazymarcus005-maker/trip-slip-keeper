import { getDb } from '../connection';
export const expenseRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM expenses WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM expenses WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM expenses WHERE id=?`, id); }
};
