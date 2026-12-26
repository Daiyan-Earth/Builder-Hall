import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PREVIEW_MSG_REQ,
  PREVIEW_MSG_REPORT,
  generatePreviewNonce,
  isValidLayoutRequest,
  isValidLayoutReport,
  buildPreviewProbeScript,
  cacheKeyForOptions,
} from './exportPreview.ts';

test('generatePreviewNonce produces unique 32-char hex nonces', () => {
  const a = generatePreviewNonce();
  const b = generatePreviewNonce();
  assert.match(a, /^[a-f0-9]{32}$/);
  assert.match(b, /^[a-f0-9]{32}$/);
  assert.notEqual(a, b);
});

test('isValidLayoutRequest strictly validates nonce, message type, and exact keys', () => {
  const nonce = '0123456789abcdef0123456789abcdef';
  assert.equal(isValidLayoutRequest({ type: PREVIEW_MSG_REQ, nonce }, nonce), true);
  assert.equal(isValidLayoutRequest({ type: PREVIEW_MSG_REQ, nonce: 'deadbeefdeadbeef' }, nonce), false);
  assert.equal(isValidLayoutRequest({ type: 'other', nonce }, nonce), false);
  assert.equal(isValidLayoutRequest({ type: PREVIEW_MSG_REQ, nonce, extra: 1 }, nonce), false);
  assert.equal(isValidLayoutRequest(null, nonce), false);
  assert.equal(isValidLayoutRequest([], nonce), false);
});

test('isValidLayoutReport strictly validates numeric/boolean fields and rejects extra keys, NaN, and Infinity', () => {
  const nonce = 'abcdef0123456789abcdef0123456789';
  const good = {
    type: PREVIEW_MSG_REPORT,
    nonce,
    overflowX: false,
    overflowY: true,
    clippedCount: 2,
    scrollW: 360,
    scrollH: 410,
    clientW: 360,
    clientH: 300,
  };
  assert.equal(isValidLayoutReport(good, nonce), true);
  assert.equal(isValidLayoutReport({ ...good, clientW: 0 }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, clientH: 0 }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, nonce: '0000000000000000' }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, extra: true }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, scrollW: Number.NaN }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, scrollH: Number.POSITIVE_INFINITY }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, clippedCount: -1 }, nonce), false);
  assert.equal(isValidLayoutReport({ ...good, overflowX: 'yes' }, nonce), false);
  const { clientH: _omit, ...missing } = good;
  assert.equal(isValidLayoutReport(missing, nonce), false);
});

test('buildPreviewProbeScript keeps nonce out of pinned code and checks e.source === window.parent', () => {
  const nonce = generatePreviewNonce();
  const script = buildPreviewProbeScript(nonce);
  assert.doesNotMatch(script, new RegExp(nonce));
  assert.equal(script, buildPreviewProbeScript(generatePreviewNonce()));
  assert.match(script, /dataset.channel/);
  assert.match(script, /e\.source !== window\.parent/);
  assert.match(script, /kds-layout-req/);
  assert.match(script, /kds-layout-report/);
  assert.throws(() => buildPreviewProbeScript('bad-nonce!'), /Invalid preview nonce/);
});

test('cacheKeyForOptions differentiates target, background, and Reset toggle', () => {
  const a = cacheKeyForOptions({ target: 'standalone-html', outerBackground: 'theme', includeReset: true });
  const b = cacheKeyForOptions({ target: 'portable-component', outerBackground: 'transparent', includeReset: true });
  const c = cacheKeyForOptions({ target: 'portable-component', outerBackground: 'transparent', includeReset: false });
  assert.notEqual(a, b);
  assert.notEqual(b, c);
});
