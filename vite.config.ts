import { defineConfig } from 'vite';

export default defineConfig({
  base: '/deep-time-address-machine/',
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
