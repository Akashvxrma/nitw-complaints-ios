import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { dracoAssets } from './build/draco-assets.ts';
import { mediapipeAssets } from './build/mediapipe-assets.ts';
import { requiredEnv } from './build/required-env.ts';
import { securityHeadersPlugin } from './build/security-headers.ts';
import { serviceWorker } from './build/service-worker.ts';

export default defineConfig({
  plugins: [requiredEnv(), react(), serviceWorker(), mediapipeAssets(), dracoAssets(), securityHeadersPlugin()],
  server: { port: 5173, strictPort: true },
  worker: { format: 'es' },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Libraries every page needs change far less often than the app, so they are cached on their own.
            { name: 'vendor', test: /node_modules[\\/].*[\\/](react|react-dom|scheduler|zod|@tanstack)[\\/]/ },
            { name: 'hostels', test: /packages[\\/]shared[\\/](data[\\/]hostels|src[\\/]hostels)/ },
          ],
        },
      },
    },
  },
  test: { env: { VITE_API_URL: 'http://api.test' } },
});
