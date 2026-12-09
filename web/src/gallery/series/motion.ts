import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { composition } from "./composition";
gsap.registerPlugin(ScrollTrigger);

export function mountSeries(root: HTMLElement) {
  history.scrollRestoration = "manual";
  window.scrollTo({ top: 0, behavior: "instant" });
  const group = root.querySelector<HTMLElement>(".works")!;
  const figures = Array.from(group.querySelectorAll<HTMLElement>(".work"));
  const rail = group.querySelector<HTMLElement>(".rail")!;
  const links = Array.from(rail.querySelectorAll("a"));
  const media = gsap.matchMedia();
  const curtain = root.querySelector<HTMLElement>(".series-transition")!;
  let exit: Animation | undefined;
  let scroller: Lenis | undefined;
  let wakeScroll: (() => void) | undefined;
  function highlight() {
    const middle = innerHeight / 2;
    figures.forEach((el, i) => {
      const box = el.getBoundingClientRect();
      if (box.top <= middle && box.bottom > middle)
        links[i].setAttribute("aria-current", "location");
      else links[i].removeAttribute("aria-current");
    });
  }
  media.add("(prefers-reduced-motion: no-preference)", () => {
    const lenis = new Lenis({
      duration: 1.5,
      easing: (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
      autoRaf: false,
      syncTouch: false,
    });
    scroller = lenis;
    let running = false,
      live = true;
    const tick = () => {
      lenis.raf(performance.now());
      if (lenis.isScrolling !== "smooth") {
        running = false;
        gsap.ticker.remove(tick);
      }
    };
    wakeScroll = () => {
      if (running) return;
      lenis.raf(performance.now());
      queueMicrotask(() => {
        if (live && !running && lenis.isScrolling === "smooth") {
          running = true;
          gsap.ticker.add(tick);
        }
      });
    };
    lenis.on("virtual-scroll", wakeScroll);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.fromTo(
      curtain,
      { opacity: 1 },
      { opacity: 0, delay: 0.25, duration: 1.5, ease: "power1.inOut" },
    );
    gsap.from(root.querySelectorAll(".cover-layer"), {
      yPercent: 50,
      duration: 1.2,
      ease: "expo.out",
    });
    const words = root.querySelectorAll(".statement .word");
    if (words.length)
      gsap.from(words, {
        rotationX: -90,
        transformOrigin: "50% 100%",
        duration: 0.8,
        stagger: { amount: 0.8 },
        ease: "power2.out",
        scrollTrigger: {
          trigger: root.querySelector(".statement"),
          start: "top 85%",
          toggleActions: "play none none reset",
        },
      });
    return () => {
      live = false;
      wakeScroll = undefined;
      gsap.ticker.remove(tick);
      lenis.destroy();
      scroller = undefined;
    };
  });
  media.add(
    "(min-width:768px) and (prefers-reduced-motion:no-preference)",
    () => {
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: group,
          start: "top bottom",
          end: "bottom top",
          scrub: true,
          onUpdate: highlight,
        },
      });
      timeline.fromTo(
        rail,
        { yPercent: -4 },
        { yPercent: 4, duration: 1, ease: "none" },
        0,
      );
      figures.forEach((el, i) => {
        const rule = composition[i % 10];
        if (!rule.curve) return;
        const [start, from, end, to] = rule.curve;
        timeline.fromTo(
          el,
          { yPercent: from },
          {
            yPercent: to,
            duration: end - start,
            ease: "none",
            immediateRender: true,
          },
          start,
        );
      });
    },
  );
  const refresh = () => {
    scroller?.resize();
    ScrollTrigger.refresh();
    highlight();
  };
  let disposed = false;
  document.fonts.ready.then(() => {
    if (!disposed) refresh();
  });
  window.addEventListener("scroll", highlight, { passive: true });
  window.addEventListener("resize", highlight);
  refresh();
  function scrollToTop() {
    if (exit) return;
    if (scroller) {
      scroller.scrollTo(0);
      wakeScroll?.();
    } else window.scrollTo({ top: 0, behavior: "instant" });
  }
  function leave(hash: string) {
    if (exit) return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) {
      location.hash = hash;
      return;
    }
    const opacity = getComputedStyle(curtain).opacity;
    const toCanvas = hash === "#/canvas";
    exit = curtain.animate(
      [{ opacity }, { opacity: 1, offset: toCanvas ? 0.5 : 1 }, { opacity: 1 }],
      { duration: toCanvas ? 1000 : 500, easing: "ease-in-out", fill: "forwards" },
    );
    exit.finished.then(
      () => {
        if (!disposed) location.hash = hash;
      },
      () => {},
    );
  }
  return {
    scrollToTop,
    leave,
    destroy() {
      exit?.cancel();
      disposed = true;
      window.removeEventListener("scroll", highlight);
      window.removeEventListener("resize", highlight);
      media.revert();
    },
  };
}
