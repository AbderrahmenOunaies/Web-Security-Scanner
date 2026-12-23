import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { FindingsService } from './findings.service.js';

describe('FindingsService', () => {
  const prisma = {
    scan: { findFirst: vi.fn() },
    finding: { findMany: vi.fn() },
    scanCheck: { findMany: vi.fn() },
  };
  let service: FindingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new FindingsService(prisma as unknown as PrismaService);
    prisma.scan.findFirst.mockResolvedValue({ id: 'scan-1' });
    prisma.finding.findMany.mockResolvedValue([]);
    prisma.scanCheck.findMany.mockResolvedValue([]);
  });

  it('lists owned findings with pagination, filters, and deterministic ordering', async () => {
    await service.listFindings('user-1', 'scan-1', { page: 2, limit: 10, severity: 'HIGH', checkName: 'cookie-security' });
    expect(prisma.scan.findFirst).toHaveBeenCalledWith({ where: { id: 'scan-1', website: { userId: 'user-1' } }, select: { id: true } });
    expect(prisma.finding.findMany).toHaveBeenCalledWith({
      where: { scanId: 'scan-1', scan: { website: { userId: 'user-1' } }, severity: 'HIGH', checkName: 'cookie-security' },
      orderBy: [{ checkName: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
  });

  it('uses default finding pagination and preserves an empty result', async () => {
    await expect(service.listFindings('user-1', 'scan-1')).resolves.toEqual([]);
    expect(prisma.finding.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 0, take: 20 }));
  });

  it('returns 404 for a missing or foreign scan without querying findings', async () => {
    prisma.scan.findFirst.mockResolvedValue(null);
    await expect(service.listFindings('user-1', 'foreign-scan')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.finding.findMany).not.toHaveBeenCalled();
  });

  it('lists every owned check status with deterministic ordering and database ownership scope', async () => {
    prisma.scanCheck.findMany.mockResolvedValue([
      { status: 'PASS' },
      { status: 'FAIL' },
      { status: 'WARNING' },
      { status: 'ERROR' },
      { status: 'NOT_APPLICABLE' },
    ]);
    await expect(service.listChecks('user-1', 'scan-1')).resolves.toHaveLength(5);
    expect(prisma.scanCheck.findMany).toHaveBeenCalledWith({
      where: { scanId: 'scan-1', scan: { website: { userId: 'user-1' } } },
      orderBy: [{ checkName: 'asc' }, { id: 'asc' }],
    });
  });

  it('returns 404 for a foreign scan when listing checks', async () => {
    prisma.scan.findFirst.mockResolvedValue(null);
    await expect(service.listChecks('user-1', 'foreign-scan')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.scanCheck.findMany).not.toHaveBeenCalled();
  });
});
