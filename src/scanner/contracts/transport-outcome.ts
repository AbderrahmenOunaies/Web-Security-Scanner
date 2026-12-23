import type { SafeHttpResponse } from '../transport/transport.types.js';
export type { TransportFailureKind } from '../transport/transport.types.js';
import type { TransportFailureKind } from '../transport/transport.types.js';
export interface TransportFailure { kind:TransportFailureKind; publicCode:'TRANSPORT_UNAVAILABLE'; }
export interface TransportOutcome { requestedUrl:string; response?:SafeHttpResponse; finalUrl?:string; failure?:TransportFailure; }
