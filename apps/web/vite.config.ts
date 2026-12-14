import preact from '@preact/preset-vite';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [preact()],
  resolve: {
    conditions: ['@svg-line-ascii/source', ...defaultClientConditions],
  },
});
