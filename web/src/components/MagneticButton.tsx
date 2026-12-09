import { useRef } from "react";
import type { ComponentPropsWithoutRef, PointerEvent as ReactPointerEvent, Ref } from "react";
import "./global-audio.css";

type Props = ComponentPropsWithoutRef<"button"> & { buttonRef?: Ref<HTMLButtonElement> };

export default function MagneticButton({ buttonRef, children, ...props }: Props) {
  const discRef = useRef<HTMLSpanElement>(null);
  function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (
      e.pointerType !== "mouse" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !discRef.current
    )
      return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) * 0.24;
    const dy = (e.clientY - (r.top + r.height / 2)) * 0.24;
    discRef.current.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(1.08)`;
  }

  function handlePointerLeave() {
    if (discRef.current) {
      discRef.current.style.transform = "translate3d(0, 0, 0) scale(1)";
    }
  }

  return (
    <button
      type="button"
      ref={buttonRef}
      {...props}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <span className="control-disc" ref={discRef}>
        {children}
      </span>
    </button>
  );
}
