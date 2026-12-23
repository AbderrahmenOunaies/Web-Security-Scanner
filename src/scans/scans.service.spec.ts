import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScansService } from './scans.service.js';

describe('ScansService', () => {
  const prisma = { website: { findFirst: vi.fn() }, scan: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() } };
  let service: ScansService;
  beforeEach(() => { vi.clearAllMocks(); service = new ScansService(prisma as unknown as PrismaService); });
  it('creates a pending scan for an owned verified website', async () => { prisma.website.findFirst.mockResolvedValue({ id: 'w', verificationStatus: 'VERIFIED' }); prisma.scan.create.mockResolvedValue({ id: 's', status: 'PENDING' }); await service.create('u', { websiteId: 'w' }); expect(prisma.scan.create).toHaveBeenCalledWith({ data: { websiteId: 'w', status: 'PENDING' } }); });
  it('rejects missing or foreign websites', async () => { prisma.website.findFirst.mockResolvedValue(null); await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(NotFoundException); expect(prisma.website.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'w', userId: 'u' }})); });
  it.each(['PENDING', 'FAILED'])('rejects %s websites', async status => { prisma.website.findFirst.mockResolvedValue({ id: 'w', verificationStatus: status }); await expect(service.create('u', { websiteId: 'w' })).rejects.toBeInstanceOf(ConflictException); });
  it('lists only owned scans with filters and pagination', async () => { prisma.scan.findMany.mockResolvedValue([]); await service.list('u', { page: 2, limit: 5, status: 'RUNNING', websiteId: 'w' } as any); expect(prisma.scan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { website: { userId: 'u' }, status: 'RUNNING', websiteId: 'w' }, skip: 5, take: 5, orderBy: { createdAt: 'desc' }})); });
  it('gets an owned scan and rejects missing or foreign scans', async () => { prisma.scan.findFirst.mockResolvedValue({ id: 's' }); await expect(service.get('u', 's')).resolves.toEqual({ id: 's' }); expect(prisma.scan.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 's', website: { userId: 'u' } }})); prisma.scan.findFirst.mockResolvedValue(null); await expect(service.get('u', 'other')).rejects.toBeInstanceOf(NotFoundException); });
  it('lists website history only after confirming website ownership', async () => { prisma.website.findFirst.mockResolvedValue({ id: 'w' }); prisma.scan.findMany.mockResolvedValue([]); await service.listForWebsite('u', 'w'); expect(prisma.scan.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { websiteId: 'w' }, orderBy: { createdAt: 'desc' }})); prisma.website.findFirst.mockResolvedValue(null); await expect(service.listForWebsite('u', 'foreign')).rejects.toBeInstanceOf(NotFoundException); });
});
