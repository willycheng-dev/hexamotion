import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Plane,
  Car,
  Ship,
  Waves,
  Move3d,
  Orbit,
  Focus,
  TrainFront,
  Clapperboard,
  Camera,
  Footprints,
  Drill,
  AudioWaveform,
  ScanLine,
  X,
} from "lucide-react";
import { useSheetPull } from "./direct-motion";
export { ScenarioCards, Catalog } from "./scene-library";
export const icons = {
  manual: Move3d,
  flight: Plane,
  driving: Car,
  marine: Ship,
  seismic: Waves,
  optics: Focus,
  docking: Orbit,
  rail: TrainFront,
  cinema: Clapperboard,
  camera: Camera,
  balance: Footprints,
  machining: Drill,
  vibration: AudioWaveform,
  photonics: ScanLine,
};
export function Modal({
  title,
  kicker,
  close,
  children,
  wide = false,
  panel,
  navigation,
  quickStop,
}: {
  title: string;
  kicker: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  panel?: "tools" | "leg" | "telemetry" | "help";
  navigation?: ReactNode;
  quickStop?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const viewport = window.visualViewport;
    function fitKeyboard() {
      if (!viewport || viewport.scale !== 1) return;
      el.style.setProperty("--visible-height", viewport.height + "px");
      el.style.setProperty(
        "--keyboard-inset",
        Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + "px",
      );
    }
    fitKeyboard();
    viewport?.addEventListener("resize", fitKeyboard);
    viewport?.addEventListener("scroll", fitKeyboard);
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Apply the viewport and scroll constraints before native top-layer
    // layout. Some browsers focus the quick stop ahead of React's autoFocus.
    el.showModal();
    const first = el.querySelector<HTMLButtonElement>(".sheet-heading .icon-btn");
    if (first && first !== document.activeElement) first.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prior;
      viewport?.removeEventListener("resize", fitKeyboard);
      viewport?.removeEventListener("scroll", fitKeyboard);
      el.close();
    };
  }, []);
  const dismiss = useSheetPull(ref, Boolean(navigation), close, panel);
  return (
    <dialog
      className={"studio-dialog" + (wide ? " wide" : "") + (panel ? " console-sheet" : "")}
      data-sheet={panel}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            dismiss();
        }
      }}
    >
      <header className="sheet-heading">
        <div>
          <span className="eyebrow">
            <i />
            {kicker}
          </span>
          <h2>{title}</h2>
        </div>
        {quickStop}
        <button autoFocus aria-label="關閉" title="關閉" className="icon-btn" onClick={dismiss}>
          <X size={20} />
        </button>
      </header>
      <div className="sheet-body">{children}</div>
      {navigation}
    </dialog>
  );
}
