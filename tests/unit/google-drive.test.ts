import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GoogleDriveAdapter } from '../../src/lib/providers/storage/google-drive';

test('Google Drive refreshes expired tokens, retries 401, uploads, and reads after cache miss', async () => {
  const originalFetch = globalThis.fetch, originalDir = process.env.LOCAL_STORAGE_DIR;
  const dir = await mkdtemp(join(tmpdir(), 'tsk-drive-test-'));
  process.env.LOCAL_STORAGE_DIR = dir;
  let refreshes = 0, driveCalls = 0, uploadCalls = 0;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/token')) { refreshes++; return Response.json({ access_token: `token-${refreshes}`, expires_in: 1 }); }
    if (url.includes('upload/drive/v3')) { uploadCalls++; return Response.json({ id: 'drive-1', webViewLink: 'https://drive.test/1' }); }
    if (url.includes('alt=media')) { driveCalls++; if (driveCalls === 1) return new Response('', { status: 401 }); return new Response(new Uint8Array([137,80,78,71])); }
    throw new Error(`Unexpected fetch ${url}`);
  }) as typeof fetch;
  try {
    const adapter = new GoogleDriveAdapter();
    const uploaded = await adapter.uploadReceipt({ tripId: 'trip', safeFileName: 'a.png', mimeType: 'image/png', bytes: new Uint8Array([1,2,3]) });
    assert.equal(uploadCalls, 1); assert.equal(uploaded.driveFileId, 'drive-1'); assert.equal(uploaded.syncStatus, 'synced');
    const bytes = await adapter.readFile({ localPath: null, driveFileId: 'file id' });
    assert.deepEqual([...bytes], [137,80,78,71]); assert.equal(driveCalls, 2); assert.ok(refreshes >= 2);
  } finally { globalThis.fetch = originalFetch; if (originalDir === undefined) delete process.env.LOCAL_STORAGE_DIR; else process.env.LOCAL_STORAGE_DIR = originalDir; await rm(dir, { recursive: true, force: true }); }
});
