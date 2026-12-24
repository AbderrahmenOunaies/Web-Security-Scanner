
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resolve4, resolve6 } from 'node:dns/promises';
import { request } from 'node:https';

import {
  resolveAndValidatePublicAddress,
  requestPinnedHttps,
  verifyFileOwnership,
} from './file-verification.utils.js';

vi.mock('node:dns/promises', () => ({
  resolve4: vi.fn(),
  resolve6: vi.fn(),
}));

vi.mock('node:https', () => ({
  request: vi.fn(),
}));

const VALID_TOKEN = 'a'.repeat(64);
const INVALID_TOKEN = 'b'.repeat(64);

const WEBSITE_URL = 'https://example.com';
const VERIFICATION_PATH =
  '/.well-known/webguard-verification.txt';

const PUBLIC_IPV4 = '93.184.216.34';

function dnsError(code: string): NodeJS.ErrnoException {
  const error = new Error(code) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

function mockHttpsResponses(
  responses: Array<{
    statusCode: number;
    body?: string;
    location?: string;
    headers?: Record<string, string>;
  }>,
) {
  let responseIndex = 0;

  vi.mocked(request).mockImplementation(
    ((...args: unknown[]) => {
      const callback = args[1] as
        | ((response: unknown) => void)
        | undefined;

      const req = new EventEmitter() as EventEmitter & {
        end: ReturnType<typeof vi.fn>;
        destroy: ReturnType<typeof vi.fn>;
      };

      req.end = vi.fn(() => {
        const responseConfig = responses[responseIndex++];

        if (!responseConfig) {
          req.emit('error', new Error('No mocked response available'));
          return;
        }

        const response = Object.assign(
          Readable.from([
            Buffer.from(responseConfig.body ?? ''),
          ]),
          {
            statusCode: responseConfig.statusCode,
            headers: {
              ...(responseConfig.headers ?? {}),
              ...(responseConfig.location
                ? { location: responseConfig.location }
                : {}),
            },
          },
        );

        queueMicrotask(() => callback?.(response));
      });

      req.destroy = vi.fn();

      return req as never;
    }) as typeof request,
  );
}

describe('resolveAndValidatePublicAddress', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(resolve4).mockResolvedValue([PUBLIC_IPV4]);
    vi.mocked(resolve6).mockRejectedValue(dnsError('ENODATA'));
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('returns a public IPv4 address', async () => {
    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).resolves.toBe(PUBLIC_IPV4);
  });

  it('returns a public IPv6 address when IPv4 is unavailable', async () => {
    vi.mocked(resolve4).mockRejectedValue(dnsError('ENODATA'));
    vi.mocked(resolve6).mockResolvedValue(['2606:2800:220:1:248:1893:25c8:1946']);

    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).resolves.toBe('2606:2800:220:1:248:1893:25c8:1946');
  });

  it('rejects a hostname with no DNS records', async () => {
    vi.mocked(resolve4).mockRejectedValue(dnsError('ENODATA'));
    vi.mocked(resolve6).mockRejectedValue(dnsError('ENODATA'));

    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).rejects.toThrow();
  });

  it('rejects a private IPv4 address', async () => {
    vi.mocked(resolve4).mockResolvedValue(['192.168.1.10']);

    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).rejects.toThrow();
  });

  it('rejects a hostname if any resolved address is private', async () => {
    vi.mocked(resolve4).mockResolvedValue([
      PUBLIC_IPV4,
      '10.0.0.1',
    ]);

    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).rejects.toThrow();
  });

  it('rejects DNS resolution failures', async () => {
    vi.mocked(resolve4).mockRejectedValue(dnsError('SERVFAIL'));
    vi.mocked(resolve6).mockRejectedValue(dnsError('SERVFAIL'));

    await expect(
      resolveAndValidatePublicAddress('example.com'),
    ).rejects.toThrow('DNS resolution failed');
  });
});

describe('requestPinnedHttps', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('makes an HTTPS request using the validated IP address', async () => {
    mockHttpsResponses([
      {
        statusCode: 200,
        body: VALID_TOKEN,
      },
    ]);

    const result = await requestPinnedHttps(
      new URL(WEBSITE_URL + VERIFICATION_PATH),
      PUBLIC_IPV4,
    );

    expect(result.statusCode).toBe(200);
    expect(result.body.toString()).toBe(VALID_TOKEN);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects HTTP URLs', async () => {
    await expect(
      requestPinnedHttps(
        new URL('http://example.com'),
        PUBLIC_IPV4,
      ),
    ).rejects.toThrow('Unsafe verification URL');

    expect(request).not.toHaveBeenCalled();
  });

  it('rejects URLs containing credentials', async () => {
    await expect(
      requestPinnedHttps(
        new URL('https://user:password@example.com'),
        PUBLIC_IPV4,
      ),
    ).rejects.toThrow('Unsafe verification URL');

    expect(request).not.toHaveBeenCalled();
  });

  it('rejects non-standard ports', async () => {
    await expect(
      requestPinnedHttps(
        new URL('https://example.com:8443'),
        PUBLIC_IPV4,
      ),
    ).rejects.toThrow('Unsafe verification URL');

    expect(request).not.toHaveBeenCalled();
  });

  it('rejects private destination addresses', async () => {
    await expect(
      requestPinnedHttps(
        new URL(WEBSITE_URL),
        '127.0.0.1',
      ),
    ).rejects.toThrow();

    expect(request).not.toHaveBeenCalled();
  });

  it('rejects responses exceeding the size limit', async () => {
    mockHttpsResponses([
      {
        statusCode: 200,
        body: 'x'.repeat(4097),
      },
    ]);

    await expect(
      requestPinnedHttps(
        new URL(WEBSITE_URL),
        PUBLIC_IPV4,
      ),
    ).rejects.toThrow('Verification response exceeds size limit');
  });
});

describe('verifyFileOwnership', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.mocked(resolve4).mockResolvedValue([PUBLIC_IPV4]);
    vi.mocked(resolve6).mockRejectedValue(dnsError('ENODATA'));
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it('accepts a valid verification file without redirects', async () => {
    mockHttpsResponses([
      {
        statusCode: 200,
        body: VALID_TOKEN,
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).resolves.toBe(true);

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects an incorrect verification token', async () => {
    mockHttpsResponses([
      {
        statusCode: 200,
        body: INVALID_TOKEN,
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).resolves.toBe(false);
  });

  it('rejects redirects to another domain', async () => {
    mockHttpsResponses([
      {
        statusCode: 302,
        location: 'https://attacker.example/.well-known/webguard-verification.txt',
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).rejects.toThrow();

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects redirects to HTTP', async () => {
    mockHttpsResponses([
      {
        statusCode: 302,
        location: 'http://example.com/.well-known/webguard-verification.txt',
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).rejects.toThrow();

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects redirects to a different path', async () => {
    mockHttpsResponses([
      {
        statusCode: 302,
        location: 'https://example.com/another-file.txt',
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).rejects.toThrow();

    expect(request).toHaveBeenCalledTimes(1);
  });

  it('accepts a valid same-domain redirect to the verification path', async () => {
    mockHttpsResponses([
      {
        statusCode: 302,
        location: VERIFICATION_PATH,
      },
      {
        statusCode: 200,
        body: VALID_TOKEN,
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).resolves.toBe(true);

    expect(request).toHaveBeenCalledTimes(2);
    expect(resolve4).toHaveBeenCalledTimes(2);
  });

  it('rejects more than three redirects', async () => {
    mockHttpsResponses([
      {
        statusCode: 302,
        location: VERIFICATION_PATH,
      },
      {
        statusCode: 302,
        location: VERIFICATION_PATH,
      },
      {
        statusCode: 302,
        location: VERIFICATION_PATH,
      },
      {
        statusCode: 302,
        location: VERIFICATION_PATH,
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).rejects.toThrow('Too many verification redirects');

    expect(request).toHaveBeenCalledTimes(4);
  });

  it('rejects websites that do not use HTTPS', async () => {
    await expect(
      verifyFileOwnership(
        'http://example.com',
        VALID_TOKEN,
      ),
    ).rejects.toThrow('Unsafe verification URL');

    expect(request).not.toHaveBeenCalled();
  });

  it('rejects website URLs containing credentials', async () => {
    await expect(
      verifyFileOwnership(
        'https://user:password@example.com',
        VALID_TOKEN,
      ),
    ).rejects.toThrow('Unsafe verification URL');

    expect(request).not.toHaveBeenCalled();
  });

  it('returns false when the verification file is not found', async () => {
    mockHttpsResponses([
      {
        statusCode: 404,
        body: 'Not Found',
      },
    ]);

    await expect(
      verifyFileOwnership(WEBSITE_URL, VALID_TOKEN),
    ).resolves.toBe(false);
  });
});
