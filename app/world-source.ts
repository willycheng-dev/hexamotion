import type { LoadingManager } from "three";
import type { WorldId, WorldView } from "../lib/worlds/types";
import { WorldManager, bitmapSource } from "../lib/worlds/decode";
import { prepareLight } from "../lib/studio-light";

const scenes = import.meta.glob<Record<string, (manager: LoadingManager) => WorldView>>(
  "../lib/worlds/{flight,driving,marine,seismic,optics,docking,rail,cinema,camera,balance,machining,vibration,photonics}.ts",
);

export async function worldModule(id: WorldId) {
  const load = scenes["../lib/worlds/" + id + ".ts"];
  if (!load) throw new Error("場景模型無法載入");
  return load();
}

// Critical files only. This queue follows a committed selection, never hover.
// Match Three's image / FileLoader CORS mode so the *real* loader keeps
// ownership of decode, cancellation, progress, and the error/retry path.
const sources: Record<WorldId, readonly string[]> = {
  flight: [
    "flight/oberland.webp",
    "flight/oberland.elev",
    "flight/alpine-sky.webp",
    "flight/cloudbanks.webp",
  ],
  driving: [
    "driving/racing-458.glb",
    "driving/sky.hdr",
    "driving/asphalt.jpg",
    "driving/horizon.jpg",
    "driving/grass.jpg",
  ],
  seismic: [
    "seismic/architecture.glb",
    "seismic/streetscape.hdr",
    "seismic/concrete_wall_006-Diffuse.jpg",
    "seismic/concrete_wall_006-nor_gl.jpg",
    "seismic/asphalt_04-Diffuse.jpg",
    "seismic/asphalt_04-nor_gl.jpg",
  ],
  marine: ["marine/broken-cloud-sky.jpg", "marine/wind-surface.jpg"],
  docking: ["docking/earth-day.jpg", "docking/earth-clouds.jpg", "docking/earth-night.jpg"],
  rail: [
    "rail/ballast.jpg",
    "driving/grass.jpg",
    "flight/alpine-sky.webp",
    "seismic/jacaranda_tree.webp",
    "seismic/tree_small_02.webp",
  ],
  cinema: [
    "flight/oberland.webp",
    "flight/oberland.elev",
    "flight/alpine-sky.webp",
    "driving/grass.jpg",
    "seismic/tree_small_02.webp",
  ],
  camera: [
    "camera/Camera_01.glb",
    "camera/marble_bust_01.glb",
    "camera/stage-environment.webp",
    "camera/deck.webp",
  ],
  balance: ["balance/participant.glb", "driving/horizon.jpg"],
  optics: ["optics/environment.webp"],
  machining: ["machining/environment.webp"],
  vibration: ["vibration/environment.webp"],
  photonics: ["photonics/industrial_microscope.glb", "camera/environment.webp"],
};

const saving = () =>
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
const resolve = (file: string) => import.meta.env.BASE_URL + "worlds/" + file;
export function worldManager(id: WorldId) {
  return new WorldManager(saving() ? [] : sources[id].map(resolve));
}
const seen = new Set<string>();
export function prepareSelectedWorld(id: WorldId) {
  void worldModule(id).catch(() => {}); // The owning view handles a failed module.
  if (id === "docking" || id === "rail" || id === "balance" || id === "cinema")
    void prepareLight("room");
  if (saving()) return;
  for (const file of sources[id]) {
    if (seen.has(file)) continue;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = /\.(glb|elev|hdr)$/.test(file) || bitmapSource(file) ? "fetch" : "image";
    link.crossOrigin = "anonymous";
    link.href = resolve(file);
    document.head.append(link);
    seen.add(file);
  }
}
