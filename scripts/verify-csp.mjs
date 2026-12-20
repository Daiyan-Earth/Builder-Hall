import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const indexPath = path.join(ROOT, 'dist', 'index.html');
const templatePath = path.join(ROOT, 'dist', 'assets', 'aistudio', 'presentation-v59_9d3051d9.html');

const idx = fs.readFileSync(indexPath, 'utf8');
if (!idx.includes("script-src 'self'")) {
  throw new Error('Missing strict script-src in dist/index.html');
}
if (idx.includes("script-src 'unsafe-inline'") || idx.includes("script-src 'unsafe-eval'")) {
  throw new Error('Unsafe script-src in dist/index.html');
}

const tpl = fs.readFileSync(templatePath, 'utf8');
if (!tpl.includes("script-src 'sha256-")) {
  throw new Error('Missing hash-locked script-src in standalone template');
}
if (tpl.includes("script-src 'unsafe-inline'") || tpl.includes("script-src 'unsafe-eval'")) {
  throw new Error('Unsafe script-src in standalone template');
}

console.log('CSP verification passed for dist/index.html and standalone export template.');
