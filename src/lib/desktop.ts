/** The desktop app is this same site inside an Electron window. */
export const inDesktopApp =
  typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);

/** The phone app (Android / iPhone): the site inside a native shell, which says so in its user agent. */
export const inMobileApp =
  typeof navigator !== 'undefined' && /CouchPotatoesMobile/.test(navigator.userAgent);

/** The app installed on a television (tv/): the site inside a native shell, laid out by TvApp. */
export const inTvApp =
  typeof navigator !== 'undefined' && /CouchPotatoesTV/.test(navigator.userAgent);

/**
 * The site added to the home screen of a phone or tablet (it opens as an app, not a tab), or the
 * phone app. On a computer this is never true, even if the site is installed from the browser:
 * computers use the desktop app, so the player stays off there.
 */
export const inInstalledApp =
  inMobileApp ||
  (typeof window !== 'undefined' &&
    detectPhone(navigator.userAgent, navigator.maxTouchPoints) !== null &&
    (window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true));

/** The news are switched off for now. When they return: the website only, `!inDesktopApp`. */
export const newsEnabled: boolean = false;

/**
 * Watching on the website is for phones and tablets (the video plays on the phone itself) and
 * for the desktop app. A computer's browser doesn't get the player: computers use the desktop
 * app. Set VITE_WEB_PLAYER=on to bring it back there (e.g. while developing).
 */
export const webPlayerEnabled =
  inDesktopApp ||
  inInstalledApp ||
  (typeof navigator !== 'undefined' &&
    detectPhone(navigator.userAgent, navigator.maxTouchPoints) !== null) ||
  import.meta.env.VITE_WEB_PLAYER === 'on';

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

export type PhoneOs = 'ios' | 'android';

/** The phone or tablet the page is open on, if it is one (iPads say "Macintosh" since iPadOS 13). */
export function detectPhone(userAgent: string, touchPoints = 0): PhoneOs | null {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Macintosh/i.test(userAgent) && touchPoints > 1) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return null;
}

export type DesktopOs = 'mac' | 'windows' | 'other';

/** Which installer to put first for this visitor. */
export function detectOs(userAgent: string): DesktopOs {
  if (/Windows/i.test(userAgent)) return 'windows';
  // iPhone / iPad say "like Mac OS X": they can't run the app.
  if (/Macintosh|Mac OS X/i.test(userAgent) && !/iPhone|iPad|iPod/i.test(userAgent)) return 'mac';
  return 'other';
}
