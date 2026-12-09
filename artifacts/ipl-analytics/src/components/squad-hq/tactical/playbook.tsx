// 2027 Tactical Playbook: the franchise's preferred and alternative XIs, opposition plans, then the
// internal-fix → missing-capability → recruitment chain from the gap diagnosis.
import { Link } from "wouter";
import { panel, Title } from "../hq-shared";
import { TeamLogo } from "@/components/team-logo";
import { HUB_TEAMS } from "@/lib/ipl-2027";
import { playerSlug } from "@/lib/aggregates";
import type { FranchiseIntelligenceResponse, XiSlot } from "@/lib/franchise-intelligence-api";
import { useBattingOrder } from "@/lib/tactical-api";
import GapDiagnosisSection from "./gap-diagnosis";
import { box, cell, Chip, Failed, Loading, Table } from "./evidence";

interface Departure { player: string; batRunSharePct: number; ppBowlSharePct: number; midBowlSharePct: number; deathBowlSharePct: number }

function XiTable({ xi }: { xi: XiSlot[] }) {
  return (
    <Table head={["#", "Player", "Role", ""]}>
      {xi.map((s) => (
        <tr key={s.pos}>
          <td className={`${cell} font-mono text-white/60`}>{s.pos}</td>
          <td className={`${cell} font-bold text-white`}>{s.vacant ? <span className="text-amber-300">To be bought</span> : <Link href={`/players/${playerSlug(s.player)}`} className="hover:underline">{s.player}</Link>}{s.overseas && <span className="ml-1 text-[10px] text-sky-300">OS</span>}</td>
          <td className={cell}>{s.role}</td>
          <td className={`${cell} text-[11px] text-white/55`}>{s.vacant ? "" : s.status}</td>
        </tr>
      ))}
    </Table>
  );
}

export default function PlaybookSection({ team, season, intel, departures, onOpponent }: { team: string; season?: number; intel?: FranchiseIntelligenceResponse; departures: Departure[]; onOpponent: (o: string) => void }) {
  const t = intel?.team;
  const alternatives = Object.entries(t?.scenarioOverrides ?? {}).flatMap(([key, opts]) =>
    Object.entries(opts ?? {}).filter(([, o]) => o.preferredXI?.length).map(([id, o]) => ({
      id: `${key}-${id}`,
      label: intel?.scenarios[key as keyof FranchiseIntelligenceResponse["scenarios"]]?.options.find((x) => x.id === id)?.label ?? id,
      xi: o.preferredXI!,
    })));
  return (
    <div className="space-y-4">
      {t && (
        <section className={panel} aria-label="Preferred XI">
          <Title>2027 Preferred XI · {t.name}</Title>
          {t.signatureTactic && <p className="mt-1 text-[12px] text-white/75">{t.signatureTactic}</p>}
          <div className="mt-3 grid gap-4 lg:grid-cols-[2fr_1fr]">
            <XiTable xi={t.preferredXI} />
            <div>
              <h4 className="text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">Impact Player options</h4>
              <ul className="mt-2 space-y-1.5 text-[12px]">
                {t.impactOptions.map((o) => <li key={o.option}><b className="text-white">{o.player}</b> <span className="text-white/60">· {o.purpose}</span></li>)}
              </ul>
            </div>
          </div>
        </section>
      )}

      {alternatives.length > 0 && (
        <section className={panel} aria-label="Alternative XIs">
          <Title>Alternative XIs</Title>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            {alternatives.map((a) => <div key={a.id}><h4 className="mb-2 text-[12px] font-bold text-white">{a.label}</h4><XiTable xi={a.xi} /></div>)}
          </div>
        </section>
      )}

      <BattingOrderPanel team={team} />

      <section className={panel} aria-label="Opposition plans">
        <Title>Opposition-specific plans</Title>
        <p className="mt-1 text-[11px] text-white/55">Open the plan for any opponent: matchups, partnerships to break, danger overs and venues.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {HUB_TEAMS.filter((o) => o !== team).map((o) => (
            <button key={o} type="button" onClick={() => onOpponent(o)} className="inline-flex items-center gap-1.5 rounded-md border border-[#2a4468] bg-[#081325]/60 px-2.5 py-1.5 text-[12px] font-bold text-[#cfdaea] hover:border-[var(--team-accent)] hover:text-white">
              <TeamLogo team={o} size="w-5 h-5" /> vs {o}
            </button>
          ))}
        </div>
      </section>

      {departures.length > 0 && (
        <section className={panel} aria-label="Departures">
          <Title>What left with the departures</Title>
          <Table className="mt-3" head={["Player", "Team runs", "Powerplay overs", "Middle overs", "Death overs"]}>
            {departures.map((d) => (
              <tr key={d.player}>
                <td className={`${cell} font-bold text-white`}><Link href={`/players/${playerSlug(d.player)}`} className="hover:underline">{d.player}</Link></td>
                {[d.batRunSharePct, d.ppBowlSharePct, d.midBowlSharePct, d.deathBowlSharePct].map((v, i) => <td key={i} className={`${cell} font-mono`}>{v > 0 ? `${v}%` : "—"}</td>)}
              </tr>
            ))}
          </Table>
        </section>
      )}

      <GapDiagnosisSection team={team} season={season} />
      {!t && <p className="text-xs text-white/55"><Chip>Preferred XI</Chip> The curated 2027 plan for {team} is still loading.</p>}
    </div>
  );
}

function BattingOrderPanel({ team }: { team: string }) {
  const q = useBattingOrder(team);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="batting order" /></section>;
  const d = q.data;
  return (
    <section className={panel} aria-label="Dynamic batting order">
      <Title>Dynamic batting order · who walks in when</Title>
      <p className="mt-1 text-[11px] text-white/55">The preferred-XI batter with the best record in each situation, IPL {d.window} (any franchise, {d.minBalls}+ balls in that situation). Other options include bench players.</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-5">
        {d.situations.map((s) => (
          <div key={s.key} className={`${box} p-3 text-[12px]`}>
            <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--team-accent)]">{s.label}</div>
            <div className="text-[10px] text-white/45">{s.when}</div>
            {s.best ? (
              <>
                <div className="mt-2 text-sm font-black text-white">{s.best.name}</div>
                <div className="text-[11px] text-white/70">SR {s.best.strikeRate} · {s.best.runsAbovePar100 > 0 ? "+" : ""}{s.best.runsAbovePar100} runs per 100 balls vs par · {s.best.balls} balls</div>
                {s.alternatives.length > 0 && <div className="mt-1 text-[11px] text-white/50">Other options: {s.alternatives.map((a) => `${a.name}${a.xiPosition === null ? " (bench)" : ""}`).join(", ")}</div>}
              </>
            ) : <div className="mt-2 text-[11px] text-amber-200">No preferred-XI batter has enough balls here: a gap to fill.{s.alternatives.length > 0 && <span className="block text-white/55">Bench options: {s.alternatives.map((a) => a.name).join(", ")}</span>}</div>}
          </div>
        ))}
      </div>
      <h4 className="mt-4 text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">Situational promotions</h4>
      {d.promotions.length ? (
        <ul className="mt-1 space-y-1 text-[12px] text-white/85">
          {d.promotions.map((p) => <li key={p.player + p.situation}>• <b className="text-white">{p.player}</b> (No. {p.xiPosition} in the preferred XI) up to No. {p.promoteTo} for {p.situation.toLowerCase()} ({p.when.toLowerCase()}): {p.runsAbovePar100 > 0 ? "+" : ""}{p.runsAbovePar100} runs per 100 balls vs par over {p.balls} balls.</li>)}
        </ul>
      ) : <p className="mt-1 text-[12px] text-white/60">The preferred XI already sends the best-suited batter in each situation.</p>}
    </section>
  );
}
