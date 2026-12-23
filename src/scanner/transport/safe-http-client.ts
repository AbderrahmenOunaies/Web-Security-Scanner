import * as http from 'node:http';
import * as https from 'node:https';
import { checkServerIdentity } from 'node:tls';
import type { PeerCertificate } from 'node:tls';
import type { IncomingMessage } from 'node:http';
import { normalizeVerificationDomain, validateRedirectTarget } from '../../verification/verification.utils.js';
import { PublicDnsResolver } from './dns-resolver.js';
import type { CertificateMetadata, DnsResolver, RequestFactory, SafeHttpResponse } from './transport.types.js';

const MAX_REDIRECTS = 5;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const TIMEOUT_MS = 10_000;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

function safeNetworkError(): Error { return new Error('Unable to fetch verification target'); }
function certificate(response: IncomingMessage): CertificateMetadata | undefined { const socket = response.socket as { authorized?: boolean; authorizationError?: string; getPeerCertificate?: () => Record<string, unknown> } | undefined; if (!socket?.getPeerCertificate) return undefined; const cert = socket.getPeerCertificate(); return { authorized: socket.authorized === true, authorizationError: typeof socket.authorizationError === 'string' ? socket.authorizationError : undefined, validFrom: typeof cert.valid_from === 'string' ? cert.valid_from : undefined, validTo: typeof cert.valid_to === 'string' ? cert.valid_to : undefined, subject: cert.subject, subjectAltName: typeof cert.subjectaltname === 'string' ? cert.subjectaltname : undefined }; }

export class SafeHttpClient {
  constructor(private readonly resolver: DnsResolver = new PublicDnsResolver(), private readonly factories?: { http?: RequestFactory; https?: RequestFactory }, private readonly timeoutMs = TIMEOUT_MS, private readonly maxBytes = MAX_RESPONSE_BYTES) {}

  async get(input: string): Promise<SafeHttpResponse> {
    let current = this.validateUrl(input);
    const originalDomain = current.hostname;
    const visited = new Set<string>();
    const deadline = Date.now() + this.timeoutMs;
    for (let redirects = 0; ; redirects++) {
      if (Date.now() >= deadline) throw safeNetworkError();
      if (visited.has(current.href)) throw new Error('Redirect loop detected');
      visited.add(current.href);
      const response = await this.request(current, deadline);
      if (!REDIRECT_CODES.has(response.statusCode)) return response;
      if (Date.now() >= deadline) throw safeNetworkError();
      const location = response.headers.location;
      if (typeof location !== 'string' || redirects >= MAX_REDIRECTS) throw new Error('Too many redirects');
      const destination = this.validateUrl(new URL(location, current).toString());
      validateRedirectTarget(destination.toString(), originalDomain);
      current = destination;
    }
  }

  private validateUrl(input: string): URL { let url: URL; try { url = new URL(input); } catch { throw new Error('Invalid verification URL'); } if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid verification URL'); normalizeVerificationDomain(url.hostname); if (url.port && ((url.protocol === 'http:' && url.port !== '80') || (url.protocol === 'https:' && url.port !== '443'))) throw new Error('Invalid verification URL'); return url; }

  private async request(url: URL, deadline: number): Promise<SafeHttpResponse> {
    return new Promise((resolve, reject) => {
      let settlement: 'pending' | 'success' | 'failure' = 'pending';
      let response: IncomingMessage | undefined;
      let request: ReturnType<RequestFactory> | undefined;
      let totalTimer: ReturnType<typeof setTimeout>;
      const finishError = () => { if (settlement === 'pending') { settlement = 'failure'; if (totalTimer) clearTimeout(totalTimer); request?.destroy(); if (typeof response?.destroy === 'function') response.destroy(); reject(safeNetworkError()); } };
      const finishSuccess = (value: SafeHttpResponse) => { if (settlement === 'pending') { settlement = 'success'; if (totalTimer) clearTimeout(totalTimer); resolve(value); } };
      const remaining = deadline - Date.now();
      if (remaining <= 0) { finishError(); return; }
      totalTimer = setTimeout(finishError, remaining);
      const start = async () => {
        try {
          const addresses = await this.resolver.resolve(url.hostname);
          if (settlement !== 'pending') return;
          const ip = addresses[0];
          const family = ip.includes(':') ? 6 : 4;
          const factory = (url.protocol === 'https:' ? (this.factories?.https ?? https.request) : (this.factories?.http ?? http.request)) as unknown as RequestFactory;
          request = factory({ hostname: ip, port: url.port || (url.protocol === 'https:' ? 443 : 80), method: 'GET', path: `${url.pathname}${url.search}`, headers: { host: url.host }, lookup: (_hostname, _options, callback) => callback(null, ip, family), ...(url.protocol === 'https:' ? { servername: url.hostname, rejectUnauthorized: true, checkServerIdentity: (_hostname: string, cert: PeerCertificate) => checkServerIdentity(url.hostname, cert) } : {}) }, incoming => {
          response = incoming;
          let ended = false;
          const chunks: Buffer[] = [];
          let total = 0;
          const cert = certificate(incoming);
          const isRedirect = REDIRECT_CODES.has(incoming.statusCode ?? 0);
          const declared = Number(incoming.headers?.['content-length']);
          if (!isRedirect && Number.isFinite(declared) && declared > this.maxBytes) { finishError(); return; }
          if (isRedirect) {
            incoming.on('aborted', finishError);
            incoming.on('error', finishError);
            incoming.on('close', () => { if (!ended) finishError(); });
            incoming.on('end', () => { ended = true; finishSuccess({ statusCode: incoming.statusCode ?? 0, headers: incoming.headers, body: Buffer.alloc(0), url: url.toString(), certificate: cert }); });
            incoming.resume?.();
            return;
          }
          incoming.on('data', (chunk: Buffer) => { if (settlement !== 'pending') return; total += chunk.length; if (total > this.maxBytes) { finishError(); return; } chunks.push(chunk); });
          incoming.on('aborted', finishError);
          incoming.on('error', finishError);
          incoming.on('close', () => { if (!ended) finishError(); });
          incoming.on('end', () => { ended = true; finishSuccess({ statusCode: incoming.statusCode ?? 0, headers: incoming.headers, body: Buffer.concat(chunks), url: url.toString(), certificate: cert }); });
          });
          if (settlement !== 'pending') { if (settlement === ('failure' as typeof settlement)) request.destroy(); return; }
          request.setTimeout(Math.min(this.timeoutMs, Math.max(1, deadline - Date.now())), finishError);
          request.on('error', finishError);
          request.end();
        } catch { finishError(); }
      };
      void start();
    });
  }
}
