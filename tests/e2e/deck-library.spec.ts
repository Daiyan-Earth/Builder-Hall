import { test, expect } from '@playwright/test';

test('deck edits survive a fast switch and backup status follows the saved revision', async ({ page }) => {
  await page.goto('/');
  const title = page.locator('#deck-title-input');
  const decks = page.locator('#btn-deck-library');
  const backup = page.getByTitle('Autosave stays in this browser only. Click to download a backup.');
  await expect(page.locator('#editor-save-state')).toContainText('Saved', { timeout: 30000 });
  await title.fill('Review deck A');
  await decks.click();
  await page.locator('#btn-deck-new-blank').click();
  await expect(title).toHaveValue('Untitled Deck 2');
  await title.fill('Review deck B');
  await title.blur();
  const download = page.waitForEvent('download');
  await backup.click();
  await download;
  await expect(page.locator('#editor-save-state')).toContainText('Backed up');

  await decks.click();
  await page.getByText('Review deck A', { exact: true }).click();
  await expect(title).toHaveValue('Review deck A');
  await expect(page.locator('#editor-save-state')).toHaveAttribute('data-backup-due','true');

  await decks.click();
  await page.getByText('Review deck B', { exact: true }).click();
  await expect(title).toHaveValue('Review deck B');
  await expect(page.locator('#editor-save-state')).toContainText('Backed up');
  await title.fill('Unexported revision');
  await expect(page.locator('#editor-save-state')).toHaveAttribute('data-backup-due','true');
  await page.reload();
  await expect(title).toHaveValue('Unexported revision', { timeout: 30000 });
  await expect(page.locator('#editor-save-state')).toHaveAttribute('data-backup-due','true');
});

test('deleting the active deck stops if the next stored deck is unreadable', async ({ page }) => {
  await page.goto('/');
  const decks = page.locator('#btn-deck-library');
  const title = page.locator('#deck-title-input');
  await expect(page.locator('#editor-save-state'))
    .toContainText('Saved', { timeout: 30000 });
  await decks.click();
  const first = await page.locator('.kds-deck-card.active').getAttribute('data-deck-id');
  await page.locator('#btn-deck-new-blank').click();
  await expect(title).toHaveValue('Untitled Deck 2');
  const key = 'kinetic-deck-studio:v6b:deck:' + first;
  await page.evaluate(async key => {
    localStorage.removeItem(key);
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('kinetic-deck-studio-db');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('decks', 'readwrite');
        tx.objectStore('decks').put('unreadable record', key);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
  }, key);
  await decks.click();
  await page.locator('.kds-deck-card.active [data-dact="delete"]').click();
  await page.locator('#confirm-modal-ok').click();
  await expect(page.getByRole('status').filter({ hasText: /could not delete deck/i })).toBeVisible();
  await expect(page.locator('.kds-deck-card')).toHaveCount(2);
  await page.reload();
  await expect(title).toHaveValue('Untitled Deck 2', { timeout: 30000 });
  await decks.click();
  await expect(page.locator('.kds-deck-card')).toHaveCount(2);
});

test('a full localStorage fallback keeps unsaved edits open and allows a retry', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith(':library-index') && sessionStorage.getItem('simulate-quota')) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      write.call(this, key, value);
    };
  });
  await page.goto('/');
  const status = page.locator('#editor-save-state');
  const title = page.locator('#deck-title-input');
  await expect(status).toContainText('Saved', { timeout: 30000 });
  await page.evaluate(() => sessionStorage.setItem('simulate-quota', '1'));
  await title.fill('Keep these changes');
  await page.locator('#btn-deck-library').click();
  const create = page.locator('#btn-deck-new-blank');
  await create.click();
  await expect(status).toContainText('Save failed');
  await expect(title).toHaveValue('Keep these changes');
  await expect(page.locator('.kds-deck-card')).toHaveCount(1);

  await page.evaluate(() => sessionStorage.removeItem('simulate-quota'));
  await create.click();
  await expect(title).toHaveValue('Untitled Deck 2');
  await expect(status).toContainText('Saved');
  await page.locator('#btn-deck-library').click();
  await page.locator('.kds-deck-title', { hasText: 'Keep these changes' }).click();
  await expect(title).toHaveValue('Keep these changes');
});
