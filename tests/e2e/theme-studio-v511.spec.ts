import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

const LEGACY_DUPES = [
  { name: 'Theme A', id: 'custom-legacy' },
  { name: 'Theme B', id: 'custom-legacy' },
];

test.describe('Release 5.1.1 Bug Fix Regression Tests', () => {
  test('BUG 1 — duplicate legacy IDs: reloading and deleting Theme B preserves Theme A (rail + Theme Studio + storage failure)', async ({ page }) => {
    await page.addInitScript((seed) => {
      if (!sessionStorage.getItem('__r511_seeded')) {
        localStorage.setItem('kinetic-deck-custom-themes:v1', JSON.stringify(seed));
        sessionStorage.setItem('__r511_seeded', '1');
      }
    }, LEGACY_DUPES);

    await page.goto('/#1');
    await page.waitForSelector('#artboard');
    await page.locator('.rail-tab[data-rail="theme"]').click();

    await expect(page.locator('#custom-themes-list > div', { hasText: 'Theme A' })).toHaveCount(1);
    await expect(page.locator('#custom-themes-list > div', { hasText: 'Theme B' })).toHaveCount(1);

    // Confirm duplicate IDs were safely repaired to unique IDs in storage
    const afterLoad = await page.evaluate(() => JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'));
    expect(afterLoad).toHaveLength(2);
    expect(new Set(afterLoad.map((t: any) => t.id)).size).toBe(2);

    // Delete Theme B from main rail -> Theme A MUST remain intact
    await page.locator('#custom-themes-list > div', { hasText: 'Theme B' }).locator('button[title="Delete custom theme"]').click();
    await expect(page.locator('#custom-themes-list > div', { hasText: 'Theme A' })).toHaveCount(1);
    await expect(page.locator('#custom-themes-list > div', { hasText: 'Theme B' })).toHaveCount(0);

    const afterRailDel = await page.evaluate(() => JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'));
    expect(afterRailDel).toHaveLength(1);
    expect(afterRailDel[0].name).toBe('Theme A');

    // Re-seed exact duplicate legacy payload and reload under simulated read-only storage failure
    await page.evaluate((seed) => {
      localStorage.setItem('kinetic-deck-custom-themes:v1', JSON.stringify(seed));
    }, LEGACY_DUPES);
    await page.reload();
    await page.waitForSelector('#artboard');
    await page.locator('.rail-tab[data-rail="theme"]').click();

    // Verify Theme Studio sidebar deletion also removes ONLY Theme B and handles storage failure cleanly
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();
    await page.evaluate(() => {
      (window as any).__r511SetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
    });
    await page.locator('button[title="Delete Theme B"]').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Storage unavailable');
    // Both records must still be present when storage write failed
    const afterFailedDel = await page.evaluate(() => JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'));
    expect(afterFailedDel).toHaveLength(2);

    // Restore storage and delete Theme B cleanly
    await page.evaluate(() => {
      if ((window as any).__r511SetItem) Storage.prototype.setItem = (window as any).__r511SetItem;
    });
    await page.locator('button[title="Delete Theme B"]').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Deleted "Theme B"');

    const finalStored = await page.evaluate(() => JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'));
    expect(finalStored).toHaveLength(1);
    expect(finalStored[0].name).toBe('Theme A');
  });

  test('BUG 2 — offline exported editable HTML: create, save, duplicate, and delete custom theme in offline file:// context', async ({ page, context }) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bh-r511-offline-'));
    const exportedPath = path.join(tmpDir, 'offline-editable.html');
    try {
      await page.goto('/#1');
      await page.waitForSelector('#artboard');

      // Export real editable HTML via the File menu
      await page.locator('#btn-file-menu').click();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#file-export-edit-html').click(),
      ]);
      await download.saveAs(exportedPath);
      expect(fs.existsSync(exportedPath)).toBe(true);
      expect(fs.statSync(exportedPath).size).toBeGreaterThan(100_000);

      // Open exported file strictly offline in a fresh page
      const offlinePage = await context.newPage();
      const pageErrors: string[] = [];
      offlinePage.on('pageerror', (err) => pageErrors.push(err.message));
      await offlinePage.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
          return route.continue();
        }
        return route.abort();
      });

      await offlinePage.goto(pathToFileURL(exportedPath).toString());
      await offlinePage.waitForSelector('#artboard');

      // Open Theme Studio inside offline exported HTML
      await offlinePage.locator('.rail-tab[data-rail="theme"]').click();
      await offlinePage.locator('#btn-open-theme-studio').click();
      await expect(offlinePage.locator('#kds-theme-studio-modal.open')).toBeVisible();

      // Create & Save custom theme
      await offlinePage.locator('#ts-theme-name').fill('Offline Ocean');
      await offlinePage.locator('#ts-theme-name').blur();
      await offlinePage.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
      await offlinePage.locator('#ts-primary-color').fill('#0EA5E9');
      await offlinePage.locator('#ts-btn-gen-harmony').click();
      await offlinePage.locator('#ts-btn-save').click();
      await expect(offlinePage.locator('#ts-stage-status')).toContainText('Saved "Offline Ocean"');

      // Duplicate & Save copy
      await offlinePage.locator('#ts-btn-overflow').click();
      await offlinePage.locator('#ts-btn-dup').click();
      await expect(offlinePage.locator('#ts-theme-name')).toHaveValue('Offline Ocean Copy');
      await offlinePage.locator('#ts-btn-save').click();
      await expect(offlinePage.locator('#ts-stage-status')).toContainText('Saved "Offline Ocean Copy"');

      // Confirm both themes stored with distinct IDs
      const storedBeforeDel = await offlinePage.evaluate(() =>
        JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'),
      );
      expect(storedBeforeDel).toHaveLength(2);
      expect(new Set(storedBeforeDel.map((t: any) => t.id)).size).toBe(2);

      // Delete duplicate copy -> original remains intact
      await offlinePage.locator('#ts-btn-overflow').click();
      await offlinePage.locator('#ts-btn-delete-saved').click();
      await expect(offlinePage.locator('#ts-stage-status')).toContainText('Deleted saved theme');

      const storedAfterDel = await offlinePage.evaluate(() =>
        JSON.parse(localStorage.getItem('kinetic-deck-custom-themes:v1') || '[]'),
      );
      expect(storedAfterDel).toHaveLength(1);
      expect(storedAfterDel[0].name).toBe('Offline Ocean');
      expect(pageErrors).toEqual([]);

      await offlinePage.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('BUG 3 — preview isolation & pointer routing: index-grid GO navigates preview only via real mouse click and keyboard', async ({ page }) => {
    await page.goto('/#2');
    await page.waitForSelector('#artboard .w-idx-go');
    await expect(page.locator('#slide-counter')).toContainText('2 /');

    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-src-my').click();
    await page.locator('#ts-pv-interact').click();
    await expect(page.locator('#ts-slide-counter')).toContainText('Slide 2 of');

    // Confirm .el-content receives pointer events directly (not blocked by body.edit-mode)
    const goBtns = page.locator('#kds-ts-preview-stage .w-idx-go');
    await expect(goBtns.nth(2)).toBeVisible();
    const routing = await goBtns.nth(2).evaluate((el) => {
      const r = el.getBoundingClientRect();
      const topHit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const wrap = el.closest('.ts-myslide-el');
      return {
        pointerEvents: getComputedStyle(el).pointerEvents,
        contentPointerEvents: getComputedStyle(el.closest('.el-content')!).pointerEvents,
        hitIsGoButton: topHit === el || el.contains(topHit),
        wrapperRole: wrap?.getAttribute('role') || null,
      };
    });
    expect(routing.contentPointerEvents).toBe('auto');
    expect(routing.pointerEvents).toBe('auto');
    expect(routing.hitIsGoButton).toBe(true);
    expect(routing.wrapperRole).toBeNull();

    // 1. Real mouse click on GO for Slide 3
    await goBtns.nth(2).click();
    await expect(page.locator('#ts-slide-counter')).toContainText('Slide 3 of');
    await expect(page.locator('#slide-counter')).toContainText('2 /');

    // 2. Return preview to Slide 2 and activate GO for Slide 3 via keyboard Enter
    await page.locator('#ts-slide-prev').click();
    await expect(page.locator('#ts-slide-counter')).toContainText('Slide 2 of');
    const goSlide3Kb = page.locator('#kds-ts-preview-stage .w-idx-go').nth(2);
    await goSlide3Kb.focus();
    await goSlide3Kb.press('Enter');
    await expect(page.locator('#ts-slide-counter')).toContainText('Slide 3 of');
    await expect(page.locator('#slide-counter')).toContainText('2 /');

    // Close preview and assert live presentation is STILL on Slide 2
    await page.locator('#ts-btn-close').click();
    await expect(page.locator('#slide-counter')).toContainText('2 /');
  });

  test.describe('BUG 3 — touch input routing', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('touch tap on index-grid GO navigates preview to slide 3 while live presentation remains on slide 2', async ({ page }) => {
      await page.goto('/#2');
      await page.waitForSelector('#artboard .w-idx-go');
      await expect(page.locator('#slide-counter')).toContainText('2 /');

      await page.locator('.rail-tab[data-rail="theme"]').click();
      await page.locator('#btn-open-theme-studio').click();
      await page.locator('#ts-src-my').click();
      await page.locator('#ts-pv-interact').click();
      await expect(page.locator('#ts-slide-counter')).toContainText('Slide 2 of');

      const goSlide3 = page.locator('#kds-ts-preview-stage .w-idx-go').nth(2);
      await goSlide3.scrollIntoViewIfNeeded();
      await goSlide3.tap();
      await expect(page.locator('#ts-slide-counter')).toContainText('Slide 3 of');
      await expect(page.locator('#slide-counter')).toContainText('2 /');
    });
  });
});
