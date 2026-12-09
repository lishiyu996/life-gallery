import { gallery } from "../catalog";
import type { GalleryPhoto } from "../../types/gallery";

export const defaults = {
  columnsAcross: 3.12,
  gapRatio: 0.014,
  dome: 0.05,
  parallax: true,
  lensGain: 0.07,
  lensRadius: 1.6,
  vignette: 0.72,
  focusRadius: 0.64,
  spotFollow: true,
  follow: 0.1,
  drag: 1.5,
  touch: 2.5,
};
export type Settings = typeof defaults;
export type Point = { x: number; y: number };
export const mod = (n: number, period: number) =>
  ((n % period) + period) % period;
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

export function makeLayout(width: number, p: Settings) {
  const w = clamp(width / p.columnsAcross, 245, 560);
  const gap = Math.max(4, w * p.gapRatio),
    pitch = w + gap;
  const groups = gallery.series.filter((s) => s.photos.length);
  const laneCount = Math.max(1, Math.min(3, groups.length));
  const stripes = Math.ceil((width / pitch + 2) / laneCount);
  type Row = {
    series: (typeof groups)[number];
    photo: GalleryPhoto;
    h: number;
    top: number;
    block: number;
  };
  const columns = Array.from({ length: stripes * laneCount }, () => ({
    rows: [] as Row[],
    total: 0,
    phase: 0,
  }));
  const blocks = Math.max(0, ...groups.map((series) => series.photos.length));
  for (let block = 0; block < blocks; block++) {
    const start = (block % stripes) * laneCount;
    const lanes = columns.slice(start, start + laneCount);
    for (const series of groups) {
      const photo = series.photos[block];
      if (!photo) continue;
      // Check both neighbours because each column wraps back to its first row.
      const candidates = lanes.filter(({ rows }) =>
        rows.at(-1)?.series !== series && rows[0]?.series !== series,
      );
      const pool = candidates.length ? candidates : lanes.filter(
        ({ rows }) => rows.at(-1)?.series !== series,
      );
      const column = (pool.length ? pool : lanes).reduce(
        (best, next) => next.total < best.total ? next : best,
      );
      const h = w / photo.aspectRatio;
      column.rows.push({ series, photo, h, top: column.total, block });
      column.total += h + gap;
    }
  }
  for (const column of columns) {
    if (column.rows.length > 2) column.phase = (column.rows[0].h + gap) / 2;
  }
  return { w, gap, pitch, columns: columns.filter((column) => column.rows.length) };
}

export function randomPhotoPosition(layout: ReturnType<typeof makeLayout>): Point {
  const count = layout.columns.reduce((sum, column) => sum + column.rows.length, 0);
  let index = Math.floor(Math.random() * count);
  for (const [col, column] of layout.columns.entries()) {
    if (index < column.rows.length) {
      const row = column.rows[index];
      return {
        x: -col * layout.pitch,
        y: column.phase - row.top - (row.h + layout.gap) / 2,
      };
    }
    index -= column.rows.length;
  }
  return { x: 0, y: 0 };
}

export function imageSource(photo: GalleryPhoto, target: number) {
  const longEdgeWidth = (edge: number) =>
    Math.round(
      Math.min(photo.width, edge * Math.min(1, photo.width / photo.height)),
    );
  const sizes = [
    { url: photo.thumbUrl, width: longEdgeWidth(640) },
    ...(photo.cardUrl
      ? [{ url: photo.cardUrl, width: Math.min(photo.width, 1200) }]
      : []),
    { url: photo.viewUrl, width: longEdgeWidth(2200) },
  ].sort((a, b) => a.width - b.width);
  return (sizes.find((s) => s.width >= target) ?? sizes[sizes.length - 1]).url;
}
