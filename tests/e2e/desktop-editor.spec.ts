import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: {width: 1280, height: 720}, reducedMotion: 'reduce' });

async function start(page: Page, slide = 1) {
  await page.goto('/#' + slide);
  await expect(page.locator('#artboard-elements .el-node').first()).toBeVisible();
}
const panel = (key: string) => '[data-rail-panel="' + key + '"]';
const action = (key: string) => '#sel-pill [data-act="' + key + '"]';

test('all original panels remain reachable and retain search and active section', async ({page}) => {
  await start(page);
  const search = page.locator(panel('blocks') + ' .find');
  await search.fill('quiz');
  for (const keys of [['text','elements','media','flowchart'], ['blocks','components'], ['charts','graphs']]) {
    await page.locator('[data-destination=' + keys[0] + ']').press('Enter');
    for (const key of keys) {
      const button = page.locator('[data-section-key=' + key + ']');
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed','true');
      await expect(page.locator(panel(key))).toBeVisible();
    }
  }
  for (const key of ['theme','templates','layers','vars','help']) {
    const tab = page.locator('.rail-tab[data-rail=' + key + ']');
    await tab.press('Space');
    await expect(tab).toHaveAttribute('aria-expanded','true');
    await expect(page.locator(panel(key))).toBeVisible();
  }
  await page.click('[data-destination=blocks]');
  await expect(page.locator(panel('components'))).toBeVisible();
  await page.click('[data-section-key=blocks]');
  await expect(search).toHaveValue('quiz');
  await expect(page.locator('#btn-undo')).toBeDisabled();
});

test('inserting one heading creates one undo step and leaves reachable controls', async ({page}) => {
  await start(page);
  const elements = page.locator('#artboard-elements .el-node');
  const before = await elements.count();
  await page.click('[data-destination=text]');
  await page.locator('#tx-panel .tx-add').first().press('Enter');
  await expect(elements).toHaveCount(before+1);
  await expect(page.locator('#rail-drawer')).toBeHidden();
  await expect(page.locator('#btn-collapse-rail')).toBeFocused();
  await page.click('#btn-undo');
  await expect(elements).toHaveCount(before);
  await expect(page.locator('#btn-undo')).toBeDisabled();
});

test('Fit, thumbnails and automatic panel changes preserve navigation and undo history', async ({page}) => {
  await start(page);
  const rail = page.locator('#rail-drawer');
  const size = () => page.locator('#artboard').evaluate(el => el.getBoundingClientRect().width);
  for (const [width,height,min] of [[1280,720,817],[1366,768,902]]) {
    await page.setViewportSize({width,height});
    await expect.poll(size).toBeGreaterThanOrEqual(min);
  }
  const before = await size();
  await page.locator('#editor-thumbnails').press('Enter');
  await expect(page.locator('#filmstrip-bar')).toBeHidden();
  await expect.poll(size).toBeGreaterThanOrEqual(before);
  await page.click('#btn-next');
  await expect(page).toHaveURL(/#2$/);
  await page.click('#editor-thumbnails');
  await expect(page.locator('#filmstrip-bar')).toBeVisible();
  await page.setViewportSize({width:960,height:540});
  await expect(rail).toBeHidden();
  await page.locator('#btn-slide-overview').press('Enter');
  await expect(page.locator('#slide-overview-modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:720});
  await expect(rail).toBeVisible();
  await page.click('#btn-collapse-rail');
  await page.setViewportSize({width:960,height:540});
  await expect(page.locator('[data-destination=text]')).toBeHidden();
  await page.setViewportSize({width:1280,height:720});
  await expect(rail).toBeHidden();
  await expect(page.locator('#btn-undo')).toBeDisabled();
});

test('selection menus restore focus and text ranges survive a toolbar resize', async ({page}) => {
  await start(page);
  await page.locator('#artboard-elements [data-el-type=text]').first().click();
  for (const key of ['more','arrange']) {
    const trigger = page.locator(action(key));
    await trigger.press('Enter');
    await expect(page.locator('#selection-options')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await page.click(action('lock'));
  await expect(page.locator(action('lock'))).toHaveText('Unlock');
  await expect(page.locator(action('del'))).toHaveCount(0);
  await page.click(action('lock'));
  await page.click(action('edit'));
  const editable = page.locator('#artboard-elements [contenteditable=true]');
  await expect(editable).toBeFocused();
  const selected = () => page.evaluate(() => getSelection()?.toString());
  const text = await selected();
  expect(text).toBeTruthy();
  await page.setViewportSize({width:1051,height:655});
  await expect(editable).toBeFocused();
  expect(await selected()).toEqual(text);
  await page.keyboard.type('Revised');
  await editable.blur();
  await expect(page.locator('#artboard-elements')).toContainText('Revised');
  await page.click('#btn-undo');
  await expect(page.locator('#artboard-elements')).not.toContainText('Revised');
});

test('compact navigation returns to the correct section after a breakpoint change', async ({page}) => {
  await start(page);
  await page.click('[data-destination=text]');
  await page.setViewportSize({width:1024,height:720});
  await page.click('.rail-tab[data-rail=graphs]');
  await page.setViewportSize({width:1280,height:720});
  await expect(page.locator('[data-section-key=graphs]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator(panel('graphs'))).toBeVisible();
});

test('interactive inspector gives space back and explicit zoom survives resizing', async ({page}) => {
  await start(page,3);
  await page.click('#artboard-elements [data-el-type=quiz-poll]');
  await page.click(action('customize'));
  await expect(page.locator('#right-inspector')).toBeVisible();
  await expect(page.locator('#rail-drawer')).toBeHidden();
  await page.setViewportSize({width:1440,height:900});
  await expect(page.locator('#rail-drawer')).toBeVisible();
  await page.setViewportSize({width:1280,height:720});
  await expect(page.locator('#rail-drawer')).toBeHidden();
  await page.click('#btn-close-right-insp');
  await expect(page.locator('#rail-drawer')).toBeVisible();
  const size = () => page.locator('#artboard').evaluate(el => el.getBoundingClientRect().width);
  const fit = await size();
  await page.click('#zoom-ctl [title="Zoom in"]');
  await page.click('#btn-collapse-rail');
  await expect.poll(size).toBeGreaterThan(fit+1);
  await page.click('#zoom-ctl [title^="Fit"]');
  await expect.poll(size).toBeCloseTo(fit,0);
});

test('long titles and selected text fit the desktop toolbars in forced colors', async ({page}) => {
  await page.emulateMedia({forcedColors:'active'});
  await start(page);
  await page.fill('#deck-title-input','Long presentation name '.repeat(12));
  await page.locator('#artboard-elements [data-el-type=text]').first().click();
  for (const width of [1051,1280,1366,1440,1920,2560]) {
    await page.setViewportSize({width,height:720});
    await expect.poll(() => page.evaluate(() =>
      ['app-header','ctx-toolbar','rail-drawer'].map(id => {
        const el = document.getElementById(id)!;
        return el.scrollWidth - el.clientWidth;
      }))).toEqual([0,0,0]);
    await expect(page.locator('#sel-pill')).toBeInViewport({ratio:1});
    await expect(page.locator('#quick-type #ctx-bold')).toBeVisible();
  }
});

test('advanced formatting follows selection count and the focused control survives overflow', async ({page}) => {
  await start(page);
  await page.locator('#artboard-elements [data-el-type=text]').first().click();
  await page.click('#ctx-more-btn');
  await expect(page.locator('#ctx-multi-align-group')).toBeHidden();
  const coordinate = page.locator('#ctx-geo-group input').first();
  await coordinate.focus();
  await page.setViewportSize({width:2200,height:900});
  await expect(coordinate).toBeFocused();
  await page.setViewportSize({width:1280,height:720});
  await expect(coordinate).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ctx-more-btn')).toBeFocused();
  await page.keyboard.press('Control+a');
  await expect(page.locator(action('group'))).toBeVisible();
  await page.click(action('group'));
  await expect(page.locator(action('ungroup'))).toBeVisible();
  await page.click(action('ungroup'));
  await expect(page.locator(action('ungroup'))).toHaveCount(0);
});

test('component testing, duplicate and delete use the visible selection commands', async ({page}) => {
  await start(page,3);
  const activities = page.locator('#artboard-elements [data-el-type=quiz-poll]');
  await activities.first().click();
  await page.click(action('test'));
  await expect(page.locator(action('test'))).toHaveText('Stop testing');
  await page.click(action('test'));
  await expect(page.locator(action('test'))).toHaveText('Test');
  await page.click(action('dup'));
  await expect(activities).toHaveCount(2);
  await page.click(action('more'));
  await page.click(action('del'));
  await expect(activities).toHaveCount(1);
  await page.click('#btn-undo');
  await expect(activities).toHaveCount(2);
});

test('keyboard hints dismiss with Escape and toolbar focus can move in both directions', async ({page}) => {
  await start(page);
  await page.locator('#btn-mode-toggle').focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#btn-full-view')).toBeFocused();
  await expect(page.locator('#editor-hint')).toContainText('(F)');
  await page.keyboard.press('Escape');
  await expect(page.locator('#editor-hint')).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#btn-mode-toggle')).toBeFocused();
});

test('a new slide accepts formatted headings and charts, and Pan moves the view only', async ({page}) => {
  await start(page);
  const cards = page.locator('#filmstrip-list .film');
  const count = await cards.count();
  await page.click('#btn-quick-add-slide');
  await expect(cards).toHaveCount(count+1);
  await page.click('[data-destination=text]');
  await page.locator('#tx-panel .tx-add').first().click();
  const size = page.locator('#ctx-fs-input');
  const initial = Number(await size.inputValue());
  await page.click('#ctx-fs-inc');
  await expect.poll(async () => Number(await size.inputValue())).toBeGreaterThan(initial);
  const items = page.locator('#artboard-elements .el-node');
  const before = await items.count();
  await page.click('[data-destination=charts]');
  await page.locator('#charts-catalog button').first().click();
  await expect(items).toHaveCount(before+1);
  await page.click('#zoom-ctl button[aria-pressed]');
  const slide = page.locator('#artboard');
  const box = (await slide.boundingBox())!;
  const x = box.x + box.width/2;
  const y = box.y + box.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+32,y+16,{steps:4});
  await page.mouse.up();
  await expect.poll(async () => (await slide.boundingBox())!.x).toBeCloseTo(box.x+32,0);
  await page.click('#btn-undo');
  await expect(items).toHaveCount(before);
});
