import { describe, expect, it } from 'vitest';
import { TlsCertificateCheck } from './tls-certificate.check.js';
import type { ScannerContext } from '../contracts/scanner-context.js';
const base = (https: ScannerContext['https']): ScannerContext => ({ targetUrl: 'https://example.com', http: { requestedUrl: 'http://example.com' }, https });
describe('TlsCertificateCheck', () => {
  it('passes an authorized certificate', async () => { await expect(new TlsCertificateCheck().execute(base({ requestedUrl: 'https://example.com', response: { statusCode: 200, headers: {}, body: Buffer.alloc(0), url: 'https://example.com', certificate: { authorized: true } } }))).resolves.toMatchObject({ status: 'PASS', findings: [] }); });
  it('creates a finding for a certificate validation failure', async () => { await expect(new TlsCertificateCheck().execute(base({ requestedUrl: 'https://example.com', failure: { kind: 'TLS_CERTIFICATE_FAILURE', publicCode: 'TRANSPORT_UNAVAILABLE' } }))).resolves.toMatchObject({ status: 'FAIL', findings: [{ checkName: 'tls-certificate', severity: 'HIGH' }] }); });
  it('does not turn an unavailable handshake into a false certificate finding', async () => { await expect(new TlsCertificateCheck().execute(base({ requestedUrl: 'https://example.com', failure: { kind: 'TLS_HANDSHAKE_FAILURE', publicCode: 'TRANSPORT_UNAVAILABLE' } }))).resolves.toMatchObject({ status: 'ERROR', findings: [] }); });
});
