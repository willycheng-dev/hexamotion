import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Search, X, Move3d, Play, Eye, Check, Film, CircleStop, Focus, Hand } from "lucide-react";
import { APPLICATIONS, type ApplicationId } from "../lib/applications";
import { worldIds, type WorldId } from "../lib/worlds/types";
import { worldDisplay } from "../lib/worlds/display";
import { worldGuides } from "./world-cue";
import { ReelPlayer } from "./reel-player";
import { Glide } from "./v9/glide";
import { flyScene } from "./v9/scene-flight";

const groups: { name: string; ids: readonly WorldId[] }[] = [
  { name: "全部", ids: worldIds },
  { name: "載具", ids: ["flight", "driving", "marine", "rail", "docking"] },
  { name: "體感", ids: ["cinema", "camera", "balance"] },
  { name: "工程", ids: ["seismic", "vibration", "machining"] },
  { name: "光學", ids: ["optics", "photonics"] },
];

const subjects: Record<WorldId, string> = {
  flight: "穿越山谷，讓機翼迎風傾斜",
  driving: "切進彎心，感受煞車時的前傾",
  marine: "掀起大浪，試試台面能有多穩",
  seismic: "改變震向，觀察樓層如何搖晃",
  optics: "微調副鏡，追上偏移的光軸",
  docking: "對準捕獲環，讓太空船靠攏",
  rail: "調整列車傾角，抵消過彎側力",
  cinema: "隨銀幕俯衝，改變座椅起伏",
  camera: "加大手震，測試鏡頭防震能力",
  balance: "改變腳下支撐面的移動方向",
  machining: "調整刀路，追蹤切削誤差",
  vibration: "掃過不同頻率，找出共振點",
  photonics: "移動光點，找出功率峰值",
};
const scenes = worldIds.map((id, i) => {
  const spec = APPLICATIONS.find((a) => a.id === id)!;
  const guide = worldGuides[id];
  return {
    id,
    index: String(i + 1).padStart(2, "0"),
    title: spec.title,
    description: spec.description,
    entry: [
      id,
      spec.en,
      spec.title,
      spec.category,
      spec.description,
      guide.target,
      guide.single,
      guide.pair,
      subjects[id],
      worldDisplay[id].name,
    ]
      .join(" ")
      .toLowerCase(),
  };
});
type Props = {
  selected: ApplicationId;
  choose: (id: ApplicationId) => void;
  compact: boolean;
  enabled: boolean;
  stopped: boolean;
};
function preview(id: WorldId) {
  return "/worlds/previews/" + id + ".webp";
}
function SceneLibrary({
  selected,
  choose,
  enabled,
  stopped,
  compact,
  inline = false,
}: Props & { inline?: boolean }) {
  const [query, setQuery] = useState("");
  const [group, filter] = useState(0);
  const [focus, setFocus] = useState<WorldId>(selected === "manual" ? "flight" : selected);
  const queue = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const delay = useRef<number>(0);
  const words = query.trim().toLowerCase();
  const items = useMemo(
    () =>
      scenes.filter(
        (a) =>
          groups[group].ids.includes(a.id) &&
          words.split(/\s+/).every((word) => a.entry.includes(word)),
      ),
    [words, group],
  );
  const ids = useMemo(() => items.map((s) => s.id), [items]);
  const id = ids.includes(focus) ? focus : ids[0];
  const detail = items.length <= 2 && items.find((scene) => scene.id === id);
  const reset = () => {
    setQuery("");
    filter(0);
    search.current?.focus();
  };
  function cancelHover() {
    window.clearTimeout(delay.current);
  }
  const scrollToItem = (target: WorldId) => {
    const list = queue.current;
    const row = list?.querySelector<HTMLElement>('[data-row="' + target + '"]');
    if (!list || !row) return;
    const rect = row.getBoundingClientRect();
    const slot = list.getBoundingClientRect();
    if (rect.top < slot.top || rect.bottom > slot.bottom)
      list.scrollTop += rect.top - slot.top - (slot.height - rect.height) / 2;
  };
  useLayoutEffect(() => {
    if (!queue.current) return;
    queue.current.scrollTop = 0;
    if (id) scrollToItem(id);
    return cancelHover;
  }, [ids]);
  useLayoutEffect(() => {
    if (selected !== "manual") {
      setFocus(selected);
      scrollToItem(selected);
    }
  }, [selected]);
  useLayoutEffect(() => {
    const list = queue.current;
    if (!list) return;
    const observer = new ResizeObserver(() => {
      const active = list.querySelector<HTMLElement>('[data-preview="true"]');
      if (active?.dataset.row) scrollToItem(active.dataset.row as WorldId);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  /** The chosen picture travels to the live window when both can be on screen. */
  const enter = (target: ApplicationId) => {
    const root = queue.current?.closest(".scene-browser");
    if (!inline && target !== "manual" && target !== selected)
      flyScene(
        target,
        root?.querySelector(
          target === id ? ".reel-scene" : '[data-row="' + target + '"] .scene-thumb',
        ) ?? null,
      );
    choose(target);
  };
  /** Up and Down walk the rows, so the list is one Tab stop deep in practice. */
  const walk = (step: number, from: Element | null) => {
    const rows = Array.from(
      queue.current?.querySelectorAll<HTMLButtonElement>(".scene-launch") ?? [],
    );
    const at = rows.findIndex((row) => row.closest(".scene-entry")?.contains(from));
    const next = rows[Math.max(0, Math.min(rows.length - 1, at + step))];
    if (!next || next.disabled) return;
    next.focus({ preventScroll: true });
    visit(next.closest<HTMLElement>(".scene-entry")!.dataset.row as WorldId);
  };
  const visit = (target: WorldId) => {
    cancelHover();
    setFocus(target);
    scrollToItem(target);
  };
  const manual = APPLICATIONS[0];
  const showManual =
    group === 0 &&
    (!words || [manual.title, manual.en, "manual"].join(" ").toLowerCase().includes(words));
  return (
    <div className={"scene-browser" + (inline ? " embedded" : "")} data-empty={!id}>
      {id && (
        <ReelPlayer
          id={id}
          ids={ids}
          choose={enter}
          select={visit}
          enabled={enabled}
          stopped={stopped}
        />
      )}
      <div className="scene-index" data-search={!!words}>
        {!inline && (
          <label className="catalog-search">
            <Search size={18} />
            <input
              type="search"
              ref={search}
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋場景或手勢"
              aria-label="搜尋場景"
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape" && query) {
                  e.preventDefault();
                  e.stopPropagation();
                  setQuery("");
                }
                if (e.key === "Enter" && ids.length === 1 && !stopped) {
                  e.preventDefault();
                  enter(ids[0]);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  walk(1, null);
                }
              }}
            />
            {query ? (
              <button
                type="button"
                aria-label="清除搜尋"
                onClick={() => {
                  setQuery("");
                  search.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            ) : (
              <span>{items.length}</span>
            )}
          </label>
        )}
        <div className="scene-groups" role="group" aria-label="依應用分類">
          {groups.map((g, i) => (
            <button type="button" key={g.name} aria-pressed={group === i} onClick={() => filter(i)}>
              {g.name}
            </button>
          ))}
          <Glide />
        </div>
        <div
          className="scene-queue"
          ref={queue}
          aria-label="應用場景庫"
          role="group"
          onScroll={cancelHover}
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1, Home: -99, End: 99 }[e.key];
            if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            walk(step, document.activeElement);
          }}
        >
          {items.map((item) => {
            const active = selected === item.id,
              focused = item.id === id;
            return (
              <div
                key={item.id}
                className="scene-entry"
                data-spot=""
                data-row={item.id}
                data-preview={focused}
                data-active={active}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse" || compact || !enabled) return;
                  cancelHover();
                  delay.current = window.setTimeout(() => setFocus(item.id), 180);
                }}
                onPointerLeave={cancelHover}
              >
                <button
                  type="button"
                  disabled={stopped}
                  className={
                    (inline ? "scene-card photo-" + item.id : "catalog-item") + " scene-launch"
                  }
                  onClick={() => enter(item.id)}
                  aria-pressed={active}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) visit(item.id);
                  }}
                >
                  <span className="scene-number">{item.index}</span>
                  <span className="scene-thumb">
                    <img
                      src={preview(item.id)}
                      alt=""
                      draggable={false}
                      decoding="async"
                      loading="lazy"
                    />
                    <i>{active ? <Check size={13} /> : <Play size={10} fill="currentColor" />}</i>
                  </span>
                  <span className="scene-copy">
                    <strong>{item.title}</strong>
                    <small>{subjects[item.id]}</small>
                  </span>
                </button>
                <button
                  className="scene-preview"
                  type="button"
                  aria-pressed={focused}
                  title={"預覽場景" + " · " + item.title}
                  aria-label={"預覽場景" + " · " + item.title}
                  onClick={() => visit(item.id)}
                >
                  <Eye size={18} />
                </button>
              </div>
            );
          })}
          <Glide item='[data-preview="true"]' />
          {detail && (
            <div className="scene-details" data-count={items.length}>
              <h3>
                <Focus size={17} />
                {detail.title}
              </h3>
              <p>{detail.description}</p>
              <h3>
                <Hand size={17} />
                雙指操作
              </h3>
              <p>{worldGuides[detail.id].pair}</p>
            </div>
          )}
          {!id && (
            <div className="no-scenes" role="status">
              <Search size={22} />
              <span>{showManual ? manual.title : "沒有符合的場景。"}</span>
              <button
                type="button"
                disabled={stopped && showManual}
                onClick={showManual ? () => choose("manual") : reset}
              >
                {showManual ? "返回自由操控" : "顯示全部場景"}
              </button>
            </div>
          )}
        </div>
        {id && (
          <div className="index-note">
            {stopped ? (
              <span role="status">
                <CircleStop size={15} />
                請先解除制動再切換場景
              </span>
            ) : (
              <>
                <span>
                  <Play size={11} fill="currentColor" />
                  進入場景
                  <i />
                  <Eye size={15} />
                  預覽場景
                </span>
                <button type="button" onClick={() => choose("manual")}>
                  <Move3d size={15} />
                  自由操控
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
export const Catalog = memo(SceneLibrary);

export const ScenarioCards = memo(function ScenarioCards(props: Props & { showAll: () => void }) {
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = strip.current;
    if (!list) return;
    const reveal = () => {
      const active = list.querySelector<HTMLButtonElement>("[aria-pressed=true]");
      if (!active || !list.clientWidth) return;
      const left = active.offsetLeft,
        right = left + active.offsetWidth;
      if (left < list.scrollLeft || right > list.scrollLeft + list.clientWidth)
        list.scrollLeft = left - (list.clientWidth - active.offsetWidth) / 2;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    reveal();
    return () => observer.disconnect();
  }, [props.selected, props.compact]);
  return (
    <section className="library" id="scenarios">
      <div className="section-head">
        <div>
          <span className="eyebrow">
            <i /> SCENARIO LIBRARY
          </span>
          <h2>應用場景庫</h2>
        </div>
        <button type="button" className="more" onClick={props.showAll}>
          {props.compact ? <Film size={17} /> : <Search size={16} />}
          {props.compact ? "動態預覽" : "搜尋場景"} <span>{worldIds.length}</span>
        </button>
      </div>
      {!props.compact ? (
        <SceneLibrary {...props} inline />
      ) : (
        <div className="tablet-strip" ref={strip}>
          {scenes.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={props.stopped}
              aria-pressed={props.selected === item.id}
              className={"scene-card photo-" + item.id}
              onClick={() => props.choose(item.id)}
            >
              <img loading="lazy" src={preview(item.id)} draggable={false} alt="" />
              <span>{item.index}</span>
              <strong>{item.title}</strong>
            </button>
          ))}
        </div>
      )}
    </section>
  );
});
