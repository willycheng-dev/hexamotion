import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, useIsPresent } from "motion/react";
import * as m from "motion/react-m";
import { Glide } from "./v9/glide";
import { spring, tween } from "./v9/motion";
import {
  CircleStop,
  Check,
  ChevronDown,
  Moon,
  Sun,
  Warehouse,
  X,
  Settings2,
  Vibrate,
  PanelTopClose,
  Hand,
} from "lucide-react";
import { placePanel } from "../lib/flyout-placement";
import {
  displaySettings,
  pulse,
  setDisplay,
  subscribeDisplay,
  type Stage,
} from "../lib/render-profile";

export function useDisplay() {
  return useSyncExternalStore(subscribeDisplay, displaySettings, displaySettings);
}
function FlyPanel({
  title,
  name,
  id,
  ref,
  children,
}: {
  title: string;
  name: string;
  id: string;
  ref: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  // A closing panel is only a picture: out of the tab order and the hit test.
  const present = useIsPresent();
  return (
    <m.div
      role="dialog"
      aria-label={title}
      className={"console-fly " + name}
      ref={ref}
      tabIndex={-1}
      id={id}
      inert={!present}
      data-leaving={present ? undefined : ""}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: tween.leave }}
      transition={{ ...spring.responsive, opacity: tween.micro }}
    >
      {children}
    </m.div>
  );
}
/** Non-modal instrument flyout. Scene input and the emergency stop stay reachable. */
export function Flyout({
  trigger,
  title,
  label,
  children,
  name = "",
  className = "",
  placement = "auto",
  disabled = false,
  onOpen,
}: {
  trigger: ReactNode;
  title: string;
  label?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  name?: string;
  className?: string;
  placement?: "auto" | "start" | "end";
  disabled?: boolean;
  onOpen?: (v: boolean) => void;
}) {
  const [shown, show] = useState(false);
  const id = useId();
  const [emergency, setEmergency] = useState<HTMLButtonElement | null>(null);
  const source = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const openRef = useRef(onOpen);
  openRef.current = onOpen;
  function close(restore = true) {
    show(false);
    if (restore) source.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    const box = panel.current,
      anchor = source.current;
    if (!box || !anchor || !shown) return;
    openRef.current?.(true);
    function place() {
      const rect = anchor!.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        show(false);
        return;
      }
      const h = visualViewport?.height || innerHeight,
        w = visualViewport?.width || innerWidth;
      const top = visualViewport?.offsetTop || 0,
        left = visualViewport?.offsetLeft || 0;
      const gap = 8;
      const width = box!.offsetWidth;
      const start =
        placement === "start"
          ? rect.left
          : placement === "end"
            ? rect.right - width
            : rect.left + (rect.width - width) / 2;
      const above = rect.top - top - gap * 2,
        below = h + top - rect.bottom - gap * 2;
      const canFit = Math.max(above, below);
      const fitHeight = box!.scrollHeight + 2;
      const height = Math.min(h - 2 * gap, canFit >= fitHeight ? canFit : h - 2 * gap);
      box!.style.maxHeight = height + "px";
      const down = below >= box!.offsetHeight || below >= above;
      const y =
        canFit < box!.offsetHeight
          ? top + (h - box!.offsetHeight) * 0.5
          : down
            ? rect.bottom + gap
            : rect.top - gap - box!.offsetHeight;
      const stop =
        anchor!
          .closest("dialog[open]")
          ?.querySelector<HTMLButtonElement>(".estop,.sheet-stop,.capture-stop") ??
        Array.from(
          document.querySelectorAll<HTMLButtonElement>(
            ".station-workspace:not([hidden]) :is(.estop, .m-stop,.focus-stop)",
          ),
        ).find(
          (el) =>
            !el.closest("[inert]") &&
            el.offsetWidth &&
            el.getBoundingClientRect().top >= 0 &&
            el.getBoundingClientRect().top < innerHeight,
        );
      // Use the final layout box, not a transformed frame in the open animation.
      const p = placePanel(
        { x: start, y, width, height: box!.offsetHeight },
        { left: left + gap, top: top + gap, right: left + w - gap, bottom: top + h - gap },
        stop?.getBoundingClientRect(),
      );
      box!.style.left = p.x + "px";
      box!.style.top = p.y + "px";
      setEmergency(p.mirror && stop ? stop : null);
      box!.style.transformOrigin = down ? "center top" : "center bottom";
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    observer.observe(anchor);
    const outside = (e: Event) => {
      const el = e.target as Node;
      if (box.contains(el) || anchor.contains(el)) return;
      show(false);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        e.preventDefault();
        show(false);
        anchor.focus({ preventScroll: true });
      }
    };
    const remove = () => show(false);
    window.addEventListener("keydown", keys, true);
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside, true);
    window.addEventListener("popstate", remove);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    box.focus({ preventScroll: true });
    return () => {
      openRef.current?.(false);
      observer.disconnect();
      window.removeEventListener("keydown", keys, true);
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside, true);
      window.removeEventListener("popstate", remove);
      document.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [shown, placement]);
  useEffect(() => {
    if (disabled) show(false);
  }, [disabled]);
  return (
    <>
      <button
        className={className}
        ref={source}
        title={label ?? title}
        aria-label={label ?? title}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-controls={shown ? id : undefined}
        aria-expanded={shown}
        onClick={() => {
          pulse();
          show((v) => !v);
        }}
      >
        {trigger}
      </button>
      {createPortal(
        <AnimatePresence>
          {shown && (
            <FlyPanel key="panel" title={title} name={name} ref={panel} id={id}>
              <header>
                <strong>{title}</strong>
                {emergency && (
                  <button
                    type="button"
                    className="fly-stop"
                    aria-label="緊急停止"
                    onClick={() => {
                      if (
                        !emergency.classList.contains("engaged") &&
                        emergency.getAttribute("aria-pressed") !== "true"
                      )
                        emergency.click();
                      close(false);
                    }}
                  >
                    <CircleStop size={16} />
                    急停
                  </button>
                )}
                <button type="button" aria-label="關閉" onClick={() => close()}>
                  <X size={17} />
                </button>
              </header>
              <div className="fly-body">
                {typeof children === "function" ? children(() => close()) : children}
              </div>
            </FlyPanel>
          )}
        </AnimatePresence>,
        source.current?.closest("dialog[open]") || document.fullscreenElement || document.body,
      )}
    </>
  );
}

export const looks = [
  { id: "midnight", name: "深夜攝影棚", tag: "Midnight", file: "hero" },
  { id: "inspection", name: "精密實驗室", tag: "Lab", file: "lab" },
  { id: "hangar", name: "工業機庫", tag: "Hangar", file: "baylow" },
] as const;
export const qualityLevels = [
  ["auto", "自動"],
  ["economy", "輕量"],
  ["standard", "標準"],
  ["high", "精細"],
] as const;
export function LightControls() {
  const { stage, quality, haptics, autoHide } = useDisplay();
  const lastDark = useRef<Stage>("midnight");
  useLayoutEffect(() => {
    if (stage !== "inspection") lastDark.current = stage;
  }, [stage]);
  const quick: Stage = stage === "inspection" ? lastDark.current : "inspection";
  const lightLabel =
    quick === "hangar"
      ? "切換至工業機庫"
      : quick === "midnight"
        ? "切換至深色攝影棚"
        : "切換至淺色工程檢視";
  const Icon = stage === "midnight" ? Sun : stage === "inspection" ? Moon : Warehouse;
  return (
    <div className="light-controls">
      <button
        type="button"
        className="station-light"
        aria-label={lightLabel}
        title={lightLabel}
        onClick={() => {
          setDisplay({ stage: quick });
          pulse();
        }}
      >
        <Icon size={18} />
      </button>
      <Flyout
        placement="end"
        title="顯示與操作"
        label="攝影棚與畫質"
        className="station-preferences"
        name="lookbook"
        trigger={
          <>
            <span>{looks.find((v) => v.id === stage)?.name}</span>
            <ChevronDown size={14} />
            <Settings2 className="mini" size={17} />
          </>
        }
      >
        <div className="console-caption">機構展示環境</div>
        <div className="looks">
          {looks.map((v) => (
            <button
              type="button"
              key={v.id}
              data-look={v.id}
              aria-pressed={stage === v.id}
              onClick={() => {
                setDisplay({ stage: v.id });
                pulse();
              }}
            >
              <img
                src={import.meta.env.BASE_URL + "stage/" + v.file + ".jpg"}
                alt=""
                width="144"
                height="94"
              />
              <b>{v.name}</b>
              {stage === v.id && (
                <i>
                  <Check size={13} strokeWidth={3} />
                </i>
              )}
            </button>
          ))}
        </div>
        <div className="console-caption">渲染品質</div>
        <div className="sensor-switch">
          {qualityLevels.map(([q, s]) => (
            <button
              key={q}
              type="button"
              onClick={() => setDisplay({ quality: q })}
              data-quality={q}
              aria-pressed={quality === q}
            >
              {s}
            </button>
          ))}
          <Glide />
        </div>
        <p className="console-note">
          {quality === "auto"
            ? "依畫面更新速度調整解析度、陰影與反射。"
            : "僅調整畫面細節，物理解算頻率不變。"}
        </p>
        <button
          type="button"
          className="console-option"
          role="switch"
          aria-checked={autoHide}
          onClick={() => setDisplay({ autoHide: !autoHide })}
        >
          <PanelTopClose size={17} />
          沉浸時自動收起工具
          <span />
        </button>
        {typeof navigator.vibrate === "function" && (
          <button
            type="button"
            className="console-option"
            role="switch"
            aria-checked={haptics}
            onClick={() => {
              setDisplay({ haptics: !haptics });
              pulse();
            }}
          >
            <Vibrate size={18} />
            觸覺回饋
            <span />
          </button>
        )}
        <p className="hold-instruction">
          <Hand size={17} aria-hidden="true" />
          按住工具圖示，滑動看名稱。放開只會收起提示。
        </p>
      </Flyout>
    </div>
  );
}
