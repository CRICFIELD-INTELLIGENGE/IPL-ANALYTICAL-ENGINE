// Department → approved-board candidate pool. A franchise department (budget line) is joined to the recruitment mandate it
// means by CONTENT (nationality, discipline, bowling type, phase, batting slot), never by the id string: department "MI-01"
// and mandate "MI-01" are different roles. The pool is the full ordered list (no cut-off): approved-board members in the
// founder's order first, then fit-ordered alternatives. Nothing here re-ranks an approved board.
import { getV10Board, getV10Rank, boardSplitForRequirement } from "../auction-2027/v10-rankings";
import { ctx, orderCandidates, type State, type Team } from "./plan";
import { parseMandate, suitability, type Requirement, type Suitability } from "./requirement";

export type PoolTier = "exact" | "secondary" | "alternative";
export interface PoolEntry {
  srNo: number;
  tier: PoolTier;
  /** Approved board this player was ranked on for this mandate (null for an alternative). */
  board: string | null;
  boardRole: string | null;
  /** The founder's rank on that board; never changed. */
  approvedRank: number | null;
  /** Rank on that board after this mandate's hard filters (nationality, arm, type, keeping, age), ignoring availability. */
  filteredRank: number | null;
  /** 1-based position among players still available now. */
  availableRank: number;
  fit: number;
}

const LEAN = /indian\s*\/\s*(os|overseas)|(os|overseas)\s*\/\s*indian/i;
const exactRole = (a: Requirement, b: Requirement) =>
  a.overseas === b.overseas && a.discipline === b.discipline && a.bowl === b.bowl && a.spin === b.spin && a.bat === b.bat && a.phase === b.phase &&
  !!a.leftArm === !!b.leftArm && !!a.leftHand === !!b.leftHand && !!a.wkCapable === !!b.wkCapable && !!a.young === !!b.young;

/** The requirement(s) a department stands for: one real mandate if one matches by content, else a requirement parsed from its label. */
export function departmentRequirements(team: Team, id: string, label: string, priority = "P1"): Requirement[] {
  // One money line shared by several distinct roles ("A | B"): each role is matched on its own.
  if (label.includes(" | ")) return label.split(" | ").flatMap((l) => departmentRequirements(team, id, l, priority));
  // No recognisable role ("flexible overseas acquisition", "four flexible depth & WK/spin acquisitions"): not a board-mappable department.
  if (!/bat|open|finish|middle|order|starter|keeper|\bwk\b|all-rounder|\bar\b|pac|fast|seam|spin|bowler|hitter|krunal|jadeja|hardik|jansen|holder/i.test(label) || (/acquisitions?\b/i.test(label) && !/all-rounder|\bar\b/i.test(label))) return [];
  const named = /\boverseas\b|\bos\b/i.test(label), indian = /\bindian\b|\bind\b|\blhb\b/i.test(label);
  // A label naming no nationality can be filled by either: pools for both are interleaved by position, never merged by rank number.
  const nats = LEAN.test(label) || (!named && !indian) ? [false, true] : [named && !indian];
  // Department labels are shorthand ("PP pace depth", "flexible bowler"); spell them the way the mandate parser reads roles.
  const batOrAr = /all-rounder|\bar\b|batter|batting|opener|opening|finish|wicketkeeper|\bwk\b/i.test(label);
  let role = label.replace(/\bPP\b/g, "powerplay").replace(/\bLA\b/g, "left-arm");
  // Franchise labels name the template all-rounder ("Hardik replacement", "Krunal insurance", "Jansen replacement").
  if (!/\b(pace|pacer|seam|fast|spin|spinner)\b/i.test(role)) {
    const ar = /all-rounder|\bar\b/i.test(role) ? "" : " all-rounder";
    if (/\b(krunal|jadeja)\b/i.test(role)) role += ` spin${ar}`;
    else if (/\b(hardik|jansen|holder)\b/i.test(role)) role += ` pace${ar}`;
  }
  if (!batOrAr) {
    if (/\b(spin|spinner)\b/i.test(role) && !/spinner/i.test(role)) role += " spinner";
    else if (/\b(pace|fast|seam)\b/i.test(role) && !/pacer/i.test(role)) role += " pacer";
    else if (/\bbowler\b/i.test(role) && !/specialist bowler/i.test(role)) role += " specialist bowler";
  }
  const real = ctx().reqs.get(team) ?? [];
  return nats.flatMap((os) => {
    const mk = (r: string) => parseMandate({ id: `${id}~dept`, role: r, nationality: os ? "OS" : "IND", priority, deployment: label, gapType: "" }, team);
    let variants = [mk(role)];
    // "flexible bowler" names no bowling type: both the pace and the spin boards are acceptable, interleaved by position.
    if (variants[0]!.discipline === "bowl" && variants[0]!.bowl == null) {
      // "pace or attacking spin" names both: each alternative is judged on its own board. A bare "flexible bowler" gets both too.
      const [x, y] = role.split(/\s+or\s+/i);
      const paceFirst = y != null && /\b(pace|pacer|fast|seam)\b/i.test(x!) && /spin/i.test(y);
      const spinFirst = y != null && /spin/i.test(x!) && /\b(pace|pacer|fast|seam)\b/i.test(y);
      variants = paceFirst ? [mk(`${x} pacer`), mk(`${y} spinner`)] : spinFirst ? [mk(`${y} pacer`), mk(`${x} spinner`)] : [mk(`${role} pacer`), mk(`${role} spinner`)];
    }
    return variants.map((synth) => {
      // Reuse a real mandate only when it asks for exactly the same role. A looser match would import attributes the label never
      // named (a "batting depth" department adopting a "backup opener" mandate, or a death-over phase for a "frontline pacer").
      const hit = real.find((q) => exactRole(synth, q));
      return synth.discipline === "ar" ? synth : hit ?? synth;
    });
  });
}

const suitMemo = new Map<string, Map<number, Suitability>>();
function suitMapFor(q: Requirement): Map<number, Suitability> {
  const c = ctx(), real = c.suit.get(q.mandateId);
  if (real) return real;
  const key = `${c.version}|${q.team}|${q.mandateId}|${q.role}|${q.overseas}`;
  let m = suitMemo.get(key);
  if (!m) {
    if (suitMemo.size > 400) suitMemo.clear();
    m = new Map();
    for (const p of c.players) { const s = suitability(p, q); if (s) m.set(p.listSrNo, s); }
    suitMemo.set(key, m);
  }
  return m;
}

/** Full ordered pool for one requirement (available players only). */
export function requirementPool(st: State, q: Requirement): PoolEntry[] {
  const suit = suitMapFor(q), split = boardSplitForRequirement(q);
  // Filtered rank: position on the board among players who pass this mandate's hard filters, availability ignored.
  const filtered = new Map<string, number[]>();
  for (const [sr, s] of suit) if (s.v10) { const l = filtered.get(s.v10.board) ?? []; l.push(sr); filtered.set(s.v10.board, l); }
  for (const [k, l] of filtered) l.sort((a, b) => (getV10Rank(a, k as never) ?? 0) - (getV10Rank(b, k as never) ?? 0));
  return orderCandidates(st, q, suit).map(([sr, s], i) => {
    const b = s.v10 ? s.v10.board : null;
    return {
      srNo: sr, board: b, boardRole: b ? getV10Board(b as never)?.role ?? null : null,
      tier: !b ? "alternative" : split.primary.includes(b as never) ? "exact" : "secondary",
      approvedRank: s.v10?.rank ?? null, filteredRank: b ? (filtered.get(b)?.indexOf(sr) ?? -1) + 1 || null : null,
      availableRank: i + 1, fit: s.score,
    } as PoolEntry;
  });
}

/** A department's pool; nationality-flexible departments interleave the Indian and overseas boards by position. */
export function departmentPool(team: Team, st: State, id: string, label: string, priority = "P1"): { requirements: Requirement[]; pool: PoolEntry[] } {
  const requirements = departmentRequirements(team, id, label, priority);
  const pools = requirements.map((q) => requirementPool(st, q));
  if (pools.length === 0) return { requirements, pool: [] };
  if (pools.length === 1) return { requirements, pool: pools[0]! };
  const out: PoolEntry[] = [], seen = new Set<number>();
  for (let i = 0; i < Math.max(...pools.map((p) => p.length)); i++) for (const p of pools) if (p[i] && !seen.has(p[i]!.srNo)) { seen.add(p[i]!.srNo); out.push(p[i]!); }
  return { requirements, pool: out.map((e, i) => ({ ...e, availableRank: i + 1 })) };
}

/** Eligibility lookup for one player (availability ignored), memoised per department. */
const lookupMemo = new Map<string, Map<number, { tier: PoolTier; board: string | null; approvedRank: number | null; fit: number }>>();
export function departmentEligibility(team: Team, id: string, label: string, priority: string, srNo: number) {
  const c = ctx(), key = `${c.version}|${team}|${id}|${label}`;
  let m = lookupMemo.get(key);
  if (!m) {
    if (lookupMemo.size > 200) lookupMemo.clear();
    m = new Map();
    for (const q of departmentRequirements(team, id, label, priority)) {
      const split = boardSplitForRequirement(q);
      for (const [sr, s] of suitMapFor(q)) {
        const tier: PoolTier = !s.v10 ? "alternative" : split.primary.includes(s.v10.board as never) ? "exact" : "secondary";
        if (tier === "alternative" && s.score < 50) continue; // off every approved board: only a credible fit counts
        m.set(sr, { tier, board: s.v10?.board ?? null, approvedRank: s.v10?.rank ?? null, fit: s.score });
      }
    }
    lookupMemo.set(key, m);
  }
  return m.get(srNo) ?? null;
}
