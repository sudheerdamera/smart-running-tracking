import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    // Listen on the LAN so a phone on the same Wi-Fi can open the dev app.
    host: '0.0.0.0',
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
});
