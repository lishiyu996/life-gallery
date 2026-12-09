import data from "../data/gallery.json";
import type { GalleryIndex, GalleryPhoto, GallerySeries } from "../types/gallery";

export const gallery = data as GalleryIndex;
export const categories = [...new Set(gallery.series.flatMap(({ category }) => category ? [category] : []))];
export const seriesCover = (series: GallerySeries) =>
  series.photos.find(({ id }) => id === series.coverPhotoId) ?? series.photos[0];

export function cardSize(photo: GalleryPhoto, longEdge: number) {
  const ratio = photo.aspectRatio;
  return { width: longEdge * Math.min(1, ratio), height: longEdge / Math.max(1, ratio) };
}

export function frameRatio(photo: GalleryPhoto) {
  const { width, height } = photo;
  const common = [[1, 1], [2, 3], [3, 2], [3, 4], [4, 3], [4, 5], [5, 4], [9, 16], [16, 9], [2, 1], [1, 2]];
  const standard = common.find(([w, h]) => Math.abs((width / height) / (w / h) - 1) < 0.012);
  if (standard) return standard.join(":");

  let a = width;
  let b = height;
  while (b) [a, b] = [b, a % b];
  return `${width / a}:${height / a}`;
}

export const numberLabel = (value: number) => String(value).padStart(2, "0");

export function representativePhotos(series: GallerySeries[]) {
  const selections = series.map((item) => {
    const count = Math.min(6, item.photos.length);
    return Array.from({ length: count }, (_, index) => {
      const sourceIndex = count === 1 ? 0 : Math.round(index * (item.photos.length - 1) / (count - 1));
      return { series: item, photo: item.photos[sourceIndex] };
    });
  });
  return Array.from({ length: 6 }, (_, row) =>
    selections.flatMap((selection) => selection[row] ?? [])).flat();
}
