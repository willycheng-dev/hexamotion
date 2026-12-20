import type { ControllerKind } from "./controllers";
import { DEG } from "./kinematics";
import { servoInterval } from "./servo";
import type { Simulation } from "./simulation";

type Instruction =
  | { op: "pose"; axis: number; value: number }
  | { op: "actuator"; leg: number; length: number }
  | { op: "wait"; ms: number }
  | { op: "center"; enable: boolean }
  | { op: "controller"; kind: ControllerKind }
  | { op: "reset" | "estop" | "home" | "ball.spawn" | "disturbance" };
interface Line {
  index: number;
  text: string;
  code: Instruction;
}
export interface Program {
  lines: Line[];
  error: number;
  reason: string;
  duration: number;
}
export const commandSamples = [
  "pose pitch 5deg",
  "pose z 20mm",
  "actuator 3 length 490mm",
  "home",
  "ball.spawn",
  "center on",
  "center off",
  "controller lqr",
  "disturbance",
  "estop",
] as const;

export function parseCommand(text: string): Instruction | null {
  const s = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (s === "reset" || s === "estop" || s === "ball.spawn" || s === "home" || s === "disturbance")
    return { op: s };
  if (s === "center on" || s === "center off") return { op: "center", enable: s === "center on" };
  const m = s.match(/^pose (x|y|z|roll|pitch|yaw) ([-+]?(?:\d+\.?\d*|\.\d+))\s*(deg|mm)?$/);
  if (m) {
    const axis = ["x", "y", "z", "roll", "pitch", "yaw"].indexOf(m[1]);
    if (m[3] && m[3] !== (axis < 3 ? "mm" : "deg")) return null;
    const value = Number(m[2]) * (axis < 3 ? 0.001 : DEG);
    return Number.isFinite(value) ? { op: "pose", axis, value } : null;
  }
  const n = s.match(/^actuator ([1-6]) length (\+?(?:\d+\.?\d*|\.\d+))\s*(mm)?$/);
  if (n && Number.isFinite(+n[2])) return { op: "actuator", leg: +n[1] - 1, length: +n[2] * 0.001 };
  const controller = s.match(/^controller (pid|lqr|mpc|adaptive|cascaded pid)$/);
  if (controller) {
    const kind =
      controller[1] === "adaptive"
        ? "Adaptive"
        : controller[1] === "cascaded pid"
          ? "Cascaded PID"
          : (controller[1].toUpperCase() as ControllerKind);
    return { op: "controller", kind };
  }
  const delay = s.match(/^wait (\d+)$/);
  if (delay && +delay[1] <= 10000) return { op: "wait", ms: +delay[1] };
  return null;
}
// A closed, typed command language shared with the live console. No host
// scripting. A parse failure never runs even the valid prefix of a file.
export function compileProgram(text: string): Program {
  const lines: Line[] = [];
  let duration = 0;
  const bad = (error: number, reason: string) => ({ lines, error, reason, duration });
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const source = raw.split("#")[0].trim();
    if (!source) continue;
    if (lines.length >= 100) return bad(index + 1, "最多執行 100 道指令");
    const code = parseCommand(source);
    if (!code)
      return bad(
        index + 1,
        /^wait\b/i.test(source)
          ? "等待時間需為 0 到 10000 毫秒的整數"
          : "請確認指令名稱、參數與單位",
      );
    if (code.op === "wait") duration += code.ms;
    lines.push({ index: index + 1, text: source, code });
  }
  if (!lines.length) return bad(1, "請先加入指令");
  return { lines, error: 0, reason: "", duration };
}
type Status = "idle" | "running" | "done" | "stopped" | "error";
export class ScriptClock {
  status: Status = "idle";
  at = 0;
  index = 0;
  elapsed = 0;
  waiting = 0;
  message = "";
  private lines: Line[] = [];
  get running() {
    return this.status === "running";
  }
  get total() {
    return this.lines.length;
  }
  get current() {
    return this.lines[this.at]?.text ?? "";
  }
  clear() {
    this.at = this.index = this.elapsed = this.waiting = 0;
    this.message = "";
    this.status = "idle";
    this.lines = [];
  }
  stop() {
    if (this.running) {
      this.status = "stopped";
      this.waiting = 0;
    }
  }
  start(plan: Program) {
    if (!plan.lines.length || plan.error) return false;
    this.clear();
    this.lines = plan.lines;
    this.status = "running";
    return true;
  }
  // Counts fixed simulation steps, not browser timers. Tab suspension and
  // a paused simulation cannot fire a late sequence of queued commands.
  tick(s: Simulation) {
    if (!this.running) return;
    if (s.estop || s.replaying) {
      this.stop();
      return;
    }
    if (this.waiting > 0 && --this.waiting > 0) {
      this.elapsed++;
      return;
    }
    while (this.index < this.total && this.running) {
      this.at = this.index++;
      const line = this.lines[this.at];
      if (line.code.op === "wait") {
        this.waiting = Math.round(line.code.ms / (servoInterval * 1000));
        if (this.waiting) {
          this.elapsed++;
          return;
        }
      } else if (!s.command(line.text)) {
        this.status = "error";
        this.message = s.message;
        return;
      }
    }
    if (this.running) this.status = "done";
  }
}
