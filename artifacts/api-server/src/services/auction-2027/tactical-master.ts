// 282-Player Tactical Master Reconciliation Layer
// Imports and validates all 282 player records (39 sets, lots 1..282) directly from
// tactical-master-282.json (generated from CricField_Tactical_Master_282_TACTICAL_COMPLETE.xlsx).
//
// Core data-integrity & evidence separation rules:
// 1. "Nill" in the workbook is normalized to null / empty (unavailable or non-applicable, NEVER zero ability).
// 2. Separate: tactical eligibility, statistical sample coverage, observed performance,
//    scouting assessment, identity integrity, and IPL readiness (no blanket "Provisional" labels
//    or arbitrary numeric confidence-multiplier penalties).
// 3. Preserve official registration (country, specialism, battingHand, registeredBowlingStyle) separately
//    from functional classifications (e.g., Ben Stokes multi-role; Kumar Kartikeya orthodox + wrist-spin;
//    Luckyraj Vaghela registered pace vs external off-spin discrepancy).
// 4. Never auto-merge conflicting identities: quarantine Rohit Kumar (#273) & Siddhant Bansal (#281),
//    and restrict automatic external ID linkage for Ajay Yadav (#253).
// 5. Missing Cricsheet/T20 data != poor player quality; domestic scouting players remain eligible.

import tacticalMasterJson from "../../../data/auction-2027/tactical-master-282.json";
import type { RegistryPlayer } from "./registry";

export type PhaseTag = "pp" | "mid" | "death";
export type ArOrientation = "batting-first" | "bowling-first" | "dual-skill" | null;
export type TacticalEligibility = "eligible" | "conditional_role_conflict" | "identity_hold";
export type IplReadinessTier =
  | "established"
  | "emerging_ready"
  | "scouting_mapped"
  | "cross_format"
  | "identity_hold";

export type ReviewStatus =
  | "Mapped — usable archive"
  | "Mapped — limited sample"
  | "Mapped — historical/profile evidence"
  | "Mapped — external match evidence"
  | "Mapped — external scorecards"
  | "Mapped — external scouting"
  | "Mapped — archive and scouting"
  | "Mapped — scouting profile"
  | "Mapped — phase suitability assessment"
  | "Mapped — role/style discrepancy noted"
  | "Mapped — external ID linkage restricted"
  | "Mapped — registration/profile only"
  | "Registration — external identity unresolved";

export interface RawTacticalMasterRow {
  lot: number;
  setNo: number;
  setCode: string;
  name: string;
  age: number | null;
  country: string;
  stateAssociation: string | null;
  cappedStatus: string;
  registeredCategory: string;
  battingHand: string | null;
  registeredBowlingStyle: string | null;
  basePriceLakh: number;
  primarySkill: string | null;
  secondarySkill: string | null;
  primaryBatPositions: string[];
  altBatPositions: string[];
  primaryBowlPhases: PhaseTag[];
  altBowlPhases: PhaseTag[];
  arOrientation: string | null;
  tacticalSkillset: string[];
  wicketkeeping: string | null;
  profileSources: string[];
  officialRegistrationSource: string | null;
  t20SampleCoverage: string | null;
  recentT20Snapshot: string | null;
  additionalEvidence: string | null;
  scoutingStrengths: string | null;
  engineGuidance: string | null;
  performanceSources: string[];
  reviewStatus: string | null;
  auctionSeason?: number;
  excludeFromBowlingPools?: boolean;
}

export interface IdentitySafeguard {
  quarantined: boolean;
  allowAutoJoin: boolean;
  roleConflict: boolean;
  reason: string | null;
}

export interface TacticalProfile {
  lot: number;
  setNo: number;
  setCode: string;
  name: string;
  // Official registration (preserved separately from functional classifications)
  official: {
    country: string;
    overseas: boolean;
    stateAssociation: string | null;
    age: number | null;
    cappedStatus: string;
    registeredCategory: string;
    battingHand: string | null;
    registeredBowlingStyle: string | null;
    basePriceLakh: number;
  };
  // Functional & multi-role tactical classifications
  primarySkill: string;
  secondarySkill: string | null;
  primaryBatPositions: string[];
  altBatPositions: string[];
  primaryBowlPhases: PhaseTag[];
  altBowlPhases: PhaseTag[];
  functionalBowlingStyles: string[];
  arOrientation: ArOrientation;
  arOrientationDetail: string | null;
  tacticalSkillset: string[];
  wicketkeeping: "Wicketkeeper" | "Occasional keeping" | "Registered WK only" | null;
  // Separated evidence, eligibility & integrity dimensions
  tacticalEligibility: TacticalEligibility;
  iplReadiness: IplReadinessTier;
  reviewStatus: ReviewStatus;
  t20SampleCoverage: string;
  hasUsableT20Sample: boolean;
  crossFormatOnly: boolean;
  recentT20Snapshot: string | null;
  additionalEvidence: string | null;
  scoutingStrengths: string | null;
  engineGuidance: string | null;
  profileSources: string[];
  officialRegistrationSource: string | null;
  performanceSources: string[];
  identitySafeguard: IdentitySafeguard;
  auctionSeason: number;
  excludeFromBowlingPools: boolean;
}

interface RawMasterFile {
  version: string;
  source: string;
  auctionSeason?: number;
  count: number;
  setsCount?: number;
  players: RawTacticalMasterRow[];
}

const RAW_FILE = tacticalMasterJson as unknown as RawMasterFile;
const BY_LOT = new Map<number, RawTacticalMasterRow>();

export function getTacticalMasterVersion(): string {
  return RAW_FILE?.version ?? "unknown";
}

export function validateTacticalMaster282(): {
  valid: boolean;
  version: string;
  count: number;
  setsCount: number;
  errors: string[];
} {
  const errors: string[] = [];
  const rows = RAW_FILE?.players ?? [];
  if (rows.length !== 282) {
    errors.push(`Expected 282 rows in tactical-master-282.json, found ${rows.length}`);
  }
  const seen = new Set<number>();
  const sets = new Set<number>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.lot !== i + 1) errors.push(`Row ${i} has lot ${r.lot}, expected ${i + 1}`);
    if (seen.has(r.lot)) errors.push(`Duplicate lot ${r.lot}`);
    seen.add(r.lot);
    sets.add(r.setNo);
    if (!r.name || !r.setCode || !r.country || !(r.basePriceLakh > 0)) {
      errors.push(`Lot ${r.lot} missing required registration field`);
    }
    if (!r.primarySkill) {
      errors.push(`Lot ${r.lot} (${r.name}) missing primarySkill`);
    }
    if (r.reviewStatus?.startsWith("Provisional") || r.reviewStatus?.startsWith("Pending")) {
      errors.push(`Lot ${r.lot} retains stale status: ${r.reviewStatus}`);
    }
  }
  if (sets.size !== 39) {
    errors.push(`Expected 39 sets in tactical-master-282.json, found ${sets.size}`);
  }
  return {
    valid: errors.length === 0,
    version: getTacticalMasterVersion(),
    count: rows.length,
    setsCount: sets.size,
    errors,
  };
}

for (const row of RAW_FILE.players ?? []) {
  BY_LOT.set(row.lot, row);
}

export function getRawTacticalMasterRows(): readonly RawTacticalMasterRow[] {
  return RAW_FILE.players;
}

function normalizeArOrientation(raw: string | null): ArOrientation {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low.includes("dual")) return "dual-skill";
  if (low.includes("batting-first")) return "batting-first";
  if (low.includes("bowling-first")) return "bowling-first";
  return null;
}

function normalizeWicketkeeping(raw: string | null): TacticalProfile["wicketkeeping"] {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low.includes("occasional")) return "Occasional keeping";
  if (low.includes("registered wk")) return "Registered WK only";
  if (low.includes("wicketkeeper")) return "Wicketkeeper";
  return null;
}

function deriveFunctionalBowlingStyles(row: RawTacticalMasterRow): string[] {
  const styles = new Set<string>();
  const add = (s: string | null | undefined) => {
    if (s && s.trim() && s.trim().toLowerCase() !== "nill") styles.add(s.trim());
  };
  const combined = [row.primarySkill, row.secondarySkill, ...row.tacticalSkillset].filter(Boolean).join(" ").toLowerCase();
  if (/left[- ]arm.*orthodox|sla/i.test(combined)) add("LEFT ARM Orthodox");
  if (/left[- ]arm.*wrist|unorthodox|chinaman/i.test(combined)) add("LEFT ARM Unorthodox");
  if (/leg[- ]?spin|legbreak/i.test(combined)) add("RIGHT ARM Legbreak");
  if (/off[- ]?spin|offbreak/i.test(combined)) add("RIGHT ARM Offbreak");
  if (/left[- ]arm.*fast|left[- ]arm.*medium|left[- ]arm.*pace/i.test(combined)) add("LEFT ARM Fast");
  if (styles.size === 0 && row.registeredBowlingStyle) {
    add(row.registeredBowlingStyle);
  } else if (row.registeredBowlingStyle && row.reviewStatus !== "Mapped — role/style discrepancy noted") {
    add(row.registeredBowlingStyle);
  }
  return [...styles];
}

function deriveReadiness(row: RawTacticalMasterRow, p: RegistryPlayer, hasUsableT20: boolean): IplReadinessTier {
  if (row.reviewStatus === "Registration — external identity unresolved") return "identity_hold";
  if ((p.iplCaps ?? 0) >= 15 || (p.t20Caps ?? 0) >= 15) return "established";
  const cov = (row.t20SampleCoverage ?? "").toLowerCase();
  if (hasUsableT20 || cov.includes("usable")) return "emerging_ready";
  if (row.additionalEvidence && !row.recentT20Snapshot) return "cross_format";
  return "scouting_mapped";
}

function buildIdentitySafeguard(row: RawTacticalMasterRow, p: RegistryPlayer): IdentitySafeguard {
  const rs = row.reviewStatus ?? "";
  if (rs === "Registration — external identity unresolved") {
    return {
      quarantined: true,
      allowAutoJoin: false,
      roleConflict: false,
      reason: row.engineGuidance ?? row.scoutingStrengths ?? "External identity unresolved; registration fields only.",
    };
  }
  if (rs === "Mapped — external ID linkage restricted") {
    return {
      quarantined: false,
      allowAutoJoin: false,
      roleConflict: false,
      reason: row.engineGuidance ?? "External ID linkage restricted; do not auto-join namesake records.",
    };
  }
  if (rs === "Mapped — role/style discrepancy noted") {
    return {
      quarantined: false,
      allowAutoJoin: p.identity.status === "matched",
      roleConflict: true,
      reason: row.engineGuidance ?? row.scoutingStrengths ?? "Registered style differs from external scouting classification.",
    };
  }
  return {
    quarantined: false,
    allowAutoJoin: p.identity.status === "matched",
    roleConflict: false,
    reason: null,
  };
}

/**
 * Reconciles a RegistryPlayer with the 282-player ENGINE_READY tactical master workbook.
 * Preserves official registration fields separately from functional classifications and separates
 * tactical eligibility, statistical coverage, observed performance, scouting, and identity integrity.
 */
export function buildTacticalProfile(p: RegistryPlayer): TacticalProfile {
  const row = BY_LOT.get(p.listSrNo);
  if (!row) {
    throw new Error(`Missing lot #${p.listSrNo} (${p.displayName}) in tactical-master-282.json`);
  }

  const cov = (row.t20SampleCoverage ?? "No recent T20 sample").trim();
  const hasUsableT20Sample =
    /usable/i.test(cov) || (p.form?.totalMatches ?? p.external?.form?.totalMatches ?? 0) >= 8;
  const crossFormatOnly = Boolean(row.additionalEvidence && !row.recentT20Snapshot && !p.form);
  const reviewStatus = (row.reviewStatus ?? "Mapped — registration/profile only") as ReviewStatus;
  const identitySafeguard = buildIdentitySafeguard(row, p);

  const tacticalEligibility: TacticalEligibility = identitySafeguard.quarantined
    ? "identity_hold"
    : identitySafeguard.roleConflict
      ? "conditional_role_conflict"
      : "eligible";

  return {
    lot: row.lot,
    setNo: row.setNo,
    setCode: row.setCode,
    name: row.name,
    official: {
      country: row.country,
      overseas: row.country.toLowerCase() !== "india",
      stateAssociation: row.stateAssociation,
      age: row.age ?? p.age,
      cappedStatus: row.cappedStatus,
      registeredCategory: row.registeredCategory,
      battingHand: row.battingHand,
      registeredBowlingStyle: row.registeredBowlingStyle,
      basePriceLakh: row.basePriceLakh,
    },
    primarySkill: row.primarySkill ?? (row.registeredCategory === "Batter" ? "Batting" : row.registeredCategory),
    secondarySkill: row.secondarySkill,
    primaryBatPositions: row.primaryBatPositions,
    altBatPositions: row.altBatPositions,
    primaryBowlPhases: row.primaryBowlPhases,
    altBowlPhases: row.altBowlPhases,
    functionalBowlingStyles: deriveFunctionalBowlingStyles(row),
    arOrientation: normalizeArOrientation(row.arOrientation),
    arOrientationDetail: row.arOrientation,
    tacticalSkillset: row.tacticalSkillset,
    wicketkeeping: normalizeWicketkeeping(row.wicketkeeping),
    tacticalEligibility,
    iplReadiness: deriveReadiness(row, p, hasUsableT20Sample),
    reviewStatus,
    t20SampleCoverage: cov,
    hasUsableT20Sample,
    crossFormatOnly,
    recentT20Snapshot: row.recentT20Snapshot,
    additionalEvidence: row.additionalEvidence,
    scoutingStrengths: row.scoutingStrengths,
    engineGuidance: row.engineGuidance,
    profileSources: row.profileSources,
    officialRegistrationSource: row.officialRegistrationSource,
    performanceSources: row.performanceSources,
    identitySafeguard,
    auctionSeason: row.auctionSeason ?? RAW_FILE.auctionSeason ?? 2027,
    excludeFromBowlingPools: Boolean(row.excludeFromBowlingPools),
  };
}
