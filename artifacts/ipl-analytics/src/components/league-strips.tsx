// Home page, IPL only: "Just finished" match cards and "IPL 2026 in numbers" (cap holders and season records).
// Everything here is a sum or an extreme of ball-by-ball records; the live feed appears only as PROVISIONAL.
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/components/site-link";
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerArt } from "@/components/player-art";
import { TeamLogo } from "@/components/team-logo";
import { apiGet } from "@/lib/discovery-api";
import { getMatchScoreLine, useLiveAllMatches } from "@/lib/live";
import { PosterBand } from "@/components/home-poster";
import { useTeamTheme, TEAM_REGISTRY } from "@/lib/team-context";
import { teamCodeOf } from "@/lib/legacy-team-links";
import { IPL, IPL_ACCENT, IPL_ACCENT_HEX, TONES, isIplLive, useLeaders } from "@/lib/league";

/** The season the home page reports on; the Verdict strip uses the same year. */
const SEASON = "2026";

interface Recent { through: string | null; matches: { date: string; stage: string | null; number: number | null; team1: string; team2: string; result: string; innings: { team: string; score: string; overs: string }[] }[] }
interface Fact { player: string; runs: number; balls: number; sixes?: number; wickets?: number; date: string; against: string }
interface Facts { through: string | null; topScore: Fact | null; mostSixes: Fact | null; bestFigures: Fact | null }

const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const ActionLink = ({ href, label }: { href: string; label: string }) => (
  <Link href={href} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-black text-slate-950 transition-[filter] hover:brightness-110" style={{ background: IPL_ACCENT }}>
    {label}<ArrowRight size={14} aria-hidden="true" />
  </Link>
);
const SectionHead = ({ title, note, action }: { title: string; note: string; action?: { href: string; label: string } }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
    <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-1">
      <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">{title}</h2>
      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--home-accent,#00D2FF)] bg-[var(--home-accent,#00D2FF)]/10 border border-[var(--home-accent,#00D2FF)]/25 rounded-full px-2.5 py-0.5">{note}</span>
    </div>
    {action && <ActionLink {...action} />}
  </div>
);

// ── Just finished ────────────────────────────────────────────────────────────
interface Row { key: string; title: string; a: string; b: string; sa: string; sb: string; result: string; winner: "a" | "b" | null }

function TeamLine({ team, score, won }: { team: string; score: string; won: boolean | null }) {
  return (
    <div className="flex items-center gap-3">
      <TeamLogo team={team} size="h-9 w-9" className="shrink-0" />
      <span className={`min-w-0 flex-1 truncate text-[15px] ${won === false ? "text-slate-400" : "font-semibold text-white"}`}>{team}</span>
      <span className={`shrink-0 tabular-nums text-[15px] ${won === false ? "text-slate-400" : "font-semibold text-white"}`}>{score}</span>
    </div>
  );
}

export function JustFinished() {
  const { selectedTeam: team } = useTeamTheme();
  const live = useLiveAllMatches();
  const warehouse = useQuery({ queryKey: ["league-recent", IPL, team], queryFn: () => apiGet<Recent>(`/api/league/${IPL}/recent?limit=6${team ? `&team=${team}` : ""}`), staleTime: 3_600_000 });
  const mine = (m: { matchInfo: { team1: { teamName: string }; team2: { teamName: string } } }) => !team || teamCodeOf(m.matchInfo.team1.teamName) === team || teamCodeOf(m.matchInfo.team2.teamName) === team;
  const done = (live.data?.matches ?? []).filter((m) => isIplLive(m.matchInfo) && /^complete$/i.test(m.matchInfo.state) && mine(m)).sort((a, b) => b.matchInfo.startDate - a.matchInfo.startDate).slice(0, 6);
  const provisional = done.length > 0;
  const rows: Row[] = provisional
    ? done.map((m) => {
        const i = m.matchInfo, sc = getMatchScoreLine(m);
        // The feed sometimes attaches another fixture's scores (a T20 past 20 overs): a result sentence is safe, a score is not.
        const ok = [m.matchScore?.team1Score?.inngs1?.overs, m.matchScore?.team2Score?.inngs1?.overs].every((v) => v == null || v <= 20);
        return { key: String(i.matchId), title: i.matchDesc, a: i.team1.teamName, b: i.team2.teamName, sa: ok ? sc.team1 : "–", sb: ok ? sc.team2 : "–", result: i.status, winner: null };
      })
    : (warehouse.data?.matches ?? []).map((m, n) => {
        const f = (t: string) => { const x = m.innings.find((i) => i.team === t); return x ? `${x.score} (${x.overs})` : "–"; };
        return { key: `${m.date}-${n}`, title: `${m.stage ?? (m.number ? `Match ${m.number}` : "Match")} · ${day(m.date)}`, a: m.team1, b: m.team2, sa: f(m.team1), sb: f(m.team2), result: m.result,
          winner: m.result.startsWith(m.team1) ? "a" : m.result.startsWith(m.team2) ? "b" : null };
      });
  if (!rows.length) return null;
  return (
    <section aria-label="Just finished"><PosterBand side="right" className="space-y-3">
      <SectionHead action={{ href: "/scores", label: "All scores" }} title={team ? `Just finished · ${team}` : "Just finished"} note={provisional ? "Live feed · provisional until the ball-by-ball record is added" : `Ball-by-ball results through ${warehouse.data?.through ? day(warehouse.data.through) : "the latest match"}`} />
      <div className="flex gap-3 overflow-x-auto pb-1 [scrollbar-width:thin]">
        {rows.map((r) => (
          <Link key={r.key} href="/scores" aria-label={`${r.a} v ${r.b}: open scores`} className="block w-[280px] sm:w-[300px] shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0C1428] transition-colors hover:border-white/25 md:bg-black/30 md:backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2 px-4 pt-3 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span className="truncate">{r.title}</span>
              <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${provisional ? "bg-amber-500/20 text-amber-300" : "bg-[var(--home-accent,#00D2FF)]/10 text-[var(--home-accent,#00D2FF)]"}`}>{provisional ? "PROVISIONAL" : "FINAL"}</span>
            </div>
            <div className="space-y-2.5 px-4 py-3.5">
              <TeamLine team={r.a} score={r.sa} won={r.winner ? r.winner === "a" : null} />
              <TeamLine team={r.b} score={r.sb} won={r.winner ? r.winner === "b" : null} />
            </div>
            <div className="border-t border-white/10 bg-white/[0.03] px-4 py-2 text-xs font-semibold truncate" style={{ color: IPL_ACCENT }} title={r.result}>{r.result}</div>
          </Link>
        ))}
      </div>
    </PosterBand></section>
  );
}

// ── Season in numbers ────────────────────────────────────────────────────────
interface Card { label: string; big: string; unit: string; who: string; sub: string; tone: string; role: "bat" | "bowl"; href: string }

function NumberCard({ c }: { c: Card }) {
  return (
    <Link href={c.href} className="cf-chamfer group relative flex min-h-[148px] w-[84%] shrink-0 snap-center sm:w-auto sm:min-w-0 overflow-hidden rounded-none border border-white/10 bg-[#0C1428] md:bg-black/30 md:backdrop-blur-sm transition-colors hover:border-[var(--home-accent,#00D2FF)]/40">
      <div className="absolute inset-0 opacity-30" style={{ background: `radial-gradient(circle at 85% 100%, ${c.tone}, transparent 62%)` }} aria-hidden="true" />
      <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between p-4 pr-0">
        <div className="font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: c.tone }}>{c.label}</div>
        <div>
          <div className="flex items-baseline gap-1.5"><span className="text-4xl font-black leading-none tabular-nums text-white">{c.big}</span><span className="text-xs text-slate-300">{c.unit}</span></div>
          <div className="mt-1.5 truncate text-sm font-semibold text-white">{c.who.replace(/\s*\(\d+\)$/, "")}</div>
          <div className="truncate text-xs text-slate-400">{c.sub}</div>
        </div>
      </div>
      <div className="relative z-10 h-full w-[44%] shrink-0 self-end">
        <PlayerAvatar name={c.who} framing="chest" disableHover className="h-[148px] w-full" imgClassName="" fallback={<PlayerArt role={c.role} color={c.tone.startsWith("var(") ? IPL_ACCENT_HEX : c.tone} className="h-[88%]" />} />
      </div>
    </Link>
  );
}

export function SeasonInNumbers() {
  const { selectedTeam: team } = useTeamTheme();
  const [tab, setTab] = useState<"bat" | "bowl">("bat");
  const facts = useQuery({ queryKey: ["league-facts-season", IPL, SEASON, team], queryFn: () => apiGet<Facts>(`/api/league/${IPL}/facts?season=${SEASON}${team ? `&team=${team}` : ""}`), staleTime: 3_600_000 });
  const runs = useLeaders(IPL, "bat", { season: SEASON, sort: "runs", limit: 1, team }).data?.leaders[0];
  const sixes = useLeaders(IPL, "bat", { season: SEASON, sort: "sixes", limit: 1, team }).data?.leaders[0];
  const sr = useLeaders(IPL, "bat", { season: SEASON, sort: "sr", limit: 1, team }).data?.leaders[0];
  const wkts = useLeaders(IPL, "bowl", { season: SEASON, sort: "wickets", limit: 1, team }).data?.leaders[0];
  const econ = useLeaders(IPL, "bowl", { season: SEASON, sort: "econ", limit: 1, team }).data?.leaders[0];
  const avg = useLeaders(IPL, "bowl", { season: SEASON, sort: "avg", limit: 1, team }).data?.leaders[0];
  const f = facts.data;
  const stats = `/stats?season=${SEASON}`;
  const teamPage = team ? `/team/${team}` : null; // with a team picked, the numbers live on that team's page
  const bat: (Card | null)[] = [
    runs ? { label: team ? "Most runs" : "Orange Cap", big: String(runs.runs), unit: "runs", who: runs.name, sub: `${runs.matches} matches · avg ${runs.avg?.toFixed(1) ?? "–"} · SR ${runs.sr?.toFixed(1) ?? "–"}`, tone: "#f97316", role: "bat", href: teamPage ?? `${stats}&tab=batters` } : null,
    f?.topScore ? { label: "Highest score", big: String(f.topScore.runs), unit: `off ${f.topScore.balls}`, who: f.topScore.player, sub: `vs ${f.topScore.against} · ${day(f.topScore.date)}`, tone: TONES[0], role: "bat", href: teamPage ?? `${stats}&tab=batters` } : null,
    sixes ? { label: "Most sixes", big: String(sixes.sixes), unit: "sixes", who: sixes.name, sub: `${sixes.innings} innings`, tone: TONES[4], role: "bat", href: teamPage ?? `${stats}&tab=batters` } : null,
    sr ? { label: "Best strike rate", big: sr.sr?.toFixed(1) ?? "–", unit: "per 100", who: sr.name, sub: `${sr.runs} runs off ${sr.balls} balls`, tone: TONES[3], role: "bat", href: teamPage ?? `${stats}&tab=batters` } : null,
  ];
  const bowl: (Card | null)[] = [
    wkts ? { label: team ? "Most wickets" : "Purple Cap", big: String(wkts.wickets), unit: "wickets", who: wkts.name, sub: `${wkts.matches} matches · econ ${wkts.econ?.toFixed(2) ?? "–"}`, tone: "#a855f7", role: "bowl", href: teamPage ?? `${stats}&tab=bowlers` } : null,
    f?.bestFigures ? { label: "Best figures", big: `${f.bestFigures.wickets}/${f.bestFigures.runs}`, unit: `in ${Math.floor(f.bestFigures.balls / 6)}${f.bestFigures.balls % 6 ? `.${f.bestFigures.balls % 6}` : ""} ov`, who: f.bestFigures.player, sub: `vs ${f.bestFigures.against} · ${day(f.bestFigures.date)}`, tone: TONES[0], role: "bowl", href: teamPage ?? `${stats}&tab=bowlers` } : null,
    econ ? { label: "Best economy", big: econ.econ?.toFixed(2) ?? "–", unit: "per over", who: econ.name, sub: `${econ.wickets} wickets · ${econ.balls} balls`, tone: TONES[3], role: "bowl", href: teamPage ?? `${stats}&tab=bowlers` } : null,
    avg ? { label: "Best average", big: avg.avg?.toFixed(1) ?? "–", unit: "per wicket", who: avg.name, sub: `${avg.wickets} wickets`, tone: TONES[5], role: "bowl", href: teamPage ?? `${stats}&tab=bowlers` } : null,
  ];
  const cards = (tab === "bat" ? bat : bowl).filter(Boolean) as Card[];
  if (!cards.length && !facts.isLoading) return null;
  const pill = (on: boolean) => `h-8 rounded-full border px-4 font-mono text-[11px] font-bold uppercase tracking-wider transition-colors ${on ? "border-[var(--home-accent,#00D2FF)]/50 bg-[var(--home-accent,#00D2FF)]/15 text-white" : "border-white/10 text-slate-300 hover:bg-white/[0.06]"}`;
  return (
    <section aria-label="Season in numbers"><PosterBand side="left" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">{SEASON} season in numbers{team ? ` · ${team}` : ""} <span className="ml-1.5 align-middle font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--home-accent,#00D2FF)] bg-[var(--home-accent,#00D2FF)]/10 border border-[var(--home-accent,#00D2FF)]/25 rounded-full px-2.5 py-0.5">Indian Premier League</span></h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <ActionLink href={teamPage ?? stats} label={team ? `${team} team page` : "Full stats"} />
        <div className="flex gap-1.5" role="tablist" aria-label="Discipline">
          <button role="tab" aria-selected={tab === "bat"} className={pill(tab === "bat")} onClick={() => setTab("bat")}>Batting</button>
          <button role="tab" aria-selected={tab === "bowl"} className={pill(tab === "bowl")} onClick={() => setTab("bowl")}>Bowling</button>
        </div>
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-4">{cards.map((c) => <NumberCard key={c.label} c={c} />)}</div>
      <div className="text-[11px] text-slate-500">Rate leaders need a minimum number of balls. Source: ball-by-ball records through {f?.through ? day(f.through) : "the season end"}.</div>
    </PosterBand></section>
  );
}

/** Both sections for the home page. */
export function LeagueStrips() {
  return <><JustFinished /><SeasonInNumbers /></>;
}
