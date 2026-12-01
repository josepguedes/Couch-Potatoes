// Lets Node run the app's TypeScript as it is: maps "@/…" to src/, adds missing ".ts",
// and reads Vite's `import.meta.env` from the process environment.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const SRC_URL = pathToFileURL(SRC).href;
const EXTS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];

function withExtension(path) {
  if (/\.(ts|tsx|mjs|js|json)$/.test(path) && existsSync(path)) return path;
  for (const e of EXTS) if (existsSync(path + e)) return path + e;
  return null;
}

registerHooks({
  resolve(specifier, context, next) {
    let path = null;
    if (specifier.startsWith('@/')) path = withExtension(SRC + specifier.slice(2));
    else if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      if (!/\.\w+$/.test(specifier))
        path = withExtension(fileURLToPath(new URL(specifier, context.parentURL)));
    }
    return path ? next(pathToFileURL(path).href, context) : next(specifier, context);
  },
  load(url, context, next) {
    const result = next(url, context);
    if (url.startsWith(SRC_URL) && result.source) {
      return {
        ...result,
        source: String(result.source).replaceAll('import.meta.env', 'process.env'),
      };
    }
    return result;
  },
});
