import { useDragCapture } from "./drag-capture";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Minus,
  Monitor,
  Plus,
  Scan,
  Smartphone,
  X,
} from "lucide-react";
import { pulse, quietMotion } from "../lib/render-profile";

type Point = { x: number; y: number };
type View = Point & { z: number };
const fit: View = { x: 0, y: 0, z: 1 };
const clamp = (v: number, max: number) => Math.min(max, Math.max(-max, v));
const span = (a: Point, b?: Point) => (b ? Math.max(0.01, Math.hypot(a.x - b.x, a.y - b.y)) : 1);
const middle = (a: Point, b?: Point) => (b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a);

export type ArticlePicture = { src: string; phone?: string; alt: string };
const narrowImage = "(orientation:portrait) and (max-width:640px)";
const number = (n: number) => String(n).padStart(2, "0");
type PhotoProps = {
  images: ArticlePicture[];
  initial: number;
  manual: boolean;
  back: (source?: number) => void;
  close: () => void;
};
export function PhotoLoupe({ images, initial, manual, back, close }: PhotoProps) {
  const [index, select] = useState(initial);
  const [phone, choose] = useState(() => matchMedia(narrowImage).matches);
  const current = images[index],
    many = images.length > 1;
  const handheld = phone && !!current.phone;
  const src = handheld ? current.phone! : current.src,
    alt = current.alt;
  const switchLabel = handheld ? "查看桌面插圖" : "查看手機插圖";
  const returnLabel = manual ? "返回手冊" : "返回紀錄";
  const tray = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const direction = useRef(0),
    slip = useRef(0),
    canFlip = useRef(false);
  const screen = useRef<HTMLDivElement>(null),
    img = useRef<HTMLImageElement>(null);
  const [view, redraw] = useState(fit);
  const latest = useRef(fit),
    points = useRef(new Map<number, Point>());
  const base = useRef<{ at: Point; gap: number; view: View } | null>(null);
  const lastTap = useRef<{ time: number; point: Point } | null>(null);
  const dragged = useRef(false);
  const [problem, fail] = useState(false);
  function resetView() {
    latest.current = fit;
    redraw(fit);
    lastTap.current = null;
    slip.current = 0;
    canFlip.current = false;
    points.current.clear();
    base.current = null;
    fail(false);
    if (track.current) track.current.style.transform = "";
  }
  useEffect(() => {
    const narrow = matchMedia(narrowImage);
    const orient = () => {
      resetView();
      direction.current = 0;
      choose(narrow.matches);
    };
    narrow.addEventListener("change", orient);
    return () => narrow.removeEventListener("change", orient);
  }, []);
  function changeDevice() {
    resetView();
    direction.current = 0;
    choose(!phone);
    pulse(6);
  }
  function go(next: number) {
    if (next === index || next < 0 || next >= images.length) return;
    direction.current = Math.sign(next - index);
    resetView();
    select(next);
    pulse(5);
  }
  useLayoutEffect(() => {
    const strip = tray.current,
      thumb = strip?.querySelector<HTMLElement>("[aria-current]");
    function reveal(animate: boolean) {
      if (!strip || !thumb || !strip.clientHeight) return;
      const a = strip.getBoundingClientRect(),
        b = thumb.getBoundingClientRect();
      if (
        b.left < a.left ||
        b.right > a.left + strip.clientWidth ||
        b.top < a.top ||
        b.bottom > a.top + strip.clientHeight
      ) {
        strip.scrollTo({
          left: strip.scrollLeft + b.left - a.left - (strip.clientWidth - b.width) / 2,
          top: strip.scrollTop + b.top - a.top - (strip.clientHeight - b.height) / 2,
          behavior: animate && !quietMotion() ? "smooth" : "instant",
        });
      }
    }
    reveal(!!direction.current);
    const el = track.current;
    if (!el) return;
    el.style.transform = "";
    if (direction.current && !quietMotion()) {
      el.animate(
        [
          { transform: "translate3d(" + direction.current * 28 + "px,0,0)", opacity: 0.54 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 205, easing: "cubic-bezier(.22,.78,.23,1)" },
      );
    }
    if (!strip) return;
    let w = strip.clientWidth,
      h = strip.clientHeight;
    const reflow = new ResizeObserver(() => {
      if (w === strip.clientWidth && h === strip.clientHeight) return;
      w = strip.clientWidth;
      h = strip.clientHeight;
      reveal(false);
    });
    reflow.observe(strip);
    return () => reflow.disconnect();
  }, [index, handheld]);
  const apply = (next: View) => {
    const el = screen.current,
      image = img.current;
    if (!el || !image || !image.naturalWidth) return;
    const z = Math.max(1, Math.min(8, next.z));
    const cover = Math.min(
      el.clientWidth / image.naturalWidth,
      el.clientHeight / image.naturalHeight,
    );
    const x = clamp(next.x, Math.max(0, (image.naturalWidth * cover * z - el.clientWidth) * 0.5));
    const y = clamp(next.y, Math.max(0, (image.naturalHeight * cover * z - el.clientHeight) * 0.5));
    latest.current = { z, x, y };
    redraw(latest.current);
  };
  function zoom(z: number, at: Point = { x: 0, y: 0 }, to: Point = at, old: View = latest.current) {
    z = Math.min(8, Math.max(1, z));
    apply({ z, x: to.x - ((at.x - old.x) * z) / old.z, y: to.y - ((at.y - old.y) * z) / old.z });
  }
  function locate(e: Point) {
    const b = screen.current!.getBoundingClientRect();
    return { x: e.x - b.left - b.width * 0.5, y: e.y - b.top - b.height * 0.5 };
  }
  useEffect(() => {
    const el = screen.current!;
    const observer = new ResizeObserver(() => apply(latest.current));
    observer.observe(el);
    function scroll(e: WheelEvent) {
      e.preventDefault();
      zoom(latest.current.z * Math.exp(clamp(-e.deltaY * 0.002, 0.48)), locate(e));
    }
    el.addEventListener("wheel", scroll, { passive: false });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", scroll);
    };
  }, []);
  function rebase() {
    const [a, b] = points.current.values();
    base.current = a ? { at: middle(a, b), gap: span(a, b), view: latest.current } : null;
  }
  const local = (e: PointerEvent) => locate({ x: e.clientX, y: e.clientY });
  const drag = useDragCapture(() => {
    lastTap.current = null;
    slip.current = 0;
    canFlip.current = false;
    points.current.clear();
    base.current = null;
    if (track.current) track.current.style.transform = "";
  });
  function down(e: PointerEvent<HTMLDivElement>) {
    if (points.current.size >= 2 || e.button) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    drag.start(e);
    if (!points.current.size) {
      dragged.current = false;
      canFlip.current = many && latest.current.z <= 1.001;
    } else {
      canFlip.current = false;
      slip.current = 0;
      if (track.current) track.current.style.transform = "";
      dragged.current = true;
    }
    points.current.set(e.pointerId, local(e));
    rebase();
  }
  function move(e: PointerEvent) {
    const start = base.current;
    if (!start || !points.current.has(e.pointerId)) return;
    points.current.set(e.pointerId, local(e));
    const [a, b] = points.current.values();
    if (!dragged.current && span(a, start.at) < 4) return;
    dragged.current = true;
    if (canFlip.current && !b) {
      const dx = a.x - start.at.x,
        dy = a.y - start.at.y;
      const edge = dx > 0 ? index === 0 : index + 1 === images.length;
      slip.current = Math.abs(dx) > Math.abs(dy) * 1.3 ? dx : 0;
      if (track.current && !quietMotion()) {
        track.current.style.transform =
          "translateX(" + clamp(slip.current * (edge ? 0.12 : 0.385), 92) + "px)";
      }
    } else zoom((start.view.z * span(a, b)) / start.gap, start.at, middle(a, b), start.view);
  }
  function end(e: PointerEvent) {
    if (drag.finish(e)) move(e);
    if (!points.current.delete(e.pointerId)) return;
    if (e.type === "pointerup" && !dragged.current) {
      const point = local(e),
        time = performance.now(),
        tap = lastTap.current;
      if (tap && time - tap.time < 365 && span(point, tap.point) < 30) {
        zoom(latest.current.z > 1 ? 1 : 2.5, point);
        lastTap.current = null;
      } else lastTap.current = { time, point };
    } else lastTap.current = null;
    if (canFlip.current && track.current) {
      const el = track.current,
        dist = slip.current;
      const next = index - Math.sign(dist);
      const threshold = Math.min(82, Math.max(38, e.currentTarget.clientWidth * 0.109));
      const old = el.style.transform;
      el.style.transform = "";
      slip.current = 0;
      canFlip.current = false;
      if (e.type === "pointerup" && Math.abs(dist) > threshold && next >= 0 && next < images.length)
        go(next);
      else if (old && !quietMotion())
        el.animate([{ transform: old }, { transform: "none" }], {
          duration: 160,
          easing: "ease-out",
        });
    }
    rebase();
  }
  return (
    <div
      className="ref-image-view"
      data-multiple={many}
      data-plate={handheld ? "phone" : "wide"}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing)
          return;
        const k = e.key;
        if (k === "+" || k === "=") zoom(view.z * 1.45);
        else if (k === "-") zoom(view.z / 1.45);
        else if (k === "0") zoom(1);
        else if (current.phone && k.toLowerCase() === "d") changeDevice();
        else if (many && (k === "PageDown" || (k === "ArrowRight" && view.z <= 1.001)))
          go(index + 1);
        else if (many && (k === "PageUp" || (k === "ArrowLeft" && view.z <= 1.001))) go(index - 1);
        else if (many && k === "Home") go(0);
        else if (many && k === "End") go(images.length - 1);
        else if (k === "ArrowUp") apply({ ...view, y: view.y + 48 });
        else if (k === "ArrowDown") apply({ ...view, y: view.y - 48 });
        else if (k === "ArrowLeft") apply({ ...view, x: view.x + 48 });
        else if (k === "ArrowRight") apply({ ...view, x: view.x - 48 });
        else return;
        e.preventDefault();
      }}
    >
      <header className="ref-header ref-photo-head">
        <button
          onClick={() => back()}
          className="ref-return"
          title={returnLabel}
          aria-label={returnLabel}
          data-ref-return=""
          autoFocus
        >
          <ArrowLeft size={17} />
          <span>{returnLabel}</span>
        </button>
        {many ? (
          <nav className="ref-photo-step" aria-label="插圖導覽">
            <button
              data-ref-step="prev"
              title="上一張"
              aria-label="上一張"
              aria-keyshortcuts="PageUp"
              aria-disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft />
            </button>
            <output aria-live="polite">
              <b>{number(index + 1)}</b>
              <i>/</i>
              {number(images.length)}
            </output>
            <button
              data-ref-step="next"
              title="下一張"
              aria-label="下一張"
              aria-keyshortcuts="PageDown"
              aria-disabled={index === images.length - 1}
              onClick={() => go(index + 1)}
            >
              <ChevronRight />
            </button>
          </nav>
        ) : (
          <span className="ref-gesture-note">雙擊放大，雙指縮放，拖動平移</span>
        )}
        <div className="ref-util">
          <button
            className="ref-close"
            onClick={close}
            title="關閉閱讀面板"
            aria-label="關閉閱讀面板"
          >
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="ref-zoom-tools">
        <button
          title="縮小"
          aria-label="縮小"
          data-zoom="out"
          disabled={view.z <= 1.001 || problem}
          onClick={() => zoom(view.z / 1.45)}
        >
          <Minus />
        </button>
        <output>{Math.round(view.z * 100)}%</output>
        <button
          title="放大"
          aria-label="放大"
          data-zoom="in"
          disabled={view.z >= 7.999 || problem}
          onClick={() => zoom(view.z * 1.45)}
        >
          <Plus />
        </button>
        <button title="符合視窗" aria-label="符合視窗" data-zoom="fit" onClick={() => zoom(1)}>
          <Scan />
        </button>
        {current.phone && (
          <button
            data-ref-device=""
            onClick={changeDevice}
            title={switchLabel}
            aria-label={switchLabel}
            aria-keyshortcuts="D"
          >
            {handheld ? <Monitor size={18} /> : <Smartphone size={18} />}
            <span>{switchLabel}</span>
          </button>
        )}
        {many && (
          <button
            className="ref-source-image"
            data-ref-source=""
            onClick={() => back(index)}
            title="在手冊中查看"
            aria-label="在手冊中查看"
          >
            <BookOpen size={18} />
            <span>在手冊中查看</span>
          </button>
        )}
      </div>
      <div
        ref={screen}
        tabIndex={0}
        role="group"
        aria-label={many ? "左右滑動換圖，雙擊放大，雙指縮放" : "雙擊放大，雙指縮放，拖動平移"}
        data-zoom-level={view.z}
        data-photo-index={index}
        className="ref-darkroom"
        data-fitted={view.z <= 1.001}
        onPointerDown={down}
        onPointerMove={drag.track(move)}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        <div ref={track} className="ref-light-track">
          <img
            ref={img}
            alt={alt}
            key={src}
            src={src}
            onError={() => fail(true)}
            draggable={false}
            style={{
              transform: "translate3d(" + view.x + "px," + view.y + "px,0) scale(" + view.z + ")",
            }}
          />
        </div>
        {problem && <p role="alert">無法載入圖片</p>}
      </div>
      <div className="ref-photo-note">
        <span>{alt}</span>
        {many && <span className="ref-photo-hint">左右滑動換圖，雙擊放大，雙指縮放</span>}
      </div>
      {many && (
        <nav className="ref-contact-list" aria-label="手冊插圖" ref={tray}>
          {images.map(({ src, phone, alt }, i) => (
            <button
              type="button"
              key={i}
              data-ref-thumb={i}
              aria-label={number(i + 1) + " · " + alt}
              aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)}
            >
              <img
                src={handheld && phone ? phone : src}
                alt=""
                draggable={false}
                decoding="async"
                loading="lazy"
              />
              <b>{number(i + 1)}</b>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
