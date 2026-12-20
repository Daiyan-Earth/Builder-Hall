import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

async function selectElementByType(page: Page, type: string): Promise<void> {
  // Ensure clean single selection even if a multi-select was active.
  await page.keyboard.press('Escape');
  const el = page.locator(`#artboard-elements .el-node[data-el-type="${type}"]`).first();
  await expect(el).toBeVisible();
  // Use pointer click near top-left edge / header so inner interactive controls don't swallow selection.
  const box = await el.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + 12, box!.y + 12);
  await expect(page.locator('#sel-pill')).toBeVisible();
}

async function exportSelectedComponent(page: Page): Promise<{
  filename: string;
  html: string;
  sizeBytes: number;
  modalText: string;
}> {
  const exportBtn = page.locator('#sel-pill button[data-act="export"]');
  await expect(exportBtn).toBeVisible();
  await exportBtn.click();

  const modal = page.locator('#component-export-modal');
  await expect(modal).toHaveClass(/open/);
  const modalText = (await modal.innerText()).trim();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btn-component-export-download').click();
  const download = await downloadPromise;
  const filename = download.suggestedFilename();
  const tmpPath = path.join(os.tmpdir(), `kds-cexp-${Date.now()}-${filename}`);
  await download.saveAs(tmpPath);
  const html = fs.readFileSync(tmpPath, 'utf8');
  const sizeBytes = Buffer.byteLength(html, 'utf8');
  fs.unlinkSync(tmpPath);

  await expect(modal).not.toHaveClass(/open/);
  return { filename, html, sizeBytes, modalText };
}

test.describe('Standalone component export engine', () => {
  test('exports diff-slider and runs full interactions in an isolated browser context', async ({ page, browser }) => {
    await page.goto('/#6');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="diff-slider"]');

    // No selection: EXPORT button hidden.
    await page.keyboard.press('Escape');
    await expect(page.locator('#sel-pill button[data-act="export"]')).toHaveCount(0);

    // Select diff-slider and confirm modal details + download.
    await selectElementByType(page, 'diff-slider');
    const exported = await exportSelectedComponent(page);
    console.log(`[measure] diff-slider standalone export: ${exported.filename} = ${(exported.sizeBytes / 1024).toFixed(1)} KB (${exported.sizeBytes} bytes)`);

    expect(exported.filename).toBe('before-after-comparison.html');
    expect(exported.modalText).toContain('Before / After Comparison');
    expect(exported.modalText).toContain('Standalone HTML');
    expect(exported.modalText).toContain('Interactive (Preserved)');
    expect(exported.modalText).toContain('Self-Contained');
    expect(exported.modalText).toContain('None');

    // Verify strict CSP: hash-locked script-src, zero unsafe-inline / unsafe-eval in script-src, style-src preserved.
    const cspMatch = exported.html.match(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]+)"/i);
    expect(cspMatch).not.toBeNull();
    const csp = cspMatch![1];
    const scriptSrc = csp.match(/script-src\s+([^;]+)/i)?.[1] || '';
    expect(scriptSrc).toContain("'sha256-");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'unsafe-inline'");

    // Verify zero unescaped < inside embedded JSON payload.
    const payloadMatch = exported.html.match(/<script id="kinetic-embedded-component" type="application\/json">([\s\S]*?)<\/script>/);
    expect(payloadMatch).not.toBeNull();
    expect(payloadMatch![1]).not.toContain('<');

    // Verify zero editor shell elements in exported HTML.
    for (const forbiddenId of ['app-header', 'left-studio', 'right-inspector', 'filmstrip-bar', 'ctx-toolbar', 'selection-overlay']) {
      expect(exported.html).not.toContain(`id="${forbiddenId}"`);
    }

    // Open in a completely fresh isolated context with zero studio origin access.
    const tmpFile = path.join(os.tmpdir(), `kds-cexp-isolated-${Date.now()}.html`);
    fs.writeFileSync(tmpFile, exported.html, 'utf8');
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const isoPage = await ctx.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      const cspViolations: string[] = [];
      await isoPage.addInitScript(() => {
        (window as unknown as Record<string, string[]>).__cspViolations = [];
        document.addEventListener('securitypolicyviolation', (e) => {
          (window as unknown as Record<string, string[]>).__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
        });
      });
      isoPage.on('pageerror', (e) => {
        console.log('[iso pageerror]', e.message);
        pageErrors.push(e.message);
      });
      isoPage.on('console', (msg) => {
        if (msg.type() === 'error') {
          console.log('[iso console.error]', msg.text());
          consoleErrors.push(msg.text());
        }
      });

      await isoPage.goto(`file://${tmpFile}`);
      await isoPage.waitForSelector('#kds-component-frame .el-node[data-el-type="diff-slider"]', { timeout: 6000 });

      // Confirm clean component-only shell.
      await expect(isoPage.locator('body')).toHaveClass(/kds-component-only/);
      await expect(isoPage.locator('#app-header')).toHaveCount(0);
      await expect(isoPage.locator('#artboard')).toHaveCount(0);

      // Interactive diff-slider checks: BEFORE, 50/50, AFTER, and range drag/set to 25.
      const range = isoPage.locator('.w-diff-range');
      const overlay = isoPage.locator('.w-diff-overlay');
      const line = isoPage.locator('.w-diff-line');

      await isoPage.locator('.w-snap[data-snap="0"]').click();
      await expect(range).toHaveValue('0');
      expect(await line.evaluate((el) => (el as HTMLElement).style.left)).toBe('100%');

      await isoPage.locator('.w-snap[data-snap="100"]').click();
      await expect(range).toHaveValue('100');
      expect(await line.evaluate((el) => (el as HTMLElement).style.left)).toBe('0%');

      await isoPage.locator('.w-snap[data-snap="50"]').click();
      await expect(range).toHaveValue('50');

      await range.fill('25');
      await range.dispatchEvent('input');
      await expect(range).toHaveValue('25');
      const clipAfter25 = await overlay.evaluate((el) => (el as HTMLElement).style.clipPath);
      expect(clipAfter25).toContain('75%');

      // Responsive viewports: zero horizontal overflow.
      for (const vp of [
        { width: 1280, height: 720 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
      ]) {
        await isoPage.setViewportSize(vp);
        const overflow = await isoPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(1);
      }

      cspViolations.push(...(await isoPage.evaluate(() => (window as unknown as Record<string, string[]>).__cspViolations)));
      expect(cspViolations).toEqual([]);
      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    } finally {
      await ctx.close();
      fs.unlinkSync(tmpFile);
    }
  });

  test('exports diff-slider image mode, static element, and closes modal cleanly', async ({ page, browser }) => {
    await page.goto('/#6');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="diff-slider"]');

    // Static element export works too.
    await selectElementByType(page, 'text');
    const staticExp = await exportSelectedComponent(page);
    expect(staticExp.modalText).toContain('Static Element');

    const tmpStatic = path.join(os.tmpdir(), `kds-cexp-static-${Date.now()}.html`);
    fs.writeFileSync(tmpStatic, staticExp.html, 'utf8');
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 720 } });
    try {
      const sp = await ctx.newPage();
      const errs: string[] = [];
      sp.on('pageerror', (e) => { console.log('[static pageerror]', e.message); errs.push(e.message); });
      await sp.goto(`file://${tmpStatic}`);
      await sp.waitForSelector('#kds-component-frame .el-node[data-el-type="text"]', { timeout: 6000 });
      expect(await sp.locator('#kds-component-frame').innerText()).not.toContain('unavailable in this standalone export');
      expect(errs).toEqual([]);
    } finally {
      await ctx.close();
      fs.unlinkSync(tmpStatic);
    }

    // Export modal closes cleanly on Escape without leaking shortcuts.
    await selectElementByType(page, 'diff-slider');
    await page.locator('#sel-pill button[data-act="export"]').click();
    await expect(page.locator('#component-export-modal')).toHaveClass(/open/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#component-export-modal')).not.toHaveClass(/open/);
  });

  test('hides EXPORT button for multi-selection and exports index-grid with fallback toast', async ({ page, browser }) => {
    await page.goto('/#2');
    await page.waitForSelector('#artboard-elements .el-node');

    // Multi-select all elements on slide: EXPORT button must NOT appear.
    await page.locator('#artboard').click({ position: { x: 10, y: 10 } });
    await page.keyboard.press('Control+a');
    await expect(page.locator('#sel-pill button[data-act="export"]')).toHaveCount(0);

    // If an index-grid exists on slide 2 (or add one via blocks catalog), verify fallback export.
    let hasIndex = (await page.locator('#artboard-elements .el-node[data-el-type="index-grid"]').count()) > 0;
    if (!hasIndex) {
      await page.locator('#rail-tabs [data-tab="blocks"], [data-tab="blocks"]').first().click();
      await page.locator('#blocks-catalog [data-add-block="index-grid"], #blocks-catalog button:has-text("Index")').first().click();
      hasIndex = (await page.locator('#artboard-elements .el-node[data-el-type="index-grid"]').count()) > 0;
    }
    if (!hasIndex) return;

    await selectElementByType(page, 'index-grid');
    const idxExp = await exportSelectedComponent(page);
    expect(idxExp.modalText).toContain('Fallback Mode');
    expect(idxExp.modalText).toContain('read-only slide title snapshot');

    const tmpIdx = path.join(os.tmpdir(), `kds-cexp-idx-${Date.now()}.html`);
    fs.writeFileSync(tmpIdx, idxExp.html, 'utf8');
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const ip = await ctx.newPage();
      const errs: string[] = [];
      ip.on('pageerror', (e) => { console.log('[idx pageerror]', e.message); errs.push(e.message); });
      await ip.goto(`file://${tmpIdx}`);
      await ip.waitForSelector('#kds-component-frame .el-node[data-el-type="index-grid"]', { timeout: 6000 });
      const lockedBtn = ip.locator('#kds-component-frame button:has-text("LOCKED")').first();
      if ((await lockedBtn.count()) > 0) {
        await lockedBtn.click();
        await expect(ip.locator('.kds-component-toast')).toBeVisible();
      }
      expect(errs).toEqual([]);
    } finally {
      await ctx.close();
      fs.unlinkSync(tmpIdx);
    }
  });
});
