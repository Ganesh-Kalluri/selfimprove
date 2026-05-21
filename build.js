import { build } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, copyFileSync, readdirSync, statSync, rmSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function copyDir(src, dest) {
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

function copyFileEnsuringDir(src, dest) {
  if (!existsSync(src)) return;
  const destDir = dirname(dest);
  if (!existsSync(destDir)) mkdirSync(destDir, { recursive: true });
  copyFileSync(src, dest);
}

async function runBuilds() {
  console.log('Starting production builds...');

  // Clean old dist directory
  const distPath = resolve(__dirname, 'dist');
  if (existsSync(distPath)) {
    rmSync(distPath, { recursive: true, force: true });
  }

  // 1. Build Background Script (Self-contained)
  console.log('Building background script...');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      minify: false,
      rollupOptions: {
        input: {
          background: resolve(__dirname, 'src/background/background.ts'),
        },
        output: {
          entryFileNames: 'background.js',
          format: 'iife',
        }
      }
    }
  });

  // 2. Build Content Script (Self-contained, IIFE format to prevent ES module imports in content script context)
  console.log('Building content script...');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      minify: false,
      rollupOptions: {
        input: {
          content: resolve(__dirname, 'src/content/content.ts'),
        },
        output: {
          entryFileNames: 'content.js',
          format: 'iife',
        }
      }
    }
  });

  // 2.5 Build Interceptor Script (Main World)
  console.log('Building interceptor script...');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      minify: false,
      rollupOptions: {
        input: {
          interceptor: resolve(__dirname, 'src/content/dom/interceptor.ts'),
        },
        output: {
          entryFileNames: 'interceptor.js',
          format: 'iife',
        }
      }
    }
  });

  // 3. Build Extension Pages (Popup & Dashboard)
  console.log('Building extension pages (popup & dashboard)...');
  await build({
    configFile: false,
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      minify: false,
      rollupOptions: {
        input: {
          popup: resolve(__dirname, 'src/popup/popup.html'),
          dashboard: resolve(__dirname, 'src/dashboard/dashboard.html'),
        },
        output: {
          entryFileNames: '[name]/[name].js',
          assetFileNames: '[name]/[name].[ext]',
          chunkFileNames: 'chunks/[name].js',
        }
      }
    }
  });

  // 4. Copy Manifest & Static Assets
  console.log('Copying static assets and manifest...');
  const manifestSrc = resolve(__dirname, 'src/manifest.json');
  if (existsSync(manifestSrc)) {
    copyFileSync(manifestSrc, resolve(__dirname, 'dist/manifest.json'));
  }

  // Move built HTML files to their proper locations
  copyFileEnsuringDir(
    resolve(__dirname, 'dist/src/popup/popup.html'),
    resolve(__dirname, 'dist/popup/popup.html')
  );
  copyFileEnsuringDir(
    resolve(__dirname, 'dist/src/dashboard/dashboard.html'),
    resolve(__dirname, 'dist/dashboard/dashboard.html')
  );

  // Clean up the dist/src directory
  const distSrcPath = resolve(__dirname, 'dist/src');
  if (existsSync(distSrcPath)) {
    rmSync(distSrcPath, { recursive: true, force: true });
  }

  // Copy icons & libs directories
  copyDir(resolve(__dirname, 'icons'), resolve(__dirname, 'dist/icons'));
  copyDir(resolve(__dirname, 'src/libs'), resolve(__dirname, 'dist/libs'));

  // Copy vendor files from src/popup to dist/popup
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

  console.log('Extension build completed successfully!');
}

runBuilds().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
