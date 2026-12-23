import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScannerService } from '../scanner/scanner.service.js';
import type { ScannerResult } from '../scanner/contracts/scanner-result.js';
import { ScansService } from './scans.service.js';

const checkNames = [
  'https-availability',
  'tls-certificate',
  'http-to-https-redirect',
  'content-security-policy',
  'strict-transport-security',
  'x-content-type-options',
  'cookie-security',
  'cors-configuration',
  'server-information-disclosure',
  'referrer-policy',
] as const;

const result: ScannerResult = {
  targetUrl: 'https://example.com',
  checks: checkNames.map((checkName, index) => ({
    checkName,
    status: index === 1 ? 'NOT_APPLICABLE' : index === 3 ? 'FAIL' : index === 6 ? 'WARNING' : 'PASS',
    details: `check ${index}`,
    findings: index === 3
      ? [{ checkName, title: 'Weak CSP', description: 'The policy is weak.', severity: 'MEDIUM', recommendation: 'Use a restrictive policy.' }]
      : index === 6
        ? [{ checkName, title: 'Weak cookie', description: 'The cookie is missing a flag.', severity: 'LOW', recommendation: 'Set Secure and HttpOnly.' }]
        : [],
  })),
  findings: [
    { checkName: 'content-security-policy', title: 'Weak CSP', description: 'The policy is weak.', severity: 'MEDIUM', recommendation: 'Use a restrictive policy.' },
    { checkName: 'cookie-security', title: 'Weak cookie', description: 'The cookie is missing a flag.', severity: 'LOW', recommendation: 'Set Secure and HttpOnly.' },
  ],
};

describe('ScansService', () => {
  const prisma = {
    website: { findFirst: vi.fn() },
    scan: { create: vi.fn(), update: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
    scanCheck: { createMany: vi.fn() },
    finding: { createMany: vi.fn() },
    $transaction: vi.fn(),
  };
  const scanner = { execute: vi.fn() };
  let service: ScansService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScansService(prisma as unknown as PrismaService, scanner as unknown as ScannerService);
    prisma.scan.create.mockResolvedValue({ id: 's', status: 'PENDING', score: null });
    prisma.scan.count.mockResolvedValue(0);
    prisma.scan.update.mockResolvedValue({ id: 's', status: 'COMPLETED', score: null });
    prisma.scanCheck.createMany.mockResolvedValue({ count: 10 });
    prisma.finding.createMany.mockResolvedValue({ count: 2 });
    prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => Promise<unknown>) => callback(prisma));
    prisma.website.findFirst.mockResolvedValue({ id: 'w', url: 'https://example.com', verificationStatus: 'VERIFIED' });
    scanner.execute.mockResolvedValue(result);
  });

  it('runs PENDING → RUNNING → COMPLETED and persists every check and finding', async () => {
    await service.create('u', { websiteId: 'w' });
    expect(prisma.scan.create).toHaveBeenCalledWith({ data: { websiteId: 'w', status: 'PENDING' } });
    expect(prisma.scan.update).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { id: 's' }, data: expect.objectContaining({ status: 'RUNNING', startedAt: expect.any(Date) }) }));
    expect(prisma.scanCheck.createMany).toHaveBeenCalledWith({ data: expect.arrayContaining([
      expect.objectContaining({ scanId: 's', checkName: 'https-availability', status: 'PASS' }),
      expect.objectContaining({ scanId: 's', status: 'NOT_APPLICABLE' }),
    ]) });
    expect(prisma.scanCheck.createMany.mock.calls[0][0].data).toHaveLength(10);
    expect(prisma.finding.createMany).toHaveBeenCalledWith({ data: [
      expect.objectContaining({ scanId: 's', checkName: 'content-security-policy', severity: 'MEDIUM' }),
      expect.objectContaining({ scanId: 's', checkName: 'cookie-security', severity: 'LOW' }),
    ] });
    expect(prisma.scan.update).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { id: 's' }, data: expect.objectContaining({ status: 'COMPLETED', completedAt: expect.any(Date), score: 90 }) }));
  });

  it('keeps score null and passes the registered URL to ScannerService', async () => {
    await service.create('u', { websiteId: 'w' });
    expect(scanner.execute).toHaveBeenCalledWith('https://example.com');
    expect(prisma.scan.create).toHaveBeenCalledWith({ data: { websiteId: 'w', status: 'PENDING' } });
    await expect(prisma.scan.update.mock.results[1].value).resolves.toMatchObject({ score: null });
  });

  it('marks the scan FAILED when scanner execution fails', async () => {
    scanner.execute.mockRejectedValue(new Error('scanner internals'));
    await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(prisma.scan.update).toHaveBeenNthCalledWith(2, expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED', completedAt: expect.any(Date) }) }));
  });

  it('marks the scan FAILED when result persistence fails', async () => {
    prisma.$transaction.mockRejectedValue(new Error('database internals'));
    await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(prisma.scan.update).toHaveBeenNthCalledWith(2, expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }));
  });

  it('does not complete a scan when the transaction fails and attempts FAILED recovery', async () => {
    prisma.$transaction.mockRejectedValue(new Error('transaction failed'));
    await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(prisma.scan.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'COMPLETED' }) }));
    expect(prisma.scan.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's' }, data: expect.objectContaining({ status: 'FAILED' }) }));
  });

  it('rejects missing or foreign websites before creating a scan', async () => {
    prisma.website.findFirst.mockResolvedValue(null);
    await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.scan.create).not.toHaveBeenCalled();
    expect(prisma.website.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'w', userId: 'u' } }));
  });

  it.each(['PENDING', 'FAILED'])('rejects %s websites', async (status) => {
    prisma.website.findFirst.mockResolvedValue({ id: 'w', url: 'https://example.com', verificationStatus: status });
    await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.scan.create).not.toHaveBeenCalled();
  });

  it('lists only the authenticated user scans with filters and pagination', async () => {
    prisma.scan.findMany.mockResolvedValue([]);
    await service.list('u', { page: 2, limit: 5, status: 'RUNNING', websiteId: 'w' });
    expect(prisma.scan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { website: { userId: 'u' }, status: 'RUNNING', websiteId: 'w' }, skip: 5, take: 5, orderBy: { createdAt: 'desc' } }));
  });

  it('gets an owned scan and rejects missing or foreign scans', async () => {
    prisma.scan.findFirst.mockResolvedValue({ id: 's' });
    await expect(service.get('u', 's')).resolves.toEqual({ id: 's' });
    expect(prisma.scan.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's', website: { userId: 'u' } } }));
    prisma.scan.findFirst.mockResolvedValue(null);
    await expect(service.get('u', 'other')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists website history only after confirming website ownership', async () => {
    prisma.website.findFirst.mockResolvedValue({ id: 'w' });
    prisma.scan.findMany.mockResolvedValue([]);
    await service.listForWebsite('u', 'w');
    expect(prisma.scan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { websiteId: 'w' }, orderBy: { createdAt: 'desc' } }));
    prisma.website.findFirst.mockResolvedValue(null);
    await expect(service.listForWebsite('u', 'foreign')).rejects.toBeInstanceOf(NotFoundException);
  });
});
