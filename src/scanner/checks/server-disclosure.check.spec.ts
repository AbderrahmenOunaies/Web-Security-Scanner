import { describe, expect, it } from 'vitest';
import { ServerDisclosureCheck } from './server-disclosure.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (headers: Record<string, string>) => new ServerDisclosureCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('ServerDisclosureCheck', () => { it('flags versioned server headers', async () => { await expect(run({ server: 'nginx/1.25' })).resolves.toMatchObject({ status: 'FAIL', findings: [{ severity: 'LOW' }] }); }); it('passes non-versioned headers', async () => { await expect(run({ server: 'nginx' })).resolves.toMatchObject({ status: 'PASS' }); }); });
