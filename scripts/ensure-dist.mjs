import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/**
 * Recursively finds the newest modification timestamp across a file or directory
 * tree, including nested directory timestamps themselves so file additions and
 * deletions inside nested directories (such as public/) invalidate dist/.
 */
export function findNewestMtimeMs(targetPath) {
  if (!fs.existsSync(targetPath)) return 0;
  const stat = fs.statSync(targetPath);
  let newest = stat.mtimeMs;
  if (!stat.isDirectory()) return newest;
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const childMtime = findNewestMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > newest) newest = childMtime;
  }
  return newest;
}

export function getWatchPaths(root = process.cwd()) {
  return [
    path.join(root, 'src'),
    path.join(root, 'public'),
    path.join(root, 'index.html'),
    path.join(root, 'package.json'),
    path.join(root, 'vite.config.ts'),
    path.join(root, 'scripts', 'sync-export-template.mjs'),
  ];
}

export function shouldRebuildDist(root = process.cwd(), env = process.env) {
  if (env.SKIP_E2E_BUILD === '1') {
    return { rebuild: false, reason: 'skip-flag' };
  }

  const distIndex = path.join(root, 'dist', 'index.html');
  const distTemplate = path.join(root, 'dist', 'assets', 'aistudio', 'presentation-v59_9d3051d9.html');
  const outputsExist = fs.existsSync(distIndex) && fs.existsSync(distTemplate);

  if (env.CI) {
    return outputsExist
      ? { rebuild: false, reason: 'ci-artifact-present' }
      : { rebuild: false, reason: 'ci-missing-dist', error: 'Missing production build output in dist/. Run "npm run build" before E2E tests.' };
  }

  if (!outputsExist) {
    return { rebuild: true, reason: 'missing-dist' };
  }

  const distMtime = Math.min(fs.statSync(distIndex).mtimeMs, fs.statSync(distTemplate).mtimeMs);
  const srcMtime = Math.max(...getWatchPaths(root).map(findNewestMtimeMs));
  if (srcMtime > distMtime) {
    return { rebuild: true, reason: 'stale-input' };
  }
  return { rebuild: false, reason: 'fresh' };
}

export function ensureDist(root = process.cwd(), env = process.env, runBuild = () => execSync('npm run build', { stdio: 'inherit', cwd: root })) {
  const decision = shouldRebuildDist(root, env);
  if (decision.error) {
    console.error(decision.error);
    process.exit(1);
  }
  if (!decision.rebuild) return decision;
  console.log('[ensure-dist] dist/ is missing or stale; running npm run build...');
  runBuild();
  return decision;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  ensureDist();
}
