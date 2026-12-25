// Run: node --test scripts/test-camera-zoom.mjs (Node >= 22.18 strips the TypeScript types)
import assert from 'node:assert/strict';
import test from 'node:test';

import { getZoomOptions } from '../src/features/camera/cameraZoom.ts';

const back = telephotoZoom => getZoomOptions({ hasUltrawide: true, telephotoZoom, maxZoom: 6 });

test('the far step follows the telephoto lens', () => {
  assert.deepEqual(back(2), [0.5, 1, 2, 3]);
  assert.deepEqual(back(2.5), [0.5, 1, 2, 3]);
  assert.deepEqual(back(3.04), [0.5, 1, 2, 3]);
  assert.deepEqual(back(4), [0.5, 1, 2, 4]);
  assert.deepEqual(back(4.3), [0.5, 1, 2, 5]);
  assert.deepEqual(back(5), [0.5, 1, 2, 5]);
});

test('no far step without a usable telephoto lens', () => {
  assert.deepEqual(back(0), [0.5, 1, 2]);
  assert.deepEqual(back(10), [0.5, 1, 2]);
  assert.deepEqual(getZoomOptions({ hasUltrawide: false, maxZoom: 6 }), [1, 2]);
  assert.deepEqual(getZoomOptions({ hasUltrawide: true, telephotoZoom: 3, maxZoom: 2 }), [0.5, 1, 2]);
  assert.deepEqual(getZoomOptions({ hasUltrawide: false, maxZoom: 1 }), [1]);
});
