import { lookup } from 'node:dns/promises';
import net from 'node:net';

/** Addresses that are a machine itself or a private network: never a legitimate file host. */
export function isPrivateAddress(address: string): boolean {
  if (net.isIPv6(address)) {
    const a = address.toLowerCase();
    if (a === '::1' || a === '::') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return a.startsWith('::ffff:') || /^(fc|fd|fe[89ab])/.test(a);
  }
  const [a = 0, b = 0] = address.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

/** A public https site on the usual port, by name (not by number). */
export async function isPublicUrl(url: URL): Promise<boolean> {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return false;
  const found = await lookup(host, { all: true }).catch(() => []);
  return found.length > 0 && !found.some((x) => isPrivateAddress(x.address));
}
