import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`editor and feature dialogs at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 820});
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const scripts = () => page.evaluate(() => performance.getEntriesByType('resource')
      .map(e => new URL(e.name).pathname).filter(url => url.endsWith('.js')));
    await page.goto('/#6');
    const slider = page.locator('#artboard-elements [data-el-type="diff-slider"]').first();
    await expect(slider).toBeVisible();
    expect(await scripts()).toHaveLength(1);
    await expect(page.locator('#filmstrip-list .film').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.locator('.rail-tab[data-rail="theme"]').click();
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('.ts-window')).toBeVisible();
    const bounds = await page.locator('.ts-body').evaluate(e => [e.scrollWidth,e.clientWidth]);
    expect(bounds[0]).toBeLessThanOrEqual(bounds[1]+1);
    await expect.poll(() => page.locator('.ts-preview-stage').evaluate(e => e.clientWidth)).toBeGreaterThan(150);
    await page.locator('#ts-btn-close').click();
    await page.locator('.rail-tab[data-rail="components"]').click();
    await page.locator('#kds-open-visual-builder').click();
    await expect(page.locator('#vb-canvas-wrap')).toBeVisible();
    expect(await page.locator('.vb-window').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
    await page.locator('#vb-close').click();
    await page.locator('#btn-collapse-rail').click();
    await slider.click({position:{x:5,y:5}});
    await page.locator('#sel-pill button[data-act="export"]').click();
    await expect(page.locator('#component-export-modal.open')).toBeVisible();
    await expect(page.locator("#kds-export-size-val")).not.toHaveText("Measuring...", {timeout:15000});
    await page.locator('#btn-component-export-download').scrollIntoViewIfNeeded();
    await expect(page.locator('#btn-component-export-download')).toBeInViewport();
    await page.locator('[data-cexp-close]').click();
    await expect(slider).toBeVisible();
    const files = await scripts();
    for(const name of ['themeStudioUI','mountBuilder','exportTools','createExportDialog'])
      expect(files.filter(url => url.includes(name))).toHaveLength(1);
    expect(errors).toEqual([]);
  });
}

test('slide creation, undo, redo and playback preserve the filmstrip', async ({page}) => {
  await page.goto('/');
  const cards = page.locator('#filmstrip-list .film');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await page.locator('#btn-quick-add-slide').click();
  await expect(cards).toHaveCount(before+1);
  await page.keyboard.press('Control+z');
  await expect(cards).toHaveCount(before);
  await page.keyboard.press('Control+y');
  await expect(cards).toHaveCount(before+1);
  await page.locator('#btn-full-view').click();
  await expect(page.locator('#fv-prev')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cards.first()).toBeVisible();
});

test('a saved My Blocks counter survives a slide export in a fresh offline browser', async ({page, browser}, testInfo) => {
  await page.goto('/');
  await page.locator('.rail-tab[data-rail="components"]').click();
  await page.locator('#kds-open-visual-builder').click();
  const builder = page.locator('#kds-visual-builder-modal');
  await builder.locator('#vb-templates').click();
  await builder.locator('.vb-tpl-bar .vb-tpl-card', {hasText:'Score Counter'}).click();
  await builder.locator('#vb-name').fill('Offline Counter');
  await builder.locator('#vb-save').click();
  const card = page.locator('#kds-visual-components-list article', {hasText:'Offline Counter'});
  const type = await card.locator('[data-export-component]').getAttribute('data-export-component');
  await card.locator('button:has-text("INSERT")').click();
  const selector = `#artboard-elements [data-el-type="${type}"]`;
  await expect(page.locator(selector)).toBeVisible();
  await page.locator('#btn-file-menu').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#file-export-slide-html').click();
  const file = testInfo.outputPath('offline.html');
  await (await downloading).saveAs(file);
  const offline = await browser.newContext({offline:true});
  try {
    const player = await offline.newPage();
    await player.goto(pathToFileURL(file).href);
    await expect(player.locator(selector)).toBeVisible({timeout:4000});
  } finally {
    await offline.close();
  }
});
