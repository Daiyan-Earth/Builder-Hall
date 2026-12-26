import { openMyComponents } from './editor-actions';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const backupTitle = 'Autosave stays in this browser only. Click to download a backup.';

for (const localOnly of [false, true]) {
  test(`stale autosave and pagehide preserve the library (${localOnly ? 'Local' : 'IndexedDB'})`, async ({ context, page }) => {
    if (localOnly) await context.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
    await page.goto('/');
    await expect(page.locator('#editor-save-state')).toContainText('Saved');
    const stale = await context.newPage();
    await stale.goto('/');
    await expect(stale.locator('#artboard-elements .el-node').first()).toBeVisible();
    await page.click('#btn-deck-library');
    await page.click('#btn-deck-new-blank');
    await expect(page.locator('#deck-title-input')).toHaveValue('Untitled Deck 2');
    const title = stale.locator('#deck-title-input');
    await title.fill('Unsaved in second tab');
    await title.blur();
    await expect(stale.locator('#editor-save-state')).toContainText('Save failed');
    await expect(title).toHaveValue('Unsaved in second tab');
    await stale.close();
    await page.reload();
    await expect(page.locator('#deck-title-input')).toHaveValue('Untitled Deck 2');
    await page.click('#btn-deck-library');
    await expect(page.locator('.kds-deck-card')).toHaveCount(2);
    await expect(page.locator('.kds-deck-title', { hasText: 'Interactive Deck Studio' })).toBeVisible();
  });
}

test('JSON backup restores a custom counter in a fresh profile and after reload', async ({ page, browser }) => {
  await page.goto('/');
  await openMyComponents(page);
  await page.click('#kds-open-visual-builder');
  await page.click('#vb-templates');
  await page.locator('.vb-tpl-bar .vb-tpl-card', { hasText: 'Score Counter' }).click();
  await page.fill('#vb-name', 'Offline Counter');
  await page.click('#vb-save');
  const card = page.locator('#kds-visual-components-list article', { hasText: 'Offline Counter' });
  const type = await card.locator('[data-export-component]').getAttribute('data-export-component');
  await card.locator('button:has-text("INSERT")').click();
  const counter = `#artboard-elements [data-el-type="${type}"]`;
  await expect(page.locator(counter)).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByTitle(backupTitle).click();
  const buffer = await readFile(await (await download).path());
  expect(JSON.parse(buffer.toString()).declarativeComponents).toMatchObject([{ type }]);

  const fresh = await browser.newPage();
  try {
    await fresh.goto(page.url());
    await expect(fresh.locator('#editor-save-state')).toContainText('Saved');
    await fresh.setInputFiles('#file-import-input', { name: 'deck.json', mimeType: 'application/json', buffer });
    await expect(fresh.locator(counter)).toBeVisible();
    await openMyComponents(fresh);
    await fresh.click('#kds-open-visual-builder');
    await fresh.click('#vb-templates');
    await fresh.locator('.vb-tpl-bar .vb-tpl-card', { hasText: 'Score Counter' }).click();
    await fresh.fill('#vb-name', 'Different Counter');
    await fresh.click('#vb-save');
    const installed = await fresh.evaluate(() => JSON.parse(localStorage.getItem('kds_component_extensions_v1') || '[]'));
    expect(installed).toMatchObject([{ name: 'Different Counter' }]);
    await fresh.reload();
    await expect(fresh.locator(counter)).toBeVisible();
  } finally {
    await fresh.close();
  }
});

test('reopening an older applied theme requires confirmation before replacing the saved copy', async ({ page }) => {
  await page.goto('/');
  await page.click('.rail-tab[data-rail="theme"]');
  await page.click('#btn-open-theme-studio');
  await page.fill('#ts-theme-name', 'A');
  const save = page.locator('#ts-btn-save');
  const accent = () => page.evaluate(() => JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1')!)[0].tokens.accent);
  await save.click();
  await page.click('#ts-btn-apply');
  const applied = await accent();
  await page.fill('#ts-primary-color', '#0EA5E9');
  await page.click('#ts-btn-gen-harmony');
  await save.click();
  const newer = await accent();
  expect(newer).not.toEqual(applied);
  await page.click('#ts-btn-close');
  await page.click('#btn-open-theme-studio');
  page.once('dialog', dialog => dialog.dismiss());
  await save.click();
  await expect(page.locator('#ts-stage-status')).toContainText('Saved theme unchanged');
  expect(await accent()).toEqual(newer);
  page.once('dialog', dialog => dialog.accept());
  await save.click();
  expect(await accent()).toEqual(applied);
});
