// Where a player sits on each team's target lists: "MI #1 · Plan A", "DC #10 · shortlist". Same data on every tab.
import type { LedgerEntry } from "@/lib/target-ledger";

const BAND_CLS: Record<string, string> = {
  "Plan A": "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  "Plan B": "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  "Plan C": "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  Shortlist: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/30",
  "Possible option": "bg-transparent text-slate-500 border-dashed border-slate-400/40",
};
const SHORT: Record<string, string> = { "Plan A": "A", "Plan B": "B", "Plan C": "C", Shortlist: "list", "Possible option": "maybe" };

export function TeamLists({ teams, max = 6, showChance = true }: { teams: LedgerEntry[]; max?: number; showChance?: boolean }) {
  if (!teams.length) return <span className="text-[11px] text-slate-400">on no team's list</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {teams.slice(0, max).map((e) => (
        <span key={e.team} title={`${e.team}: #${e.rank} of ${e.of} for "${e.role}" (${e.band}, fit ${e.fit}). Bought by ${e.team} in ${Math.round(e.chance * 100)}% of simulated auctions.`}
          className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${BAND_CLS[e.band]}`}>
          {e.team} #{e.rank} · {SHORT[e.band]}{showChance && e.chance >= 0.01 ? <span className="font-normal opacity-70"> {Math.round(e.chance * 100)}%</span> : null}
        </span>
      ))}
      {teams.length > max && <span className="text-[10px] text-slate-500">+{teams.length - max}</span>}
    </span>
  );
}
