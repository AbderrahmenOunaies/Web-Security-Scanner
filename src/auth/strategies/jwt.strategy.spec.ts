import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  const auth = {
    validateUser: vi.fn(),
  };

  const config = {
    get: vi.fn().mockReturnValue('test-jwt-secret'),
  };

  let strategy: JwtStrategy;

  beforeEach(() => {
    vi.clearAllMocks();
    config.get.mockReturnValue('test-jwt-secret');
    strategy = new JwtStrategy(auth as any, config as any);
  });

  it('loads the active authenticated user', async () => {
    const user = { id: 'u', status: 'ACTIVE' };
    auth.validateUser.mockResolvedValue(user);

    await expect(strategy.validate({ sub: 'u' })).resolves.toEqual(user);

    expect(auth.validateUser).toHaveBeenCalledWith('u');
    expect(config.get).toHaveBeenCalledWith('JWT_SECRET');
  });

  it('rejects missing or inactive users', async () => {
    auth.validateUser.mockResolvedValue(null);

    await expect(strategy.validate({ sub: 'missing' })).resolves.toBeNull();
  });

  it('rejects a missing JWT secret', () => {
    config.get.mockReturnValue(undefined);

    expect(() => new JwtStrategy(auth as any, config as any)).toThrow(
      'JWT_SECRET is not configured',
    );
  });
});
