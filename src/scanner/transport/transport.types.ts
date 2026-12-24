import type { IncomingHttpHeaders, IncomingMessage, RequestOptions } from 'node:http';

export type TransportFailureKind =
  | 'DNS_FAILURE'
  | 'CONNECTION_FAILURE'
  | 'TIMEOUT'
  | 'TLS_CERTIFICATE_FAILURE'
  | 'TLS_HANDSHAKE_FAILURE'
  | 'REDIRECT_REJECTED'
  | 'RESPONSE_ABORTED'
  | 'RESPONSE_TOO_LARGE'
  | 'INVALID_URL'
  | 'UNKNOWN';

export class SafeHttpError extends Error {
  constructor(
    public readonly kind: TransportFailureKind,
    message = 'Unable to fetch verification target',
  ) {
    super(message);
    this.name = 'SafeHttpError';
  }
}

export interface DnsResolver { resolve(hostname: string): Promise<string[]>; }
export interface CertificateMetadata { authorized: boolean; authorizationError?: string; validFrom?: string; validTo?: string; subject?: unknown; subjectAltName?: string; }
export interface SafeHttpResponse { statusCode: number; headers: IncomingHttpHeaders; body: Buffer; url: string; certificate?: CertificateMetadata; }
export interface RequestHandle { abort(): void; destroy(error?: Error): void; setTimeout(milliseconds: number, callback: () => void): this; on(event: string, listener: (...args: unknown[]) => void): this; end(): void; }
export type RequestFactory = (options: RequestOptions, callback: (response: IncomingMessage) => void) => RequestHandle;
