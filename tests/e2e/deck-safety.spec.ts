import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const image = {
  name: 'private-unused.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR3sAAAAASUVORK5CYII=', 'base64'),
};
const title = '#deck-title-input';
const importFile = (page: Page, count: number, name = 'Imported') => page.setInputFiles('#file-import-input', {
  name: 'deck.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({
    title: name, currentSlideId: 's0',
    slides: Array.from({ length: count }, (_, i) => ({ id: 's' + i, title: 'Slide ' + i, elements: [] })),
  })),
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTitle('Autosave stays in this browser only. Click to download a backup.')).toContainText('Saved');
});

test('File New, JSON Open and Restore demo each preserve the previous presentation', async ({ page }) => {
  await page.fill(title, 'Original');
  await page.click('#btn-file-menu');
  await page.click('#file-new-blank');
  await expect(page.locator(title)).toHaveValue('Untitled Deck 2');
  await importFile(page, 1);
  await expect(page.locator(title)).toHaveValue('Imported');
  await expect(page.locator('#btn-undo')).toBeDisabled();
  await page.click('#btn-file-menu');
  await page.click('#file-reset-demo');
  await expect(page.locator(title)).toHaveValue('Interactive Deck Studio');
  await page.reload();
  await page.click('#btn-deck-library');
  await expect(page.locator('.kds-deck-title')).toHaveCount(4);
  for (const name of ['Original', 'Untitled Deck 2', 'Imported', 'Interactive Deck Studio']) {
    await expect(page.locator('.kds-deck-title').filter({ hasText: name })).toBeVisible();
  }
});

test('a delayed batch cannot attach media or undo history to another deck', async ({ page }) => {
  await page.click('#btn-deck-library');
  await page.click('#btn-deck-new-blank');
  await expect(page.locator(title)).toHaveValue('Untitled Deck 2');
  await page.evaluate(() => {
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function(file) {
      window.addEventListener('resume-read', () => read.call(this, file), { once: true });
    };
  });
  await page.setInputFiles('#media-library-input', image);
  await page.click('#btn-deck-library');
  await page.locator('.kds-deck-title', { hasText: 'Interactive Deck Studio' }).click();
  await expect(page.locator(title)).toHaveValue('Interactive Deck Studio');
  await page.evaluate(() => window.dispatchEvent(new Event('resume-read')));
  await expect(page.locator('#studio-toast')).toContainText(/destination changed/i);
  await expect(page.locator('#btn-undo')).toBeDisabled();
  const download = page.waitForEvent('download');
  await page.getByTitle('Autosave stays in this browser only. Click to download a backup.').click();
  expect(await readFile(await (await download).path(), 'utf8')).not.toContain('private-unused');
});

test('shared HTML omits unused media bytes while editable HTML retains them', async ({ page }) => {
  await page.setInputFiles('#media-library-input', image);
  await expect(page.locator('#studio-toast')).toContainText(/added to library/i);
  for (const selector of ['#file-export-slide-html', '#file-export-html', '[data-export="present"]', '#file-export-edit-html']) {
    const download = page.waitForEvent('download');
    await page.locator(selector).first().evaluate((button: HTMLElement) => button.click());
    const html = await readFile(await (await download).path(), 'utf8');
    const backup = page.getByTitle('Autosave stays in this browser only. Click to download a backup.');
    if (selector === '#file-export-edit-html') await expect(backup).toContainText('Backed up');
    else await expect(backup).not.toContainText('Backed up');
    expect(html.includes('private-unused')).toBe(selector === '#file-export-edit-html');
    expect(html.includes(image.buffer.toString('base64'))).toBe(selector === '#file-export-edit-html');
  }
});

test('slide limits prevent silent truncation on import, edit and reload', async ({ page }) => {
  await importFile(page, 501, 'Too big');
  await expect(page.locator('#studio-toast')).toContainText('500 slides');
  await expect(page.locator(title)).toHaveValue('Interactive Deck Studio');
  await importFile(page, 500);
  await expect(page.locator(title)).toHaveValue('Imported');
  await page.click('#btn-quick-add-slide');
  await expect(page.locator('#studio-toast')).toContainText(/500 slides/i);
  await expect(page.locator('#filmstrip-list .film')).toHaveCount(500);
  await page.reload();
  await expect(page.locator('#filmstrip-list .film')).toHaveCount(500);
});

test('legacy oversized decks reopen intact and offer an editable backup', async ({ page }) => {
  await page.evaluate(() => {
    const key = 'kinetic-deck-studio:v6b';
    const saved = JSON.parse(localStorage.getItem(key)!);
    saved.savedAt += 10000;
    saved.slides = Array.from({ length: 501 }, (_, i) => ({ id: 'legacy' + i, title: 'Legacy ' + i, elements: [] }));
    saved.currentSlideId = 'legacy500';
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.locator('#filmstrip-list .film')).toHaveCount(501);
  await page.getByTitle('Autosave stays in this browser only. Click to download a backup.').click();
  await expect(page.locator('#confirm-modal-msg')).toContainText(/editable HTML/i);
  const download = page.waitForEvent('download');
  await page.click('#confirm-modal-ok');
  const html = await readFile(await (await download).path(), 'utf8');
  expect(html).toContain('Legacy 500');
  expect(html).toContain('kinetic-seed-deck');
});

test('a failed import commit leaves the saved presentation active', async ({ browser, baseURL }) => {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined });
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.includes(':deck:') && JSON.parse(value).title === 'Reject me') {
          throw new DOMException('Full', 'QuotaExceededError');
        }
        write.call(this, key, value);
      };
    });
    await page.goto(baseURL!);
    await expect(page.getByTitle('Autosave stays in this browser only. Click to download a backup.')).toContainText('Saved');
    await importFile(page, 1, 'Reject me');
    await expect(page.locator('#studio-toast')).toContainText(/could not import/i);
    await expect(page.locator(title)).toHaveValue('Interactive Deck Studio');
    await page.reload();
    await page.click('#btn-deck-library');
    await expect(page.locator('.kds-deck-title')).toHaveCount(1);
    await expect(page.locator('.kds-deck-title')).toHaveText('Interactive Deck Studio');
  } finally {
    await page.close();
  }
});
