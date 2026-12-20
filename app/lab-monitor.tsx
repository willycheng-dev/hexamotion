import { useLayoutEffect, useRef, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { type Bench, type MonitorFeed } from "./bench";

// Move the existing GPU canvas rather than allocating another WebGL context.
// A preview may supply its own state; a live station just borrows the camera.
export function LabMonitor({
  b,
  feed,
  badge,
  live = false,
  children,
  footer,
}: {
  b: Bench;
  feed?: MonitorFeed;
  badge: string;
  live?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const { rig, monitor } = b;
  const manip = useRef(b.manipulator);
  manip.current = b.manipulator;
  const stage = useRef(feed);
  stage.current = feed;
  useLayoutEffect(() => {
    const el = mount.current,
      host = rig.container.parentElement;
    if (!el || !host) return;
    rig.cancelThrow();
    rig.setManipulator("off");
    monitor.current = stage.current
      ? {
          frame: (delta) => stage.current?.frame?.(delta) ?? b.sim.view(),
          audio: () => stage.current?.audio?.(),
        }
      : {};
    el.appendChild(rig.container);
    rig.measure.clearTrace();
    return () => {
      monitor.current = null;
      if (rig.container.parentElement === el) host.appendChild(rig.container);
      rig.measure.clearTrace();
      if (!rig.disposed)
        rig.setManipulator(
          b.sim.estop || b.sim.replaying || b.session.active ? "off" : manip.current,
        );
    };
  }, [rig, monitor]);
  return (
    <div className="lab-monitor" data-live={live}>
      <div ref={mount} className="lab-camera" />
      <div data-qa-text className="lab-monitor-tag">
        <i />
        {badge}
      </div>
      <div className="lab-monitor-tools">
        {children}
        <button
          className="lab-monitor-orbit"
          title="重設視角"
          aria-label="重設視角"
          onClick={() => b.preset("orbit")}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      {footer}
    </div>
  );
}
