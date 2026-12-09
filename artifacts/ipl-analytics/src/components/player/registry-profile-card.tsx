// Basic profile for a player with no IPL ball-by-ball profile yet (pre-debut or just debuted): built from the
// IPL 2027 auction registry (official list + Cricsheet T20 form + role record). Nothing here is estimated by hand.
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { GlassCard } from "@/components/glass-card";
import { PlayerAvatar } from "@/components/player-avatar";
import { fetchDossier, lakhLabel, type Dossier } from "@/lib/auction-2027-registry";
import officialList2027 from "@/data/auction-2027-official-list.json";
import { playerSlug, type SquadPlayer, type SquadsBySeason } from "@/lib/aggregates";
import { NoIndex } from "@/pages/not-found";

type ListEntry = { listSrNo: number; name: string };
const LIST = (officialList2027 as { players: ListEntry[] }).players;

/** The auction-list number for a /players/:slug, or null. */
export const registryNumberForSlug = (slug: string): number | null =>
  LIST.find((p) => playerSlug(p.name) === slug.toLowerCase())?.listSrNo ?? null;

const COMP: Record<string, string> = { smat: "Syed Mushtaq Ali", ipl: "IPL", bbl: "BBL", psl: "PSL", cpl: "CPL", sa20: "SA20", ilt20: "ILT20", blast: "T20 Blast", bpl: "BPL", lpl: "LPL", mlc: "MLC", t20i: "T20I", hundred: "The Hundred" };
const comp = (c: string) => COMP[c] ?? c.toUpperCase();

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2.5">
      <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">{label}</div>
      <div className="font-mono font-bold text-white">{value}</div>
      {sub && <div className="text-[10px] text-white/45">{sub}</div>}
    </div>
  );
}

export function RegistryProfileCard({ listSrNo }: { listSrNo: number }) {
  const q = useQuery<Dossier>({ queryKey: ["registry-dossier", listSrNo], queryFn: () => fetchDossier(listSrNo), staleTime: 600_000 });
  if (q.isLoading) return <div className="py-20 text-center text-xs font-black uppercase tracking-widest text-primary">Loading profile…</div>;
  if (!q.data) return <div className="py-20 text-center text-sm text-white/60">Profile data is unavailable right now.</div>;
  const { player: p, market } = q.data;
  const w = p.form?.windows.last10;
  const bat = w?.batting, bowl = w?.bowling;
  const phases = p.role?.phases ?? [];
  const debuted = (p.iplCaps ?? 0) > 0 || (p.ipl2026Matches ?? 0) > 0;

  return (
    <div className="max-w-5xl mx-auto w-full px-4 py-8 space-y-4">
      <GlassCard className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <PlayerAvatar name={p.displayName} className="w-20 h-20" />
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-white">{p.displayName}</h1>
            <div className="text-sm text-white/70">
              {p.specialism.toLowerCase()} · {p.country}{p.stateAssociation ? ` · ${p.stateAssociation}` : ""}{p.age ? ` · ${p.age} yrs` : ""}
            </div>
            <div className="mt-1 text-xs text-white/55">
              {[p.battingHand && `${p.battingHand === "LHB" ? "Left" : "Right"}-hand bat`, p.bowlingStyle].filter(Boolean).join(" · ") || "Style not listed"}
            </div>
          </div>
          <span className="ml-auto rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
            {debuted ? `IPL: ${p.iplCaps ?? p.ipl2026Matches} match${(p.iplCaps ?? p.ipl2026Matches) === 1 ? "" : "es"} · full IPL profile pending` : "Yet to debut in IPL"}
          </span>
        </div>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-widest text-white/80">IPL 2027 auction</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Stat label="Set" value={`${p.setCode} (set ${p.setNo})`} sub={`List no. ${p.listSrNo}`} />
          <Stat label="Reserve" value={lakhLabel(p.reservePriceLakh)} sub={p.cappedStatus} />
          <Stat label="2026 team" value={p.team2026 ?? "—"} sub={p.ipl2026Matches != null ? `${p.ipl2026Matches} matches in 2026` : undefined} />
          <Stat label="Market estimate" value={lakhLabel(market.p50)} sub={`${lakhLabel(market.p10)}–${lakhLabel(market.p90)} · model, not a prediction`} />
        </div>
        <Link href={`/ai-analyst/auction-nexus?tab=players&player=${p.listSrNo}`} className="inline-block text-xs font-semibold text-sky-300 hover:underline">Open in Auction Nexus price lab →</Link>
      </GlassCard>

      <GlassCard className="p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-widest text-white/80">Recent T20 form</h2>
        {w && w.matches > 0 ? (
          <>
            <p className="text-xs text-white/55">Last {w.matches} T20 matches, {w.from} to {w.to} ({w.competitions.map(comp).join(", ")})</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {bat && bat.innings > 0 && <Stat label="Batting" value={`${bat.runs} runs`} sub={`${bat.innings} inns · SR ${bat.strikeRate ?? "—"} · avg ${bat.average ?? "—"}`} />}
              {bat && bat.innings > 0 && <Stat label="Boundaries" value={`${bat.fours}×4 · ${bat.sixes}×6`} sub={`${bat.fifties} fifties`} />}
              {bowl && bowl.balls > 0 && <Stat label="Bowling" value={`${bowl.wickets} wkts`} sub={`${Math.floor(bowl.balls / 6)}.${bowl.balls % 6} ov · econ ${bowl.economy ?? "—"}`} />}
              {p.form?.lastMatch && <Stat label="Last match" value={p.form.lastMatch.date} sub={`${p.form.lastMatch.team} v ${p.form.lastMatch.opponent} · ${p.form.lastMatch.competition}`} />}
            </div>
          </>
        ) : (
          <p className="text-sm text-white/60">No ball-by-ball T20 record in our database yet.</p>
        )}
        {p.coverage.gaps.length > 0 && <p className="text-[11px] text-amber-200/80">Coverage: {p.coverage.gaps.join(" ")}</p>}
      </GlassCard>

      {phases.some((ph) => ph.batting || ph.bowling) && (
        <GlassCard className="p-5 space-y-3">
          <h2 className="text-sm font-black uppercase tracking-widest text-white/80">Phase record (all T20, {p.role!.window.from.slice(0, 4)}–{p.role!.window.to.slice(0, 4)})</h2>
          {!!p.role?.jobs.main.length && <p className="text-xs text-white/60">Main job: <b className="text-white">{p.role.jobs.main.join(" · ")}</b>{p.role.jobs.also.length ? ` · also ${p.role.jobs.also.join(", ")}` : ""}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {phases.map((ph) => (
              <div key={ph.phase} className="rounded-lg bg-white/[0.03] border border-white/10 p-2.5 text-xs space-y-1">
                <div className="font-bold text-white">{ph.phase}</div>
                {ph.batting ? <div className="text-white/75">Bat: SR <b className="text-sky-300">{ph.batting.strikeRate}</b> vs league {ph.batting.leagueStrikeRate} · {ph.batting.balls} balls</div> : <div className="text-white/35">No batting</div>}
                {ph.bowling ? <div className="text-white/75">Bowl: econ <b className="text-lime-300">{ph.bowling.economy}</b> vs league {ph.bowling.leagueEconomy} · {ph.bowling.balls} balls</div> : <div className="text-white/35">No bowling</div>}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-white/45">Ball-by-ball splits appear here once he has an IPL record.</p>
        </GlassCard>
      )}
    </div>
  );
}

/** Every squad entry (season, franchise) whose slug matches, oldest first. */
export function squadEntriesForSlug(squads: SquadsBySeason | undefined, slug: string): { season: string; team: string; p: SquadPlayer }[] {
  if (!squads) return [];
  const s = slug.toLowerCase(), out: { season: string; team: string; p: SquadPlayer }[] = [];
  for (const [season, teams] of Object.entries(squads))
    for (const [team, list] of Object.entries(teams))
      for (const p of list) if (playerSlug(p.cricsheetName ?? p.name) === s || playerSlug(p.name) === s) out.push({ season, team, p });
  return out.sort((a, b) => a.season.localeCompare(b.season));
}

/** Squad member with no IPL profile: the squad record only. Thin by nature, so the page is kept out of search (noindex). */
export function SquadProfileCard({ entries }: { entries: { season: string; team: string; p: SquadPlayer }[] }) {
  const last = entries[entries.length - 1].p;
  const played = entries.some((e) => e.p.played);
  return (
    <div className="max-w-3xl mx-auto w-full px-4 py-8 space-y-4">
      <NoIndex />
      <GlassCard className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <PlayerAvatar name={last.name} className="w-20 h-20" />
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-white">{last.name}</h1>
            <div className="text-sm text-white/70">{[last.role, last.country].filter(Boolean).join(" · ") || "Role not listed"}</div>
          </div>
          <span className="ml-auto rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
            {played ? "IPL profile being built" : "Yet to debut in IPL"}
          </span>
        </div>
      </GlassCard>
      <GlassCard className="p-5 space-y-2">
        <h2 className="text-sm font-black uppercase tracking-widest text-white/80">IPL squads</h2>
        {entries.map(({ season, team, p }) => (
          <div key={`${season}-${team}`} className="flex flex-wrap justify-between gap-2 rounded-lg bg-white/[0.03] border border-white/10 px-3 py-2 text-xs">
            <span className="font-bold text-white">{season} · {team}</span>
            <span className="text-white/65">
              {p.acquisition ? (p.acquisition === "retained" ? "Retained" : "Bought at auction") : "Joined"}{p.priceDisplay ? ` · ${p.priceDisplay}` : ""} · {p.played ? "played" : "did not play"}
            </span>
          </div>
        ))}
        <p className="text-[11px] text-white/45">Ball-by-ball splits appear here once his IPL matches are in our data.</p>
      </GlassCard>
    </div>
  );
}
