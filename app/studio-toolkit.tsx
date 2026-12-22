import { useState } from "react";
import {
  Activity,
  Aperture,
  ArrowUpRight,
  BookOpen,
  Camera,
  CircleHelp,
  Clapperboard,
  ClipboardCheck,
  Crosshair,
  Expand,
  Gamepad2,
  Hand,
  Layers3,
  LayoutGrid,
  Minimize,
  Move3D,
  Orbit,
  Scan,
  SlidersHorizontal,
  Target,
  Trash2,
  Trophy,
  Waypoints,
} from "lucide-react";
import { Glide } from "./v9/glide";
import { pulse } from "../lib/render-profile";
import { RigCameras, stagePhoto } from "./rig-cameras";

const modes = [
  ["free", "物理遊樂場", "拋出五種材質的球，試試自動置中。", Gamepad2],
  ["path", "手繪循跡", "隨手畫一筆，讓平台帶球追上軌跡。", Waypoints],
  ["maze", "滾球迷宮", "傾斜台面，抓準通過閘門的時機。", LayoutGrid],
  ["challenge", "限時挑戰", "比速度、比穩定，也能比能耗。", Trophy],
  ["engineering", "工程工作臺", "調好控制器，比較兩次實驗結果。", SlidersHorizontal],
  ["film", "導播台", "回看剛才的動作，剪成一支短片。", Clapperboard],
] as const;

export type StudioAction =
  | "throw"
  | "push"
  | "orbit"
  | "xray"
  | "explode"
  | "size"
  | "auto"
  | "guide"
  | "clear"
  | "capture"
  | "telemetry"
  | "film"
  | "manual";
export interface ToolkitState {
  scene: string;
  camera: string;
  choose: (v: string) => void;
  act: (v: StudioAction) => void;
  exploded: boolean;
  xray: boolean;
  throwing: boolean;
  pushing: boolean;
  expanded: boolean;
  auto: boolean;
  busy: boolean;
  direct: boolean;
  count: number;
  canCapture: boolean;
  braked: boolean;
}

function Workspaces({ scene, act }: ToolkitState) {
  return (
    <section className="cs-spaces">
      <div className="cs-subhead">
        <LayoutGrid />
        工作臺
      </div>
      <div className="cs-destinations">
        {modes.map(([id, name, hint, Icon]) => (
          <a
            key={id}
            data-destination={id}
            title={hint}
            href={
              import.meta.env.BASE_URL +
              "?panel=" +
              id +
              (scene !== "manual" ? "&scene=" + scene : "")
            }
            onClick={
              id === "film"
                ? (event) => {
                    if (event.altKey || event.ctrlKey || event.shiftKey || event.metaKey) return;
                    event.preventDefault();
                    event.stopPropagation();
                    act("film");
                  }
                : undefined
            }
          >
            <img src={stagePhoto(id)} alt="" width="583" height="369" draggable={false} />
            <span className="cs-tile-text">
              <b>
                <Icon size={16} />
                {name}
              </b>
              <small>{hint}</small>
            </span>
            <ArrowUpRight size={15} />
          </a>
        ))}
      </div>
    </section>
  );
}

function PlatformControls(p: ToolkitState) {
  const manual = p.scene === "manual";
  const keys: [StudioAction, string, typeof Target, boolean?, boolean?][] = [
    ["orbit", "環視", Orbit, !p.throwing && !p.pushing && !p.direct],
    ["throw", "投球", Target, p.throwing, p.busy],
    ["push", "推台", Hand, p.pushing, p.busy],
    ["xray", "透視機構", Scan, p.xray],
    ["explode", p.exploded ? "組裝" : "分解", Layers3, p.exploded],
    ["size", p.expanded ? "縮小" : "放大檢視", p.expanded ? Minimize : Expand, p.expanded],
    manual
      ? ["auto", "自動置中", Crosshair, p.auto, p.busy]
      : ["manual", "自由操控", Move3D, undefined, p.braked],
    ["clear", "清空球體", Trash2, undefined, !p.count],
    ["capture", manual ? "拍照" : "同步截圖", Camera, undefined, !p.canCapture],
  ];
  return (
    <section className="cs-platform">
      <div className="cs-subhead">
        <Move3D />
        平台操作<span>HX-06</span>
      </div>
      <div className="cs-keypad">
        {keys.map(([key, text, Icon, pressed, disabled]) => (
          <button
            data-machine={key}
            key={key}
            type="button"
            data-snapshot={key === "capture" ? (manual ? "single" : "pair") : undefined}
            aria-pressed={pressed}
            disabled={disabled}
            title={key === "capture" ? (manual ? "擷取平台" : "擷取雙視窗") : text}
            onClick={() => {
              p.act(key);
              pulse(8);
            }}
          >
            <Icon size={18} />
            <span>{text}</span>
            {key === "clear" && p.count > 0 && <em>{p.count}</em>}
            {pressed && <i aria-hidden />}
          </button>
        ))}
      </div>
    </section>
  );
}

const shelves = [
  ["platform", "平台", Move3D],
  ["lenses", "視角", Aperture],
  ["modes", "工作臺", LayoutGrid],
] as const;
export function StudioToolkit(p: ToolkitState) {
  const [side, pick] = useState<(typeof shelves)[number][0]>("platform");
  const change = (id: typeof side) => {
    pick(id);
    pulse(6);
  };
  return (
    <div className="cs-toolkit" data-shelf={side}>
      <div className="sensor-switch cs-shelves" role="group" aria-label="實驗工具">
        {shelves.map(([id, word, Icon]) => (
          <button
            key={id}
            data-shelf-pick={id}
            aria-pressed={id === side}
            onClick={() => change(id)}
          >
            <Icon size={15} />
            {word}
          </button>
        ))}
        <Glide />
      </div>
      <div className="cs-tool-panels">
        <div className="cs-rig-panel">
          <PlatformControls {...p} />
          <section className="cs-lenses">
            <div className="cs-subhead">
              <Aperture />
              平台視角
            </div>
            <RigCameras scene={p.scene} selected={p.camera} choose={p.choose} />
          </section>
        </div>
        <Workspaces {...p} />
      </div>
      <nav className="cs-shortcuts" aria-label="操作與參考">
        <button data-machine="guide" onClick={() => p.act("guide")}>
          <CircleHelp />
          <span>手勢指南</span>
        </button>
        <button data-machine="telemetry" onClick={() => p.act("telemetry")}>
          <Activity />
          <span>即時遙測</span>
        </button>
        <a href={import.meta.env.BASE_URL + "?reference=manual"}>
          <BookOpen />
          <span>系統手冊</span>
        </a>
        <a href={import.meta.env.BASE_URL + "?reference=verification"}>
          <ClipboardCheck />
          <span>驗證紀錄</span>
        </a>
      </nav>
    </div>
  );
}
