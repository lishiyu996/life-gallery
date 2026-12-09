/// <reference types="vite/client" />
import { createRandom, fixed, type Parameters } from "./parameters";
import { ease, schedule } from "./pile";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const unit = (value: number) => clamp(value, 0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const progress = (elapsed: number, duration: number) =>
  unit(elapsed / Math.max(1, duration));

export function animate(scene: HTMLElement, p: Parameters, { returning, gated, onReady }: {
  returning: boolean;
  gated: boolean;
  onReady: () => void;
}) {
  const random = createRandom();
  const axis = scene.querySelector<HTMLElement>(".axis")!;
  const title = scene.querySelector<HTMLElement>(".wordmark")!;
  const cards = Array.from(
    scene.querySelectorAll<HTMLElement>(".card"),
    (el, i) => {
      const cover = el.hasAttribute("data-cover");
      return {
        el,
        // 封面摆正放在叠顶。
        offset: cover ? 0 : random() * 2 - 1,
        drift: cover ? 0 : random() * 2 - 1,
        roll: cover ? 0 : random() * 2 - 1,
        start: returning ? -Infinity : Infinity,
        rise: 0,
        tail: false,
        order: i,
        loaded: false,
        // 只有叠上可见的几张做升起动画，其余藏在叠底，展开时才淡入。
        hidden: false,
      };
    },
  );
  const coverIndex = Math.max(0, cards.findIndex(({ el }) => el.hasAttribute("data-cover")));
  const maxDistance = Math.max(coverIndex, cards.length - 1 - coverIndex);
  // 升起队列分三段：开头慢段取四、五星，中间快段取剩余任意照片，收尾慢段取五星且封面最后落在最上面。
  const queue = (() => {
    if (!cards.length) return [];
    const cover = cards[coverIndex];
    const pool = cards.filter((card) => card !== cover);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const tier = (card: (typeof cards)[number]) => card.el.dataset.tier ?? "C";
    const take = (count: number, tiers: string) => {
      const picked: typeof cards = [];
      for (const pass of [tiers, "ABC"])
        for (let i = 0; i < pool.length && picked.length < count; )
          if (pass.includes(tier(pool[i]))) picked.push(...pool.splice(i, 1));
          else i++;
      return picked;
    };
    const total = clamp(Math.round(p.pileCount), 1, cards.length);
    const tail = clamp(Math.round(p.pileTail), 1, total);
    const head = clamp(Math.round(p.pileHead), 0, total - tail);
    const ending = [...take(tail - 1, "A"), cover];
    const opening = take(head, "AB");
    return [...opening, ...take(total - head - tail, "ABC"), ...ending];
  })();
  {
    let order = 0;
    for (const card of cards)
      if (!queue.includes(card)) {
        card.hidden = true;
        card.start = -Infinity;
        card.order = order++;
      }
    for (const card of queue) card.order = order++;
  }
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const options = { signal: events.signal };
  let width = scene.clientWidth,
    height = scene.clientHeight;
  let elapsed = 0,
    last = performance.now(),
    frame = 0,
    angle = 0;
  let yaw = 0,
    targetYaw = 0,
    tilt = 0,
    targetTilt = 0,
    pan = 0,
    targetPan = 0;
  let velocity = 0,
    pointer: number | null = null,
    x = 0,
    y = 0;
  let startX = 0, startY = 0, startTime = 0;
  let assembled = returning,
    leaving = false;
  let released = returning,
    releaseAt = -Infinity,
    ready = returning,
    loaded = 0,
    scheduled = cards.length === 0,
    settledAt = -Infinity;
  const exitAnimations: Animation[] = [];
  let disposed = false;

  function layout() {
    const mobile = width < p.breakpoint;
    const size = mobile
      ? clamp(width * p.mobileWidthScale, p.mobileWidthMin, p.mobileWidthMax)
      : clamp(width * p.widthScale, p.widthMin, p.widthMax);
    scene.style.perspective = p.perspective + "px";
    axis.style.transform = `translateY(${pan}px) rotateX(${tilt}deg)`;
    const radius = Math.min(width * p.radiusScale, p.radiusMax);
    const reduced = media.matches;
    const middle = (cards.length - 1) / 2;
    const sinceRelease = elapsed - releaseAt;
    if (!assembled && released && (reduced || elapsed >= unfoldEnd())) assembled = true;
    const gatherTime = !released ? 0 : assembled || p.gather === 0 ? 1 : unit(sinceRelease / p.gather);
    const g = gatherTime * gatherTime * (3 - 2 * gatherTime);
    // 照片叠阶段放大展示，受屏高与屏宽约束，展开时缩回螺旋尺寸。
    const pileScale = Math.min(
      p.pileScale,
      (height * p.pileHeight) / (size * p.aspect),
      (width * 0.7) / size,
    );
    scene.style.setProperty("--pile-half", (size * p.aspect * pileScale) / 2 + p.pileSpread + "px");
    // 展开过程中按远近排序叠放，避免卡片在 3D 空间互相穿插；成型后恢复真实 3D。
    const flat = !assembled;
    axis.style.transformStyle = flat ? "flat" : "";
    axis.style.perspective = flat ? p.perspective + "px" : "";
    const float = reduced
      ? 0
      : Math.sin((elapsed / Math.max(1, p.pileFloatPeriod)) * Math.PI * 2) * p.pileFloat;
    const travel = sinceRelease - p.gather;
    function travelProgress(time: number) {
      if (assembled) return 1;
      if (!released || time < 0) return 0;
      if (time >= p.unfold) return 1;
      if (time === 0) return 0;
      return ease(p.unfoldX1, p.unfoldY1, p.unfoldX2, p.unfoldY2, time / p.unfold);
    }
    cards.forEach(({ el, offset, drift, roll, start, rise: duration, tail, order, hidden }, i) => {
      const row = i - middle;
      const coverRow = i - coverIndex;
      const rise = assembled
        ? 1
        : reduced
          ? Number(elapsed >= start)
          : progress(elapsed - start, duration);
      // 二次缓出：落定前仍有可见位移，不会提前「停住」；收尾张使用面板可调的单独缓动。
      const settle = tail
        ? ease(p.tailEaseX1, p.tailEaseY1, p.tailEaseX2, p.tailEaseY2, rise)
        : 1 - (1 - rise) ** 2;
      const distance = Math.abs(coverRow);
      // 远端先发牌，按距离倒排出发；封面原地恢复尺寸，与相邻两张同步。
      const rank = maxDistance - Math.max(1, distance);
      const u = travelProgress(travel - rank * p.deal);
      const s = coverRow * u;
      const step = mobile ? p.mobileStep : p.step;
      const heading = angle + yaw + step * (returning ? i : s);
      const radians = (heading * Math.PI) / 180;
      const depth = Math.cos(radians);
      // 聚拢到封面所在的轨道点。拉开后，错位与封面后方的叠厚随行进消退。
      const spread = mix(p.pileSpread, p.gatherSpread, g) * (1 - u);
      const cx = radius * Math.sin(radians) * g + offset * spread;
      const pitch = mobile ? p.mobilePitch : p.pitch;
      const level = (returning ? row : s) * pitch + drift * spread + float * (1 - g);
      const cy = mix(height * p.startHeight + order * p.startStep, level, settle);
      const cz = radius * depth * g + (order - (cards.length - 1) * g) * p.pileDepth * (1 - u);
      const tilted = roll * mix(p.pileRoll * (3 - 2 * settle), p.gatherRoll, g) * (1 - u);
      const scale = mix(mix(pileScale, p.gatherScale, g), 1, u);
      el.style.width = size + "px";
      el.style.height = size * p.aspect + "px";
      el.style.opacity = String(hidden ? g : unit(rise * 3));
      el.style.zIndex = flat ? String(Math.round(cz * 100) * cards.length + order) : "";
      el.style.transform = `translate(-50%,-50%) translate3d(${cx}px,${cy}px,${cz}px) scale(${scale}) rotateY(${heading}deg) rotateZ(${tilted}deg)`;
      el.style.filter = `brightness(${mix(p.dark + 2 * p.brightnessGain, p.dark + (1 + depth) * p.brightnessGain, u)}) blur(${Math.max(0, -depth) * p.blur * u}px)`;
    });
    title.style.opacity = String(
      returning || (released && reduced)
        ? 1
        : released
          ? progress(elapsed - releaseAt - p.titleDelay, p.titleFade)
          : 0,
    );
    if (
      !ready &&
      loaded === cards.length &&
      scheduled &&
      (reduced || elapsed >= settledAt)
    ) {
      ready = true;
      onReady();
      if (!gated) release();
    }
  }
  function land(card: (typeof cards)[number]) {
    if (card.loaded) return;
    card.loaded = true;
    loaded++;
    // 队列图片全部就绪后一次排定：按曲线安排出发时刻，升起时长保证相邻照片恒定接力。
    if (!scheduled && queue.every((c) => c.loaded)) {
      scheduled = true;
      const plan = schedule(p, queue.length);
      const base = elapsed;
      queue.forEach((c, k) => {
        c.rise = plan[k].rise;
        c.tail = plan[k].tail;
        // 固定模式直接摆成落定后的叠。
        c.start = fixed ? -Infinity : base + plan[k].start;
        settledAt = Math.max(settledAt, c.start + c.rise);
      });
    }
    wake();
  }
  function unfoldEnd() {
    return releaseAt + p.gather + Math.max(0, maxDistance - 1) * p.deal + p.unfold;
  }
  function release() {
    if (released) return;
    released = true;
    releaseAt = elapsed;
    wake();
  }
  function tick(now: number) {
    frame = 0;
    const dt = Math.max(0, now - last);
    last = now;
    elapsed += dt;
    if (pointer === null) {
      // 以最后一张就位时刻为准，提前平滑起转。
      const spinFrom = released ? unfoldEnd() - p.spinLead : Infinity;
      if (!media.matches && elapsed > spinFrom) {
        const ramp = progress(elapsed - spinFrom, p.spinRamp);
        angle += p.spin * dt * ramp * ramp * (3 - 2 * ramp);
      }
      const decay = p.decay ** (dt / (1000 / 60));
      targetYaw += (velocity * (1 - decay)) / (1 - p.decay);
      velocity *= decay;
      if (Math.abs(velocity) < 0.002) velocity = 0;
    }
    const ease = 1 - Math.exp(-dt / Math.max(1, p.follow));
    yaw = mix(yaw, targetYaw, ease);
    tilt = mix(tilt, targetTilt, ease);
    pan = mix(pan, targetPan, ease);
    layout();
    const chasing =
      Math.max(
        Math.abs(yaw - targetYaw),
        Math.abs(tilt - targetTilt),
        Math.abs(pan - targetPan),
      ) > 0.005;
    if (
      !assembled ||
      (!media.matches &&
        ((!returning && elapsed < releaseAt + p.titleDelay + p.titleFade) ||
          (p.spin && pointer === null))) ||
      (velocity && pointer === null) ||
      chasing
    )
      frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (frame || disposed || leaving || document.hidden) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function leave() {
    if (leaving) return;
    leaving = true;
    cancelAnimationFrame(frame);
    frame = 0;
    const fade = (el: Element) =>
      el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], {
        duration: p.fade,
        fill: "forwards",
      });
    exitAnimations.push(fade(title));
    cards.forEach(({ el, offset, roll }, i) => {
      if (media.matches) {
        exitAnimations.push(fade(el));
        return;
      }
      const base = el.style.transform;
      const posed = (dx: number, dy: number, rot: number) =>
        `translate(${dx}px,${dy}px) rotate(${rot}deg) ${base}`;
      exitAnimations.push(
        el.animate(
          [
            { transform: base, opacity: el.style.opacity },
            {
              transform: posed(offset * 20, p.sink, 0),
              opacity: el.style.opacity,
              offset: 0.22,
            },
            {
              transform: posed(
                offset * width * 0.5,
                -height * p.flight,
                roll * 120,
              ),
              opacity: 0,
            },
          ],
          {
            duration: p.exit,
            delay: i * p.exitStagger,
            easing: "cubic-bezier(.55,0,.8,.4)",
            fill: "forwards",
          },
        ),
      );
    });
    Promise.all(exitAnimations.map((a) => a.finished))
      .then(() => {
        if (!disposed) location.hash = "/canvas";
      })
      .catch(() => {
        /* 路由切换时取消离场。 */
      });
  }

  const controls = (target: EventTarget | null) =>
    target instanceof Element && target.closest("button,.panel");
  scene.addEventListener(
    "pointerdown",
    (e) => {
      if (!assembled || leaving || controls(e.target) || e.button !== 0 || pointer !== null)
        return;
      pointer = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startTime = e.timeStamp;
      x = e.clientX;
      y = e.clientY;
      velocity = 0;
      scene.setPointerCapture(pointer);
    },
    options,
  );
  const limitPan = (n: number) =>
    clamp(n, -height * p.panLimit, height * p.panLimit);
  scene.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== pointer || leaving) return;
      const dx = e.clientX - x,
        dy = e.clientY - y;
      x = e.clientX;
      y = e.clientY;
      targetYaw += dx * p.drag;
      velocity = clamp(dx * p.inertia, -p.speedLimit, p.speedLimit);
      targetTilt = clamp(
        targetTilt - dy * p.tiltGain,
        -p.tiltLimit,
        p.tiltLimit,
      );
      targetPan = limitPan(targetPan + dy * p.panGain);
      wake();
    },
    options,
  );
  scene.addEventListener(
    "pointerup",
    (e) => {
      if (e.pointerId !== pointer || e.pointerType !== "touch") return;
      const up = startY - e.clientY;
      const horizontal = Math.abs(e.clientX - startX);
      const duration = Math.max(1, e.timeStamp - startTime);
      if (up > 60 && up > horizontal * 1.3 && up / duration >= 0.5) leave();
    },
    options,
  );
  scene.addEventListener(
    "lostpointercapture",
    (e) => {
      if (pointer === e.pointerId) {
        pointer = null;
        wake();
      }
    },
    options,
  );
  scene.addEventListener(
    "wheel",
    (e) => {
      if (!released || controls(e.target) || leaving) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        targetYaw += e.deltaX * p.wheel;
        wake();
      } else if (e.deltaY > 0) leave();
    },
    { ...options, passive: false },
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!released || controls(e.target) || leaving) return;
      switch (e.key) {
        case "PageDown":
        case " ":
        case "Enter":
          if (e.repeat) return;
          e.preventDefault();
          leave();
          return;
        case "Home":
          targetYaw = targetTilt = targetPan = velocity = 0;
          break;
        case "ArrowLeft":
          targetYaw -= p.arrowYaw;
          break;
        case "ArrowRight":
          targetYaw += p.arrowYaw;
          break;
        case "ArrowUp":
          targetPan = limitPan(targetPan + p.arrowPan);
          break;
        case "ArrowDown":
          targetPan = limitPan(targetPan - p.arrowPan);
          break;
        default:
          return;
      }
      e.preventDefault();
      wake();
    },
    options,
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else wake();
    },
    options,
  );
  window.addEventListener(
    "resize",
    () => {
      width = scene.clientWidth;
      height = scene.clientHeight;
      targetPan = limitPan(targetPan);
      wake();
    },
    options,
  );
  media.addEventListener("change", wake, options);
  if (import.meta.env.DEV) {
    Object.defineProperty(window, "__spiralDebug", {
      configurable: true,
      get: () =>
        Object.freeze({
          angle,
          yaw,
          targetYaw,
          tilt,
          pan,
          velocity,
          elapsed,
          assembled,
          ready,
          released,
          leaving,
          scheduled: Boolean(frame),
        }),
    });
  }
  if (!returning)
    for (const card of cards) {
      const img = card.el.querySelector("img");
      if (!img || img.complete) land(card);
      else {
        img.addEventListener("load", () => land(card), options);
        img.addEventListener("error", () => land(card), options);
      }
    }
  layout();
  wake();
  return {
    wake,
    release,
    dispose() {
      disposed = true;
      events.abort();
      cancelAnimationFrame(frame);
      exitAnimations.forEach((a) => a.cancel());
      Reflect.deleteProperty(window, "__spiralDebug");
    },
  };
}
