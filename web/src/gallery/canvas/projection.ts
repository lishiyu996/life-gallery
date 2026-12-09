import type { Point } from "./layout";

export function project(
  x: number,
  y: number,
  w: number,
  h: number,
  dome: number,
  pointer: Point,
  gain: number,
  reach: number,
): Point {
  const radial = 1 + dome * (((2 * x) / w) ** 2 + ((2 * y) / h) ** 2);
  const dx = x * radial - pointer.x,
    dy = y * radial - pointer.y;
  const push = gain * Math.exp(-(dx * dx + dy * dy) / (reach * reach));
  return {
    x: w / 2 + x * radial + dx * push,
    y: h / 2 + y * radial + dy * push,
  };
}

// Offsets the two adjacent edges. Coordinates run clockwise from top left.
export function inset(points: Point[], margin: number) {
  return points.map((a, i) => {
    const b = points[(i + 1) % 4],
      c = points[(i + 3) % 4];
    const ab = Math.hypot(b.x - a.x, b.y - a.y),
      ac = Math.hypot(c.x - a.x, c.y - a.y);
    return {
      x: a.x + margin * ((b.x - a.x) / ab + (c.x - a.x) / ac),
      y: a.y + margin * ((b.y - a.y) / ab + (c.y - a.y) / ac),
    };
  });
}

// Homography from (0,0), (w,0), (w,h), (0,h) to four measured corners.
// Solve the two unknown denominator terms, then expand into CSS column-major form.
export function homography([a, b, c, d]: Point[], w: number, h: number) {
  const u = b.x - c.x,
    v = d.x - c.x,
    s = b.y - c.y,
    t = d.y - c.y;
  const ex = a.x - b.x + c.x - d.x,
    ey = a.y - b.y + c.y - d.y;
  const det = u * t - v * s,
    g = (ex * t - v * ey) / det,
    k = (u * ey - ex * s) / det;
  return `matrix3d(${[
    (b.x * (1 + g) - a.x) / w,
    (b.y * (1 + g) - a.y) / w,
    0,
    g / w,
    (d.x * (1 + k) - a.x) / h,
    (d.y * (1 + k) - a.y) / h,
    0,
    k / h,
    0,
    0,
    1,
    0,
    a.x,
    a.y,
    0,
    1,
  ].join(",")})`;
}

export function intersects(points: Point[], w: number, h: number) {
  // Separating axis test, including diagonal edges at viewport corners.
  if (
    points.every((p) => p.x <= 0) ||
    points.every((p) => p.x >= w) ||
    points.every((p) => p.y <= 0) ||
    points.every((p) => p.y >= h)
  )
    return false;
  const view = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  return points.every((a, i) => {
    const b = points[(i + 1) % 4];
    return view.some(
      (p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= 0,
    );
  });
}
