import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import type { GalleryPhoto, GallerySeries } from "../../types/gallery";
import { getDecodedImage, isImageDecoded, preloadImage } from "../preload";
import { seriesCover } from "../catalog";
import { composition } from "./composition";
import { candidates, sizes, orderedPhotos, warmSeriesPhotos } from "./images";
import { mountSeries } from "./motion";
import { siteConfig } from "../../site.config";
import "./series.css";

function markComplete(img: HTMLImageElement | null) {
  if (img?.complete && img.naturalWidth) img.parentElement?.classList.add("work-ready");
}

export default function Series({
  series,
  selected,
}: {
  series: GallerySeries;
  selected?: GalleryPhoto;
}) {
  const root = useRef<HTMLElement>(null),
    engine = useRef<ReturnType<typeof mountSeries>>();
  const photos = useMemo(() => orderedPhotos(series.photos, selected), [series, selected]);
  const cover = selected ?? seriesCover(series);
  const [cachedBase] = useState(() => cover && (
    (cover.cardUrl && getDecodedImage(cover.cardUrl)?.src) || getDecodedImage(cover.thumbUrl)?.src
  ));
  const [coverReady, setCoverReady] = useState(() => !cover || isImageDecoded(cover.viewUrl));
  useLayoutEffect(() => {
    if (cover) void preloadImage(cover.viewUrl, true);
    const warm = () => warmSeriesPhotos(photos);
    warm();
    window.addEventListener("resize", warm);
    return () => window.removeEventListener("resize", warm);
  }, [cover, photos]);
  const paragraph = series.statement.trim().split(/\n\s*\n/)[0];
  const words = Array.from(
    new Intl.Segmenter("zh-CN", { granularity: "word" }).segment(paragraph),
    (s) => s.segment,
  );
  const base = "#/series/" + encodeURIComponent(series.slug);
  useLayoutEffect(() => {
    engine.current = mountSeries(root.current!);
    return () => engine.current?.destroy();
  }, [series, selected]);
  function navigate(e: MouseEvent<HTMLAnchorElement>, first = false) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (first) engine.current?.scrollToTop();
    else engine.current?.leave(e.currentTarget.hash);
  }
  return (
    <main className="series-page" ref={root}>
      <div className="series-transition" aria-hidden="true" />
      <nav className="series-nav" aria-label="主导航">
        <a href="#/canvas" onClick={(e) => navigate(e)}>
          ← 返回画布
        </a>
        <span>
          {siteConfig.brand.secondary
            ? `${siteConfig.brand.primary} · ${siteConfig.brand.secondary}`
            : siteConfig.brand.primary}
        </span>
      </nav>
      <header className="series-cover">
        <h1>{series.title}</h1>
        {cover && (
          <div
            className="cover-space"
            style={{ aspectRatio: cover.aspectRatio }}
          >
            {cachedBase && (
              <div className="cover-layer cover-placeholder" aria-hidden="true">
                <img src={cachedBase} alt="" />
              </div>
            )}
            <img
              className={`cover-layer cover-base${coverReady ? " ready" : ""}`}
              fetchPriority="high"
              decoding="async"
              onLoad={async e => {
                const img = e.currentTarget;
                try { await img.decode(); } catch { if (!img.naturalWidth) return; }
                setCoverReady(true);
              }}
              src={cover.viewUrl}
              alt=""
            />
          </div>
        )}
      </header>
      {paragraph && (
        <p className="statement" aria-label={paragraph}>
          {words.map((word, i) => (
            <span className="word" aria-hidden="true" key={i}>
              {word}
            </span>
          ))}
        </p>
      )}
      <section className="works" aria-label={series.title + "作品"}>
        <div className="work-list">
          {photos.map((photo, i) => {
            const rule = composition[i % 10];
            return (
              <figure
                key={photo.id}
                className="work"
                data-photo={photo.id}
                style={
                  {
                    "--ar": photo.width / photo.height,
                    "--w": rule.width + "%",
                    "--align": rule.align,
                    "--left": (rule.align === "start" ? rule.margin : 0) + "%",
                    "--right": (rule.align === "end" ? rule.margin : 0) + "%",
                    "--z": (rule.curve ? 0 : rule.z) + "px",
                    zIndex: rule.layer,
                    aspectRatio: photo.width + "/" + photo.height,
                  } as CSSProperties
                }
              >
                <img
                  ref={markComplete}
                  onLoad={async e => {
                    const img = e.currentTarget;
                    try { await img.decode(); } catch { if (!img.naturalWidth) return; }
                    markComplete(img);
                  }}
                  srcSet={candidates(photo).map(([width, url]) => `${url} ${width}w`).join(", ") || undefined}
                  sizes={sizes(photo, rule.width)}
                  src={photo.viewUrl}
                  alt={series.title + " · " + (i + 1)}
                  width={photo.width}
                  height={photo.height}
                  loading="lazy"
                  decoding="async"
                />
                <span className="work-placeholder" aria-hidden="true" />
              </figure>
            );
          })}
        </div>
        <nav
          className="rail"
          aria-label="作品缩略图"
          style={{ "--count": series.photos.length } as CSSProperties}
        >
          {photos.map((photo, i) => {
            const rule = composition[i % 10];
            return (
              <a
                key={photo.id}
                href={base + "/" + encodeURIComponent(photo.id)}
                onPointerEnter={() => { void preloadImage(photo.viewUrl, true); }}
                onFocus={() => { void preloadImage(photo.viewUrl, true); }}
                onClick={(e) => navigate(e, i === 0)}
                aria-label={"第 " + (i + 1) + " 张"}
                style={
                  {
                    "--w": rule.thumbWidth + "%",
                    "--align": rule.align,
                    "--shift":
                      i % 10 === 0 ? "-5px" : rule.thumbOffset * 0.8 + "px",
                  } as CSSProperties
                }
              >
                <img src={photo.thumbUrl} alt="" loading="lazy" decoding="async" />
                <span />
              </a>
            );
          })}
        </nav>
      </section>
      <footer className="series-end">
        <a href="#/canvas" onClick={(e) => navigate(e)}>
          返回画布 ↑
        </a>
      </footer>
    </main>
  );
}
