import * as T from "three";

type Room = "softboxes" | "room";
export type LightMap = { texture: T.Texture; dispose: () => void };
const edge: Record<Room, number> = { softboxes: 128, room: 256 };
const pixels = new Map<Room, Uint16Array>();
const pending = new Map<Room, Promise<void>>();

// These are the RGB half floats from the same PMREMGenerator used by
// the live fallback. Three's cube-UV layout includes roughness levels.
// Do not bake the scene, the object reflections or the moving shadows.
async function fetchLight(key: Room) {
  if (typeof DecompressionStream === "undefined") return;
  const job = new AbortController();
  const timer = setTimeout(() => job.abort(), 2500);
  try {
    const response = await fetch(import.meta.env.BASE_URL + "stage/" + key + "-186.bin", {
      signal: job.signal,
    });
    if (!response.ok || !response.body) return;
    const reader = response.body.pipeThrough(new DecompressionStream("gzip")).getReader();
    const n = edge[key] ** 2 * 12;
    const packed = new Uint8Array(n * 6);
    let p = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.length > packed.length - p) {
        await reader.cancel();
        return;
      }
      packed.set(value, p);
      p += value.length;
    }
    if (p !== packed.length) return;
    const a = new Uint16Array(n * 4);
    for (let channel = 0; channel < 3; channel++) {
      let previous = 0;
      const plane = 2 * channel * n;
      for (let i = 0; i < n; i++) {
        previous = (previous + packed[plane + i] + (packed[plane + n + i] << 8)) & 65535;
        if (previous >= 0x7c00) return;
        a[4 * i + channel] = previous;
      }
    }
    for (let i = 3; i < a.length; i += 4) a[i] = 0x3c00;
    pixels.set(key, a);
  } catch {
    // Aborted or unavailable cache. Rebuild on this GPU when requested.
  } finally {
    clearTimeout(timer);
  }
}

export function prepareLight(key: Room) {
  if (pixels.has(key)) return Promise.resolve();
  const work = pending.get(key);
  if (work) return work;
  const task = fetchLight(key).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

/** A new texture per owner. Only the CPU array is shared between contexts. */
export function lightMap(key: Room): LightMap | undefined {
  const data = pixels.get(key);
  if (!data) return;
  const size = edge[key];
  const texture = new T.DataTexture(data, size * 3, size * 4, T.RGBAFormat, T.HalfFloatType);
  texture.name = "Studio " + key;
  texture.mapping = T.CubeUVReflectionMapping;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.colorSpace = T.LinearSRGBColorSpace;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, dispose: () => texture.dispose() };
}

/** Let the lightweight launch UI reach the display first. Starting WebGL on
 * a cold driver can block the main thread well beyond the first layout.
 * An existing paint costs nothing. Never wait on a hidden tab, a missing
 * metric or an unsupported observer. */
export function allowLaunchPaint() {
  const plate = document.getElementById("launch-preview");
  if (
    !plate ||
    plate.hidden ||
    document.hidden ||
    performance.getEntriesByName("first-contentful-paint", "paint").length
  )
    return Promise.resolve();
  return new Promise<void>((resolve) => {
    let observer: PerformanceObserver | undefined;
    let frame = 0;
    const finish = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      resolve();
    };
    const timer = setTimeout(finish, 270);
    try {
      if (PerformanceObserver.supportedEntryTypes?.includes("paint")) {
        observer = new PerformanceObserver((list) => {
          if (list.getEntries().some((e) => e.name === "first-contentful-paint")) finish();
        });
        observer.observe({ type: "paint", buffered: true });
        return;
      }
    } catch {
      /* requestAnimationFrame also works without paint timing */
    }
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(finish);
    });
  });
}
