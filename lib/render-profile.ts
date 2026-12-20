/** Display policy never changes simulation timesteps, inertial parameters or contact shapes. */
export type Stage = "midnight" | "inspection" | "hangar";
export type Quality = "auto" | "economy" | "standard" | "high";
export type DisplaySettings = {
  stage: Stage;
  quality: Quality;
  haptics: boolean;
  autoHide: boolean;
};
export const defaultDisplay: DisplaySettings = {
  stage: "midnight",
  quality: "auto",
  haptics: true,
  autoHide: true,
};
const settingsKey = "hexamotion.display.v1";

function restoreDisplay(): DisplaySettings {
  if (typeof window === "undefined") return defaultDisplay;
  try {
    const value = JSON.parse(window.localStorage.getItem(settingsKey) ?? "null");
    if (!value || typeof value !== "object") return defaultDisplay;
    return {
      stage: ["midnight", "inspection", "hangar"].includes(value.stage)
        ? value.stage
        : defaultDisplay.stage,
      quality: ["auto", "economy", "standard", "high"].includes(value.quality)
        ? value.quality
        : defaultDisplay.quality,
      haptics: typeof value.haptics === "boolean" ? value.haptics : defaultDisplay.haptics,
      autoHide: typeof value.autoHide === "boolean" ? value.autoHide : defaultDisplay.autoHide,
    };
  } catch {
    return defaultDisplay;
  }
}

let current = restoreDisplay();
const observers = new Set<() => void>();
export const displaySettings = () => current;
export function subscribeDisplay(fn: () => void) {
  observers.add(fn);
  return () => {
    observers.delete(fn);
  };
}
export function setDisplay(change: Partial<DisplaySettings>) {
  current = { ...current, ...change };
  try {
    if (typeof window !== "undefined")
      window.localStorage.setItem(settingsKey, JSON.stringify(current));
  } catch {
    /* Storage can be unavailable in an embedded or private session. */
  }
  observers.forEach((fn) => fn());
}
export const smallGPU = () =>
  matchMedia("(pointer: coarse)").matches || navigator.hardwareConcurrency <= 4;
export const quietMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function pulse(ms = 9) {
  if (
    current.haptics &&
    !quietMotion() &&
    matchMedia("(pointer:coarse)").matches &&
    document.visibilityState === "visible" &&
    navigator.userActivation?.hasBeenActive
  )
    navigator.vibrate?.(ms);
}
export const qualityLimits = [
  { dpr: 1, shadow: 768, reflection: 0, particles: 0.42 },
  { dpr: 2, shadow: 1280, reflection: 256, particles: 0.76 },
  { dpr: 2, shadow: 2048, reflection: 416, particles: 1 },
] as const;
/** Keep the physical silhouette smooth at 1x, especially when a detailed
 * joint or a ship railing only occupies part of a CSS pixel. Sample into the
 * existing MSAA pipeline and let the compositor resolve to CSS size. The
 * floor is a luxury within a pixel budget, never a second DPR multiplier.
 * Film and still gates bypass this policy and request exact dimensions. */
export function displayRatio(
  width: number,
  height: number,
  native: number,
  tier: number,
  quality: Quality,
  subject: "rig" | "scene",
  smallDetail = true,
) {
  const pixels = Math.max(1, width * height);
  const rig = subject === "rig";
  const ceiling = (rig ? [1152000, 2073600, 3686400] : [730000, 1220000, 2460000])[tier];
  const cap = Math.min(
    qualityLimits[tier].dpr,
    Math.sqrt(ceiling / pixels),
    4096 / Math.max(1, width, height),
  );
  const display = Number.isFinite(native) && native > 0 ? native : 1;
  // A miniature inset should not have to give up half of its samples just
  // because its parent screen is high-density. Keep standard's 1.45x cap
  // outside a bounded allowance, with no extra cost on full-size canvases.
  if (tier === 1) {
    const allowance = smallDetail ? Math.sqrt((rig ? 245760 : 344064) / pixels) : 0;
    return Math.min(display, cap, Math.max(1.45, allowance));
  }
  if (tier === 0 || display < 0.94) return Math.min(display, cap);
  const fine = quality === "high";
  const target = fine ? (rig ? 2 : 1.7) : rig ? 1.55 : 1.32;
  const extra = fine ? (rig ? 2180000 : 1650000) : rig ? 735000 : 710000;
  return Math.min(cap, Math.max(display, Math.min(target, Math.sqrt(extra / pixels))));
}

export function preferredTier(q: Quality) {
  return q === "economy" ? 0 : q === "standard" ? 1 : q === "high" ? 2 : smallGPU() ? 1 : 2;
}
/** Two sustained bad samples to lower detail. Longer recovery avoids pumping resolution. */
export class FrameBudget {
  private start = 0;
  private frames = 0;
  private slow = 0;
  private spare = 0;
  private tight = 0;
  private detail = true;
  private next = 0;
  private q = displaySettings().quality;
  tier = preferredTier(this.q);
  revision = 0;
  screenRatio(width: number, height: number, subject: "rig" | "scene") {
    return displayRatio(width, height, devicePixelRatio, this.tier, this.q, subject, this.detail);
  }
  get limits() {
    return qualityLimits[this.tier];
  }
  reset(time = 0) {
    this.start = this.frames = this.slow = this.spare = this.tight = 0;
    this.next = time + 1500;
  }
  update(time: number, observe = true) {
    if (this.q !== displaySettings().quality) {
      this.revision++;
      this.detail = true;
      this.q = displaySettings().quality;
      this.tier = preferredTier(this.q);
      this.reset(time);
      return true;
    }
    if (!observe || this.q !== "auto" || document.hidden) {
      this.start = this.frames = 0;
      return false;
    }
    if (time < this.next) return false;
    if (!this.start) {
      this.start = time;
      this.frames = 0;
      return false;
    }
    this.frames++;
    if (time - this.start < 1500) return false;
    const fps = (this.frames * 1000) / (time - this.start);
    this.start = time;
    this.frames = 0;
    const small = smallGPU();
    this.slow = fps < (small ? 28 : 51) ? this.slow + 1 : 0;
    this.spare = fps > (small ? 48 : 58) ? this.spare + 1 : 0;
    this.tight = small && this.tier === 1 && this.detail && fps < 36 ? this.tight + 1 : 0;
    if (this.slow >= 2 && this.tier > 0) {
      this.detail = false;
      this.tier--;
      this.reset(time + 1900);
      return true;
    }
    if (this.tight >= 2) {
      this.detail = false;
      this.revision++;
      this.reset(time);
      return true;
    }
    if (this.spare >= 8) {
      if (this.tier < preferredTier(this.q)) {
        this.tier++;
        this.reset(time + 2600);
        return true;
      }
      if (small && this.tier === 1 && !this.detail) {
        this.detail = true;
        this.revision++;
        this.reset(time + 2600);
        return true;
      }
    }
    return false;
  }
}
