import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The phone apps (Android .apk, iPhone .ipa) are a shell around the website, like the desktop
 * app: the video plays on the phone itself (see src/features/player/ondevice), so nothing else
 * has to run. The page it opens is always the latest one, so the app rarely needs reinstalling.
 */
const config: CapacitorConfig = {
  appId: 'com.couchpotatoes.mobile',
  appName: 'Couch Potatoes',
  // Only shown if the site cannot be reached.
  webDir: 'mobile/www',
  // Lets the site know it runs inside the app (it then plays video, as the desktop app does).
  appendUserAgent: 'CouchPotatoesMobile',
  backgroundColor: '#0b0d12',
  server: {
    url: 'https://couch-potatoes.vercel.app',
    androidScheme: 'https',
  },
};

export default config;
