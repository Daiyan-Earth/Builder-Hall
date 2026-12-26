import { test, expect, type Page } from '@playwright/test';
import { openMyComponents, exportSelection } from './editor-actions';

test.use({viewport:{width:1280,height:720}, reducedMotion:'reduce'});

async function openBuilder(page: Page) {
  await page.goto('/#1');
  await openMyComponents(page);
  await page.click('#kds-open-visual-builder');
  await expect(page.locator('#vb-canvas')).toBeVisible();
}

async function template(page: Page, name: string) {
  await page.click('#vb-templates');
  await page.locator('.vb-tpl-bar .vb-tpl-card').filter({hasText:name}).click();
}

test('a changed builder draft survives close, cancellation and failed save', async ({page}) => {
  await openBuilder(page);
  await page.fill('#vb-name','Draft with no parts');
  await page.click('#vb-close');
  await expect(page.locator('#vb-keep')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#vb-name')).toHaveValue('Draft with no parts');
  await page.click('#vb-close');
  await page.click('#vb-confirm-save');
  await expect(page.locator('#vb-status')).toContainText(/part/i);
  await expect(page.locator('#vb-name')).toHaveValue('Draft with no parts');
  await page.click('#vb-close');
  await page.click('#vb-discard');
  await expect(page.locator('#vb-canvas')).toBeHidden();
});

test('blank replacement asks first and undo restores the component', async ({page}) => {
  await openBuilder(page);
  await template(page,'Score Counter');
  const parts = page.locator('#vb-canvas .vb-part');
  const count = await parts.count();
  expect(count).toBeGreaterThan(0);
  await template(page,'Blank Canvas');
  await expect(page.locator('#confirm-modal-ok')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(parts).toHaveCount(count);
  await template(page,'Blank Canvas');
  await page.click('#confirm-modal-ok');
  await expect(parts).toHaveCount(0);
  await page.click('#vb-undo');
  await expect(parts).toHaveCount(count);
});

test('theme library and applied state change independently', async ({page}) => {
  await page.goto('/#1');
  await page.click('[data-rail=theme]');
  await page.click('#btn-open-theme-studio');
  await page.fill('#ts-theme-name','Forest');
  await page.fill('#ts-primary-color','#357654');
  await page.click('#ts-btn-gen-harmony');
  const status = page.locator('#ts-destinations');
  await expect(status).toContainText(/not saved/i);
  await page.click('#ts-btn-save');
  await expect(status).toContainText(/saved.*not applied/i);
  await page.click('#ts-btn-apply');
  await expect(status).toContainText(/saved.*applied/i);
  await expect(status).not.toContainText(/not applied/i);
});

test('saving a theme after applying keeps the applied status', async ({page}) => {
  await page.goto('/#1');
  await page.click('[data-rail=theme]');
  await page.click('#btn-open-theme-studio');
  await page.fill('#ts-theme-name','Applied first');
  await page.click('#ts-btn-apply');
  await expect(page.locator('#ts-destinations')).toHaveText('Not saved in My themes · Applied to deck');
  await page.click('#ts-btn-save');
  await expect(page.locator('#ts-destinations')).toHaveText('Saved in My themes · Applied to deck');
});

test('only the newest export target can offer a file', async ({page}) => {
  await page.goto('/#3');
  await page.click('#artboard-elements [data-el-type=quiz-poll]');
  await exportSelection(page);
  await expect(page.locator('#btn-component-export-download')).toBeEnabled();
  const stale = await page.locator('#kds-exp-target-controls').evaluate(host => {
    for (const id of ['canva-html-import','standalone-html','portable-component'])
      host.querySelector<HTMLButtonElement>('[data-target='+id+']')!.click();
    return [document.querySelector('#kds-export-filename')!.textContent,
      document.querySelector<HTMLButtonElement>('#btn-component-export-download')!.disabled];
  });
  expect(stale).toEqual(['',true]);
  await expect(page.locator('#kds-export-filename')).toContainText('-portable');
  await expect(page.locator('#btn-component-export-download')).toBeEnabled();
});

test('welcome is optional, existing sessions skip it and Help points to tools without editing', async ({page}) => {
  await page.goto('/');
  const card = page.locator('#studio-welcome');
  await expect(card).toBeVisible();
  const title = await page.inputValue('#deck-title-input');
  await card.getByText('Dismiss').click();
  await page.reload();
  await expect(page.locator('#artboard-elements .el-node').first()).toBeVisible();
  await expect(card).toHaveCount(0);
  await page.click('[data-rail=help]');
  await page.click('.studio-guide summary');
  await page.locator('.studio-guide').getByText('Add a heading').click();
  await expect(page.locator('#tx-panel .tx-add').first()).toBeFocused();
  await expect(page.locator('#btn-undo')).toBeDisabled();
  await expect(page.locator('#deck-title-input')).toHaveValue(title);
});

test('starting blank keeps the example and changes the deck only once', async ({page}) => {
  await page.goto('/');
  await page.locator('#studio-welcome').getByText('Start blank').click();
  await expect(page.locator('#deck-title-input')).toHaveValue('Untitled Deck 2');
  await page.click('#btn-deck-library');
  await expect(page.locator('.kds-deck-card')).toHaveCount(2);
});

test('a deep link and later visits without preferences skip first-use guidance', async ({page}) => {
  await page.goto('/#3');
  await expect(page.locator('#artboard-elements [data-el-type=quiz-poll]')).toBeVisible();
  await expect(page.locator('#studio-welcome')).toHaveCount(0);
  await page.goto('/?return');
  await expect(page.locator('#artboard-elements .el-node').first()).toBeVisible();
  await expect(page.locator('#studio-welcome')).toHaveCount(0);
});

test('canceling a welcome import leaves the deck intact', async ({page}) => {
  await page.goto('/');
  const card = page.locator('#studio-welcome');
  await expect(card).toBeVisible();
  const title = await page.inputValue('#deck-title-input');
  const choosing = page.waitForEvent('filechooser');
  await card.getByText('Open a file').click();
  await (await choosing).setFiles([]);
  await expect(page.locator('#deck-title-input')).toHaveValue(title);
  await expect(page.locator('#btn-undo')).toBeDisabled();
});

test('counter edits and selection survive test mode and resizing, and save inserts nothing', async ({page}) => {
  await openBuilder(page);
  await template(page,'Score Counter');
  await page.locator('#vb-inspector button').filter({hasText:'+1 Point'}).first().click();
  await page.fill('#vb-inspector [data-vb-prop=text]','Add two');
  await page.fill('.vb-action-card input[placeholder=Amount]', '2');
  await expect(page.locator('.vb-action-card').filter({has:page.locator('input[placeholder=Amount]')})).toContainText(/add 2 to score/i);
  await page.click('[aria-controls=vb-parts]');
  await expect(page.locator('#vb-parts')).toBeHidden();
  await page.click('#vb-preview');
  await expect(page.locator('#vb-templates')).toBeDisabled();
  await page.locator('#vb-canvas').getByText('Add two').first().click();
  await expect(page.locator('#vb-canvas')).toContainText('4 / 5');
  await page.click('#vb-preview');
  await expect(page.locator('#vb-inspector [data-vb-prop=text]')).toHaveValue('Add two');
  await expect(page.locator('#vb-canvas')).toContainText('2 / 5');
  const count = await page.locator('#artboard-elements .el-node').count();
  await page.fill('#vb-name','New points');
  await page.click('#vb-close');
  await page.click('#vb-confirm-save');
  await expect(page.locator('#artboard-elements .el-node')).toHaveCount(count);
  await page.reload();
  await openMyComponents(page);
  const saved = page.locator('#kds-visual-components-list article').filter({hasText:'New points'});
  await saved.getByRole('button',{name:/insert$/i}).click();
  await expect(page.locator('#artboard-elements .el-node')).toHaveCount(count+1);
  await openMyComponents(page);
  await saved.locator('button[data-export-component]').click();
  await expect(page.locator('#btn-component-export-download')).toBeEnabled();
});

test('variable-only drafts survive canceled replacement and backdrop dismissal', async ({page}) => {
  await openBuilder(page);
  await page.fill('#vb-var-name', 'attempts');
  await page.click('#vb-add-var');
  await template(page, 'Blank Canvas');
  await expect(page.locator('#confirm-modal-ok')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#vb-vars-list')).toContainText('attempts');
  await page.mouse.click(2, 2);
  await expect(page.locator('#vb-keep')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#vb-vars-list')).toContainText('attempts');
});

test('a storage failure retains the draft and a retry reveals the saved item', async ({page}) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'kds_component_extensions_v1' && sessionStorage.getItem('full')) {
        throw new DOMException('Full','QuotaExceededError');
      }
      write.call(this, key, value);
    };
  });
  await page.goto('/#1');
  await openMyComponents(page);
  await page.fill('#kds-components-search', 'other item');
  await page.click('#kds-open-visual-builder');
  await template(page, 'Score Counter');
  await page.fill('#vb-name', 'Retry points');
  await page.evaluate(() => sessionStorage.setItem('full','1'));
  await page.click('#vb-save');
  await expect(page.locator('#vb-status')).toContainText('could not be saved');
  await expect(page.locator('#vb-name')).toHaveValue('Retry points');
  await expect(page.locator('#kds-visual-components-list article')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('kds_component_extensions_v1'))).toBeNull();
  await page.evaluate(() => sessionStorage.removeItem('full'));
  await page.click('#vb-save');
  const saved = page.locator('#kds-visual-components-list article').filter({hasText:'Retry points'});
  await expect(saved.locator('button[data-export-component]')).toBeFocused();
});

test('workspace navigation, zoom and undo to the opening state do not prompt', async ({page}) => {
  await openBuilder(page);
  await page.click('[data-add=text]');
  await page.click('#vb-undo');
  await page.click('#vb-zoom-in');
  await page.click('[aria-controls=vb-properties]');
  await page.click('#vb-close');
  await expect(page.locator('#vb-canvas')).toBeHidden();
});

test('preview color shortcuts expose linked regions, and preview options close first', async ({page}) => {
  await page.goto('/#1');
  await page.click('[data-rail=theme]');
  await page.click('#btn-open-theme-studio');
  await page.click('#kds-ts-preview-stage [data-bind-role=accent]');
  await page.click('.ts-link-color');
  await expect(page.locator('#ts-simple-primary')).toBeFocused();
  await expect(page.locator('#ts-color-hint')).toBeVisible();
  await expect(page.locator('.ts-reverse-hl').first()).toBeVisible();
  await page.click('.ts-playback summary');
  await page.keyboard.press('Escape');
  await expect(page.locator('#ts-mode-static')).toBeHidden();
  await expect(page.locator('.ts-window')).toBeVisible();
});

test('the preview fits the export stage and the footer stays reachable', async ({page}) => {
  await page.goto('/#3');
  await page.click('#artboard-elements [data-el-type=quiz-poll]');
  await exportSelection(page);
  await page.click('#kds-preview-options summary');
  await page.click('[data-preset=wide]');
  for (const [width,height] of [[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440],[960,540]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('#btn-component-export-download')).toBeInViewport({ratio:1});
    await expect.poll(() => page.evaluate(() => {
      const frame = document.querySelector('#kds-exp-prev-iframe')!.getBoundingClientRect();
      const stage = document.querySelector('#kds-exp-prev-stage')!.getBoundingClientRect();
      return frame.width > 0 && frame.top >= stage.top && frame.bottom <= stage.bottom &&
        frame.left >= stage.left && frame.right <= stage.right;
    })).toBe(true);
  }
});

test('File keeps the same commands and restores compact labels across layout changes', async ({page}) => {
  await page.goto('/#1');
  await page.click('#btn-file-menu');
  const menu = page.locator('#file-dropdown');
  await expect(menu.locator('h3')).toHaveText(['Decks','Backup and restore','Share or print']);
  await expect(menu.locator('#file-export-png')).toBeVisible();
  await expect(menu.locator('#file-export-edit-html')).toContainText('editor, components and notes');
  await page.setViewportSize({width:960,height:680});
  await expect(menu.locator('h3')).toHaveCount(0);
  await expect(menu.locator('button[data-export=edit]')).toHaveCount(1);
  await page.setViewportSize({width:1280,height:720});
  await expect(menu.locator('h3')).toHaveCount(3);
  await expect(menu.locator('#file-presenter')).toHaveCount(1);
  await expect(menu.locator('button[data-export=edit]')).toHaveCount(0);
});
