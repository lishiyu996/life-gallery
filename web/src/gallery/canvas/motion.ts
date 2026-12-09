import { getDecodedImage, preloadImage, preloadSeriesChunk, replaceBuffer, keepCanvasImages } from "../preload";
import { clamp, defaults, imageSource, makeLayout, mod, randomPhotoPosition } from "./layout";
import { orderedPhotos, warmSeriesPhotos } from "../series/images";
import type { GalleryPhoto, GallerySeries } from "../../types/gallery";
import type { Point, Settings } from "./layout";
import { homography, inset, intersects, project } from "./projection";

export const memory = {
  planned: null as { width: number; point: Point } | null,
  position: null as Point | null,
  settings: { ...defaults },
};
// paint() puts the plane origin at the viewport centre: the viewport half-height
// cancels, while each column wraps vertically at its own (different) period.
function rankedCanvasUrls(layout: ReturnType<typeof makeLayout>, point: Point) {
  const { pitch, columns, gap, w } = layout;
  const wrap = (offset: number, period: number) => mod(offset + period / 2, period) - period / 2;
  const targetWidth = w * Math.min(devicePixelRatio, 2);
  return columns.flatMap((column, col) => {
    const dx = wrap(point.x + col * pitch, columns.length * pitch);
    return column.rows.map(row => {
      const dy = wrap(point.y - column.phase + row.top + (row.h + gap) / 2, column.total);
      return { url: imageSource(row.photo, targetWidth), distance: dx * dx + dy * dy };
    });
  }).sort((a, b) => a.distance - b.distance).map(item => item.url);
}

export function warmCanvasFromEntry(viewportWidth: number, viewportHeight: number) {
  if (viewportWidth <= 0 || viewportHeight <= 0) return;
  const layout = makeLayout(viewportWidth, memory.settings);
  if (!memory.position && memory.planned?.width !== viewportWidth) {
    memory.planned = { width: viewportWidth, point: randomPhotoPosition(layout) };
  }
  const urls = rankedCanvasUrls(layout, memory.position ?? memory.planned!.point);
  keepCanvasImages(urls);
  for (const url of urls.slice(0, 36)) void preloadImage(url, false);
  replaceBuffer(urls.slice(36));
  void preloadSeriesChunk().catch(() => {});
}
type Tile = { link: HTMLAnchorElement; img: HTMLImageElement };
export function mountCanvas(
  surface: HTMLElement,
  layer: HTMLElement,
  p: Settings,
  vignette?: HTMLElement | null,
) {
  const signal = new AbortController(),
    opts = { signal: signal.signal };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = surface.clientWidth,
    height = surface.clientHeight,
    layout = makeLayout(width, p);
  const planned = memory.planned;
  const start = memory.position ?? (planned?.width === width ? planned.point : randomPhotoPosition(layout));
  // React development mode replays mount effects before this microtask.
  queueMicrotask(() => { if (!signal.signal.aborted && memory.planned === planned) memory.planned = null; });
  let bufferTarget: Point | undefined;
  let x = start.x,
    y = start.y,
    tx = x,
    ty = y;
  let cursor = { x: 0, y: 0 },
    desired = { ...cursor },
    spot = { x: 0, y: 0 },
    hover = false,
    lens = 0,
    vignetteKey = "";
  let frame = 0,
    frames = 0,
    last = 0,
    leaving = false,
    revision = 0;
  let pointer: null | {
    id: number;
    start: Point;
    target: Point;
    mult: number;
    max: number;
    link: HTMLAnchorElement | null;
  } = null;
  const tiles = new Map<string, Tile>();
  const covers = new WeakMap<HTMLAnchorElement, { series: GallerySeries; photo: GalleryPhoto }>();
  let hoverTimer = 0;
  const warmChunk = () => { void preloadSeriesChunk().catch(() => {}); };
  const chunkTimer = window.setTimeout(warmChunk, 300);
  function warmCover(link: HTMLAnchorElement) {
    const item = covers.get(link);
    if (item && link.isConnected) {
      void preloadImage(item.photo.viewUrl, true);
      warmSeriesPhotos(orderedPhotos(item.series.photos, item.photo), true);
      warmChunk();
    }
  }
  const animations = new Set<Animation>();
  function play(
    el: HTMLElement,
    keys: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    const animation = el.animate(keys, options);
    animations.add(animation);
    animation.finished.then(
      () => animations.delete(animation),
      () => animations.delete(animation),
    );
    return animation;
  }
  const debug = import.meta.env.DEV;
  const projection = (px: number, py: number) =>
    project(
      px,
      py,
      width,
      height,
      p.dome,
      cursor,
      lens * p.lensGain,
      layout.pitch * p.lensRadius,
    );
  // Different tile heights create T-junctions. Projecting a long edge and two
  // short edges as independent chords leaves a wedge. Fit one straight seam
  // per column boundary; retain each corner's projected height on that seam.
  // The anchors meet the radial projection exactly along the viewport diagonals.
  function columnEdge(px: number) {
    const reach = height * 0.5 * clamp(Math.abs(px) / (width * 0.5), 0.12, 1);
    const a = projection(px, -reach),
      b = projection(px, reach);
    const slope = (b.x - a.x) / (b.y - a.y);
    return (py: number) => {
      const projected = projection(px, py);
      return { x: a.x + (projected.y - a.y) * slope, y: projected.y };
    };
  }
  function paint(arriving = false) {
    const { pitch, w, gap, columns } = layout;
    const targetWidth = w * Math.min(devicePixelRatio, 2);
    const kept = new Set<string>();
    // Work in unbounded column coordinates, then address a finite photo
    // sequence modulo its period. A short column may repeat within one view.
    const left = width / 2 + x - pitch / 2;
    // Keep one neighboring row/column ready, with extra room toward the
    // current movement target. Use plane coordinates before dome projection.
    const aheadX = clamp(x - tx, -pitch, pitch);
    const aheadY = clamp(y - ty, -pitch, pitch);
    const minX = -pitch + Math.min(0, aheadX);
    const maxX = width + pitch + Math.max(0, aheadX);
    const minY = -pitch + Math.min(0, aheadY);
    const maxY = height + pitch + Math.max(0, aheadY);
    const first = Math.floor((minX - left) / pitch),
      lastCol = Math.ceil((maxX - left) / pitch) - 1;
    let rightEdge = columnEdge(left + first * pitch - width / 2);
    for (let col = first; columns.length && col <= lastCol; col++) {
      const column = columns[mod(col, columns.length)];
      const px = left + col * pitch - width / 2;
      const leftEdge = rightEdge;
      rightEdge = columnEdge(px + pitch);
      if (!column.total) continue;
      const origin = y + height / 2 - column.phase;
      const firstCycle = Math.floor((minY - origin) / column.total);
      const lastCycle = Math.floor((maxY - origin) / column.total);
      for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
        for (const [row, item] of column.rows.entries()) {
          const sy = origin + cycle * column.total + item.top,
            span = item.h + gap;
          if (sy > maxY || sy + span < minY) continue;
          const py = sy - height / 2;
          const quad = inset(
            [
              leftEdge(py),
              rightEdge(py),
              rightEdge(py + span),
              leftEdge(py + span),
            ],
            gap / 2,
          );
          const visible = intersects(quad, width, height);
          const url = imageSource(item.photo, targetWidth);
          if (!visible) {
            continue;
          }
          const key = [col, cycle, row].join("/");
          kept.add(key);
          let tile = tiles.get(key);
          if (!tile) {
            const link = document.createElement("a"),
              img = document.createElement("img");
            link.className = "canvas-photo";
            link.href =
              "#/series/" +
              encodeURIComponent(item.series.slug) +
              "/" +
              encodeURIComponent(item.photo.id);
            link.setAttribute(
              "aria-label",
              item.series.title + " · " + item.photo.fileName,
            );
            link.dataset.series = item.series.slug;
            link.dataset.photo = item.photo.id;
            link.dataset.column = String(col);
            link.dataset.block = String(item.block);
            link.style.cssText = `width:${w}px;height:${item.h}px;border-radius:${(w * 16.554) / 458}px`;
            covers.set(link, item);
            img.alt = "";
            img.draggable = false;
            link.draggable = false;
            img.decoding = "async";
            img.fetchPriority = "high";
            const cached = getDecodedImage(url);
            if (cached) {
              img.src = cached.src;
              img.classList.add("decoded");
            } else {
              void preloadImage(url).then(image => {
                if (!link.isConnected) return;
                img.src = url;
                if (image) img.classList.add("decoded");
                else img.onload = () => img.classList.add("decoded");
              });
            }
            link.append(img);
            layer.append(link);
            tile = { link, img };
            tiles.set(key, tile);
          }
          if (debug) {
            tile.link.dataset.planeX = String(px);
            tile.link.dataset.planeY = String(py);
          }
          tile.link.style.transform = homography(quad, w, item.h);
          const shortSide = Math.min(w, item.h);
          const travel = p.parallax
            ? Math.min(12, shortSide * 0.025) * lens
            : 0;
          const dx =
            clamp((cursor.x - px - pitch / 2) / (pitch * 1.5), -1, 1) * travel;
          const dy =
            clamp((cursor.y - py - span / 2) / (pitch * 1.5), -1, 1) * travel;
          const scale = 1 + (2 * travel) / shortSide;
          tile.img.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
          if (arriving) {
            const cx = px + pitch / 2,
              cy = py + span / 2,
              dir = Math.atan2(cy, cx);
            const radius = Math.hypot(width, height) + Math.hypot(w, item.h);
            tile.link.tabIndex = -1;
            const arrival = play(
              tile.link,
              reduced.matches
                ? [{ opacity: 0 }, { opacity: 1 }]
                : [
                    {
                      translate: `${radius * Math.cos(dir)}px ${radius * Math.sin(dir)}px`,
                      rotate: `${Math.random() * 70 - 35}deg`,
                    },
                    { translate: "0px 0px", rotate: "0deg" },
                  ],
              {
                duration: reduced.matches ? 160 : 1450,
                delay: reduced.matches ? 0 : Math.random() * 160,
                fill: "backwards",
                easing: "cubic-bezier(.2,.7,.25,1)",
              },
            );
            const link = tile.link;
            arrival.finished.then(
              () => {
                link.tabIndex = 0;
              },
              () => {},
            );
          }
        }
      }
    }
    for (const [key, tile] of tiles)
      if (!kept.has(key)) {
        tile.link.remove();
        tiles.delete(key);
      }
    if (!bufferTarget || Math.hypot(tx - bufferTarget.x, ty - bufferTarget.y) >= pitch / 2) {
      const urls = rankedCanvasUrls(layout, { x: tx, y: ty });
      if (!bufferTarget) keepCanvasImages(urls);
      bufferTarget = { x: tx, y: ty };
      replaceBuffer(urls);
    }
    if (vignette) {
      const alpha = clamp(p.vignette, 0, 0.96);
      if (alpha <= 0.001) {
        if (vignetteKey !== "off") {
          vignette.style.display = "none";
          vignetteKey = "off";
        }
      } else {
        const nextKey = `${width}|${height}|${alpha.toFixed(3)}|${p.focusRadius.toFixed(3)}`;
        if (vignetteKey !== nextKey) {
          const r = Math.max(
            180,
            Math.hypot(width, height) * 0.5 * p.focusRadius,
          );
          vignette.style.display = "block";
          vignette.style.background = `radial-gradient(circle ${r.toFixed(1)}px at 50% 50%, rgba(8,9,11,0) 0%, rgba(8,9,11,0) 28%, rgba(8,9,11,${(alpha * 0.22).toFixed(3)}) 52%, rgba(8,9,11,${(alpha * 0.58).toFixed(3)}) 76%, rgba(8,9,11,${(alpha * 0.86).toFixed(3)}) 100%, rgba(8,9,11,${alpha.toFixed(3)}) 135%)`;
          vignetteKey = nextKey;
        }
        const sx = p.spotFollow ? spot.x : 0;
        const sy = p.spotFollow ? spot.y : 0;
        vignette.style.transform = `translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0)`;
        if (arriving && !reduced.matches) {
          play(vignette, [{ opacity: 0 }, { opacity: 1 }], {
            duration: 950,
            easing: "ease-out",
            fill: "backwards",
          });
        }
      }
    }
  }
  function tick(now: number) {
    frame = 0;
    frames++;
    const steps = clamp(now - last, 1, 40) / 16.67;
    last = now;
    const follow = (v: number, t: number, base: number, eps: number) =>
      Math.abs(v - t) < eps ? t : t + (v - t) * base ** steps;
    x = reduced.matches ? tx : follow(x, tx, 1 - p.follow, 0.08);
    y = reduced.matches ? ty : follow(y, ty, 1 - p.follow, 0.08);
    const activeLens = p.lensGain > 0 || p.parallax;
    const cursorGoal = activeLens ? desired : { x: 0, y: 0 };
    cursor = reduced.matches
      ? { ...cursorGoal }
      : {
          x: follow(cursor.x, cursorGoal.x, 0.88, 0.1),
          y: follow(cursor.y, cursorGoal.y, 0.88, 0.1),
        };
    const spotGoal =
      hover && p.spotFollow && !reduced.matches ? desired : { x: 0, y: 0 };
    spot = reduced.matches
      ? { ...spotGoal }
      : {
          x: follow(spot.x, spotGoal.x, 0.88, 0.15),
          y: follow(spot.y, spotGoal.y, 0.88, 0.15),
        };
    const goal =
      hover && activeLens && !reduced.matches
        ? 1 / (1 + Math.hypot(tx - x, ty - y) / 40)
        : 0;
    lens = reduced.matches ? 0 : follow(lens, goal, 0.92, 0.009);
    paint();
    if (
      x !== tx ||
      y !== ty ||
      cursor.x !== cursorGoal.x ||
      cursor.y !== cursorGoal.y ||
      spot.x !== spotGoal.x ||
      spot.y !== spotGoal.y ||
      lens !== goal
    )
      frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (frame || leaving || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function rebuild() {
    width = surface.clientWidth;
    height = surface.clientHeight;
    layout = makeLayout(width, p);
    bufferTarget = undefined;
    revision++;
    for (const tile of tiles.values()) tile.link.remove();
    tiles.clear();
    paint();
    wake();
  }
  function open(link: HTMLAnchorElement) {
    if (leaving || !link.isConnected) return;
    warmCover(link);
    replaceBuffer([]);
    leaving = true;
    cancelAnimationFrame(frame);
    frame = 0;
    memory.position = { x, y };
    const r = link.getBoundingClientRect();
    layer.style.transformOrigin = `${r.x + r.width / 2}px ${r.y + r.height / 2}px`;
    if (vignette && p.vignette > 0.001) {
      play(vignette, [{ opacity: 1 }, { opacity: 0 }], {
        duration: reduced.matches ? 160 : 450,
        easing: "ease-out",
        fill: "forwards",
      });
    }
    const end = play(
      layer,
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: reduced.matches ? "scale(1)" : "scale(2.8)", opacity: 0 },
      ],
      {
        duration: reduced.matches ? 160 : 650,
        easing: "cubic-bezier(.65,0,.25,1)",
        fill: "forwards",
      },
    );
    end.finished.then(
      () => {
        if (!signal.signal.aborted) location.hash = link.hash;
      },
      () => {},
    );
  }
  const linkAt = (node: EventTarget | null) =>
    node instanceof Element
      ? node.closest<HTMLAnchorElement>(".canvas-photo")
      : null;
  surface.addEventListener("pointerover", e => {
    const link = linkAt(e.target);
    if (!link || link === linkAt(e.relatedTarget) || e.pointerType !== "mouse") return;
    clearTimeout(hoverTimer);
    hoverTimer = window.setTimeout(() => warmCover(link), 60);
  }, opts);
  surface.addEventListener("pointerout", e => {
    if (linkAt(e.target) !== linkAt(e.relatedTarget)) clearTimeout(hoverTimer);
  }, opts);
  surface.addEventListener(
    "pointerdown",
    (e) => {
      if (
        leaving ||
        pointer ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey
      )
        return;
      pointer = {
        id: e.pointerId,
        start: { x: e.clientX, y: e.clientY },
        target: { x: tx, y: ty },
        mult: e.pointerType === "touch" ? p.touch : p.drag,
        max: 0,
        link: linkAt(e.target),
      };
      if (pointer.link) warmCover(pointer.link);
      surface.setPointerCapture(e.pointerId);
    },
    opts,
  );
  surface.addEventListener(
    "pointermove",
    (e) => {
      if (leaving) return;
      if (e.pointerType === "mouse") {
        desired = { x: e.clientX - width / 2, y: e.clientY - height / 2 };
        hover =
          e.clientX >= 0 &&
          e.clientX < width &&
          e.clientY >= 0 &&
          e.clientY < height;
      }
      if (pointer?.id === e.pointerId) {
        const dx = e.clientX - pointer.start.x,
          dy = e.clientY - pointer.start.y;
        pointer.max = Math.max(pointer.max, Math.hypot(dx, dy));
        tx = pointer.target.x + dx * pointer.mult;
        ty = pointer.target.y + dy * pointer.mult;
        wake();
      } else if (p.lensGain > 0 || p.parallax || p.spotFollow) {
        wake();
      }
    },
    opts,
  );
  surface.addEventListener(
    "pointerup",
    (e) => {
      if (pointer?.id !== e.pointerId) return;
      const { max, start, link } = pointer;
      pointer = null;
      if (
        link &&
        Math.max(max, Math.hypot(e.clientX - start.x, e.clientY - start.y)) < 7
      )
        open(link);
    },
    opts,
  );
  surface.addEventListener(
    "lostpointercapture",
    () => {
      pointer = null;
    },
    opts,
  );
  surface.addEventListener(
    "pointerleave",
    () => {
      hover = false;
      wake();
    },
    opts,
  );
  surface.addEventListener(
    "click",
    (e) => {
      const link = linkAt(e.target);
      if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        if (!e.detail) open(link);
      }
    },
    opts,
  );
  surface.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || leaving) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
      tx -= e.deltaX * unit;
      ty -= e.deltaY * unit;
      wake();
    },
    { ...opts, passive: false },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        leaving ||
        (e.target instanceof Element && e.target.closest(".panel, button"))
      )
        return;
      const step = layout.pitch * 0.7;
      switch (e.key) {
        case "ArrowLeft":
          tx += step;
          break;
        case "ArrowRight":
          tx -= step;
          break;
        case "ArrowUp":
        case "PageUp":
          ty += step;
          break;
        case "ArrowDown":
        case "PageDown":
          ty -= step;
          break;
        case " ":
          if (linkAt(e.target)) open(linkAt(e.target)!);
          else ty += (e.shiftKey ? 1 : -1) * height * 0.85;
          break;
        case "Home":
          tx = ty = 0;
          break;
        default:
          return;
      }
      e.preventDefault();
      wake();
    },
    opts,
  );
  window.addEventListener("resize", rebuild, opts);
  reduced.addEventListener("change", wake, opts);
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else wake();
    },
    opts,
  );
  if (debug) {
    Object.defineProperty(window, "__canvasDebug", {
      configurable: true,
      get: () => ({
        x,
        y,
        tx,
        ty,
        lens,
        spot,
        vignette: p.vignette,
        frames,
        scheduled: !!frame,
        revision,
        w: layout.w,
        gap: layout.gap,
        periods: layout.columns.map((c) => c.total),
        blocks: () =>
          layout.columns.flatMap((c, column) =>
            c.rows.map((r) => ({
              column,
              block: r.block,
              slug: r.series.slug,
              id: r.photo.id,
            })),
          ),
        project: (px: number, py: number) => projection(px, py),
      }),
    });
  }
  paint(!memory.position);
  return {
    rebuild,
    wake,
    returnHome(curtain: HTMLElement) {
      if (leaving) return;
      leaving = true;
      if (reduced.matches) {
        location.hash = "/";
        return;
      }
      curtain.style.pointerEvents = "auto";
      const fade = play(curtain, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 750, easing: "ease-in-out", fill: "forwards",
      });
      fade.finished.then(() => {
        if (!signal.signal.aborted) location.hash = "/";
      }, () => {});
    },
    dispose() {
      clearTimeout(hoverTimer);
      clearTimeout(chunkTimer);
      replaceBuffer([]);
      signal.abort();
      cancelAnimationFrame(frame);
      animations.forEach((a) => a.cancel());
      layer.replaceChildren();
      Reflect.deleteProperty(window, "__canvasDebug");
    },
  };
}
