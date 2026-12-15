// Dedicated Franchise Strategy Profiles for KKR, MI, RCB, DC, LSG, RR, PBKS, and GT.
// Derived directly from docs/auction-2027/specs/{TEAM}_MASTER_SPEC.md and Phase 2/4 baseline rules.
import { AUCTION_PROCEDURE } from "./auction-procedure";
import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import type { Team } from "./plan";
import type { BaselineContingencies } from "./baseline";
import type { FranchiseStrategyProfile, RawIntelTeam } from "./franchise-strategy";

function rawTeam(team: Team): RawIntelTeam | undefined {
  return (intelJson as unknown as { teams: RawIntelTeam[] }).teams.find((t) => t.team === team);
}

export const KKR_STRATEGY: FranchiseStrategyProfile = {
  team: "KKR",
  name: "Kolkata Knight Riders",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 42,
  philosophy: "Aggressively pursue a complementary Set 4 frontline pace pair alongside an Indian middle-order starter (No. 4–5) while protecting Rinku's left-handed balance and Anukul's LA orthodox spin.",
  signatureTactic: "Set 4 pace pairing engine (OS + IND death/dual-phase) + ₹8 Cr Indian middle-order starter + ₹32 Cr regular-window envelope.",
  startingPurseLakh: 4165,
  vacancies: 8,
  overseasVacancies: 3,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 3200,
  acceleratedReserveLakh: 965,
  unallocatedReserveLakh: 65,
  preferredXI: rawTeam("KKR")?.preferredXI ?? [],
  impactOptions: rawTeam("KKR")?.impactOptions ?? [],
  budgetPools: [
    { id: "KKR-01", label: "Premium overseas frontline pacer", initialLakh: 1200, stretchLakh: 1400, essential: true, minFloorLakh: 200 },
    { id: "KKR-02", label: "Indian death / dual-phase frontline pacer", initialLakh: 800, stretchLakh: 1000, essential: true, minFloorLakh: 150 },
    { id: "KKR-03", label: "Indian middle-order starter (No. 4–5)", initialLakh: 800, stretchLakh: 950, essential: true, minFloorLakh: 100 },
    { id: "KKR-04", label: "Fourth major acquisition (pace AR / insurance)", initialLakh: 400, stretchLakh: 550, essential: false, minFloorLakh: 75 },
    { id: "KKR-05", label: "Four flexible depth & WK/spin acquisitions", initialLakh: 900, stretchLakh: 1000, essential: false, minFloorLakh: 120 },
  ],
  paceRoutes: [
    {
      id: "route_a",
      label: "Route A: Indian Death / Dual-Phase + OS Pace",
      indianPhase: "death",
      overseasPhase: "pp",
      indianCandidates: ["Avesh Khan", "Tushar Deshpande", "Satyanarayana Raju", "Raj Limbani", "Chetan Sakariya"],
      overseasCandidates: ["Sonny Baker", "Riley Meredith", "Spencer Johnson", "Fazalhaq Farooqi", "Blessing Muzarabani", "Adam Milne", "Ottneil Baartman"],
    },
    {
      id: "route_b",
      label: "Route B: OS Frontline Pace + Complementary Indian Pace",
      indianPhase: "death",
      overseasPhase: "death",
      indianCandidates: ["Satyanarayana Raju", "Tushar Deshpande", "Akash Deep", "Naman Tiwari", "Raj Limbani"],
      overseasCandidates: ["Trent Boult", "Matheesha Pathirana", "Anrich Nortje", "Ottneil Baartman", "Richard Gleeson"],
    },
  ],
  roadmap: [
    { setNo: 4, setCode: "FA1", stance: "primary", headline: "Premium frontline pace pairing (₹20 Cr shared bracket)", targets: ["Avesh Khan", "Trent Boult", "Matheesha Pathirana", "Tushar Deshpande", "Anrich Nortje"], notes: "Buying Avesh shifts OS targets to Baker/Meredith/Johnson (S12) or Farooqi/Muzarabani/Baartman (S19)." },
    { setNo: 5, setCode: "SP1", stance: "conditional", headline: "Low-priority OS spin check", targets: [], notes: "Preserve purse unless high-value tactical fit." },
    { setNo: 6, setCode: "UBA1", stance: "primary", headline: "Indian middle-order starter (No. 4–5)", targets: ["Nitish Rana", "Mahipal Lomror", "Nehal Wadhera"], notes: "Complement Rinku Singh; protect ₹8 Cr bracket." },
    { setNo: 7, setCode: "UAL1", stance: "scarcity", headline: "Indian pace AR & complementary spin AR", targets: ["Manvanth Kumar", "Sukhdeep Singh Bajwa"], notes: "Off-spin/batting-led spin AR preferred because Anukul already provides LA orthodox." },
    { setNo: 9, setCode: "UFA1", stance: "recovery", headline: "Indian pace depth", targets: ["Satyanarayana Raju", "Raj Limbani", "Naman Tiwari"], notes: "Cover if Set 4 Indian pace missed." },
    { setNo: 12, setCode: "FA2", stance: "recovery", headline: "Overseas pace recovery", targets: ["Sonny Baker", "Riley Meredith", "Spencer Johnson"], notes: "Primary Set 12 recovery window if Set 4 missed." },
  ],
  nominationCards: [
    { id: "card_kkr_pace", department: "Overseas / Indian pace cover", candidates: ["Fazalhaq Farooqi", "Blessing Muzarabani", "Adam Milne", "Ottneil Baartman"], condition: "Protect Set 19 pace pathways if Set 4/12 incomplete." },
    { id: "card_kkr_mo", department: "Indian middle order", candidates: ["Salman Nizar", "Yash Rathod", "Pukhraj Mann"], condition: "Activate if S6–S8 middle-order target missed." },
    { id: "card_kkr_ar", department: "Indian pace / spin AR", candidates: ["R S Ambrish", "Aman Khan", "Atit Sheth", "Shubhang Hegde"], condition: "Activate if S7 all-rounder unfilled." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export const MI_STRATEGY: FranchiseStrategyProfile = {
  team: "MI",
  name: "Mumbai Indians",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 42,
  philosophy: "One premium overseas Hardik-replacement acquisition (Set 2 batting-first pace AR, bowling-first AR, or attacking OS spinner) paired with 5–6 high-assurance domestic scouting buys across Sets 6–10.",
  signatureTactic: "High early assurance (5–6 buys) across Sets 2, 7 & 10; Bumrah + Arshdeep already lock premium pace so avoid redundant marquee pace wars.",
  startingPurseLakh: 3025,
  vacancies: 9,
  overseasVacancies: 2,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 2300,
  acceleratedReserveLakh: 725,
  unallocatedReserveLakh: 100,
  preferredXI: rawTeam("MI")?.preferredXI ?? [],
  impactOptions: rawTeam("MI")?.impactOptions ?? [],
  budgetPools: [
    { id: "MI-01", label: "Primary overseas AR / Hardik replacement", initialLakh: 1000, stretchLakh: 1200, essential: true, minFloorLakh: 150 },
    { id: "MI-02", label: "Indian attacking wrist-spinner", initialLakh: 500, stretchLakh: 650, essential: true, minFloorLakh: 75 },
    { id: "MI-03", label: "Indian finishing / dual-skill pace AR", initialLakh: 400, stretchLakh: 500, essential: true, minFloorLakh: 50 },
    { id: "MI-04", label: "Second overseas specialist / flexible bowler", initialLakh: 300, stretchLakh: 400, essential: false, minFloorLakh: 75 },
    { id: "MI-05", label: "Indian batting-capable spin AR", initialLakh: 200, stretchLakh: 300, essential: false, minFloorLakh: 30 },
    { id: "MI-06", label: "Indian PP pace depth", initialLakh: 150, stretchLakh: 250, essential: false, minFloorLakh: 30 },
    { id: "MI-07", label: "Indian death / dual-phase pace depth", initialLakh: 150, stretchLakh: 250, essential: false, minFloorLakh: 30 },
    { id: "MI-08", label: "Indian opening / middle wicketkeeper", initialLakh: 125, stretchLakh: 250, essential: false, minFloorLakh: 30 },
    { id: "MI-09", label: "Indian batting depth", initialLakh: 100, stretchLakh: 150, essential: false, minFloorLakh: 30 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 2, setCode: "AL1", stance: "primary", headline: "Hardik replacement routes (Stokes ~₹12 Cr / Forrester ~₹3 Cr / spin routes)", targets: ["Ben Stokes", "Dian Forrester", "Wanindu Hasaranga", "Nathan Smith", "Duan Jansen"], notes: "Route A batting-first pace AR, Route B bowling-first AR, Route C attacking OS spin." },
    { setNo: 6, setCode: "UBA1", stance: "bargain", headline: "Affordable Indian batting depth", targets: ["Himmat Singh", "Sahil Parakh"], notes: "Fill domestic depth slots cheaply for 9-vacancy assurance." },
    { setNo: 7, setCode: "UAL1", stance: "primary", headline: "Indian pace AR priority", targets: ["Manvanth Kumar", "Sukhdeep Singh Bajwa"], notes: "Core domestic finishing/dual-skill seam AR." },
    { setNo: 8, setCode: "UWK1", stance: "primary", headline: "Indian wicketkeeper succession", targets: ["Abishek Porel", "Mohammed Azharuddeen", "Siddharth Joon"], notes: "Lock WK depth before acceleration." },
    { setNo: 9, setCode: "UFA1", stance: "primary", headline: "Domestic PP/death pace depth", targets: ["Satyanarayana Raju", "Raj Limbani", "Naman Tiwari", "Money Grewal"], notes: "Complement Bumrah & Arshdeep at value." },
    { setNo: 10, setCode: "USP1", stance: "primary", headline: "Attacking Indian wrist-spin", targets: ["Bailapudi Yeswanth", "Karanveer Chadha", "Mayank Markande"], notes: "Critical Set 10 priority; Santner already covers LA orthodox." },
    { setNo: 11, setCode: "AL2", stance: "recovery", headline: "Overseas AR recovery", targets: ["Wiaan Mulder", "Will Sutherland"], notes: "Activate if Set 2 missed." },
  ],
  nominationCards: [
    { id: "card_mi_pace_ar", department: "Indian pace AR", candidates: ["R S Ambrish", "Samant Jakhar", "Atit Sheth"], condition: "Activate if Set 7 pace AR unfilled." },
    { id: "card_mi_wrist", department: "Attacking wrist-spin", candidates: ["Vignesh Puthur", "Mohit Rathee", "Vishal Nishad"], condition: "Activate if Set 10 wrist-spin missed." },
    { id: "card_mi_pace", department: "Domestic PP/death pace", candidates: ["Money Grewal", "Chetan Sakariya", "Deepesh Devendran"], condition: "Protect 9-vacancy assurance." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export const RCB_STRATEGY: FranchiseStrategyProfile = {
  team: "RCB",
  name: "Royal Challengers Bengaluru",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 16,
  philosophy: "Patient succession planning around a 20-player retained core: target attacking Indian spin, Krunal Pandya LA-orthodox insurance, left-arm/dual-phase Indian pace, and one value overseas batting AR.",
  signatureTactic: "Only 5 vacancies & ₹14.15 Cr purse — exploit ability to withdraw from starter-level bidding wars and target 2–3 disciplined Sets 6–10 buys.",
  startingPurseLakh: 1415,
  vacancies: 5,
  overseasVacancies: 1,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 900,
  acceleratedReserveLakh: 515,
  unallocatedReserveLakh: 65,
  preferredXI: rawTeam("RCB")?.preferredXI ?? [],
  impactOptions: rawTeam("RCB")?.impactOptions ?? [],
  budgetPools: [
    { id: "RCB-01", label: "Attacking Indian spinner", initialLakh: 350, stretchLakh: 450, essential: true, minFloorLakh: 50 },
    { id: "RCB-02", label: "Krunal Pandya insurance (Indian LHB + LA orthodox)", initialLakh: 250, stretchLakh: 350, essential: true, minFloorLakh: 30 },
    { id: "RCB-03", label: "Complementary Indian pace (LA PP / dual-phase)", initialLakh: 250, stretchLakh: 350, essential: false, minFloorLakh: 30 },
    { id: "RCB-04", label: "Flexible Indian batting succession", initialLakh: 200, stretchLakh: 300, essential: false, minFloorLakh: 30 },
    { id: "RCB-05", label: "Overseas batting AR / Bethell-style insurance", initialLakh: 300, stretchLakh: 400, essential: false, minFloorLakh: 75 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 2, setCode: "AL1", stance: "conditional", headline: "Conditional overseas batting AR", targets: ["Dian Forrester", "Rachin Ravindra"], notes: "Only at value; withdraw if price escalates." },
    { setNo: 6, setCode: "UBA1", stance: "conditional", headline: "Flexible Indian batting", targets: ["Mahipal Lomror", "Nitish Rana"], notes: "Value succession cover only." },
    { setNo: 7, setCode: "UAL1", stance: "primary", headline: "Krunal Pandya insurance (LHB + LA orthodox)", targets: ["Khilan Patel", "Prashant Veer"], notes: "Lower willingness-to-pay than CSK because RCB already has Krunal starting." },
    { setNo: 9, setCode: "UFA1", stance: "primary", headline: "Complementary Indian pace", targets: ["Naman Tiwari", "Raj Limbani", "Satyanarayana Raju"], notes: "Favour left-arm PP or dual-phase." },
    { setNo: 10, setCode: "USP1", stance: "primary", headline: "Attacking Indian wrist-spinner", targets: ["Bailapudi Yeswanth", "Karanveer Chadha", "Mayank Markande"], notes: "Primary Set 10 priority." },
    { setNo: 11, setCode: "AL2", stance: "conditional", headline: "Value overseas batting AR insurance", targets: ["Michael Bracewell", "Wiaan Mulder"], notes: "Single OS slot insurance." },
  ],
  nominationCards: [
    { id: "card_rcb_spin", department: "Attacking Indian spinner", candidates: ["Vignesh Puthur", "Mohit Rathee", "Kumar Kartikeya"], condition: "Activate if Set 10 spinner missed." },
    { id: "card_rcb_krunal", department: "Krunal insurance (LA orthodox AR)", candidates: ["Ajay Kookana", "Shubhang Hegde", "Atharva Ankolekar", "Tanush Kotian", "Harsh Tyagi"], condition: "Activate if Set 7 spin AR missed." },
    { id: "card_rcb_pace", department: "Complementary Indian pace", candidates: ["Chetan Sakariya", "Deepesh Devendran"], condition: "Activate if Set 9 pace missed." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export function buildDcStrategy(contingencies: BaselineContingencies = {}): FranchiseStrategyProfile {
  const millerAvail = contingencies.millerAvailable ?? true;
  const refund = contingencies.millerRefundApproved ?? false;
  const slotReleased = contingencies.millerSlotReleased ?? false;
  const purseLakh = refund ? 4150 : 3950;
  const vacancies = slotReleased ? 10 : 9;
  const overseasVacancies = slotReleased ? 5 : 4;
  return {
    team: "DC",
    name: "Delhi Capitals",
    strategyDepth: "reference_deck",
    scoutingEntriesCount: 0,
    philosophy: millerAvail
      ? "Miller available: bowling-first reconstruction targeting frontline pace (OS + IND), Indian opener, attacking spin, and complementary batting depth across 5–6 regular-window buys."
      : "Miller unavailable: hybrid batting + bowling reconstruction — promote overseas middle-order finishing (Set 1 Hetmyer) while protecting frontline pace.",
    signatureTactic: millerAvail
      ? "High-assurance 5–6 regular-window buys (Sets 4–10, 12) with ₹30 Cr regular envelope and 4 OS slots."
      : "Miller-unavailable pivot: elevate Set 1 overseas middle-order finishing while preserving Set 4/9/12 pace.",
    startingPurseLakh: purseLakh,
    vacancies,
    overseasVacancies,
    nominationAllowance: 6,
    regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
    regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
    regularEnvelopeLakh: refund ? 3150 : 3000,
    acceleratedReserveLakh: refund ? 1000 : 950,
    unallocatedReserveLakh: 100,
    preferredXI: rawTeam("DC")?.preferredXI ?? [],
    impactOptions: rawTeam("DC")?.impactOptions ?? [],
    budgetPools: [
      { id: "DC-01", label: millerAvail ? "Indian aggressive opener" : "Indian aggressive opener | Overseas middle-order finishing batter / batting AR (shared Miller-replacement money)", initialLakh: 800, stretchLakh: 1000, essential: true, minFloorLakh: 100 },
      { id: "DC-02", label: "Overseas multi-phase frontline pacer", initialLakh: 950, stretchLakh: 1150, essential: true, minFloorLakh: 150 },
      { id: "DC-03", label: "Indian death / dual-phase pacer", initialLakh: 700, stretchLakh: 900, essential: true, minFloorLakh: 100 },
      { id: "DC-04", label: "Complementary overseas death pacer", initialLakh: 500, stretchLakh: 650, essential: false, minFloorLakh: 75 },
      { id: "DC-05", label: "Attacking wrist / mystery spin", initialLakh: 450, stretchLakh: 600, essential: false, minFloorLakh: 50 },
      { id: "DC-06", label: millerAvail ? "Additional batting & WK depth" : "Indian batting spin AR | Indian middle-order wicketkeeper batter | Overseas specialist spinner", initialLakh: 450, stretchLakh: 600, essential: false, minFloorLakh: 90 },
    ],
    paceRoutes: null,
    roadmap: [
      { setNo: 1, setCode: "BA1", stance: "primary", headline: millerAvail ? "Indian aggressive opener" : "Overseas finishing pivot (Hetmyer)", targets: millerAvail ? ["Pathum Nissanka"] : ["Bevon Jacobs", "Daryl Mitchell", "Shimron Hetmyer"], notes: millerAvail ? "Only at value." : "Miller unavailable elevates Set 1 overseas finishing." },
      { setNo: 4, setCode: "FA1", stance: "primary", headline: "Critical frontline pace", targets: ["Avesh Khan", "Trent Boult", "Matheesha Pathirana", "Tushar Deshpande"], notes: "Anchor both Indian death and overseas multi-phase pace." },
      { setNo: 6, setCode: "UBA1", stance: "primary", headline: "Indian opener / batting insurance", targets: ["Sahil Parakh", "Yash Dhull"], notes: "Broad Indian opening market preserves overseas finishing budget." },
      { setNo: 8, setCode: "UWK1", stance: "bargain", headline: "Indian WK / top-order depth", targets: ["Abishek Porel", "Mohammed Azharuddeen"], notes: "High-assurance domestic WK cover." },
      { setNo: 10, setCode: "USP1", stance: "primary", headline: "Attacking Indian wrist-spin", targets: ["Bailapudi Yeswanth", "Karanveer Chadha", "Mayank Markande"], notes: "Complement Axar (LA orthodox) and Vipraj." },
      { setNo: 12, setCode: "FA2", stance: "recovery", headline: "Overseas pace recovery", targets: ["Sonny Baker", "Mahli Beardman", "Spencer Johnson"], notes: "Secure second OS pacer if Set 4 only yields one." },
    ],
    nominationCards: [
      { id: "card_dc_pace", department: "Overseas / Indian pace", candidates: ["Ottneil Baartman", "Richard Gleeson", "Chetan Sakariya", "Satyanarayana Raju"], condition: "Fill remaining pace slots." },
      { id: "card_dc_opener", department: "Indian opening depth", candidates: ["Atharva Taide", "Vihaan Malhotra", "Aaryavir Sehwag"], condition: "Activate if S6–S8 opener missed." },
    ],
    playerCapsLakh: {},
    departmentExclusions: {},
  };
}

export function buildLsgStrategy(contingencies: BaselineContingencies = {}): FranchiseStrategyProfile {
  const refund = contingencies.marshRefundApproved ?? true;
  const slotReleased = contingencies.marshSlotReleased ?? true;
  const purseLakh = refund ? 5085 : 4745;
  const vacancies = slotReleased ? 8 : 7;
  const overseasVacancies = slotReleased ? 4 : 3;
  return {
    team: "LSG",
    name: "Lucknow Super Giants",
    strategyDepth: "reference_deck",
    scoutingEntriesCount: 0,
    philosophy: "Adaptive premium recruitment across ₹47.45 Cr / ₹50.85 Cr scenarios: prioritise an Indian middle-order starter, reliable OS multi-phase pace, and complementary ARs without forcing an overpriced OS opener when Markram/Inglis cover opening.",
    signatureTactic: "Major financial strength (₹34–37 Cr regular envelope) deployed selectively — demand drops immediately once each core department fills.",
    startingPurseLakh: purseLakh,
    vacancies,
    overseasVacancies,
    nominationAllowance: 6,
    regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
    regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
    regularEnvelopeLakh: refund ? 3700 : 3400,
    acceleratedReserveLakh: refund ? 1385 : 1345,
    unallocatedReserveLakh: refund ? 185 : 145,
    preferredXI: rawTeam("LSG")?.preferredXI ?? [],
    impactOptions: rawTeam("LSG")?.impactOptions ?? [],
    budgetPools: slotReleased
      ? [
          { id: "LSG-01", label: "Overseas opener (Marsh replacement)", initialLakh: refund ? 1200 : 1100, stretchLakh: 1400, essential: true, minFloorLakh: 150 },
          { id: "LSG-02", label: "Starting Indian middle-order batter", initialLakh: 800, stretchLakh: 950, essential: true, minFloorLakh: 100 },
          { id: "LSG-03", label: "Reliable frontline overseas pacer", initialLakh: 800, stretchLakh: 1000, essential: true, minFloorLakh: 150 },
          { id: "LSG-04", label: "Complementary overseas pace AR", initialLakh: refund ? 600 : 500, stretchLakh: 750, essential: false, minFloorLakh: 75 },
          { id: "LSG-05", label: "Flexible overseas middle-order backup", initialLakh: refund ? 400 : 300, stretchLakh: 500, essential: false, minFloorLakh: 75 },
          { id: "LSG-06", label: "Indian batting spin AR (off-spin preferred)", initialLakh: 400, stretchLakh: 500, essential: false, minFloorLakh: 30 },
          { id: "LSG-07", label: "Indian pace AR", initialLakh: 400, stretchLakh: 500, essential: false, minFloorLakh: 30 },
          { id: "LSG-08", label: "Indian opening batter", initialLakh: 300, stretchLakh: 400, essential: false, minFloorLakh: 30 },
        ]
      : [
          { id: "LSG-01", label: "Overseas opener / flexible batting", initialLakh: refund ? 1100 : 1000, stretchLakh: 1300, essential: true, minFloorLakh: 150 },
          { id: "LSG-02", label: "Starting Indian middle-order batter", initialLakh: refund ? 1000 : 900, stretchLakh: 1150, essential: true, minFloorLakh: 100 },
          { id: "LSG-03", label: "Reliable frontline overseas pacer", initialLakh: refund ? 900 : 800, stretchLakh: 1050, essential: true, minFloorLakh: 150 },
          { id: "LSG-04", label: "Complementary overseas flexible AR", initialLakh: refund ? 700 : 600, stretchLakh: 800, essential: false, minFloorLakh: 75 },
          { id: "LSG-05", label: "Indian batting spin AR (off-spin preferred)", initialLakh: 500, stretchLakh: 600, essential: false, minFloorLakh: 30 },
          { id: "LSG-06", label: "Indian pace AR", initialLakh: 400, stretchLakh: 500, essential: false, minFloorLakh: 30 },
          { id: "LSG-07", label: "Indian opening batter", initialLakh: 300, stretchLakh: 400, essential: false, minFloorLakh: 30 },
        ],
    paceRoutes: null,
    roadmap: [
      { setNo: 1, setCode: "BA1", stance: "primary", headline: "Evaluate OS opener (don't force if overpriced)", targets: ["Pathum Nissanka", "Tim Seifert"], notes: "Markram/Inglis provide fallback opening construction." },
      { setNo: 2, setCode: "AL1", stance: "primary", headline: "Overseas pace AR / Rachin option", targets: ["Rachin Ravindra", "Ben Stokes", "Dian Forrester"], notes: "Flexible all-rounder upgrade." },
      { setNo: 4, setCode: "FA1", stance: "primary", headline: "Reliable frontline overseas pacer", targets: ["Trent Boult", "Matheesha Pathirana", "Anrich Nortje"], notes: "Secure one dependable multi-phase OS pacer." },
      { setNo: 6, setCode: "UBA1", stance: "primary", headline: "Starting Indian middle-order batter", targets: ["Nitish Rana", "Nehal Wadhera", "Mahipal Lomror"], notes: "Prefer RHB where comparable, without excluding strong LHB." },
      { setNo: 7, setCode: "UAL1", stance: "scarcity", headline: "Complementary off-spin AR & pace AR", targets: ["Manvanth Kumar", "Khilan Patel"], notes: "Shahbaz (LAO), Kuldeep (LAWS), Digvesh (RALS) exist — off-spin batting AR preferred." },
    ],
    nominationCards: [
      { id: "card_lsg_os_pace", department: "Overseas frontline pace", candidates: ["Ottneil Baartman", "Blessing Muzarabani", "Fazalhaq Farooqi", "Dilshan Madushanka"], condition: "Activate if S4/S12 OS pace missed." },
      { id: "card_lsg_ind_ar", department: "Indian spin / pace AR", candidates: ["Shubhang Hegde", "Aman Bhadoriya", "R S Ambrish"], condition: "Activate if S7 targets missed." },
    ],
    playerCapsLakh: {},
    departmentExclusions: {},
  };
}

export const RR_STRATEGY: FranchiseStrategyProfile = {
  team: "RR",
  name: "Rajasthan Royals",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 0,
  philosophy: "Overseas batting-first recruitment in Sets 1–2 (₹13 Cr shared bracket), selective specialist bowling insurance (OS frontline + Indian PP), and affordable Jadeja succession.",
  signatureTactic: "A full-season overseas power hitter or one genuine overseas all-rounder plus an Indian batter; Hetmyer and Stokes are conditional premium opportunities.",
  startingPurseLakh: 2705,
  vacancies: 6,
  overseasVacancies: 3,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 2000,
  acceleratedReserveLakh: 705,
  unallocatedReserveLakh: 105,
  preferredXI: rawTeam("RR")?.preferredXI ?? [],
  impactOptions: rawTeam("RR")?.impactOptions ?? [],
  budgetPools: [
    { id: "RR-01", label: "Overseas middle-order power hitter", initialLakh: 750, stretchLakh: 950, essential: true, minFloorLakh: 150 },
    { id: "RR-02", label: "Overseas finishing pace AR", initialLakh: 550, stretchLakh: 750, essential: true, minFloorLakh: 100 },
    { id: "RR-03", label: "Overseas specialist frontline pace", initialLakh: 500, stretchLakh: 650, essential: false, minFloorLakh: 75 },
    { id: "RR-04", label: "Indian powerplay pacer", initialLakh: 300, stretchLakh: 400, essential: false, minFloorLakh: 30 },
    { id: "RR-05", label: "Indian Jadeja succession (spin AR)", initialLakh: 300, stretchLakh: 450, essential: false, minFloorLakh: 30 },
    { id: "RR-06", label: "Indian middle-order wicketkeeper-batter", initialLakh: 200, stretchLakh: 300, essential: false, minFloorLakh: 30 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 1, setCode: "BA1", stance: "primary", headline: "Overseas middle-order power hitter", targets: ["Bevon Jacobs", "Shimron Hetmyer", "Daryl Mitchell"], notes: "Full-season middle-order options; do not build the route on a limited-availability batter." },
    { setNo: 2, setCode: "AL1", stance: "primary", headline: "Overseas finishing pace AR", targets: ["Dian Forrester", "Ben Stokes"], notes: "If Hetmyer bought at premium, reduce Stokes ceiling." },
    { setNo: 4, setCode: "FA1", stance: "conditional", headline: "Overseas frontline pace check", targets: ["Trent Boult", "Anrich Nortje"], notes: "Preserve ₹5 Cr OS pace bracket unless value aligns." },
    { setNo: 7, setCode: "UAL1", stance: "scarcity", headline: "Jadeja succession at value", targets: ["Khilan Patel", "Prashant Veer"], notes: "Compare against accelerated LA-orthodox options." },
    { setNo: 8, setCode: "UWK1", stance: "bargain", headline: "Indian middle-order WK", targets: ["Abishek Porel", "Mohammed Azharuddeen"], notes: "Value backup WK." },
    { setNo: 9, setCode: "UFA1", stance: "primary", headline: "Indian PP pacer", targets: ["Naman Tiwari", "Money Grewal", "Satyanarayana Raju"], notes: "New-ball support." },
  ],
  nominationCards: [
    { id: "card_rr_os_fin", department: "OS middle-order / finishing AR", candidates: ["Wiaan Mulder", "Will Sutherland", "Daniel Sams"], condition: "Recovery if Set 1/2 missed." },
    { id: "card_rr_jadeja", department: "Jadeja succession", candidates: ["Ajay Kookana", "Atharva Ankolekar", "Shubhang Hegde", "Harsh Tyagi"], condition: "Activate if Set 7 spin AR missed." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export const PBKS_STRATEGY: FranchiseStrategyProfile = {
  team: "PBKS",
  name: "Punjab Kings",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 0,
  philosophy: "Bowling-first adaptive recruitment on a locked ₹24.60 Cr purse (Marco Jansen ₹7 Cr refund included): replace Jansen's bowling-first left-arm pace, add complementary OS bowling/spin AR, and secure Indian death pace.",
  signatureTactic: "Locked ₹24.60 Cr purse (7 slots, 3 OS): ₹18.50 Cr regular / ₹6.10 Cr accelerated.",
  startingPurseLakh: 2460,
  vacancies: 7,
  overseasVacancies: 3,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 1850,
  acceleratedReserveLakh: 610,
  unallocatedReserveLakh: 10,
  preferredXI: rawTeam("PBKS")?.preferredXI ?? [],
  impactOptions: rawTeam("PBKS")?.impactOptions ?? [],
  budgetPools: [
    { id: "PBKS-01", label: "Overseas Jansen replacement (bowling-first pace AR)", initialLakh: 650, stretchLakh: 800, essential: true, minFloorLakh: 100 },
    { id: "PBKS-02", label: "Overseas frontline pace or attacking spin", initialLakh: 500, stretchLakh: 650, essential: true, minFloorLakh: 75 },
    { id: "PBKS-03", label: "Overseas complementary spin AR", initialLakh: 400, stretchLakh: 500, essential: false, minFloorLakh: 75 },
    { id: "PBKS-04", label: "Indian death / dual-phase frontline pace", initialLakh: 300, stretchLakh: 400, essential: true, minFloorLakh: 30 },
    { id: "PBKS-05", label: "Indian finishing batter", initialLakh: 250, stretchLakh: 350, essential: false, minFloorLakh: 30 },
    { id: "PBKS-06", label: "Indian complementary spin / spin AR (off-spin preferred)", initialLakh: 200, stretchLakh: 300, essential: false, minFloorLakh: 30 },
    { id: "PBKS-07", label: "Indian backup opening batter", initialLakh: 150, stretchLakh: 200, essential: false, minFloorLakh: 30 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 2, setCode: "AL1", stance: "primary", headline: "Jansen replacement routes (Duan / Nathan Smith / Springer)", targets: ["Duan Jansen", "Nathan Smith", "Shamar Springer"], notes: "Bowling-first pace AR; Hardik & Omarzai reduce need for batting-first OS pace AR." },
    { setNo: 4, setCode: "FA1", stance: "primary", headline: "Overseas frontline pace / Indian death pace", targets: ["Avesh Khan", "Tushar Deshpande", "Trent Boult"], notes: "Value discipline within ₹24.60 Cr purse." },
    { setNo: 5, setCode: "SP1", stance: "conditional", headline: "Overseas attacking spin alternative", targets: ["Maheesh Theekshana", "Mujeeb Ur Rahman", "AM Ghazanfar"], notes: "Alternative if overseas pace slot goes to Jansen replacement." },
    { setNo: 9, setCode: "UFA1", stance: "primary", headline: "Indian death / dual-phase pace", targets: ["Satyanarayana Raju", "Raj Limbani"], notes: "Support Arshdeep in death overs." },
    { setNo: 11, setCode: "AL2", stance: "recovery", headline: "All-rounder recovery pathways", targets: ["Daniel Sams", "Matthew Forde", "Wiaan Mulder", "Will Sutherland"], notes: "Activate if Set 2 Jansen replacement missed." },
  ],
  nominationCards: [
    { id: "card_pbks_os", department: "Overseas bowling / spin AR", candidates: ["George Linde", "Ottneil Baartman", "Blessing Muzarabani", "Dilshan Madushanka"], condition: "Protect 3 OS slots." },
    { id: "card_pbks_ind", department: "Indian death pace & off-spin AR", candidates: ["Chetan Sakariya", "Pugazhendi Akash", "Aman Bhadoriya"], condition: "Chahal/Brar/Connolly exist; off-spin preferred." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};

export const GT_STRATEGY: FranchiseStrategyProfile = {
  team: "GT",
  name: "Gujarat Titans",
  strategyDepth: "reference_deck",
  scoutingEntriesCount: 0,
  philosophy: "Selective finishing reinforcement, retained-core protection and value-based succession planning across only 3 vacancies (₹9.05 Cr purse).",
  signatureTactic: "Preferred 2 Indian + 1 OS route (Forrester + Indian finisher + young Indian batter); avoid premium bidding wars and never force full purse spend.",
  startingPurseLakh: 905,
  vacancies: 3,
  overseasVacancies: 2,
  nominationAllowance: 6,
  regularWindowMaxSet: AUCTION_PROCEDURE.regularThroughSet,
  regularWindowMaxLot: AUCTION_PROCEDURE.regularThroughLot,
  regularEnvelopeLakh: 550,
  acceleratedReserveLakh: 355,
  unallocatedReserveLakh: 105,
  preferredXI: rawTeam("GT")?.preferredXI ?? [],
  impactOptions: rawTeam("GT")?.impactOptions ?? [],
  budgetPools: [
    { id: "GT-01", label: "Overseas finishing AR / Holder insurance", initialLakh: 450, stretchLakh: 525, essential: true, minFloorLakh: 75 },
    { id: "GT-02", label: "Indian finishing batter (No. 5–7)", initialLakh: 250, stretchLakh: 350, essential: true, minFloorLakh: 30 },
    { id: "GT-03", label: "Young Indian top-order batting succession", initialLakh: 100, stretchLakh: 175, essential: false, minFloorLakh: 30 },
  ],
  paceRoutes: null,
  roadmap: [
    { setNo: 1, setCode: "BA1", stance: "conditional", headline: "Opportunistic batting check", targets: ["Bevon Jacobs"], notes: "Value batting only; keep Holder insurance affordable." },
    { setNo: 2, setCode: "AL1", stance: "primary", headline: "Overseas finishing AR (Forrester / Nathan / Duan / Springer)", targets: ["Dian Forrester", "Nathan Smith", "Duan Jansen", "Shamar Springer"], notes: "Forrester at ~₹3 Cr promotes Indian finishing upgrade." },
    { setNo: 6, setCode: "UBA1", stance: "primary", headline: "Indian No. 5–7 finisher", targets: ["Himmat Singh", "Kushal Hebbar", "Mahipal Lomror"], notes: "Complement Tewatia, Washington & Kushagra." },
    { setNo: 11, setCode: "AL2", stance: "recovery", headline: "Overseas AR recovery", targets: ["Wiaan Mulder", "Will Sutherland"], notes: "Activate if Sets 1–2 missed." },
  ],
  nominationCards: [
    { id: "card_gt_fin", department: "Indian finisher", candidates: ["Salman Nizar", "Yash Rathod", "Pukhraj Mann"], condition: "Activate if Set 6 finisher missed." },
    { id: "card_gt_youth", department: "Young Indian batting", candidates: ["K Himateja", "Vihaan Malhotra", "Aaryavir Sehwag"], condition: "Affordable developmental cover." },
  ],
  playerCapsLakh: {},
  departmentExclusions: {},
};
