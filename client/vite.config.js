import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// 后端独立 Express（server/src/index.js）；dev 时前端把 /api 代理过去
const apiTarget = process.env.ATLAS_API_TARGET || 'http://127.0.0.1:3003';
const webPort = Number(process.env.ATLAS_WEB_PORT) || 5175;

export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    port: webPort,
    host: '0.0.0.0',
    strictPort: false,
    proxy: { '/api': apiTarget },
  },
  preview: {
    port: webPort,
    host: '0.0.0.0',
    strictPort: false,
    proxy: { '/api': apiTarget },
  },
});
