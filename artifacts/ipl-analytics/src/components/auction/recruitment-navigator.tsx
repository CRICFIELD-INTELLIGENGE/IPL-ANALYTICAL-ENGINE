// Recruitment Navigator: every tactical position, franchise-free. Compares capped internationals, uncapped domestic
// players and emerging prospects, flags multi-role options, and says buy early / wait / go uncapped.
// Data from /api/auction-2027/navigator (static fallback /data/auction-navigator.json).
import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Compass, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, X } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { fetchClassification } from "@/lib/auction-classification";
import { ROLE_EMOJI, fetchNavigator } from "@/lib/franchise-rank";
import { BUY_RANK, ledgerBySr, useTargetLedger, type BuyNow } from "@/lib/target-ledger";
import { TeamLists } from "./team-lists";

type Tier = "Capped international" | "Uncapped domestic" | "Emerging prospect";
type Advice = "Buy early" | "Wait for later set" | "Uncapped alternative" | "Selective";
interface NavPlayer { listSrNo: number; name: string; set: string; setNo: number; country: string; overseas: boolean; age: number | null; capped: string; tier: Tier; profile: string; multiRole: boolean; ability: number | null; form: number | null; reliability: string; availability: string; outlook: string; reserveLakh: number; price: { p10: number; p50: number; p90: number; basis: string }; sold: number | null; chasing: string[] }
interface Snap {
  meta: { teams: string[]; nexusVersion: string };
  setPreferences?: { setNo: number; pos: string; cohort: string; srNos: number[]; note?: string }[];
  rules: Record<string, string>;
  players: Record<string, NavPlayer>;
  positions: { id: string; label: string; family: string; credible: number; byTier: { capped: number; uncapped: number; emerging: number }; unscored?: number; candidates: { listSrNo: number; fit: number | null; status?: RoleStatus; evidence: string; reasons: string[]; rank: number; advice: Advice; why: string; laterComparable: number; radar?: string; pedigree?: string | null }[] }[];
}


const BUY_CLS: Record<BuyNow, string> = { "Must Pursue": "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40", "Priority Buy": "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40", "Buy at Value": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40", "Conditional Buy": "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/30", "Wait for Alternatives": "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40", "Preserve Purse": "bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/40", Pass: "bg-slate-500/5 text-slate-500 border-slate-500/20" };
const pct = (x: number) => `${Math.round(x * 100)}%`;
type RoleStatus = "credible" | "depth" | "conditional" | "developmental" | "unassessed";
const STATUS_LABEL: Record<string, string> = { conditional: "listed role · unscored", developmental: "development", unassessed: "watchlist" };
const ADVICE_CLS: Record<Advice, string> = { "Buy early": "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/40", "Wait for later set": "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/40", "Uncapped alternative": "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/40", Selective: "bg-slate-500/10 text-slate-500 dark:text-slate-300 border-slate-400/30" };
const TIER_SHORT: Record<Tier, string> = { "Capped international": "Capped", "Uncapped domestic": "Uncapped", "Emerging prospect": "Prospect" };
const OUTLOOK_CLS: Record<string, string> = { Scheduled: "text-emerald-600 dark:text-emerald-300", "Likely shortlisted": "text-sky-600 dark:text-sky-300", Possible: "text-amber-600 dark:text-amber-300", Unlikely: "text-rose-600 dark:text-rose-300" };
const th = "sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap";

const V10_BOARDS_FOR_POS: Record<string, string[]> = {
  opener: ["open-IND", "open-OS"],
  top: ["three-IND", "three-OS"],
  middle: ["middle-IND", "middle-OS"],
  finisher: ["finish-IND", "finish-OS"],
  "pace-pp": ["pp-IND", "pp-OS"],
  "pace-mid": ["midpace-IND", "midpace-OS"],
  "pace-death": ["death-IND", "death-OS"],
  "left-pace": ["pp-IND", "pp-OS", "death-IND", "death-OS"],
  wrist: ["spin-IND", "spin-OS"],
  off: ["spin-IND", "spin-OS"],
  "left-spin": ["spin-IND", "spin-OS"],
  "pace-ar": ["pbat-IND", "pbat-OS", "pbowl-IND", "pbowl-OS"],
  "spin-ar": ["sbat-IND", "sbat-OS", "sbowl-IND", "sbowl-OS"],
};

export default function RecruitmentNavigator({ open, team, focus, onClearFocus }: { open: (id: number) => void; team: string; focus?: { id: string; pos?: string } | null; onClearFocus?: () => void }) {
  const q = useQuery({ queryKey: ["auction-navigator"], queryFn: () => fetchNavigator<Snap>(), staleTime: 5 * 60_000 });
  const classQ = useQuery({ queryKey: ["auction-classification"], queryFn: fetchClassification, staleTime: 5 * 60_000 });
  const [pos, setPos] = useState(focus?.pos ?? "opener");
  useEffect(() => { if (focus?.pos) setPos(focus.pos); }, [focus?.pos]);
  const [rolesOpen, setRolesOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [avail, setAvail] = useState<"" | "available" | "unavailable">("");
  const [sortBy, setSortBy] = useState<"default" | "price_asc" | "price_desc" | "form" | "ability">("default");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [tier, setTier] = useState("");
  const [nat, setNat] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minForm, setMinForm] = useState("");
  const [set, setSet] = useState("");
  const [advice, setAdvice] = useState("");
  // Off by default: the headline counts every credible fit, so the table shows them all; ticking it keeps the team's Plan A/B targets.
  const [onlyTeam, setOnlyTeam] = useState(false);
  const ledgerQ = useTargetLedger();
  const lsr = useMemo(() => ledgerBySr(ledgerQ.data), [ledgerQ.data]);
  // The selected team's place for each player in its open roles at this position (ledger = the plan engine's order).
  // The selected team's Buy Now call per player (best across its roles at this position): its own call, apart from rank.
  const teamBuy = useMemo(() => {
    const m = new Map<number, BuyNow>();
    for (const r of ledgerQ.data?.roles ?? []) if (team && r.team === team && r.pos === pos) for (const e of r.list) if (e.buyNow && BUY_RANK[e.buyNow] > (m.has(e.srNo) ? BUY_RANK[m.get(e.srNo)!] : -1)) m.set(e.srNo, e.buyNow);
    return m;
  }, [ledgerQ.data, team, pos]);
  const teamOrder = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of ledgerQ.data?.roles ?? []) if (team && r.team === team && r.pos === pos) for (const e of r.list) m.set(e.srNo, Math.min(m.get(e.srNo) ?? Infinity, e.rank));
    return m;
  }, [ledgerQ.data, team, pos]);
  // The engine's own position for a role opened from Auction Strategy (one shared mapping), over the link's guess.
  useEffect(() => { const r = focus?.id ? ledgerQ.data?.roles.find((x) => x.roleId === focus.id) : undefined; if (r?.pos) setPos(r.pos); }, [focus?.id, ledgerQ.data]);
  const [expanded, setExpanded] = useState<number | null>(null);

  const position = q.data?.positions.find((p) => p.id === pos);
  const sets = useMemo(() => [...new Map(Object.values(q.data?.players ?? {}).map((p) => [p.setNo, p.set])).entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c), [q.data]);
  const keep = useMemo(() => (c: Snap["positions"][number]["candidates"][number]) => {
    const p = q.data!.players[c.listSrNo];
    const s = search.trim().toLowerCase();
    const isUnavail = p.outlook === "Withdrawn" || p.availability === "withdrawn" || p.availability === "unavailable";
    // Show all candidates for the position every time (no fit-depth hiding).
    return (!s || p.name.toLowerCase().includes(s) || p.set.toLowerCase().includes(s))
      && (!avail || (avail === "available" ? !isUnavail : isUnavail))
      && (!team || !onlyTeam || teamOrder.has(c.listSrNo)) && (!tier || p.tier === tier) && (!nat || (nat === "OS") === p.overseas)
      && (!maxPrice || p.price.p50 <= Number(maxPrice)) && (!minForm || (p.form ?? -1) >= Number(minForm)) && (!set || p.set === set) && (!advice || c.advice === advice);
  }, [q.data, search, avail, team, onlyTeam, tier, nat, maxPrice, minForm, set, advice, teamOrder]);
  const v10RankForPos = useMemo(() => {
    const m = new Map<number, { rank: number; nat: "IND" | "OS"; label: string }>();
    const keys = V10_BOARDS_FOR_POS[pos] ?? [];
    for (const b of classQ.data?.v10Boards ?? []) {
      if (!keys.includes(b.key)) continue;
      for (const e of b.entries) {
        const prev = m.get(e.lot);
        if (!prev || e.rank < prev.rank) {
          m.set(e.lot, { rank: e.rank, nat: b.nationality, label: b.role });
        }
      }
    }
    return m;
  }, [classQ.data, pos]);

  // Franchise mode: the team's own list order for this position (Plan A, B, C, then the rest of its ladder), then V10 approved rank,
  // then everyone else in the universal order. A selected set puts the owner's within-set order first.
  const rows = useMemo(() => {
    const setNo = set ? q.data?.players[(position?.candidates ?? []).find((c) => q.data!.players[c.listSrNo]?.set === set)?.listSrNo ?? -1]?.setNo : undefined;
    const inSet = new Map((q.data?.setPreferences ?? []).filter((w) => w.setNo === setNo && w.pos === pos).flatMap((w) => w.srNos).map((sr, i) => [sr, i] as const));
    // Team-priority mode answers "whom do we go for now": Buy Now first, then the team's preference order.
    const buy = (sr: number) => (onlyTeam && teamBuy.has(sr) ? -BUY_RANK[teamBuy.get(sr)!] : 0);
    const v10 = (sr: number) => v10RankForPos.get(sr)?.rank ?? Infinity;
    const key = (sr: number) => [inSet.get(sr) ?? Infinity, buy(sr), onlyTeam ? (teamOrder.get(sr) ?? Infinity) : v10(sr), v10(sr), teamOrder.get(sr) ?? Infinity];
    return (position?.candidates ?? []).filter(keep).map((c, i) => ({ c, i, k: key(c.listSrNo) }))
      .sort((a, b) => {
        if (sortBy === "price_asc") return q.data!.players[a.c.listSrNo].price.p50 - q.data!.players[b.c.listSrNo].price.p50;
        if (sortBy === "price_desc") return q.data!.players[b.c.listSrNo].price.p50 - q.data!.players[a.c.listSrNo].price.p50;
        if (sortBy === "form") return (q.data!.players[b.c.listSrNo].form ?? -1) - (q.data!.players[a.c.listSrNo].form ?? -1);
        if (sortBy === "ability") return (q.data!.players[b.c.listSrNo].ability ?? -1) - (q.data!.players[a.c.listSrNo].ability ?? -1);
        return a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2] || a.k[3] - b.k[3] || a.k[4] - b.k[4] || a.i - b.i;
      }).map((x) => x.c);
  }, [position, keep, set, pos, q.data, teamOrder, teamBuy, onlyTeam, v10RankForPos, sortBy]);
  // A team role opened from Auction Strategy fills this same table, in that team's list order.
  // A role opened from Auction Strategy belongs to one franchise: never show it once another team is selected.
  const focusRole = focus?.id && (!focus.pos || focus.pos === pos) ? ledgerQ.data?.roles.find((r) => r.roleId === focus.id && (!team || r.team === team)) : undefined;
  const bestBySr = useMemo(() => {
    const m = new Map<number, Snap["positions"][number]["candidates"][number]>();
    for (const x of q.data?.positions ?? []) for (const c of x.candidates) if ((m.get(c.listSrNo)?.fit ?? -1) < (c.fit ?? -1)) m.set(c.listSrNo, c);
    return m;
  }, [q.data]);
  // Count per position inside the current filters, so the side list matches what the table will show.
  const counts = useMemo(() => new Map((q.data?.positions ?? []).map((p) => [p.id, p.candidates.filter(keep).length])), [q.data, keep]);

  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading recruitment navigator…" />;
  const d = q.data;
  return (
    <Card>
      <SectionTitle icon={<Compass className="w-4 h-4 text-amber-400" />} title="Recruitment navigator" sub="Every tactical position, whoever needs it: capped, uncapped and prospect options, and when to buy" />
      <div className={`mt-3 grid gap-3 ${rolesOpen ? "lg:grid-cols-[230px_1fr]" : ""}`}>
        {rolesOpen && <nav aria-label="Positions" className="flex flex-row flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
          <button type="button" onClick={() => setRolesOpen(false)} className="hidden lg:inline-flex mb-1 items-center gap-1.5 self-start rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"><PanelLeftClose className="w-3.5 h-3.5" /> Hide roles</button>
          {d.positions.map((p) => (
            <button key={p.id} onClick={() => { setPos(p.id); setExpanded(null); }} aria-pressed={pos === p.id}
              className={`shrink-0 whitespace-nowrap min-h-[40px] flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${pos === p.id ? "border-amber-400 bg-amber-400/10 font-bold text-slate-900 dark:text-white" : "border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-amber-400/50"}`}>
              <span><span aria-hidden="true" className="mr-1.5">{ROLE_EMOJI[p.id] ?? "•"}</span>{p.label}</span>
              <span className="text-[10px] tabular-nums text-slate-500" title={`${counts.get(p.id) ?? 0} players match the current filters (scored and unscored)`}>{counts.get(p.id) ?? 0}</span>
            </button>
          ))}
        </nav>}
        <div className="min-w-0">
          {!rolesOpen && <button type="button" onClick={() => setRolesOpen(true)} className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-white/10"><PanelLeftOpen className="w-3.5 h-3.5" /> Show roles · {ROLE_EMOJI[pos] ?? ""} {position?.label}</button>}
          {position && <p className="text-xs text-slate-600 dark:text-slate-300"><b className="text-slate-900 dark:text-white">{ROLE_EMOJI[position.id] ?? ""} {position.label}:</b> {position.credible} credible fits · {position.byTier.capped} capped internationals · {position.byTier.uncapped} uncapped domestic · {position.byTier.emerging} emerging prospects{position.credible < 5 ? " · thin market" : ""}</p>}
          {focusRole && (
            <p className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/5 px-3 py-2 text-xs" aria-label={`${focusRole.team} ${focusRole.role}`}>
              <TeamLogo team={focusRole.team} size="w-4 h-4" />
              <b className="text-sm text-slate-900 dark:text-white">{focusRole.team} · {focusRole.role}</b>
              <span className="text-slate-500">{focusRole.priority} · {focusRole.list.length} players in {focusRole.team}'s list order · the filters apply to positions only</span>
              {onClearFocus && <button type="button" onClick={onClearFocus} aria-label="Close this role" className="ml-auto rounded p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"><X className="w-4 h-4" /></button>}
            </p>
          )}
          {/* Search + Mobile Filter Toggle + Quick Chips */}
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex-1 min-w-[180px] flex items-center gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] px-2.5 min-h-[40px]">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search player or set…" aria-label="Search players" className="w-full bg-transparent outline-none text-xs text-slate-900 dark:text-white min-w-0" />
              </label>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-expanded={mobileFiltersOpen}
                className="md:hidden min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                Filters
              </button>
            </div>
            {(tier || nat || maxPrice || minForm || set || advice || avail || onlyTeam) && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {nat && <button type="button" onClick={() => setNat("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">{nat === "OS" ? "Overseas" : "Indian"} <X className="w-3 h-3" /></button>}
                {tier && <button type="button" onClick={() => setTier("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">{TIER_SHORT[tier as Tier] ?? tier} <X className="w-3 h-3" /></button>}
                {avail && <button type="button" onClick={() => setAvail("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">{avail} <X className="w-3 h-3" /></button>}
                {set && <button type="button" onClick={() => setSet("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">Set: {set} <X className="w-3 h-3" /></button>}
                {maxPrice && <button type="button" onClick={() => setMaxPrice("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">≤{cr(Number(maxPrice))} <X className="w-3 h-3" /></button>}
                {minForm && <button type="button" onClick={() => setMinForm("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">Form {minForm}+ <X className="w-3 h-3" /></button>}
                {advice && <button type="button" onClick={() => setAdvice("")} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">{advice} <X className="w-3 h-3" /></button>}
                {onlyTeam && <button type="button" onClick={() => setOnlyTeam(false)} className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">{team} only <X className="w-3 h-3" /></button>}
              </div>
            )}
          </div>
          <div className={`mt-2 ${mobileFiltersOpen ? "flex" : "hidden md:flex"} flex-wrap items-end gap-3`}>
            <Select label="Experience" value={tier} onChange={setTier} options={[{ value: "", label: "All" }, { value: "Capped international", label: "Capped international" }, { value: "Uncapped domestic", label: "Uncapped domestic" }, { value: "Emerging prospect", label: "Emerging prospect" }]} />
            <Select label="Nationality" value={nat} onChange={setNat} options={[{ value: "", label: "All" }, { value: "IND", label: "Indian" }, { value: "OS", label: "Overseas" }]} />
            <Select label="Availability" value={avail} onChange={(v) => setAvail(v as "" | "available" | "unavailable")} options={[{ value: "", label: "All" }, { value: "available", label: "Available" }, { value: "unavailable", label: "Withdrawn / Unavail" }]} />
            <Select label="Sort" value={sortBy} onChange={(v) => setSortBy(v as typeof sortBy)} options={[{ value: "default", label: "Role Rank" }, { value: "price_asc", label: "Price: Low → High" }, { value: "price_desc", label: "Price: High → Low" }, { value: "form", label: "Form" }, { value: "ability", label: "Ability" }]} />
            <Select label="Max price" value={maxPrice} onChange={setMaxPrice} options={[{ value: "", label: "Any" }, { value: "50", label: "₹50 L" }, { value: "100", label: "₹1 Cr" }, { value: "200", label: "₹2 Cr" }, { value: "500", label: "₹5 Cr" }]} />
            <Select label="Min form" value={minForm} onChange={setMinForm} options={[{ value: "", label: "Any" }, { value: "50", label: "50+" }, { value: "70", label: "70+" }, { value: "85", label: "85+" }]} />
            <Select label="Set" value={set} onChange={setSet} options={[{ value: "", label: "All" }, ...sets.map((s) => ({ value: s, label: s }))]} />
            <Select label="Advice" value={advice} onChange={setAdvice} options={[{ value: "", label: "All" }, ...(["Buy early", "Wait for later set", "Uncapped alternative", "Selective"] as const).map((a) => ({ value: a, label: a }))]} />
            {team && <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-300 min-h-[36px]"><input type="checkbox" checked={onlyTeam} onChange={(e) => setOnlyTeam(e.target.checked)} /> Only {team}'s list for this role</label>}
            <span className="text-[11px] text-slate-500">{rows.length} of {position?.candidates.length ?? 0} players{position?.unscored ? ` (${position.unscored} unscored, from the owner's showcase, listed after the scored ones)` : ""}{team && onlyTeam ? ` · ${team}'s list, in its plan order` : ""}</span>
          </div>

          {/* Mobile compact player cards (< 768px) */}
          <div className="mt-3 space-y-2 md:hidden">
            {!focusRole && rows.map((c, idx) => {
              const p = d.players[c.listSrNo];
              const isOpen = expanded === c.listSrNo;
              const buyTag = teamBuy.get(c.listSrNo);
              return (
                <div key={c.listSrNo} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : c.listSrNo)}
                    aria-expanded={isOpen}
                    className="w-full flex items-start gap-2.5 text-left"
                  >
                    <PlayerAvatar pool="auction-2027" name={p.name} auctionLot={p.listSrNo} className="w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-slate-200 dark:bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white truncate">#{idx + 1} {p.name}</span>
                        <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">{cr(p.price.p50)}</span>
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {p.overseas ? p.country : "IND"} · #{p.listSrNo} {p.set} · {TIER_SHORT[p.tier]}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {c.fit != null && <span className="rounded border border-slate-200 dark:border-white/15 px-1.5 py-px text-[10px] font-bold">Fit {c.fit}</span>}
                        <span className={`rounded border px-1.5 py-px text-[10px] font-semibold ${buyTag ? BUY_CLS[buyTag] : ADVICE_CLS[c.advice]}`}>{buyTag ?? c.advice}</span>
                        <span className={`text-[10px] ${OUTLOOK_CLS[p.outlook] ?? "text-slate-500"}`}>{p.outlook}</span>
                      </div>
                    </div>
                  </button>
                  {isOpen && (
                    <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <div><b>Base → Est:</b> {cr(p.reserveLakh)} → {cr(p.price.p10)}–{cr(p.price.p90)} · Ability {p.ability ?? "—"} · Form {p.form ?? "—"}</div>
                      <div><b>{c.advice}:</b> {c.why}</div>
                      {c.reasons.length > 0 && <div><b>Fit:</b> {c.reasons.join(" · ")}</div>}
                      {c.pedigree && <div><b>IPL pedigree:</b> {c.pedigree}</div>}
                      <button type="button" onClick={() => open(c.listSrNo)} className="min-h-[36px] inline-flex items-center font-semibold text-amber-500 hover:underline">
                        Price range and likely buyers →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
            <table className="w-full min-w-[980px] text-xs tabular-nums">
              <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                <tr><th className={th}>#</th><th className={th}>Player</th><th className={th}>Set</th><th className={th}>Experience</th><th className={th}>Fit</th><th className={th} title="Pool percentile, last 3 seasons">Ability</th><th className={th} title="Pool percentile, last 12 months">Form</th><th className={th}>Price if sold</th><th className={th}>Advice</th><th className={th} title="His place on each team's list for this kind of role (A/B/C = first, second, third choice; list = good fit lower down; maybe = outside option) and the share of simulated auctions that team buys him">On team lists</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {focusRole?.list.map((x) => {
                  const p = d.players[x.srNo], l = lsr.get(x.srNo), c = bestBySr.get(x.srNo);
                  return (
                    <tr key={x.srNo} className="align-top hover:bg-amber-400/5">
                      <td className="px-2 py-1.5 whitespace-nowrap text-slate-500">{x.rank}{x.band.startsWith("Plan") && <span className="ml-1 rounded border border-amber-400/50 px-1 text-[9px] font-bold text-amber-500">{x.band}</span>}</td>
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <button type="button" onClick={() => open(x.srNo)} className="font-semibold text-slate-900 dark:text-white hover:text-amber-500">{p?.name ?? l?.name ?? `#${x.srNo}`}</button>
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
                {!focusRole && rows.map((c, idx) => {
                  const p = d.players[c.listSrNo], isOpen = expanded === c.listSrNo;
                  return (
                    <Fragment key={c.listSrNo}>
                      <tr className="cursor-pointer align-top hover:bg-amber-400/5" onClick={() => setExpanded(isOpen ? null : c.listSrNo)} aria-expanded={isOpen}>
                        <td className="px-2 py-1.5 whitespace-nowrap text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">{isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{p.name}</span>
                          <span className="ml-1 text-[10px] text-slate-500">{p.overseas ? p.country : "IND"}{p.age != null ? ` · ${p.age}` : ""}</span>
                          {p.multiRole && <span className="ml-1 rounded border border-violet-500/40 px-1 text-[9px] text-violet-500 dark:text-violet-300">multi-role</span>}
                        </td>
                        <td className="px-2 py-1.5 text-slate-500 whitespace-nowrap">{p.set}<div className={`text-[10px] ${OUTLOOK_CLS[p.outlook] ?? ""}`}>{p.outlook}{lsr.get(c.listSrNo)?.presentation ? <span title={`Simulated, not calibrated: presented ${pct(lsr.get(c.listSrNo)!.presentation!.presented)} · sold if presented ${lsr.get(c.listSrNo)!.presentation!.soldIfPresented == null ? "—" : pct(lsr.get(c.listSrNo)!.presentation!.soldIfPresented!)} · not presented ${pct(lsr.get(c.listSrNo)!.presentation!.notPresented)}`}> · called {pct(lsr.get(c.listSrNo)!.presentation!.presented)}</span> : null}</div></td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{TIER_SHORT[p.tier]}</td>
                        <td className="px-2 py-1.5 font-bold">{c.radar && <span title="Recruitment Radar for this role: S marquee, A+ first choice, A premium alternative, B+ value, B depth, T development" className="mr-1 rounded border border-amber-500/40 px-1 text-[9px] font-semibold text-amber-600 dark:text-amber-300">{c.radar}</span>}{c.fit ?? <span title={c.why} className="font-normal text-[10px] text-violet-600 dark:text-violet-300">{STATUS_LABEL[c.status ?? ""] ?? "unscored"}</span>}{c.fit != null && c.evidence !== "record" && <span className="font-normal text-[10px] text-slate-500"> {c.evidence === "owner" ? "owner evidence" : "profile"}</span>}</td>
                        <td className="px-2 py-1.5">{p.ability ?? "—"}</td>
                        <td className="px-2 py-1.5">{p.form ?? "—"}</td>
                        <td className="px-2 py-1.5 whitespace-nowrap">{cr(p.price.p50)}<span className="text-[10px] text-slate-500"> {cr(p.price.p10)}–{cr(p.price.p90)}</span></td>
                        <td className="px-2 py-1.5">{teamBuy.has(c.listSrNo)
                          ? <span title={`${team} buy now (its call at this opportunity; his rank is unchanged). League view: ${c.advice}`} className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${BUY_CLS[teamBuy.get(c.listSrNo)!]}`}>{teamBuy.get(c.listSrNo)}</span>
                          : <span title={c.why} className={`whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ADVICE_CLS[c.advice]}`}>{c.advice}</span>}</td>
                        <td className="px-2 py-1.5"><TeamLists teams={lsr.get(c.listSrNo)?.teams ?? []} max={4} /></td>
                      </tr>
                      {isOpen && (
                        <tr><td colSpan={10} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <p><b className="text-slate-900 dark:text-white">{c.advice}:</b> {c.why}</p>
                          {c.reasons.length > 0 && <p className="mt-1"><b>Fit:</b> {c.reasons.join(" · ")}</p>}
                          {c.pedigree && <p className="mt-1"><b>IPL pedigree:</b> {c.pedigree}</p>}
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
