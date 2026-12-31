// How the player was deployed: where he batted, which overs he bowled. One card, no controls of its own:
// the season window comes from the filter rail on the player page (latest season when none is set).
import { Link } from "@/components/site-link";
import { useSearch } from "wouter";
import { ArrowRight, Target } from "lucide-react";
import { usePlayerDna } from "@/lib/franchise-intelligence-api";
import { sumSeasons, type Entry } from "@/lib/season-dna";
import { strategyHref } from "@/lib/squad-hq-model";
import { Bar, Head, cap, f1, tile } from "@/components/player/ui";

// Defunct sides (Deccan Chargers, Pune, Kochi, Gujarat Lions) have no Squad HQ page.
const FRANCHISES = new Set(["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "GT", "LSG", "PBKS"]);
const num = (v: number | string | null | undefined) => (v == null || v === "" ? null : Number(v));

function Team({ e }: { e: Entry }) {
  const bat = e.batting, bowl = e.bowling;
  const srs = [num(bat?.ppSR), num(bat?.midSR), num(bat?.deathSR)];
  const maxSR = Math.max(1, ...srs.map((v) => v ?? 0));
  const phaseOvers = bowl ? [["Powerplay", bowl.ppOvers], ["Middle", bowl.midOvers], ["Death", bowl.deathOvers]] as const : [];
  const maxOvers = Math.max(1, ...phaseOvers.map(([, v]) => Number(v) || 0));
  const heat = bowl?.overHeatmap ?? [];
  const maxHeat = Math.max(1, ...heat);
  return (
    <div className={tile}>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-black uppercase tracking-wider text-white/85">{e.team}</span>
        {FRANCHISES.has(e.team) && <Link href={`/team/${e.team}?view=squad`} className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">{e.team} squad <ArrowRight className="h-3 w-3" /></Link>}
      </div>
      <div className={`grid gap-6 ${bat && bowl ? "lg:grid-cols-2" : ""}`}>
        {bat && (
          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[["Runs", `${bat.runs}`, `${bat.innings} inns`], ["Strike rate", f1(num(bat.sr)), ""], ["Walks in", `ov ${f1(num(bat.avgEntryOver))}`, "average"]].map(([l, v, s]) => (
                <div key={l} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2"><div className={cap}>{l}</div><div className="mt-0.5 text-lg font-black text-white">{v}</div>{s && <div className="text-[10px] text-white/35">{s}</div>}</div>
              ))}
            </div>
            <div>
              <div className={`${cap} mb-1.5`}>Strike rate by phase</div>
              <div className="space-y-2">{(["Powerplay", "Middle", "Death"] as const).map((l, i) => (
                <div key={l} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-[11px]"><span className="text-white/60">{l}</span><Bar v={srs[i]} max={maxSR} tone="bg-sky-400/60" /><b className="text-right text-white">{srs[i] == null ? "–" : f1(srs[i])}</b></div>
              ))}</div>
            </div>
          </div>
        )}
        {bowl && (
          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[["Wickets", `${bowl.wickets}`, `${bowl.overs} ov`], ["Economy", f1(num(bowl.econ)), ""], ["First over", bowl.avgFirstOver != null ? `ov ${f1(num(bowl.avgFirstOver))}` : "–", "average"]].map(([l, v, s]) => (
                <div key={l} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2"><div className={cap}>{l}</div><div className="mt-0.5 text-lg font-black text-white">{v}</div>{s && <div className="text-[10px] text-white/35">{s}</div>}</div>
              ))}
            </div>
            <div>
              <div className={`${cap} mb-1.5`}>Overs bowled by phase</div>
              <div className="space-y-2">{phaseOvers.map(([l, v]) => (
                <div key={l} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2 text-[11px]"><span className="text-white/60">{l}</span><Bar v={Number(v) || 0} max={maxOvers} tone="bg-emerald-400/60" /><b className="text-right text-white">{v}</b></div>
              ))}</div>
            </div>
            {heat.length > 0 && (
              <div>
                <div className={`${cap} mb-1.5`}>Over by over (1 to 20)</div>
                <div className="flex h-10 items-end gap-0.5">{heat.map((v, i) => <div key={i} className="flex-1 rounded-t bg-emerald-400/60" style={{ height: `${v ? Math.max(8, (v / maxHeat) * 100) : 4}%`, opacity: v ? 1 : 0.15 }} title={`Over ${i + 1}: ${v} bowled`} />)}</div>
                <div className="mt-0.5 flex justify-between text-[9px] text-white/30"><span>1</span><span>10</span><span>20</span></div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function PlayerSeasonDnaCard({ playerName }: { playerName?: string }) {
  const sp = new URLSearchParams(useSearch());
  const { data, isLoading } = usePlayerDna(playerName);
  if (isLoading || !data) return null;
  const rows = data.history ?? [];
  const years = [...new Set(rows.map((r) => r[0]))].sort((a, b) => a - b);
  const first = years[0], last = years[years.length - 1];
  const railFrom = Number(sp.get("from")) || null, railTo = Number(sp.get("to")) || null;
  const railSet = railFrom != null || railTo != null;
  const lo = railSet ? railFrom ?? first : last, hi = railSet ? railTo ?? last : last;
  // No ball-by-ball IPL history (not debuted, or name not matched): keep the 2026 window the card always had.
  const entries: Entry[] = years.length ? sumSeasons(rows, lo, hi) : (data.seasons["2026"]?.length ? data.seasons["2026"] : data.seasons["2025_2026"] ?? []);
  if (!entries.length && !data.departures.length && !data.auctionProfile) return null;
  const window = !years.length ? "2026 season" : !railSet ? `${last} season` : lo === hi ? `${lo} season` : `${lo}–${hi}`;
  return (
    <section aria-label="Season deployment" className="space-y-4">
      <div>
        <h2 className="text-sm font-black uppercase tracking-wider text-white/90">Deployment · {window}</h2>
        <p className="mt-0.5 text-[11px] text-white/40">{years.length ? `Where he batted and when he bowled, from ball-by-ball data. ${railSet ? "Follows the season filter on the left." : "Latest season; pick a season range on the left to change it."}` : `Computed from ${data.sourceDb}.`}</p>
      </div>
      {entries.length > 0 ? entries.map((e) => <Team key={e.team} e={e} />) : <div className={tile}><p className="text-sm text-white/55">He did not play in {window}.</p></div>}

      {(data.departures.length > 0 || data.auctionProfile) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.departures.length > 0 && (
            <div className={tile}>
              <Head title="2027 · what leaving would cost" sub="His share of the team's 2025–26 batting runs and bowling overs. Not affected by the filters." />
              <div className="space-y-2">{data.departures.map((d) => (
                <div key={d.team} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px]">
                  <div className="flex items-center justify-between"><b className="text-white">{d.team}</b><Link href={strategyHref(d.team)} className="font-semibold text-primary hover:underline">Replacement need →</Link></div>
                  <div className="mt-1 text-white/55">Batting runs {d.impact.batRunSharePct}% · Powerplay {d.impact.ppBowlSharePct}% · Middle {d.impact.midBowlSharePct}% · Death {d.impact.deathBowlSharePct}%</div>
                </div>))}</div>
            </div>
          )}
          {data.auctionProfile && (
            <div className={tile}>
              <Head title={`2027 auction · ${data.auctionProfile.archetype}`} sub="Quality, fair price and the franchises that need him. Not affected by the filters." />
              <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-white/70">Quality <b className="text-white">{data.auctionProfile.quality}/100</b></span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-white/70">Fair value <b className="text-white">₹{data.auctionProfile.fairValueCr} Cr</b></span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-white/70">Likely price <b className="text-white">₹{data.auctionProfile.monteCarlo.p50Cr} Cr</b></span>
              </div>
              {data.auctionProfile.fits.length > 0 && (
                <div className="space-y-1.5">{data.auctionProfile.fits.slice(0, 4).map((f) => (
                  <Link key={`${f.team}-${f.mandateId}`} href={strategyHref(f.team)} className="grid grid-cols-[3rem_1fr_auto] items-center gap-2 rounded-lg px-1.5 py-1 text-[11px] hover:bg-white/5">
                    <b className="text-white">{f.team}</b><Bar v={f.fitScore} max={100} tone="bg-lime-400/60" /><span className="text-white/50">fit {f.fitScore} · up to ₹{f.recommendedMaxBidCr} Cr</span>
                  </Link>))}</div>
              )}
              <p className="mt-2 flex items-center gap-1 text-[10px] text-white/30"><Target className="h-3 w-3" />Priority: {data.auctionProfile.fits[0]?.priority ?? "n/a"} for the top fit.</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
