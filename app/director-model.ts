import { useState, useRef, useLayoutEffect, useReducer, useEffect } from "react";
import type { LabScene } from "../lib/scene";
import type { Simulation } from "../lib/simulation";
import type { ActuatorAudio } from "../lib/actuator-audio";
import { Director, firstPlan, copyPlan, type ProgramPort, type Projection } from "../lib/director";
import {
  cameraTour,
  changeShot,
  insertShot,
  maxShots,
  moveShot,
  nearestShot,
  type CameraKey,
  type Move,
  type Shot,
} from "../lib/cine-camera";
import { filmGate, type Format } from "../lib/film-compositor";
import { waitForDevice, type RecorderSetup } from "../lib/film-ready";
import { canFilm, filmName } from "../lib/video-writer";
import { pulse } from "../lib/render-profile";
import { clamp } from "../lib/kinematics";
import { saveBlob } from "./save-blob";
import type { FilmSlot, Workprint } from "./film-slot";

export interface RoomProps {
  shelf: FilmSlot;
  port: ProgramPort;
  rig: LabScene;
  sim: Simulation;
  location: string;
  stage?: Projection;
  stick?: { x: number; y: number };
  onInput?: (x: number, y: number) => void;
  title: string;
  audio: () => Promise<ActuatorAudio | undefined>;
  audioDefault: boolean;
  paused: boolean;
  expanded: boolean;
  scoring?: boolean;
  pause: () => void;
  brake: () => void;
}
type Panel = "frame" | "motion" | "lens" | "source" | "takes";
type Step = { keys: CameraKey[]; u: number; move: Move | "custom" };
export function useDirector(props: RoomProps) {
  const root = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const { location, port, sim, rig, stage, shelf } = props;
  const [solo, setSolo] = useState(false);
  function toggleMonitor() {
    setSolo((on) => !on);
    pulse();
  }
  const [error, fail] = useState("");
  const [note, inform] = useState("");
  const [tab, selectTab] = useState<Panel>("frame");
  const [move, selectMove] = useState<Move | "custom">(
    shelf.plans.has(location) ? "custom" : stage ? "orbit" : "reveal",
  );
  const [print, show] = useState<Workprint | null>(null);
  const [stageWait, preparing] = useState<false | RecorderSetup>(false);
  const busy = !!stageWait;
  const [, refresh] = useReducer((n) => n + 1, 0);
  const alive = useRef(false);
  const hold = useRef(0);
  const [room] = useState(
    () =>
      new Director(
        {
          sim,
          rig,
          stage,
          title: () => current.current.title,
          onError: (message) => {
            fail(message);
            preparing(false);
          },
          onReady: (clip) => {
            const item = { label: current.current.title, clip };
            current.current.shelf.save(item);
            review(item);
            preparing(false);
            pulse(11);
          },
        },
        copyPlan({ ...(shelf.plans.get(location) ?? firstPlan(stage)), audio: props.audioDefault }),
      ),
  );
  const history = useRef<Step[]>([]);
  const future = useRef<Step[]>([]);
  const gesture = useRef({ type: "", time: 0 });
  const transaction = useRef({ pointers: new Set<number>(), serial: 0 });
  function beginEdit(id: number) {
    const edit = transaction.current;
    if (!edit.pointers.size) edit.serial++;
    edit.pointers.add(id);
  }
  function endEdit(id: number) {
    transaction.current.pointers.delete(id);
  }
  const { plan } = room;
  const running = busy || room.recording;
  const locked = running || !!print;
  const video = canFilm();
  const { format, keys } = plan;
  const index = room.index,
    key = keys[index];
  const g = filmGate(format);
  const count = keys.length;
  useLayoutEffect(() => {
    const node = root.current,
      out = canvas.current;
    if (!node || !out) return;
    node.showModal();
    const adjust = () => {
      const v = window.visualViewport;
      node.style.setProperty("--film-h", (v?.height ?? innerHeight) + "px");
      node.style.setProperty("--film-y", (v?.offsetTop ?? 0) + "px");
    };
    adjust();
    window.visualViewport?.addEventListener("resize", adjust);
    window.visualViewport?.addEventListener("scroll", adjust);
    port.current = room;
    alive.current = true;
    try {
      room.attach(out);
      if (props.scoring && !room.source) room.use("recent");
    } catch (e) {
      fail(e instanceof Error ? e.message : "瀏覽器無法建立影片畫布");
    }
    refresh();
    return () => {
      window.visualViewport?.removeEventListener("resize", adjust);
      window.visualViewport?.removeEventListener("scroll", adjust);
      window.clearTimeout(hold.current);
      alive.current = false;
      if (port.current === room) port.current = null;
      shelf.plans.set(location, copyPlan(room.plan));
      room.dispose();
      node.close();
    };
  }, [room, rig, sim, location, port]);
  useEffect(() => {
    if (sim.estop && room.playing) {
      room.brake();
      refresh();
    }
  }, [sim.estop, room]);
  function tell(message: string) {
    window.clearTimeout(hold.current);
    inform(message);
    hold.current = window.setTimeout(() => inform(""), 1950);
  }
  function review(item: Workprint | null) {
    room.review = !!item;
    room.playing = false;
    show(item);
    selectTab(item ? "takes" : "frame");
  }
  function select(p: Panel) {
    if (p !== "takes" && room.review) review(null);
    selectTab(p);
    pulse();
  }
  function change(delta: Partial<Format>) {
    if (locked) return;
    plan.format = { ...format, ...delta };
    refresh();
    pulse(7);
  }
  function seek(u: number) {
    if (locked) return;
    room.seek(u * room.duration);
    refresh();
  }
  function jump(i: number) {
    seek(plan.keys[clamp(i, 0, plan.keys.length - 1)].u);
  }
  function view(): Step {
    return { keys: plan.keys.slice(), u: room.u, move };
  }
  function mark(type = "") {
    const t = performance.now(),
      last = gesture.current;
    const group = transaction.current;
    const dragging = type && group.pointers.size > 0;
    if (dragging) type = "drag-" + group.serial;
    if (!type || last.type !== type || (!dragging && t - last.time > 430)) {
      history.current.push(view());
      if (history.current.length > 60) history.current.shift();
    }
    future.current = [];
    gesture.current = { time: t, type };
  }
  function recover(redo = false) {
    const from = redo ? future : history,
      to = redo ? history : future;
    if (locked || !from.current.length) return;
    const step = from.current.pop()!;
    to.current.push(view());
    plan.keys = step.keys;
    selectMove(step.move);
    seek(step.u);
    gesture.current.type = "";
    pulse();
  }
  function preset(kind: Move) {
    if (locked) return;
    mark();
    const c = plan.keys[room.index];
    plan.keys = cameraTour(kind, c.camera, c.variant);
    selectMove(kind);
    jump(0);
    pulse(11);
  }
  function patch(delta: Partial<CameraKey>, group = "") {
    if (locked) return;
    mark(group);
    const i = room.index;
    plan.keys = plan.keys.map((k, j) => (i === j ? changeShot({ ...k, ...delta }, delta) : k));
    if (delta.camera === undefined && delta.variant === undefined) selectMove("custom");
    jump(i);
  }
  function optics(delta: Partial<Shot>) {
    patch(delta, "dial-" + Object.keys(delta)[0]);
  }
  function reframe(i: number, u: number) {
    if (locked) return;
    mark("time-" + i);
    plan.keys = moveShot(plan.keys, i, u);
    jump(i);
  }
  function shot(apply: { camera?: number; variant?: number }, all = true) {
    if (locked) return;
    if (!all) patch(apply);
    else {
      mark();
      plan.keys = plan.keys.map((k) => ({ ...k, ...apply }));
      refresh();
    }
    pulse(8);
  }
  function add() {
    if (locked || count >= maxShots) return;
    let u = room.u,
      next = insertShot(plan.keys, u);
    if (next === plan.keys) {
      const cuts = [0, ...keys.map((k) => k.u), 1];
      let start = 0,
        delta = 0;
      for (let i = 1; i < cuts.length; i++)
        if (cuts[i] - cuts[i - 1] > delta) {
          delta = cuts[i] - cuts[i - 1];
          start = cuts[i - 1];
        }
      u = start + delta / 2;
      next = insertShot(plan.keys, u);
    }
    if (next === plan.keys) return;
    mark();
    plan.keys = next;
    selectMove("custom");
    jump(nearestShot(next, u));
    pulse();
  }
  function remove() {
    if (locked || count === 1) return;
    mark();
    plan.keys = plan.keys.filter((_, i) => i !== index);
    selectMove("custom");
    jump(index);
    pulse();
  }
  function duration(n: number) {
    if (locked || room.source) return;
    const u = room.u;
    plan.duration = n;
    seek(u);
  }
  function block(e: unknown) {
    if (alive.current) fail(e instanceof Error ? e.message : "錄影未能啟動");
  }
  async function camera() {
    if (busy || print) return;
    fail("");
    pulse(7);
    try {
      const { w: width, h: height } = filmGate(plan.format);
      const filename = filmName("png");
      const blob = await room.photo();
      saveBlob(filename, blob);
      if (!alive.current) return;
      shelf.save({
        label: props.title,
        still: true,
        clip: {
          blob,
          filename,
          width,
          height,
          duration: 0,
          audio: false,
          url: URL.createObjectURL(blob),
        },
      });
      tell("已匯出畫面");
    } catch (e) {
      block(e);
    }
  }
  async function record() {
    if (busy || room.recording) {
      room.brake();
      refresh();
      return;
    }
    if (!video || running || sim.estop) return;
    const ticket = room.arm();
    preparing(plan.audio ? "audio" : "video");
    fail("");
    inform("");
    pulse(12);
    if (print) review(null);
    try {
      const tap = plan.audio ? await waitForDevice(props.audio(), ticket, 2100) : undefined;
      if (!alive.current || ticket.aborted) return;
      if (plan.audio && (!tap || tap.context.state !== "running")) {
        fail("聲音未啟用，請重試或選擇靜音錄製。");
        return;
      }
      preparing("video");
      await room.record(ticket, tap, preparing);
    } catch (e) {
      if (!ticket.aborted) block(e);
    } finally {
      if (alive.current) preparing(false);
    }
  }
  function leave() {
    if (busy || room.recording) {
      room.brake();
      refresh();
      return;
    }
    if (print) {
      review(null);
      return;
    }
    shelf.close();
  }
  function brake() {
    room.brake();
    if (print) review(null);
    props.brake();
    pulse(20);
    refresh();
  }
  return {
    props,
    room,
    tab,
    select,
    beginEdit,
    endEdit,
    solo,
    toggleMonitor,
    move,
    print,
    review,
    busy,
    stageWait,
    locked,
    running,
    root,
    canvas,
    plan,
    format,
    index,
    key,
    count,
    gate: g,
    change,
    seek,
    jump,
    recover,
    canUndo: !!history.current.length,
    canRedo: !!future.current.length,
    preset,
    patch,
    optics,
    reframe,
    shot,
    add,
    remove,
    duration,
    video,
    camera,
    record,
    leave,
    brake,
    refresh,
    tell,
    error,
    note,
    fail,
  };
}
export type Movie = ReturnType<typeof useDirector>;
