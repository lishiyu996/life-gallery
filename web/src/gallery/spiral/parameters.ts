// 空间单位为 CSS 像素，角度单位为度，时间单位为毫秒。
export const defaults = {
  perspective: 1700,
  radiusScale: 0.38,
  radiusMax: 620,
  aspect: 1.32,
  step: 30,
  pitch: 65,
  widthScale: 0.15,
  widthMin: 145,
  widthMax: 195,
  breakpoint: 600,
  mobileStep: 52,
  mobilePitch: 48,
  mobileWidthScale: 0.29,
  mobileWidthMin: 106,
  mobileWidthMax: 150,
  dark: 0.4,
  brightnessGain: 0.22,
  blur: 1.2,
  spin: 0.006,
  spinLead: 400,
  spinRamp: 1000,
  follow: 100,
  drag: 0.24,
  inertia: 0.18,
  speedLimit: 4,
  decay: 0.94,
  tiltGain: 0.06,
  tiltLimit: 16,
  panGain: 0.65,
  panLimit: 0.3,
  wheel: 0.1,
  arrowYaw: 24,
  arrowPan: 70,
  // 落叠节奏：7 张按曲线依次出发，开头与收尾慢、中间稍快，相邻照片恒定接力；含义见 pile.ts。
  pileCount: 7,
  pileHead: 2,
  pileTail: 3,
  pileDuration: 2960,
  pileRelay: 0.55,
  curveX1: 0.5,
  curveY1: 0.31,
  curveX2: 0.55,
  curveY2: 0.6,
  // 收尾张单独调：出发节奏曲线（起点为收尾前一张出发）与单张升起缓动；2026-12-08 用户在面板调定。
  pileTailDuration: 1344,
  tailX1: 0.47,
  tailY1: 0.47,
  tailX2: 0.62,
  tailY2: 0.72,
  tailEaseX1: 0.2,
  tailEaseY1: 0.54,
  tailEaseX2: 0.63,
  tailEaseY2: 0.97,
  riseSlow: 2400,
  riseFast: 450,
  pileScale: 1.7,
  pileHeight: 0.56,
  pileSpread: 10,
  pileRoll: 5,
  pileDepth: 0.8,
  pileFloat: 4,
  pileFloatPeriod: 6000,
  gather: 700, // 点击后下沉聚拢的时长
  gatherScale: 0.85, // 聚拢后相对成型卡片的缩放
  gatherSpread: 1.5, // 聚拢后保留的位置错位，0 为对齐；2026-12-09 用户在面板调定
  gatherRoll: 1.2, // 聚拢后保留的最大歪斜角，0 为摆正
  deal: 120, // 远端先发牌，相邻距离组的出发间隔；2026-12-09 选定
  unfold: 1800, // 每张卡沿螺旋行进的时长
  // 沿轨道行进的 cubic-bezier 控制点，默认缓入缓出。
  unfoldX1: 0.42,
  unfoldY1: 0,
  unfoldX2: 0.58,
  unfoldY2: 1,
  startHeight: 0.85,
  startStep: 12,
  titleDelay: 350,
  titleFade: 1900,
  exit: 1500,
  exitStagger: 22,
  sink: 40,
  flight: 3,
  fade: 180,
};
export type Parameters = typeof defaults;
// 调参模式（?tune）下面板修改的参数暂存于此，重播后仍生效；正式访问不读取。
export const TUNE_KEY = "spiral-tune";
// 调参时加 &fixed：随机数改用固定种子，并跳过落叠，每次重播都从同一叠照片开始展开。
export const fixed = new URLSearchParams(location.search).has("fixed");
export function createRandom() {
  if (!fixed) return Math.random;
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
