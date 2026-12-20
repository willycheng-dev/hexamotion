/** The rig and its optional stage have independent WebGL contexts but a
 * single physics clock. Suspend that clock immediately if either context
 * goes away. Resuming after a browser restoration is always explicit. */
type Surface = "platform" | "world";
type Fault = {
  phase: "waiting" | "ready" | "failed";
  platform: boolean;
  world: boolean;
};
type Pending = { failed: boolean; restore: () => void };

export class GraphicsRecovery {
  private listeners = new Set<() => void>();
  private pending = new Map<Surface, Pending>();
  private fault: Fault | null = null;
  private attached = new Set<() => void>();
  private disposed = false;
  get blocked() {
    return !!this.fault;
  }
  getSnapshot = () => this.fault;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private notify() {
    if (!this.disposed) for (const fn of this.listeners) fn();
  }
  private report() {
    const item = this.fault;
    if (!item) return;
    const phase = [...this.pending.values()].some((x) => x.failed)
      ? "failed"
      : this.pending.size
        ? "waiting"
        : "ready";
    this.fault = { ...item, phase };
    this.notify();
  }
  watch(
    surface: Surface,
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    restore: () => void,
    release?: () => void,
  ) {
    const canvas = gl.canvas as HTMLCanvasElement;
    // Request the extension while the context is healthy. Some engines
    // return null if queried during a loss. Native recovery still works.
    let extension = gl.getExtension("WEBGL_lose_context");
    let closed = false;
    const item: Pending = {
      failed: false,
      restore: () => {
        if (closed) return;
        if (!gl.isContextLost()) return restored();
        try {
          extension?.restoreContext();
        } catch {
          /* The browser controls when restoration can run. */
        }
      },
    };
    const lost = (event: Event) => {
      event.preventDefault();
      if (closed) return;
      item.failed = false;
      this.pending.set(surface, item);
      try {
        release?.();
      } catch {
        /* A partially initialised scene may not yet own every buffer. */
      }
      this.fault = {
        phase: "waiting",
        platform: !!this.fault?.platform,
        world: !!this.fault?.world,
        [surface]: true,
      };
      this.notify();
    };
    const restored = () => {
      if (this.pending.get(surface) !== item || closed || gl.isContextLost()) return;
      try {
        // Three has already replaced its renderer state. Recreate
        // generated lighting maps and render targets before unlocking.
        extension = gl.getExtension("WEBGL_lose_context");
        restore();
        if (!gl.isContextLost()) this.pending.delete(surface);
      } catch {
        item.failed = true;
      }
      this.report();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    const remove = () => {
      closed = true;
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      this.attached.delete(remove);
      if (this.pending.get(surface) === item) {
        this.pending.delete(surface);
        this.report();
      }
    };
    this.attached.add(remove);
    return remove;
  }
  retry = () => {
    for (const surface of this.pending.values()) surface.restore();
  };
  resume = () => {
    if (!this.fault || this.pending.size) return;
    this.fault = null;
    this.notify();
  };
  dispose() {
    this.disposed = true;
    this.listeners.clear();
    for (const detach of this.attached) detach();
    this.pending.clear();
    this.fault = null;
  }
}
