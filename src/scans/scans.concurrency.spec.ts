import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScannerService } from '../scanner/scanner.service.js';
import type { ScannerResult } from '../scanner/contracts/scanner-result.js';
import { ScansService } from './scans.service.js';

const result: ScannerResult = { targetUrl: 'https://example.com', checks: [], findings: [] };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('ScansService concurrency control', () => {
  const prisma = {
    website: { findFirst: vi.fn() },
    scan: { create: vi.fn(), update: vi.fn(), count: vi.fn() },
    scanCheck: { createMany: vi.fn() },
    finding: { createMany: vi.fn() },
    $transaction: vi.fn(),
  };
  const scanner = { execute: vi.fn() };
  let service: ScansService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScansService(prisma as unknown as PrismaService, scanner as unknown as ScannerService);
    prisma.website.findFirst.mockResolvedValue({ id: 'website-1', url: 'https://example.com', verificationStatus: 'VERIFIED' });
    prisma.scan.create.mockResolvedValue({ id: 'scan-1', status: 'PENDING' });
    prisma.scan.update.mockResolvedValue({ id: 'scan-1', status: 'COMPLETED' });
    prisma.scan.count.mockResolvedValue(0);
    prisma.scanCheck.createMany.mockResolvedValue({ count: 0 });
    prisma.finding.createMany.mockResolvedValue({ count: 0 });
    prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma));
    scanner.execute.mockResolvedValue(result);
  });

  it('rejects a third active scan for the same user with HTTP 429', async () => {
    const first = deferred<ScannerResult>();
    const second = deferred<ScannerResult>();
    scanner.execute.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
    const firstScan = service.create('user-1', { websiteId: 'website-1' });
    await vi.waitFor(() => expect(scanner.execute).toHaveBeenCalledTimes(1));
    expect(prisma.scan.create).toHaveBeenCalledTimes(1);
    const secondScan = service.create('user-1', { websiteId: 'website-1' });
    await vi.waitFor(() => expect(scanner.execute).toHaveBeenCalledTimes(2));

    const thirdError = await service.create('user-1', { websiteId: 'website-1' }).catch((error: unknown) => error);
    expect(thirdError).toBeInstanceOf(HttpException);
    expect((thirdError as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);

    first.resolve(result);
    second.resolve(result);
    await Promise.all([firstScan, secondScan]);
  });

  it('keeps concurrency reservations independent per user', async () => {
    const pending = Array.from({ length: 3 }, () => deferred<ScannerResult>());
    scanner.execute
      .mockImplementationOnce(() => pending[0].promise)
      .mockImplementationOnce(() => pending[1].promise)
      .mockImplementationOnce(() => pending[2].promise);
    const scans = [
      service.create('user-1', { websiteId: 'website-1' }),
      service.create('user-1', { websiteId: 'website-1' }),
      service.create('user-2', { websiteId: 'website-1' }),
    ];
    await vi.waitFor(() => expect(scanner.execute).toHaveBeenCalledTimes(3));
    const fourthError = await service.create('user-1', { websiteId: 'website-1' }).catch((error: unknown) => error);
    expect((fourthError as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    pending.forEach((item) => item.resolve(result));
    await Promise.all(scans);
  });

  it('accounts for persisted PENDING and RUNNING scans', async () => {
    prisma.scan.count.mockResolvedValue(2);
    const error = await service.create('user-1', { websiteId: 'website-1' }).catch((reason: unknown) => reason);
    expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(prisma.scan.count).toHaveBeenCalledWith({
      where: { website: { userId: 'user-1' }, status: { in: ['PENDING', 'RUNNING'] } },
    });
    expect(prisma.scan.create).not.toHaveBeenCalled();
  });

  it('allows one local reservation beside one pre-existing active scan, then rejects the next', async () => {
    prisma.scan.count.mockResolvedValue(1);
    const pending = deferred<ScannerResult>();
    scanner.execute.mockImplementationOnce(() => pending.promise);
    const firstScan = service.create('user-1', { websiteId: 'website-1' });
    await vi.waitFor(() => expect(scanner.execute).toHaveBeenCalledTimes(1));
    const secondError = await service.create('user-1', { websiteId: 'website-1' }).catch((reason: unknown) => reason);
    expect((secondError as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    pending.resolve(result);
    await firstScan;
  });

  it('releases the slot after success and failure', async () => {
    scanner.execute.mockResolvedValueOnce(result).mockRejectedValueOnce(new Error('scanner failed')).mockResolvedValueOnce(result);
    await service.create('user-1', { websiteId: 'website-1' });
    await expect(service.create('user-1', { websiteId: 'website-1' })).rejects.toThrow('Scan could not be completed');
    await expect(service.create('user-1', { websiteId: 'website-1' })).resolves.toBeDefined();
    expect(scanner.execute).toHaveBeenCalledTimes(3);
  });
});
