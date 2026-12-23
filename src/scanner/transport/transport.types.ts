import type { IncomingHttpHeaders, IncomingMessage, RequestOptions } from 'node:http';

export interface DnsResolver { resolve(hostname: string): Promise<string[]>; }
export interface CertificateMetadata { authorized: boolean; authorizationError?: string; validFrom?: string; validTo?: string; subject?: unknown; subjectAltName?: string; }
export interface SafeHttpResponse { statusCode: number; headers: IncomingHttpHeaders; body: Buffer; url: string; certificate?: CertificateMetadata; }
export interface RequestHandle { abort(): void; destroy(error?: Error): void; setTimeout(milliseconds: number, callback: () => void): this; on(event: string, listener: (...args: unknown[]) => void): this; end(): void; }
export type RequestFactory = (options: RequestOptions, callback: (response: IncomingMessage) => void) => RequestHandle;
