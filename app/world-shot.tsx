import { useReducer } from "react";
import { ChevronDown, Video } from "lucide-react";
import { TakePicker } from "./take-picker";
import { pulse } from "../lib/render-profile";
import type { ApplicationSession } from "../lib/applications";
import type { WorldId } from "../lib/worlds/types";
import { Flyout } from "./console-elements";
import "./world-shot.css";

export const opticsMenu: Record<
  WorldId,
  { views: [string, string, string, string]; options: [string, string, ...string[]]; note: string }
> = {
  flight: {
    views: ["伴飛", "座艙", "機翼", "尾追"],
    options: ["日光", "夕照"],
    note: "從座艙看地平線，在機翼旁看翼尖如何隨轉向彎曲。",
  },
  driving: {
    views: ["追車", "車內", "車頭", "俯瞰"],
    options: ["晴天", "雨天", "黃昏", "夜賽"],
    note: "夜賽的頭燈會跟著轉向。雨天改變視線與聲音，輪胎抓地設定不變。",
  },
  marine: {
    views: ["全船", "船橋", "甲板", "船首"],
    options: ["日光", "夜雨"],
    note: "從甲板對照補償台與船身。拖動海面就能改變浪向與波高。",
  },
  seismic: {
    views: ["建築", "室內", "屋頂", "街面"],
    options: ["外觀", "樓層位移", "斜撐應力"],
    note: "斜撐橙色受拉，藍色受壓。九層線彈性模型僅供教學。",
  },
  optics: {
    views: ["全景", "主鏡", "焦面", "副鏡"],
    options: ["光路", "觀測"],
    note: "把星點移到焦面中心，觀察副鏡的實際位移。",
  },
  docking: {
    views: ["外觀", "瞄準", "接合環", "尾追"],
    options: ["日照", "夜側"],
    note: "切到瞄準視角，把捕獲環移進準星，再從側面查看接合位置。",
  },
  rail: {
    views: ["跟拍", "駕駛室", "轉向架", "車窗"],
    options: ["山谷", "隧道"],
    note: "從車窗看車體傾斜，或到轉向架旁觀察輪軌運動。",
  },
  cinema: {
    views: ["影廳", "前排", "乘車", "動感座椅"],
    options: ["白天", "夜場"],
    note: "切到動感座椅，看六支推桿伸縮。桿越長，底座燈條越長。",
  },
  camera: {
    views: ["攝影棚", "監看器", "雙路比較", "雲台"],
    options: ["取景", "軌跡"],
    note: "雙路比較同步顯示防震前後的影像，橫拖可調整補償量。",
  },
  balance: {
    views: ["全身", "側面", "足底", "儀表"],
    options: ["受力示意", "原貌"],
    note: "足底標記呈現簡化倒單擺估算的壓力中心，僅供教學。",
  },
  machining: {
    views: ["全機", "刀尖", "刀路", "控制器"],
    options: ["圓弧乾跑", "切削預演"],
    note: "預演按實際刀尖軌跡移除虛擬材料。平台仍採空載，未模擬切削力。",
  },
  vibration: {
    views: ["全景", "試體", "示波器", "頻率響應"],
    options: ["示蹤", "原貌"],
    note: "藍綠線是穩態理論值。橙點是模擬量測值，也會受到暫態和行程限制影響。",
  },
  photonics: {
    views: ["工作臺", "端面", "晶片", "功率圖"],
    options: ["光斑", "功率軌跡"],
    note: "雙指一起滑動微調光纖。在放大的高斯模型中尋找最大耦合功率。",
  },
};
export function WorldShot({
  id,
  apps,
  select,
  loading,
  problem,
  stopped,
}: {
  id: WorldId;
  apps: ApplicationSession;
  select: () => void;
  loading: boolean;
  problem: string;
  stopped: boolean;
}) {
  const { views, options, note } = opticsMenu[id];
  const { camera, variant } = apps.shot;
  const [, refresh] = useReducer((n) => n + 1, 0);
  const status = problem ? "OFFLINE" : loading ? "LOAD" : stopped ? "HOLD" : "LIVE";
  return (
    <div
      className="world-channel v8-plate"
      data-status={status}
      data-camera={camera}
      data-variant={variant}
    >
      <div className={"world-broadcast" + (stopped ? " held" : "")}>
        <i />
        {status}
      </div>
      <Flyout
        title="場景鏡位與效果"
        className="shot-select"
        placement="end"
        name="take-menu"
        disabled={loading || !!problem}
        label={"場景鏡位與效果" + " · " + views[camera] + " · " + options[variant]}
        trigger={
          <>
            <Video size={17} />
            <span>{views[camera]}</span>
            <b>{options[variant]}</b>
            <ChevronDown size={13} />
          </>
        }
      >
        {(close) => {
          function switchView(c: number, v: number) {
            if (c !== camera || v !== variant) {
              apps.shot.camera = c;
              apps.shot.variant = v;
              refresh();
              select();
              pulse(11);
            }
            close();
          }
          return (
            <TakePicker
              id={id}
              camera={camera}
              variant={variant}
              views={views}
              options={options}
              note={note}
              commit={switchView}
            />
          );
        }}
      </Flyout>
    </div>
  );
}
