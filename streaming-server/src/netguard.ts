import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { StreamError } from './errors.ts';

/** Addresses that are this machine or a private network: never a legitimate media host. */
export function isPrivateAddress(address: string): boolean {
  if (net.isIPv6(address)) {
    const a = address.toLowerCase();
    if (a === '::1' || a === '::') return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(a);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return /^(fc|fd|fe[89ab])/.test(a);
  }
  const [a, b] = address.split('.').map(Number) as [number, number];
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

/**
 * Refuses an address that points back at this computer or its network, so the server can't be
 * used to reach things behind it (router, other devices, cloud metadata). Our own stream
 * addresses are checked before this and don't come through here.
 */
export async function assertPublicUrl(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host.toLowerCase() === 'localhost' || host.toLowerCase().endsWith('.localhost'))
    throw new StreamError('bad_src', 400, 'Addresses on this network are not allowed');
  const addresses = net.isIP(host)
    ? [host]
    : await lookup(host, { all: true }).then(
        (r) => r.map((x) => x.address),
        () => [] as string[],
      );
  if (addresses.some(isPrivateAddress))
    throw new StreamError('bad_src', 400, 'Addresses on this network are not allowed');
}
