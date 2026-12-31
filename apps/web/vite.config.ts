import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 12000, strictPort: true, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 12000, strictPort: true, allowedHosts: true },
  // The APK runs in an Android 11 WebView (Chrome 83). Without cssTarget the minifier folds
  // top/right/bottom/left back into `inset`, which that WebView ignores, so overlays fall below the board.
  // The JS target must match too: PDF.js ships private methods and `??=`, which Chrome 83 rejects
  // as a syntax error, so the lazy PDF chunk never loads and a valid book looks corrupt.
  build: { outDir: 'dist', target: 'chrome83', cssTarget: 'chrome83', sourcemap: true },
  // A teacher on a phone must be able to tell which build the app is running: "the board does not draw"
  // is unanswerable until we know whether the fix is even in the page the phone loaded.
  define: {
    __VCLASS_VERSION__: JSON.stringify(pkg.version),
    __VCLASS_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')),
  },
});
