import { clamp } from "./kinematics";
export type Placement = "triptych" | "below" | "side";
export type TrayKey = "inputs" | "readings" | "signal";
export type SplitKey = "controls" | "numbers" | "scope" | "depth" | "width";
export type Area = TrayKey | "stage" | SplitKey;
export interface WorkspacePrefs {
  flip: boolean;
  hideInputs: boolean;
  hideReadings: boolean;
  hideScope: boolean;
  controls: number;
  numbers: number;
  scope: number;
  width: number;
  depth: number;
}
export const initialPrefs: WorkspacePrefs = {
  flip: false,
  hideInputs: false,
  hideReadings: false,
  hideScope: false,
  controls: 0,
  numbers: 0,
  scope: 0,
  width: 0,
  depth: 0,
};
export const playSpaceKey = "hexamotion.rig.layout.v1";
export function getLayout(): WorkspacePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(playSpaceKey) ?? "{}");
    const size = (k: string) => (Number.isFinite(raw[k]) ? clamp(raw[k], 0, 1600) : 0);
    return {
      flip: raw.flip === true,
      hideInputs: raw.hideInputs === true,
      hideReadings: raw.hideReadings === true,
      hideScope: raw.hideScope === true,
      controls: size("controls"),
      numbers: size("numbers"),
      scope: size("scope"),
      width: size("width"),
      depth: size("depth"),
    };
  } catch {
    return { ...initialPrefs };
  }
}
export type Slot = { x: number; y: number; width: number; height: number };
export type Split = {
  z: SplitKey;
  value: number;
  min: number;
  max: number;
  alongX: boolean;
  sign: number;
  name: string;
};
export type Layout = { mode: Placement; area: Partial<Record<Area, Slot>>; split: Split[] };
export function layout(
  w: number,
  h: number,
  p: WorkspacePrefs,
  dock: TrayKey,
  focus: "stage" | "signal" | null = null,
): Layout {
  const area: Layout["area"] = {},
    split: Split[] = [];
  const compact = w < 615 || h < 345;
  // When the address bar leaves < 270 px under the two headers there
  // isn't height for three rows of controls beneath the camera.
  const beside = w >= (h < 270 ? 432 : 450) && w >= h * 1.08;
  const mode: Placement =
    w >= 1094 && h >= 476 && w > h * 1.055 ? "triptych" : beside ? "side" : "below";
  const slot = (name: Area, x: number, y: number, width: number, height: number) => {
    area[name] = { x, y, width, height };
  };
  const bar = (
    z: SplitKey,
    value: number,
    min: number,
    max: number,
    alongX: boolean,
    sign: number,
    name: string,
  ) => {
    split.push({ z, value, min, max, alongX, sign, name });
  };
  if (focus) {
    slot(focus, 0, 0, w, h);
  } else if (mode === "triptych") {
    const gap = w >= 1350 ? 15 : 12;
    const leftHidden = p.flip ? p.hideReadings : p.hideInputs;
    const rightHidden = p.flip ? p.hideInputs : p.hideReadings;
    const g1 = leftHidden ? 0 : gap,
      g2 = rightHidden ? 0 : gap;
    const keep = Math.min(540, Math.round(w * 0.36));
    const min = 264,
      total = w - keep - g1 - g2;
    const rawL = p.flip ? p.numbers : p.controls,
      rawR = p.flip ? p.controls : p.numbers;
    const left = leftHidden
      ? 0
      : clamp(rawL || Math.round(clamp(w * 0.223, 276, 377)), min, total - (rightHidden ? 0 : min));
    const right = rightHidden
      ? 0
      : clamp(rawR || Math.round(clamp(w * 0.231, 280, 400)), min, total - left);
    if (!leftHidden) {
      slot(p.flip ? "readings" : "inputs", 0, 0, left, h);
      slot(p.flip ? "numbers" : "controls", left, 0, gap, h);
      bar(p.flip ? "numbers" : "controls", left, min, total - right, true, 1, "左側面板寬度");
    }
    if (!rightHidden) {
      slot(p.flip ? "inputs" : "readings", w - right, 0, right, h);
      slot(p.flip ? "controls" : "numbers", w - right - gap, 0, gap, h);
      bar(p.flip ? "controls" : "numbers", right, min, total - left, true, -1, "右側面板寬度");
    }
    const x = left + g1,
      width = w - left - right - g1 - g2;
    const depth = p.hideScope
      ? 0
      : clamp(p.scope || Math.round(clamp(h * 0.256, 165, 300)), 146, h - 268 - gap);
    const stageHeight = h - depth - (p.hideScope ? 0 : gap);
    slot("stage", x, 0, width, stageHeight);
    if (!p.hideScope) {
      slot("scope", x, stageHeight, width, gap);
      bar("scope", depth, 146, h - 268 - gap, false, -1, "示波器高度");
      slot("signal", x, h - depth, width, depth);
    }
  } else if (mode === "below") {
    const gap = h < 340 ? 8 : w < 380 ? 10 : 14;
    // Keep room for both the camera and three touch controls. Low square
    // displays put the camera tools on the edges, outside the model.
    const available = h - gap;
    const min = Math.min(215, Math.floor(available * 0.54), Math.max(91, available - 110));
    const reserved =
      available >= 330
        ? Math.max(145, Math.min(200, Math.floor(available * 0.425)))
        : Math.max(110, Math.floor(available * 0.42));
    const max = Math.max(min, available - reserved);
    const depth = clamp(
      p.depth || Math.round(Math.max(h * 0.425, h - w * 1.27, Math.min(326, h * 0.56))),
      min,
      max,
    );
    slot("stage", 0, 0, w, h - depth - gap);
    slot("depth", 0, h - depth - gap, w, gap);
    bar("depth", depth, min, max, false, -1, "下方面板高度");
    slot(dock, 0, h - depth, w, depth);
  } else {
    const gap = w < 466 ? 8 : compact ? 10 : 14;
    const min = Math.min(265, Math.round((w - gap) * 0.502), w - gap - 219);
    const max = Math.max(
      min,
      w - gap - Math.max(219, Math.min(340, Math.floor((w - gap) * 0.456))),
    );
    const width = clamp(p.width || Math.round(clamp(w * 0.372, 276, 465)), min, max);
    slot("stage", p.flip ? width + gap : 0, 0, w - width - gap, h);
    slot("width", p.flip ? width : w - width - gap, 0, gap, h);
    bar("width", width, min, max, true, p.flip ? 1 : -1, "工具面板寬度");
    slot(dock, p.flip ? 0 : w - width, 0, width, h);
  }
  return { mode, area, split };
}
