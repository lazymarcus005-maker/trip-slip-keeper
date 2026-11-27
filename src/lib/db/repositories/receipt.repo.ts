import { getDb } from '../connection';
export const receiptRepository = {
  async findById(id: string) { return (await getDb()).get(`SELECT * FROM receipts WHERE id=?`, id); },
  async listByTrip(tripId: string) { return (await getDb()).all(`SELECT * FROM receipts WHERE trip_id=?`, tripId); },
  async remove(id: string) { return (await getDb()).run(`DELETE FROM receipts WHERE id=?`, id); }
};
