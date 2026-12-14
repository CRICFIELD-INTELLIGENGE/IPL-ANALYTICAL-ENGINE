// Player Tactical Role Matrix: detailed classification of all 282 candidates and where each fits for the ten franchises.
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Grid3x3 } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { SLOTS, fetchClassification, type ClassifiedPlayer, type Tag } from "@/lib/auction-classification";
import { FranchiseConnections, useFranchiseDna } from "./franchise-connections";
import { useFranchiseRanks } from "@/lib/franchise-rank";
import { useShowcase } from "@/lib/showcase-query";
import { typeRanks } from "@/lib/showcase";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"];
const CATS = ["Indian capped", "Indian uncapped", "Overseas capped", "Overseas uncapped", "Associate"];
const BASIS_CLS: Record<string, string> = {
  record: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200",
  list: "border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300",
  adaptation: "border-dashed border-amber-500/60 italic text-amber-700 dark:text-amber-200",
};
const EVIDENCE_CLS: Record<string, string> = { record: "text-emerald-600 dark:text-emerald-300", owner: "text-cyan-600 dark:text-cyan-300", profile: "text-slate-400" };
const EVIDENCE_LABEL: Record<string, string> = { record: "has data", owner: "scouting / T20", profile: "profile only" };
const P_CLS: Record<string, string> = { P0: "text-rose-500", P1: "text-amber-500", P2: "text-sky-500" };
type Sort = "list" | "name" | "wanted";

const Chip = ({ t }: { t: Tag }) => <span title={t.note} className={`inline-block whitespace-nowrap rounded border px-1.5 py-px text-[10px] ${BASIS_CLS[t.basis]}`}>{t.tag}</span>;

export default function RoleMatrix({ open, team }: { open: (id: number) => void; team: string }) {
  const q = useQuery({ queryKey: ["auction-classification"], queryFn: fetchClassification, staleTime: 5 * 60_000 });
  const [text, setText] = useState("");
  const [cat, setCat] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [slot, setSlot] = useState("");
  const [ev, setEv] = useState("");
  const [linked, setLinked] = useState("");
  const dna = useFranchiseDna();
  const linkedSet = useMemo(() => new Set((dna.data?.players ?? []).filter((p) => p.connections.some((c) => c.team === linked)).map((p) => p.listSrNo)), [dna.data, linked]);
  const [sort, setSort] = useState<Sort>("list");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"matrix" | "v10">("matrix");
  const [boardKey, setBoardKey] = useState<string>("open-IND");
  const [v10Hand, setV10Hand] = useState<"" | "LHB" | "RHB">("");
  const [v10Arm, setV10Arm] = useState<"" | "left" | "right">("");
  const [v10Capped, setV10Capped] = useState<"" | "Capped" | "Uncapped">("");
  const franchise = useFranchiseRanks(), sc = useShowcase();
  // Every player's place within his role type for this team, even where the team has no open role for that type.
  const byType = useMemo(() => {
    const r = team ? franchise?.get(team) : undefined;
    return r && sc.data ? typeRanks(sc.data.players, (sr) => r.get(sr)?.rank) : null;
  }, [franchise, sc.data, team]);

  const rows = useMemo(() => {
    const s = text.trim().toLowerCase();
    const out = (q.data?.players ?? []).filter((p) =>
      (!s || p.name.toLowerCase().includes(s) || p.set.toLowerCase().includes(s)) && (!cat || p.recruitment === cat) && (!ev || p.evidence === ev)
      && (!slot || p.batting.slots.some((x) => x.slot === slot && x.basis !== "adaptation")) && (!team || !openOnly || p.matrix.some((m) => m.team === team)) && (!linked || linkedSet.has(p.listSrNo)));
    const by = { list: (a: ClassifiedPlayer, b: ClassifiedPlayer) => a.listSrNo - b.listSrNo, name: (a: ClassifiedPlayer, b: ClassifiedPlayer) => a.name.localeCompare(b.name), wanted: (a: ClassifiedPlayer, b: ClassifiedPlayer) => b.matrix.length - a.matrix.length || a.listSrNo - b.listSrNo };
    return out.sort(team && sort === "wanted" ? (a, b) => (b.matrix.find((m) => m.team === team)?.score ?? 0) - (a.matrix.find((m) => m.team === team)?.score ?? 0) : by[sort]);
  }, [q.data, text, team, cat, slot, ev, sort, linked, linkedSet, openOnly]);

  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading player classification…" />;
  const th = (label: string, key?: Sort) => (
    <th className="sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap">
      {key ? <button onClick={() => setSort(key)} className={sort === key ? "text-amber-500" : ""}>{label}{sort === key ? " ↓" : ""}</button> : label}
    </th>
  );
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle
          icon={<Grid3x3 className="w-4 h-4 text-amber-400" />}
          title="Player tactical role matrix"
          sub={
            q.data.meta.v10
              ? `${q.data.players.length} candidates · ${q.data.meta.v10.boardsCount} approved V10 boards (${q.data.meta.v10.entriesCount} ranks)`
              : `${q.data.players.length} candidates · record window ${q.data.meta.window.from} to ${q.data.meta.window.to}`
          }
        />
        {q.data.v10Boards && q.data.v10Boards.length > 0 && (
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-xs">
            <button type="button" onClick={() => setViewMode("matrix")} className={`px-2.5 py-1 rounded-md font-semibold ${viewMode === "matrix" ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : "text-slate-500"}`}>
              282 Matrix
            </button>
            <button type="button" onClick={() => setViewMode("v10")} className={`px-2.5 py-1 rounded-md font-semibold ${viewMode === "v10" ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : "text-slate-500"}`}>
              24 Approved V10 Boards
            </button>
          </div>
        )}
      </div>
      {viewMode === "v10" && q.data.v10Boards ? (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select
              label="Approved Board (24)"
              value={boardKey}
              onChange={setBoardKey}
              options={q.data.v10Boards.map((b) => ({ value: b.key, label: `${b.role} (${b.nationality}) · ${b.entries.length}` }))}
            />
            <Select label="Batting Hand" value={v10Hand} onChange={(v) => setV10Hand(v as "" | "LHB" | "RHB")} options={[{ value: "", label: "All" }, { value: "LHB", label: "Left-handed" }, { value: "RHB", label: "Right-handed" }]} />
            <Select label="Bowling Arm" value={v10Arm} onChange={(v) => setV10Arm(v as "" | "left" | "right")} options={[{ value: "", label: "All" }, { value: "left", label: "Left-arm" }, { value: "right", label: "Right-arm" }]} />
            <Select label="Status" value={v10Capped} onChange={(v) => setV10Capped(v as "" | "Capped" | "Uncapped")} options={[{ value: "", label: "All" }, { value: "Capped", label: "Capped" }, { value: "Uncapped", label: "Uncapped" }]} />
          </div>
          {(() => {
            const b = q.data.v10Boards.find((x) => x.key === boardKey) ?? q.data.v10Boards[0];
            const filtered = b.entries.filter((e) =>
              (!v10Hand || (e.battingHand ?? "").toUpperCase().startsWith(v10Hand === "LHB" ? "L" : "R")) &&
              (!v10Arm || (v10Arm === "left" ? /left/i.test(e.bowlingStyle ?? "") : !!e.bowlingStyle && !/left/i.test(e.bowlingStyle))) &&
              (!v10Capped || e.cappedStatus === v10Capped),
            );
            return (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
                <table className="w-full text-xs tabular-nums">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                    <tr>
                      <th className="px-2 py-2 text-left">V10 Rank</th>
                      {filtered.length !== b.entries.length && <th className="px-2 py-2 text-left">Filtered</th>}
                      <th className="px-2 py-2 text-left">Player</th>
                      <th className="px-2 py-2 text-left">Set · Lot</th>
                      <th className="px-2 py-2 text-left">Hand / Style</th>
                      <th className="px-2 py-2 text-left">Base</th>
                      <th className="px-2 py-2 text-left">Eligibility</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {filtered.map((e, i) => (
                      <tr key={e.lot} onClick={() => open(e.lot)} className="cursor-pointer hover:bg-amber-400/5">
                        <td className="px-2 py-1.5 font-bold text-cyan-600 dark:text-cyan-300">#{e.rank}</td>
                        {filtered.length !== b.entries.length && <td className="px-2 py-1.5 text-slate-500">#{i + 1}</td>}
                        <td className="px-2 py-1.5 font-semibold text-slate-900 dark:text-white">{e.name}</td>
                        <td className="px-2 py-1.5 text-slate-500">#{e.lot} · {e.set}</td>
                        <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{[e.battingHand, e.bowlingStyle].filter(Boolean).join(" · ") || "—"}</td>
                        <td className="px-2 py-1.5">₹{e.reservePriceLakh >= 100 ? `${(e.reservePriceLakh / 100).toFixed(2)} Cr` : `${e.reservePriceLakh} L`}</td>
                        <td className="px-2 py-1.5">
                          <span className={`rounded border px-1.5 py-px text-[10px] ${e.isUserAdded ? "border-dashed border-amber-400/60 text-amber-600 dark:text-amber-300" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"}`}>
                            {e.overrideLabel ?? (e.isUserAdded ? "Added by you" : "Approved primary")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      ) : (
      <>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Search
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Player or set" className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1.5 text-xs normal-case tracking-normal text-slate-900 dark:text-white" />
        </label>
        {team && <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-300"><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open mandate matches only</label>}
        <Select label="Category" value={cat} onChange={setCat} options={[{ value: "", label: "All" }, ...CATS.map((c) => ({ value: c, label: c }))]} />
        <Select label="Batting slot" value={slot} onChange={setSlot} options={[{ value: "", label: "Any" }, ...SLOTS.map((s) => ({ value: s, label: s }))]} />
        <Select label="Evidence" value={ev} onChange={setEv} options={[{ value: "", label: "All" }, { value: "record", label: "Has data" }, { value: "owner", label: "Scouting / T20" }, { value: "profile", label: "Profile only" }]} />
        <Select label="Connected to" value={linked} onChange={setLinked} options={[{ value: "", label: "Any" }, ...TEAMS.map((t) => ({ value: t, label: t }))]} />
        <span className="text-[11px] text-slate-500 dark:text-muted-foreground">{rows.length} shown</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-muted-foreground">
        <span className={`rounded border px-1.5 ${BASIS_CLS.record}`}>from his record</span>
        <span className={`rounded border px-1.5 ${BASIS_CLS.list}`}>official list</span>
        <span className={`rounded border px-1.5 ${BASIS_CLS.adaptation}`}>adaptation, not demonstrated</span>
        <span>Hover a tag for the numbers. Click a row for all ten franchises.</span>
      </div>
      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
        <table className="w-full min-w-[1080px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
            <tr>{th("Player", "list")}{th("Category")}{th("Batting slots")}{th("Batting type")}{th("Bowling")}{th("Experience")}{th("Evidence")}{th(team ? `${team} deployment` : "Wanted by", "wanted")}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {rows.map((p) => {
              const cell = team ? p.matrix.find((m) => m.team === team) : null, isOpen = expanded === p.listSrNo;
              return (
                <Fragment key={p.listSrNo}>
                  <tr className="cursor-pointer align-top hover:bg-amber-400/5" onClick={() => setExpanded(isOpen ? null : p.listSrNo)} aria-expanded={isOpen}>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">{isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{p.name}</span>
                      <div className="pl-4 text-[10px] text-slate-500 dark:text-muted-foreground">#{p.listSrNo} · {p.set}</div>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">{p.recruitment}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">{p.batting.slots.map((s) => (
                        <span key={s.slot} title={s.basis === "adaptation" ? p.adaptations[s.slot] : `${Math.round(s.share * 100)}% of ${p.batting.innings} innings${p.batting.period === "career" ? " (career)" : ""}`}
                          className={`whitespace-nowrap rounded border px-1.5 py-px text-[10px] ${BASIS_CLS[s.basis]} ${s.level === "primary" ? "font-bold" : s.level === "occasional" ? "opacity-70" : ""}`}>{s.slot}</span>
                      ))}{!p.batting.slots.length && <span className="text-slate-400">—</span>}</div>
                      {p.batting.period === "career" && <div className="text-[10px] text-amber-600 dark:text-amber-300">career, not recent</div>}
                    </td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{[...p.batting.tactical, ...(p.allRounder ? [p.allRounder] : [])].map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{[...p.bowling.jobs, ...p.bowling.style].map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{p.experience.map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className={`px-2 py-1.5 font-semibold ${EVIDENCE_CLS[p.evidence]}`}>{EVIDENCE_LABEL[p.evidence]}</td>
                    <td className="px-2 py-1.5">
                      {team ? (cell ? <span><b className={P_CLS[cell.priority]}>{cell.priority}</b> {cell.role}<span className="text-slate-500"> · fit {cell.score}{cell.plan ? ` · Plan ${cell.plan}` : ""}{cell.ceilingLakh != null ? ` · ≤ ${cr(cell.ceilingLakh)}` : ""}</span></span> : <NearCell near={p.near?.find((m) => m.team === team)} team={team} place={byType?.get(p.listSrNo)} />)
                        : <div className="flex flex-wrap gap-1">{p.matrix.map((m) => <span key={m.team} title={`${m.priority} ${m.role} · fit ${m.score}`} className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px]"><TeamLogo team={m.team} size="w-3.5 h-3.5" /><b className={P_CLS[m.priority]}>{m.plan ?? m.priority}</b></span>)}{!p.matrix.length && <span className="text-slate-400">{p.evidence === "profile" ? "Profile only" : "No qualifying open mandate"}</span>}</div>}
                    </td>
                  </tr>
                  {isOpen && <tr><td colSpan={8} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-3"><Detail p={p} open={open} highlight={team || linked} /></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-[11px] text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-semibold">How players are classified</summary>
        <dl className="mt-2 grid gap-1.5">{Object.entries(q.data.definitions).map(([k, v]) => <div key={k}><dt className="inline font-semibold capitalize">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>
      </details>
      </>
      )}
    </Card>
  );
}

/** No open role reaches 50: his closest one, marked under the line, or why there is none. */
function NearCell({ near, team, place }: { near?: { role: string; priority: string; score: number }; team: string; place?: { type: string; k: number; n: number } }) {
  const at = place && <div className="text-[10px] text-slate-500" title={`His place among the ${place.n} ${place.type.toLowerCase()}s in ${team}'s own 1-282 order`}>{place.type} #{place.k} of {place.n} for {team}</div>;
  if (!near) return <span className="text-slate-400">{at ?? null}<span className="text-[10px]">No open {team} role for this type</span></span>;
  return <span className="text-slate-500" title="Not a deployment: no open role reaches the credible line (50)"><b className={P_CLS[near.priority]}>{near.priority}</b> {near.role}<span> · fit {near.score}, under 50</span>{at}</span>;
}

function Detail({ p, open, highlight }: { p: ClassifiedPlayer; open: (id: number) => void; highlight?: string }) {
  const fmt = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.toUpperCase()} ${n}`).join(" · ") || "none";
  const notes = [...p.batting.tactical, ...p.bowling.jobs, ...(p.allRounder ? [p.allRounder] : []), ...p.experience].filter((t) => t.note);
  return (
    <div className="grid gap-4 lg:grid-cols-3 text-[11px]">
      <div className="lg:col-span-2">
        <div className="mb-1.5 font-semibold text-slate-900 dark:text-white">Deployment across franchises <span className="font-normal text-slate-500">(best open role counts; others are alternatives)</span></div>
        {p.matrix.length ? (
          <table className="w-full tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr className="text-left"><th className="py-1">Team</th><th>Priority role</th><th>Fit</th><th>Plan</th><th>Ceiling</th><th>XI (IPL record)</th><th>Alternatives</th></tr></thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
              {p.matrix.map((m) => (
                <tr key={m.team} className="align-top">
                  <td className="py-1 pr-2"><span className="inline-flex items-center gap-1 font-bold"><TeamLogo team={m.team} size="w-4 h-4" />{m.team}</span></td>
                  <td className="pr-2"><b className={P_CLS[m.priority]}>{m.priority}</b> {m.role}</td>
                  <td className="pr-2 whitespace-nowrap">{m.score}<span className="text-slate-500"> {m.evidence === "profile" ? "profile" : m.evidence === "owner" ? "owner evidence" : m.slotFit === "flex" ? "slot flex" : m.slotFit === "recent" ? "recent slot" : ""}</span></td>
                  <td className="pr-2">{m.plan ? `Plan ${m.plan}` : "—"}</td>
                  <td className="pr-2 whitespace-nowrap">{m.ceilingLakh != null ? cr(m.ceilingLakh) : "—"}</td>
                  <td className="pr-2">{m.xi ? (m.xi.enters ? `In, for ${m.xi.replaces.join(", ") || "an open slot"}` : "Not in best XI") : "—"}</td>
                  <td className="text-slate-500">{m.alternatives.map((a) => `${a.priority} ${a.role}`).join("; ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-slate-500">No open P0–P2 mandate passed the current fit threshold (≥50). This does not rule out backup, developmental or structural alternatives. {p.evidence === "profile" ? "Linked match evidence is insufficient; review the player dossier." : "Review the role evidence and alternative squad combinations before making a recommendation."}</p>}
        <button onClick={() => open(p.listSrNo)} className="mt-2 text-amber-500 hover:underline">Price range and likely buyers →</button>
        <div className="mt-3 mb-1.5 font-semibold text-slate-900 dark:text-white">Franchise connections</div>
        <FranchiseConnections sr={p.listSrNo} highlight={highlight || undefined} />
      </div>
      <div className="space-y-2 text-slate-600 dark:text-slate-300">
        {p.batting.periodNote && <p className="text-amber-600 dark:text-amber-300">{p.batting.periodNote}</p>}
        {p.batting.recentShift && <p><b>Recent shift:</b> {p.batting.recentShift}</p>}
        {Object.entries(p.adaptations).map(([s, n]) => <p key={s}><b>{s} (adaptation):</b> {n}</p>)}
        {notes.length > 0 && <ul className="space-y-0.5">{notes.map((t) => <li key={t.tag}><b>{t.tag}:</b> {t.note}</li>)}</ul>}
        <p><b>T20s in the window:</b> {fmt(p.formats.window)}</p>
        <p><b>Career T20s:</b> {fmt(p.formats.career)}</p>
        <p><b>Availability:</b> {p.availability.note}</p>
      </div>
    </div>
  );
}
