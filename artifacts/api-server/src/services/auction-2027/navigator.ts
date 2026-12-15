// Recruitment Navigator: every tactical position, independent of any franchise's mandates. Each position is a
// franchise-free Requirement scored with the same suitability() the auction plan uses, so fits agree everywhere.
// Timing advice is a rule on each position's own ladder (set order, comparable alternatives, price), not a new model.
import { getRegistry, type RegistryPlayer } from "./registry";
import { suitability, rankKey, type Requirement } from "../auction-plan/requirement";
import { pedigreeText, withinSetPreferences, youngTalent } from "./benchmark";
import { marketFor } from "../auction-nexus/market";
import { valuationFor } from "./valuation";
import { competitionSnapshot } from "./competition-index";
import { buildState } from "../auction-plan/plan";
import { outlookOf, RELIABLE, FORMAT } from "../auction-plan/timing";
import { isProjected, showcaseRow, showcaseRoleScore } from "./showcase";
import { boardKeysForRequirement, getPlayerV10Profile, getV10Rank } from "./v10-rankings";

/** Showcase role -> Navigator position (same mapping as the site's lib/showcase.ts). */
export const SHOWCASE_POS: Record<string, string> = {
  "Opener": "opener", "No. 3 / top order": "top", "Middle order (4–5)": "middle", "Finisher (6–7)": "finisher", "Wicketkeeper-batter": "keeper",
  "Pace · powerplay": "pace-pp", "Pace · middle overs": "pace-mid", "Pace · death": "pace-death", "Left-arm pace": "left-pace",
  "Leg-spin / wrist spin": "wrist", "Off-spin": "off", "Left-arm spin": "left-spin", "Pace all-rounder": "pace-ar", "Spin all-rounder": "spin-ar",
};
/** A player's standing in one position. Scored: credible (fit 50+) or depth (45-49). Unscored, from the owner's showcase:
 *  conditional (a listed role, no scored fit), developmental (projected role only), unassessed (on the scouting watchlist). */
export type RoleStatus = "credible" | "depth" | "conditional" | "developmental" | "unassessed";

type Base = Omit<Requirement, "mandateId" | "team" | "priority" | "role" | "deployment" | "gapType" | "overseas" | "young" | "startingXi">;
const none = { bowl: null, spin: null, leftArm: false, phase: null, phaseFlexible: false, bat: null, wkCapable: false } as const;
export const POSITIONS: { id: string; label: string; family: "bat" | "bowl" | "ar"; req: Base; alt?: Base }[] = [
  { id: "opener", label: "Opener", family: "bat", req: { ...none, discipline: "bat", bat: "opener" } },
  { id: "top", label: "No. 3 / top order", family: "bat", req: { ...none, discipline: "bat", bat: "top" } },
  { id: "middle", label: "Middle order (4–5)", family: "bat", req: { ...none, discipline: "bat", bat: "middle" } },
  { id: "finisher", label: "Finisher (6–7)", family: "bat", req: { ...none, discipline: "bat", bat: "finisher" } },
  // A keeper's batting slot varies, so he is scored as an opening and a middle-order keeper and the better fit counts.
  { id: "keeper", label: "Wicketkeeper-batter", family: "bat", req: { ...none, discipline: "wk", wkCapable: true, bat: "opener" }, alt: { ...none, discipline: "wk", wkCapable: true, bat: "middle" } },
  { id: "pace-pp", label: "Pace · powerplay", family: "bowl", req: { ...none, discipline: "bowl", bowl: "pace", phase: "pp" } },
  { id: "pace-mid", label: "Pace · middle overs", family: "bowl", req: { ...none, discipline: "bowl", bowl: "pace", phase: "mid" } },
  { id: "pace-death", label: "Pace · death", family: "bowl", req: { ...none, discipline: "bowl", bowl: "pace", phase: "death" } },
  { id: "left-pace", label: "Left-arm pace", family: "bowl", req: { ...none, discipline: "bowl", bowl: "pace", leftArm: true, phase: "multi" } },
  { id: "wrist", label: "Leg-spin / wrist spin", family: "bowl", req: { ...none, discipline: "bowl", bowl: "spin", spin: "wrist", phase: "mid" } },
  { id: "off", label: "Off-spin", family: "bowl", req: { ...none, discipline: "bowl", bowl: "spin", spin: "off", phase: "mid" } },
  { id: "left-spin", label: "Left-arm spin", family: "bowl", req: { ...none, discipline: "bowl", bowl: "spin", spin: "left", phase: "mid" } },
  { id: "pace-ar", label: "Pace all-rounder", family: "ar", req: { ...none, discipline: "ar", bowl: "pace", phase: "multi" } },
  { id: "spin-ar", label: "Spin all-rounder", family: "ar", req: { ...none, discipline: "ar", bowl: "spin", phase: "mid" } },
];
export const CREDIBLE = 50, LISTED = 45, COMPARABLE = 8, UNCAPPED_MARGIN = 10;
export type Tier = "Capped international" | "Uncapped domestic" | "Emerging prospect";
export type Advice = "Buy early" | "Wait for later set" | "Uncapped alternative" | "Selective";

const reqFor = (pos: (typeof POSITIONS)[number], overseas: boolean, req: Base = pos.req): Requirement => ({ ...req, mandateId: `NAV-${pos.id}`, team: "", priority: "P1", role: pos.label, deployment: "", gapType: "Starting XI hole", overseas, young: false, startingXi: true });

function tierOf(p: RegistryPlayer, profile: string): Tier {
  if (profile === "emerging prospect") return "Emerging prospect";
  return p.cappedStatus === "Capped" ? "Capped international" : "Uncapped domestic";
}

let memo: { key: string; snap: ReturnType<typeof build> } | null = null;
export function navigatorSnapshot() {
  const reg = getRegistry(), comp = competitionSnapshot();
  if (!reg || !comp) return null;
  const key = `${reg.version}|${comp.meta.nexusVersion}|${comp.meta.registryVersion}`;
  if (memo?.key !== key) memo = { key, snap: build(reg.players, comp) };
  return memo.snap;
}

function build(players: RegistryPlayer[], comp: NonNullable<ReturnType<typeof competitionSnapshot>>) {
  const compBy = new Map(comp.players.map((p) => [p.listSrNo, p]));
  const st = buildState();
  const fits = new Map<number, { pos: string; score: number; bench: number; evidence: string; reasons: string[] }[]>();
  for (const p of players) for (const pos of POSITIONS) {
    const s = [pos.req, pos.alt].filter((x): x is Base => !!x).map((r) => suitability(p, reqFor(pos, p.overseas, r))).filter((x) => !!x).sort((a, b) => rankKey(b!) - rankKey(a!))[0];
    if (s && s.score >= LISTED) (fits.get(p.listSrNo) ?? fits.set(p.listSrNo, []).get(p.listSrNo)!).push({ pos: pos.id, score: Math.round(s.score), bench: s.bench ?? 0, evidence: s.evidence, reasons: s.reasons.slice(0, 2) });
  }
  const famOf = new Map(POSITIONS.map((x) => [x.id, x.family]));
  // Every official player has an identity record, scored or not: inclusion never depends on a fit threshold.
  const info = new Map(players.map((p) => {
    const v = valuationFor(p), m = marketFor(p), c = compBy.get(p.listSrNo);
    const fams = new Set((fits.get(p.listSrNo) ?? []).filter((f) => f.score >= CREDIBLE).map((f) => famOf.get(f.pos)));
    const sc = showcaseRow(p.listSrNo);
    return [p.listSrNo, {
      listSrNo: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo, country: p.country, overseas: p.overseas, age: p.age, capped: p.cappedStatus,
      tier: tierOf(p, v.profile), profile: v.profile, multiRole: fams.size >= 2 || fams.has("ar"),
      ability: v.cricketingValue.index, form: v.form.index, reliability: v.evidence.reliability, availability: v.availability.status,
      reserveLakh: p.reservePriceLakh, price: { p10: m.p10, p50: m.p50, p90: m.p90, basis: m.basis }, sold: m.sold,
      outlook: outlookOf(st, p.listSrNo).outlook,
      chasing: (c?.byTeam ?? []).filter((x) => x.level === "primary" || x.level === "secondary").map((x) => x.team),
      scored: fits.has(p.listSrNo), unassessed: sc?.unassessed ?? true,
      v10: getPlayerV10Profile(p.listSrNo),
    }];
  }));

  const positions = POSITIONS.map((pos) => {
    const indKeys = boardKeysForRequirement(reqFor(pos, false));
    const osKeys = boardKeysForRequirement(reqFor(pos, true));
    const v10RankOf = (sr: number) => {
      const isOs = info.get(sr)?.overseas;
      const keys = isOs ? osKeys : indKeys;
      for (const k of keys) {
        const rk = getV10Rank(sr, k);
        if (rk != null) return rk;
      }
      return 9999;
    };
    const rows = [...fits.entries()]
      .flatMap(([sr, fs]) => fs.filter((f) => f.pos === pos.id).map((f) => ({ sr, v10Rank: v10RankOf(sr), ...f })))
      .sort((a, b) => a.v10Rank - b.v10Rank || (b.score + b.bench) - (a.score + a.bench));
    const credible = rows.filter((r) => r.score >= CREDIBLE);
    const candidates = rows.map((r, rank) => {
      const me = info.get(r.sr)!;
      // Comparable = credible, within COMPARABLE fit points, same nationality bucket (an overseas slot is not interchangeable).
      const comparable = credible.filter((o) => o.sr !== r.sr && o.score >= r.score - COMPARABLE && info.get(o.sr)!.overseas === me.overseas);
      // Accelerated-round players come back only if nominated: only Scheduled / Likely shortlisted ones are worth waiting for.
      const later = comparable.filter((o) => info.get(o.sr)!.setNo > me.setNo && RELIABLE.includes(info.get(o.sr)!.outlook));
      // Cheaper means a real saving: at least 20% and ₹20 L below his expected price.
      const laterCheaper = later.filter((o) => { const q = info.get(o.sr)!.price.p50; return q <= me.price.p50 * 0.8 && me.price.p50 - q >= 20; });
      const uncapped = me.capped === "Capped" && me.price.p50 >= 200
        ? credible.filter((o) => info.get(o.sr)!.capped !== "Capped" && info.get(o.sr)!.overseas === me.overseas && o.score >= r.score - UNCAPPED_MARGIN && info.get(o.sr)!.price.p50 <= me.price.p50 / 3) : [];
      const names = (xs: typeof rows) => xs.slice(0, 3).map((o) => `${info.get(o.sr)!.name} (${info.get(o.sr)!.set})`).join(", ");
      let advice: Advice, why: string;
      if (r.score < CREDIBLE) { advice = "Selective"; why = `Fit ${r.score} is below the credible line (${CREDIBLE}); a depth option only.`; }
      else if (uncapped.length) { advice = "Uncapped alternative"; why = `${uncapped.length} uncapped option${uncapped.length > 1 ? "s" : ""} within ${UNCAPPED_MARGIN} fit points at a third of his expected price or less: ${names(uncapped)}.`; }
      else if (laterCheaper.length >= 2) { advice = "Wait for later set"; why = `${laterCheaper.length} comparable, cheaper options come later: ${names(laterCheaper)}.`; }
      else if (rank < 3 && (later.length < 2 || me.chasing.length >= 3)) { advice = "Buy early"; why = later.length < 2 ? `Top-3 fit with ${later.length ? "only one" : "no"} comparable option after his set.` : `Top-3 fit and ${me.chasing.length} franchises target him.`; }
      else { advice = "Selective"; why = later.length ? `${later.length} comparable option${later.length > 1 ? "s" : ""} later (${names(later)}); bid within value.` : "No comparable option later, but he is not a top-3 fit; bid within value."; }
      return { listSrNo: r.sr, fit: r.score as number | null, status: (r.score >= CREDIBLE ? "credible" : "depth") as RoleStatus, evidence: r.evidence, reasons: r.reasons, rank: rank + 1, advice, why, laterComparable: later.length, radar: radarTier(r.score, r.bench, r.evidence, youngTalent(r.sr)), pedigree: pedigreeText(r.sr) };
    });
    const scoredHere = new Set(rows.map((r) => r.sr));
    const extra = players.flatMap((p) => {
      if (scoredHere.has(p.listSrNo)) return [];
      const sc = showcaseRow(p.listSrNo);
      const mine = (sc?.roles ?? []).filter((r) => SHOWCASE_POS[r.role] === pos.id);
      if (!mine.length) return [];
      const projected = mine.every((r) => isProjected(r.status));
      const status: RoleStatus = sc!.unassessed ? "unassessed" : projected ? "developmental" : "conditional";
      const score = Math.max(...mine.map((r) => showcaseRoleScore("balanced", r.role, p.listSrNo) ?? -Infinity));
      return [{ sr: p.listSrNo, status, score: Number.isFinite(score) ? score : null, label: mine.map((r) => r.status).join("; ") }];
    }).sort((a, b) => ["conditional", "developmental", "unassessed"].indexOf(a.status) - ["conditional", "developmental", "unassessed"].indexOf(b.status) || (b.score ?? -1) - (a.score ?? -1) || a.sr - b.sr);
    const unscored = extra.map((x, i) => ({ listSrNo: x.sr, fit: null, status: x.status, evidence: "showcase", reasons: [`Scouting Assessment: ${x.label}`], rank: candidates.length + i + 1,
      advice: "Selective" as Advice, why: x.status === "unassessed" ? "On the scouting watchlist: no scored fit and no showcase assessment yet." : x.status === "developmental" ? "Projected role in CricField scouting: a development option, not a demonstrated one." : "Listed for this role by CricField scouting, but our records give no scored fit: Limited Evidence.",
      laterComparable: 0, radar: null, pedigree: pedigreeText(x.sr), showcaseScore: x.score }));
    const count = (t: Tier) => credible.filter((r) => info.get(r.sr)!.tier === t).length;
    return { id: pos.id, label: pos.label, family: pos.family, credible: credible.length, byTier: { capped: count("Capped international"), uncapped: count("Uncapped domestic"), emerging: count("Emerging prospect") }, unscored: unscored.length, candidates: [...candidates, ...unscored] };
  });

  return {
    meta: { registryVersion: comp.meta.registryVersion, nexusVersion: comp.meta.nexusVersion, builtAt: new Date().toISOString(), teams: comp.meta.teams },
    // Owner within-set orders: used when a set is selected (a separate order from the universal role order).
    setPreferences: withinSetPreferences(),
    rules: {
      fit: `Same suitability score as the auction plan, against a franchise-free version of each position. Credible ${CREDIBLE}+; ${LISTED}–${CREDIBLE - 1} listed as depth.`,
      tiers: "Emerging prospect: valuation profile (age 23 or under, or IPL-emerging). Otherwise capped international or uncapped domestic from the official list.",
      multiRole: "Credible (50+) as an all-rounder, or in both a batting and a bowling position.",
      buyEarly: `Top-3 fit with fewer than two comparable options (within ${COMPARABLE} fit points, same nationality) in later sets, or three or more franchises target him.`,
      wait: "Two or more comparable options come in later sets at least 20% and ₹20 L cheaper.",
      uncapped: `Capped, expected price ₹2 Cr+, and an uncapped player within ${UNCAPPED_MARGIN} fit points costs a third or less.`,
      timing: `Wait and buy-early advice count only later players who are Scheduled (regular rounds) or Likely shortlisted (2+ franchises with a genuine open need). ${FORMAT.note}`,
      caveat: "Expected prices and 'franchises targeting him' come from the auction plan and Nexus simulation; sale chances are not validated.",
      unscored: "After the scored players: players our records cannot score for this position, placed from CricField's scouting assessments. Conditional = a listed role; developmental = projected only; unassessed = scouting watchlist. No fit number is given to them.",
    },
    players: Object.fromEntries([...info.entries()]),
    positions,
  };
}

/** Recruitment Radar, role-specific: S marquee, A+ first choice, A premium alternative, B+ value, B depth, T development. U (unassessed) never reaches the Navigator. */
export function radarTier(fit: number, bench: number, evidence: string, young: string | null): "S" | "A+" | "A" | "B+" | "B" | "T" {
  const first = bench >= 6, top3 = bench >= 3, listed = bench > 0;
  const t = fit >= 75 || (first && fit >= 62) ? "S" : fit >= 66 || (first && fit >= 50) ? "A+" : fit >= 58 || (top3 && fit >= 50) ? "A" : fit >= 52 || listed ? "B+" : "B";
  // A listed prospect whose evidence is still thin is a development target, not depth.
  return young && (t === "B" || (t === "B+" && evidence !== "record")) ? "T" : t;
}
