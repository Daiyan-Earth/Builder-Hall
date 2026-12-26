import assert from 'node:assert/strict';
import test from 'node:test';
import { thumbnailScale } from './thumbnailLayout.ts';

test('thumbnail scales by its limiting dimension', () => {
  assert.equal(thumbnailScale(128, 100, 1280, 720), .1);
  assert.equal(thumbnailScale(250, 72, 1280, 720), .1);
  assert.equal(thumbnailScale(250, 100, 50, 200), .5);
});
test('missing or invalid sizes defer thumbnail display', () => {
  for (const width of [0, -1, NaN, Infinity]) assert.equal(thumbnailScale(width,100,50,200),0);
});
