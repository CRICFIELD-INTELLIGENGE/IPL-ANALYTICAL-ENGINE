// Recruitment Navigator: every tactical position, franchise-free. Compares capped internationals, uncapped domestic
// players and emerging prospects, flags multi-role options, and says buy early / wait / go uncapped.
// Data from /api/auction-2027/navigator (static fallback /data/auction-navigator.json).
import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Compass } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { apiGet } from "@/lib/discovery-api";
import { ledgerBySr, useTargetLedger } from "@/lib/target-ledger";
import { TeamLists } from "./team-lists";

type Tier = "Capped international" | "Uncapped domestic" | "Emerging prospect";
type Advice = "Buy early" | "Wait for later set" | "Uncapped alternative" | "Selective";
interface NavPlayer { listSrNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; capped: string; tier: Tier; profile: string; multiRole: boolean; ability: number | null; form: number | null; reliability: string; availability: string; outlook: string; reserveLakh: number; price: { p10: number; p50: number; p90: number; basis: string }; sold: number | null; chasing: string[] }
interface Snap {
  meta: { teams: string[]; nexusVersion: string };
  rules: Record<string, string>;
  players: Record<string, NavPlayer>;
  positions: { id: string; label: string; family: string; credible: number; byTier: { capped: number; uncapped: number; emerging: number }; candidates: { listSrNo: number; fit: number; evidence: string; reasons: string[]; rank: number; advice: Advice; why: string; laterComparable: number }[] }[];
}
async function fetchNavigator(): Promise<Snap> {
  try { return await apiGet<Snap>("/api/auction-2027/navigator"); }
  catch {
    const r = await fetch(`${import.meta.env.BASE_URL}data/auction-navigator.json`);
    if (!r.ok) throw new Error("Recruitment navigator is not available");
    return r.json();
  }
}

const ADVICE_CLS: Record<Advice, string> = { "Buy early": "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40", "Wait for later set": "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40", "Uncapped alternative": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40", Selective: "bg-slate-500/10 text-slate-500 dark:text-slate-300 border-slate-400/30" };
const TIER_SHORT: Record<Tier, string> = { "Capped international": "Capped", "Uncapped domestic": "Uncapped", "Emerging prospect": "Prospect" };
const OUTLOOK_CLS: Record<string, string> = { Scheduled: "text-emerald-600 dark:text-emerald-300", "Likely shortlisted": "text-sky-600 dark:text-sky-300", Possible: "text-amber-600 dark:text-amber-300", Unlikely: "text-rose-600 dark:text-rose-300" };
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap";

/** role: a team's ledger role id (e.g. MI-01). The table then lists that role's players in the team's own order. */
export default function RecruitmentNavigator({ open, role = null, onClearRole }: { open: (id: number) => void; role?: string | null; onClearRole?: () => void }) {
  const q = useQuery({ queryKey: ["auction-navigator"], queryFn: fetchNavigator, staleTime: 5 * 60_000 });
  const [pos, setPos] = useState("opener");
  const [team, setTeam] = useState("");
  const [tier, setTier] = useState("");
  const [nat, setNat] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minForm, setMinForm] = useState("");
  const [set, setSet] = useState("");
  const [advice, setAdvice] = useState("");
  const [depth, setDepth] = useState(false);
  const ledgerQ = useTargetLedger();
  const lsr = useMemo(() => ledgerBySr(ledgerQ.data), [ledgerQ.data]);
  const [expanded, setExpanded] = useState<number | null>(null);

  const position = q.data?.positions.find((p) => p.id === pos);
  const sets = useMemo(() => [...new Map(Object.values(q.data?.players ?? {}).map((p) => [p.setNo, p.set])).entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c), [q.data]);
  const rows = useMemo(() => (position?.candidates ?? []).filter((c) => {
    const p = q.data!.players[c.listSrNo];
    return (depth || c.fit >= 50) && (!team || p.chasing.includes(team)) && (!tier || p.tier === tier) && (!nat || (nat === "OS") === p.overseas)
      && (!maxPrice || p.price.p50 <= Number(maxPrice)) && (!minForm || (p.form ?? -1) >= Number(minForm)) && (!set || p.set === set) && (!advice || c.advice === advice);
  }), [position, q.data, team, tier, nat, maxPrice, minForm, set, advice, depth]);
  const teamRole = role ? ledgerQ.data?.roles.find((r) => r.roleId === role) : undefined;
  // In team-role mode each player shows his best navigator position entry (advice, reasons), if he has one.
  const bestBySr = useMemo(() => {
    const m = new Map<number, Snap["positions"][number]["candidates"][number]>();
    for (const p of q.data?.positions ?? []) for (const c of p.candidates) if ((m.get(c.listSrNo)?.fit ?? -1) < c.fit) m.set(c.listSrNo, c);
    return m;
  }, [q.data]);

  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading recruitment navigator…" />;
  const d = q.data;
  return (
    <Card>
      <SectionTitle icon={<Compass className="w-4 h-4 text-amber-400" />} title="Recruitment navigator" sub="Every tactical position, whoever needs it: capped, uncapped and prospect options, and when to buy" />
      <div className="mt-3 grid gap-3 lg:grid-cols-[230px_1fr]">
        <nav aria-label="Positions" className="flex flex-row flex-wrap gap-1 lg:flex-col">
          {d.positions.map((p) => (
            <button key={p.id} onClick={() => { setPos(p.id); setExpanded(null); onClearRole?.(); }} aria-pressed={!teamRole && pos === p.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${!teamRole && pos === p.id ?"border-amber-400 bg-amber-400/10 font-bold text-slate-900 dark:text-white" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-amber-400/50"}`}>
              <span>{p.label}</span>
              <span className="text-[10px] tabular-nums text-slate-500" title={`${p.byTier.capped} capped · ${p.byTier.uncapped} uncapped · ${p.byTier.emerging} prospects`}>{p.credible}</span>
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {teamRole && (
            <p className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/50 bg-amber-400/10 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200">
              <TeamLogo team={teamRole.team} size="w-4 h-4" />
              <b className="text-slate-900 dark:text-white">{teamRole.team} · {teamRole.role} ({teamRole.priority})</b>
              <span>{teamRole.list.length} players in {teamRole.team}'s order, from Auction Strategy. Filters below apply to positions only.</span>
              {onClearRole && <button onClick={onClearRole} className="ml-auto text-amber-600 dark:text-amber-300 hover:underline">Show all positions ×</button>}
            </p>
          )}
          {!teamRole && position && <p className="text-xs text-slate-600 dark:text-slate-300"><b className="text-slate-900 dark:text-white">{position.label}:</b> {position.credible} credible fits · {position.byTier.capped} capped internationals · {position.byTier.uncapped} uncapped domestic · {position.byTier.emerging} emerging prospects{position.credible < 5 ? " · thin market" : ""}</p>}
          <div className="mt-2 flex flex-wrap items-end gap-3">
            <Select label="Targeted by" value={team} onChange={setTeam} options={[{ value: "", label: "Any" }, ...d.meta.teams.map((t) => ({ value: t, label: t }))]} />
            <Select label="Experience" value={tier} onChange={setTier} options={[{ value: "", label: "All" }, { value: "Capped international", label: "Capped international" }, { value: "Uncapped domestic", label: "Uncapped domestic" }, { value: "Emerging prospect", label: "Emerging prospect" }]} />
            <Select label="Nationality" value={nat} onChange={setNat} options={[{ value: "", label: "All" }, { value: "IND", label: "Indian" }, { value: "OS", label: "Overseas" }]} />
            <Select label="Max price" value={maxPrice} onChange={setMaxPrice} options={[{ value: "", label: "Any" }, { value: "50", label: "₹50 L" }, { value: "100", label: "₹1 Cr" }, { value: "200", label: "₹2 Cr" }, { value: "500", label: "₹5 Cr" }]} />
            <Select label="Min form" value={minForm} onChange={setMinForm} options={[{ value: "", label: "Any" }, { value: "50", label: "50+" }, { value: "70", label: "70+" }, { value: "85", label: "85+" }]} />
            <Select label="Set" value={set} onChange={setSet} options={[{ value: "", label: "All" }, ...sets.map((s) => ({ value: s, label: s }))]} />
            <Select label="Advice" value={advice} onChange={setAdvice} options={[{ value: "", label: "All" }, ...(["Buy early", "Wait for later set", "Uncapped alternative", "Selective"] as const).map((a) => ({ value: a, label: a }))]} />
            <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-300"><input type="checkbox" checked={depth} onChange={(e) => setDepth(e.target.checked)} /> Include depth (fit 45–49)</label>
            <span className="text-[11px] text-slate-500">{teamRole ? teamRole.list.length : rows.length} shown</span>
          </div>
          <div className="mt-3 max-h-[65vh] overflow-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[980px] text-xs tabular-nums">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                <tr><th className={th}>#</th><th className={th}>Player</th><th className={th}>Set</th><th className={th}>Experience</th><th className={th}>Fit</th><th className={th} title="Pool percentile, last 3 seasons">Ability</th><th className={th} title="Pool percentile, last 12 months">Form</th><th className={th}>Price if sold</th><th className={th}>Advice</th><th className={th} title="His place on each team's list for this kind of role (A/B/C = first, second, third choice; list = good fit lower down; maybe = outside option) and the share of simulated auctions that team buys him">On team lists</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {teamRole && teamRole.list.map((x) => {
                  const p = d.players[x.srNo], l = lsr.get(x.srNo), c = bestBySr.get(x.srNo);
                  return (
                    <tr key={x.srNo} className="align-top hover:bg-amber-400/5">
                      <td className="px-2 py-1.5 whitespace-nowrap"><span className="text-slate-500">{x.rank}</span> <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-300">{x.band}</span></td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <button onClick={() => open(x.srNo)} className="font-semibold text-slate-900 dark:text-white hover:underline">{p?.name ?? l?.name ?? `#${x.srNo}`}</button>
                        <span className="ml-1 text-[10px] text-slate-500">{p ? `${p.overseas ? p.country : "IND"}${p.age != null ? ` · ${p.age}` : ""}` : l?.overseas ? "Overseas" : "IND"}</span>
                      </td>
                      <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">{p?.set ?? l?.set ?? "—"}<div className={`text-[10px] ${OUTLOOK_CLS[p?.outlook ?? l?.outlook ?? ""] ?? ""}`}>{p?.outlook ?? l?.outlook}</div></td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{p ? TIER_SHORT[p.tier] : "—"}</td>
                      <td className="px-2 py-1.5 font-bold">{x.fit}</td>
                      <td className="px-2 py-1.5">{p?.ability ?? "—"}</td>
                      <td className="px-2 py-1.5">{p?.form ?? "—"}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">{p ? <>{cr(p.price.p50)}<span className="text-[10px] text-slate-500"> {cr(p.price.p10)}–{cr(p.price.p90)}</span></> : l ? cr(l.p50) : "—"}</td>
                      <td className="px-2 py-1.5">{c ? <span title={c.why} className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ADVICE_CLS[c.advice]}`}>{c.advice}</span> : "—"}</td>
                      <td className="px-2 py-1.5"><TeamLists teams={l?.teams ?? []} max={4} /></td>
                    </tr>
                  );
                })}
                {!teamRole && rows.map((c) => {
                  const p = d.players[c.listSrNo], isOpen = expanded === c.listSrNo;
                  return (
                    <Fragment key={c.listSrNo}>
                      <tr className="cursor-pointer align-top hover:bg-amber-400/5" onClick={() => setExpanded(isOpen ? null : c.listSrNo)} aria-expanded={isOpen}>
                        <td className="px-2 py-1.5 text-slate-500">{c.rank}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">{isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{p.name}</span>
                          <span className="ml-1 text-[10px] text-slate-500">{p.overseas ? p.country : "IND"}{p.age != null ? ` · ${p.age}` : ""}</span>
                          {p.multiRole && <span className="ml-1 rounded border border-violet-500/40 px-1 text-[9px] text-violet-500 dark:text-violet-300">multi-role</span>}
                        </td>
                        <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">{p.set}<div className={`text-[10px] ${OUTLOOK_CLS[p.outlook] ?? ""}`}>{p.outlook}</div></td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{TIER_SHORT[p.tier]}</td>
                        <td className="px-2 py-1.5 font-bold">{c.fit}{c.evidence === "profile" && <span className="font-normal text-[10px] text-slate-500"> profile</span>}</td>
                        <td className="px-2 py-1.5">{p.ability ?? "—"}</td>
                        <td className="px-2 py-1.5">{p.form ?? "—"}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{cr(p.price.p50)}<span className="text-[10px] text-slate-500"> {cr(p.price.p10)}–{cr(p.price.p90)}</span></td>
                        <td className="px-2 py-1.5"><span title={c.why} className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ADVICE_CLS[c.advice]}`}>{c.advice}</span></td>
                        <td className="px-2 py-1.5"><TeamLists teams={lsr.get(c.listSrNo)?.teams ?? []} max={4} /></td>
                      </tr>
                      {isOpen && (
                        <tr><td colSpan={10} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <p><b className="text-slate-900 dark:text-white">{c.advice}:</b> {c.why}</p>
                          {c.reasons.length > 0 && <p className="mt-1"><b>Fit:</b> {c.reasons.join(" · ")}</p>}
                          <p className="mt-1"><b>Profile:</b> {p.profile} · {p.capped} · evidence {p.reliability} · {p.availability === "inactive" ? "no T20 in the last year" : p.availability === "no record" ? "no linked match record" : "active"} · reserve {cr(p.reserveLakh)}{p.sold != null ? ` · sold in ${Math.round(p.sold * 100)}% of simulations (not validated)` : ""}</p>
                          <button onClick={() => open(c.listSrNo)} className="mt-1.5 text-amber-500 hover:underline">Price range and likely buyers →</button>
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <details className="mt-3 text-[11px] text-slate-600 dark:text-slate-300">
            <summary className="cursor-pointer font-semibold">How the navigator decides</summary>
            <dl className="mt-2 grid gap-1">{Object.entries(d.rules).map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>
          </details>
        </div>
      </div>
    </Card>
  );
}
