import { useId, useRef, useState, type CSSProperties, type ComponentProps } from "react";
import { Activity, Pointer, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { quickTips } from "./coach-example";
import { SceneControls, sceneGestureInfo } from "./scene-controls";

type Props = ComponentProps<typeof SceneControls> & {
  axes: readonly [string, string];
  help: () => void;
};

export function SceneInputPanel({ axes, help, ...controls }: Props) {
  const [precision, setPrecision] = useState(false);
  const contentId = useId();
  const resetControl = useRef<(() => void) | null>(null);
  const { id, value, onCenter, disabled } = controls;

  return (
    <section
      className="scene-feedback"
      data-precision={precision}
      style={{ "--feedback-accent": sceneGestureInfo[id].color } as CSSProperties}
    >
      <header className="feedback-head">
        <h2>
          <Activity size={16} aria-hidden="true" />
          輸入回饋
        </h2>
        <button
          type="button"
          className="precision-toggle"
          aria-controls={contentId}
          aria-expanded={precision}
          onClick={() => setPrecision(!precision)}
        >
          {precision ? <X size={14} /> : <SlidersHorizontal size={14} />}
          <span>{precision ? "收起操控" : "精密操控"}</span>
        </button>
        {precision && (
          <button
            type="button"
            className="precision-zero"
            disabled={disabled}
            onClick={() => resetControl.current?.()}
            title="重設兩軸指令（Home）"
            aria-label="重設場景操作器"
          >
            <RotateCcw size={16} />
          </button>
        )}
        <button
          type="button"
          className="feedback-icon"
          onClick={help}
          title="場景手勢說明"
          aria-label="手勢示範"
        >
          <Pointer size={17} />
          <span>示範</span>
        </button>
      </header>
      <div id={contentId} className="control-content">
        {precision ? (
          <>
            <SceneControls {...controls} resetControl={resetControl} />
            <p className="precision-hint">{sceneGestureInfo[id].hint}</p>
            <p className="precision-quick">{quickTips[id]}</p>
          </>
        ) : (
          <div className="feedback-readings">
            {(["x", "y"] as const).map((axis, index) => {
              const percent = Math.round(value[axis] * 100);
              return (
                <div key={axis} className="command-reading" data-axis={axis} data-value={percent}>
                  <div>
                    <span>{axes[index]}</span>
                    <b>
                      {percent > 0 ? "+" : ""}
                      {percent}
                      <small>%</small>
                    </b>
                  </div>
                  <div className="command-track" aria-hidden="true">
                    <i
                      style={{
                        left: 50 + Math.min(0, percent) / 2 + "%",
                        width: Math.abs(percent) / 2 + "%",
                      }}
                    />
                  </div>
                  <div className="command-limits" aria-hidden="true">
                    <small>−100</small>
                    <small>0</small>
                    <small>+100</small>
                  </div>
                </div>
              );
            })}
            <button
              type="button"
              className="feedback-reset"
              disabled={disabled}
              onClick={onCenter}
              title="兩軸指令歸零"
            >
              <RotateCcw size={15} />
              <span>歸零</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
