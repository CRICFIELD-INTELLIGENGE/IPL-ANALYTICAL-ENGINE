// Recruitment Competition Index: three heatmaps (tactical role, player, auction set × ten franchises).
// Data from /api/auction-2027/competition (static fallback /data/auction-competition.json).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Segmented, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { apiGet, apiPost } from "@/lib/discovery-api";
import { useScenarioEvents } from "@/lib/scenario-events";
import { ROLE_EMOJI, fetchNavigator, useFranchiseRanks } from "@/lib/franchise-rank";

type Level = "primary" | "secondary" | "backup" | "opportunistic" | "covered" | "blocked" | "unknown" | "none";
interface Snap {
  meta: { teams: string[]; purse: { team: string; purseLakh: number; slots: number; overseasSlots: number }[]; note: string; nexusVersion: string };
  definitions: Record<Level, string>; levels: Level[];
  roles: { role: string; demand: number; supply: number; scarcity: string; byTeam: { team: string; level: Level; mandates: string[]; budgetLakh: number }[] }[];
  players: { listSrNo: number; name: string; set: string; setNo: number; overseas: boolean; reserveLakh: number; p50: number; sold: number | null; pressure: number; rivals: number; byTeam: { team: string; level: Level; mandateId: string | null; priority: string | null; plan: string | null; fit: number | null; simShare: number }[] }[];
  sets: { setNo: number; code: string; players: number; byTeam: { team: string; heat: number; primary: number; secondary: number; backup: number; opportunistic: number; blocked: number; targets: { srNo: number; name: string; level: Level; plan: string | null; fit: number | null; afford?: string | null }[] }[] }[];
}
async function fetchCompetition(): Promise<Snap> {
  try { return await apiGet<Snap>("/api/auction-2027/competition"); }
  catch {
    return apiGet<Snap>(`${import.meta.env.BASE_URL}data/auction-competition.json`);
  }
}

const CELL: Record<Level, string> = {
  primary: "bg-rose-500/80 text-white", secondary: "bg-amber-500/70 text-white", backup: "bg-sky-500/40 text-sky-50", opportunistic: "bg-violet-500/40 text-violet-50",
  covered: "bg-emerald-500/15 text-emerald-300", blocked: "bg-slate-700 text-slate-400 line-through", unknown: "bg-transparent text-slate-500 border border-dashed border-slate-500/40", none: "bg-transparent text-slate-600",
};
const SHORT: Record<Level, string> = { primary: "P", secondary: "S", backup: "B", opportunistic: "O", covered: "C", blocked: "X", unknown: "?", none: "·" };
const LABEL: Record<Level, string> = { primary: "Primary", secondary: "Secondary", backup: "Backup", opportunistic: "Opportunistic", covered: "Covered", blocked: "Blocked", unknown: "Unknown", none: "No fit" };
type View = "roles" | "players" | "sets";
// With one franchise picked, keep only rows that franchise is actually chasing.
const ACTIVE = new Set<Level>(["primary", "secondary", "backup", "opportunistic"]);
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-1.5 py-2 font-semibold whitespace-nowrap";

export default function CompetitionIndex({ open, team, onPosition }: { open: (id: number) => void; team: string; onPosition?: (pos: string, team: string) => void }) {
  const events = useScenarioEvents();
  const q = useQuery({ queryKey: ["auction-competition", events], queryFn: () => (events.length ? apiPost<Snap>("/api/auction-2027/competition", { events }) : fetchCompetition()), staleTime: 5 * 60_000 });
  const [view, setView] = useState<View>("roles");
  const [text, setText] = useState("");
  const [set, setSet] = useState("");
  const [min, setMin] = useState("0");
  const ranks = useFranchiseRanks();
  const nav = useQuery({ queryKey: ["auction-navigator"], queryFn: () => fetchNavigator(), staleTime: 5 * 60_000 });
  // Navigator positions × teams: who each team chases among the players who fit that position.
  const positions = useMemo(() => {
    if (!nav.data || !q.data) return [];
    const byId = new Map(q.data.players.map((p) => [p.listSrNo, p]));
    const rank = (l: Level) => ["primary", "secondary", "backup", "opportunistic"].indexOf(l);
    return nav.data.positions.map((pos) => {
      const ids = pos.candidates.filter((c) => (c.fit ?? 0) >= 50).map((c) => c.listSrNo);
      const byTeam = q.data!.meta.teams.map((t) => {
        const chased = ids.map((id) => byId.get(id)).filter((p) => p && ACTIVE.has(p.byTeam.find((x) => x.team === t)?.level ?? "none"))
          .map((p) => ({ name: p!.name, level: p!.byTeam.find((x) => x.team === t)!.level }));
        const top = chased.map((c) => c.level).sort((x, y) => rank(x) - rank(y))[0] ?? "none";
        return { team: t, level: top as Level, names: chased.map((c) => c.name) };
      });
      return { id: pos.id, label: pos.label, pool: ids.length, demand: byTeam.filter((x) => x.names.length).length, byTeam };
    });
  }, [nav.data, q.data]);
  const rankFor = (t: string, id: number) => ranks?.get(t)?.get(id);
  const players = useMemo(() => {
    const s = text.trim().toLowerCase();
    return (q.data?.players ?? []).filter((p) => (!s || p.name.toLowerCase().includes(s)) && (!set || p.set === set) && p.rivals >= Number(min)).sort((a, b) => (team ? (rankFor(team, a.listSrNo)?.rank ?? 999) - (rankFor(team, b.listSrNo)?.rank ?? 999) : 0) || b.pressure - a.pressure || a.listSrNo - b.listSrNo);
  }, [q.data, text, set, min, team, ranks]);

  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading competition index…" />;
  const d = q.data, teams = d.meta.teams;
  const head = (first: string[]) => (
    <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
      <tr>{first.map((h) => <th key={h} className={`${th} text-left`}>{h}</th>)}{teams.map((t) => <th key={t} className={th}><span className="inline-flex flex-col items-center gap-0.5"><TeamLogo team={t} size="w-4 h-4" />{t}</span></th>)}</tr>
    </thead>
  );
  const cell = (l: Level, title: string, label?: string | number) => <td className="px-0.5 py-0.5"><div title={`${LABEL[l]}: ${title}`} className={`mx-auto flex h-6 min-w-[2rem] items-center justify-center rounded text-[10px] font-bold ${CELL[l]}`}>{label ?? SHORT[l]}</div></td>;

  return (
    <Card>
      <SectionTitle icon={<Flame className="w-4 h-4 text-rose-400" />} title="Recruitment competition index" sub="Who is chasing what, from the same auction plan, role matrix and simulation as every other auction page" />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Segmented label="Heatmap" value={view} onChange={setView} options={[{ value: "roles", label: "Role × franchise" }, { value: "players", label: "Player × franchise" }, { value: "sets", label: "Set × franchise" }]} />
        {view === "players" && <>
          <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Search
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Player" className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1.5 text-xs normal-case tracking-normal text-slate-900 dark:text-white" />
          </label>
          <Select label="Set" value={set} onChange={setSet} options={[{ value: "", label: "All" }, ...d.sets.map((s) => ({ value: s.code, label: s.code }))]} />
          <Select label="Rival targets" value={min} onChange={setMin} options={[{ value: "0", label: "Any" }, { value: "1", label: "1+" }, { value: "2", label: "2+" }, { value: "3", label: "3+" }]} />
          <span className="text-[11px] text-slate-500">{players.length} shown</span>
        </>}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
        {d.levels.map((l) => <span key={l} title={d.definitions[l]} className={`rounded px-1.5 py-0.5 font-semibold ${CELL[l]}`}>{SHORT[l]} {LABEL[l]}</span>)}
        <span className="text-slate-500">Hover a level or cell for its rule.</span>
      </div>

      {/* Mobile compact competition cards (< 768px) */}
      <div className="mt-3 space-y-2 md:hidden">
        {view === "roles" && positions.map((r) => (
          <details key={r.id} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-xs">
            <summary className="flex items-center justify-between gap-2 cursor-pointer list-none">
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">{ROLE_EMOJI[r.id] ?? "•"} {r.label}</div>
                <div className="text-[10.5px] text-slate-500">{r.demand} teams chasing · {r.pool} players fit</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {r.byTeam.filter((c) => c.names.length > 0).slice(0, 4).map((c) => (
                  <span key={c.team} className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${CELL[c.level]}`}>
                    {c.team}
                  </span>
                ))}
              </div>
            </summary>
            <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 grid grid-cols-2 gap-1.5 text-[11px]">
              {r.byTeam.filter((c) => c.names.length > 0).map((c) => (
                <button
                  key={c.team}
                  type="button"
                  onClick={() => onPosition?.(r.id, c.team)}
                  className="flex items-center justify-between gap-1 rounded border border-slate-200 dark:border-white/10 px-2 py-1.5 text-left"
                >
                  <span className="inline-flex items-center gap-1 font-bold"><TeamLogo team={c.team} size="w-3.5 h-3.5" />{c.team}</span>
                  <span className={`rounded px-1 text-[10px] font-bold ${CELL[c.level]}`}>{c.names.length}</span>
                </button>
              ))}
            </div>
          </details>
        ))}

        {view === "players" && players.slice(0, 80).map((p) => (
          <details key={p.listSrNo} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-xs">
            <summary className="flex items-center justify-between gap-2 cursor-pointer list-none">
              <div className="min-w-0">
                <div className="font-bold text-slate-900 dark:text-white truncate">{p.name} {p.overseas ? <span className="text-[10px] text-slate-500">OS</span> : null}</div>
                <div className="text-[10.5px] text-slate-500">{p.set} · Est. {cr(p.p50)} · {p.rivals} rivals</div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {p.byTeam.filter((c) => ACTIVE.has(c.level)).slice(0, 4).map((c) => (
                  <span key={c.team} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${CELL[c.level]}`}>{c.team}</span>
                ))}
              </div>
            </summary>
            <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5 text-[11px]">
              <div className="flex flex-wrap gap-1">
                {p.byTeam.filter((c) => ACTIVE.has(c.level)).map((c) => (
                  <span key={c.team} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${CELL[c.level]}`}>
                    {c.team} {SHORT[c.level]}{c.plan ? `·${c.plan}` : ""}
                  </span>
                ))}
              </div>
              <button type="button" onClick={() => open(p.listSrNo)} className="min-h-[36px] inline-flex items-center font-semibold text-amber-500">
                Open in Price Lab →
              </button>
            </div>
          </details>
        ))}

        {view === "sets" && d.sets.map((s) => (
          <details key={s.setNo} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-xs">
            <summary className="flex items-center justify-between gap-2 cursor-pointer list-none">
              <span className="font-bold text-slate-900 dark:text-white">Set {s.setNo} · {s.code}</span>
              <span className="text-[11px] text-slate-500">{s.players} players</span>
            </summary>
            <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5 text-[11px]">
              {s.byTeam.filter((c) => c.targets.length > 0).map((c) => (
                <div key={c.team} className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center gap-1 font-bold w-12 shrink-0"><TeamLogo team={c.team} size="w-3.5 h-3.5" />{c.team}</span>
                  {c.targets.map((t) => (
                    <button key={t.srNo} type="button" onClick={() => open(t.srNo)} className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${CELL[t.level]}`}>
                      {SHORT[t.level]} {t.name.split(" ").slice(-1)[0]}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>

      <div className="mt-3 hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
        {view === "roles" && (
          <table className="w-full min-w-[900px] text-xs tabular-nums">
            {head(["Position", "Teams chasing", "Players who fit"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {!positions.length && <tr><td colSpan={13} className="px-2 py-3 text-slate-500">Loading positions…</td></tr>}
              {positions.map((r) => (
                <tr key={r.id} className={team && !r.byTeam.find((x) => x.team === team)?.names.length ? "opacity-50" : ""}>
                  <td className="px-2 py-1 font-semibold text-slate-900 dark:text-white whitespace-nowrap"><span aria-hidden="true" className="mr-1.5">{ROLE_EMOJI[r.id] ?? "•"}</span>{r.label}</td>
                  <td className="px-1.5 text-center">{r.demand}</td><td className="px-1.5 text-center">{r.pool}</td>
                  {r.byTeam.map((c) => c.names.length && onPosition
                    ? <td key={c.team} className="px-0.5 py-0.5"><button type="button" onClick={() => onPosition(r.id, c.team)} title={`${LABEL[c.level]}: ${c.names.join(", ")} — open in Navigator`} className={`mx-auto flex h-6 min-w-[2rem] items-center justify-center rounded text-[10px] font-bold hover:ring-2 hover:ring-amber-400 ${CELL[c.level]}`}>{c.names.length}</button></td>
                    : cell(c.level, c.names.length ? c.names.join(", ") : "Chasing nobody in this position", c.names.length || undefined))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view === "players" && (
          <table className="w-full min-w-[1000px] text-xs tabular-nums">
            {head([team ? `${team} order` : "#", "Player", "Set", "Price if sold", "Rivals"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {players.map((p) => (
                <tr key={p.listSrNo} className="hover:bg-amber-400/5">
                  <td className="px-2 py-1 font-bold tabular-nums text-slate-900 dark:text-white">{team ? `#${rankFor(team, p.listSrNo)?.rank ?? "…"}` : p.listSrNo}</td>
                  <td className="px-2 py-1 whitespace-nowrap"><button onClick={() => open(p.listSrNo)} className="font-semibold text-slate-900 dark:text-white hover:underline">{p.name}</button>{p.overseas && <span className="ml-1 text-[10px] text-slate-500">OS</span>}</td>
                  <td className="px-1.5 text-slate-500">{p.set}</td>
                  <td className="px-1.5 whitespace-nowrap">{cr(p.p50)}</td>
                  <td className="px-1.5 text-center font-bold">{p.rivals}</td>
                  {p.byTeam.map((c) => { const r = rankFor(c.team, p.listSrNo); return cell(c.level, [r && `#${r.rank} of ${r.of} on ${c.team}'s table — ${r.note}`, [c.mandateId && `${c.priority} ${c.mandateId}`, c.plan && `Plan ${c.plan}`, c.fit != null && `fit ${c.fit}`, c.simShare ? `bought in ${Math.round(c.simShare * 100)}% of sims` : null].filter(Boolean).join(" · ") || LABEL[c.level]].filter(Boolean).join(" · "), r ? r.rank : undefined); })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view === "sets" && (
          <table className="w-full min-w-[1100px] text-xs tabular-nums">
            {head(["Set", "Players"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {d.sets.map((s) => (
                <tr key={s.setNo}>
                  <td className="px-2 py-1 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{s.setNo}. {s.code}</td>
                  <td className="px-1.5 text-center">{s.players}</td>
                  {s.byTeam.map((c) => {
                    const l: Level = c.primary ? "primary" : c.secondary ? "secondary" : c.backup ? "backup" : c.opportunistic ? "opportunistic" : "none";
                    return <td key={c.team} className="px-0.5 py-0.5 align-top"><div title={`${c.primary} primary · ${c.secondary} secondary · ${c.backup} backup · ${c.opportunistic} opportunistic`} className={`rounded px-1 py-0.5 text-[10px] leading-tight ${c.targets.length ? CELL[l] : "text-slate-500 text-center"}`}>{c.targets.length ? c.targets.map((t) => <button type="button" key={t.srNo} onClick={() => open(t.srNo)} title={`${t.name} · ${t.level}${t.plan ? ` · Plan ${t.plan}` : ""}${t.fit != null ? ` · fit ${t.fit}` : ""}${t.afford ? ` · ${t.afford}` : ""}`} className="block whitespace-nowrap text-left hover:underline"><b>{SHORT[t.level]}</b> {t.name.split(" ").slice(-1)[0]}</button>) : "·"}</div></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="mt-2 grid gap-1 text-[10px] text-slate-500 dark:text-muted-foreground sm:grid-cols-5">
        {d.meta.purse.map((t) => <span key={t.team}><b>{t.team}</b> {cr(t.purseLakh)} · {t.slots} slots · {t.overseasSlots} OS</span>)}
      </div>
      <p className="mt-2 text-[10px] text-slate-500 dark:text-muted-foreground">
        {view === "roles" ? "Rows are the Navigator positions. Each cell counts the players who fit that position (fit 50+) that the team is chasing, coloured by its strongest interest; hover for names." : view === "sets" ? "Each cell lists every active candidate in the set for that team: P primary, S secondary, B backup, O opportunistic, in that order, then the team's plan order. A dot means none. Hover a name for the full name, plan, fit and affordability; click to open him." : "Cells show the Plan letter where he is in a team's Plan A–C. Sorted by competition pressure (primary 3, secondary 2, backup 1, opportunistic 0.5)."} {d.meta.note}
      </p>
    </Card>
  );
}
