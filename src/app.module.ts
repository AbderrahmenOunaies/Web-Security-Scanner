
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { WebsitesModule } from './websites/websites.module.js';
import { VerificationModule } from './verification/verification.module.js';
import { ScansModule } from './scans/scans.module.js';
import { ScannerModule } from './scanner/scanner.module.js';
import { FindingsModule } from './findings/findings.module.js';
import { AdminModule } from './admin/admin.module.js';
import { CommonModule } from './common/common.module.js';
import { GLOBAL_RATE_LIMIT, GLOBAL_RATE_TTL_MS } from './common/rate-limit.constants.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([{ ttl: GLOBAL_RATE_TTL_MS, limit: GLOBAL_RATE_LIMIT }]),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'web-security-scanner',
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    WebsitesModule,
    VerificationModule,
    ScansModule,
    ScannerModule,
    FindingsModule,
    AdminModule,
    CommonModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
