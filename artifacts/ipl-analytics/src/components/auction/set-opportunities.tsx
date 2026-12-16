// Set-by-set buy / wait / pass calls, the three accelerated views, and all ten franchises on one player.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { cr, useWarRoomState, type NominationCandidateRow } from "@/lib/auction-plan-api";
import { useScenarioEvents } from "@/lib/scenario-events";

type Call = "buy" | "wait" | "pass";
interface Later { srNo: number; name: string; setNo: number; chance: number; availableRank: number }
interface Opportunity {
  srNo: number; name: string; role: string; setNo: number; setCode: string; lot: number; department: string;
  tier: "exact" | "secondary" | "alternative"; approvedRank: number | null; availableRank: number; seasonAvailability: string | null;
  expectedLowLakh: number; expectedHighLakh: number; bidCapLakh: number; stretchCapLakh: number;
  rivals: string[]; action: string; reason: string; laterBetter: Later[];
}
interface SetResult { sets: { setNo: number; code: string; count: number; call: Call; headline: string }[]; setNo: number | null; candidates: Opportunity[] }
interface Assessment { team: string; action: string; department: string | null; maxBidLakh: number; reason: string; laterBetter: Later[] }

function useOpportunities<T>(body: { team: string; setNo?: number; srNo?: number }, events: unknown[]) {
  return useQuery<T>({
    queryKey: ["auction-opportunities", body, events],
    queryFn: async () => {
      const r = await fetch(`${import.meta.env.BASE_URL}api/auction-plan/opportunities`.replace(/([^:])\/\/+/g, "$1/"), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, events }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `opportunities ${r.status}`);
      return r.json();
    },
    enabled: !!body.team, staleTime: 60_000, retry: 1,
  });
}

const TONE: Record<Call, string> = {
  buy: "border-emerald-500/50 text-emerald-600 dark:text-emerald-300",
  wait: "border-amber-400/60 text-amber-600 dark:text-amber-300",
  pass: "border-slate-300 dark:border-white/10 text-slate-500",
};
const BOX = "rounded-xl border border-slate-200 dark:border-white/10 p-3.5 space-y-2.5";
const chip = (on: boolean, tone = TONE.pass) => `shrink-0 min-h-[40px] rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${tone} ${on ? "bg-amber-400/15 ring-1 ring-amber-400" : ""}`;
const Note = ({ error }: { error?: unknown }) => <p role={error ? "alert" : "status"} className="text-xs text-slate-500">{error ? `Could not load: ${(error as Error).message}` : "Loading…"}</p>;

export function SetOpportunities({ team, setNo, onOpen }: { team: string; setNo?: number; onOpen?: (srNo: number) => void }) {
  const events = useScenarioEvents();
  const [picked, setPicked] = useState<number>();
  const want = setNo ?? picked;
  const q = useOpportunities<SetResult>({ team, setNo: want }, events);
  const d = q.data;
  const current = d?.sets.find((s) => s.setNo === d.setNo);
  return (
    <section className={BOX} aria-label={`${team} set-by-set opportunities`}>
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{team}: buy, wait or pass{current ? ` · Set ${current.setNo} ${current.code}` : ""}</h3>
      {!d ? <Note error={q.error} /> : (
        <>
          {setNo == null && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {d.sets.map((s) => (
                <button key={s.setNo} type="button" onClick={() => setPicked(s.setNo)} aria-pressed={s.setNo === d.setNo} title={s.headline} className={chip(s.setNo === d.setNo, TONE[s.call])}>
                  {s.setNo} {s.code} · {s.call}
                </button>
              ))}
            </div>
          )}
          {!d.candidates.length && <p className="text-xs text-slate-500">No player in this set fits an open {team} role. Keep the purse.</p>}
          <ul className="divide-y divide-slate-100 dark:divide-white/5">
            {d.candidates.map((c) => (
              <li key={c.srNo} className="py-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <button type="button" onClick={() => onOpen?.(c.srNo)} disabled={!onOpen} className="font-semibold text-slate-900 dark:text-white enabled:hover:underline">{c.name}</button>
                  <b className="text-amber-600 dark:text-amber-300">{c.action}</b>
                </div>
                <div>
                  {c.department} · {c.role} · {c.tier === "exact" ? "exact role" : c.tier === "secondary" ? "secondary role" : "alternative"} · {c.approvedRank ? `rank #${c.approvedRank}, ` : ""}#{c.availableRank} available · lot {c.lot}
                </div>
                <div>Expected {cr(c.expectedLowLakh)}–{cr(c.expectedHighLakh)} · cap {cr(c.bidCapLakh)}{c.stretchCapLakh > c.bidCapLakh ? ` (stretch ${cr(c.stretchCapLakh)})` : ""} · rivals: {c.rivals.join(", ") || "none"}</div>
                <div>{c.reason}{c.seasonAvailability ? ` ${c.seasonAvailability}` : ""}</div>
                {c.laterBetter.length > 0 && <div>Later: {c.laterBetter.map((l) => `${l.name} (set ${l.setNo}, #${l.availableRank}, ${Math.round(l.chance * 100)}% to come up)`).join("; ")}</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const VIEWS = [
  ["bestAvailable", "Best available by department"],
  ["ownRequests", "Own nomination requests"],
  ["rivalLedAndRecalls", "Rival-led and recalls"],
] as const;

export function AcceleratedViews({ team }: { team: string }) {
  const q = useWarRoomState(team);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("bestAvailable");
  const groups = (q.data?.nominations ?? []).filter((n) => n.priority !== "Fulfilled");
  return (
    <section className={BOX} aria-label="Accelerated round views">
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Accelerated round</h3>
      <div className="flex flex-wrap gap-1.5">
        {VIEWS.map(([id, label]) => <button key={id} type="button" onClick={() => setView(id)} aria-pressed={view === id} className={chip(view === id)}>{label}</button>)}
      </div>
      {!q.data ? <Note error={q.error} /> : groups.map((g) => {
        const rows = g.views[view].map((sr) => g.candidates.find((c) => c.srNo === sr)).filter((c): c is NominationCandidateRow => !!c);
        return (
          <details key={g.id} open={view === "ownRequests" && rows.length > 0}>
            <summary className="cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-100">{g.department} ({rows.length}){g.conditional && rows.length ? " · if still open" : ""}</summary>
            <ul className="mt-1 max-h-72 overflow-y-auto space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {rows.map((c) => (
                <li key={c.srNo}><b className="text-slate-900 dark:text-white">{c.name}</b> · lot {c.lot} · {cr(c.expectedLowLakh)}–{cr(c.expectedHighLakh)} · cap {cr(c.bidCapLakh)} · {c.requestNote}</li>
              ))}
              {!rows.length && <li>None in this view.</li>}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

export function PlayerAssessments({ team, srNo, events }: { team: string; srNo: number; events: unknown[] }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={BOX}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-sm font-bold text-slate-900 dark:text-white">
        {open ? "▾" : "▸"} All ten franchises: buy, wait or pass on this player
      </button>
      {open && <AssessmentList team={team} srNo={srNo} events={events} />}
    </section>
  );
}

function AssessmentList({ team, srNo, events }: { team: string; srNo: number; events: unknown[] }) {
  const q = useOpportunities<{ assessments: Assessment[] }>({ team: team || "CSK", srNo }, events);
  if (!q.data) return <Note error={q.error} />;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-white/5 text-xs text-slate-600 dark:text-slate-300">
      {q.data.assessments.map((a) => (
        <li key={a.team} className={`py-1.5 ${a.team === team ? "bg-amber-400/10" : ""}`}>
          <b className="text-slate-900 dark:text-white">{a.team}</b> · <b>{a.action}</b>{a.maxBidLakh > 0 ? ` up to ${cr(a.maxBidLakh)}` : ""} · {a.reason}
          {a.laterBetter.length > 0 && ` Later: ${a.laterBetter.map((l) => l.name).join(", ")}.`}
        </li>
      ))}
    </ul>
  );
}
