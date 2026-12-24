import { describe, expect, it } from 'vitest';
import { CookieSecurityCheck } from './cookie-security.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (cookies?: string[]) => new CookieSecurityCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers: cookies ? { 'set-cookie': cookies } : {}, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('CookieSecurityCheck', () => { it('preserves and evaluates multiple Set-Cookie values', async () => { await expect(run(['a=1; Secure; HttpOnly', 'b=2'])).resolves.toMatchObject({ status: 'FAIL', findings: [{ checkName: 'cookie-security' }] }); }); it('passes when no cookies are set', async () => { await expect(run()).resolves.toMatchObject({ status: 'PASS' }); }); });
