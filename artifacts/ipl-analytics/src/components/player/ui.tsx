// Shared building blocks so every chart on the player page looks the same.
export const tile = "rounded-2xl border border-white/5 bg-white/[0.02] p-4";
export const cap = "text-[9px] font-black uppercase tracking-widest text-white/30";
export const f1 = (n: number | null | undefined) => (n == null ? "–" : n.toFixed(1));
export const Head = ({ title, sub }: { title: string; sub: string }) => (
  <div className="mb-3"><h3 className="text-xs font-black uppercase tracking-wider text-white/80"><span className="mr-2 inline-block h-3 w-1 rounded-sm bg-primary align-middle" />{title}</h3><p className="mt-0.5 text-[10px] text-white/35">{sub}</p></div>
);
// One bar scaled to a shared max; `league` draws the comparison marker.
export const Bar = ({ v, max, league, tone = "bg-sky-400/60" }: { v: number | null; max: number; league?: number | null; tone?: string }) => (
  <div className="relative h-2 rounded-full bg-white/5">
    <div className={`h-2 rounded-full ${tone}`} style={{ width: `${Math.min(100, ((v ?? 0) / max) * 100)}%` }} />
    {league != null && <div className="absolute -top-0.5 h-3 w-0.5 rounded bg-white/70" style={{ left: `${Math.min(100, (league / max) * 100)}%` }} title={`Everyone: ${league}`} />}
  </div>
);
