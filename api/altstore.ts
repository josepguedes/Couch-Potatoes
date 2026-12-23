import { cdnCache, errorResponse, json } from './_lib/http.js';

const REPO = 'josepguedes/Couch-Potatoes';
const IPA = 'Couch-Potatoes-ios.ipa';

type Release = {
  tag_name: string;
  published_at: string;
  body?: string | null;
  assets: { name: string; size: number; browser_download_url: string }[];
};

/** The `0.1.28` of `desktop-v0.1.28`. */
export const versionOf = (tag: string) => tag.replace(/^[^0-9]*/, '') || '0.0.0';

/**
 * The "source" AltStore and SideStore read: a list of apps with where to download them. Adding it
 * once (the site's button does it with one tap) lists the app there, and those apps then keep it
 * installed: they re-sign it before the 7 days a free Apple ID allows are up, in the background,
 * and offer each new version, so the person does not have to do anything.
 */
export function buildSource(release: Release | null, origin: string) {
  const ipa = release?.assets.find((a) => a.name === IPA);
  const icon = `${origin}/icons/icon-512.png`;
  const notes = (release?.body ?? '').replace(/^## What's new\s*/i, '').trim();
  return {
    name: 'Couch Potatoes',
    identifier: 'com.couchpotatoes.source',
    subtitle: 'Films and series, on your phone',
    description: 'The Couch Potatoes app for iPhone.',
    iconURL: icon,
    website: origin,
    tintColor: 'f4b942',
    apps:
      release && ipa
        ? [
            {
              name: 'Couch Potatoes',
              bundleIdentifier: 'com.couchpotatoes.mobile',
              developerName: 'Couch Potatoes',
              subtitle: 'Films and series',
              localizedDescription:
                'Watch films and series on your iPhone. The video plays on the phone itself: nothing has to stay on at home.',
              iconURL: icon,
              tintColor: 'f4b942',
              screenshotURLs: [],
              versions: [
                {
                  version: versionOf(release.tag_name),
                  date: release.published_at,
                  size: ipa.size,
                  downloadURL: ipa.browser_download_url,
                  localizedDescription: notes.slice(0, 600) || 'Improvements and fixes.',
                  minOSVersion: '17.1',
                },
              ],
              // The older fields, for the versions of AltStore that do not read `versions`.
              version: versionOf(release.tag_name),
              versionDate: release.published_at,
              size: ipa.size,
              downloadURL: ipa.browser_download_url,
              versionDescription: notes.slice(0, 600) || 'Improvements and fixes.',
            },
          ]
        : [],
    news: [],
  };
}

async function latestRelease(): Promise<Release | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'couch-potatoes-site' },
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? ((await res.json()) as Release) : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const release = await latestRelease();
  if (!release) return errorResponse(502, 'The releases could not be read');
  return json(buildSource(release, new URL(request.url).origin), {
    headers: { 'Cache-Control': cdnCache(600) },
  });
}
