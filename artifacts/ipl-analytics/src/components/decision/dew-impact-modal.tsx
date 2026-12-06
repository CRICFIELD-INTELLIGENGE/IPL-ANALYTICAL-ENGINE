// Dew & Ball Wear — how a ground plays in the chase against the first innings.
// There is no weather data in the warehouse, so dew is read from its effects:
// chase results, second-innings scoring and the death-overs economy gap.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Droplets, Loader2, X } from "lucide-react";
import { fetchCatalog, fetchDewImpact, type DewGripLine, type DewImpactReport, type DewPhaseLine } from "@/lib/sim-api";

interface DewImpactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const WINDOWS = [3, 5, 10, 20];
const fmt = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toFixed(d));
const signed = (x: number | null) => (x === null ? "—" : `${x > 0 ? "+" : ""}${x.toFixed(2)}`);

function tossRead(r: DewImpactReport): { text: string; tone: string } {
  const ci = r.chaseWinCi, lg = r.leagueChaseWinPct;
  if (!ci || lg === null || r.decided < 8) return { text: "Too few decided matches here to call the toss.", tone: "text-white/70" };
  if (ci[0] > lg) return { text: "Chasing sides win clearly more here than across the league.", tone: "text-emerald-300" };
  if (ci[1] < lg) return { text: "Batting first wins clearly more here than across the league.", tone: "text-amber-300" };
  return { text: "No clear toss edge: the chase record here is within normal variation of the league.", tone: "text-white/80" };
}

function gripRead(label: string, g: DewGripLine): string {
  if (g.vsLeague === null || g.se === null || g.balls < 120) return `${label}: too little death-overs bowling here to judge (${Math.floor(g.balls / 6)} overs in the lighter innings).`;
  const dir = g.vsLeague > 0 ? "dearer" : "cheaper";
  const size = Math.abs(g.vsLeague).toFixed(2);
  return g.beyondNoise
    ? `${label} go ${size} runs an over ${dir} in the chase here than the league pattern, beyond sample noise.`
    : `${label}: ${size} runs an over ${dir} in the chase than the league pattern, within sample noise (±${(2 * g.se).toFixed(2)}).`;
}

function PhaseRow({ label, a, b, pick }: { label: string; a: DewPhaseLine; b: DewPhaseLine; pick: (l: DewPhaseLine) => number | null }) {
  const x = pick(a), y = pick(b);
  return (
    <td className="py-1.5 px-2 text-right tabular-nums" title={label}>
      {fmt(x, 1)} <span className="text-white/40">→</span> {fmt(y, 1)}
    </td>
  );
}

export function DewImpactModal({ open, onOpenChange }: DewImpactModalProps) {
  const catalog = useQuery({ queryKey: ["decision-catalog"], queryFn: fetchCatalog, staleTime: 60 * 60_000, retry: 1, enabled: open });
  const venues = (catalog.data?.venues ?? []).filter((v) => v.lastSeason >= (catalog.data?.latestSeason ?? 0) - 1);
  const [venue, setVenue] = useState("");
  const [years, setYears] = useState(5);
  useEffect(() => { if (!venue && venues.length) setVenue(venues[0].key); }, [venue, venues]);
  const report = useQuery({ queryKey: ["dew-impact", venue, years], queryFn: () => fetchDewImpact(venue, years), enabled: open && !!venue, retry: 1 });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onOpenChange(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;
  const r = report.data;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto" onClick={() => onOpenChange(false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="dew-title" onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl bg-gradient-to-b from-[#0B1224] to-[#04060E] border border-sky-500/30 rounded-3xl p-5 sm:p-7 shadow-2xl">
        <button onClick={() => onOpenChange(false)} aria-label="Close"
          className="absolute top-4 right-4 p-2 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 text-white/60 hover:text-white">
          <X className="w-4 h-4" />
        </button>

        <h2 id="dew-title" className="text-xl sm:text-2xl font-black text-white flex items-center gap-2 pr-10">
          <Droplets className="w-6 h-6 text-sky-400" /> Dew &amp; Ball Wear
        </h2>
        <p className="text-xs sm:text-sm text-white/60 mt-1 max-w-2xl">
          How a ground plays in the chase compared with the first innings, from every full-length IPL match there.
        </p>

        <div className="flex flex-wrap gap-3 mt-4">
          <label className="text-[11px] text-white/60 flex flex-col gap-1 min-w-0 flex-1 sm:flex-none sm:w-72">
            Ground
            <select value={venue} onChange={(e) => setVenue(e.target.value)}
              className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-sm text-white">
              {venues.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}
            </select>
          </label>
          <div className="text-[11px] text-white/60 flex flex-col gap-1">
            Seasons
            <div className="flex gap-1">
              {WINDOWS.map((w) => (
                <button key={w} aria-pressed={years === w} onClick={() => setYears(w)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs border ${years === w ? "border-sky-400/60 bg-sky-500/20 text-white" : "border-white/10 bg-white/5 text-white/60 hover:text-white"}`}>
                  {w === 20 ? "All" : `Last ${w}`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(catalog.isLoading || report.isLoading) && <div className="py-12 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-sky-400" /></div>}
        {(catalog.isError || report.isError) && <p className="py-8 text-sm text-rose-300">Could not load this ground. Try another, or reload.</p>}

        {r && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-black/40 border border-sky-500/25">
                <div className="text-[10px] uppercase tracking-wider text-white/40">Chasing side won</div>
                <div className="text-2xl font-black text-sky-300 mt-1">{fmt(r.chaseWinPct, 0)}%</div>
                <div className="text-[11px] text-white/60 mt-1">{r.chaseWins} of {r.decided} · league {fmt(r.leagueChaseWinPct, 0)}%</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/40 border border-teal-500/25">
                <div className="text-[10px] uppercase tracking-wider text-white/40">Toss winners chose to field</div>
                <div className="text-2xl font-black text-teal-300 mt-1">{fmt(r.tossFieldPct, 0)}%</div>
                <div className="text-[11px] text-white/60 mt-1">Toss winner won {fmt(r.tossWinnerWonPct, 0)}% of games</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-black/40 border border-amber-500/25">
                <div className="text-[10px] uppercase tracking-wider text-white/40">Death spin, chase vs first innings</div>
                <div className="text-2xl font-black text-amber-300 mt-1">{signed(r.grip.spin.delta)}</div>
                <div className="text-[11px] text-white/60 mt-1">runs an over · league {signed(r.grip.spin.leagueDelta)}</div>
              </div>
            </div>

            <ul className="space-y-1.5 text-sm">
              {(() => { const t = tossRead(r); return <li className={t.tone}>{t.text}</li>; })()}
              <li className={r.grip.spin.beyondNoise ? "text-amber-300" : "text-white/80"}>{gripRead("Spinners at the death", r.grip.spin)}</li>
              <li className={r.grip.pace.beyondNoise ? "text-amber-300" : "text-white/80"}>{gripRead("Pacers at the death", r.grip.pace)}</li>
            </ul>

            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-xs text-white/85 min-w-[560px]">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-white/45 border-b border-white/10">
                    <th className="text-left py-2 px-2 font-semibold">1st → 2nd innings</th>
                    <th className="text-right py-2 px-2 font-semibold">Run rate</th>
                    <th className="text-right py-2 px-2 font-semibold">Boundary %</th>
                    <th className="text-right py-2 px-2 font-semibold">Balls / wicket</th>
                    <th className="text-right py-2 px-2 font-semibold">Spin econ</th>
                    <th className="text-right py-2 px-2 font-semibold">Pace econ</th>
                  </tr>
                </thead>
                <tbody>
                  {r.phases.map((p) => (
                    <tr key={p.key} className="border-b border-white/5 last:border-0">
                      <td className="py-1.5 px-2">{p.label}</td>
                      <PhaseRow label="Run rate" a={p.first} b={p.second} pick={(l) => l.runRate} />
                      <PhaseRow label="Boundary %" a={p.first} b={p.second} pick={(l) => l.boundaryPct} />
                      <PhaseRow label="Balls per wicket" a={p.first} b={p.second} pick={(l) => l.ballsPerWicket} />
                      <PhaseRow label="Spin economy" a={p.first} b={p.second} pick={(l) => l.spinEconomy} />
                      <PhaseRow label="Pace economy" a={p.first} b={p.second} pick={(l) => l.paceEconomy} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-white/45">
              {r.venue} · {r.seasons[0]}–{r.seasons[1]} · {r.matches} matches. No weather data: dew is read from how the chase plays, so other causes (pitch wear, chasing tactics) are in the same numbers.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
