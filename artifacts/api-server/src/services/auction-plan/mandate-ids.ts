// Canonical semantic mandate ids ("MI.IND_WRIST_SPIN") and the founder's slot-by-slot requirements for all ten franchises.
// Legacy ids reuse the same "MI-01" for different roles in the intelligence file and in the budget pools, so they are never
// joined by string: each namespace ("pool" / "intel") has its own explicit map here.
import { departmentRequirements } from "./mandate-pool";
import { getFranchiseStrategy } from "./franchise-strategy";
import type { BaselineContingencies } from "./baseline";
import type { Team } from "./plan";

/** [code, required role, priority, budget pool id, founder's own slot budget (only where the pool is shared and the founder split it)] */
type Slot = readonly [string, string, "P0" | "P1" | "P2", string, number?, number?];

const CSK: Slot[] = [
  ["IND_FRONTLINE_PACE", "Indian frontline powerplay / dual-phase pacer", "P0", "pace_pair", 1000, 1200],
  ["OS_FRONTLINE_PACE", "Overseas complementary frontline pacer", "P0", "pace_pair", 600, 800],
  ["IND_SPIN_AR_NO7", "Indian batting-capable spin all-rounder, No. 7", "P0", "ind_ar_pair", 600, 1000],
  ["IND_LHB_BACKUP", "Indian left-handed middle / lower-order batting backup", "P1", "lhb_backup"],
  ["IND_DEPTH_FLEX", "Indian flexible pace AR / death pacer / batting depth", "P1", "ind_ar_pair", 200, 200],
  ["OS_FLEX_COVER", "Overseas flexible spinner / pace AR / bowling insurance", "P2", "flex_os"],
  ["OS_MIDDLE_ORDER_POWER", "Overseas No. 4-6 middle-order power hitter / batting AR", "P0", "os_middle_power", 600, 600],
];

const SRH_DEFAULT: Slot[] = [
  ["OS_OPENER", "Overseas aggressive opener", "P0", "SRH-01"],
  ["IND_FINISHER_PACE_AR", "Indian proven finisher / pace AR", "P0", "SRH-02"],
  ["IND_SPIN_AR", "Indian spin all-rounder", "P1", "SRH-03"],
  ["OS_PACE_AR", "Overseas finishing pace AR", "P1", "SRH-04"],
  ["IND_BACKUP_OPENER", "Indian aggressive backup opener", "P1", "SRH-05"],
  ["IND_MIDDLE_ORDER", "Indian middle-order batter", "P2", "SRH-06"],
  ["OS_MIDDLE_ORDER_AR", "Overseas middle-order batting AR", "P2", "SRH-07"],
];
const SRH_NO_CUMMINS: Slot[] = [
  ["OS_OPENER", "Overseas aggressive full-season opener", "P0", "SRH-01"],
  ["IND_PP_PACE", "Indian frontline powerplay pacer", "P0", "SRH-08"],
  ["IND_MIDDLE_ORDER_AR", "Indian middle-order batting AR, No. 6-7", "P0", "SRH-02"],
  ["OS_FRONTLINE_PACE", "Overseas frontline powerplay / multi-phase pacer", "P0", "SRH-09"],
  ["IND_ATTACK_SPIN", "Indian attacking specialist spinner", "P1", "SRH-10"],
  ["IND_BACKUP_OPENER", "Indian backup opener / flexible batter", "P2", "SRH-05"],
  ["OS_SPIN_OR_PACE_AR", "Overseas spin AR / pace AR", "P1", "SRH-07"],
];

const KKR: Slot[] = [
  ["OS_PREMIUM_PACE", "Premium overseas frontline pacer", "P0", "KKR-01"],
  ["IND_DEATH_PACE", "Indian death / dual-phase frontline pacer", "P0", "KKR-02"],
  ["IND_MIDDLE_ORDER_STARTER", "Indian starting middle-order batter, No. 4-5", "P0", "KKR-03"],
  ["OS_PACE_AR", "Overseas flexible pace AR / bowling insurance", "P1", "KKR-04"],
  ["IND_FINISHING_PACE_AR", "Indian finishing pace AR", "P1", "KKR-05"],
  ["IND_SPIN_AR", "Indian complementary off-spin / batting spin AR", "P1", "KKR-05"],
  ["IND_OPENER_WK", "Indian aggressive opener / wicketkeeper backup", "P2", "KKR-05"],
  ["OS_DEPTH", "Flexible overseas depth", "P2", "KKR-05"],
];

const MI: Slot[] = [
  ["OS_PACE_AR_PRIMARY", "Overseas pace-bowling / finishing AR", "P0", "MI-01"],
  ["IND_WRIST_SPIN", "Indian attacking leg-spinner / wrist-spinner", "P0", "MI-02"],
  ["IND_FINISHING_PACE_AR", "Indian finishing pace AR", "P0", "MI-03"],
  ["OS_SPECIALIST_BOWLER", "Overseas complementary specialist bowler", "P1", "MI-04"],
  ["IND_SPIN_AR", "Indian batting spin AR / off-spin depth", "P1", "MI-05"],
  ["IND_PP_PACE", "Indian powerplay pacer", "P1", "MI-06"],
  ["IND_DEATH_PACE", "Indian death / dual-phase pacer", "P1", "MI-07"],
  ["IND_MIDDLE_ORDER_WK", "Indian middle-order wicketkeeper-batter", "P1", "MI-08"],
  ["IND_BACKUP_OPENER", "Indian opening / flexible batting backup", "P2", "MI-09"],
];

const DC_DEFAULT: Slot[] = [
  ["IND_OPENER", "Indian aggressive starting opener", "P0", "DC-01"],
  ["OS_FRONTLINE_PACE", "Overseas frontline multi-phase pacer", "P0", "DC-02"],
  ["IND_DEATH_PACE", "Indian death / dual-phase frontline pacer", "P0", "DC-03"],
  ["OS_DEATH_PACE", "Overseas complementary death specialist pacer", "P1", "DC-04"],
  ["IND_WRIST_SPIN", "Indian attacking wrist-spinner", "P1", "DC-05"],
  ["BATTING_WK_DEPTH", "Indian / overseas middle-order batting or wicketkeeper depth", "P2", "DC-06"],
];
const DC_NO_MILLER: Slot[] = [
  ["IND_OPENER", "Indian aggressive starting opener", "P0", "DC-01"],
  ["OS_FRONTLINE_PACE", "Overseas frontline multi-phase pacer", "P0", "DC-02"],
  ["IND_DEATH_PACE", "Indian death / dual-phase frontline pacer", "P0", "DC-03"],
  ["OS_DEATH_PACE", "Overseas complementary death specialist pacer", "P1", "DC-04"],
  ["IND_WRIST_SPIN", "Indian attacking wrist-spinner", "P1", "DC-05"],
  ["OS_MIDDLE_ORDER_FINISHER", "Overseas middle-order finishing batter / batting AR", "P0", "DC-01"],
  ["IND_SPIN_AR", "Indian batting spin AR", "P2", "DC-06"],
  ["IND_MIDDLE_ORDER_WK", "Indian flexible middle-order / wicketkeeper batting depth", "P2", "DC-06"],
  ["OS_SPIN_COVER", "Overseas specialist spinner", "P1", "DC-06"],
];

const lsg = (released: boolean): Slot[] => {
  const rows: Slot[] = [
    ["OS_OPENER", "Overseas aggressive opener", "P0", "LSG-01"],
    ["IND_MIDDLE_ORDER_STARTER", "Indian starting middle-order batter, No. 4-5", "P0", "LSG-02"],
    ["OS_FRONTLINE_PACE", "Overseas reliable frontline multi-phase pacer", "P0", "LSG-03"],
    ["OS_PACE_AR", "Overseas complementary pace AR", "P1", "LSG-04"],
    ["OS_MIDDLE_ORDER_BACKUP", "Overseas flexible middle-order batter", "P1", "LSG-05"],
    ["IND_SPIN_AR", "Indian batting spin AR, off-spin preferred", "P1", "LSG-06"],
    ["IND_PACE_AR", "Indian pace AR", "P1", "LSG-07"],
    ["IND_OPENER", "Indian opening batter", "P1", "LSG-08"],
  ];
  // Without the released slot there is no overseas middle-order backup line, and the later pool ids move up by one.
  return released ? rows : rows.filter((r) => r[0] !== "OS_MIDDLE_ORDER_BACKUP").map((r, i) => [r[0], r[1], r[2], `LSG-0${i + 1}`] as const);
};

const RR: Slot[] = [
  ["OS_MIDDLE_ORDER_POWER", "Overseas No. 4-6 middle-order power hitter", "P0", "RR-01"],
  ["OS_PACE_AR", "Overseas finishing pace AR", "P0", "RR-02"],
  ["OS_PACE_INSURANCE", "Overseas specialist frontline pacer", "P1", "RR-03"],
  ["IND_PP_PACE", "Indian powerplay pacer", "P1", "RR-04"],
  ["IND_LA_SPIN_AR", "Indian batting-capable left-arm orthodox spin AR", "P1", "RR-05"],
  ["IND_MIDDLE_ORDER_WK", "Indian middle-order wicketkeeper-batter", "P1", "RR-06"],
];
const PBKS: Slot[] = [
  ["OS_BOWLING_PACE_AR", "Overseas bowling-first pace AR, preferably left-arm", "P0", "PBKS-01"],
  ["OS_PACE_OR_SPIN", "Overseas frontline specialist pacer or attacking spinner", "P0", "PBKS-02"],
  ["OS_SPIN_AR", "Overseas complementary spin AR", "P1", "PBKS-03"],
  ["IND_DEATH_PACE", "Indian death / dual-phase frontline pacer", "P0", "PBKS-04"],
  ["IND_FINISHER", "Indian specialist finisher", "P1", "PBKS-05"],
  ["IND_SPIN_AR", "Indian off-spin / batting spin AR", "P1", "PBKS-06"],
  ["IND_BACKUP_OPENER", "Indian backup opener", "P2", "PBKS-07"],
];
const RCB: Slot[] = [
  ["IND_WRIST_SPIN", "Indian attacking wrist-spinner", "P1", "RCB-01"],
  ["IND_LA_SPIN_AR", "Indian left-handed batting left-arm orthodox spin AR", "P1", "RCB-02"],
  ["IND_LEFT_ARM_PACE", "Indian left-arm powerplay / dual-phase pacer", "P1", "RCB-03"],
  ["IND_FLEX_BATTER", "Indian flexible No. 3-4 batter", "P2", "RCB-04"],
  ["OS_BATTING_AR", "Overseas versatile batting AR", "P1", "RCB-05"],
];
const GT: Slot[] = [
  ["OS_FINISHING_PACE_AR", "Overseas finishing pace AR", "P0", "GT-01"],
  ["IND_FINISHER", "Indian specialist finisher, No. 5-7", "P1", "GT-02"],
  ["IND_YOUNG_BATTER", "Young Indian top / middle-order batter", "P2", "GT-03"],
];

export function franchiseSlots(team: Team, c: BaselineContingencies = {}): Slot[] {
  switch (team) {
    // The Livingstone slot only exists while he is unavailable.
    case "CSK": return c.livingstoneAvailable ? CSK.filter((r) => r[3] !== "os_middle_power") : CSK;
    case "SRH": return (c.cumminsAvailable ?? true) ? SRH_DEFAULT : SRH_NO_CUMMINS;
    case "KKR": return KKR;
    case "MI": return MI;
    case "DC": return (c.millerAvailable ?? true) ? DC_DEFAULT : DC_NO_MILLER;
    case "LSG": return lsg(c.marshSlotReleased ?? true);
    case "RR": return RR;
    case "PBKS": return PBKS;
    case "RCB": return RCB;
    case "GT": return GT;
  }
}

/** Different squad constructions for the same money; none of them turns a specialist bowler into an all-rounder. */
export const ALTERNATIVE_ROUTES: Record<Team, string[]> = {
  CSK: ["Indian powerplay pace + overseas death pace", "Indian death pace + overseas powerplay pace", "Set 4 and 6 missed: Set 7 joint AR flexibility, Set 9 Indian pace, Set 12 overseas powerplay pace"],
  SRH: ["Overseas opener secured: surplus to bowling and Indian spin", "Overseas opener missed: Indian opening alternative, redirect funds to overseas bowling and Indian spin"],
  KKR: ["Overseas premium pacer + Indian death pacer", "Avesh bought: add the complementary overseas phase", "Boult bought: strengthen death bowling"],
  MI: ["Overseas batting-first pace AR + Indian wrist-spinner", "Overseas bowling-first pace AR + Indian finishing AR", "Overseas specialist attacking spinner + Indian No. 7 pace AR"],
  DC: ["Miller available: opener, frontline pace and spin", "Miller unavailable: Indian opener plus overseas middle-order finisher from the shared opening pool"],
  LSG: ["Overseas opener at value", "Opening prices excessive: Markram / Inglis open, money to middle order and bowling"],
  RR: ["One genuine overseas AR + Indian batter", "Two overseas batting purchases only if it improves the XII"],
  PBKS: ["Overseas bowling-first AR + Indian death pacer", "Overseas attacking spin instead of the second overseas pacer"],
  RCB: ["Indian succession and matchup depth", "Overseas batting AR only at a disciplined price"],
  GT: ["Two Indian acquisitions + one overseas (preferred)", "Alternative overseas batting construction at value"],
};

/** Founder set execution. Sets after 12 are accelerated; later-round notes sit on set 19. */
export const SET_EXECUTION: Record<Team, Record<number, string>> = {
  CSK: { 1: "Evaluate overseas No. 4-6 batting replacement if Livingstone is out", 2: "Conditional overseas batting AR replacement", 3: "Normally pass: Samson and Urvil cover keeping", 4: "Indian frontline pace; Boult only within the conditional cap", 5: "Preserve unless a spin option clearly improves the squad", 6: "Indian left-handed middle / lower-order backup", 7: "Indian spin AR for No. 7", 9: "Indian pace recovery", 10: "Conditional Indian spin depth", 11: "Overseas AR recovery", 12: "Overseas complementary frontline pace" },
  SRH: { 1: "Full-season overseas opener (Conway)", 2: "Conditional overseas pace AR", 3: "Aggressive wicketkeeper-opening options", 4: "Indian powerplay pace", 6: "Indian batting options", 7: "Indian batting AR and genuine spin AR", 9: "Indian powerplay pace options", 10: "Specialist attacking Indian spin", 11: "Overseas AR recovery", 12: "Overseas frontline pace" },
  KKR: { 1: "Selective: opening already covered", 4: "Boult / Avesh and complementary frontline pace", 6: "Indian starting No. 4-5 batter", 7: "Indian finishing pace AR or complementary spin AR", 8: "Wicketkeeper / opening insurance", 9: "Indian pace recovery", 12: "Overseas pace recovery", 19: "Remaining frontline overseas pace" },
  MI: { 1: "Conditional opportunity only", 2: "Overseas pace AR", 5: "Alternative attacking overseas spin construction", 6: "Indian batting depth", 7: "Indian finishing pace AR", 8: "Indian middle-order wicketkeeper", 9: "Indian powerplay / death pace", 10: "Indian wrist-spin", 11: "Overseas AR recovery", 12: "Selective specialist pace, not a compulsory premium buy" },
  DC: { 1: "Indian aggressive opener (Mayank Agarwal)", 2: "Conditional overseas finishing AR", 4: "Frontline pace", 5: "Overseas attacking spin where required", 6: "Indian opener and batting insurance", 7: "Indian spin AR", 8: "Value wicketkeeper / middle-order depth", 9: "Indian death pace recovery", 10: "Attacking Indian wrist-spin", 12: "Overseas frontline pace recovery" },
  LSG: { 1: "Overseas opener", 2: "Overseas AR and alternative construction", 3: "Aggressive wicketkeeper-openers", 4: "Reliable premium overseas pace", 6: "Indian starting No. 4-5 batter", 7: "Indian batting spin AR and pace AR", 9: "Conditional domestic pace", 11: "Overseas AR recovery", 12: "Overseas frontline pace recovery" },
  RR: { 1: "Full-season overseas middle-order options", 2: "Overseas finishing pace AR", 4: "Selective overseas specialist pace", 6: "Indian middle-order alternative", 7: "Jadeja succession", 8: "Indian middle-order wicketkeeper", 9: "Indian powerplay pace", 11: "Overseas AR recovery", 12: "Specialist pace insurance" },
  PBKS: { 2: "Bowling-first overseas pace AR", 4: "Indian death pace or overseas frontline pace", 5: "Overseas attacking spin alternative", 6: "Indian finishing batting", 7: "Domestic complementary AR", 9: "Indian death / dual-phase pace", 10: "Spin variety", 11: "Overseas AR recovery", 12: "Specialist overseas bowling" },
  RCB: { 1: "Value-only batting succession", 2: "Overseas batting AR at a disciplined price", 6: "Flexible Indian batting", 7: "Krunal Pandya insurance", 9: "Indian left-arm / dual-phase pace", 10: "Indian wrist-spin", 11: "Overseas batting AR recovery" },
  GT: { 1: "Opportunistic batting only", 2: "Overseas finishing pace AR", 6: "Indian finishing batting", 7: "Conditional batting AR", 11: "Overseas AR recovery", 19: "Young batting succession and exact finishing alternatives" },
};

export interface CanonicalMandate {
  id: string; team: Team; role: string; secondaryRoles: string[]; nationality: "IND" | "OS" | "ANY";
  battingPosition: string | null; handedness: "left" | null; wicketkeeping: boolean;
  bowlingStyle: string | null; bowlingPhases: string | null; arOrientation: "batting" | "bowling" | "either" | null;
  deployment: "Starting XI" | "Backup / depth"; priority: "P0" | "P1" | "P2";
  /** Null when the founder gave one shared bracket for several mandates: see sharedWith. */
  normalBudgetLakh: number | null; stretchBudgetLakh: number | null;
  poolId: string; sharedWith: string[];
}

export function canonicalMandates(team: Team, c: BaselineContingencies = {}): CanonicalMandate[] {
  const rows = franchiseSlots(team, c);
  const pools = getFranchiseStrategy(team, c).budgetPools;
  return rows.map(([code, role, priority, poolId, normal, stretch]) => {
    const reqs = departmentRequirements(team, poolId, role, priority);
    const q = reqs[0];
    const pool = pools.find((p) => p.id === poolId);
    const sharedWith = rows.filter((r) => r[3] === poolId && r[0] !== code).map((r) => `${team}.${r[0]}`);
    const own = normal ?? (sharedWith.length ? null : pool?.initialLakh ?? null);
    const nats = new Set(reqs.map((r) => r.overseas));
    return {
      id: `${team}.${code}`, team, role, secondaryRoles: role.split(" / ").slice(1),
      nationality: nats.size === 1 ? (q!.overseas ? "OS" : "IND") : /overseas/i.test(role) && !/indian/i.test(role) ? "OS" : "ANY",
      battingPosition: q?.bat ?? null, handedness: q?.leftHand ? "left" : null, wicketkeeping: !!q?.wkCapable,
      bowlingStyle: q?.bowl ? [q.leftArm ? "left-arm" : "", q.spin ?? "", q.bowl].filter(Boolean).join(" ") : null,
      bowlingPhases: q?.phase ?? null,
      arOrientation: q?.discipline !== "ar" ? null : /bowling/i.test(role) ? "bowling" : /batting|finish/i.test(role) ? "batting" : "either",
      deployment: priority === "P2" || /backup|depth|insurance|cover/i.test(role) ? "Backup / depth" : "Starting XI",
      priority, normalBudgetLakh: own, stretchBudgetLakh: stretch ?? (own == null ? null : pool?.stretchLakh ?? own),
      poolId, sharedWith,
    };
  });
}

/** Budget pool id (and its nomination card id `card_<pool>`) → canonical mandate ids it funds. */
export function canonicalForPool(team: Team, poolId: string, c: BaselineContingencies = {}): string[] {
  return franchiseSlots(team, c).filter((r) => r[3] === poolId.replace(/^card_/, "")).map((r) => `${team}.${r[0]}`);
}

/** Intelligence-file mandate ids (a different namespace from pool ids, despite looking the same). */
const INTEL: Record<Team, string> = {
  CSK: "IND_SPIN_AR_NO7 IND_FRONTLINE_PACE OS_FRONTLINE_PACE IND_DEPTH_FLEX IND_DEPTH_FLEX OS_FLEX_COVER",
  MI: "IND_WRIST_SPIN OS_PACE_AR_PRIMARY IND_PP_PACE OS_SPECIALIST_BOWLER IND_FINISHING_PACE_AR IND_DEATH_PACE IND_MIDDLE_ORDER_WK IND_SPIN_AR IND_BACKUP_OPENER",
  SRH: "OS_OPENER IND_FINISHER_PACE_AR IND_SPIN_AR OS_PACE_AR IND_BACKUP_OPENER IND_MIDDLE_ORDER OS_MIDDLE_ORDER_AR",
  KKR: "OS_PREMIUM_PACE IND_OPENER_WK OS_PREMIUM_PACE IND_DEATH_PACE IND_FINISHING_PACE_AR OS_PACE_AR IND_MIDDLE_ORDER_STARTER IND_SPIN_AR",
  RCB: "IND_LA_SPIN_AR OS_BATTING_AR IND_LEFT_ARM_PACE IND_WRIST_SPIN IND_FLEX_BATTER",
  RR: "OS_PACE_AR OS_MIDDLE_ORDER_POWER IND_LA_SPIN_AR IND_MIDDLE_ORDER_WK IND_PP_PACE OS_PACE_INSURANCE",
  DC: "IND_OPENER IND_OPENER IND_DEATH_PACE OS_DEATH_PACE OS_FRONTLINE_PACE IND_WRIST_SPIN BATTING_WK_DEPTH BATTING_WK_DEPTH BATTING_WK_DEPTH",
  GT: "OS_FINISHING_PACE_AR IND_FINISHER IND_YOUNG_BATTER",
  LSG: "IND_MIDDLE_ORDER_STARTER OS_FRONTLINE_PACE IND_OPENER IND_PACE_AR OS_PACE_AR OS_MIDDLE_ORDER_BACKUP IND_SPIN_AR",
  PBKS: "OS_BOWLING_PACE_AR IND_DEATH_PACE OS_SPIN_AR OS_PACE_OR_SPIN IND_FINISHER IND_BACKUP_OPENER IND_SPIN_AR",
};
export function canonicalForIntel(team: Team, mandateId: string): string | null {
  const code = INTEL[team].split(" ")[Number(mandateId.slice(-2)) - 1];
  return mandateId.startsWith(`${team}-`) && code ? `${team}.${code}` : null;
}
