// Public-destination checks for the CineHub extension, without bundled deps.
// Rejects private/loopback/link-local/CGNAT/reserved addresses and local names;
// hostnames are validated with a DNS-over-HTTPS lookup in network-guard.mjs.
const IPV4_PRIVATE = [
  [[0, 0, 0, 0], 8], [[10, 0, 0, 0], 8], [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8], [[169, 254, 0, 0], 16], [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24], [[192, 0, 2, 0], 24], [[192, 88, 99, 0], 24],
  [[192, 168, 0, 0], 16], [[198, 18, 0, 0], 15], [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24], [[224, 0, 0, 0], 4], [[240, 0, 0, 0], 4],
  [[255, 255, 255, 255], 32],
];
const parseIPv4 = (host) => {
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some(o => o > 255)) return null;
  return octets;
};
const inRange = (octets, [net, prefix]) => {
  const addr = (octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3];
  const base = (net[0] << 24) | (net[1] << 16) | (net[2] << 8) | net[3];
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (addr & mask) === (base & mask);
};
export function isPublicAddress(value) {
  const host = value.replace(/^\[|\]$/g, '');
  const v4 = parseIPv4(host);
  if (v4) return !IPV4_PRIVATE.some(range => inRange(v4, range));
  if (host.includes(':')) {
    const lower = host.toLowerCase();
    // IPv6: reject loopback, unspecified, link-local, unique-local, mapped v4.
    if (lower === '::1' || lower === '::' || lower.startsWith('fe8') || lower.startsWith('fe9') ||
        lower.startsWith('fea') || lower.startsWith('feb') || lower.startsWith('fc') || lower.startsWith('fd') ||
        lower.startsWith('::ffff:')) return false;
    return true;
  }
  return false;
}
export function publicHttpUrl(value) {
  const url = new URL(value), host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !host ||
      (!host.includes('.') && !host.includes(':')) ||
      /(?:^|\.)(?:localhost|local|internal|lan|home|test|invalid)$/.test(host) || host.endsWith('.home.arpa') ||
      (parseIPv4(host) && !isPublicAddress(host))) {
    throw new Error('Provider destination is blocked: only public HTTP(S) servers are allowed.');
  }
  return url;
}
