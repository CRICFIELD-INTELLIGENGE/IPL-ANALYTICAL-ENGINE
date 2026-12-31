// Desktop-only franchise "poster" backdrop shared by the home stat sections: the selected team's colour glows from one
// side with faint radar rings and rays. On phones it renders its children untouched.
import type { ReactNode } from "react";

const rays = Array.from({ length: 14 }, (_, i) => { const a = (-100 + i * 14) * (Math.PI / 180), l = 150 + ((i * 53) % 110); return { a, l }; });

export function PosterBand({ children, side = "left", className = "" }: { children: ReactNode; side?: "left" | "right"; className?: string }) {
  const accent = "var(--home-accent, #00D2FF)";
  const at = side === "left" ? "14% 100%" : "86% 100%";
  return (
    <div className={`relative md:overflow-hidden md:rounded-2xl md:border md:border-white/10 md:bg-[#0C1428] md:p-5 ${className}`}>
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden md:block" style={{ background: `radial-gradient(ellipse 55% 110% at ${at}, color-mix(in srgb, ${accent} 34%, transparent), transparent 70%), linear-gradient(${side === "left" ? 120 : 240}deg, color-mix(in srgb, ${accent} 12%, #0C1428), #0C1428 62%)` }}>
        <svg className={`absolute -bottom-40 h-[520px] w-[520px] text-white ${side === "left" ? "-left-28" : "-right-28"}`} viewBox="-260 -260 520 520" fill="none" stroke="currentColor">
          {[90, 150, 205].map((r, i) => <circle key={r} r={r} strokeOpacity={0.14 - i * 0.03} strokeDasharray={i === 1 ? "3 7" : undefined} />)}
          {rays.map((r, i) => <line key={i} x1={Math.cos(r.a) * 70} y1={Math.sin(r.a) * 70} x2={Math.cos(r.a) * r.l} y2={Math.sin(r.a) * r.l} strokeOpacity={0.18} />)}
        </svg>
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
