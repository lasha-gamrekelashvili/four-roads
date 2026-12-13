import assert from 'node:assert/strict';
import { BoardTouch, fingerOffset } from '../src/touch.ts';

const touch = new BoardTouch();
touch.begin(10, 135, 215);
assert.deepEqual(touch.pending, { x: 135, y: 215 });
touch.move(10, 133, 216);
assert.equal(touch.end(10, 132, 216), true);
assert.equal(touch.end(10, 132, 216), false);

touch.begin(1, 120, 160);
assert.equal(touch.move(1, 142, 160)?.turn, -22);
assert.equal(touch.pending, null);
assert.equal(touch.end(1, 120, 160), false);
touch.begin(2, 120, 160, true);
assert.equal(touch.end(2, 120, 160), false);

for (const first of [1, 2]) {
  touch.begin(1, 120, 160);
  touch.begin(2, 200, 160);
  assert.equal(touch.pending, null);
  const change = touch.move(2, 240, 160)!;
  assert.deepEqual(change.before, { x: 160, y: 160, span: 80 });
  assert.deepEqual(change.after, { x: 180, y: 160, span: 120 });
  assert.equal(touch.end(first, 120, 160), false);
  assert.equal(touch.move(3 - first, 125, 200), undefined);
  assert.equal(touch.end(3 - first, 125, 200), false);
}

// Interrupted gestures must never turn into a tap or leave a stale second finger.
touch.begin(5, 80, 130);
touch.begin(6, 100, 125);
touch.clear();
assert.equal(touch.end(5, 80, 130), false);
touch.begin(7, 80, 130);
assert.equal(touch.end(7, 80, 130), true);

for (const [w, h] of [
  [390, 844],
  [844, 390],
  [320, 568],
]) {
  const tilt = (46 * Math.PI) / 180;
  const center = fingerOffset({ x: w / 2, y: h / 2 }, 70, w, h, 38, tilt);
  assert.deepEqual(center, { x: 0, y: 0 });
  const top = fingerOffset({ x: w * 0.25, y: h * 0.13 }, 70, w, h, 38, tilt);
  const closer = fingerOffset({ x: w * 0.25, y: h * 0.13 }, 35, w, h, 38, tilt);
  assert.ok(top.x < 0 && top.y < 0);
  assert.equal(closer.x, top.x / 2);
  assert.equal(closer.y, top.y / 2);
}
console.log('Touch checks passed for taps, rotation, two-finger gestures, interruptions and zoom projection.');
