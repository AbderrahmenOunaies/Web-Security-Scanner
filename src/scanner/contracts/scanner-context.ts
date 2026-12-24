import type { TransportOutcome } from './transport-outcome.js'; export interface ScannerContext { targetUrl:string; http:TransportOutcome; https:TransportOutcome; }
