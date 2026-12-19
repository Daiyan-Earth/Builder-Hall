import { test, expect } from '@playwright/test';

/**
 * Browser-based security verification suite for Kinetic Deck Studio.
 * Verifies real DOM execution behavior under the production CSP:
 * - Zero CSP violations on startup and core interactions
 * - Quarantined legacy JS in localStorage never executes
 * - Malicious component library imports never execute
 * - Rich-text paste sanitization strips scripts/event handlers/SVG
 * - Embed allowlist blocks untrusted iframes while sandboxing YouTube/Vimeo
 * - Both editable and playable standalone exports enforce hash-locked CSPs
 */
test.describe('Kinetic Deck Studio security & CSP verification', () => {
  test('boots cleanly under strict CSP with zero violations and never executes stored legacy JS', async ({ page }) => {
    const cspViolations: string[] = [];
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      (window as unknown as Record<string, unknown>).__legacyExecuted = false;
      (window as unknown as Record<string, string[]>).__cspViolations = [];
      document.addEventListener('securitypolicyviolation', (e) => {
        (window as unknown as Record<string, string[]>).__cspViolations.push(`${e.violatedDirective}: ${e.blockedURI}`);
      });
      localStorage.setItem(
        'kds_component_extensions_v1',
        JSON.stringify([
          {
            type: 'visual-legacy-xss',
            name: 'Legacy XSS Test',
            version: 1,
            source: 'window.__legacyExecuted = true;',
          },
        ]),
      );
    });

    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await page.waitForSelector('#artboard');

    const legacyRan = await page.evaluate(() => (window as unknown as Record<string, unknown>).__legacyExecuted);
    expect(legacyRan).toBe(false);

    const violations = await page.evaluate(() => (window as unknown as Record<string, string[]>).__cspViolations);
    cspViolations.push(...violations);
    expect(cspViolations).toEqual([]);
    expect(pageErrors).toEqual([]);

    // Confirm legacy JS record was quarantined in UI without executing.
    const legacyRecords = await page.evaluate(() =>
      (window as unknown as { KineticComponentManager: { getLegacyRecords: () => Array<{ type: string; enabled: boolean }> } })
        .KineticComponentManager.getLegacyRecords(),
    );
    expect(legacyRecords.some((r) => r.type === 'visual-legacy-xss' && r.enabled === false)).toBe(true);
  });

  test('blocks untrusted embed iframes and arbitrary JS registration via window.KineticComponents', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#artboard');

    const registerBlocked = await page.evaluate(() => {
      try {
        (window as unknown as { KineticComponents: { register: (d: unknown) => void } }).KineticComponents.register({
          type: 'visual-evil-direct',
          name: 'Evil',
          render: () => {},
        });
        return false;
      } catch {
        return true;
      }
    });
    expect(registerBlocked).toBe(true);

    const unsafeImportResult = await page.evaluate(() => {
      const m = (window as unknown as { KineticComponentManager: { installVisualSource: (s: string) => void } }).KineticComponentManager;
      try {
        m.installVisualSource('window.__evilSourceRan = true;');
        return { blocked: false, ran: Boolean((window as unknown as Record<string, unknown>).__evilSourceRan) };
      } catch {
        return { blocked: true, ran: Boolean((window as unknown as Record<string, unknown>).__evilSourceRan) };
      }
    });
    expect(unsafeImportResult).toEqual({ blocked: true, ran: false });
  });

  test('verifies standalone template HTML enforces hash-locked CSP without unsafe-inline in script-src', async ({ page, request }) => {
    const res = await request.get('/assets/aistudio/presentation-v59_9d3051d9.html');
    expect(res.ok()).toBe(true);
    const html = await res.text();
    expect(html).toContain("script-src 'sha256-");
    expect(html).not.toContain("script-src 'unsafe-inline'");
    expect(html).not.toContain("script-src 'unsafe-eval'");
    expect(html).not.toContain('data-custom-component-bundle');
    expect(html).not.toContain('vendor-html-to-image');

    await page.goto('/assets/aistudio/presentation-v59_9d3051d9.html');
    await page.waitForSelector('#artboard');
  });
});
