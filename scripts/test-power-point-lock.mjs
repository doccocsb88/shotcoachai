// Run: node --test scripts/test-power-point-lock.mjs (Node >= 22.18 strips the TypeScript types)
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildCompositionGeometry } from '../src/features/camera/compositionGuides.ts';
import {
  getLockTargets,
  IDLE_LOCK,
  pickAnchor,
  smoothPoint,
  stepLock,
  suggestGuide
} from '../src/features/camera/powerPointLock.ts';

const W = 390;
const H = 844;
const targetsFor = (guide, variant = 0) =>
  getLockTargets(guide, buildCompositionGeometry(guide, W, H, variant));
const run = (state, anchor, targets, from, to, step = 100) => {
  for (let t = from; t <= to; t += step) state = stepLock(state, anchor, targets, W, t);
  return state;
};

test('locks only after 300 ms and 3 samples', () => {
  const targets = targetsFor('thirds');
  const on = { cx: W / 3 + 5, cy: H / 3 };
  assert.equal(run(IDLE_LOCK, on, targets, 0, 200).status, 'near');
  assert.equal(run(IDLE_LOCK, on, targets, 0, 300).status, 'locked');
  // Two samples 330 ms apart are long enough in time but not in count.
  assert.equal(run(IDLE_LOCK, on, targets, 0, 330, 330).status, 'near');
});

test('stays locked inside the exit radius, releases after 250 ms outside it', () => {
  const targets = targetsFor('thirds');
  const locked = run(IDLE_LOCK, { cx: W / 3, cy: H / 3 }, targets, 0, 300);
  const drift = { cx: W / 3 + 0.07 * W, cy: H / 3 };
  assert.equal(run(locked, drift, targets, 400, 2000).status, 'locked');
  const away = { cx: W / 3 + 0.09 * W, cy: H / 3 };
  assert.equal(run(locked, away, targets, 400, 600).status, 'locked');
  assert.equal(run(locked, away, targets, 400, 700).status, 'near');
});

test('vertical guides ignore height; decorative guides never lock', () => {
  const targets = targetsFor('center_v');
  assert.equal(run(IDLE_LOCK, { cx: W / 2, cy: 40 }, targets, 0, 300).status, 'locked');
  assert.equal(targetsFor('s_curve').length, 0);
  assert.equal(targetsFor('off').length, 0);
});

test('anchor prefers faces and ignores background and off-screen subjects', () => {
  const face = { kind: 'face', x: 0.3, y: 0.3, w: 0.2, h: 0.1 };
  const anchor = pickAnchor([
    { kind: 'body', x: 0, y: 0, w: 1, h: 1 },
    face,
    { kind: 'face', x: 0.9, y: 0.5, w: 0.05, h: 0.03 },
    { kind: 'face', x: -0.6, y: 0.3, w: 0.4, h: 0.4 }
  ]);
  assert.equal(anchor.kind, 'face');
  assert.ok(Math.abs(anchor.x - 0.4) < 1e-9 && Math.abs(anchor.y - 0.35) < 1e-9);
  const body = pickAnchor([{ kind: 'body', x: 0.4, y: 0.2, w: 0.2, h: 0.5 }]);
  assert.ok(Math.abs(body.y - 0.3) < 1e-9);
  assert.equal(pickAnchor([]), null);
});

test('smoothing is independent of sample rate and restarts after a gap', () => {
  const a = { cx: 0, cy: 0 };
  const b = { cx: 100, cy: 0 };
  const once = smoothPoint(a, b, 100);
  const twice = smoothPoint(smoothPoint(a, b, 50), b, 50);
  assert.ok(Math.abs(once.cx - twice.cx) < 1e-9);
  assert.deepEqual(smoothPoint(a, b, 700), b);
});

test('small subjects high in the frame get flipped negative space, others thirds', () => {
  const small = y => suggestGuide({ x: 0.5, y, area: 0.001, kind: 'face' });
  const { guide, variant } = small(0.2);
  assert.equal(guide, 'negative_space');
  assert.ok(Math.abs(targetsFor(guide, variant)[0].y / H - 0.2) < 0.01);
  assert.equal(small(0.8).guide, 'thirds');
  assert.equal(suggestGuide({ x: 0.5, y: 0.5, area: 0.04, kind: 'face' }).guide, 'thirds');
});
