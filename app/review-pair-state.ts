import { createContext, useLayoutEffect, useMemo, useState } from "react";
import type { Engine } from "./engine-model";
import { interpolated } from "../lib/replay";
import type { RecordedFrame } from "../lib/simulation";

type Anchor = {
  tape: RecordedFrame[];
  index: number;
  outline: boolean;
};

export function useReplayPair(b: Engine) {
  const s = b.sim,
    rig = b.rig;
  const tape = s.replaying && s.playback.length ? s.playback : null;
  const [anchor, set] = useState<Anchor | null>(null);
  const current = anchor && anchor.tape === tape ? anchor : null;
  // Session scoped. Drop the previous rolling buffer when exiting review.
  useLayoutEffect(() => {
    set((a) => (a && a.tape !== tape ? null : a));
  }, [tape]);
  const index = current?.index ?? 0;
  const frame = useMemo(() => tape && interpolated(tape, index), [tape, index]);
  const outline = current?.outline ?? false;
  const visible = b.active && !b.dialog && !b.filmActive && !b.toggles.exploded && outline;
  useLayoutEffect(() => {
    if (!visible || !frame) return;
    rig.measure.referencePose = frame.pose;
    return () => {
      rig.measure.referencePose = null;
    };
  }, [rig, visible, frame]);
  if (!tape || !frame) return null;

  function pin(n: number, show = true) {
    if (!tape || !s.replaying || tape !== s.playback || !Number.isFinite(n)) return;
    const index = Math.min(tape.length - 1, Math.max(0, n));
    set({ tape, index, outline: show });
  }
  function swap() {
    if (!tape || !s.replaying || tape !== s.playback) return;
    const here = s.replayIndex;
    s.seekReplay(index / Math.max(1, tape.length - 1));
    pin(here, outline);
    b.refresh();
  }
  return { index, frame, outline, visible, pin, swap };
}
export type ReplayPair = NonNullable<ReturnType<typeof useReplayPair>>;
export const TimePinContext = createContext<ReplayPair | null>(null);
