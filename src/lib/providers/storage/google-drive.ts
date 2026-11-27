import { LocalDriveMirror } from './local-mirror';
import type { StorageAdapter } from './types';

export class GoogleDriveAdapter implements StorageAdapter {
  readonly mode = 'google_drive' as const;
  private local = new LocalDriveMirror();
  private token: string | null = process.env.GOOGLE_DRIVE_ACCESS_TOKEN ?? null;
  private tokenExpiresAt = this.token ? Date.now() + 45 * 60_000 : 0;
  private folders = new Map<string, { Receipts: string; Exports: string }>();

  private async access(force = false): Promise<string> {
    if (!force && this.token && Date.now() < this.tokenExpiresAt - 60_000) return this.token;
    const body = new URLSearchParams({ client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? '', client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? '', refresh_token: process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? '', grant_type: 'refresh_token' });
    const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
    if (!response.ok) throw new Error('Google Drive authentication failed');
    const result = await response.json() as { access_token: string; expires_in?: number };
    this.token = result.access_token;
    this.tokenExpiresAt = Date.now() + (result.expires_in ?? 3600) * 1000;
    return this.token;
  }

  private async request(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
    const token = await this.access();
    const response = await fetch(`https://www.googleapis.com/drive/v3${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers } });
    if (response.status === 401 && retry) {
      this.token = null;
      await this.access(true);
      return this.request(path, init, false);
    }
    return response;
  }

  async ensureTripFolder(i: { tripId: string; tripName: string }) {
    const local = await this.local.ensureTripFolder(i);
    try {
      const make = async (name: string, parent?: string) => {
        const r = await this.request('/files?fields=id', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) }) });
        if (!r.ok) throw new Error('Google Drive folder creation failed');
        return (await r.json() as { id: string }).id;
      };
      const folderId = await make(i.tripName, process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID);
      const Receipts = await make('Receipts', folderId), Exports = await make('Exports', folderId);
      this.folders.set(i.tripId, { Receipts, Exports });
      return { storageMode: this.mode, syncStatus: 'synced', folderId, receiptsFolderId: Receipts, exportsFolderId: Exports, syncError: null };
    } catch { return { ...local, storageMode: this.mode, syncStatus: 'sync_failed', syncError: 'Google Drive folder sync failed' }; }
  }

  async uploadReceipt(i: { tripId: string; receiptsFolderId?: string | null; safeFileName: string; mimeType: string; bytes: Uint8Array }) { return this.upload(i, 'Receipts', i.receiptsFolderId); }
  async uploadExport(i: { tripId: string; exportsFolderId?: string | null; fileName: string; mimeType: string; bytes: Uint8Array }) { return this.upload(i, 'Exports', i.exportsFolderId); }

  private async upload(i: any, folder: 'Receipts' | 'Exports', folderId?: string | null) {
    let cache: any = { storageMode: this.mode, syncStatus: 'sync_failed', localPath: null, driveFileId: null, driveWebViewLink: null, syncError: null };
    try { cache = folder === 'Receipts' ? await this.local.uploadReceipt(i) : await this.local.uploadExport(i); }
    catch { /* Vercel's temp cache is optional; Drive remains authoritative. */ }
    try {
      const parent = folderId || this.folders.get(i.tripId)?.[folder];
      const metadata = JSON.stringify({ name: i.safeFileName ?? i.fileName, mimeType: i.mimeType, ...(parent ? { parents: [parent] } : {}) });
      const boundary = `tsk${Date.now()}`;
      const body = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${i.mimeType}\r\n\r\n`), Buffer.from(i.bytes), Buffer.from(`\r\n--${boundary}--`)]);
      const r = await this.request('/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body });
      if (!r.ok) throw new Error('Google Drive upload failed');
      const data = await r.json() as any;
      return { ...cache, storageMode: this.mode, syncStatus: 'synced' as const, driveFileId: data.id, driveWebViewLink: data.webViewLink, syncError: null };
    } catch { return { ...cache, storageMode: this.mode, syncStatus: 'sync_failed' as const, syncError: 'Google Drive upload failed' }; }
  }

  async readFile(i: { localPath: string | null; driveFileId: string | null }): Promise<Uint8Array> {
    if (i.localPath) try { return await this.local.readFile(i); } catch { /* cold start cleared the local cache */ }
    if (!i.driveFileId) throw new Error('File not found');
    const response = await this.request(`/files/${encodeURIComponent(i.driveFileId)}?alt=media`);
    if (!response.ok) throw new Error(`Google Drive download failed (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }

  async deleteFile(i: { localPath: string | null; driveFileId: string | null }) {
    if (i.driveFileId) { const r = await this.request(`/files/${encodeURIComponent(i.driveFileId)}`, { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw new Error('Google Drive deletion failed'); }
    return this.local.deleteFile(i);
  }
}
