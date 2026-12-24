import { vi } from 'vitest';
import {
  assertPublicAddresses,
  createDnsChallenge,
  createFileChallenge,
  generateVerificationToken,
  isPublicAddress,
  matchesDnsTxt,
  matchesVerificationFile,
  normalizeVerificationDomain,
  readResponseWithLimit,
  validateRedirectTarget,
  withTimeout,
} from './verification.utils.js';

const token = 'a'.repeat(64);

describe('verification utilities', () => {
  it('generates unique fixed-format tokens', () => {
    const a = generateVerificationToken();
    const b = generateVerificationToken();

    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(b).not.toBe(a);
  });

  it('builds and validates challenges', () => {
    expect(createDnsChallenge('Example.COM.', token)).toEqual({
      name: '_webguard.example.com',
      type: 'TXT',
      value: `webguard-verification=${token}`,
    });

    expect(createFileChallenge(token).path).toBe(
      '/.well-known/webguard-verification.txt',
    );

    expect(matchesDnsTxt([['"webguard-verification=', token]], token)).toBe(
      true,
    );

    expect(
      matchesDnsTxt(
        ['webguard-verification=other', `webguard-verification=${token}x`],
        token,
      ),
    ).toBe(false);

    expect(matchesVerificationFile(token, token)).toBe(true);
    expect(() => createFileChallenge('bad')).toThrow();
  });

  it('normalizes domains and rejects unsafe forms', () => {
    expect(normalizeVerificationDomain('HTTPS://Example.COM./')).toBe(
      'example.com',
    );

    expect(normalizeVerificationDomain('ä¾‹ãˆ.ãƒ†ã‚¹ãƒˆ')).toMatch(/^xn--/);

    for (const value of [
      'localhost',
      'host.local',
      '10.0.0.1',
      'https://user:pass@example.com',
      'ftp://example.com',
      'bad_domain.example',
      'example..com',
      'https://example.com:8080/',
      'https://[::1]/',
      'exampleã€‚com',
      'https://example%2ecom/',
    ]) {
      expect(() => normalizeVerificationDomain(value)).toThrow();
    }
  });

  it('blocks special IPv4 ranges', () => {
    const blocked = [
      '0.1.2.3',
      '10.0.0.1',
      '100.64.0.1',
      '127.0.0.1',
      '169.254.1.1',
      '172.16.0.1',
      '192.0.0.1',
      '192.0.2.1',
      '192.168.1.1',
      '198.18.0.1',
      '198.51.100.1',
      '203.0.113.1',
      '224.0.0.1',
      '240.0.0.1',
    ];

    for (const address of blocked) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  it('blocks special IPv6 ranges', () => {
    const blocked = [
      '::',
      '::1',
      'fc00::1',
      'fe80::1',
      'ff02::1',
      '2001:db8::1',
      '2001::1',
      '2001:1::1',
      '2001:2::1',
      '2001:10::1',
      '2001:20::1',
      '2002::1',
      '3fff::1',
      '64:ff9b::808:808',
      '64:ff9b:1::1',
    ];

    for (const address of blocked) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  it('blocks IPv4-mapped and IPv4-compatible IPv6 addresses', () => {
    for (const address of [
      '::ffff:127.0.0.1',
      '::ffff:10.0.0.1',
      '::ffff:7f00:1',
      '::ffff:c0a8:101',
      '::ffff:a9fe:a9fe',
      '::127.0.0.1',
      '::10.0.0.1',
    ]) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  it('accepts legitimate globally routable IPv4 and IPv6 addresses', () => {
    for (const address of [
      '8.8.8.8',
      '93.184.216.34',
      '2001:4860:4860::8888',
      '2606:4700:4700::1111',
    ]) {
      expect(isPublicAddress(address)).toBe(true);
    }
  });

  it('accepts publicly mapped IPv4 addresses', () => {
    expect(isPublicAddress('::ffff:93.184.216.34')).toBe(true);
  });

  it('rejects malformed IP addresses', () => {
    for (const address of ['', 'not-an-ip', '999.999.999.999', '2001:::1']) {
      expect(isPublicAddress(address)).toBe(false);
    }
  });

  it('rejects address lists containing any blocked address', () => {
    expect(() => assertPublicAddresses(['93.184.216.34'])).not.toThrow();

    expect(() =>
      assertPublicAddresses(['93.184.216.34', '127.0.0.1']),
    ).toThrow();

    expect(() => assertPublicAddresses([])).toThrow();
  });

  it('validates redirects and explicit port policy', () => {
    expect(
      validateRedirectTarget('https://example.com/path', 'example.com'),
    ).toContain('https://example.com/path');

    for (const target of [
      'http://user:pass@example.com',
      'ftp://example.com',
      'https://evil.example',
      'https://example.com:8443',
    ]) {
      expect(() => validateRedirectTarget(target, 'example.com')).toThrow();
    }
  });

  it('aborts callback operations on timeout and cleans up', async () => {
    let signal: AbortSignal | undefined;

    await expect(
      withTimeout((s) => {
        signal = s;
        return new Promise((resolve) => setTimeout(resolve, 30));
      }, 5),
    ).rejects.toThrow('timed out');

    expect(signal?.aborted).toBe(true);
    expect(() => withTimeout(Promise.resolve(), 0)).toThrow();
  });

  it('cancels streams and enforces size arguments and content length', async () => {
    const cancel = vi.fn();

    const body = (async function* () {
      yield new Uint8Array(3);
      yield new Uint8Array(3);
    })();

    Object.assign(body, { cancel });

    await expect(readResponseWithLimit({ body }, 5)).rejects.toThrow(
      'size limit',
    );

    expect(cancel).toHaveBeenCalled();

    await expect(
      readResponseWithLimit(
        {
          headers: { get: () => '6' },
          body: (async function* () {
            yield new Uint8Array(1);
          })(),
        },
        5,
      ),
    ).rejects.toThrow('size limit');

    await expect(
      readResponseWithLimit(
        {
          body: (async function* () {})(),
        },
        0,
      ),
    ).rejects.toThrow('positive');
  });
});
