// Admin site: the editor SPA (src/) + its API worker (worker/index.js).
// `vite dev` runs the worker locally in workerd, sharing D1 / R2 state with
// the public site (../../.wrangler/state), with the Access check bypassed for
// localhost only. Production builds never contain the bypass flag.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(({ command }) => ({
  plugins: [
    cloudflare({
      persistState: { path: here('../../.wrangler/state') },
      ...(command === 'serve' && {
        config: (worker) => ({
          vars: { ...worker.vars, DEV_AUTH_BYPASS: 'true', BLOG_ORIGIN: 'http://localhost:5188' },
        }),
      }),
    }),
    react(),
    tailwindcss(),
  ],
  server: { port: 5199, strictPort: true },
}));
