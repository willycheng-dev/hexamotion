export type LaunchSettings = {
  x: number;
  y: number;
  height: number;
  azimuth: number;
  elevation: number;
  speed: number;
  aimAtCenter?: boolean;
};
export const DEFAULT_LAUNCH: LaunchSettings = {
  x: 0.09,
  y: 0.065,
  height: 0.12,
  azimuth: -145,
  elevation: -15,
  speed: 0,
};
/** Deck-space vector from the ray hits, in metres. */
export function deckCast(
  start: { x: number; y: number },
  end: { x: number; y: number },
): LaunchSettings {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  return {
    x: start.x,
    y: start.y,
    height: 0.12,
    azimuth: (Math.atan2(dy, dx) * 180) / Math.PI,
    elevation: 0,
    speed: Math.min(0.85, Math.hypot(dx, dy) * 2.5),
  };
}
type Point = { x: number; y: number };
/** The origin may have been clipped in from the rim. Velocity is measured
 * between the two finger positions on the *same* deck plane, never from
 * that clipped location or from last frame's deck. Absorb tap jitter. */
export function pointerCast(
  origin: Point,
  first: Point,
  last: Point,
  pixels: number,
  playHeight?: number,
): LaunchSettings {
  const u = Math.max(0, Math.min(1, (pixels - 4) / 5));
  const strength = u * u * (3 - 2 * u);
  const dx = (last.x - first.x) * strength,
    dy = (last.y - first.y) * strength;
  const basic = deckCast(origin, { x: origin.x + dx, y: origin.y + dy });
  if (playHeight === undefined) return basic;
  return { ...basic, height: playHeight, speed: Math.min(1.08, Math.hypot(dx, dy) * 3.16) };
}
export function launchVelocity(s: LaunchSettings) {
  const a = s.aimAtCenter ? Math.atan2(-s.y, -s.x) : (s.azimuth * Math.PI) / 180,
    e = (s.elevation * Math.PI) / 180;
  return {
    x: s.speed * Math.cos(e) * Math.cos(a),
    y: s.speed * Math.cos(e) * Math.sin(a),
    z: s.speed * Math.sin(e),
  };
}

export function aimLaunchAtCenter(s: LaunchSettings): LaunchSettings {
  const distance = Math.hypot(s.x, s.y);
  return {
    ...s,
    aimAtCenter: true,
    azimuth: distance > 1e-8 ? (Math.atan2(-s.y, -s.x) * 180) / Math.PI : 0,
    speed: distance > 1e-8 ? s.speed || 0.3 : 0,
  };
}

export function updateLaunch(s: LaunchSettings, patch: Partial<LaunchSettings>): LaunchSettings {
  const next = { ...s, ...patch };
  if (patch.azimuth !== undefined) next.aimAtCenter = false;
  if (next.aimAtCenter) {
    next.azimuth =
      Math.hypot(next.x, next.y) > 1e-8 ? (Math.atan2(-next.y, -next.x) * 180) / Math.PI : 0;
  }
  return next;
}

/** An estimate against a frozen deck. Gravity is resolved into the
 * plate's local frame. No landing is displayed for a miss in zero-g. */
export function estimateFlight(
  s: LaunchSettings,
  localG: { x: number; y: number; z: number },
  clearance = 0.02,
) {
  const start = { x: s.x, y: s.y, z: 0.022 + s.height };
  const v = launchVelocity(s);
  const drop = s.height - clearance;
  const g = -localG.z;
  const disc = v.z * v.z + 2 * g * drop;
  const hit =
    g > 1e-8 && disc >= 0 ? (v.z + Math.sqrt(disc)) / g : v.z < 0 ? -drop / v.z : Infinity;
  function at(t: number) {
    const d = 0.5 * t * t;
    return {
      x: start.x + v.x * t + localG.x * d,
      y: start.y + v.y * t + localG.y * d,
      z: start.z + v.z * t + localG.z * d,
    };
  }
  return { at, hit, spot: Number.isFinite(hit) ? at(hit) : null };
}
