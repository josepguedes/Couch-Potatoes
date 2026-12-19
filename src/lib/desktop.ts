/** The desktop app is this same site inside an Electron window. */
export const inDesktopApp =
  typeof navigator !== 'undefined' && /Electron\//.test(navigator.userAgent);

const RELEASES = 'https://github.com/josepguedes/Couch-Potatoes/releases/latest/download';
export const DOWNLOAD_URLS = {
  macArm: `${RELEASES}/Couch-Potatoes-mac-arm64.dmg`,
  macIntel: `${RELEASES}/Couch-Potatoes-mac-x64.dmg`,
  windows: `${RELEASES}/Couch-Potatoes-windows-x64.exe`,
} as const;

export type DesktopOs = 'mac' | 'windows' | 'other';

/** Which installer to put first for this visitor. */
export function detectOs(userAgent: string): DesktopOs {
  if (/Windows/i.test(userAgent)) return 'windows';
  // iPhone / iPad say "like Mac OS X": they can't run the app.
  if (/Macintosh|Mac OS X/i.test(userAgent) && !/iPhone|iPad|iPod/i.test(userAgent)) return 'mac';
  return 'other';
}
