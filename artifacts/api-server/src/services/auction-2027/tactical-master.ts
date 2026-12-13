// 282-Player Tactical Master Reconciliation Layer
// Reconciles the official 282-player IPL 2027 auction registry (39 sets, lots 1..282) with
// CricField_Tactical_Master_FINAL_282.xlsx tactical classifications, multi-role tags,
// supplementary domestic/U19/emerging evidence, reconciled review statuses, and identity safeguards.
//
// Core data-integrity rules:
// 1. "Nill" means unavailable / non-applicable, NEVER zero ability.
// 2. Distinguish confirmed roles, observed deployment, and projected tactical capabilities.
// 3. Preserve official registration (country, specialism, battingHand, bowlingStyle) separately
//    from functional classifications (e.g., Ben Stokes as pace AR + middle-order + alt opener;
//    Kumar Kartikeya as orthodox + wrist-spin; Luckyraj Vaghela's pace vs off-spin conflict).
// 4. Never auto-merge conflicting identities: quarantine Rohit Kumar (#273) & Siddhant Bansal (#281),
//    and retain identity-linkage safeguards for Ajay Yadav (#253).
// 5. Missing T20 stats != lack of talent; U19/FC != guaranteed IPL readiness.

import type { RegistryPlayer } from "./registry";

export type PhaseTag = "pp" | "mid" | "death";
export type ArOrientation = "batting-first" | "bowling-first" | "dual-skill" | null;
export type EvidenceTier = "confirmed" | "observed" | "projected" | "provisional" | "role_conflict" | "identity_hold";

export type ReviewStatus =
  | "Mapped — usable archive"
  | "Mapped — limited sample"
  | "Mapped — historical/profile evidence"
  | "Mapped — external match evidence"
  | "Mapped — external scorecards"
  | "Mapped — external scouting"
  | "Mapped — registration/profile only"
  | "Provisional — archive/scouting"
  | "Provisional — scouting classification"
  | "Provisional — projected phase"
  | "Provisional — identity linkage"
  | "Review — role/style conflict"
  | "Hold — identity unresolved";

export interface IdentitySafeguard {
  quarantined: boolean;
  allowAutoJoin: boolean;
  reason: string | null;
}

export interface TacticalProfile {
  lot: number;
  setNo: number;
  setCode: string;
  name: string;
  // Official registration (preserved separately from functional)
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
  tacticalSkillset: string[];
  wicketkeeping: "Wicketkeeper" | "Occasional keeping" | "Registered WK only" | null;
  // Evidence & integrity
  evidenceTier: EvidenceTier;
  reviewStatus: ReviewStatus;
  hasUsableT20Sample: boolean;
  crossFormatOnly: boolean;
  iplReadinessConfidence: number; // 0..1 calibrated confidence (never 0 just for missing stats)
  recentT20Snapshot: string | null;
  additionalEvidence: string | null;
  scoutingStrengths: string | null;
  engineGuidance: string | null;
  identitySafeguard: IdentitySafeguard;
}

export interface TacticalOverride {
  primarySkill?: string;
  secondarySkill?: string | null;
  primaryBatPositions?: string[];
  altBatPositions?: string[];
  primaryBowlPhases?: PhaseTag[];
  altBowlPhases?: PhaseTag[];
  functionalBowlingStyles?: string[];
  arOrientation?: ArOrientation;
  tacticalSkillset?: string[];
  wicketkeeping?: TacticalProfile["wicketkeeping"];
  evidenceTier?: EvidenceTier;
  reviewStatus?: ReviewStatus;
  crossFormatOnly?: boolean;
  recentT20Snapshot?: string | null;
  additionalEvidence?: string | null;
  scoutingStrengths?: string | null;
  engineGuidance?: string | null;
  identitySafeguard?: IdentitySafeguard;
}

/**
 * Curated overrides from CricField_Tactical_Master_FINAL_282.xlsx.
 * Covers multi-role players, CSK Strategy Deck targets, pace-pair Route A/B pools,
 * accelerated nomination pools, and all identity-hold / role-conflict lots.
 */
export const TACTICAL_OVERRIDES: Record<number, TacticalOverride> = {
  // Set 1 (BA1)
  1: { primarySkill: "Batting", primaryBatPositions: ["5-6"], altBatPositions: ["4", "7"], tacticalSkillset: ["Middle-order power hitter", "Finisher"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  2: { primarySkill: "Batting", secondarySkill: "Supplementary medium pace", primaryBatPositions: ["4-5"], altBatPositions: ["1-2", "3", "6"], tacticalSkillset: ["Flexible middle-order innings builder", "Acceleration"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  3: { primarySkill: "Batting", primaryBatPositions: ["1-2"], altBatPositions: ["3"], tacticalSkillset: ["Explosive opener", "Powerplay aggression"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  4: { primarySkill: "Batting", secondarySkill: "Occasional off-spin", primaryBatPositions: ["3"], altBatPositions: ["1-2", "4"], tacticalSkillset: ["Top-order innings builder", "Attacking No. 3"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },
  5: { primarySkill: "Batting", primaryBatPositions: ["1-2"], tacticalSkillset: ["Opening innings builder", "Strike rotation", "Acceleration"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  6: { primarySkill: "Batting", primaryBatPositions: ["3", "5-6"], altBatPositions: ["4", "7", "1-2 (historical)"], tacticalSkillset: ["Left-handed No. 3", "IPL finisher", "Middle-order power"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  7: { primarySkill: "Batting", primaryBatPositions: ["1-2"], tacticalSkillset: ["Left-handed opening batter"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },

  // Set 2 (AL1)
  8: {
    primarySkill: "Batting", secondarySkill: "Pace bowling", primaryBatPositions: ["4-5"], altBatPositions: ["1-2", "3", "6"],
    primaryBowlPhases: ["mid", "death"], altBowlPhases: ["pp"], arOrientation: "batting-first",
    tacticalSkillset: ["Flexible top/middle-order batter", "Proven IPL opener", "Acceleration", "Seam support"],
    reviewStatus: "Mapped — historical/profile evidence", evidenceTier: "projected",
  },
  9: { primarySkill: "Batting", secondarySkill: "Off-spin", primaryBatPositions: ["3-5"], altBatPositions: ["6"], primaryBowlPhases: ["mid"], arOrientation: "batting-first", tacticalSkillset: ["Flexible top/middle-order batter", "Supplementary off-spin"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },
  10: { primarySkill: "Batting", secondarySkill: "Pace bowling", primaryBatPositions: ["6-7"], altBatPositions: ["5"], primaryBowlPhases: ["mid", "death"], altBowlPhases: ["pp"], arOrientation: "batting-first", tacticalSkillset: ["Left-handed finisher", "Power hitting", "Support seam"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  11: { primarySkill: "Pace bowling", secondarySkill: "Lower-order batting", primaryBatPositions: ["7-9"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], arOrientation: "bowling-first", tacticalSkillset: ["Left-arm opening bowler", "Lower-order batting"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  12: { primarySkill: "Pace bowling", secondarySkill: "Lower-order batting", primaryBatPositions: ["7-8"], altBatPositions: ["6"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], arOrientation: "bowling-first", tacticalSkillset: ["New-ball swing", "Death seam", "Lower-order batting"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },
  13: { primarySkill: "Batting", secondarySkill: "Left-arm orthodox spin", primaryBatPositions: ["1-3"], primaryBowlPhases: ["mid"], arOrientation: "batting-first", tacticalSkillset: ["Left-handed top-order batter", "Supplementary orthodox spin"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  14: { primarySkill: "Pace bowling", secondarySkill: "Lower-order batting", primaryBatPositions: ["7-8"], altBatPositions: ["6", "9-10"], primaryBowlPhases: ["mid", "death"], altBowlPhases: ["pp"], arOrientation: "bowling-first", tacticalSkillset: ["Variation seam", "Slower balls", "Lower-order hitting"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  15: { primarySkill: "Leg-spin", secondarySkill: "Attacking batting", primaryBatPositions: ["7-8"], altBatPositions: ["4-6"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], arOrientation: "bowling-first", tacticalSkillset: ["Attacking leg-spinner", "Googly", "Lower-order hitting"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },

  // Set 4 (FA1) — Marquee Pace Set
  20: { primarySkill: "Right-arm pace", primaryBatPositions: ["9"], altBatPositions: ["8", "10-11"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["New-ball seam", "Hard lengths"], reviewStatus: "Mapped — historical/profile evidence", evidenceTier: "projected" },
  21: { primarySkill: "Right-arm pace", primaryBatPositions: ["9-11"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["High pace", "Hard lengths"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  22: { primarySkill: "Right-arm pace", primaryBatPositions: ["9-10"], primaryBowlPhases: ["death"], altBowlPhases: ["mid", "pp"], tacticalSkillset: ["Wide yorkers", "Wicket-taking pace"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  23: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting", primaryBatPositions: ["7-9"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["New-ball swing", "Variations", "Lower-order batting utility"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  24: { primarySkill: "Left-arm pace", primaryBatPositions: ["10-11"], altBatPositions: ["9"], primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], tacticalSkillset: ["Left-arm angle", "Cutters", "Slower balls"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  25: { primarySkill: "Right-arm pace", primaryBatPositions: ["10-11"], primaryBowlPhases: ["death"], altBowlPhases: ["mid", "pp"], tacticalSkillset: ["Sling action", "Yorkers"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  26: { primarySkill: "Left-arm pace", primaryBatPositions: ["9"], altBatPositions: ["10"], primaryBowlPhases: ["pp"], altBowlPhases: ["death", "mid"], tacticalSkillset: ["Left-arm swing", "Early wickets"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  27: { primarySkill: "Right-arm pace", primaryBatPositions: ["9-11"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["New-ball seam", "Wicket-taking pace"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },

  // Set 5 (SP1)
  28: { primarySkill: "Right-arm off-spin", primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], tacticalSkillset: ["Mystery spin", "New-ball wicket-taking", "Middle-over variations"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  30: { primarySkill: "Right-arm off-spin", primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], tacticalSkillset: ["Mystery spin", "Carrom ball", "Multi-phase deployment"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  31: { primarySkill: "Right-arm off-spin", primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], tacticalSkillset: ["Mystery spin", "Carrom ball", "Googly", "New-ball control"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },

  // Set 6 (UBA1) — LHB opportunity
  33: { primarySkill: "Batting", secondarySkill: "Supplementary left-arm orthodox", primaryBatPositions: ["4-7"], altBatPositions: ["2-3"], primaryBowlPhases: ["mid"], altBowlPhases: ["death"], tacticalSkillset: ["Left-handed middle-order hitter", "Finisher", "Supplementary spin"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  34: { primarySkill: "Batting", secondarySkill: "Supplementary off-spin", primaryBatPositions: ["3-4"], altBatPositions: ["1-2", "5"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], tacticalSkillset: ["Flexible top/middle order", "Innings builder", "Acceleration", "Supplementary off-spin"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },

  // Set 7 (UAL1) — Scarce Indian All-Rounders
  40: {
    primarySkill: "Left-arm orthodox", secondarySkill: "Batting", primaryBatPositions: ["5-6"], altBatPositions: ["7"],
    primaryBowlPhases: ["mid"], arOrientation: "bowling-first",
    tacticalSkillset: ["Left-arm orthodox", "Arm ball", "Emerging middle-order power hitter", "Finishing"],
    recentT20Snapshot: "Last 12m: 4 matches; 124 runs / 4 innings, SR 253.06; 0 wickets / 1 innings, econ 9.",
    additionalEvidence: "SMAT 2026: 84 off 29 vs Odisha (14 Nov), 28 off 14 vs Hyderabad (24 Nov); India U19 World Cup 2026 bowling role.",
    scoutingStrengths: "Recognised youth spin all-rounder; recent senior batting breakout. Four-over IPL bowling reliability remains unestablished.",
    reviewStatus: "Mapped — limited sample", evidenceTier: "observed",
  },
  41: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting", primaryBatPositions: ["8-9"], altBatPositions: ["5"], primaryBowlPhases: ["death"], altBowlPhases: ["pp", "mid"], arOrientation: "bowling-first", tacticalSkillset: ["Seam wicket-taker", "Multi-phase deployment", "Lower-order utility"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  43: {
    primarySkill: "Right-arm pace", secondarySkill: "Finishing batting", primaryBatPositions: ["6-7"],
    primaryBowlPhases: ["death"], altBowlPhases: ["mid", "pp"], arOrientation: "bowling-first",
    tacticalSkillset: ["Death bowling", "Knuckle ball", "Lower-order power hitting", "Spin attacking"],
    recentT20Snapshot: "Provisional audit — Last 12m: 16 matches; 238 runs / 13 innings, SR 175; 12 wickets / 15 innings, econ 9.77.",
    additionalEvidence: "Maharaja 2026: 60 off 22 vs Bengaluru Blasters; Maharaja 2023: 22 wickets; SMAT 2026 reported death economy 6.57.",
    reviewStatus: "Provisional — archive/scouting", evidenceTier: "provisional",
  },
  44: {
    primarySkill: "Batting", secondarySkill: "Supplementary leg-spin", primaryBatPositions: ["4-5"], altBatPositions: ["6-7"],
    altBowlPhases: ["mid", "death"], arOrientation: "batting-first",
    tacticalSkillset: ["Middle-order power hitting", "Flexible finishing", "Occasional leg-spin"],
    engineGuidance: "Separate batting alternative, NOT a frontline spin all-rounder.",
    reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed",
  },
  45: {
    primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting", primaryBatPositions: ["6-7"],
    primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], arOrientation: "bowling-first",
    tacticalSkillset: ["Left-arm spin", "Lower-middle-order hitting", "Multi-phase support"],
    recentT20Snapshot: "Last 12m: 13 matches; 165 runs / 12 innings, SR 122.22; 6 wickets / 8 innings, econ 8.35.",
    additionalEvidence: "Ranji 2026: seven-wicket haul; UP T20 2025: 320 runs off 206 balls (SR 155.34).",
    reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed",
  },
  46: {
    primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting", primaryBatPositions: ["8-9"],
    primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], arOrientation: "bowling-first",
    tacticalSkillset: ["New-ball wicket-taking", "Multi-phase seam", "Lower-order hitting"],
    reviewStatus: "Provisional — archive/scouting", evidenceTier: "provisional",
  },

  // Set 9 (UFA1) — Indian Pace Recovery
  58: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order hitting", primaryBatPositions: ["7-8"], altBatPositions: ["6"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["New-ball wicket-taking", "Supplementary lower-order batting"], reviewStatus: "Provisional — archive/scouting", evidenceTier: "provisional" },
  59: { primarySkill: "Left-arm pace", primaryBowlPhases: ["pp"], tacticalSkillset: ["New-ball swing and seam", "High pace", "Varied lengths"], reviewStatus: "Provisional — archive/scouting", evidenceTier: "provisional" },
  62: { primarySkill: "Right-arm pace", primaryBatPositions: ["9"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["New-ball inswing", "All-phase deployment", "Late-innings wickets"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  63: { primarySkill: "Right-arm pace", primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["New-ball swing", "Slower-ball variations", "Late-innings wicket-taking"], additionalEvidence: "SMAT 2026: 23 wickets in 11 matches, economy 7.82; Player of Tournament. PP: 9 wkts (6.95 econ); overs 17-20: 12 wkts (9.14 econ).", reviewStatus: "Provisional — archive/scouting", evidenceTier: "provisional" },

  // Set 10 (USP1) — Multi-style spinner example
  68: {
    primarySkill: "Left-arm spin (orthodox / wrist)",
    functionalBowlingStyles: ["Left-arm orthodox", "Left-arm wrist-spin"],
    primaryBatPositions: ["10"], altBatPositions: ["9"], primaryBowlPhases: ["mid"], altBowlPhases: ["death", "pp"],
    tacticalSkillset: ["Left-arm orthodox and wrist-spin", "Variation and control"],
    engineGuidance: "Eligible for both left-arm orthodox and wrist-spin pools.",
    reviewStatus: "Mapped — limited sample", evidenceTier: "observed",
  },

  // Set 12 (FA2) — Overseas Pace Recovery
  80: { primarySkill: "Right-arm pace", primaryBatPositions: ["11"], primaryBowlPhases: ["mid"], altBowlPhases: ["death", "pp"], tacticalSkillset: ["High pace", "Hard lengths", "Middle-over wickets"], reviewStatus: "Mapped — historical/profile evidence", evidenceTier: "projected" },
  81: { primarySkill: "Right-arm pace", primaryBatPositions: ["11"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], tacticalSkillset: ["Express pace", "Wicket-taking", "Developing multi-phase deployment"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  82: { primarySkill: "Right-arm pace", primaryBatPositions: ["9-11"], primaryBowlPhases: ["pp"], altBowlPhases: ["death", "mid"], tacticalSkillset: ["Express pace", "New-ball wickets", "Multi-phase seam"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  85: { primarySkill: "Right-arm pace", primaryBatPositions: ["11"], primaryBowlPhases: ["pp"], altBowlPhases: ["death", "mid"], tacticalSkillset: ["Wicket-taking pace", "New-ball strike option"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  86: { primarySkill: "Left-arm pace", primaryBatPositions: ["9-11"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["Left-arm angle", "New-ball wicket-taking", "Late-over deployment"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },

  // Accelerated Round Pools (Lots 88-282)
  96: { primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["5"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  101: { primarySkill: "Batting + Right-arm pace", primaryBatPositions: ["6"], altBatPositions: ["5"], primaryBowlPhases: ["mid", "death"], altBowlPhases: ["pp"], arOrientation: "dual-skill", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  112: { primarySkill: "Left-arm pace", primaryBatPositions: ["9", "10"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["Left-arm angle", "New-ball and death deployment"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  117: { primarySkill: "Left-arm pace", primaryBowlPhases: ["mid"], tacticalSkillset: ["Left-arm seam", "Middle-over breakthroughs"], reviewStatus: "Mapped — external scouting", evidenceTier: "observed" },
  119: { primarySkill: "Right-arm pace", primaryBowlPhases: ["death"], altBowlPhases: ["pp", "mid"], tacticalSkillset: ["Death-over deployment", "Domestic pace"], reviewStatus: "Mapped — limited sample", evidenceTier: "observed" },
  128: { primarySkill: "Left-arm pace", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["6", "7"], altBatPositions: ["8"], primaryBowlPhases: ["death"], altBowlPhases: ["pp", "mid"], arOrientation: "bowling-first", reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  130: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["8"], altBatPositions: ["6", "7", "9"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], arOrientation: "bowling-first", reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  135: { primarySkill: "Right-arm pace", primaryBatPositions: ["10", "11"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["Tall seam bowler", "Bounce", "Multi-phase use"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  136: { primarySkill: "Left-arm pace", primaryBatPositions: ["10"], altBatPositions: ["9", "11"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["Left-arm swing and angle"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  137: { primarySkill: "Left-arm pace", primaryBatPositions: ["11"], altBatPositions: ["10"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["Left-arm swing", "Powerplay and death"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  139: { primarySkill: "Right-arm pace", primaryBatPositions: ["10", "11"], primaryBowlPhases: ["pp", "mid", "death"], tacticalSkillset: ["Multi-phase seam", "Strong wicket-taking sample"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  142: {
    primarySkill: "Left-arm orthodox spin", secondarySkill: "Lower/middle-order batting", primaryBatPositions: ["5"], primaryBowlPhases: ["mid"],
    functionalBowlingStyles: ["Left-arm orthodox"], arOrientation: "bowling-first",
    engineGuidance: "Official style is unorthodox; functional profile reports orthodox; keep separate.",
    reviewStatus: "Review — role/style conflict", evidenceTier: "role_conflict",
  },
  151: { primarySkill: "Right-arm pace", arOrientation: "bowling-first", reviewStatus: "Review — role/style conflict", evidenceTier: "role_conflict" },
  154: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting utility", altBatPositions: ["10 (U19 ODI)"], altBowlPhases: ["pp", "death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  155: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting utility", arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  173: { primarySkill: "Right-arm pace", primaryBowlPhases: ["death"], altBowlPhases: ["pp"], tacticalSkillset: ["Young pressure-over pace option"], reviewStatus: "Mapped — external match evidence", evidenceTier: "observed" },
  188: { primarySkill: "Right-arm pace", primaryBatPositions: ["9", "10"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["High pace", "Powerplay and death"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  189: { primarySkill: "Left-arm pace", primaryBatPositions: ["10"], altBatPositions: ["9"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["Young left-arm pace", "Early wicket-taking"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  190: { primarySkill: "Right-arm pace", primaryBatPositions: ["9"], altBatPositions: ["10", "11"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["Seam", "Early and late deployment"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  191: { primarySkill: "Right-arm pace", primaryBatPositions: ["11"], primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], tacticalSkillset: ["New-ball and middle-over seam"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  198: { primarySkill: "Batting", primaryBatPositions: ["5"], altBatPositions: ["4", "6"], tacticalSkillset: ["Left-handed middle-order accelerator", "Finishing"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  200: { primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting utility", altBatPositions: ["6-7"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  202: { primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["8"], altBatPositions: ["9", "10"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  207: { primarySkill: "Batting + Off-spin", primaryBatPositions: ["5"], altBatPositions: ["7"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], arOrientation: "dual-skill", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  212: { primarySkill: "Left-arm pace", primaryBowlPhases: ["pp"], tacticalSkillset: ["Left-arm new-ball swing and full length", "Cross-format evidence only"], crossFormatOnly: true, reviewStatus: "Mapped — external scouting", evidenceTier: "projected" },
  218: { primarySkill: "Right-arm pace", primaryBatPositions: ["9"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["New-ball seam", "Death deployment", "Lower-order batting"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  219: { primarySkill: "Left-arm pace", primaryBatPositions: ["10", "11"], primaryBowlPhases: ["pp"], altBowlPhases: ["mid", "death"], tacticalSkillset: ["Tall left-arm seam", "New-ball role", "Late flexibility"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  220: { primarySkill: "Right-arm pace", primaryBatPositions: ["11"], altBatPositions: ["10"], primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"], tacticalSkillset: ["Experienced powerplay and death seam"], reviewStatus: "Mapped — usable archive", evidenceTier: "confirmed" },
  226: { primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["6"], altBatPositions: ["8", "9"], primaryBowlPhases: ["mid"], altBowlPhases: ["pp", "death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  228: { primarySkill: "Right-arm pace", arOrientation: "bowling-first", reviewStatus: "Review — role/style conflict", evidenceTier: "role_conflict" },
  230: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["6-8"], primaryBowlPhases: ["death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  245: { primarySkill: "Batting", secondarySkill: "Supplementary right-arm pace", primaryBatPositions: ["5", "6"], primaryBowlPhases: ["mid", "death"], arOrientation: "batting-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  246: { primarySkill: "Right-arm pace", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["8"], altBatPositions: ["6", "7"], primaryBowlPhases: ["pp", "mid"], altBowlPhases: ["death"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  250: { primarySkill: "Leg-spin", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["7"], primaryBowlPhases: ["mid"], arOrientation: "bowling-first", reviewStatus: "Review — role/style conflict", evidenceTier: "role_conflict" },
  251: { primarySkill: "Off-spin", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["8-9"], altBatPositions: ["7"], altBowlPhases: ["pp", "mid"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  264: { primarySkill: "Left-arm orthodox", secondarySkill: "Top-order batting utility", altBatPositions: ["Top order"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },
  270: { primarySkill: "Left-arm orthodox", secondarySkill: "Lower-order batting utility", primaryBatPositions: ["7", "8"], altBatPositions: ["6"], primaryBowlPhases: ["mid"], arOrientation: "bowling-first", reviewStatus: "Provisional — scouting classification", evidenceTier: "provisional" },

  // Safeguarded / Quarantined / Conflicted Identities (Section 3 requirements)
  253: {
    primarySkill: "Right-arm pace", primaryBowlPhases: ["pp", "death"], altBowlPhases: ["mid"],
    tacticalSkillset: ["New-ball and death-over wicket-taking", "Developmental multi-phase pace"],
    recentT20Snapshot: "DPL 2026 (North Delhi Strikers): 9 matches, 12 wickets, econ 11.18.",
    engineGuidance: "Identity-linkage safeguard: user-supplied DPL linkage for lot #253; do not merge provider IDs or treat as verified aggregate.",
    reviewStatus: "Provisional — identity linkage", evidenceTier: "provisional",
    identitySafeguard: { quarantined: false, allowAutoJoin: false, reason: "Ajay Yadav (#253): external DPL linkage is user-supplied; do not auto-merge provider IDs." },
  },
  271: {
    primarySkill: "Batting",
    secondarySkill: "Supplementary off-spin (BCCI profile; official style differs)",
    functionalBowlingStyles: ["Right-arm off-spin (external profile; official lists Right-arm medium-fast)"],
    arOrientation: "batting-first",
    engineGuidance: "Luckyraj Vaghela: official auction list records RIGHT ARM Medium Fast while BCCI/Cricbuzz list off-break; keep registered pace and external off-spin separate.",
    reviewStatus: "Review — role/style conflict", evidenceTier: "role_conflict",
    identitySafeguard: { quarantined: false, allowAutoJoin: false, reason: "Style conflict: official Right-arm medium-fast vs external off-break." },
  },
  273: {
    primarySkill: "Unresolved",
    tacticalSkillset: ["Registered pace all-rounder", "Identity hold"],
    engineGuidance: "Identity hold: do not attach candidate league totals or auto-join player IDs until confirmed.",
    reviewStatus: "Hold — identity unresolved", evidenceTier: "identity_hold",
    identitySafeguard: { quarantined: true, allowAutoJoin: false, reason: "Rohit Kumar (#273): identity unresolved; safely quarantined from automatic performance joins." },
  },
  281: {
    primarySkill: "Unresolved",
    tacticalSkillset: ["Registered spin all-rounder", "Identity hold"],
    engineGuidance: "Identity hold: official fields only. Exclude from automatic performance joins and specialist recommendations.",
    reviewStatus: "Hold — identity unresolved", evidenceTier: "identity_hold",
    identitySafeguard: { quarantined: true, allowAutoJoin: false, reason: "Siddhant Bansal (#281): identity unresolved; safely quarantined from automatic performance joins." },
  },
};

function inferPhasesFromRegistry(p: RegistryPlayer): PhaseTag[] {
  const phases = p.role?.phases ?? [];
  const scored: { tag: PhaseTag; balls: number }[] = [];
  for (const ph of phases) {
    const balls = ph.bowling?.balls ?? 0;
    if (balls <= 0) continue;
    const tag: PhaseTag | null = /powerplay|pp/i.test(ph.phase) ? "pp" : /mid/i.test(ph.phase) ? "mid" : /death/i.test(ph.phase) ? "death" : null;
    if (tag) scored.push({ tag, balls });
  }
  scored.sort((a, b) => b.balls - a.balls);
  return scored.filter((s) => s.balls >= 12).map((s) => s.tag);
}

function inferConfidence(p: RegistryPlayer, tier: EvidenceTier, hasUsableT20: boolean): number {
  if (tier === "identity_hold") return 0.15;
  if (tier === "role_conflict") return 0.45;
  if (hasUsableT20) return 0.9;
  if (tier === "observed") return 0.7;
  if (tier === "provisional") return 0.55;
  if (tier === "projected") return 0.5;
  return 0.4; // missing stats never means 0 ability
}

/**
 * Reconciles a RegistryPlayer with the 282-player tactical master rules.
 * Preserves official registration fields separately from functional classifications.
 */
export function buildTacticalProfile(p: RegistryPlayer): TacticalProfile {
  const ov = TACTICAL_OVERRIDES[p.listSrNo] ?? {};
  const matches = p.form?.totalMatches ?? p.external?.form?.totalMatches ?? 0;
  const hasUsableT20Sample = matches >= 8;

  const inferredPhases = inferPhasesFromRegistry(p);
  const primaryBowlPhases = ov.primaryBowlPhases ?? (inferredPhases.length ? inferredPhases.slice(0, 2) : []);
  const altBowlPhases = ov.altBowlPhases ?? (inferredPhases.length > 2 ? inferredPhases.slice(2) : []);

  let reviewStatus: ReviewStatus = ov.reviewStatus ?? (
    p.identity.status === "matched" && hasUsableT20Sample ? "Mapped — usable archive"
    : p.external?.form ? "Provisional — archive/scouting"
    : p.form ? "Mapped — limited sample"
    : "Mapped — registration/profile only"
  );

  let evidenceTier: EvidenceTier = ov.evidenceTier ?? (
    reviewStatus === "Hold — identity unresolved" ? "identity_hold"
    : reviewStatus === "Review — role/style conflict" ? "role_conflict"
    : reviewStatus.startsWith("Provisional") ? "provisional"
    : hasUsableT20Sample ? "confirmed"
    : p.form || p.external?.form ? "observed"
    : "projected"
  );

  // Never blindly mark identity-conflicted/unresolved players verified
  if (p.identity.status === "review" && evidenceTier === "confirmed" && !ov.evidenceTier) {
    evidenceTier = "observed";
    reviewStatus = "Mapped — limited sample";
  }

  const functionalStyles = ov.functionalBowlingStyles
    ?? (p.bowlingStyle ? [p.bowlingStyle] : []);

  const primarySkill = ov.primarySkill ?? (
    p.specialism === "BATTER" ? "Batting"
    : p.specialism === "WICKETKEEPER" ? "Batting"
    : p.specialism === "BOWLER" ? (p.bowlingStyle ?? "Bowling")
    : (p.bowlingStyle ?? "All-rounder")
  );

  const wicketkeeping: TacticalProfile["wicketkeeping"] = ov.wicketkeeping ?? (
    p.specialism === "WICKETKEEPER" ? "Wicketkeeper" : null
  );

  const identitySafeguard: IdentitySafeguard = ov.identitySafeguard ?? {
    quarantined: false,
    allowAutoJoin: p.identity.status === "matched",
    reason: null,
  };

  return {
    lot: p.listSrNo,
    setNo: p.setNo,
    setCode: p.setCode,
    name: p.displayName,
    official: {
      country: p.country,
      overseas: p.overseas,
      stateAssociation: p.stateAssociation,
      age: p.age,
      cappedStatus: p.cappedStatus,
      registeredCategory: p.specialism,
      battingHand: p.battingHand,
      registeredBowlingStyle: p.bowlingStyle,
      basePriceLakh: p.reservePriceLakh,
    },
    primarySkill,
    secondarySkill: ov.secondarySkill ?? null,
    primaryBatPositions: ov.primaryBatPositions ?? [],
    altBatPositions: ov.altBatPositions ?? [],
    primaryBowlPhases,
    altBowlPhases,
    functionalBowlingStyles: functionalStyles,
    arOrientation: ov.arOrientation ?? null,
    tacticalSkillset: ov.tacticalSkillset ?? [],
    wicketkeeping,
    evidenceTier,
    reviewStatus,
    hasUsableT20Sample,
    crossFormatOnly: ov.crossFormatOnly ?? false,
    iplReadinessConfidence: inferConfidence(p, evidenceTier, hasUsableT20Sample),
    recentT20Snapshot: ov.recentT20Snapshot ?? null,
    additionalEvidence: ov.additionalEvidence ?? null,
    scoutingStrengths: ov.scoutingStrengths ?? null,
    engineGuidance: ov.engineGuidance ?? null,
    identitySafeguard,
  };
}
