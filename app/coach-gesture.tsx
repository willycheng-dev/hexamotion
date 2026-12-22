import { useRef, useLayoutEffect, useState, type RefObject } from "react";
import { Crosshair, Hand, Redo2 } from "lucide-react";
import { type LabScene } from "../lib/scene";
import { deckCast } from "../lib/launch";
import { bindDeckPush } from "../lib/deck-gesture";
import { type Rehearsal } from "../lib/rehearsal";
import type { WorldId } from "../lib/worlds/types";
import type { GesturePoint, SceneCommand } from "../lib/world-gesture";
import { useWorldGesture } from "./use-world-gesture";
import { GestureFeedback, strokePath } from "./gesture-feedback";
import type { lessonPath } from "./coach-example";
import { pulse } from "../lib/render-profile";

export function DemoOverlay({ path, step }: { path: ReturnType<typeof lessonPath>; step: number }) {
  const { points } = path[step];
  return (
    <svg aria-hidden="true" className="lesson-overlay" viewBox="0 0 292 110">
      <line
        opacity={points.length > 1 ? 1 : 0}
        stroke="#f4f7fd"
        strokeDasharray="3 4"
        strokeWidth="1.5"
        x1={points[0].x}
        y1={points[0].y}
        x2={points.at(-1)?.x}
        y2={points.at(-1)?.y}
      />
      {[0, 1].map((i) => {
        const trail: GesturePoint[] = [];
        const here = points[i] ?? points[0];
        for (let j = 0; j < step && points[i]; j += 3) trail.push(path[j].points[i]);
        return (
          <g key={i} opacity={points[i] ? 1 : 0}>
            <path
              d={strokePath(trail, here)}
              className="lesson-trail"
              fill="none"
              stroke="#ffb58a"
              strokeWidth="2.2"
            />
            <g className="lesson-probe" transform={"translate(" + here.x + " " + here.y + ")"}>
              <circle r="14" fill="#191b1fb0" stroke="#ffc39d" strokeWidth="1.4" />
              <circle r="9.5" fill="none" stroke="#ffdfc3" strokeDasharray="1 2" />
              <circle r="5.4" fill="#ff955a" stroke="#fff" />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
export function PracticeTouch({
  id,
  value,
  send,
  disabled,
  pair,
}: {
  pair: boolean;
  id: WorldId;
  value: SceneCommand;
  send: (x: number, y: number) => void;
  disabled: boolean;
}) {
  const ref = useWorldGesture(id, disabled, value, send, pair);
  return (
    <div
      className="practice-touch"
      ref={ref}
      tabIndex={disabled ? -1 : 0}
      role="group"
      aria-label="在這裡拖曳練習，雙點歸零"
      aria-describedby="practice-caption"
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home"
    >
      <GestureFeedback id={id} value={value} />
    </div>
  );
}
export type Exercise = "launch" | "push";
export type Impact = {
  value: number;
  count: number;
  aiming: boolean;
  miss?: boolean;
};
export const blankHit = (): Impact => ({ value: 0, count: 0, aiming: false });
export function PracticeImpact({
  rig,
  practice,
  mode,
  disabled,
  onHit,
}: {
  rig: LabScene;
  practice: RefObject<Rehearsal | null>;
  mode: Exercise;
  disabled: boolean;
  onHit: React.Dispatch<React.SetStateAction<Impact>>;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [line, draw] = useState<{
    x: number;
    y: number;
    ex: number;
    ey: number;
  } | null>(null);
  const [miss, fail] = useState(false);
  const [message, read] = useState("");
  const demo = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const node = surface.current!;
    const trial = practice.current;
    if (!trial || disabled) return;
    const sim = trial.sim;
    let timer = 0;
    const success = (value: number) => {
      pulse();
      fail(false);
      onHit((v) => ({ value, count: v.count + 1, aiming: false }));
      read(mode === "push" ? "已推動台面" : "已投球");
      clearTimeout(timer);
      timer = window.setTimeout(() => read(""), 1350);
    };
    const invalid = () => {
      fail(true);
      read("從上方圓盤開始拖動");
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        read("");
        fail(false);
      }, 2100);
    };
    const brake = () => !trial.playing;
    function keyTry() {
      if (!trial || brake()) return;
      if (mode === "launch") {
        const shot = deckCast({ x: -0.07, y: 0 }, { x: 0.06, y: 0 });
        sim.clearObjects();
        sim.launch(shot);
        success(shot.speed);
      } else {
        const before = sim.plate.translation();
        sim.plate.applyImpulseAtPoint(
          { x: 1.5, y: 0, z: -0.65 },
          { ...before, y: before.y + 0.13, z: before.z + 0.023 },
          true,
        );
        success(Math.hypot(1.5, 0.65));
      }
    }
    demo.current = keyTry;
    if (mode === "push") {
      const end = bindDeckPush(rig, sim, draw, success, node, brake);
      const rejected = (e: PointerEvent) => {
        if (!e.defaultPrevented && e.isPrimary) invalid();
      };
      node.addEventListener("pointerdown", rejected);
      return () => {
        end();
        node.removeEventListener("pointerdown", rejected);
        clearTimeout(timer);
        demo.current = () => {};
      };
    }
    let pin: {
      x: number;
      y: number;
      id: number;
      start: { x: number; y: number };
    } | null = null;
    const preview = (e: PointerEvent) => {
      if (!pin || e.pointerId !== pin.id) return;
      const shot = rig.castAt(pin, pin.start, e, node);
      if (!shot) return;
      rig.setLaunchPreview(shot);
      onHit((v) => ({ ...v, value: shot.speed, aiming: true }));
      return shot;
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0 || pin || brake()) return;
      const p = rig.localPointer(e, node);
      if (!p || Math.hypot(p.x, p.y) > 0.23) {
        invalid();
        return;
      }
      fail(false);
      read("");
      pin = { x: p.x, y: p.y, id: e.pointerId, start: { x: e.clientX, y: e.clientY } };
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      preview(e);
    };
    const up = (e: PointerEvent) => {
      if (!pin || pin.id !== e.pointerId) return;
      const shot = e.type === "pointerup" && !brake() && preview(e);
      pin = null;
      if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId);
      rig.setLaunchPreview(null);
      if (shot) {
        sim.clearObjects();
        sim.launch(shot);
        success(shot.speed);
      } else onHit((v) => ({ ...v, aiming: false, value: 0 }));
    };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", preview);
    for (const event of ["pointerup", "lostpointercapture", "pointercancel"] as const)
      node.addEventListener(event, up);
    return () => {
      clearTimeout(timer);
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", preview);
      for (const event of ["pointerup", "lostpointercapture", "pointercancel"] as const)
        node.removeEventListener(event, up);
      if (pin && node.hasPointerCapture(pin.id)) node.releasePointerCapture(pin.id);
      rig.setLaunchPreview(null);
      demo.current = () => {};
    };
  }, [rig, practice, disabled, mode, onHit]);
  return (
    <div
      ref={surface}
      role="group"
      className="practice-impact"
      tabIndex={disabled ? -1 : 0}
      aria-label={mode === "push" ? "推台練習，按 Enter 示範" : "投球練習，按 Enter 示範"}
      aria-describedby="practice-caption"
      onKeyDown={(e) => {
        if (!disabled && e.key === "Enter" && !e.repeat) {
          e.preventDefault();
          demo.current();
        }
      }}
    >
      {line ? (
        <svg className="practice-line" aria-hidden="true">
          <line x1={line.x} y1={line.y} x2={line.ex} y2={line.ey} />
          <circle cx={line.x} cy={line.y} r="9" />
          <circle cx={line.ex} cy={line.ey} r="13" />
        </svg>
      ) : (
        <i className="practice-cross" data-off={miss}>
          <Crosshair size={28} />
        </i>
      )}
      <div className="practice-impact-note" data-off={miss}>
        {miss ? <Redo2 size={16} /> : <Hand size={16} />}
        <span>{message || "從圓盤拖曳，放開施力"}</span>
      </div>
    </div>
  );
}
