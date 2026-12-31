// Illustrated player figures (SVG) for people the platform holds no licensed photo of. The figure carries
// no likeness: it shows the role (batter or bowler) in the league's colour, never a specific person.
import { useId } from "react";

export function PlayerArt({ role, color, label, className }: { role: "bat" | "bowl"; color: string; label?: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const dark = `color-mix(in srgb, ${color} 55%, #000)`;
  return (
    <svg viewBox="0 0 120 150" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={className}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} /><stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="144" rx="34" ry="4.5" fill="#000" opacity=".28" />
      {role === "bat" ? (
        <g>
          {/* back leg and front leg with pads */}
          <path d="M50 92 L44 140 H56 L62 96Z" fill="#e8edf5" /><path d="M64 94 L72 140 H84 L76 90Z" fill="#f6f8fc" />
          <rect x="42" y="136" width="16" height="6" rx="2" fill="#1b2433" /><rect x="70" y="136" width="16" height="6" rx="2" fill="#1b2433" />
          {/* torso */}
          <path d="M46 52 Q62 44 80 52 L84 98 Q64 106 46 98Z" fill={`url(#g${id})`} />
          {/* bat: raised behind the shoulder */}
          <rect x="84" y="14" width="9" height="62" rx="4" transform="rotate(18 88 46)" fill="#d6b27a" />
          <rect x="86" y="8" width="5" height="16" rx="2.5" transform="rotate(18 88 46)" fill="#2a3446" />
          {/* arms */}
          <path d="M78 56 Q92 60 90 74 L82 74 Q82 66 72 62Z" fill={color} /><path d="M52 58 Q40 66 52 76 L58 70 Q52 66 56 62Z" fill={dark} />
          <circle cx="86" cy="74" r="5" fill="#f6f8fc" />
          {/* helmet */}
          <circle cx="63" cy="36" r="13" fill="#b4bccb" />
          <path d="M49 36 Q50 20 64 20 Q78 20 77 36 Q70 30 49 36Z" fill={dark} /><path d="M49 37 L44 44 L58 42Z" fill={dark} opacity=".8" />
        </g>
      ) : (
        <g>
          <path d="M52 92 L40 140 H52 L64 96Z" fill="#f6f8fc" /><path d="M66 94 L82 128 L74 136 L58 100Z" fill="#e8edf5" />
          <rect x="38" y="136" width="16" height="6" rx="2" fill="#1b2433" /><rect x="70" y="128" width="14" height="6" rx="2" fill="#1b2433" transform="rotate(-24 77 131)" />
          <path d="M48 54 Q62 46 76 52 L78 98 Q62 104 48 98Z" fill={`url(#g${id})`} />
          {/* bowling arm up and over, ball at the top */}
          <path d="M72 54 Q80 34 84 14 L92 17 Q88 40 82 62Z" fill={color} />
          <circle cx="90" cy="12" r="6.5" fill="#c1272d" /><path d="M84.5 10 Q90 14 95.5 10" stroke="#fff" strokeWidth="1.1" fill="none" opacity=".85" />
          <path d="M52 58 Q38 68 36 84 L44 86 Q46 74 58 68Z" fill={dark} />
          <circle cx="60" cy="36" r="13" fill="#b4bccb" />
          <path d="M47 33 Q50 21 61 22 Q74 22 73 34 Q66 28 47 33Z" fill="#1b2433" />
        </g>
      )}
    </svg>
  );
}
