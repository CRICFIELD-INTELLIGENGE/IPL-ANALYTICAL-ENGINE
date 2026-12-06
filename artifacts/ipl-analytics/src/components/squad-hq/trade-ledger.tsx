import { useQuery } from "@tanstack/react-query";
import { errorText } from "@/lib/discovery-api";
import { fetchTrades } from "@/lib/retention-api";
import { money } from "@/lib/sim-api";
import { signed } from "@/components/decision/module-shell";
import type { TeamCode } from "@/lib/team-context";

const STATUS_TONE: Record<string, string> = {
  Completed: "bg-emerald-500/20 text-emerald-300", "Officially Confirmed": "bg-emerald-500/20 text-emerald-300", "Negotiations Reported": "bg-amber-500/20 text-amber-200",
  "Reported Interest": "bg-amber-500/15 text-amber-200", Rumour: "bg-white/10 text-white/70", Denied: "bg-rose-500/20 text-rose-300", Stalled: "bg-white/10 text-white/60", Superseded: "bg-white/10 text-white/50",
};

/** The sourced trade ledger for one franchise. Only completed entries change a squad. */
export function TradeLedger({ team }: { team: TeamCode }) {
  const q = useQuery({ queryKey: ["retention-trades", team], queryFn: () => fetchTrades(team), retry: false, staleTime: 300_000 });
  if (q.isError) return <p className="text-xs text-amber-300">Trade ledger unavailable: {errorText(q.error)}</p>;
  if (!q.data) return <p className="text-xs text-white/60">Reading the ledger…</p>;
  if (!q.data.entries.length) return <p className="text-xs text-white/50">No reported trade involves {team}. Ledger updated {q.data.updatedAt ?? "—"}.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {q.data.entries.map((e) => (
        <article key={e.id} className="min-w-0 space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
          <div className="flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-0.5 text-[10px] font-black ${STATUS_TONE[e.status] ?? "bg-white/10"}`}>{e.status}</span><span className="text-[10px] text-white/50">{e.label}</span></div>
          <ul className="space-y-1">{e.moves.map((m) => (
            <li key={m.player} className="text-xs text-white/85"><b className="text-white">{m.player}</b> {m.from} → {m.to}{m.feeLakh ? ` · ${money(m.feeLakh)}` : ""}
              <span className="block text-[10px] text-white/45">{m.rar === null ? "Unrated" : `${signed(m.rar)} runs/match`}{m.canonicalId ? "" : " · name not matched to one player"}</span></li>
          ))}</ul>
          <details className="text-[11px]"><summary className="cursor-pointer text-white/55">Sources and history</summary>
            <ul className="mt-1 space-y-0.5">{e.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="text-violet-300 hover:underline">{s.publisher}</a>{s.official ? " · official" : ""} · {s.publishedOn}</li>)}</ul>
            <ul className="mt-1 text-white/50">{e.history.map((h, i) => <li key={i}>{h.on}: {h.status}</li>)}</ul>
            <p className="mt-1 text-white/40">Last checked {e.lastChecked}.</p>
          </details>
        </article>
      ))}
    </div>
  );
}
