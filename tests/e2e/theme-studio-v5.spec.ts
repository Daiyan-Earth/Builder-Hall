import { expect, test } from '@playwright/test';

const VIEWPORTS: Array<[number, number]> = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

test.describe('Release 5 Theme Studio Scenarios', () => {
  test('Scenario A: beginner generates coordinated theme from one color, checks readability, applies, and undoes', async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();

    const surfaceBefore = await page.locator('#artboard').evaluate((el) => getComputedStyle(el).getPropertyValue('--theme-surface').trim());
    await page.locator('#ts-nav-list button', { hasText: 'Styles' }).click();
    await page.locator('[data-curated-id="matcha-paper"]').click();
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await page.locator('#ts-primary-color').fill('#7C3AED');
    await page.locator('#ts-btn-gen-harmony').click();
    await expect(page.locator('.ts-read-badge')).toContainText('Text is readable');
    await page.locator('#ts-btn-apply').click();
    await page.locator('#ts-btn-close').click();

    const surfaceAfter = await page.locator('#artboard').evaluate((el) => getComputedStyle(el).getPropertyValue('--theme-surface').trim());
    expect(surfaceAfter.toUpperCase()).not.toBe(surfaceBefore.toUpperCase());

    await page.locator('#btn-undo').click();
    const surfaceUndone = await page.locator('#artboard').evaluate((el) => getComputedStyle(el).getPropertyValue('--theme-surface').trim());
    expect(surfaceUndone.toUpperCase()).toBe(surfaceBefore.toUpperCase());
  });

  test('Scenario B: edit Matcha Paper / Aurora glow without changing unrelated text/button colors', async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-nav-list button', { hasText: 'Decorations' }).click();
    await page.locator('[data-comp-id="aurora-atmosphere"]').click();

    const beforeDraft = await page.evaluate(() => window.KineticThemeStudio.getDraft());
    await page.locator('[data-jump-ambient="decor:dec-aurora-atmosphere-1"]').click();
    await expect(page.locator('#ts-decor-show-all')).toBeVisible();
    await page.locator('#ts-dl-color').fill('#10B981');
    await page.locator('#ts-dl-color').dispatchEvent('change');
    await page.locator('#ts-dl-op').fill('65');
    await page.locator('#ts-dl-op').dispatchEvent('change');

    const editedDraft = await page.evaluate(() => window.KineticThemeStudio.getDraft());
    expect(editedDraft.decorations[0].color.toUpperCase()).toBe('#10B981');
    expect(editedDraft.decorations[0].opacity).toBe(65);
    expect(editedDraft.tokens.ink).toBe(beforeDraft.tokens.ink);
    expect(editedDraft.tokens.accent).toBe(beforeDraft.tokens.accent);

    await page.locator('#ts-btn-undo').click();
    const undoneOp = await page.evaluate(() => window.KineticThemeStudio.getDraft());
    expect(undoneOp.decorations[0].opacity).toBe(beforeDraft.decorations[0].opacity);
    await page.locator('#ts-dl-reset').click();
    await page.locator('#ts-btn-close').click();
    await page.locator('#ts-unsaved-discard').click();
  });

  test('Scenario C: manual hover override and locked surface survive mode switch, generation, save, and reload', async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-theme-name').fill('R5 Persist Locks');
    await page.locator('#ts-theme-name').blur();

    await page.locator('[data-color-mode="advanced"]').click();
    await page.locator('#ts-tok-accentHover').fill('#112233');
    await page.locator('#ts-tok-accentHover').dispatchEvent('change');
    await page.locator('#ts-tok-surface').fill('#FAF8F2');
    await page.locator('#ts-tok-surface').dispatchEvent('change');

    // Switch to Simple and back, then generate — neither choice may be overwritten.
    await page.locator('[data-color-mode="simple"]').click();
    await page.locator('#ts-primary-color').fill('#E11D48');
    await page.locator('#ts-btn-gen-harmony').click();
    await page.locator('#ts-btn-save').click();
    await page.locator('#ts-btn-close').click();
    await expect(page.locator('#kds-theme-studio-modal')).not.toHaveClass(/open/);

    await page.reload();
    await page.locator('.rail-tab[data-rail="theme"]').click();
    const row = page.locator('#custom-themes-list > div', { hasText: 'R5 Persist Locks' });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Edit' }).click();
    await expect(page.locator('#kds-theme-studio-modal')).toHaveClass(/open/);
    const saved = await page.evaluate(() => window.KineticThemeStudio.getDraft());
    expect(saved.tokens.accentHover.toUpperCase()).toBe('#112233');
    expect(saved.tokens.surface.toUpperCase()).toBe('#FAF8F2');
  });

  test('Scenario D: My Slides isolated preview never mutates deck when closed without applying', async ({ page }) => {
    await page.goto('/#1');
    await page.waitForSelector('#artboard');
    await page.getByTitle('Autosave stays in this browser only. Click to download a backup.').filter({ hasText: 'Saved' }).waitFor();
    const beforeCounter = await page.locator('#slide-counter').textContent();
    const beforeAccent = await page.locator('#artboard').evaluate((el) => getComputedStyle(el).getPropertyValue('--theme-accent').trim());

    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-src-my').click();
    await expect(page.locator('#ts-slide-counter')).toContainText('Slide');
    await page.locator('#ts-slide-next').click();
    await page.locator('#ts-pv-interact').click();
    await page.locator('#ts-primary-color').fill('#0EA5E9');
    await page.locator('#ts-btn-gen-harmony').click();
    await page.locator('#ts-btn-close').click();
    await page.locator('#ts-unsaved-discard').click();

    expect(await page.locator('#slide-counter').textContent()).toBe(beforeCounter);
    expect(await page.locator('#artboard').evaluate((el) => getComputedStyle(el).getPropertyValue('--theme-accent').trim())).toBe(beforeAccent);
  });

  test('Scenario F: responsive layout across all 8 required viewports', async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();

    for (const [w, h] of VIEWPORTS) {
      await page.setViewportSize({ width: w, height: h });
      const overflow = await page.locator('.ts-window').evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `horizontal overflow at ${w}x${h}`).toBeLessThanOrEqual(2);
      await expect(page.locator('#ts-btn-apply')).toBeVisible();
    }
  });

  test('Scenario G: storage failure preserves draft and invalid import JSON is rejected safely', async ({ page }) => {
    await page.goto('/');
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-theme-name').fill('Quota Recovery Theme');
    await page.locator('#ts-theme-name').blur();

    // Simulate quota error on setItem
    await page.evaluate(() => {
      (window as any).__origSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); };
    });
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Could not save');
    await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();

    // Restore storage and retry save cleanly
    await page.evaluate(() => {
      if ((window as any).__origSetItem) Storage.prototype.setItem = (window as any).__origSetItem;
    });
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Saved "Quota Recovery Theme"');

    // Attempt invalid JSON import via overflow menu
    await page.locator('#ts-btn-overflow').click();
    await page.setInputFiles('#ts-import-file', {
      name: 'bad.theme.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"script":"alert(1)"}', 'utf8'),
    });
    await expect(page.locator('#ts-stage-status')).toContainText('Import rejected');
    await expect(page.locator('#ts-theme-name')).toHaveValue('Quota Recovery Theme');
  });
});
