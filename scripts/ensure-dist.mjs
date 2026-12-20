import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const DIST_TEMPLATE = path.join(ROOT, 'dist', 'assets', 'aistudio', 'presentation-v59_9d3051d9.html');

if (process.env.SKIP_E2E_BUILD === '1') {
  process.exit(0);
}

const outputsExist = fs.existsSync(DIST_INDEX) && fs.existsSync(DIST_TEMPLATE);

if (process.env.CI) {
  if (!outputsExist) {
    console.error('Missing production build output in dist/. Run "npm run build" before E2E tests.');
    process.exit(1);
  }
  process.exit(0);
}

function newestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = 0;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const mtime = newestMtimeMs(path.join(targetPath, entry.name));
    if (mtime > newest) newest = mtime;
  }
  return newest;
}

if (outputsExist) {
  const distMtime = Math.min(fs.statSync(DIST_INDEX).mtimeMs, fs.statSync(DIST_TEMPLATE).mtimeMs);
  const watchPaths = [
    path.join(ROOT, 'src'),
    path.join(ROOT, 'index.html'),
    path.join(ROOT, 'package.json'),
    path.join(ROOT, 'vite.config.ts'),
    path.join(ROOT, 'scripts', 'sync-export-template.mjs'),
  ];
  const srcMtime = Math.max(...watchPaths.map(newestMtimeMs));
  if (srcMtime <= distMtime) {
    process.exit(0);
  }
}

console.log('[ensure-dist] dist/ is missing or stale; running npm run build...');
execSync('npm run build', { stdio: 'inherit', cwd: ROOT });
