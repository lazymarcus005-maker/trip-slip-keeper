import test from 'node:test';
import assert from 'node:assert/strict';
import { getReceiptExtractor } from '../../src/lib/providers/ai';

test('Gemini uses the supported schema and parses a review-required draft', async () => {
  const oldFetch = globalThis.fetch, oldProvider = process.env.AI_PROVIDER, oldKey = process.env.GEMINI_API_KEY, oldModel = process.env.GEMINI_MODEL;
  process.env.AI_PROVIDER = 'gemini'; process.env.GEMINI_API_KEY = 'test-key'; delete process.env.GEMINI_MODEL;
  let requestedUrl = '', requestBody: any;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    requestedUrl = String(input); requestBody = JSON.parse(String(init?.body));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ expenseDate: '2026-11-20', merchant: 'Cafe', category: 'food', totalMinor: 1250, currency: 'THB', items: [] }) }] } }] });
  }) as typeof fetch;
  try {
    const out = await getReceiptExtractor().extract({ bytes: new Uint8Array([1]), mimeType: 'image/png', originalFileName: 'receipt.png', tripCurrency: 'THB' });
    assert.match(requestedUrl, /gemini-3\.5-flash-lite:generateContent/);
    const schema = requestBody.generationConfig.responseSchema;
    assert.equal(schema.type, 'OBJECT');
    assert.equal(schema.properties.items.type, 'ARRAY');
    const encoded = JSON.stringify(schema);
    assert.doesNotMatch(encoded, /"type":\s*\[/); assert.doesNotMatch(encoded, /additionalProperties/);
    assert.equal(out.draft.needsReview, true); assert.equal(out.draft.totalMinor, 1250);
  } finally { globalThis.fetch = oldFetch; for (const [key, value] of [['AI_PROVIDER',oldProvider],['GEMINI_API_KEY',oldKey],['GEMINI_MODEL',oldModel]] as const) value === undefined ? delete process.env[key] : process.env[key] = value; }
});
