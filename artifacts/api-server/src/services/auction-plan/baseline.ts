// Canonical IPL 2027 Auction Baseline & Availability Contingencies (Phase 2 & Phase 3.1).
// Single source of truth for starting purses, squad vacancies, overseas capacity, regular envelopes,
// accelerated reserves, and independent LSG (Mitchell Marsh) / DC (David Miller) / Fraser-McGurk toggles.
import briefing from "../../../data/auction-2027/pre-auction-briefing.json";
import type { Team } from "./plan";
import { LATE_ADDITIONS } from "../auction-2027/late-additions";

export interface TeamBaseline {
  team: Team;
  purseLakh: number;
  slots: number;
  overseasSlots: number;
  regularEnvelopeLakh: number;
  acceleratedReserveLakh: number;
}

export interface BaselineContingencies {
  marshAvailable?: boolean;
  marshRefundApproved?: boolean;
  marshSlotReleased?: boolean;
  millerAvailable?: boolean;
  millerRefundApproved?: boolean;
  millerSlotReleased?: boolean;
  fraserMcGurkAvailable?: boolean;
  darylMitchellAvailable?: boolean;
  kusalMendisIncluded?: boolean;
  // Founder planning scenario (not official IPL statements): retained players and pool entries treated as unavailable.
  livingstoneAvailable?: boolean;
  livingstoneRefundApproved?: boolean;
  livingstoneSlotReleased?: boolean;
  cumminsAvailable?: boolean;
  jansenAvailable?: boolean;
  rileyMeredithAvailable?: boolean;
}

export interface FounderAssumption {
  player: string;
  team: Team | null;
  kind: "retained_unavailable" | "pool_excluded" | "limited_availability" | "conditional";
  basis: "founder_assumption";
  note: string;
}

/** Founder-confirmed strategic availability. Always labelled as such: none of these is an official BCCI/IPL announcement. */
export const FOUNDER_ASSUMPTIONS: FounderAssumption[] = [
  { player: "Liam Livingstone", team: "CSK", kind: "retained_unavailable", basis: "founder_assumption", note: "Treated as unavailable; refund and slot release not recorded as official." },
  { player: "Mitchell Marsh", team: "LSG", kind: "retained_unavailable", basis: "founder_assumption", note: "Treated as unavailable; the baseline purse already includes the reported refund." },
  { player: "Marco Jansen", team: "PBKS", kind: "retained_unavailable", basis: "founder_assumption", note: "Treated as unavailable; the baseline purse already includes the reported refund." },
  { player: "Brydon Carse", team: "SRH", kind: "conditional", basis: "founder_assumption", note: "Kept as a conditional availability option." },
  { player: "Daryl Mitchell", team: null, kind: "pool_excluded", basis: "founder_assumption", note: "Excluded from actionable recommendations." },
  { player: "Riley Meredith", team: null, kind: "pool_excluded", basis: "founder_assumption", note: "PSL commitment treated as sufficient to exclude him from working forecasts." },
  { player: "Bevon Jacobs", team: null, kind: "limited_availability", basis: "founder_assumption", note: "Not a full-season starter; late-season or conditional opportunity only." },
  { player: "Pathum Nissanka", team: null, kind: "limited_availability", basis: "founder_assumption", note: "Not a full-season starter; late-season or conditional opportunity only." },
  { player: "Wanindu Hasaranga", team: null, kind: "limited_availability", basis: "founder_assumption", note: "Not a full-season starter; availability window not verified from a public source." },
];

export const AUCTION_AVAILABILITY_OVERRIDES: Record<number, { factor: number; status: "available" | "partial" | "pulled_out"; note: string }> = {
  1: { factor: 0.10, status: "partial", note: "10% availability" },
  2: { factor: 1.0, status: "available", note: "Listed in the official shortlist" },
  4: { factor: 1.0, status: "available", note: "Available" },
  5: { factor: 0.55, status: "partial", note: "Available after 2nd May" },
  6: { factor: 1.0, status: "available", note: "Available" },
  // Founder planning flag: window unverified, so 0.5 is a placeholder that keeps him out of full-season starter roles.
  15: { factor: 0.5, status: "partial", note: "Limited availability (founder assumption; window not verified)" },
  7: { factor: 1.0, status: "available", note: "Available" },
};

export const BRIEFING_WITHDRAWN_LOTS = new Set(briefing.withdrawnLots.map(({ lot }) => lot));
for (const { lot } of briefing.withdrawnLots) {
  AUCTION_AVAILABILITY_OVERRIDES[lot] = { factor: 0, status: "pulled_out", note: "Withdrawn at the 15 December pre-auction briefing" };
}

export const BASELINE_VERSION = "2027.5-pre-auction-briefing";

/**
 * Canonical 10-franchise starting state (Confirmed Baseline):
 * - PBKS includes Marco Jansen's ₹7 Cr refund (₹24.60 Cr after the Shedge–Brar trade, 7 vacancies, 3 OS).
 * - LSG confirmed at ₹50.85 Cr, 8 vacancies, 4 OS (Mitchell Marsh ₹3.40 Cr refund + slot release).
 * - DC confirmed at ₹39.50 Cr, 9 vacancies, 4 OS (David Miller staying in IPL).
 * - GT has ₹9.05 Cr after the trade, 3 vacancies and 2 OS slots.
 * - Combined confirmed baseline: ₹305.30 Cr, 68 vacancies, 27 OS slots.
 */
export const CANONICAL_TEAM_BASELINE: Record<Team, TeamBaseline> = {
  CSK: { team: "CSK", purseLakh: 2805, slots: 6, overseasSlots: 2, regularEnvelopeLakh: 2200, acceleratedReserveLakh: 605 },
  SRH: { team: "SRH", purseLakh: 4015, slots: 7, overseasSlots: 3, regularEnvelopeLakh: 2800, acceleratedReserveLakh: 1215 },
  KKR: { team: "KKR", purseLakh: 4165, slots: 8, overseasSlots: 3, regularEnvelopeLakh: 3200, acceleratedReserveLakh: 965 },
  MI: { team: "MI", purseLakh: 3025, slots: 9, overseasSlots: 2, regularEnvelopeLakh: 2300, acceleratedReserveLakh: 725 },
  RCB: { team: "RCB", purseLakh: 1415, slots: 5, overseasSlots: 1, regularEnvelopeLakh: 900, acceleratedReserveLakh: 515 },
  DC: { team: "DC", purseLakh: 3950, slots: 9, overseasSlots: 4, regularEnvelopeLakh: 3000, acceleratedReserveLakh: 950 },
  LSG: { team: "LSG", purseLakh: briefing.pursesLakh.LSG, slots: 8, overseasSlots: 4, regularEnvelopeLakh: 3700, acceleratedReserveLakh: 1385 },
  RR: { team: "RR", purseLakh: 2705, slots: 6, overseasSlots: 3, regularEnvelopeLakh: 2000, acceleratedReserveLakh: 705 },
  PBKS: { team: "PBKS", purseLakh: briefing.pursesLakh.PBKS, slots: 7, overseasSlots: 3, regularEnvelopeLakh: 1850, acceleratedReserveLakh: 610 },
  GT: { team: "GT", purseLakh: briefing.pursesLakh.GT, slots: 3, overseasSlots: 2, regularEnvelopeLakh: 550, acceleratedReserveLakh: 355 },
};

export interface ResolvedBaseline {
  sourceDate: string;
  version: string;
  teams: Record<Team, TeamBaseline>;
  totals: {
    purseLakh: number;
    slots: number;
    overseasSlots: number;
    regularEnvelopeLakh: number;
    acceleratedReserveLakh: number;
  };
  contingencies: Required<BaselineContingencies>;
  activePoolCount: number;
  pendingLotAssignments: typeof briefing.additions;
  unavailablePlayers: string[];
  founderAssumptions: FounderAssumption[];
}

export function resolveBaseline(input: BaselineContingencies = {}): ResolvedBaseline {
  const contingencies: Required<BaselineContingencies> = {
    marshAvailable: input.marshAvailable ?? false,
    marshRefundApproved: input.marshRefundApproved ?? true,
    marshSlotReleased: input.marshSlotReleased ?? true,
    millerAvailable: input.millerAvailable ?? true,
    millerRefundApproved: input.millerRefundApproved ?? false,
    millerSlotReleased: input.millerSlotReleased ?? false,
    fraserMcGurkAvailable: input.fraserMcGurkAvailable ?? false,
    darylMitchellAvailable: input.darylMitchellAvailable ?? false,
    kusalMendisIncluded: input.kusalMendisIncluded ?? false,
    livingstoneAvailable: input.livingstoneAvailable ?? false,
    livingstoneRefundApproved: input.livingstoneRefundApproved ?? false,
    livingstoneSlotReleased: input.livingstoneSlotReleased ?? false,
    cumminsAvailable: input.cumminsAvailable ?? true,
    jansenAvailable: input.jansenAvailable ?? false,
    rileyMeredithAvailable: input.rileyMeredithAvailable ?? false,
  };

  const teams = Object.fromEntries(
    (Object.keys(CANONICAL_TEAM_BASELINE) as Team[]).map((t) => [t, { ...CANONICAL_TEAM_BASELINE[t] }]),
  ) as Record<Team, TeamBaseline>;

  // LSG — Mitchell Marsh independent controls (confirmed ₹50.85 Cr / 8 / 4 by default)
  teams.LSG.purseLakh = contingencies.marshRefundApproved ? briefing.pursesLakh.LSG : 4745;
  teams.LSG.regularEnvelopeLakh = contingencies.marshRefundApproved ? 3700 : 3400;
  teams.LSG.acceleratedReserveLakh = contingencies.marshRefundApproved ? 1385 : 1345;
  teams.LSG.slots = contingencies.marshSlotReleased ? 8 : 7;
  teams.LSG.overseasSlots = contingencies.marshSlotReleased ? 4 : 3;

  // DC — David Miller independent controls
  if (contingencies.millerRefundApproved) {
    teams.DC.purseLakh = 4150; // +₹2.00 Cr
    teams.DC.regularEnvelopeLakh = 3150;
    teams.DC.acceleratedReserveLakh = 1000;
  }
  if (contingencies.millerSlotReleased) {
    teams.DC.slots = 10;
    teams.DC.overseasSlots = 5;
  }

  // CSK — Livingstone (₹6 Cr). The expanded branch needs both the refund and the slot release to be entered explicitly.
  if (contingencies.livingstoneRefundApproved) {
    teams.CSK.purseLakh += 600;
    teams.CSK.regularEnvelopeLakh += 600;
  }
  if (contingencies.livingstoneSlotReleased) {
    teams.CSK.slots = 7;
    teams.CSK.overseasSlots = 3;
  }

  const vals = Object.values(teams);
  const totals = {
    purseLakh: vals.reduce((a, b) => a + b.purseLakh, 0),
    slots: vals.reduce((a, b) => a + b.slots, 0),
    overseasSlots: vals.reduce((a, b) => a + b.overseasSlots, 0),
    regularEnvelopeLakh: vals.reduce((a, b) => a + b.regularEnvelopeLakh, 0),
    acceleratedReserveLakh: vals.reduce((a, b) => a + b.acceleratedReserveLakh, 0),
  };

  const unavailablePlayers = briefing.withdrawnLots.filter(({ lot }) => lot !== 3 && lot !== 17).map(({ name }) => name);
  if (!contingencies.fraserMcGurkAvailable) unavailablePlayers.push("Jake Fraser-McGurk");
  if (!contingencies.darylMitchellAvailable) unavailablePlayers.push("Daryl Mitchell");
  if (!contingencies.kusalMendisIncluded) unavailablePlayers.push("Kusal Mendis");
  if (!contingencies.rileyMeredithAvailable) unavailablePlayers.push("Riley Meredith");

  return {
    sourceDate: briefing.date,
    version: BASELINE_VERSION,
    teams,
    totals,
    contingencies,
    activePoolCount: 282 + LATE_ADDITIONS.length - unavailablePlayers.length,
    unavailablePlayers,
    pendingLotAssignments: briefing.additions,
    founderAssumptions: FOUNDER_ASSUMPTIONS,
  };
}
