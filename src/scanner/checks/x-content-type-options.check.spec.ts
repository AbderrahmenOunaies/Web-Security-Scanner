import { describe, expect, it } from 'vitest';
import { ContentTypeOptionsCheck } from './x-content-type-options.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (value?: string) => new ContentTypeOptionsCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers: value ? { 'x-content-type-options': value } : {}, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('ContentTypeOptionsCheck', () => { it('passes nosniff', async () => { await expect(run('nosniff')).resolves.toMatchObject({ status: 'PASS' }); }); it('fails a missing header', async () => { await expect(run()).resolves.toMatchObject({ status: 'FAIL' }); }); });
