import dns from 'dns/promises';
import { BadRequestError } from './errors.util.js';

// CIDR/IP check helper for SSRF protection
function isPrivateOrReservedIp(ip: string): boolean {
  // IPv6 loopback / link-local / private
  if (ip === '::1' || ip.startsWith('fe80:') || ip.startsWith('fc00:') || ip.startsWith('fd00:')) {
    return true;
  }

  // IPv4 mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    ip = ip.substring(7);
  }

  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) {
    return true; // Malformed IP is rejected
  }

  const [a, b] = parts;

  // 0.0.0.0/8 (Current network)
  if (a === 0) return true;
  // 10.0.0.0/8 (Private network)
  if (a === 10) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local / AWS / Cloud metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (Private network: 172.16.0.0 - 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16 (Private network)
  if (a === 192 && b === 168) return true;
  // 224.0.0.0/4 (Multicast)
  if (a >= 224 && a <= 239) return true;
  // 240.0.0.0/4 (Reserved)
  if (a >= 240) return true;

  return false;
}

export async function validateUrlForSsrf(urlString: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    throw new BadRequestError('Invalid website URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestError(`Forbidden URL protocol: ${parsed.protocol}. Only http and https are permitted.`);
  }

  const hostname = parsed.hostname.toLowerCase();

  // Block localhost and internal names
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local')
  ) {
    throw new BadRequestError('SSRF Protection: Access to local domains is prohibited');
  }

  // Resolve DNS to verify destination IP addresses
  try {
    const lookupResults = await dns.lookup(hostname, { all: true });
    if (!lookupResults || lookupResults.length === 0) {
      throw new BadRequestError('Domain could not be resolved by DNS');
    }

    for (const record of lookupResults) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new BadRequestError(`SSRF Protection: Domain resolves to private/internal IP address (${record.address})`);
      }
    }
  } catch (err: any) {
    if (err instanceof BadRequestError) throw err;
    throw new BadRequestError(`DNS resolution failed for domain ${hostname}: ${err.message}`);
  }

  return parsed;
}
