// Player tactical dossier: four separate role records (registered / actual / optimal / projected), batting and
// bowling deployment, matchups and partners. Shared by Squad HQ dossiers and the player profile page.
import { useState } from "react";
import { panel, Title } from "../hq-shared";
import { usePlayerTactical, type PlayerTactical, type PressureView } from "@/lib/tactical-api";
import type { DnaEntry } from "@/lib/squad-hq-model";
import { box, cell, Chip, Failed, fmt, Loading, SubNav, Table } from "./evidence";

type Tab = "dna" | "batting" | "bowling" | "pressure" | "matchups" | "deployment";
const SLOT: Record<string, string> = { opener: "Opener", no3: "No. 3", "no4-5": "No. 4–5", "no6-7": "No. 6–7", lower: "No. 8+" };

export default function PlayerDossier({ playerKey, framed = true, since, until, profile }: { playerKey: string | number; framed?: boolean; since?: number; until?: number; profile?: DnaEntry }) {
  const q = usePlayerTactical(playerKey, since, until);
  const [tab, setTab] = useState<Tab>("dna");
  if (q.isError) return profile ? <NewToIpl p={profile} /> : <Failed error={q.error} />;
  if (!q.data) return <Loading what="tactical dossier" />;
  const d = profile && !q.data.player.battingHand && profile.battingHand?.value
    ? { ...q.data, player: { ...q.data.player, battingHand: profile.battingHand.value.toLowerCase().startsWith("l") ? ("L" as const) : ("R" as const) } }
    : q.data;
  const tabs = ([["dna", "Roles"], ["batting", "Batting"], ["bowling", "Bowling"], ["pressure", "Under pressure"], ["matchups", "Matchups & partners"], ["deployment", "Usage across T20 leagues"]] as const)
    .filter(([id]) => (id === "batting" ? !!d.batting : id === "bowling" ? !!d.bowling : id === "deployment" ? !!d.globalDeployment || !!d.batting : true));
  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SubNav label="Dossier sections" value={tab} onChange={(v) => setTab(v)} items={tabs} />
        
      </div>
      <div className="mt-3">
        {tab === "dna" && <Dna d={d} />}
        {tab === "batting" && d.batting && <Batting d={d} />}
        {tab === "bowling" && d.bowling && <Bowling d={d} />}
        {tab === "pressure" && <Pressure d={d} />}
        {tab === "matchups" && <Matchups d={d} />}
        {tab === "deployment" && <Deployment d={d} />}
      </div>
    </>
  );
  return framed ? <section className={panel} aria-label={`${d.player.name} tactical dossier`}><Title>{d.player.name} · Tactical dossier</Title><div className="mt-3">{body}</div></section> : body;
}

function RoleCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${box} p-3 text-xs`}>
      <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--team-accent)]">{title}</div>
      <div className="mt-1 space-y-0.5 text-white/85">{children}</div>
    </div>
  );
}

function Dna({ d }: { d: PlayerTactical }) {
  const r = d.roles;
  const tone = d.assessment.verdict.startsWith("At or above") ? "good" : d.assessment.verdict.startsWith("Insufficient") ? "neutral" : "warn";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-white/75">
        <span>{d.player.battingHand === "L" ? "Left-hand bat" : d.player.battingHand === "R" ? "Right-hand bat" : "Batting hand unknown"}</span>·
        <span>{d.player.bowlingStyle ?? (d.bowling ? "Bowling style not listed" : "Does not bowl")}{d.player.archetype ? ` (${d.player.archetype})` : ""}</span>·
        <span>{d.player.overseas ? "Overseas" : "Indian"}{d.player.country ? ` · ${d.player.country}` : ""}</span>
        <Chip tone={tone}>{d.assessment.verdict}</Chip><span className="text-[11px] text-white/60">{d.assessment.why}</span>
      </div>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        <RoleCard title="Official role">
          {r.registered ? <><div>IPL listing: <b>{r.registered.iplt20Group ?? "—"}</b></div><div>Release role: <b>{r.registered.releaseRole ?? "—"}</b></div><div>2027 team: <b>{r.registered.team2027 ?? "Not retained"}</b></div></> : <div className="text-white/50">No official listing</div>}
        </RoleCard>
        <RoleCard title={`Role played (${r.actual.window})`}>
          <div>Batting: <b>{r.actual.batting ?? "Did not bat"}</b></div><div>Bowling: <b>{r.actual.bowling ?? "Did not bowl"}</b></div><div>Sides: {r.actual.teams.join(", ") || "—"}</div>
        </RoleCard>
        <RoleCard title="Best role on the numbers">
          <div>Batting: <b>{r.optimal.batting ? SLOT[r.optimal.batting.slot] ?? r.optimal.batting.slot : "Not enough innings"}</b></div>
          <div>Bowling: <b>{r.optimal.bowling?.phase ?? "Not enough balls"}</b></div>
        </RoleCard>
        <RoleCard title="2027 role">
          {r.projected ? <><div>{r.projected.team}{r.projected.xiPosition ? ` · XI No. ${r.projected.xiPosition}` : ""}</div><div><b>{r.projected.role ?? "—"}</b></div><div className="text-white/60">{r.projected.status}</div></> : <div className="text-white/50">—</div>}
        </RoleCard>
      </div>
    </div>
  );
}

function Batting({ d }: { d: PlayerTactical }) {
  const b = d.batting!;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <div>
        <div className="mb-1 text-[11px] text-white/60">{b.innings} innings · {b.balls} balls · SR {b.strikeRate} · dots {fmt(b.dotPct, "%")} · singles {fmt(b.singlesPct, "%")} · boundaries {fmt(b.boundaryPct, "%")}</div>
        <Table head={["Slot", "Inns", "Runs", "SR", "Avg", "Runs vs par / inns"]}>
          {b.slots.map((s) => <tr key={s.slot}><td className={`${cell} text-white`}>{s.label}</td><td className={`${cell} font-mono`}>{s.innings}</td><td className={`${cell} font-mono`}>{s.runs}</td><td className={`${cell} font-mono`}>{fmt(s.strikeRate)}</td><td className={`${cell} font-mono`}>{fmt(s.average)}</td><td className={`${cell} font-mono ${s.perInningsVsPar >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{s.perInningsVsPar > 0 ? "+" : ""}{s.perInningsVsPar}</td></tr>)}
        </Table>
        <div className={`${box} mt-2 p-2.5 text-[11px] text-white/75`}>
          Entry situations: mean entry over {fmt(b.situations.meanEntryOver)} · powerplay entries (No. 3+) {b.situations.powerplayEntry} · after a collapse {b.situations.collapseEntry} · death entries {b.situations.deathEntry}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold uppercase text-white/60">Acceleration (strike rate by balls faced)</div>
        <div className="grid grid-cols-4 gap-2">
          {([["First 5", b.acceleration.first5], ["First 10", b.acceleration.first10], ["First 20", b.acceleration.first20], ["After 10", b.acceleration.after10]] as const).map(([k, v]) => (
            <div key={k} className={`${box} p-2 text-center`}><div className="text-[10px] text-white/50">{k}</div><div className="font-mono text-lg font-black text-white">{fmt(v)}</div></div>
          ))}
        </div>
        <div className="mt-3 mb-1 text-[11px] font-bold uppercase text-white/60">Dismissals</div>
        <div className="flex flex-wrap gap-1">{b.dismissals.map((x) => <Chip key={x.kind}>{x.kind} {x.n}</Chip>)}</div>
      </div>
    </div>
  );
}

function Bowling({ d }: { d: PlayerTactical }) {
  const b = d.bowling!;
  const max = Math.max(1, ...b.overAllocation);
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <div>
        <div className="mb-1 text-[11px] text-white/60">{b.innings} innings · {b.balls} balls · econ {fmt(b.economy)} · {b.wickets} wkts · dots {fmt(b.dotPct, "%")} · boundary {fmt(b.boundaryPct, "%")} · 12+ overs {fmt(b.expensiveOverPct, "%")}</div>
        <Table head={["Phase", "Balls", "Econ", "League par", "Runs saved vs par", "Wkts"]}>
          {b.phases.map((p) => <tr key={p.phase}><td className={`${cell} text-white`}>{p.phase}</td><td className={`${cell} font-mono`}>{p.balls}</td><td className={`${cell} font-mono`}>{fmt(p.economy)}</td><td className={`${cell} font-mono text-white/60`}>{fmt(p.par)}</td><td className={`${cell} font-mono ${p.runsSavedVsPar >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{p.runsSavedVsPar > 0 ? "+" : ""}{p.runsSavedVsPar}</td><td className={`${cell} font-mono`}>{p.wickets}</td></tr>)}
        </Table>
        <div className="mt-3 mb-1 text-[11px] font-bold uppercase text-white/60">Over allocation (overs bowled at each over number)</div>
        <div className="flex items-end gap-1">
          {b.overAllocation.map((v, i) => <div key={i} className="flex flex-1 flex-col items-center gap-0.5" title={`Over ${i + 1}: ${v}`}><div className="flex h-12 w-full items-end overflow-hidden rounded-sm bg-white/[0.06]"><div className="w-full bg-[var(--team-accent)]" style={{ height: `${(v / max) * 100}%` }} /></div><span className="text-[9px] text-white/45">{i + 1}</span></div>)}
        </div>
      </div>
      <div className="space-y-2 text-[11px]">
        <div className={`${box} p-2.5`}><b className="text-white">Spells</b><div className="text-white/75">First spell econ {fmt(b.spells.first.economy)} ({b.spells.first.balls}b) · later spells {fmt(b.spells.later.economy)} ({b.spells.later.balls}b)</div></div>
        <div className={`${box} p-2.5`}><b className="text-white">Set vs new batter</b><div className="text-white/75">Set (15+ balls faced): econ {fmt(b.setVsNew.set.economy)}, {b.setVsNew.set.wkts} wkts ({b.setVsNew.set.balls}b) · New (under 10): econ {fmt(b.setVsNew.fresh.economy)}, {b.setVsNew.fresh.wkts} wkts ({b.setVsNew.fresh.balls}b)</div></div>
        <div className={`${box} p-2.5`}><b className="text-white">Batter handedness</b><div className="text-white/75">{b.vsHand.map((h) => `${h.hand}: econ ${fmt(h.economy)}, ${h.wickets} wkts (${h.balls}b)${h.enoughSample ? "" : " ·small"}`).join(" · ")}</div></div>
      </div>
    </div>
  );
}

function NewToIpl({ p }: { p: DnaEntry }) {
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <RoleCard title="Profile">
        <div>{p.battingHand?.value ? `${p.battingHand.value.replace(/-hand bat$/i, "")}-hand bat` : "Batting hand not listed"}</div>
        <div>{p.bowlingStyle?.value ?? "Does not bowl"}</div>
      </RoleCard>
      <RoleCard title="Expected roles">
        <div><b>{(p.jobs?.main ?? []).join(" · ") || "—"}</b></div>
        {!!p.jobs?.also.length && <div className="text-white/60">Also: {p.jobs.also.join(" · ")}</div>}
      </RoleCard>
      <RoleCard title="IPL record">
        <div>No IPL appearances yet.</div>
        <div className="text-white/60">Ball-by-ball splits appear after his first IPL match.</div>
      </RoleCard>
    </div>
  );
}

type MatchView = "types" | "pace" | "spin" | "oppBat" | "oppBowl";
const isSpin = (t: string) => /spin|orthodox|off|leg/i.test(t);

function Matchups({ d }: { d: PlayerTactical }) {
  const b = d.batting;
  const [view, setView] = useState<MatchView>("types");
  const views = ([["types", "All bowling types"], ["pace", "vs pace"], ["spin", "vs spin"], ["oppBat", "Batting vs teams"], ["oppBowl", "Bowling vs teams"]] as const)
    .filter(([id]) => (id === "oppBowl" ? !!d.vsTeams?.bowling.length : !!b));
  if (!views.length) return <p className="text-xs text-white/55">No matchup record in these seasons.</p>;
  const cur = views.some(([id]) => id === view) ? view : views[0][0];
  const bat = d.vsTeams?.batting ?? [], bowl = d.vsTeams?.bowling ?? [];
  const best = bat.filter((t) => t.balls >= 30).sort((x, y) => (y.strikeRate ?? 0) - (x.strikeRate ?? 0))[0];
  const worst = bat.filter((t) => t.balls >= 30).sort((x, y) => (x.strikeRate ?? 0) - (y.strikeRate ?? 0))[0];
  return (
    <div className="space-y-3">
      <SubNav label="Matchup filters" value={cur} onChange={(v) => setView(v)} items={views} />
      {(cur === "oppBat" || cur === "oppBowl") ? (
        <div className="space-y-2">
          {cur === "oppBat" && best && worst && best.team !== worst.team && (
            <div className="flex flex-wrap gap-1.5 text-[11px]"><Chip tone="good">Best vs {best.team}: SR {fmt(best.strikeRate)}</Chip><Chip tone="warn">Toughest vs {worst.team}: SR {fmt(worst.strikeRate)}</Chip></div>
          )}
          {cur === "oppBat"
            ? <Table head={["Opponent", "Inns", "Runs", "Balls", "SR", "Avg"]}>{bat.map((t) => <tr key={t.team}><td className={`${cell} text-white`}>{t.team}</td><td className={`${cell} font-mono`}>{t.innings}</td><td className={`${cell} font-mono`}>{t.runs}</td><td className={`${cell} font-mono`}>{t.balls}</td><td className={`${cell} font-mono`}>{fmt(t.strikeRate)}</td><td className={`${cell} font-mono`}>{fmt(t.average)}</td></tr>)}</Table>
            : <Table head={["Opponent", "Inns", "Balls", "Wkts", "Econ"]}>{bowl.map((t) => <tr key={t.team}><td className={`${cell} text-white`}>{t.team}</td><td className={`${cell} font-mono`}>{t.innings}</td><td className={`${cell} font-mono`}>{t.balls}</td><td className={`${cell} font-mono`}>{t.wickets}</td><td className={`${cell} font-mono`}>{fmt(t.economy)}</td></tr>)}</Table>}
        </div>
      ) : b && (
    <div className="grid gap-3 xl:grid-cols-2">
      <div>
        <div className="mb-1 text-[11px] font-bold uppercase text-white/60">Against bowling types (from listed bowling styles)</div>
        <Table head={["Type", "Balls", "SR", "Balls / dismissal", "Dot %", "Boundary %"]}>
          {b.vsBowlingType.filter((t) => !/unknown/i.test(t.type) && (cur === "types" || (cur === "spin") === isSpin(t.type))).map((t) => <tr key={t.type}><td className={`${cell} text-white`}>{t.type}</td><td className={`${cell} font-mono`}>{t.balls}</td><td className={`${cell} font-mono`}>{t.strikeRate}</td><td className={`${cell} font-mono`}>{fmt(t.ballsPerDismissal)}</td><td className={`${cell} font-mono`}>{fmt(t.dotPct)}</td><td className={`${cell} font-mono`}>{fmt(t.boundaryPct)}</td></tr>)}
        </Table>
      </div>
      <div>
        <div className="mb-1 text-[11px] font-bold uppercase text-white/60">Partnership compatibility</div>
        <Table head={["Partner", "Hand", "Stands", "Runs", "Balls", "RPO"]}>
          {b.partners.map((p) => <tr key={p.id}><td className={`${cell} text-white`}>{p.name}</td><td className={cell}>{p.hand ?? "—"}</td><td className={`${cell} font-mono`}>{p.stands}</td><td className={`${cell} font-mono`}>{p.runs}</td><td className={`${cell} font-mono`}>{p.balls}</td><td className={`${cell} font-mono`}>{fmt(p.rpo)}</td></tr>)}
        </Table>
        <p className="mt-1 text-[11px] text-white/65">By hand combination: {b.handCombos.filter((h) => !h.combo.includes("?")).map((h) => `${h.combo} ${fmt(h.rpo)} rpo (${h.balls}b)`).join(" · ")}</p>
      </div>
    </div>
      )}
    </div>
  );
}

function Deployment({ d }: { d: PlayerTactical }) {
  const g = d.globalDeployment;
  if (!g) return <p className="text-xs text-white/55">All-competition deployment needs the global warehouse; IPL slots are under Batting.</p>;
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <Table head={["Slot (all T20)", "Inns", "SR", "Runs / inns", "SR index", "Runs index", "Verdict"]}>
        {g.slots.map((s) => <tr key={s.band}><td className={`${cell} text-white`}>{SLOT[s.band] ?? s.band}</td><td className={`${cell} font-mono`}>{s.innings}</td><td className={`${cell} font-mono`}>{fmt(s.strikeRate)}</td><td className={`${cell} font-mono`}>{s.runsPerInnings}</td><td className={`${cell} font-mono`}>{fmt(s.srIndex)}</td><td className={`${cell} font-mono`}>{fmt(s.runsIndex)}</td><td className={cell}><Chip tone={s.verdict === "preferred" ? "good" : s.verdict === "viable" ? "accent" : s.verdict === "insufficient" ? "neutral" : "warn"}>{s.verdict}</Chip></td></tr>)}
      </Table>
      <Table head={["Context", "Seasons", "Most-used slot", "Mean entry over"]}>
        {g.usage.map((u) => <tr key={u.context}><td className={`${cell} text-white`}>{u.context}</td><td className={`${cell} font-mono`}>{u.seasons.join("–")}</td><td className={cell}>{SLOT[u.mostUsedSlot] ?? u.mostUsedSlot}</td><td className={`${cell} font-mono`}>{u.meanEntryOver}</td></tr>)}
      </Table>
    </div>
  );
}


function PressureSide({ title, v, unit }: { title: string; v: PressureView | null; unit: string }) {
  if (!v) return <div className={`${box} p-3 text-xs text-white/55`}>{title}: not enough pressure balls in the IPL.</div>;
  return (
    <div className={`${box} p-3`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">{title} · {v.window}</h4>
        {v.pressureIndex !== null && <span className="font-mono text-sm font-black text-white">Pressure rating {v.pressureIndex}/100</span>}
      </div>
      <p className="mt-1 text-[12px] text-white/80">{v.summary}</p>
      <Table className="mt-2" head={["Situation", "Balls", unit, "League", "Balls per wicket"]}>
        {[v.pressure, v.calm, ...v.contexts].map((c) => (
          <tr key={c.label}>
            <td className={`${cell} text-white`}>{c.label}</td>
            <td className={`${cell} font-mono`}>{c.balls}</td>
            <td className={`${cell} font-mono text-white`}>{fmt(c.rate)}</td>
            <td className={`${cell} font-mono text-white/60`}>{fmt(c.leagueRate)}</td>
            <td className={`${cell} font-mono`}>{fmt(c.ballsPerOut)}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

function Pressure({ d }: { d: PlayerTactical }) {
  return (
    <div className="space-y-3">
      <PressureSide title="Batting under pressure" v={d.pressure.batting} unit="Strike rate" />
      <PressureSide title="Bowling under pressure" v={d.pressure.bowling} unit="Economy" />
      <p className="text-[10px] text-white/40">Pressure = death overs, knockouts, close finishes, steep chases, collapse rescues and defending a chase. The full breakdown is in the Pressure Lab.</p>
    </div>
  );
}
