// Configurable Franchise Strategy Layer
// Stores franchise-specific auction philosophies, conditional budget allocations,
// complementary pace-pair routes, set-by-set roadmaps, and accelerated nomination cards.
// CSK is encoded from CricField_CSK_Strategy_Deck_10_Slides.html as the reference franchise;
// the other 9 franchises derive configurable profiles from franchise-intelligence-2027.json.

import { AUCTION_PROCEDURE } from "./auction-procedure";
import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import type { Team } from "./plan";
import type { BaselineContingencies } from "./baseline";
import { SET_EXECUTION } from "./mandate-ids";
import {
  buildDcStrategy,
  buildLsgStrategy,
  GT_STRATEGY,
  KKR_STRATEGY,
  MI_STRATEGY,
  PBKS_STRATEGY,
  RCB_STRATEGY,
  RR_STRATEGY,
} from "./franchise-profiles-all";

export interface BudgetPoolConfig {
  id: string;
  label: string;
  initialLakh: number;
  stretchLakh: number;
  essential: boolean;
  minFloorLakh: number;
}

export interface PaceRouteConfig {
  id: "route_a" | "route_b";
  label: string;
  indianPhase: "pp" | "death";
  overseasPhase: "pp" | "death";
  indianCandidates: string[];
  overseasCandidates: string[];
}

export interface SetRoadmapRule {
  setNo: number;
  setCode: string;
  stance: "preserve" | "primary" | "bargain" | "scarcity" | "recovery" | "conditional" | "pass";
  headline: string;
  targets: string[];
  notes: string;
}

export interface NominationCardConfig {
  id: string;
  department: string;
  candidates: string[];
  condition: string;
}

export interface FranchiseStrategyProfile {
  team: Team;
  name: string;
  strategyDepth: "reference_deck" | "franchise_configured";
  scoutingEntriesCount?: number;
  strategyCaveat?: string;
  philosophy: string;
  signatureTactic: string;
  startingPurseLakh: number;
  vacancies: number;
  overseasVacancies: number;
  nominationAllowance: number;
  regularWindowMaxSet: number;
  regularWindowMaxLot: number;
  regularEnvelopeLakh: number;
  acceleratedReserveLakh: number;
  unallocatedReserveLakh: number;
  preferredXI: { pos: number; player: string; role: string; vacant?: boolean }[];
  impactOptions: { player: string; purpose: string }[];
  budgetPools: BudgetPoolConfig[];
  paceRoutes: [PaceRouteConfig, PaceRouteConfig] | null;
  roadmap: SetRoadmapRule[];
  nominationCards: NominationCardConfig[];
  /** Franchise-specific hard tactical caps/constraints (e.g. CSK Boult-first ₹5 Cr cap). */
  playerCapsLakh: Record<string, { maxLakh: number; condition: "first_pace_buy" | "always"; reason: string }>;
  /** Players explicitly excluded from a department despite superficial tag overlap (e.g. Wadhera != spin AR). */
  departmentExclusions: Record<string, string[]>;
}

export const CSK_STRATEGY: FranchiseStrategyProfile = {
  team: "CSK",
  name: "Chennai Super Kings",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 32,
  philosophy: "Build the bowling attack. Protect the batting core. Buy complementary pace, attack scarce Indian all-rounders before acceleration, and move budget after each result, not before it.",
  signatureTactic: "Complementary pace pair (Route A: IND PP + OS Death, or Route B: IND Death + OS PP) + Indian spin AR at No. 7.",
  startingPurseLakh: 2805,
  vacancies: 6,
  overseasVacancies: 2,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 2200,
  acceleratedReserveLakh: 605,
  unallocatedReserveLakh: 5,
  preferredXI: [
    { pos: 1, player: "Ruturaj Gaikwad", role: "Opener · Captain" },
    { pos: 2, player: "Sanju Samson", role: "Opener · Wicketkeeper" },
    { pos: 3, player: "Ayush Mhatre / Urvil Patel", role: "Top-order aggressor" },
    { pos: 4, player: "Kartik Sharma / Sarfaraz Khan", role: "Middle-order batter" },
    { pos: 5, player: "Dewald Brevis / Liam Livingstone", role: "Middle-order power" },
    { pos: 6, player: "Shivam Dube", role: "Spin-hitter / Finisher" },
    { pos: 7, player: "New Indian spin AR", role: "Spin AR (Khilan / Prashant Veer)", vacant: true },
    { pos: 8, player: "Jamie Overton / Matthew Edwards", role: "Pace AR" },
    { pos: 9, player: "New Indian frontline pacer", role: "Frontline pacer", vacant: true },
    { pos: 10, player: "Anshul Kamboj", role: "Seam bowler" },
    { pos: 11, player: "Noor Ahmad", role: "Left-arm wrist-spin" },
  ],
  impactOptions: [
    { player: "Newly recruited overseas frontline pacer", purpose: "Bowling depth (start with 3 overseas)" },
    { player: "Akeal Hosein", purpose: "Third spin when surface rewards it" },
    { player: "Sarfaraz Khan / Liam Livingstone", purpose: "Batting collapse recovery (subject to 4 OS limit)" },
    { player: "Mukesh Choudhary / Gurjapneet Singh / new Indian flex", purpose: "Seam coverage or batting insurance" },
  ],
  budgetPools: [
    { id: "pace_pair", label: "Complementary frontline pace pair", initialLakh: 1600, stretchLakh: 1600, essential: true, minFloorLakh: 200 },
    { id: "ind_ar_pair", label: "Indian all-rounder pair (Spin AR + Flex/Seam AR)", initialLakh: 800, stretchLakh: 1200, essential: true, minFloorLakh: 60 },
    { id: "lhb_backup", label: "Left-handed batting backup", initialLakh: 200, stretchLakh: 400, essential: false, minFloorLakh: 30 },
    { id: "flex_os", label: "Flexible overseas acquisition", initialLakh: 200, stretchLakh: 200, essential: false, minFloorLakh: 30 },
  ],
  paceRoutes: [
    {
      id: "route_a",
      label: "Route A · Indian Powerplay + Overseas Death",
      indianPhase: "pp",
      overseasPhase: "death",
      indianCandidates: ["Deepak Chahar", "Tushar Deshpande", "Naman Tiwari", "Money Grewal", "Satyanarayana Raju"],
      overseasCandidates: [
        "Ottneil Baartman", "Fazalhaq Farooqi", "Richard Gleeson", "Lizaad Williams",
        "Dushmantha Chameera", "Matheesha Pathirana", "Spencer Johnson", "Daniel Sams",
        "Matthew Potts", "Jordan Thompson",
      ],
    },
    {
      id: "route_b",
      label: "Route B · Indian Death + Overseas Powerplay",
      indianPhase: "death",
      overseasPhase: "pp",
      indianCandidates: ["Avesh Khan", "Satyanarayana Raju", "Tushar Deshpande", "Raj Limbani", "Chetan Sakariya", "Vivek Shelar"],
      overseasCandidates: [
        "Trent Boult", "Sonny Baker", "Blessing Muzarabani", "Dilshan Madushanka",
        "Reece Topley", "Riley Meredith", "Spencer Johnson", "Fazalhaq Farooqi",
        "Mahli Beardman", "Kwena Maphaka", "Matthew Forde", "Matthew Fisher", "JJ Basson",
      ],
    },
  ],
  roadmap: [
    { setNo: 1, setCode: "BA1", stance: "preserve", headline: "Preserve purse", targets: [], notes: "Retained batting core is strong; pass unless extreme bargain." },
    { setNo: 2, setCode: "AL1", stance: "preserve", headline: "Preserve purse", targets: [], notes: "Consider opportunistic ARs only without compromising pace & Indian AR pools." },
    { setNo: 3, setCode: "WK1", stance: "preserve", headline: "Preserve purse", targets: [], notes: "Samson, Dhoni/Urvil already cover keeping." },
    {
      setNo: 4, setCode: "FA1", stance: "primary", headline: "Secure frontline pace",
      targets: ["Deepak Chahar", "Avesh Khan", "Trent Boult", "Tushar Deshpande"],
      notes: "Deepak/Avesh at ₹10–12 Cr shifts partner to ₹4 Cr. Boult-first ₹5 Cr cap unless overridden. Miss all 4 → hold purse for Sets 6–7 recovery.",
    },
    { setNo: 5, setCode: "SP1", stance: "conditional", headline: "Pass by default", targets: [], notes: "Noor Ahmad & Akeal Hosein already in squad." },
    {
      setNo: 6, setCode: "UBA1", stance: "bargain", headline: "Exploit a bargain (only if Set 4 missed)",
      targets: ["Nitish Rana", "Mahipal Lomror"],
      notes: "If Set 4 succeeded, pass Set 6 by default. If Set 4 missed & bargain secured, Set 7 joint AR ceiling rises to ₹12 Cr.",
    },
    {
      setNo: 7, setCode: "UAL1", stance: "scarcity", headline: "Attack scarce Indian all-rounders",
      targets: ["Khilan Patel", "Prashant Veer", "Manvanth Kumar", "Sukhdeep Singh Bajwa"],
      notes: "Khilan first preference (funded stretch); Veer baseline only. Nehal Wadhera is a batting alternative, not spin AR.",
    },
    { setNo: 8, setCode: "UWK1", stance: "pass", headline: "Pass by default", targets: [], notes: "Pass unless genuine batting/WK need emerges." },
    {
      setNo: 9, setCode: "UFA1", stance: "recovery", headline: "Recover Indian frontline pace",
      targets: ["Satyanarayana Raju", "Naman Tiwari", "Raj Limbani"],
      notes: "Only if Set 4 missed. Up to ₹8 Cr cap subject to preserving complementary partner funding.",
    },
    { setNo: 10, setCode: "USP1", stance: "conditional", headline: "Conditional spin depth", targets: [], notes: "Noor Ahmad & retained spin exist; value-only." },
    { setNo: 11, setCode: "AL2", stance: "conditional", headline: "Conditional OS all-rounder", targets: [], notes: "Only if structure & OS slots support it." },
    {
      setNo: 12, setCode: "FA2", stance: "recovery", headline: "Recover overseas PP pace",
      targets: ["Sonny Baker", "Mahli Beardman", "Kuldeep Sen"],
      notes: "Up to ₹8 Cr cap only if pace pool allows partner completion (e.g., ₹12 Cr pool − ₹8 Cr = ₹4 Cr partner cap).",
    },
  ],
  nominationCards: [
    {
      id: "card_spin_ar",
      department: "Indian Spin All-Rounder",
      candidates: ["Ajay Kookana", "Aman Bhadoriya", "Emanjot Singh Chahal", "Aryaman Singh", "Shubhang Hegde", "Atharva Ankolekar", "Tanush Kotian", "Harsh Tyagi"],
      condition: "Use if Khilan/Veer missed or bowling cover is inadequate.",
    },
    {
      id: "card_seam_ar",
      department: "Indian Seam All-Rounder",
      candidates: ["Samant Jakhar", "Mohit Ulva", "Atit Sheth", "Aman Khan", "R S Ambrish"],
      condition: "Use if Manvanth/Sukhdeep missed. (Rohit Kumar #273 quarantined until identity resolved.)",
    },
    {
      id: "card_batting_cover",
      department: "Left-Handed Batting Cover",
      candidates: ["Salman Nizar", "Yash Kadam", "Shubhang Hegde"],
      condition: "Use if Set 6 LHB cover missed.",
    },
    {
      id: "card_os_pp",
      department: "Overseas Powerplay Pace",
      candidates: ["Blessing Muzarabani", "Dilshan Madushanka", "Reece Topley", "Kwena Maphaka", "Matthew Fisher", "Sonny Baker", "Mahli Beardman", "JJ Basson"],
      condition: "Activate if Route B powerplay slot remains open.",
    },
    {
      id: "card_death_pace",
      department: "Death-Over Pace",
      candidates: ["Ottneil Baartman", "Richard Gleeson", "Dushmantha Chameera", "Fazalhaq Farooqi", "Matthew Potts", "Chetan Sakariya", "Vivek Shelar", "Safvan Patel"],
      condition: "Overseas death if Route A; if Boult bought, promote Indian death options (Chetan, Vivek, Safvan).",
    },
    {
      id: "card_flex_os",
      department: "Floating Overseas / Insurance",
      candidates: ["Wanindu Hasaranga", "Maheesh Theekshana", "Mujeeb Ur Rahman"],
      condition: "Only if 1 frontline pace buy secured before acceleration and partner remains funded.",
    },
  ],
  playerCapsLakh: {
    "Trent Boult": {
      maxLakh: 500,
      condition: "first_pace_buy",
      reason: "Boult-first ₹5 Cr bidding restriction remains active unless explicitly overridden.",
    },
  },
  departmentExclusions: {
    ind_spin_ar: ["Nehal Wadhera"],
  },
};

export const SRH_STRATEGY: FranchiseStrategyProfile = {
  team: "SRH",
  name: "Sunrisers Hyderabad",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 18,
  philosophy: "Replace Travis Head's powerplay aggression while strengthening Indian finishing at No. 6/7 so SRH never has to bench Nathan Ellis or Eshan Malinga.",
  signatureTactic: "Overseas aggressive opener (No. 2) + Indian finisher at No. 6/7 preserves overseas specialist death bowling (Ellis / Malinga) alongside Cummins / Carse.",
  startingPurseLakh: 4015,
  vacancies: 7,
  overseasVacancies: 3,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 2800,
  acceleratedReserveLakh: 1215,
  unallocatedReserveLakh: 105,
  preferredXI: [
    { pos: 1, player: "Abhishek Sharma", role: "Aggressive opener" },
    { pos: 2, player: "VACANT — Overseas opener", role: "Travis Head replacement (SRH-01)", vacant: true },
    { pos: 3, player: "Ishan Kishan", role: "No. 3 · Wicketkeeper" },
    { pos: 4, player: "Heinrich Klaasen", role: "Middle-order aggressor" },
    { pos: 5, player: "Nitish Kumar Reddy", role: "Batting pace all-rounder" },
    { pos: 6, player: "Aniket Verma / Salil Arora", role: "Indian power hitter" },
    { pos: 7, player: "VACANT — Indian finisher", role: "Lower-order batting · Preferably seam (SRH-02)", vacant: true },
    { pos: 8, player: "Pat Cummins / Brydon Carse", role: "Pace all-rounder" },
    { pos: 9, player: "Harsh Dubey / Shivang Kumar", role: "Primary spinner" },
    { pos: 10, player: "T. Natarajan / Sakib Hussain", role: "Indian death & middle pace" },
    { pos: 11, player: "Nathan Ellis / Eshan Malinga", role: "Overseas specialist death pace" },
  ],
  impactOptions: [
    { player: "Khaleel Ahmed / Praful Hinge", purpose: "Primary powerplay bowling option" },
    { player: "T. Natarajan / Sakib Hussain", purpose: "Additional Indian pace option" },
    { player: "Smaran / new Indian middle-order batter", purpose: "Batting collapse recovery" },
    { player: "Harsh Dubey / new Indian spin AR", purpose: "Second spinner on slower surfaces" },
  ],
  budgetPools: [
    { id: "SRH-01", label: "Overseas aggressive opener", initialLakh: 1400, stretchLakh: 1600, essential: true, minFloorLakh: 200 },
    { id: "SRH-02", label: "Indian proven finisher / pace AR", initialLakh: 800, stretchLakh: 1000, essential: true, minFloorLakh: 100 },
    { id: "SRH-03", label: "Indian spin all-rounder", initialLakh: 600, stretchLakh: 750, essential: false, minFloorLakh: 30 },
    { id: "SRH-04", label: "Overseas finishing pace AR", initialLakh: 600, stretchLakh: 800, essential: false, minFloorLakh: 75 },
    { id: "SRH-05", label: "Indian aggressive backup opener", initialLakh: 400, stretchLakh: 500, essential: false, minFloorLakh: 30 },
    { id: "SRH-06", label: "Indian middle-order batter", initialLakh: 110, stretchLakh: 200, essential: false, minFloorLakh: 30 },
    { id: "SRH-07", label: "Overseas middle-order batting AR", initialLakh: 0, stretchLakh: 200, essential: false, minFloorLakh: 0 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 1, setCode: "BA1", stance: "primary", headline: "Secure overseas aggressive opener (SRH-01)", targets: ["Devon Conway"], notes: "Budget ₹14 Cr ceiling. If secured cheaply, protect recovery floors and shift surplus to finisher / spin AR." },
    { setNo: 2, setCode: "AL1", stance: "conditional", headline: "Evaluate overseas finishing pace AR (SRH-04)", targets: [], notes: "Priority increases if Brydon Carse or Pat Cummins availability is constrained." },
    { setNo: 6, setCode: "UBA1", stance: "primary", headline: "Attack Indian middle-order / finisher cover", targets: [], notes: "Protect ₹8 Cr finisher bracket (SRH-02) and ₹4 Cr backup opener (SRH-05)." },
    { setNo: 7, setCode: "UAL1", stance: "scarcity", headline: "Indian spin AR & seam finisher scarcity", targets: [], notes: "Acquire SRH-02 / SRH-03 before accelerated pool; avoid overpaying if cheaper recall options exist." },
    { setNo: 10, setCode: "USP1", stance: "conditional", headline: "Spin depth check (e.g. Bailapudi Yeswanth)", targets: [], notes: "Bailapudi Yeswanth is a specialist leg-spinner (not a batting AR) — only stretch if genuine spin gap exists." },
  ],
  nominationCards: [
    { id: "card_SRH-01", department: "Overseas aggressive opener", candidates: ["Devon Conway", "Rahmanullah Gurbaz", "Sam Harper", "Tim Robinson", "Jordan Hermann", "Joshua Brown"], condition: "Activate if SRH-01 remains open after Set 12 (lot 87)." },
    { id: "card_SRH-02", department: "Indian proven finisher / pace AR", candidates: [], condition: "Activate if SRH-02 remains open entering acceleration." },
    { id: "card_SRH-03", department: "Indian spin all-rounder", candidates: [], condition: "Activate if SRH-03 remains open." },
    { id: "card_SRH-04", department: "Overseas finishing pace AR", candidates: [], condition: "Priority rises if Brydon Carse is unavailable." },
    { id: "card_SRH-05", department: "Indian aggressive backup opener", candidates: [], condition: "Activate if Indian opening cover is unresolved." },
    { id: "card_SRH-06", department: "Indian middle-order batter", candidates: [], condition: "Value cover for Aniket/Salil/Smaran." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export type RawIntelTeam = {
  team: string;
  name: string;
  vacancies: number;
  overseasSlots: number;
  purseCr: number;
  philosophy: string;
  signatureTactic: string;
  preferredXI: { pos: number; player: string; role: string; vacant?: boolean }[];
  impactOptions: { player: string; purpose: string }[];
  mandates: {
    id: string;
    role: string;
    nationality: string;
    priority: string;
    deployment?: string;
    targets?: { primary?: string[]; fallback?: string[]; bargain?: string[] };
  }[];
};

const STRATEGIES_CACHE = new Map<Team, FranchiseStrategyProfile>();

function allocatePoolsForFranchise(raw: RawIntelTeam, purseLakh: number, reserveLakh: number): BudgetPoolConfig[] {
  const spendable = Math.max(0, purseLakh - reserveLakh);
  const mandates = raw.mandates ?? [];
  if (!mandates.length) {
    return [{ id: "general", label: "General squad completion", initialLakh: spendable, stretchLakh: spendable, essential: true, minFloorLakh: 30 }];
  }
  const weight = (p: string) => (p === "P0" ? 4 : p === "P1" ? 2 : 1);
  const totalW = mandates.reduce((a, m) => a + weight(m.priority), 0) || 1;
  let allocated = 0;
  return mandates.map((m, idx) => {
    const isLast = idx === mandates.length - 1;
    const rawShare = Math.round((spendable * weight(m.priority)) / totalW / 10) * 10;
    const initial = isLast ? Math.max(30, spendable - allocated) : Math.max(30, Math.min(spendable - allocated - 30 * (mandates.length - 1 - idx), rawShare));
    allocated += initial;
    return {
      id: m.id,
      label: m.role,
      initialLakh: initial,
      stretchLakh: Math.min(spendable, Math.round(initial * 1.4)),
      essential: m.priority === "P0",
      minFloorLakh: m.priority === "P0" ? 100 : 30,
    };
  });
}

function buildRoadmapForFranchise(raw: RawIntelTeam): SetRoadmapRule[] {
  const p0 = raw.mandates.filter((m) => m.priority === "P0");
  const p1 = raw.mandates.filter((m) => m.priority === "P1");
  const hasRole = (rx: RegExp) => raw.mandates.some((m) => rx.test(m.role));
  const rules: SetRoadmapRule[] = [];
  if (hasRole(/opener|top/i)) {
    rules.push({
      setNo: 1, setCode: "BA1", stance: p0.some((m) => /opener|batter/i.test(m.role)) ? "primary" : "conditional",
      headline: "Top-order / opener evaluation",
      targets: raw.mandates.filter((m) => /opener|batter/i.test(m.role)).flatMap((m) => m.targets?.primary ?? []).slice(0, 4),
      notes: "Evaluate opening and top-order targets against remaining overseas/Indian slots.",
    });
  } else {
    rules.push({ setNo: 1, setCode: "BA1", stance: "preserve", headline: "Preserve purse", targets: [], notes: "Top order settled; pass unless high-value bargain." });
  }
  if (hasRole(/all-rounder|finisher/i)) {
    rules.push({
      setNo: 2, setCode: "AL1", stance: p0.some((m) => /all-rounder|finisher/i.test(m.role)) ? "primary" : "conditional",
      headline: "All-rounder / finisher targets",
      targets: raw.mandates.filter((m) => /all-rounder|finisher/i.test(m.role)).flatMap((m) => m.targets?.primary ?? []).slice(0, 4),
      notes: "Protect purse ceilings for P0 mandates before stretching.",
    });
  }
  if (hasRole(/pacer|fast|death|powerplay/i)) {
    rules.push({
      setNo: 4, setCode: "FA1", stance: p0.some((m) => /pacer|fast|death|powerplay/i.test(m.role)) ? "primary" : "conditional",
      headline: "Frontline pace acquisition",
      targets: raw.mandates.filter((m) => /pacer|fast|death|powerplay/i.test(m.role)).flatMap((m) => m.targets?.primary ?? []).slice(0, 5),
      notes: "Reassess complementary pace/overseas slots immediately after any Set 4 outcome.",
    });
  }
  if (hasRole(/spin|wrist|leg|off/i)) {
    rules.push({
      setNo: 5, setCode: "SP1", stance: p0.some((m) => /spin|wrist|leg/i.test(m.role)) ? "primary" : "conditional",
      headline: "Spin department window",
      targets: raw.mandates.filter((m) => /spin|wrist|leg/i.test(m.role)).flatMap((m) => m.targets?.primary ?? []).slice(0, 4),
      notes: p1.length ? "Balance spin spend against remaining P0/P1 pace & batting needs." : "Value-only spin cover.",
    });
  }
  rules.push({
    setNo: 7, setCode: "UAL1", stance: "scarcity",
    headline: "Uncapped Indian all-rounder / domestic depth",
    targets: raw.mandates.filter((m) => m.nationality === "IND" && /all-rounder|finisher/i.test(m.role)).flatMap((m) => [...(m.targets?.primary ?? []), ...(m.targets?.fallback ?? [])]).slice(0, 4),
    notes: "Scarce domestic all-rounder pool before accelerated rounds.",
  });
  return rules;
}

function buildNominationCardsForFranchise(raw: RawIntelTeam): NominationCardConfig[] {
  return raw.mandates.slice(0, 6).map((m) => ({
    id: `card_${m.id}`,
    department: m.role,
    candidates: [...(m.targets?.fallback ?? []), ...(m.targets?.bargain ?? []), ...(m.targets?.primary ?? [])].slice(0, 6),
    condition: `Activate if ${m.id} (${m.priority}) remains open entering accelerated rounds.`,
  }));
}

/**
 * Livingstone-unavailable founder scenario. Baseline purse (6 slots): the replacement is a conditional route with no money of its own.
 * Expanded branch (refund AND slot release entered): +₹6 Cr, 7 slots, 3 OS and a funded overseas middle-order power slot.
 */
function buildCskStrategy(c: BaselineContingencies): FranchiseStrategyProfile {
  if (c.livingstoneAvailable ?? false) return CSK_STRATEGY;
  const refund = c.livingstoneRefundApproved ?? false, slot = c.livingstoneSlotReleased ?? false;
  const funded = refund && slot;
  return {
    ...CSK_STRATEGY,
    startingPurseLakh: CSK_STRATEGY.startingPurseLakh + (refund ? 600 : 0),
    regularEnvelopeLakh: CSK_STRATEGY.regularEnvelopeLakh + (refund ? 600 : 0),
    vacancies: slot ? 7 : CSK_STRATEGY.vacancies,
    overseasVacancies: slot ? 3 : CSK_STRATEGY.overseasVacancies,
    budgetPools: [
      ...CSK_STRATEGY.budgetPools,
      { id: "os_middle_power", label: "Overseas middle-order power hitter / batting AR (Livingstone replacement)", initialLakh: funded ? 600 : 0, stretchLakh: 600, essential: funded, minFloorLakh: funded ? 75 : 0 },
    ],
  };
}

/** Scenario only (Cummins marked unavailable): ₹14 / 8 / 6 / 6 / 4 / 1.05 / 1.10 Cr. By default the plan above stands. */
function buildSrhStrategy(c: BaselineContingencies): FranchiseStrategyProfile {
  if (c.cumminsAvailable ?? true) return SRH_STRATEGY;
  const pool = (id: string, label: string, initialLakh: number, essential: boolean, minFloorLakh: number): BudgetPoolConfig =>
    ({ id, label, initialLakh, stretchLakh: Math.round(initialLakh * 1.25), essential, minFloorLakh });
  const budgetPools = [
    pool("SRH-01", "Overseas aggressive opener", 1400, true, 200),
    pool("SRH-08", "Indian frontline powerplay pacer", 800, true, 100),
    pool("SRH-02", "Indian middle-order batting AR (No. 6-7)", 600, true, 75),
    pool("SRH-09", "Overseas frontline powerplay / multi-phase pacer", 600, true, 100),
    pool("SRH-10", "Indian attacking specialist spinner", 400, false, 30),
    pool("SRH-05", "Indian backup opener / flexible batter", 105, false, 30),
    pool("SRH-07", "Overseas spin AR / pace AR", 110, false, 75),
  ];
  return {
    ...SRH_STRATEGY,
    unallocatedReserveLakh: 0,
    budgetPools,
    nominationCards: budgetPools.map((p) => ({ id: `card_${p.id}`, department: p.label, candidates: [], condition: `Activate if ${p.label} remains open entering the accelerated round.` })),
  };
}

const SET_CODES = ["BA1", "AL1", "WK1", "FA1", "SP1", "UBA1", "UAL1", "UWK1", "UFA1", "USP1", "AL2", "FA2"];
/** Adds the founder's set execution to sets a profile says nothing about, and drops excluded players from target lists. */
function withSetExecution(s: FranchiseStrategyProfile, c: BaselineContingencies): FranchiseStrategyProfile {
  const out = new Set([
    ...(c.rileyMeredithAvailable ? [] : ["Riley Meredith"]), ...(c.darylMitchellAvailable ? [] : ["Daryl Mitchell"]),
    ...(c.fraserMcGurkAvailable ? [] : ["Jake Fraser-McGurk"]), ...(c.kusalMendisIncluded ? [] : ["Kusal Mendis"]),
    "Michael Bracewell", "David Wiese",
  ]);
  // Limited-availability players now sit in later sets, so they are no longer targets of a regular-window set.
  const moved = new Set(["Bevon Jacobs", "Pathum Nissanka", "Wanindu Hasaranga"]);
  const keep = (names: string[]) => names.filter((n) => !out.has(n));
  const extra: SetRoadmapRule[] = Object.entries(SET_EXECUTION[s.team])
    .filter(([n]) => Number(n) <= s.regularWindowMaxSet && !s.roadmap.some((r) => r.setNo === Number(n)))
    .map(([n, text]) => ({ setNo: Number(n), setCode: SET_CODES[Number(n) - 1]!, stance: "conditional", headline: text, targets: [], notes: text }));
  return {
    ...s,
    roadmap: [...s.roadmap.map((r) => ({ ...r, targets: keep(r.targets).filter((n) => !moved.has(n)) })), ...extra].sort((a, b) => a.setNo - b.setNo),
    nominationCards: s.nominationCards.map((n) => ({ ...n, candidates: keep(n.candidates) })),
    paceRoutes: s.paceRoutes && (s.paceRoutes.map((r) => ({ ...r, indianCandidates: keep(r.indianCandidates), overseasCandidates: keep(r.overseasCandidates) })) as [PaceRouteConfig, PaceRouteConfig]),
  };
}

export function getFranchiseStrategy(team: Team, contingencies: BaselineContingencies = {}): FranchiseStrategyProfile {
  return withSetExecution(profileFor(team, contingencies), contingencies);
}

function profileFor(team: Team, contingencies: BaselineContingencies): FranchiseStrategyProfile {
  if (team === "CSK") return buildCskStrategy(contingencies);
  if (team === "SRH") return buildSrhStrategy(contingencies);
  if (team === "KKR") return KKR_STRATEGY;
  if (team === "MI") return MI_STRATEGY;
  if (team === "RCB") return RCB_STRATEGY;
  if (team === "DC") return buildDcStrategy(contingencies);
  if (team === "LSG") return buildLsgStrategy(contingencies);
  if (team === "RR") return RR_STRATEGY;
  if (team === "PBKS") return PBKS_STRATEGY;
  if (team === "GT") return GT_STRATEGY;
  const cached = STRATEGIES_CACHE.get(team);
  if (cached) return cached;

  const raw = (intelJson as unknown as { teams: RawIntelTeam[] }).teams.find((t) => t.team === team);
  const purseLakh = Math.round((raw?.purseCr ?? 20) * 100);
  const reserveLakh = purseLakh % 10 === 5 ? 5 : 0;
  const pools = raw ? allocatePoolsForFranchise(raw, purseLakh, reserveLakh) : [
    { id: "general", label: "General squad completion", initialLakh: purseLakh - reserveLakh, stretchLakh: purseLakh - reserveLakh, essential: true, minFloorLakh: 30 },
  ];

  const profile: FranchiseStrategyProfile = {
    team,
    name: raw?.name ?? team,
    strategyDepth: "franchise_configured",
    strategyCaveat: "Configured from retained-squad mandates and purse profile; conditional multi-branch deck like CSK is not yet authored.",
    philosophy: raw?.philosophy ?? "Construct strongest playing XII within purse and slot limits.",
    signatureTactic: raw?.signatureTactic ?? "Balanced mandate fulfillment.",
    startingPurseLakh: purseLakh,
    vacancies: raw?.vacancies ?? 6,
    overseasVacancies: raw?.overseasSlots ?? 2,
    nominationAllowance: 6,
    regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
    regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
    regularEnvelopeLakh: Math.round(purseLakh * 0.7),
    acceleratedReserveLakh: purseLakh - Math.round(purseLakh * 0.7),
    unallocatedReserveLakh: reserveLakh,
    preferredXI: raw?.preferredXI ?? [],
    impactOptions: raw?.impactOptions ?? [],
    budgetPools: pools,
    paceRoutes: null,
    roadmap: raw ? buildRoadmapForFranchise(raw) : [],
    nominationCards: raw ? buildNominationCardsForFranchise(raw) : [],
    playerCapsLakh: {},
    departmentExclusions: {},
  };
  STRATEGIES_CACHE.set(team, profile);
  return profile;
}
