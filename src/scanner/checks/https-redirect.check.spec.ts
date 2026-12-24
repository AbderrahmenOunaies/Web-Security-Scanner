import { describe, expect, it } from 'vitest';
import { HttpsRedirectCheck } from './https-redirect.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const base = (http: ScannerContext['http']): ScannerContext => ({ targetUrl: 'https://example.com', http, https: { requestedUrl: 'https://example.com' } });
describe('HttpsRedirectCheck', () => {
  it('passes an HTTP to HTTPS redirect', async () => { await expect(new HttpsRedirectCheck().execute(base({ requestedUrl: 'http://example.com', finalUrl: 'https://example.com', response: { statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'https://example.com' } }))).resolves.toMatchObject({ status: 'PASS' }); });
  it('reports a missing redirect separately from transport failure', async () => { await expect(new HttpsRedirectCheck().execute(base({ requestedUrl: 'http://example.com', finalUrl: 'http://example.com', response: { statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'http://example.com' } }))).resolves.toMatchObject({ status: 'FAIL', findings: [{ severity: 'MEDIUM' }] }); await expect(new HttpsRedirectCheck().execute(base({ requestedUrl: 'http://example.com', failure: { kind: 'TIMEOUT', publicCode: 'TRANSPORT_UNAVAILABLE' } }))).resolves.toMatchObject({ status: 'ERROR' }); });
});
