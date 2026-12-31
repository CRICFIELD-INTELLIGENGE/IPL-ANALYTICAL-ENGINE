// League-wide impact leaderboard (/api/impact/leaderboard). Same model as the player page: ball-by-ball runs above
// an average player in the same situation, plus the value of wickets. Names open the player's Performance tab.
import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { playerSlug } from "@/lib/aggregates";

interface Row { playerId: number; player: string; balls: number; matches: number; runs: number; xRuns: number; rae: number; outs: number; realDar: number; xDar: number; impact: number; per100: number }
interface Resp { role: "bat" | "bowl"; minBalls: number; qualified: number; top: Row[]; bottom: Row[]; model: { balls: number; matches: number; seasons: [number, number] } }

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
const SEASONS = Array.from({ length: 19 }, (_, i) => 2026 - i);

export function ImpactLeaderboard() {
  const [role, setRole] = useState<"bat" | "bowl">("bat");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const qs = new URLSearchParams({ role, limit: "30" });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  const q = useQuery({ queryKey: ["impact-lb", qs.toString()], queryFn: () => apiGet<Resp>(`/api/impact/leaderboard?${qs}`), staleTime: 300_000, placeholderData: (p) => p });
  const d = q.data;
  const max = Math.max(1, ...(d?.top.map((r) => r.impact) ?? [1]));
  const sel = "rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-bold text-white/70";
  const dar = (r: Row) => (role === "bat" ? -(r.realDar - r.xDar) : r.realDar - r.xDar);
  const rae = (r: Row) => (role === "bat" ? r.rae : -r.rae);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-white/90"><span className="mr-2 inline-block h-3 w-1 rounded-sm bg-primary align-middle" />Impact leaders</h2>
          <p className="mt-0.5 text-[10px] text-white/35">Runs worth, against an average IPL player in the same over, wickets down, innings, season and ground, and against the same quality of opposition. Wickets count at what they cost the batting side.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([["bat", "Batters"], ["bowl", "Bowlers"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setRole(k)} className={`rounded-full border px-3 py-1 text-[11px] font-bold ${role === k ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/45 hover:text-white"}`}>{l}</button>))}
          <select aria-label="From season" value={from} onChange={(e) => setFrom(e.target.value)} className={sel}><option value="">From: any</option>{SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          <select aria-label="To season" value={to} onChange={(e) => setTo(e.target.value)} className={sel}><option value="">To: any</option>{SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        </div>
      </div>
      {!d ? <p className="text-white/40">Loading…</p> : (
        <div className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
          <div className="mb-2 grid grid-cols-[2rem_minmax(7rem,1.2fr)_3fr_5rem_5rem_4rem] items-center gap-2 text-[9px] font-black uppercase tracking-widest text-white/30">
            <span>#</span><span>Player</span><span>Impact</span><span className="text-right">{role === "bat" ? "Runs vs exp." : "Saved vs exp."}</span><span className="text-right">{role === "bat" ? "Outs avoided" : "Wkt value"}</span><span className="text-right">Per 100</span>
          </div>
          <div className="space-y-1.5">{d.top.map((r, i) => (
            <div key={r.playerId} className="grid grid-cols-[2rem_minmax(7rem,1.2fr)_3fr_5rem_5rem_4rem] items-center gap-2 text-[11px]">
              <span className="font-bold text-white/35">{i + 1}</span>
              <Link href={`/players/${playerSlug(r.player)}?tab=performance`} className="truncate font-bold text-white hover:text-primary">{r.player}</Link>
              <div className="flex items-center gap-2"><div className="h-2 flex-1 rounded-full bg-white/5"><div className="h-2 rounded-full bg-emerald-400/70" style={{ width: `${(r.impact / max) * 100}%` }} /></div><b className="w-14 text-right text-emerald-400">{signed(r.impact)}</b></div>
              <span className={`text-right ${rae(r) >= 0 ? "text-white/70" : "text-rose-300"}`}>{signed(rae(r))}</span>
              <span className={`text-right ${dar(r) >= 0 ? "text-white/70" : "text-rose-300"}`}>{signed(dar(r))}</span>
              <span className="text-right text-white/50">{signed(r.per100)}</span>
            </div>))}</div>
          <p className="mt-3 text-[10px] text-white/30">{d.qualified} {role === "bat" ? "batters faced" : "bowlers bowled"} at least {d.minBalls} balls in this range. IPL {d.model.seasons[0]}–{d.model.seasons[1]}, {d.model.balls.toLocaleString()} balls. {role === "bowl" ? "Bowling impact swings a lot over short spans, so read careers before single seasons." : ""}</p>
        </div>
      )}
    </div>
  );
}
