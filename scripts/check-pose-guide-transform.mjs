// Self-check: node scripts/check-pose-guide-transform.mjs
import assert from 'node:assert/strict';

import {
  DEFAULT_POSE_GUIDE_TRANSFORM as home,
  getPoseAnchor,
  readTouches,
  snapPoseGuideTransform as snap,
  stepPoseGuideTransform as step
} from '../src/features/camera/poseGuideTransform.ts';

const size = { width: 358, height: 431 };
const origin = { x: 0, y: 0 };
const at = (...points) => readTouches(points.map(([pageX, pageY]) => ({ pageX, pageY })));

// readTouches and basic drag / pinch / clamping
assert.equal(at(), null);
assert.deepEqual(step(home, at([100, 100]), at([130, 80]), size, origin), { x: 30, y: -20, scale: 1 });
assert.equal(step(home, at([100, 0], [200, 0]), at([75, 0], [225, 0]), size, origin).scale, 1.5);
assert.deepEqual(step(home, at([100, 100]), at([100, 100], [300, 100]), size, origin), home);
assert.deepEqual(step(home, at([0, 0]), at([9999, -9999]), size, origin), { x: 179, y: -215.5, scale: 1 });
assert.equal(step(home, at([0, 0], [10, 0]), at([0, 0], [900, 0]), size, origin).scale, 2);
assert.equal(step(home, at([0, 0], [900, 0]), at([0, 0], [10, 0]), size, origin).scale, 0.5);

// getPoseAnchor: every orientation, mirroring, and no -0
assert.deepEqual(getPoseAnchor([0.5, 0.25], 200, false, 'portrait'), { x: 0, y: -50 });
assert.deepEqual(getPoseAnchor([0.5, 0.25], 200, false, 'landscape-left'), { x: 50, y: 0 });
assert.deepEqual(getPoseAnchor([0.5, 0.25], 200, false, 'landscape-right'), { x: -50, y: 0 });
assert.deepEqual(getPoseAnchor([0.5, 0.25], 200, false, 'portrait-upside-down'), { x: 0, y: 50 });
assert.deepEqual(getPoseAnchor([0.5, 0.25], 200, true, 'portrait'), { x: 0, y: -50 });

assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, false, 'portrait'), { x: 50, y: -50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, false, 'landscape-left'), { x: 50, y: 50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, false, 'landscape-right'), { x: -50, y: -50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, false, 'portrait-upside-down'), { x: -50, y: 50 });

assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, true, 'portrait'), { x: -50, y: -50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, true, 'landscape-left'), { x: 50, y: -50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, true, 'landscape-right'), { x: -50, y: 50 });
assert.deepEqual(getPoseAnchor([0.75, 0.25], 200, true, 'portrait-upside-down'), { x: 50, y: 50 });

// Pinch pivot keeps anchor stationary on screen, using clamped scale
const anchor = { x: 20, y: -50 };
const pinched = step({ x: 10, y: 20, scale: 1 }, at([100, 0], [200, 0]), at([75, 0], [225, 0]), size, anchor);
assert.deepEqual(pinched, { x: 0, y: 45, scale: 1.5 });
assert.equal(pinched.x + anchor.x * pinched.scale, 10 + anchor.x * 1);
assert.equal(pinched.y + anchor.y * pinched.scale, 20 + anchor.y * 1);

const clampedMax = step({ x: 10, y: 20, scale: 1.5 }, at([445, 0], [455, 0]), at([0, 0], [900, 0]), size, anchor);
assert.deepEqual(clampedMax, { x: 0, y: 45, scale: 2 });
assert.equal(clampedMax.x + anchor.x * clampedMax.scale, 10 + anchor.x * 1.5);
assert.equal(clampedMax.y + anchor.y * clampedMax.scale, 20 + anchor.y * 1.5);

const clampedMin = step(home, at([0, 0], [900, 0]), at([445, 0], [455, 0]), size, anchor);
assert.deepEqual(clampedMin, { x: 10, y: -25, scale: 0.5 });

// Eye snapping at scale 1 and at another scale
assert.deepEqual(
  snap({ x: 43, y: -15, scale: 1 }, { anchor, xTargets: [-60, 60], yTargets: [-70, 70], homeAxis: 'x' }),
  { transform: { x: 40, y: -20, scale: 1 }, xIndex: 2, yIndex: 1 }
);
assert.deepEqual(
  snap({ x: 25, y: 10, scale: 1.5 }, { anchor, xTargets: [60], yTargets: [-70], homeAxis: 'x' }),
  { transform: { x: 30, y: 5, scale: 1.5 }, xIndex: 1, yIndex: 1 }
);

// Independent axes
assert.deepEqual(
  snap({ x: 43, y: 30, scale: 1 }, { anchor, xTargets: [60], yTargets: [-70], homeAxis: 'x' }),
  { transform: { x: 40, y: 30, scale: 1 }, xIndex: 1, yIndex: -1 }
);

// Home only on homeAxis (ignores anchor) and empty targets
assert.deepEqual(
  snap({ x: 5, y: 5, scale: 1 }, { anchor, xTargets: [], yTargets: [], homeAxis: 'x' }),
  { transform: { x: 0, y: 5, scale: 1 }, xIndex: 0, yIndex: -1 }
);
assert.deepEqual(
  snap({ x: 5, y: 5, scale: 1 }, { anchor, xTargets: [], yTargets: [], homeAxis: 'y' }),
  { transform: { x: 5, y: 0, scale: 1 }, xIndex: -1, yIndex: 0 }
);
assert.deepEqual(
  snap({ x: 30, y: 30, scale: 1 }, { anchor, xTargets: [], yTargets: [], homeAxis: 'x' }),
  { transform: { x: 30, y: 30, scale: 1 }, xIndex: -1, yIndex: -1 }
);

// Closest wins; on a tie, home wins
assert.deepEqual(
  snap({ x: 5, y: 0, scale: 1 }, { anchor: origin, xTargets: [10, 8], yTargets: [], homeAxis: 'y' }),
  { transform: { x: 8, y: 0, scale: 1 }, xIndex: 2, yIndex: 0 }
);
assert.deepEqual(
  snap({ x: 10, y: 30, scale: 1 }, { anchor: origin, xTargets: [15], yTargets: [], homeAxis: 'x' }),
  { transform: { x: 15, y: 30, scale: 1 }, xIndex: 1, yIndex: -1 }
);
assert.deepEqual(
  snap({ x: 5, y: 30, scale: 1 }, { anchor: origin, xTargets: [10], yTargets: [], homeAxis: 'x' }),
  { transform: { x: 0, y: 30, scale: 1 }, xIndex: 0, yIndex: -1 }
);
assert.deepEqual(
  snap({ x: 3, y: 30, scale: 1 }, { anchor: { x: -50, y: 0 }, xTargets: [-50], yTargets: [], homeAxis: 'x' }),
  { transform: { x: 0, y: 30, scale: 1 }, xIndex: 0, yIndex: -1 }
);

console.log('pose guide transform: ok');
