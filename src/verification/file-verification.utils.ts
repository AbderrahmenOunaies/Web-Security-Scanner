import { resolve4, resolve6 } from 'node:dns/promises';
import type { LookupFunction } from 'node:net';
import { isIP } from 'node:net';
import { request } from 'node:https';

import {
  assertPublicAddresses,
  createFileChallenge,
  matchesVerificationFile,
  validateRedirectTarget,
  withTimeout,
} from './verification.utils.js';

const MAX_RESPONSE_BYTES = 4096;
const MAX_REDIRECTS = 3;
const TOTAL_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 5000;

function isMissingDnsRecord(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === 'ENODATA' || code === 'ENOTFOUND';
}

function assertTimeRemaining(deadline: number): void {
  if (Date.now() >= deadline) {
    throw new Error('File verification timed out');
  }
}

export async function resolveAndValidatePublicAddress(
  hostname: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<string> {
  const results = await withTimeout(
    Promise.allSettled([resolve4(hostname), resolve6(hostname)]),
    timeoutMs,
  );

  const addresses: string[] = [];

  for (const result of results) {
    if (result.status === 'fulfilled') {
      addresses.push(...result.value);
    } else if (!isMissingDnsRecord(result.reason)) {
      throw new Error('DNS resolution failed');
    }
  }

  assertPublicAddresses(addresses);

  const selectedAddress = addresses[0];

  if (!selectedAddress || isIP(selectedAddress) === 0) {
    throw new Error('Invalid destination address');
  }

  return selectedAddress;
}

export async function requestPinnedHttps(
  url: URL,
  address: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{
  statusCode: number;
  location: string | undefined;
  body: Buffer;
}> {
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    (url.port !== '' && url.port !== '443')
  ) {
    throw new Error('Unsafe verification URL');
  }

  assertPublicAddresses([address]);

  const family = isIP(address);

  if (family === 0) {
    throw new Error('Invalid destination address');
  }

  const lookup: LookupFunction = (_hostname, _options, callback) => {
    callback(null, address, family);
  };

  return new Promise((resolve, reject) => {
    const req = request(
      {
        protocol: 'https:',
        hostname: url.hostname,
        servername: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        lookup,
        signal: AbortSignal.timeout(timeoutMs),
        rejectUnauthorized: true,
        maxHeaderSize: 8192,
        headers: {
          Accept: 'text/plain',
          'Accept-Encoding': 'identity',
          Connection: 'close',
        },
      },
      async (response) => {
        try {
          const contentLength = response.headers['content-length'];

          if (
            typeof contentLength === 'string' &&
            Number.isFinite(Number(contentLength)) &&
            Number(contentLength) > MAX_RESPONSE_BYTES
          ) {
            response.destroy();
            throw new Error('Verification response exceeds size limit');
          }

          const chunks: Buffer[] = [];
          let total = 0;

          for await (const chunk of response) {
            const data = Buffer.from(chunk);
            total += data.length;

            if (total > MAX_RESPONSE_BYTES) {
              response.destroy();
              throw new Error('Verification response exceeds size limit');
            }

            chunks.push(data);
          }

          resolve({
            statusCode: response.statusCode ?? 0,
            location:
              typeof response.headers.location === 'string'
                ? response.headers.location
                : undefined,
            body: Buffer.concat(chunks),
          });
        } catch (error) {
          reject(error);
        }
      },
    );

    req.on('error', reject);
    req.end();
  });
}

export async function verifyFileOwnership(
  websiteUrl: string,
  token: string,
): Promise<boolean> {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;

  const origin = new URL(websiteUrl);

  if (
    origin.protocol !== 'https:' ||
    origin.username ||
    origin.password ||
    (origin.port !== '' && origin.port !== '443')
  ) {
    throw new Error('Unsafe verification URL');
  }

  const originalDomain = origin.hostname;
  const challenge = createFileChallenge(token);

  let currentUrl = new URL(challenge.path, origin.origin);

  for (let redirects = 0; ; redirects++) {
    assertTimeRemaining(deadline);

    validateRedirectTarget(currentUrl.toString(), originalDomain);

    if (currentUrl.pathname !== challenge.path) {
      throw new Error('Unsafe verification redirect path');
    }

    const address = await resolveAndValidatePublicAddress(
      currentUrl.hostname,
      Math.min(REQUEST_TIMEOUT_MS, deadline - Date.now()),
    );

    assertTimeRemaining(deadline);

    const remainingTime = deadline - Date.now();

    const response = await requestPinnedHttps(
      currentUrl,
      address,
      Math.min(REQUEST_TIMEOUT_MS, remainingTime),
    );

    assertTimeRemaining(deadline);

    if (
      response.statusCode >= 300 &&
      response.statusCode < 400 &&
      response.location
    ) {
      if (redirects >= MAX_REDIRECTS) {
        throw new Error('Too many verification redirects');
      }

      currentUrl = new URL(response.location, currentUrl);

      continue;
    }

    if (response.statusCode !== 200) {
      return false;
    }

    return matchesVerificationFile(response.body.toString('utf8'), token);
  }
}
