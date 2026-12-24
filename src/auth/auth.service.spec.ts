import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';

vi.mock('argon2', () => ({
  hash: vi.fn(),
  verify: vi.fn(),
}));

describe('AuthService', () => {
  const prisma = {
    user: {
      create: vi.fn(),
      findUnique: vi.fn(),
    },
  } as any;

  const jwt = {
    sign: vi.fn().mockReturnValue('token'),
  } as unknown as JwtService;

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AuthService(prisma, jwt);
  });

  describe('register', () => {
    it('registers with a hashed password and normalized data', async () => {
      vi.mocked(argon2.hash).mockResolvedValue('hashed-password');

      prisma.user.create.mockResolvedValue({
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        password: 'hashed-password',
        role: 'USER',
        status: 'ACTIVE',
      });

      await expect(
        service.register({
          name: ' Alice ',
          email: ' ALICE@EXAMPLE.COM ',
          password: 'password123',
        }),
      ).resolves.toEqual({
        accessToken: 'token',
        user: {
          id: 'u1',
          email: 'alice@example.com',
        },
      });

      expect(argon2.hash).toHaveBeenCalledWith('password123');

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          name: 'Alice',
          email: 'alice@example.com',
          password: 'hashed-password',
        },
      });

      expect(jwt.sign).toHaveBeenCalledWith({ sub: 'u1' });
    });

    it('does not assign privileged role or status during registration', async () => {
      vi.mocked(argon2.hash).mockResolvedValue('hashed-password');

      prisma.user.create.mockResolvedValue({
        id: 'u2',
        email: 'user@example.com',
      });

      await service.register({
        name: 'User',
        email: 'user@example.com',
        password: 'password123',
      });

      const createData = prisma.user.create.mock.calls[0][0].data;

      expect(createData).not.toHaveProperty('role');
      expect(createData).not.toHaveProperty('status');
    });

    it('maps duplicate emails to conflict', async () => {
      vi.mocked(argon2.hash).mockResolvedValue('hashed-password');

      prisma.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(
        service.register({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'password123',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('login', () => {
    it('logs in with valid credentials', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'alice@example.com',
        password: 'hashed-password',
        status: 'ACTIVE',
      });

      vi.mocked(argon2.verify).mockResolvedValue(true);

      await expect(
        service.login({
          email: ' ALICE@EXAMPLE.COM ',
          password: 'password123',
        }),
      ).resolves.toMatchObject({
        accessToken: 'token',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'alice@example.com' },
      });

      expect(argon2.verify).toHaveBeenCalledWith(
        'hashed-password',
        'password123',
      );
    });

    it('rejects invalid passwords', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'alice@example.com',
        password: 'hashed-password',
        status: 'ACTIVE',
      });

      vi.mocked(argon2.verify).mockResolvedValue(false);

      await expect(
        service.login({
          email: 'alice@example.com',
          password: 'wrongpassword',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects unknown users', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'unknown@example.com',
          password: 'password123',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(argon2.verify).not.toHaveBeenCalled();
    });

    it('rejects suspended accounts', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'alice@example.com',
        password: 'hashed-password',
        status: 'SUSPENDED',
      });

      await expect(
        service.login({
          email: 'alice@example.com',
          password: 'password123',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(argon2.verify).not.toHaveBeenCalled();
    });
  });

  describe('validateUser', () => {
    it('returns safe information for an active user', async () => {
      const user = {
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
        status: 'ACTIVE',
        createdAt: new Date(),
      };

      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.validateUser('u1')).resolves.toEqual(user);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 'u1' },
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

    it('rejects suspended users during JWT validation', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        status: 'SUSPENDED',
      });

      await expect(service.validateUser('u1')).resolves.toBeNull();
    });

    it('returns null for unknown users', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.validateUser('unknown')).resolves.toBeNull();
    });
  });
});
