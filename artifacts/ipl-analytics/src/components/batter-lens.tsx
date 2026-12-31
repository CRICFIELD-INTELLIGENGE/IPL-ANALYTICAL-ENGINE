// Player page → Batter Lens: every IPL ball the batter faced, filterable, with a pitch grid,
// wagon wheel, outcome splits, impact (RAA) trajectory, first-5-balls and entry points.
// Labels (length, line, shot, zone) are commentary-derived, not ball tracking: there is no
// ball height (no beehive) and too little speed data for speed bands, so neither is shown.
import { useMemo, useState } from "react";
import { useSearch } from "wouter";
import { useLensPlayer, type LensBalls, type LensMeta } from "@/lib/batter-lens-data";

type Filters = { from: number; to: number; type: "all" | "pace" | "spin"; phase: "all" | "pp" | "mid" | "death"; length: number; line: number; shot: number };
type Lens = "length" | "line" | "shot";
const PHASES = ["Powerplay", "Middle", "Death"];
const phaseOf = (over: number) => (over < 6 ? 0 : over < 15 ? 1 : 2);

const Card = ({ title, note, children, className = "" }: { title: string; note?: string; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-xl border border-white/10 bg-white/[0.02] p-4 min-w-0 ${className}`}>
    <h3 className="text-[11px] font-black uppercase tracking-widest text-white/80">{title}</h3>
    {note && <p className="text-[10px] text-white/40 mt-0.5 mb-3">{note}</p>}
    {children}
  </section>
);
const sr = (runs: number, balls: number) => (balls ? ((runs / balls) * 100).toFixed(1) : "—");
const per100 = (x: number, balls: number) => (balls ? `${x / balls >= 0 ? "+" : ""}${(x / balls).toFixed(1)}` : "—");

/** Indices of balls passing the filters. */
function select(b: LensBalls, f: Filters, ignore: Partial<Record<keyof Filters, true>> = {}) {
  const out: number[] = [];
  for (let i = 0; i < b.s.length; i++) {
    if (b.s[i] < f.from || b.s[i] > f.to) continue;
    if (!ignore.type && f.type !== "all" && b.p[i] !== (f.type === "pace" ? 0 : 1)) continue;
    if (!ignore.phase && f.phase !== "all" && phaseOf(b.o[i]) !== ["pp", "mid", "death"].indexOf(f.phase)) continue;
    if (!ignore.length && f.length >= 0 && b.l[i] !== f.length) continue;
    if (!ignore.line && f.line >= 0 && b.n[i] !== f.line) continue;
    if (!ignore.shot && f.shot >= 0 && b.h[i] !== f.shot) continue;
    out.push(i);
  }
  return out;
}
type Agg = { balls: number; runs: number; outs: number; x: number; dots: number; bnd: number; ones: number };
function agg(b: LensBalls, idx: number[]): Agg {
  const a = { balls: 0, runs: 0, outs: 0, x: 0, dots: 0, bnd: 0, ones: 0 };
  for (const i of idx) { a.balls++; a.runs += b.r[i]; a.outs += b.w[i]; a.x += b.x[i]; if (b.r[i] === 0) a.dots++; if (b.r[i] === 4 || b.r[i] === 6) a.bnd++; if (b.r[i] >= 1 && b.r[i] <= 3) a.ones++; }
  return a;
}

function Trajectory({ b, idx }: { b: LensBalls; idx: number[] }) {
  const N = 30;
  const series = [0, 1].map(type => {
    let sx = 0, sn = 0;
    const byBall = Array.from({ length: N }, () => ({ x: 0, n: 0 }));
    for (const i of idx) { if (b.p[i] !== type || b.f[i] > N) continue; byBall[b.f[i] - 1].x += b.x[i]; byBall[b.f[i] - 1].n++; }
    return byBall.map(v => { sx += v.x; sn += v.n; return sn >= 20 ? sx / sn / 100 : null; });
  });
  const vals = series.flat().filter((v): v is number => v !== null);
  if (!vals.length) return <p className="text-[11px] text-white/40">Not enough balls for this selection.</p>;
  const lo = Math.min(-0.3, ...vals), hi = Math.max(0.3, ...vals);
  const W = 420, H = 160, X = (k: number) => 30 + (k / (N - 1)) * (W - 40), Y = (v: number) => 10 + ((hi - v) / (hi - lo)) * (H - 30);
  const line = (s: (number | null)[]) => s.map((v, k) => (v === null ? "" : `${X(k)},${Y(v)}`)).filter(Boolean).join(" ");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Cumulative runs above average by ball faced, pace and spin">
        <line x1={30} x2={W - 10} y1={Y(0)} y2={Y(0)} stroke="rgba(255,255,255,0.25)" strokeDasharray="3 3" />
        {[1, 5, 10, 15, 20, 25, 30].map(k => <text key={k} x={X(k - 1)} y={H - 4} fontSize="9" fill="rgba(255,255,255,0.4)" textAnchor="middle">{k}</text>)}
        {[hi, 0, lo].map(v => <text key={v} x={26} y={Y(v) + 3} fontSize="9" fill="rgba(255,255,255,0.4)" textAnchor="end">{v.toFixed(2)}</text>)}
        <polyline points={line(series[0])} fill="none" stroke="#38bdf8" strokeWidth={2} />
        <polyline points={line(series[1])} fill="none" stroke="#f59e0b" strokeWidth={2} />
      </svg>
      <div className="flex gap-4 text-[10px] text-white/60"><span><i className="inline-block w-3 h-0.5 bg-sky-400 align-middle mr-1" />vs pace</span><span><i className="inline-block w-3 h-0.5 bg-amber-500 align-middle mr-1" />vs spin</span><span className="text-white/40">x = nth ball of the innings · y = cumulative mean RAA per ball (shown once 20+ balls)</span></div>
    </div>
  );
}

function EntryPoints({ e, from, to }: { e: { s: number[]; e: number[] }; from: number; to: number }) {
  const balls = e.e.filter((_, i) => e.s[i] >= from && e.s[i] <= to);
  if (!balls.length) return <p className="text-[11px] text-white/40">No innings in this range.</p>;
  const bins = new Array(20).fill(0);
  for (const v of balls) bins[Math.min(19, Math.floor(v / 6))]++;
  const sorted = [...balls].sort((a, b) => a - b), median = sorted[Math.floor(sorted.length / 2)];
  const max = Math.max(...bins);
  return (
    <div>
      <div className="flex items-end gap-0.5 h-24">
        {bins.map((n, k) => <div key={k} className="flex-1 rounded-t" style={{ height: `${(n / max) * 100}%`, background: "rgba(167,139,250,0.75)" }} title={`Came in during over ${k + 1}: ${n} innings`} />)}
      </div>
      <div className="flex justify-between text-[9px] text-white/40 mt-1"><span>Over 1</span><span>10</span><span>20</span></div>
      <p className="text-[11px] text-white/70 mt-2">{balls.length} innings · median entry: ball {median} of the innings (over {Math.floor(median / 6) + 1}). Uses the season range only.</p>
    </div>
  );
}

/** The three views the filtered breakdown does not have: impact trajectory, first five balls, entry points. Follows the player page's filter rail. */
export function LensExtras({ names }: { names: (string | null | undefined)[] }) {
  const { player, missing } = useLensPlayer(names);
  const b = player.data?.balls;
  const seasons = useMemo(() => (b ? [...new Set(b.s)].sort((x, y) => x - y) : []), [b]);
  const rail = new URLSearchParams(useSearch());
  const from = Number(rail.get("from")) || seasons[0], to = Number(rail.get("to")) || seasons.at(-1)!;
  const phase: Filters["phase"] = ({ powerplay: "pp", middle: "mid", death: "death" } as const)[rail.get("phase") as "powerplay"] ?? "all";
  const idx = useMemo(() => (b && seasons.length ? select(b, { from, to, type: "all", phase, length: -1, line: -1, shot: -1 }) : []), [b, seasons, from, to, phase]);
  const unsupported = ["inn", "opp", "venue"].filter((k) => rail.get(k));

  if (player.isError) return <p role="alert" className="text-sm text-rose-300/80">Batter Lens data could not be loaded.</p>;
  if (missing) return <p className="text-sm text-white/50">No IPL balls faced on record for this player.</p>;
  if (!b || !seasons.length) return <p className="text-sm text-white/40 font-mono">Crunching deliveries…</p>;
  if (!idx.length) return <p className="text-sm text-white/50">No balls match these filters. Loosen a filter on the left.</p>;

  const first5 = [0, 1].map(t => agg(b, idx.filter(i => b.p[i] === t && b.f[i] <= 5)));
  return (
    <div className="flex flex-col gap-3">
      {unsupported.length > 0 && <p className="text-[10px] text-amber-300/80">Innings, opposition and ground are not in this ball file, so they are not applied here.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card title="Impact trajectory" note="Cumulative mean runs above average as the innings develops."><Trajectory b={b} idx={idx} /></Card>
        <div className="flex flex-col gap-4">
          <Card title="First 5 balls" note="Mean runs above average per ball over each innings' first five balls.">
            <div className="grid grid-cols-2 gap-2">
              {["Pace", "Spin"].map((t, k) => (
                <div key={t} className="rounded-lg border border-white/10 p-3 text-center">
                  <div className={`text-xl font-black ${first5[k].x >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{first5[k].balls ? (first5[k].x / first5[k].balls / 100).toFixed(2) : "—"}</div>
                  <div className="text-[10px] text-white/50">vs {t.toLowerCase()} · {first5[k].balls} balls · SR {sr(first5[k].runs, first5[k].balls)}</div>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Entry points" note="The innings ball when he walked in."><EntryPoints e={player.data!.entries} from={from} to={to} /></Card>
        </div>
      </div>
      <p className="text-[10px] text-white/30">IPL ball-by-ball (Cricsheet). Runs above average: runs off the bat minus the average for that innings, over and wickets-down state (season-adjusted), with a dismissal costing the runs it removes from the innings.</p>
    </div>
  );
}
