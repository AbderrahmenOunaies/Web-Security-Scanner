
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: vi.fn() };

  let currentRole: string | undefined;
  let guard: RolesGuard;

  const context = {
    getHandler: vi.fn(),
    getClass: vi.fn(),
    switchToHttp: () => ({
      getRequest: () => ({
        user: currentRole ? { role: currentRole } : undefined,
      }),
    }),
  } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    currentRole = 'USER';
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows an ADMIN to access ADMIN-only routes', () => {
    currentRole = 'ADMIN';
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects a USER accessing ADMIN-only routes', () => {
    currentRole = 'USER';
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('rejects requests without an authenticated user', () => {
    currentRole = undefined;
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows routes without role metadata', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(context)).toBe(true);
  });
});
