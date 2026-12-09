import type { GalleryPhoto } from "../../types/gallery";
import { preloadImage } from "../preload";
import { composition } from "./composition";

export function candidates(photo: GalleryPhoto) {
  const widths = new Map<number, string>();
  if (photo.thumbWidth) widths.set(photo.thumbWidth, photo.thumbUrl);
  if (photo.cardWidth && photo.cardUrl) widths.set(photo.cardWidth, photo.cardUrl);
  if (photo.viewWidth) widths.set(photo.viewWidth, photo.viewUrl);
  return [...widths].sort(([a], [b]) => a - b);
}

export function sizes(photo: GalleryPhoto, percent: number) {
  const ratio = percent / 100;
  return `(max-width: 767px) calc(100vw - 48px), min(${1200 * ratio}px, calc(${percent}vw - ${308 * ratio}px), ${90 * photo.width / photo.height}vh)`;
}

export function orderedPhotos(photos: GalleryPhoto[], first?: GalleryPhoto) {
  return first ? [first, ...photos.filter(photo => photo.id !== first.id)] : photos;
}

export function warmSeriesPhotos(photos: GalleryPhoto[], includeViews = false) {
  photos.forEach((photo, index) => {
    const percent = composition[index % composition.length].width;
    const width = innerWidth <= 767 ? innerWidth - 48 : Math.min(
      Math.min(1200, innerWidth - 308) * percent / 100,
      innerHeight * 0.9 * photo.width / photo.height,
    );
    const target = candidates(photo).find(([w]) => w >= width * devicePixelRatio);
    void preloadImage(target?.[1] ?? photo.viewUrl, index < 2);
    void preloadImage(photo.thumbUrl);
    if (includeViews) void preloadImage(photo.viewUrl);
  });
}
