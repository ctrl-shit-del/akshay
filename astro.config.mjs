// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // PLACEHOLDER: replace with the production domain before deploying.
  site: 'https://example.com',
  output: 'static',
  trailingSlash: 'ignore',
  // ~20 KB of CSS in total: inlining removes the render-blocking requests.
  build: { format: 'directory', inlineStylesheets: 'always' },
  vite: {
    plugins: [tailwindcss()],
  },
});
