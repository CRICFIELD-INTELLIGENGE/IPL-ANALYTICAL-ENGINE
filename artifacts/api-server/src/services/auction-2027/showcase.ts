// The owner's role showcase (data/auction-2027/external/role-showcase): owner-collected evidence for all 282, used where
// our own ball record is missing or thin. Role scores are the file's balanced, role-specific ordering scores (centred on 50).
// Projected roles are never used as evidence of a role.
import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "../decision/db";

const FILE = ["data", "auction-2027", "external", "role-showcase", "CricField_282_Role_Showcase.json"];
export interface OwnerRole { role: string; score: number; status: string }
/** Showcase score → fit scale, least squares over 286 role-player pairs with a solid record (r 0.48); scripts/auction-2027/calibrate-showcase.ts. */
export const OWNER_FIT = { a: -9.54, b: 1.087 };
const toFit = (score: number) => Math.max(1, Math.min(99, OWNER_FIT.a + OWNER_FIT.b * score));
export interface OwnerEvidence { roles: OwnerRole[]; context: string | null; scoreStatus: string; unassessed: boolean }
let cache: Map<number, OwnerEvidence> | null = null;

export const isProjected = (status: string) => /projection|projected/i.test(status);

export function ownerEvidence(): Map<number, OwnerEvidence> {
  if (cache) return cache;
  const fp = [path.join(getProjectRoot(), "artifacts", "api-server", ...FILE), path.join(process.cwd(), ...FILE)].find((f) => fs.existsSync(f));
  cache = new Map();
  if (!fp) return cache;
  const f = JSON.parse(fs.readFileSync(fp, "utf8")) as {
    players: { auction_serial: number; scouting_context: string | null; score_status: string; showcase_score: number | null }[];
    role_rankings: { role: string; filter_cohort: string; view: string; auction_serial: number; role_status: string; ordering_score: number | null }[];
  };
  for (const p of f.players) cache.set(p.auction_serial, { roles: [], context: p.scouting_context, scoreStatus: p.score_status, unassessed: p.showcase_score == null });
  for (const r of f.role_rankings) {
    if (r.filter_cohort !== "All" || r.view !== "balanced" || r.ordering_score == null || isProjected(r.role_status)) continue;
    cache.get(r.auction_serial)?.roles.push({ role: r.role, score: r.ordering_score, status: r.role_status });
  }
  return cache;
}

// ---- Player pool table: the showcase's modes, filters and per-row detail -------------------------------------------
export const SHOWCASE_SORTS = { showcase: "balanced", showcaseForm: "form", youngTalent: "young_talent", stalwarts: "stalwarts" } as const;
export type ShowcaseSort = keyof typeof SHOWCASE_SORTS;
type View = (typeof SHOWCASE_SORTS)[ShowcaseSort];
export interface ShowcaseRow {
  cohort: string; unassessed: boolean; status: string; context: string | null; ranks: Record<View, number | null>;
  roles: { role: string; status: string }[]; scores: { showcase: number | null; form: number | null; experience: number | null; development: number | null };
  sources: string[];
}
let rows: { by: Map<number, ShowcaseRow>; roleScore: Map<string, number | null> } | null = null;
function showcaseRows() {
  if (rows) return rows;
  const fp = [path.join(getProjectRoot(), "artifacts", "api-server", ...FILE), path.join(process.cwd(), ...FILE)].find((f) => fs.existsSync(f));
  rows = { by: new Map(), roleScore: new Map() };
  if (!fp) return rows;
  const f = JSON.parse(fs.readFileSync(fp, "utf8")) as { players: Record<string, unknown>[]; role_rankings: { role: string; filter_cohort: string; view: string; auction_serial: number; ordering_score: number | null }[] };
  for (const p of f.players) {
    const n = (k: string) => (p[k] as number | null) ?? null;
    rows.by.set(p.auction_serial as number, {
      cohort: p.cohort as string, unassessed: p.showcase_score == null, status: p.score_status as string, context: (p.scouting_context as string) ?? null,
      ranks: { balanced: n("display_rank"), form: n("form_rank"), young_talent: n("young_talent_rank"), stalwarts: n("stalwarts_rank") },
      roles: Object.entries(p.roles as Record<string, string>).map(([role, status]) => ({ role, status })),
      scores: { showcase: n("showcase_score"), form: n("form_score"), experience: n("experience_index"), development: n("development_index") },
      sources: (p.source_urls as string[]) ?? [],
    });
  }
  for (const r of f.role_rankings) if (r.filter_cohort === "All") rows.roleScore.set(`${r.view}|${r.role}|${r.auction_serial}`, r.ordering_score);
  return rows;
}
export const showcaseRow = (srNo: number) => showcaseRows().by.get(srNo) ?? null;
export const listParam = (v?: string) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
/** Role and category filter: any chosen role, any chosen category. */
export function showcaseMatch(srNo: number, roles: string[], cohorts: string[]) {
  if (!roles.length && !cohorts.length) return true;
  const r = showcaseRow(srNo);
  return !!r && (!roles.length || r.roles.some((x) => roles.includes(x.role))) && (!cohorts.length || cohorts.includes(r.cohort));
}
/** Order for a mode: with roles chosen, his best role score for that mode; else the file's rank. Unrankable, then unassessed, last in list order. */
export function showcaseComparator(sort: ShowcaseSort, roles: string[]) {
  const view = SHOWCASE_SORTS[sort], { by, roleScore } = showcaseRows();
  const key = (sr: number): [number, number] => {
    const r = by.get(sr);
    if (!r || r.unassessed) return [2, sr];
    if (roles.length) {
      const s = Math.max(...roles.map((role) => roleScore.get(`${view}|${role}|${sr}`) ?? -Infinity));
      return Number.isFinite(s) ? [0, -s] : [1, sr];
    }
    const rk = r.ranks[view];
    return rk != null ? [0, rk] : [1, sr];
  };
  return (a: number, b: number) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || a - b; };
}
/** Live counts per role and per category, each ignoring its own filter. */
export function showcaseCounts(srNos: { forRoles: number[]; forCohorts: number[] }) {
  const roles = new Map<string, number>(), cohorts = new Map<string, number>();
  for (const sr of srNos.forRoles) for (const r of showcaseRow(sr)?.roles ?? []) roles.set(r.role, (roles.get(r.role) ?? 0) + 1);
  for (const sr of srNos.forCohorts) { const c = showcaseRow(sr)?.cohort; if (c) cohorts.set(c, (cohorts.get(c) ?? 0) + 1); }
  return { roles: [...roles].map(([value, count]) => ({ value, count })), cohorts: [...cohorts].map(([value, count]) => ({ value, count })) };
}

type Req = { discipline: "bat" | "bowl" | "ar" | "wk"; bowl: "pace" | "spin" | null; spin: "leg" | "wrist" | "off" | "left" | null; leftArm: boolean; phase: "pp" | "mid" | "death" | "multi" | null; bat: "opener" | "top" | "middle" | "finisher" | null };
const BAT = { opener: "Opener", top: "No. 3 / top order", middle: "Middle order (4–5)", finisher: "Finisher (6–7)" } as const;
const PACE = { pp: "Pace · powerplay", mid: "Pace · middle overs", death: "Pace · death" } as const;

/** Showcase roles that answer a requirement. */
export function showcaseRolesFor(q: Req): string[] {
  if (q.discipline === "wk") return ["Wicketkeeper-batter"];
  if (q.discipline === "bat") return q.bat ? [BAT[q.bat]] : Object.values(BAT);
  if (q.discipline === "ar") return q.bowl === "pace" ? ["Pace all-rounder"] : q.bowl === "spin" ? ["Spin all-rounder"] : ["Pace all-rounder", "Spin all-rounder"];
  if (q.bowl === "spin") return q.spin === "leg" || q.spin === "wrist" ? ["Leg-spin / wrist spin"] : q.spin === "off" ? ["Off-spin"] : q.spin === "left" ? ["Left-arm spin"] : ["Leg-spin / wrist spin", "Off-spin", "Left-arm spin"];
  if (q.leftArm) return ["Left-arm pace"];
  return q.phase && q.phase !== "multi" ? [PACE[q.phase]] : Object.values(PACE);
}

/** The owner's best evidenced role score for this requirement, or null. */
export function ownerRoleScore(srNo: number, q: Req): (OwnerRole & { fit: number; context: string | null; scoreStatus: string }) | null {
  const e = ownerEvidence().get(srNo);
  if (!e) return null;
  const want = new Set(showcaseRolesFor(q));
  const best = e.roles.filter((r) => want.has(r.role)).sort((a, b) => b.score - a.score)[0];
  return best ? { ...best, fit: toFit(best.score), context: e.context, scoreStatus: e.scoreStatus } : null;
}
