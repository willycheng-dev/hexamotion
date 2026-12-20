import { useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import { ArrowUp, Check, CloudRain, Hand, MoonStar, Sun, Sunset } from "lucide-react";
import { pulse } from "../lib/render-profile";
import type { WorldId } from "../lib/worlds/types";

type Choice = { camera: number; variant: number };
type Press = { x: number; y: number; id: number; sliding: boolean; variant: number };
const raceSky = [Sun, CloudRain, Sunset, MoonStar];
export const viewFrame = (id: WorldId, camera: number, variant: number) =>
  import.meta.env.BASE_URL +
  "worlds/views/" +
  id +
  "-" +
  camera +
  (variant ? "-v" + variant : "") +
  ".webp";

export function TakePicker({
  id,
  camera,
  variant,
  views,
  options,
  note,
  commit,
}: {
  id: WorldId;
  camera: number;
  variant: number;
  views: readonly string[];
  options: readonly string[];
  note: string;
  commit: (camera: number, variant: number) => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const press = useRef<Press | null>(null);
  const suppress = useRef(false);
  const [hover, display] = useState<Choice | null>(null);
  const [dragging, drag] = useState(false);
  const [outside, leave] = useState(false);
  const option = hover?.variant ?? variant,
    scene = hover?.camera ?? camera;
  const keyChoice = useRef<number | null>(null);
  const idle = () => {
    press.current = null;
    keyChoice.current = null;
    display(null);
    drag(false);
    leave(false);
  };
  function begin(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (!e.isPrimary || e.button !== 0) return;
    keyChoice.current = null;
    suppress.current = false;
    press.current = { x: e.clientX, y: e.clientY, id: e.pointerId, sliding: false, variant: i };
    e.currentTarget.setPointerCapture(e.pointerId);
    display({ camera, variant: i });
    leave(false);
  }
  // Capture belongs to the original option. Compute the release target from
  // panel coordinates so a finger can cross the small gaps between pictures.
  function seek(e: PointerEvent<HTMLButtonElement>, hold: Press): Choice | null {
    const board = sheet.current!;
    const tiles = board.querySelectorAll<HTMLButtonElement>("[data-shot]");
    const row = board.querySelector<HTMLElement>(".take-options")!;
    const rect = row.getBoundingClientRect(),
      top = board.getBoundingClientRect().top;
    const { clientX: x, clientY: y } = e;
    const grid = board.getBoundingClientRect();
    if (x < grid.left - 6 || x > grid.right + 6 || y > rect.bottom + 11 || y < top - 8) return null;
    if (y >= rect.top - 5) {
      if (x < rect.left - 6 || x > rect.right + 6) return null;
      const buttons = row.querySelectorAll("button");
      const index = nearestButton(buttons, x, y);
      hold.variant = index;
      return { camera, variant: index };
    }
    return { camera: nearestButton(tiles, x, y), variant: hold.variant };
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const hold = press.current;
    if (!hold || hold.id !== e.pointerId) return;
    if (!hold.sliding && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 6) return;
    if (!hold.sliding) {
      hold.sliding = true;
      drag(true);
    }
    const go = seek(e, hold);
    leave(!go);
    if (go?.camera !== hover?.camera || go?.variant !== hover?.variant) {
      display(go);
      if (go) pulse(6);
    }
  }
  function finish(e: PointerEvent<HTMLButtonElement>, lost = false) {
    const hold = press.current;
    if (!hold || hold.id !== e.pointerId) return;
    if (hold.sliding || lost) {
      suppress.current = true;
      const go = lost ? null : seek(e, hold);
      idle();
      if (go) commit(go.camera, go.variant);
    } else press.current = null;
  }
  function keys(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const other =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? options.length - 1
          : e.key === "ArrowUp"
            ? i
            : (i + options.length + (e.key === "ArrowLeft" ? -1 : 1)) % options.length;
    keyChoice.current = other;
    display({ camera, variant: other });
    const sel =
      e.key === "ArrowUp"
        ? '[data-shot="' + camera + '"]'
        : '[data-variant-choice="' + other + '"]';
    sheet.current?.querySelector<HTMLButtonElement>(sel)?.focus();
  }
  function lensKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const sheetNode = sheet.current!;
    const buttons = sheetNode.querySelectorAll<HTMLButtonElement>("[data-shot]");
    const across = Math.abs(buttons[0].offsetTop - buttons[2].offsetTop) < 10 ? 4 : 2;
    const step =
      e.key === "ArrowLeft"
        ? -1
        : e.key === "ArrowDown"
          ? across
          : e.key === "ArrowUp"
            ? -across
            : 1;
    if (e.key === "ArrowDown" && i + step >= 4) {
      sheetNode
        .querySelector<HTMLButtonElement>(
          '[data-variant-choice="' + (keyChoice.current ?? variant) + '"]',
        )
        ?.focus();
      return;
    }
    const next = e.key === "Home" ? 0 : e.key === "End" ? 3 : (i + step + 4) % 4;
    display({ camera: next, variant: keyChoice.current ?? variant });
    buttons[next].focus();
  }
  return (
    <div
      ref={sheet}
      className="take-board"
      data-theme={id}
      data-dragging={dragging}
      data-outside={outside}
      data-look={option}
      data-view={scene}
      onBlur={(e) => {
        if (!press.current && !e.currentTarget.contains(e.relatedTarget as Node | null)) idle();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && !press.current && keyChoice.current === null)
          display(null);
      }}
    >
      <div className="take-contact" role="group" aria-label="攝影機位">
        {views.map((name, i) => (
          <button
            key={i}
            type="button"
            className="shot-tile"
            data-shot={i}
            aria-pressed={i === camera}
            data-hot={i === scene}
            onKeyDown={(e) => lensKey(e, i)}
            aria-label={name + " · " + options[option]}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse" && !press.current && keyChoice.current === null)
                display({ camera: i, variant });
            }}
            onFocus={(e) => {
              if (e.currentTarget.matches(":focus-visible"))
                display({ camera: i, variant: keyChoice.current ?? variant });
            }}
            onClick={(e) => commit(i, e.detail ? variant : (keyChoice.current ?? option))}
          >
            <div className="take-stills" aria-hidden>
              {options.map((_, j) => (
                <img
                  key={j}
                  data-lit={j === option}
                  width={384}
                  height={230}
                  src={viewFrame(id, i, j)}
                  alt=""
                  draggable={false}
                />
              ))}
            </div>
            <span>{name}</span>
            {i === scene && (
              <i>
                {i === camera && option === variant ? (
                  <Check size={15} strokeWidth={3} />
                ) : (
                  <ArrowUp size={15} />
                )}
              </i>
            )}
          </button>
        ))}
      </div>
      <div
        className="take-options sensor-switch"
        role="group"
        aria-label="場景效果"
        data-count={options.length}
      >
        {options.map((name, i) => {
          const Weather = id === "driving" ? raceSky[i] : null;
          return (
            <button
              key={i}
              type="button"
              data-variant-choice={i}
              aria-pressed={i === variant}
              data-hot={i === option}
              onKeyDown={(e) => keys(e, i)}
              onFocus={(e) => {
                if (e.currentTarget.matches(":focus-visible")) {
                  keyChoice.current = i;
                  display({ camera, variant: i });
                }
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse" && !press.current) {
                  keyChoice.current = null;
                  display({ camera, variant: i });
                }
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "mouse" && !press.current && keyChoice.current === null)
                  display(null);
              }}
              onPointerDown={(e) => begin(e, i)}
              onPointerMove={move}
              onPointerCancel={(e) => finish(e, true)}
              onLostPointerCapture={(e) => finish(e, true)}
              onPointerUp={(e) => finish(e)}
              onClick={(e) => {
                if (e.detail && suppress.current) {
                  suppress.current = false;
                  return;
                }
                commit(camera, i);
              }}
            >
              {Weather ? <Weather size={16} /> : i === option ? <Check size={14} /> : null}
              {name}
            </button>
          );
        })}
      </div>
      <div className="take-caption">
        <div className="take-sweep" aria-live="polite">
          <Hand size={15} />
          {outside
            ? "放開取消"
            : dragging
              ? options[option] + " · " + views[scene] + "  · " + "放開套用"
              : "滑動效果預覽，上滑選鏡位"}
        </div>
        <p className="console-note">{note}</p>
      </div>
    </div>
  );
}

function nearestButton(nodes: NodeListOf<HTMLButtonElement>, x: number, y: number) {
  let index = 0,
    dist = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const r = nodes[i].getBoundingClientRect();
    const d = (r.left + r.width / 2 - x) ** 2 + (r.top + r.height / 2 - y) ** 2;
    if (d < dist) {
      index = i;
      dist = d;
    }
  }
  return index;
}
