import { describe, expect, it } from 'vitest';
import { HttpsAvailabilityCheck } from './https-availability.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';

const context = (https: ScannerContext['https']): ScannerContext => ({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https });

describe('HttpsAvailabilityCheck', () => {
  it('passes when HTTPS returns a response', async () => {
    await expect(new HttpsAvailabilityCheck().execute(context({ requestedUrl: 'https://example.com', response: { statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'https://example.com' } }))).resolves.toMatchObject({ status: 'PASS', findings: [] });
  });
  it('returns ERROR when HTTPS transport fails', async () => {
    await expect(new HttpsAvailabilityCheck().execute(context({ requestedUrl: 'https://example.com', failure: { kind: 'TIMEOUT', publicCode: 'TRANSPORT_UNAVAILABLE' } }))).resolves.toMatchObject({ status: 'ERROR', findings: [] });
  });
});
