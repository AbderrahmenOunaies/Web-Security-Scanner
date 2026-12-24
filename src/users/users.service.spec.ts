import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';

vi.mock('argon2', () => ({
  hash: vi.fn(),
  verify: vi.fn(),
}));

describe('UsersService', () => {
  const prisma = {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  } as any;

  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new UsersService(prisma);
  });

  describe('findById', () => {
    it('returns a profile without password', async () => {
      const user = {
        id: 'u',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
        status: 'ACTIVE',
      };

      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.findById('u')).resolves.toEqual(user);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'u' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });
    });

    it('throws when the user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.findById('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates the profile with normalized email', async () => {
      prisma.user.update.mockResolvedValue({
        id: 'u',
        name: 'Alice',
        email: 'alice@example.com',
      });

      await service.update('u', {
        name: ' Alice ',
        email: ' ALICE@EXAMPLE.COM ',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u' },
        data: {
          name: 'Alice',
          email: 'alice@example.com',
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });
    });

    it('does not include role or status in update data', async () => {
      prisma.user.update.mockResolvedValue({ id: 'u' });

      await service.update('u', { name: 'Alice' });

      const data = prisma.user.update.mock.calls[0][0].data;

      expect(data).not.toHaveProperty('role');
      expect(data).not.toHaveProperty('status');
      expect(data).not.toHaveProperty('password');
    });

    it('rejects duplicate email addresses', async () => {
      prisma.user.update.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.update('u', { email: 'alice@example.com' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('returns not found when the user disappears', async () => {
      prisma.user.update.mockRejectedValue({ code: 'P2025' });

      await expect(
        service.update('missing', { name: 'Alice' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('updatePassword', () => {
    it('updates a password using Argon2 hashing', async () => {
      prisma.user.findUnique.mockResolvedValue({ password: 'old-hash' });
      vi.mocked(argon2.verify).mockResolvedValue(true);
      vi.mocked(argon2.hash).mockResolvedValue('new-hash');
      prisma.user.update.mockResolvedValue({});

      await expect(
        service.updatePassword('u', {
          currentPassword: 'oldpass123',
          newPassword: 'newpass123',
        }),
      ).resolves.toEqual({ updated: true });

      expect(argon2.verify).toHaveBeenCalledWith('old-hash', 'oldpass123');

      expect(argon2.hash).toHaveBeenCalledWith('newpass123');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u' },
        data: { password: 'new-hash' },
      });
    });

    it('rejects an incorrect current password', async () => {
      prisma.user.findUnique.mockResolvedValue({ password: 'old-hash' });
      vi.mocked(argon2.verify).mockResolvedValue(false);

      await expect(
        service.updatePassword('u', {
          currentPassword: 'wrongpass',
          newPassword: 'newpass123',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(argon2.hash).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects password changes for missing users', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updatePassword('missing', {
          currentPassword: 'oldpass123',
          newPassword: 'newpass123',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
