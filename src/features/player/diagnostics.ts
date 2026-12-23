/**
 * What the player did and how long it took, kept in memory so a slow computer can send it
 * with one click ("Copy diagnostics"). Addresses are cut to their host name: links can
 * carry debrid keys.
 */
const MAX_LINES = 250;
const lines: string[] = [];

export function mark(message: string): void {
  lines.push(`${new Date().toISOString().slice(11, 23)} ${message}`);
  if (lines.length > MAX_LINES) lines.shift();
}

export const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(1)} s`;

export function redact(text: string): string {
  return (
    text
      // Links (also URL-encoded ones): only the host stays.
      .replace(/(https?)(?::\/\/|%3A%2F%2F)([^/%\s'"?#]+)[^\s'"]*/gi, '$1://$2/…')
      .replace(/magnet:[^\s'"]+/gi, 'magnet:…')
      // The computer's user name, in file paths.
      .replace(/([\\/]Users[\\/])[^\\/\r\n]+/g, '$1…')
  );
}

/** The "server" on a phone is the phone itself: say what it can do. */
async function phoneReport(): Promise<string | null> {
  const [{ getServerUrl, serverMode }, { isDeviceServer, deviceSupported }] = await Promise.all([
    import('@/features/addons/streamingServer'),
    import('./ondevice'),
  ]);
  if (!isDeviceServer(getServerUrl())) return `not on-device here\n${serverMode()}`;
  const mse = 'ManagedMediaSource' in window ? 'ManagedMediaSource' : 'MediaSource';
  return [
    'on this phone (no server): the video is read and converted here',
    `playback engine: ${deviceSupported() ? 'supported' : 'NOT supported'} (${mse})`,
    `secure page: ${window.isSecureContext}`,
    serverMode(),
  ].join('\n');
}

export async function diagnosticsReport(): Promise<string> {
  const app = await window.couchDesktop?.getServer?.().catch(() => null);
  const phone = app ? null : await phoneReport().catch(() => null);
  return redact(
    [
      `Couch Potatoes diagnostics · ${new Date().toISOString()}`,
      navigator.userAgent,
      `processors: ${navigator.hardwareConcurrency}`,
      '',
      '--- player (UTC)',
      ...lines,
      '',
      '--- streaming server',
      app?.report ?? phone ?? 'not available outside the desktop app',
    ].join('\n'),
  );
}
