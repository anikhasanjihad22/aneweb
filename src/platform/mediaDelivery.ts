// Media delivery through the CineHub browser extension.
// When the extension is installed and a stream carries custom headers (e.g.
// MovieBox X-MB-Token), the extension rewrites the HLS playlist and serves
// it from a blob URL with the headers applied by the extension's network
// rules — the same mechanism Vega uses. Without the extension, or when the
// prepare step fails, the player falls back to its existing direct/proxy logic.

import { getPlatformHost } from './host';
import type { MediaSourceDescriptor, PreparedMediaSource } from './host';

export async function prepareMediaSource(
  source: MediaSourceDescriptor,
): Promise<PreparedMediaSource | undefined> {
  const host = getPlatformHost();
  if (!host) return undefined;
  try {
    return await host.prepareMediaSource(source);
  } catch {
    return undefined;
  }
}

export async function releaseMediaSource(id: string): Promise<void> {
  const host = getPlatformHost();
  if (!host) return;
  try {
    await host.releaseMediaSource(id);
  } catch {
    // The extension may already have released it; ignore.
  }
}
