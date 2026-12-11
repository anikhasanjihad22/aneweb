// Platform host: the CineHub browser extension, when installed.
// Mirrors the contract Vega's src/platform/host.ts defines, but for CineHub:
// the extension's page bridge exposes window.cinehubPlatformHost (MAIN world)
// and resolves window.cinehubPlatformHostReady within 2s. When no extension
// is installed, getPlatformHost() returns undefined and every caller must
// fall back to the existing /api/proxy path — the site must work without it.

export type HostHeader = [string, string];

export interface StoredCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  hostOnly: boolean;
  expiresAt: number | null;
  createdAt: number;
}

export interface CookieUpdate {
  url: string;
  headers: string[];
}

export interface HostRequest {
  url: string;
  method?: string;
  headers?: HostHeader[];
  body?: number[];
  redirect?: 'follow' | 'manual' | 'error';
  credentials?: 'omit';
  cookies?: StoredCookie[];
  scope?: string;
  signal?: AbortSignal;
}

export interface HostResponse {
  url: string;
  status: number;
  statusText: string;
  headers: HostHeader[];
  body: number[];
  cookieUpdates?: CookieUpdate[];
}

export interface ProviderVerificationRequest {
  url: string;
  // The extension only ever waits for cf_clearance.
  waitForCookie?: 'cf_clearance';
  scope?: string;
  signal?: AbortSignal;
}

export interface ProviderVerificationResult {
  url: string;
  userAgent: string;
  cookie: {
    name: string;
    value: string;
    domain: string;
    path: string;
    secure: boolean;
    httpOnly: boolean;
    expiresAt: number | null;
  };
}

export interface PreparedMediaSource {
  id: string;
  source: string;
  headers?: Record<string, string>;
  format?: 'hls' | 'mp4';
}

export interface MediaSourceDescriptor {
  id?: string;
  source: string;
  headers?: Record<string, string>;
  format?: 'hls' | 'mp4';
}

export interface PlatformHost {
  version: 1;
  kind: 'browser-extension';
  capabilities: {
    restrictedHeaders: boolean;
    isolatedCookies: boolean;
    manualRedirects: boolean;
    mediaDelivery: boolean;
    publicDestinationChecks: boolean;
    crossOriginMediaOrigin: boolean;
  };
  request(request: HostRequest, signal?: AbortSignal): Promise<HostResponse>;
  verifyProvider(
    request: ProviderVerificationRequest,
    signal?: AbortSignal,
  ): Promise<ProviderVerificationResult>;
  prepareMediaSource(source: MediaSourceDescriptor): Promise<PreparedMediaSource>;
  releaseMediaSource(id: string): Promise<void>;
}

declare global {
  interface Window {
    cinehubPlatformHost?: PlatformHost;
    cinehubPlatformHostReady?: Promise<unknown>;
  }
}

export function isBrowserExtensionInstalled(): boolean {
  return typeof window !== 'undefined' && !!window.cinehubPlatformHost;
}

export async function waitForPlatformHost(timeoutMs = 2000): Promise<PlatformHost | undefined> {
  const ready = window.cinehubPlatformHostReady;
  if (ready) {
    try {
      await Promise.race([ready, new Promise(resolve => setTimeout(resolve, timeoutMs))]);
    } catch {
      // The extension never answered; fall through to the proxy path.
    }
  }
  return getPlatformHost();
}

export function getPlatformHost(): PlatformHost | undefined {
  const host = window.cinehubPlatformHost;
  if (!host) return undefined;
  if (host.version !== 1 || host.kind !== 'browser-extension') return undefined;
  if (typeof host.request !== 'function' || typeof host.verifyProvider !== 'function') return undefined;
  if (typeof host.prepareMediaSource !== 'function' || typeof host.releaseMediaSource !== 'function') return undefined;
  return host;
}

export class PlatformAccessError extends Error {
  readonly cause: unknown;
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'PlatformAccessError';
    this.cause = cause;
  }
}
