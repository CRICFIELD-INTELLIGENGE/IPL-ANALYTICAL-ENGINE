// Gap & Recruitment Diagnosis: each weak dimension walks six questions before any acquisition is suggested,
// and the curated franchise plan is shown beside the evidence (never overwritten).
import { useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { btnHi, panel, sel, Title } from "../hq-shared";
import { useGaps, useTacticalSeasons, withReturn, type GapFinding } from "@/lib/tactical-api";
import { box, cell, Chip, Failed, fmt, Loading, readParam, Table, writeParams } from "./evidence";

const tone = (c: string) => (/Departure|Structural/.test(c) ? "bad" : /Availability|Matchup/.test(c) ? "warn" : "neutral") as "bad" | "warn" | "neutral";

function Finding({ f, team }: { f: GapFinding; team: string }) {
  return (
    <article className={`${box} p-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-black text-white">{f.dimension}</h4>
        <Chip tone={tone(f.class)}>{f.class}</Chip>
        {f.problem.recurring && <Chip tone="warn">Recurring · {f.problem.matches} matches</Chip>}
        <span className="text-[11px] text-white/55">Season {fmt(f.problem.seasonRpo)} rpo vs league {fmt(f.problem.league)} · lost {f.problem.lostOfThose} of those matches</span>
      </div>
      <ol className="mt-2 space-y-1.5">
        {f.questions.map((q, i) => (
          <li key={i} className="text-[12px]"><span className="font-bold text-[#cfdaea]">{i + 1}. {q.q}</span> <span className="text-white/75">{q.answer}</span></li>
        ))}
      </ol>
      {f.contributors.length > 0 && (
        <Table className="mt-3" head={["Main contributors", "Share", "Balls", "Vs par", "2027"]}>
          {f.contributors.map((c) => (
            <tr key={c.id}>
              <td className={`${cell} text-white`}>{c.name}{c.overseas && <span className="ml-1 text-[10px] text-white/45">OS</span>}</td>
              <td className={`${cell} font-mono`}>{Math.round(c.share)}%</td>
              <td className={`${cell} font-mono`}>{c.balls}</td>
              <td className={`${cell} font-mono ${c.vsPar >= 0 ? "text-sky-300" : "text-amber-300"}`}>{c.vsPar > 0 ? "+" : ""}{c.vsPar}</td>
              <td className={cell}>{c.retained ? <Chip tone="good">Retained</Chip> : c.departed ? <Chip tone="bad">Released</Chip> : <Chip>—</Chip>}</td>
            </tr>
          ))}
        </Table>
      )}
      {f.mandate ? (
        <div className="mt-3 rounded-md border border-[var(--team-accent)]/50 bg-[var(--team-accent)]/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-bold text-white">Recruitment need · {f.mandate.priority}: {f.mandate.capability}</p>
            <Link href={withReturn(f.mandate.scout)} className={btnHi}><Search className="h-3.5 w-3.5" aria-hidden /> Open Scout Lab</Link>
          </div>
          <p className="mt-1 text-[11px] text-white/70">Archetype: {f.mandate.archetype} · XI position: {f.mandate.xiPosition} · Nationality: {f.mandate.nationality}{f.mandate.opponents.length ? ` · Matters most against ${f.mandate.opponents.join(", ")}` : ""}</p>
        </div>
      ) : (
        <p className="mt-3 text-[11px] text-white/55">No acquisition suggested: the evidence points to an internal fix for {team} ({f.class.toLowerCase()}).</p>
      )}
    </article>
  );
}

export default function GapDiagnosisSection({ team, season }: { team: string; season?: number }) {
  const q = useGaps(team, season);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="gap diagnosis" /></section>;
  const d = q.data;
  return (
    <div className="space-y-4">
      <section className={panel} aria-label="Gap diagnosis">
        <Title>Internal fixes and recruitment needs · {team} {d.season}</Title>
        <p className="mt-1 text-[11px] text-white/55">A weak dimension becomes a recruitment need only when it is structural or caused by departures. Execution, deployment, combination and matchup problems are fixed inside the squad first.</p>
        <div className="mt-3 space-y-3">
          {d.findings.map((f) => <Finding key={f.key} f={f} team={team} />)}
          {!d.findings.length && <p className="text-xs text-white/55">No dimension was worse than the league by the threshold this season.</p>}
        </div>
      </section>

      <section className={panel} aria-label="Curated plan vs evidence">
        <Title>Franchise plan vs the numbers</Title>
        <p className="mt-1 text-[11px] text-white/55">The franchise plan is kept as written. Where the numbers point elsewhere, it is flagged.</p>
        <Table className="mt-3" head={["Plan", "Role", "Nationality", "Priority", "Replacing", "Evidence", ""]}>
          {d.curatedPlan.map((p) => (
            <tr key={p.id}>
              <td className={`${cell} font-mono text-white/70`}>{p.id}</td>
              <td className={`${cell} text-white`}>{p.role}<div className="text-[10px] text-white/45">{p.deployment}</div></td>
              <td className={cell}>{p.nationality}</td>
              <td className={cell}>{p.priority}</td>
              <td className={`${cell} text-[11px]`}>{p.replacing || "—"}</td>
              <td className={`${cell} text-[11px] text-white/75`}>{p.evidence}</td>
              <td className={cell}>{p.agrees ? <Chip tone="good">Agrees</Chip> : <Chip tone="warn">Disagrees</Chip>}</td>
            </tr>
          ))}
        </Table>
        {d.evidenceOnlyGaps.length > 0 && <p className="mt-2 text-[11px] text-amber-200">Weak spots the franchise plan does not cover: {d.evidenceOnlyGaps.join(" · ")}</p>}
        {d.unratedRetained.length > 0 && <p className="mt-1 text-[11px] text-white/50">Retained players with too little IPL cricket to judge: {d.unratedRetained.join(", ")}</p>}
      </section>
    </div>
  );
}
