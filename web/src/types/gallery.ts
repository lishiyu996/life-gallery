export type GalleryMode = "demo" | "placeholder" | "production";
export type PhotoOrientation = "landscape" | "portrait" | "square";

export interface PhotoExif {
  Make?: string;
  Model?: string;
  LensModel?: string;
  DateTimeOriginal?: string;
  ExposureTime?: number;
  FNumber?: number;
  ISO?: number;
  FocalLength?: number;
  FocalLengthIn35mmFormat?: number;
  ExposureCompensation?: number;
}

export interface GalleryPhoto {
  id: string;
  fileName: string;
  width: number;
  height: number;
  aspectRatio: number;
  orientation: PhotoOrientation;
  thumbWidth?: number;
  cardWidth?: number;
  viewWidth?: number;
  thumbUrl: string;
  cardUrl?: string;
  viewUrl: string;
  blurDataUrl: string;
  dominantColor: string;
  exif: PhotoExif | null;
}

export interface GallerySeries {
  title: string;
  slug: string;
  year: string | number | null;
  location: string | null;
  category: string | null;
  cover: string | null;
  draft: boolean;
  placeholder: boolean;
  source: string | null;
  author: string | null;
  statement: string;
  coverPhotoId: string | null;
  photos: GalleryPhoto[];
}

export interface GalleryStats {
  seriesCount: number;
  photoCount: number;
}

export type SpiralTier = "A" | "B" | "C";

export interface GalleryIndex {
  mode: GalleryMode;
  generatedAt: string;
  stats: GalleryStats;
  /** A 居中、B 次之、C 居外；旧索引的纯 id 按 C 处理。为空时按系列轮流取样。 */
  spiral?: Array<{ id: string; tier: SpiralTier } | string>;
  series: GallerySeries[];
}
