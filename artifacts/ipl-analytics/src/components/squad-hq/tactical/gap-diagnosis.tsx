// Gap & Recruitment Diagnosis: each weak dimension walks six questions before any acquisition is suggested,
// and the curated franchise plan is shown beside the evidence (never overwritten).
import { useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { btnHi, panel, sel, Title } from "../hq-shared";
import { useGaps, useTacticalSeasons, withReturn, type GapFinding } from "@/lib/tactical-api";
import { box, cell, Chip, Failed, fmt, Loading, readParam, Table, writeParams } from "./evidence";

const tone = (c: string) => (/Departure|Structural/.test(c) ? "bad" : /Availability|Matchup/.test(c) ? "warn" : "neutral") as "bad" | "warn" | "neutral";

const QLABEL = ["Improve execution", "Redeploy a player", "Different combination", "Bench backup", "Departure effect", "Auction needed"];

function Finding({ f, team }: { f: GapFinding; team: string }) {
  return (
    <article className={`${box} p-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-black text-white">{f.dimension}</h4>
        <Chip tone={tone(f.class)}>{f.class}</Chip>
        {f.problem.recurring && <Chip tone="warn">Recurring · {f.problem.matches} matches</Chip>}
        <span className="text-[11px] text-white/55">Season {fmt(f.problem.seasonRpo)} rpo vs league {fmt(f.problem.league)} · lost {f.problem.lostOfThose} of those matches</span>
      </div>
      <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {f.questions.map((q, i) => {
          const no = /^no\b/i.test(q.answer.trim());
          const dot = i === 4 ? (no ? "bg-white/20" : "bg-[#f87171]") : i === 5 ? (no ? "bg-[#34d399]" : "bg-amber-300") : no ? "bg-white/20" : "bg-[#34d399]";
          return (
            <div key={i} className="rounded-xl border border-white/5 bg-white/[0.02] px-2.5 py-2" title={q.q}>
              <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-white/30"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{QLABEL[i] ?? `Check ${i + 1}`}</div>
              <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/65">{q.answer}</p>
            </div>
          );
        })}
      </div>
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
        <p className="mt-2 text-[10px] font-bold text-[#34d399]">Fix inside the squad · no acquisition needed ({f.class.toLowerCase()})</p>
      )}
    </article>
  );
}

export default function GapDiagnosisSection({ team, season, part }: { team: string; season?: number; part?: "fixes" | "plan" }) {
  const q = useGaps(team, season);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="gap diagnosis" /></section>;
  const d = q.data;
  return (
    <div className="space-y-4">
      {part !== "plan" && <section className={panel} aria-label="Gap diagnosis">
        <Title>Internal fixes and recruitment needs · {team} {d.season}</Title>
        <p className="mt-1 text-[10px] font-medium text-white/35">Squad fixes are tried first. A recruitment need appears only for structural gaps or departures.</p>
        <div className="mt-3 space-y-3">
          {d.findings.map((f) => <Finding key={f.key} f={f} team={team} />)}
          {!d.findings.length && <p className="text-xs text-white/55">No dimension was worse than the league by the threshold this season.</p>}
        </div>
      </section>}

      {part !== "fixes" && <section className={panel} aria-label="Curated plan vs evidence">
        <Title>Franchise plan vs the numbers</Title>
        <p className="mt-1 text-[10px] font-medium text-white/35">The franchise plan as written, checked against the numbers.</p>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {d.curatedPlan.map((p) => (
            <div key={p.id} className="rounded-2xl border border-white/5 bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-black text-white"><span className="mr-1.5 text-white/35">{p.id}</span>{p.role}</span>
                {p.agrees ? <Chip tone="good">Agrees</Chip> : <Chip tone="warn">Disagrees</Chip>}
              </div>
              <div className="mt-0.5 text-[10px] font-bold text-white/40">{p.priority} priority · {p.nationality}{p.replacing ? ` · replaces ${p.replacing}` : ""}</div>
              <p className="mt-1.5 line-clamp-3 text-[11px] leading-snug text-white/60" title={p.evidence}>{p.evidence}</p>
            </div>
          ))}
        </div>
        {d.evidenceOnlyGaps.length > 0 && <p className="mt-2 text-[11px] text-amber-200">Weak spots the franchise plan does not cover: {d.evidenceOnlyGaps.join(" · ")}</p>}
        {d.unratedRetained.length > 0 && <p className="mt-1 text-[11px] text-white/50">Retained players with too little IPL cricket to judge: {d.unratedRetained.join(", ")}</p>}
      </section>}
    </div>
  );
}
