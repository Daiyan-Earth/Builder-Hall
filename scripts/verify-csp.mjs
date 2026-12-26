import { createHash } from 'node:crypto';
import { previewProbe } from '../src/studio/previewProbe.js';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const indexPath = path.join(ROOT, 'dist', 'index.html');
const templatePath = path.join(ROOT, 'dist', 'assets', 'aistudio', 'presentation-v59_9d3051d9.html');

const idx = fs.readFileSync(indexPath, 'utf8');
const tpl = fs.readFileSync(templatePath, 'utf8');
const engine = tpl.match(/<script id="studio-engine-script">([\s\S]*?)<\/script>/)?.[1];
if (!engine) throw new Error('Missing standalone engine');
const pins = [engine, previewProbe].map(source =>
  "'sha256-" + createHash('sha256').update(source.replace(/\r\n?/g, '\n')).digest('base64') + "'"
);
if (idx.match(/script-src ([^;]+)/)?.[1] !== ["'self'", ...pins].join(' ')) {
  throw new Error('Editor must allow only self and the exact synchronized engine and preview probe hashes.');
}
if (!tpl.includes("script-src 'sha256-")) {
  throw new Error('Missing hash-locked script-src in standalone template');
}
if (tpl.includes("script-src 'unsafe-inline'") || tpl.includes("script-src 'unsafe-eval'")) {
  throw new Error('Unsafe script-src in standalone template');
}

console.log('CSP verification passed for dist/index.html and standalone export template.');
