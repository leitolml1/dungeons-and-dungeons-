import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // @stellar/stellar-sdk expects a Node-style `global`; Buffer is shimmed in src/polyfills.ts.
  define: { global: 'globalThis' },
  server: { port: 5173, open: false },
  build: { chunkSizeWarningLimit: 4000, target: 'es2022' },
});
