// Keep the current canvas tier resident when series views or alternate DPRs fill the LRU.
let canvasUrls = new Set<string>();
export function keepCanvasImages(urls: string[]) {
  canvasUrls = new Set(urls);
}

const decoded = new Map<string, HTMLImageElement>();
type Queued = { resolve: (image?: HTMLImageElement) => void; urgent: boolean };
const high = new Map<string, Queued>();
const requests = new Map<string, Promise<HTMLImageElement | undefined>>();
const running = new Map<string, { image: HTMLImageElement; high: boolean }>();
const idleListeners = new Set<() => void>();
let low = new Set<string>();

export function isImageDecoded(url: string) {
  return decoded.has(url);
}

export function getDecodedImage(url: string) {
  const image = decoded.get(url);
  if (image) {
    decoded.delete(url);
    decoded.set(url, image);
  }
  return image;
}

function start(url: string, urgent: boolean) {
  const image = new Image();
  const job = { image, high: urgent };
  running.set(url, job);
  image.decoding = "async";
  image.fetchPriority = urgent ? "high" : "low";
  image.src = url;
  const request = image.decode().then(() => {
    decoded.set(url, image);
    if (decoded.size > 500) {
      const oldest = decoded.keys().next().value!;
      const victim = canvasUrls.has(oldest)
        ? [...decoded.keys()].find(key => !canvasUrls.has(key)) ?? oldest : oldest;
      decoded.delete(victim);
    }
    return image;
  }, () => undefined).finally(() => {
    requests.delete(url);
    running.delete(url);
    dispatch();
  });
  requests.set(url, request);
  return request;
}

function dispatch() {
  // A cover requested by an interaction takes the next available slot.
  const ordered = [...high].sort(([, a], [, b]) => Number(b.urgent) - Number(a.urgent));
  for (const [url, task] of ordered) {
    if (running.size >= 24) break;
    high.delete(url);
    start(url, true).then(task.resolve);
  }
  if (high.size) return;
  let background = [...running.values()].filter(job => !job.high).length;
  if (background === running.size) {
    for (const notify of idleListeners) notify();
  }
  for (const url of low) {
    if (running.size >= 24 || background >= 18) break;
    low.delete(url);
    if (!decoded.has(url) && !running.has(url)) {
      start(url, false);
      background++;
    }
  }
}

// Repeated requests join the same decode, including a buffer image promoted to visible.
export function preloadImage(url: string, urgent = false) {
  const cached = getDecodedImage(url);
  if (cached) return Promise.resolve(cached);
  low.delete(url);
  const active = running.get(url);
  if (active) {
    active.high = true;
    active.image.fetchPriority = "high";
  }
  const existing = requests.get(url);
  if (existing) {
    const task = high.get(url);
    if (urgent && task) task.urgent = true;
    return existing;
  }
  const promise = new Promise<HTMLImageElement | undefined>(resolve => high.set(url, { resolve, urgent }));
  requests.set(url, promise);
  dispatch();
  return promise;
}

// Only one gallery scene owns the buffer. Replacing it drops obsolete, unstarted work.
export function replaceBuffer(urls: string[]) {
  low = new Set(urls.filter(url => !decoded.has(url) && !requests.has(url)));
  dispatch();
}

export function whenHighPriorityIdle(timeoutMs: number) {
  return new Promise<void>(resolve => {
    function done() {
      clearTimeout(timer);
      idleListeners.delete(done);
      resolve();
    }
    const timer = window.setTimeout(done, timeoutMs);
    idleListeners.add(done);
    dispatch();
  });
}

let chunk: Promise<typeof import("./series/Series")> | undefined;
export function preloadSeriesChunk() {
  return chunk ??= import("./series/Series").catch(error => {
    chunk = undefined;
    throw error;
  });
}
