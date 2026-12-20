import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect, type Browser, type Page } from '@playwright/test';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

interface ExportResult {
  filename: string;
  html: string;
  sizeBytes: number;
  modalText: string;
  displayedSize: string;
}

async function selectElementById(page: Page, id: string): Promise<void> {
  await page.keyboard.press('Escape');
  const el = page.locator(`#artboard-elements .el-node[data-el-id="${id}"]`).first();
  await expect(el).toBeVisible();
  const box = await el.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + Math.min(12, box!.width / 2), box!.y + Math.min(12, box!.height / 2));
  await expect(page.locator('#sel-pill')).toBeVisible();
}

async function selectElementByType(page: Page, type: string): Promise<void> {
  await page.keyboard.press('Escape');
  const el = page.locator(`#artboard-elements .el-node[data-el-type="${type}"]`).first();
  await expect(el).toBeVisible();
  const box = await el.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + Math.min(12, box!.width / 2), box!.y + Math.min(12, box!.height / 2));
  await expect(page.locator('#sel-pill')).toBeVisible();
}

async function openExportModal(page: Page): Promise<string> {
  const exportBtn = page.locator('#sel-pill button[data-act="export"]');
  await expect(exportBtn).toBeVisible();
  await exportBtn.click();
  const modal = page.locator('#component-export-modal');
  await expect(modal).toHaveClass(/open/);
  return (await modal.innerText()).trim();
}

async function waitForMeasuredSize(page: Page): Promise<string> {
  const sizeEl = page.locator('#kds-export-size-val');
  await expect(sizeEl).not.toHaveText('Measuring...', { timeout: 15_000 });
  return (await sizeEl.innerText()).trim();
}

async function exportSelectedComponent(page: Page): Promise<ExportResult> {
  const exportBtn = page.locator('#sel-pill button[data-act="export"]');
  await expect(exportBtn).toBeVisible();
  await exportBtn.click();

  const modal = page.locator('#component-export-modal');
  await expect(modal).toHaveClass(/open/);
  const displayedSize = await waitForMeasuredSize(page);
  const modalText = (await modal.innerText()).trim();

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#btn-component-export-download').click();
  const download = await downloadPromise;
  const filename = download.suggestedFilename();
  const tmpPath = path.join(os.tmpdir(), `kds-cexp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${filename}`);
  await download.saveAs(tmpPath);
  const html = fs.readFileSync(tmpPath, 'utf8');
  const sizeBytes = Buffer.byteLength(html, 'utf8');
  fs.unlinkSync(tmpPath);

  await expect(modal).not.toHaveClass(/open/);
  return { filename, html, sizeBytes, modalText, displayedSize };
}

function assertStrictStandaloneShell(html: string): void {
  const cspMatch = html.match(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]+)"/i);
  expect(cspMatch).not.toBeNull();
  const csp = cspMatch![1];
  const scriptSrc = csp.match(/script-src\s+([^;]+)/i)?.[1] || '';
  expect(scriptSrc).toContain("'sha256-");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  expect(csp).toContain("style-src 'unsafe-inline'");

  const payloadMatch = html.match(/<script id="kinetic-embedded-component" type="application\/json">([\s\S]*?)<\/script>/);
  expect(payloadMatch).not.toBeNull();
  expect(payloadMatch![1]).not.toContain('<');

  for (const forbiddenId of ['app-header', 'left-studio', 'right-inspector', 'filmstrip-bar', 'ctx-toolbar', 'selection-overlay']) {
    expect(html).not.toContain(`id="${forbiddenId}"`);
  }
}

async function withIsolatedExport(
  browser: Browser,
  html: string,
  opts: { hasTouch?: boolean; viewport?: { width: number; height: number }; stubExternalEmbeds?: boolean } = {},
  fn: (page: Page) => Promise<void>,
): Promise<void> {
  const tmpFile = path.join(os.tmpdir(), `kds-cexp-iso-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`);
  fs.writeFileSync(tmpFile, html, 'utf8');
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 },
    hasTouch: opts.hasTouch || false,
  });
  try {
    const isoPage = await ctx.newPage();
    if (opts.stubExternalEmbeds) {
      await isoPage.route('https://www.youtube-nocookie.com/**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Embed Stub</title>' }),
      );
      await isoPage.route('https://player.vimeo.com/**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Embed Stub</title>' }),
      );
    }
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    await isoPage.addInitScript(() => {
      (window as unknown as Record<string, string[]>).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as Record<string, string[]>).__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
    });
    isoPage.on('pageerror', (e) => pageErrors.push(e.message));
    isoPage.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await isoPage.goto(`file://${tmpFile}`);
    await isoPage.waitForSelector('#kds-component-frame .el-node', { timeout: 10_000 });
    await expect(isoPage.locator('body')).toHaveClass(/kds-component-only/);
    await expect(isoPage.locator('#app-header')).toHaveCount(0);
    await expect(isoPage.locator('#artboard')).toHaveCount(0);

    await fn(isoPage);

    const cspViolations = await isoPage.evaluate(() => (window as unknown as Record<string, string[]>).__cspViolations || []);
    expect(cspViolations, 'CSP violations').toEqual([]);
    expect(pageErrors, 'page errors').toEqual([]);
    expect(consoleErrors, 'console errors').toEqual([]);
  } finally {
    await ctx.close();
    fs.unlinkSync(tmpFile);
  }
}

async function assertNoOverflowAcrossViewports(page: Page): Promise<void> {
  for (const vp of [
    { width: 1280, height: 720 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(vp);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
  }
}

function buildSeededDeck() {
  const baseStyle = {
    bg: '#FBF7F0',
    color: '#121212',
    border: '#121212',
    borderWidth: 1.5,
    radius: 12,
    opacity: 1,
    shadow: true,
    fontFamily: 'Space Grotesk',
    fontSize: 14,
    fontWeight: 600,
    padding: 14,
  };
  return {
    title: 'SECRET_R2_DECK',
    theme: { cream: '#FBF7F0', black: '#121212', orange: '#FF5500', soft: '#F2ECE1' },
    vars: { secretGlobal: 'DO_NOT_LEAK', rate: 25, score: 0 },
    mediaLibrary: [
      { id: 'asset_embed', name: 'Demo.png', src: TINY_PNG },
      { id: 'asset_unused', name: 'SecretUnused.png', src: TINY_PNG },
    ],
    slides: [
      {
        id: 's1',
        title: 'Secret Intro',
        bg: '#FBF7F0',
        pattern: 'solid',
        script: 'PRIVATE SPEAKER NOTES',
        elements: [
          {
            id: 'r2-diff-rot',
            type: 'diff-slider',
            x: 40, y: 40, w: 560, h: 300, rot: 4, z: 1, locked: false,
            style: baseStyle,
            data: {
              mode: 'text',
              leftTitle: 'Before',
              leftBody: 'Manual step',
              rightTitle: 'After',
              rightBody: 'Automated step',
              split: 50,
            },
          },
          {
            id: 'r2-diff-img',
            type: 'diff-slider',
            x: 640, y: 40, w: 560, h: 300, rot: 0, z: 2, locked: false,
            style: baseStyle,
            data: { mode: 'image', leftImage: TINY_PNG, rightImage: TINY_PNG, split: 40 },
          },
          {
            id: 'r2-chart',
            type: 'chart-block',
            x: 40, y: 360, w: 560, h: 320, rot: 0, z: 3, locked: false,
            style: baseStyle,
            data: {
              title: 'Engagement Breakdown',
              chartType: 'bar',
              unit: '%',
              showValues: true,
              allowSwitch: true,
              selectedVar: '',
              items: [
                { label: 'Passive', value: '28', note: 'Listening' },
                { label: 'Polls', value: '64', note: 'Checks' },
                { label: 'Lab', value: '94', note: 'Interactive' },
              ],
            },
          },
          {
            id: 'r2-dgraph',
            type: 'data-graph',
            x: 640, y: 360, w: 560, h: 320, rot: 0, z: 4, locked: false,
            style: baseStyle,
            data: {
              title: 'Velocity Curve',
              xLabel: 't',
              yLabel: 'v',
              plot: 'both',
              series: [
                { name: 'Trial A', color: '', colorMode: 'auto', points: [{ x: '0', y: '0' }, { x: '2', y: '4' }, { x: '4', y: '10' }] },
              ],
            },
          },
        ],
      },
      {
        id: 's2',
        title: 'Table & Code',
        bg: '#FBF7F0',
        pattern: 'solid',
        script: '',
        elements: [
          {
            id: 'r2-table',
            type: 'table-block',
            x: 40, y: 40, w: 580, h: 320, rot: 0, z: 1, locked: false,
            style: baseStyle,
            data: {
              title: 'Matrix',
              searchable: true,
              sortable: true,
              columns: ['Format', 'Recall'],
              rows: [
                ['Static Deck', '38%'],
                ['Live Quiz', '79%'],
                ['Hotspot Map', '86%'],
              ],
            },
          },
          {
            id: 'r2-code',
            type: 'code-walk',
            x: 40, y: 380, w: 1180, h: 300, rot: 0, z: 2, locked: false,
            style: baseStyle,
            data: {
              title: 'Demo.java',
              fontSize: 16,
              code: 'class A {\n  int x = 1;\n}\nclass B extends A {\n  int y = 2;\n}',
              steps: '1-3: Base | Declares A.\n4-5: Child | Extends A.',
            },
          },
        ],
      },
      {
        id: 's3',
        title: 'Media Variants',
        bg: '#FBF7F0',
        pattern: 'solid',
        script: '',
        elements: [
          {
            id: 'r2-media-embed-ok',
            type: 'media-block',
            x: 20, y: 20, w: 380, h: 260, rot: 0, z: 1, locked: false,
            style: baseStyle,
            data: { mediaType: 'image', libraryAssetId: 'asset_embed', alt: 'Offline PNG', fit: 'contain' },
          },
          {
            id: 'r2-media-ext',
            type: 'media-block',
            x: 420, y: 20, w: 380, h: 260, rot: 0, z: 2, locked: false,
            style: baseStyle,
            data: { mediaType: 'image', src: 'https://example.com/nonexistent-r2.png', alt: 'External', fit: 'contain' },
          },
          {
            id: 'r2-media-yt',
            type: 'media-block',
            x: 820, y: 20, w: 380, h: 260, rot: 0, z: 3, locked: false,
            style: baseStyle,
            data: { mediaType: 'embed', embedUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'YT Demo' },
          },
          {
            id: 'r2-media-unsupported',
            type: 'media-block',
            x: 20, y: 310, w: 380, h: 260, rot: 0, z: 4, locked: false,
            style: baseStyle,
            data: { mediaType: 'embed', embedUrl: 'https://example.com/app', title: 'Unsupported' },
          },
          {
            id: 'r2-media-missing',
            type: 'media-block',
            x: 420, y: 310, w: 380, h: 260, rot: 0, z: 5, locked: false,
            style: baseStyle,
            data: { mediaType: 'image', libraryAssetId: 'does_not_exist', alt: 'Missing' },
          },
        ],
      },
      {
        id: 's4',
        title: 'Primitives & Custom',
        bg: '#FBF7F0',
        pattern: 'solid',
        script: '',
        elements: [
          { id: 'r2-text', type: 'text', x: 20, y: 20, w: 220, h: 70, rot: 0, z: 1, locked: false, style: baseStyle, data: { text: 'Hello R2' } },
          { id: 'r2-pill', type: 'pill', x: 260, y: 20, w: 160, h: 48, rot: 0, z: 2, locked: false, style: baseStyle, data: { text: 'BADGE' } },
          { id: 'r2-rect', type: 'rect', x: 440, y: 20, w: 120, h: 80, rot: 0, z: 3, locked: false, style: baseStyle, data: {} },
          { id: 'r2-circle', type: 'circle', x: 580, y: 20, w: 80, h: 80, rot: 0, z: 4, locked: false, style: baseStyle, data: {} },
          { id: 'r2-triangle', type: 'triangle', x: 680, y: 20, w: 90, h: 80, rot: 0, z: 5, locked: false, style: baseStyle, data: {} },
          { id: 'r2-divider', type: 'divider', x: 20, y: 120, w: 260, h: 24, rot: 0, z: 6, locked: false, style: baseStyle, data: {} },
          { id: 'r2-shape', type: 'shape', x: 300, y: 120, w: 100, h: 80, rot: 0, z: 7, locked: false, style: baseStyle, data: { kind: 'diamond' } },
          { id: 'r2-anchor-a', type: 'rect', x: 20, y: 220, w: 120, h: 70, rot: 0, z: 8, locked: false, style: baseStyle, data: { text: 'A' } },
          { id: 'r2-anchor-b', type: 'rect', x: 320, y: 240, w: 120, h: 70, rot: 0, z: 9, locked: false, style: baseStyle, data: { text: 'B' } },
          {
            id: 'r2-arrow',
            type: 'arrow',
            x: 140, y: 230, w: 180, h: 50, rot: 0, z: 10, locked: false,
            style: { ...baseStyle, bg: 'transparent', border: '#121212', borderWidth: 3 },
            data: { fromId: 'r2-anchor-a', toId: 'r2-anchor-b', curve: 'straight', pts: { x1: 0, y1: 25, x2: 180, y2: 25 } },
          },
          {
            id: 'r2-declarative',
            type: 'visual-counter-card',
            x: 500, y: 160, w: 380, h: 200, rot: 0, z: 11, locked: false,
            style: baseStyle,
            data: {},
          },
          {
            id: 'r2-legacy-blocked',
            type: 'visual-legacy-js',
            x: 500, y: 390, w: 320, h: 120, rot: 0, z: 12, locked: false,
            style: baseStyle,
            data: {},
          },
          {
            id: 'r2-unknown-blocked',
            type: 'totally-unknown-widget',
            x: 860, y: 390, w: 320, h: 120, rot: 0, z: 13, locked: false,
            style: baseStyle,
            data: {},
          },
        ],
      },
    ],
  };
}

function buildExtensionsSeed() {
  return [
    {
      type: 'visual-counter-card',
      name: 'Counter Card',
      version: 1,
      enabled: true,
      kind: 'declarative',
      schemaVersion: 1,
      installedAt: '2026-01-01T00:00:00.000Z',
      visualModel: {
        name: 'Counter Card',
        type: 'visual-counter-card',
        width: 380,
        height: 200,
        title: 'Counter',
        subtitle: 'Local declarative demo',
        version: 1,
        variables: [{ name: 'count', value: 0 }],
        elements: [
          {
            id: 'lbl_1', type: 'text', x: 24, y: 24, w: 220, h: 48,
            text: 'Count: {{count}}', color: '#121212', bg: '#FBF7F0', border: '#121212',
            fontSize: 22, bold: true, align: 'left', radius: 8, borderWidth: 1,
            placeholder: '', min: 0, max: 100, value: '', bind: 'count', src: '', alt: '', hidden: false,
          },
          {
            id: 'btn_1', type: 'button', x: 24, y: 92, w: 140, h: 44,
            text: '+1', color: '#FFFFFF', bg: '#FF5500', border: '#121212',
            fontSize: 16, bold: true, align: 'center', radius: 8, borderWidth: 2,
            placeholder: '', min: 0, max: 100, value: '', bind: '', src: '', alt: '', hidden: false,
            actions: [{ type: 'increment', variable: 'count', amount: 1, condition: 'always' }],
          },
        ],
      },
    },
    {
      type: 'visual-legacy-js',
      name: 'Legacy JS Widget',
      version: 1,
      enabled: false,
      kind: 'legacy-disabled',
      installedAt: '2026-01-01T00:00:00.000Z',
      quarantineReason: 'Executable JS disabled',
    },
  ];
}

async function seedR2Fixtures(page: Page): Promise<void> {
  const deck = buildSeededDeck();
  const exts = buildExtensionsSeed();
  await page.addInitScript(
    ({ deckJson, extsJson }) => {
      if (!sessionStorage.getItem('__r2_seeded')) {
        localStorage.setItem('kinetic-deck-studio:v6b', deckJson);
        localStorage.setItem('kds_component_extensions_v1', extsJson);
        sessionStorage.setItem('__r2_seeded', '1');
      }
    },
    { deckJson: JSON.stringify(deck), extsJson: JSON.stringify(exts) },
  );
}

test.describe('Release 2 standalone component export suite', () => {
  test('modal breakdown matches exact download bytes, supports Escape + focus return, and hides EXPORT on multi-select', async ({ page }) => {
    await page.goto('/#6');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="diff-slider"]');

    // No selection: hidden.
    await page.keyboard.press('Escape');
    await expect(page.locator('#sel-pill button[data-act="export"]')).toHaveCount(0);

    // Multi-select: hidden.
    await page.locator('#artboard').click({ position: { x: 10, y: 10 } });
    await page.keyboard.press('Control+a');
    await expect(page.locator('#sel-pill button[data-act="export"]')).toHaveCount(0);

    // Escape closes modal & returns focus to EXPORT.
    await selectElementByType(page, 'diff-slider');
    const exportBtn = page.locator('#sel-pill button[data-act="export"]');
    await openExportModal(page);
    await waitForMeasuredSize(page);
    const bd = await page.locator('#kds-export-breakdown').innerText();
    expect(bd).toContain('Engine');
    expect(bd).toContain('Fonts');
    expect(bd).toContain('CSS');
    expect(bd).toContain('Payload');
    expect(bd).toContain('Shell/CSP');
    await page.keyboard.press('Escape');
    await expect(page.locator('#component-export-modal')).not.toHaveClass(/open/);
    await expect(exportBtn).toBeFocused();

    // Exact cached byte count matches downloaded file length.
    const exp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(exp.html);
    expect(exp.modalText).toContain('Preserved');
    expect(exp.filename).toBe('before-after-comparison.html');
    const expectedDisplay = exp.sizeBytes >= 1024 * 1024
      ? `${(exp.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
      : `${(exp.sizeBytes / 1024).toFixed(1)} KB`;
    expect(exp.displayedSize).toBe(expectedDisplay);
    console.log(`[benchmark] diff-slider (text) = ${exp.sizeBytes} bytes (${expectedDisplay})`);
  });

  test('demo deck slides 2–4: index-grid, quiz-poll, slider-calc, hotspot-reveal, flip-card', async ({ page, browser }) => {
    // Slide 2: index-grid
    await page.goto('/#2');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="index-grid"]');
    await selectElementByType(page, 'index-grid');
    const idxExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(idxExp.html);
    expect(idxExp.modalText).toContain('Fallback');
    await withIsolatedExport(browser, idxExp.html, {}, async (ip) => {
      const lockedBtn = ip.locator('#kds-component-frame button:has-text("LOCKED")').first();
      await expect(lockedBtn).toBeVisible();
      await lockedBtn.click();
      await expect(ip.locator('.kds-component-toast')).toBeVisible();
    });

    // Slide 3: quiz-poll + slider-calc
    await page.goto('/#3');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="quiz-poll"]');
    await selectElementByType(page, 'quiz-poll');
    const qpExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(qpExp.html);
    expect(qpExp.modalText).toContain('Localized');
    await withIsolatedExport(browser, qpExp.html, {}, async (ip) => {
      await ip.locator('.w-qp-opt').first().click();
      await expect(ip.locator('#kds-component-frame')).toContainText('TRY AGAIN');
      // 3 consecutive Resets restore initial unpicked state cleanly.
      for (let i = 0; i < 3; i++) {
        await ip.evaluate(() => (window as unknown as { __kdsStandaloneReset: () => void }).__kdsStandaloneReset());
        await expect(ip.locator('#kds-component-frame')).not.toContainText('TRY AGAIN');
        await expect(ip.locator('#kds-component-frame')).toContainText('Select an answer to check immediately.');
      }
      await ip.locator('.w-qp-opt').nth(1).click();
      await expect(ip.locator('#kds-component-frame')).toContainText('CORRECT');
    });

    await selectElementByType(page, 'slider-calc');
    const scExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(scExp.html);
    expect(scExp.modalText).toContain('Localized');
    // Payload initialVars must be a plain object (never array / no numeric keys).
    const scPayload = JSON.parse(
      scExp.html.match(/<script id="kinetic-embedded-component" type="application\/json">([\s\S]*?)<\/script>/)![1].replace(/\\u003c/gi, '<'),
    );
    expect(Array.isArray(scPayload.initialVars)).toBe(false);
    expect(Object.keys(scPayload.initialVars).some((k) => /^\d+$/.test(k))).toBe(false);
    await withIsolatedExport(browser, scExp.html, {}, async (ip) => {
      const range = ip.locator('.w-sc-range').first();
      const before = await ip.locator('.w-sc-result').innerText();
      const maxVal = (await range.getAttribute('max')) || '100';
      await range.fill(maxVal);
      await range.dispatchEvent('input');
      const after = await ip.locator('.w-sc-result').innerText();
      expect(after).not.toBe(before);
      await ip.locator('#kds-component-reset').click();
      await expect(ip.locator('.w-sc-result')).toHaveText(before);
    });

    // Slide 4: hotspot-reveal + flip-card
    await page.goto('/#4');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="hotspot-reveal"]');
    await selectElementByType(page, 'hotspot-reveal');
    const hsExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(hsExp.html);
    expect(hsExp.modalText).toContain('Preserved');
    await withIsolatedExport(browser, hsExp.html, {}, async (ip) => {
      const pins = ip.locator('.w-hs-pin');
      expect(await pins.count()).toBeGreaterThan(1);
      await pins.nth(1).click();
      await ip.locator('.w-hs-next').click();
      await ip.locator('.w-hs-prev').click();
    });

    await selectElementByType(page, 'flip-card');
    const fcExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(fcExp.html);
    expect(fcExp.modalText).toContain('Preserved');
    await withIsolatedExport(browser, fcExp.html, {}, async (ip) => {
      const inner = ip.locator('.w-flip-inner');
      await expect(inner).not.toHaveClass(/is-flipped/);
      await ip.locator('.w-flip-btn').click();
      await expect(inner).toHaveClass(/is-flipped/);
      await ip.locator('#kds-component-reset').click();
      await expect(inner).not.toHaveClass(/is-flipped/);
    });
  });

  test('demo deck slides 5–10: drag-match, timeline-stepper, diff-slider, tabbed-view, graph-plot, network-graph', async ({ page, browser }) => {
    // Slide 5: drag-match + timeline-stepper
    await page.goto('/#5');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="drag-match"]');
    await selectElementByType(page, 'drag-match');
    const dmExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(dmExp.html);
    expect(dmExp.modalText).toContain('Localized');
    await withIsolatedExport(browser, dmExp.html, {}, async (ip) => {
      await ip.locator('.w-dm-left').first().click();
      await ip.locator('[data-tidx]').first().click();
      await ip.locator('.w-dm-check').click();
      await ip.locator('#kds-component-reset').click();
    });

    await selectElementByType(page, 'timeline-stepper');
    const tsExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(tsExp.html);
    expect(tsExp.modalText).toContain('Preserved');
    await withIsolatedExport(browser, tsExp.html, {}, async (ip) => {
      await ip.locator('.w-ts-next').click();
      await ip.locator('.w-ts-play').click(); // start autoplay timer
      for (let i = 0; i < 3; i++) {
        await ip.evaluate(() => (window as unknown as { __kdsStandaloneReset: () => void }).__kdsStandaloneReset());
      }
      // Step 0 should remain active (autoplay timer cleaned up cleanly).
      await ip.waitForTimeout(300);
      await expect(ip.locator('.w-ts-node').first()).toHaveClass(/border-orange/);
    });

    // Slide 6: diff-slider (touch + desktop Reset + viewports) + tabbed-view
    await page.goto('/#6');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="diff-slider"]');
    await selectElementByType(page, 'diff-slider');
    const dsExp = await exportSelectedComponent(page);
    await withIsolatedExport(browser, dsExp.html, { hasTouch: true, viewport: { width: 390, height: 844 } }, async (ip) => {
      const resetBtn = ip.locator('#kds-component-reset');
      await expect(resetBtn).toHaveAttribute('aria-label', /reset/i);
      const opacity = await resetBtn.evaluate((el) => Number(getComputedStyle(el).opacity));
      expect(opacity).toBeGreaterThan(0.2);
      await assertNoOverflowAcrossViewports(ip);
    });
    await withIsolatedExport(browser, dsExp.html, {}, async (ip) => {
      const range = ip.locator('.w-diff-range');
      await ip.locator('.w-snap[data-snap="0"]').click();
      await expect(range).toHaveValue('0');
      await range.fill('25');
      await range.dispatchEvent('input');
      await expect(range).toHaveValue('25');
      for (let i = 0; i < 3; i++) {
        await ip.locator('#kds-component-reset').click({ force: true });
      }
      await expect(range).toHaveValue('50');
    });

    await selectElementByType(page, 'tabbed-view');
    const tvExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(tvExp.html);
    expect(tvExp.modalText).toContain('Preserved');
    await withIsolatedExport(browser, tvExp.html, {}, async (ip) => {
      const tabs = ip.locator('.w-tv-tab');
      expect(await tabs.count()).toBeGreaterThan(1);
      await tabs.nth(1).click();
      await expect(tabs.nth(1)).toHaveClass(/bg-obsidian/);
      await ip.locator('#kds-component-reset').click();
      await expect(tabs.first()).toHaveClass(/bg-obsidian/);
    });

    // Slide 10: graph-plot + network-graph
    await page.goto('/#10');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="graph-plot"]');
    await selectElementByType(page, 'graph-plot');
    const gpExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(gpExp.html);
    expect(gpExp.modalText).toContain('Localized');
    console.log(`[benchmark] graph-plot = ${gpExp.sizeBytes} bytes (${gpExp.displayedSize})`);
    await withIsolatedExport(browser, gpExp.html, {}, async (ip) => {
      const slider = ip.locator('.w-gp-slider').first();
      if ((await slider.count()) > 0) {
        await slider.fill('3');
        await slider.dispatchEvent('input');
      }
      await ip.locator('.w-gp-tan').click();
      await ip.locator('.w-gp-zoom').first().click();
      for (let i = 0; i < 3; i++) {
        await ip.evaluate(() => (window as unknown as { __kdsStandaloneReset: () => void }).__kdsStandaloneReset());
      }
    });

    await selectElementByType(page, 'network-graph');
    const nwExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(nwExp.html);
    expect(nwExp.modalText).toContain('Localized');
    await withIsolatedExport(browser, nwExp.html, {}, async (ip) => {
      await expect(ip.locator('.w-nw-svg')).toBeVisible();
      const modeBtns = ip.locator('.w-nw-mode');
      if ((await modeBtns.count()) > 1) await modeBtns.nth(1).click();
      await ip.locator('.w-nw-reset').click();
    });
  });

  test('seeded slides 1–2: rotated & embedded PNG diff-slider, chart-block, data-graph, table-block, code-walk', async ({ page, browser }) => {
    await seedR2Fixtures(page);
    // Slide 1
    await page.goto('/#1');
    await page.waitForSelector('#artboard-elements .el-node[data-el-id="r2-diff-rot"]');
    await selectElementById(page, 'r2-diff-rot');
    const rotExp = await exportSelectedComponent(page);
    expect(rotExp.html).not.toContain('SECRET_R2_DECK');
    expect(rotExp.html).not.toContain('DO_NOT_LEAK');
    expect(rotExp.html).not.toContain('PRIVATE SPEAKER NOTES');
    expect(rotExp.html).not.toContain('asset_unused');
    await withIsolatedExport(browser, rotExp.html, {}, async (ip) => {
      const transform = await ip.locator('#kds-component-frame .el-node').evaluate((el) => (el as HTMLElement).style.transform);
      expect(transform).toContain('4deg');
    });

    await selectElementById(page, 'r2-diff-img');
    const imgDiffExp = await exportSelectedComponent(page);
    expect(imgDiffExp.modalText).toContain('Embedded');
    expect(imgDiffExp.modalText).toContain('1 embedded · 0 external');
    console.log(`[benchmark] diff-slider (embedded PNG x2) = ${imgDiffExp.sizeBytes} bytes (${imgDiffExp.displayedSize})`);

    await selectElementById(page, 'r2-chart');
    const chExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(chExp.html);
    await withIsolatedExport(browser, chExp.html, {}, async (ip) => {
      const modes = ip.locator('.w-ch-mode');
      expect(await modes.count()).toBeGreaterThan(1);
      await modes.nth(1).click();
      await ip.locator('.w-ch-pt').first().click();
      await ip.locator('#kds-component-reset').click();
    });

    await selectElementById(page, 'r2-dgraph');
    const dgExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(dgExp.html);
    await withIsolatedExport(browser, dgExp.html, {}, async (ip) => {
      await expect(ip.locator('.w-dg-pt').first()).toBeVisible();
      await ip.locator('.w-dg-pt').first().click();
    });

    // Slide 2
    await page.goto('/#2');
    await page.waitForSelector('#artboard-elements .el-node[data-el-id="r2-table"]');
    await selectElementById(page, 'r2-table');
    const tblExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(tblExp.html);
    await withIsolatedExport(browser, tblExp.html, {}, async (ip) => {
      const search = ip.locator('.w-tbl-search');
      await search.fill('Quiz');
      await search.dispatchEvent('input');
      await expect(ip.locator('.w-tbl-row')).toHaveCount(1);
      await ip.locator('#kds-component-reset').click();
      await expect(ip.locator('.w-tbl-row')).toHaveCount(3);
    });

    await selectElementById(page, 'r2-code');
    const cwExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(cwExp.html);
    await withIsolatedExport(browser, cwExp.html, {}, async (ip) => {
      await ip.locator('[data-cw-go]').nth(1).click();
      await expect(ip.locator('[data-cw-go]').nth(1)).toHaveAttribute('aria-pressed', 'true');
      // 3 consecutive Resets ensure keyboard listener does not double-fire.
      for (let i = 0; i < 3; i++) {
        await ip.evaluate(() => (window as unknown as { __kdsStandaloneReset: () => void }).__kdsStandaloneReset());
      }
      await ip.keyboard.press('ArrowRight');
      await expect(ip.locator('[data-cw-go]').nth(1)).toHaveAttribute('aria-pressed', 'true');
      await expect(ip.locator('[data-cw-copy]')).toBeVisible();
    });
  });

  test('seeded slide 3: media variants (embedded, external, YouTube sandbox, unsupported, missing)', async ({ page, browser }) => {
    await seedR2Fixtures(page);
    // Slide 3: media variants
    await page.goto('/#3');
    await page.waitForSelector('#artboard-elements .el-node[data-el-id="r2-media-embed-ok"]');
    await selectElementById(page, 'r2-media-embed-ok');
    const mOk = await exportSelectedComponent(page);
    expect(mOk.modalText).toContain('Preserved');
    expect(mOk.modalText).toContain('Embedded');

    await selectElementById(page, 'r2-media-ext');
    const mExt = await exportSelectedComponent(page);
    expect(mExt.modalText).toContain('Partial');
    expect(mExt.modalText).toContain('External');

    await selectElementById(page, 'r2-media-yt');
    const mYt = await exportSelectedComponent(page);
    expect(mYt.modalText).toContain('Partial');
    expect(mYt.modalText).toContain('Embeds an external YouTube player');
    await withIsolatedExport(browser, mYt.html, { stubExternalEmbeds: true }, async (ip) => {
      const iframe = ip.locator('#kds-component-frame iframe');
      await expect(iframe).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
      const sandbox = await iframe.getAttribute('sandbox');
      expect(sandbox).toContain('allow-scripts');
      expect(sandbox).toContain('allow-presentation');
      expect(sandbox).not.toContain('allow-same-origin');
    });

    await selectElementById(page, 'r2-media-unsupported');
    const mUnsup = await exportSelectedComponent(page);
    expect(mUnsup.modalText).toContain('Partial');
    await withIsolatedExport(browser, mUnsup.html, {}, async (ip) => {
      await expect(ip.locator('#kds-component-frame a[href^="https://example.com/app"]')).toBeVisible();
    });

    await selectElementById(page, 'r2-media-missing');
    const mMiss = await exportSelectedComponent(page);
    expect(mMiss.modalText).toContain('Partial');
    expect(mMiss.modalText).toContain('Missing');
  });

  test('seeded slide 4: 8 static primitives + baked arrow, declarative custom, blocked defense-in-depth', async ({ page, browser }) => {
    await seedR2Fixtures(page);
    await page.goto('/#4');
    await page.waitForSelector('#artboard-elements .el-node[data-el-id="r2-text"]');
    for (const id of ['r2-text', 'r2-pill', 'r2-rect', 'r2-circle', 'r2-triangle', 'r2-divider', 'r2-shape']) {
      await selectElementById(page, id);
      const exp = await exportSelectedComponent(page);
      assertStrictStandaloneShell(exp.html);
      expect(exp.modalText).toContain('Preserved');
      if (id === 'r2-text') console.log(`[benchmark] text = ${exp.sizeBytes} bytes (${exp.displayedSize})`);
    }

    await page.keyboard.press('Escape');
    const arrowNode = page.locator('#artboard-elements .el-node[data-el-id="r2-arrow"]').first();
    await expect(arrowNode).toBeVisible();
    const arrowBox = await arrowNode.boundingBox();
    expect(arrowBox).not.toBeNull();
    await page.mouse.click(arrowBox!.x + arrowBox!.width / 2, arrowBox!.y + arrowBox!.height / 2);
    await expect(arrowNode).toHaveClass(/is-selected/);
    await expect(page.locator('#sel-pill')).toBeVisible();
    const arrExp = await exportSelectedComponent(page);
    expect(arrExp.html).not.toContain('r2-anchor-a');
    expect(arrExp.html).not.toContain('r2-anchor-b');
    expect(arrExp.modalText).toContain('Connector endpoints were baked');
    await withIsolatedExport(browser, arrExp.html, {}, async (ip) => {
      await expect(ip.locator('#kds-component-frame .el-node[data-el-type="arrow"] svg')).toBeVisible();
    });

    // Custom declarative component
    await selectElementById(page, 'r2-declarative');
    const decExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(decExp.html);
    expect(decExp.modalText).toContain('Preserved');
    console.log(`[benchmark] declarative (visual-counter-card) = ${decExp.sizeBytes} bytes (${decExp.displayedSize})`);
    await withIsolatedExport(browser, decExp.html, {}, async (ip) => {
      await expect(ip.locator('#kds-component-frame')).toContainText('Count: 0');
      await ip.locator('#kds-component-frame button:has-text("+1")').click();
      await expect(ip.locator('#kds-component-frame')).toContainText('Count: 1');
      await ip.locator('#kds-component-reset').click();
      await expect(ip.locator('#kds-component-frame')).toContainText('Count: 0');
    });

    // Blocked defense-in-depth: normalizeDeck() drops quarantined legacy JS and unknown types before rendering
    await expect(page.locator('#artboard-elements .el-node[data-el-id="r2-legacy-blocked"]')).toHaveCount(0);
    await expect(page.locator('#artboard-elements .el-node[data-el-id="r2-unknown-blocked"]')).toHaveCount(0);
    const quarantinedTypes = await page.evaluate(() => {
      const mgr = (window as unknown as {
        KineticComponentManager?: { getLegacyRecords?: () => Array<{ type?: string }> };
      }).KineticComponentManager;
      return (mgr?.getLegacyRecords?.() || []).map((r) => r.type);
    });
    expect(quarantinedTypes).toContain('visual-legacy-js');
    expect(quarantinedTypes).not.toContain('visual-counter-card');
  });

  test('tampered standalone HTML exceeding 3.5 MB combined decoded asset cap fails closed in browser', async ({ page, browser }) => {
    await page.goto('/#4');
    await page.waitForSelector('#artboard-elements .el-node[data-el-type="hotspot-reveal"]');
    await selectElementByType(page, 'hotspot-reveal');
    const hsExp = await exportSelectedComponent(page);
    assertStrictStandaloneShell(hsExp.html);

    // Craft 3 individually valid 1.25 MB PNGs (3.75 MB decoded > 3.50 MB cap, ~5.0 MB JSON < 5.50 MB cap).
    const mk = (byte: number) => `data:image/png;base64,${Buffer.alloc(1_250_000, byte).toString('base64')}`;
    const tamperedHtml = hsExp.html.replace(
      /(<script id="kinetic-embedded-component" type="application\/json">)([\s\S]*?)(<\/script>)/,
      (_, open, rawJson, close) => {
        const parsed = JSON.parse(rawJson.replace(/\\u003c/gi, '<'));
        parsed.element.data = {
          ...(parsed.element.data || {}),
          imageUrl: mk(0x51),
          leftImage: mk(0x52),
          rightImage: mk(0x53),
          assetDecodedBytes: 1, // deceptive metadata must be ignored
        };
        return `${open}${JSON.stringify(parsed).replace(/</g, '\\u003c')}${close}`;
      },
    );

    const tmpFile = path.join(os.tmpdir(), `kds-cexp-tampered-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.html`);
    fs.writeFileSync(tmpFile, tamperedHtml, 'utf8');
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    try {
      const isoPage = await ctx.newPage();
      const pageErrors: string[] = [];
      isoPage.on('pageerror', (e) => pageErrors.push(e.message));
      await isoPage.goto(`file://${tmpFile}`);
      const alert = isoPage.locator('#kds-component-frame [role="alert"]');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('did not pass safety checks');
      await expect(isoPage.locator('#kds-component-frame .el-node')).toHaveCount(0);
      await expect(isoPage.locator('#kds-component-reset')).toBeHidden();
      expect(pageErrors).toEqual([]);
    } finally {
      await ctx.close();
      fs.unlinkSync(tmpFile);
    }
  });

  test('blocks unverified interactive component in export modal with clear explanation and disabled download', async ({ page }) => {
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));

    await page.goto('/#1');
    await page.waitForSelector('#artboard-elements .el-node');

    // Register a built-in legacy type ('code-spotlight') as interactive without any COMPONENT_EXPORT_COMPAT entry.
    // This uses the public KineticComponents API (no production bypass or test-only code path).
    await page.evaluate(() => {
      const api = (window as unknown as {
        KineticComponents?: {
          register: (def: Record<string, unknown>, opts?: Record<string, unknown>) => unknown;
          add: (type: string, overrides?: Record<string, unknown>) => string;
        };
      }).KineticComponents;
      if (!api) throw new Error('KineticComponents API unavailable');
      api.register(
        {
          type: 'code-spotlight',
          name: 'Unverified Interactive Widget',
          description: 'Registered interactive type lacking export compatibility entry',
          category: 'interactive',
          version: 1,
          width: 420,
          height: 220,
          defaultData: () => ({ label: 'Unverified Widget' }),
          render: (_el: unknown, host: HTMLElement) => {
            host.textContent = 'Unverified Interactive Widget';
            host.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-weight:700;';
          },
        },
        { replace: true },
      );
      api.add('code-spotlight', { x: 80, y: 80, w: 420, h: 220 });
    });

    await selectElementByType(page, 'code-spotlight');
    const modalText = await openExportModal(page);

    const modal = page.locator('#component-export-modal');
    await expect(modal.locator('.kds-export-badge')).toHaveText('Blocked');
    await expect(modal.locator('.kds-export-badge')).toHaveClass(/blocked/);
    await expect(modal.locator('#kds-export-size-val')).toHaveText('Blocked');
    expect(modalText).toMatch(/does not have an explicit standalone export compatibility entry/i);

    const dlBtn = modal.locator('#btn-component-export-download');
    await expect(dlBtn).toBeDisabled();
    await expect(dlBtn).toHaveAttribute('aria-disabled', 'true');
    await expect(dlBtn).toHaveText('Export Blocked');
    expect(downloads).toEqual([]);
  });

  test('blocks component exceeding 3.5 MB combined decoded asset cap in export modal with disabled download', async ({ page }) => {
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));

    await page.goto('/#4');
    await page.waitForSelector('#artboard-elements .el-node');

    // Create 3 distinct valid PNGs of 1.20 MB decoded each (3.60 MB > 3.50 MB combined cap, each <= 1.50 MB per-image cap).
    const imgA = `data:image/png;base64,${Buffer.alloc(1_200_000, 0x31).toString('base64')}`;
    const imgB = `data:image/png;base64,${Buffer.alloc(1_200_000, 0x32).toString('base64')}`;
    const imgC = `data:image/png;base64,${Buffer.alloc(1_200_000, 0x33).toString('base64')}`;

    const createdId = await page.evaluate(
      ({ a, b, c }) => {
        const api = (window as unknown as {
          KineticComponents?: {
            add: (type: string, overrides?: Record<string, unknown>) => string;
          };
        }).KineticComponents;
        if (!api) throw new Error('KineticComponents API unavailable');
        return api.add('hotspot-reveal', {
          x: 80,
          y: 80,
          w: 480,
          h: 300,
          data: { imageUrl: a, leftImage: b, rightImage: c },
        });
      },
      { a: imgA, b: imgB, c: imgC },
    );

    await selectElementById(page, createdId);
    const modalText = await openExportModal(page);

    const modal = page.locator('#component-export-modal');
    await expect(modal.locator('.kds-export-badge')).toHaveText('Blocked');
    await expect(modal.locator('.kds-export-badge')).toHaveClass(/blocked/);
    await expect(modal.locator('#kds-export-size-val')).toHaveText('Blocked');
    expect(modalText).toMatch(/combined embedded images/i);
    expect(modalText).toMatch(/3\.50 MB/i);

    const dlBtn = modal.locator('#btn-component-export-download');
    await expect(dlBtn).toBeDisabled();
    await expect(dlBtn).toHaveAttribute('aria-disabled', 'true');
    await expect(dlBtn).toHaveText('Export Blocked');
    expect(downloads).toEqual([]);
  });
});
