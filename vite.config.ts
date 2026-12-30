import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_']);

  // Optional local fallback for AI Studio preview environments where
  // firebase-applet-config.json is present on disk. On GitHub / Cloudflare,
  // provide VITE_FIREBASE_* environment variables directly.
  let localFirebase: Record<string, string | undefined> = {};
  const cfgPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    try {
      localFirebase = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    } catch {
      localFirebase = {};
    }
  }

  const pickFirebase = (envKey: string, jsonKey: string) =>
    env[envKey] || process.env[envKey] || localFirebase[jsonKey] || '';

  const configuredAppUrl =
    env.VITE_APP_URL ||
    process.env.VITE_APP_URL ||
    env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    '';

  return {
    base: '/',
    define: {
      'import.meta.env.VITE_APP_URL': JSON.stringify(configuredAppUrl),
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(pickFirebase('VITE_FIREBASE_API_KEY', 'apiKey')),
      'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify(pickFirebase('VITE_FIREBASE_AUTH_DOMAIN', 'authDomain')),
      'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify(pickFirebase('VITE_FIREBASE_PROJECT_ID', 'projectId')),
      'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify(pickFirebase('VITE_FIREBASE_STORAGE_BUCKET', 'storageBucket')),
      'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify(pickFirebase('VITE_FIREBASE_MESSAGING_SENDER_ID', 'messagingSenderId')),
      'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify(pickFirebase('VITE_FIREBASE_APP_ID', 'appId')),
      'import.meta.env.VITE_FIREBASE_DATABASE_ID': JSON.stringify(
        pickFirebase('VITE_FIREBASE_DATABASE_ID', 'firestoreDatabaseId') || '(default)'
      ),
      'import.meta.env.VITE_FIREBASE_MEASUREMENT_ID': JSON.stringify(
        pickFirebase('VITE_FIREBASE_MEASUREMENT_ID', 'measurementId')
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      target: 'es2022',
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
