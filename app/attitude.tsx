import { useId } from "react";
import { DEG, type Pose } from "../lib/kinematics";

export function Horizon({ pose: p, target: q }: { pose: Pose; target: Pose }) {
  const id = useId();
  const roll = p[3] / DEG,
    pitch = p[4] / DEG,
    yaw = p[5] / DEG;
  const refRoll = q[3] / DEG,
    refPitch = q[4] / DEG;
  return (
    <svg viewBox="-77 -77 154 154" className="ee-horizon" aria-label="平台姿態儀">
      <defs>
        <clipPath id={id}>
          <circle r="57.5" />
        </clipPath>
        <linearGradient id={id + "sky"} x2="0" y2="1">
          <stop stopColor="#0c1a29" />
          <stop offset="1" stopColor="#28566b" />
        </linearGradient>
        <linearGradient id={id + "base"} x2="0" y2="1">
          <stop stopColor="#70422e" />
          <stop offset=".86" stopColor="#221c20" />
        </linearGradient>
        <linearGradient id={id + "rim"} x2="0" y2="1">
          <stop stopColor="#8698a8" />
          <stop offset=".3" stopColor="#313942" />
          <stop offset=".65" stopColor="#0f161e" />
          <stop offset="1" stopColor="#46535e" />
        </linearGradient>
        <radialGradient id={id + "mask"}>
          <stop stopColor="#000" stopOpacity="0" />
          <stop offset=".76" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".4" />
        </radialGradient>
      </defs>
      <circle r={75} fill="#091017" stroke={"url(#" + id + "rim)"} strokeWidth="2" />
      <circle r="59" fill="#0c161d" stroke="#384851" />
      <g clipPath={"url(#" + id + ")"}>
        <g transform={"rotate(" + -roll + ") translate(0 " + pitch * 2.4 + ")"}>
          <rect x="-135" y="-164" width="270" height="164" fill={"url(#" + id + "sky)"} />
          <rect x="-135" y="0" width="270" height="164" fill={"url(#" + id + "base)"} />
          <path d="M-99 0H99" stroke="#cae9fb" strokeWidth="1.6" />
          {[-30, -20, -15, -10, -5, 5, 10, 15, 20, 30].map((k) => (
            <g key={k} transform={"translate(0 " + -k * 2.4 + ")"}>
              <path d={k % 10 ? "M-9 0H9" : "M-20 0H20"} stroke="#d6e6ed" strokeWidth="1.25" />
              {k % 10 === 0 && (
                <text x="24" y="3" fontSize="9" fill="#d6e6ed">
                  {Math.abs(k)}
                </text>
              )}
            </g>
          ))}
        </g>
        <path
          transform={"rotate(" + -refRoll + ") translate(0 " + refPitch * 2.4 + ")"}
          d="M-50 0H50"
          fill="none"
          stroke="#f9ac72"
          strokeDasharray="4 3"
          strokeWidth="1.8"
        />
        <circle r={58} fill={"url(#" + id + "mask)"} />
        <path d="M-45 0h19l6 7M-6 0H6M45 0h-19l-6 7" fill="none" stroke="#111920" strokeWidth="6" />
        <path d="M-45 0h19l6 7M-6 0H6M45 0h-19l-6 7" fill="none" stroke="#72ffda" strokeWidth="3" />
        <path d="M-5 -56L0 -48L5 -56Z" fill="#75efd7" transform={"rotate(" + -roll + ")"} />
      </g>
      <g>
        {Array.from({ length: 72 }, (_, i) => (
          <path
            key={i}
            d={i % 3 ? "M0 -65V-62" : "M0 -70V-61"}
            transform={"rotate(" + i * 5 + ")"}
            stroke={i % 6 ? "#748796" : "#c0d0df"}
            strokeWidth={i % 3 ? 1 : 1.75}
          />
        ))}
      </g>
      <path d="M0 -60L-4 -71H4Z" fill="#ff985d" transform={"rotate(" + yaw + ")"} />
    </svg>
  );
}
