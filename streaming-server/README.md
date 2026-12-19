# Streaming server

Plays the torrents Torrentio finds in the Couch Potatoes player. **No Stremio needed**:
neither the app nor its server.

```
Website ──► Torrentio (stream list: infoHash, fileIdx, trackers)
   │
   └──► this server ──► BitTorrent peers (WebTorrent: DHT + trackers)
          │
          ├─ /torrents/:hash/files/:idx/stream   video over HTTP with Range → <video>
          └─ /hls/master.m3u8?src=…              ffmpeg → H.264/AAC HLS → hls.js
```

- **WebTorrent** downloads only the pieces the player reads (sequentially, from where
  it is watching), so playback starts after a few MB and seeking jumps ahead.
- **ffmpeg** (from the `ffmpeg-static` package) converts files the browser can't decode
  (MKV with AC3/DTS, HEVC, 10-bit H.264, AVI…) to HLS on demand. The player asks for it
  straight away when the server's probe says the browser can't play the file, or when
  the browser fails to decode it.
- Downloaded data lives in a temp folder and is deleted when a torrent has been idle for
  5 minutes, when the server stops, and on the next start after a crash.

## Run it

Needs Node.js 22.18 or newer (it runs the TypeScript directly).

```sh
npm run stream:install   # once, from the project root
npm run stream           # http://127.0.0.1:8790
```

Check it with <http://127.0.0.1:8790/health>. Then start the website (`npm run dev`) as usual.

**The server must be running while you watch.** It runs on your computer, so
if you turn the computer off or stop the server, torrent playback stops too. To watch
without this computer on, run it on an always-on machine (e.g. the Jellyfin box) as below.

## Run it 24/7 on an always-on computer (no containers)

On the machine that stays on (old PC, Mac mini, Raspberry Pi 5), with Node 22.18 or newer:

```bash
git clone <your repo> && cd Couch-Potatoes
npm run stream:install
cd streaming-server
ALLOWED_ORIGINS=https://YOUR-SITE.vercel.app npx pm2 start ecosystem.config.cjs
npx pm2 save
npx pm2 startup        # run the command it prints, so the server starts at boot
```

Then give it an https address (see "Use it from other devices": `tailscale funnel --bg 8790`)
and set `VITE_STREAMING_SERVER_URL` in Vercel. Set the computer to never sleep.

Useful: `npx pm2 logs couch-stream`, `npx pm2 restart couch-stream`, `npx pm2 status`.

## Use it from other devices

1. Run it so other devices can reach it: `HOST=0.0.0.0 npm run stream`.
2. Give it an https address (browsers block http media on an https site):
   - **Tailscale Funnel** (free, no domain needed): `tailscale funnel --bg 8790`
   - or a **Cloudflare Tunnel** (free) to `http://localhost:8790` on your own domain.
3. Set `VITE_STREAMING_SERVER_URL=<that address>` in `.env` and in Vercel → Settings →
   Environment Variables, then redeploy. Each browser can also change it in the player.

The server has no login of its own: keep the address private, and consider
`ALLOWED_ORIGINS=https://your-site.vercel.app`.

## Settings (environment variables)

| Variable              | Default                          | What it does                                           |
| --------------------- | -------------------------------- | ------------------------------------------------------ |
| `PORT`                | `8790`                           | Port to listen on                                      |
| `HOST`                | `127.0.0.1`                      | `0.0.0.0` to serve other devices                       |
| `TORRENTS`            | `on`                             | `off` = no BitTorrent at all (debrid / direct links only) |
| `ALLOWED_ORIGINS`     | `*`                              | Comma-separated web origins allowed to use it          |
| `DATA_DIR`            | `<tmp>/couch-potatoes-streaming` | Where torrent data is stored while streaming           |
| `IDLE_TIMEOUT_MS`     | `300000`                         | Drop (and delete) a torrent idle for this long         |
| `MAX_TORRENTS`        | `4`                              | Torrents open at once                                  |
| `METADATA_TIMEOUT_MS` | `60000`                          | Give up on a torrent nobody shares                     |
| `UPLOAD_LIMIT_KBPS`   | unlimited                        | Cap upload speed (BitTorrent shares what it downloads) |
| `FFMPEG_PATH`         | ffmpeg-static                    | Use another ffmpeg                                     |
| `HLS_VIDEO_ENCODER`   | `libx264`                        | e.g. `h264_videotoolbox` for hardware encoding on Macs |
| `HLS_MAX_HEIGHT`      | `1080`                           | Converted video is scaled down to this height          |

## Development

```sh
cd streaming-server
npm test           # unit tests
npm run typecheck
npm run dev        # restarts on changes
```
