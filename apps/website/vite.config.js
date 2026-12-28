import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  const root = path.resolve(__dirname, '../..');
  const env = loadEnv(mode, root, '');
  return {
    plugins: [react(), tailwindcss()],
    envDir: root,
    server: {
      port: 5175,
      strictPort: true,
      allowedHosts: true,
      proxy: { '/api': { target: env.APP_URL || 'http://localhost:5000', changeOrigin: true } },
    },
  };
});
