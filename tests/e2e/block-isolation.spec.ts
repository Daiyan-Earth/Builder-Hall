import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const backup = 'Autosave stays in this browser only. Click to download a backup.';
const shared = 'visual-shared-card';
type StudioWindow = Window & {
  KineticComponents: { add(type: string): string };
  KineticComponentManager: { getDeclarativeRecords(): Array<{ name: string; type: string }> };
};
function block(name: string, parts: number, type = shared) {
  return {
    type, name, version: 1, enabled: true, kind: 'declarative', schemaVersion: 1,
    installedAt: '2026-01-01T00:00:00.000Z',
    visualModel: {
      type, name, width: 380, height: 200, title: name, subtitle: '', version: 1, variables: [],
      elements: Array.from({ length: parts }, (_, i) => ({
        id: 'label_' + i, type: 'text', x: 24, y: 24 + i * 50, w: 220, h: 48,
        text: name + i, color: '#121212', bg: '#FBF7F0', border: '#121212',
        fontSize: 22, bold: true, align: 'left', radius: 8, borderWidth: 1,
        placeholder: '', min: 0, max: 100, value: '', bind: '', src: '', alt: '', hidden: false,
      })),
    },
  };
}

async function start(page: Page) {
  await page.goto('/');
  await expect(page.locator('#editor-save-state')).toContainText('Saved', { timeout: 15000 });
}

async function load(page: Page, title: string, blocks: ReturnType<typeof block>[]) {
  const elements = blocks.map(({ type }, i) => ({ type, id: 'e' + i, data: {}, w: 380, h: 200 }));
  const deck = { title, declarativeComponents: blocks, slides: [{ id: 's1', elements }] };
  await page.setInputFiles('#file-import-input', {
    name: 'deck.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(deck)),
  });
}

async function check(page: Page, title: string, count: number) {
  await expect(page.locator('#deck-title-input')).toHaveValue(title);
  const download = page.waitForEvent('download');
  await page.getByTitle(backup).click();
  const deck = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  const instance = deck.slides[0].elements[0];
  expect(deck.declarativeComponents).toHaveLength(1);
  const record = deck.declarativeComponents[0];
  expect(record.name).toBe(title);
  expect(record.visualModel.elements).toHaveLength(count);
  expect(instance.data.elements).toHaveLength(count);
  expect(instance.type).toBe(record.type);
  expect(instance.data.type).toBe(record.type);
  return record.type;
}

test('colliding deck definitions survive switches, export and reload', async ({ page }) => {
  await start(page);
  await load(page, 'First', [block('First', 1)]);
  await check(page, 'First', 1);
  await load(page, 'Second', [block('Second', 2)]);
  await check(page, 'Second', 2);
  for (const name of ['First', 'Second']) {
    await page.click('#btn-deck-library');
    await page.locator('.kds-deck-title', { hasText: name }).click();
    await check(page, name, name === 'First' ? 1 : 2);
  }
  await page.reload();
  await check(page, 'Second', 2);
});

test('a conflicting installed design remains available under its original ID', async ({ page }) => {
  await page.addInitScript(record => localStorage.setItem('kds_component_extensions_v1', JSON.stringify([record])), block('Installed', 1));
  await start(page);
  await load(page, 'Imported', [block('Imported', 2)]);
  const type = await check(page, 'Imported', 2);
  expect(type).not.toBe(shared);
  await page.reload();
  expect(await check(page, 'Imported', 2)).toBe(type);
  await page.click('#btn-file-menu');
  await page.click('#file-new-blank');
  await expect(page.locator('#deck-title-input')).toHaveValue('Untitled Deck 3');
  expect(await page.evaluate(() => (window as StudioWindow).KineticComponentManager.getDeclarativeRecords().map(r => r.name))).toEqual(['Installed']);
});

test('quota failure cannot publish a block into the current deck or a later import', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.includes(':deck:') && JSON.parse(v).title === 'Rejected') throw new DOMException('Full', 'QuotaExceededError');
      write.call(this, k, v);
    };
  });
  await start(page);
  await load(page, 'Rejected', [block('Rejected', 1)]);
  await expect(page.locator('#studio-toast')).toContainText(/could not import/i);
  expect(await page.evaluate(() => (window as StudioWindow).KineticComponentManager.getDeclarativeRecords())).toEqual([]);
  await load(page, 'Retry', [block('Retry', 2)]);
  await check(page, 'Retry', 2);
});

test('editable fallback uses the current template and restores all 101 definitions offline', async ({ page, browser }, info) => {
  await page.addInitScript(record => localStorage.setItem('kds_component_extensions_v1', JSON.stringify([record])), block('Extra', 1));
  await start(page);
  await load(page, 'Hundred', Array.from({ length: 100 }, (_, i) => block('Card ' + i, 1, 'visual-card-' + i)));
  await expect(page.locator('#deck-title-input')).toHaveValue('Hundred');
  await page.evaluate(type => (window as StudioWindow).KineticComponents.add(type), shared);
  await page.getByTitle(backup).click();
  await expect(page.locator('#confirm-modal-msg')).toContainText('100 custom');
  const request = page.waitForRequest(r => r.url().includes('presentation-v59_9d3051d9.html'));
  const download = page.waitForEvent('download');
  await page.click('#confirm-modal-ok');
  const version = createHash('sha256').update(await readFile('dist/assets/aistudio/presentation-v59_9d3051d9.html')).digest('hex').slice(0, 16);
  expect(new URL((await request).url()).searchParams.get('v')).toBe(version);
  const path = info.outputPath('editable.html');
  await (await download).saveAs(path);
  const fresh = await browser.newPage({ offline: true });
  try {
    await fresh.goto(pathToFileURL(path).href);
    await checkCount(fresh);
    await expect(fresh.locator('#editor-backup')).toBeVisible();
    await fresh.setViewportSize({width: 1024, height: 720});
    await expect(fresh.locator('.rail-tab[data-rail=text]')).toBeVisible();
    await expect(fresh.locator('#editor-backup')).toBeVisible();
    await fresh.reload();
    await checkCount(fresh);
  } finally {
    await fresh.close();
  }
});

async function checkCount(page: Page) {
  await expect(page.locator('#artboard-elements .el-node')).toHaveCount(101);
  const records = await page.evaluate(() => (window as StudioWindow).KineticComponentManager.getDeclarativeRecords());
  expect(new Set(records.map(r => r.type)).size).toBe(101);
}
