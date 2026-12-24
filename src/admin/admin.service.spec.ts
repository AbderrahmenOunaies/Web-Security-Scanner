import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AdminService } from './admin.service.js';

describe('AdminService', () => {
  const prisma = {
    user: {
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    website: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    scan: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    finding: {
      count: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  let service: AdminService;

  beforeEach(() => {
    vi.resetAllMocks();

    // Execute Prisma transaction callbacks against the same mock.
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );

    prisma.auditLog.create.mockResolvedValue({});

    service = new AdminService(prisma as unknown as PrismaService);

    // Dashboard mock data
    prisma.user.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(2);

    prisma.website.count.mockResolvedValueOnce(20).mockResolvedValueOnce(15);

    prisma.scan.count
      .mockResolvedValueOnce(30)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(24)
      .mockResolvedValueOnce(1);

    prisma.finding.count.mockResolvedValueOnce(45);
  });

  // DASHBOARD TESTS

  it('returns accurate dashboard statistics', async () => {
    await expect(service.getDashboard()).resolves.toEqual({
      users: {
        total: 12,
        active: 10,
        inactive: 2,
      },
      websites: {
        total: 20,
        verified: 15,
      },
      scans: {
        total: 30,
        running: 5,
        completed: 24,
        failed: 1,
      },
      findings: {
        total: 45,
      },
    });
  });

  it('queries all ten dashboard statistics', async () => {
    await service.getDashboard();

    expect(prisma.user.count).toHaveBeenCalledTimes(3);
    expect(prisma.website.count).toHaveBeenCalledTimes(2);
    expect(prisma.scan.count).toHaveBeenCalledTimes(4);
    expect(prisma.finding.count).toHaveBeenCalledTimes(1);
  });

  it('filters active users and verified websites correctly', async () => {
    await service.getDashboard();

    expect(prisma.user.count).toHaveBeenCalledWith({
      where: { status: 'ACTIVE' },
    });

    expect(prisma.website.count).toHaveBeenCalledWith({
      where: { verificationStatus: 'VERIFIED' },
    });
  });

  // USER STATUS TESTS

  it('deactivates a regular user successfully', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'USER',
      status: 'ACTIVE',
    });

    const updatedUser = {
      id: 'user-1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'USER',
      status: 'INACTIVE',
      createdAt: new Date(),
    };

    prisma.user.update.mockResolvedValue(updatedUser);

    await expect(
      service.updateUserStatus('user-1', 'admin-1', {
        status: 'INACTIVE',
      }),
    ).resolves.toEqual({
      message: 'User status updated successfully',
      user: updatedUser,
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { status: 'INACTIVE' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        adminId: 'admin-1',
        action: 'USER_SUSPENDED',
        targetType: 'USER',
        targetId: 'user-1',
      },
    });
  });

  it('does not allow an administrator to deactivate their own account', async () => {
    await expect(
      service.updateUserStatus('admin-1', 'admin-1', {
        status: 'INACTIVE',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not allow deactivating the last active administrator', async () => {
    prisma.user.count.mockReset();

    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-2',
      role: 'ADMIN',
      status: 'ACTIVE',
    });

    prisma.user.count.mockResolvedValueOnce(1);

    await expect(
      service.updateUserStatus('admin-2', 'admin-1', {
        status: 'INACTIVE',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.user.count).toHaveBeenCalledWith({
      where: {
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    });

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the target user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.updateUserStatus('unknown-user', 'admin-1', {
        status: 'INACTIVE',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  // USER ROLE TESTS

  it('changes a regular user role to ADMIN successfully', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'USER',
      status: 'ACTIVE',
    });

    const updatedUser = {
      id: 'user-1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'ADMIN',
      status: 'ACTIVE',
      createdAt: new Date(),
    };

    prisma.user.update.mockResolvedValue(updatedUser);

    await expect(
      service.updateUserRole('user-1', 'admin-1', {
        role: 'ADMIN',
      }),
    ).resolves.toEqual({
      message: 'User role updated successfully',
      user: updatedUser,
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.user.update).toHaveBeenCalled();

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        adminId: 'admin-1',
        action: 'USER_ROLE_CHANGED_USER_TO_ADMIN',
        targetType: 'USER',
        targetId: 'user-1',
      },
    });
  });

  it('prevents an administrator from changing their own role', async () => {
    await expect(
      service.updateUserRole('admin-1', 'admin-1', {
        role: 'USER',
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('prevents demoting the last active administrator', async () => {
    prisma.user.count.mockReset();

    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-2',
      role: 'ADMIN',
      status: 'ACTIVE',
    });

    prisma.user.count.mockResolvedValueOnce(1);

    await expect(
      service.updateUserRole('admin-2', 'admin-1', {
        role: 'USER',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('throws NotFoundException when the target user does not exist during role change', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.updateUserRole('unknown-user', 'admin-1', {
        role: 'ADMIN',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('does not update a user when their role is unchanged', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'USER',
      status: 'ACTIVE',
    });

    await service.updateUserRole('user-1', 'admin-1', {
      role: 'USER',
    });

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  // WEBSITE LIST TESTS

  it('lists websites with their owners and associated scans', async () => {
    const websites = [
      {
        id: 'website-1',
        name: 'Example',
        url: 'https://example.com',
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
        createdAt: new Date(),
        user: {
          id: 'user-1',
          name: 'Test User',
          email: 'test@example.com',
        },
        scans: [
          {
            id: 'scan-1',
            status: 'COMPLETED',
            score: 90,
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: new Date(),
          },
        ],
      },
    ];

    prisma.website.findMany.mockResolvedValue(websites);
    prisma.website.count.mockReset();
    prisma.website.count.mockResolvedValue(1);

    await expect(
      service.listWebsites({
        page: 1,
        limit: 20,
      }),
    ).resolves.toEqual({
      data: websites,
      pagination: {
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    });

    expect(prisma.website.findMany).toHaveBeenCalled();
  });

  it('filters websites by domain and verification status', async () => {
    prisma.website.findMany.mockResolvedValue([]);
    prisma.website.count.mockReset();
    prisma.website.count.mockResolvedValue(0);

    await service.listWebsites({
      search: 'example.com',
      verificationStatus: 'VERIFIED',
      page: 1,
      limit: 20,
    });

    const expectedWhere = {
      verificationStatus: 'VERIFIED',
      OR: [
        { name: { contains: 'example.com' } },
        { url: { contains: 'example.com' } },
      ],
    };

    expect(prisma.website.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expectedWhere,
        skip: 0,
        take: 20,
      }),
    );

    expect(prisma.website.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  // SCAN LIST TESTS

  it('lists scans with their website, owner, findings and checks', async () => {
    const scans = [
      {
        id: 'scan-1',
        status: 'COMPLETED',
        score: 90,
        createdAt: new Date(),
        startedAt: new Date(),
        completedAt: new Date(),
        website: {
          id: 'website-1',
          name: 'Example',
          url: 'https://example.com',
          user: {
            id: 'user-1',
            name: 'Test User',
            email: 'test@example.com',
          },
        },
        findings: [],
        checks: [],
      },
    ];

    prisma.scan.findMany.mockResolvedValue(scans);
    prisma.scan.count.mockReset();
    prisma.scan.count.mockResolvedValue(1);

    await expect(
      service.listScans({
        page: 1,
        limit: 20,
      }),
    ).resolves.toEqual({
      data: scans,
      pagination: {
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      },
    });

    expect(prisma.scan.findMany).toHaveBeenCalled();
  });

  it('filters scans by status and date range', async () => {
    prisma.scan.findMany.mockResolvedValue([]);
    prisma.scan.count.mockReset();
    prisma.scan.count.mockResolvedValue(0);

    const from = '2026-01-01T00:00:00.000Z';
    const to = '2026-01-31T23:59:59.999Z';

    await service.listScans({
      status: 'FAILED',
      from,
      to,
      page: 1,
      limit: 20,
    });

    const expectedWhere = {
      status: 'FAILED',
      createdAt: {
        gte: new Date(from),
        lte: new Date(to),
      },
    };

    expect(prisma.scan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expectedWhere,
        skip: 0,
        take: 20,
      }),
    );

    expect(prisma.scan.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  it('rejects a scan date range when from is later than to', async () => {
    await expect(
      service.listScans({
        from: '2026-02-01T00:00:00.000Z',
        to: '2026-01-01T00:00:00.000Z',
        page: 1,
        limit: 20,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.scan.findMany).not.toHaveBeenCalled();
    expect(prisma.scan.count).not.toHaveBeenCalled();
  });

  it('returns an empty scan list when no scans match', async () => {
    prisma.scan.findMany.mockResolvedValue([]);
    prisma.scan.count.mockReset();
    prisma.scan.count.mockResolvedValue(0);

    await expect(
      service.listScans({
        status: 'FAILED',
        page: 1,
        limit: 20,
      }),
    ).resolves.toEqual({
      data: [],
      pagination: {
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      },
    });
  });
});
