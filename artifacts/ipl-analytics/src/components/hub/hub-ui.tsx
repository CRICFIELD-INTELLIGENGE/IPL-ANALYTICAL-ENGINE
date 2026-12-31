/** Shared building blocks for the Team and Player pages. Same palette as the Teams page: GlassCard sections, faint-border stat tiles, `--team-accent` highlights, green/red for good/bad. */
import { Link } from "wouter";
import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { Target } from "lucide-react";
import { playerSlug, venueHref } from "@/lib/aggregates";
import { TEAM_REGISTRY } from "@/lib/team-context";
import { TeamLogo } from "@/components/team-logo";

export type N = number | null;
export const card = "glass rounded-xl p-4 sm:p-6 overflow-hidden";
export const eyebrow = "text-xs font-black uppercase tracking-widest text-white/70";
const tile = "hub-tile bg-white/[0.02] border border-white/5 rounded-xl sm:rounded-2xl p-2 sm:p-4";
const tileLabel = "text-[9px] font-black uppercase tracking-wider sm:tracking-widest leading-tight text-white/30 sm:truncate";
export const f = (n: N | undefined, d = 1) => (n == null ? "–" : n.toFixed(d));
export const pc = (n: N | undefined) => (n == null ? "–" : `${n.toFixed(1)}%`);
export const date = (s: string) => { const d = new Date(s.replace(/\//g, "-")); return Number.isNaN(+d) ? s : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
export const resColor = (r: string) => (r === "W" ? "text-emerald-300" : r === "L" ? "text-rose-300" : "text-slate-400");

/** tone: "good" green, "bad" red, "accent" team colour — as on the Teams page tiles. */
export function Stat({ label, value, sub, tone, pct, icon: Ghost }: { label: string; value: string | number; sub?: string; tone?: "good" | "bad" | "accent"; pct?: number | null; icon?: ComponentType<{ className?: string }> }) {
  const color = tone === "good" ? "#34d399" : tone === "bad" ? "#f87171" : tone === "accent" ? "var(--team-accent)" : undefined;
  return <div className={tile}>{Ghost && <Ghost className="hub-tile-ghost" aria-hidden="true" />}<div className={tileLabel}>{label}</div><div className="hub-val mt-0.5 sm:mt-1 text-base sm:text-xl font-black tabular-nums leading-tight text-white" style={color ? { color } : undefined}>{value}</div>{pct != null && <div className="mt-2 h-1 rounded-full bg-white/5"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color ?? "var(--team-accent)" }} /></div>}{sub && <div className="mt-1 truncate text-[10px] font-bold text-white/35">{sub}</div>}</div>;
}
/** Card title, same as Phase Profile / Conditions / Pace vs Spin on the Teams page: team-coloured icon, caps title, muted subtitle. */
export function Heading({ title, sub, icon: Icon = Target }: { title: string; sub?: string; icon?: ComponentType<{ className?: string; style?: CSSProperties }> }) {
  return <div className="mb-3.5 sm:mb-5"><Icon className="hub-ghost" aria-hidden="true" /><h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-white/80 sm:gap-2 sm:text-sm sm:tracking-widest"><Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" style={{ color: "var(--team-accent)" }} />{title}</h3>{sub && <p className="mt-1 text-[10px] font-bold text-white/40">{sub}</p>}</div>;
}
export function Table({ head, rows }: { head: string[]; rows: (string | number | ReactNode)[][] }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-left text-[13px]">
      <thead className="text-[10px] font-black uppercase tracking-widest text-white/30"><tr>{head.map((h, i) => <th key={h} className={`py-2 pr-3 font-black ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-white/5 text-white/80">{r.map((c, j) => <td key={j} className={`py-2 pr-3 tabular-nums ${j ? "text-right" : "font-bold text-white"}`}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
/** Link to the player hub by canonical id. */
/** Every name on the page is a link to that entity's own page: dotted underline, team colour on hover. */
export const entityLink = "underline decoration-dotted decoration-white/25 underline-offset-[3px] hover:text-[var(--team-accent)] hover:decoration-[var(--team-accent)]";
export const Player = ({ name }: { id?: number; name: string }) => <Link href={`/players/${playerSlug(name)}`} className={entityLink}>{name}</Link>;
export const Venue = ({ name }: { name: string }) => <Link href={venueHref(name)} className={entityLink}>{name}</Link>;
/** A franchise code links to its team page; codes without one (defunct sides) stay plain text. */
export const Team = ({ code }: { code: string }) => code in TEAM_REGISTRY ? <Link href={`/team/${code}`} className={entityLink}>{code}</Link> : <span>{code}</span>;
const filterLink = "shrink-0 text-[10px] font-black uppercase tracking-widest text-white/30 hover:text-[var(--team-accent)]";
/** Value with the comparison figure beneath; green when better. `lowerBetter` for runs conceded etc. */
export function Vs({ v, lg, lowerBetter = false, d = 2 }: { v: N; lg: N; lowerBetter?: boolean; d?: number }) {
  const better = v != null && lg != null && (lowerBetter ? v < lg : v > lg);
  const worse = v != null && lg != null && (lowerBetter ? v > lg : v < lg);
  return <span className="inline-block text-right"><span className={better ? "text-emerald-300" : worse ? "text-rose-300" : ""}>{f(v, d)}</span><span className="block text-[10px] text-slate-500">{f(lg, d)}</span></span>;
}

/** 20 bars with a dashed comparison line; hover or tap a bar for its numbers. */
export function OverBars({ rows, caption, detail }: { rows: { over: number; v: N; lg: N }[]; caption: string; detail: (i: number) => string }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.v ?? 0, r.lg ?? 0))) * 1.05;
  return (
    <div>
      <div className="flex h-44 items-end gap-1" role="img" aria-label={caption}>
        {rows.map((r, i) => (
          <button key={r.over} type="button" onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} aria-label={`Over ${r.over}`} className="relative flex h-full flex-1 items-end focus:outline-none focus-visible:ring-1 focus-visible:ring-white">
            <span className={`w-full rounded-t ${sel === i ? "ring-1 ring-white" : ""}`} style={{ height: `${((r.v ?? 0) / max) * 100}%`, background: "var(--team-accent)", opacity: r.over <= 6 ? 0.8 : r.over <= 15 ? 0.5 : 1 }} />
            <span className="absolute left-0 right-0 border-t border-dashed border-white/60" style={{ bottom: `${((r.lg ?? 0) / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-center text-[10px] text-slate-500">{rows.map((r) => <span key={r.over} className="flex-1">{r.over}</span>)}</div>
      <p className="mt-2 text-[10px] font-bold text-white/40">{caption} Dashed line: everyone else. Brighter bars = powerplay and death, softer = middle overs. Hover or tap a bar.</p>
      {sel != null && <div className="mt-3 rounded-xl border border-white/5 bg-white/[0.02] p-3 text-sm text-white/80">{detail(sel)}</div>}
    </div>
  );
}

export function TabBar({ tabs, active, onPick, label }: { tabs: readonly (readonly [string, string])[]; active: string; onPick: (k: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mt-3 sm:mt-5 flex flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible [scrollbar-width:none] gap-0.5 sm:gap-1 border-b border-white/10">
      {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={active === k} type="button" onClick={() => onPick(k)} className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-[13px] sm:text-sm font-bold ${active === k ? "border-[var(--team-accent)] text-white" : "border-transparent text-white/40 hover:text-white"}`}>{l}</button>)}
    </div>
  );
}

export const GOOD = "#34d399", BAD = "#f87171";
/** Green when better than the league, red when worse, team colour when level or unknown. */
export const vsLeague = (v: N | undefined, lg: N | undefined, lowerBetter = false) =>
  v == null || lg == null || v === lg ? "var(--team-accent)" : (lowerBetter ? v < lg : v > lg) ? GOOD : BAD;

/** One labelled bar, like a row of the Conditions card. `lg` draws the league mark on the same 0-100 scale. */
export function BarRow({ label, sub, value, pct, lg, color = "var(--team-accent)", foot }: { label: ReactNode; sub?: string; value: string; pct: N | undefined; lg?: N | undefined; color?: string; foot?: ReactNode }) {
  const w = (n: N | undefined) => `${Math.max(0, Math.min(100, n ?? 0))}%`;
  return (
    <div className="py-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 truncate font-bold text-white">{label}{sub && <span className="ml-2 text-[10px] font-bold text-white/40">{sub}</span>}</span>
        <span className="shrink-0 font-black tabular-nums" style={{ color }}>{value}</span>
      </div>
      <div className="relative mt-1 h-1.5 rounded-full bg-white/5">
        <div className="h-full rounded-full" style={{ width: w(pct), background: color }} />
        {lg != null && <span className="absolute -top-0.5 h-2.5 w-px bg-white/60" style={{ left: w(lg) }} title="League" />}
      </div>
      {foot && <div className="mt-1 text-[10px] font-bold text-white/35">{foot}</div>}
    </div>
  );
}

/** Ranked player row: big number, bar scaled to the leader, small stat chips. */
export function RankRow({ rank, who, value, unit, pct, chips }: { rank: number; who: ReactNode; value: string | number; unit: string; pct: number; chips: [string, string][] }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
      <span className="w-5 text-center text-[11px] font-black text-white/30">{rank}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-bold text-white">{who}</div>
        <div className="mt-1 h-1 rounded-full bg-white/5"><div className="h-full rounded-full" style={{ width: `${Math.max(3, pct)}%`, background: "var(--team-accent)" }} /></div>
      </div>
      <div className="hidden gap-3 sm:flex">{chips.map(([k, v]) => <div key={k} className="text-right"><div className="text-[9px] font-black uppercase tracking-widest text-white/30">{k}</div><div className="text-[12px] font-bold tabular-nums text-white/80">{v}</div></div>)}</div>
      <div className="w-16 text-right"><div className="text-lg font-black leading-none tabular-nums" style={{ color: "var(--team-accent)" }}>{value}</div><div className="text-[9px] font-black uppercase tracking-widest text-white/30">{unit}</div></div>
    </div>
  );
}

/** Won v lost split bar for one opponent. */
export function Duel({ label, won, lost, filterHref }: { label: string; won: number; lost: number; filterHref: string }) {
  const t = Math.max(1, won + lost);
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
      <div className="flex items-baseline justify-between gap-2 text-[13px]"><span className="flex min-w-0 flex-1 items-center gap-2 truncate font-bold text-white"><TeamLogo team={label} size="h-6 w-6 shrink-0" /><Team code={label} /></span><span className="ml-auto shrink-0 font-black tabular-nums text-white/80"><span style={{ color: GOOD }}>{won}</span> – <span style={{ color: BAD }}>{lost}</span></span><Link href={filterHref} className={filterLink}>Filter</Link></div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/5"><div style={{ width: `${(won / t) * 100}%`, background: GOOD }} /><div style={{ width: `${(lost / t) * 100}%`, background: BAD }} /></div>
    </div>
  );
}

/** A finished match: result badge, opponent, score, margin. */
export function MatchTile({ href, res, opp, score, note, when }: { href: string; res: string; opp: string; score?: string; note?: string; when: string }) {
  const c = res === "W" ? GOOD : res === "L" ? BAD : "#94a3b8";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5 hover:border-white/20">
      <Link href={href} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-black" style={{ background: `${c}26`, color: c }} title="Open the match">{res === "N" ? "NR" : res}</Link>
      <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 truncate text-[13px] font-bold text-white">v <TeamLogo team={opp} size="h-5 w-5 shrink-0" /><Team code={opp} /></span><Link href={href} className="block truncate text-[10px] font-bold text-white/40 hover:text-[var(--team-accent)]">{when}{note ? ` · ${note}` : ""}</Link></span>
      {score && <Link href={href} className="shrink-0 text-right text-[11px] font-bold tabular-nums text-white/60 hover:text-[var(--team-accent)]">{score}</Link>}
    </div>
  );
}
