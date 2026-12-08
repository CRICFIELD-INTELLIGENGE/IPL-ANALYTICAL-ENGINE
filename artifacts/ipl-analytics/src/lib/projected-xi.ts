import type { PlayerBio } from "./aggregates";
import { lookupPlayerPri, type PriBenchmarkData } from "./pri-benchmark";
import type { OfficialPlayer } from "./retention-official-api";
import type { HypotheticalPlayer, SquadRoleGroup, SquadScenario } from "./squad-hq-scenario";

export type NormalizedRole = "batter" | "wicketkeeper" | "all-rounder" | "pace" | "spin" | "bowler";

export interface XiSquadPlayer {
  id: string;
  name: string;
  role: string;
  group: NormalizedRole;
  overseas: boolean;
  country: string | null;
  contractLakh: number | null;
  canKeep: boolean;
  canBowl: boolean;
  bowlingType: "pace" | "spin" | "none";
  isHypothetical: boolean;
  starterScore: number;
  battingOrderScore: number;
  priBat: number | null;
  priBowl: number | null;
}

export interface ProjectedXiResult {
  xi: XiSquadPlayer[];
  bench: XiSquadPlayer[];
  impactSub: XiSquadPlayer | null;
  warnings: string[];
}

function normalizeNameKey(name: string): string {
  return (name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findBio(bios: Record<string, PlayerBio> | undefined, name: string): PlayerBio | undefined {
  if (!bios) return undefined;
  const direct = bios[name] ?? bios[name.toLowerCase()];
  if (direct) return direct;
  const target = normalizeNameKey(name);
  for (const bio of Object.values(bios)) {
    if (normalizeNameKey(bio.playerName) === target || normalizeNameKey(bio.fullName) === target) {
      return bio;
    }
  }
  return undefined;
}

function inferBowlingType(
  group: string,
  bowlStyle: string | null | undefined,
): "pace" | "spin" | "none" {
  const b = (bowlStyle ?? "").toLowerCase();
  if (/spin|break|orthodox|slow|chinaman|wrist/.test(b) || group === "spin") return "spin";
  if (/pace|fast|medium|seam/.test(b) || group === "pace") return "pace";
  if (group === "bowler") return "pace";
  return "none";
}

function classifyPlayer(
  raw: {
    id: string;
    name: string;
    role: string | null;
    group: string;
    overseas: boolean | null;
    country: string | null;
    contractLakh: number | null;
    rar: number | null;
    isHypothetical: boolean;
  },
  bios: Record<string, PlayerBio> | undefined,
  priData: PriBenchmarkData | undefined,
): XiSquadPlayer {
  const bio = findBio(bios, raw.name);
  const pri = lookupPlayerPri(priData, raw.name);

  const bioRole = (bio?.role ?? "").toLowerCase();
  const rawRole = (raw.role ?? "").toLowerCase();
  const bowlStyle = bio?.bowlStyle ?? null;
  let bowlType = inferBowlingType(raw.group, bowlStyle);

  const batBalls = pri?.batting?.pressureBalls ?? 0;
  const bowlBalls = pri?.bowling?.pressureBalls ?? 0;

  let group: NormalizedRole =
    raw.group === "wicketkeeper" ||
    raw.group === "all-rounder" ||
    raw.group === "batter" ||
    raw.group === "pace" ||
    raw.group === "spin" ||
    raw.group === "bowler"
      ? raw.group
      : "batter";

  // Refine role using PlayerBio + PRI telemetry so mislabeled retention entries
  // (e.g. Varun Chakaravarthy marked 'batter' or Bhuvneshwar Kumar marked 'all-rounder') are accurate.
  if (bioRole.includes("wicketkeeper") || bioRole === "wk") {
    group = "wicketkeeper";
  } else if (bioRole.includes("bowler") && !bioRole.includes("all")) {
    bowlType = inferBowlingType("bowler", bowlStyle);
    group = bowlType === "spin" ? "spin" : bowlType === "pace" ? "pace" : "bowler";
  } else if (bioRole.includes("allrounder") || bioRole.includes("all-rounder")) {
    group = "all-rounder";
  } else if (bioRole.includes("batsman") || bioRole.includes("batter")) {
    if (bowlBalls >= 60 && batBalls < bowlBalls * 0.4) {
      bowlType = inferBowlingType("bowler", bowlStyle);
      group = bowlType === "spin" ? "spin" : "pace";
    } else {
      group = "batter";
    }
  } else if (bowlBalls >= 60 && batBalls <= 20) {
    bowlType = inferBowlingType("bowler", bowlStyle);
    group = bowlType === "spin" ? "spin" : "pace";
  }

  // If retention data explicitly says wicketkeeper and bio didn't classify as pure bowler, keep keeper.
  const canKeep = group === "wicketkeeper" || rawRole.includes("keeper");
  const canBowl =
    group === "pace" ||
    group === "spin" ||
    group === "bowler" ||
    group === "all-rounder" ||
    bowlBalls >= 30;

  if (canBowl && bowlType === "none") {
    bowlType = inferBowlingType("bowler", bowlStyle);
    if (bowlType === "none") bowlType = "pace";
  }

  // Starter strength score:
  // 1) Retention/auction contract price is the strongest real-world 2027 starter signal.
  // 2) PRI & RAR break ties and lift proven IPL performers.
  // 3) Hypothetical targets added in My Squad get a competitive starter baseline so fans see them slot in.
  const contractCr = (raw.contractLakh ?? 0) / 100;
  const contractScore = contractCr > 0 ? Math.min(32, contractCr * 1.65 + Math.log1p(contractCr) * 4.5) : 0;
  const priBat = pri?.batting?.pri ?? null;
  const priBowl = pri?.bowling?.pri ?? null;
  const bestPri = Math.max(priBat ?? 0, priBowl ?? 0);
  const priScore = bestPri > 0 ? (bestPri - 45) * 0.22 : 0;
  const rarScore = raw.rar != null ? Math.max(-6, Math.min(12, raw.rar * 0.15)) : 0;
  const hypotheticalBonus = raw.isHypothetical ? 18 : 0;

  const starterScore = Number((contractScore + priScore + rarScore + hypotheticalBonus).toFixed(2));

  // Batting order score (higher = bats higher up the order, 1 -> 11).
  // Specialist batters & WKs lead, followed by batting all-rounders, bowling all-rounders, then bowlers.
  let roleOrderBase = 50;
  if (group === "batter") roleOrderBase = 86;
  else if (group === "wicketkeeper") roleOrderBase = 78;
  else if (group === "all-rounder") {
    const batShare = batBalls + bowlBalls > 0 ? batBalls / (batBalls + bowlBalls) : 0.5;
    roleOrderBase = 48 + batShare * 26;
  } else {
    // Specialist bowlers: batting-capable bowlers (e.g. Rashid, Cummins, Archer) bat 8-9, tailenders 10-11.
    const tailBat = priBat != null ? Math.min(16, (priBat - 30) * 0.25) : 0;
    roleOrderBase = 16 + Math.max(0, tailBat);
  }
  const batSkillBoost = priBat != null && group !== "pace" && group !== "spin" && group !== "bowler"
    ? (priBat - 50) * 0.18
    : 0;
  const contractOrderTiebreak = Math.min(6, contractCr * 0.25);
  const battingOrderScore = Number((roleOrderBase + batSkillBoost + contractOrderTiebreak).toFixed(2));

  return {
    id: raw.id,
    name: raw.name,
    role: bio?.role || raw.role || group,
    group,
    overseas: Boolean(raw.overseas),
    country: raw.country ?? bio?.country ?? null,
    contractLakh: raw.contractLakh,
    canKeep,
    canBowl,
    bowlingType: canBowl ? bowlType : "none",
    isHypothetical: raw.isHypothetical,
    starterScore,
    battingOrderScore,
    priBat,
    priBowl,
  };
}

function buildScenarioPool(
  officialActive: OfficialPlayer[],
  mode: "official" | "scenario",
  scenario?: SquadScenario,
): {
  id: string;
  name: string;
  role: string | null;
  group: SquadRoleGroup | string;
  overseas: boolean | null;
  country: string | null;
  contractLakh: number | null;
  rar: number | null;
  isHypothetical: boolean;
}[] {
  const removed = new Set(mode === "scenario" ? scenario?.removedOfficialIds ?? [] : []);
  const base = officialActive
    .filter((p) => (p.decision === "retained" || p.decision === "traded_in") && !removed.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      group: p.group,
      overseas: p.overseas,
      country: p.country,
      contractLakh: p.contractLakh,
      rar: p.performance?.projection?.rar ?? null,
      isHypothetical: false,
    }));

  if (mode === "scenario" && scenario?.additions.length) {
    const seen = new Set(base.map((p) => p.name.toLowerCase()));
    for (const add of scenario.additions) {
      if (seen.has(add.name.toLowerCase())) continue;
      seen.add(add.name.toLowerCase());
      base.push({
        id: add.id,
        name: add.name,
        role: add.role,
        group: add.group,
        overseas: add.overseas,
        country: add.country,
        contractLakh: null,
        rar: null,
        isHypothetical: true,
      });
    }
  }
  return base;
}

export function buildSquadPool(
  officialActive: OfficialPlayer[],
  mode: "official" | "scenario",
  scenario: SquadScenario | undefined,
  bios: Record<string, PlayerBio> | undefined,
  priData: PriBenchmarkData | undefined,
): XiSquadPlayer[] {
  return buildScenarioPool(officialActive, mode, scenario).map((raw) =>
    classifyPlayer(raw, bios, priData),
  );
}

/**
 * Computes an accurate IPL 2027 Projected XI from the squad pool:
 * - Respects max 4 overseas, >= 1 wicketkeeper, >= 5 bowling options (pace + spin mix), >= 6 batting options
 * - Ranks starters by contract tier + PRI + RAR
 * - Orders the XI into a realistic 1-11 batting lineup
 */
export function computeProjectedXi(pool: XiSquadPlayer[]): ProjectedXiResult {
  const warnings: string[] = [];
  if (pool.length <= 11) {
    const xi = [...pool].sort((a, b) => b.battingOrderScore - a.battingOrderScore);
    return { xi, bench: [], impactSub: null, warnings };
  }

  const ranked = [...pool].sort((a, b) => b.starterScore - a.starterScore);
  const chosenIds = new Set<string>();
  const picked: XiSquadPlayer[] = [];

  const overseasCount = () => picked.filter((p) => p.overseas).length;
  const canPick = (p: XiSquadPlayer) =>
    !chosenIds.has(p.id) && picked.length < 11 && (!p.overseas || overseasCount() < 4);

  const pickPlayer = (p: XiSquadPlayer | undefined) => {
    if (!p || !canPick(p)) return false;
    chosenIds.add(p.id);
    picked.push(p);
    return true;
  };

  // 1. Ensure at least 1 wicketkeeper
  const bestKeeper = ranked.find((p) => p.canKeep);
  if (bestKeeper) pickPlayer(bestKeeper);
  else warnings.push("No specialist wicketkeeper in squad pool.");

  // 2. Ensure core bowling balance: at least 2 pacers & 1 spinner, and >= 5 bowling options total
  const pacers = ranked.filter((p) => p.bowlingType === "pace");
  const spinners = ranked.filter((p) => p.bowlingType === "spin");
  for (const p of pacers.slice(0, 2)) pickPlayer(p);
  if (spinners[0]) pickPlayer(spinners[0]);

  const bowlersNeeded = Math.max(0, 5 - picked.filter((p) => p.canBowl).length);
  if (bowlersNeeded > 0) {
    let added = 0;
    for (const p of ranked) {
      if (added >= bowlersNeeded) break;
      if (p.canBowl && pickPlayer(p)) added++;
    }
  }

  // 3. Ensure at least 6 batting options (batters, keepers, all-rounders)
  const battersNeeded = Math.max(
    0,
    6 - picked.filter((p) => p.group === "batter" || p.group === "wicketkeeper" || p.group === "all-rounder").length,
  );
  if (battersNeeded > 0) {
    let added = 0;
    for (const p of ranked) {
      if (added >= battersNeeded) break;
      if ((p.group === "batter" || p.group === "wicketkeeper" || p.group === "all-rounder") && pickPlayer(p)) {
        added++;
      }
    }
  }

  // 4. Fill remaining XI spots with highest-rated available players (respecting 4 overseas cap)
  for (const p of ranked) {
    if (picked.length >= 11) break;
    pickPlayer(p);
  }

  // Fallback if overseas cap prevented reaching 11 (e.g. if constraints picked 4 overseas early)
  if (picked.length < 11) {
    for (const p of ranked) {
      if (picked.length >= 11) break;
      if (!chosenIds.has(p.id) && !p.overseas) {
        chosenIds.add(p.id);
        picked.push(p);
      }
    }
  }

  const xi = [...picked].sort((a, b) => b.battingOrderScore - a.battingOrderScore);
  const bench = ranked.filter((p) => !chosenIds.has(p.id));
  const osInXi = xi.filter((p) => p.overseas).length;
  const impactSub = bench.find((p) => !p.overseas || osInXi < 4) ?? null;

  if (xi.filter((p) => p.canBowl).length < 5) {
    warnings.push("Fewer than 5 bowling options in XI — consider swapping in an all-rounder or bowler.");
  }

  return { xi, bench, impactSub, warnings };
}
