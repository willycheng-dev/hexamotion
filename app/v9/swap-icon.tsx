import type { LucideIcon } from "lucide-react";

/** Two states of one control sharing one optical box. CSS transitions run it,
 * so a second press reverses from wherever the first one had got to. */
export function SwapIcon({
  on,
  yes: Yes,
  no: No,
  size,
  turn = false,
  fill,
}: {
  on: boolean;
  yes: LucideIcon;
  no: LucideIcon;
  size?: number;
  turn?: boolean;
  fill?: string;
}) {
  return (
    <span className="swap-icon" data-on={on} data-turn={turn} aria-hidden="true">
      <No size={size} fill={fill ?? "none"} />
      <Yes size={size} fill={fill ?? "none"} />
    </span>
  );
}
