/**
 * ANALYZE — one simple page for "how good / how weak is X, and how does X do against Y".
 * Pick a player, team or venue. Everything shown comes from existing services
 * (/api/intel/*, /api/ipl/matchup-opponents, /api/tactics/matchup); nothing is calculated here.
 * Shareable: /analyze?type=player&id=V Kohli  ·  /analyze?type=team&id=RCB&vs=MI  ·  /analyze?type=venue&id=Wankhede Stadium
 */
import { useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { Link } from "@/components/site-link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, TrendingDown, TrendingUp, Gauge } from "lucide-react";
import { Layout } from "@/components/layout";
import { apiGet } from "@/lib/discovery-api";
import { fetchPlayerIntel, fetchTeamIntel, fetchTeamMatchup, fetchVenueIntel, type PlayerIntelSide } from "@/lib/sim-api";
import { playerSlug, useVenues, venueHref } from "@/lib/aggregates";
import { TEAM_REGISTRY, type TeamCode } from "@/lib/team-context";

type Kind = "player" | "team" | "venue";
const KINDS: { id: Kind; label: string; hint: string }[] = [
  { id: "player", label: "Player", hint: "Search a player, e.g. Kohli" },
  { id: "team", label: "Team", hint: "Pick a franchise" },
  { id: "venue", label: "Venue", hint: "Search a ground, e.g. Wankhede" },
];
const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const num = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "–" : v.toFixed(d));
const isTeam = (c: string): c is TeamCode => c in TEAM_REGISTRY;

const card = "rounded-2xl border border-white/10 bg-[#0B1424] p-5";
const eyebrow = "text-[10px] font-black uppercase tracking-widest";

interface PlayerHit { playerId: number; name: string; fullName: string | null; matches: number; primary: string }
interface Opp { opponent: string; balls: number; runs: number; dismissals: number; strikeRate: number }

function Picker({ kind, onPick }: { kind: Kind; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const venues = useVenues();
  const players = useQuery({
    queryKey: ["analyze-player-search", q], enabled: kind === "player" && q.trim().length >= 2,
    queryFn: () => apiGet<PlayerHit[]>(`/api/players/search?q=${encodeURIComponent(q.trim())}`), staleTime: 60_000,
  });
  const options = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (kind === "team") return Object.values(TEAM_REGISTRY).filter((x) => !t || `${x.name} ${x.shortName}`.toLowerCase().includes(t)).map((x) => ({ id: x.id, label: x.name, sub: x.shortName }));
    if (kind === "venue") {
      const seen = new Set<string>();
      return (venues.data ?? []).filter((v) => t.length >= 2 && v.venue.toLowerCase().includes(t) && !seen.has(v.venue) && seen.add(v.venue)).slice(0, 8).map((v) => ({ id: v.venue, label: v.venue, sub: `${v.matches} matches` }));
    }
    return (players.data ?? []).slice(0, 8).map((p) => ({ id: p.name, label: p.fullName ?? p.name, sub: `${p.matches} matches` }));
  }, [kind, q, venues.data, players.data]);
  return (
    <div className="relative max-w-xl">
      <Search size={16} className="pointer-events-none absolute left-4 top-3.5 text-slate-400" aria-hidden="true" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={KINDS.find((k) => k.id === kind)!.hint} aria-label={`Choose a ${kind}`}
        className="h-11 w-full rounded-full border border-white/10 bg-white/[0.05] pl-10 pr-4 text-sm text-white placeholder-slate-400 focus:border-cyan-400/70 focus:outline-none" />
      {(q.trim().length >= 1 || kind === "team") && options.length > 0 && (
        <ul className="mt-2 grid gap-1 rounded-2xl border border-white/10 bg-[#081322] p-2 sm:grid-cols-2">
          {options.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => { setQ(""); onPick(o.id); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left hover:bg-white/5 focus-visible:bg-white/5">
                <span className="text-sm font-semibold text-white">{o.label}</span><span className="text-[11px] text-slate-400">{o.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {kind === "player" && q.trim().length >= 2 && !players.isFetching && (players.data?.length ?? 0) === 0 && <p className="mt-2 text-xs text-slate-400">No player found for “{q}”.</p>}
    </div>
  );
}

function Verdict({ side }: { side: PlayerIntelSide }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div className={`${card} border-emerald-400/25`}>
        <div className={`${eyebrow} flex items-center gap-1.5 text-emerald-300`}><TrendingUp size={13} aria-hidden="true" />Strength</div>
        {side.strength ? <><p className="mt-2 text-base font-black text-white">{side.strength.label}</p><p className="mt-1 text-sm text-slate-300">{side.strength.headline}</p><p className="mt-2 text-[11px] text-slate-500">Confidence {side.strength.confidence}%</p></>
          : <p className="mt-2 text-sm text-slate-400">No reliable strength found in the data yet.</p>}
      </div>
      <div className={`${card} border-rose-400/25`}>
        <div className={`${eyebrow} flex items-center gap-1.5 text-rose-300`}><TrendingDown size={13} aria-hidden="true" />Weakness</div>
        {side.weakness ? <><p className="mt-2 text-base font-black text-white">{side.weakness.label}</p><p className="mt-1 text-sm text-slate-300">{side.weakness.headline}</p><p className="mt-2 text-[11px] text-slate-500">Confidence {side.weakness.confidence}%</p></>
          : <p className="mt-2 text-sm text-slate-400">No reliable weakness found in the data yet.</p>}
      </div>
      <div className={card}>
        <div className={`${eyebrow} flex items-center gap-1.5 text-cyan-300`}><Gauge size={13} aria-hidden="true" />Under pressure</div>
        {side.pressure ? <><p className="mt-2 text-3xl font-black text-white">{side.pressure.index ?? "–"}<span className="text-sm text-slate-400"> / 100</span></p><p className="text-sm text-slate-300">{side.pressure.archetype}</p><p className="mt-2 text-[11px] text-slate-500">{side.pressure.balls} pressure balls</p></>
          : <p className="mt-2 text-sm text-slate-400">Not enough pressure balls to rate.</p>}
      </div>
    </div>
  );
}

function PlayerView({ id, side, go }: { id: string; side: "batting" | "bowling"; go: (p: Record<string, string | undefined>) => void }) {
  const intel = useQuery({ queryKey: ["analyze-player", id], queryFn: () => fetchPlayerIntel(id), staleTime: 300_000 });
  const opp = useQuery({ queryKey: ["analyze-opp", id], queryFn: () => apiGet<Opp[]>(`/api/ipl/matchup-opponents?player=${encodeURIComponent(id)}`), staleTime: 300_000 });
  if (intel.isLoading) return <p className="text-slate-400">Loading {id}…</p>;
  if (intel.isError || !intel.data) return <ErrorBox what={id} retry={() => intel.refetch()} />;
  const d = intel.data;
  const active = (side === "bowling" ? d.bowling : d.batting) ?? d.batting ?? d.bowling;
  const activeSide = active === d.bowling && d.bowling ? "bowling" : "batting";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-black text-white">{d.name}</h2>
        {active?.pool?.archetype && <span className="rounded-full border border-cyan-400/30 px-2.5 py-0.5 text-xs font-bold text-cyan-300">{active.pool.archetype}</span>}
        {d.batting && d.bowling && (
          <div className="ml-auto inline-flex rounded-full border border-white/10 p-0.5 text-xs font-bold">
            {(["batting", "bowling"] as const).map((s) => <button key={s} type="button" onClick={() => go({ type: "player", id, side: s })} aria-pressed={activeSide === s} className={`rounded-full px-3 py-1 capitalize ${activeSide === s ? "bg-white/15 text-white" : "text-slate-400"}`}>{s}</button>)}
          </div>
        )}
      </div>
      {active ? <Verdict side={active} /> : <p className="text-slate-400">No batting or bowling intelligence available for this player yet.</p>}
      {activeSide === "batting" && (
        <section className={card}>
          <h3 className={`${eyebrow} text-slate-300`}>Against bowlers faced most</h3>
          {opp.isLoading ? <p className="mt-3 text-sm text-slate-400">Loading…</p> : opp.isError ? <p className="mt-3 text-sm text-slate-400">Matchup records couldn’t be loaded.</p> : (opp.data?.length ?? 0) === 0 ? <p className="mt-3 text-sm text-slate-400">No recorded matchups.</p> : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm"><thead className="text-[11px] uppercase text-slate-500"><tr><th className="py-1.5 pr-3 font-bold">Bowler</th><th className="pr-3 text-right font-bold">Balls</th><th className="pr-3 text-right font-bold">Runs</th><th className="pr-3 text-right font-bold">Outs</th><th className="text-right font-bold">SR</th></tr></thead>
                <tbody>{opp.data!.slice(0, 8).map((o) => <tr key={o.opponent} className="border-t border-white/5 text-slate-200"><td className="py-1.5 pr-3 font-semibold text-white">{o.opponent}</td><td className="pr-3 text-right tabular-nums">{o.balls}</td><td className="pr-3 text-right tabular-nums">{o.runs}</td><td className="pr-3 text-right tabular-nums">{o.dismissals}</td><td className="text-right tabular-nums">{num(o.strikeRate)}</td></tr>)}</tbody></table>
            </div>
          )}
        </section>
      )}
      {active?.pool?.neighbours?.length ? (
        <section className={card}>
          <h3 className={`${eyebrow} text-slate-300`}>Most similar players</h3>
          <div className="mt-3 flex flex-wrap gap-2">{active.pool.neighbours.map((n) => <button key={n.playerId} type="button" onClick={() => go({ type: "player", id: n.name })} className="rounded-full border border-white/10 px-3 py-1 text-sm text-white hover:border-cyan-400/50">{n.name} <span className="text-slate-400">{n.similarity}%</span></button>)}</div>
        </section>
      ) : null}
      {d.auction && (
        <section className={card}>
          <h3 className={`${eyebrow} text-slate-300`}>Auction view</h3>
          <p className="mt-2 text-sm text-slate-200">{d.auction.verdict ?? "—"}{d.auction.contract ? ` · ${d.auction.contract}` : ""}</p>
          {d.auction.bestFits?.length ? <p className="mt-1 text-sm text-slate-400">Best fits: {d.auction.bestFits.slice(0, 3).map((f) => f.short).join(", ")}</p> : null}
        </section>
      )}
      <DeepLinks links={[{ label: "Full player profile", href: `/players/${playerSlug(d.name)}` }, { label: "Pressure Lab", href: "/pressurelab" }, { label: "Weakness finder", href: "/ai-analyst/weakness" }]} />
    </div>
  );
}

function TeamView({ code, vs, go }: { code: TeamCode; vs?: string; go: (p: Record<string, string | undefined>) => void }) {
  const intel = useQuery({ queryKey: ["analyze-team", code], queryFn: () => fetchTeamIntel(code), staleTime: 300_000 });
  const versus = useQuery({ queryKey: ["analyze-vs", code, vs], enabled: !!vs && isTeam(vs), queryFn: () => fetchTeamMatchup(code, vs!, undefined, "3", "season"), staleTime: 300_000 });
  if (intel.isLoading) return <p className="text-slate-400">Loading {code}…</p>;
  if (intel.isError || !intel.data) return <ErrorBox what={code} retry={() => intel.refetch()} />;
  const d = intel.data;
  const t = TEAM_REGISTRY[code];
  const h = versus.data?.headToHead;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-3"><h2 className="text-2xl font-black text-white">{d.franchise}</h2><span className="text-sm text-slate-400">{d.season} season · {d.matches} matches</span></div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className={`${card} border-emerald-400/25`}>
          <div className={`${eyebrow} flex items-center gap-1.5 text-emerald-300`}><TrendingUp size={13} aria-hidden="true" />Strengths</div>
          <ul className="mt-3 space-y-2">{d.strengths.map((s) => <Bar key={s.label} label={s.label} value={s.score} tone="bg-emerald-400" />)}</ul>
        </div>
        <div className={`${card} border-rose-400/25`}>
          <div className={`${eyebrow} flex items-center gap-1.5 text-rose-300`}><TrendingDown size={13} aria-hidden="true" />Weaknesses</div>
          {d.vulnerability.exposures.length ? <ul className="mt-3 space-y-2">{d.vulnerability.exposures.map((s) => <Bar key={s.label} label={s.label} value={s.score} tone="bg-rose-400" />)}</ul> : <p className="mt-3 text-sm text-slate-400">No clear exposure found this season.</p>}
        </div>
      </div>
      <section className={card}>
        <h3 className={`${eyebrow} text-slate-300`}>Team profile · score out of 100</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">{d.fingerprint.map((f) => <Bar key={f.group} label={f.group} value={f.score} tone="bg-cyan-400" />)}</ul>
      </section>
      <section className={card}>
        <h3 className={`${eyebrow} text-slate-300`}>Against another team</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(TEAM_REGISTRY) as TeamCode[]).filter((c) => c !== code).map((c) => <button key={c} type="button" onClick={() => go({ type: "team", id: code, vs: c })} aria-pressed={vs === c} className={`rounded-full border px-3 py-1 text-sm font-bold ${vs === c ? "border-cyan-400 text-cyan-300" : "border-white/10 text-slate-300 hover:border-white/30"}`}>{c}</button>)}
        </div>
        {vs && versus.isLoading && <p className="mt-4 text-sm text-slate-400">Loading {code} vs {vs}…</p>}
        {vs && versus.isError && <p className="mt-4 text-sm text-slate-400">The matchup couldn’t be loaded. <button type="button" className="text-cyan-300 underline" onClick={() => versus.refetch()}>Retry</button></p>}
        {h && versus.data && (
          <div className="mt-4 space-y-4">
            <p className="text-lg font-black text-white">{code} {h.allTime.won}–{h.allTime.lost} {vs} <span className="text-sm font-normal text-slate-400">all time ({h.allTime.played} played{h.allTime.noResult ? `, ${h.allTime.noResult} no result` : ""})</span></p>
            <p className="text-sm text-slate-300">Last three seasons: {h.window.won}–{h.window.lost}. Batting first: {h.teamBattingFirst.won}–{h.teamBattingFirst.lost}. Chasing: {h.teamChasing.won}–{h.teamChasing.lost}.</p>
            {versus.data.vulnerabilities.length > 0 && (
              <div><div className={`${eyebrow} text-slate-300`}>Where it can be won or lost</div>
                <ul className="mt-2 space-y-2">{versus.data.vulnerabilities.slice(0, 4).map((v, i) => <li key={i} className="rounded-xl border border-white/10 p-3 text-sm"><span className="font-bold text-white">{v.team}: {v.title}</span><span className="ml-2 text-[11px] text-slate-400">{v.severity}</span><p className="mt-1 text-slate-300">{v.evidence}</p>{v.exploit && <p className="mt-1 text-slate-400">Exploit: {v.exploit}</p>}</li>)}</ul></div>
            )}
          </div>
        )}
        {!vs && <p className="mt-3 text-sm text-slate-400">Pick an opponent to see the head-to-head record and where each side is exposed.</p>}
      </section>
      {d.twins.length > 0 && <p className="text-sm text-slate-400">Played most like: {d.twins.map((x) => `${x.short} ${x.season}`).join(", ")}.</p>}
      <DeepLinks links={[{ label: "Team Intelligence (filters, over by over, results)", href: `/team/${code}` }, { label: "Full team profile", href: `/teams/${slug(t.name)}` }, { label: "Squad HQ", href: `/squad-hq/${code}` }, { label: "Recruitment & auction plan", href: `/ai-analyst/auction-nexus?team=${code}` }]} />
    </div>
  );
}

function VenueView({ name }: { name: string }) {
  const intel = useQuery({ queryKey: ["analyze-venue", name], queryFn: () => fetchVenueIntel(name), staleTime: 300_000 });
  if (intel.isLoading) return <p className="text-slate-400">Loading {name}…</p>;
  if (intel.isError || !intel.data) return <ErrorBox what={name} retry={() => intel.refetch()} />;
  const d = intel.data;
  const rows: [string, (p: typeof d.recent) => string][] = [
    ["Matches", (p) => String(p.matches)], ["Average first innings", (p) => num(p.avgFirstInnings, 0)], ["Chasing side wins", (p) => `${num(p.chasingWinPct)}%`],
    ["Pace economy", (p) => num(p.paceEconomy, 2)], ["Spin economy", (p) => num(p.spinEconomy, 2)],
  ];
  const p = d.recent, a = d.allTime;
  const verdict = [
    p.chasingWinPct != null ? (p.chasingWinPct >= 55 ? "Chasing has been the better option here recently." : p.chasingWinPct <= 45 ? "Setting a target has been the better option here recently." : "Chasing and defending have been evenly matched here recently.") : null,
    p.paceEconomy != null && p.spinEconomy != null ? (p.spinEconomy < p.paceEconomy ? "Spinners have been harder to hit than pacers." : "Pacers have been harder to hit than spinners.") : null,
  ].filter(Boolean);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-3"><h2 className="text-2xl font-black text-white">{d.name}</h2>{d.city && <span className="text-sm text-slate-400">{d.city}</span>}</div>
      {verdict.length > 0 && <div className={`${card} border-cyan-400/25`}><div className={`${eyebrow} text-cyan-300`}>What this ground rewards</div><ul className="mt-2 space-y-1 text-sm text-slate-200">{verdict.map((v) => <li key={v}>{v}</li>)}</ul><p className="mt-2 text-[11px] text-slate-500">Recent = {d.season} season window; compared with all-time below.</p></div>}
      <section className={card}>
        <table className="w-full text-left text-sm"><thead className="text-[11px] uppercase text-slate-500"><tr><th className="py-1.5 font-bold">&nbsp;</th><th className="text-right font-bold">Recent</th><th className="text-right font-bold">All time</th></tr></thead>
          <tbody>{rows.map(([l, f]) => <tr key={l} className="border-t border-white/5 text-slate-200"><td className="py-1.5 font-semibold text-white">{l}</td><td className="text-right tabular-nums">{f(p)}</td><td className="text-right tabular-nums">{f(a)}</td></tr>)}</tbody></table>
      </section>
      <DeepLinks links={[{ label: "Full venue profile", href: venueHref(d.name) }]} />
    </div>
  );
}

function Bar({ label, value, tone }: { label: string; value: number | null; tone: string }) {
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return <li><div className="flex justify-between text-xs"><span className="text-slate-200">{label}</span><span className="tabular-nums text-slate-400">{value == null ? "–" : Math.round(value)}</span></div><div className="mt-1 h-1.5 rounded-full bg-white/10"><div className={`h-full rounded-full ${tone}`} style={{ width: `${v}%` }} /></div></li>;
}
function DeepLinks({ links }: { links: { label: string; href: string }[] }) {
  return <div className="flex flex-wrap gap-2 pt-1"><span className="self-center text-xs text-slate-500">Go deeper:</span>{links.map((l) => <Link key={l.href} href={l.href} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-3 py-1 text-sm text-slate-200 hover:border-cyan-400/50">{l.label}<ArrowRight size={13} aria-hidden="true" /></Link>)}</div>;
}
function ErrorBox({ what, retry }: { what: string; retry: () => void }) {
  return <div className={card}><p className="text-sm text-slate-200">Couldn’t load intelligence for “{what}”. The stats service may be unavailable, or there’s no data for this name.</p><button type="button" onClick={retry} className="mt-2 text-sm text-cyan-300 underline">Try again</button></div>;
}

export default function AnalyzePage() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const p = new URLSearchParams(search);
  const kind = (["player", "team", "venue"].includes(p.get("type") ?? "") ? p.get("type") : "player") as Kind;
  const id = p.get("id") ?? "";
  const go = (next: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => v && u.set(k, v));
    setLocation(`/analyze?${u.toString()}`);
  };
  return (
    <Layout hideRightPanel>
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-black text-white">Analyze</h1>
        <p className="mt-1 max-w-2xl text-slate-400">Pick a player, team or venue. See where it is strong, where it is weak, and how it does against others, all in one place.</p>
        <div role="tablist" aria-label="What to analyze" className="mt-5 inline-flex rounded-full border border-white/10 p-1">
          {KINDS.map((k) => <button key={k.id} role="tab" aria-selected={kind === k.id} type="button" onClick={() => go({ type: k.id })} className={`rounded-full px-4 py-1.5 text-sm font-bold ${kind === k.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"}`}>{k.label}</button>)}
        </div>
        <div className="mt-4"><Picker key={kind} kind={kind} onPick={(v) => go({ type: kind, id: v })} /></div>
        <div className="mt-8">
          {!id ? <p className="text-slate-500">Choose something above to begin.</p>
            : kind === "player" ? <PlayerView key={id} id={id} side={p.get("side") === "bowling" ? "bowling" : "batting"} go={go} />
            : kind === "team" ? (isTeam(id.toUpperCase()) ? <TeamView key={id} code={id.toUpperCase() as TeamCode} vs={p.get("vs")?.toUpperCase()} go={go} /> : <p className="text-slate-400">Unknown team “{id}”.</p>)
            : <VenueView key={id} name={id} />}
        </div>
      </div>
    </Layout>
  );
}
