// Smooth SVG line through points [{ x, y }] as a monotone cubic (d3's curveMonotoneX): every bezier's control points
// stay within its segment's y-range, so the curve never bulges past a real value (a month never looks bigger than it
// was). Returns the path and `len`, an upper bound of its length (sum of control polygons) for a stroke-dash draw-in.
export function smoothPath(pts) {
  const n = pts.length;
  if (!n) return { d: '', len: 0 };
  const d = [`M${pts[0].x},${pts[0].y}`];
  if (n === 1) return { d: d[0], len: 0 };
  const s = pts.slice(1).map((p, i) => (p.y - pts[i].y) / (p.x - pts[i].x)); // secant slopes
  const t = pts.map((p, i) => {
    if (i === 0 || i === n - 1) return 0; // ends are set below, from their neighbour
    const h0 = p.x - pts[i - 1].x, h1 = pts[i + 1].x - p.x;
    const m = (s[i - 1] * h1 + s[i] * h0) / (h0 + h1);
    return (Math.sign(s[i - 1]) + Math.sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(m)) || 0;
  });
  t[0] = n === 2 ? s[0] : (3 * s[0] - t[1]) / 2;
  t[n - 1] = n === 2 ? s[0] : (3 * s[n - 2] - t[n - 2]) / 2;
  let len = 0;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = (b.x - a.x) / 3;
    const c1 = { x: a.x + dx, y: a.y + dx * t[i] }, c2 = { x: b.x - dx, y: b.y - dx * t[i + 1] };
    d.push(`C${c1.x},${c1.y},${c2.x},${c2.y},${b.x},${b.y}`);
    len += Math.hypot(c1.x - a.x, c1.y - a.y) + Math.hypot(c2.x - c1.x, c2.y - c1.y) + Math.hypot(b.x - c2.x, b.y - c2.y);
  }
  return { d: d.join(''), len };
}
