// Win Probability Added from /api/wpa/player: how much each ball moved the batting side's chance of winning, credited
// to the batter and charged to the bowler. Shares the filter bar with Impact, so the two always describe the same balls.
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { apiGet } from "@/lib/discovery-api";
import { Head, cap, tile } from "./ui";
import { Diverge, useImpact } from "./impact-panel";

interface Part { balls: number; matches: number; wpa: number; per100: number; bySeason: { season: number; balls: number; wpa: number }[]; byPhase: { phase: string; balls: number; wpa: number }[] }
interface Resp { batting: Part | null; bowling: Part | null; total: number }

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
const tone = (n: number) => (n >= 0 ? "text-emerald-400" : "text-rose-400");
const PHASE: Record<string, string> = { powerplay: "Powerplay (1–6)", middle: "Middle (7–15)", death: "Death (16–20)" };

export function WpaPanel({ player, role, qs }: { player: string; role: "bat" | "bowl"; qs: string }) {
  const url = `/api/wpa/player?player=${encodeURIComponent(player)}${qs ? `&${qs}` : ""}`;
  const q = useQuery({ queryKey: ["wpa-player", url], queryFn: () => apiGet<Resp>(url), staleTime: 300_000, placeholderData: (p) => p });
  const d = role === "bat" ? q.data?.batting : q.data?.bowling;
  const imp = useImpact(player, qs).data?.[role]?.summary;
  if (q.isLoading) return null;
  if (!d) return null;
  const maxS = Math.max(0.1, ...d.bySeason.map((x) => Math.abs(x.wpa))), maxP = Math.max(0.1, ...d.byPhase.map((x) => Math.abs(x.wpa)));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_1fr_1fr]">
      <div className={tile}>
        <div className={cap}>Win probability added</div>
        <div className={`mt-1 text-2xl font-black ${tone(d.wpa)}`}>{signed(d.wpa)} wins</div>
        <p className="mt-1 text-[10px] leading-snug text-white/40">Each ball's change in the chance of winning, {role === "bat" ? "credited to the batter" : "charged to the bowler"} · {signed(d.per100)} per 100 balls · {imp && (imp.balls !== d.balls || imp.matches !== d.matches) ? `${d.balls} of the ${imp.balls} balls and ${d.matches} of the ${imp.matches} matches above. The win model skips matches with no result and any that were not 20 overs a side.` : `${d.balls} balls, ${d.matches} matches.`} <Link href="/methodology#wpa" className="text-primary underline">How it works</Link></p>
      </div>
      <div className={tile}>
        <Head title="By season" sub="Wins added each season." />
        <div className="space-y-1.5">{d.bySeason.map((x) => (
          <div key={x.season} className="grid grid-cols-[2.5rem_1fr_4.5rem] items-center gap-2 text-[11px]">
            <span className="font-bold text-white/60">{x.season}</span><Diverge v={x.wpa} max={maxS} />
            <span className={`text-right font-bold ${tone(x.wpa)}`}>{signed(x.wpa)}</span>
          </div>))}</div>
      </div>
      <div className={tile}>
        <Head title="By phase" sub="Where the wins came from." />
        <div className="space-y-1.5">{d.byPhase.map((x) => (
          <div key={x.phase} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2 text-[11px]">
            <span className="font-bold text-white/60">{PHASE[x.phase] ?? x.phase}</span><Diverge v={x.wpa} max={maxP} />
            <span className={`text-right font-bold ${tone(x.wpa)}`}>{signed(x.wpa)}</span>
          </div>))}</div>
      </div>
    </div>
  );
}
