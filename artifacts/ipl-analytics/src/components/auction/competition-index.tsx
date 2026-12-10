// Recruitment Competition Index: three heatmaps (tactical role, player, auction set × ten franchises).
// Data from /api/auction-2027/competition (static fallback /data/auction-competition.json).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Segmented, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { apiGet } from "@/lib/discovery-api";

type Level = "primary" | "secondary" | "backup" | "opportunistic" | "covered" | "blocked" | "unknown" | "none";
interface Snap {
  meta: { teams: string[]; purse: { team: string; purseLakh: number; slots: number; overseasSlots: number }[]; note: string; nexusVersion: string };
  definitions: Record<Level, string>; levels: Level[];
  roles: { role: string; demand: number; supply: number; scarcity: string; byTeam: { team: string; level: Level; mandates: string[]; budgetLakh: number }[] }[];
  players: { listSrNo: number; name: string; set: string; setNo: number; overseas: boolean; reserveLakh: number; p50: number; sold: number | null; pressure: number; rivals: number; byTeam: { team: string; level: Level; mandateId: string | null; priority: string | null; plan: string | null; fit: number | null; simShare: number }[] }[];
  sets: { setNo: number; code: string; players: number; byTeam: { team: string; heat: number; primary: number; secondary: number; backup: number; opportunistic: number; blocked: number; targets: string[] }[] }[];
}
async function fetchCompetition(): Promise<Snap> {
  try { return await apiGet<Snap>("/api/auction-2027/competition"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-competition.json`);
    if (!r.ok) throw new Error("Competition index is not available");
    return r.json();
  }
}

const CELL: Record<Level, string> = {
  primary: "bg-rose-500/80 text-white", secondary: "bg-amber-500/70 text-white", backup: "bg-sky-500/40 text-sky-50", opportunistic: "bg-violet-500/40 text-violet-50",
  covered: "bg-emerald-500/15 text-emerald-300", blocked: "bg-slate-700 text-slate-400 line-through", unknown: "bg-transparent text-slate-500 border border-dashed border-slate-500/40", none: "bg-transparent text-slate-600",
};
const SHORT: Record<Level, string> = { primary: "P", secondary: "S", backup: "B", opportunistic: "O", covered: "C", blocked: "X", unknown: "?", none: "·" };
const LABEL: Record<Level, string> = { primary: "Primary", secondary: "Secondary", backup: "Backup", opportunistic: "Opportunistic", covered: "Covered", blocked: "Blocked", unknown: "Unknown", none: "No fit" };
type View = "roles" | "players" | "sets";
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-1.5 py-2 font-semibold whitespace-nowrap";

export default function CompetitionIndex({ open }: { open: (id: number) => void }) {
  const q = useQuery({ queryKey: ["auction-competition"], queryFn: fetchCompetition, staleTime: 5 * 60_000 });
  const [view, setView] = useState<View>("roles");
  const [text, setText] = useState("");
  const [set, setSet] = useState("");
  const [min, setMin] = useState("2");
  const players = useMemo(() => {
    const s = text.trim().toLowerCase();
    return (q.data?.players ?? []).filter((p) => (!s || p.name.toLowerCase().includes(s)) && (!set || p.set === set) && p.rivals >= Number(min)).sort((a, b) => b.pressure - a.pressure || a.listSrNo - b.listSrNo);
  }, [q.data, text, set, min]);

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

      <div className="mt-3 max-h-[70vh] overflow-auto rounded-lg border border-slate-200 dark:border-white/10">
        {view === "roles" && (
          <table className="w-full min-w-[900px] text-xs tabular-nums">
            {head(["Tactical role", "Teams", "Pool", "Supply"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {d.roles.map((r) => (
                <tr key={r.role}>
                  <td className="px-2 py-1 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{r.role}</td>
                  <td className="px-1.5 text-center">{r.demand}</td><td className="px-1.5 text-center">{r.supply}</td>
                  <td className={`px-1.5 text-[11px] font-semibold ${r.scarcity === "scarce" ? "text-rose-400" : r.scarcity === "tight" ? "text-amber-400" : "text-slate-500"}`}>{r.scarcity}</td>
                  {r.byTeam.map((c) => cell(c.level, c.mandates.length ? `${c.mandates.join(", ")} · budget ${cr(c.budgetLakh)}` : LABEL[c.level], c.mandates.length ? c.mandates.map((m) => m.split(" ")[1]).join("/") : undefined))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view === "players" && (
          <table className="w-full min-w-[1000px] text-xs tabular-nums">
            {head(["Player", "Set", "Price if sold", "Rivals"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {players.map((p) => (
                <tr key={p.listSrNo} className="hover:bg-amber-400/5">
                  <td className="px-2 py-1 whitespace-nowrap"><button onClick={() => open(p.listSrNo)} className="font-semibold text-slate-900 dark:text-white hover:underline">{p.name}</button>{p.overseas && <span className="ml-1 text-[10px] text-slate-500">OS</span>}</td>
                  <td className="px-1.5 text-slate-500">{p.set}</td>
                  <td className="px-1.5 whitespace-nowrap">{cr(p.p50)}</td>
                  <td className="px-1.5 text-center font-bold">{p.rivals}</td>
                  {p.byTeam.map((c) => cell(c.level, [c.mandateId && `${c.priority} ${c.mandateId}`, c.plan && `Plan ${c.plan}`, c.fit != null && `fit ${c.fit}`, c.simShare ? `bought in ${Math.round(c.simShare * 100)}% of sims` : null].filter(Boolean).join(" · ") || LABEL[c.level], c.plan ?? undefined))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view === "sets" && (
          <table className="w-full min-w-[900px] text-xs tabular-nums">
            {head(["Set", "Players"])}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {d.sets.map((s) => (
                <tr key={s.setNo}>
                  <td className="px-2 py-1 font-semibold text-slate-900 dark:text-white whitespace-nowrap">{s.setNo}. {s.code}</td>
                  <td className="px-1.5 text-center">{s.players}</td>
                  {s.byTeam.map((c) => {
                    const l: Level = c.primary ? "primary" : c.secondary ? "secondary" : c.backup ? "backup" : c.opportunistic ? "opportunistic" : "none";
                    return cell(l, `${c.primary} primary · ${c.secondary} secondary · ${c.backup} backup${c.targets.length ? ` — ${c.targets.join(", ")}` : ""}`, c.primary + c.secondary || (c.backup ? `${c.backup}b` : "·"));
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
        {view === "roles" ? "Cells show the priority of each open mandate in that role. Pool = candidates whose best open-role fit is this role (counted once). Supply: scarce under 2 per team chasing, tight under 5." : view === "sets" ? "Cells count primary + secondary targets in the set; a number with b counts backups only. Hover for names." : "Cells show the Plan letter where he is in a team's Plan A–C. Sorted by competition pressure (primary 3, secondary 2, backup 1, opportunistic 0.5)."} {d.meta.note}
      </p>
    </Card>
  );
}
