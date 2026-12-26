import { previewProbe } from './src/studio/previewProbe.js';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import { createHash } from 'node:crypto';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    base: './',
    define: {
      'import.meta.env.VITE_TEMPLATE_VERSION': JSON.stringify(createHash('sha256')
        .update(fs.readFileSync(path.join(ROOT_DIR, 'public/assets/aistudio/presentation-v59_9d3051d9.html')))
        .digest('hex').slice(0, 16)),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-production-csp',
        apply: 'build',
        transformIndexHtml(html: string): string {
          // A sandboxed srcdoc inherits the editor policy as well as its own.
          // Permit only the two immutable preview scripts in addition to self.
          const template = fs.readFileSync(path.join(ROOT_DIR, 'public/assets/aistudio/presentation-v59_9d3051d9.html'), 'utf8');
          const engine = template.match(/<script id="studio-engine-script">([\s\S]*?)<\/script>/)?.[1];
          if (!engine) throw new Error('Missing synchronized preview engine');
          const pins = [engine, previewProbe].map(source =>
            "'sha256-" + createHash('sha256').update(source.replace(/\r\n?/g, '\n')).digest('base64') + "'"
          );
          const csp = [
            "default-src 'self'",
            "script-src 'self' " + pins.join(" "),
            "style-src 'self' 'unsafe-inline'",
            "font-src 'self' data:",
            "img-src 'self' data: blob: https: http:",
            "media-src 'self' data: blob: https: http:",
            "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com",
            "connect-src 'self'",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
          ].join('; ') + ';';
          const tag = `    <meta http-equiv="Content-Security-Policy" content="${csp}" />\n`;
          if (/http-equiv=["']Content-Security-Policy["']/i.test(html)) {
            return html.replace(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>\s*/i, tag);
          }
          return html.replace(/(<meta\s+charset=["'][^"']+["']\s*\/?>\s*)/i, `$1${tag}`);
        },
      },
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
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
