import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";

type Data = { teams: { team: string; otherSignings: { srNo: number; name: string; priceLakh: number }[]; roles: {
  id: string; label: string;
  expected: { srNo: number; name: string; rank: number; soldTo: { team: string; priceLakh: number } | null; unsold: boolean }[];
  bought: { srNo: number; name: string; priceLakh: number; rank: number | null }[];
}[] }[] };

const cr = (lakh: number) => `₹${(lakh / 100).toFixed(2)} Cr`;

export default function PlanVsActual({ team }: { team?: string }) {
  const { data, isError } = useQuery({ queryKey: ["auction", "plan-vs-actual"], queryFn: () => apiGet<Data>("/api/auction-plan/plan-vs-actual"), refetchInterval: 20_000 });
  if (!data) return <p className="text-sm text-slate-500">{isError ? "Couldn't load the comparison. Refresh to try again." : "Loading comparison…"}</p>;
  const teams = data.teams.filter((t) => !team || t.team === team);
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">Our pre-auction ranking for each role, against who each franchise actually bought. “#4 on our list” means we had three players ahead of that pick.</p>
      {teams.map((t) => (
        <section key={t.team} className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0d1422] p-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.team}</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-1.5 text-left">Role</th><th className="py-1.5 text-left">Our top picks</th><th className="py-1.5 text-left">They bought</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5 text-slate-700 dark:text-slate-300">
                {t.roles.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-1.5 pr-3 font-medium text-slate-900 dark:text-white">{r.label}</td>
                    <td className="py-1.5 pr-3">
                      {r.expected.map((p) => (
                        <div key={p.srNo}>#{p.rank} {p.name} <span className="text-slate-500">{p.soldTo ? `→ ${p.soldTo.team} ${cr(p.soldTo.priceLakh)}` : p.unsold ? "unsold" : "not sold yet"}</span></div>
                      ))}
                    </td>
                    <td className="py-1.5">
                      {r.bought.length === 0 ? <span className="text-slate-500">Nobody in this role yet</span> : r.bought.map((p) => (
                        <div key={p.srNo}>{p.name} {cr(p.priceLakh)} <span className={`font-semibold ${p.rank && p.rank <= r.expected.length ? "text-emerald-500" : "text-amber-500"}`}>{p.rank ? `#${p.rank} on our list` : "not on our list"}</span></div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {t.otherSignings.length > 0 && <p className="mt-2 text-xs text-slate-500">Other signings: {t.otherSignings.map((p) => `${p.name} ${cr(p.priceLakh)}`).join(" · ")}</p>}
        </section>
      ))}
    </div>
  );
}
