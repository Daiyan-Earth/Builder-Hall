import { expect, test } from '@playwright/test';

async function openThemeStudio(page: import('@playwright/test').Page) {
  await page.goto('/#1');
  await page.waitForSelector('#artboard');
  await page.locator('.rail-tab[data-rail="theme"]').click();
  await page.locator('#btn-open-theme-studio').click();
  await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();
}

test.describe('Release 5.1 Stabilization Regression Tests', () => {
  test('TEST 1 — Theme Data Loss: renaming Theme B to Theme A preserves original A and keeps all IDs unique', async ({ page }) => {
    await openThemeStudio(page);

    // Create Theme A with blue primary
    await page.locator('#ts-theme-name').fill('Brand Theme');
    await page.locator('#ts-theme-name').blur();
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await page.locator('#ts-primary-color').fill('#0EA5E9');
    await page.locator('#ts-btn-gen-harmony').click();
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Saved "Brand Theme"');

    // Create Theme B via New Theme action inside overflow menu with green primary
    await page.locator('#ts-btn-overflow').click();
    await page.locator('#ts-btn-new').click();
    await page.locator('#ts-theme-name').fill('Temp Theme B');
    await page.locator('#ts-theme-name').blur();
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await page.locator('#ts-primary-color').fill('#10B981');
    await page.locator('#ts-btn-gen-harmony').click();
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Saved "Temp Theme B"');

    // Rename Theme B to match Theme A exactly and save
    await page.locator('#ts-theme-name').fill('Brand Theme');
    await page.locator('#ts-theme-name').blur();
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('preserved');

    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem('kinetic-deck-custom-themes:v1');
      return raw ? JSON.parse(raw) : [];
    });
    expect(stored.length).toBeGreaterThanOrEqual(2);
    const ids = stored.map((t: any) => String(t.id || ''));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id: string) => id.length > 0)).toBe(true);

    const brandMatches = stored.filter((t: any) => String(t.name).toLowerCase() === 'brand theme');
    expect(brandMatches.length).toBe(2);
    expect(brandMatches[0].id).not.toBe(brandMatches[1].id);
    // Original Theme A accent must still be blue (not overwritten by B's green)
    const accents = brandMatches.map((t: any) => String(t.tokens?.accent || t.orange || '').toUpperCase());
    expect(accents).toContain('#0EA5E9');
    expect(accents[0]).not.toBe(accents[1]);

    // Deleting Theme B by its delete button must preserve Theme A
    await page.locator('#ts-btn-close').click();
    const rows = page.locator('#custom-themes-list > div', { hasText: 'Brand Theme' });
    expect(await rows.count()).toBe(2);
    await rows.nth(1).locator('button[title="Delete custom theme"]').click();
    await expect(page.locator('#custom-themes-list > div', { hasText: 'Brand Theme' })).toHaveCount(1);
    const remaining = await page.evaluate(() => {
      const raw = localStorage.getItem('kinetic-deck-custom-themes:v1');
      return raw ? JSON.parse(raw) : [];
    });
    expect(remaining.length).toBe(1);
    expect(String(remaining[0].id)).toBe(String(brandMatches[0].id));
  });

  test('TEST 2 — Actual Slide Geometry: My Slides matches #artboard coordinates, dimensions, rotation, and scaling', async ({ page }) => {
    await page.goto('/#1');
    await page.waitForSelector('#artboard .el-node');

    const measure = (selector: string, canvasSelector?: string) => {
      const canvas = canvasSelector ? document.querySelector(canvasSelector) as HTMLElement | null : document.querySelector('#artboard') as HTMLElement | null;
      if (!canvas) return null;
      const cStyle = getComputedStyle(canvas);
      const borderL = parseFloat(cStyle.borderLeftWidth) || 0;
      const borderT = parseFloat(cStyle.borderTopWidth) || 0;
      const cRect = canvas.getBoundingClientRect();
      const innerLeft = cRect.left + borderL;
      const innerTop = cRect.top + borderT;
      const innerW = cRect.width - borderL - (parseFloat(cStyle.borderRightWidth) || 0);
      const innerH = cRect.height - borderT - (parseFloat(cStyle.borderBottomWidth) || 0);
      const scaleX = innerW / 1280;
      const scaleY = innerH / 720;
      const parseAngle = (tr: string) => {
        if (!tr || tr === 'none') return 0;
        const m = tr.match(/matrix\(([^)]+)\)/);
        if (!m) return 0;
        const [a, b] = m[1].split(',').map((v) => parseFloat(v.trim()));
        return Math.round((Math.atan2(b, a) * 180) / Math.PI * 100) / 100;
      };
      const items = [...document.querySelectorAll(selector)].map((el) => {
        const h = el as HTMLElement;
        const cs = getComputedStyle(h);
        const r = h.getBoundingClientRect();
        return {
          id: h.dataset.origElId || h.dataset.elId || h.id,
          type: h.dataset.elType || '',
          position: cs.position,
          offsetLeft: h.offsetLeft,
          offsetTop: h.offsetTop,
          offsetWidth: h.offsetWidth,
          offsetHeight: h.offsetHeight,
          left: (r.left - innerLeft) / scaleX,
          top: (r.top - innerTop) / scaleY,
          width: r.width / scaleX,
          height: r.height / scaleY,
          angle: parseAngle(cs.transform),
        };
      });
      return { scaleX, scaleY, items };
    };

    const artboard = await page.evaluate(measure, '#artboard .el-node');
    expect(artboard).not.toBeNull();
    expect(artboard!.items.length).toBeGreaterThan(0);

    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-src-my').click();
    await page.waitForSelector('.ts-myslide-canvas .ts-myslide-el');

    const preview = await page.evaluate(
      ({ sel, cSel }) => {
        const canvas = document.querySelector(cSel) as HTMLElement | null;
        if (!canvas) return null;
        const cRect = canvas.getBoundingClientRect();
        const scaleX = cRect.width / 1280;
        const scaleY = cRect.height / 720;
        const parseAngle = (tr: string) => {
          if (!tr || tr === 'none') return 0;
          const m = tr.match(/matrix\(([^)]+)\)/);
          if (!m) return 0;
          const [a, b] = m[1].split(',').map((v) => parseFloat(v.trim()));
          return Math.round((Math.atan2(b, a) * 180) / Math.PI * 100) / 100;
        };
        const items = [...document.querySelectorAll(sel)].map((el) => {
          const h = el as HTMLElement;
          const cs = getComputedStyle(h);
          const r = h.getBoundingClientRect();
          return {
            id: h.dataset.origElId || h.id,
            position: cs.position,
            offsetLeft: h.offsetLeft,
            offsetTop: h.offsetTop,
            offsetWidth: h.offsetWidth,
            offsetHeight: h.offsetHeight,
            left: (r.left - cRect.left) / scaleX,
            top: (r.top - cRect.top) / scaleY,
            width: r.width / scaleX,
            height: r.height / scaleY,
            angle: parseAngle(cs.transform),
          };
        });
        return { scaleX, scaleY, items };
      },
      { sel: '.ts-myslide-canvas .ts-myslide-el', cSel: '.ts-myslide-canvas' },
    );

    expect(preview).not.toBeNull();
    // Uniform scaling (aspect ratio preserved)
    expect(Math.abs(preview!.scaleX - preview!.scaleY)).toBeLessThan(0.01);
    expect(preview!.items.length).toBe(artboard!.items.length);

    for (const liveEl of artboard!.items) {
      const pvEl = preview!.items.find((p) => p.id === liveEl.id);
      expect(pvEl, `missing preview element ${liveEl.id}`).toBeTruthy();
      expect(pvEl!.position).toBe('absolute');
      expect(
        Math.abs(pvEl!.offsetLeft - liveEl.offsetLeft),
        `offsetLeft mismatch for ${liveEl.id} (${liveEl.type})`,
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(pvEl!.offsetTop - liveEl.offsetTop),
        `offsetTop mismatch for ${liveEl.id} (${liveEl.type})`,
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(pvEl!.offsetWidth - liveEl.offsetWidth),
        `offsetWidth mismatch for ${liveEl.id} (${liveEl.type})`,
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(pvEl!.offsetHeight - liveEl.offsetHeight),
        `offsetHeight mismatch for ${liveEl.id} (${liveEl.type})`,
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(pvEl!.angle - liveEl.angle),
        `rotation mismatch for ${liveEl.id} (${liveEl.type})`,
      ).toBeLessThanOrEqual(0.5);
    }
  });

  test('TEST 3 — Actual Preview Colors & Typography: blue #0EA5E9 updates computed styles on My Slides while live #artboard stays unchanged', async ({ page }) => {
    await page.goto('/#1');
    await page.waitForSelector('#artboard .el-node');

    const snapshotStyles = (selector: string) =>
      [...document.querySelectorAll(selector)].map((el) => {
        const h = el as HTMLElement;
        const cs = getComputedStyle(h);
        return {
          id: h.dataset.origElId || h.id,
          color: cs.color,
          bg: cs.backgroundColor,
          border: cs.borderTopColor,
          fontFamily: cs.fontFamily,
        };
      });

    const liveBefore = await page.evaluate(snapshotStyles, '#artboard .el-node');

    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await page.locator('#ts-src-my').click();
    await page.waitForSelector('.ts-myslide-canvas .ts-myslide-el');

    const pvBefore = await page.evaluate(snapshotStyles, '.ts-myslide-canvas .ts-myslide-el');

    // Generate blue palette from #0EA5E9
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await page.locator('#ts-primary-color').fill('#0EA5E9');
    await page.locator('#ts-btn-gen-harmony').click();
    await page.waitForTimeout(150);

    const pvBlue = await page.evaluate(snapshotStyles, '.ts-myslide-canvas .ts-myslide-el');
    const changedColors = pvBlue.filter((after) => {
      const before = pvBefore.find((b) => b.id === after.id);
      return before && (after.color !== before.color || after.bg !== before.bg || after.border !== before.border);
    });
    expect(changedColors.length, 'expected computed color/bg/border to change on My Slides').toBeGreaterThan(0);

    // At least one preview element must visibly render a blue hue (b > r) instead of orange
    const hasBlueElement = pvBlue.some((entry) => {
      const check = (rgb: string) => {
        const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!m) return false;
        const [r, , b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        return a > 0.2 && b - r >= 40;
      };
      return check(entry.color) || check(entry.bg) || check(entry.border);
    });
    expect(hasBlueElement, 'expected at least one My Slides element to display computed blue color').toBe(true);

    // Change heading font and verify actual heading computed fontFamily updates
    await page.locator('#ts-nav-list button', { hasText: 'Fonts' }).click();
    const headingBefore = await page.locator('.ts-myslide-canvas [data-bind-kind="heading"]').first().evaluate((el) => {
      const inner = el.querySelector('h1,h2,h3,div,span') || el;
      return getComputedStyle(inner).fontFamily;
    });
    await page.locator('#ts-ty-hfont').selectOption('playfair');
    await page.waitForTimeout(150);
    const headingAfter = await page.locator('.ts-myslide-canvas [data-bind-kind="heading"]').first().evaluate((el) => {
      const inner = el.querySelector('h1,h2,h3,div,span') || el;
      return getComputedStyle(inner).fontFamily;
    });
    expect(headingAfter).not.toBe(headingBefore);

    // Live #artboard must remain completely unchanged before Apply
    const liveAfter = await page.evaluate(snapshotStyles, '#artboard .el-node');
    expect(liveAfter).toEqual(liveBefore);
  });

  test('TEST 4 — Actual Slide Customization: clicking heading opens Fonts (not Background), reverse highlighting works', async ({ page }) => {
    await openThemeStudio(page);
    await page.locator('#ts-src-my').click();
    await page.waitForSelector('.ts-myslide-canvas [data-bind-kind="heading"]');

    // Click actual slide heading -> must open Fonts inspector, NOT Background
    await page.locator('.ts-myslide-canvas [data-bind-kind="heading"]').first().click();
    await expect(page.locator('#ts-ty-hfont')).toBeVisible();
    await expect(page.locator('#ts-nav-list button.is-active')).toContainText('Fonts');

    // Click another element type (button/pill or card) if present and verify non-Background target
    const pillCount = await page.locator('.ts-myslide-canvas [data-bind-kind="button"]').count();
    if (pillCount > 0) {
      await page.locator('.ts-myslide-canvas [data-bind-kind="button"]').first().click();
      await expect(page.locator('#ts-nav-list button.is-active')).toContainText(/Shapes|Buttons|Colors/);
    }

    // Hover an inspector color role token (e.g. ink or accent) and verify reverse highlight on My Slides
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await page.locator('[data-color-mode="advanced"]').click();
    const inkRow = page.locator('[data-bind-hover="ink"]').first();
    await expect(inkRow).toBeVisible();
    await inkRow.hover();
    const highlighted = await page.locator('.ts-myslide-canvas .ts-reverse-hl').count();
    expect(highlighted, 'expected reverse highlighting on actual My Slides elements').toBeGreaterThan(0);
  });

  test('TEST 5 — Keyboard Accessibility: Enter and Space activate focused My Slides heading binding', async ({ page }) => {
    await openThemeStudio(page);
    await page.locator('#ts-src-my').click();
    const heading = page.locator('.ts-myslide-canvas [data-bind-kind="heading"]').first();
    await expect(heading).toBeVisible();

    // Activate via Enter
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await heading.focus();
    await heading.press('Enter');
    await expect(page.locator('#ts-ty-hfont')).toBeVisible();
    await expect(page.locator('#ts-nav-list button.is-active')).toContainText('Fonts');

    // Activate via Space
    await page.locator('#ts-nav-list button', { hasText: 'Colors' }).click();
    await heading.focus();
    await heading.press('Space');
    await expect(page.locator('#ts-ty-hfont')).toBeVisible();
    await expect(page.locator('#ts-nav-list button.is-active')).toContainText('Fonts');
  });

  test('Decorative layer selection: direct hit on corner selects layer; overlapping center opens chooser', async ({ page }) => {
    await openThemeStudio(page);

    // Seed two overlapping decorations in the clear right region of the cover slide
    await page.evaluate(() => {
      const api = (window as any).KineticThemeStudio;
      const draft = api.getDraft();
      draft.pattern = 'solid';
      draft.decorations = [
        {
          id: 'reg-back',
          label: 'Back Panel',
          shape: 'square',
          x: 78,
          y: 32,
          w: 32,
          h: 44,
          rotation: 0,
          visible: true,
          opacity: 60,
          blur: 0,
          color: '#0EA5E9',
          colorRole: 'accent',
        },
        {
          id: 'reg-front',
          label: 'Front Orb',
          shape: 'glow-orb',
          x: 78,
          y: 32,
          w: 16,
          h: 22,
          rotation: 0,
          visible: true,
          opacity: 80,
          blur: 0,
          color: '#10B981',
          colorRole: 'success',
        },
      ];
      api.openWithTheme(draft);
    });
    await page.waitForSelector('[data-decor-id="reg-back"]');

    const stageBox = await page.locator('#kds-ts-preview-stage').boundingBox();
    expect(stageBox).not.toBeNull();
    const cardBox = await page.locator('#kds-ts-preview-stage .kds-ts-bg-layer').first().boundingBox();
    const ref = cardBox || stageBox!;

    // Click non-overlapping top-right corner of reg-back (x=90%, y=14%)
    await page.mouse.click(ref.x + ref.width * 0.9, ref.y + ref.height * 0.14);
    await expect(page.locator('#ts-nav-list button.is-active')).toContainText('Decorations');
    await expect(page.locator('#ts-dl-label')).toHaveValue('Back Panel');

    // Click overlapping center (x=78%, y=32%) -> chooser shows both layers top-most first
    await page.mouse.click(ref.x + ref.width * 0.78, ref.y + ref.height * 0.32);
    const chooser = page.locator('#ts-layer-chooser');
    await expect(chooser).toBeVisible();
    const chooserText = await chooser.textContent();
    expect(chooserText).toContain('Front Orb');
    expect(chooserText).toContain('Back Panel');
    expect(chooserText!.indexOf('Front Orb')).toBeLessThan(chooserText!.indexOf('Back Panel'));
  });

  test('Preview state isolation & cleanup: closing My Slides clears DOM and emits zero uncaught errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openThemeStudio(page);
    await page.locator('#ts-src-my').click();
    await page.waitForSelector('.ts-myslide-canvas .ts-myslide-el');
    await page.locator('#ts-slide-next').click();
    await page.locator('#ts-pv-interact').click();
    await page.locator('#ts-btn-close').click();
    await expect(page.locator('#kds-theme-studio-modal')).not.toHaveClass(/open/);

    const leftoverNodes = await page.locator('#kds-ts-preview-stage .ts-myslide-canvas').count();
    expect(leftoverNodes).toBe(0);
    expect(errors).toEqual([]);
  });

  test('Mobile interaction (390×844): tap My Slides heading expands bottom sheet to Fonts without overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openThemeStudio(page);
    await page.locator('#ts-src-my').click();
    await page.waitForSelector('.ts-myslide-canvas [data-bind-kind="heading"]');

    const overflow = await page.locator('.ts-window').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Tap actual slide heading on mobile -> opens Fonts and expands bottom sheet
    await page.locator('.ts-myslide-canvas [data-bind-kind="heading"]').first().click();
    await expect(page.locator('#ts-inspector-pane')).toHaveClass(/is-sheet-open/);
    await expect(page.locator('#ts-ty-hfont')).toBeVisible();

    // Toggle sheet handle closes sheet
    await page.locator('#ts-sheet-handle').click();
    await expect(page.locator('#ts-inspector-pane')).not.toHaveClass(/is-sheet-open/);
  });
});
