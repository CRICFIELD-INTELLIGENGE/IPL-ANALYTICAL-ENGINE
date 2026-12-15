// Shared Tactical Recruitment Matching client & filter taxonomy
// Used by Live War Room, Recruitment Navigator, Role Matrix, and Strategy Playbook.
import { apiPost } from "./discovery-api";
import type { ScenarioEvent } from "./scenario-events";

export type TacticalTag =
  | "opener"
  | "no3"
  | "middle_order"
  | "no4"
  | "no5"
  | "finisher"
  | "no6"
  | "no7"
  | "left_handed"
  | "right_handed"
  | "wicketkeeper"
  | "specialist_batter"
  | "batting_all_rounder"
  | "spin_hitting"
  | "pace_hitting"
  | "powerplay_pace"
  | "middle_pace"
  | "death_pace"
  | "left_arm_pace"
  | "right_arm_pace"
  | "leg_spin"
  | "off_spin"
  | "left_arm_orthodox"
  | "left_arm_wrist_spin"
  | "multi_phase_bowling"
  | "pace_all_rounder"
  | "spin_all_rounder"
  | "batting_first_ar"
  | "bowling_first_ar"
  | "balanced_ar";

export const TACTICAL_TAG_GROUPS: { group: string; tags: { id: TacticalTag; label: string }[] }[] = [
  {
    group: "Batting",
    tags: [
      { id: "opener", label: "Opener" },
      { id: "no3", label: "No.3" },
      { id: "middle_order", label: "Middle order" },
      { id: "no4", label: "No.4" },
      { id: "no5", label: "No.5" },
      { id: "finisher", label: "Finisher" },
      { id: "no6", label: "No.6" },
      { id: "no7", label: "No.7" },
      { id: "left_handed", label: "Left-handed" },
      { id: "right_handed", label: "Right-handed" },
      { id: "wicketkeeper", label: "Wicketkeeper" },
      { id: "specialist_batter", label: "Specialist batter" },
      { id: "batting_all_rounder", label: "Batting AR" },
      { id: "spin_hitting", label: "Spin-hitting" },
      { id: "pace_hitting", label: "Pace-hitting" },
    ],
  },
  {
    group: "Bowling",
    tags: [
      { id: "powerplay_pace", label: "Powerplay pace" },
      { id: "middle_pace", label: "Middle-overs pace" },
      { id: "death_pace", label: "Death pace" },
      { id: "left_arm_pace", label: "Left-arm pace" },
      { id: "right_arm_pace", label: "Right-arm pace" },
      { id: "leg_spin", label: "Leg-spin" },
      { id: "off_spin", label: "Off-spin" },
      { id: "left_arm_orthodox", label: "Left-arm orthodox" },
      { id: "left_arm_wrist_spin", label: "Left-arm wrist" },
      { id: "multi_phase_bowling", label: "Multi-phase" },
    ],
  },
  {
    group: "All-rounders",
    tags: [
      { id: "pace_all_rounder", label: "Pace AR" },
      { id: "spin_all_rounder", label: "Spin AR" },
      { id: "batting_first_ar", label: "Batting-first AR" },
      { id: "bowling_first_ar", label: "Bowling-first AR" },
      { id: "balanced_ar", label: "Balanced AR" },
    ],
  },
];

export interface TacticalMatchRequest {
  mode?: "official" | "scenario";
  events?: ScenarioEvent[];
  tags?: TacticalTag[];
  matchMode?: "all" | "any";
  nationality?: "IND" | "OS" | "ASSOC" | "ALL";
  capped?: "Capped" | "Uncapped" | "ALL";
  maxBaseLakh?: number;
  maxExpectedLakh?: number;
  withinTeamMaxBid?: boolean;
  team?: string;
  openMandatesOnly?: boolean;
  availability?: "available" | "regular_upcoming" | "accelerated" | "recall_eligible" | "all";
  fitMode?: "primary" | "secondary" | "all";
  search?: string;
  limit?: number;
}

export interface TacticalMatchResult {
  srNo: number;
  name: string;
  setCode: string;
  setNo: number;
  country: string;
  overseas: boolean;
  cappedStatus: string;
  age: number | null;
  specialism: string;
  battingHand: string | null;
  bowlingStyle: string | null;
  reservePriceLakh: number;
  expectedMarketLakh: number;
  expectedRangeLakh: [number, number];
  availabilityStatus: string;
  recallEligible: boolean;
  acceleratedEligible: boolean;
  approvedTacticalRank: number | null;
  approvedBoardKey: string | null;
  filteredRank: number;
  availableCandidateRank: number | null;
  mandateFitScore: number | null;
  matchedMandateId: string | null;
  matchedMandateRole: string | null;
  fitTier: "primary" | "secondary" | "none";
  matchedTags: TacticalTag[];
  evidenceQuality: "record" | "profile" | "owner";
  competingTeams: { team: string; demandLevel: string }[];
  maxFeasibleBidLakh: number | null;
}

export interface TacticalMatchResponse {
  stateMeta: { stateVersion: string; officialHash: string; lastConfirmedUpdate: string | null };
  mode: "official" | "scenario";
  results: TacticalMatchResult[];
}

export function queryTacticalMatch(req: TacticalMatchRequest): Promise<TacticalMatchResponse> {
  return apiPost<TacticalMatchResponse>("/api/auction-plan/match", req);
}
