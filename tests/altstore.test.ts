import { describe, expect, it } from 'vitest';
import { buildSource, versionOf } from '../api/altstore';

const release = {
  tag_name: 'desktop-v0.1.28',
  published_at: '2026-12-24T10:00:00Z',
  body: "## What's new\n\n- Phone apps",
  assets: [
    { name: 'Couch-Potatoes-windows-x64.exe', size: 1, browser_download_url: 'https://x/exe' },
    { name: 'Couch-Potatoes-ios.ipa', size: 4242, browser_download_url: 'https://x/app.ipa' },
  ],
};

describe('the AltStore / SideStore source', () => {
  it('takes the version from the release tag', () => {
    expect(versionOf('desktop-v0.1.28')).toBe('0.1.28');
    expect(versionOf('v2.0.0')).toBe('2.0.0');
  });

  it('lists the iPhone app with its file, size and version', () => {
    const [app] = buildSource(release, 'https://site.test').apps;
    expect(app).toMatchObject({
      bundleIdentifier: 'com.couchpotatoes.mobile',
      version: '0.1.28',
      downloadURL: 'https://x/app.ipa',
    });
    expect(app?.versions[0]).toMatchObject({ size: 4242, version: '0.1.28' });
    expect(app?.iconURL).toBe('https://site.test/icons/icon-512.png');
  });

  it('lists nothing while the release has no iPhone file yet', () => {
    const none = { ...release, assets: release.assets.slice(0, 1) };
    expect(buildSource(none, 'https://site.test').apps).toEqual([]);
    expect(buildSource(null, 'https://site.test').apps).toEqual([]);
  });
});
