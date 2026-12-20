import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Axis3d,
  BookOpen,
  Box,
  ChevronRight,
  CircleHelp,
  Cpu,
  Crosshair,
  Keyboard,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  ShieldCheck,
  Waypoints,
} from "lucide-react";
import { DT, Simulation } from "../lib/simulation";
import { DEG, HOME, ik } from "../lib/kinematics";
import { pulse, quietMotion } from "../lib/render-profile";
import { numberAt } from "../lib/signals";
import { LabLink, LabTabs, LabTitle, LabWindow } from "./lab-chrome";
import { LabMonitor } from "./lab-monitor";
import type { Bench } from "./bench";

const tabs = [
  ["motion", "操作導覽", MousePointer2],
  ["keys", "快捷鍵", Keyboard],
  ["model", "模型說明", Ruler],
] as const;
const guide = [
  [
    "讓台面傾斜",
    "到工程臺調整 Pitch。六支缸會一起伸縮，讓台面轉到目標角度。拖曳時，留意實際角度怎麼跟上指令。",
    "試試姿態控制",
    Axis3d,
    "pose",
  ],
  [
    "只改一支缸",
    "切到缸長，調整 A01。其他五支缸的目標長度不變，台面仍然會同時平移和轉動。",
    "調整缸長",
    Waypoints,
    "actuators",
  ],
  [
    "把球接回來",
    "在自由玩把乒乓球拖到台面，放手後開啟自動置中。平台只能靠傾斜和接觸讓球轉向。",
    "前往自由玩",
    Crosshair,
    "free",
  ],
  [
    "比較控制器",
    "先記下 A 組參數，調整 B 組，再到比較頁。看球心軌跡、穩定時間與機械功，找出適合這次負載的組合。",
    "打開控制器",
    Cpu,
    "controller",
  ],
] as const;
function Demo({ b, close }: { b: Bench; close: () => void }) {
  const [index, show] = useState(0);
  const [paused, pause] = useState(quietMotion);
  const [title, body, action, Icon, destination] = guide[index];
  const clock = useRef(0);
  const ref = useRef<Simulation | null>(null);
  const braking = b.sim.estop || paused;
  useLayoutEffect(() => {
    const s = new Simulation();
    s.initialize();
    ref.current = s;
    clock.current = 0;
    if (index >= 2) {
      s.spawn("ball", 0.105, -0.066, 0.075, 0.032, 0.01);
      s.setAuto(true);
    }
    return () => {
      ref.current = null;
      s.dispose();
    };
  }, [index]);
  function frame(dt: number) {
    const s = ref.current;
    if (!s) return b.sim.view();
    s.paused = braking;
    if (!braking) {
      clock.current += dt;
      while (clock.current >= DT) {
        clock.current -= DT;
        if (s.count % 4 === 0) {
          const phase = Math.sin(s.time * 1.9);
          if (index === 0) s.followHand([0, 0, HOME[2], 0, 0.128 * phase, 0]);
          if (index === 1) s.setActuator(0, ik(HOME)[0] + 0.047 * phase, true);
        }
        if (index === 3 && s.count % 504 === 468) s.impulse();
        if (index >= 2 && s.time > 5.8) {
          s.initialize();
          s.spawn("ball", 0.105, -0.066, 0.075, 0.032, 0.01);
          s.setAuto(true);
        }
        s.tick();
      }
    }
    return s.view();
  }
  function go() {
    if (destination === "controller") {
      b.open("controller");
      return;
    }
    close();
    if (destination === "free") b.onPanel(destination);
    else b.driveHere(destination);
  }
  const s = ref.current;
  const data = s
    ? index === 0
      ? "Pitch  " + numberAt(s.pose[4] / DEG, 1) + "°"
      : index === 1
        ? "A01  " + numberAt(s.actuators[0].length * 1000, 1) + " mm"
        : "Δr  " + numberAt((s.ball?.error ?? 0) * 1000, 1) + " mm"
    : "";
  return (
    <div className="guide-demo">
      <LabMonitor
        b={b}
        badge={"DEMO  0" + (index + 1)}
        live={!braking}
        feed={{ frame, audio: () => ref.current ?? undefined }}
        footer={
          <div className="trial-time" data-qa-text>
            <time>{data}</time>
          </div>
        }
      >
        <button
          data-demo-pause=""
          disabled={b.sim.estop}
          aria-pressed={paused}
          onClick={() => pause(!paused)}
          title={paused ? "繼續預覽" : "暫停預覽"}
          aria-label={paused ? "繼續預覽" : "暫停預覽"}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </LabMonitor>
      <div className="guide-steps lab-shelf">
        <div className="guide-number" data-qa-text>
          0{index + 1}
          <small>/ 04</small>
        </div>
        <div key={index} className="guide-text">
          <h3 data-qa-text>
            <Icon />
            {title}
          </h3>
          <p data-qa-text>{body}</p>
        </div>
        <div className="guide-arrows lab-actions">
          <button
            className="hx-key"
            data-demo="previous"
            disabled={index === 0}
            title="上一步"
            aria-label="上一步"
            onClick={() => show(index - 1)}
          >
            <ArrowLeft />
          </button>
          <div className="guide-pages">
            {guide.map(([label, , , , key], i) => (
              <button
                key={key}
                aria-label={label}
                title={label}
                data-lesson={key}
                aria-pressed={i === index}
                onClick={() => {
                  show(i);
                  pulse();
                }}
              >
                <i />
              </button>
            ))}
          </div>
          <button
            className="hx-key"
            data-demo="next"
            title={index === 3 ? "從頭開始" : "下一步"}
            aria-label={index === 3 ? "從頭開始" : "下一步"}
            onClick={() => show((index + 1) % guide.length)}
          >
            {index === 3 ? <RotateCcw /> : <ArrowRight />}
          </button>
        </div>
        <button
          className="hx-primary"
          data-demo="apply"
          disabled={b.session.active || b.sim.replaying || b.filmActive}
          onClick={go}
        >
          {action}
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
const shortcuts = [
  ["Space", "播放或暫停"],
  ["E", "緊急停止"],
  ["H", "回到原點"],
  ["Esc", "退出展示或關閉視窗"],
  ["`", "工程臺指令列"],
  ["W A S D", "迷宮與挑戰中控制傾角"],
  ["← →", "在波形上微調時間游標"],
  ["↑ ↓", "切換波形的 A、B 游標"],
] as const;
export function LabGuide({ b, close }: { b: Bench; close: () => void }) {
  const [tab, show] = useState<(typeof tabs)[number][0]>("motion");
  function document(id: "manual" | "verification") {
    close();
    b.document(id);
  }
  return (
    <LabWindow
      name="help"
      b={b}
      code="HX–06  /  GUIDE"
      icon={CircleHelp}
      title="使用說明"
      close={close}
      nav={<LabTabs items={tabs} value={tab} change={show} name="使用說明" />}
    >
      {tab === "motion" ? (
        <Demo b={b} close={close} />
      ) : (
        <div className="guide-info lab-scroll" key={tab}>
          {tab === "keys" ? (
            <section>
              <LabTitle title="鍵盤操作" icon={Keyboard} />
              <div className="guide-shortcuts">
                {shortcuts.map(([key, body]) => (
                  <div key={key} data-qa-text>
                    <kbd>{key}</kbd>
                    <span>{body}</span>
                  </div>
                ))}
              </div>
              <p>輸入數值與文字時，單鍵快捷鍵會暫停。任何時候都可以點紅色制動鍵。</p>
            </section>
          ) : (
            <section>
              <LabTitle title="六腿如何傳力" icon={Box} />
              <p>
                動力學模式使用 Rapier。每一腿都有缸體、活塞桿、上下球接頭與中央滑動接頭。六腿共 18
                組關節，台面會受到負載和物體碰撞影響。
              </p>
              <p>
                運動學模式依腿長解出台面姿態。球體有碰撞，碰撞力不會反推台面。即時電流、溫度和操作範圍是模型估計，未經實機標定。
              </p>
              <LabTitle title="接觸與取樣" icon={Ruler} />
              <p>
                標準乒乓球直徑 40 mm、質量 2.7
                g，使用空心球轉動慣量和連續碰撞偵測。角阻尼近似滾動阻力。其他材質有各自的質量、摩擦與回彈係數。
              </p>
              <p>
                物理步進固定 240 Hz，回授預設 120 Hz。裝置跟不上時，畫面上的模擬時間可能比現實慢。
              </p>
            </section>
          )}
          <aside>
            <LabTitle title="繼續探索" icon={BookOpen} />
            <LabLink
              label="系統手冊"
              detail="操作、手勢與設計原理"
              icon={BookOpen}
              onClick={() => document("manual")}
              id="manual"
            />
            <LabLink
              label="驗證紀錄"
              detail="查看模擬的測試與限制"
              icon={ShieldCheck}
              onClick={() => document("verification")}
              id="verification"
            />
            {tab === "model" && (
              <div className="guide-sources">
                <a
                  href="https://rapier.rs/docs/user_guides/javascript/rigid_bodies/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Rapier 剛體文件 ↗
                </a>
                <a href="https://underactuated.mit.edu/lqr.html" target="_blank" rel="noreferrer">
                  LQR 控制理論 ↗
                </a>
              </div>
            )}
          </aside>
        </div>
      )}
    </LabWindow>
  );
}
