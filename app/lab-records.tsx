import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine,
  CircleDot,
  ClipboardList,
  Download,
  FileJson,
  FolderInput,
  History,
  Pause,
  Play,
  RotateCcw,
  Save,
  Square,
} from "lucide-react";
import { pulse } from "../lib/render-profile";
import { numberAt } from "../lib/signals";
import { ReviewDock, togglePause, type Bench } from "./bench";
import { Readouts, Strip } from "./engine-parts";
import { handsOff } from "./engine-model";
import { downloadExperiment, downloadData, record } from "./engineering-deck";
import { LabMonitor } from "./lab-monitor";
import { LabInfo } from "./lab-chrome";
import { saveBlob } from "./save-blob";

const key = "stewart-lab-preset";
const sections = [
  ["tape", "錄製"],
  ["files", "檔案"],
  ["events", "事件"],
] as const;
interface Note {
  text: string;
  ok: boolean;
}
export function Archive({ b }: { b: Bench }) {
  const [panel, show] = useState<(typeof sections)[number][0]>("tape");
  const [note, tell] = useState<Note | null>(null);
  const [busy, wait] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const s = b.sim;
  const blocked = handsOff(b),
    locked = blocked || s.recording || busy;
  const events = panel === "events",
    tape = panel === "tape";
  const error = (text: string) => tell({ ok: false, text });
  useEffect(
    () => () => {
      reader.current?.abort();
    },
    [],
  );
  function store() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...s.exportExperiment(),
          recording: [],
          recordingGeometry: undefined,
          samples: [],
        }),
      );
      tell({ ok: true, text: "實驗設定已保存於此瀏覽器" });
    } catch {
      error("無法存取瀏覽器儲存空間，請匯出 JSON。");
    }
  }
  function load(raw: string) {
    try {
      if (handsOff(b) || s.recording) {
        error("請先返回即時模擬。");
        return;
      }
      const data = JSON.parse(raw);
      const keep = s.record,
        original = s.recordGeometry;
      const local = !reader.current;
      if (!s.loadExperiment(data)) {
        error(s.message);
        return;
      }
      if (local) {
        s.record = keep;
        s.recordGeometry = original;
      }
      b.session.cancel();
      b.session.run = null;
      b.setManip("off");
      b.refresh();
      tell({ ok: s.events[0]?.level !== "warning", text: s.message });
    } catch {
      error("無法讀取實驗，請確認 JSON 格式。");
    }
  }
  function restore() {
    try {
      const raw = localStorage.getItem(key);
      if (raw) load(raw);
      else error("尚無本機預設");
    } catch {
      error("預設無法讀取");
    }
  }
  function importFile(f: File | undefined) {
    if (!f || locked) return;
    if (f.size > 128 * 1024 * 1024) {
      error("檔案超過 128 MiB");
      return;
    }
    const fr = (reader.current = new FileReader());
    wait(true);
    fr.onload = () => load(String(fr.result));
    fr.onerror = () => error("檔案讀取失敗");
    fr.onloadend = () => {
      reader.current = null;
      wait(false);
    };
    fr.readAsText(f);
  }
  function replay(recent = false) {
    if (s.replay(recent)) {
      if (recent) s.speed = 0.5;
      b.refresh();
      pulse();
    }
  }
  const elapsed = numberAt(s.record.length / 30, 1);
  return (
    <div
      className="archive-room"
      data-archive={panel}
      data-replaying={s.replaying}
      data-capturing={s.recording}
    >
      <div className="archive-film">
        <LabMonitor
          b={b}
          live={!s.paused && !s.estop}
          badge={
            s.recording
              ? "REC · " + elapsed
              : s.replaying
                ? "REPLAY"
                : s.estop
                  ? "BRAKE"
                  : s.paused
                    ? "PAUSE"
                    : "LIVE"
          }
        >
          {!s.replaying && (
            <button
              data-tape="pause"
              disabled={b.toggles.exploded || s.estop}
              onClick={() => togglePause(b)}
              aria-label={s.paused ? "繼續模擬" : "暫停模擬"}
              title={s.paused ? "繼續模擬" : "暫停模擬"}
            >
              {s.paused ? <Play /> : <Pause />}
            </button>
          )}
        </LabMonitor>
        {s.replaying ? (
          <ReviewDock b={b} />
        ) : (
          <Readouts
            items={[
              ["錄製時間", elapsed, "s"],
              ["影格", s.record.length],
              ["信號取樣", s.history.length],
            ]}
          />
        )}
      </div>
      <section className="archive-right">
        <div className="archive-tools">
          <Strip
            name="實驗紀錄"
            items={sections}
            active={panel}
            onChange={(v) => {
              show(v);
              tell(null);
            }}
          />
          <LabInfo title="資料保存">
            <p>
              每秒記錄 30
              組狀態，最長五分鐘。播放時使用已錄製的姿態、接點與物體狀態。結束回看後接回即時模擬。
            </p>
            <p>
              JSON
              內含平台設定、軌跡與錄製資料。匯入會取代現有錄製，從原點移到保存的目標。求解器內部狀態不會回復。
            </p>
            <p>本機預設只保存設定與軌跡。匯出的 CSV 含最近 30 秒的即時信號。</p>
          </LabInfo>
        </div>
        <div className="archive-body lab-shelf" key={panel}>
          {tape ? (
            <div className="archive-tape">
              <div className="tape-counter">
                <div className="tape-head">
                  <CircleDot size={16} />
                  <b>{s.recording ? "錄製中" : s.replaying ? "狀態重播" : "實驗錄製"}</b>
                  <small>30 Hz</small>
                </div>
                <strong data-qa-text>
                  {String(Math.floor(s.record.length / 1800)).padStart(2, "0")}
                  <i>:</i>
                  {String(Math.floor(s.record.length / 30) % 60).padStart(2, "0")}
                  <i>:</i>
                  {String(s.record.length % 30).padStart(2, "0")}
                </strong>
                <progress max={9000} value={s.record.length} aria-label="錄製容量" />
                <small>{s.record.length} / 9000 f</small>
              </div>
              <p data-qa-text>新錄製會覆蓋上一段。請先匯出要保留的實驗。</p>
              <button
                className={s.recording ? "hx-key tape-stop" : "hx-primary"}
                data-tape="toggle"
                disabled={blocked && !s.recording}
                onClick={() => record(b)}
              >
                {s.recording ? (
                  <>
                    <Square fill="currentColor" />
                    停止錄製
                  </>
                ) : (
                  <>
                    <CircleDot />
                    開始新錄製
                  </>
                )}
              </button>
              <div className="lab-pair">
                <button
                  className="hx-key"
                  data-tape="play"
                  disabled={locked || !s.record.length}
                  onClick={() => replay()}
                >
                  <Play />
                  狀態重播
                </button>
                <button
                  className="hx-key"
                  data-tape="recent"
                  disabled={locked || s.recent.length < 2}
                  onClick={() => replay(true)}
                >
                  <History />
                  最近 15 秒
                </button>
              </div>
              <button
                className="hx-key tape-quick"
                data-tape="export"
                onClick={() => downloadExperiment(s)}
              >
                <ArrowDownToLine />
                匯出實驗 JSON
              </button>
            </div>
          ) : events ? (
            <>
              <div className="archive-title">
                <ClipboardList size={16} />
                事件紀錄
                <button
                  className="hx-key"
                  data-tape="log"
                  disabled={!s.events.length}
                  aria-label="下載事件紀錄"
                  title="下載事件紀錄"
                  onClick={() => {
                    saveBlob(
                      "HEXAMOTION-log.txt",
                      new Blob(
                        [
                          s.events
                            .slice()
                            .reverse()
                            .map((e) => numberAt(e.t, 3) + " s\t" + e.level + "\t" + e.text)
                            .join("\n"),
                        ],
                        { type: "text/plain;charset=utf-8" },
                      ),
                    );
                  }}
                >
                  <Download />
                </button>
              </div>
              <div className="archive-events lab-scroll">
                {!s.events.length && <p>還沒有事件。</p>}
                {s.events.map((ev, i) => (
                  <div key={i} data-qa-text data-severity={ev.level}>
                    <time>{numberAt(ev.t, 2)}</time>
                    <span>{ev.text}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="archive-files">
                <p>匯入會取代目前實驗與錄製。支援原版 StewartLab JSON。</p>
                <button
                  className="archive-drop hx-key"
                  data-tape="import"
                  disabled={locked}
                  onClick={() => file.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    importFile(e.dataTransfer.files[0]);
                  }}
                >
                  <FolderInput />
                  <b>{busy ? "載入中…" : "載入實驗 JSON"}</b>
                  <small>≤ 128 MiB</small>
                </button>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    importFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <div className="lab-pair">
                  <button className="hx-key" data-tape="json" onClick={() => downloadExperiment(s)}>
                    <FileJson />
                    實驗 JSON
                  </button>
                  <button
                    className="hx-key"
                    data-tape="csv"
                    disabled={!s.history.length}
                    onClick={() => downloadData(s)}
                  >
                    <Download />
                    信號 CSV
                  </button>
                </div>
                <div className="lab-pair">
                  <button className="hx-key" data-tape="save" onClick={store}>
                    <Save />
                    保存設定
                  </button>
                  <button
                    className="hx-key"
                    data-tape="restore"
                    disabled={locked}
                    onClick={restore}
                  >
                    <RotateCcw />
                    還原設定
                  </button>
                </div>
              </div>
              {note && (
                <div
                  data-file-ok={note.ok}
                  role="status"
                  className={note.ok ? "lab-note" : "lab-warning"}
                >
                  {note.text}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
