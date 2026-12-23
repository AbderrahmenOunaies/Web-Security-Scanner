import { describe, expect, it } from 'vitest';
import { ContentSecurityPolicyCheck } from './content-security-policy.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const run = (value?: string) => new ContentSecurityPolicyCheck().execute({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https: { requestedUrl: 'https://example.com', response: { statusCode: 200, headers: value ? { 'content-security-policy': value } : {}, body: Buffer.alloc(0), url: 'https://example.com' } } } as ScannerContext);
describe('ContentSecurityPolicyCheck', () => { it('passes a policy with default-src', async () => { await expect(run("default-src 'self'")).resolves.toMatchObject({ status: 'PASS', findings: [] }); }); it('fails when missing', async () => { await expect(run()).resolves.toMatchObject({ status: 'FAIL', findings: [{ checkName: 'content-security-policy' }] }); }); });
