// The owner's role showcase (data/auction-2027/external/role-showcase): owner-collected evidence for all 282, used where
// our own ball record is missing or thin. Role scores are the file's balanced, role-specific ordering scores (centred on 50).
// Projected roles are never used as evidence of a role.
import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "../decision/db";
import { getRawTacticalMasterRows, type RawTacticalMasterRow } from "./tactical-master";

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

function deriveShowcaseRolesFromTactical(row: RawTacticalMasterRow): { role: string; status: string }[] {
  const roles = new Map<string, string>();
  const conflict = row.reviewStatus === "Mapped — role/style discrepancy noted";
  const primaryStatus = conflict ? "Role conflict noted" : "Tactical primary role";
  const altStatus = conflict ? "Role conflict noted" : "Tactical alternative role";
  const add = (role: string, isPrimary: boolean) => {
    const prev = roles.get(role);
    if (!prev || (isPrimary && prev !== primaryStatus)) roles.set(role, isPrimary ? primaryStatus : altStatus);
  };
  const mapBat = (posList: string[], isPrimary: boolean) => {
    const s = posList.join(" ");
    if (/\b1\b|\b2\b|1[–-]2|opener/i.test(s)) add("Opener", isPrimary);
    if (/\b3\b|2[–-]3|1[–-]3|top/i.test(s)) add("No. 3 / top order", isPrimary);
    if (/\b4\b|\b5\b|4[–-]5|3[–-]5|middle/i.test(s)) add("Middle order (4–5)", isPrimary);
    if (/\b6\b|\b7\b|\b8\b|6[–-]7|5[–-]7|finish/i.test(s)) add("Finisher (6–7)", isPrimary);
  };
  mapBat(row.primaryBatPositions, true);
  mapBat(row.altBatPositions, false);
  if (row.wicketkeeping && /wicketkeeper/i.test(row.wicketkeeping) && !/registered wk only/i.test(row.wicketkeeping)) {
    add("Wicketkeeper-batter", /wicketkeeper/i.test(row.primarySkill ?? "") || row.registeredCategory === "Wicketkeeper");
  }
  if (!row.excludeFromBowlingPools) {
    const styleStr = [
      row.primarySkill,
      row.secondarySkill,
      ...row.tacticalSkillset,
      !conflict ? row.registeredBowlingStyle : null,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const isPace = /fast|medium|pace|seam/.test(styleStr);
    const isSpin = /spin|orthodox|unorthodox|leg|off|sla/.test(styleStr);
    if (row.arOrientation || /all-rounder/i.test(row.primarySkill ?? "")) {
      const isPrimaryAr = /all-rounder/i.test(row.primarySkill ?? "") || row.registeredCategory === "All-Rounder";
      if (isPace) add("Pace all-rounder", isPrimaryAr);
      if (isSpin) add("Spin all-rounder", isPrimaryAr);
    }
    const mapBowl = (phases: string[], isPrimary: boolean) => {
      if (isPace) {
        if (phases.includes("pp")) add("Pace · powerplay", isPrimary);
        if (phases.includes("mid")) add("Pace · middle overs", isPrimary);
        if (phases.includes("death")) add("Pace · death", isPrimary);
        if (/left/.test(styleStr)) add("Left-arm pace", isPrimary);
        if (!phases.length && isPrimary && !/left/.test(styleStr)) add("Pace · middle overs", true);
      }
      if (isSpin) {
        if (/leg|wrist|unorthodox/.test(styleStr)) add("Leg-spin / wrist spin", isPrimary);
        if (/off/.test(styleStr)) add("Off-spin", isPrimary);
        if (/left|orthodox|sla/.test(styleStr)) add("Left-arm spin", isPrimary);
      }
    };
    mapBowl(row.primaryBowlPhases, true);
    mapBowl(row.altBowlPhases, false);
  }
  return [...roles].map(([role, status]) => ({ role, status }));
}

function showcaseRows() {
  if (rows) return rows;
  const fp = [path.join(getProjectRoot(), "artifacts", "api-server", ...FILE), path.join(process.cwd(), ...FILE)].find((f) => fs.existsSync(f));
  rows = { by: new Map(), roleScore: new Map() };
  if (!fp) return rows;
  const tacticalByLot = new Map<number, RawTacticalMasterRow>();
  for (const r of getRawTacticalMasterRows()) tacticalByLot.set(r.lot, r);
  const f = JSON.parse(fs.readFileSync(fp, "utf8")) as { players: Record<string, unknown>[]; role_rankings: { role: string; filter_cohort: string; view: string; auction_serial: number; ordering_score: number | null }[] };
  for (const p of f.players) {
    const n = (k: string) => (p[k] as number | null) ?? null;
    const sr = p.auction_serial as number;
    let roleEntries = Object.entries(p.roles as Record<string, string>).map(([role, status]) => ({ role, status }));
    if (roleEntries.some((x) => x.role === "Role / phase to confirm")) {
      const tac = tacticalByLot.get(sr);
      const derived = tac ? deriveShowcaseRolesFromTactical(tac) : [];
      if (derived.length > 0) {
        const merged = new Map<string, string>();
        for (const x of roleEntries) {
          if (x.role !== "Role / phase to confirm") merged.set(x.role, x.status);
        }
        for (const x of derived) {
          if (!merged.has(x.role)) merged.set(x.role, x.status);
        }
        roleEntries = [...merged].map(([role, status]) => ({ role, status }));
      }
    }
    rows.by.set(sr, {
      cohort: p.cohort as string, unassessed: p.showcase_score == null, status: p.score_status as string, context: (p.scouting_context as string) ?? null,
      ranks: { balanced: n("display_rank"), form: n("form_rank"), young_talent: n("young_talent_rank"), stalwarts: n("stalwarts_rank") },
      roles: roleEntries,
      scores: { showcase: n("showcase_score"), form: n("form_score"), experience: n("experience_index"), development: n("development_index") },
      sources: (p.source_urls as string[]) ?? [],
    });
  }
  for (const r of f.role_rankings) if (r.filter_cohort === "All") rows.roleScore.set(`${r.view}|${r.role}|${r.auction_serial}`, r.ordering_score);
  return rows;
}
export const showcaseRow = (srNo: number) => showcaseRows().by.get(srNo) ?? null;
/** The showcase's role ordering score for one view, role and player (null: unassessed). */
export const showcaseRoleScore = (view: string, role: string, srNo: number) => showcaseRows().roleScore.get(`${view}|${role}|${srNo}`) ?? null;
export const listParam = (v?: string) => (v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
/** Role and category filter: any chosen role, any chosen category. */
export function showcaseMatch(srNo: number, roles: string[], cohorts: string[]) {
  if (!roles.length && !cohorts.length) return true;
  const r = showcaseRow(srNo);
  return !!r && (!roles.length || r.roles.some((x) => roles.includes(x.role))) && (!cohorts.length || cohorts.includes(r.cohort));
}
/** Order for a mode: with roles chosen, his best role score for that mode; else the file's rank. Then unrankable in list order, then
 * unassessed players by their manual scouting rating, and last the rest in list order. Never base price. */
export function showcaseComparator(sort: ShowcaseSort, roles: string[]) {
  const view = SHOWCASE_SORTS[sort], { by, roleScore } = showcaseRows();
  const key = (sr: number): [number, number] => {
    const r = by.get(sr);
    if (!r || r.unassessed) { const s = scouting().get(sr); return s && !s.hold ? [2, -s.best] : [3, sr]; }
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
  if (q.bowl === "spin") return q.spin === "leg" || q.spin === "wrist" ? ["Leg-spin / wrist spin"] : q.spin === "off" ? ["Off-spin"] : q.spin === "left" || q.leftArm ? ["Left-arm spin"] : ["Leg-spin / wrist spin", "Off-spin", "Left-arm spin"];
  if (q.leftArm) return ["Left-arm pace"];
  return q.phase && q.phase !== "multi" ? [PACE[q.phase]] : Object.values(PACE);
}

// ---- Manual scouting ratings (external/manual-scouting): the owner's individual assessments of the 172 players our
// record leaves thin. Editorial, so they are put on the fit scale by SCOUT_FIT before use, and they replace the showcase
// score for these players. Watchlist ratings and identity holds order discovery and team ranks only, never fits or plans.
const SCOUT_FILE = ["data", "auction-2027", "external", "manual-scouting", "CricField_172_Manual_Scouting_Ratings.json"];
/** Scouting rating → fit scale; scripts/auction-2027/calibrate-showcase.ts prints it. */
export const SCOUT_FIT = { a: 16.06, b: 0.482 }; // n 151 shared player-roles, r 0.51 (equated, see the script)
export interface Scouting {
  ratings: Record<string, number>; best: number; readiness: number | null; potential: number | null; confidence: string; visibility: string;
  reason: string; conflict: string | null; hold: boolean; usable: boolean; resolved: string | null;
}

// ---- Owner resolutions (external/manual-scouting/owner-resolutions.json): decisions on flagged players.
const RES_FILE = ["data", "auction-2027", "external", "manual-scouting", "owner-resolutions.json"];
export interface Resolution {
  auction_serial: number; player: string; set_code: string; identity?: string; identity_note?: string; activate_scouting?: boolean;
  register_bowling_style?: string; tactical_bowling_style?: string; style_note?: string; alias?: { name: string; status: string }; sources: string[];
}
let resCache: Map<number, Resolution> | null = null;
export function resolutions(): Map<number, Resolution> {
  if (resCache) return resCache;
  const fp = [path.join(getProjectRoot(), "artifacts", "api-server", ...RES_FILE), path.join(process.cwd(), ...RES_FILE)].find((f) => fs.existsSync(f));
  resCache = new Map();
  if (fp) for (const r of (JSON.parse(fs.readFileSync(fp, "utf8")) as { players: Resolution[] }).players) resCache.set(r.auction_serial, r);
  return resCache;
}
let scoutCache: Map<number, Scouting> | null = null;
export function scouting(): Map<number, Scouting> {
  if (scoutCache) return scoutCache;
  const fp = [path.join(getProjectRoot(), "artifacts", "api-server", ...SCOUT_FILE), path.join(process.cwd(), ...SCOUT_FILE)].find((f) => fs.existsSync(f));
  scoutCache = new Map();
  if (!fp) return scoutCache;
  const f = JSON.parse(fs.readFileSync(fp, "utf8")) as { players: { auction_serial: number; role_ratings: Record<string, number>; best_role_rating: number; ipl_readiness: number | null; development_potential: number | null; evidence_confidence: string; recommended_visibility: string; scouting_reason: string; role_or_identity_conflict_note: string | null }[] };
  for (const p of f.players) {
    // The file asks to hold an identity it flags (namesake risk) until the owner confirms it; "activate_scouting" uses the
    // ratings even off the watchlist. Bowling-style conflicts are settled by the official list or an owner style resolution.
    const res = resolutions().get(p.auction_serial);
    const hold = /namesake|hold identity/i.test(p.role_or_identity_conflict_note ?? "") && res?.identity !== "confirmed";
    scoutCache.set(p.auction_serial, {
      ratings: p.role_ratings, best: p.best_role_rating, readiness: p.ipl_readiness, potential: p.development_potential, confidence: p.evidence_confidence,
      visibility: p.recommended_visibility, reason: p.scouting_reason, conflict: p.role_or_identity_conflict_note, hold,
      usable: !hold && (p.recommended_visibility !== "scouting_watchlist" || !!res?.activate_scouting),
      resolved: res ? [res.identity === "confirmed" ? `Identity verified by CricField scouting: ${res.identity_note ?? ""}`.trim() : null, res.tactical_bowling_style ? `Bowls ${res.tactical_bowling_style.toLowerCase()} (auction register: ${res.register_bowling_style?.toLowerCase()})` : null].filter(Boolean).join(" · ") : null,
    });
  }
  return scoutCache;
}
export const scoutToFit = (rating: number) => Math.max(1, Math.min(99, SCOUT_FIT.a + SCOUT_FIT.b * rating));

/** The owner's best evidenced role score for this requirement, or null: his manual scouting rating when usable, else the showcase. */
export function ownerRoleScore(srNo: number, q: Req, opts: { scouting?: boolean } = {}): (OwnerRole & { fit: number; label: string }) | null {
  const want = new Set(showcaseRolesFor(q));
  const s = opts.scouting === false ? null : scouting().get(srNo);
  if (s?.hold) return null; // identity in question: neither owner source counts until it is confirmed
  if (s?.usable) {
    // Unverified-phase and unverified-position ratings only answer a requirement that names no phase or slot.
    const roles = [...want, ...(q.bowl === "pace" && !q.leftArm && (!q.phase || q.phase === "multi") ? ["Pace · phase unverified"] : []), ...(q.discipline === "bat" && !q.bat ? ["Batter · position unverified"] : [])];
    const best = roles.filter((r) => s.ratings[r] != null).sort((a, b) => s.ratings[b] - s.ratings[a])[0];
    if (best) {
      const fit = scoutToFit(s.ratings[best]);
      return { role: best, score: s.ratings[best], status: "manual scouting", fit, label: `Scouting Assessment: ${best} rated ${s.ratings[best]} → fit ${Math.round(fit)} (${s.confidence} confidence) · ${s.reason}` };
    }
  }
  const e = ownerEvidence().get(srNo);
  if (!e) return null;
  const best = e.roles.filter((r) => want.has(r.role)).sort((a, b) => b.score - a.score)[0];
  if (!best) return null;
  const fit = toFit(best.score);
  return { ...best, fit, label: `Scouting evidence: ${best.role} showcase ${best.score.toFixed(1)} → fit ${Math.round(fit)} (${e.scoreStatus})${e.context ? ` · ${e.context}` : ""}` };
}
