import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commonBars, frameBars } from '../src/bars.ts';

const W = 480;
const H = 540;
/** A bright picture between bars this many lines thick. */
const frame = (top: number, bottom: number, side = 0, light = 120) => {
  const px = new Uint8Array(W * H);
  for (let y = top; y < H - bottom; y++)
    for (let x = side; x < W - side; x++) px[y * W + x] = light;
  return px;
};

test('bars above and below are measured', () => {
  const bars = commonBars([frameBars(frame(70, 70)), frameBars(frame(70, 72))]);
  assert.ok(bars && Math.abs(bars.y - 71 / H) < 0.001);
  assert.equal(bars.x, 0);
});

test('bars at the sides are measured', () => {
  const bars = commonBars([frameBars(frame(0, 0, 60)), frameBars(frame(0, 0, 60))]);
  assert.ok(bars && Math.abs(bars.x - 61 / W) < 0.001);
  assert.equal(bars.y, 0);
});

test('a full picture has none', () => {
  assert.deepEqual(commonBars([frameBars(frame(0, 0)), frameBars(frame(0, 0))]), { x: 0, y: 0 });
});

test('a film that opens up in some scenes still has its bars', () => {
  const bars = commonBars([frame(70, 70), frame(0, 0), frame(70, 70)].map(frameBars));
  assert.ok(bars && Math.abs(bars.y - 71 / H) < 0.001);
});

test('bars in a single scene are the scene', () => {
  const bars = commonBars([frame(70, 70), frame(0, 0), frame(120, 120)].map(frameBars));
  assert.deepEqual(bars, { x: 0, y: 0 });
});

test('dark on one side only is the scene, not a bar', () => {
  assert.equal(frameBars(frame(200, 0))!.y, 0);
});

test('dark frames say nothing', () => {
  assert.equal(frameBars(frame(70, 70, 0, 10)), null);
  assert.equal(commonBars([null, frameBars(frame(70, 70))]), null);
});
