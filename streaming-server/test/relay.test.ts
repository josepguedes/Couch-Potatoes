import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rewritePlaylist } from '../src/relay.ts';

const playlist = [
  '#EXTM3U',
  '#EXT-X-KEY:METHOD=AES-128,URI="key.bin"',
  '#EXTINF:8.0,',
  'seg1.ts',
  '#EXTINF:8.0,',
  'http://other.example/hls/seg2.ts?x=1',
].join('\n');

describe('relay playlists', () => {
  const out = rewritePlaylist(
    playlist,
    new URL('https://a.example/live/index.m3u8'),
    'http://127.0.0.1:8790',
  );
  const lines = out.split('\n');

  it('points every segment at the relay, whole', () => {
    assert.equal(
      lines[3],
      'http://127.0.0.1:8790/relay?url=' + encodeURIComponent('https://a.example/live/seg1.ts'),
    );
    assert.equal(
      lines[5],
      'http://127.0.0.1:8790/relay?url=' +
        encodeURIComponent('http://other.example/hls/seg2.ts?x=1'),
    );
  });

  it('points the addresses inside tags too, and leaves the tags alone', () => {
    assert.ok(
      lines[1]!.includes(
        'URI="http://127.0.0.1:8790/relay?url=' +
          encodeURIComponent('https://a.example/live/key.bin') +
          '"',
      ),
    );
    assert.equal(lines[0], '#EXTM3U');
    assert.equal(lines[2], '#EXTINF:8.0,');
  });
});
