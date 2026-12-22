
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WebsitesController } from './websites.controller.js';
import { WebsitesService } from './websites.service.js';

describe('WebsitesController', () => {
  let controller: WebsitesController;

  const mockService = {
    create: vi.fn(),
    list: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new WebsitesController(
      mockService as unknown as WebsitesService,
    );
  });

  const req = { user: { id: 'user-1' } };

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should delegate create with authenticated owner', () => {
    const dto = { name: 'Test', url: 'https://example.com' };
    controller.create(req, dto);
    expect(mockService.create).toHaveBeenCalledWith('user-1', dto);
  });

  it('should delegate findAll with authenticated owner', () => {
    controller.findAll(req);
    expect(mockService.list).toHaveBeenCalledWith('user-1');
  });

  it('should delegate findOne with authenticated owner', () => {
    controller.findOne(req, 'website-1');
    expect(mockService.get).toHaveBeenCalledWith('user-1', 'website-1');
  });

  it('should delegate update with authenticated owner', () => {
    const dto = { name: 'Updated' };
    controller.update(req, 'website-1', dto);
    expect(mockService.update).toHaveBeenCalledWith('user-1', 'website-1', dto);
  });

  it('should delegate remove with authenticated owner', () => {
    controller.remove(req, 'website-1');
    expect(mockService.remove).toHaveBeenCalledWith('user-1', 'website-1');
  });
});
