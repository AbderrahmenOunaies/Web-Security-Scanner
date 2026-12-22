import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('is provided and exported by PrismaModule', async () => {
    const providers = Reflect.getMetadata('providers', PrismaModule);
    const exports = Reflect.getMetadata('exports', PrismaModule);
    expect(providers).toContain(PrismaService); expect(exports).toContain(PrismaService);
  });

  it('supports mocked connection lifecycle calls', async () => {
    const service = new PrismaService();
    const connect = vi.spyOn(service, '$connect').mockResolvedValue(undefined);
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue(undefined);
    await service.onModuleInit(); await service.onModuleDestroy();
    expect(connect).toHaveBeenCalledOnce(); expect(disconnect).toHaveBeenCalledOnce();
  });
});
