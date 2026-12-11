// LocalStorage-backed per-provider cookie jar (site side).
// Keyed by provider scope (e.g. "1:nasa" from the server id + provider value),
// the same scope the provider runner passes to the extension. Cookies stored
// here come from provider verification (cf_clearance) and from the extension
// host's response cookie updates; they are sent back to the extension on the
// next request for that scope.

import { decodeCookieJar, putCookies, matchingCookies, cookieMap, responseCookies } from './cookieRules';
import type { StoredCookie } from './host';

const PREFIX = 'cinehub_provider_cookies:';
const UA_PREFIX = 'cinehub_provider_user_agent:';

export function jarKey(scope: string): string {
  return `${PREFIX}${scope}`;
}

export function getJar(scope: string): StoredCookie[] {
  try {
    return decodeCookieJar(JSON.parse(localStorage.getItem(jarKey(scope)) ?? 'null'));
  } catch {
    return [];
  }
}

function saveJar(scope: string, jar: StoredCookie[]): void {
  try {
    localStorage.setItem(jarKey(scope), JSON.stringify({ version: 2, cookies: jar }));
  } catch {
    // Storage full or unavailable; the jar is a cache, not a requirement.
  }
}

export function storeJarCookies(
  scope: string,
  url: string,
  cookies: { name: string; value: string }[],
): StoredCookie[] {
  const jar = putCookies(getJar(scope), url, cookies.map(c => ({ ...c, path: '/' })));
  saveJar(scope, jar);
  return jar;
}

export function storeSetCookies(
  scope: string,
  url: string,
  headers: string[],
): StoredCookie[] {
  const jar = responseCookies(getJar(scope), url, headers);
  saveJar(scope, jar);
  return jar;
}

export function getJarCookieMap(scope: string, url: string): Record<string, string> {
  return cookieMap(getJar(scope), url);
}

export function matchingJarCookies(scope: string, url: string): StoredCookie[] {
  return matchingCookies(getJar(scope), url);
}

export function getProviderUserAgent(scope: string): string | undefined {
  try {
    return localStorage.getItem(`${UA_PREFIX}${scope}`) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setProviderUserAgent(scope: string, userAgent: string): void {
  try {
    localStorage.setItem(`${UA_PREFIX}${scope}`, userAgent);
  } catch {
    // Ignore; the jar still works without a stored user agent.
  }
}
