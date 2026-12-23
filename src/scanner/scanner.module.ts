import { Module } from '@nestjs/common';
import { ScannerContextFactory } from './scanner-context.factory.js';
import { ScannerService } from './scanner.service.js';
import { SafeHttpClient } from './transport/safe-http-client.js';
import type { SecurityCheck } from './contracts/security-check.interface.js';
import { HttpsAvailabilityCheck } from './checks/https-availability.check.js';
import { TlsCertificateCheck } from './checks/tls-certificate.check.js';
import { HttpsRedirectCheck } from './checks/https-redirect.check.js';
import { ContentSecurityPolicyCheck } from './checks/content-security-policy.check.js';
import { StrictTransportSecurityCheck } from './checks/strict-transport-security.check.js';
import { ContentTypeOptionsCheck } from './checks/x-content-type-options.check.js';
import { CookieSecurityCheck } from './checks/cookie-security.check.js';
import { CorsConfigurationCheck } from './checks/cors-configuration.check.js';
import { ServerDisclosureCheck } from './checks/server-disclosure.check.js';
import { ReferrerPolicyCheck } from './checks/referrer-policy.check.js';

const checkProviders = [
  HttpsAvailabilityCheck,
  TlsCertificateCheck,
  HttpsRedirectCheck,
  ContentSecurityPolicyCheck,
  StrictTransportSecurityCheck,
  ContentTypeOptionsCheck,
  CookieSecurityCheck,
  CorsConfigurationCheck,
  ServerDisclosureCheck,
  ReferrerPolicyCheck,
];

@Module({
  providers: [
    SafeHttpClient,
    ScannerContextFactory,
    ...checkProviders,
    {
      provide: ScannerService,
      useFactory: (context: ScannerContextFactory, ...checks: SecurityCheck[]) =>
        new ScannerService(context, checks),
      inject: [ScannerContextFactory, ...checkProviders],
    },
  ],
  exports: [ScannerService],
})
export class ScannerModule {}
