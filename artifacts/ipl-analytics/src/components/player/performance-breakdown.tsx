// Performance tab body: every block is cut by the shared filter bar (/api/player-hub), shown as bars not tables.
import { useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { PLAYER_FILTER_KEYS } from "./player-filters";
import { TEAM_REGISTRY } from "@/lib/team-context";
import { Bar, Head, cap, f1, tile } from "./ui";
import { ShotMaps } from "./shot-maps";
import { LensDetail } from "./lens-detail";
import { LensExtras } from "@/components/batter-lens";
import { ImpactPanel } from "./impact-panel";
import { WpaPanel } from "./wpa-panel";

interface BatRow { key: string; innings: number; runs: number; balls: number; avg: number | null; strikeRate: number | null; fifties: number; hundreds: number; highest: number; boundaryPct: number | null }
interface Full {
  player?: { name: string; fullName: string };
  matchups?: { vsBowlers: { id: number; player: string; type: string; balls: number; runs: number; outs: number; strikeRate: number | null; dotPct: number | null }[] };
  batting: null | {
    summary: { innings: number };
    phases: { label: string; runs: number; balls: number; outs: number; avg: number | null; strikeRate: number | null; dotPct: number | null; everyoneSR: number | null }[];
    bySeason: BatRow[]; byOpponent: BatRow[];
    vsBowlerType: { type: string; balls: number; runs: number; outs: number; strikeRate: number | null; ballsPerOut: number | null; boundaryPct: number | null }[];
    howOut: { label: string; count: number }[];
    position: { pos: number; innings: number; runs: number; avg: number | null; strikeRate: number | null }[];
    overByOver: { over: number; balls: number; strikeRate: number | null; everyoneSR: number | null }[];
    vsMatch: { strikeRate: { v: number | null; others: number | null }; average: { v: number | null; others: number | null }; runsAbovePar: number | null };
    inningsChart: { id: number; date: string; runs: number; balls: number; notOut: boolean }[];
  };
  bowling: null | {
    summary: { innings: number };
    phases: { label: string; wickets: number; overs: number; economy: number | null; average: number | null; everyoneEcon: number | null }[];
    bySeason: { season: string; wickets: number; overs: number; economy: number | null }[];
    vsHand: { label: string; overs: number; wickets: number; economy: number | null; dotPct: number | null }[];
    overByOver: { over: number; balls: number; economy: number | null; everyoneEcon: number | null }[];
    vsMatch: { economy: { v: number | null; others: number | null }; runsSaved: number | null };
  };
}

const API_KEY: Record<string, string> = { from: "from", to: "to", inn: "innings", phase: "phase", opp: "opponent", venue: "venue" };
const signed = (n: number | null) => (n == null ? "–" : `${n > 0 ? "+" : ""}${n}`);
const Impact = ({ label, v, sub, good }: { label: string; v: string; sub: string; good: boolean }) => (
  <div className={tile}><div className={cap}>{label}</div><div className={`mt-1 text-2xl font-black ${good ? "text-emerald-400" : "text-rose-400"}`}>{v}</div><p className="mt-1 text-[10px] leading-snug text-white/40">{sub}</p></div>
);

const IMPACT_KEY: Record<string, string> = { from: "from", to: "to", inn: "innings", phase: "phase", opp: "opponent", venue: "venue" };
const IMPACT_QS = (sp: URLSearchParams) => Object.keys(IMPACT_KEY).filter((k) => sp.get(k)).map((k) => `${IMPACT_KEY[k]}=${encodeURIComponent(sp.get(k)!)}`).join("&");

export function PerformanceBreakdown({ player }: { player: string | undefined }) {
  const search = new URLSearchParams(useSearch());
  const qs = PLAYER_FILTER_KEYS.filter((k) => search.get(k)).map((k) => `${API_KEY[k]}=${encodeURIComponent(search.get(k)!)}`).join("&");
  const url = `/api/player-hub?player=${encodeURIComponent(player ?? "")}${qs ? `&${qs}` : ""}`;
  const q = useQuery({ queryKey: ["player-hub", url], queryFn: () => apiGet<Full>(url), enabled: !!player, staleTime: 300_000, placeholderData: (p) => p });
  const d = q.data;
  const [pick, setPick] = useState<"bat" | "bowl" | null>(null);
  const [sec, setSec] = useState(() => (["impact", "wpa", "breakdown", "bowling"].includes(search.get("sec") ?? "") ? search.get("sec")! : "impact"));
  const [view, setView] = useState("pitch");
  const [src, setSrc] = useState<"tracked" | "labels" | null>(null); // null = pick by season window
  const rFrom = Number(search.get("from")) || null, rTo = Number(search.get("to")) || null;
  const trackedFits = (!rFrom || rFrom >= 2019) && (!rTo || rTo <= 2024);
  const useLabels = src ? src === "labels" : !trackedFits;
  if (q.isLoading) return <p className="text-white/40">Loading…</p>;
  if (!d || (!d.batting && !d.bowling)) return <div className={tile}><p className="text-sm text-white/70">No innings fit these filters. Widen the season range or clear the opposition, ground or phase.</p></div>;
  const b = d.batting, w = d.bowling;
  const role: "bat" | "bowl" = pick ?? (b && (!w || b.summary.innings >= w.summary.innings) ? "bat" : "bowl");
  const maxSR = Math.max(1, ...(b?.phases.flatMap((p) => [p.strikeRate ?? 0, p.everyoneSR ?? 0]) ?? [0]), 1);
  const seasons = b ? [...b.bySeason].reverse() : [];
  const maxRuns = Math.max(1, ...seasons.map((s) => s.runs));
  const opps = b ? b.byOpponent.slice(0, 8) : [];
  const maxOpp = Math.max(1, ...opps.map((o) => o.runs));
  const types = b ? b.vsBowlerType.slice(0, 6) : [];
  const maxType = Math.max(1, ...types.map((t) => t.strikeRate ?? 0));
  const maxEcon = Math.max(1, ...(w?.phases.flatMap((p) => [p.economy ?? 0, p.everyoneEcon ?? 0]) ?? [0]));
  const maxW = Math.max(1, ...(w?.bySeason.map((s) => s.wickets) ?? [0]));
  const maxOverSR = Math.max(1, ...(b?.overByOver.map((o) => o.strikeRate ?? 0) ?? [0]));
  const SECS: [string, string, boolean][] = [["impact", "Impact", !!player], ["wpa", "Win probability", !!player], ["breakdown", "Batting breakdown", !!b], ["bowling", "Bowling", !!w]];
  const VIEWS: [string, string][] = [["pitch", "Pitch map"], ["phase", "Phase"], ["bowlers", "By opposition"], ["shots", "Shots"], ["areas", "Shot areas"], ["type", "Ball type"], ["progress", "Innings progression"], ["flow", "Impact & entry"], ["outs", "Dismissals"]];
  const matchupsHref = (() => { const q = new URLSearchParams(search); q.set("tab", "matchups"); return `${window.location.pathname}?${q}`; })();
  const outs = b ? b.howOut : [];
  const totalOuts = outs.reduce((t, x) => t + x.count, 0) || 1;
  const roleToggle = b && w ? <div className="flex gap-1">{([["bat", "As batter"], ["bowl", "As bowler"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => setPick(k)} className={`rounded-full border px-3 py-1 text-[11px] font-bold ${role === k ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/45 hover:text-white"}`}>{l}</button>)}</div> : null;
  const pill = (on: boolean) => `rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors ${on ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/50 hover:text-white"}`;
  return (
    <div className="space-y-4">
      <nav aria-label="Performance sections" className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[9px] font-black uppercase tracking-widest text-white/30">Show</span>
        {SECS.filter((x) => x[2]).map(([k, l]) => <button key={k} type="button" aria-pressed={sec === k} onClick={() => setSec(k)} className={pill(sec === k)}>{l}</button>)}
      </nav>
      {player && (
        <section className={sec === "impact" ? "" : "hidden"}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-white/90">Impact</h2>
            {roleToggle}
          </div>
          <ImpactPanel key={role} player={player} role={role} qs={IMPACT_QS(search)} />
        </section>
      )}
      {player && (
        <section className={sec === "wpa" ? "" : "hidden"}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider text-white/90">Win probability</h2>
            {roleToggle}
          </div>
          <WpaPanel key={`w-${role}`} player={player} role={role} qs={IMPACT_QS(search)} />
        </section>
      )}
      <div className={`grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 ${sec === "impact" ? "" : "hidden"}`}>
        {b && <Impact label="Batting strike rate" v={f1(b.vsMatch.strikeRate.v)} sub={`everyone else in these matches: ${f1(b.vsMatch.strikeRate.others)}`} good={(b.vsMatch.strikeRate.v ?? 0) >= (b.vsMatch.strikeRate.others ?? 0)} />}
        {w && <Impact label="Economy" v={f1(w.vsMatch.economy.v)} sub={`everyone else in these matches: ${f1(w.vsMatch.economy.others)}`} good={(w.vsMatch.economy.v ?? 99) <= (w.vsMatch.economy.others ?? 0)} />}
      </div>
      {b && d.player && (
        <section className={sec === "breakdown" ? "space-y-3" : "hidden"}>
          <nav aria-label="Batting breakdown views" className="flex flex-wrap items-center gap-1.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden">
            {VIEWS.map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`${pill(view === k)} max-sm:shrink-0 max-sm:whitespace-nowrap`}>{l}</button>)}
          </nav>
          {sec === "breakdown" && (["pitch", "shots", "areas"] as const).includes(view as "pitch") && <>
            <div className="flex flex-wrap items-center gap-1.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden max-sm:[&>*]:shrink-0 max-sm:[&>*]:whitespace-nowrap">
              <span className="mr-1 text-[9px] font-black uppercase tracking-widest text-white/30">Detail from</span>
              <button type="button" aria-pressed={!useLabels} onClick={() => setSrc("tracked")} className={pill(!useLabels)}>Ball tracking · IPL 2019–24</button>
              <button type="button" aria-pressed={useLabels} onClick={() => setSrc("labels")} className={pill(useLabels)}>Commentary labels · 2008–26</button>
              {src && <button type="button" onClick={() => setSrc(null)} className="text-[10px] text-primary underline">Auto</button>}
            </div>
            {useLabels
              ? <LensDetail key={`l-${view}`} only={view as "pitch"} names={[d.player.name, d.player.fullName]} />
              : <ShotMaps key={`t-${view}`} only={view as "pitch"} name={d.player.name} fullName={d.player.fullName} role="bat" />}
          </>}
          {view === "flow" && <LensExtras names={[d.player.name, d.player.fullName]} />}
          {view === "phase" && <div className="grid gap-4 lg:grid-cols-2">
          <div className={`${tile} `}>
                <Head title="Batting by phase" sub="Strike rate in each phase. The white marker is every other batter in the same matches." />
                <div className="space-y-3">{b.phases.map((p) => (
                  <div key={p.label}>
                    <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{p.label}</span><span className="text-white/50"><b className="text-white">{f1(p.strikeRate)}</b> SR · avg {f1(p.avg)} · {p.runs} runs / {p.balls} balls · dots {f1(p.dotPct)}%</span></div>
                    <Bar v={p.strikeRate} max={maxSR} league={p.everyoneSR} tone={(p.strikeRate ?? 0) >= (p.everyoneSR ?? 0) ? "bg-emerald-400/70" : "bg-rose-400/70"} />
                  </div>))}</div>
              </div>

                <div className={`${tile} `}>
                  <Head title="By batting position" sub="Where he batted and what he did there." />
                  <div className="flex flex-wrap gap-2">{b.position.map((p) => (
                    <div key={p.pos} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px]"><div className={cap}>No. {p.pos}</div><div className="mt-0.5 text-white"><b>{p.runs}</b> runs · {p.innings} inns</div><div className="text-white/45">avg {f1(p.avg)} · SR {f1(p.strikeRate)}</div></div>))}</div>
                </div>
          </div>}
          {view === "bowlers" && <div className="grid gap-4 lg:grid-cols-2">
            <div className={`${tile} flex flex-col justify-center`}>
              <Head title="Bowler by bowler" sub="Who he faced most, how each duel went and who got him out lives in Matchups, so it is not repeated here." />
              <Link href={matchupsHref} className="mt-1 text-[12px] font-bold text-primary hover:underline">Open Matchups with these filters →</Link>
            </div>
              <div className={`${tile} `}>
                <Head title="Against each team" sub="Top eight opponents by runs. Click a team for its page." />
                <div className="space-y-1.5">{opps.map((o) => (
                  <div key={o.key} className="grid grid-cols-[3rem_1fr_10rem] items-center gap-2 text-[11px]">
                    {o.key in TEAM_REGISTRY ? <Link href={`/team/${o.key}`} className="font-bold text-primary hover:underline">{o.key}</Link> : <span className="font-bold text-white/60">{o.key}</span>}
                    <Bar v={o.runs} max={maxOpp} />
                    <span className="text-right text-white/50"><b className="text-white">{o.runs}</b> · SR {f1(o.strikeRate)} · {o.innings} inns</span>
                  </div>))}</div>
              </div>
          </div>}
          {view === "type" && <div className="grid gap-4 lg:grid-cols-2">
              <div className={`${tile} `}>
                <Head title="Against bowler types" sub="Strike rate and how often each type gets him out." />
                <div className="space-y-2">{types.map((t) => (
                  <div key={t.type}>
                    <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{t.type}</span><span className="text-white/50"><b className="text-white">{f1(t.strikeRate)}</b> SR · {t.outs} out · {t.balls} balls{t.ballsPerOut ? ` · ${f1(t.ballsPerOut)} balls/out` : ""}</span></div>
                    <Bar v={t.strikeRate} max={maxType} />
                  </div>))}</div>
              </div>
          </div>}
          {view === "progress" && <div className="grid gap-3 lg:grid-cols-2">
            <div className={`${tile} `}>
              <Head title="Innings by innings" sub={`Last ${Math.min(40, b.inningsChart.length)} innings, oldest on the left. Green is a hundred, amber a fifty, an outline is not out. Click a bar for the match.`} />
              <div className="flex h-28 items-end gap-0.5">{b.inningsChart.slice(-40).map((i) => {
                const mx = Math.max(10, ...b.inningsChart.slice(-40).map((x) => x.runs));
                return (
                  <Link key={i.id} href={`/match/${i.id}`} title={`${i.date}: ${i.runs}${i.notOut ? "*" : ""} off ${i.balls}`} className="flex-1">
                    <div className={`w-full rounded-t ${i.runs >= 100 ? "bg-emerald-400/70" : i.runs >= 50 ? "bg-amber-400/70" : "bg-sky-400/40"} ${i.notOut ? "outline outline-1 -outline-offset-1 outline-white/70" : ""}`} style={{ height: `${Math.max(3, (i.runs / mx) * 112)}px` }} />
                  </Link>);
              })}</div>
            </div>
              <div className={tile}>
                <Head title="Over by over" sub="Strike rate in each over (bar) against everyone else (marker). Taller = faster." />
                <div className="flex h-24 items-end gap-1">{b.overByOver.map((o) => (
                  <div key={o.over} className="group relative flex-1" title={`Over ${o.over}: SR ${f1(o.strikeRate)} vs ${f1(o.everyoneSR)} · ${o.balls} balls`}>
                    <div className={`w-full rounded-t ${o.balls ? ((o.strikeRate ?? 0) >= (o.everyoneSR ?? 0) ? "bg-emerald-400/60" : "bg-rose-400/60") : "bg-white/5"}`} style={{ height: `${o.balls ? Math.max(4, ((o.strikeRate ?? 0) / maxOverSR) * 96) : 4}px` }} />
                    {o.everyoneSR != null && <div className="absolute left-0 right-0 h-0.5 bg-white/70" style={{ bottom: `${(o.everyoneSR / maxOverSR) * 96}px` }} />}
                  </div>))}</div>
                <div className="mt-1 flex gap-1 text-[9px] text-white/30">{b.overByOver.map((o) => <span key={o.over} className="flex-1 text-center">{o.over}</span>)}</div>
              </div>
          </div>}
          {view === "outs" && <div className={tile}>
            <Head title="How he gets out" sub="Share of dismissals by type under the current filters." />
            {outs.length === 0 ? <p className="text-[11px] text-white/45">No dismissals under these filters.</p> : <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{outs.map((o) => (
              <div key={o.label}>
                <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold capitalize text-white/80">{o.label}</span><span className="text-white/50"><b className="text-white">{o.count}</b> · {Math.round((o.count / totalOuts) * 100)}%</span></div>
                <Bar v={o.count} max={Math.max(1, ...outs.map((x) => x.count))} tone="bg-rose-400/60" />
              </div>))}</div>}
          </div>}
        </section>
      )}
      {w && (
        <section className={sec === "bowling" ? "space-y-4" : "hidden"}>
          {sec === "bowling" && d.player && <ShotMaps name={d.player.name} fullName={d.player.fullName} role="bowl" />}
          <div className="grid gap-4 lg:grid-cols-2">
              <div className={`${tile} `}>
                <Head title="Bowling by phase" sub="Economy in each phase. The white marker is every other bowler in the same matches; lower is better." />
                <div className="space-y-3">{w.phases.map((p) => (
                  <div key={p.label}>
                    <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{p.label}</span><span className="text-white/50"><b className="text-white">{f1(p.economy)}</b> econ · {p.wickets} wkts · {p.overs} ov{p.average ? ` · avg ${f1(p.average)}` : ""}</span></div>
                    <Bar v={p.economy} max={maxEcon} league={p.everyoneEcon} tone={(p.economy ?? 99) <= (p.everyoneEcon ?? 0) ? "bg-emerald-400/70" : "bg-rose-400/70"} />
                  </div>))}</div>
              </div>
              <div className={`${tile} `}>
                <Head title="Against left- and right-handers" sub="Economy and wickets by batter hand." />
                <div className="space-y-2">{w.vsHand.map((h) => (
                  <div key={h.label}>
                    <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{h.label}</span><span className="text-white/50"><b className="text-white">{f1(h.economy)}</b> econ · {h.wickets} wkts · dots {f1(h.dotPct)}%</span></div>
                    <Bar v={h.economy} max={maxEcon} />
                  </div>))}</div>
              </div>
              <div className={`${tile} lg:col-span-2`}>
                <Head title="Over by over" sub="Economy in each over (bar) against everyone else (marker)." />
                <div className="flex h-24 items-end gap-1">{w.overByOver.map((o) => {
                  const mx = Math.max(1, ...w.overByOver.map((x) => Math.max(x.economy ?? 0, x.everyoneEcon ?? 0)));
                  return (
                    <div key={o.over} className="relative flex-1" title={`Over ${o.over}: econ ${f1(o.economy)} vs ${f1(o.everyoneEcon)} · ${o.balls} balls`}>
                      <div className={`w-full rounded-t ${o.balls ? ((o.economy ?? 99) <= (o.everyoneEcon ?? 0) ? "bg-emerald-400/60" : "bg-rose-400/60") : "bg-white/5"}`} style={{ height: `${o.balls ? Math.max(4, ((o.economy ?? 0) / mx) * 96) : 4}px` }} />
                      {o.everyoneEcon != null && <div className="absolute left-0 right-0 h-0.5 bg-white/70" style={{ bottom: `${(o.everyoneEcon / mx) * 96}px` }} />}
                    </div>);
                })}</div>
                <div className="mt-1 flex gap-1 text-[9px] text-white/30">{w.overByOver.map((o) => <span key={o.over} className="flex-1 text-center">{o.over}</span>)}</div>
              </div>
          </div>
        </section>
      )}
    </div>
  );
}
