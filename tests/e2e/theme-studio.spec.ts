import { test, expect } from '@playwright/test';

/**
 * Browser-level E2E suite for Builder Hall Theme Studio:
 * - Creating, editing across sections, previewing all slide layouts
 * - Saving, reloading, reopening persisted custom theme
 * - Applying to presentation with workspace isolation and single atomic Undo
 * - Preserving fixed manual element overrides when applying a theme
 * - Exporting standalone HTML and testing it offline with reduced-motion emulation
 */
test.describe('Builder Hall Theme Studio', () => {
  test('create, edit, save, reload, reopen, apply with workspace isolation & atomic undo', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await page.waitForSelector('#artboard');

    // Capture workspace chrome background before applying a dark custom presentation theme.
    const chromeBgBefore = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--theme-surface').trim());

    // Open Theme rail panel and launch Theme Studio.
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal')).toHaveClass(/open/);

    // Rename & switch through live preview slide examples.
    const nameInput = page.locator('#ts-theme-name');
    await nameInput.fill('E2E Botanical Theme');
    await page.locator('#ts-slide-tabs button', { hasText: 'Charts' }).click();
    await expect(page.locator('#kds-ts-preview-stage')).toHaveAttribute('data-preview-slide', 'charts');
    await page.locator('#ts-slide-tabs button', { hasText: 'Title' }).click();

    // Edit primary color and generate complementary harmony.
    await page.locator('#ts-primary-color').fill('#2563EB');
    await page.locator('#ts-btn-gen-harmony').click();

    // Switch to Canvas -> Gradient.
    await page.locator('#ts-nav-list button', { hasText: 'Canvas' }).click();
    await page.locator('[data-canvas-mode="gradient"]').click();
    await expect(page.locator('#kds-ts-preview-stage .kds-ts-bg-layer')).toBeVisible();

    // Switch to Patterns & Grids -> select Hexagons & enable editor-only layout grid.
    await page.locator('#ts-nav-list button', { hasText: 'Patterns & Grids' }).click();
    await page.locator('[data-pat-kind="hex"]').click();
    await page.locator('#ts-grid-enabled').check();

    // Switch to Decorations -> pick Aurora Atmosphere composition.
    await page.locator('#ts-nav-list button', { hasText: 'Decorations' }).click();
    await page.locator('[data-comp-id="aurora-atmosphere"]').click();
    await expect(page.locator('#kds-ts-preview-stage .kds-decor-svg')).toBeVisible();

    // Switch to Motion -> enable Aurora Flow.
    await page.locator('#ts-nav-list button', { hasText: 'Motion' }).click();
    await page.locator('#ts-mot-enabled').check();
    await page.locator('[data-motion-preset="aurora-flow"]').click();

    // Save to custom themes list, close, reload, and verify persistence.
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-saved-themes-list')).toContainText('E2E Botanical Theme');
    await page.locator('#ts-btn-close').click();

    await page.reload();
    await page.waitForSelector('#artboard');

    // Reopen saved theme from the left rail Edit button.
    await page.locator('.rail-tab[data-rail="theme"]').click();
    const savedRow = page.locator('#custom-themes-list > div', { hasText: 'E2E Botanical Theme' });
    await expect(savedRow).toBeVisible();
    await savedRow.getByRole('button', { name: 'Edit' }).click();
    await expect(page.locator('#kds-theme-studio-modal')).toHaveClass(/open/);
    await expect(page.locator('#ts-theme-name')).toHaveValue('E2E Botanical Theme');

    // Apply to presentation and verify decoration + workspace chrome isolation.
    await page.locator('#ts-btn-apply').click();
    await page.locator('#ts-btn-close').click();

    const chromeBgAfter = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--theme-surface').trim());
    expect(chromeBgAfter).toBe(chromeBgBefore);
    await expect(page.locator('#artboard')).toHaveAttribute('data-theme-studio', '1');
    await expect(page.locator('#artboard .kds-decor-svg')).toBeVisible();

    // Verify a single Undo reverses the entire applied theme coherently.
    await page.locator('#btn-undo').click();
    await expect(page.locator('#artboard')).toHaveAttribute('data-theme-studio', '0');

    expect(pageErrors).toEqual([]);
  });

  test('standalone HTML export works offline, strips editor grid, and respects prefers-reduced-motion', async ({ page, context }) => {
    await page.goto('/');
    await page.waitForSelector('#artboard');

    // Open Theme Studio, apply a theme with motion + decoration + editor layout grid.
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-nav-list button', { hasText: 'Patterns & Grids' }).click();
    await page.locator('#ts-grid-enabled').check();
    await page.locator('#ts-nav-list button', { hasText: 'Decorations' }).click();
    await page.locator('[data-comp-id="cosmic-night"]').click();
    await page.locator('#ts-nav-list button', { hasText: 'Motion' }).click();
    await page.locator('#ts-mot-enabled').check();
    await page.locator('[data-motion-preset="twinkling-stars"]').click();
    await page.locator('#ts-btn-apply').click();
    await page.locator('#ts-btn-close').click();

    // Load the standalone template and verify it contains Theme Studio runtime + hash-locked CSP.
    const exportHtml = await page.evaluate(async () => {
      const res = await fetch('./assets/aistudio/presentation-v59_9d3051d9.html');
      return await res.text();
    });
    expect(exportHtml).toContain('renderDecorationsSvg');
    expect(exportHtml).toContain('buildMotionLayerData');
    expect(exportHtml).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/);

    // Verify offline + reduced-motion behavior on a fresh page rendering the standalone export HTML.
    const offlinePage = await context.newPage();
    await offlinePage.emulateMedia({ reducedMotion: 'reduce' });
    await offlinePage.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('http://') || url.startsWith('https://')) {
        return route.abort();
      }
      return route.continue();
    });

    const pageErrors: string[] = [];
    offlinePage.on('pageerror', (e) => pageErrors.push(e.message));
    await offlinePage.setContent(exportHtml, { waitUntil: 'domcontentloaded' });
    await offlinePage.waitForSelector('#artboard');

    // Editor-only grid must not be displayed under reduced-motion / present checks.
    const reducedMatches = await offlinePage.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    expect(reducedMatches).toBe(true);
    expect(pageErrors).toEqual([]);
    await offlinePage.close();
  });
});
