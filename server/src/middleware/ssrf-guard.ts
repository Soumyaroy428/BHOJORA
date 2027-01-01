import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set(['localhost', 'metadata.google.internal', 'metadata']);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a = 0, b = 0] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('::ffff:')) {
    return isPrivateIpv4(lower.slice('::ffff:'.length));
  }
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  return false;
}

export function isBlockedIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

export function parseSafePublicHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Disallowed URL protocol: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error(`Disallowed internal hostname: ${hostname}`);
  }

  if (net.isIP(hostname) !== 0 && isBlockedIpAddress(hostname)) {
    throw new Error(`Disallowed private or reserved IP address: ${hostname}`);
  }

  return parsed;
}

export async function assertSafeOutboundUrl(rawUrl: string): Promise<URL> {
  const parsed = parseSafePublicHttpUrl(rawUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

  if (net.isIP(hostname) === 0) {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (records.length === 0) {
      throw new Error(`Hostname did not resolve: ${hostname}`);
    }
    for (const record of records) {
      if (isBlockedIpAddress(record.address)) {
        throw new Error(`Hostname resolved to disallowed IP: ${record.address}`);
      }
    }
  }

  return parsed;
}

export async function fetchWithSsrfProtection(
  initialUrl: string,
  init: RequestInit = {},
  maxRedirects = 3,
): Promise<Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const safeUrl = await assertSafeOutboundUrl(currentUrl);
    const response = await fetch(safeUrl.toString(), {
      ...init,
      redirect: 'manual',
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        return response;
      }
      if (hop === maxRedirects) {
        throw new Error(`Exceeded maximum safe redirects (${maxRedirects})`);
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    return response;
  }

  throw new Error('Unexpected redirect termination');
}
