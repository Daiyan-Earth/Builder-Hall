import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Browser-level E2E suite for Builder Hall Theme Studio:
 * - Creating, editing across sections (Colors, Canvas, Patterns, Decorations,
 *   Per-layer animation, Motion, Typography, Geometry)
 * - Draft rename Undo/Redo as a single history step
 * - Core token lock + reset-to-auto regenerating color & restoring on Undo
 * - Saving, reloading, reopening persisted custom theme
 * - Applying to actual slides with workspace isolation & single atomic Undo
 * - Exporting REAL Playable and Editable standalone HTML via #file-export-html
 *   and #file-export-edit-html, opening them offline via file:// with
 *   prefers-reduced-motion: reduce, and validating CSP + zero JS errors
 */
test.describe('Builder Hall Theme Studio', () => {
  test('create, edit, rename undo/redo, core token reset, save, reload, apply with isolation & atomic undo', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await page.waitForSelector('#artboard');

    // Orange Present button uses bright white text.
    const presentFg = await page.locator('#btn-full-view').evaluate((el) => getComputedStyle(el).color);
    expect(presentFg).toBe('rgb(255, 255, 255)');

    // Capture workspace chrome background before applying a custom presentation theme.
    const chromeBgBefore = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--theme-surface').trim());
    const chromeFontBefore = await page.evaluate(() => getComputedStyle(document.body).fontFamily);

    // Open Theme rail panel and launch Theme Studio.
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal')).toHaveClass(/open/);

    // Rename & verify single-step draft Undo/Redo on theme name.
    const nameInput = page.locator('#ts-theme-name');
    const initialName = await nameInput.inputValue();
    await nameInput.focus();
    await nameInput.fill('E2E Botanical Theme');
    await nameInput.blur();
    await page.locator('#ts-btn-undo').click();
    await expect(nameInput).toHaveValue(initialName);
    await page.locator('#ts-btn-redo').click();
    await expect(nameInput).toHaveValue('E2E Botanical Theme');

    // Switch through live preview slide examples.
    await page.locator('#ts-slide-tabs button', { hasText: 'Charts' }).click();
    await expect(page.locator('#kds-ts-preview-stage')).toHaveAttribute('data-preview-slide', 'charts');
    await page.locator('#ts-slide-tabs button', { hasText: 'Title' }).click();

    // Edit primary color and generate harmony.
    await page.locator('#ts-primary-color').fill('#2563EB');
    await page.locator('#ts-btn-gen-harmony').click();

    // Lock core token (accent), verify reset-to-auto regenerates it, and Undo restores it.
    const accentRow = page.locator('.ts-token-row', { has: page.locator('#ts-tok-accent') });
    const accentColorInput = page.locator('#ts-tok-accent');
    await accentColorInput.fill('#b91c1c');
    await accentColorInput.dispatchEvent('change');
    await expect(accentRow.locator('[data-ts-unlock="accent"]')).toBeVisible();
    await accentRow.locator('[data-ts-unlock="accent"]').click();
    await expect(accentRow.locator('[data-ts-unlock="accent"]')).toHaveCount(0);
    const regeneratedAccent = await accentColorInput.inputValue();
    expect(regeneratedAccent.toLowerCase()).not.toBe('#b91c1c');
    await page.locator('#ts-btn-undo').click();
    await expect(accentColorInput).toHaveValue('#b91c1c');
    await expect(accentRow.locator('[data-ts-unlock="accent"]')).toBeVisible();
    await page.locator('#ts-btn-redo').click();
    await expect(accentRow.locator('[data-ts-unlock="accent"]')).toHaveCount(0);
    // Regenerate with #2563EB so the applied presentation theme clearly contrasts with workspace chrome.
    await page.locator('#ts-primary-color').fill('#2563EB');
    await page.locator('#ts-btn-gen-harmony').click();

    // Switch to Canvas -> Gradient.
    await page.locator('#ts-nav-list button', { hasText: 'Canvas' }).click();
    await page.locator('[data-canvas-mode="gradient"]').click();
    await expect(page.locator('#kds-ts-preview-stage .kds-ts-bg-layer')).toBeVisible();

    // Switch to Patterns & Grids -> verify SVG pattern thumbnails render, select Hexagons & enable editor-only layout grid.
    await page.locator('#ts-nav-list button', { hasText: 'Patterns & Grids' }).click();
    for (const pat of ['dots', 'crosshatch', 'hex', 'circles', 'waves', 'rings', 'organic']) {
      const bgImg = await page.locator(`[data-pat-kind="${pat}"] .ts-pat-thumb`).evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(bgImg, `pattern thumbnail ${pat} should render SVG background-image`).toContain('data:image/svg+xml');
    }
    await page.locator('[data-pat-kind="hex"]').click();
    await page.locator('#ts-grid-enabled').check();

    // Switch to Decorations -> pick Aurora Atmosphere composition & enable per-layer float animation.
    await page.locator('#ts-nav-list button', { hasText: 'Decorations' }).click();
    await page.locator('[data-comp-id="aurora-atmosphere"]').click();
    await expect(page.locator('#kds-ts-preview-stage .kds-decor-svg')).toBeVisible();
    await page.locator('summary', { hasText: 'Shape & Layer Animation' }).click();
    await page.locator('#ts-dl-anim').selectOption('float');
    await page.locator('#ts-dl-anim-dur').fill('12');
    await page.locator('#ts-dl-anim-dur').dispatchEvent('change');
    await expect(page.locator('#kds-ts-preview-stage .kds-decor-anim-float[data-layer-anim="float"]')).toHaveCount(1);

    // Switch to Motion -> enable Aurora Flow.
    await page.locator('#ts-nav-list button', { hasText: 'Motion' }).click();
    await page.locator('#ts-mot-enabled').check();
    await page.locator('[data-motion-preset="aurora-flow"]').click();

    // Switch to Typography -> choose Playfair Display heading & Georgia Classic body.
    await page.locator('#ts-nav-list button', { hasText: 'Typography' }).click();
    await page.locator('#ts-ty-hfont').selectOption('playfair');
    await page.locator('#ts-ty-bfont').selectOption('georgia');

    // Switch to Geometry -> set card/button/input/divider defaults.
    await page.locator('#ts-nav-list button', { hasText: 'Geometry' }).click();
    await page.locator('#ts-geo-card').selectOption('soft');
    await page.locator('#ts-geo-btn').selectOption('outline');
    await page.locator('#ts-geo-inp').selectOption('underline');
    await page.locator('#ts-geo-div').selectOption('dashed');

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

    // Apply to presentation and verify actual slide integration + workspace chrome isolation.
    await page.locator('#ts-btn-apply').click();
    await page.locator('#ts-btn-close').click();

    const chromeIsolation = await page.evaluate(() => {
      const rootCs = getComputedStyle(document.documentElement);
      const abCs = getComputedStyle(document.getElementById('artboard')!);
      return {
        rootSurface: rootCs.getPropertyValue('--theme-surface').trim().toUpperCase(),
        rootAccent: rootCs.getPropertyValue('--theme-accent').trim().toUpperCase(),
        artboardSurface: abCs.getPropertyValue('--theme-surface').trim().toUpperCase(),
        artboardAccent: abCs.getPropertyValue('--theme-accent').trim().toUpperCase(),
        chromeFont: getComputedStyle(document.body).fontFamily,
      };
    });
    expect(chromeIsolation.rootSurface).toBe(chromeBgBefore.toUpperCase());
    expect(chromeIsolation.rootAccent).not.toBe('#2563EB');
    expect(chromeIsolation.rootAccent).not.toBe(chromeIsolation.artboardAccent);
    expect(chromeIsolation.chromeFont).toBe(chromeFontBefore);
    expect(chromeBgBefore.length).toBeGreaterThan(0);

    const artboard = page.locator('#artboard');
    await expect(artboard).toHaveAttribute('data-theme-studio', '1');
    await expect(artboard).toHaveAttribute('data-card-style', 'soft');
    await expect(artboard).toHaveAttribute('data-button-style', 'outline');
    await expect(artboard).toHaveAttribute('data-input-style', 'underline');
    await expect(artboard).toHaveAttribute('data-divider-style', 'dashed');
    await expect(artboard.locator('.kds-decor-svg')).toBeVisible();
    await expect(artboard.locator('.kds-decor-anim-float[data-layer-anim="float"]')).toHaveCount(1);

    const slideVars = await page.evaluate(() => {
      const ab = document.getElementById('artboard')!;
      const cs = getComputedStyle(ab);
      return {
        headingFont: cs.getPropertyValue('--ts-heading-font').trim(),
        bodyFont: cs.getPropertyValue('--ts-body-font').trim(),
        borderWidth: cs.getPropertyValue('--ts-border-width').trim(),
        spacingScale: cs.getPropertyValue('--ts-spacing-scale').trim(),
      };
    });
    expect(slideVars.headingFont).toContain('Playfair Display');
    expect(slideVars.bodyFont).toContain('Georgia');
    expect(slideVars.borderWidth).toMatch(/^\d+(\.\d+)?px$/);
    expect(Number(slideVars.spacingScale)).toBeGreaterThan(0);

    // Verify a single Undo reverses the entire applied theme coherently.
    await page.locator('#btn-undo').click();
    await expect(artboard).toHaveAttribute('data-theme-studio', '0');

    expect(pageErrors).toEqual([]);
  });

  test('real playable and editable HTML exports work offline, strip editor grid, and respect prefers-reduced-motion', async ({ page, context }) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kds-ts-e2e-'));
    const playablePath = path.join(tmpDir, 'playable-export.html');
    const editablePath = path.join(tmpDir, 'editable-export.html');

    try {
      await page.goto('/');
      await page.waitForSelector('#artboard');

      // Design and apply a rich custom theme via Theme Studio.
      await page.locator('.rail-tab[data-rail="theme"]').click();
      await page.locator('#btn-open-theme-studio').click();
      await page.locator('#ts-theme-name').fill('Export Verify Theme');
      await page.locator('#ts-theme-name').blur();

      await page.locator('#ts-nav-list button', { hasText: 'Canvas' }).click();
      await page.locator('[data-canvas-mode="gradient"]').click();

      await page.locator('#ts-nav-list button', { hasText: 'Patterns & Grids' }).click();
      await page.locator('[data-pat-kind="hex"]').click();
      await page.locator('#ts-grid-enabled').check();

      await page.locator('#ts-nav-list button', { hasText: 'Decorations' }).click();
      await page.locator('[data-comp-id="cosmic-night"]').click();
      await page.locator('summary', { hasText: 'Shape & Layer Animation' }).click();
      await page.locator('#ts-dl-anim').selectOption('pulse');

      await page.locator('#ts-nav-list button', { hasText: 'Motion' }).click();
      await page.locator('#ts-mot-enabled').check();
      await page.locator('[data-motion-preset="twinkling-stars"]').click();

      await page.locator('#ts-nav-list button', { hasText: 'Typography' }).click();
      await page.locator('#ts-ty-hfont').selectOption('playfair');

      await page.locator('#ts-nav-list button', { hasText: 'Geometry' }).click();
      await page.locator('#ts-geo-card').selectOption('elevated');
      await page.locator('#ts-geo-btn').selectOption('solid');
      await page.locator('#ts-geo-div').selectOption('dotted');

      await page.locator('#ts-btn-apply').click();
      await page.locator('#ts-btn-close').click();

      // Trigger REAL Playable HTML export download via File menu.
      await page.locator('#btn-file-menu').click();
      const [playableDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#file-export-html').click(),
      ]);
      await playableDownload.saveAs(playablePath);
      const playableHtml = fs.readFileSync(playablePath, 'utf8');
      expect(playableHtml).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/);

      // Trigger REAL Editable HTML export download via File menu.
      await page.locator('#btn-file-menu').click();
      const [editableDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#file-export-edit-html').click(),
      ]);
      await editableDownload.saveAs(editablePath);
      const editableHtml = fs.readFileSync(editablePath, 'utf8');
      expect(editableHtml).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/);

      // 1) Open Playable export offline via file:// with prefers-reduced-motion: reduce.
      const playPage = await context.newPage();
      const playErrors: string[] = [];
      const playCspViolations: string[] = [];
      playPage.on('pageerror', (e) => playErrors.push(e.message));
      playPage.on('console', (msg) => {
        if (/content security policy/i.test(msg.text())) playCspViolations.push(msg.text());
      });
      await playPage.emulateMedia({ reducedMotion: 'reduce' });
      await playPage.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith('http://') || url.startsWith('https://')) {
          return route.abort();
        }
        return route.continue();
      });
      await playPage.goto(pathToFileURL(playablePath).toString(), { waitUntil: 'domcontentloaded' });
      await playPage.waitForSelector('#artboard');

      const playCheck = await playPage.evaluate(() => {
        const ab = document.getElementById('artboard')!;
        const bg = ab.querySelector('.kds-ts-bg-layer') as HTMLElement | null;
        const pat = ab.querySelector('.kds-ts-pat-layer') as HTMLElement | null;
        const decor = ab.querySelector('.kds-ts-decor-layer') as HTMLElement | null;
        const animEl = ab.querySelector('.kds-decor-anim-pulse[data-layer-anim="pulse"]') as HTMLElement | null;
        const mot = ab.querySelector('.kds-ts-motion-layer') as HTMLElement | null;
        const grid = ab.querySelector('.kds-ts-grid-layer') as HTMLElement | null;
        return {
          themeStudio: ab.dataset.themeStudio,
          cardStyle: ab.dataset.cardStyle,
          buttonStyle: ab.dataset.buttonStyle,
          dividerStyle: ab.dataset.dividerStyle,
          headingFont: getComputedStyle(ab).getPropertyValue('--ts-heading-font').trim(),
          borderWidth: getComputedStyle(ab).getPropertyValue('--ts-border-width').trim(),
          bgImage: bg ? getComputedStyle(bg).backgroundImage : '',
          patImage: pat ? getComputedStyle(pat).backgroundImage : '',
          hasDecorSvg: !!decor?.querySelector('.kds-decor-svg'),
          hasLayerAnim: !!animEl,
          layerAnimName: animEl ? getComputedStyle(animEl).animationName : '',
          motionPreset: mot?.dataset.motionPreviewPreset || '',
          gridHidden: !grid || getComputedStyle(grid).display === 'none' || getComputedStyle(grid).backgroundImage === 'none',
          reducedMatches: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
      });

      expect(playCheck.themeStudio).toBe('1');
      expect(playCheck.cardStyle).toBe('elevated');
      expect(playCheck.buttonStyle).toBe('solid');
      expect(playCheck.dividerStyle).toBe('dotted');
      expect(playCheck.headingFont).toContain('Playfair Display');
      expect(playCheck.borderWidth).toMatch(/^\d+(\.\d+)?px$/);
      expect(playCheck.bgImage).toContain('gradient');
      expect(playCheck.patImage).not.toBe('none');
      expect(playCheck.hasDecorSvg).toBe(true);
      expect(playCheck.hasLayerAnim).toBe(true);
      expect(playCheck.layerAnimName).toBe('none');
      expect(playCheck.motionPreset).toBe('twinkling-stars');
      expect(playCheck.gridHidden).toBe(true);
      expect(playCheck.reducedMatches).toBe(true);
      expect(playCspViolations).toEqual([]);
      expect(playErrors).toEqual([]);
      await playPage.close();

      // 2) Open Editable export offline via file:// and verify Theme Studio reopens with theme preserved.
      const editPage = await context.newPage();
      const editErrors: string[] = [];
      const editCspViolations: string[] = [];
      editPage.on('pageerror', (e) => editErrors.push(e.message));
      editPage.on('console', (msg) => {
        if (/content security policy/i.test(msg.text())) editCspViolations.push(msg.text());
      });
      await editPage.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith('http://') || url.startsWith('https://')) {
          return route.abort();
        }
        return route.continue();
      });
      await editPage.goto(pathToFileURL(editablePath).toString(), { waitUntil: 'domcontentloaded' });
      await editPage.waitForSelector('#artboard');

      await expect(editPage.locator('body')).toHaveClass(/edit-mode/);
      await expect(editPage.locator('#artboard')).toHaveAttribute('data-theme-studio', '1');
      await editPage.locator('.rail-tab[data-rail="theme"]').click();
      await editPage.locator('#btn-open-theme-studio').click();
      await expect(editPage.locator('#kds-theme-studio-modal')).toHaveClass(/open/);
      await expect(editPage.locator('#ts-theme-name')).toHaveValue('Export Verify Theme');
      expect(editCspViolations).toEqual([]);
      expect(editErrors).toEqual([]);
      await editPage.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
