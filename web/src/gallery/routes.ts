import { useSyncExternalStore } from "react";
import { gallery } from "./catalog";

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}
export function useGalleryRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  const [path, query] = hash.slice(1).split("?");
  const tune =
    new URLSearchParams(location.search).has("tune") ||
    new URLSearchParams(query).has("tune");
  if (path === "/canvas") return { mode: "canvas", tune } as const;
  const match = /^\/series\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (match) {
    const series = gallery.series.find(
      (item) => encodeURIComponent(item.slug) === match[1],
    );
    if (series)
      return {
        mode: "series",
        series,
        photo: series.photos.find((p) => encodeURIComponent(p.id) === match[2]),
      } as const;
  }
  return { mode: "spiral", tune } as const;
}
