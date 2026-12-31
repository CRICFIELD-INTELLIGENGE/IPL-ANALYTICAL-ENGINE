// Opposition War Room: our strategy vs league benchmark vs best rival against one opponent, partnership focus,
// over-by-over boundary risk, and the projected 2027 view kept apart from the historical evidence.
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Swords } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { HUB_TEAMS } from "@/lib/ipl-2027";
import { btn, panel, sel, Title } from "../hq-shared";
import { useTacticalSeasons, useWarRoom, withReturn, type ThreatBatter, type ThreatBowler, type WarRoom } from "@/lib/tactical-api";
import { box, cell, Chip, Failed, fmt, Loading, SubNav, Table, writeParams } from "./evidence";

export default function WarRoomSection({ team, opponent, setOpponent, since, until }: { team: string; opponent: string | null; setOpponent: (o: string) => void; since: number; until: number }) {
  const opps = HUB_TEAMS.filter((t) => t !== team);
  // No default opponent: the war room stays empty until the user picks one.
  const opp = opponent && opps.includes(opponent as (typeof opps)[number]) ? opponent : null;
  const [view, setView] = useState<"historical" | "projected">("historical");
  useEffect(() => { if (opp) writeParams({ opp }); }, [opp]);

  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Opponent selector">
        <Title right={<div className="flex flex-wrap items-center gap-2">
          {opp && <Link href={`/team/${team}?view=ai&ai=map&opp=${opp}`} className={btn}><Swords className="h-3 w-3" /> AI Opposition Map</Link>}
        </div>}>
          Opposition War Room · {opp ? `${team} vs ${opp}` : team}
        </Title>
        <div className="mt-3 flex flex-nowrap gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:gap-1.5 sm:overflow-visible">
          {opps.map((t) => (
            <button key={t} type="button" aria-pressed={t === opp} onClick={() => setOpponent(t)}
              className={`flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-md border px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10.5px] sm:text-[11px] font-extrabold ${t === opp ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"}`}>
              <TeamLogo team={t} size="w-4 h-4 sm:w-5 sm:h-5" />{t}
            </button>
          ))}
        </div>
        <div className="mt-3"><SubNav label="Evidence type" value={view} onChange={(v) => setView(v)} items={[["historical", "Historical evidence"], ["projected", "Projected 2027 squads"]] as const} /></div>
      </section>

      {opp ? <WarRoomBody team={team} opp={opp} since={since} until={until} view={view} /> : <section className={panel}><p className="py-6 text-center text-sm text-white/60">Pick an opponent above to open the war room for <b className="text-white">{team}</b>.</p></section>}
    </div>
  );
}

function WarRoomBody({ team, opp, since, until, view }: { team: string; opp: string; since: number; until: number; view: "historical" | "projected" }) {
  const q = useWarRoom(team, opp, since, until);
  return q.isError ? <Failed error={q.error} /> : !q.data ? <section className={panel}><Loading what="war room" /></section> : view === "historical" ? <Historical d={q.data} /> : <Projected d={q.data} />;
}

function Historical({ d }: { d: WarRoom }) {
  const h = d.historical, p = h.partnership;
  const maxB = Math.max(1, ...h.overBoundaryRisk.map((o) => o.leagueBoundaryPct ?? 0));
  const edges = h.matrix.filter((m) => m.status === "better than league");
  const gaps = h.matrix.filter((m) => m.status === "worse than league");
  type Blk = "danger" | "matrix" | "pair" | "boundary";
  const [blk, setBlk] = useState<Blk>("danger");
  const show = (k: Blk) => (blk === k ? "" : "hidden lg:block");
  return (
    <>
      <div className="lg:hidden"><SubNav<Blk> label="War room sections" value={blk} onChange={setBlk} items={[["danger", "Danger"], ["matrix", "Matrix"], ...(p ? [["pair", "Partnership"] as const] : []), ["boundary", "Boundary risk"]] as const} /></div>
      <section className={`${panel} ${show("danger")}`} aria-label="Danger and strengths">
        <Title>Who is dangerous · where we are best</Title>
        <div className="mt-3 grid gap-3 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-rose-400/40 bg-rose-500/[0.07] p-3">
            <div className="text-[10px] font-black uppercase tracking-wide text-rose-300">Danger · {d.opponent}</div>
            {h.dangerPairs?.some((x) => x.batters.length) ? h.dangerPairs.map((x) => x.batters.length ? (
              <div key={x.stage} className="mt-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-white/50">{x.stage}</div>
                <div className="text-sm font-black text-white">{x.batters.map((b) => b.name).join(" & ")}</div>
                <div className="text-white/70">{x.runs} runs in {x.stands} stands ({fmt(x.rpo)} rpo){x.vsUs ? ` · vs ${d.team}: ${x.vsUs.runs} in ${x.vsUs.stands}` : ""}</div>
              </div>
            ) : null) : p ? (
              <>
                <div className="mt-1 text-sm font-black text-white">{p.batters.map((b) => b.name).join(" & ")}</div>
                <div className="text-white/70">{p.ours ? `${p.ours.runsPerStand} runs per stand against ${d.team} (${fmt(p.ours.rpo)} rpo, ${p.ours.stands} stands)` : `${p.league.runsPerStand} runs per stand against all sides`}</div>
                {p.brokenBy[0] && <div className="mt-1 text-white/60">Broken most by {p.brokenBy[0].name}{p.brokenBy[0].archetype ? ` (${p.brokenBy[0].archetype})` : ""}</div>}
              </>
            ) : <div className="mt-1 text-white/60">No partnership with enough balls in this window.</div>}
          </div>
          <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/[0.07] p-3">
            <div className="text-[10px] font-black uppercase tracking-wide text-emerald-300">Our edge · {d.team}</div>
            {edges.length ? edges.slice(0, 3).map((m) => <div key={m.key} className="mt-1 text-white/85"><b className="text-white">{m.dimension}</b> · {fmt(m.ours?.value)} vs league {fmt(m.league.value)}</div>) : <div className="mt-1 text-white/60">No dimension clearly better than the league here.</div>}
          </div>
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.07] p-3">
            <div className="text-[10px] font-black uppercase tracking-wide text-amber-300">Fix first</div>
            {gaps.length ? gaps.slice(0, 3).map((m) => <div key={m.key} className="mt-1 text-white/85"><b className="text-white">{m.dimension}</b> · {m.recommendation}</div>) : <div className="mt-1 text-white/60">No dimension clearly worse than the league here.</div>}
          </div>
        </div>
      </section>

      <ThreatBoard d={d} />

      <section className={`${panel} ${show("matrix")}`} aria-label="Comparative matrix">
        <Title>Comparative matrix · {d.team} bowling at {d.opponent} ({h.window})</Title>
        <Table className="mt-3" head={["Tactical dimension", `Our strategy (${d.team})`, "League benchmark", "Best observed rival", "Recommended alternative"]}>
          {h.matrix.map((m) => (
            <tr key={m.key} className="align-top">
              <td className={`${cell} font-bold text-white`}>{m.dimension}<div className="text-[10px] font-normal text-white/45">{m.unit}</div></td>
              <td className={cell}>
                {m.ours ? <><b className="font-mono text-white">{fmt(m.ours.value)}</b><div className="text-[10px] text-white/55">{m.ours.detail} · {m.ours.innings} inns</div></> : <span className="text-white/45">No innings</span>}
                <div className="mt-1"><Chip tone={m.status === "worse than league" ? "bad" : m.status === "better than league" ? "good" : "neutral"}>{m.status}</Chip></div>
              </td>
              <td className={cell}><b className="font-mono text-white/85">{fmt(m.league.value)}</b><div className="text-[10px] text-white/55">{m.league.detail} · {m.league.innings} inns</div></td>
              <td className={cell}>{m.bestRival ? <><b className="font-mono text-white">{m.bestRival.team} {fmt(m.bestRival.value)}</b><div className="text-[10px] text-white/55">{m.bestRival.detail} · {m.bestRival.innings} inns</div></> : "—"}</td>
              <td className={`${cell} max-w-[320px] text-[11px] text-white/80`}>{m.recommendation}</td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[10px] text-white/45">Associations, not causes: venues, line-ups and match states differ between sides. Small samples are marked.</p>
      </section>

      {p && (
        <section className={`${panel} ${show("pair")}`} aria-label="Partnership focus">
          <Title>Partnership focus · {p.batters.map((b) => b.name).join(" & ")}</Title>
          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            {[["Our record", p.ours], ["League", p.league], ["Best rival", p.bestRival]].map(([label, s]) => {
              const row = s as typeof p.league | null;
              return (
                <div key={label as string} className={`${box} p-3 text-xs`}>
                  <div className="text-[10px] uppercase text-white/50">{label as string}{row && row.team !== "All sides" ? ` · ${row.team}` : ""}</div>
                  {row ? <div className="mt-1 font-mono text-white"><b className="text-lg">{row.runsPerStand}</b> runs per stand · {fmt(row.rpo)} rpo<div className="text-[10px] text-white/50">{row.stands} stands · {row.balls} balls</div></div> : <div className="mt-1 text-white/45">Never bowled at this pair</div>}
                </div>
              );
            })}
          </div>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div>
              <div className="mb-1 text-[11px] font-bold uppercase text-white/60">Bowling-type pairs against this partnership (all sides)</div>
              <Table head={["Pair (consecutive overs)", "Balls", "RPO", "Wkts", "Runs vs exp."]}>
                {p.archetypePairs.map((r) => <tr key={r.key}><td className={`${cell} text-white`}>{r.label}</td><td className={`${cell} font-mono`}>{r.balls}</td><td className={`${cell} font-mono`}>{r.runsPerOver}</td><td className={`${cell} font-mono`}>{r.wickets}</td><td className={`${cell} font-mono ${r.runsPreventedAboveExpected >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{r.runsPreventedAboveExpected > 0 ? "+" : ""}{r.runsPreventedAboveExpected}</td></tr>)}
              </Table>
            </div>
            <div>
              <div className="mb-1 text-[11px] font-bold uppercase text-white/60">Who broke it</div>
              <Table head={["Bowler", "Type", "Breaks"]}>
                {p.brokenBy.map((b) => <tr key={b.id}><td className={`${cell} text-white`}>{b.name}</td><td className={cell}>{b.archetype ?? "—"}</td><td className={`${cell} font-mono`}>{b.breaks}</td></tr>)}
              </Table>
              {p.ourBowlerPairs.length > 0 && <p className="mt-2 text-[11px] text-white/70">Our pairs against them: {p.ourBowlerPairs.slice(0, 3).map((r) => `${r.label} ${r.runsPerOver} rpo (${r.balls}b)`).join(" · ")}</p>}
            </div>
          </div>
        </section>
      )}

      <section className={`${panel} ${show("boundary")}`} aria-label="Over-by-over boundary risk">
        <Title>Over-by-over boundary risk against {d.opponent}</Title>
        <div className="mt-3 grid grid-cols-10 items-end gap-1 sm:grid-cols-20">
          {h.overBoundaryRisk.map((o) => (
            <div key={o.over} className="flex flex-col items-center gap-1" title={`Over ${o.over}: league ${fmt(o.leagueBoundaryPct, "%")} boundaries (${fmt(o.leagueRpo)} rpo); ${d.team} ${fmt(o.oursBoundaryPct, "%")} (${o.oursBalls} balls)`}>
              <span className="text-[9px] font-mono text-white/60">{fmt(o.leagueBoundaryPct)}</span>
              <div className="flex h-16 w-full items-end gap-px overflow-hidden rounded bg-white/[0.05]">
                <div className="w-1/2 bg-sky-400/80" style={{ height: `${((o.leagueBoundaryPct ?? 0) / maxB) * 100}%` }} />
                <div className="w-1/2 bg-[var(--team-accent)]" style={{ height: `${((o.oursBoundaryPct ?? 0) / maxB) * 100}%`, opacity: o.oursBalls >= 12 ? 1 : 0.35 }} />
              </div>
              <span className="text-[10px] font-mono text-white/55">{o.over}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-white/50"><span className="text-sky-300">■</span> League boundary % · <span className="text-[var(--team-accent)]">■</span> {d.team} (faded under 12 balls)</p>
        <div className="mt-3 grid gap-3 md:grid-cols-3 text-[11px]">
          <div className={`${box} p-2.5`}><b className="text-white">Spin introduction (all sides)</b><div className="text-white/70">By over 4: {fmt(h.spinIntroduction.early.rpo)} rpo in overs 1–10 ({h.spinIntroduction.early.innings} inns) · later: {fmt(h.spinIntroduction.later.rpo)} ({h.spinIntroduction.later.innings} inns)</div></div>
          <div className={`${box} p-2.5`}><b className="text-white">Opening-stand breakers</b><div className="text-white/70">{h.openingStandBreakers.slice(0, 4).map((b) => `${b.archetype}: every ${fmt(b.ballsPerBreak)} balls (${b.dismissals})`).join(" · ")}</div></div>
          <div className={`${box} p-2.5`}><b className="text-white">Venues (their scoring rate)</b><div className="text-white/70">{h.venues.map((v) => `${v.venue.split(",")[0]} ${fmt(v.rpo)} (${v.balls}b)`).join(" · ") || "No venue with 120+ balls"}</div></div>
        </div>
      </section>
    </>
  );
}

function Projected({ d }: { d: WarRoom }) {
  const p = d.projected2027;
  return (
    <section className={panel} aria-label="Projected 2027">
      <Title>Projected 2027 · {d.team} retained attack vs {d.opponent} retained bowlers</Title>
      <p className="mt-1 text-[11px] text-amber-200/90">{p.note}</p>
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <div>
          <div className="mb-1 text-[11px] font-bold uppercase text-white/60">{d.opponent} bowling forecast (each bowler's own usage)</div>
          <Table head={["Bowler", "Type", "Ov/inns", "PP / Mid / Death", "Overs 1–20", "Kept on after 12+"]}>
            {p.opponentBowlingForecast.map((b) => (
              <tr key={b.id}>
                <td className={`${cell} text-white`}>{b.name}</td>
                <td className={cell}>{b.archetype ?? "—"}</td>
                <td className={`${cell} font-mono`}>{b.oversPerInnings}</td>
                <td className={`${cell} font-mono`}>{Math.round(b.phaseShare.powerplay * 100)} / {Math.round(b.phaseShare.middle * 100)} / {Math.round(b.phaseShare.death * 100)}%</td>
                <td className={cell}><div className="flex gap-px">{b.overChance.map((v, i) => <span key={i} title={`Over ${i + 1}: ${Math.round(v * 100)}%`} className="h-3.5 w-1.5 rounded-[1px]" style={{ background: "var(--team-accent)", opacity: 0.08 + v * 0.92 }} />)}</div></td>
                <td className={`${cell} font-mono`}>{b.keptOnAfterExpensive ? `${Math.round(b.keptOnAfterExpensive.rate * 100)}% (${b.keptOnAfterExpensive.chances})` : "—"}</td>
              </tr>
            ))}
          </Table>
          {p.opponentUnrated.length > 0 && <p className="mt-1 text-[10px] text-white/50">No IPL record to profile: {p.opponentUnrated.join(", ")}</p>}
        </div>
        <div>
          <div className="mb-1 text-[11px] font-bold uppercase text-white/60">{d.team} retained attack (IPL career)</div>
          <Table head={["Bowler", "Type", "PP econ", "Death econ"]}>
            {p.ourRetainedAttack.map((b) => <tr key={b.name}><td className={`${cell} text-white`}>{b.name}</td><td className={cell}>{b.archetype ?? "—"}</td><td className={`${cell} font-mono`}>{fmt(b.ppEcon)} <span className="text-[10px] text-white/40">({b.ppBalls}b)</span></td><td className={`${cell} font-mono`}>{fmt(b.deathEcon)} <span className="text-[10px] text-white/40">({b.deathBalls}b)</span></td></tr>)}
          </Table>
          <div className={`${box} mt-2 p-2.5 text-[11px]`}>
            <b className="text-white">Can we execute the best observed new-ball pairing?</b>
            <div className="mt-1 text-white/75">{p.bestObservedPairing ? `${p.bestObservedPairing.label} (${p.bestObservedPairing.rpo} rpo, ${p.bestObservedPairing.balls} balls, all sides) — ` : "No pairing with enough balls. "}
              {p.canExecuteBestPairing === null ? "" : p.canExecuteBestPairing ? <Chip tone="good">Yes, both types are in the retained squad with 60+ powerplay balls</Chip> : <Chip tone="bad">No: a retained bowler of one type is missing</Chip>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}


function ThreatBoard({ d }: { d: WarRoom }) {
  const t = d.historical.threats;
  const [mode, setMode] = useState<"vsUs" | "overall">("vsUs");
  const g = t[mode];
  return (
    <section className={panel} aria-label="Threat board">
      <Title right={<SubNav label="Threat view" value={mode} onChange={(v) => setMode(v)} items={[["vsUs", `Against ${d.team}`], ["overall", "Against everyone"]] as const} />}>
        Most dangerous {d.opponent} players · {mode === "vsUs" ? `against ${d.team}` : "against every side"}
      </Title>
      <p className="mt-1 text-[11px] text-white/55">{t.scope} · {t.window} · {g.note}</p>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="text-[10px] font-black uppercase tracking-wide text-rose-300">Batters</div>
          {g.batters.length ? g.batters.map((b) => <BatterThreat key={b.id} b={b} mode={mode} team={d.team} />) : <p className="text-xs text-white/55">No batter with enough balls in this window.</p>}
        </div>
        <div className="space-y-2">
          <div className="text-[10px] font-black uppercase tracking-wide text-rose-300">Bowlers</div>
          {g.bowlers.length ? g.bowlers.map((b) => <BowlerThreat key={b.id} b={b} mode={mode} />) : <p className="text-xs text-white/55">No bowler with enough balls in this window.</p>}
        </div>
      </div>
      <p className="mt-2 text-[10px] text-white/45">Weak spots are the bowling type or phase with his lowest scoring rate (batters) or highest economy (bowlers), on 30+ balls. History, not a guarantee.</p>
    </section>
  );
}

function BatterThreat({ b, mode, team }: { b: ThreatBatter; mode: "vsUs" | "overall"; team: string }) {
  const w = b.weakness;
  return (
    <div className={`${box} p-3 text-xs`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-black text-white">{b.name}</span>
        <span className="font-mono text-white/80">{b.runs} runs · {b.balls} balls · SR {fmt(b.strikeRate)}{b.outs ? ` · out ${b.outs}×` : ""}</span>
      </div>
      {mode === "vsUs" && <div className="text-[10px] text-white/50">Against everyone: SR {fmt(b.overall.strikeRate)} on {b.overall.balls} balls</div>}
      <div className="mt-2 rounded-md border border-emerald-400/30 bg-emerald-500/[0.06] px-2 py-1.5 text-white/85"><b className="text-emerald-300">Weak spot · </b>{w.plan}</div>
      {(w.bestContainers.length > 0 || w.dismissedMostBy.length > 0) && (
        <div className="mt-1.5 text-[11px] text-white/70">
          <b className="text-white/85">How {mode === "vsUs" ? `sides other than ${team}` : "other sides"} handled him: </b>
          {w.bestContainers.map((c) => `${c.team} held him to SR ${c.strikeRate} (${c.balls} balls, ${c.outs} out)`).join(" · ")}
          {w.dismissedMostBy.length > 0 && <>{w.bestContainers.length ? " · " : ""}dismissed most by {w.dismissedMostBy.map((x) => `${x.name}${x.type ? ` (${x.type})` : ""} ×${x.dismissals}`).join(", ")}</>}
        </div>
      )}
      {w.byType.length > 1 && <div className="mt-1 text-[10px] text-white/50">By bowling type: {w.byType.map((x) => `${x.type} SR ${x.strikeRate} (${x.balls}b)`).join(" · ")}</div>}
    </div>
  );
}

function BowlerThreat({ b, mode }: { b: ThreatBowler; mode: "vsUs" | "overall" }) {
  return (
    <div className={`${box} p-3 text-xs`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-black text-white">{b.name} <span className="text-[10px] font-normal text-white/50">{b.type ?? ""}</span></span>
        <span className="font-mono text-white/80">{b.wickets} wkts · {b.balls} balls · econ {fmt(b.economy)}</span>
      </div>
      {mode === "vsUs" && <div className="text-[10px] text-white/50">Against everyone: econ {fmt(b.overall.economy)} on {b.overall.balls} balls</div>}
      <div className="mt-2 rounded-md border border-emerald-400/30 bg-emerald-500/[0.06] px-2 py-1.5 text-white/85"><b className="text-emerald-300">Weak spot · </b>{b.weakness.plan}</div>
      {b.weakness.byPhase.length > 0 && <div className="mt-1 text-[10px] text-white/50">By phase: {b.weakness.byPhase.map((x) => `${x.phase.split(" ")[0]} ${fmt(x.economy)} (${x.balls}b, ${x.wickets}w)`).join(" · ")}</div>}
    </div>
  );
}
