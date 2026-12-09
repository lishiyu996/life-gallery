import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { memory, mountCanvas } from "./motion";
import MagneticButton from "../../components/MagneticButton";
import "./canvas.css";

const Tune = lazy(() => import("./Tune"));
export default function Canvas({ tune }: { tune: boolean }) {
  const surface = useRef<HTMLElement>(null),
    layer = useRef<HTMLDivElement>(null),
    vignette = useRef<HTMLDivElement>(null);
  const curtain = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof mountCanvas>>();
  useLayoutEffect(() => {
    engine.current = mountCanvas(
      surface.current!,
      layer.current!,
      memory.settings,
      vignette.current,
    );
    return () => engine.current?.dispose();
  }, []);
  return (
    <>
      <main ref={surface} className="photo-canvas" aria-label="无限画布">
        <div className="canvas-layer" ref={layer} />
        <div className="canvas-vignette" ref={vignette} aria-hidden="true" />
      </main>
      <div className="canvas-curtain" ref={curtain} aria-hidden="true" />
      <MagneticButton
        className="corner-control canvas-home"
        aria-label="返回首页"
        onClick={() => engine.current?.returnHome(curtain.current!)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 8H1m4-4L1 8l4 4" />
        </svg>
      </MagneticButton>
      {tune && (
        <Suspense fallback={null}>
          <Tune
            settings={memory.settings}
            update={(layout) =>
              layout ? engine.current?.rebuild() : engine.current?.wake()
            }
          />
        </Suspense>
      )}
    </>
  );
}
