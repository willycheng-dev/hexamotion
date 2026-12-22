import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import {
  Aperture,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  FileVideo,
  Film,
  Focus,
  Hand,
  Image as Picture,
  Layers,
  Orbit,
  Play,
  Redo2,
  Scan,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Video,
  Waypoints,
} from "lucide-react";
import { Glide } from "./v9/glide";
import type { LucideIcon } from "lucide-react";
import { opticsMenu } from "./world-shot";
import { viewFrame } from "./take-picker";
import type { Movie } from "./director-model";
import type { Move } from "../lib/cine-camera";
import { timecode, type Corner } from "../lib/film-compositor";
import { saveBlob } from "./save-blob";
import { pulse } from "../lib/render-profile";

function Options<T extends string>({
  label,
  value,
  items,
  onSelect,
}: {
  label: string;
  value: T;
  items: readonly (readonly [T, string])[];
  onSelect: (key: T) => void;
}) {
  return (
    <div role="group" className="film-options" aria-label={label}>
      {items.map(([key, name]) => (
        <button
          type="button"
          key={key}
          data-option={key}
          aria-pressed={value === key}
          onClick={() => onSelect(key)}
        >
          {name}
        </button>
      ))}
      <Glide />
    </div>
  );
}
function Title({
  icon: Glyph,
  label,
  meta,
}: {
  icon: LucideIcon;
  label: string;
  meta?: ReactNode;
}) {
  return (
    <div className="film-title">
      <Glyph size={16} />
      <b>{label}</b>
      {meta !== undefined && <small>{meta}</small>}
    </div>
  );
}
export function Adjust({
  label,
  value,
  lo,
  hi,
  step,
  unit,
  edit,
  field,
  digits = 0,
}: {
  label: string;
  value: number;
  lo: number;
  hi: number;
  step: number;
  unit: string;
  edit: (x: number) => void;
  field: string;
  digits?: number;
}) {
  const text = value.toFixed(digits) + " " + unit;
  return (
    <label className="film-slider">
      <span>{label}</span>
      <input
        data-film-slider={field}
        type="range"
        aria-label={label}
        aria-valuetext={text}
        value={value}
        min={lo}
        max={hi}
        step={step}
        style={{ "--progress": ((value - lo) / (hi - lo)) * 100 + "%" } as CSSProperties}
        onChange={(e) => edit(+e.target.value)}
      />
      <output>
        {value.toFixed(digits)}
        <i>{unit}</i>
      </output>
    </label>
  );
}
function Framing({ m }: { m: Movie }) {
  const { stage } = m.props;
  const { format, gate, key } = m;
  const shot = stage && opticsMenu[stage.id];
  const [changes, set] = useState<"all" | "node">("all");
  return (
    <>
      <div className="film-cluster">
        <Title icon={Scan} label="畫面比例" meta={gate.w + " × " + gate.h} />
        <Options
          label="畫面比例"
          items={[
            ["wide", "16:9"],
            ["tall", "9:16"],
            ["square", "1:1"],
          ]}
          value={format.ratio}
          onSelect={(ratio) => m.change({ ratio })}
        />
        {stage && (
          <Options
            label="畫面配置"
            items={[
              ["pair", "雙景"],
              ["inset", "小窗"],
              ["world", "實景"],
              ["rig", "平台"],
            ]}
            value={format.layout}
            onSelect={(layout) => m.change({ layout })}
          />
        )}
      </div>
      {stage && gate.inset && (
        <div className="film-cluster film-pin">
          <Title icon={Focus} label="小窗位置" />
          <div className="film-options film-corners" role="group" aria-label="小窗位置">
            {(
              [
                ["nw", "左上"],
                ["ne", "右上"],
                ["sw", "左下"],
                ["se", "右下"],
              ] as [Corner, string][]
            ).map(([corner, label]) => (
              <button
                key={corner}
                title={label}
                aria-label={label}
                aria-pressed={(format.corner ?? "ne") === corner}
                data-option={corner}
                onClick={() => m.change({ corner })}
              >
                <svg width="26" height="20" viewBox="0 0 26 20" fill="none" aria-hidden>
                  <rect
                    x="1"
                    y="1"
                    width="24"
                    height="18"
                    rx="3"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  <rect
                    x={corner[1] === "w" ? 4 : 14}
                    y={corner[0] === "n" ? 4 : 10}
                    width="8"
                    height="6"
                    rx="1"
                    fill="currentColor"
                  />
                </svg>
              </button>
            ))}
          </div>
          <Adjust
            label="大小"
            field="inset"
            lo={24}
            hi={48}
            step={1}
            unit="%"
            value={format.insetSize ?? Math.round((100 * gate.rig!.w) / Math.min(gate.w, gate.h))}
            edit={(insetSize) => m.change({ insetSize })}
          />
          <p>拖動小窗可換角落。切到「運鏡」就能轉動平台鏡頭。</p>
        </div>
      )}
      {stage && shot && gate.world && (
        <div className="film-cluster">
          <Title
            icon={Video}
            label="場景鏡位"
            meta={changes === "all" ? "ALL" : "K" + (m.index + 1)}
          />
          <div className="film-shots">
            {shot.views.map((v, j) => (
              <button
                type="button"
                data-eye={j}
                aria-pressed={key.camera === j}
                key={v}
                onClick={() => m.shot({ camera: j }, changes === "all")}
              >
                <img
                  width={384}
                  height={230}
                  draggable={false}
                  alt=""
                  src={viewFrame(stage.id, j, key.variant)}
                />
                <span>{v}</span>
              </button>
            ))}
          </div>
          <Options
            label="場景效果"
            items={shot.options.map((name, i) => [String(i), name] as const)}
            value={String(key.variant)}
            onSelect={(v) => m.shot({ variant: +v }, changes === "all")}
          />
          <Options
            label="套用鏡位"
            value={changes}
            items={[
              ["all", "整段影片"],
              ["node", "選取的鏡位"],
            ]}
            onSelect={set}
          />
        </div>
      )}
      <div className="film-cluster">
        <Title icon={Layers} label="畫面資訊" />
        <Options
          value={format.overlay}
          label="畫面資訊"
          items={[
            ["instrument", "儀表"],
            ["signature", "署名"],
            ["clean", "純畫面"],
          ]}
          onSelect={(overlay) => m.change({ overlay })}
        />
        <Options
          value={format.quality}
          label="輸出解析度"
          items={[
            ["hd", "HD"],
            ["full", "Full HD"],
          ]}
          onSelect={(quality) => m.change({ quality })}
        />
      </div>
    </>
  );
}
export const moves: readonly [Move, string, LucideIcon][] = [
  ["reveal", "巡覽", Waypoints],
  ["orbit", "環繞", Orbit],
  ["crane", "升鏡", Layers],
  ["bearing", "微距", Focus],
  ["follow", "追球", Scan],
  ["still", "定鏡", Picture],
];
function Index({ m }: { m: Movie }) {
  return (
    <div className="film-pickers">
      <button
        data-cue="back"
        title="上一個鏡位"
        aria-label="上一個鏡位"
        disabled={!m.index}
        onClick={() => m.jump(m.index - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="film-current"
        data-cue="goto"
        onClick={() => m.jump(m.index)}
        title="跳到選取鏡位"
        aria-label="跳到選取鏡位"
      >
        <b>K{String(m.index + 1).padStart(2, "0")}</b>
        <span>{timecode(m.room.duration * m.key.u)}</span>
      </button>
      <button
        data-cue="next"
        title="下一個鏡位"
        aria-label="下一個鏡位"
        disabled={m.index + 1 === m.count}
        onClick={() => m.jump(m.index + 1)}
      >
        <ChevronRight />
      </button>
      <button
        data-cue="remove"
        title="刪除鏡位"
        aria-label="刪除鏡位"
        disabled={m.count === 1}
        onClick={m.remove}
      >
        <Trash2 />
      </button>
    </div>
  );
}
function RigOnly({ m }: { m: Movie }) {
  return (
    <div className="film-cluster">
      <Title icon={Aperture} label="平台鏡頭" />
      <p>目前只拍場景。加入平台後，就能編排環繞、升鏡與微距。</p>
      <button
        className="film-answer"
        data-return="pair"
        onClick={() => m.change({ layout: "pair" })}
      >
        切回雙景
      </button>
    </div>
  );
}
function Travel({ m }: { m: Movie }) {
  const { key } = m;
  if (!m.gate.rig) return <RigOnly m={m} />;
  const ball = !!(m.room.audioFrame?.state.ballState ?? m.props.sim.ball);
  return (
    <>
      <div className="film-cluster">
        <Title
          icon={Waypoints}
          label="運鏡路徑"
          meta={
            <span className="film-history">
              <button
                data-cue="undo"
                disabled={!m.canUndo}
                title="復原"
                aria-label="復原"
                onClick={() => m.recover()}
              >
                <Undo2 />
              </button>
              <button
                data-cue="redo"
                disabled={!m.canRedo}
                title="重做"
                aria-label="重做"
                onClick={() => m.recover(true)}
              >
                <Redo2 />
              </button>
            </span>
          }
        />
        <div className="film-moves">
          {moves.map(([kind, label, I]) => (
            <button
              data-move={kind}
              key={kind}
              aria-pressed={m.move === kind}
              title={kind === "follow" && !ball ? "需要可追蹤的球" : label}
              disabled={kind === "follow" && !ball}
              onClick={() => m.preset(kind)}
            >
              <img
                alt=""
                src={import.meta.env.BASE_URL + "stage/takes/" + kind + ".webp"}
                width={300}
                height={158}
                draggable={false}
              />
              <span>
                <I />
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="film-cluster">
        <Index m={m} />
        <Title icon={Focus} label="追蹤目標" />
        <Options
          label="追蹤目標"
          value={key.mount}
          onSelect={(mount) => m.patch({ mount, height: 0, x: 0, y: 0 })}
          items={[
            ["stage", "全機"],
            ["deck", "台面"],
            ["leg", "缸體"],
            ["ball", "球體"],
          ]}
        />
        {key.mount === "leg" && (
          <div className="film-legs">
            {Array.from({ length: 6 }, (_, i) => (
              <button
                key={i}
                data-subject={i}
                aria-pressed={key.leg === i}
                onClick={() => m.patch({ leg: i })}
              >
                A0{i + 1}
              </button>
            ))}
          </div>
        )}
        <Adjust
          field="yaw"
          label="方位"
          value={key.yaw}
          lo={-180}
          hi={180}
          step={0.5}
          digits={1}
          unit="°"
          edit={(yaw) => m.optics({ yaw })}
        />
        <Adjust
          field="pitch"
          label="仰角"
          value={key.pitch}
          lo={2}
          hi={89.9}
          step={0.1}
          digits={1}
          unit="°"
          edit={(pitch) => m.optics({ pitch })}
        />
        <p>拖動菱形可改時間。拖動平台調整選取鏡位。路徑會平滑銜接，場景機位會在菱形處切換。</p>
      </div>
    </>
  );
}
function Lens({ m }: { m: Movie }) {
  const { key, props } = m;
  const available = props.rig.lens.available;
  return !m.gate.rig ? (
    <RigOnly m={m} />
  ) : (
    <>
      <div className="film-cluster">
        <Title icon={Aperture} label="平台鏡頭" meta={"K" + String(m.index + 1).padStart(2, "0")} />
        <Index m={m} />
        <div className="film-lens">
          <div
            aria-hidden="true"
            className="lens-sample"
            style={{ "--iris": key.iris, "--angle": key.mm * 2 + "deg" } as CSSProperties}
          >
            <i />
            <b />
          </div>
          <strong>
            {key.mm.toFixed(0)}
            <small> mm</small>
          </strong>
          <small>24 mm GATE</small>
        </div>
        <Adjust
          label="焦距"
          value={key.mm}
          lo={21}
          hi={90}
          step={1}
          edit={(mm) => m.optics({ mm })}
          unit="mm"
          field="focal"
        />
        <Adjust
          label="拍攝距離"
          value={key.distance}
          lo={0.35}
          hi={3.7}
          step={0.01}
          digits={2}
          edit={(distance) => m.optics({ distance })}
          unit="m"
          field="range"
        />
        <Adjust
          label="視線高度"
          value={key.height * 1000}
          lo={-235}
          hi={460}
          step={1}
          edit={(n) => m.optics({ height: n * 0.001 })}
          unit="mm"
          field="offset"
        />
      </div>
      <div className="film-cluster">
        <Title icon={Focus} label="景深" />
        {available ? (
          <>
            <Adjust
              label="散景"
              value={key.iris * 100}
              lo={0}
              hi={100}
              step={1}
              edit={(n) => m.optics({ iris: n / 100 })}
              unit="%"
              field="aperture"
            />
            <Options
              label="對焦模式"
              value={key.focus ? "distance" : "auto"}
              onSelect={(v) => m.patch({ focus: v === "auto" ? 0 : key.distance })}
              items={[
                ["auto", "跟隨目標"],
                ["distance", "手動對焦"],
              ]}
            />
            {!!key.focus && (
              <Adjust
                label="對焦距離"
                value={key.focus}
                lo={0.12}
                hi={5.5}
                step={0.01}
                digits={2}
                edit={(focus) => m.optics({ focus })}
                unit="m"
                field="focus"
              />
            )}
            <p>散景依每個像素的深度計算。改變焦距時相機會留在原處。</p>
          </>
        ) : (
          <p>這台裝置不支援景深效果。</p>
        )}
      </div>
    </>
  );
}
function Sources({ m }: { m: Movie }) {
  const { room, props } = m;
  const { sim, scoring, stage } = props;
  const { source, trim } = room;
  const available = !stage && sim.record.length >= 2;
  const live = !scoring && !sim.replaying;
  return (
    <>
      <div className="film-cluster">
        <Title icon={Film} label="動作來源" />
        <div className="film-feeds">
          {(
            [
              ["live", "即時模擬", Hand, live, sim.time],
              [
                "recent",
                "最近 15 秒",
                Rotate,
                sim.recent.length >= 2,
                (sim.recent.length - 1) / 30,
              ],
              ...(!stage
                ? [
                    [
                      "record",
                      "實驗錄製",
                      FileVideo,
                      available,
                      (sim.record.length - 1) / 30,
                    ] as const,
                  ]
                : []),
            ] as const
          ).map(([medium, label, I, ok, duration]) => (
            <button
              data-source={medium}
              key={medium}
              disabled={!ok}
              aria-pressed={room.medium === medium}
              onClick={() => {
                if (!room.use(medium)) m.tell("還沒有可用的回看資料。");
                pulse();
                m.refresh();
              }}
            >
              <I />
              <b>{label}</b>
              <time>{ok ? Math.max(0, duration).toFixed(1) + " s" : "—"}</time>
              {room.medium === medium && <Check />}
            </button>
          ))}
        </div>
      </div>
      {source ? (
        <div className="film-cluster">
          <Title icon={SlidersHorizontal} label="剪輯" meta={room.duration.toFixed(2) + " s"} />
          <Options
            label="回放速度"
            value={String(trim.speed)}
            items={[
              ["0.25", "¼×"],
              ["0.5", "½×"],
              ["1", "1×"],
              ["2", "2×"],
            ]}
            onSelect={(s) => {
              room.trimTo({ speed: +s });
              m.refresh();
            }}
          />
          <Adjust
            label="入點"
            value={trim.start}
            lo={0}
            hi={source.duration}
            step={1 / 30}
            digits={2}
            unit="s"
            field="in"
            edit={(start) => {
              room.trimTo({ start });
              m.refresh();
            }}
          />
          <Adjust
            label="出點"
            value={trim.end}
            lo={0}
            hi={source.duration}
            step={1 / 30}
            digits={2}
            unit="s"
            field="out"
            edit={(end) => {
              room.trimTo({ end });
              m.seek(1);
            }}
          />
          <p>剪輯不會改寫原始資料。回放時，原模擬暫停，音效依當下影格重新合成。影片最長 60 秒。</p>
        </div>
      ) : (
        <div className="film-cluster">
          <Title icon={Clapperboard} label="片長" />
          <Options
            value={String(m.plan.duration)}
            items={[5, 10, 15, 30, 60].map((n) => [String(n), n + "s"] as const)}
            label="片長"
            onSelect={(n) => m.duration(+n)}
          />
          <p>
            {stage
              ? "拍攝時可以在場景畫面操作。改選回看，就能重拍剛才的動作。"
              : "從遊樂場或工程臺開啟導播台，就能拍下正在執行的實驗。"}
          </p>
        </div>
      )}
    </>
  );
}
function Takes({ m }: { m: Movie }) {
  const { shelf } = m.props;
  const films = shelf.shelf.filter((file) => !file.still).length;
  const images = shelf.shelf.length - films;
  return (
    <>
      <div className="film-cluster">
        <Title
          icon={m.video ? Video : Picture}
          label="成片"
          meta={
            <span className="film-total">
              {m.video && (
                <>
                  <Video size={15} />
                  {films} / 3
                </>
              )}
              <Picture size={15} />
              {images} / 3
            </span>
          }
        />
        {shelf.shelf.map((item, i) => {
          const { clip: c, label, still } = item;
          const download = still ? "儲存 PNG" : "下載影片";
          return (
            <div
              className="film-file"
              key={c.url}
              data-file={i}
              data-still={!!still}
              data-preview={m.print === item}
            >
              <button data-clip="view" onClick={() => m.review(item)}>
                {still ? <img src={c.url} draggable={false} alt="" /> : <Play size={18} />}
                <span>
                  <b>{label}</b>
                  <small>
                    {c.width} × {c.height}
                    {!still && <> · {c.duration.toFixed(1)} s</>}
                  </small>
                  <small>
                    {c.filename.split(".").at(-1)?.toUpperCase()} ·{" "}
                    {(c.blob.size / 1048576).toFixed(1)} MiB
                    {!still && <> · {c.audio ? "有聲" : "靜音"}</>}
                  </small>
                </span>
              </button>
              <button
                data-clip="save"
                title={download}
                aria-label={download}
                onClick={() => saveBlob(c.filename, c.blob)}
              >
                <Download size={20} />
              </button>
            </div>
          );
        })}
        {!shelf.shelf.length && (
          <div className="film-empty">
            <Picture size={40} />
            <h3>捕捉第一個畫面</h3>
            <p>
              {m.video
                ? "按相機鍵儲存畫面，或按紅色錄影鍵拍攝影片。"
                : "選好構圖與鏡位，按相機鍵儲存 PNG。這個瀏覽器無法錄製影片。"}
            </p>
          </div>
        )}
        <p>
          {m.video
            ? "這裡暫存最近三張圖片和三段影片。離開網頁或切換語言前，請先下載想保留的作品。"
            : "這裡暫存最近三張圖片，離開網頁或切換語言後會清空。"}
        </p>
      </div>
    </>
  );
}
import { History as Rotate } from "lucide-react";
export function Controls({ m }: { m: Movie }) {
  const [tab, select] = [m.tab, m.select];
  const buttons = [
    ["frame", "構圖", Scan],
    ["motion", "運鏡", Waypoints],
    ["lens", "鏡頭", Aperture],
    ["source", "素材", Film],
    ["takes", "成片", Clapperboard],
  ] as const;
  return (
    <aside className="film-settings">
      <nav className="film-tabs" aria-label="導播設定">
        {buttons.map(([k, t, I]) => (
          <button
            key={k}
            data-film-tab={k}
            aria-pressed={tab === k}
            onClick={() => select(k)}
            disabled={m.running && tab !== k}
          >
            <I />
            <span>{t}</span>
            {k === "takes" && !!m.props.shelf.shelf.length && <i />}
          </button>
        ))}
        <Glide />
      </nav>
      <div key={tab} className="film-scroll">
        <fieldset disabled={m.running}>
          {tab === "frame" ? (
            <Framing m={m} />
          ) : tab === "motion" ? (
            <Travel m={m} />
          ) : tab === "lens" ? (
            <Lens m={m} />
          ) : tab === "source" ? (
            <Sources m={m} />
          ) : (
            <Takes m={m} />
          )}
        </fieldset>
      </div>
    </aside>
  );
}
