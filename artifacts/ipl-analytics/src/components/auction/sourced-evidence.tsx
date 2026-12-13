// Owner-supplied evidence for players outside Cricsheet (built by build-classification.ts). Display only:
// no fit, price or phase metric reads it. Each record keeps its own competition, format, id and source.
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink } from "lucide-react";

type Rec = {
  evidence_id: string; kind: string; format: string | null; competition: string; match_date: string | null; season: string | null;
  team: string | null; opponent: string | null; metrics: Record<string, number | boolean | null>; source_url: string; source_type: string;
  identity_status: string; notes: string | null; status: "numbers" | "context" | "held"; reason: string | null;
};
type Sourced = { asOf: string; windowEnd: string; records: Rec[]; flags: string[]; notes: string[] };

const FORMAT: Record<string, string> = {
  senior_t20: "Senior T20", u23_t20: "U23 T20", regional_t20: "Regional T20", club_unspecified: "Club (format not stated)", club_mixed: "Club (mixed formats)",
  club_one_day: "Club one-day", first_class: "First-class", list_a: "List A", u23_one_day: "U23 one-day", u23_multiday: "U23 multi-day", youth_multiday: "Youth multi-day",
};
const STATUS: Record<Rec["status"], string> = {
  numbers: "border-emerald-500/40 text-emerald-600 dark:text-emerald-300", context: "border-slate-400/40 text-slate-500", held: "border-rose-500/40 text-rose-600 dark:text-rose-300",
};
const metric = (k: string, v: number | boolean) => `${k.replace(/_/g, " ")} ${v === true ? "yes" : v === false ? "no" : v}`;

export function SourcedEvidence({ srNo }: { srNo: number }) {
  const q = useQuery({
    queryKey: ["auction-sourced-evidence"], staleTime: Infinity,
    queryFn: async () => (await (await fetch(`${import.meta.env.BASE_URL}data/auction-sourced-evidence.json`)).json()) as { players: Record<string, Sourced> },
  });
  const s = q.data?.players[srNo];
  if (!s) return null;
  const groups = new Map<string, Rec[]>();
  for (const r of s.records) { const k = r.format ? FORMAT[r.format] ?? r.format : "Profile and identity"; groups.set(k, [...(groups.get(k) ?? []), r]); }
  return (
    <section className="rounded-xl border border-slate-200 dark:border-white/10 p-3 text-xs" aria-label="Sourced evidence">
      <div className="font-bold text-slate-900 dark:text-white">Sourced evidence outside Cricsheet</div>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-muted-foreground">Owner-supplied file, {s.asOf}. Shown for context only: not used in fit, price, phase or pressure numbers. Blank metrics are unknown, not zero; rows are never added together.</p>
      {s.flags.map((f) => <p key={f} className="mt-2 flex gap-1.5 rounded-md bg-amber-400/10 px-2 py-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Bowling style conflict · {f}</p>)}
      {s.notes.map((n) => <p key={n} className="mt-1 text-[11px] text-slate-500">{n}</p>)}
      {[...groups].map(([g, rs]) => (
        <div key={g} className="mt-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{g}</div>
          <ul className="mt-1 space-y-1.5">{rs.map((r) => {
            const m = Object.entries(r.metrics).filter((e): e is [string, number | boolean] => e[1] != null);
            return (
              <li key={r.evidence_id} className="rounded-md bg-slate-50 dark:bg-white/[0.03] px-2 py-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <b className="text-slate-900 dark:text-white">{r.competition}</b>
                  <span className="text-slate-500">{[r.match_date ?? r.season, r.team && `${r.team}${r.opponent ? ` v ${r.opponent}` : ""}`].filter(Boolean).join(" · ")}</span>
                  <span className={`ml-auto rounded border px-1 text-[9px] font-bold ${STATUS[r.status]}`} title={r.reason ?? undefined}>{r.status === "numbers" ? "numbers" : r.status === "held" ? "held" : "context"}</span>
                </div>
                {m.length > 0 && <div className={`mt-0.5 ${r.status === "held" ? "text-slate-400 line-through" : "text-slate-700 dark:text-slate-200"}`}>{m.map(([k, v]) => metric(k, v)).join(" · ")}</div>}
                {(r.reason || r.notes) && <div className="mt-0.5 text-[11px] text-slate-500">{[r.reason, r.notes].filter(Boolean).join(" · ")}</div>}
                <a href={r.source_url} target="_blank" rel="noreferrer noopener" className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline">
                  {r.evidence_id} · {r.source_type.replace(/_/g, " ")} <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            );
          })}</ul>
        </div>
      ))}
    </section>
  );
}
