// WAF / provider verification through the CineHub browser extension.
// When a provider needs a verification cookie (e.g. Cloudflare cf_clearance),
// the flow is:
//   1. Ask the user (verificationConsent) — never open a window silently.
//   2. Fast path: if the jar already has the cookie, reuse it.
//   3. Otherwise host.verifyProvider() opens an incognito window, waits for
//      the cookie, and returns it; store it in the jar + the verification UA.
//   4. Retry the original page fetch through the extension host.
// Without the extension, openWebView stays undefined and providers take
// their no-verification path, exactly as before this change.

import { getPlatformHost } from './host';
import { authorizeVerification } from './verificationConsent';
import {
  getJar,
  getJarCookieMap,
  storeJarCookies,
  setProviderUserAgent,
} from './cookieJar';
import { hostFetch } from '../lib/http';

/** Fetch a page as text through the extension host (or the proxy fallback). */
async function fetchPageText(url: string, scope: string): Promise<string> {
  const res = await hostFetch({
    url,
    init: { method: 'GET', headers: [], body: { kind: 'none' }, redirect: 'follow' },
    scope,
  });
  return new TextDecoder().decode(Uint8Array.from(atob(res.bodyBase64), c => c.charCodeAt(0)));
}

export interface VerifyOptions {
  scope: string;
  url: string;
  cookieNames: string[];
}

const JAR_COOKIE_NAMES = ['cf_clearance'];

export async function verifyProviderAndRetry(
  { scope, url, cookieNames }: VerifyOptions,
  providerName: string,
): Promise<string> {
  const host = getPlatformHost();
  if (!host) throw new Error('Browser extension is required for provider verification.');

  // Fast path: the jar already has the cookie.
  const cached = getJarCookieMap(scope, url);
  if (cookieNames.some(name => cached[name])) {
    return fetchPageText(url, scope);
  }

  if (!authorizeVerification(providerName, url)) {
    throw new Error('Provider verification was declined.');
  }

  const result = await host.verifyProvider({
    url,
    waitForCookie: 'cf_clearance',
    scope,
  });
  storeJarCookies(scope, url, [
    { name: result.cookie.name, value: result.cookie.value },
  ]);
  setProviderUserAgent(scope, result.userAgent);

  return fetchPageText(url, scope);
}

/**
 * openWebView for the provider runner: an async function the provider code
 * calls when it needs a browser check. Returns the verification result, or
 * throws when the extension is absent, consent is declined, or the check
 * fails/times out. Returns undefined when no host is connected so providers
 * keep their old behaviour.
 */
export function makeOpenWebView(scope: string) {
  return async (url: string): Promise<unknown> => {
    const host = getPlatformHost();
    if (!host) return undefined;
    const jar = getJar(scope);
    const cached = jar.find(c => c.name === 'cf_clearance' && c.value);
    if (cached) return { cookies: { cf_clearance: cached.value } };
    if (!authorizeVerification('this provider', url)) {
      throw new Error('Provider verification was declined.');
    }
    const result = await host.verifyProvider({
      url,
      waitForCookie: 'cf_clearance',
      scope,
    });
    storeJarCookies(scope, url, [
      { name: result.cookie.name, value: result.cookie.value },
    ]);
    setProviderUserAgent(scope, result.userAgent);
    // Both shapes: providers read either .cookie or .cookies.
    return {
      url: result.url,
      userAgent: result.userAgent,
      cookie: result.cookie,
      cookies: { [result.cookie.name]: result.cookie.value },
    };
  };
}
