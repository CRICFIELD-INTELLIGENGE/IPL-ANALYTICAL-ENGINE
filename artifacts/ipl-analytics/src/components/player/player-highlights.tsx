// Five plain sentences at the top of a player page. Every sentence is built from a number the player hub, the impact model
// or the WPA model already returns for the current filters, so it always agrees with the tabs below. A sentence whose
// data is missing is dropped, never padded.
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { apiGet } from "@/lib/discovery-api";
import { usePlayerHub } from "./player-filters";

type Tone = "good" | "bad" | "flat";
interface Line { tone: Tone; text: string; tag: string }
interface Rank { place: number; of: number }
interface ImpactResp { bat: { summary: { impact: number }; rank: Rank | null } | null; bowl: { summary: { impact: number }; rank: Rank | null } | null }
interface WpaPart { wpa: number; rank: Rank | null }
interface WpaResp { batting: WpaPart | null; bowling: WpaPart | null }

type N = number | null;
/** Only the hub fields the sentences read; the shared hub type declares just the summaries. */
interface HubLite {
  batting?: {
    summary: { balls: number; outs: number; strikeRate: N };
    phases?: { label: string; balls: number; strikeRate: N; everyoneSR: N }[];
    howOut?: { label: string; count: number }[];
    vsBowlerType?: { type: string; strikeRate: N }[];
    bySeason?: { key: string; balls: number; runs: number; strikeRate: number }[];
  } | null;
  bowling?: {
    summary: { wickets: number; overs: number; average: N; strikeRate: N };
    phases?: { label: string; overs: number; economy: number; everyoneEcon: N }[];
    vsMatch?: { economy: { v: N; others: N } };
  } | null;
}

const KEY: Record<string, string> = { from: "from", to: "to", inn: "innings", phase: "phase", opp: "opponent", venue: "venue" };
const qsOf = (sp: URLSearchParams) => Object.keys(KEY).filter((k) => sp.get(k)).map((k) => `${KEY[k]}=${encodeURIComponent(sp.get(k)!)}`).join("&");
const sg = (n: number, d = 1) => `${n > 0 ? "+" : ""}${n.toFixed(d)}`;
const ord = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const phaseName = (l: string) => l.toLowerCase().replace(" overs", "").replace("middle", "the middle overs").replace("death", "the death overs").replace("powerplay", "the powerplay");
const rankOf = (r: Rank | null | undefined, who: string) => (r ? `, ${ord(r.place)} of ${r.of} ${who}` : "");

const ICON: Record<Tone, string> = { good: "▲", bad: "▼", flat: "●" };
const COLOR: Record<Tone, string> = { good: "text-emerald-400", bad: "text-rose-400", flat: "text-white/35" };

/** One highlight at a time: swipe (or use the arrows) to move through all of them. Keeps a head card short. */
function HighlightCarousel({ lines }: { lines: Line[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const go = (n: number) => { const el = ref.current; if (el) el.scrollTo({ left: Math.max(0, Math.min(lines.length - 1, n)) * el.clientWidth, behavior: "smooth" }); };
  return (
    <section aria-label="Highlights" className="w-full max-w-md">
      <div className="mb-1.5 flex items-center justify-between">
        <h2 className="text-[10px] font-black uppercase tracking-widest text-white/60">Highlights · {i + 1}/{lines.length}</h2>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous highlight" disabled={i === 0} onClick={() => go(i - 1)} className="h-6 w-6 rounded-md border border-white/10 text-xs text-white/70 hover:bg-white/10 disabled:opacity-30">‹</button>
          <button type="button" aria-label="Next highlight" disabled={i === lines.length - 1} onClick={() => go(i + 1)} className="h-6 w-6 rounded-md border border-white/10 text-xs text-white/70 hover:bg-white/10 disabled:opacity-30">›</button>
        </div>
      </div>
      <div ref={ref} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {lines.map((l) => (
          <div key={l.tag + l.text} className="w-full shrink-0 snap-start pr-1">
            <div className="flex min-h-[76px] gap-2 rounded-xl border border-white/10 bg-black/30 p-3 backdrop-blur-sm">
              <span className={`mt-0.5 text-[10px] ${COLOR[l.tone]}`} aria-hidden>{ICON[l.tone]}</span>
              <div className="min-w-0"><div className="text-[9px] font-black uppercase tracking-widest text-white/40">{l.tag}</div><p className="mt-0.5 text-[12px] leading-snug text-white/85">{l.text}</p></div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-center gap-1" aria-hidden>{lines.map((l, k) => <span key={l.tag + l.text} className={`h-1 rounded-full transition-all ${k === i ? "w-4 bg-white/70" : "w-1 bg-white/25"}`} />)}</div>
    </section>
  );
}

export function PlayerHighlights({ player, search, embedded = false, carousel = false }: { player: string; search: URLSearchParams; embedded?: boolean; carousel?: boolean }) {
  const hub = usePlayerHub(player, search).data as unknown as HubLite | undefined;
  const qs = qsOf(search), suffix = qs ? `&${qs}` : "";
  const impact = useQuery({ queryKey: ["impact-player", `/api/impact/player?player=${encodeURIComponent(player)}${suffix}`], queryFn: () => apiGet<ImpactResp>(`/api/impact/player?player=${encodeURIComponent(player)}${suffix}`), staleTime: 300_000, enabled: !!player }).data;
  const wpa = useQuery({ queryKey: ["wpa-player", `/api/wpa/player?player=${encodeURIComponent(player)}${suffix}`], queryFn: () => apiGet<WpaResp>(`/api/wpa/player?player=${encodeURIComponent(player)}${suffix}`), staleTime: 300_000, enabled: !!player }).data;
  if (!hub) return null;

  const bat = hub.batting, bowl = hub.bowling;
  const batting: Line[] = [], bowling: Line[] = [];

  if (bat) {
    const i = impact?.bat;
    if (i) batting.push({ tag: "Impact", tone: i.summary.impact >= 0 ? "good" : "bad", text: `Impact of ${sg(i.summary.impact)} runs against an average player in the same situations${rankOf(i.rank, "batters")}.` });
    const w = wpa?.batting;
    if (w) batting.push({ tag: "Winning", tone: w.wpa >= 0 ? "good" : "bad", text: `Added ${sg(w.wpa, 2)} wins by moving the chance of winning ball by ball${rankOf(w.rank, "batters")}.` });
    const ph = (bat.phases ?? []).filter((p) => p.balls >= 60 && p.everyoneSR != null && p.strikeRate != null).map((p) => ({ p, d: p.strikeRate! - p.everyoneSR! })).sort((a, b) => b.d - a.d)[0];
    if (ph) batting.push({ tag: "Phase", tone: ph.d >= 0 ? "good" : "bad", text: `${ph.d >= 0 ? "Strongest" : "Closest to the field"} in ${phaseName(ph.p.label)}: strike rate ${ph.p.strikeRate!.toFixed(1)} against ${ph.p.everyoneSR!.toFixed(1)} for everyone else in those overs.` });
    const out = bat.howOut?.[0], total = bat.summary.outs;
    if (out && total >= 8) {
      const vs = bat.vsBowlerType?.find((t) => t.type === out.label);
      batting.push({ tag: "Dismissals", tone: "flat", text: `Out to ${out.label.toLowerCase()} ${out.count} of ${total} times${vs?.strikeRate != null ? `, scoring at a strike rate of ${vs.strikeRate.toFixed(1)} against them` : ""}.` });
    }
    const seasons = (bat.bySeason ?? []).filter((s) => s.balls >= 60).sort((a, b) => Number(b.key) - Number(a.key));
    const base = bat.summary.strikeRate;
    if (seasons.length > 1 && base != null) {
      const s = seasons[0];
      batting.push({ tag: "Recent", tone: s.strikeRate >= base ? "good" : "bad", text: `In ${s.key}: ${s.runs} runs at a strike rate of ${s.strikeRate.toFixed(1)}, against ${base.toFixed(1)} across the years selected.` });
    }
  }

  if (bowl) {
    const i = impact?.bowl;
    if (i) bowling.push({ tag: "Impact", tone: i.summary.impact >= 0 ? "good" : "bad", text: `Impact of ${sg(i.summary.impact)} runs against an average player in the same situations${rankOf(i.rank, "bowlers")}.` });
    const w = wpa?.bowling;
    if (w) bowling.push({ tag: "Winning", tone: w.wpa >= 0 ? "good" : "bad", text: `Added ${sg(w.wpa, 2)} wins by moving the chance of winning ball by ball${rankOf(w.rank, "bowlers")}.` });
    const e = bowl.vsMatch?.economy;
    if (e?.v != null && e.others != null) bowling.push({ tag: "Economy", tone: e.v <= e.others ? "good" : "bad", text: `Economy of ${e.v.toFixed(2)} against ${e.others.toFixed(2)} for everyone else in these matches.` });
    const ph = (bowl.phases ?? []).filter((p) => p.overs >= 10 && p.everyoneEcon != null).map((p) => ({ p, d: p.everyoneEcon! - p.economy })).sort((a, b) => b.d - a.d)[0];
    if (ph) bowling.push({ tag: "Phase", tone: ph.d >= 0 ? "good" : "bad", text: `${ph.d >= 0 ? "Best" : "Closest to the field"} in ${phaseName(ph.p.label)}: economy ${ph.p.economy.toFixed(2)} against ${ph.p.everyoneEcon!.toFixed(2)} for everyone else.` });
    const s = bowl.summary;
    bowling.push({ tag: "Wickets", tone: "flat", text: `${s.wickets} wickets at an average of ${s.average != null ? s.average.toFixed(1) : "–"}, one every ${s.strikeRate != null ? s.strikeRate.toFixed(1) : "–"} balls.` });
  }

  // An all-rounder gets three batting and two bowling lines; everyone else gets five from their main role.
  const both = batting.length >= 3 && bowling.length >= 3 && (bat?.summary.balls ?? 0) >= 200 && (bowl?.summary.overs ?? 0) >= 30;
  const lines = both ? [...batting.slice(0, 3), ...bowling.slice(0, 2)] : (batting.length >= bowling.length ? batting : bowling).slice(0, 5);
  if (!lines.length) return null;
  if (carousel) return <HighlightCarousel lines={lines} />;

  return (
    <section aria-label="Highlights" className={embedded ? "" : "rounded-2xl border border-white/10 bg-white/[0.02] p-4"}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-black uppercase tracking-widest text-white/70">Highlights</h2>
        <span className="text-[10px] text-white/35">{qs ? "For the filters on the left." : "Career in the IPL."} Ranks are among players with enough balls. <Link href="/methodology#ball-impact" className="text-primary underline">How Impact and Winning are worked out</Link></span>
      </div>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {lines.map((l) => (
          <div key={l.tag} className={`flex gap-2 rounded-xl border p-3 ${embedded ? "border-white/10 bg-black/30 backdrop-blur-sm" : "border-white/8 bg-black/20"}`}>
            <span className={`mt-0.5 text-[10px] ${COLOR[l.tone]}`} aria-hidden>{ICON[l.tone]}</span>
            <div className="min-w-0"><div className="text-[9px] font-black uppercase tracking-widest text-white/35">{l.tag}</div><p className="mt-0.5 text-[12px] leading-snug text-white/85">{l.text}</p></div>
          </div>))}
      </div>
    </section>
  );
}
