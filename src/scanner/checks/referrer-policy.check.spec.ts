import { describe, expect, it } from 'vitest';
import { ReferrerPolicyCheck } from './referrer-policy.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (value?: string) => new ReferrerPolicyCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers: value ? { 'referrer-policy': value } : {}, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('ReferrerPolicyCheck', () => { it('passes a strict policy', async () => { await expect(run('strict-origin')).resolves.toMatchObject({ status: 'PASS' }); }); it('fails a missing policy', async () => { await expect(run()).resolves.toMatchObject({ status: 'FAIL' }); }); });
