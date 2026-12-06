import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { GAP_TONE, type DnaFile, type GapClass } from "@/lib/squad-hq-model";

export const panel = "rounded-2xl border border-white/10 bg-[#0A1328]/85 p-4 min-w-0";
export const h3 = "text-[13px] font-black uppercase tracking-wide text-white";
export const btn = "inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[12px] font-bold text-white/85 hover:border-white/35 hover:text-white disabled:opacity-40 disabled:pointer-events-none";
export const btnHi = "inline-flex items-center gap-1.5 rounded-lg bg-[var(--team-accent)] px-3 py-1.5 text-[12px] font-black text-black hover:brightness-110 disabled:opacity-40";
export const sel = "rounded-lg border border-white/15 bg-[#0B1530] px-2.5 py-1.5 text-[12px] text-white";

export function useRoleDna() {
  return useQuery({
    queryKey: ["squad-hq-role-dna-2027"],
    queryFn: async ({ signal }) => {
      const r = await fetch(`${import.meta.env.BASE_URL}data/squad-hq/role-dna-2027.json`, { signal });
      if (!r.ok) throw new Error(`Role data unavailable (${r.status})`);
      return (await r.json()) as DnaFile;
    },
    staleTime: Infinity,
    retry: 1,
  });
}

export function Title({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-[15px] font-black italic uppercase"><span className="h-4 w-1 -skew-x-12 bg-[var(--team-accent)]" />{children}</h3>
      {right}
    </div>
  );
}

export function GapBadge({ cls }: { cls: GapClass }) {
  return <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${GAP_TONE[cls]}`}>{cls}</span>;
}

export function Donut({ parts, total, onPick }: { parts: { key: string; label: string; count: number; color: string }[]; total: number; onPick?: (key: string) => void }) {
  const r = 52, c = 2 * Math.PI * r;
  let off = 0;
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0" role="img" aria-label={`${total} players: ${parts.map((p) => `${p.count} ${p.label}`).join(", ")}`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="16" />
      {total > 0 && parts.filter((p) => p.count > 0).map((p) => {
        const len = (p.count / total) * c;
        const el = (
          <circle key={p.key} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"
            className={onPick ? "cursor-pointer hover:opacity-80" : undefined} onClick={onPick ? () => onPick(p.key) : undefined}><title>{`${p.label}: ${p.count}`}</title></circle>
        );
        off += len;
        return el;
      })}
      <text x="70" y="68" textAnchor="middle" className="fill-white text-[28px] font-black">{total}</text>
      <text x="70" y="88" textAnchor="middle" className="fill-white/60 text-[11px]">Players</text>
    </svg>
  );
}

export const COMPOSITION = [
  { key: "batter", label: "Batters", groups: ["batter"], color: "#3B82F6" },
  { key: "wicketkeeper", label: "Wicketkeepers", groups: ["wicketkeeper"], color: "#22D3EE" },
  { key: "all-rounder", label: "All-rounders", groups: ["all-rounder"], color: "#A855F7" },
  { key: "pace", label: "Pace", groups: ["pace"], color: "#F43F5E" },
  { key: "spin", label: "Spin", groups: ["spin"], color: "#F59E0B" },
  { key: "bowler", label: "Bowling style pending", groups: ["bowler", "unknown"], color: "#64748B" },
];
