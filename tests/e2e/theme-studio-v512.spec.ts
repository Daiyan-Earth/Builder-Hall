import { expect, test } from '@playwright/test';

const KEY = 'kinetic-deck-custom-themes:v1';

const MIXED_INVALID_PAYLOAD = [
  { name: 'A', id: 'dupe' },
  { name: 'B', id: 'dupe' },
  { id: 'recoverable', tokens: { accent: '#abcdef' } },
];

test.describe('Release 5.1.2 — Theme Storage Integrity', () => {
  test('BUG 1 — mixed invalid payload preserves exact raw storage bytes, blocks mutations, and keeps draft usable', async ({ page }) => {
    const rawSeed = JSON.stringify(MIXED_INVALID_PAYLOAD);
    await page.addInitScript(({ key, raw }) => {
      if (!sessionStorage.getItem('__r512_b1_seeded')) {
        localStorage.setItem(key, raw);
        sessionStorage.setItem('__r512_b1_seeded', '1');
      }
    }, { key: KEY, raw: rawSeed });

    await page.goto('/#1');
    await page.waitForSelector('#artboard');
    await page.locator('.rail-tab[data-rail="theme"]').click();

    // Rail surfaces inline error explaining mutations are paused
    await expect(page.locator('#custom-themes-list [role="alert"]')).toContainText('Original data was left untouched');

    // Raw storage bytes MUST be untouched after load
    const rawAfterLoad = await page.evaluate((key) => localStorage.getItem(key), KEY);
    expect(rawAfterLoad).toBe(rawSeed);

    // Attempting to save from rail must NOT overwrite or drop the invalid/recoverable record
    await page.locator('#custom-theme-name').fill('Attempted Save');
    await page.locator('#btn-save-custom-theme').click();
    await expect(page.locator('#custom-theme-name')).toHaveValue('Attempted Save');
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(rawSeed);

    // Open Theme Studio: draft stays usable, My Themes warns, Save blocked without altering raw bytes
    await page.locator('#btn-open-theme-studio').click();
    await expect(page.locator('#kds-theme-studio-modal.open')).toBeVisible();
    await expect(page.locator('#ts-stage-status')).toContainText('Original data was left untouched');

    await page.locator('#ts-theme-name').fill('My Safe Draft');
    await page.locator('#ts-theme-name').blur();
    await page.locator('#ts-btn-save').click();
    await expect(page.locator('#ts-stage-status')).toContainText('Your draft is still open');
    await expect(page.locator('#ts-theme-name')).toHaveValue('My Safe Draft');
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(rawSeed);

    // My Themes panel also displays alert
    await page.locator('#ts-nav-list button', { hasText: 'My Themes' }).click();
    await expect(page.locator('#ts-inspector-body [role="alert"]')).toContainText('Original data was left untouched');

    // Once storage is repaired to valid JSON, clicking Retry unlocks mutations cleanly
    const validAfter = [{ name: 'A', id: 'dupe' }, { name: 'B', id: 'dupe' }, { name: 'Recoverable', id: 'recoverable', tokens: { accent: '#abcdef' } }];
    await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: KEY, raw: JSON.stringify(validAfter) });
    await page.locator('#ts-saved-themes-list button', { hasText: 'Retry' }).click();
    const repaired = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), KEY);
    expect(repaired).toHaveLength(3);
    expect(new Set(repaired.map((t: any) => t.id)).size).toBe(3);
    expect(repaired[2].tokens.accent).toBe('#abcdef');
  });

  test('BUG 1 — valid legacy duplicates repair once with stable IDs across reload and fail safe on quota error', async ({ page }) => {
    const legacyValid = [
      { name: 'A', id: 'dupe', extra: 'keep-a' },
      { name: 'B', id: 'dupe', extra: 'keep-b' },
      { name: 'Owner', id: 'dupe-copy', extra: 'keep-owner' },
    ];
    const rawSeed = JSON.stringify(legacyValid);

    // Simulate quota failure during initial repair
    await page.addInitScript(({ key, raw }) => {
      if (!sessionStorage.getItem('__r512_q_seeded')) {
        localStorage.setItem(key, raw);
        sessionStorage.setItem('__r512_q_seeded', '1');
      }
      if (!sessionStorage.getItem('__r512_allow_write')) {
        const orig = Storage.prototype.setItem;
        (window as any).__r512OrigSetItem = orig;
        Storage.prototype.setItem = function (k: string, v: string) {
          if (k === key) throw new DOMException('Quota exceeded', 'QuotaExceededError');
          return orig.call(this, k, v);
        };
      }
    }, { key: KEY, raw: rawSeed });

    await page.goto('/#1');
    await page.waitForSelector('#artboard');
    await page.locator('.rail-tab[data-rail="theme"]').click();

    // Uncommitted repair preserves raw bytes and blocks deletes
    await expect(page.locator('#custom-themes-list [role="alert"]')).toContainText('Could not save repaired theme IDs');
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe(rawSeed);
    const delButtons = page.locator('#custom-themes-list button[title="Delete custom theme"]');
    await expect(delButtons).toHaveCount(3);
    await expect(delButtons.first()).toBeDisabled();

    // Restore setItem and click Retry -> commits two-pass repair cleanly
    await page.evaluate(() => {
      sessionStorage.setItem('__r512_allow_write', '1');
      if ((window as any).__r512OrigSetItem) Storage.prototype.setItem = (window as any).__r512OrigSetItem;
    });
    await page.locator('#custom-themes-list button', { hasText: 'Retry' }).click();
    const afterRepairRaw = await page.evaluate((key) => localStorage.getItem(key), KEY);
    const afterRepair = JSON.parse(afterRepairRaw || '[]');
    expect(afterRepair).toHaveLength(3);
    expect(afterRepair[0].id).toBe('dupe');
    expect(afterRepair[2].id).toBe('dupe-copy');
    expect(new Set(afterRepair.map((t: any) => t.id)).size).toBe(3);
    expect(afterRepair.map((t: any) => t.extra)).toEqual(['keep-a', 'keep-b', 'keep-owner']);

    // Reload: IDs and raw payload stay identical
    await page.reload();
    await page.waitForSelector('#artboard');
    const afterReloadRaw = await page.evaluate((key) => localStorage.getItem(key), KEY);
    expect(afterReloadRaw).toBe(afterRepairRaw);
  });

  test('BUG 2 — two tabs: stale delete, reordered delete, and stale save never affect replacement theme', async ({ context }) => {
    const initial = [
      { name: 'A', id: 'id-a', tokens: { accent: '#111111' } },
      { name: 'B', id: 'id-b', tokens: { accent: '#222222' } },
    ];
    const replacedB = [
      { name: 'A', id: 'id-a', tokens: { accent: '#111111' } },
      { name: 'B', id: 'b-replacement', tokens: { accent: '#9933ff' } },
    ];

    const tab1 = await context.newPage();
    const tab2 = await context.newPage();

    await tab1.goto('/#1');
    await tab1.waitForSelector('#artboard');
    await tab1.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: KEY, raw: JSON.stringify(initial) });
    await tab1.reload();
    await tab1.waitForSelector('#artboard');
    await tab1.locator('.rail-tab[data-rail="theme"]').click();

    await expect(tab1.locator('#custom-themes-list button[data-theme-id="id-b"]')).toHaveCount(1);

    // Open Theme Studio in Tab 1 and hold a reference to old B's rail & sidebar delete buttons
    // (simulates clicking right before cross-tab storage event refreshes DOM)
    await tab1.locator('#btn-open-theme-studio').click();
    await expect(tab1.locator('#kds-theme-studio-modal.open')).toBeVisible();
    await tab1.locator('#ts-saved-themes-list button.ts-saved-open[data-saved-id="id-b"]').click();
    await tab1.locator('#ts-theme-name').fill('B Unsaved Draft');
    await tab1.locator('#ts-theme-name').blur();

    // Capture the exact pre-replacement DOM delete button refs inside Tab 1
    await tab1.evaluate(() => {
      (window as any).__oldRailDelBtn = document.querySelector('#custom-themes-list button[data-theme-id="id-b"]');
      (window as any).__oldSidebarDelBtn = document.querySelector('#ts-saved-themes-list button.ts-saved-del[data-saved-id="id-b"]');
    });

    // Tab 2 loads and replaces B with a new ID keeping SAME name ('B') and position (index 1)
    await tab2.goto('/#1');
    await tab2.waitForSelector('#artboard');
    await tab2.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: KEY, raw: JSON.stringify(replacedB) });
    await tab2.reload();
    await tab2.waitForSelector('#artboard');
    await tab2.locator('.rail-tab[data-rail="theme"]').click();
    await expect(tab2.locator('#custom-themes-list button[data-theme-id="b-replacement"]')).toHaveCount(1);

    // 1. Trigger stale click on Tab 1's held old B rail delete button -> rejected, replacement survives!
    await tab1.evaluate(() => { (window as any).__oldRailDelBtn?.click(); });
    await expect(tab1.locator('#studio-toast')).toContainText('changed in another tab');

    // 2. Trigger stale click on Tab 1's held old B Theme Studio sidebar delete button -> rejected, replacement survives!
    await tab1.evaluate(() => { (window as any).__oldSidebarDelBtn?.click(); });
    await expect(tab1.locator('#ts-stage-status')).toContainText('changed in another tab');

    // 3. Click Save in Tab 1 for the stale open draft -> cancelled, draft preserved, replacement untouched!
    await tab1.locator('#ts-btn-save').click();
    await expect(tab1.locator('#ts-stage-status')).toContainText('Your draft is still open for review');
    await expect(tab1.locator('#ts-theme-name')).toHaveValue('B Unsaved Draft');

    // Verify raw storage in BOTH tabs still contains the exact replacement theme
    const rawTab1 = await tab1.evaluate((key) => localStorage.getItem(key), KEY);
    const rawTab2 = await tab2.evaluate((key) => localStorage.getItem(key), KEY);
    expect(rawTab1).toBe(JSON.stringify(replacedB));
    expect(rawTab2).toBe(JSON.stringify(replacedB));

    // Tab 1's refreshed list shows replacement ID b-replacement
    await expect(tab1.locator('#ts-saved-themes-list button.ts-saved-del[data-saved-id="b-replacement"]')).toHaveCount(1);

    // 4. Stale delete after list reorder in Tab 2 -> rejected, both records survive intact
    const reordered = [
      { name: 'B', id: 'b-replacement', tokens: { accent: '#9933ff' } },
      { name: 'A', id: 'id-a', tokens: { accent: '#111111' } },
    ];
    await tab1.locator('#ts-nav-list button', { hasText: 'My Themes' }).click();
    await expect(tab1.locator('#ts-inspector-body button[data-mytheme-del="b-replacement"]')).toHaveCount(1);
    await tab1.evaluate(() => {
      (window as any).__oldMyThemeDelBtn = document.querySelector('#ts-inspector-body button[data-mytheme-del="b-replacement"]');
    });
    await tab2.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: KEY, raw: JSON.stringify(reordered) });
    await tab1.evaluate(() => { (window as any).__oldMyThemeDelBtn?.click(); });
    await expect(tab1.locator('#ts-stage-status')).toContainText('changed in another tab');
    expect(await tab1.evaluate((key) => localStorage.getItem(key), KEY)).toBe(JSON.stringify(reordered));
    expect(await tab2.evaluate((key) => localStorage.getItem(key), KEY)).toBe(JSON.stringify(reordered));

    // 5. Ordinary deletion with a fresh snapshot in Tab 2 succeeds and removes ONLY b-replacement
    await tab2.reload();
    await tab2.waitForSelector('#artboard');
    await tab2.locator('.rail-tab[data-rail="theme"]').click();
    await tab2.locator('#custom-themes-list button[data-theme-id="b-replacement"]').click();
    await expect(tab2.locator('#studio-toast')).toContainText(/removed custom theme/i);
    const afterOrdinaryDel = JSON.parse((await tab1.evaluate((key) => localStorage.getItem(key), KEY)) || '[]');
    expect(afterOrdinaryDel).toHaveLength(1);
    expect(afterOrdinaryDel[0].id).toBe('id-a');

    await tab1.close();
    await tab2.close();
  });
});

test('undo and redo preserve the saved theme identity across New and subsequent saves', async ({ page }) => {
  await page.goto('/');
  await page.locator('.rail-tab[data-rail="theme"]').click();
  await page.locator('#btn-open-theme-studio').click();
  const name = page.locator('#ts-theme-name');
  const save = page.locator('#ts-btn-save');
  const undo = page.locator('#ts-btn-undo');
  const redo = page.locator('#ts-btn-redo');
  const records = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]')
    .map(({id, name}: {id: string, name: string}) => ({id, name})), KEY);
  await name.fill('Original');
  await save.click();
  const [{id}] = await records();
  await page.locator('#ts-btn-overflow').click();
  await page.locator('#ts-btn-new').click();
  await undo.click();
  await expect(name).toHaveValue('Original');
  await redo.click();
  await expect(name).toHaveValue('New Theme');
  await undo.click();
  await name.fill('Renamed');
  await save.click();
  expect(await records()).toEqual([{id, name: 'Renamed'}]);
  await undo.click();
  await expect(name).toHaveValue('Original');
  await save.click();
  expect(await records()).toEqual([{id, name: 'Original'}]);
});

test('undo and redo cannot overwrite another tab’s edit after switching saved themes', async ({context}) => {
  const page = await context.newPage();
  const other = await context.newPage();
  await other.goto('/');
  const initial = [
    {id: 'id-a', name: 'A', tokens: {accent: '#111111'}},
    {id: 'id-b', name: 'B', tokens: {accent: '#222222'}},
  ];
  const write = () => other.evaluate(([key, raw]) => localStorage.setItem(key, raw), [KEY, JSON.stringify(initial)]);
  await write();
  await page.goto('/');
  await page.locator('.rail-tab[data-rail="theme"]').click();
  await page.locator('#btn-open-theme-studio').click();
  await page.locator('.ts-saved-open[data-saved-id="id-a"]').click();
  initial[0].tokens.accent = '#9933ff';
  await write();
  await page.locator('.ts-saved-open[data-saved-id="id-b"]').click();
  await page.locator('#ts-btn-undo').click();
  const name = page.locator('#ts-theme-name');
  await expect(name).toHaveValue('A');
  await name.fill('A renamed');
  await page.locator('#ts-btn-undo').click();
  await page.locator('#ts-btn-redo').click();
  await expect(name).toHaveValue('A renamed');
  await page.locator('#ts-btn-save').click();
  expect(await other.evaluate(key => localStorage.getItem(key), KEY)).toBe(JSON.stringify(initial));
  await expect(page.locator('#ts-stage-status')).toContainText('changed in another tab');
  await expect(name).toHaveValue('A renamed');
});
