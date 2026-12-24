import { isIP } from 'node:net';
import { randomBytes } from 'node:crypto';
import { domainToASCII } from 'node:url';

const TOKEN = /^[a-f0-9]{64}$/;

const IPV4_BLOCKED: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const IPV6_BLOCKED: Array<[string, number]> = [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['2001:db8::', 32],
  ['2001::', 32],
  ['2001:1::', 32],
  ['2001:2::', 48],
  ['2001:10::', 28],
  ['2001:20::', 28],
  ['2002::', 16],
  ['3fff::', 20],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
];

function ipv4Value(value: string): bigint | undefined {
  const parts = value.split('.');

  if (
    parts.length !== 4 ||
    parts.some((part) => !/^[0-9]{1,3}$/.test(part) || Number(part) > 255)
  ) {
    return undefined;
  }

  return parts.reduce((n, part) => (n << 8n) + BigInt(part), 0n);
}

function ipv6Value(value: string): bigint | undefined {
  const halves = value
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('::');

  if (halves.length > 2) return undefined;

  const expand = (items: string[]) => {
    const out: string[] = [];

    for (const item of items) {
      if (item.includes('.')) {
        const v = ipv4Value(item);

        if (v === undefined) return undefined;

        out.push(((v >> 16n) & 65535n).toString(16), (v & 65535n).toString(16));
      } else {
        out.push(item);
      }
    }

    return out;
  };

  const left = expand(halves[0] ? halves[0].split(':') : []);
  const right = expand(
    halves.length === 2 && halves[1] ? halves[1].split(':') : [],
  );

  if (
    !left ||
    !right ||
    (halves.length === 1 && left.length !== 8) ||
    (halves.length === 2 && left.length + right.length >= 8) ||
    left.concat(right).some((group) => !/^[0-9a-f]{1,4}$/i.test(group))
  ) {
    return undefined;
  }

  const groups =
    halves.length === 2
      ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
      : left;

  return groups.reduce((n, group) => (n << 16n) + BigInt(`0x${group}`), 0n);
}

function inCidr(address: string, cidr: string, prefix: number): boolean {
  const version = isIP(address);
  const bits = version === 4 ? 32 : 128;
  const parse = version === 4 ? ipv4Value : ipv6Value;

  const a = parse(address);
  const b = parse(cidr);

  if (a === undefined || b === undefined) return false;

  const mask =
    prefix === 0 ? 0n : ((1n << BigInt(bits)) - 1n) << BigInt(bits - prefix);

  return (a & mask) === (b & mask);
}

function validToken(token: string): void {
  if (!TOKEN.test(token)) {
    throw new Error('Invalid verification token');
  }
}

export function generateVerificationToken(): string {
  return randomBytes(32).toString('hex');
}

export function normalizeVerificationDomain(input: string): string {
  const value = input.trim();

  if (!value || value.includes('%')) {
    throw new Error('Invalid domain');
  }

  let hostname = value;

  if (value.includes('://')) {
    let parsed: URL;

    try {
      parsed = new URL(value);
    } catch {
      throw new Error('Invalid domain');
    }

    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error('Invalid domain');
    }

    hostname = parsed.hostname;

    if (
      parsed.port &&
      !(
        (parsed.protocol === 'http:' && parsed.port === '80') ||
        (parsed.protocol === 'https:' && parsed.port === '443')
      )
    ) {
      throw new Error('Non-standard ports are not allowed');
    }
  }

  if (/[\u3002\uff0e\uff61%[\]\\]/.test(hostname)) {
    throw new Error('Invalid domain');
  }

  const ascii = domainToASCII(hostname.replace(/\.$/, '')).toLowerCase();

  if (
    isIP(ascii) ||
    ascii === 'localhost' ||
    ascii.endsWith('.localhost') ||
    ascii.endsWith('.local') ||
    ascii.endsWith('.internal')
  ) {
    throw new Error('Public domain required');
  }

  if (
    ascii.length > 253 ||
    ascii.split('.').length < 2 ||
    ascii
      .split('.')
      .some(
        (label) =>
          !label ||
          label.length > 63 ||
          !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
      )
  ) {
    throw new Error('Invalid domain');
  }

  return ascii;
}

export function createDnsChallenge(domain: string, token: string) {
  validToken(token);

  return {
    name: `_webguard.${normalizeVerificationDomain(domain)}`,
    type: 'TXT',
    value: `webguard-verification=${token}`,
  };
}

export function createFileChallenge(token: string) {
  validToken(token);

  return {
    path: '/.well-known/webguard-verification.txt',
    expectedContent: token,
  };
}

export function matchesDnsTxt(
  records: Array<string | string[]>,
  token: string,
): boolean {
  validToken(token);

  const expected = `webguard-verification=${token}`;

  return records.some(
    (record) =>
      (Array.isArray(record) ? record.join('') : record).replace(
        /^"|"$/g,
        '',
      ) === expected,
  );
}

export function matchesVerificationFile(
  content: string,
  token: string,
): boolean {
  validToken(token);
  return content === token;
}

export function isPublicAddress(address: string): boolean {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(normalized);

  if (version === 4) {
    return !IPV4_BLOCKED.some(([range, prefix]) =>
      inCidr(normalized, range, prefix),
    );
  }

  if (version === 6) {
    const value = ipv6Value(normalized);

    if (value === undefined) return false;

    const high96 = value >> 32n;

    if (high96 === 0xffffn) {
      const embedded = value & 0xffffffffn;

      const mapped = [
        Number((embedded >> 24n) & 255n),
        Number((embedded >> 16n) & 255n),
        Number((embedded >> 8n) & 255n),
        Number(embedded & 255n),
      ].join('.');

      return isPublicAddress(mapped);
    }

    if (high96 === 0n) return false;

    return !IPV6_BLOCKED.some(([range, prefix]) =>
      inCidr(normalized, range, prefix),
    );
  }

  return false;
}

export function assertPublicAddresses(addresses: string[]): void {
  if (
    !addresses.length ||
    addresses.some((address) => !isPublicAddress(address))
  ) {
    throw new Error('Destination resolves to a blocked address');
  }
}

export function validateRedirectTarget(
  target: string,
  originalDomain: string,
): string {
  let url: URL;

  try {
    url = new URL(target);
  } catch {
    throw new Error('Unsafe redirect');
  }

  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error('Unsafe redirect');
  }

  const domain = normalizeVerificationDomain(url.hostname);
  const original = normalizeVerificationDomain(originalDomain);

  if (
    url.port &&
    !(
      (url.protocol === 'http:' && url.port === '80') ||
      (url.protocol === 'https:' && url.port === '443')
    )
  ) {
    throw new Error('Non-standard redirect ports are not allowed');
  }

  if (domain !== original) {
    throw new Error('Redirect leaves the verified domain');
  }

  return url.toString();
}

/** Only the callback form can cancel underlying work. Promise form cannot abort its operation. */
export function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  milliseconds: number,
): Promise<T>;

export function withTimeout<T>(
  operation: Promise<T>,
  milliseconds: number,
): Promise<T>;

export function withTimeout<T>(
  operation: Promise<T> | ((signal: AbortSignal) => Promise<T>),
  milliseconds: number,
): Promise<T> {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
    throw new Error('Timeout must be positive and finite');
  }

  const controller = new AbortController();

  const task =
    typeof operation === 'function' ? operation(controller.signal) : operation;

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error('Verification request timed out'));
    }, milliseconds);

    task.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

type LimitedResponse = {
  body?: AsyncIterable<Uint8Array>;
  headers?: {
    get(name: string): string | null;
  };
};

export async function readResponseWithLimit(
  response: LimitedResponse,
  maxBytes: number,
): Promise<Buffer> {
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new Error('Maximum response size must be positive and finite');
  }

  const declared = response.headers?.get('content-length');

  if (
    declared &&
    Number.isFinite(Number(declared)) &&
    Number(declared) > maxBytes
  ) {
    throw new Error('Verification response exceeds size limit');
  }

  if (!response.body) {
    throw new Error('Response has no body');
  }

  const chunks: Buffer[] = [];
  let total = 0;

  const stop = () => {
    const body = response.body as AsyncIterable<Uint8Array> & {
      cancel?: () => Promise<void> | void;
      destroy?: () => void;
    };

    if (body.cancel) {
      void body.cancel();
    } else if (body.destroy) {
      body.destroy();
    }
  };

  try {
    for await (const chunk of response.body) {
      total += chunk.byteLength;

      if (total > maxBytes) {
        stop();
        throw new Error('Verification response exceeds size limit');
      }

      chunks.push(Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
  } catch (error) {
    stop();
    throw error;
  }
}
