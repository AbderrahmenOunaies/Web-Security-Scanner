import { Injectable } from '@nestjs/common';
import { SafeHttpClient } from './transport/safe-http-client.js';
import type { ScannerContext } from './contracts/scanner-context.js';
import type { TransportFailureKind, TransportOutcome } from './contracts/transport-outcome.js';

@Injectable()
export class ScannerContextFactory {
  constructor(private readonly client: SafeHttpClient) {}

  async create(targetUrl: string): Promise<ScannerContext> {
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
    } catch {
      return this.unavailableContext(targetUrl, 'INVALID_URL');
    }
    const httpUrl = new URL(parsed);
    httpUrl.protocol = 'http:';
    const httpsUrl = new URL(parsed);
    httpsUrl.protocol = 'https:';
    const http = await this.observe(httpUrl.toString());
    const https = http.finalUrl?.startsWith('https:')
      ? http
      : await this.observe(httpsUrl.toString());
    return { targetUrl, http, https };
  }

  private async observe(url: string): Promise<TransportOutcome> {
    try {
      const response = await this.client.get(url);
      return { requestedUrl: url, response, finalUrl: response.url };
    } catch (error) {
      const kind =
        typeof error === 'object' && error !== null && 'kind' in error && typeof error.kind === 'string'
          ? error.kind
          : 'UNKNOWN';
      return {
        requestedUrl: url,
        failure: { kind: kind as TransportFailureKind, publicCode: 'TRANSPORT_UNAVAILABLE' },
      };
    }
  }

  private unavailableContext(targetUrl: string, kind: TransportFailureKind): ScannerContext {
    const failure: TransportOutcome['failure'] = { kind, publicCode: 'TRANSPORT_UNAVAILABLE' };
    return {
      targetUrl,
      http: { requestedUrl: targetUrl, failure },
      https: { requestedUrl: targetUrl, failure },
    };
  }
}
