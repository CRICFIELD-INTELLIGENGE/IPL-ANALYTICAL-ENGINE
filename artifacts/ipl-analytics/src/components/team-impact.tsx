// Squad impact for a franchise (/api/impact/team): the same ball-by-ball model as the player page, summed over
// everyone who batted or bowled for the side. Follows the team page filter bar.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { card, Heading, Player } from "@/components/hub/hub-ui";
import { Diverge } from "@/components/player/impact-panel";
import { Zap } from "lucide-react";

interface Row { player: string; balls: number; matches: number; runs: number; xRuns: number; rae: number; outs: number; realDar: number; xDar: number; impact: number; per100: number }
interface Side { summary: Row; byPhase: (Row & { phase: string })[]; bySeason: (Row & { season: string })[]; top: Row[]; bottom: Row[] }
interface Resp { bat: Side | null; bowl: Side | null }

const sg = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
const tone = (n: number) => (n >= 0 ? "text-emerald-400" : "text-rose-400");
const cap = "text-[9px] font-black uppercase tracking-widest text-white/30";

/** Phone-only chip row: shows one block at a time so the tab is not one long scroll. Hidden from lg up, where every block shows. */
function Chips<T extends string>({ items, value, onChange, label }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 lg:hidden">
      {items.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={`flex-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-bold ${value === k ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc]"}`}>{l}</button>
      ))}
    </div>
  );
}

/** Impact is in runs per 100 balls against an average IPL side. Rating = 50 + 5 x that, kept to 0-100, so 50 is "average". */
const rate = (per100: number) => Math.max(0, Math.min(100, Math.round(50 + per100 * 5)));
const verdict = (n: number) => (n >= 70 ? "Elite" : n >= 58 ? "Strong" : n >= 42 ? "Average" : n >= 30 ? "Below average" : "Weak");

function Gauge({ value, label, size = 96 }: { value: number | null; label: string; size?: number }) {
  const r = size / 2 - 8, c = 2 * Math.PI * r, v = value ?? 0;
  return (
    <div className="flex flex-col items-center gap-1" aria-label={`${label}: ${value ?? "no"} out of 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="7" />
        {value != null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--team-accent)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
        <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fill="white" fontWeight="900" fontSize={size * 0.3}>{value ?? "–"}</text>
      </svg>
      <div className="text-center"><div className="text-[11px] font-black uppercase tracking-widest text-white/80">{label}</div>{value != null && <div className={cap}>{verdict(value)}</div>}</div>
    </div>
  );
}

/** 0-100 bar with a tick at 50, the average side. */
function Meter({ v }: { v: number }) {
  return (
    <div className="relative h-2 rounded-full bg-white/[0.06]">
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${v}%`, background: "linear-gradient(90deg, color-mix(in srgb, var(--team-accent) 40%, transparent), var(--team-accent))" }} />
      <div className="absolute -bottom-0.5 -top-0.5 left-1/2 w-px bg-white/45" />
    </div>
  );
}
const score = (v: number) => <span className={`text-right font-black tabular-nums ${v >= 50 ? "text-white" : "text-rose-300"}`}>{v}</span>;

function Column({ title, sub, side }: { title: string; sub: string; side: Side | null }) {
  if (!side) return <section className={card}><Heading icon={Zap} title={title} sub={sub} /><p className="text-sm text-white/50">No balls fit these filters.</p></section>;
  const s = side.summary;
  return (
    <section className={`${card} space-y-5`}>
      <div className="flex items-center justify-between gap-3">
        <Heading icon={Zap} title={title} sub={sub} />
        <Gauge value={rate(s.per100)} label="Rating" size={84} />
      </div>
      {side.byPhase.length > 0 && (
        <div className="space-y-2">
          <div className={cap}>By phase</div>
          {side.byPhase.map((x) => (
            <div key={x.phase} className="grid grid-cols-[5.5rem_1fr_2rem] items-center gap-2 text-[11px]">
              <span className="font-bold text-white/80">{x.phase}</span><Meter v={rate(x.per100)} />{score(rate(x.per100))}
            </div>))}
        </div>
      )}
      {side.bySeason.length > 1 && (
        <div className="space-y-1.5">
          <div className={cap}>By season</div>
          {side.bySeason.map((x) => (
            <div key={x.season} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-[11px]">
              <span className="font-bold text-white/60">{x.season}</span><Meter v={rate(x.per100)} />{score(rate(x.per100))}
            </div>))}
        </div>
      )}
      <div className="space-y-1.5">
        <div className={cap}>Who drives it</div>
        {[...side.top, ...side.bottom].map((x) => (
          <div key={x.player} className="grid grid-cols-[minmax(6rem,1fr)_2fr_2rem] items-center gap-2 text-[11px]">
            <Player name={x.player} /><Meter v={rate(x.per100)} />{score(rate(x.per100))}
          </div>))}
      </div>
    </section>
  );
}

interface WpaRow { player: string; balls: number; wpa: number; per100: number }
interface WpaResp { total: number; qualified: number; top: WpaRow[]; bottom: WpaRow[] }
const sg2 = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2)}`;

function WpaSide({ title, role, code, qs }: { title: string; role: "bat" | "bowl"; code: string; qs: string }) {
  const url = `/api/wpa/leaderboard?role=${role}&team=${code}&minBalls=60&limit=5${qs ? `&${qs}` : ""}`;
  const q = useQuery({ queryKey: ["wpa-team", url], queryFn: () => apiGet<WpaResp>(url), staleTime: 300_000, placeholderData: (p) => p });
  const d = q.data;
  if (!d) return <div className="text-sm text-white/40">{q.isLoading ? "Loading…" : "Not available."}</div>;
  // bottom is worst first; show the worst few that are not already in the top list
  const seen = new Set(d.top.map((x) => x.player));
  const rows = [...d.top, ...d.bottom.filter((x) => !seen.has(x.player) && x.wpa < 0).slice(0, 3).reverse()];
  const max = Math.max(0.1, ...rows.map((x) => Math.abs(x.wpa)));
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between"><div className={cap}>{title}</div><div className={`text-sm font-black ${tone(d.total)}`}>{sg2(d.total)} wins</div></div>
      {rows.length === 0 && <p className="text-sm text-white/40">No one has 60 balls under these filters.</p>}
      {rows.map((x) => (
        <div key={x.player} className="grid grid-cols-[minmax(6rem,1fr)_2fr_3.5rem] items-center gap-2 text-[11px]">
          <Player name={x.player} /><Diverge v={x.wpa} max={max} /><span className={`text-right font-bold ${tone(x.wpa)}`}>{sg2(x.wpa)}</span>
        </div>))}
    </div>
  );
}

function TeamWpa({ code, qs }: { code: string; qs: string }) {
  const [side, setSide] = useState<"bat" | "bowl">("bat");
  return (
    <section className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Heading icon={Zap} title="Win probability added" sub="Each ball's change in the chance of winning, summed per player. Wins, not runs." />
        <a href="/methodology#wpa" className="text-[10px] font-black uppercase tracking-widest text-[var(--team-accent)] underline">How it works</a>
      </div>
      <Chips<"bat" | "bowl"> label="Batters or bowlers" value={side} onChange={setSide} items={[["bat", "Batters"], ["bowl", "Bowlers"]] as const} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className={side === "bat" ? "" : "hidden lg:block"}><WpaSide title="Batters" role="bat" code={code} qs={qs} /></div>
        <div className={side === "bowl" ? "" : "hidden lg:block"}><WpaSide title="Bowlers" role="bowl" code={code} qs={qs} /></div>
      </div>
      <p className="text-[10px] leading-snug text-white/35">The total is everyone who batted or bowled for the side. Players with under 60 balls are not listed but still count in the total. Run-outs that cannot be split between two players are left out.</p>
    </section>
  );
}

export function TeamImpact({ code, qs }: { code: string; qs: string }) {
  const [blk, setBlk] = useState<"bat" | "bowl" | "wpa">("bat");
  const url = `/api/impact/team?team=${code}${qs ? `&${qs}` : ""}`;
  const q = useQuery({ queryKey: ["impact-team", url], queryFn: () => apiGet<Resp>(url), staleTime: 300_000, placeholderData: (p) => p });
  const d = q.data;
  if (q.isLoading) return <p className="text-white/40">Loading…</p>;
  if (!d) return <div className={card}><p className="text-sm text-white/70">Couldn’t load impact. The stats service may be unavailable.</p></div>;
  const rb = d.bat ? rate(d.bat.summary.per100) : null, rl = d.bowl ? rate(d.bowl.summary.per100) : null;
  const parts = [rb, rl].filter((x): x is number => x != null);
  const rw = parts.length ? Math.round(parts.reduce((x, y) => x + y, 0) / parts.length) : null;
  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-around gap-4`}>
        <Gauge value={rb} label="Batting" />
        <Gauge value={rw} label="Squad" size={116} />
        <Gauge value={rl} label="Bowling" />
        <p className="w-full text-center text-[11px] leading-snug text-white/45">Every score is out of 100. 50 is an average IPL side in the same situations; each extra run per 100 balls adds 5 points. Wickets count, batting and bowling.</p>
      </div>
      <Chips<"bat" | "bowl" | "wpa"> label="Impact sections" value={blk} onChange={setBlk} items={[["bat", "Batting"], ["bowl", "Bowling"], ["wpa", "Win probability"]] as const} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={blk === "bat" ? "" : "hidden lg:block"}><Column title="Batting impact" sub="Runs above expected, minus the cost of wickets lost" side={d.bat} /></div>
        <div className={blk === "bowl" ? "" : "hidden lg:block"}><Column title="Bowling impact" sub="Runs saved and wickets worth, against expected" side={d.bowl} /></div>
      </div>
      <div className={blk === "wpa" ? "" : "hidden lg:block"}><TeamWpa code={code} qs={qs} /></div>
    </div>
  );
}
