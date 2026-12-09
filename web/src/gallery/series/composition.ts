export interface Composition {
  width: number;
  align: "start" | "center" | "end";
  margin: number;
  z: number;
  layer: number;
  thumbWidth: number;
  thumbOffset: number;
  curve?: [number, number, number, number];
}
// Curve entries are [start progress, start Y%, end progress, end Y%].
export const composition: Composition[] = [
  {
    width: 90,
    align: "start",
    margin: 0,
    z: -24,
    layer: 0,
    thumbWidth: 90,
    thumbOffset: -5,
    curve: [0, 10, 0.25, -10],
  },
  {
    width: 85,
    align: "end",
    margin: 0,
    z: 24,
    layer: 1,
    thumbWidth: 85,
    thumbOffset: 5,
  },
  {
    width: 80,
    align: "center",
    margin: 0,
    z: 48,
    layer: 0,
    thumbWidth: 80,
    thumbOffset: 0,
    curve: [0.2, -20, 0.46, 10],
  },
  {
    width: 95,
    align: "start",
    margin: 0,
    z: 24,
    layer: 1,
    thumbWidth: 95,
    thumbOffset: 0,
  },
  {
    width: 75,
    align: "start",
    margin: 5,
    z: -24,
    layer: 0,
    thumbWidth: 75,
    thumbOffset: -5,
    curve: [0.46, 10, 0.7, -10],
  },
  {
    width: 90,
    align: "end",
    margin: 0,
    z: 24,
    layer: 1,
    thumbWidth: 90,
    thumbOffset: 0,
  },
  {
    width: 80,
    align: "end",
    margin: 5,
    z: 48,
    layer: 2,
    thumbWidth: 90,
    thumbOffset: 5,
    curve: [0.64, -10, 0.8, 16],
  },
  {
    width: 100,
    align: "start",
    margin: 0,
    z: 24,
    layer: 0,
    thumbWidth: 100,
    thumbOffset: 0,
    curve: [0.7, -6, 0.9, 10],
  },
  {
    width: 80,
    align: "start",
    margin: 5,
    z: 24,
    layer: 2,
    thumbWidth: 80,
    thumbOffset: 5,
  },
  {
    width: 70,
    align: "end",
    margin: 0,
    z: 24,
    layer: 0,
    thumbWidth: 70,
    thumbOffset: 0,
    curve: [0.8, 2, 1, 12],
  },
];
