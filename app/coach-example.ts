import { locale } from "../lib/locale";
import { APPLICATIONS } from "../lib/applications";
import { WorldGesture, type GesturePoint, type SceneCommand } from "../lib/world-gesture";
import type { WorldId } from "../lib/worlds/types";
import type { Drive } from "./motion-pad";
const shortAxes: Record<WorldId, readonly [string, string]> = {
  flight: ["Roll", "Pitch"],
  driving: ["Steer", "Pedals"],
  marine: ["Heading", "Height"],
  seismic: ["Angle", "Motion"],
  optics: ["Mirror X", "Mirror Y"],
  docking: ["Port X", "Port Y"],
  rail: ["Cant", "Speed"],
  cinema: ["Rate", "Motion"],
  camera: ["Gain", "Shake"],
  balance: ["Angle", "Travel"],
  machining: ["Feed", "Radius"],
  vibration: ["Drive", "Damping"],
  photonics: ["Scan X", "Scan Y"],
};
export const axisLabels = (id: WorldId) =>
  locale === "en" ? shortAxes[id] : APPLICATIONS.find((a) => a.id === id)!.axes;
export const quickTips: Record<WorldId, string> = {
  flight: "轉動駕駛盤，往下拉抬頭。",
  driving: "轉動方向盤。左煞車，右油門。",
  marine: "轉指針改浪向，上拉浪峰。",
  seismic: "上拉波形，旋轉指針改震向。",
  optics: "左右撥動鼓輪，將光點對中。",
  docking: "把雙框環拖到十字中心。",
  rail: "左邊改軌道傾角，右邊推桿加速。",
  cinema: "橫拖膠片變速，推桿加強動感。",
  camera: "左右撥動鏡筒。左增益，右頻率。",
  balance: "從雙足之間向外畫箭頭。",
  machining: "轉手輪進給，張開雙指擴大刀路。",
  vibration: "橫掃頻譜，上下調整阻尼。",
  photonics: "滑動掃描，找到最亮的位置。",
};
export function example(id: WorldId, pair: boolean, t: number): GesturePoint[] {
  const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, p)));
  const drag = ease((t - 0.07) * 2.6),
    second = ease((t - 0.51) * 2.65);
  const precision = ["optics", "docking", "photonics"].includes(id);
  const yoke = ["flight", "driving", "rail"].includes(id);
  const spread = ["marine", "seismic", "balance", "camera"].includes(id);
  const sign = id === "flight" ? 1 : -1;
  if (!pair) {
    if (id === "marine" || id === "seismic" || id === "balance") {
      const angle = 0.48 * drag,
        radius = 0.66 * 63 + 19 * second;
      return [{ x: 128 + radius * Math.sin(angle), y: 106 - radius * Math.cos(angle) }];
    }
    return [{ x: 110 + 66 * drag, y: 60 + 29 * sign * second }];
  }
  const rotation = yoke || spread ? 0.55 * drag : 0;
  const distance = precision || yoke ? 44 : 38 + 25 * second;
  const x = precision || (!spread && !yoke) ? 114 + 60 * drag : 146;
  // Center the whole pitch stroke so both 14 px contact rings stay inside
  // the 110 px viewBox, even at the peak rotation of the yoke.
  const y = yoke ? 55 + sign * (26 * second - 13) : precision ? 57 - 26 * second : 55;
  return [-1, 1].map((s) => ({
    x: x + s * Math.cos(rotation) * distance,
    y: y + s * Math.sin(rotation) * distance,
  }));
}

// Integrate a deterministic path once, then sample it at the display cadence.
// This keeps the final challenge marks identical on 30, 60 and 120 Hz panels.
export function lessonPath(id: WorldId | "manual", pair: boolean, axis: Drive) {
  const model = id === "manual" ? null : new WorldGesture(id);
  let v = { x: 0, y: 0 };
  const samples: { points: GesturePoint[]; command: SceneCommand }[] = [];
  const smooth = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    if (id === "manual") {
      const x = 0.59 * smooth((t - 0.07) * 2.5),
        y = 0.46 * smooth((t - 0.48) * 2.5);
      if (axis === "twist") {
        const rad = (x * 14 * Math.PI) / 180 / 0.65,
          d = 36 + y * 30;
        const points = [-1, 1].map((sign) => ({
          x: 146 + sign * d * Math.cos(rad),
          y: 55 + sign * d * Math.sin(rad),
        }));
        samples.push({ points, command: { x, y } });
      } else samples.push({ points: [{ x: 117 + x * 80, y: 72 - y * 80 }], command: { x, y } });
    } else {
      const points = example(id, pair, t);
      points.forEach((p, j) => {
        if (i === 0) model!.begin(j, p, 0);
        else model!.move(j, p);
      });
      v = model!.sample(v, { width: 292, height: 110 });
      samples.push({ points, command: v });
    }
  }
  return samples;
}
