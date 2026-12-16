import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { galleryShots } from './dev-server/galleryShots.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), galleryShots()],
  // @stellar/stellar-sdk expects a Node-style `global`; Buffer is shimmed in src/polyfills.ts.
  define: { global: 'globalThis' },
  // the model tests read the .glb files (src/components/3d/models.glb.test.ts)
  assetsInclude: ['**/*.glb'],
  server: { port: 5173, open: false },
  build: { chunkSizeWarningLimit: 4000, target: 'es2022' },
});
