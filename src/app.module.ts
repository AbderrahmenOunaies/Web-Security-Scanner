import { Module } from '@nestjs/common';
import { createObserveModule } from '@nestjs/observe';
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

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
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
  providers: [AppService],
})
export class AppModule {}
