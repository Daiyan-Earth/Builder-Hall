import { openMyComponents, exportSelection } from './editor-actions';
import { test, expect, type Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });

async function start(page: Page, slide = 1) {
  await page.goto('/#' + slide);
  await expect(page.locator('#artboard-elements .el-node').first()).toBeVisible();
}

async function exportText(page: Page) {
  await start(page);
  const text = page.locator('#artboard-elements [data-el-type=text]').first();
  await text.click();
  await exportSelection(page);
}

test('production preview actually mounts the text and validates each target', async ({page}) => {
  const errors: string[] = [];
  page.on('console', m => { if (/content security policy/i.test(m.text())) errors.push(m.text()); });
  await exportText(page);
  const frame = page.frameLocator('#kds-exp-prev-iframe');
  for (const target of ['standalone-html', 'portable-component', 'canva-html-import']) {
    await page.click('#component-export-modal [data-target="' + target + '"]');
    await expect(frame.locator('.el-content')).toContainText(/UNIVERSAL/i);
    await expect(page.locator('#kds-exp-prev-warnings')).toHaveAttribute('data-state', /ready|warning/);
    await expect(frame.locator('body')).toHaveAttribute('data-kds-target', target);
  }
  expect(errors).toEqual([]);
});

for (const [name, opener, selector] of [
  ['Deck Library', '#btn-deck-library', '#deck-library-modal'],
  ['Theme Studio', '#btn-open-theme-studio', '#kds-theme-studio-modal'],
  ['Overview', '#btn-slide-overview', '#slide-overview-modal'],
  ['Diagnostics', '#btn-slide-diagnostics', '#slide-diagnostics-modal'],
  ['Builder', '#kds-open-visual-builder', '#kds-visual-builder-modal'],
]) {
  test(name + ' traps keyboard focus and restores the opener', async ({page}) => {
    await start(page);
    if (name === 'Theme Studio') await page.click('[data-rail=theme]');
    if (name === 'Builder') await openMyComponents(page);
    await page.click(opener);
    const dialog = page.locator(selector);
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAccessibleName(/.+/);
    await expect(dialog.locator(':focus')).toHaveCount(1);
    for (const direction of ['first','last']) {
      const controls = dialog.locator('button:visible:enabled, input:visible:enabled, select:visible:enabled, textarea:visible:enabled');
      await (direction === 'first' ? controls.first() : controls.last()).focus();
      await page.keyboard.press(direction === 'first' ? 'Shift+Tab' : 'Tab');
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.locator(opener)).toBeFocused();
  });
}

test('overview fits complete thumbnails after resizing', async ({page}) => {
  await start(page);
  await page.click('#btn-slide-overview');
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({width,height:900});
    await expect.poll(() => page.locator('.kds-overview-preview').first().evaluate(el => {
      const thumb = el.querySelector('.thumb')!.getBoundingClientRect();
      return Math.max(Math.abs(thumb.width - el.clientWidth), Math.abs(thumb.height - el.clientHeight));
    })).toBeLessThan(3);
  }
});

test('cancel nested delete without losing the deck or closing its library', async ({page}) => {
  await start(page);
  await page.click('#btn-deck-library');
  const del = page.locator('[data-dact="delete"]').first();
  await del.click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toHaveAccessibleName(/Delete Saved Deck/i);
  await expect(page.locator('#confirm-modal-cancel')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#confirm-modal-ok')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(del).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-deck-library')).toBeFocused();
  await expect(page.locator('body[inert],body.studio-dialog-open')).toHaveCount(0);
});

test('unsaved theme keeps its draft and does not edit the canvas underneath', async ({page}) => {
  await start(page);
  const count = await page.locator('#artboard-elements .el-node').count();
  await page.click('[data-rail=theme]');
  await page.click('#btn-open-theme-studio');
  await page.fill('#ts-theme-name','Keyboard test');
  await page.click('#ts-btn-close');
  await expect(page.locator('#ts-unsaved-keep')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ts-btn-close')).toBeFocused();
  await page.keyboard.press('Delete');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#ts-theme-name')).toHaveValue('Keyboard test');
  await expect(page.locator('#artboard-elements .el-node')).toHaveCount(count);
  await expect(page).toHaveURL(/#1$/);
  await page.keyboard.press('Escape');
  await page.click('#ts-unsaved-discard');
  await expect(page.locator('#btn-open-theme-studio')).toBeFocused();
});

test('builder templates dismiss one layer at a time', async ({page}) => {
  await start(page);
  await openMyComponents(page);
  await page.click('#kds-open-visual-builder');
  await page.click('#vb-templates');
  await expect(page.getByRole('dialog',{name:'Starter templates'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#vb-templates')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#kds-open-visual-builder')).toBeFocused();
});

test('preview times out without a report, keeps download valid, and retries', async ({page}) => {
  await page.addInitScript(() => {
    if (window === window.top) window.addEventListener('message', e => {
      if (e.data?.type === 'kds-layout-report' && !document.body.dataset.acceptReports) e.stopImmediatePropagation();
    });
  });
  await exportText(page);
  const status = page.locator('#kds-exp-prev-warnings');
  await expect(status).toHaveAttribute('data-state','validating');
  await expect(status).not.toContainText('fits within bounds');
  await expect(status).toHaveAttribute('data-state','failed',{timeout:18000});
  await expect(page.locator('#btn-component-export-download')).toBeEnabled();
  await page.evaluate(() => { document.body.dataset.acceptReports = 'yes'; });
  await page.click('[data-preview-retry]');
  await expect(status).toHaveAttribute('data-state',/ready|warning/);
});

test('interactive quiz preview works after rapid target changes', async ({page}) => {
  await start(page,3);
  await page.locator('#artboard-elements [data-el-type=quiz-poll]').first().click();
  await exportSelection(page);
  await page.locator('#kds-exp-target-controls').evaluate(el => {
    for (const target of ['portable-component','standalone-html','canva-html-import','portable-component'])
      el.querySelector<HTMLButtonElement>('[data-target="'+target+'"]')!.click();
  });
  const frame = page.frameLocator('#kds-exp-prev-iframe');
  await expect(frame.locator('body')).toHaveAttribute('data-kds-target','portable-component');
  await frame.locator('.w-qp-opt').nth(1).click();
  await expect(frame.locator('#kds-component-frame')).toContainText('CORRECT');
});

test('export radios follow arrows and Escape works inside a sandboxed preview', async ({page}) => {
  await exportText(page);
  const target = page.locator('[data-target=standalone-html]');
  await target.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-target=portable-component]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Home');
  await expect(target).toHaveAttribute('aria-checked','true');
  const frame = page.frameLocator('#kds-exp-prev-iframe');
  await expect(frame.locator('body')).toHaveAttribute('data-kds-target','standalone-html');
  await frame.locator('#kds-component-reset').press('Escape');
  await expect(page.locator('#component-export-modal')).toBeHidden();
  await expect(page.locator('#sel-pill [data-act=more]')).toBeFocused();
});

test('sample tabs have one keyboard stop, visible keyboard focus and working navigation', async ({page}) => {
  await start(page);
  await page.click('[data-rail=theme]');
  await page.click('#btn-open-theme-studio');
  const tabs = page.locator('#ts-slide-tabs [role=tab]');
  await tabs.first().focus();
  await page.keyboard.press('End');
  await expect(tabs.last()).toBeFocused();
  await expect(tabs.last()).toHaveAttribute('aria-selected','true');
  await expect(tabs.last()).toHaveCSS('outline-width','2px');
  await page.keyboard.press('ArrowRight');
  await expect(tabs.first()).toBeFocused();
  await expect(page.locator('#ts-slide-tabs [tabindex="0"]')).toHaveCount(1);
  await page.emulateMedia({forcedColors:'active'});
  await expect(tabs.first()).toHaveCSS('outline-style','solid');
});

test('overview keyboard actions preserve focus after rendering replacement cards', async ({page}) => {
  await start(page);
  await page.click('#btn-slide-overview');
  const cards = page.locator('.kds-overview-card');
  await cards.first().locator('[data-action=duplicate]').press('Enter');
  await expect(cards).toHaveCount(11);
  await expect(cards.first().locator('[data-action=open]')).toBeFocused();
  await cards.first().locator('[data-action=delete]').press('Enter');
  await expect(cards).toHaveCount(10);
  await expect(cards.first().locator('[data-action=open]')).toBeFocused();
});

test('overview looks the same after reopening at a different size and returning', async ({page}, testInfo) => {
  await start(page);
  const grid = page.locator('#slide-overview-grid');
  const capture = async () => {
    await page.click('#btn-slide-overview');
    await page.evaluate(() => document.fonts.ready);
    await expect.poll(() => grid.locator('.thumb').first().evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(100);
    await page.mouse.move(0, 0);
    return grid.screenshot({ animations:'disabled', caret:'hide', scale:'css' });
  };
  const before = await capture();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1920,height:1080});
  await page.click('#btn-slide-overview');
  await expect(grid).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:720});
  const after = await capture();
  if (!before.equals(after)) {
    for (const [name, body] of [['before',before],['after',after]] as const)
      await testInfo.attach(name,{body,contentType:'image/png'});
  }
  expect(after.equals(before)).toBeTruthy();
});

test('Escape dismisses the File popover before changing selection', async ({page}) => {
  await start(page);
  await page.locator('#artboard-elements [data-el-type=text]').first().click();
  const file = page.locator('#btn-file-menu');
  await file.click();
  await expect(file).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(file).toHaveAttribute('aria-expanded','false');
  await expect(file).toBeFocused();
  await expect(page.locator('#sel-pill')).toBeVisible();
});

test('repeated asynchronous deck actions release inert and preserve focus', async ({page}) => {
  await start(page);
  for (let i = 0; i < 3; i++) {
    await page.click('#btn-deck-library');
    await page.locator('[data-dact=duplicate]').first().click();
    await expect(page.locator('.kds-deck-card')).toHaveCount(i+2);
    await expect(page.locator('#deck-library-modal :focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('#btn-deck-library')).toBeFocused();
    await expect(page.locator('body[inert],body.studio-dialog-open')).toHaveCount(0);
  }
});
