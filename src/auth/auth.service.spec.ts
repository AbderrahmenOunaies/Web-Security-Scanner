import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service.js';
vi.mock('argon2', () => ({ hash: vi.fn(), verify: vi.fn() }));

describe('AuthService', () => {
  const prisma = { user: { create: vi.fn(), findUnique: vi.fn() } } as any;
  const jwt = { sign: vi.fn().mockReturnValue('token') } as unknown as JwtService;
  let service: AuthService;
  beforeEach(() => { vi.clearAllMocks(); service = new AuthService(prisma, jwt); });
  it('registers with a hashed password and JWT', async () => {
    vi.mocked(argon2.hash).mockResolvedValue('hash');
    prisma.user.create.mockResolvedValue({ id: 'u1', email: 'a@b.com', password: 'hash' });
    await expect(service.register({ name: 'A', email: 'A@B.COM', password: 'password' })).resolves.toEqual({ accessToken: 'token', user: { id: 'u1', email: 'a@b.com' } });
    expect(argon2.hash).toHaveBeenCalledWith('password'); expect(jwt.sign).toHaveBeenCalledWith({ sub: 'u1' });
  });
  it('logs in valid credentials and rejects invalid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.com', password: 'hash', status: 'ACTIVE' });
    vi.mocked(argon2.verify).mockResolvedValue(true);
    await expect(service.login({ email: 'a@b.com', password: 'password' })).resolves.toMatchObject({ accessToken: 'token' });
    vi.mocked(argon2.verify).mockResolvedValue(false);
    await expect(service.login({ email: 'a@b.com', password: 'wrongpass' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects an unknown user', async () => { prisma.user.findUnique.mockResolvedValue(null); await expect(service.login({ email: 'none@x.com', password: 'password' })).rejects.toBeInstanceOf(UnauthorizedException); });
  it('maps duplicate emails to conflict', async () => { vi.mocked(argon2.hash).mockResolvedValue('hash'); prisma.user.create.mockRejectedValue({ code: 'P2002' }); await expect(service.register({ name:'A', email:'a@b.com', password:'password' })).rejects.toBeInstanceOf(ConflictException); });
  it('rejects inactive accounts during login and JWT validation', async () => { prisma.user.findUnique.mockResolvedValue({ id:'u1', email:'a@b.com', password:'hash', status:'INACTIVE' }); await expect(service.login({email:'a@b.com',password:'password'})).rejects.toBeInstanceOf(UnauthorizedException); await expect(service.validateUser('u1')).resolves.toBeNull(); });
});
