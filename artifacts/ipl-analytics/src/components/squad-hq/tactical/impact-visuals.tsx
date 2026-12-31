// Impact Player + Playbook visuals: era shift bars, IPV diverging bars, league comparison bars, XI cards, departure bars.
import { Link } from "wouter";
import { playerSlug } from "@/lib/aggregates";

const GOOD = "#34d399", BAD = "#f87171";
const tile = "rounded-2xl border border-white/5 bg-white/[0.02]";
const cap = "text-[9px] font-black uppercase tracking-widest text-white/30";

export function EraShift({ rows }: { rows: { label: string; pre: number; post: number; suffix: string }[] }) {
  return (
    <div className="mt-3 grid gap-1.5">
      {rows.map((r) => {
        const max = Math.max(r.pre, r.post, 0.0001), delta = Number((r.post - r.pre).toFixed(2));
        return (
          <div key={r.label} className={`${tile} px-3 py-2`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-black text-white/85">{r.label}</span>
              <span className="text-[11px] font-black tabular-nums" style={{ color: delta >= 0 ? GOOD : BAD }}>{delta >= 0 ? "+" : ""}{delta}{r.suffix}</span>
            </div>
            {([["2018–22", r.pre, "#94a3b8"], ["2023–26", r.post, "var(--team-accent)"]] as const).map(([lab, v, c]) => (
              <div key={lab} className="mt-1 flex items-center gap-2">
                <span className="w-12 shrink-0 text-[9px] font-black uppercase tracking-widest text-white/30">{lab}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: c, opacity: 0.85 }} /></div>
                <span className="w-14 shrink-0 text-right text-[11px] font-black tabular-nums text-white/80">{v}{r.suffix}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

type Rank = { player: string; ipMatches: number; runs: number; sr: number | null; wickets: number; econ: number | null; ipv: number };
export function IpvRankings({ rows }: { rows: Rank[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.ipv)));
  return (
    <div className="mt-3 grid gap-1.5">
      {rows.map((r) => (
        <div key={r.player} className={`${tile} px-3 py-2`}>
          <div className="flex items-center justify-between gap-2">
            <Link href={`/players/${playerSlug(r.player)}`} className="truncate text-[13px] font-black text-white hover:text-[var(--team-accent)]">{r.player}</Link>
            <span className="shrink-0 text-base font-black tabular-nums" style={{ color: r.ipv >= 0 ? GOOD : BAD }}>{r.ipv >= 0 ? "+" : ""}{r.ipv}</span>
          </div>
          <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/5">
            <div className="flex w-1/2 justify-end"><div className="h-full" style={{ width: `${r.ipv < 0 ? (Math.abs(r.ipv) / max) * 100 : 0}%`, background: BAD, opacity: 0.85 }} /></div>
            <div className="w-1/2"><div className="h-full" style={{ width: `${r.ipv > 0 ? (r.ipv / max) * 100 : 0}%`, background: GOOD, opacity: 0.85 }} /></div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 text-[10px] font-bold text-white/40">
            <span>{r.ipMatches} Impact appearances</span>
            {r.runs > 0 && <span>bat <b className="text-white/70">{r.runs}</b> runs · SR {r.sr ?? "—"}</span>}
            {r.econ != null && <span>bowl <b className="text-white/70">{r.wickets}</b> wkts · econ {r.econ}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

type League = { team: string; subsUsed: number; matches: number; batImpactPct: number; bowlImpactPct: number; winPct: number; flexScore: number };
export function LeagueImpact({ rows, team }: { rows: League[]; team: string }) {
  const maxFlex = Math.max(1, ...rows.map((r) => r.flexScore));
  return (
    <div className="mt-3 space-y-1.5">
      {rows.map((r) => (
        <div key={r.team} className={`${tile} flex items-center gap-3 px-3 py-2 ${r.team === team ? "!border-[var(--team-accent)]/60 bg-[var(--team-accent)]/10" : ""}`}>
          <Link href={`/team/${r.team}`} className="w-10 shrink-0 text-[12px] font-black text-white hover:text-[var(--team-accent)]">{r.team}</Link>
          <div className="min-w-0 flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-[var(--team-accent)]" style={{ width: `${(r.flexScore / maxFlex) * 100}%`, opacity: 0.85 }} /></div>
            <div className="mt-1 text-[9px] font-bold text-white/35">{r.subsUsed}/{r.matches} subs · {r.batImpactPct}% bat / {r.bowlImpactPct}% bowl</div>
          </div>
          <div className="text-right"><div className="text-[13px] font-black tabular-nums text-white">{r.flexScore}</div><div className={cap}>flex</div></div>
          <div className="w-12 text-right"><div className="text-[13px] font-black tabular-nums" style={{ color: GOOD }}>{r.winPct}%</div><div className={cap}>win</div></div>
        </div>
      ))}
    </div>
  );
}

type Slot = { pos: number; player: string; role: string; status?: string; vacant?: boolean; overseas?: boolean };
export function XiCards({ xi }: { xi: Slot[] }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {xi.map((s) => (
        <div key={s.pos} className={`${tile} flex items-center gap-3 px-3 py-2 ${s.vacant ? "border-dashed !border-amber-300/30" : ""}`}>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[11px] font-black text-white/50">{s.pos}</span>
          <div className="min-w-0 flex-1">
            {s.vacant ? <span className="text-[13px] font-black text-amber-300">To be bought</span>
              : <Link href={`/players/${playerSlug(s.player)}`} className="block truncate text-[13px] font-black text-white hover:text-[var(--team-accent)]">{s.player}{s.overseas && <span className="ml-1.5 rounded bg-white/10 px-1 text-[8px] font-black text-white/60">OS</span>}</Link>}
            <div className="truncate text-[10px] font-bold text-white/40">{s.role}</div>
          </div>
          {!s.vacant && s.status && <span className="shrink-0 rounded-full border border-white/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-white/50">{s.status}</span>}
        </div>
      ))}
    </div>
  );
}

type Dep = { player: string; batRunSharePct: number; ppBowlSharePct: number; midBowlSharePct: number; deathBowlSharePct: number };
export function DepartureBars({ rows }: { rows: Dep[] }) {
  return (
    <div className="mt-3 grid gap-2 md:grid-cols-2">
      {rows.map((d) => (
        <div key={d.player} className={`${tile} p-3`}>
          <Link href={`/players/${playerSlug(d.player)}`} className="text-[13px] font-black text-white hover:text-[var(--team-accent)]">{d.player}</Link>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {([["Runs", d.batRunSharePct], ["Powerplay", d.ppBowlSharePct], ["Middle", d.midBowlSharePct], ["Death", d.deathBowlSharePct]] as const).map(([l, v]) => (
              <div key={l}>
                <div className="flex items-baseline justify-between"><span className={cap}>{l}</span><span className="text-[11px] font-black tabular-nums text-white/80">{v > 0 ? `${v}%` : "—"}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-[var(--team-accent)]" style={{ width: `${Math.min(100, v * 2.5)}%`, opacity: v > 0 ? 0.85 : 0 }} /></div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
