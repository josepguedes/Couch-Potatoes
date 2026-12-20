/** The desktop app is this same site inside an Electron window. */
export const inDesktopApp =
  typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);

/** The news page is for the website only: the desktop app doesn't show it. */
export const newsEnabled = !inDesktopApp;

/**
 * Watching on the website is paused during the beta: the player works in the desktop app
 * only. Nothing is removed; set VITE_WEB_PLAYER=on to bring it back (e.g. while developing).
 */
export const webPlayerEnabled = inDesktopApp || import.meta.env.VITE_WEB_PLAYER === 'on';

/** Where "home" is: the films in the app, the front page on the website (no player there yet). */
export const homePath = webPlayerEnabled ? '/home' : '/';

const RELEASES = 'https://github.com/josepguedes/Couch-Potatoes/releases/latest/download';
export const DOWNLOAD_URLS = {
  macArm: `${RELEASES}/Couch-Potatoes-mac-arm64.dmg`,
  macIntel: `${RELEASES}/Couch-Potatoes-mac-x64.dmg`,
  windows: `${RELEASES}/Couch-Potatoes-windows-x64.exe`,
} as const;

/**
 * Mac install from the Terminal. Files fetched by curl carry no "downloaded from the
 * internet" mark, so macOS shows no warning for the app.
 */
export const MAC_INSTALL_COMMAND = [
  `curl -fL -o ~/Downloads/CouchPotatoesBeta.dmg ${RELEASES}/Couch-Potatoes-mac-$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64).dmg`,
  'hdiutil attach -nobrowse -quiet -mountpoint /tmp/cp-install ~/Downloads/CouchPotatoesBeta.dmg',
  'cp -R "/tmp/cp-install/Couch Potatoes Beta.app" /Applications/',
  'hdiutil detach -quiet /tmp/cp-install',
  'open -a "Couch Potatoes Beta"',
].join(' && ');

export type DesktopOs = 'mac' | 'windows' | 'other';

/** Which installer to put first for this visitor. */
export function detectOs(userAgent: string): DesktopOs {
  if (/Windows/i.test(userAgent)) return 'windows';
  // iPhone / iPad say "like Mac OS X": they can't run the app.
  if (/Macintosh|Mac OS X/i.test(userAgent) && !/iPhone|iPad|iPod/i.test(userAgent)) return 'mac';
  return 'other';
}
