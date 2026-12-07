import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under any repo path
// (https://<user>.github.io/<repo>/) as well as on a <user>.github.io root repo.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
