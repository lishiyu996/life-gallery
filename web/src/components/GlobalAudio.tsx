import { forwardRef, useImperativeHandle, useEffect, useRef, useState } from "react";
import MagneticButton from "./MagneticButton";
import { siteConfig } from "../site.config";

const audioCfg = siteConfig.audio;
const AUDIO_ENABLED = Boolean(audioCfg.enabled && audioCfg.url.trim());
const AUDIO_URL = audioCfg.url.trim();
const INTRO_AUDIO_URL = audioCfg.introUrl?.trim() || "";
const ENTRY_START_OFFSET = audioCfg.entryStartOffset ?? 0;
const TARGET_GAIN = audioCfg.targetGain ?? 0.76;
const LOOP_CFG = audioCfg.loop;
const INTRO_HANDOFF_SAFETY = 0.25;
const HANDOFF_POINTS = LOOP_CFG?.handoffPoints ?? [];
const HANDOFF_LEAD = 0.1;
const HANDOFF_FADE = 0.08;

let sharedIntroBytesPromise: Promise<ArrayBuffer> | null = null;
let sharedIntroDecodedPromise: Promise<AudioBuffer> | null = null;
let sharedFullBytesPromise: Promise<ArrayBuffer> | null = null;
let sharedFullDecodedPromise: Promise<AudioBuffer> | null = null;

function fetchBytes(url: string, priority: "high" | "low" = "high") {
  return fetch(url, { priority } as RequestInit).then((res) => {
    if (!res.ok) throw new Error(`Failed to load audio (${url}): ${res.status}`);
    return res.arrayBuffer();
  });
}

function decodeOffline(bytes: ArrayBuffer): Promise<AudioBuffer> {
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtx) return Promise.reject(new Error("OfflineAudioContext unavailable"));
  const offline = new OfflineCtx(2, 1, 44100);
  return offline.decodeAudioData(bytes.slice(0));
}

function fetchSharedIntroBytes() {
  if (!INTRO_AUDIO_URL) return Promise.reject(new Error("No intro audio configured"));
  if (!sharedIntroBytesPromise) {
    sharedIntroBytesPromise = fetchBytes(INTRO_AUDIO_URL, "high").catch((err) => {
      sharedIntroBytesPromise = null;
      throw err;
    });
  }
  return sharedIntroBytesPromise;
}

function predecodeSharedIntro() {
  if (!sharedIntroDecodedPromise) {
    sharedIntroDecodedPromise = fetchSharedIntroBytes()
      .then((bytes) => decodeOffline(bytes))
      .catch((err) => {
        sharedIntroDecodedPromise = null;
        throw err;
      });
  }
  return sharedIntroDecodedPromise;
}

function fetchSharedFullBytes(priority: "high" | "low" = "low") {
  if (!sharedFullBytesPromise) {
    sharedFullBytesPromise = fetchBytes(AUDIO_URL, priority).catch((err) => {
      sharedFullBytesPromise = null;
      throw err;
    });
  }
  return sharedFullBytesPromise;
}

function predecodeSharedFull(priority: "high" | "low" = "low") {
  if (!sharedFullDecodedPromise) {
    sharedFullDecodedPromise = fetchSharedFullBytes(priority)
      .then((bytes) => decodeOffline(bytes))
      .catch((err) => {
        sharedFullDecodedPromise = null;
        throw err;
      });
  }
  return sharedFullDecodedPromise;
}

export function warmEntryAudio(): Promise<void> {
  if (!AUDIO_ENABLED) return Promise.resolve();
  if (!INTRO_AUDIO_URL) {
    return fetchSharedFullBytes("high")
      .then(() => {
        void predecodeSharedFull("high").catch(() => {});
      })
      .catch(() => {});
  }
  return fetchSharedIntroBytes()
    .then(() => {
      void predecodeSharedIntro().catch(() => {});
      void predecodeSharedFull("low").catch(() => {});
    })
    .catch(() => {
      return fetchSharedFullBytes("high")
        .then(() => {
          void predecodeSharedFull("high").catch(() => {});
        })
        .catch(() => {});
    });
}

if (typeof window !== "undefined" && AUDIO_ENABLED) {
  void warmEntryAudio();
}

const BARS: {
  x: number;
  rest: number;
  min: number;
  max: number;
  f1: number;
  f2: number;
  phase: number;
}[] = [
  { x: 1, rest: 0.72, min: 0.2, max: 0.76, f1: 2.3, f2: 3.9, phase: 0.2 },
  { x: 5, rest: 0.92, min: 0.3, max: 0.98, f1: 1.9, f2: 3.3, phase: 1.4 },
  { x: 9, rest: 0.76, min: 0.24, max: 0.86, f1: 2.6, f2: 4.1, phase: 2.7 },
  { x: 13, rest: 0.68, min: 0.16, max: 0.68, f1: 2.1, f2: 3.5, phase: 3.8 },
  { x: 17, rest: 0.84, min: 0.22, max: 0.9, f1: 1.7, f2: 2.9, phase: 5.1 },
];

function buildSeamlessLoop(ctx: AudioContext, source: AudioBuffer) {
  const sr = source.sampleRate;
  const dur = source.duration;
  const useExact = LOOP_CFG != null && dur >= LOOP_CFG.loopEndTarget;
  const headSec = useExact ? LOOP_CFG.crossfadeHead : Math.min(8, dur * 0.1);
  const fadeSec = useExact ? LOOP_CFG.crossfadeSeconds : Math.min(3.5, dur * 0.08);
  const endSec = useExact ? LOOP_CFG.loopEndTarget : Math.max(headSec + fadeSec * 2 + 1, dur - 0.5);

  const s1 = Math.round(headSec * sr);
  const sW = Math.round(fadeSec * sr);
  const s2 = Math.min(source.length, Math.round(endSec * sr));

  const out = ctx.createBuffer(source.numberOfChannels, s2, sr);
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = out.getChannelData(ch);
    dst.set(src.subarray(0, s2));
    for (let i = 0; i < sW; i++) {
      const u = i / sW;
      const theta = (Math.PI * 0.5) * (0.5 - 0.5 * Math.cos(Math.PI * u));
      dst[s2 - sW + i] =
        Math.cos(theta) * src[s2 - sW + i] + Math.sin(theta) * src[s1 + i];
    }
  }
  return {
    buffer: out,
    loopStart: (s1 + sW) / sr,
    loopEnd: s2 / sr,
  };
}

export type AudioControl = { choose: (withSound: boolean) => void };

export default forwardRef<AudioControl, { gateOpen: boolean }>(function GlobalAudio({ gateOpen }, ref) {
  const [playing, setPlaying] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const manuallyOperated = useRef(false);
  const lineRefs = useRef<(SVGLineElement | null)[]>([]);

  const audioState = useRef<{
    ctx: AudioContext | null;
    gain: GainNode | null;
    started: boolean;
    introSource: AudioBufferSourceNode | null;
    introStartCtxTime: number;
    introStartOffset: number;
    loopSwitched: boolean;
    introBufferPromise: Promise<AudioBuffer> | null;
    fullLoopPromise: Promise<{
      buffer: AudioBuffer;
      loopStart: number;
      loopEnd: number;
    }> | null;
    suspendTimer: number;
    wantPlaying: boolean;
    queue: Promise<void>;
  }>({
    ctx: null,
    gain: null,
    started: false,
    introSource: null,
    introStartCtxTime: 0,
    introStartOffset: ENTRY_START_OFFSET,
    loopSwitched: false,
    introBufferPromise: null,
    fullLoopPromise: null,
    suspendTimer: 0,
    wantPlaying: false,
    queue: Promise.resolve(),
  });

  useEffect(() => {
    void warmEntryAudio();
  }, []);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const setBarScale = (index: number, s: number) => {
      const el = lineRefs.current[index];
      if (!el) return;
      el.setAttribute(
        "transform",
        `matrix(1,0,0,${s.toFixed(4)},0,${(16 * (1 - s)).toFixed(4)})`,
      );
    };

    if (!playing || reduced.matches) {
      BARS.forEach((bar, i) => setBarScale(i, playing ? bar.rest : 0.78));
      return;
    }

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      for (let i = 0; i < BARS.length; i++) {
        const b = BARS[i];
        const wave =
          0.5 +
          0.3 * Math.sin(t * b.f1 + b.phase) +
          0.2 * Math.sin(t * b.f2 + b.phase * 1.7);
        const s = b.min + (b.max - b.min) * Math.max(0, Math.min(1, wave));
        setBarScale(i, s);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    return () => {
      const st = audioState.current;
      window.clearTimeout(st.suspendTimer);
      st.ctx?.close().catch(() => {});
    };
  }, []);

  function requestPlayback(next: boolean) {
    if (!AUDIO_ENABLED) return;
    const st = audioState.current;
    st.wantPlaying = next;
    if (!next) setPlaying(false);
    st.queue = st.queue.then(() => (next === st.wantPlaying ? runPlayback(next) : undefined));
  }

  async function runPlayback(next: boolean) {
    const st = audioState.current;
    window.clearTimeout(st.suspendTimer);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!st.ctx) {
        const ctx = new AudioCtx();
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(ctx.destination);
        st.ctx = ctx;
        st.gain = gain;
      }

      const ctx = st.ctx;
      const gain = st.gain!;

      if (!next) {
        const now = ctx.currentTime;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + 0.48);
        st.suspendTimer = window.setTimeout(() => {
          if (!st.wantPlaying && ctx.state === "running") {
            ctx.suspend().catch(() => {});
          }
        }, 520);
        return;
      }

      if (ctx.state !== "running") await ctx.resume();
      if (!st.wantPlaying) return;

      const ensureFullLoop = () => {
        if (!st.fullLoopPromise) {
          st.fullLoopPromise = (async () => {
            let decoded: AudioBuffer;
            try {
              decoded = await predecodeSharedFull();
            } catch {
              const bytes = await fetchSharedFullBytes();
              decoded = await ctx.decodeAudioData(bytes.slice(0));
            }
            return buildSeamlessLoop(ctx, decoded);
          })();
        }
        return st.fullLoopPromise;
      };

      const startFullLoopNode = (
        loopData: { buffer: AudioBuffer; loopStart: number; loopEnd: number },
        when: number,
        offset: number,
        fadeIn = 0,
      ) => {
        const loopSource = ctx.createBufferSource();
        loopSource.buffer = loopData.buffer;
        loopSource.loop = true;
        loopSource.loopStart = loopData.loopStart;
        loopSource.loopEnd = loopData.loopEnd;
        if (fadeIn > 0) {
          const loopGain = ctx.createGain();
          loopGain.gain.setValueAtTime(0, when);
          loopGain.gain.linearRampToValueAtTime(1, when + fadeIn);
          loopSource.connect(loopGain);
          loopGain.connect(gain);
        } else {
          loopSource.connect(gain);
        }
        loopSource.start(when, offset);
        st.loopSwitched = true;
      };

      const firstStart = !st.started;
      if (firstStart) {
        let fullReady: { buffer: AudioBuffer; loopStart: number; loopEnd: number } | null = null;
        const fullTask = ensureFullLoop()
          .then((res) => {
            fullReady = res;
            return res;
          })
          .catch((err) => {
            st.fullLoopPromise = null;
            throw err;
          });

        if (fullReady) {
          if (ctx.state !== "running") await ctx.resume();
          if (!st.wantPlaying) return;
          const startOffset =
            (fullReady as { buffer: AudioBuffer }).buffer.duration > ENTRY_START_OFFSET + 1
              ? ENTRY_START_OFFSET
              : 0;
          startFullLoopNode(fullReady, 0, startOffset);
          st.started = true;
        } else {
          let introBuf: AudioBuffer | null = null;
          if (INTRO_AUDIO_URL) {
            try {
              if (!st.introBufferPromise) {
                st.introBufferPromise = predecodeSharedIntro().catch(async () => {
                  const bytes = await fetchSharedIntroBytes();
                  return ctx.decodeAudioData(bytes.slice(0));
                });
              }
              introBuf = await st.introBufferPromise;
            } catch {
              st.introBufferPromise = null;
            }
          }

          if (!st.wantPlaying) return;
          if (ctx.state !== "running") await ctx.resume();
          if (!st.wantPlaying) return;

          if (introBuf && !fullReady) {
            const startOffset =
              introBuf.duration > ENTRY_START_OFFSET + 1 ? ENTRY_START_OFFSET : 0;
            const introSource = ctx.createBufferSource();
            introSource.buffer = introBuf;
            const introGain = ctx.createGain();
            introSource.connect(introGain);
            introGain.connect(gain);
            const t0 = ctx.currentTime;
            introSource.start(t0, startOffset);
            st.introSource = introSource;
            st.introStartCtxTime = t0;
            st.introStartOffset = startOffset;
            st.started = true;

            const introSafeEnd = introBuf.duration - INTRO_HANDOFF_SAFETY;
            void fullTask
              .then((loopData) => {
                if (st.loopSwitched || ctx.state === "closed") return;
                const trackNow = st.introStartOffset + (ctx.currentTime - st.introStartCtxTime);
                const point = HANDOFF_POINTS.find(
                  (p) => p >= trackNow + HANDOFF_LEAD && p + HANDOFF_FADE <= introSafeEnd,
                );
                if (point !== undefined) {
                  const switchCtxTime = st.introStartCtxTime + (point - st.introStartOffset);
                  introGain.gain.setValueAtTime(1, switchCtxTime);
                  introGain.gain.linearRampToValueAtTime(0, switchCtxTime + HANDOFF_FADE);
                  introSource.stop(switchCtxTime + HANDOFF_FADE);
                  startFullLoopNode(loopData, switchCtxTime, point, HANDOFF_FADE);
                  st.introSource = null;
                  return;
                }
                const switchCtxTime = ctx.currentTime + 0.06;
                const trackPos = st.introStartOffset + (switchCtxTime - st.introStartCtxTime);
                if (trackPos < introSafeEnd) {
                  try {
                    introSource.stop(switchCtxTime);
                  } catch {
                    // ignore if already stopped
                  }
                  startFullLoopNode(loopData, switchCtxTime, trackPos);
                } else {
                  const wrappedOffset =
                    trackPos < loopData.loopEnd
                      ? trackPos
                      : loopData.loopStart +
                        ((trackPos - loopData.loopStart) %
                          (loopData.loopEnd - loopData.loopStart));
                  startFullLoopNode(loopData, 0, wrappedOffset);
                }
                st.introSource = null;
              })
              .catch(() => {});
          } else {
            const loopData = await fullTask;
            if (!st.wantPlaying) return;
            if (ctx.state !== "running") await ctx.resume();
            if (!st.wantPlaying) return;
            const startOffset =
              loopData.buffer.duration > ENTRY_START_OFFSET + 1 ? ENTRY_START_OFFSET : 0;
            startFullLoopNode(loopData, 0, startOffset);
            st.started = true;
          }
        }
      }

      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(TARGET_GAIN, now + (firstStart ? 0.015 : 0.45));
      setPlaying(true);
    } catch {
      st.wantPlaying = false;
      st.introBufferPromise = null;
      st.fullLoopPromise = null;
      setPlaying(false);
    }
  }

  function choose(withSound: boolean) {
    if (!AUDIO_ENABLED) return;
    manuallyOperated.current = true;
    if (withSound || audioState.current.wantPlaying) requestPlayback(withSound);
  }
  useImperativeHandle(ref, () => ({ choose }));

  useEffect(() => {
    if (!AUDIO_ENABLED || gateOpen || manuallyOperated.current) return;
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    function firstGesture(event: Event) {
      if (event instanceof PointerEvent && event.pointerType === "touch") return;
      controller.abort();
      if (
        manuallyOperated.current ||
        (event.target instanceof Node && buttonRef.current?.contains(event.target))
      ) return;
      requestPlayback(true);
    }
    for (const type of ["pointerdown", "keydown", "touchend"]) {
      window.addEventListener(type, firstGesture, options);
    }
    return () => controller.abort();
  }, [gateOpen]);

  if (!AUDIO_ENABLED || gateOpen) return null;
  return (
    <MagneticButton
      buttonRef={buttonRef}
      className={`corner-control sound-btn${playing ? " is-playing" : ""}`}
      aria-pressed={playing}
      aria-label={playing ? "关闭背景音乐" : "开启背景音乐"}
      onClick={() => choose(!audioState.current.wantPlaying)}
    >
      <svg
        className="sound-btn__icon"
        viewBox="0 0 18 16"
        aria-hidden="true"
        focusable="false"
      >
        {BARS.map((bar, i) => (
          <line
            key={bar.x}
            ref={(el) => {
              lineRefs.current[i] = el;
            }}
            className="sound-btn__bar"
            x1={bar.x}
            y1={0}
            x2={bar.x}
            y2={16}
            transform="matrix(1,0,0,0.78,0,3.52)"
          />
        ))}
      </svg>
    </MagneticButton>
  );
});
