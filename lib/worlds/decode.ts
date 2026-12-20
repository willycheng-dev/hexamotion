import { LoadingManager, Texture, type TextureLoader } from "three";

// Decoding these encoded images from an HTMLImageElement can synchronously
// cost hundreds of milliseconds inside texSubImage2D. Decode a *Blob*
// instead. Already compressed models and HDR data use their own loaders.
export function bitmapSource(file: string) {
  return (
    typeof createImageBitmap === "function" &&
    /\/(?:oberland\.webp|horizon\.jpg|(?:stage-)?environment\.webp)$/.test(file)
  );
}
const absolute = (file: string) => new URL(file, document.baseURI).href;

async function picture(file: string, signal: AbortSignal) {
  const response = await fetch(file, { signal });
  if (!response.ok) throw new Error("Photograph " + response.status);
  const bytes = await response.blob();
  if (signal.aborted) return;
  try {
    // Identical to the default unpack state of the authored, opaque maps.
    const image = await createImageBitmap(bytes, {
      imageOrientation: "flipY",
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
    if (signal.aborted) {
      image.close();
      return;
    }
    return image;
  } catch {
    if (signal.aborted) return;
    // Unsupported bitmap format or options. Keep the same resource, let
    // WebGL perform the normal HTMLImageElement unpack (including flipY).
    const uri = URL.createObjectURL(bytes);
    try {
      const image = new Image();
      await new Promise<void>((ok, fail) => {
        image.onload = () => ok();
        image.onerror = () => fail(new Error("Image decode"));
        image.src = uri;
      });
      return image;
    } finally {
      URL.revokeObjectURL(uri);
    }
  }
}

type Pending = Promise<Awaited<ReturnType<typeof picture>>>;
/** The view, not the GPU context, owns the decoded pictures. Reuse them
 * after context loss, free them on scene replacement or cancelled load. */
export class WorldManager extends LoadingManager {
  readonly pending = new Map<string, Pending>();
  private readonly jobs = new AbortController();
  constructor(files: readonly string[]) {
    super();
    for (const file of files)
      if (bitmapSource(file)) {
        const url = absolute(file);
        const task = picture(url, this.jobs.signal).catch(() => undefined);
        this.pending.set(url, task);
      }
  }
  release() {
    this.jobs.abort();
    for (const task of this.pending.values())
      void task.then((image) => {
        if (image && "close" in image) image.close();
      });
    this.pending.clear();
  }
}

export function photograph(
  loader: TextureLoader,
  file: string,
  accept?: (texture: Texture) => void,
  progress?: (event: ProgressEvent) => void,
  reject?: (error: unknown) => void,
): Texture {
  const manager = loader.manager;
  const job = manager instanceof WorldManager ? manager.pending.get(absolute(file)) : null;
  if (!job) return loader.load(file, accept, progress, reject);
  const texture = new Texture();
  manager.itemStart(file);
  void job
    .then((image) => {
      if (!image) throw new Error("Image unavailable");
      texture.image = image;
      texture.needsUpdate = true;
      accept?.(texture);
    })
    .catch((error) => {
      reject?.(error);
      manager.itemError(file);
    })
    .finally(() => manager.itemEnd(file));
  return texture;
}
