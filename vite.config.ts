import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  worker: {format: 'es'},
  build: {
    target: 'es2021', chunkSizeWarningLimit: 1500,
    sourcemap: false,            // never ship source maps (they would give the original source back)
    minify: 'terser',
    terserOptions: {
      compress: {drop_console: true, drop_debugger: true, passes: 2},
      mangle: {toplevel: true},
      format: {comments: false},
    },
  },
  test: {environment: 'node'},
});
