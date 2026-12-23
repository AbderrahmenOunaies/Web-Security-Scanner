import { describe, expect, it, vi } from 'vitest';
import { ScannerService } from './scanner.service.js';
import type { ScannerContextFactory } from './scanner-context.factory.js';
import type { SecurityCheck } from './contracts/security-check.interface.js';
import type { ScannerContext } from './contracts/scanner-context.js';
const names = ['https-availability','tls-certificate','http-to-https-redirect','content-security-policy','strict-transport-security','x-content-type-options','cookie-security','cors-configuration','server-information-disclosure','referrer-policy'];
const checks = (throwName?: string): SecurityCheck[] => names.map(name => ({ name, execute: vi.fn(async (_context: ScannerContext) => { if (name === throwName) throw new Error('internal'); return { checkName: name, status: 'PASS' as const, details: 'ok', findings: [] }; }) }));
describe('ScannerService', () => {
  it('validates registration and preserves deterministic order', async () => { const factory = { create: vi.fn().mockResolvedValue({}) } as unknown as ScannerContextFactory; const result = await new ScannerService(factory, [...checks()].reverse()).execute('https://example.com'); expect(result.checks.map(c => c.checkName)).toEqual(names); expect(result.checks).toHaveLength(10); });
  it('isolates a failed check and still returns all ten results', async () => { const factory = { create: vi.fn().mockResolvedValue({}) } as unknown as ScannerContextFactory; const result = await new ScannerService(factory, checks('cookie-security')).execute('https://example.com'); expect(result.checks).toHaveLength(10); expect(result.checks.find(c => c.checkName === 'cookie-security')).toMatchObject({ status: 'ERROR', findings: [] }); });
  it('rejects missing or duplicate registrations', () => { const factory = {} as ScannerContextFactory; expect(() => new ScannerService(factory, checks().slice(1))).toThrow(); expect(() => new ScannerService(factory, [...checks().slice(0, 9), checks()[0]])).toThrow(); });
});
