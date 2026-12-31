// Ball-by-ball impact from /api/impact/player: runs above what an average player would make in the same
// situation, plus the value of wickets given or taken. Follows the same filter bar as the rest of the tab.
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { Head, cap, f1, tile } from "./ui";

interface Row { balls: number; matches: number; runs: number; xRuns: number; rae: number; outs: number; realDar: number; xDar: number; impact: number; per100: number }
interface RoleData { summary: Row; rank: { place: number; of: number; minBalls: number } | null; bySeason: (Row & { season: string })[]; byPhase: (Row & { phase: string })[] }
interface Resp { bat: RoleData | null; bowl: RoleData | null }

const signed = (n: number) => `${n > 0 ? "+" : ""}${f1(n)}`;
const tone = (n: number) => (n >= 0 ? "text-emerald-400" : "text-rose-400");

/** Signed bar: green to the right of the centre line when positive, red to the left when negative. */
export function Diverge({ v, max }: { v: number; max: number }) {
  const w = Math.min(50, (Math.abs(v) / max) * 50);
  return (
    <div className="relative h-2 rounded-full bg-white/5">
      <div className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
      <div className={`absolute inset-y-0 rounded-full ${v >= 0 ? "bg-emerald-400/70" : "bg-rose-400/70"}`} style={v >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
    </div>
  );
}

/** Shared with the win-probability card, which uses the same query to say how much of this sample it covers. */
export function useImpact(player: string, qs: string) {
  const url = `/api/impact/player?player=${encodeURIComponent(player)}${qs ? `&${qs}` : ""}`;
  return useQuery({ queryKey: ["impact-player", url], queryFn: () => apiGet<Resp>(url), staleTime: 300_000, placeholderData: (p) => p });
}

export function ImpactPanel({ player, role, qs }: { player: string; role: "bat" | "bowl"; qs: string }) {
  const q = useImpact(player, qs);
  const d = q.data?.[role];
  if (q.isLoading) return null;
  if (!d) return <div className={tile}><p className="text-sm text-white/60">No {role === "bat" ? "batting" : "bowling"} impact to show for these filters.</p></div>;
  const s = d.summary, bat = role === "bat";
  const dar = s.realDar - s.xDar;                 // wicket cost paid (batter) or imposed (bowler) beyond expectation, in runs
  const wicketValue = bat ? -dar : dar;           // positive = good for the player in both roles
  const runsValue = bat ? s.rae : -s.rae;
  const maxS = Math.max(1, ...d.bySeason.map((x) => Math.abs(x.impact)));
  const maxP = Math.max(1, ...d.byPhase.map((x) => Math.abs(x.impact)));
  return (
    <div className="space-y-4">
      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-sm:[&>*]:w-[74%] max-sm:[&>*]:shrink-0 max-sm:[&>*]:snap-start sm:grid sm:grid-cols-2 sm:gap-3 sm:overflow-visible lg:grid-cols-4">
        <div className={tile}>
          <div className={cap}>Impact</div>
          <div className={`mt-1 text-2xl font-black ${tone(s.impact)}`}>{signed(s.impact)}</div>
          <p className="mt-1 text-[10px] leading-snug text-white/40">runs better than an average player in the same situations · {signed(s.per100)} per 100 balls{d.rank ? ` · #${d.rank.place} of ${d.rank.of}` : ""}</p>
          <p className="mt-1 text-[10px] leading-snug text-white/55">= {signed(runsValue)} from {bat ? "runs scored" : "runs saved"} {signed(wicketValue)} from {bat ? "dismissals" : "wickets"}</p>
        </div>
        <div className={tile}>
          <div className={cap}>{bat ? "Runs vs expected" : "Runs saved vs expected"}</div>
          <div className={`mt-1 text-2xl font-black ${tone(runsValue)}`}>{signed(runsValue)}</div>
          <p className="mt-1 text-[10px] leading-snug text-white/40">{bat ? `${s.runs} runs scored; an average player would have made ${f1(s.xRuns)} off the same balls` : `${s.runs} runs conceded; an average bowler would have conceded ${f1(s.xRuns)} off the same balls`}</p>
        </div>
        <div className={tile}>
          <div className={cap}>{bat ? "Dismissals vs expected" : "Wickets vs expected"}</div>
          <div className={`mt-1 text-2xl font-black ${tone(wicketValue)}`}>{signed(wicketValue)}</div>
          <p className="mt-1 text-[10px] leading-snug text-white/40">{bat ? `Out ${s.outs} times, which cost ${f1(s.realDar)} runs. An average player in these situations would have cost ${f1(s.xDar)}.` : `${s.outs} wickets worth ${f1(s.realDar)} runs, against ${f1(s.xDar)} for an average bowler.`}</p>
        </div>
        <div className={tile}>
          <div className={cap}>Sample</div>
          <div className="mt-1 text-2xl font-black text-white">{s.balls}</div>
          <p className="mt-1 text-[10px] leading-snug text-white/40">balls {bat ? "faced" : "bowled"} in {s.matches} matches{!bat ? ". Bowling impact swings a lot over short spans, so trust careers over single seasons." : ""}</p>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={tile}>
          <Head title="Impact by season" sub="Runs worth each season. Right of the line is better than average." />
          <div className="space-y-1.5">{d.bySeason.map((x) => (
            <div key={x.season} className="grid grid-cols-[2.5rem_1fr_9rem] items-center gap-2 text-[11px]">
              <span className="font-bold text-white/60">{x.season}</span><Diverge v={x.impact} max={maxS} />
              <span className={`text-right font-bold ${tone(x.impact)}`}>{signed(x.impact)}<span className="ml-1 font-normal text-white/30">{x.balls} balls</span></span>
            </div>))}</div>
        </div>
        <div className={tile}>
          <Head title="Impact by phase" sub="Where the value comes from." />
          {d.byPhase.length ? (
            <div className="space-y-2">{d.byPhase.map((x) => (
              <div key={x.phase}>
                <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{x.phase}</span><span className={`font-bold ${tone(x.impact)}`}>{signed(x.impact)} <span className="font-normal text-white/35">· {signed(x.per100)}/100 · {x.balls} balls</span></span></div>
                <Diverge v={x.impact} max={maxP} />
              </div>))}</div>
          ) : <p className="text-[11px] text-white/40">The phase filter is on, so this is already one phase.</p>}
          <details className="mt-4 text-[11px] text-white/45">
            <summary className="cursor-pointer font-bold text-white/60">How impact is measured</summary>
            <p className="mt-2 leading-relaxed">Every ball is given an expected score from the over, wickets down, innings, season, ground and the quality of the bowler or batter on the other end. {bat ? "Impact = runs above expected, minus the extra runs lost to his dismissals compared with how often an average batter is out in those balls." : "Impact = the value of his wickets beyond what an average bowler takes in those balls, minus the extra runs he concedes."} A wicket is worth the runs a team loses by being one more down at that point of the innings: about 10 early on, almost nothing in the last overs. The baseline is the average IPL player, and all of it comes from our own ball-by-ball IPL data, 2008 onwards.</p>
          </details>
        </div>
      </div>
    </div>
  );
}
