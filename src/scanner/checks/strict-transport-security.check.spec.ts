import { describe, expect, it } from 'vitest';
import { StrictTransportSecurityCheck } from './strict-transport-security.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (value?: string) => new StrictTransportSecurityCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers: value ? { 'strict-transport-security': value } : {}, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('StrictTransportSecurityCheck', () => { it('passes configured HSTS', async () => { await expect(run('max-age=31536000')).resolves.toMatchObject({ status: 'PASS' }); }); it('fails missing HSTS', async () => { await expect(run()).resolves.toMatchObject({ status: 'FAIL' }); }); });
