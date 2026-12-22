import { useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
const tips = [
  [
    "Remove identifying details",
    "Use a mock document. Keep names, faces and contact details out of frame.",
  ],
  [
    "Frame the whole subject",
    "Place the camera directly above the page. Check that all four corners are visible.",
  ],
  [
    "Check clarity",
    "Use even light and look for glare. Retake the picture if any detail looks unclear.",
  ],
];
// Original illustrations. No uploaded image is passed to this component.
export function Guidance({initial=0}:{initial?:number}) {
  const [n, set] = useState(initial);
  return (
    <div className="illustration">
      <small>Illustration · not evidence</small>
      <svg viewBox="0 0 320 184" role="img" aria-label={tips[n][0]}>
        <defs>
          <linearGradient id="paper" x2=".7" y2="1">
            <stop stopColor="white" />
            <stop offset="1" stopColor="#e1dce8" />
          </linearGradient>
          <linearGradient id="backdrop" x2=".9" y2="1">
            <stop stopColor="#ffd3ae" />
            <stop offset="1" stopColor="#c29ab9" />
          </linearGradient>
          <linearGradient id="glass" x2=".6" y2="1">
            <stop stopColor="#fff" stopOpacity=".94" />
            <stop offset="1" stopColor="#ace3db" stopOpacity=".48" />
          </linearGradient>
          <filter id="cast" x="-40%" width="190%" height="190%">
            <feDropShadow
              dy="7"
              dx="3"
              stdDeviation="5"
              floodColor="#6c314e"
              floodOpacity=".36"
            />
          </filter>
        </defs>
        <rect width="320" height="184" rx="20" fill="url(#backdrop)" />
        <circle cx="46" cy="20" r="61" fill="#fff1d5" opacity=".4" />
        <g
          filter="url(#cast)"
          transform={n === 1 ? "translate(12 0)" : "rotate(-12 158 93)"}
        >
          <rect
            x="93"
            y="23"
            width="110"
            height="140"
            rx="10"
            fill="url(#paper)"
          />
          <rect x="109" y="40" width="31" height="28" rx="8" fill="#9d7797" />
          {[0, 1, 2, 3, 4].map((k) => (
            <rect
              key={k}
              x="109"
              y={79 + 13 * k}
              width={k === 4 ? 48 : 76}
              height="5"
              rx="2"
              fill="#b1a8c2"
            />
          ))}
          <path
            d="M149 48h36M149 60h24"
            stroke="#918299"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </g>
        {n === 0 ? (
          <g filter="url(#cast)">
            <rect
              x="80"
              y="39"
              width="126"
              height="28"
              rx="8"
              transform="rotate(-12 140 53)"
              fill="#36213f"
            />
            <circle cx="215" cy="105" r="31" fill="#246c64" />
            <path
              d="M200 104l10 10 19-22"
              stroke="#fff"
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
            />
          </g>
        ) : n === 1 ? (
          <g stroke="#335659" strokeLinecap="round" strokeWidth="6" fill="none">
            <path d="M84 44V14h31M206 14h30v30M236 140v30h-30M115 170H84v-30" />
            <circle cx="160" cy="91" r="18" strokeWidth="3" />
          </g>
        ) : (
          <g filter="url(#cast)">
            <path
              d="M220 115l39 37"
              stroke="#572f52"
              strokeWidth="19"
              strokeLinecap="round"
            />
            <circle
              cx="184"
              cy="84"
              r="47"
              fill="url(#glass)"
              stroke="#296860"
              strokeWidth="10"
            />
            <path
              d="M157 69q9-15 24-15"
              fill="none"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
      <strong>{tips[n][0]}</strong>
      <p>{tips[n][1]}</p>
      <div className="guideNav">
        <button
          aria-label="Previous illustration"
          disabled={!n}
          onClick={() => set(n - 1)}
        >
          <ArrowLeft />
        </button>
        {n + 1} / 3
        <button
          disabled={n === 2}
          aria-label="Next illustration"
          onClick={() => set(n + 1)}
        >
          <ArrowRight />
        </button>
      </div>
    </div>
  );
}
