import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  DECLARATIVE_LIBRARY_FORMAT,
  DECLARATIVE_LIBRARY_VERSION,
  DECLARATIVE_LIMITS,
  DECLARATIVE_SCHEMA_VERSION,
  LEGACY_LIBRARY_FORMAT,
  buildDeclarativeFields,
  evaluateDeclarativeAction,
  quarantineLegacyRecord,
  tryRecoverLegacyVisualModel,
  validateComponentLibraryImport,
  validateDeclarativeRecord,
  validateDeclarativeVisualModel,
} from './declarativeComponents.ts';
import {
  classifyEmbedUrl,
  embedSandbox,
  safeImgSrc,
  sanitizeRichHtml,
  sanitizeSafeColor,
  sanitizeSafeCssFilter,
  sanitizeSafeHref,
  sanitizeSafeObjectPos,
  toEmbedUrl,
} from './sanitize.ts';
import { buildExportCsp, sha256Base64 } from './exportStandalone.ts';
import type { VisualPart } from './visualBuilder.ts';

function validModel(overrides: Record<string, unknown> = {}) {
  const elements: VisualPart[] = [
      {
        id: 'lbl_1',
        type: 'text',
        x: 40,
        y: 40,
        w: 240,
        h: 60,
        text: 'Score: {{score}}',
        color: '#121212',
        bg: '#FBF7F0',
        border: '#121212',
        colorRole: 'ink',
        bgRole: 'surface',
        borderRole: 'border',
        fontSize: 24,
        bold: true,
        align: 'left',
        radius: 8,
        borderWidth: 2,
        placeholder: '',
        min: 0,
        max: 100,
        value: '',
        bind: 'score',
        src: '',
        alt: '',
        hidden: false,
      },
      {
        id: 'btn_1',
        type: 'button',
        x: 40,
        y: 120,
        w: 180,
        h: 48,
        text: 'Add point',
        color: '#FFFFFF',
        bg: '#FF5500',
        border: '#121212',
        fontSize: 16,
        bold: true,
        align: 'center',
        radius: 8,
        borderWidth: 2,
        placeholder: '',
        min: 0,
        max: 100,
        value: '',
        bind: '',
        src: '',
        alt: '',
        hidden: false,
        actions: [{ type: 'increment', variable: 'score', amount: 1, condition: 'always' }],
      },
  ];
  return {
    name: 'Score Card',
    type: 'visual-score-card',
    width: 800,
    height: 450,
    title: 'Scoreboard',
    subtitle: 'Interactive demo',
    version: 1,
    variables: [{ name: 'score', value: 0 }],
    elements,
    ...overrides,
  };
}

describe('strict declarative component validation', () => {
  it('accepts a valid declarative visual model and builds inspector fields', () => {
    const res = validateDeclarativeVisualModel(validModel(), { requireType: true });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.value.type, 'visual-score-card');
    const fields = buildDeclarativeFields(res.value);
    assert.ok(fields.some(f => f.overrideKey === 'variable:score:value'));
    assert.ok(fields.some(f => f.overrideKey === 'part:btn_1:text'));
  });

  it('rejects unknown properties (additionalProperties: false)', () => {
    const badModel = validModel({ injectedScript: 'alert(1)' });
    const r1 = validateDeclarativeVisualModel(badModel, { requireType: true });
    assert.equal(r1.ok, false);
    if (!r1.ok) assert.match(r1.error, /Unknown property/);

    const m = validModel();
    (m.elements[0] as unknown as Record<string, unknown>).onclick = 'alert(1)';
    const r2 = validateDeclarativeVisualModel(m, { requireType: true });
    assert.equal(r2.ok, false);
    if (!r2.ok) assert.match(r2.error, /Unknown property/);

    const badRec = {
      type: 'visual-score-card',
      name: 'Score Card',
      version: 1,
      enabled: true,
      kind: 'declarative',
      schemaVersion: DECLARATIVE_SCHEMA_VERSION,
      installedAt: '2026-01-01T00:00:00.000Z',
      visualModel: validModel(),
      source: 'alert(1)',
    };
    assert.equal(validateDeclarativeRecord(badRec).ok, false);
  });

  it('rejects prototype-pollution keys including JSON-parsed own __proto__', () => {
    const withProto = JSON.parse(
      '{"name":"Evil","type":"visual-evil","width":800,"height":450,"title":"","subtitle":"","variables":[],"elements":[],"__proto__":{"polluted":true}}',
    );
    const res = validateDeclarativeVisualModel(withProto, { requireType: true });
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /Unsafe property/);
    assert.equal(({} as Record<string, unknown>).polluted, undefined);

    const withConstructor = validModel({
      variables: [{ name: 'constructor', value: 'boom' }],
    });
    assert.equal(validateDeclarativeVisualModel(withConstructor, { requireType: true }).ok, false);

    const withProtoVar = validModel({
      variables: [{ name: 'prototype', value: 'boom' }],
    });
    assert.equal(validateDeclarativeVisualModel(withProtoVar, { requireType: true }).ok, false);
  });

  it('rejects unsupported part types, action types, CSS injection colors, and SVG data URLs', () => {
    const badPart = validModel();
    (badPart.elements[0] as unknown as Record<string, unknown>).type = 'iframe';
    assert.equal(validateDeclarativeVisualModel(badPart, { requireType: true }).ok, false);

    const badAction = validModel();
    (badAction.elements[1].actions as unknown as Array<Record<string, unknown>>)[0].type = 'eval-js';
    assert.equal(validateDeclarativeVisualModel(badAction, { requireType: true }).ok, false);

    const badColor = validModel();
    badColor.elements[0].bg = 'url(javascript:alert(1))';
    assert.equal(validateDeclarativeVisualModel(badColor, { requireType: true }).ok, false);

    const badImg = validModel();
    badImg.elements.push({
      ...badImg.elements[0],
      id: 'img_1',
      type: 'image',
      src: 'data:image/svg+xml;utf8,<svg onload=alert(1)></svg>',
      alt: 'Bad SVG',
    } as never);
    assert.equal(validateDeclarativeVisualModel(badImg, { requireType: true }).ok, false);

    const unknownTarget = validModel();
    unknownTarget.elements[1].actions = [{ type: 'show', target: 'missing_part' }];
    assert.equal(validateDeclarativeVisualModel(unknownTarget, { requireType: true }).ok, false);
  });

  it('enforces element, variable, string length, and record size limits', () => {
    const tooManyParts = validModel({
      elements: Array.from({ length: DECLARATIVE_LIMITS.maxElements + 1 }, (_, i) => ({
        ...validModel().elements[0],
        id: `p_${i}`,
        bind: '',
      })),
    });
    assert.equal(validateDeclarativeVisualModel(tooManyParts, { requireType: true }).ok, false);

    const tooManyVars = validModel({
      variables: Array.from({ length: DECLARATIVE_LIMITS.maxVariables + 1 }, (_, i) => ({ name: `v_${i}`, value: i })),
    });
    assert.equal(validateDeclarativeVisualModel(tooManyVars, { requireType: true }).ok, false);

    const oversizedText = validModel();
    oversizedText.elements[0].text = 'x'.repeat(DECLARATIVE_LIMITS.maxTextLen + 10);
    assert.equal(validateDeclarativeVisualModel(oversizedText, { requireType: true }).ok, false);

    let deep: unknown = 'leaf';
    for (let i = 0; i <= DECLARATIVE_LIMITS.maxNestingDepth + 2; i++) deep = { nested: deep };
    assert.equal(validateDeclarativeVisualModel(deep, { requireType: true }).ok, false);
  });

  it('executes trusted declarative actions without mutating prototype keys', () => {
    const parts = validModel().elements;
    const rt = {
      variables: Object.assign(Object.create(null), { score: 2 }),
      visibility: Object.create(null),
      textOverrides: Object.create(null),
      values: Object.create(null),
      message: '',
    };
    assert.equal(evaluateDeclarativeAction({ type: 'increment', variable: 'score', amount: 3 }, rt, parts), true);
    assert.equal(rt.variables.score, 5);
    assert.equal(evaluateDeclarativeAction({ type: 'set-variable', variable: '__proto__', value: 'bad' }, rt, parts), false);
    assert.equal(evaluateDeclarativeAction({ type: 'show', target: 'nonexistent' }, rt, parts), false);
    assert.equal(evaluateDeclarativeAction({ type: 'message', value: 'Score is {{score}}' }, rt, parts), true);
    assert.equal(rt.message, 'Score is 5');
  });
});

describe('legacy JS component quarantine and conservative recovery', () => {
  it('quarantines malicious JS legacy imports without executing anything', () => {
    const g = globalThis as Record<string, unknown>;
    delete g.__kdsTestPwned;

    const maliciousLibrary = {
      format: LEGACY_LIBRARY_FORMAT,
      packageVersion: 1,
      components: [
        {
          type: 'visual-evil-js',
          name: 'Evil Legacy JS',
          version: 1,
          source: 'globalThis.__kdsTestPwned = true; window.KineticComponents.register({ type: "visual-evil-js" });',
        },
      ],
    };
    const res = validateComponentLibraryImport(maliciousLibrary);
    assert.equal(res.ok, true);
    assert.equal(g.__kdsTestPwned, undefined);
    if (!res.ok) return;
    assert.equal(res.value.declarative.length, 0);
    assert.equal(res.value.legacy.length, 1);
    assert.equal(res.value.legacy[0].enabled, false);
    assert.equal(res.value.legacy[0].kind, 'legacy-disabled');
    assert.equal(res.value.legacy[0].recoverable, false);
    assert.match(res.value.legacy[0].reason, /disabled/i);
  });

  it('recovers visual layout ONLY from exact JSON-compatible literal defaultData', () => {
    const m = validModel();
    const literalLegacySource = `(() => {
  const definition = {
    type: "visual-score-card",
    name: "Score Card",
    defaultData: () => (${JSON.stringify(m)}),
    fields: []
  };
  window.KineticComponents.register(definition);
})();`;
    const recovered = tryRecoverLegacyVisualModel(literalLegacySource, 'visual-score-card');
    assert.equal(recovered.ok, true);
    if (recovered.ok) assert.equal(recovered.model.elements.length, 2);

    // Computed JS expression inside defaultData must NEVER be executed or guessed.
    const computedLegacySource = `(() => {
  const x = globalThis.__kdsComputedHit = 1;
  const definition = {
    type: "visual-computed",
    defaultData: () => ({ name: "Bad", width: 800, height: 450, title: x, subtitle: "", variables: [], elements: [] }),
    fields: []
  };
})();`;
    const failed = tryRecoverLegacyVisualModel(computedLegacySource, 'visual-computed');
    assert.equal(failed.ok, false);
    assert.equal((globalThis as Record<string, unknown>).__kdsComputedHit, undefined);
  });

  it('accepts declarative v2 library imports and preserves quarantine for mixed entries', () => {
    const pack = {
      format: DECLARATIVE_LIBRARY_FORMAT,
      packageVersion: DECLARATIVE_LIBRARY_VERSION,
      components: [
        {
          type: 'visual-score-card',
          name: 'Score Card',
          version: 1,
          enabled: true,
          kind: 'declarative',
          schemaVersion: DECLARATIVE_SCHEMA_VERSION,
          installedAt: '2026-01-01T00:00:00.000Z',
          visualModel: validModel(),
        },
        {
          type: 'visual-old-script',
          name: 'Old Script',
          version: 1,
          source: '(() => { throw new Error("never run"); })()',
        },
      ],
    };
    const res = validateComponentLibraryImport(pack);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.value.declarative.length, 1);
    assert.equal(res.value.legacy.length, 1);

    const q = quarantineLegacyRecord({ type: 'visual-old-script', name: 'Old', source: 'alert(1)' });
    assert.ok(q);
    assert.equal(q.enabled, false);
    assert.equal(q.recoverable, false);
  });
});

describe('rich-text, URL, CSS, SVG, and embed hardening', () => {
  it('blocks XSS vectors in rich-text state-machine sanitizer while keeping safe formatting', () => {
    const attacks = [
      '<scr<script>ipt>alert(1)</scr</script>ipt>',
      '<svg><script>alert(1)</script></svg>',
      '<img src=x onerror=alert(1)>',
      '<a href="java\tscript:alert(1)">click</a>',
      '<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)">entity</a>',
      '<span style="color:red;background:url(javascript:alert(1));position:fixed">hi</span>',
      '<iframe src="https://evil.example"></iframe><b>safe</b>',
      '<math><mtext><script>alert(1)</script></mtext></math>',
    ];
    for (const payload of attacks) {
      const clean = sanitizeRichHtml(payload);
      assert.ok(!/<script/i.test(clean), `script survived: ${clean}`);
      assert.ok(!/<svg/i.test(clean), `svg survived: ${clean}`);
      assert.ok(!/<iframe/i.test(clean), `iframe survived: ${clean}`);
      assert.ok(!/<math/i.test(clean), `math survived: ${clean}`);
      assert.ok(!/onerror=/i.test(clean), `onerror survived: ${clean}`);
      assert.ok(!/javascript:/i.test(clean), `javascript: survived: ${clean}`);
      assert.ok(!/url\(/i.test(clean), `url() survived: ${clean}`);
      assert.ok(!/position\s*:/i.test(clean), `position survived: ${clean}`);
    }
    assert.ok(sanitizeRichHtml('<b>Safe</b> <i>text</i>').includes('<b>Safe</b>'));
  });

  it('validates href, colors, CSS filters, object positions, and image URLs', () => {
    assert.equal(sanitizeSafeHref('java\tscript:alert(1)'), '');
    assert.equal(sanitizeSafeHref('vbscript:msgbox(1)'), '');
    assert.equal(sanitizeSafeHref('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(sanitizeSafeHref('https://example.com/deck'), 'https://example.com/deck');

    assert.equal(sanitizeSafeColor('var(--accent-orange, #FF5500)'), 'var(--accent-orange, #FF5500)');
    assert.equal(sanitizeSafeColor('rgba(255,85,0,0.5)'), 'rgba(255,85,0,0.5)');
    assert.equal(sanitizeSafeColor('rgba(255,85,0,9)'), '');
    assert.equal(sanitizeSafeColor('red; background:url(x)'), '');

    assert.equal(sanitizeSafeCssFilter('blur(4px) brightness(110%)'), 'blur(4px) brightness(110%)');
    assert.equal(sanitizeSafeCssFilter('url(https://evil.example/x.svg)'), 'none');
    assert.equal(sanitizeSafeObjectPos('50% 25%'), '50% 25%');
    assert.equal(sanitizeSafeObjectPos('center; background-image:url(x)'), '50% 50%');

    assert.equal(safeImgSrc('data:image/svg+xml;base64,PHN2Zz4='), '');
    assert.equal(safeImgSrc('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  });

  it('allows only YouTube and Vimeo inline embeds without allow-same-origin', () => {
    const yt = classifyEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.equal(yt.allowed, true);
    assert.equal(yt.provider, 'youtube');
    assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    assert.equal(embedSandbox(yt.embedUrl), 'allow-scripts allow-presentation');
    assert.ok(!embedSandbox(yt.embedUrl).includes('allow-same-origin'));

    const vimeo = classifyEmbedUrl('https://vimeo.com/76979871');
    assert.equal(vimeo.allowed, true);
    assert.equal(vimeo.provider, 'vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/76979871');

    const other = classifyEmbedUrl('https://untrusted.example/embed');
    assert.equal(other.allowed, false);
    assert.equal(other.provider, 'external');
    assert.equal(other.embedUrl, '');
    assert.equal(other.safeLink, 'https://untrusted.example/embed');
    assert.equal(toEmbedUrl('https://untrusted.example/embed'), '');

    const bad = classifyEmbedUrl('javascript:alert(1)');
    assert.equal(bad.allowed, false);
    assert.equal(bad.provider, 'blocked');
    assert.equal(bad.safeLink, '');
  });
});

describe('export template and CSP hash integrity', () => {
  it('ships standalone template with exact matching SHA-256 script hash and zero unsafe script execution', async () => {
    const tplPath = path.resolve(import.meta.dirname, '../../public/assets/aistudio/presentation-v59_9d3051d9.html');
    const html = fs.readFileSync(tplPath, 'utf8');

    const cspMatch = html.match(/<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*content="([^"]+)"/i);
    assert.ok(cspMatch, 'Template must include a Content-Security-Policy meta tag');
    const csp = cspMatch[1];
    const scriptSrc = csp.match(/script-src\s+([^;]+)/i)?.[1] || '';
    assert.ok(scriptSrc.includes("'sha256-"), 'script-src must use SHA-256 hashes');
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), 'script-src must not allow unsafe-inline');
    assert.ok(!scriptSrc.includes("'unsafe-eval'"), 'script-src must not allow unsafe-eval');

    const engineMatch = html.match(/<script id="studio-engine-script">([\s\S]*?)<\/script>/);
    assert.ok(engineMatch, 'Template must include #studio-engine-script');
    const expectedHash = crypto.createHash('sha256').update(engineMatch[1], 'utf8').digest('base64');
    assert.ok(scriptSrc.includes(`'sha256-${expectedHash}'`), 'CSP hash must match exact #studio-engine-script content');

    const webHash = await sha256Base64(engineMatch[1]);
    assert.equal(webHash, expectedHash);
    assert.ok(buildExportCsp([webHash]).includes(`script-src 'sha256-${webHash}'`));

    assert.equal(html.includes('function executeVisualBundle'), false);
    assert.equal(html.includes('function sourceForModel('), false);
    assert.equal(/setAttribute\(\s*['"]data-custom-component-bundle/.test(html), false);
    assert.equal(/<script[^>]*\bdata-custom-component-bundle\b/i.test(html), false);
    assert.equal(/<script[^>]*\bid=["']vendor-html-to-image["']/i.test(html), false);
    assert.equal(/\bnew Function\s*\(/.test(html), false);
  });

  it('keeps runtime modules free of eval, new Function, dynamic script loaders, and raw bundle injection', () => {
    const runtime = fs.readdirSync(import.meta.dirname).filter(name => name.endsWith('.js'))
      .map(name => fs.readFileSync(path.resolve(import.meta.dirname, name), 'utf8')).join('\n');
    assert.equal(/\bnew Function\s*\(/.test(runtime), false);
    assert.equal(/\beval\s*\(/.test(runtime), false);
    assert.equal(runtime.includes('function executeVisualBundle'), false);
    assert.equal(runtime.includes('function sourceForModel('), false);
    assert.equal(runtime.includes('vendor/html-to-image.js'), false);
    assert.equal(runtime.includes('appendCustomComponentBundles'), false);
  });
});
