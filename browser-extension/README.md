# CineHub browser extension

Runs CineHub provider networking from your own browser and IP, so providers
that block datacenter IPs or need a security check (Cloudflare) can work on
the website. Without it the site keeps working through its built-in proxy —
the extension only adds what the proxy cannot do.

What it does:

- **Provider requests** — fetches provider pages from your browser with a
  per-provider cookie jar, instead of the site's server-side proxy.
- **Provider verification** — when a provider needs a security check, the
  extension opens the challenge page in a private (incognito) window, waits
  for the clearance cookie (`cf_clearance`), and hands only that cookie back
  to the site. The site always asks you first (Settings → Preferences →
  Provider verification).
- **Media delivery** — rewrites HLS playlists so custom stream headers
  (e.g. MovieBox's per-stream token, Referer) are applied by the browser
  instead of being dropped.

This is CineHub's own extension. It is adapted from Vega's open-source
extension protocol, but it is a separate extension: its own name, its own
port (`cinehub-platform-v1`), and it only talks to `aneweb-lyart.vercel.app`
(and `localhost` for development) — never to Vega's domains.

## Install (load unpacked, Chrome / Edge / Brave)

1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `browser-extension/` folder from
   this repo (the folder containing `manifest.json`).
4. The CineHub icon appears in the toolbar. Open
   https://aneweb-lyart.vercel.app/ and reload the tab.
5. Click the extension icon → **Allow all websites**. Provider requests
   need this; without it the site falls back to its proxy and WAF providers
   keep failing.
6. In Settings → Preferences, **Extension status** should say "Installed".

## Verification needs "Allow in Incognito"

Provider verification opens the challenge page in a private window. For
that to work:

1. On `chrome://extensions`, find **CineHub** → **Details**.
2. Turn on **Allow in Incognito**.
3. Close any existing incognito windows first — the extension opens a fresh
   one so its cookies stay isolated from your normal browsing.

If verification still fails for a provider, the provider may be using a
check the extension cannot complete (for example a CAPTCHA that needs a
human, or a check that blocks headless/incognito windows). The site then
falls back to that provider's no-verification path, which usually means the
title cannot play from that provider — try another server from the menu.

## Chrome Web Store

Publishing to the Chrome Web Store needs the site owner's Chrome Web Store
developer account (a one-time $5 fee) and cannot be done from here. Until
then, load the extension unpacked as above; Chrome will show a reminder
that developer-mode extensions are enabled, which is expected.

## Notes for developers

- Manifest V3, service worker `background.mjs`, page bridge
  (`page-bridge.js`, MAIN world) + content script (`content.js`, ISOLATED
  world) connected on port `cinehub-platform-v1`. Message types:
  `request` (provider fetch), `prepare` / `release` (media),
  `verify` (provider verification), `status`, `cancel`.
- The extension only accepts pages from `aneweb-lyart.vercel.app` and
  `localhost` / `127.0.0.1` (see `app-policy.mjs`). It refuses private,
  loopback and reserved destinations for provider requests
  (`networkPolicy.mjs`, `network-guard.mjs`).
- Cookie rules live in `cookieRules.mjs` and are mirrored in the site's
  `src/platform/cookieRules.ts`; keep the two in sync. The registrable-
  domain check uses a small list of well-known two-level public suffixes
  instead of the full suffix list — the one deliberate simplification
  versus Vega's version.
- Icons: `manifest.json` ships without extension icons (PNG icons are
  binary and were not part of this change). Add `icons/16.png`,
  `icons/32.png`, `icons/48.png`, `icons/128.png` and the `icons` /
  `action.default_icon` entries to enable them.
