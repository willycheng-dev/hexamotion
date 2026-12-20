import { Component, Suspense, useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, RefreshCcw } from "lucide-react";
import { settleLaunchPreview } from "./launch-state";

type Screen = "studio" | "lab" | "director" | "reference";
type Info = { screen: Screen; back?: () => void };
const status = {
  studio: "正在準備平台模型…",
  lab: "正在準備實驗工作區…",
  director: "正在準備導播台…",
  reference: "正在開啟文件…",
};
const failure = {
  studio: "3D 引擎無法啟動",
  lab: "實驗工作區無法載入",
  director: "導播台無法載入",
  reference: "文件閱讀器無法載入",
};

export function LoaderPlate({
  screen,
  back,
  problem,
}: {
  screen: Screen;
  back?: () => void;
  problem?: boolean;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = modal.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => el.close();
  }, [problem]);
  const overlay = screen === "director" || screen === "reference";
  const content = (
    <div className="wait-bay" data-screen={screen} data-error={!!problem}>
      <div role={problem ? "alert" : "status"} className="wait-sign">
        <img src={import.meta.env.BASE_URL + "stage/mark.png"} width={48} height={48} alt="" />
        <div>
          <b>
            HEXA<span>MOTION</span>
          </b>
          <p>{problem ? failure[screen] : status[screen]}</p>
        </div>
      </div>
      {problem ? (
        <div className="wait-note">重新載入前請先儲存其他工作區的資料。</div>
      ) : (
        <div className="wait-line" />
      )}
      {(back || problem) && (
        <div className="wait-links">
          {back && (
            <button type="button" data-wait="back" onClick={back}>
              <ArrowLeft size={17} />
              {screen === "lab" ? "返回控制艙" : "返回"}
            </button>
          )}
          {problem && (
            <button type="button" data-wait="refresh" onClick={() => location.reload()}>
              <RefreshCcw size={16} />
              重新載入
            </button>
          )}
        </div>
      )}
    </div>
  );
  return overlay ? (
    <dialog
      ref={modal}
      className="wait-dialog"
      aria-label={problem ? failure[screen] : status[screen]}
      onCancel={(e) => {
        e.preventDefault();
        back?.();
      }}
    >
      {content}
    </dialog>
  ) : (
    <div className="wait-inline" data-screen={screen}>
      {content}
    </div>
  );
}

// A failed lazy chunk should leave the other mounted workspaces intact.
// A full reload is a deliberate action as it discards in-memory takes.
export class WorkspaceLoader extends Component<Info & { children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    settleLaunchPreview("ready");
  }
  render() {
    const { screen, back, children } = this.props;
    if (this.state.failed) return <LoaderPlate screen={screen} back={back} problem />;
    return <Suspense fallback={<LoaderPlate screen={screen} back={back} />}>{children}</Suspense>;
  }
}
