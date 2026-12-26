import assert from 'node:assert/strict';
import test from 'node:test';
import { nextChoice } from './modalManager.ts';

test('group navigation wraps and supports both endpoints', () => {
  assert.equal(nextChoice('ArrowLeft', 0, 4, false), 3);
  assert.equal(nextChoice('ArrowRight', 3, 4, false), 0);
  assert.equal(nextChoice('Home', 2, 4, false), 0);
  assert.equal(nextChoice('End', 2, 4, false), 3);
});
test('only radio groups handle vertical keys and invalid positions never activate', () => {
  assert.equal(nextChoice('ArrowDown', 2, 4, false), null);
  assert.equal(nextChoice('ArrowDown', 2, 4, true), 3);
  assert.equal(nextChoice('ArrowUp', 0, 4, true), 3);
  assert.equal(nextChoice('ArrowRight', -1, 0, true), null);
  assert.equal(nextChoice('Enter', 1, 3, true), null);
});
