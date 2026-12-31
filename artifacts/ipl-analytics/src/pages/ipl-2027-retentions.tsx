import { useState } from "react";
import { Link } from "@/components/site-link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Layout } from "@/components/layout";
import { HUB_TEAMS } from "@/lib/ipl-2027";
import { TEAM_REGISTRY } from "@/lib/team-context";
import { publishedOfficialRoom, publishedRetentionSources } from "@/lib/retention-published";
import { fetchOfficialRoom, formatPurse } from "@/lib/retention-official-api";
import { fetchPicks } from "@/lib/retention-api";
import { RETENTION_INDEX_VERSION } from "@/lib/retention-version";
import { LIVE_SEASON } from "@/components/retention/retention-widgets";
import { OfficialBoard, PredictionReality, type BoardFilters } from "@/components/retention/official-board";
import { OfficialDecisionReview } from "@/components/retention/official-overview";
import type { TeamCode } from "@/lib/team-context";

export default function Ipl2027RetentionsPage() {
  return (
    <Layout>
      <article className="max-w-5xl mx-auto space-y-6 p-4 sm:p-6 bg-[#050816] min-h-screen text-white">
        <Link href="/home" className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white"><ArrowLeft size={14} /> Home</Link>
        <header className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">IPL 2027 · Official retention records</p>
          <h1 className="text-2xl sm:text-4xl font-black leading-tight">IPL 2027 Retained and Released Players</h1>
          <p className="text-sm text-white/70">184 retained players, 89 releases and ₹297.95 Cr available across all ten teams. Checked against IPLT20 on 18 November 2026.</p>
          <p className="text-xs text-white/50">Player salaries and team salary-cap debits are separate values. Purses below follow the official team summary.</p>
          <div className="flex flex-wrap gap-3 text-xs">{publishedRetentionSources.map((source, i) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">{["IPLT20 announcement", "Retained player salary list", "Released player list"][i]}<ExternalLink size={12} /></a>)}</div>
        </header>
        <RetentionBoard />
        <nav aria-label="Jump to franchise" className="flex flex-wrap gap-2">{HUB_TEAMS.map((team) => <a href={`#retentions-${team}`} key={team} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-bold hover:bg-white/10">{team}</a>)}</nav>
        {HUB_TEAMS.map((team) => {
          const room = publishedOfficialRoom(team);
          const kept = room.players.filter((p) => p.decision === "retained" || p.decision === "traded_in");
          const released = room.players.filter((p) => p.decision === "released");
          return <section id={`retentions-${team}`} key={team} className="scroll-mt-24 space-y-4 border-t border-white/15 pt-6">
            <h2 className="text-xl font-black">{TEAM_REGISTRY[team].name}</h2>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80"><span>{room.summary.retained} retained · {room.summary.overseas} overseas</span><strong className="text-emerald-300">{formatPurse(room.purse.valueLakh)} remaining</strong><span>{room.summary.slots} slots · {room.summary.overseasSlots} overseas slots</span></div>
            <div className="grid gap-5 md:grid-cols-2">
              <div><h3 className="text-xs font-black uppercase tracking-widest text-emerald-400">Retained squad</h3><ul className="mt-3 divide-y divide-white/5">{kept.map((p) => <li key={p.id} className="flex items-baseline justify-between gap-3 py-2 text-sm"><span>{p.name}{p.overseas ? " *" : ""}{p.decision === "traded_in" ? " (T)" : ""}</span><span className="shrink-0 font-mono text-white/65">{formatPurse(p.contractLakh)}</span></li>)}</ul></div>
              <div><h3 className="text-xs font-black uppercase tracking-widest text-rose-400">Released</h3><ul className="mt-3 space-y-2 text-sm text-white/80">{released.map((p) => <li key={p.id}>{p.name}{p.overseas ? " *" : ""}</li>)}</ul><p className="mt-4 text-xs text-white/50">* Overseas · (T) Traded in. These are retained squads ahead of the auction.</p></div>
            </div>
            {room.notes.filter((note) => note.includes("do not reconcile")).map((note) => <p className="text-xs text-amber-200" key={note}>{note}</p>)}
            <div className="flex gap-4 text-sm"><Link href={`/squad-hq/${team}`} className="text-primary underline">Open {team} Squad HQ</Link><Link href={`/tactics?team=${team}`} className="text-primary underline">Plan tactics</Link></div>
          </section>;
        })}
      </article>
    </Layout>
  );
}

/** Retention decisions, the official board and prediction-vs-reality for one franchise (moved here from Squad HQ). */
function RetentionBoard() {
  const [team, setTeam] = useState<TeamCode>("CSK");
  const [view, setView] = useState<"board" | "dilemmas" | "comparison">("board");
  const [filters, setFilters] = useState<BoardFilters>({ decision: "all", group: "all" });
  const official = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 300_000, initialData: () => publishedOfficialRoom(team), initialDataUpdatedAt: 0, retry: false });
  const picks = useQuery({ queryKey: ["retention-picks", team, RETENTION_INDEX_VERSION], queryFn: () => fetchPicks(LIVE_SEASON, team), retry: false });
  return (
    <section aria-labelledby="retention-board-title" className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="retention-board-title" className="mr-auto text-lg font-black">Retention board</h2>
        <select aria-label="Franchise" value={team} onChange={(e) => { setTeam(e.target.value as TeamCode); setFilters({ decision: "all", group: "all" }); }} className="rounded-lg border border-white/15 bg-[#0B1530] px-2.5 py-1.5 text-xs">
          {HUB_TEAMS.map((t) => <option key={t} value={t}>{TEAM_REGISTRY[t].name}</option>)}
        </select>
        <div role="group" aria-label="View" className="flex rounded-lg border border-white/15 p-0.5 text-xs font-bold">
          {([["board", "Official board"], ["dilemmas", "Dilemmas"], ["comparison", "Prediction vs reality"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-md px-2.5 py-1 ${view === v ? "bg-white text-black" : "text-white/70"}`}>{l}</button>)}
        </div>
      </div>
      {view === "board" && official.data && <OfficialBoard key={team} data={official.data} picks={picks.data} filters={filters} setFilters={setFilters} />}
      {view === "dilemmas" && official.data && <OfficialDecisionReview data={official.data} picks={picks.data} />}
      {view === "comparison" && <PredictionReality key={team} team={team} />}
    </section>
  );
}
