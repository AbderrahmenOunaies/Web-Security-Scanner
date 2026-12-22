import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { WebsitesService } from './websites.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('WebsitesService', () => {
  const prisma = {
    website: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  let service: WebsitesService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new WebsitesService(prisma as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create a website for its owner', async () => {
    const dto = { name: 'Site', url: 'https://example.com' };

    await service.create('user-1', dto);

    expect(prisma.website.create).toHaveBeenCalledWith({
      data: { name: 'Site', url: 'https://example.com', userId: 'user-1' },
    });
  });

  it('should list only websites belonging to the owner with pagination', async () => {
    prisma.website.findMany.mockResolvedValue([]);

    await service.list('user-1');

    expect(prisma.website.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1' },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 20,
      }),
    );
  });

  it('should search by name or URL while retaining ownership', async () => {
    prisma.website.findMany.mockResolvedValue([]);

    await service.list('user-1', {
      search: 'docs',
      page: 2,
      limit: 5,
    });

    expect(prisma.website.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'user-1',
          OR: [
            { name: { contains: 'docs' } },
            { url: { contains: 'docs' } },
          ],
        },
        skip: 5,
        take: 5,
      }),
    );
  });

  it('should reject a missing or foreign website', async () => {
    prisma.website.findFirst.mockResolvedValue(null);

    await expect(
      service.get('user-1', 'website-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should update an owned website', async () => {
    prisma.website.findFirst.mockResolvedValue({
      id: 'website-1',
      userId: 'user-1',
    });

    prisma.website.update.mockResolvedValue({ id: 'website-1' });

    await service.update('user-1', 'website-1', { name: 'Updated' });

    expect(prisma.website.update).toHaveBeenCalledWith({
      where: { id: 'website-1' },
      data: { name: 'Updated' },
    });
  });

  it('should reset verification when the URL changes', async () => {
    const verifiedAt = new Date('2026-01-01T00:00:00.000Z');
    prisma.website.findFirst.mockResolvedValue({
      id: 'website-1',
      userId: 'user-1',
      url: 'https://example.com',
      verificationStatus: 'VERIFIED',
      verificationToken: 'old-token',
      verifiedAt,
    });

    await service.update('user-1', 'website-1', {
      url: 'https://new-example.com',
    });

    expect(prisma.website.update).toHaveBeenCalledWith({
      where: { id: 'website-1' },
      data: {
        url: 'https://new-example.com',
        verificationStatus: 'PENDING',
        verificationToken: null,
        verifiedAt: null,
      },
    });
  });

  it('should preserve verification when only the name changes', async () => {
    prisma.website.findFirst.mockResolvedValue({
      id: 'website-1',
      userId: 'user-1',
      url: 'https://example.com',
      verificationStatus: 'VERIFIED',
      verificationToken: 'old-token',
      verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.update('user-1', 'website-1', { name: 'Updated name' });

    expect(prisma.website.update).toHaveBeenCalledWith({
      where: { id: 'website-1' },
      data: { name: 'Updated name' },
    });
  });

  it('should preserve verification when the URL is unchanged', async () => {
    prisma.website.findFirst.mockResolvedValue({
      id: 'website-1',
      userId: 'user-1',
      url: 'https://example.com',
      verificationStatus: 'VERIFIED',
      verificationToken: 'old-token',
      verifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await service.update('user-1', 'website-1', {
      url: 'https://example.com',
    });

    expect(prisma.website.update).toHaveBeenCalledWith({
      where: { id: 'website-1' },
      data: { url: 'https://example.com' },
    });
  });

  it('should delete an owned website', async () => {
    prisma.website.findFirst.mockResolvedValue({
      id: 'website-1',
      userId: 'user-1',
    });

    prisma.website.delete.mockResolvedValue({ id: 'website-1' });

    await service.remove('user-1', 'website-1');

    expect(prisma.website.delete).toHaveBeenCalledWith({
      where: { id: 'website-1' },
    });
  });
});
