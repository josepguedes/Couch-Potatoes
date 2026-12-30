import { fileURLToPath, URL } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin, type ViteDevServer } from 'vite';
import { defineConfig } from 'vitest/config';

/** Which file under api/ handles a request path (mirrors Vercel's file routing). */
const API_ROUTES: [RegExp, string][] = [
  [/^\/api\/tmdb(\/|$)/, '/api/tmdb.ts'],
  [/^\/api\/health$/, '/api/health.ts'],
  [/^\/api\/imdb-rating$/, '/api/imdb-rating.ts'],
  [/^\/api\/news$/, '/api/news.ts'],
  [/^\/api\/subtitles$/, '/api/subtitles.ts'],
  [/^\/api\/notify$/, '/api/notify.ts'],
  [/^\/api\/resolve$/, '/api/resolve.ts'],
  [/^\/api\/tv$/, '/api/tv.ts'],
  [/^\/api\/sport-guide$/, '/api/sport-guide.ts'],
  [/^\/api\/dazn-guide$/, '/api/dazn-guide.ts'],
];

/**
 * Dev only: serve the Vercel functions in api/ from the Vite server, so
 * `npm run dev` works without the Vercel CLI. Server-only env vars (no VITE_
 * prefix) are loaded into process.env here and never reach the browser bundle.
 */
function vercelApiDev(): Plugin {
  return {
    name: 'vercel-api-dev',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      Object.assign(process.env, loadEnv(server.config.mode, process.cwd(), ''));

      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/tv') req.url = '/tv.html'; // as vercel.json does
        const file = API_ROUTES.find(([re]) => re.test(url.pathname))?.[1];
        if (!file) return next();
        try {
          const mod = await server.ssrLoadModule(file);
          const handler = mod[req.method ?? 'GET'] as
            ((r: Request) => Promise<Response>) | undefined;
          if (!handler) {
            res.statusCode = 405;
            return res.end();
          }
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const response = await handler(
            new Request(url, {
              method: req.method,
              headers: req.headers as Record<string, string>,
              body: chunks.length ? Buffer.concat(chunks) : undefined,
            }),
          );
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          server.config.logger.error(`[api] ${url.pathname}: ${String(err)}`);
          res.statusCode = 500;
          res.end('{"error":"dev api failure"}');
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApiDev()],
  // ffmpeg starts its own worker from a file next to it: it must not be bundled into one chunk.
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg'] },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.{ts,tsx}'],
  },
});
