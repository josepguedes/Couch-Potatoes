/**
 * Live video through the streaming server of this computer (streaming-server/src/relay.ts): the
 * request goes out as a player app's would, with no `Origin`. Some live sources answer a web page
 * with a notice in place of the channel ("Want to continue watching?"), and a page on https cannot
 * ask for plain http at all. Without the server the links are used as they come.
 */
import { checkServer, getServerUrl } from '@/features/addons/streamingServer';
import { inDesktopApp } from '@/lib/desktop';

/** Only a server on this computer relays: it refuses to be anyone's relay from further away. */
const OWN = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
/** How long a look at whether the server is up is kept, in ms. */
const KEEP = 30_000;

let seen: { at: number; base: string | null } | null = null;

/** The address of the relay, or null when this computer has no streaming server running. */
export async function relayBase(): Promise<string | null> {
  if (seen && Date.now() - seen.at < KEEP) return seen.base;
  const server = getServerUrl().replace(/\/+$/, '');
  const base = OWN.test(server) && (await checkServer(server)) ? server : null;
  seen = { at: Date.now(), base };
  return base;
}

/** What the installed app already does for itself: it sends no `Origin`. */
const ownOrigin = () => !inDesktopApp;

/** Whether this link goes through the relay: all of them on the website; in the app only the
 *  plain http ones on an https page, which the page cannot ask for by itself. */
export const needsRelay = (href: string): boolean =>
  ownOrigin() || (window.location.protocol === 'https:' && href.startsWith('http:'));

export const viaRelay = (base: string, href: string): string =>
  `${base}/relay?url=${encodeURIComponent(href)}`;

/** A link that is already through the relay: the page may open it even on https (it is local). */
export const isRelayed = (href: string): boolean =>
  OWN.test(href.split('/relay?url=')[0] ?? '') && href.includes('/relay?url=');
