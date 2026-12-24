import { promises as dns } from 'node:dns';
import { isPublicAddress } from '../../verification/verification.utils.js';
import type { DnsResolver } from './transport.types.js';

export interface AddressLookup { resolve4(hostname: string): Promise<string[]>; resolve6(hostname: string): Promise<string[]>; }

function ipv6Value(value: string): bigint | undefined {
  const halves = value.toLowerCase().replace(/^\[|\]$/g, '').split('::');
  if (halves.length > 2) return undefined;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  if (halves.length === 1 && left.length !== 8) return undefined;
  if (halves.length === 2 && left.length + right.length >= 8) return undefined;
  const groups = halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  if (groups.some(group => !/^[0-9a-f]{1,4}$/i.test(group))) return undefined;
  return groups.reduce((result, group) => (result << 16n) + BigInt(`0x${group}`), 0n);
}

function isGlobalIpv6(address: string): boolean {
  const value = ipv6Value(address);
  return value !== undefined && (value >> 125n) === 1n;
}

export class PublicDnsResolver implements DnsResolver {
  constructor(private readonly lookup: AddressLookup = dns) {}
  async resolve(hostname: string): Promise<string[]> {
    const results = await Promise.allSettled([this.lookup.resolve4(hostname), this.lookup.resolve6(hostname)]);
    const addresses: string[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') addresses.push(...result.value);
      else if (this.isNoRecord(result.reason)) continue;
      else throw new Error('DNS resolution failed');
    }
    if (!addresses.length) throw new Error('DNS resolution failed');
    if (addresses.some(address => !isPublicAddress(address) || (address.includes(':') && !isGlobalIpv6(address)))) throw new Error('DNS resolution returned a blocked address');
    return [...new Set(addresses)];
  }

  private isNoRecord(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENODATA';
  }
}
