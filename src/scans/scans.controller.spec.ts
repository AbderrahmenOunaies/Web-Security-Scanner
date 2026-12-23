import { describe, expect, it, vi } from 'vitest';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { ScansController } from './scans.controller.js';

describe('ScansController', () => { const service = { create: vi.fn(), list: vi.fn(), get: vi.fn(), listForWebsite: vi.fn() }; const controller = new ScansController(service as any); const req = { user: { id: 'u' } }; it('applies JwtAuthGuard', () => expect(Reflect.getMetadata(GUARDS_METADATA, ScansController)).toContain(JwtAuthGuard)); it('delegates all endpoints using request user id', async () => { const dto = { websiteId: 'w' }; const query = { page: 1, limit: 20 }; await controller.create(req, dto); await controller.list(req, query as any); await controller.get(req, 's'); await controller.listForWebsite(req, 'w', query as any); expect(service.create).toHaveBeenCalledWith('u', dto); expect(service.list).toHaveBeenCalledWith('u', query); expect(service.get).toHaveBeenCalledWith('u', 's'); expect(service.listForWebsite).toHaveBeenCalledWith('u', 'w', query); }); });
