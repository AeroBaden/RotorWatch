import dns from 'node:dns';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// api.adsb.lol advertises IPv6 first; some cloud networks stall on that path.
dns.setDefaultResultOrder('ipv4first');

const USER_AGENT = 'RotorWatch/1.0 (Android helicopter spotter)';

const feedProxy = {
  '/adsb-api': {
    target: 'https://api.adsb.lol',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/adsb-api/, ''),
    headers: { 'User-Agent': USER_AGENT },
  },
  '/adsbfi-api': {
    target: 'https://opendata.adsb.fi',
    changeOrigin: true,
    secure: true,
    rewrite: (path: string) => path.replace(/^\/adsbfi-api/, ''),
    headers: { 'User-Agent': USER_AGENT },
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: feedProxy,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
    proxy: feedProxy,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
