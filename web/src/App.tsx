import { useGalleryRoute } from "./gallery/routes";
import Canvas from "./gallery/canvas/Canvas";
import { memory } from "./gallery/canvas/motion";
import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import Spiral from "./gallery/spiral/Spiral";
import GlobalAudio, { type AudioControl } from "./components/GlobalAudio";
import { preloadSeriesChunk } from "./gallery/preload";
import { siteConfig } from "./site.config";

const Series = lazy(preloadSeriesChunk);
export default function App() {
  const route = useGalleryRoute();
  const [gatePending, setGatePending] = useState(() => route.mode === "spiral");
  const audio = useRef<AudioControl>(null);
  const gateOpen = gatePending && route.mode === "spiral";
  useLayoutEffect(() => {
    if (siteConfig.title) document.title = siteConfig.title;
    const accent = siteConfig.accentColor?.trim();
    if (accent) {
      document.documentElement.style.setProperty("--color-accent", accent);
    } else {
      document.documentElement.style.removeProperty("--color-accent");
    }
  }, []);
  function enter() {
    audio.current?.choose(true);
    setGatePending(false);
  }
  useLayoutEffect(() => {
    if (route.mode === "spiral") memory.position = null;
    else setGatePending(false);
  }, [route.mode]);
  return (
    <>
      {route.mode === "canvas" ? (
        <Canvas tune={route.tune} />
      ) : route.mode === "spiral" ? (
        <Spiral tune={route.tune} gateOpen={gateOpen} onEnter={enter} />
      ) : (
        <Suspense fallback={null}>
          <Series
            key={JSON.stringify([route.series.slug, route.photo?.id])}
            series={route.series}
            selected={route.photo}
          />
        </Suspense>
      )}
      <GlobalAudio ref={audio} gateOpen={gateOpen} />
    </>
  );
}
