// Canonical IPL 2027 Auction Baseline & Availability Contingencies (Phase 2 & Phase 3.1).
// Single source of truth for starting purses, squad vacancies, overseas capacity, regular envelopes,
// accelerated reserves, and independent LSG (Mitchell Marsh) / DC (David Miller) / Fraser-McGurk toggles.
import type { Team } from "./plan";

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
}

export const SET1_AVAILABILITY_OVERRIDES: Record<number, { factor: number; status: "available" | "partial" | "pulled_out"; note: string }> = {
  1: { factor: 0.10, status: "partial", note: "10% availability" },
  2: { factor: 0.0, status: "pulled_out", note: "Pulled out" },
  3: { factor: 0.0, status: "pulled_out", note: "Pulled out" },
  4: { factor: 1.0, status: "available", note: "Available" },
  5: { factor: 0.55, status: "partial", note: "Available after 2nd May" },
  6: { factor: 1.0, status: "available", note: "Available" },
  7: { factor: 1.0, status: "available", note: "Available" },
};

export const BASELINE_VERSION = "2027.4-collective-baseline";

/**
 * Canonical 10-franchise starting state (Confirmed Baseline):
 * - PBKS includes Marco Jansen's ₹7 Cr refund (₹25.60 Cr, 7 vacancies, 3 OS).
 * - LSG confirmed at ₹50.85 Cr, 8 vacancies, 4 OS (Mitchell Marsh ₹3.40 Cr refund + slot release).
 * - DC confirmed at ₹39.50 Cr, 9 vacancies, 4 OS (David Miller staying in IPL).
 * - GT has 3 vacancies and 2 OS slots.
 * - Combined confirmed baseline: ₹306.00 Cr (30600 L), 68 vacancies, 27 OS slots, ₹225 Cr regular, ₹81.00 Cr accelerated.
 */
export const CANONICAL_TEAM_BASELINE: Record<Team, TeamBaseline> = {
  CSK: { team: "CSK", purseLakh: 2805, slots: 6, overseasSlots: 2, regularEnvelopeLakh: 2200, acceleratedReserveLakh: 605 },
  SRH: { team: "SRH", purseLakh: 4015, slots: 7, overseasSlots: 3, regularEnvelopeLakh: 2800, acceleratedReserveLakh: 1215 },
  KKR: { team: "KKR", purseLakh: 4165, slots: 8, overseasSlots: 3, regularEnvelopeLakh: 3200, acceleratedReserveLakh: 965 },
  MI: { team: "MI", purseLakh: 3025, slots: 9, overseasSlots: 2, regularEnvelopeLakh: 2300, acceleratedReserveLakh: 725 },
  RCB: { team: "RCB", purseLakh: 1415, slots: 5, overseasSlots: 1, regularEnvelopeLakh: 900, acceleratedReserveLakh: 515 },
  DC: { team: "DC", purseLakh: 3950, slots: 9, overseasSlots: 4, regularEnvelopeLakh: 3000, acceleratedReserveLakh: 950 },
  LSG: { team: "LSG", purseLakh: 5085, slots: 8, overseasSlots: 4, regularEnvelopeLakh: 3700, acceleratedReserveLakh: 1385 },
  RR: { team: "RR", purseLakh: 2705, slots: 6, overseasSlots: 3, regularEnvelopeLakh: 2000, acceleratedReserveLakh: 705 },
  PBKS: { team: "PBKS", purseLakh: 2560, slots: 7, overseasSlots: 3, regularEnvelopeLakh: 1850, acceleratedReserveLakh: 710 },
  GT: { team: "GT", purseLakh: 875, slots: 3, overseasSlots: 2, regularEnvelopeLakh: 550, acceleratedReserveLakh: 325 },
};

export interface ResolvedBaseline {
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
  unavailablePlayers: string[];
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
    kusalMendisIncluded: input.kusalMendisIncluded ?? true,
  };

  const teams = Object.fromEntries(
    (Object.keys(CANONICAL_TEAM_BASELINE) as Team[]).map((t) => [t, { ...CANONICAL_TEAM_BASELINE[t] }]),
  ) as Record<Team, TeamBaseline>;

  // LSG — Mitchell Marsh independent controls (confirmed ₹50.85 Cr / 8 / 4 by default)
  teams.LSG.purseLakh = contingencies.marshRefundApproved ? 5085 : 4745;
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

  const vals = Object.values(teams);
  const totals = {
    purseLakh: vals.reduce((a, b) => a + b.purseLakh, 0),
    slots: vals.reduce((a, b) => a + b.slots, 0),
    overseasSlots: vals.reduce((a, b) => a + b.overseasSlots, 0),
    regularEnvelopeLakh: vals.reduce((a, b) => a + b.regularEnvelopeLakh, 0),
    acceleratedReserveLakh: vals.reduce((a, b) => a + b.acceleratedReserveLakh, 0),
  };

  const unavailablePlayers: string[] = [];
  if (!contingencies.fraserMcGurkAvailable) unavailablePlayers.push("Jake Fraser-McGurk");
  if (!contingencies.darylMitchellAvailable) unavailablePlayers.push("Daryl Mitchell");
  if (!contingencies.kusalMendisIncluded) unavailablePlayers.push("Kusal Mendis");

  return {
    version: BASELINE_VERSION,
    teams,
    totals,
    contingencies,
    activePoolCount: 282 - unavailablePlayers.length,
    unavailablePlayers,
  };
}
