import { describe, expect, it, vi } from 'vitest';
import { ScannerContextFactory } from './scanner-context.factory.js';
import type { SafeHttpClient } from './transport/safe-http-client.js';
describe('ScannerContextFactory', () => {
  it('observes HTTP first and reuses an HTTPS redirect response', async () => {
    const client = { get: vi.fn().mockResolvedValue({ statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'https://example.com/path' }) } as unknown as SafeHttpClient;
    const context = await new ScannerContextFactory(client).create('https://example.com/path');
    expect(client.get).toHaveBeenCalledTimes(1);
    expect(context.http.response).toBe(context.https.response);
    expect(context.http.requestedUrl).toMatch(/^http:/);
  });
  it('obtains HTTPS independently when HTTP does not redirect', async () => {
    const client = { get: vi.fn().mockResolvedValueOnce({ statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'http://example.com/path' }).mockResolvedValueOnce({ statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'https://example.com/path' }) } as unknown as SafeHttpClient;
    const context = await new ScannerContextFactory(client).create('https://example.com/path');
    expect(client.get).toHaveBeenCalledTimes(2);
    expect(context.https.response?.url).toMatch(/^https:/);
  });
});
