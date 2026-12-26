import { expect, type Page } from '@playwright/test';

export async function openMyComponents(page: Page) {
  if (page.viewportSize()!.width > 1050) {
    await page.click('[data-destination=blocks]');
    await page.click('[data-section-key=components]');
  } else {
    await page.click('.rail-tab[data-rail=components]');
  }
  await expect(page.locator('[data-rail-panel=components]')).toBeVisible();
}

export async function exportSelection(page: Page) {
  if (page.viewportSize()!.width > 1050) await page.click('#sel-pill [data-act=more]');
  await page.click('#sel-pill [data-act=export]');
}
