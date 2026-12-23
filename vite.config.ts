import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The interface. Loaded from file:// by Electron, so paths are relative.
export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../../out/renderer',
    emptyOutDir: true,
    target: 'chrome140',
  },
  worker: { format: 'es' },
});
