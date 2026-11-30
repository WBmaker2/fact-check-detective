import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve:
    mode === 'test'
      ? {
          alias: [{ find: /^pdfjs-dist$/, replacement: 'pdfjs-dist/legacy/build/pdf.mjs' }],
        }
      : {},
  server: {
    port: 5190,
    strictPort: true,
  },
  build: {
    sourcemap: false,
  },
  test: {
    include: ['shared/**/*.test.ts', 'src/**/*.test.ts'],
  },
}));
