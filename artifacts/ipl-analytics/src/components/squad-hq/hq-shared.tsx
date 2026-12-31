import { useQuery } from "@tanstack/react-query";
import type { ComponentType, ReactNode } from "react";
import { GAP_TONE, type DnaFile, type GapClass } from "@/lib/squad-hq-model";

// Tactical Board palette (panel #0a1629/#0d1c33, line #1d3456); accents follow the selected team.
export const panel = "rounded-[10px] border border-[#1d3456] bg-[linear-gradient(160deg,#0d1c33,#0a1629)] p-2.5 sm:p-4 min-w-0 shadow-[0_6px_24px_#0005]";
export const h3 = "text-[13px] font-extrabold uppercase tracking-[1px] text-[#e8eef7]";
export const btn = "inline-flex items-center gap-1.5 rounded-md border border-[#2a4468] bg-[#081325]/60 px-2.5 py-1.5 text-[12px] font-bold text-[#dbe4f0] hover:border-[#3aa8ff]/60 hover:text-white disabled:opacity-40 disabled:pointer-events-none";
export const btnHi = "inline-flex items-center gap-1.5 rounded-md bg-[var(--team-accent)] px-3 py-1.5 text-[12px] font-extrabold text-[var(--team-ink,#fff)] hover:brightness-110 disabled:opacity-40";
export const sel = "rounded-md border border-[#2a4468] bg-[#081325] px-2.5 py-1.5 text-[12px] text-[#e8eef7]";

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
      <h3 className="text-[12px] sm:text-[15px] font-extrabold uppercase tracking-[0.5px] sm:tracking-[1px] text-[#e8eef7]">{children}</h3>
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

export const GAP_HEX: Record<GapClass, string> = { Critical: "#F43F5E", High: "#FB923C", Upgrade: "#FACC15", Backup: "#38BDF8", Covered: "#34D399", "Insufficient evidence": "#64748B" };

/** Tactical Board KPI card: icon + label head, big centred value; the icon takes the team colour. */
export function StatTile({ icon: Icon, label, value }: { icon: ComponentType<{ className?: string }>; label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-[#2a4468] bg-[#081325]/60 px-1.5 py-1.5 sm:px-3 sm:py-2.5 text-center">
      <div className="flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-[12px] font-semibold text-[#dbe4f0]"><span className="text-[var(--team-accent)]"><Icon className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></span><span className="truncate">{label}</span></div>
      <div className="mt-0.5 sm:mt-1 text-[18px] sm:text-[26px] font-extrabold leading-none tabular-nums text-white">{value}</div>
    </div>
  );
}

/** 0–100 score ring. */
export function Ring({ value, color, size = 48, label }: { value: number | null; color: string; size?: number; label: string }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label} ${value ?? "not available"}`} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="54%" textAnchor="middle" dominantBaseline="middle" className="fill-white text-[13px] font-black">{value == null ? "—" : Math.round(value)}</text>
    </svg>
  );
}

/** Thin labelled 0–100 bar. */
export function Meter({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <div className="min-w-0">
      <div className="flex justify-between text-[11px]"><span className="text-white/60">{label}</span><span className="font-bold tabular-nums">{value == null ? "—" : Math.round(value)}</span></div>
      <div className="mt-1 h-1.5 rounded-full bg-white/[0.08]"><div className="h-1.5 rounded-full" style={{ width: `${value ?? 0}%`, background: color }} /></div>
    </div>
  );
}
