import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  CircleDot,
  Cog,
  Gauge,
  MoveHorizontal,
  RotateCcw,
  Weight,
} from "lucide-react";
import { DEFAULT_GEOMETRY, DEG, HOME, type Geometry } from "../lib/kinematics";
import { calibration } from "../lib/calibration";
import { numberAt } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import { Scrub, type Bench } from "./bench";
import { handsOff } from "./engine-model";
import { LabInfo, LabTabs, LabTitle, LabWindow } from "./lab-chrome";
import { Readouts } from "./engine-parts";
import { LoadDrawing, PlanDrawing, ResponseDiagram, SectionDrawing } from "./datum-drawing";

const pages = [
  ["rings", "接點", CircleDot],
  ["stroke", "缸長", ArrowLeftRight],
  ["mass", "配重", Weight],
  ["drive", "伺服", Gauge],
] as const;
type Page = (typeof pages)[number][0];
type Key = keyof Geometry | "offset";
type Field = [Key, string, number, number, number, string, number?, number?];
const sections: Record<Page, { title: string; cue: string; explain: string; fields: Field[] }> = {
  rings: {
    title: "接點半徑",
    cue: "拖曳任一接點，改變整圈半徑。",
    explain:
      "青綠色是底座，橙色是上台面。圓心在平台中心軸上。原點高度由底座座標原點量到台面接點平面。",
    fields: [
      ["baseRadius", "底座 R₀", 300, 550, 1, "mm", 1000],
      ["topRadius", "台面 R₁", 200, 380, 1, "mm", 1000],
    ],
  },
  stroke: {
    title: "伸縮缸行程",
    cue: "拖曳兩個限位標記，調整缸長。",
    explain:
      "L₀ 是原點時兩個接頭中心的距離。最短缸長必須容納整支活塞桿與 10 mm 的端部間隙。六支缸共用同一組限制。",
    fields: [
      ["minLength", "最短缸長", 250, 500, 1, "mm", 1000],
      ["maxLength", "最長缸長", 500, 850, 1, "mm", 1000],
    ],
  },
  mass: {
    title: "靜態軸力",
    cue: "左右拖曳配重，觀察六腿如何分擔。",
    explain:
      "以台面質量、配重及目前重力，求解原點靜力平衡。正值為推力，負值為拉力。未計入治具、缸體自重、慣性與碰撞。",
    fields: [
      ["mass", "平台質量", 5, 80, 1, "kg"],
      ["payload", "負載", 0, 300, 1, "kg"],
      ["offset", "偏心距 X", -150, 150, 1, "mm", 1000],
    ],
  },
  drive: {
    title: "伺服指令",
    cue: "調整限制，再量測指令曲線。",
    explain:
      "在行程中段以 240 Hz 計算單腿階躍，最高位移 50 mm。使用目前的阻尼及預覽配重。推力上限只影響實體受力，指令曲線未包含碰撞或反作用力。",
    fields: [
      ["maxVelocity", "速度上限", 30, 300, 1, "mm/s", 1000],
      ["maxAcceleration", "加速度上限", 0.2, 3, 0.1, "m/s²", 1, 1],
      ["maxJerk", "加加速度上限", 2, 40, 1, "m/s³"],
      ["maxForce", "單腿推力上限", 200, 5000, 10, "N"],
    ],
  },
};
const mm = (m: number) => numberAt(m * 1000, 1);
export function GeometryWindow({ b, close }: { b: Bench; close: () => void }) {
  const s = b.sim;
  const [page, choose] = useState<Page>("rings");
  const [g, update] = useState<Geometry>(() => ({ ...s.geometry }));
  const [offset, move] = useState(s.payloadOffset);
  const [error, fail] = useState("");
  const datum = useMemo(() => calibration(g, s.gravity, offset), [g, s.gravity, offset]);
  const chart = sections[page];
  const issue = error || datum.issue;
  const block = handsOff(b) || s.recording;
  const warning =
    issue ||
    (s.recording
      ? "請先停止資料錄製。"
      : s.estop
        ? "制動中，無法套用。"
        : block
          ? "請先返回即時模擬。"
          : datum.reserve < 0
            ? "原點靜態負載超過單腿推力上限。"
            : "");
  function change(key: Key, value: number) {
    fail("");
    if (key === "offset") move(value);
    else update((current) => ({ ...current, [key]: value }));
  }
  function restore() {
    update({ ...DEFAULT_GEOMETRY });
    move(0);
    fail("");
    pulse();
  }
  function submit() {
    if (issue || block) return;
    if (!s.applySettings(g)) {
      fail(s.message);
      return;
    }
    s.setPayload(g.payload, offset);
    b.session.cancel();
    b.session.run = null;
    b.rig.cancelThrow();
    b.setManip("off");
    b.refresh();
    pulse(12);
    close();
  }
  const drawing = { g, datum, change, offset };
  const title =
    page === "rings"
      ? "XY · mm"
      : page === "stroke"
        ? "A01 — A06"
        : page === "mass"
          ? "Jᵀ f = w"
          : "240 Hz";
  const margin = page === "drive" || page === "mass";
  return (
    <LabWindow
      name="geometry"
      title="機構校正"
      icon={Cog}
      b={b}
      code="HX–06  /  DATUM"
      close={close}
      nav={<LabTabs name="機構校正" items={pages} value={page} change={choose} />}
    >
      <div className="geo-table" data-geo={page} data-valid={!issue}>
        <div className="geo-print">
          <div className="geo-legend">
            <span>{title}</span>
            <small>HOME · Z {HOME[2] * 1000} mm</small>
          </div>
          {page === "rings" ? (
            <PlanDrawing {...drawing} />
          ) : page === "mass" ? (
            <LoadDrawing {...drawing} />
          ) : page === "stroke" ? (
            <SectionDrawing {...drawing} />
          ) : (
            <ResponseDiagram g={g} damping={s.control.damping} />
          )}
          <div className="geo-cue" data-qa-text>
            <MoveHorizontal size={17} />
            {chart.cue}
          </div>
          <Readouts
            className="geo-metrics"
            items={
              margin
                ? [
                    ["總質量", numberAt(g.mass + g.payload, 0), "kg"],
                    [
                      "軸力峰值",
                      numberAt(datum.forces ? Math.max(...datum.forces.map(Math.abs)) : NaN, 1),
                      "N",
                    ],
                    [
                      "推力餘量",
                      numberAt(datum.reserve, 1),
                      "N",
                      datum.reserve < 0 ? "limit" : "ok",
                    ],
                  ]
                : [
                    ["原點缸長", mm(datum.length), "mm"],
                    ["行程餘量", mm(datum.stroke), "mm", datum.stroke < 0 ? "limit" : "ok"],
                    page === "stroke"
                      ? [
                          "收納餘量",
                          mm(datum.clearance),
                          "mm",
                          datum.clearance < 0 ? "limit" : "ok",
                        ]
                      : [
                          "接頭角",
                          numberAt(datum.angle / DEG, 1),
                          "°",
                          datum.angle >= g.jointLimit ? "limit" : "ok",
                        ],
                  ]
            }
          />
        </div>
        <div className="geo-edits">
          <div className="lab-shelf">
            <LabTitle title={chart.title} label={title}>
              <LabInfo title="校正說明">
                <p>{chart.cue}</p>
                <p>{chart.explain}</p>
                <p>
                  球體 Ø 40 mm · 台面傾角上限 {numberAt(g.tiltLimit / DEG, 1)}° · 接頭上限{" "}
                  {numberAt(g.jointLimit / DEG, 1)}°
                </p>
                <p>套用時台面回到原點並移除測試物，已錄製的資料會保留。</p>
              </LabInfo>
            </LabTitle>
            <p className="geo-description" data-qa-text>
              {chart.explain}
            </p>
            <div className="geo-faders">
              {chart.fields.map(([key, label, min, max, step, unit, factor = 1, digits = 0], i) => (
                <div
                  key={key}
                  data-param={key}
                  data-tint={page === "rings" || page === "stroke" ? i : -1}
                >
                  <Scrub
                    label={label}
                    value={(key === "offset" ? offset : g[key]) * factor}
                    min={min}
                    max={max}
                    step={step}
                    unit={unit}
                    digits={digits}
                    reset={key === "offset" ? 0 : DEFAULT_GEOMETRY[key] * factor}
                    onChange={(n) => change(key, n / factor)}
                  />
                </div>
              ))}
            </div>
            <div className="geo-limit">
              <span>Ø 40 mm</span>
              <span>α ≤ {numberAt(g.tiltLimit / DEG, 0)}°</span>
              <span>θ &lt; {numberAt(g.jointLimit / DEG, 0)}°</span>
            </div>
          </div>
          <div className="geo-foot">
            <div data-qa-text className="geo-state" role="status" data-warn={!!warning}>
              {warning ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
              <span>{warning || "套用會清空測試物並回到原點。"}</span>
            </div>
            <div className="lab-actions">
              <button
                className="hx-key"
                data-geo-action="reset"
                onClick={restore}
                aria-label="恢復預設值"
                title="恢復預設值"
              >
                <RotateCcw />
                <span>預設值</span>
              </button>
              <button
                className="hx-primary"
                data-geo-action="apply"
                disabled={!!issue || block}
                onClick={submit}
              >
                <Check />
                套用並歸零
              </button>
            </div>
          </div>
        </div>
      </div>
    </LabWindow>
  );
}
