import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { ArrowDownToLine, Braces, Check, ListPlus, Play, Square } from "lucide-react";
import { commandSamples, compileProgram } from "../lib/commands";
import { displayPose, numberAt } from "../lib/signals";
import { pulse } from "../lib/render-profile";
import { saveBlob } from "./save-blob";
import type { Bench } from "./bench";
import { Readouts } from "./engine-parts";
import { handsOff } from "./engine-model";
import { LabMonitor } from "./lab-monitor";
import { LabInfo } from "./lab-chrome";
import { Flyout } from "./console-elements";

export const startingScript = "pose pitch 5deg\nwait 1500\nhome\nwait 1500\nball.spawn\ncenter on";
const scriptList = [
  ["傾斜與置中", startingScript],
  ["平移與旋轉", "pose x 32mm\npose yaw 8deg\nwait 2000\npose y -22mm\nwait 1500\nhome"],
  [
    "擾動恢復",
    "home\nwait 600\ncontroller lqr\nball.spawn\ncenter on\nwait 2600\ndisturbance\nwait 3000\ncenter off\nhome",
  ],
  ["制動演練", "pose roll 8deg\nwait 400\nestop"],
] as const;

// Keep the native textarea for IME, selection, undo and voice input. Its
// noninteractive mirror paints syntax only, with text nodes for user input.
function ink(line: string) {
  const hash = line.indexOf("#");
  const body = hash < 0 ? line : line.slice(0, hash);
  const words = body.match(/\s+|\S+/g) ?? [];
  let op = true;
  return (
    <>
      {words.map((token, i) => {
        if (!token.trim()) return token;
        const color = op ? "op" : /^[-+\d.]/.test(token) ? "value" : "param";
        op = false;
        return (
          <span key={i} data-token={color}>
            {token}
          </span>
        );
      })}
      {hash >= 0 && <span data-token="note">{line.slice(hash)}</span>}
    </>
  );
}
export function Program({
  b,
  source,
  edit,
}: {
  b: Bench;
  source: string;
  edit: (v: string) => void;
}) {
  const s = b.sim,
    job = s.script;
  const active = job.running;
  const text = useRef<HTMLTextAreaElement>(null);
  const nums = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const parsed = useMemo(() => compileProgram(source), [source]);
  const rows = useMemo(
    () => source.split("\n").map((v, i) => <div key={i}>{ink(v)}</div>),
    [source],
  );
  const index =
    parsed.error || (active || job.status !== "idle" ? (parsed.lines[job.at]?.index ?? 0) : 0);
  const blocked = handsOff(b);
  function align() {
    const el = text.current;
    if (!el) return;
    if (nums.current) nums.current.scrollTop = el.scrollTop;
    if (mirror.current) {
      mirror.current.scrollTop = el.scrollTop;
      mirror.current.scrollLeft = el.scrollLeft;
    }
    el.parentElement?.style.setProperty("--offset", -el.scrollTop + "px");
  }
  useLayoutEffect(() => {
    const el = text.current;
    if (!el) return;
    const ro = new ResizeObserver(align);
    ro.observe(el);
    align();
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(align, [source]);
  useEffect(() => () => job.stop(), [job]);
  useEffect(() => {
    const t = text.current;
    if (!active || !t || !index) return;
    const line = parseFloat(getComputedStyle(t).lineHeight);
    t.scrollTop = Math.max(
      (index - 0.5) * line - t.clientHeight / 2 + parseFloat(getComputedStyle(t).paddingTop),
      0,
    );
    align();
  }, [active, index]);
  function update(str: string) {
    job.clear();
    edit(str);
  }
  function insert(command: string) {
    const el = text.current;
    const at = el?.selectionEnd ?? source.length;
    const off = source.indexOf("\n", at);
    const pos = off < 0 ? source.length : off;
    const prefix = source.slice(0, pos);
    const added = (prefix && !prefix.endsWith("\n") ? "\n" : "") + command;
    update(prefix + added + source.slice(pos));
    requestAnimationFrame(() => {
      if (!el?.isConnected) return;
      const end = pos + added.length;
      el.focus({ preventScroll: true });
      el.setSelectionRange(end, end);
    });
  }
  function run() {
    if (active) {
      job.stop();
      b.refresh();
      return;
    }
    if (blocked || parsed.error) return;
    b.session.cancel();
    b.session.run = null;
    if (job.start(parsed)) {
      s.paused = false;
      b.refresh();
      pulse(10);
    }
  }
  const reason = parsed.reason || (job.status === "error" ? job.message : "");
  const status = reason
    ? index + " · " + reason
    : active
      ? job.current + (job.waiting ? " · " + numberAt(job.waiting / 240, 2) + " s" : "")
      : job.status === "stopped"
        ? "腳本已停止"
        : job.status === "done"
          ? "執行完畢"
          : s.estop
            ? "請先解除制動"
            : blocked
              ? "請先返回即時模擬。"
              : "已通過語法檢查";
  const p = s.view().pose;
  const explain = (
    <LabInfo title="腳本說明">
      <p>
        每行一道指令，最多 100 道。# 後的文字視為註解。平移用 mm，轉動用 deg。wait
        使用模擬時間，單次最多 10000 毫秒。
      </p>
      <p>
        指令會直接送到目前的實驗平台。停止腳本或離開分頁會取消後續指令，已啟動的控制仍會運作。緊急停止會同時制動平台。
      </p>
      <p>若有錯誤，執行前會指出第一個錯誤行號。執行中遇到行程或物體數量限制也會停止。</p>
    </LabInfo>
  );
  return (
    <div className="program-room" data-program={job.status} data-line={index} data-error={!!reason}>
      <div className="program-live">
        <LabMonitor
          b={b}
          live={!s.estop && !s.paused}
          badge={s.replaying ? "REPLAY" : s.estop ? "BRAKE" : s.paused ? "PAUSE" : "LIVE"}
          footer={
            <div className="trial-time" data-qa-text>
              <time>{numberAt(s.time, 2)} s</time>
              <i />
              {s.control.kind}
              <b>{s.control.rate} Hz</b>
            </div>
          }
        />
        <Readouts
          items={[
            ["Z", numberAt(displayPose(p, 2), 1), "mm"],
            ["Roll", numberAt(displayPose(p, 3), 1), "°"],
            ["Pitch", numberAt(displayPose(p, 4), 1), "°"],
          ]}
        />
        <div className="program-notes">
          <h3>
            <Braces size={15} />
            執行紀錄
          </h3>
          {!s.events.length && (
            <p className="program-welcome">
              執行後可在這裡查看平台回應。想改動作，可以先載入範例，再改變角度和等待時間。
            </p>
          )}
          {s.events.slice(0, 3).map((e, i) => (
            <p key={i} data-qa-text>
              <time>{numberAt(e.t, 1)} s</time>
              {e.text}
            </p>
          ))}
        </div>
      </div>
      <section className="program-editor">
        <div className="program-buttons lab-actions">
          <Flyout
            className="hx-key program-presets"
            name="hx-fly"
            title="範例腳本"
            trigger={
              <>
                <Braces />
                <span>範例</span>
              </>
            }
            disabled={active}
          >
            {(hide) => (
              <>
                {scriptList.map(([label, body], j) => (
                  <button
                    className="hx-fly-link"
                    data-program-example={j}
                    key={label}
                    onClick={() => {
                      update(body);
                      hide();
                    }}
                  >
                    {label}
                    <small>{body.split("\n").length} L</small>
                  </button>
                ))}
                <p className="console-note">載入範例會取代編輯區的內容。可以先下載目前的腳本。</p>
              </>
            )}
          </Flyout>
          <Flyout
            className="hx-key program-insert"
            name="hx-fly"
            title="插入指令"
            trigger={
              <>
                <ListPlus />
                <span>插入指令</span>
              </>
            }
            disabled={active}
          >
            {(hide) => (
              <div className="hx-fly-pair program-snips">
                {[...commandSamples, "wait 1000", "reset"].map((cmd) => (
                  <button
                    data-insert={cmd}
                    key={cmd}
                    className="lab-mono"
                    onClick={() => {
                      insert(cmd);
                      hide();
                    }}
                  >
                    {cmd}
                  </button>
                ))}
              </div>
            )}
          </Flyout>
          <button
            className="hx-key"
            data-program-action="save"
            aria-label="下載腳本"
            title="下載腳本"
            onClick={() => {
              saveBlob(
                "HEXAMOTION-script.txt",
                new Blob([source], { type: "text/plain;charset=utf-8" }),
              );
            }}
          >
            <ArrowDownToLine />
          </button>
          {explain}
        </div>
        <div className="program-pad" style={{ "--line": index - 1 } as CSSProperties}>
          <div className="program-gutter" ref={nums} aria-hidden="true">
            {rows.map((_, i) => (
              <span key={i} data-active={index === i + 1}>
                {String(i + 1).padStart(2, "0")}
              </span>
            ))}
          </div>
          {index > 0 && <span aria-hidden="true" className="program-mark" />}
          <div className="program-ink" aria-hidden="true" ref={mirror}>
            {rows}
          </div>
          <textarea
            value={source}
            ref={text}
            aria-label="場景指令腳本"
            wrap="off"
            readOnly={active}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            maxLength={16000}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                run();
              }
            }}
            onScroll={align}
            onChange={(e) => update(e.target.value)}
          />
        </div>
        <div className="program-result">
          <span role="status" data-qa-text>
            {!reason && !active && job.status === "done" && <Check size={16} />}
            {status}
          </span>
          <b>
            {active ? job.index + " / " : ""}
            {parsed.lines.length} L
          </b>
        </div>
        <div className="program-run lab-actions">
          <span data-qa-text>
            <i />
            {active ? numberAt(job.elapsed / 240, 2) + " / " : ""}
            {numberAt(parsed.duration / 1000, 2)} s
          </span>
          <button
            data-program-action={active ? "stop" : "run"}
            className={active ? "hx-key" : "hx-primary"}
            onClick={run}
            disabled={!active && (blocked || !!parsed.error)}
          >
            {active ? (
              <>
                <Square fill="currentColor" />
                停止腳本
              </>
            ) : (
              <>
                <Play fill="currentColor" />
                執行腳本
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
