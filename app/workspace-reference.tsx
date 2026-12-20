import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type KeyboardEvent,
} from "react";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronUp,
  Download,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Images,
  List,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type { ReferenceKind, SceneId } from "../lib/workspace-route";
import { locale } from "../lib/locale";
import { pulse, quietMotion } from "../lib/render-profile";
import { coverFor, documentPath, license, readArticle, type Article } from "./reference-document";
import { revealHit, useResults } from "./reference-find";
import { Directory, HitNav } from "./reference-index";
import { PhotoLoupe, type ArticlePicture } from "./reference-zoom";
import "./workspace-reference.css";

type Props = {
  kind: ReferenceKind;
  scene: SceneId;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onSwitch: (kind: ReferenceKind) => void;
};
const breakpoint = "(max-width: 863px)";
const keyFor = (kind: ReferenceKind) => "hexamotion.reader." + locale + "." + kind;
const typeKey = "hexamotion.reader.type";
function scaleValue() {
  try {
    return Math.max(0, Math.min(2, Math.trunc(Number(localStorage.getItem(typeKey)) || 0)));
  } catch {
    return 0;
  }
}
function bookmarks(name: string) {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(name) ?? "[]");
    return Array.isArray(ids) ? ids.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}
const step = (i: number) => String(Math.max(0, i)).padStart(2, "0");
function hash() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return "";
  }
}

export function WorkspaceReference({ kind, scene, onClose, onNavigate, onSwitch }: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    body = useRef<HTMLDivElement>(null),
    toc = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null),
    menuButton = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [article, publish] = useState<Article | null>(null);
  const [problem, fail] = useState(false),
    [attempt, retry] = useState(0);
  const [picture, view] = useState<{ images: ArticlePicture[]; initial: number } | null>(null);
  const [compact, compactMode] = useState(() => matchMedia(breakpoint).matches);
  const [drawer, open] = useState(false);
  const [size, changeSize] = useState(scaleValue);
  const [marked, store] = useState(() => bookmarks(keyFor(kind)));
  const [only, filter] = useState(false);
  const [chapter, read] = useState("");
  const [progress, set] = useState(0),
    [long, scrollable] = useState(false);
  const [input, query] = useState(""),
    [hit, pick] = useState(-1);
  const [memory, access] = useState(true);
  const current = article?.kind === kind ? article : null;
  const { hits, query: search } = useResults(body, current, input, hit);
  const path = documentPath(kind),
    manual = kind === "manual",
    report = kind === "verification";
  const credit = !manual && !report;
  const index = current?.chapters.findIndex((c) => c.id === chapter) ?? -1;
  const total = current?.chapters.length ?? 0;
  const marks = marked.filter((k) => k === "" || current?.chapters.some((c) => c.id === k));
  const heading = current?.heading.replace(/^HEXAMOTION\s+/i, "") ?? "";
  const active = index >= 0 ? current?.chapters[index].title : credit ? current?.heading : "總覽";
  const title = manual ? "系統手冊" : report ? "驗證紀錄" : "素材來源";
  const pinned = marks.includes(chapter);
  const overlay = compact && drawer;
  const scrollFrame = useRef(0);
  const anchored = useRef(false);
  const tween = useRef(0);
  function interrupt() {
    cancelAnimationFrame(tween.current);
    anchored.current = false;
  }

  useLayoutEffect(() => {
    const el = dialog.current!;
    const origin = document.activeElement;
    const narrow = matchMedia(breakpoint),
      resize = () => {
        compactMode(narrow.matches);
        const screen = window.visualViewport;
        // Let CSS track orientation changes. A cached pixel height on the
        // dialog can otherwise survive a rotation until the next viewport
        // event in WebKit. Override only for a real search keyboard.
        if (
          screen &&
          screen.scale <= 1.01 &&
          document.activeElement === field.current &&
          screen.height < innerHeight - 1
        ) {
          el.style.setProperty("--ref-available", screen.height + "px");
          el.style.setProperty("--ref-top", screen.offsetTop + "px");
        } else {
          el.style.removeProperty("--ref-available");
          el.style.removeProperty("--ref-top");
        }
      };
    resize();
    el.showModal();
    closeButton.current?.focus({ preventScroll: true });
    narrow.addEventListener("change", resize);
    window.addEventListener("resize", resize);
    el.addEventListener("focusin", resize);
    el.addEventListener("focusout", resize);
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    return () => {
      cancelAnimationFrame(scrollFrame.current);
      interrupt();
      narrow.removeEventListener("change", resize);
      window.removeEventListener("resize", resize);
      el.removeEventListener("focusin", resize);
      el.removeEventListener("focusout", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("scroll", resize);
      el.close();
      if (origin instanceof HTMLElement && origin.isConnected && origin.getClientRects().length)
        origin.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fail(false);
    publish(null);
    view(null);
    open(false);
    read("");
    set(0);
    scrollable(false);
    store(bookmarks(keyFor(kind)));
    filter(false);
    query("");
    pick(-1);
    if (body.current) body.current.scrollTop = 0;
    async function load() {
      try {
        const source = new URL(path, location.origin);
        const response = await fetch(source, { signal: controller.signal });
        if (!response.ok) throw new Error(String(response.status));
        const text = await response.text();
        if (!controller.signal.aborted) publish(readArticle(text, kind, source));
      } catch {
        if (!controller.signal.aborted) fail(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [kind, path, attempt]);
  useEffect(() => {
    if (!compact) open(false);
  }, [compact]);

  function update() {
    const el = body.current;
    if (!el || el.hidden || !el.clientHeight) return;
    const height = el.scrollHeight - el.clientHeight;
    set(height > 0 ? Math.round((el.scrollTop / height) * 1000) : 0);
    scrollable(height > 2);
    if (anchored.current) return;
    let section = "";
    const line = el.getBoundingClientRect().top + Math.min(72, el.clientHeight * 0.22);
    const end = height > 0 && height - el.scrollTop < 2;
    for (const node of el.querySelectorAll<HTMLElement>("[data-chapter]")) {
      if (!end && node.getBoundingClientRect().top > line) break;
      section = node.dataset.chapter!;
    }
    read(section);
  }
  function refresh() {
    cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = requestAnimationFrame(update);
  }
  function reveal(id: string, save = true, smooth = false) {
    const el = body.current;
    if (!el) return;
    const target = id ? el.querySelector<HTMLElement>("#" + CSS.escape("ref-" + id)) : null;
    const distance = target
      ? target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 14
      : 0;
    interrupt();
    // Native smooth scrolling can take over a second for a long chapter.
    // Keep the requested chapter selected until the reader scrolls freely.
    const start = el.scrollTop,
      stop = Math.max(0, Math.min(distance, el.scrollHeight - el.clientHeight));
    anchored.current = true;
    if (smooth && !quietMotion() && Math.abs(stop - start) < el.clientHeight * 2.2) {
      const begin = performance.now();
      const advance = (now: number) => {
        const u = Math.min(1, Math.max(0, (now - begin) / 265));
        el.scrollTop = stop + (start - stop) * (1 - u) ** 3;
        if (u < 1) tween.current = requestAnimationFrame(advance);
      };
      tween.current = requestAnimationFrame(advance);
    } else {
      el.scrollTop = stop;
      if (smooth && !quietMotion())
        target?.animate?.(
          [
            { opacity: 0.32, translate: "0 5px" },
            { opacity: 1, translate: "0 0" },
          ],
          { duration: 185, easing: "ease-out" },
        );
    }
    if (!id || target?.hasAttribute("data-chapter")) read(id);
    else anchored.current = false;
    if (save) {
      const url = new URL(location.href);
      url.hash = id;
      history.replaceState(history.state, "", url);
    }
    refresh();
  }
  useLayoutEffect(() => {
    if (!current) return;
    const el = body.current!;
    const observer = new ResizeObserver(refresh);
    observer.observe(el);
    observer.observe(el.querySelector("article")!);
    const jump = () => reveal(hash(), false);
    jump();
    window.addEventListener("hashchange", jump);
    return () => {
      window.removeEventListener("hashchange", jump);
      observer.disconnect();
      interrupt();
    };
  }, [current]);
  useEffect(() => {
    const rail = toc.current;
    if (!current || !rail || (compact && !drawer)) return;
    const selected = rail.querySelector<HTMLElement>(".ref-list [aria-current]");
    const list = selected?.parentElement;
    if (!selected || !list) return;
    const r = selected.getBoundingClientRect(),
      bounds = list.getBoundingClientRect();
    if (r.top < bounds.top || r.bottom > bounds.bottom)
      list.scrollTop += r.top - bounds.top - list.clientHeight * 0.36;
  }, [current, chapter, compact, drawer, hit, only, search]);
  function mark() {
    const next = pinned ? marks.filter((k) => k !== chapter) : [...marks, chapter];
    store(next);
    pulse();
    try {
      localStorage.setItem(keyFor(kind), JSON.stringify(next));
      access(true);
    } catch {
      access(false);
    }
  }
  function typeSize() {
    const next = (size + 1) % 3,
      el = body.current;
    const anchor = el?.querySelector<HTMLElement>("#" + CSS.escape("ref-" + chapter));
    const y = anchor?.getBoundingClientRect().top,
      top = el?.scrollTop ?? 0;
    changeSize(next);
    pulse();
    try {
      localStorage.setItem(typeKey, String(next));
    } catch {
      access(false);
    }
    requestAnimationFrame(() => {
      if (el && anchor && y !== undefined)
        el.scrollTop = top + anchor.getBoundingClientRect().top - y;
      refresh();
    });
  }
  function closeDrawer() {
    open(false);
    field.current?.blur();
    if (compact) requestAnimationFrame(() => menuButton.current?.focus({ preventScroll: true }));
  }
  function menu(find = false) {
    if (!current) return;
    if (compact) open(true);
    requestAnimationFrame(() => {
      if (find) field.current?.focus({ preventScroll: true });
      else
        (
          toc.current?.querySelector<HTMLElement>(".ref-list [aria-current],.ref-list button") ??
          field.current
        )?.focus({ preventScroll: true });
    });
  }
  function setInput(q: string) {
    query(q);
    pick(-1);
    const list = toc.current?.querySelector(".ref-list");
    if (list) list.scrollTop = 0;
  }
  function visit(n: number) {
    if (!hits.length) return;
    const i = (n + hits.length) % hits.length;
    pick(i);
    pulse(5);
    if (compact) closeDrawer();
    requestAnimationFrame(() => {
      if (!body.current || !hits[i]) return;
      interrupt();
      revealHit(body.current, hits[i]);
      anchored.current = true;
      read(hits[i].id);
      refresh();
    });
  }
  function choose(id: string) {
    closeDrawer();
    pulse(6);
    reveal(id, true, false);
    if (!compact) body.current?.focus({ preventScroll: true });
  }
  function turn(direction: number) {
    const next = index + direction;
    if (next < -1 || next >= total) return;
    reveal(current?.chapters[next]?.id ?? "", true, true);
    pulse(6);
  }
  function changeDocument(to: ReferenceKind) {
    if (compact) closeDrawer();
    if (kind !== to) {
      onSwitch(to);
      pulse();
    }
  }
  function returnFromPicture(showInText?: number) {
    const anchor =
      body.current?.querySelectorAll<HTMLAnchorElement>("[data-ref-image]")[
        showInText ?? picture?.initial ?? 0
      ];
    view(null);
    requestAnimationFrame(() => {
      if (!anchor?.isConnected) return;
      if (showInText !== undefined) {
        interrupt();
        const headings = body.current?.querySelectorAll<HTMLElement>("[data-chapter]");
        const chapter =
          headings &&
          Array.from(headings)
            .reverse()
            .find((node) => node.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING)
            ?.dataset.chapter;
        if (chapter) {
          const url = new URL(location.href);
          url.hash = chapter;
          history.replaceState(history.state, "", url);
        }
        (anchor.closest("figure") ?? anchor).scrollIntoView({ block: "center", inline: "nearest" });
        refresh();
      }
      anchor.focus({ preventScroll: true });
    });
  }
  function back() {
    if (picture) returnFromPicture();
    else if (overlay) closeDrawer();
    else if (input) setInput("");
    else onClose();
  }
  function keys(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing || picture || e.defaultPrevented) return;
    if (e.key === "Tab") {
      // A browser may consider an illustration visible if only a sliver
      // reaches above the footer. Reframe the newly focused item inside
      // the reader. Do not move the document on touch or loupe return.
      interrupt();
      requestAnimationFrame(() => {
        const reader = body.current;
        const item = document.activeElement;
        if (!reader || !(item instanceof HTMLAnchorElement) || !reader.contains(item)) return;
        const view = reader.getBoundingClientRect();
        const box = item.getBoundingClientRect();
        const usableBottom = view.bottom - 19;
        const usableTop = view.top + 6;
        if (box.bottom > usableBottom || box.top < usableTop)
          reader.scrollTop += (box.top + box.bottom - usableBottom - usableTop) / 2;
      });
      return;
    }
    const command = e.metaKey || e.ctrlKey;
    const editing = e.target instanceof HTMLInputElement && e.target.type === "search";
    if ((e.key === "/" && !editing) || (command && e.key.toLowerCase() === "f")) {
      e.preventDefault();
      menu(true);
      field.current?.select();
      return;
    }
    if (e.key === "F3" && hits.length) {
      e.preventDefault();
      visit(e.shiftKey ? (hit < 0 ? hits.length - 1 : hit - 1) : hit + 1);
    }
    if (editing || overlay || command || e.altKey) return;
    if (e.key === "b" && !credit) {
      e.preventDefault();
      mark();
    }
    if (e.key === "PageDown" && e.shiftKey) {
      e.preventDefault();
      turn(1);
    }
    if (e.key === "PageUp" && e.shiftKey) {
      e.preventDefault();
      turn(-1);
    }
  }
  function link(e: MouseEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = (e.target as Element).closest("a[href]");
    if (!(a instanceof HTMLAnchorElement) || a.hasAttribute("download")) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    if (locale === "en" && url.pathname.endsWith("/docs/index.html")) {
      const chinese = new URL(location.href);
      chinese.searchParams.set("reference", "manual");
      chinese.searchParams.set("lang", "zh-Hant");
      chinese.hash = url.hash;
      location.assign(chinese.href);
    } else if (a.hasAttribute("data-ref-image")) {
      interrupt();
      const links = Array.from(
        e.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-ref-image]"),
      );
      const initial = links.indexOf(a);
      if (initial < 0) return;
      const images = links.map((node) => ({
        src: node.href,
        phone: node.dataset.refPhone,
        alt: node.querySelector("img")?.alt || "驗證截圖",
      }));
      view({ images, initial });
    } else if (url.pathname === path && url.hash) {
      try {
        choose(decodeURIComponent(url.hash.slice(1)));
      } catch {
        reveal("");
      }
    } else if (url.pathname === "/" && !url.search && !url.hash) onClose();
    else onNavigate(url.pathname + url.search + url.hash);
  }

  const paneVisible = current && !picture && (!compact || drawer);
  const fontSizes = [100, 112, 125];
  return (
    <dialog
      ref={dialog}
      className="station-reference"
      data-kind={kind}
      data-compact={compact}
      data-open={overlay}
      data-scale={size}
      data-photo={!!picture}
      aria-labelledby="ref-title"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onKeyDown={keys}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          back();
      }}
    >
      <h2 id="ref-title">{title}</h2>
      {!picture && (
        <header className="ref-header">
          <img
            className="ref-brand"
            alt="HEXAMOTION"
            draggable={false}
            width="30"
            height="30"
            src={import.meta.env.BASE_URL + "stage/mark.png"}
          />
          {overlay ? (
            <button className="ref-back-menu" data-hide-index="" onClick={closeDrawer}>
              <ArrowLeft />
              {title}
            </button>
          ) : (
            <nav aria-label="文件導覽" className="ref-sections">
              {(
                [
                  ["manual", "手冊", BookOpen],
                  ["verification", "驗證", ClipboardCheck],
                  ["credits", "素材", Images],
                ] as const
              ).map(([id, name, Icon]) => (
                <button
                  key={id}
                  data-document={id}
                  aria-current={(id === "credits" ? credit : kind === id) ? "page" : undefined}
                  onClick={() => changeDocument(id === "credits" ? license(scene) : id)}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
          )}
          <div className="ref-util">
            {current && !picture && !overlay && (
              <>
                <button
                  className="ref-search-key"
                  title="搜尋這份文件"
                  aria-label="搜尋這份文件"
                  aria-keyshortcuts="/"
                  onClick={() => menu(true)}
                >
                  <Search size={18} />
                </button>
                <button
                  onClick={typeSize}
                  title="調整字級"
                  aria-label={"調整字級" + " " + fontSizes[size] + "%"}
                  className="ref-type"
                >
                  <b>
                    A<span>a</span>
                  </b>
                  <small>{fontSizes[size]}%</small>
                </button>
              </>
            )}
            <button
              className="ref-close"
              onClick={onClose}
              ref={closeButton}
              title="關閉閱讀面板"
              aria-label="關閉閱讀面板"
            >
              <X size={20} />
            </button>
          </div>
        </header>
      )}
      <div className="ref-layout" hidden={!!picture} data-ready={!!current}>
        {overlay && <div className="ref-veil" aria-hidden="true" onClick={closeDrawer} />}
        <aside
          id="ref-directory"
          ref={toc}
          className="ref-tools"
          aria-label="章節目錄"
          hidden={!paneVisible}
        >
          {current && (
            <Directory
              article={current}
              chapter={chapter}
              choose={choose}
              marks={marks}
              markFilter={only}
              toggleFilter={() => filter(!only)}
              field={field}
              input={input}
              setInput={setInput}
              hits={hits}
              chosen={hit}
              visit={visit}
              switchDoc={changeDocument}
            />
          )}
        </aside>
        <div className="ref-reader" inert={overlay}>
          <div
            ref={body}
            className="ref-body"
            onClick={link}
            onScroll={refresh}
            tabIndex={0}
            onWheel={interrupt}
            onPointerDown={interrupt}
            onKeyDown={(e) => {
              if (
                ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(e.key)
              )
                interrupt();
            }}
          >
            {problem ? (
              <div className="ref-state" role="alert">
                <p>暫時無法載入這份文件。</p>
                <button onClick={() => retry((v) => v + 1)}>
                  <RotateCcw size={16} />
                  重新載入
                </button>
              </div>
            ) : current ? (
              <article className="ref-article" key={kind}>
                <header className="ref-cover">
                  <img src={coverFor(kind)} alt="" draggable={false} />
                  <div>
                    <span className="ref-edition">
                      HEXAMOTION <i />
                      {credit ? "CREDITS" : manual ? "HANDBOOK" : "TEST RECORD"}
                    </span>
                    <h1>
                      {manual && locale !== "en" ? (
                        <>
                          <span>{heading.slice(0, 4)}</span>
                          <span>{heading.slice(4)}</span>
                        </>
                      ) : (
                        heading
                      )}
                    </h1>
                  </div>
                </header>
                <div className="ref-prose">{current.contents}</div>
                <footer className="ref-end">
                  <button data-ref-top="" onClick={() => choose("")}>
                    <ChevronUp />
                    {"回到開頭"}
                  </button>
                  {manual ? (
                    <button onClick={() => changeDocument("verification")}>
                      驗證紀錄
                      <ChevronRight />
                    </button>
                  ) : (
                    <button onClick={() => changeDocument("manual")}>
                      系統手冊
                      <ChevronRight />
                    </button>
                  )}
                </footer>
              </article>
            ) : (
              <p className="ref-state" role="status">
                載入中…
              </p>
            )}
          </div>
          {current && (
            <footer className="ref-jog">
              {!memory && (
                <div className="ref-no-store" role="status">
                  此瀏覽器僅能暫時保留設定
                </div>
              )}
              {long && (
                <input
                  type="range"
                  min="0"
                  max="1000"
                  value={progress}
                  aria-label="閱讀進度"
                  aria-valuetext={Math.round(progress / 10) + "%"}
                  className="ref-tape"
                  style={{ "--read": progress / 10 + "%" } as CSSProperties}
                  onChange={(e) => {
                    if (body.current) {
                      interrupt();
                      body.current.scrollTop =
                        ((body.current.scrollHeight - body.current.clientHeight) *
                          Number(e.target.value)) /
                        1000;
                    }
                  }}
                />
              )}
              {compact && (
                <button
                  ref={menuButton}
                  className="ref-menu"
                  aria-controls="ref-directory"
                  aria-expanded={drawer}
                  title={credit ? "素材來源" : "章節目錄"}
                  aria-label={credit ? "素材來源" : "章節目錄"}
                  onClick={() => menu(false)}
                >
                  <List />
                  <span>{credit ? "素材" : "目錄"}</span>
                </button>
              )}
              {search && hits.length && compact ? (
                <>
                  <button className="ref-done" onClick={() => setInput("")}>
                    <X size={15} />
                    完成
                  </button>
                  <HitNav total={hits.length} chosen={hit} visit={visit} />
                </>
              ) : (
                <>
                  {!credit && (
                    <button
                      className="ref-pin"
                      onClick={mark}
                      aria-keyshortcuts="B"
                      title={pinned ? "移除書籤" : "加入書籤"}
                      aria-pressed={pinned}
                      aria-label={pinned ? "移除書籤" : "加入書籤"}
                    >
                      <Bookmark fill={pinned ? "currentColor" : "none"} />
                    </button>
                  )}
                  <div className="ref-page-label" title={active}>
                    {!credit && (
                      <b>
                        {step(index + 1)}
                        <span> / {step(total)}</span>
                      </b>
                    )}
                    <span>{active}</span>
                  </div>
                  {!credit ? (
                    <div className="ref-flip">
                      <button
                        title="上一章"
                        aria-label="上一章"
                        data-ref-go="previous"
                        disabled={index < 0}
                        onClick={() => turn(-1)}
                      >
                        <ChevronLeft />
                      </button>
                      <button
                        title="下一章"
                        aria-label="下一章"
                        data-ref-go="next"
                        disabled={index + 1 >= total}
                        onClick={() => turn(1)}
                      >
                        <ChevronRight />
                      </button>
                    </div>
                  ) : (
                    <a href={path} download aria-label="下載素材來源">
                      <Download size={16} />
                      TXT
                    </a>
                  )}
                </>
              )}
            </footer>
          )}
        </div>
      </div>
      {picture && (
        <PhotoLoupe {...picture} manual={manual} back={returnFromPicture} close={onClose} />
      )}
    </dialog>
  );
}
export default WorkspaceReference;
