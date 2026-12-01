// Self-check for the chart helpers: `node src/utils/charts.check.js`
import assert from 'node:assert/strict';
import { smoothPath } from './charts.js';

const segs = (d) => d.split('C').slice(1).map((c) => c.split(',').map(Number)); // [c1x, c1y, c2x, c2y, x, y]

// A spiky series: a peak, a zero month, a flat run. No control point may leave its segment's y-range (no overshoot).
const ys = [140, 20, 140, 140, 60, 100, 0, 130, 140, 75, 140, 10];
const pts = ys.map((y, i) => ({ x: 8 + i * 24, y }));
const { d, len } = smoothPath(pts);
assert.ok(d.startsWith('M8,140'));
segs(d).forEach(([, c1y, , c2y, x, y], i) => {
  assert.deepEqual([x, y], [pts[i + 1].x, pts[i + 1].y], 'passes through every point');
  const lo = Math.min(pts[i].y, y), hi = Math.max(pts[i].y, y);
  for (const c of [c1y, c2y]) assert.ok(c >= lo - 1e-9 && c <= hi + 1e-9, `segment ${i} overshoots: ${c} outside ${lo}–${hi}`);
});
// The length bound covers at least the straight-line distance, so a dash of `len` always shows the whole line.
const chord = pts.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
assert.ok(len >= chord);

// A flat (all-zero) series stays exactly flat; two points are a straight line; edge sizes don't throw.
assert.ok(segs(smoothPath([0, 1, 2].map((i) => ({ x: i * 10, y: 50 }))).d).every((s) => s[1] === 50 && s[3] === 50));
assert.deepEqual(segs(smoothPath([{ x: 0, y: 0 }, { x: 30, y: 30 }]).d)[0], [10, 10, 20, 20, 30, 30]);
assert.deepEqual(smoothPath([]), { d: '', len: 0 });
assert.deepEqual(smoothPath([{ x: 5, y: 5 }]), { d: 'M5,5', len: 0 });

console.log('charts.check: ok');
