// Run against a production preview of dist on port 4173, with no other browser tests running.
import { chromium } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, brotliCompressSync } from 'node:zlib';

async function sample(browser) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    new PerformanceObserver(list => {
      window.lcp = list.getEntries().at(-1).startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  await page.goto('http://127.0.0.1:4173');
  await page.getByTitle('Autosave stays in this browser only. Click to download a backup.')
    .filter({ hasText: 'Saved' }).waitFor();
  const ready = await page.evaluate(() => performance.now());
  await page.waitForTimeout(600);
  const metrics = await page.evaluate(() => ({
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    lcp: window.lcp,
    resources: performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname),
  }));
  console.log({ ready, ...metrics });
  await page.locator('.rail-tab[data-rail="theme"]').click();
  await page.locator('#btn-open-theme-studio').click();
  await page.locator('#kds-theme-studio-modal.open').waitFor();
  console.log('Scripts after opening Theme Studio', await page.evaluate(() =>
    performance.getEntriesByType('resource').filter(entry => entry.name.endsWith('.js'))
      .map(entry => new URL(entry.name).pathname)));
  await page.close();
  return metrics.resources;
}

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
let initial;
try {
  for (let i = 0; i < 3; i++) initial = await sample(browser);
} finally {
  await browser.close();
}

let total = 0;
let initialJs = 0;
let compressedJs = 0;
console.log('File / raw / gzip / Brotli (bytes)');
for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const bytes = readFileSync(join(file.parentPath, file.name));
  total += bytes.length;
  if (!/\.(css|js|html|woff2)$/.test(file.name)) continue;
  const gzip = gzipSync(bytes).length;
  console.log(file.name, bytes.length, gzip, brotliCompressSync(bytes).length);
  if (file.name.endsWith('.js') && initial.some(path => path.endsWith('/' + file.name))) {
    initialJs += bytes.length;
    compressedJs += gzip;
  }
}
console.log({ total, initialJs, compressedJs });
if (!initialJs || initialJs > 950000 || compressedJs > 285000 || total > 4000000) {
  console.error('Check preview output and Release 4 size budgets.');
  process.exitCode = 1;
}
