import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Copy, FilePlus2, HelpCircle, Lock, Plus, RotateCcw, Save, Trash2, X, XCircle } from "lucide-react";
import { errorText } from "@/lib/discovery-api";
import { formatPurse, roleLabel } from "@/lib/retention-official-api";
import { crore, fetchCandidates, type ScoutRow, type Team } from "@/lib/scout-lab-3";
import { checks, composition, isActive, purchaseError, spent, squadOf, type Check, type CheckStatus, type ScenarioV2 } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, btnHi, h3, panel, sel, Title } from "./hq-shared";
import { toPurchase } from "./tab-recruitment";
import { SquadFieldingProjection } from "@/components/fielding/fielding-widgets";
import { getSupabase, supabaseConfigured } from "@/lib/supabase";
import { saveFeature } from "@/lib/feature-saves";
import { LeagueStrength } from "./league-strength";

const STATUS_ICON: Record<CheckStatus, ReactNode> = {
  Valid: <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-label="Valid" />, Warning: <AlertTriangle className="h-4 w-4 text-amber-300" aria-label="Warning" />,
  Invalid: <XCircle className="h-4 w-4 text-rose-400" aria-label="Invalid" />, "Not assessable": <HelpCircle className="h-4 w-4 text-white/45" aria-label="Not assessable" />,
};
const PHASES = [["pp", "PP"], ["middle", "Mid"], ["death", "Death"]] as const;
const BOWLS = ["pace", "spin", "bowler", "all-rounder"];
const PAGE = 30;

export default function BuilderTab({ team, official, scenarios, mobile, intelData, tacticalDna }: TabProps) {
  const s = scenarios.active;
  const ctx = useMemo(() => ({ officialActive: official?.players.filter(isActive) ?? [], purseLakh: official?.purse.valueLakh ?? null }), [official]);
  const pool = useQuery({ queryKey: ["scout3-pool", team], queryFn: () => fetchCandidates(team as Team, { sort: "ffi", pageSize: 300 }), staleTime: 300_000, retry: 1 });
  const sq = squadOf(s, ctx);
  const left = ctx.purseLakh == null ? null : ctx.purseLakh - spent(s);
  const result = checks(s, ctx);
  const [sheet, setSheet] = useState(false);
  const [compareId, setCompareId] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const stale = s.snapshotVersion && scenarios.snapshot && s.snapshotVersion !== scenarios.snapshot;
  const set = (fn: (x: ScenarioV2) => ScenarioV2) => scenarios.update(fn);

  const share = async () => {
    const lines = [`${s.name} (${team}, CricField simulation)`, `Spend ${crore(spent(s))}${left != null ? `, ${crore(left)} left` : ""}`, ...s.purchases.map((p) => `+ ${p.name} ${crore(p.priceLakh)}`), s.xi.length ? `XI: ${s.xi.map((id) => sq.members.find((m) => m.id === id)?.name ?? "?").join(", ")}` : ""].filter(Boolean);
    try { await navigator.clipboard.writeText(lines.join("\n")); setNote("Summary copied to the clipboard."); } catch { setNote("Clipboard unavailable."); }
  };
  const save = async () => {
    if (!supabaseConfigured) { setNote("Accounts are unavailable right now, so squads cannot be saved."); return; }
    const { data } = await getSupabase().auth.getUser().catch(() => ({ data: { user: null } }));
    if (!data.user) { setNote("signin"); return; }
    if (!scenarios.save()) { setNote("Could not save: browser storage is unavailable."); return; }
    try { await saveFeature("squad"); setNote("Saved to your account."); }
    catch (e) { setNote(`Saved on this device only. ${e instanceof Error ? e.message : "Account save failed."}`); }
  };

  const poolPanel = <PoolPanel team={team} rows={pool.data?.rows} error={pool.isError ? errorText(pool.error) : null} s={s} ctx={ctx} set={set} />;
  return (
    <div className={`space-y-4 ${mobile ? "pb-20" : ""}`}>
      <section className={`${panel} space-y-2`} aria-label="Scenario">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-violet-400/50 bg-violet-500/15 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-violet-200">Simulation mode</span>
          <input aria-label="Scenario name" value={s.name} onChange={(e) => set((x) => ({ ...x, name: e.target.value.slice(0, 60) }))} className={`${sel} w-44 font-bold`} />
          {scenarios.list.length > 0 && (
            <select aria-label="Load scenario" className={sel} value={scenarios.list.some((x) => x.id === s.id) ? s.id : ""} onChange={(e) => scenarios.select(e.target.value)}>
              <option value="" disabled>Load…</option>{scenarios.list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          <button type="button" className={btnHi} onClick={save}><Save className="h-3.5 w-3.5" />Save{scenarios.dirty ? " *" : ""}</button>
          <button type="button" className={btn} onClick={scenarios.create}><FilePlus2 className="h-3.5 w-3.5" />New</button>
          <button type="button" className={btn} onClick={scenarios.duplicate}><Copy className="h-3.5 w-3.5" />Duplicate</button>
          <button type="button" className={btn} onClick={() => { if (confirm("Clear purchases and XI in this scenario?")) scenarios.reset(); }}><RotateCcw className="h-3.5 w-3.5" />Reset</button>
          {scenarios.list.some((x) => x.id === s.id) && <button type="button" className={btn} onClick={() => { if (confirm(`Delete "${s.name}" from this device?`)) scenarios.remove(); }}><Trash2 className="h-3.5 w-3.5" />Delete</button>}
          <button type="button" className={btn} onClick={share}>Share</button>
          <select aria-label="Compare with" className={sel} value={compareId} onChange={(e) => setCompareId(e.target.value)}>
            <option value="">Compare…</option>{scenarios.list.filter((x) => x.id !== s.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
        {note && <p role="status" className="text-[11px] text-white/65">{note === "signin" ? <>Sign in to save squads to your account. <Link href="/account" className="font-bold text-[var(--team-accent)] underline">Sign in or create an account</Link> · your draft stays in this browser meanwhile.</> : note}</p>}
        {stale && (
          <p role="alert" className="text-[12px] text-amber-300">The official squad has changed since this scenario was made. Check purchases and the XI, then{" "}
            <button type="button" className="underline" onClick={() => set((x) => ({ ...x, snapshotVersion: scenarios.snapshot }))}>mark it current</button>.</p>
        )}
      </section>

      {intelData?.team?.preferredXI && (
        <section className={panel} aria-label="Canonical preferred XI baseline">
          <Title right={<span className="text-[11px] text-white/55">{intelData.team.preferredXI.filter((x) => !x.vacant).length}/11 filled · {intelData.team.preferredXI.filter((x) => x.vacant).length} XI vacancies</span>}>
            CricField Preferred XI Baseline ({team})
          </Title>
          <ol className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4 text-[11px]">
            {intelData.team.preferredXI.map((slot) => (
              <li
                key={slot.pos}
                className={`truncate rounded-md border px-2 py-1 ${slot.vacant ? "border-dashed border-amber-400/50 bg-amber-500/[0.06] text-amber-200" : "border-white/10 bg-black/20 text-white/85"}`}
              >
                <span className="mr-1 font-mono text-white/40">{slot.pos}.</span>
                {slot.player} {slot.overseas && !slot.vacant ? "✈" : ""}
              </li>
            ))}
          </ol>
        </section>
      )}

      <SquadFieldingProjection team={team} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,0.85fr)]">
        {!mobile && poolPanel}
        <SquadPanel team={team} s={s} ctx={ctx} set={set} poolRows={pool.data?.rows} />
        <section className={`${panel} space-y-3`} aria-label="Constraints">
          <h3 className={h3}>Rule checks</h3>
          <ul className="space-y-1.5">{result.map((c) => <CheckRow key={c.label} c={c} />)}</ul>
          <Balance before={ctx.officialActive.map((p) => ({ group: p.group, overseas: p.overseas === true }))} after={sq.members} />
          <Targets team={team} s={s} rows={pool.data?.rows} />
        </section>
      </div>

      {compareId && <Compare a={s} b={scenarios.list.find((x) => x.id === compareId)} ctx={ctx} onClose={() => setCompareId("")} />}

      {mobile && (
        <>
          <div className="fixed inset-x-0 bottom-[calc(var(--m-tabs,56px)+var(--m-safe-b,0px)+var(--m-tabs-bump,24px))] z-40 flex items-center gap-3 border-t border-white/15 bg-[#0a1629]/95 px-4 py-2.5 backdrop-blur">
            <span className="flex-1 text-[12px]"><strong className="tabular-nums">{left == null ? "—" : crore(left)}</strong> left · {sq.total}/25 · {sq.overseas}/8 OS</span>
            <button type="button" className={btnHi} onClick={() => setSheet(true)}><Plus className="h-3.5 w-3.5" />Add players</button>
          </div>
          {sheet && (
            <div className="fixed inset-0 z-[1000] flex items-end bg-black/60" onClick={() => setSheet(false)}>
              <div role="dialog" aria-modal="true" aria-label="Auction pool" className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-[#071026] p-3" onClick={(e) => e.stopPropagation()}>
                <div className="mb-2 flex justify-end"><button type="button" onClick={() => setSheet(false)} aria-label="Close"><X className="h-5 w-5" /></button></div>
                {poolPanel}
              </div>
            </div>
          )}
        </>
      )}

<<<<<<< HEAD
      {(intelData?.team?.mandates?.length || tacticalDna?.counterstrategy?.oppositionMatrix?.length) && (
        <section className={panel} aria-label="Remaining weaknesses and opposition assessment">
          <Title>Remaining Weaknesses &amp; Opposition-Specific Assessment</Title>
          <div className="mt-3 grid gap-4 lg:grid-cols-2 text-xs">
=======
      <LeagueStrength team={team} buys={s.purchases.map((p) => p.name)} without={(official?.players ?? []).filter((p) => s.removedOfficialIds.includes(p.id)).map((p) => p.name)} />

      {!!intelData?.team?.mandates?.length && (
        <section className={panel} aria-label="Remaining weaknesses and opposition assessment">
          <Title>Remaining priorities</Title>
          <div className="mt-3 grid gap-4 text-xs">
>>>>>>> origin/main
            <div className="rounded-xl border border-[#1d3456] bg-[#071222]/80 p-3">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
                Remaining Priority Mandates ({intelData?.team?.mandates.filter((m) => m.priority === "P0" || m.priority === "P1").length ?? 0} P0/P1)
              </h4>
              <ul className="mt-2 space-y-1.5">
                {(intelData?.team?.mandates ?? []).slice(0, 4).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 rounded border border-white/10 bg-black/25 px-2.5 py-1.5">
                    <span className="truncate text-white/85">
                      <span className="mr-1.5 font-mono text-[10px] font-bold text-rose-300">{m.priority}</span>
                      {m.role} ({m.nationality})
                    </span>
                    <span className="shrink-0 text-[10px] text-white/55">{m.gapType}</span>
                  </li>
                ))}
              </ul>
            </div>
<<<<<<< HEAD
            <div className="rounded-xl border border-[#1d3456] bg-[#071222]/80 p-3">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                Simulated XI vs IPL Rivals
              </h4>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                {(tacticalDna?.counterstrategy?.oppositionMatrix ?? []).slice(0, 6).map((o) => (
                  <div key={o.opponent} className="rounded border border-white/10 bg-black/25 p-2">
                    <div className="flex items-center justify-between">
                      <strong className="text-white">vs {o.opponent}</strong>
                      <span className={`text-[10px] font-bold ${o.risk === "High" ? "text-rose-300" : o.risk === "Medium" ? "text-amber-300" : "text-emerald-300"}`}>
                        {o.risk}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-white/60">{o.batMatchup}</p>
                  </div>
                ))}
              </div>
            </div>
=======
>>>>>>> origin/main
          </div>
        </section>
      )}

<<<<<<< HEAD
      <AuctionDigitalTwin team={team} defaultTab="resilience" focused />
=======
>>>>>>> origin/main
    </div>
  );
}

type Ctx = { officialActive: NonNullable<TabProps["official"]>["players"]; purseLakh: number | null };

function PoolPanel({ team, rows, error, s, ctx, set }: { team: string; rows?: ScoutRow[]; error: string | null; s: ScenarioV2; ctx: Ctx; set: (fn: (x: ScenarioV2) => ScenarioV2) => void }) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [origin, setOrigin] = useState("");
  const [setCode, setSetCode] = useState("");
  const [afford, setAfford] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [pricing, setPricing] = useState<{ sr: number; value: string; err: string | null } | null>(null);
  useEffect(() => setLimit(PAGE), [q, role, origin, setCode, afford]);
  const left = ctx.purseLakh == null ? Infinity : ctx.purseLakh - spent(s);
  const owned = new Set(s.purchases.map((p) => p.listSrNo));
  const sets = useMemo(() => [...new Set(rows?.map((r) => r.setCode) ?? [])], [rows]);
  const list = (rows ?? []).filter((r) => !owned.has(r.listSrNo))
    .filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((r) => !role || r.role === role).filter((r) => !origin || (origin === "overseas") === r.overseas)
    .filter((r) => !setCode || r.setCode === setCode).filter((r) => !afford || r.price.reserveLakh <= left);
  const confirm = (r: ScoutRow) => {
    const price = Math.round(Number(pricing?.value) * 100);
    const lot = toPurchase({ ...r, reserveLakh: r.price.reserveLakh });
    const err = purchaseError(s, ctx, lot, price);
    if (err) { setPricing((p) => p && { ...p, err }); return; }
    set((x) => ({ ...x, purchases: [...x.purchases, { ...lot, priceLakh: price }] }));
    setPricing(null);
  };
  return (
    <section className={`${panel} space-y-2`} aria-label="Auction pool">
      <Title right={<span className="text-[10px] text-white/50">{rows ? `${list.length} of ${rows.length}` : ""}</span>}>Auction pool</Title>
      <div className="flex flex-wrap gap-1.5">
        <input aria-label="Search the auction list" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className={`${sel} w-32`} />
        <select aria-label="Role" className={sel} value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option><option value="BAT">Batters</option><option value="WK">Keepers</option><option value="AR">All-rounders</option><option value="BOWL">Bowlers</option></select>
        <select aria-label="Origin" className={sel} value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="">All</option><option value="indian">Indian</option><option value="overseas">Overseas</option></select>
        <select aria-label="Set" className={sel} value={setCode} onChange={(e) => setSetCode(e.target.value)}><option value="">All sets</option>{sets.map((x) => <option key={x}>{x}</option>)}</select>
        <label className="flex items-center gap-1 text-[11px] text-white/70"><input type="checkbox" checked={afford} onChange={(e) => setAfford(e.target.checked)} />Affordable</label>
      </div>
      {error && <p role="alert" className="text-[12px] text-amber-300">The auction list is unavailable: {error}</p>}
      {!rows && !error && <p className="text-[12px] text-white/55">Loading the official auction list…</p>}
      <ul className="max-h-[560px] space-y-1 overflow-y-auto pr-1">
        {list.slice(0, limit).map((r) => (
          <li key={r.listSrNo} className="rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-[12px]">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1"><strong className="block truncate">{r.name}</strong><span className="text-[10px] text-white/50">{r.setCode} · {r.role}{r.overseas ? " · OS" : ""} · reserve {crore(r.price.reserveLakh)}{r.price.marketLakh != null ? ` · market ${crore(r.price.marketLakh)}` : ""} · FFI {r.ffi.score ?? "—"}</span></span>
              {pricing?.sr !== r.listSrNo && <button type="button" className={btn} aria-label={`Add ${r.name}`} onClick={() => setPricing({ sr: r.listSrNo, value: String(Math.max(r.price.reserveLakh, Math.round(r.price.marketLakh ?? 0)) / 100), err: null })}><Plus className="h-3 w-3" /></button>}
            </div>
            {pricing?.sr === r.listSrNo && (
              <form className="mt-1.5 flex flex-wrap items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); confirm(r); }}>
                <label className="text-[11px] text-white/65">Price ₹<input autoFocus type="number" step={0.05} value={pricing.value} onChange={(e) => setPricing({ ...pricing, value: e.target.value, err: null })} className="mx-1 w-20 rounded border border-white/15 bg-[#081325] px-1.5 py-0.5 text-right tabular-nums" />Cr</label>
                <button type="submit" className={btnHi}>Buy</button><button type="button" className={btn} onClick={() => setPricing(null)}>Cancel</button>
                {pricing.err && <span role="alert" className="w-full text-[11px] text-rose-300">{pricing.err}</span>}
              </form>
            )}
          </li>
        ))}
      </ul>
      {list.length > limit && <button type="button" className={btn} onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</button>}
      <Link href={`/scout?team=${team}`} className="block text-[11px] text-white/55 hover:text-white">Compare players in Scout Lab →</Link>
    </section>
  );
}

function SquadPanel({ team, s, ctx, set, poolRows }: { team: string; s: ScenarioV2; ctx: Ctx; set: (fn: (x: ScenarioV2) => ScenarioV2) => void; poolRows?: ScoutRow[] }) {
  const sq = squadOf(s, ctx);
  const [edit, setEdit] = useState<{ sr: number; value: string; err: string | null } | null>(null);
  const byId = new Map(sq.members.map((m) => [m.id, m]));
  const inXi = (id: string) => s.xi.includes(id);
  const toggleXi = (id: string) => set((x) => inXi(id)
    ? { ...x, xi: x.xi.filter((i) => i !== id), captain: x.captain === id ? null : x.captain, wk: x.wk === id ? null : x.wk, bowling: { pp: x.bowling.pp.filter((i) => i !== id), middle: x.bowling.middle.filter((i) => i !== id), death: x.bowling.death.filter((i) => i !== id) } }
    : x.xi.length >= 11 ? x : { ...x, xi: [...x.xi, id], impact: x.impact.filter((i) => i !== id) });
  const move = (i: number, d: -1 | 1) => set((x) => { const xi = [...x.xi]; const j = i + d; if (j < 0 || j >= xi.length) return x; [xi[i], xi[j]] = [xi[j], xi[i]]; return { ...x, xi }; });
  const removePurchase = (sr: number) => { const id = `sr:${sr}`; set((x) => ({ ...x, purchases: x.purchases.filter((p) => p.listSrNo !== sr), xi: x.xi.filter((i) => i !== id), impact: x.impact.filter((i) => i !== id), captain: x.captain === id ? null : x.captain, wk: x.wk === id ? null : x.wk, bowling: { pp: x.bowling.pp.filter((i) => i !== id), middle: x.bowling.middle.filter((i) => i !== id), death: x.bowling.death.filter((i) => i !== id) } })); };
  const savePrice = (sr: number) => {
    const p = s.purchases.find((x) => x.listSrNo === sr)!; const price = Math.round(Number(edit?.value) * 100);
    const err = purchaseError(s, ctx, p, price, true);
    if (err) { setEdit((e) => e && { ...e, err }); return; }
    set((x) => ({ ...x, purchases: x.purchases.map((y) => (y.listSrNo === sr ? { ...y, priceLakh: price } : y)) })); setEdit(null);
  };
  const togglePhase = (id: string, k: keyof ScenarioV2["bowling"]) => set((x) => ({ ...x, bowling: { ...x.bowling, [k]: x.bowling[k].includes(id) ? x.bowling[k].filter((i) => i !== id) : [...x.bowling[k], id] } }));
  const toggleImpact = (id: string) => set((x) => ({ ...x, impact: x.impact.includes(id) ? x.impact.filter((i) => i !== id) : [...x.impact, id] }));
  const registryMatch = (name: string) => poolRows?.find((r) => r.name.toLowerCase() === name.toLowerCase());

  return (
    <section className={`${panel} space-y-4`} aria-label="Squad and playing XI">
      <div>
        <Title right={<span className="text-[11px] tabular-nums text-white/60">{sq.total}/25 · {sq.overseas}/8 overseas · spent {crore(spent(s))}</span>}>Squad</Title>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {sq.members.map((m) => {
            const purchase = m.official ? null : s.purchases.find((p) => `sr:${p.listSrNo}` === m.id)!;
            return (
              <li key={m.id} className={`rounded-lg border px-2 py-1 text-[12px] ${m.official ? "border-white/10 bg-black/20" : "border-violet-400/40 bg-violet-500/10"}`}>
                <div className="flex items-center gap-1.5">
                  {m.official ? <Lock className="h-3 w-3 shrink-0 text-white/40" aria-label="Official, locked" /> : <span className="text-[9px] font-black text-violet-200">SIM</span>}
                  <span className="min-w-0 flex-1 truncate">{m.name}{m.overseas && <span className="ml-1 text-[9px] text-white/50">OS</span>}</span>
                  <button type="button" aria-pressed={inXi(m.id)} disabled={!inXi(m.id) && s.xi.length >= 11} onClick={() => toggleXi(m.id)} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${inXi(m.id) ? "bg-[var(--team-accent)] text-black" : "border border-white/20 text-white/70"} disabled:opacity-30`}>XI</button>
                  {purchase && <button type="button" onClick={() => setEdit({ sr: purchase.listSrNo, value: String(purchase.priceLakh / 100), err: null })} className="text-[10px] tabular-nums text-violet-200 underline decoration-dotted">{crore(purchase.priceLakh)}</button>}
                  {purchase && <button type="button" aria-label={`Remove ${m.name}`} onClick={() => removePurchase(purchase.listSrNo)}><X className="h-3.5 w-3.5 text-white/50 hover:text-white" /></button>}
                </div>
                {purchase && edit?.sr === purchase.listSrNo && (
                  <form className="mt-1 flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); savePrice(purchase.listSrNo); }}>
                    <input autoFocus type="number" step={0.05} aria-label={`Price for ${m.name} in crore`} value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value, err: null })} className="w-20 rounded border border-white/15 bg-[#081325] px-1.5 py-0.5 text-right" />
                    <button type="submit" className={btn}>Set</button><button type="button" className={btn} onClick={() => setEdit(null)}>Cancel</button>
                    {edit.err && <span role="alert" className="w-full text-[10px] text-rose-300">{edit.err}</span>}
                  </form>
                )}
              </li>
            );
          })}
          {s.unpriced.map((u) => {
            const r = registryMatch(u.name);
            return (
              <li key={u.id} className="rounded-lg border border-dashed border-amber-400/50 px-2 py-1 text-[12px]">
                <span className="flex items-center gap-1.5"><span className="flex-1 truncate">{u.name}</span>
                  {r ? <button type="button" className="text-[10px] text-amber-200 underline" onClick={() => {
                    const lot = toPurchase({ ...r, reserveLakh: r.price.reserveLakh });
                    set((x) => { const rest = { ...x, unpriced: x.unpriced.filter((y) => y.id !== u.id) }; return purchaseError(rest, ctx, lot, lot.reserveLakh) ? x : { ...rest, purchases: [...rest.purchases, { ...lot, priceLakh: lot.reserveLakh }] }; });
                  }}>Price at reserve</button> : <span className="text-[10px] text-amber-200">Not in the auction list</span>}
                  <button type="button" aria-label={`Remove ${u.name}`} onClick={() => set((x) => ({ ...x, unpriced: x.unpriced.filter((y) => y.id !== u.id) }))}><X className="h-3.5 w-3.5 text-white/50" /></button>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <Title right={<span className="text-[11px] text-white/60">{s.xi.length}/11</span>}>Playing XI</Title>
        {!s.xi.length && <p className="mt-2 text-[12px] text-white/55">Use the XI buttons above to pick up to 11 players, then order them here.</p>}
        <ol className="mt-2 space-y-1">
          {s.xi.map((id, i) => {
            const m = byId.get(id); if (!m) return null;
            const bowler = BOWLS.includes(m.group);
            return (
              <li key={id} className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-[12px]">
                <span className="w-5 text-right font-mono text-white/40">{i + 1}</span>
                <span className="flex flex-col">
                  <button type="button" aria-label={`Move ${m.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-20"><ArrowUp className="h-3 w-3" /></button>
                  <button type="button" aria-label={`Move ${m.name} down`} disabled={i === s.xi.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-20"><ArrowDown className="h-3 w-3" /></button>
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">{m.name}<span className="ml-1 text-[10px] font-normal text-white/45">{roleLabel(m.group)}</span></span>
                <label className="flex items-center gap-0.5 text-[10px]"><input type="radio" name="captain" checked={s.captain === id} onChange={() => set((x) => ({ ...x, captain: id }))} />C</label>
                <label className="flex items-center gap-0.5 text-[10px]"><input type="radio" name="wk" checked={s.wk === id} onChange={() => set((x) => ({ ...x, wk: id }))} />WK</label>
                {bowler && PHASES.map(([k, l]) => <label key={k} className="flex items-center gap-0.5 text-[10px]"><input type="checkbox" checked={s.bowling[k].includes(id)} onChange={() => togglePhase(id, k)} />{l}</label>)}
              </li>
            );
          })}
        </ol>
        {sq.members.some((m) => !inXi(m.id)) && s.xi.length > 0 && (
          <div className="mt-3">
            <p className="text-[11px] font-bold text-white/70">Impact substitutes ({s.impact.length}/5)</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {sq.members.filter((m) => !inXi(m.id)).map((m) => <button key={m.id} type="button" aria-pressed={s.impact.includes(m.id)} disabled={!s.impact.includes(m.id) && s.impact.length >= 5} onClick={() => toggleImpact(m.id)} className={`rounded-full border px-2 py-0.5 text-[11px] disabled:opacity-30 ${s.impact.includes(m.id) ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20" : "border-white/15 text-white/70"}`}>{m.name}</button>)}
            </div>
          </div>
        )}
        <Link href={`/tactics?team=${team}`} className="mt-3 inline-block text-[11px] text-white/55 hover:text-white">Open the Tactical Board (your XI is not transferred) →</Link>
      </div>
    </section>
  );
}

function CheckRow({ c }: { c: Check }) {
  return <li className="flex items-start gap-2 text-[12px]">{STATUS_ICON[c.status]}<span className="flex-1"><strong>{c.label}</strong><span className="block text-[11px] text-white/55">{c.detail}</span></span><span className="text-[10px] text-white/45">{c.status}</span></li>;
}

function Balance({ before, after }: { before: { group: string; overseas: boolean }[]; after: { group: string; overseas: boolean }[] }) {
  const a = composition(before), b = composition(after);
  const rows = [["Batters", "batters"], ["Keepers", "keepers"], ["All-rounders", "allRounders"], ["Pace", "pace"], ["Spin", "spin"], ["Style pending", "otherBowlers"], ["Overseas", "overseas"], ["Total", "total"]] as const;
  return (
    <div>
      <h3 className={h3}>Before / after</h3>
      <table className="mt-1.5 w-full text-[12px]"><thead><tr className="text-left text-[10px] uppercase text-white/45"><th className="py-0.5">Role</th><th className="text-right">Official</th><th className="text-right">Plan</th></tr></thead>
        <tbody>{rows.map(([l, k]) => <tr key={k} className="border-t border-white/[0.05]"><td className="py-0.5">{l}</td><td className="text-right tabular-nums">{a[k]}</td><td className={`text-right tabular-nums ${b[k] !== a[k] ? "font-bold text-[var(--team-accent)]" : ""}`}>{b[k]}</td></tr>)}</tbody></table>
    </div>
  );
}

function Targets({ team, s, rows }: { team: string; s: ScenarioV2; rows?: ScoutRow[] }) {
  const [ids] = useState<number[]>(() => { try { const v = JSON.parse(localStorage.getItem(`scout3-shortlist-${team}`) ?? "[]"); return Array.isArray(v) ? v.filter(Number.isFinite) : []; } catch { return []; } });
  const owned = new Set(s.purchases.map((p) => p.listSrNo));
  return (
    <div>
      <h3 className={h3}>Scout Lab targets</h3>
      {!ids.length ? <p className="mt-1 text-[11px] text-white/55">No shortlist yet. <Link href={`/scout?team=${team}`} className="underline">Shortlist players in Scout Lab</Link>.</p> : (
        <ul className="mt-1 space-y-0.5 text-[12px]">{ids.map((sr) => { const r = rows?.find((x) => x.listSrNo === sr); return <li key={sr} className="flex justify-between gap-2"><span className="truncate">{r?.name ?? `List #${sr}`}</span><span className={owned.has(sr) ? "text-emerald-300" : "text-white/45"}>{owned.has(sr) ? "In plan" : "Not added"}</span></li>; })}</ul>
      )}
    </div>
  );
}

function Compare({ a, b, ctx, onClose }: { a: ScenarioV2; b?: ScenarioV2; ctx: Ctx; onClose: () => void }) {
  if (!b) return null;
  const row = (s: ScenarioV2) => { const sq = squadOf(s, ctx); const c = composition(sq.members); const r = checks(s, ctx); return { s, sq, c, spend: spent(s), ok: r.filter((x) => x.status === "Valid").length, bad: r.filter((x) => x.status === "Invalid").length }; };
  const [x, y] = [row(a), row(b)];
  const lines: [string, (r: typeof x) => string][] = [
    ["Players", (r) => `${r.sq.total}`], ["Overseas", (r) => `${r.sq.overseas}`], ["Spend", (r) => crore(r.spend)], ["Purse left", (r) => (ctx.purseLakh == null ? "—" : formatPurse(ctx.purseLakh - r.spend))],
    ["Batters / keepers / ARs", (r) => `${r.c.batters} / ${r.c.keepers} / ${r.c.allRounders}`], ["Pace / spin", (r) => `${r.c.pace} / ${r.c.spin}`],
    ["Buys", (r) => r.s.purchases.map((p) => p.name).join(", ") || "—"], ["Rule checks", (r) => `${r.ok} valid, ${r.bad} invalid`],
  ];
  return (
    <section className={panel} aria-label="Scenario comparison">
      <Title right={<button type="button" className={btn} onClick={onClose}><X className="h-3 w-3" />Close</button>}>Compare</Title>
      <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[480px] text-[12px]">
        <thead><tr className="text-left text-[10px] uppercase text-white/45"><th className="py-1" /><th>{a.name}</th><th>{b.name}</th></tr></thead>
        <tbody>{lines.map(([l, f]) => <tr key={l} className="border-t border-white/[0.06] align-top"><td className="py-1 pr-2 text-white/55">{l}</td><td className="pr-2">{f(x)}</td><td>{f(y)}</td></tr>)}</tbody>
      </table></div>
    </section>
  );
}
