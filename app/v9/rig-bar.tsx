import {
  Aperture,
  ArrowLeft,
  Camera,
  Clapperboard,
  Crosshair,
  Hand,
  Images,
  Layers3,
  Orbit,
  Ruler,
  Scan,
  Target,
  Trash2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import type { LabScene } from "../../lib/scene";
import { diagnostics } from "../../lib/measurement-layer";
import { metricLeg, panes, readouts, useRigMode } from "../rig-tools";
import { payloadName, studioViews, views } from "../rig-cameras";
import { MorphBar } from "./morph-bar";
import { Glide } from "./glide";

export type BarContext = "tools" | "measure" | "camera" | "capture";
type ToolId = "orbit" | "throw" | "push" | "xray" | "explode";

export function RigBar(p: {
  rig?: LabScene;
  context: BarContext;
  setContext: (next: BarContext) => void;
  manual: boolean;
  scene: string;
  busy: boolean;
  direct: boolean;
  throwing: boolean;
  pushing: boolean;
  xray: boolean;
  exploded: boolean;
  auto: boolean;
  count: number;
  camera: string;
  tool: (id: ToolId) => void;
  chooseCamera: (id: string) => void;
  resetCamera: () => void;
  selectLeg: (index: number) => void;
  toggleAuto: () => void;
  clear: () => void;
  snapshot: () => void;
  pair?: () => void;
  film: () => void;
}) {
  const context = p.rig && !p.exploded ? p.context : "tools";
  const open = (next: BarContext) => () => p.setContext(next);
  const back = (
    <button
      type="button"
      className="bar-back"
      aria-label="返回平台工具"
      title="返回平台工具"
      onClick={open("tools")}
    >
      <ArrowLeft />
    </button>
  );
  let body: ReactNode;
  if (context === "measure" && p.rig) body = <MeasureStrip {...p} rig={p.rig} back={back} />;
  else if (context === "camera")
    body = (
      <>
        {back}
        <div className="bar-set">
          {(payloadName[p.scene] ? (["payload", ...studioViews] as const) : studioViews).map(
            (id) => (
              <button
                type="button"
                key={id}
                data-bar-view={id}
                aria-pressed={p.camera === id}
                onClick={() => p.chooseCamera(id)}
              >
                {views[id]}
              </button>
            ),
          )}
          <Glide />
        </div>
      </>
    );
  else if (context === "capture")
    body = (
      <>
        {back}
        <button type="button" onClick={p.snapshot}>
          <Camera />
          平台靜照
        </button>
        {!p.manual && (
          <button type="button" disabled={!p.pair} onClick={p.pair}>
            <Images />
            場景與平台
          </button>
        )}
        <button type="button" className="bar-film" onClick={p.film}>
          <Clapperboard />
          最近 15 秒
        </button>
      </>
    );
  else {
    const free = !p.throwing && !p.pushing && !p.direct;
    const first = p.manual ? "重設視角" : "環視";
    body = (
      <>
        <button
          type="button"
          className={free ? "active" : ""}
          title={first}
          onClick={() => p.tool("orbit")}
          aria-pressed={free}
        >
          <Orbit />
          <span>{first}</span>
        </button>
        <button
          type="button"
          className={p.throwing ? "active" : ""}
          disabled={p.busy}
          title="投球"
          onClick={() => p.tool("throw")}
          aria-pressed={p.throwing}
        >
          <Target />
          <span>投球</span>
        </button>
        <button
          type="button"
          className={p.pushing ? "active" : ""}
          disabled={p.busy}
          title="推台"
          onClick={() => p.tool("push")}
          aria-pressed={p.pushing}
        >
          <Hand />
          <span>推台</span>
        </button>
        <em />
        <button
          type="button"
          className={p.xray ? "active" : ""}
          title="透視機構"
          onClick={() => p.tool("xray")}
          aria-pressed={p.xray}
        >
          <Scan />
          <span>透視</span>
        </button>
        <button
          type="button"
          className={p.exploded ? "active" : ""}
          title={p.exploded ? "重新組裝" : "分解"}
          aria-label={p.exploded ? "重新組裝" : "分解"}
          onClick={() => p.tool("explode")}
          aria-pressed={p.exploded}
        >
          <Layers3 />
          <span>{p.exploded ? "組裝" : "分解"}</span>
        </button>
        <em />
        {/* The trailing slot belongs to the tool in hand. Tools before it keep their order. */}
        {p.throwing ? (
          <>
            <button
              type="button"
              aria-pressed={p.auto}
              className={p.auto ? "respond" : ""}
              title="自動置中"
              onClick={p.toggleAuto}
            >
              <Crosshair />
              <span>自動置中</span>
            </button>
            <button type="button" title="清空球體" disabled={!p.count} onClick={p.clear}>
              <Trash2 />
              <b>{p.count}</b>
            </button>
          </>
        ) : p.pushing || p.exploded ? (
          <span className="bar-hint">{p.pushing ? "在台面拖出力向量" : "模擬已暫停"}</span>
        ) : (
          <div className="bar-more">
            <button
              type="button"
              title="量測圖層"
              aria-label="量測圖層"
              aria-keyshortcuts="M"
              data-bar="measure"
              data-lit={!!p.rig && p.rig.measure.mode !== "off"}
              disabled={!p.rig}
              onClick={open("measure")}
            >
              <Ruler />
            </button>
            <button
              type="button"
              title="切換平台視角"
              aria-label="切換平台視角"
              aria-keyshortcuts="V"
              data-bar="camera"
              disabled={!p.rig}
              onClick={open("camera")}
            >
              <Aperture />
            </button>
            <button
              type="button"
              title="拍照與錄影"
              aria-label="拍照與錄影"
              aria-keyshortcuts="C"
              data-bar="capture"
              disabled={!p.rig}
              onClick={open("capture")}
            >
              <Camera />
            </button>
          </div>
        )}
      </>
    );
  }
  return (
    <MorphBar context={context} label="平台工具">
      {body}
    </MorphBar>
  );
}

function MeasureStrip({
  rig,
  back,
  selectLeg,
  resetCamera,
}: {
  rig: LabScene;
  back: ReactNode;
  selectLeg: (index: number) => void;
  resetCamera: () => void;
}) {
  const { m, change } = useRigMode(rig);
  const s = rig.lastState;
  const [first] = s ? readouts(s, m.mode, m.index) : [];
  return (
    <>
      {back}
      <div className="bar-set icons">
        {diagnostics.map((id) => {
          const [Icon, name] = panes[id];
          return (
            <button
              type="button"
              key={id}
              data-bar-layer={id}
              aria-label={name}
              title={name}
              aria-pressed={m.mode === id}
              onClick={() => {
                if (rig.inspectingMount && !metricLeg(id)) resetCamera();
                change(m.mode === id ? "off" : id);
              }}
            >
              <Icon />
            </button>
          );
        })}
        <Glide />
      </div>
      {m.mode !== "off" && (
        <>
          {metricLeg(m.mode) && (
            <button
              type="button"
              className="bar-leg"
              title="下一支致動器"
              aria-label="下一支致動器"
              onClick={() => {
                const next = (m.index + 1) % 6;
                if (rig.inspectingMount) rig.inspectMount(next);
                change(m.mode, next);
                selectLeg(next);
              }}
            >
              A0{m.index + 1}
            </button>
          )}
          {first && (
            <output className="bar-value">
              {!metricLeg(m.mode) && <small>{first[0]}</small>}
              <b>{first[1]}</b>
            </output>
          )}
          <button
            type="button"
            aria-label="關閉圖層"
            title="關閉圖層"
            onClick={() => {
              if (rig.inspectingMount) resetCamera();
              change("off");
            }}
          >
            <X />
          </button>
        </>
      )}
    </>
  );
}
