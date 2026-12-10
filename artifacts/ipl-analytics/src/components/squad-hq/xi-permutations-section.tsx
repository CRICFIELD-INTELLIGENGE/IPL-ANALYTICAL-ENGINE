// Squad HQ: Playing-XI permutations from the retained squad (before the auction) and the gaps each one leaves.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { panel, Title } from "./hq-shared";

type Row = { name: string; overseas: boolean; keeper: boolean; role: string; usualSlot: number | null; impact: number; marginal: number | null; confidence: string };
type Scenario = { id: string; label: string; kind: string; feasible: boolean; objective: number; drop: number; xi: Row[]; impactPlayer: string | null; changes: { out: string[]; in: string[] }; gaps: string[] };
type Team = { team: string; feasible: boolean; message: string | null; scenarios: Scenario[]; mandates: { id: string; priority: string; role: string; overseas: boolean }[]; warnings: string[] };
type Data = { meta: { method: string; caveat: string }; teams: Team[] };

const th = "px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-wider text-white/50";
const CONF: Record<string, string> = { high: "", medium: "text-white/60", low: "text-amber-300" };

export default function XiPermutationsSection({ team }: { team: string }) {
  const q = useQuery<Data>({ queryKey: ["xi-permutations"], queryFn: () => fetch("/data/xi-permutations.json").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }), staleTime: Infinity });
  const [pick, setPick] = useState("best");
  if (q.isError) return null;
  const t = q.data?.teams.find((x) => x.team === team);
  if (!q.data || !t) return <section className={panel}><p className="text-[12px] text-white/60">Loading playing-XI permutations…</p></section>;
  if (!t.feasible) return <section className={panel}><Title>Playing XI permutations</Title><p className="mt-2 text-[12px] text-white/60">{t.message}</p></section>;
  const s = t.scenarios.find((x) => x.id === pick) ?? t.scenarios[0];
  return (
    <section className={panel} aria-label="Playing XI permutations">
      <Title>Playing XI permutations · retained squad</Title>
      <p className="mt-1 text-[11px] text-white/55">The best XI the retained players can field under different conditions, before any auction buy, and the gaps each leaves. Read alongside the priorities on the right.</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 min-w-0 overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full min-w-[560px] text-[12px] tabular-nums">
            <thead className="sticky top-0 bg-black/40"><tr>{["Scenario", "Change vs best XI", "Value lost", "Gaps"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/5">
              {t.scenarios.map((x) => (
                <tr key={x.id} onClick={() => setPick(x.id)} className={`cursor-pointer align-top ${x.id === s.id ? "bg-white/10" : "hover:bg-white/5"}`}>
                  <td className="px-2 py-1.5 font-semibold text-white whitespace-nowrap">{x.label}</td>
                  <td className="px-2 py-1.5 text-white/70">{x.changes.out.length || x.changes.in.length ? <>{x.changes.out.length > 0 && <span className="text-rose-300">− {x.changes.out.join(", ")}</span>} {x.changes.in.length > 0 && <span className="text-emerald-300">+ {x.changes.in.join(", ")}</span>}</> : <span className="text-white/40">same XI</span>}</td>
                  <td className="px-2 py-1.5 font-mono text-white/80">{x.kind === "unavailable" ? x.drop.toFixed(1) : "—"}</td>
                  <td className={`px-2 py-1.5 ${x.gaps.length ? "text-amber-300" : "text-white/40"}`}>{x.gaps.join("; ") || "none"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lg:col-span-5 space-y-3 text-[12px]">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">{s.label} · batting order by usual slot</div>
            <ol className="mt-1 space-y-0.5">
              {s.xi.map((p, i) => (
                <li key={p.name} className="flex gap-2">
                  <span className="w-5 text-right font-mono text-white/40">{i + 1}</span>
                  <span className={`font-semibold text-white ${CONF[p.confidence] ?? ""}`}>{p.name}</span>
                  <span className="text-white/45">{[p.overseas && "OS", p.keeper && "WK", p.role].filter(Boolean).join(" · ")}{p.usualSlot ? ` · usually No. ${p.usualSlot}` : " · no settled slot"}{p.confidence === "low" ? " · thin record" : ""}</span>
                </li>
              ))}
            </ol>
            <p className="mt-1 text-white/60"><b className="text-white">Impact Player:</b> {s.impactPlayer ?? "—"}</p>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">Squad HQ auction priorities</div>
            <ul className="mt-1 space-y-0.5 text-white/70">{t.mandates.map((m) => <li key={m.id}><b className="text-white">{m.priority}</b> {m.role} <span className="text-white/45">{m.overseas ? "OS" : "IND"}</span></li>)}</ul>
          </div>
          {t.warnings.length > 0 && <p className="text-[11px] text-amber-300/80">{t.warnings.join(" ")}</p>}
        </div>
      </div>
      <p className="mt-2 text-[10px] text-white/45">{q.data.meta.method} {q.data.meta.caveat}</p>
    </section>
  );
}
