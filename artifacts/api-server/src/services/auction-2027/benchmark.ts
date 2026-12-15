// The owner's role-wise recruitment benchmark (external/expert-benchmark) and IPL pedigree (ipl-pedigree.json).
// The benchmark is a supplementary ordering signal and a regression check, never a fit: it adds a small bounded bonus to the
// sort key of an already-eligible player, so it settles close calls but cannot lift a weak record over a clearly stronger one.
import fs from "node:fs";
import path from "node:path";
import type { Requirement } from "../auction-plan/requirement";
import { getProjectRoot } from "../decision/db";

const DATA = [path.join(getProjectRoot(), "artifacts", "api-server", "data", "auction-2027"), path.join(process.cwd(), "data", "auction-2027")].find((d) => fs.existsSync(d)) ?? path.join(process.cwd(), "data", "auction-2027");
const BENCH = path.join(DATA, "external", "expert-benchmark", "recruitment-benchmark-2026-12-11.json");
/** Sort bonus by benchmark place (first choice, second, third, later). */
export const BENCH_BONUS = [6, 4, 3, 2] as const;

interface RoleList { cohort: string; role: string; slot?: "top" | "middle"; arm?: string; order: string[]; provisional?: boolean; notes?: Record<string, string> }
interface WithinSet { set: number; role: string; cohort: string; order: string[]; note?: string }
interface BenchFile { roles: RoleList[]; within_set?: WithinSet[]; young_talent: Record<string, string[]>; role_corrections: Record<string, { assessment: string; not_preferred?: string[]; all_rounder?: string }> }
export interface BenchEntry { role: string; slot?: string; place: number; cohort: string; provisional: boolean; note?: string }
export interface Pedigree { iplMatches: number; bought: { season: number; team: string; lakh: number }[]; called2026: string | null }

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
let cache: { entries: Map<number, BenchEntry[]>; young: Map<number, string>; corr: Map<number, BenchFile["role_corrections"][string]>; pedigree: Map<number, Pedigree>; withinSet: { setNo: number; pos: string; cohort: string; srNos: number[]; note?: string }[] } | null = null;

function load() {
  if (cache) return cache;
  const official = JSON.parse(fs.readFileSync(path.join(DATA, "official-list.json"), "utf8")).players as { listSrNo: number; displayName: string; setNo: number }[];
  const setOf = new Map(official.map((p) => [p.listSrNo, p.setNo]));
  const srOf = new Map(official.map((p) => [norm(p.displayName), p.listSrNo]));
  const sr = (name: string) => { const s = srOf.get(norm(name)); if (s == null) throw new Error(`benchmark: "${name}" is not on the official list`); return s; };
  const b: BenchFile = fs.existsSync(BENCH) ? JSON.parse(fs.readFileSync(BENCH, "utf8")) : { roles: [], young_talent: {}, role_corrections: {} };
  const entries = new Map<number, BenchEntry[]>();
  for (const r of b.roles) r.order.forEach((e, place) => {
    for (const name of e.split(" / ")) {
      const id = sr(name);
      (entries.get(id) ?? entries.set(id, []).get(id)!).push({ role: r.role, slot: r.slot, place, cohort: r.cohort, provisional: !!r.provisional, note: r.notes?.[name] });
    }
  });
  const young = new Map<number, string>();
  for (const [dept, names] of Object.entries(b.young_talent)) for (const n of names) if (!young.has(sr(n))) young.set(sr(n), dept);
  const corr = new Map(Object.entries(b.role_corrections).map(([n, c]) => [sr(n), c]));
  const pf = path.join(DATA, "ipl-pedigree.json");
  const pedigree = new Map<number, Pedigree>(fs.existsSync(pf) ? Object.entries(JSON.parse(fs.readFileSync(pf, "utf8")).players).map(([k, v]) => [Number(k), v as Pedigree]) : []);
  // A within-set list must name players of that set only: it is the order inside one set, not a cross-set ladder.
  const withinSet = (b.within_set ?? []).map((w) => {
    const srNos = w.order.map(sr);
    for (const id of srNos) if (setOf.get(id) !== w.set) throw new Error(`benchmark: #${id} is not in set ${w.set}`);
    return { setNo: w.set, pos: w.role, cohort: w.cohort, srNos, note: w.note };
  });
  return (cache = { entries, young, corr, pedigree, withinSet });
}

/** Benchmark role ids a requirement answers (Navigator position ids). */
export function roleIds(q: Pick<Requirement, "discipline" | "bowl" | "spin" | "leftArm" | "phase" | "bat" | "wkCapable">): string[] {
  const ids: string[] = [];
  if (q.discipline === "wk" || q.wkCapable) ids.push("keeper");
  if (q.discipline === "ar") ids.push(q.bowl === "spin" ? "spin-ar" : "pace-ar");
  if (q.discipline !== "bowl" && q.bat) ids.push(q.bat);
  if (q.discipline === "bowl" && q.bowl === "spin") ids.push(q.spin === "off" ? "off" : q.spin === "left" ? "left-spin" : "wrist");
  if (q.discipline === "bowl" && q.bowl === "pace") {
    if (q.leftArm) ids.push("left-pace");
    if (q.phase === "pp" || q.phase === "mid" || q.phase === "death") ids.push(`pace-${q.phase}`);
  }
  return ids;
}
/** The one Navigator position a requirement opens (Auction Strategy, ledger and Navigator share it). */
export function navPos(q: Pick<Requirement, "discipline" | "bowl" | "spin" | "leftArm" | "phase" | "bat" | "wkCapable">): string {
  return roleIds(q)[0] ?? (q.discipline === "bowl" || q.discipline === "ar" ? (q.bowl === "spin" ? "wrist" : "pace-death") : "middle");
}
const slotOf = (bat: Requirement["bat"]) => (bat === "opener" || bat === "top" ? "top" : bat ? "middle" : null);

/** Best benchmark place for this player in any role the requirement answers, as a bounded sort bonus and a label. */
export function benchmarkFor(sr: number, q: Requirement): { bonus: number; label: string } | null {
  const ids = roleIds(q), slot = slotOf(q.bat);
  const hits = (load().entries.get(sr) ?? []).filter((e) => ids.includes(e.role) && (!e.slot || !slot || e.slot === slot));
  if (!hits.length) return null;
  const e = hits.reduce((a, b) => (b.place < a.place ? b : a));
  const place = e.place === 0 ? "first choice" : `#${e.place + 1}`;
  return { bonus: BENCH_BONUS[Math.min(e.place, BENCH_BONUS.length - 1)], label: `CricField benchmark: ${place}, ${e.cohort.toLowerCase()} ${e.role}${e.provisional ? " (provisional scouting order)" : ""}${e.note ? ` · ${e.note}` : ""}` };
}

/** The owner's role correction says this player is not a preferred answer for the requirement's role. */
export function notPreferred(sr: number, q: Requirement): boolean {
  const np = load().corr.get(sr)?.not_preferred;
  return !!np && roleIds(q).some((id) => np.includes(id));
}

export const benchEntries = (sr: number) => load().entries.get(sr) ?? [];
export const youngTalent = (sr: number) => load().young.get(sr) ?? null;
export const roleCorrection = (sr: number) => load().corr.get(sr) ?? null;
/** The owner's within-set orders (set number, Navigator position, players in order). */
export const withinSetPreferences = () => load().withinSet;
export const pedigreeOf = (sr: number) => load().pedigree.get(sr) ?? null;

/** One line: IPL matches, last purchase, 2026 auction call. */
export function pedigreeText(sr: number): string | null {
  const p = pedigreeOf(sr);
  if (!p) return null;
  const last = p.bought.at(-1);
  return [p.iplMatches ? `${p.iplMatches} IPL matches` : null, last ? `bought ${last.season} (${last.team}, ₹${last.lakh} L)` : null, p.called2026 ? `called at 2026 auction, ${p.called2026}` : null].filter(Boolean).join(" · ");
}
