import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, Info, X, type LucideIcon } from "lucide-react";
import { pulse } from "../lib/render-profile";
import { Brake, type Bench } from "./bench";
import { Flyout } from "./console-elements";

export type LabPane<T extends string> = readonly [T, string, LucideIcon];
export function LabTabs<T extends string>({
  name,
  value,
  items,
  change,
  className = "",
}: {
  name: string;
  value: T;
  items: readonly LabPane<T>[];
  change: (v: T) => void;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  function move(e: KeyboardEvent) {
    const j = items.findIndex(([k]) => k === value);
    const to = (
      {
        Home: 0,
        End: items.length - 1,
        ArrowRight: (j + 1) % items.length,
        ArrowLeft: (j + items.length - 1) % items.length,
      } as Record<string, number>
    )[e.key];
    if (to == null) return;
    e.preventDefault();
    e.stopPropagation();
    change(items[to][0]);
    ref.current?.querySelectorAll("button")[to]?.focus();
  }
  return (
    <nav className={"lab-nav " + className} aria-label={name} ref={ref} onKeyDown={move}>
      {items.map(([key, title, Icon]) => (
        <button
          key={key}
          data-tab={key}
          aria-pressed={key === value}
          aria-label={title}
          title={title}
          onClick={() => {
            if (key !== value) {
              change(key);
              pulse(6);
            }
          }}
        >
          <Icon size={17} />
          <span>{title}</span>
        </button>
      ))}
    </nav>
  );
}

export function LabWindow({
  name,
  icon: Icon,
  title,
  code,
  b,
  close,
  children,
  nav,
  back,
}: {
  name: string;
  icon: LucideIcon;
  title: string;
  code: string;
  b: Bench;
  close: () => void;
  children: ReactNode;
  nav?: ReactNode;
  back?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const outside = useRef(false);
  const onStop = useRef(() => {});
  onStop.current = () => {
    b.sim.stop();
    b.refresh();
    pulse(24);
  };
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const origin = document.activeElement;
    el.showModal();
    heading.current?.focus({ preventScroll: true });
    // Keyboard users can still apply the brake. Editing a name or a command
    // must not be interpreted as a global shortcut.
    function keys(e: globalThis.KeyboardEvent) {
      if (
        !e.defaultPrevented &&
        !e.metaKey &&
        !e.altKey &&
        !e.ctrlKey &&
        e.key.toLowerCase() === "e" &&
        !(e.target as Element)?.closest?.("input,textarea,[contenteditable=true]")
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) onStop.current();
      }
    }
    function viewport() {
      const v = window.visualViewport;
      if (v && v.scale === 1) {
        el!.style.setProperty("--lab-vh", v.height + "px");
        el!.style.setProperty("--lab-y", v.offsetTop + "px");
      } else {
        el!.style.removeProperty("--lab-vh");
        el!.style.removeProperty("--lab-y");
      }
    }
    viewport();
    window.visualViewport?.addEventListener("resize", viewport);
    window.visualViewport?.addEventListener("scroll", viewport);
    el.addEventListener("keydown", keys);
    return () => {
      window.visualViewport?.removeEventListener("resize", viewport);
      window.visualViewport?.removeEventListener("scroll", viewport);
      el.removeEventListener("keydown", keys);
      el.close();
      if (origin instanceof HTMLElement && origin.isConnected && origin.offsetWidth)
        origin.focus({ preventScroll: true });
      else
        document
          .querySelector<HTMLButtonElement>(".station-lab:not([hidden]) .bench-aux")
          ?.focus({ preventScroll: true });
    };
  }, []);
  const clickedOutside = (x: number, y: number) => {
    const rect = ref.current!.getBoundingClientRect();
    return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
  };
  function dismiss() {
    pulse(6);
    close();
  }
  return (
    <dialog
      ref={ref}
      className="ee-dialog"
      data-window={name}
      aria-labelledby={id}
      onPointerDown={(e) => {
        outside.current = e.target === ref.current && clickedOutside(e.clientX, e.clientY);
      }}
      onClick={(e) => {
        if (outside.current && e.target === ref.current && clickedOutside(e.clientX, e.clientY))
          dismiss();
        outside.current = false;
      }}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <header className="lab-crown">
        {back && (
          <button className="lab-dismiss" title="返回" aria-label="返回" onClick={back}>
            <ArrowLeft size={17} />
          </button>
        )}
        <Icon className="lab-logo" size={21} />
        <h2 id={id} tabIndex={-1} ref={heading}>
          {title}
        </h2>
        <span>{code}</span>
        <div className="lab-controls">
          <Brake b={b} />
          <button
            className="lab-dismiss"
            data-dismiss={name}
            aria-label="關閉"
            title="關閉"
            onClick={dismiss}
          >
            <X size={19} />
          </button>
        </div>
      </header>
      {nav}
      <div className="lab-surface">{children}</div>
    </dialog>
  );
}

export function LabInfo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Flyout
      title={title}
      name="hx-fly lab-info-panel"
      className="lab-info"
      trigger={<Info size={16} />}
    >
      <div className="lab-info-text">{children}</div>
    </Flyout>
  );
}
export function LabTitle({
  label,
  title,
  children,
  icon: Icon,
}: {
  label?: string;
  title: string;
  children?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="lab-title">
      {Icon && <Icon size={16} />}
      <h3>{title}</h3>
      {label && <small>{label}</small>}
      {children}
    </div>
  );
}
export function LabLink({
  label,
  detail,
  icon: Icon,
  onClick,
  id,
  disabled,
}: {
  label: string;
  detail?: string;
  icon: LucideIcon;
  onClick: () => void;
  id: string;
  disabled?: boolean;
}) {
  return (
    <button data-link={id} className="lab-link" disabled={disabled} onClick={onClick}>
      <Icon size={19} />
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={15} />
    </button>
  );
}
