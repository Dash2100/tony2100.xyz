// Public site: blog SPA (index.html) + about page (about.html) served by one
// worker (worker/index.js). `vite dev` runs the worker locally in workerd with
// D1 / R2 state shared with the admin app (../../.wrangler/state).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [
    cloudflare({ persistState: { path: here('../../.wrangler/state') } }),
    react(),
    tailwindcss(),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: { blog: here('index.html'), about: here('about.html') },
        },
      },
    },
  },
  server: { port: 5188, strictPort: true },
});
