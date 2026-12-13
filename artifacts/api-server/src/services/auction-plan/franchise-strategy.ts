// Configurable Franchise Strategy Layer
// Stores franchise-specific auction philosophies, conditional budget allocations,
// complementary pace-pair routes, set-by-set roadmaps, and accelerated nomination cards.
// CSK is encoded from CricField_CSK_Strategy_Deck_10_Slides.html as the reference franchise;
// the other 9 franchises derive configurable profiles from franchise-intelligence-2027.json.

import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import type { Team } from "./plan";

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
  philosophy: string;
  signatureTactic: string;
  startingPurseLakh: number;
  vacancies: number;
  overseasVacancies: number;
  nominationAllowance: number;
  regularWindowMaxSet: number;
  regularWindowMaxLot: number;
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
  philosophy: "Build the bowling attack. Protect the batting core. Buy complementary pace, attack scarce Indian all-rounders before acceleration, and move budget after each result, not before it.",
  signatureTactic: "Complementary pace pair (Route A: IND PP + OS Death, or Route B: IND Death + OS PP) + Indian spin AR at No. 7.",
  startingPurseLakh: 2805,
  vacancies: 6,
  overseasVacancies: 2,
  nominationAllowance: 6,
  regularWindowMaxSet: 12,
  regularWindowMaxLot: 87,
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
      candidates: ["Aman Bhadoriya", "Emanjot Singh Chahal", "Aryaman Singh", "Shubhang Hegde", "Atharva Ankolekar", "Tanush Kotian", "Harsh Tyagi"],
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

type RawIntelTeam = {
  team: string;
  name: string;
  vacancies: number;
  overseasSlots: number;
  purseCr: number;
  philosophy: string;
  signatureTactic: string;
  preferredXI: { pos: number; player: string; role: string; vacant?: boolean }[];
  impactOptions: { player: string; purpose: string }[];
  mandates: { id: string; role: string; nationality: string; priority: string }[];
};

const STRATEGIES_CACHE = new Map<Team, FranchiseStrategyProfile>();

export function getFranchiseStrategy(team: Team): FranchiseStrategyProfile {
  if (team === "CSK") return CSK_STRATEGY;
  const cached = STRATEGIES_CACHE.get(team);
  if (cached) return cached;

  const raw = (intelJson as unknown as { teams: RawIntelTeam[] }).teams.find((t) => t.team === team);
  const purseLakh = Math.round((raw?.purseCr ?? 20) * 100);
  const pools: BudgetPoolConfig[] = (raw?.mandates ?? []).map((m, idx) => ({
    id: m.id,
    label: m.role,
    initialLakh: Math.round((purseLakh * (m.priority === "P0" ? 0.3 : m.priority === "P1" ? 0.15 : 0.08)) / Math.max(1, (raw?.mandates.length ?? 4) / 3)),
    stretchLakh: Math.round(purseLakh * 0.45),
    essential: m.priority === "P0",
    minFloorLakh: idx === 0 ? 100 : 30,
  }));

  const profile: FranchiseStrategyProfile = {
    team,
    name: raw?.name ?? team,
    philosophy: raw?.philosophy ?? "Construct strongest playing XII within purse and slot limits.",
    signatureTactic: raw?.signatureTactic ?? "Balanced mandate fulfillment.",
    startingPurseLakh: purseLakh,
    vacancies: raw?.vacancies ?? 6,
    overseasVacancies: raw?.overseasSlots ?? 2,
    nominationAllowance: 6,
    regularWindowMaxSet: 12,
    regularWindowMaxLot: 87,
    unallocatedReserveLakh: 0,
    preferredXI: raw?.preferredXI ?? [],
    impactOptions: raw?.impactOptions ?? [],
    budgetPools: pools,
    paceRoutes: null,
    roadmap: [],
    nominationCards: [],
    playerCapsLakh: {},
    departmentExclusions: {},
  };
  STRATEGIES_CACHE.set(team, profile);
  return profile;
}
