// Squad HQ 2.0 model: tactical roles, gap classes, scenario v2 and rule checks.
// Pure functions (no React) so they can be tested with node:test; see squad-hq-model.test.ts.
import type { OfficialPlayer, OfficialRoom } from "./retention-official-api";
import type { HypotheticalPlayer } from "./squad-hq-scenario";

// ── Role DNA (public/data/squad-hq/role-dna-2027.json, built by api-server/scripts/squad-hq/build-role-dna.ts) ──
export interface Sourced { value: string; source: string }
export interface DnaEntry {
  team: string; name: string; matched: boolean;
  battingHand?: Sourced | null; bowlingStyle?: Sourced | null;
  jobs?: { main: string[]; also: string[] }; innings?: number; batBalls?: number; opened?: number; bowlBalls?: number;
  bowling?: ({ balls: number; economy: number; wickets: number } | null)[];
}
export interface DnaFile { version: string; window: { from: string; to: string }; method: string; matched: number; total: number; players: Record<string, DnaEntry> }

export const SQUAD_MAX = 25, SQUAD_MIN = 18, OVERSEAS_MAX = 8, XI_OVERSEAS_MAX = 4, IMPACT_SUBS = 5;
export const isActive = (p: { decision: string }) => p.decision === "retained" || p.decision === "traded_in" || p.decision === "bought";

export function handOf(v?: string | null): "Left" | "Right" | null {
  const s = (v ?? "").toLowerCase();
  if (!s) return null;
  if (s.startsWith("l") || s.includes("left")) return "Left";
  if (s.startsWith("r") || s.includes("right")) return "Right";
  return null;
}
export interface StyleKind { pace: boolean; spin: boolean; leftArm: boolean; wrist: boolean }
export function styleOf(v?: string | null): StyleKind | null {
  const s = (v ?? "").toLowerCase();
  if (!s) return null;
  const wrist = /leg ?break|leg spin|googly|wrist|unorthodox|chinaman/.test(s);
  const spin = wrist || /off ?break|orthodox|spin|slow/.test(s);
  const pace = !spin && /fast|medium|seam/.test(s);
  return { pace, spin, leftArm: /left/.test(s), wrist };
}
export const styleLabel = (k: StyleKind | null) => (!k ? null : k.wrist ? (k.leftArm ? "Left-arm wrist spin" : "Wrist spin") : k.spin ? (k.leftArm ? "Left-arm finger spin" : "Finger spin") : k.pace ? (k.leftArm ? "Left-arm pace" : "Right-arm pace") : null);

// ── Tactical roles ──
// "match": a main job in the role-DNA window (Scout Lab thresholds). "secondary": an "also" job.
// "profile": from the official role plus the published bowling style, no match-data threshold.
export type Basis = "match" | "secondary" | "profile";
export interface TacticalRole { key: string; label: string; target: number; test: (p: OfficialPlayer, d: DnaEntry | undefined) => Basis | null }
const job = (name: string) => (_p: OfficialPlayer, d: DnaEntry | undefined): Basis | null =>
  d?.jobs?.main.includes(name) ? "match" : d?.jobs?.also.includes(name) ? "secondary" : null;
const ar = (want: "pace" | "spin") => (p: OfficialPlayer, d: DnaEntry | undefined): Basis | null => {
  const k = styleOf(d?.bowlingStyle?.value);
  if (p.group !== "all-rounder" || !k?.[want]) return null;
  const jobs = d?.jobs ? [...d.jobs.main, ...d.jobs.also] : [];
  const bats = jobs.some((j) => ["Top order", "Middle order", "Finisher"].includes(j));
  const bowls = jobs.some((j) => ["New ball", "Middle overs", "Death"].includes(j));
  return bats && bowls ? "match" : "profile";
};
const style = (fn: (k: StyleKind) => boolean) => (_p: OfficialPlayer, d: DnaEntry | undefined): Basis | null => {
  const k = styleOf(d?.bowlingStyle?.value);
  if (!k || !fn(k)) return null;
  return (d?.bowlBalls ?? 0) >= 60 ? "match" : "profile";
};
// Target depth is a CricField planning assumption for a 25-man squad, shown as such in the UI.
export const TACTICAL_ROLES: TacticalRole[] = [
  { key: "opener", label: "Openers", target: 3, test: job("Opener") },
  { key: "top", label: "Top order", target: 3, test: job("Top order") },
  { key: "middle", label: "Middle order", target: 3, test: job("Middle order") },
  { key: "finisher", label: "Finishers", target: 2, test: job("Finisher") },
  { key: "wk", label: "Wicketkeepers", target: 2, test: (p) => (p.group === "wicketkeeper" ? "profile" : null) },
  { key: "pace-ar", label: "Pace all-rounders", target: 1, test: ar("pace") },
  { key: "spin-ar", label: "Spin all-rounders", target: 1, test: ar("spin") },
  { key: "pp", label: "Powerplay bowling", target: 3, test: job("New ball") },
  { key: "mid", label: "Middle-overs bowling", target: 3, test: job("Middle overs") },
  { key: "death", label: "Death bowling", target: 2, test: job("Death") },
  { key: "wrist", label: "Wrist spin", target: 1, test: style((k) => k.wrist) },
  { key: "lap", label: "Left-arm pace", target: 1, test: style((k) => k.pace && k.leftArm) },
];

export type GapClass = "Critical" | "High" | "Upgrade" | "Backup" | "Covered" | "Insufficient evidence";
export const GAP_ORDER: GapClass[] = ["Critical", "High", "Upgrade", "Backup", "Covered", "Insufficient evidence"];
export interface RoleCoverage { role: TacticalRole; match: OfficialPlayer[]; secondary: OfficialPlayer[]; profile: OfficialPlayer[]; cls: GapClass }

/** Unmatched players have no role evidence; above this share the tactical view is not assessable. */
const MAX_UNMATCHED_SHARE = 0.35;
export function tacticalCoverage(players: OfficialPlayer[], dna: DnaFile | undefined): RoleCoverage[] {
  const unmatched = players.filter((p) => !dna?.players[p.id]?.matched).length;
  const blind = !dna || !players.length || unmatched / players.length > MAX_UNMATCHED_SHARE;
  return TACTICAL_ROLES.map((role) => {
    const by: Record<Basis, OfficialPlayer[]> = { match: [], secondary: [], profile: [] };
    for (const p of players) { const b = role.test(p, dna?.players[p.id]); if (b) by[b].push(p); }
    const strong = by.match.length + by.profile.length;
    const cls: GapClass = blind ? "Insufficient evidence"
      : strong === 0 && by.secondary.length === 0 ? "Critical"
      : strong === 0 ? "High"
      : strong < role.target && strong + by.secondary.length >= role.target ? "Backup"
      : strong < role.target ? "Upgrade" : "Covered";
    return { role, ...by, cls };
  });
}

/** Departure-driven need (official room) → class. Bowling style unpublished → not assessable. */
export function needClass(n: { role: string; remaining: number; departures: number }): GapClass {
  if (n.role === "bowler" || n.role === "unknown") return "Insufficient evidence";
  if (n.remaining === 0) return "Critical";
  if (n.departures >= n.remaining) return "High";
  if (n.departures > 0) return "Upgrade";
  return "Covered";
}
export const GAP_TONE: Record<GapClass, string> = {
  Critical: "border-rose-400/60 bg-rose-500/15 text-rose-200",
  High: "border-orange-400/60 bg-orange-500/15 text-orange-200",
  Upgrade: "border-amber-400/50 bg-amber-500/10 text-amber-200",
  Backup: "border-sky-400/50 bg-sky-500/10 text-sky-200",
  Covered: "border-emerald-400/50 bg-emerald-500/10 text-emerald-200",
  "Insufficient evidence": "border-dashed border-white/30 bg-white/[0.03] text-white/70",
};
/** Registry role (BAT/WK/AR/BOWL) + bowling style → official role group. */
export function groupOfRegistry(r: { role: string; bowlingStyle: string | null }): string {
  if (r.role === "BAT") return "batter";
  if (r.role === "WK") return "wicketkeeper";
  if (r.role === "AR") return "all-rounder";
  const k = styleOf(r.bowlingStyle);
  return k?.spin ? "spin" : k?.pace ? "pace" : "bowler";
}
export const NEED_TO_REGISTRY:Record<string, "BAT" | "WK" | "AR" | "BOWL"> = { batter: "BAT", wicketkeeper: "WK", "all-rounder": "AR", pace: "BOWL", spin: "BOWL", bowler: "BOWL" };

// ── Projected XI: fixed slot template filled from role evidence; empty slots stay vacant ──
export interface XiSlot { label: string; player: OfficialPlayer | null }
const SLOTS: { label: string; roles: string[] }[] = [
  { label: "Opener", roles: ["opener"] }, { label: "Opener", roles: ["opener"] },
  { label: "Top order", roles: ["top", "middle"] }, { label: "Middle order", roles: ["middle"] },
  { label: "Wicketkeeper", roles: ["wk"] }, { label: "Finisher", roles: ["finisher"] },
  { label: "All-rounder", roles: ["pace-ar", "spin-ar"] },
  { label: "New-ball bowler", roles: ["pp"] }, { label: "Middle-overs bowler", roles: ["mid"] },
  { label: "Middle-overs bowler", roles: ["mid"] }, { label: "Death bowler", roles: ["death"] },
];
export function projectedXi(players: OfficialPlayer[], dna: DnaFile | undefined): XiSlot[] {
  const cov = new Map(tacticalCoverage(players, dna).map((c) => [c.role.key, c]));
  const used = new Set<string>();
  let overseas = 0;
  const volume = (p: OfficialPlayer) => { const d = dna?.players[p.id]; return (d?.batBalls ?? 0) + (d?.bowlBalls ?? 0); };
  const fill = (s: typeof SLOTS[number]): XiSlot => {
    // Only match-data or profile evidence fills a slot; a secondary job alone leaves it vacant.
    const pool = s.roles.flatMap((r) => { const c = cov.get(r); return c ? [...c.match, ...c.profile] : []; })
      .filter((p) => !used.has(p.id) && !(p.overseas && overseas >= XI_OVERSEAS_MAX))
      .sort((a, b) => volume(b) - volume(a));
    const pick = pool[0] ?? null;
    if (pick) { used.add(pick.id); if (pick.overseas) overseas++; }
    return { label: s.label, player: pick };
  };
  // The keeper slot is filled first so a keeper who also opens is not spent on an opener slot when no other keeper exists.
  const order = [4, ...SLOTS.keys()].filter((i, k, a) => a.indexOf(i) === k);
  const out: XiSlot[] = new Array(SLOTS.length);
  for (const i of order) out[i] = fill(SLOTS[i]);
  return out;
}

/**
 * Derives a concise, accurate skill + role label for a player from their Role DNA and official role group.
 * Travels with the player when fans drag/swap them across Projected XI positions.
 */
export function playerSkillLabel(p: OfficialPlayer, dna: DnaFile | undefined): string {
  const d = dna?.players[p.id];
  const main = d?.jobs?.main ?? [];
  const also = d?.jobs?.also ?? [];
  const hasJob = (name: string) => main.includes(name) || also.includes(name);
  const k = styleOf(d?.bowlingStyle?.value);

  if (p.group === "wicketkeeper") {
    if (main.includes("Opener")) return "WK · Opener";
    if (main.includes("Finisher")) return "WK · Finisher";
    if (main.includes("Top order")) return "WK · Top order";
    return "Wicketkeeper";
  }

  if (p.group === "all-rounder") {
    if (k?.spin) return main.includes("Finisher") ? "Spin AR · Finisher" : "Spin AR";
    if (k?.pace) return main.includes("Finisher") ? "Pace AR · Finisher" : "Pace AR";
    return "All-rounder";
  }

  if (p.group === "batter") {
    if (main.includes("Opener")) return "Opener";
    if (main.includes("Top order")) return "Top order";
    if (main.includes("Finisher")) return "Finisher";
    if (main.includes("Middle order")) return "Middle order";
    if (hasJob("Opener")) return "Opener";
    if (hasJob("Finisher")) return "Finisher";
    if (hasJob("Top order")) return "Top order";
    if (hasJob("Middle order")) return "Middle order";
    return "Batter";
  }

  const bowlKind = k?.spin || p.group === "spin" ? "spin" : k?.pace || p.group === "pace" ? "pace" : "bowler";
  if (main.includes("Death")) return bowlKind === "spin" ? "Death spin" : "Death pace";
  if (main.includes("New ball")) return bowlKind === "spin" ? "Powerplay spin" : "New-ball pace";
  if (main.includes("Middle overs")) return bowlKind === "spin" ? "Middle-overs spin" : "Middle-overs pace";
  if (bowlKind === "spin") return "Spin bowler";
  if (bowlKind === "pace") return "Pace bowler";
  return "Bowler";
}

function battingOrderRank(p: OfficialPlayer, dna: DnaFile | undefined): number {
  const d = dna?.players[p.id];
  const main = d?.jobs?.main ?? [];
  const contractCr = (p.contractLakh ?? 0) / 100;
  let base = 50;
  if (p.group === "batter" || p.group === "wicketkeeper") {
    if (main.includes("Opener")) base = 92;
    else if (main.includes("Top order")) base = 82;
    else if (main.includes("Middle order")) base = 70;
    else if (main.includes("Finisher")) base = 58;
    else base = p.group === "batter" ? 74 : 66;
  } else if (p.group === "all-rounder") {
    base = main.includes("Finisher") ? 52 : main.includes("Middle order") ? 56 : 44;
  } else {
    base = 16;
  }
  return base + Math.min(6, contractCr * 0.25);
}

/**
 * Full-squad Projected XI for Squad HQ Overview:
 * - Scores players by 2027 contract tier + role-DNA ball volume
 * - Fills primary role-DNA matches first, then secondary/role-group fallbacks so valid squads have 0 vacant slots
 * - Respects max 4 overseas, places wicketkeeper first, orders 1-11 by batting order, and attaches each player's true skill/role label
 */
export function accurateProjectedXi(players: OfficialPlayer[], dna: DnaFile | undefined): XiSlot[] {
  const cov = new Map(tacticalCoverage(players, dna).map((c) => [c.role.key, c]));
  const used = new Set<string>();
  let overseas = 0;

  const score = (p: OfficialPlayer) => {
    const d = dna?.players[p.id];
    const contractCr = (p.contractLakh ?? 0) / 100;
    const vol = (d?.batBalls ?? 0) + (d?.bowlBalls ?? 0);
    return contractCr * 100 + Math.min(250, vol * 0.15);
  };

  const canUse = (p: OfficialPlayer) => !used.has(p.id) && !(p.overseas && overseas >= XI_OVERSEAS_MAX);

  const fallbackGroups: Record<string, string[]> = {
    opener: ["batter", "wicketkeeper"],
    top: ["batter", "wicketkeeper", "all-rounder"],
    middle: ["batter", "all-rounder", "wicketkeeper"],
    wk: ["wicketkeeper"],
    finisher: ["all-rounder", "batter", "wicketkeeper"],
    "pace-ar": ["all-rounder", "pace", "bowler"],
    "spin-ar": ["all-rounder", "spin", "bowler"],
    pp: ["pace", "bowler", "all-rounder"],
    mid: ["spin", "pace", "bowler", "all-rounder"],
    death: ["pace", "bowler", "all-rounder"],
  };

  const pickBest = (candidates: OfficialPlayer[]): OfficialPlayer | null => {
    const eligible = candidates.filter(canUse).sort((a, b) => score(b) - score(a));
    return eligible[0] ?? null;
  };

  const fill = (s: typeof SLOTS[number]): XiSlot => {
    const primary = s.roles.flatMap((r) => { const c = cov.get(r); return c ? [...c.match, ...c.profile] : []; });
    let pick = pickBest(primary);

    if (!pick) {
      const secondary = s.roles.flatMap((r) => cov.get(r)?.secondary ?? []);
      pick = pickBest(secondary);
    }

    if (!pick) {
      const allowedGroups = new Set(s.roles.flatMap((r) => fallbackGroups[r] ?? []));
      pick = pickBest(players.filter((p) => allowedGroups.has(p.group)));
    }

    if (!pick) {
      pick = pickBest(players);
    }

    if (pick) {
      used.add(pick.id);
      if (pick.overseas) overseas++;
    }
    return { label: pick ? playerSkillLabel(pick, dna) : s.label, player: pick };
  };

  const order = [4, ...SLOTS.keys()].filter((i, k, a) => a.indexOf(i) === k);
  const out: XiSlot[] = new Array(SLOTS.length);
  for (const i of order) out[i] = fill(SLOTS[i]);

  const filled = out.filter((s) => s.player !== null).sort((a, b) => battingOrderRank(b.player!, dna) - battingOrderRank(a.player!, dna));
  const vacant = out.filter((s) => s.player === null);
  return [...filled, ...vacant];
}

// ── Scenario v2 ──
export interface Purchase { listSrNo: number; name: string; priceLakh: number; reserveLakh: number; overseas: boolean; group: string; setCode: string }
export interface ScenarioV2 {
  schema: 2; id: string; team: string; name: string; snapshotVersion: string | null;
  purchases: Purchase[]; removedOfficialIds: string[];
  /** v1 additions without a registry price; kept visible until the user prices or removes them. */
  unpriced: HypotheticalPlayer[];
  xi: string[]; captain: string | null; wk: string | null; impact: string[];
  bowling: Record<"pp" | "middle" | "death", string[]>;
  createdAt: string; updatedAt: string;
}
export const scenariosKey = (team: string) => `cf:squad-hq-scenarios:v2:${team.toUpperCase()}`;
const v1Key = (team: string) => `cf:squad-hq-scenario:v1:${team.toUpperCase()}`;
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

export function newScenario(team: string, snapshotVersion: string | null, name = `${team} plan`): ScenarioV2 {
  const now = new Date().toISOString();
  return { schema: 2, id: uid(), team, name, snapshotVersion, purchases: [], removedOfficialIds: [], unpriced: [], xi: [], captain: null, wk: null, impact: [], bowling: { pp: [], middle: [], death: [] }, createdAt: now, updatedAt: now };
}
/** Convert a v1 scenario. v1 had no prices or registry ids, so additions move to `unpriced`. */
export function migrateV1(team: string, v1: unknown, snapshotVersion: string | null): ScenarioV2 | null {
  if (!v1 || typeof v1 !== "object") return null;
  const o = v1 as Record<string, unknown>;
  if (o.team !== team) return null;
  const s = newScenario(team, snapshotVersion, typeof o.name === "string" && o.name.trim() ? o.name : `${team} plan`);
  s.unpriced = Array.isArray(o.additions) ? (o.additions as HypotheticalPlayer[]).filter((a) => a && typeof a.name === "string") : [];
  s.removedOfficialIds = Array.isArray(o.removedOfficialIds) ? (o.removedOfficialIds as unknown[]).filter((x): x is string => typeof x === "string") : [];
  s.captain = typeof o.captain === "string" ? o.captain : null;
  if (typeof o.savedAt === "string") s.createdAt = s.updatedAt = o.savedAt;
  if (!s.unpriced.length && !s.removedOfficialIds.length && !s.captain) return null;
  return s;
}
function sanitize(team: string, x: unknown): ScenarioV2 | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<ScenarioV2>;
  if (o.schema !== 2 || o.team !== team || typeof o.id !== "string") return null;
  const arr = <T,>(v: unknown, f: (e: unknown) => e is T): T[] => (Array.isArray(v) ? v.filter(f) : []);
  const str = (e: unknown): e is string => typeof e === "string";
  const purchase = (e: unknown): e is Purchase => !!e && typeof e === "object" && Number.isFinite((e as Purchase).listSrNo) && Number.isFinite((e as Purchase).priceLakh);
  const b = (o.bowling ?? {}) as Partial<ScenarioV2["bowling"]>;
  return {
    ...newScenario(team, typeof o.snapshotVersion === "string" ? o.snapshotVersion : null, typeof o.name === "string" ? o.name : `${team} plan`),
    id: o.id, purchases: arr(o.purchases, purchase), removedOfficialIds: arr(o.removedOfficialIds, str),
    unpriced: arr(o.unpriced, (e): e is HypotheticalPlayer => !!e && typeof (e as HypotheticalPlayer).name === "string"),
    xi: arr(o.xi, str), captain: str(o.captain) ? o.captain : null, wk: str(o.wk) ? o.wk : null, impact: arr(o.impact, str),
    bowling: { pp: arr(b.pp, str), middle: arr(b.middle, str), death: arr(b.death, str) },
    createdAt: str(o.createdAt) ? o.createdAt : new Date().toISOString(), updatedAt: str(o.updatedAt) ? o.updatedAt : new Date().toISOString(),
  };
}
type Store = Pick<Storage, "getItem" | "setItem">;
const store = (): Store | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
/** All saved scenarios for a team; a v1 scenario is migrated once (the v1 key is left untouched). */
export function loadScenarios(team: string, snapshotVersion: string | null, s: Store | null = store()): ScenarioV2[] {
  if (!s) return [];
  try {
    const raw = s.getItem(scenariosKey(team));
    if (raw) { const list = JSON.parse(raw); return Array.isArray(list) ? list.map((x) => sanitize(team, x)).filter((x): x is ScenarioV2 => !!x) : []; }
    const v1 = s.getItem(v1Key(team));
    const m = v1 ? migrateV1(team, JSON.parse(v1), snapshotVersion) : null;
    if (m) { s.setItem(scenariosKey(team), JSON.stringify([m])); return [m]; }
  } catch { /* corrupt storage reads as empty */ }
  return [];
}
export function saveScenarios(team: string, list: ScenarioV2[], s: Store | null = store()): boolean {
  try { s?.setItem(scenariosKey(team), JSON.stringify(list)); return !!s; } catch { return false; }
}

// ── Validation and rule checks ──
export interface Ctx { officialActive: OfficialPlayer[]; purseLakh: number | null }
export const spent = (s: ScenarioV2) => s.purchases.reduce((t, p) => t + p.priceLakh, 0);
export function squadOf(s: ScenarioV2, ctx: Ctx) {
  const official = ctx.officialActive.filter((p) => !s.removedOfficialIds.includes(p.id));
  const members = [
    ...official.map((p) => ({ id: p.id, name: p.name, overseas: p.overseas === true, group: p.group, official: true as const, priceLakh: p.contractLakh })),
    ...s.purchases.map((p) => ({ id: `sr:${p.listSrNo}`, name: p.name, overseas: p.overseas, group: p.group, official: false as const, priceLakh: p.priceLakh })),
  ];
  return { members, total: members.length + s.unpriced.length, overseas: members.filter((m) => m.overseas).length + s.unpriced.filter((u) => u.overseas).length };
}
/** null when the purchase is allowed, otherwise the reason. Prices are in lakh. */
export function purchaseError(s: ScenarioV2, ctx: Ctx, p: Omit<Purchase, "priceLakh">, priceLakh: number, replacing = false): string | null {
  if (!Number.isFinite(priceLakh) || priceLakh <= 0) return "Enter a price.";
  if (priceLakh < p.reserveLakh) return `Below the reserve price (₹${p.reserveLakh} L).`;
  const others = s.purchases.filter((x) => x.listSrNo !== p.listSrNo);
  if (!replacing && others.length !== s.purchases.length) return "Already in this squad.";
  if (ctx.officialActive.some((o) => o.name.toLowerCase() === p.name.toLowerCase())) return "Already in the official squad.";
  if (ctx.purseLakh != null && others.reduce((t, x) => t + x.priceLakh, 0) + priceLakh > ctx.purseLakh) return "Exceeds the remaining purse.";
  if (!replacing) {
    const sq = squadOf(s, ctx);
    if (sq.total >= SQUAD_MAX) return `Squad is full (${SQUAD_MAX}).`;
    if (p.overseas && sq.overseas >= OVERSEAS_MAX) return `Overseas limit reached (${OVERSEAS_MAX}).`;
  }
  return null;
}
export type CheckStatus = "Valid" | "Warning" | "Invalid" | "Not assessable";
export interface Check { label: string; status: CheckStatus; detail: string }
const BOWLING_GROUPS = ["pace", "spin", "bowler", "all-rounder"];
export function checks(s: ScenarioV2, ctx: Ctx): Check[] {
  const sq = squadOf(s, ctx);
  const byId = new Map(sq.members.map((m) => [m.id, m]));
  const xi = s.xi.map((id) => byId.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
  const out: Check[] = [];
  const left = ctx.purseLakh == null ? null : ctx.purseLakh - spent(s);
  out.push(left == null ? { label: "Purse", status: "Not assessable", detail: "Purse not published." }
    : { label: "Purse", status: left < 0 ? "Invalid" : "Valid", detail: `₹${(left / 100).toFixed(2)} Cr left` });
  out.push({ label: "Squad size", status: sq.total > SQUAD_MAX ? "Invalid" : sq.total < SQUAD_MIN ? "Warning" : "Valid", detail: `${sq.total} (${SQUAD_MIN}–${SQUAD_MAX})` });
  out.push({ label: "Overseas in squad", status: sq.overseas > OVERSEAS_MAX ? "Invalid" : "Valid", detail: `${sq.overseas} / ${OVERSEAS_MAX}` });
  if (s.unpriced.length) out.push({ label: "Unpriced additions", status: "Warning", detail: `${s.unpriced.length} from an older save need a registry price` });
  if (!xi.length) { out.push({ label: "Playing XI", status: "Not assessable", detail: "No XI picked yet." }); return out; }
  const xo = xi.filter((m) => m.overseas).length;
  out.push({ label: "XI size", status: xi.length === 11 ? "Valid" : xi.length > 11 ? "Invalid" : "Warning", detail: `${xi.length} / 11` });
  out.push({ label: "Overseas in XI", status: xo > XI_OVERSEAS_MAX ? "Invalid" : "Valid", detail: `${xo} / ${XI_OVERSEAS_MAX}` });
  const keeper = s.wk ? byId.get(s.wk) : undefined;
  out.push({ label: "Wicketkeeper", status: keeper && s.xi.includes(keeper.id) ? (keeper.group === "wicketkeeper" ? "Valid" : "Warning") : "Invalid", detail: keeper ? `${keeper.name}${keeper.group === "wicketkeeper" ? "" : " (not listed as a keeper)"}` : "Pick a keeper from the XI" });
  out.push({ label: "Captain", status: s.captain && s.xi.includes(s.captain) ? "Valid" : "Invalid", detail: s.captain ? byId.get(s.captain)?.name ?? "Not in squad" : "Pick a captain from the XI" });
  const options = xi.filter((m) => BOWLING_GROUPS.includes(m.group)).length;
  out.push({ label: "Bowling options", status: options >= 5 ? "Valid" : "Warning", detail: `${options} in XI (5 needed for 20 overs at 4 each)` });
  const phases = Object.values(s.bowling).flat();
  out.push(!phases.length ? { label: "Phase plan", status: "Not assessable", detail: "No bowlers assigned to phases." }
    : { label: "Phase plan", status: phases.every((id) => s.xi.includes(id)) && (["pp", "middle", "death"] as const).every((k) => s.bowling[k].length) ? "Valid" : "Warning", detail: "Every phase needs a bowler from the XI" });
  const badImpact = s.impact.filter((id) => s.xi.includes(id) || !byId.has(id));
  out.push({ label: "Impact substitutes", status: s.impact.length > IMPACT_SUBS || badImpact.length ? "Invalid" : s.impact.length ? "Valid" : "Not assessable", detail: `${s.impact.length} / ${IMPACT_SUBS} named, from outside the XI` });
  return out;
}

export function composition(members: { group: string; overseas: boolean }[]) {
  const n = (g: string[]) => members.filter((m) => g.includes(m.group)).length;
  return { batters: n(["batter"]), keepers: n(["wicketkeeper"]), allRounders: n(["all-rounder"]), pace: n(["pace"]), spin: n(["spin"]), otherBowlers: n(["bowler", "unknown"]), overseas: members.filter((m) => m.overseas).length, total: members.length };
}

export function officialSquadSnapshot(room: OfficialRoom | undefined) { return room ? `${room.version}@${room.reviewedAt}` : null; }

export interface PlanPick { listSrNo: number; name: string; overseas: boolean; ffi: number | null; priceLakh: number }

/**
 * Plans A, B and C for one need, rebuilt from the candidate pool for a budget (lakh): each plan takes up to `size`
 * players by best fit, never reusing a player from an earlier plan, keeping money for the slots still open
 * and staying within the overseas cap. Changing the budget changes the plans.
 */
export function budgetPlans(pool: PlanPick[], size: number, budgetLakh: number, overseasCap: number | null): [PlanPick[], PlanPick[], PlanPick[]] {
  const ranked = [...pool].sort((a, b) => (b.ffi ?? -1) - (a.ffi ?? -1) || a.priceLakh - b.priceLakh);
  const used = new Set<number>();
  const build = () => {
    const plan: PlanPick[] = [];
    let left = budgetLakh, overseas = 0;
    for (const c of ranked) {
      if (plan.length >= size) break;
      if (used.has(c.listSrNo) || (c.overseas && overseasCap != null && overseas >= overseasCap)) continue;
      const rest = ranked.filter((x) => x !== c && !used.has(x.listSrNo) && !plan.includes(x)).map((x) => x.priceLakh).sort((a, b) => a - b);
      const reserveForRest = rest.slice(0, size - plan.length - 1).reduce((t, x) => t + x, 0);
      if (c.priceLakh + reserveForRest > left && plan.length + 1 < size) continue;
      if (c.priceLakh > left) continue;
      plan.push(c); used.add(c.listSrNo); left -= c.priceLakh; if (c.overseas) overseas++;
    }
    return plan;
  };
  return [build(), build(), build()];
}
/** Auction Strategy moved from Squad HQ to the Auction War Room page. */
export const strategyHref = (team: string) => `/ai-analyst/auction-war-room?tab=strategy&team=${team}`;

/** Black or white text, whichever reads better on the team colour. */
const luma = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
export const inkOn = (hex: string) => (luma(hex) > 150 ? "#000" : "#fff");
/** Lifts a dark team colour (e.g. MI navy) toward white until it reads on the navy page; light colours pass through. */
export const vivid = (hex: string) => {
  let [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16));
  const out = () => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  for (let i = 0; i < 10 && luma(out()) < 120; i++) [r, g, b] = [r, g, b].map((v) => v + (255 - v) * 0.15);
  return out();
};
