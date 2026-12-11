// The owner's role showcase for one player: role tiers, rationale, evidence and sources. Shown inside the Player pool
// dossier and the Nexus player view; the pool table itself orders and filters by it through the registry API.
import { ExternalLink } from "lucide-react";
import { isUnassessed, roleTier, type RoleTier, type ShowcasePlayer } from "@/lib/showcase";
import { useShowcase } from "@/lib/showcase-query";

const TIER: Record<RoleTier, string> = {
  primary: "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  secondary: "border-slate-400/50 text-slate-600 dark:text-slate-300",
  projected: "border-dashed border-violet-400/60 text-violet-600 dark:text-violet-300",
};
const TIER_LABEL: Record<RoleTier, string> = { primary: "Primary", secondary: "Secondary", projected: "Projected" };
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "link"; } };
const n1 = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(1));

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

const VIS: Record<string, string> = { recruitment_discovery: "recruitment discovery", developmental_shortlist: "developmental shortlist", scouting_watchlist: "scouting watchlist" };
/** The owner's manual scouting: each rating and readiness, potential and confidence kept separate. */
function ScoutingLine({ s }: { s: NonNullable<ShowcasePlayer["scouting"]> }) {
  const use = s.hold ? "Held: identity to confirm, so not used in fits or team ranks" : s.usable ? `Used where our record is thin: best rating ${s.best} → fit ${Math.round(s.fit)}` : "Watchlist: orders discovery and team ranks, not team lists";
  return (
    <div className="mt-2 border-t border-slate-200 dark:border-white/10 pt-2 text-xs">
      <div className="flex flex-wrap items-center gap-2"><b className="text-slate-900 dark:text-white">Owner scouting</b><span className="text-slate-500">{VIS[s.visibility] ?? s.visibility} · {s.confidence.replace("_", " ")} confidence · IPL readiness {s.readiness ?? "—"} · potential {s.potential ?? "—"}</span></div>
      <div className="mt-1 flex flex-wrap gap-1.5">{Object.entries(s.ratings).sort((a, b) => b[1] - a[1]).map(([role, v]) => <span key={role} className="rounded border border-dashed border-violet-400/60 px-1.5 py-0.5 text-[11px] text-slate-700 dark:text-slate-300" title="Projected rating, not a demonstrated role">{role} {v}</span>)}</div>
      <p className="mt-1 text-slate-600 dark:text-slate-400">{s.reason}</p>
      {s.resolved ? <p className="mt-1 text-emerald-700 dark:text-emerald-400">Resolved: {s.resolved}</p> : s.conflict && <p className="mt-1 text-amber-700 dark:text-amber-400">Flag: {s.conflict}</p>}
      <p className="mt-1 text-[10px] text-slate-500">{use}. Ratings are projected, never proof of a role; prices ignore them.</p>
    </div>
  );
}

/** Compact showcase block for one player's drawer. */
export function ShowcaseCard({ srNo }: { srNo: number }) {
  const p = useShowcase().data?.players.find((x) => x.auction_serial === srNo);
  if (!p) return null;
  return (
    <section className="rounded-xl border border-slate-200 dark:border-white/10 p-3" aria-label="Role showcase">
      <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs"><b className="text-slate-900 dark:text-white">Role showcase</b><span className="text-slate-500">{isUnassessed(p) ? "Unassessed · on the scouting watchlist" : `Balanced #${p.display_rank} · form #${p.form_rank ?? "—"} · stalwarts #${p.stalwarts_rank ?? "—"}${p.young_talent_rank ? ` · young talent #${p.young_talent_rank}` : ""}`}</span><span className="text-[10px] text-slate-500">Owner-collected evidence: fills role fits where our ball record is thin; never sets prices.</span></div>
      <ShowcaseDetail p={p} />
      {p.scouting && <ScoutingLine s={p.scouting} />}
    </section>
  );
}
