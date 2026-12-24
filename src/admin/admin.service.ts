import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { AdminWebsitesQueryDto } from './dto/admin-websites-query.dto.js';
import { AdminScansQueryDto } from './dto/admin-scans-query.dto.js';
import { AdminAuditLogsQueryDto } from './dto/admin-audit-logs-query.dto.js';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ADMIN DASHBOARD

  async getDashboard() {
    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      totalWebsites,
      verifiedWebsites,
      totalScans,
      runningScans,
      completedScans,
      failedScans,
      totalFindings,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.user.count({ where: { status: 'INACTIVE' } }),
      this.prisma.website.count(),
      this.prisma.website.count({
        where: { verificationStatus: 'VERIFIED' },
      }),
      this.prisma.scan.count(),
      this.prisma.scan.count({ where: { status: 'RUNNING' } }),
      this.prisma.scan.count({ where: { status: 'COMPLETED' } }),
      this.prisma.scan.count({ where: { status: 'FAILED' } }),
      this.prisma.finding.count(),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
      },
      websites: {
        total: totalWebsites,
        verified: verifiedWebsites,
      },
      scans: {
        total: totalScans,
        running: runningScans,
        completed: completedScans,
        failed: failedScans,
      },
      findings: {
        total: totalFindings,
      },
    };
  }

  // LIST AND SEARCH USERS

  async listUsers(query: AdminUsersQueryDto) {
    const { search, role, status, page = 1, limit = 20 } = query;

    const where = {
      ...(role && { role }),
      ...(status && { status }),
      ...(search && {
        OR: [{ name: { contains: search } }, { email: { contains: search } }],
      }),
    };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // GET USER DETAILS

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        websites: {
          select: {
            id: true,
            name: true,
            url: true,
            verificationStatus: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  // SUSPEND OR REACTIVATE USER WITH AUDIT LOG

  async updateUserStatus(
    id: string,
    adminId: string,
    dto: UpdateUserStatusDto,
  ) {
    if (id === adminId && dto.status === 'INACTIVE') {
      throw new ForbiddenException('You cannot deactivate your own account');
    }

    const target = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        status: true,
      },
    });

    if (!target) {
      throw new NotFoundException('User not found');
    }

    if (
      target.role === 'ADMIN' &&
      target.status === 'ACTIVE' &&
      dto.status === 'INACTIVE'
    ) {
      const activeAdmins = await this.prisma.user.count({
        where: {
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      });

      if (activeAdmins <= 1) {
        throw new BadRequestException(
          'Cannot deactivate the last active administrator',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { status: dto.status },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      if (target.status !== dto.status) {
        await tx.auditLog.create({
          data: {
            adminId,
            action:
              dto.status === 'INACTIVE' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
            targetType: 'USER',
            targetId: id,
          },
        });
      }

      return {
        message: 'User status updated successfully',
        user: updated,
      };
    });
  }

  // CHANGE USER ROLE WITH AUDIT LOG

  async updateUserRole(id: string, adminId: string, dto: UpdateUserRoleDto) {
    if (id === adminId) {
      throw new ForbiddenException('You cannot change your own role');
    }

    const target = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        status: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    if (!target) {
      throw new NotFoundException('User not found');
    }

    if (target.role === dto.role) {
      return {
        message: 'User already has this role',
        user: {
          id: target.id,
          name: target.name,
          email: target.email,
          role: target.role,
          status: target.status,
          createdAt: target.createdAt,
        },
      };
    }

    if (
      target.role === 'ADMIN' &&
      dto.role === 'USER' &&
      target.status === 'ACTIVE'
    ) {
      const activeAdmins = await this.prisma.user.count({
        where: {
          role: 'ADMIN',
          status: 'ACTIVE',
        },
      });

      if (activeAdmins <= 1) {
        throw new BadRequestException(
          'Cannot demote the last active administrator',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { role: dto.role },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          adminId,
          action: `USER_ROLE_CHANGED_${target.role}_TO_${dto.role}`,
          targetType: 'USER',
          targetId: id,
        },
      });

      return {
        message: 'User role updated successfully',
        user: updated,
      };
    });
  }

  // LIST AND SEARCH WEBSITES

  async listWebsites(query: AdminWebsitesQueryDto) {
    const { search, verificationStatus, page = 1, limit = 20 } = query;

    const where = {
      ...(verificationStatus && { verificationStatus }),
      ...(search && {
        OR: [{ name: { contains: search } }, { url: { contains: search } }],
      }),
    };

    const [websites, total] = await Promise.all([
      this.prisma.website.findMany({
        where,
        select: {
          id: true,
          name: true,
          url: true,
          verificationStatus: true,
          verifiedAt: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          scans: {
            select: {
              id: true,
              status: true,
              score: true,
              createdAt: true,
              startedAt: true,
              completedAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.website.count({ where }),
    ]);

    return {
      data: websites,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // LIST AND FILTER ALL SCANS

  async listScans(query: AdminScansQueryDto) {
    const { status, from, to, page = 1, limit = 20 } = query;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(
        'The start date cannot be later than the end date',
      );
    }

    const where = {
      ...(status && { status }),
      ...(from || to
        ? {
            createdAt: {
              ...(from && { gte: new Date(from) }),
              ...(to && { lte: new Date(to) }),
            },
          }
        : {}),
    };

    const [scans, total] = await Promise.all([
      this.prisma.scan.findMany({
        where,
        select: {
          id: true,
          status: true,
          score: true,
          createdAt: true,
          startedAt: true,
          completedAt: true,
          website: {
            select: {
              id: true,
              name: true,
              url: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
          },
          findings: {
            select: {
              id: true,
              title: true,
              description: true,
              severity: true,
              recommendation: true,
              checkName: true,
            },
          },
          checks: {
            select: {
              id: true,
              checkName: true,
              status: true,
              details: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.scan.count({ where }),
    ]);

    return {
      data: scans,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // LIST AND FILTER ADMIN AUDIT LOGS

  async listAuditLogs(query: AdminAuditLogsQueryDto) {
    const {
      action,
      targetType,
      adminId,
      from,
      to,
      page = 1,
      limit = 20,
    } = query;

    if (from && to && new Date(from) > new Date(to)) {
      throw new BadRequestException(
        'The start date cannot be later than the end date',
      );
    }

    const where = {
      ...(action && {
        action: {
          contains: action,
        },
      }),
      ...(targetType && { targetType }),
      ...(adminId && { adminId }),
      ...(from || to
        ? {
            createdAt: {
              ...(from && { gte: new Date(from) }),
              ...(to && { lte: new Date(to) }),
            },
          }
        : {}),
    };

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          adminId: true,
          action: true,
          targetType: true,
          targetId: true,
          createdAt: true,
          admin: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
