// Consent for provider verification (the openWebView step).
// Before the extension opens a verification window for a provider, the user
// must agree once. Preference is stored in localStorage:
//   "ask"   — ask every time (default)
//   "allow" — always allow verification for any provider
//   "block" — never open a verification window (providers fall back to their
//             no-verification path, which usually means they cannot play)
// The prompt itself is a plain window.confirm on the main thread so it works
// without a dialog component; Settings > Preferences lets the user change it.

export type VerificationConsent = 'ask' | 'allow' | 'block';

const KEY = 'cinehub-verification-consent';

export function getVerificationConsent(): VerificationConsent {
  try {
    const value = localStorage.getItem(KEY);
    if (value === 'allow' || value === 'block' || value === 'ask') return value;
  } catch {
    // Storage unavailable; treat as ask.
  }
  return 'ask';
}

export function setVerificationConsent(value: VerificationConsent): void {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    // Ignore; consent then defaults to ask.
  }
}

/** Returns true when the site may open a verification window for this provider. */
export function authorizeVerification(providerName: string, url: string): boolean {
  const consent = getVerificationConsent();
  if (consent === 'allow') return true;
  if (consent === 'block') return false;
  let host = url;
  try {
    host = new URL(url).hostname;
  } catch {
    // Keep the raw value.
  }
  return window.confirm(
    `CineHub needs to verify the provider "${providerName}" (${host}) to play this title.\n\n` +
      `The CineHub browser extension will open the provider in a private window for up to 90 seconds so you can complete its security check. ` +
      `Only the provider's cookies are saved — nothing else is read from that window.\n\n` +
      `Allow verification for this provider?`,
  );
}
