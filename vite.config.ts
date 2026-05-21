import { defineConfig } from 'vite';
import type { UserConfig } from 'vitest/config';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function copyDir(src: string, dest: string) {
  if (!existsSync(src)) return;
  if (!existsSync(dest)) mkdirSync(dest, { recursive: true });
  const files = readdirSync(src);
  for (const f of files) {
    const sPath = resolve(src, f);
    const dPath = resolve(dest, f);
    if (statSync(sPath).isDirectory()) {
      copyDir(sPath, dPath);
    } else {
      copyFileSync(sPath, dPath);
    }
  }
}

function copyFileEnsuringDir(src: string, dest: string) {
  if (!existsSync(src)) return;
  const destDir = dirname(dest);
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });
  copyFileSync(src, dest);
}

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/background.ts'),
        content: resolve(__dirname, 'src/content/content.ts'),
        popup: resolve(__dirname, 'src/popup/popup.html'),
        dashboard: resolve(__dirname, 'src/dashboard/dashboard.html'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'background' || chunkInfo.name === 'content') {
            return '[name].js';
          }
          return '[name]/[name].js';
        },
        assetFileNames: '[name]/[name].[ext]',
        chunkFileNames: 'chunks/[name].js',
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/tests/**/*.test.ts'],
    coverage: {
      provider: 'istanbul',
      reporter: ['text', 'json'],
    },
  } as UserConfig['test'],
  plugins: [
    {
      name: 'copy-extension-assets',
      closeBundle() {
        // Copy manifest
        const manifestSrc = resolve(__dirname, 'src/manifest.json');
        if (existsSync(manifestSrc)) {
          copyFileSync(manifestSrc, resolve(__dirname, 'dist/manifest.json'));
        }

        // Vite preserves src/ in HTML output for multi-page extension inputs.
        // The manifest points at extension-root paths, so copy the HTML there.
        copyFileEnsuringDir(
          resolve(__dirname, 'dist/src/popup/popup.html'),
          resolve(__dirname, 'dist/popup/popup.html')
        );
        copyFileEnsuringDir(
          resolve(__dirname, 'dist/src/dashboard/dashboard.html'),
          resolve(__dirname, 'dist/dashboard/dashboard.html')
        );

        // Copy icons & libs
        copyDir(resolve(__dirname, 'icons'), resolve(__dirname, 'dist/icons'));
        copyDir(resolve(__dirname, 'src/libs'), resolve(__dirname, 'dist/libs'));

        // Copy any local vendor scripts from src/popup to dist/popup
        const vendorFiles = [
          'marked.min.js',
          'mathjax-config.js',
          'mathjax-tex-svg.js',
          'katex.min.js',
          'katex.min.css'
        ];
        for (const file of vendorFiles) {
          const sPath = resolve(__dirname, 'src/popup', file);
          const dPath = resolve(__dirname, 'dist/popup', file);
          if (existsSync(sPath)) {
            copyFileSync(sPath, dPath);
          }
        }

        // Copy KaTeX fonts
        const fontsSrc = resolve(__dirname, 'src/popup/fonts');
        const fontsDest = resolve(__dirname, 'dist/popup/fonts');
        if (existsSync(fontsSrc)) {
          copyDir(fontsSrc, fontsDest);
        }
      }
    }
  ]
});
