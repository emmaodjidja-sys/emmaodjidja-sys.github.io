import test from 'node:test';
import assert from 'node:assert/strict';
import { coverLayout, dotSize, clearScale, rankOrder, FEATHER } from '../../src/shared/plate-layout.js';

test('cover fit fills both axes and honours pos', () => {
  const a = coverLayout(1440, 900, 292, 164, [0, 0.5]);
  assert.ok(a.pitch * 292 >= 1440 && a.pitch * 164 >= 900);
  assert.equal(a.left, 0);
  const b = coverLayout(390, 844, 292, 164, [1, 0]);
  assert.ok(Math.abs(b.left - (390 - 292 * b.pitch)) < 1e-9); assert.equal(b.top, 0);
});
test('dot size grows with tone and is capped', () => {
  assert.equal(dotSize(0, 6), 0); assert.ok(dotSize(0.5, 6) > dotSize(0.2, 6)); assert.ok(dotSize(1, 6) <= 1.3 * 6 + 1e-9);
});
test('no dot stands inside the clear rect, and far dots are left alone', () => {
  const c = { x: 100, y: 100, w: 200, h: 100 };
  assert.equal(clearScale(150, 150, c), 0); assert.equal(clearScale(100, 100, c), 0); assert.equal(clearScale(300, 200, c), 0);
  assert.equal(clearScale(300 + FEATHER, 150, c), 1); assert.equal(clearScale(900, 900, c), 1); assert.equal(clearScale(5, 5, null), 1);
});
test('dots grow back along a curve with no step at either end', () => {
  const c = { x: 100, y: 100, w: 200, h: 100 }, at = d => clearScale(300 + d, 150, c);
  assert.ok(Math.abs(at(FEATHER / 2) - 0.5) < 1e-9);
  let last = 0;
  for (let d = 0; d <= FEATHER; d++) { const s = at(d); assert.ok(s >= last && s <= 1, String(d)); last = s; }
  // flat where it leaves the rect and where it reaches full size: the first and the last pixel change the size by under a thousandth
  assert.ok(at(1) < 1e-3 && 1 - at(FEATHER - 1) < 1e-3);
  // the same distance gives the same size on every side and round the corners
  const d = 40, k = d / Math.SQRT2;
  for (const [x, y] of [[100 - d, 150], [200, 100 - d], [200, 200 + d], [100 - k, 100 - k], [300 + k, 200 + k]]) assert.ok(Math.abs(clearScale(x, y, c) - at(d)) < 1e-9, `${x},${y}`);
});
test('a clear rect outside the picture fades the edge it lies against', () => {
  // the words below a picture 400 high: everything under its bottom edge is clear
  const below = { x: -1e4, y: 400, w: 3e4, h: 1e4 };
  assert.equal(clearScale(200, 400, below), 0); assert.equal(clearScale(200, 400 - FEATHER, below), 1); assert.equal(clearScale(0, 10, below), 1);
  assert.ok(clearScale(200, 399, below) < clearScale(200, 330, below));
});
test('rank order is brightest first and stable', () => {
  assert.deepEqual([...rankOrder(Uint8Array.from([5, 9, 9, 1]))], [1, 2, 0, 3]);
});
