// One player's franchise connections (records, auction commentary, reported trials), grouped by team.
// Shared by the Nexus role matrix and the Scout Lab dossier; data from /api/auction-2027/franchise-dna.
import { useQuery } from "@tanstack/react-query";
import { TeamLogo } from "@/components/team-logo";
import { BASIS_NOTE, KIND_LABEL, fetchFranchiseDna, type Connection } from "@/lib/franchise-dna";

const BASIS_CLS: Record<Connection["basis"], string> = { record: "text-emerald-500", commentary: "text-sky-500", reported: "text-amber-500" };

export const useFranchiseDna = () => useQuery({ queryKey: ["franchise-dna"], queryFn: fetchFranchiseDna, staleTime: 5 * 60_000 });

export function FranchiseConnections({ sr, highlight, dark = false }: { sr: number; highlight?: string; dark?: boolean }) {
  const q = useFranchiseDna();
  if (q.isError) return <p className="text-rose-400">Franchise connections unavailable.</p>;
  if (!q.data) return <p className="text-slate-500">Loading franchise connections…</p>;
  const p = q.data.players.find((x) => x.listSrNo === sr);
  const cons = p?.connections ?? [];
  const teams = [...new Set(cons.map((c) => c.team))].sort((a, b) => (a === highlight ? -1 : b === highlight ? 1 : a.localeCompare(b)));
  const muted = dark ? "text-slate-400" : "text-slate-500";
  return (
    <div>
      {teams.length ? (
        <table className="w-full text-[11px]">
          <tbody className={`divide-y ${dark ? "divide-white/10" : "divide-slate-200/60 dark:divide-white/5"}`}>
            {teams.map((t) => (
              <tr key={t} className={`align-top ${t === highlight ? (dark ? "bg-white/5" : "bg-amber-400/5") : ""}`}>
                <td className="py-1 pr-2 whitespace-nowrap"><span className="inline-flex items-center gap-1 font-bold"><TeamLogo team={t} size="w-4 h-4" />{t}</span></td>
                <td className="py-1">
                  <ul className="space-y-0.5">
                    {cons.filter((c) => c.team === t).map((c, i) => (
                      <li key={i}>
                        <b className={BASIS_CLS[c.basis]} title={BASIS_NOTE[c.basis]}>{KIND_LABEL[c.kind]}</b>{" "}
                        <span className={muted}>{c.detail}</span>
                        {c.url && <> · <a href={c.url} target="_blank" rel="noopener noreferrer" className="underline">source</a></>}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={muted}>No franchise connection on record{p && !p.linked ? " (no linked match record for this player)" : ""}. Missing evidence is not a sign of no interest.</p>
      )}
      <p className={`mt-1.5 text-[10px] ${muted}`}>
        <span className={BASIS_CLS.record}>green</span> = match or auction record · <span className={BASIS_CLS.commentary}>blue</span> = named in live auction commentary (2025, 2026) · <span className={BASIS_CLS.reported}>amber</span> = media report. Shown as evidence; prices do not use it.
      </p>
    </div>
  );
}
