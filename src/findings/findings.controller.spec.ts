import { describe, expect, it, vi } from 'vitest';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { FindingsController } from './findings.controller.js';
import { FindingsService } from './findings.service.js';

describe('FindingsController', () => {
  const service = { listFindings: vi.fn(), listChecks: vi.fn() };
  const controller = new FindingsController(service as unknown as FindingsService);
  const req = { user: { id: 'user-1' } };

  it('applies JwtAuthGuard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, FindingsController)).toContain(JwtAuthGuard);
  });

  it('delegates findings using only request.user.id and query filters', async () => {
    const query = { page: 2, limit: 10, severity: 'HIGH', checkName: 'cookie-security' };
    await controller.listFindings(req, 'scan-1', query);
    expect(service.listFindings).toHaveBeenCalledWith('user-1', 'scan-1', query);
  });

  it('delegates checks using only request.user.id', async () => {
    await controller.listChecks(req, 'scan-1');
    expect(service.listChecks).toHaveBeenCalledWith('user-1', 'scan-1');
  });
});
