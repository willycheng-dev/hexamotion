import { Aperture, Check, ChevronDown, Scan } from "lucide-react";
import { pulse } from "../lib/render-profile";
import { Flyout } from "./console-elements";

export const payloadName: Record<string, string> = {
  flight: "飛行座椅",
  driving: "賽車桶椅",
  cinema: "影院座椅",
  rail: "列車駕駛台",
  marine: "船載雲台",
  camera: "攝影機",
  docking: "對接環",
  optics: "望遠鏡副鏡",
  balance: "足底壓力板",
  machining: "加工夾具",
  photonics: "光纖耦合台",
  seismic: "振動試驗架",
  vibration: "振動試件",
};
export const views = {
  payload: "隨台近拍",
  orbit: "斜視",
  top: "俯視",
  front: "正面",
  side: "側面",
  actuator: "特寫",
  cinematic: "環拍",
  iso: "等角",
  board: "台面特寫",
  ball: "球體",
} as const;
export const studioViews = ["orbit", "top", "front", "side", "actuator", "cinematic"] as const;
const bench = [
  "orbit",
  "top",
  "iso",
  "front",
  "side",
  "ball",
  "actuator",
  "cinematic",
  "board",
] as const;

type ViewKey = keyof typeof views;
export const stagePhoto = (name: string) =>
  import.meta.env.BASE_URL + "stage/cameras/" + name + ".webp";
type Options = {
  selected: string;
  choose: (name: string) => void;
  extended?: boolean;
  scene?: string;
};
export function RigCameras({ selected, choose, extended, scene }: Options) {
  const load = scene && payloadName[scene];
  return (
    <div
      className="rig-cameras"
      data-payload={!!load}
      role="group"
      aria-label="選擇平台視角"
      data-extended={!!extended}
    >
      {load && (
        <button
          type="button"
          data-angle="payload"
          aria-pressed={selected === "payload"}
          title={views.payload + " · " + load}
          onClick={() => {
            choose("payload");
            pulse(9);
          }}
        >
          <img
            width="342"
            height="216"
            alt=""
            src={stagePhoto("payload-" + scene)}
            draggable={false}
          />
          <span>
            <Scan size={16} />
            <b>{views.payload}</b>
            <em>{load}</em>
          </span>
          {selected === "payload" && (
            <i>
              <Check size={13} strokeWidth={2.8} />
            </i>
          )}
        </button>
      )}
      {(extended ? bench : studioViews).map((key) => (
        <button
          type="button"
          key={key}
          data-angle={key}
          title={views[key]}
          aria-pressed={key === selected}
          onClick={() => {
            choose(key);
            pulse(7);
          }}
        >
          <img width="342" height="216" src={stagePhoto(key)} alt="" draggable={false} />
          <span>{views[key]}</span>
          {key === selected && (
            <i>
              <Check size={13} strokeWidth={2.8} />
            </i>
          )}
        </button>
      ))}
    </div>
  );
}
export function ViewMenu({ selected, choose, extended, scene }: Options) {
  const name =
    selected === "track"
      ? "路線"
      : selected === "orbit" && extended
        ? "視角"
        : (views[selected as ViewKey] ?? "視角");
  return (
    <Flyout
      title="相機視角"
      name="rig-gallery"
      className={extended ? "hx-camera" : "select-cam"}
      trigger={
        <>
          <Aperture size={16} />
          <span data-angle-current={selected}>{name}</span>
          <ChevronDown size={13} />
        </>
      }
    >
      {(close) => (
        <RigCameras
          scene={scene}
          selected={selected}
          extended={extended}
          choose={(id) => {
            choose(id);
            close();
          }}
        />
      )}
    </Flyout>
  );
}
