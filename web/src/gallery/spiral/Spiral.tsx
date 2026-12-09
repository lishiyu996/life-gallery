import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import type { GalleryPhoto, SpiralTier } from "../../types/gallery";
import { gallery } from "../catalog";
import { createRandom, defaults, TUNE_KEY } from "./parameters";
import { warmCanvasFromEntry } from "../canvas/motion";
import { warmEntryAudio } from "../../components/GlobalAudio";
import { replaceBuffer } from "../preload";
import { siteConfig } from "../../site.config";
import { animate } from "./animate";

const Panel = lazy(() => import("./Tune"));
// 螺旋开场最多放 20 张，清单超出时按 A → B → C 优先级截取，避免展开时过密。
const SPIRAL_LIMIT = 20;
const tiers = new Map<GalleryPhoto, SpiralTier>();
const random = createRandom();
function selectPhotos() {
  const byId = new Map(gallery.series.flatMap(({ photos }) => photos.map((p) => [p.id, p] as const)));
  const groups: Record<SpiralTier, GalleryPhoto[]> = { A: [], B: [], C: [] };
  for (const entry of gallery.spiral ?? []) {
    const { id, tier } = typeof entry === "string" ? { id: entry, tier: "C" as const } : entry;
    const photo = byId.get(id);
    if (photo) {
      groups[tier].push(photo);
      tiers.set(photo, tier);
    }
  }
  const ranked = [...shuffle(groups.A), ...shuffle(groups.B), ...shuffle(groups.C)].slice(0, SPIRAL_LIMIT);
  if (!ranked.length) {
    const sample = shuffle(samplePhotos());
    return { arranged: sample, cover: sample[Math.floor((sample.length - 1) / 2)] };
  }

  const center = (ranked.length - 1) / 2;
  // 稳定排序保留洗牌后的左右次序，让等距的上下位置都有机会先取。
  const slots = shuffle(ranked.map((_, i) => i))
    .sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
  const arranged: GalleryPhoto[] = [];
  slots.forEach((slot, i) => { arranged[slot] = ranked[i]; });
  // 洗牌后的首张五星照片落在最靠中间的位置，同时作为照片叠的封面。
  return { arranged, cover: ranked[0] };
}
function samplePhotos() {
  const groups = gallery.series.map(({ photos }) => ({ photos, count: 0 }));
  let remaining = SPIRAL_LIMIT;
  while (remaining && groups.some((g) => g.count < g.photos.length)) {
    for (const g of groups)
      if (remaining && g.count < g.photos.length) {
        g.count++;
        remaining--;
      }
  }
  return groups.flatMap(({ photos, count }) =>
    Array.from(
      { length: count },
      (_, i) => photos[Math.round(((i + 0.5) * photos.length) / count - 0.5)],
    ),
  );
}
function shuffle<T>(picks: T[]) {
  for (let i = picks.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [picks[i], picks[j]] = [picks[j], picks[i]];
  }
  return picks;
}
const { arranged: photos, cover } = selectPhotos();
let visited = false;

export default function Spiral({ tune, gateOpen, onEnter }: {
  tune: boolean;
  gateOpen: boolean;
  onEnter: () => void;
}) {
  const [gated] = useState(gateOpen);
  const [ready, setReady] = useState(false);
  const [showPrompt, setShowPrompt] = useState(gateOpen);
  const entered = useRef(false);
  const entry = useRef<HTMLButtonElement>(null);
  function enter() {
    if (entered.current) return;
    entered.current = true;
    onEnter();
  }
  useLayoutEffect(() => {
    if (!gateOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof Element && event.target.closest("button,.panel")) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        // 同一次按键不再传给螺旋，避免进入后立即触发离场。
        event.stopImmediatePropagation();
        entry.current?.click();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gateOpen]);
  const [returning] = useState(visited);
  const [params] = useState(() => {
    if (!tune) return { ...defaults };
    try {
      const stored: Record<string, number> = JSON.parse(localStorage.getItem(TUNE_KEY) ?? "{}");
      // 只取仍存在的参数，已删除的旧参数忽略。
      return {
        ...defaults,
        ...Object.fromEntries(Object.entries(stored).filter(([key]) => key in defaults)),
      };
    } catch {
      return { ...defaults };
    }
  });
  const scene = useRef<HTMLElement>(null);
  const controller = useRef<ReturnType<typeof animate>>();
  useLayoutEffect(() => {
    visited = true;
    controller.current = animate(scene.current!, params, {
      returning,
      gated,
      onReady: () => setReady(true),
    });
    return () => controller.current?.dispose();
  }, [params, returning, gated]);
  useLayoutEffect(() => {
    if (gated && !gateOpen) controller.current?.release();
  }, [gated, gateOpen]);
  useLayoutEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    function waitSpiralThumbs() {
      const pending = [...scene.current!.querySelectorAll<HTMLImageElement>(".card img")]
        .filter(image => !image.complete);
      if (!pending.length) return Promise.resolve();
      return new Promise<void>(resolve => {
        let remaining = pending.length;
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(done, 800);
        controller.signal.addEventListener("abort", done, { once: true });
        for (const image of pending) {
          const settled = () => { if (--remaining === 0) done(); };
          image.addEventListener("load", settled, options);
          image.addEventListener("error", settled, options);
        }
      });
    }
    let started = false;
    const warm = () => warmCanvasFromEntry(innerWidth, innerHeight);
    void Promise.all([warmEntryAudio(), waitSpiralThumbs()]).then(() => {
      if (started || controller.signal.aborted) return;
      started = true;
      warm();
      window.addEventListener("resize", warm, options);
    });
    return () => {
      controller.abort();
      if (started) replaceBuffer([]);
    };
  }, []);
  return (
    <main ref={scene} className={returning ? "spiral spiral-return" : "spiral"}>
      <div className="axis" aria-hidden="true">
        {photos.map((photo) => (
          <div
            className="card"
            key={photo.thumbUrl}
            data-cover={photo === cover ? "" : undefined}
            data-tier={tiers.get(photo)}
            style={{ backgroundColor: photo.dominantColor }}
          >
            <img src={photo.thumbUrl} alt="" draggable={false} />
          </div>
        ))}
      </div>
      <h1 className="wordmark">
        {siteConfig.brand.primary}
        {siteConfig.brand.secondary ? (
          <>
            {" "}
            <span>·</span> {siteConfig.brand.secondary}
          </>
        ) : null}
      </h1>
      {showPrompt && (
        <div className={`entry-gate${ready ? " is-ready" : ""}${gateOpen ? "" : " is-entering"}`}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && !gateOpen) setShowPrompt(false);
          }}>
          <button type="button" ref={entry} className="entry-sound"
            disabled={!gateOpen || !ready} onClick={enter}>
            <span>{siteConfig.entryLabel}</span>
          </button>
        </div>
      )}
      {tune && (
        <Suspense fallback={null}>
          <Panel params={params} update={() => controller.current?.wake()} />
        </Suspense>
      )}
    </main>
  );
}
