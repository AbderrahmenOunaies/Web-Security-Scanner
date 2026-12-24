import { MODULE_METADATA } from '@nestjs/common/constants';
import { APP_GUARD } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppModule } from './app.module.js';
import { GLOBAL_RATE_LIMIT, GLOBAL_RATE_TTL_MS } from './common/rate-limit.constants.js';

describe('global HTTP rate limiting', () => {
  it('configures a global ThrottlerModule and guard', () => {
    const imports = Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule) as Array<{ module?: unknown }>;
    const providers = Reflect.getMetadata(MODULE_METADATA.PROVIDERS, AppModule) as Array<{ provide?: unknown; useClass?: unknown }>;
    expect(GLOBAL_RATE_LIMIT).toBe(100);
    expect(GLOBAL_RATE_TTL_MS).toBe(60_000);
    expect(imports.some((entry) => entry?.module === ThrottlerModule)).toBe(true);
    expect(providers).toContainEqual({ provide: APP_GUARD, useClass: ThrottlerGuard });
  });
});
