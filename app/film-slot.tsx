import { WorkspaceLoader } from "./workspace-loader";
import { lazy, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { FilmPlan } from "../lib/director";
import type { Clip } from "../lib/video-writer";

const DirectorRoom = lazy(() => import("./director-room"));
export type Workprint = { label: string; clip: Clip; still?: true };
export function useProduction(key: string, direct: boolean, back: () => void) {
  const [open, set] = useState(false);
  const [shelf, change] = useState<Workprint[]>([]);
  const plans = useRef(new Map<string, FilmPlan>());
  const files = useRef<Workprint[]>([]);
  useLayoutEffect(() => {
    set(false);
  }, [key]);
  useEffect(
    () => () => {
      for (const item of files.current) URL.revokeObjectURL(item.clip.url);
    },
    [],
  );
  function publish(items: Workprint[]) {
    for (const old of files.current) if (!items.includes(old)) URL.revokeObjectURL(old.clip.url);
    files.current = items;
    change(items);
  }
  return {
    active: open || direct,
    shelf,
    plans: plans.current,
    open: () => set(true),
    close: () => {
      if (direct) back();
      set(false);
    },
    save: (file: Workprint) => {
      // A still taken during a shoot must never evict an unsaved film.
      let count = 0;
      publish([file, ...files.current].filter((x) => x.still !== file.still || ++count <= 3));
    },
    remove: (file: Workprint) => publish(files.current.filter((x) => x !== file)),
  };
}
export type FilmSlot = ReturnType<typeof useProduction>;
export function FilmLoader({ children, back }: { children: ReactNode; back: () => void }) {
  return (
    <WorkspaceLoader screen="director" back={back}>
      {children}
    </WorkspaceLoader>
  );
}
export { DirectorRoom };
