// Player Discovery: the owner's role showcase for all 282, with multi-role and category filters, four ranking modes and a
// scouting watchlist for unassessed players. Display order only: it changes no statistic, fit or price.
import { useMemo, useState } from "react";
import { ChevronDown, ExternalLink, Eye, Sparkles } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle } from "@/components/decision/module-shell";
import { COHORTS, ROLES, VIEWS, chipCounts, isUnassessed, rank, roleTier, type Filters, type RoleTier, type ShowcasePlayer } from "@/lib/showcase";
import { useShowcase } from "@/lib/showcase-query";

const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${on ? "border-amber-400 bg-amber-400/15 text-amber-700 dark:text-amber-200" : "border-slate-200 text-slate-600 hover:border-slate-400 dark:border-white/10 dark:text-slate-300"}`;
const TIER: Record<RoleTier, string> = {
  primary: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  secondary: "border-slate-400/50 text-slate-600 dark:text-slate-300",
  projected: "border-dashed border-violet-400/60 text-violet-600 dark:text-violet-300",
};
const TIER_LABEL: Record<RoleTier, string> = { primary: "Primary", secondary: "Secondary", projected: "Projected" };
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "link"; } };
const n1 = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(1));
const sel = "rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 px-2 py-1.5 text-xs text-slate-800 dark:text-white";

export function RoleChips({ roles }: { roles: Record<string, string> }) {
  const order: RoleTier[] = ["primary", "secondary", "projected"];
  const list = Object.entries(roles).map(([r, s]) => ({ r, s, t: roleTier(s) })).sort((a, b) => order.indexOf(a.t) - order.indexOf(b.t));
  return <span className="flex flex-wrap gap-1">{list.map((x) => <span key={x.r} title={`${TIER_LABEL[x.t]}: ${x.s}`} className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TIER[x.t]}`}>{x.r}</span>)}</span>;
}

/** Everything the file says about one player, with senior T20 numbers kept apart from cross-format and published evidence. */
export function ShowcaseDetail({ p }: { p: ShowcasePlayer }) {
  const t20 = p.recent_matches != null;
  const other = [...p.published_evidence, ...p.supplementary_evidence];
  return (
    <div className="space-y-2 text-xs">
      {p.scouting_context && <p className="text-slate-700 dark:text-slate-200"><b>Why here:</b> {p.scouting_context}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
        <span>Evidence: <b>{p.score_status}</b>{p.registry_source_status ? ` · ${p.registry_source_status}` : ""}</span>
        {p.form_basis && <span>Form basis: {p.form_basis}</span>}
        <span>{p.ipl_caps ?? 0} IPL caps · {p.t20i_caps ?? 0} T20I caps (official list)</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {([["Showcase", p.showcase_score], ["Recent form", p.form_score], ["Experience", p.experience_index], ["Development", p.development_index]] as const).map(([l, v]) => (
          <div key={l} className="rounded-lg bg-slate-50 dark:bg-white/5 px-2 py-1.5"><div className="text-[10px] uppercase tracking-wider text-slate-500">{l}</div><b className={v == null ? "text-slate-400" : "text-slate-900 dark:text-white"}>{v == null ? "unknown" : n1(v)}</b></div>
        ))}
      </div>
      <div><div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Roles</div><RoleChips roles={p.roles} /><p className="mt-1 text-[10px] text-slate-500">Primary: shown in the registry or tactical matrix. Secondary: listed or unverified. Projected: not yet demonstrated.</p></div>
      <div>
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Senior T20, recent sample</div>
        {t20 ? <p>{p.recent_matches} matches · bat {p.recent_runs ?? "—"} runs in {p.recent_bat_innings ?? "—"} inns, SR {p.recent_strike_rate ?? "—"} · bowl {p.recent_wickets ?? "—"} wkts in {p.recent_bowl_innings ?? "—"} inns, econ {p.recent_economy ?? "—"}</p> : <p className="text-slate-500">No recent senior T20 sample in the file.</p>}
      </div>
      {(other.length > 0 || p.cross_format_context_index != null) && (
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cross-format and published evidence (not senior T20 form)</div>
          {p.cross_format_context_index != null && <p>Cross-format context index {n1(p.cross_format_context_index)}</p>}
          <ul className="mt-1 space-y-1">{other.map((e, i) => {
            const url = (e["Source URL"] ?? e.source_url) as string | undefined;
            const text = Object.entries(e).filter(([k, v]) => v != null && v !== "" && !/url/i.test(k) && k !== "Player" && k !== "Auction no").map(([k, v]) => `${k}: ${v}`).join(" · ");
            return <li key={i} className="text-slate-600 dark:text-slate-300">{text} {url && <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-amber-600 hover:underline">source<ExternalLink className="h-3 w-3" /></a>}</li>;
          })}</ul>
        </div>
      )}
      {p.source_urls.length > 0 && <p className="text-[11px]">Sources: {p.source_urls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" className="mr-2 text-amber-600 hover:underline">{i + 1}. {host(u)}</a>)}</p>}
      {p.production_gate && <p className="text-[10px] text-slate-500">{p.production_gate}</p>}
    </div>
  );
}

export function PlayerShowcase({ onOpen }: { onOpen: (sr: number) => void }) {
  const q = useShowcase();
  const [f, setF] = useState<Filters>({ view: "balanced", roles: [], cohorts: [], set: "", q: "" });
  const [shown, setShown] = useState(25);
  const [open, setOpen] = useState<number | null>(null);
  const sc = q.data;
  const res = useMemo(() => (sc ? rank(sc, f) : null), [sc, f]);
  const counts = useMemo(() => (sc ? chipCounts(sc, f) : null), [sc, f]);
  const sets = useMemo(() => [...new Map((sc?.players ?? []).map((p) => [p.set_code, p.set_number])).entries()].sort((a, b) => a[1] - b[1]), [sc]);
  const upd = (patch: Partial<Filters>) => { setF((x) => ({ ...x, ...patch })); setShown(25); };
  const toggle = (k: "roles" | "cohorts", v: string) => upd({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });

  return (
    <Card>
      <SectionTitle icon={<Sparkles className="w-4 h-4 text-amber-400" />} title="Player discovery" sub={sc ? `${sc.players.length} players · owner's role showcase, cutoff ${sc.cutoff}. Discovery order only: not ability, team fit or price.` : "Owner's role showcase"} />
      {q.isError && <ErrorBanner error={q.error} />}
      {q.isLoading && <Loading label="Loading player showcase…" />}
      {sc && res && counts && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ranking mode">{VIEWS.map(([v, l, d]) => <button key={v} type="button" title={d} aria-pressed={f.view === v} className={chip(f.view === v)} onClick={() => upd({ view: v })}>{l}</button>)}</div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Roles">{ROLES.map((r) => <button key={r} type="button" aria-pressed={f.roles.includes(r)} className={chip(f.roles.includes(r))} onClick={() => toggle("roles", r)}>{r} <span className="opacity-60 tabular-nums">{counts.roles.get(r) ?? 0}</span></button>)}</div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Categories">
            {COHORTS.map(([c, l]) => <button key={c} type="button" aria-pressed={f.cohorts.includes(c)} className={chip(f.cohorts.includes(c))} onClick={() => toggle("cohorts", c)}>{l} <span className="opacity-60 tabular-nums">{counts.cohorts.get(c) ?? 0}</span></button>)}
            <select aria-label="Set" className={sel} value={f.set} onChange={(e) => upd({ set: e.target.value })}><option value="">All 39 sets</option>{sets.map(([c, n]) => <option key={c} value={c}>{n} · {c}</option>)}</select>
            <input aria-label="Search players" className={sel} placeholder="Search name" value={f.q} onChange={(e) => upd({ q: e.target.value })} />
            {(f.roles.length > 0 || f.cohorts.length > 0 || f.set || f.q) && <button type="button" className="text-[11px] text-amber-600 hover:underline" onClick={() => upd({ roles: [], cohorts: [], set: "", q: "" })}>Clear filters</button>}
          </div>
          <p className="text-[11px] text-slate-500">{res.ranked.length} ranked{res.notInView ? ` · ${res.notInView} not in this mode` : ""} · {res.watchlist.length} on the scouting watchlist. {f.roles.length ? "Ordered by the file's role-specific score (best of the chosen roles)." : "Ordered by the file's overall rank for this mode."}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[720px]">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 text-left"><tr>{["#", "Player", "Roles", "Score", "Form", "Exp.", "Dev.", "Evidence", ""].map((h) => <th key={h} className="py-1.5 pr-2">{h}</th>)}</tr></thead>
              <tbody>{res.ranked.slice(0, shown).map((r, i) => (
                <FragmentRow key={r.p.auction_serial} i={i} r={r} open={open === r.p.auction_serial} toggle={() => setOpen(open === r.p.auction_serial ? null : r.p.auction_serial)} onOpen={onOpen} />
              ))}</tbody>
            </table>
          </div>
          {shown < res.ranked.length && <button type="button" className="text-xs text-amber-600 hover:underline" onClick={() => setShown((s) => s + 50)}>Show more ({res.ranked.length - shown} left)</button>}
          {res.watchlist.length > 0 && (
            <details className="rounded-lg border border-dashed border-slate-300 dark:border-white/15 p-3">
              <summary className="cursor-pointer text-xs font-bold text-slate-900 dark:text-white"><Eye className="inline h-3.5 w-3.5 mr-1" />Scouting watchlist: unassessed ({res.watchlist.length})</summary>
              <p className="mt-1 text-[11px] text-slate-500">Too little evidence for a showcase score. Listed in official order, not ranked and not sorted by price.</p>
              <ul className="mt-2 space-y-1.5">{res.watchlist.map((p) => (
                <li key={p.auction_serial} className="text-xs"><button type="button" onClick={() => onOpen(p.auction_serial)} className="font-semibold text-slate-900 dark:text-white hover:underline">#{p.auction_serial} {p.player}</button> <span className="text-slate-500">{p.set_code} · {p.cohort}</span> <RoleChips roles={p.roles} />{p.scouting_context && <span className="block text-[11px] text-slate-500">{p.scouting_context}</span>}</li>
              ))}</ul>
            </details>
          )}
          <details className="text-[11px] text-slate-600 dark:text-slate-300"><summary className="cursor-pointer font-semibold">How the showcase orders players</summary><p className="mt-1">{sc.purpose}</p><ul className="mt-1 list-disc pl-4 space-y-1">{sc.rules.map((x) => <li key={x}>{x}</li>)}</ul></details>
        </div>
      )}
    </Card>
  );
}

function FragmentRow({ i, r, open, toggle, onOpen }: { i: number; r: ReturnType<typeof rank>["ranked"][number]; open: boolean; toggle: () => void; onOpen: (sr: number) => void }) {
  const p = r.p;
  return (
    <>
      <tr className="border-t border-slate-200 dark:border-white/5 align-top hover:bg-amber-400/5">
        <td className="py-1.5 pr-2 font-bold tabular-nums text-slate-900 dark:text-white">{i + 1}</td>
        <td className="py-1.5 pr-2"><button type="button" onClick={() => onOpen(p.auction_serial)} className="font-semibold text-slate-900 dark:text-white hover:underline text-left">{p.player}</button><div className="text-[10px] text-slate-500">#{p.auction_serial} · {p.set_code} · {p.cohort}{p.age != null ? ` · ${p.age}` : ""}</div></td>
        <td className="py-1.5 pr-2 max-w-[260px]"><RoleChips roles={p.roles} />{r.role && <div className="mt-0.5 text-[10px] text-slate-500">Placed as {r.role} ({roleTier(r.roleStatus ?? "").toLowerCase()})</div>}</td>
        <td className="py-1.5 pr-2 tabular-nums font-bold">{n1(r.score)}</td>
        <td className="py-1.5 pr-2 tabular-nums">{n1(p.form_score)}</td>
        <td className="py-1.5 pr-2 tabular-nums">{n1(p.experience_index)}</td>
        <td className="py-1.5 pr-2 tabular-nums">{n1(p.development_index)}</td>
        <td className="py-1.5 pr-2 text-[11px] text-slate-600 dark:text-slate-300">{p.score_status}</td>
        <td className="py-1.5"><button type="button" aria-expanded={open} aria-label={`Why ${p.player} is here`} onClick={toggle} className="text-slate-500 hover:text-amber-500"><ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></button></td>
      </tr>
      {open && <tr><td /><td colSpan={8} className="pb-3"><ShowcaseDetail p={p} /></td></tr>}
    </>
  );
}

/** Compact showcase block for one player's drawer. */
export function ShowcaseCard({ srNo }: { srNo: number }) {
  const p = useShowcase().data?.players.find((x) => x.auction_serial === srNo);
  if (!p) return null;
  return (
    <section className="rounded-xl border border-slate-200 dark:border-white/10 p-3" aria-label="Role showcase">
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs"><b className="text-slate-900 dark:text-white">Role showcase</b><span className="text-slate-500">{isUnassessed(p) ? "Unassessed · on the scouting watchlist" : `Balanced #${p.display_rank} · form #${p.form_rank ?? "—"} · stalwarts #${p.stalwarts_rank ?? "—"}${p.young_talent_rank ? ` · young talent #${p.young_talent_rank}` : ""}`}</span><span className="text-[10px] text-slate-500">Discovery order only, not price or fit.</span></div>
      <ShowcaseDetail p={p} />
    </section>
  );
}
