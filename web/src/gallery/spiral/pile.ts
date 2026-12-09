import type { Parameters } from "./parameters";

// 落叠节奏曲线：与 CSS cubic-bezier 相同，横轴为时间进度，纵轴为已落下张数的比例。
// 曲线越陡，照片落得越密；斜率即速度，贝塞尔曲线的斜率连续，速度过渡平滑。
type Curve = Pick<Parameters, "curveX1" | "curveY1" | "curveX2" | "curveY2">;

const point = (a: number, b: number, t: number) =>
  3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
const slope = (a: number, b: number, t: number) =>
  3 * (1 - t) ** 2 * a + 6 * (1 - t) * t * (b - a) + 3 * t * t * (1 - b);

// 单张缓动：与 CSS cubic-bezier 相同，输入时间进度 0–1，返回位移进度。
export function ease(x1: number, y1: number, x2: number, y2: number, x: number) {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (point(x1, x2, mid) < x) lo = mid;
    else hi = mid;
  }
  return point(y1, y2, (lo + hi) / 2);
}

export function sample(c: Curve, t: number) {
  const dx = slope(c.curveX1, c.curveX2, t);
  const dy = slope(c.curveY1, c.curveY2, t);
  return {
    x: point(c.curveX1, c.curveX2, t),
    y: point(c.curveY1, c.curveY2, t),
    speed: Math.max(0, dy) / Math.max(1e-3, dx),
  };
}

export function peakSpeed(c: Curve) {
  let peak = 1e-6;
  for (let i = 0; i <= 200; i++) peak = Math.max(peak, sample(c, i / 200).speed);
  return peak;
}

// 纵轴单调（Y 控制点限制在 0–1），用二分求出纵轴达到 target 时的参数 t。
function solve(y1: number, y2: number, target: number) {
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (point(y1, y2, mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * 每张照片的出发时刻（相对第一张，毫秒）与升起时长。
 * 曲线决定出发时刻；升起时长 = 与下一张的出发间隔 ÷ pileRelay，
 * 即下一张总在上一张走完 pileRelay 比例时出发，全程重叠程度一致。
 * 收尾 pileTail 张单独排期：以收尾前一张的出发时刻为起点、跨度 pileTailDuration，
 * 由收尾节奏曲线（tailX1…tailY2）分配各自出发时刻，前面各张不受影响。
 */
export function schedule(p: Parameters, count: number) {
  const starts = Array.from(
    { length: count },
    (_, k) =>
      sample(p, solve(p.curveY1, p.curveY2, count > 1 ? k / (count - 1) : 1)).x * p.pileDuration,
  );
  const tail = Math.min(count - 1, Math.max(0, Math.round(p.pileTail)));
  const anchor = count - tail - 1;
  for (let j = 1; j <= tail; j++)
    starts[anchor + j] =
      starts[anchor] + point(p.tailX1, p.tailX2, solve(p.tailY1, p.tailY2, j / tail)) * p.pileTailDuration;
  const relay = Math.min(1, Math.max(0.05, p.pileRelay));
  const gaps = starts.slice(1).map((start, k) => start - starts[k]);
  // 末张没有下一张：按最后两段间隔的变化趋势外推一段，让收尾继续放慢。
  const last = gaps.at(-1) ?? 0,
    before = gaps.at(-2) ?? last;
  gaps.push(before > 0 ? (last * last) / before : last);
  return starts.map((start, k) => ({
    start,
    rise: Math.min(p.riseSlow, Math.max(p.riseFast, gaps[k] / relay)),
    tail: k > anchor,
  }));
}
