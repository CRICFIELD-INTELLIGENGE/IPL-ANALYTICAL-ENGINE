import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiPost, errorText } from "@/lib/discovery-api";
import { panel, Title } from "./hq-shared";

type Row = { team: string; strength: number; battingValue: number; bowlingValue: number; squadSize: number; overseas: number; feasible: boolean; gaps: string[]; retainedStrength: number };
interface Strength {
  modelVersion: string; dataCutoff: string; units: string; team: string; delta: number;
  before: Row; after: Row; xii: { name: string; rar: number; overseas: boolean }[];
  resilience: { name: string; without: number | null; loss: number | null; gaps: string[]; note: string | null }[];
  added: { name: string; rar: number }[]; unknown: string[]; unratedRetained: number; league: Row[]; caveat: string;
}

/**
 * Every franchise's 2027 retained squad through the same best-XII optimizer, with this team's buys (and removals)
 * applied live. Before any purchase it shows where the retained squad already stands.
 */
export function LeagueStrength({ team, buys, without }: { team: string; buys: string[]; without: string[] }) {
  // Debounce so typing prices or adding several players does not fire a request each time.
  const key = JSON.stringify([buys, without]);
  const [debounced, setDebounced] = useState(key);
  useEffect(() => { const t = setTimeout(() => setDebounced(key), 400); return () => clearTimeout(t); }, [key]);
  const [b, w] = JSON.parse(debounced) as [string[], string[]];
  const q = useQuery({
    queryKey: ["squad-strength", team, debounced],
    queryFn: () => apiPost<Strength>("/api/intelligence/squad/strength", { team, buys: b.slice(0, 25), without: w.slice(0, 25) }),
    staleTime: 60_000, retry: 1, placeholderData: (prev) => prev,
  });
  const d = q.data;
  const max = d ? Math.max(...d.league.map((r) => r.strength), 1) : 1;
  return (
    <section className={panel} aria-label="Squad strength against the league">
      <Title right={d ? <span className="text-[11px] text-white/55">data to {d.dataCutoff}</span> : null}>Squad strength vs all 10 teams</Title>
      {q.isError && !d && <p className="mt-2 text-xs text-white/60">Strength model unavailable right now ({errorText(q.error)}). Rule checks above still apply.</p>}
      {!d && q.isLoading && <p className="mt-2 text-xs text-white/50">Rating the retained squads…</p>}
      {d && (
        <>
          <p className="mt-1 text-xs text-white/70">
            {team} best XII: <b className="font-mono">{d.before.strength.toFixed(1)}</b> retained
            {d.added.length > 0 || w.length > 0 ? <> → <b className="font-mono">{d.after.strength.toFixed(1)}</b> with your changes (<b className={d.delta >= 0 ? "text-emerald-300" : "text-rose-300"}>{d.delta >= 0 ? "+" : ""}{d.delta.toFixed(2)}</b>)</> : <> before any purchase</>}
            {" "}<span className="text-white/45">· {d.units}</span>
          </p>
          <ol className="mt-3 space-y-1">
            {d.league.map((r, i) => (
              <li key={r.team} className={`grid grid-cols-[1.5rem_3rem_1fr_3.5rem] items-center gap-2 text-[11px] ${r.team === team ? "font-bold text-white" : "text-white/70"}`}>
                <span className="font-mono text-white/40">{i + 1}</span>
                <span>{r.team}</span>
                <span className="relative h-2.5 rounded bg-white/5" title={`Batting ${r.battingValue.toFixed(1)} · bowling ${r.bowlingValue.toFixed(1)} · ${r.squadSize} rated players`}>
                  <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.max(2, (r.strength / max) * 100)}%`, background: r.team === team ? "var(--team-accent)" : "rgba(255,255,255,0.25)" }} />
                </span>
                <span className="text-right font-mono">{r.strength.toFixed(1)}</span>
              </li>
            ))}
          </ol>
          {d.after.gaps.length > 0 && <p className="mt-2 text-[11px] text-amber-200">Gaps in {team}'s best XII: {d.after.gaps.join(" · ")}</p>}
          {d.unknown.length > 0 && <p className="mt-1 text-[11px] text-white/50">Not rated (no IPL record in the model): {d.unknown.join(", ")}. They count in the squad, not in strength.</p>}
          {d.unratedRetained > 0 && <p className="mt-1 text-[11px] text-white/50">{d.unratedRetained} retained player{d.unratedRetained > 1 ? "s" : ""} without an IPL rating are left out of {team}'s figure.</p>}
          <h4 className="mt-4 text-[11px] font-extrabold uppercase tracking-wider text-white/70">Resilience: best XII without each key player</h4>
          <ul className="mt-1.5 space-y-1 text-[11px]">
            {d.resilience.map((r) => (
              <li key={r.name} className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-white/10 bg-black/25 px-2.5 py-1">
                <span className="text-white/85">Without {r.name}</span>
                {r.loss != null
                  ? <span className="font-mono"><b className={r.loss >= 2 ? "text-rose-300" : r.loss >= 0.75 ? "text-amber-300" : "text-emerald-300"}>−{r.loss.toFixed(2)}</b> <span className="text-white/45">→ {r.without!.toFixed(1)}</span></span>
                  : <span className="text-rose-300">No legal XII from the {d.after.squadSize} rated players: an unrated squad member would have to play</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-white/45">{d.caveat}</p>
        </>
      )}
    </section>
  );
}
