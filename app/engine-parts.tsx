import { Glide } from "./v9/glide";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown, Check, Minus, Plus } from "lucide-react";
import { clamp } from "../lib/kinematics";
import { pulse } from "../lib/render-profile";
import { numberAt } from "../lib/signals";
import { Flyout } from "./console-elements";

export function Strip<T extends string>({
  items,
  active,
  onChange,
  name,
  disabled = false,
  className = "",
}: {
  items: readonly (readonly [T, string, string?])[];
  active: T;
  onChange: (k: T) => void;
  name: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={"ee-strip " + className} role="group" aria-label={name}>
      {items.map(([key, title, compact]) => (
        <button
          type="button"
          key={key}
          data-pick={key}
          aria-pressed={key === active}
          title={compact ? title : undefined}
          aria-label={compact ? title : undefined}
          disabled={disabled}
          onClick={() => {
            if (key !== active) {
              pulse();
              onChange(key);
            }
          }}
        >
          {compact ? (
            <>
              <span className="ee-long">{title}</span>
              <span className="ee-code">{compact}</span>
            </>
          ) : (
            title
          )}
        </button>
      ))}
      <Glide />
    </div>
  );
}
export function Select<T extends string>({
  value,
  options,
  name,
  onChange,
  disabled = false,
  icon,
  short = false,
  className = "",
}: {
  value: T;
  options: readonly (readonly [T, string, string?])[];
  name: string;
  onChange: (k: T) => void;
  disabled?: boolean;
  icon?: ReactNode;
  short?: boolean;
  className?: string;
}) {
  return (
    <Flyout
      title={name}
      name="hx-fly ee-options"
      className={"ee-choose " + className}
      disabled={disabled}
      trigger={
        <>
          {icon}
          {!short && <small>{name}</small>}
          <b>{options.find(([v]) => v === value)?.[1] ?? value}</b>
          <ChevronDown size={14} />
        </>
      }
    >
      {(close) =>
        options.map(([k, title, hint]) => (
          <button
            className="hx-fly-link"
            key={k}
            data-option={k}
            aria-pressed={value === k}
            onClick={() => {
              onChange(k);
              pulse();
              close();
            }}
          >
            <span>
              {title}
              {hint && <small>{hint}</small>}
            </span>
            {value === k && <Check size={17} />}
          </button>
        ))
      }
    </Flyout>
  );
}
export function Switch({
  checked,
  label,
  hint,
  change,
  disabled = false,
  danger = false,
  icon,
}: {
  checked: boolean;
  label: string;
  hint?: string;
  disabled?: boolean;
  danger?: boolean;
  change: (v: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      className="ee-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-danger={danger}
      disabled={disabled}
      onClick={() => {
        change(!checked);
        pulse(9);
      }}
    >
      {icon}
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <i />
    </button>
  );
}

export function DataList({
  items,
  className = "",
}: {
  items: (readonly [string, string | number, string?, string?])[];
  className?: string;
}) {
  return (
    <dl className={"ee-data-list " + className}>
      {items.map(([label, value, unit, tone]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd data-tone={tone}>
            {value}
            {unit && <small>{unit}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function Readouts({
  items,
  className = "",
}: {
  items: (readonly [string, string | number, string?, string?])[];
  className?: string;
}) {
  return (
    <div className={"ee-readouts " + className}>
      {items.map(([label, value, unit, tone]) => (
        <div key={label}>
          <small>{label}</small>
          <strong data-tone={tone}>
            {value}
            {unit && <em>{unit}</em>}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function SectionTitle({
  name,
  side,
  children,
}: {
  name: string;
  side?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="ee-caption">
      {children}
      {name}
      {side && <span>{side}</span>}
    </div>
  );
}

// A held key starts as a single step. Releasing it must never add a
// compatibility click, including when a finger leaves the hit target.
function Nudge({
  value,
  step,
  disabled,
  title,
  shift,
}: {
  value: number;
  step: number;
  disabled: boolean;
  title: string;
  shift: (v: number, stream: boolean) => void;
}) {
  const repeating = useRef(0);
  const pressed = useRef(false);
  const slider = useRef(value);
  const active = useRef(shift);
  active.current = shift;
  const cancel = () => {
    clearTimeout(repeating.current);
    pressed.current = false;
  };
  useEffect(() => cancel, []);
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled]);
  useEffect(() => {
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, []);
  function increment(stream = false) {
    slider.current += step;
    active.current(slider.current, stream);
  }
  return (
    <button
      className="ee-nudge"
      data-step={Math.sign(step)}
      aria-label={title}
      title={title}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0 || disabled) return;
        e.preventDefault();
        cancel();
        e.currentTarget.setPointerCapture(e.pointerId);
        pressed.current = true;
        slider.current = value;
        pulse(5);
        increment();
        function repeat() {
          if (!pressed.current) return;
          increment(true);
          repeating.current = window.setTimeout(repeat, 85);
        }
        repeating.current = window.setTimeout(repeat, 360);
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={(e) => {
        if (e.detail === 0 && !pressed.current) {
          slider.current = value;
          increment();
          pulse(5);
        }
      }}
    >
      {step < 0 ? <Minus size={13} /> : <Plus size={13} />}
    </button>
  );
}
export interface DialProps {
  label: string;
  name?: string;
  min: number;
  max: number;
  value: number;
  unit: string;
  step: number;
  digits?: number;
  actual?: number;
  ink?: string;
  reset?: number;
  disabled?: boolean;
  change: (n: number, stream: boolean) => void;
  onOutside?: (n: number) => void;
  onFocus?: () => void;
  id?: string;
  chosen?: boolean;
  compact?: boolean;
}
export function Dial({
  label,
  name,
  min,
  max,
  unit,
  value,
  step = 0.1,
  actual,
  reset,
  ink = "var(--v8-aqua)",
  digits,
  disabled = false,
  change,
  onOutside,
  onFocus,
  id,
  chosen,
  compact,
}: DialProps) {
  const field = useId();
  const [draft, type] = useState<string | null>(null);
  const precision = digits ?? Math.min(4, String(step).split(".")[1]?.length ?? 0);
  const down = useRef<number | null>(null);
  const stream = useRef(false);
  // Holding Shift during a drag gears the pointer down ten to one. The raw
  // position still comes from the native range, so nothing is lost on release.
  const fine = useRef<{ raw: number; base: number } | null>(null);
  const [geared, gear] = useState(false);
  const changeTo = (x: number, live = false) => {
    if (Number.isFinite(x) && !disabled)
      change(Number(clamp(x, min, max).toFixed(precision)), live);
  };
  const write = () => {
    if (draft?.trim()) {
      const v = Number(draft);
      if (onOutside && (v > max || v < min)) onOutside(v);
      else changeTo(v);
    }
    type(null);
  };
  const release = () => {
    down.current = null;
    stream.current = false;
    fine.current = null;
    gear(false);
  };
  const pct = (n: number) => clamp((n - min) / (max - min), 0, 1) * 100;
  const a = pct(reset ?? 0),
    b = pct(value);
  const title = name ? label + " · " + name : label;
  return (
    <div
      className="ee-dial"
      data-knob={id}
      data-linked={chosen}
      data-disabled={disabled}
      data-mini={!!compact}
      onFocus={onFocus}
      onPointerDownCapture={onFocus}
      style={
        {
          "--ink": ink,
          "--a": Math.min(a, b) + "%",
          "--b": Math.max(a, b) + "%",
          "--mark": a + "%",
          "--needle": pct(actual ?? value) + "%",
          "--at": pct(value) + "%",
        } as CSSProperties
      }
    >
      <div className="ee-setting">
        <label htmlFor={field}>
          <i />
          {label}
          {name && <span>{name}</span>}
        </label>
        {actual != null && (
          <span className="ee-actual" title={"實際" + " · " + numberAt(actual, 2) + " " + unit}>
            {numberAt(actual, 2)}
          </span>
        )}
        <span className="ee-entry">
          <input
            type="number"
            aria-label={title + " · " + unit}
            disabled={disabled}
            min={min}
            max={max}
            step={step}
            value={draft ?? Number(numberAt(value, precision))}
            inputMode={min < 0 ? "text" : "decimal"}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => type(e.currentTarget.value)}
            onBlur={write}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
              if (e.key === "Escape") {
                type(null);
                e.stopPropagation();
              }
            }}
          />
          <em>{unit}</em>
        </span>
      </div>
      <div className="ee-track">
        <Nudge
          title={title + " − " + step}
          value={value}
          step={-step}
          disabled={disabled || value <= min}
          shift={changeTo}
        />
        <div className="ee-scale">
          <span aria-hidden>
            <i />
            <i />
            {actual != null && <b />}
            <em className="ee-bubble" data-fine={geared}>
              {numberAt(value, precision)}
              <small>{geared ? "1/10" : unit}</small>
            </em>
          </span>
          <input
            id={field}
            aria-label={title}
            className="ee-slide"
            type="range"
            value={value}
            aria-valuetext={numberAt(value, precision) + " " + unit}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            onDoubleClick={() => {
              if (reset != null) changeTo(reset);
            }}
            onPointerDown={(e) => {
              down.current = e.clientX;
              stream.current = false;
              fine.current = null;
            }}
            onPointerMove={(e) => {
              if (down.current != null && Math.abs(e.clientX - down.current) > 1)
                stream.current = true;
              if (down.current == null || e.shiftKey === geared) return;
              fine.current = null;
              gear(e.shiftKey);
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onKeyDown={() => {
              down.current = null;
              stream.current = false;
            }}
            onChange={(e) => {
              type(null);
              const raw = Number(e.currentTarget.value);
              if (geared && down.current != null) {
                fine.current ??= { raw, base: value };
                changeTo(fine.current.base + (raw - fine.current.raw) / 10, stream.current);
              } else changeTo(raw, stream.current);
            }}
          />
        </div>
        <Nudge
          title={title + " + " + step}
          value={value}
          step={step}
          disabled={disabled || value >= max}
          shift={changeTo}
        />
      </div>
    </div>
  );
}
