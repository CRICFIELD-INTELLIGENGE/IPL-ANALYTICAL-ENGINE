// Squad HQ: Franchise Recruitment DNA (last two auctions), Core Protection matrix, recruitment categories and continuity targets.
import { useFranchiseDna } from "@/components/auction/franchise-connections";
import { cr } from "@/lib/auction-nexus";
import { KIND_LABEL } from "@/lib/franchise-dna";
import { panel, Title } from "./hq-shared";

const COVER_CLS: Record<string, string> = { "backup in squad": "text-emerald-300", "auction mandate": "text-sky-300", exposed: "text-rose-300" };
const COVER_LABEL: Record<string, string> = { "backup in squad": "Backup in squad", "auction mandate": "Auction mandate", exposed: "No like-for-like cover" };
const th = "px-2 py-1.5 text-left text-[10px] font-bold uppercase tracking-wider text-white/50";

export default function FranchiseDnaSection({ team }: { team: string }) {
  const q = useFranchiseDna();
  if (q.isError) return null;
  const t = q.data?.teams.find((x) => x.team === team);
  if (!q.data || !t) return <section className={panel}><p className="text-[12px] text-white/60">Loading franchise DNA…</p></section>;
  const d = t.dna;
  return (
    <section className={panel} aria-label="Franchise recruitment DNA and core protection">
      <Title>Recruitment DNA &amp; Core Protection</Title>
      <div className="mt-3 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-3 text-[12px]">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">Last two auctions (2025, 2026)</div>
            <div className="mt-1.5 grid grid-cols-4 gap-2 text-center">
              {[["Lots bid on", d.lotsBidOn], ["Bought", d.bought], ["Spent", cr(d.spendLakh)], ["Lost as last rival", d.lostAsLastRival]].map(([k, v]) => (
                <div key={k as string} className="rounded-lg border border-white/10 bg-black/25 px-1.5 py-2"><div className="font-mono text-[15px] font-black text-white">{v}</div><div className="text-[10px] text-white/55">{k}</div></div>
              ))}
            </div>
            <p className="mt-1.5 text-white/70"><b className="text-white">Biggest buys:</b> {d.biggestBuys.join(" · ") || "—"}</p>
            <p className="text-white/70"><b className="text-white">Lost at the hammer:</b> {d.biggestMisses.join(" · ") || "—"}</p>
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">Open roles by recruitment category</div>
            <table className="mt-1 w-full tabular-nums">
              <tbody className="divide-y divide-white/5">
                {t.categories.map((c) => (
                  <tr key={c.category}>
                    <td className="py-1 pr-2 text-white">{c.category}</td>
                    <td className="w-28 py-1 pr-2"><div className="h-1.5 rounded bg-white/10"><div className="h-1.5 rounded bg-[var(--team-accent)]" style={{ width: `${Math.round(c.share * 100)}%` }} /></div></td>
                    <td className="py-1 pr-2 text-right font-mono text-white/80">{c.budgetLakh ? cr(c.budgetLakh) : "—"}</td>
                    <td className="py-1 text-[10px] text-white/50">{c.mandates.join(", ") || "none open"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[10px] text-white/45">Recommended budgets from the auction plan, grouped by each mandate's gap type.</p>
          </div>
          {t.continuity.length > 0 && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">Plan A–C targets with a {team} connection</div>
              <ul className="mt-1 space-y-0.5 text-white/70">
                {t.continuity.map((c) => <li key={`${c.mandateId}-${c.srNo}`}><b className="text-white">{c.name}</b> <span className="text-white/50">{c.mandateId} Plan {c.plan}</span> · {[...new Set(c.links)].map((k) => KIND_LABEL[k]).join(", ")}</li>)}
              </ul>
            </div>
          )}
        </div>
        <div className="lg:col-span-7 min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-white/50">Core protection: locked and core starters</div>
          <div className="mt-1 overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full min-w-[520px] text-[12px] tabular-nums">
              <thead className="bg-black/30"><tr><th className={th}>Player</th><th className={th}>XI role</th><th className={th}>Cover</th><th className={th}>Last T20</th><th className={th}>T20s, 12 mo</th></tr></thead>
              <tbody className="divide-y divide-white/5">
                {t.core.map((p) => (
                  <tr key={p.player} className="align-top">
                    <td className="px-2 py-1.5 font-semibold text-white">{p.player}{p.overseas && <span className="ml-1 text-[10px] text-white/50">OS</span>}</td>
                    <td className="px-2 py-1.5 text-white/70">{p.xiRole}</td>
                    <td className="px-2 py-1.5"><b className={COVER_CLS[p.cover]}>{COVER_LABEL[p.cover]}</b><div className="text-[10px] text-white/50">{[...p.backups, ...p.mandates].join(", ")}</div></td>
                    <td className="px-2 py-1.5 font-mono text-white/70">{p.lastT20 ?? "—"}</td>
                    <td className="px-2 py-1.5 font-mono text-white/70">{p.t20Last365 ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[10px] text-white/45">Like-for-like = a retained non-starter in the same role group (batter, keeper, pace or spin all-rounder, pace or spin bowler) and the same overseas status. T20 load counts men's T20 matches in the warehouse to the registry cutoff; there is no injury data.</p>
        </div>
      </div>
      <p className="mt-3 text-[10px] text-white/45">Bidding from ESPNcricinfo live commentary (teams named while bidding; not an official bid log). {q.data.meta.backtest}</p>
    </section>
  );
}
