// Owner-approved scenario philosophies. These are assumptions, never private team intentions.
export const HANDBOOK_VERSION = "2026-12-11";
export interface Handbook {
  source: "strategic-assumption"; objective: string; venue: string; structures: string[];
  premium: string[]; valueOnly: string[]; windows: Record<number, string>; compromise: string;
}
const entry = (objective: string, venue: string, structures: string[], premium: string[], valueOnly: string[], windows: Record<number,string>, compromise: string): Handbook =>
  ({source:"strategic-assumption", objective, venue, structures, premium, valueOnly, windows, compromise});
export const HANDBOOKS: Record<string, Handbook> = {
  CSK: entry("Restore bowling balance and No. 7", "Chepauk: spin control, new-ball wickets and death reliability", ["Chahar + Pathirana", "Avesh + Boult", "Tushar + Nortje"], ["pace","spin-ar"], ["os-ar"], {2:"AR only if bowling remains fundable",4:"Complementary powerplay and death pace",6:"Indian finishing",7:"Early spin AR assurance"}, "One premium specialist with a complementary value option; redirect savings to remaining essentials"),
  DC: entry("Rebuild bowling after scenario departures of Starc and Kuldeep", "Delhi: wickets on batting-friendly surfaces", ["Overseas opener + Indian middle order", "Indian opener + overseas middle order"], ["pace","spin"], ["os-bat"], {1:"Opening value",2:"Hasaranga structural option",3:"Keeper-batting if still vacant",4:"Indian and overseas pace",5:"Specialist spin",6:"Indian batting",8:"Keeper-batting alternatives"}, "Protect bowling resources; recall affordable overseas batting later"),
  GT: entry("Upgrade Indian middle order and finishing", "Ahmedabad: adaptable batting combinations", ["Domestic finishing upgrade", "Overseas finisher only for a meaningful XI upgrade"], ["ind-bat"], ["os-ar","os-bat","os-pace"], {1:"Selective finishing upgrade",2:"Value AR only",6:"Fresh Indian batting",11:"AR alternatives if earlier targets missed"}, "Reconsider former players on merit; do not exhaust the purse for marginal upgrades"),
  KKR: entry("Strengthen No. 6 and secure premium overseas pace", "Eden: power hitting and wicket-taking bowling", ["Allen/Seifert + Narine + Green + overseas pace", "Indian pace upgrade and domestic No. 6"], ["os-pace","ind-bat"], ["os-bat","os-ar"], {4:"Premium pace and suitable domestic upgrades",6:"Indian middle order",7:"Flexible Indian AR",8:"Indian batting depth"}, "Prefer suitable leadership; redirect pace savings to Indian batting"),
  LSG: entry("Indian middle-order starter and aggressive Indian top order", "Ekana: spin handling and variable surfaces", ["Marsh + Pooran + Inglis/Markram + Curran", "Keeper-batter or flexible top order if middle order missed"], ["ind-bat"], ["os-bat","os-ar","os-pace"], {4:"Reliable pace cover",6:"Premium Indian batting",7:"Domestic flexibility",8:"Keeper-batter alternatives"}, "Pay for Indian starters; overseas recruitment mainly rotation and fitness protection"),
  MI: entry("Replace Hardik's combined contribution and strengthen spin", "Wankhede: power hitting and seam", ["Overseas finishing AR + Indian wrist spin", "Indian pace AR + overseas specialist spin"], ["os-ar","spin"], [], {2:"Structurally useful AR",4:"Pace according to overseas usage",5:"Overseas spin pathway",7:"Indian AR",10:"Specialist spin"}, "Overseas finishing AR raises Indian wrist-spin priority; overseas spin raises Indian pace-AR priority"),
  PBKS: entry("Upgrade bowling around the batting core", "Mullanpur: pace and wicket-taking ARs", ["One marquee bowling AR", "One marquee specialist + complementary value depth"], ["os-ar","pace","spin"], ["ind-bat"], {2:"Bowling-first AR",4:"Premium specialist if still needed",5:"Spin after reassessing AR recruitment"}, "After a marquee purchase stop competing for similar premium players"),
  RCB: entry("Protect the XI and improve Indian bowling depth", "Chinnaswamy: boundary prevention and wicket-taking spin", ["Indian spin AR + pace depth", "Specialist spin + flexible No. 3/4 cover"], ["spin-ar","spin"], ["os-bat","os-ar","os-pace","ind-bat"], {4:"Indian pace upgrade",6:"No. 3/4 value",7:"Indian spin AR",10:"Specialist spin"}, "Withdraw when nonessential prices inflate; transfer savings to another gap"),
  RR: entry("Overseas AR, batting reinforcement and Indian bowling cover", "Jaipur: flexible batting and bowling variations", ["Early overseas AR + domestic bowling", "Overseas batting + Indian AR depth"], ["os-ar","spin-ar"], ["os-pace"], {1:"Early batting opportunity",2:"High-impact AR",3:"Keeper-batting flexibility",4:"Selective pace",7:"Indian AR assurance"}, "Exploit early opportunity while rivals protect later funds; preserve flexibility if missed"),
  SRH: entry("Replace Head's opening contribution and add a versatile marquee player", "Hyderabad: aggressive powerplay scoring", ["Overseas opener + Indian batting depth", "Indian opener + overseas AR; assess XI with and without Cummins"], ["os-bat","os-ar","ind-bat"], ["os-pace"], {1:"Aggressive overseas opening",2:"Versatile marquee AR",3:"Keeper-opener if vacant",4:"Bowling backup",6:"Indian finishing",8:"Indian batting depth"}, "After early recruitment preserve money for Indian batting"),
};

export function setReason(team: string, setNo: number): string {
  return HANDBOOKS[team]?.windows[setNo] ?? (setNo >= 13
    ? "Shortlist for genuine remaining requirements; nomination and recall are not guaranteed"
    : "Reassess after acquisitions and misses; protect resources for remaining essentials");
}

export function department(overseas: boolean, groups: string[]): string {
  if (groups.includes("all-rounder")) return overseas ? "os-ar" : groups.includes("spin") ? "spin-ar" : "ind-ar";
  if (groups.includes("pace")) return overseas ? "os-pace" : "ind-pace";
  if (groups.includes("spin")) return "spin";
  return overseas ? "os-bat" : "ind-bat";
}

/** A value-only department cannot consume a premium budget merely because money is left. */
export function recruitmentCap(team: string, overseas: boolean, groups: string[], market: number, cap: number, bought: {groups: string[]; price: number; overseas: boolean}[] = []): number {
  const h = HANDBOOKS[team]; if (!h) return cap;
  const d = department(overseas, groups);
  const marqueeCovered = team === "PBKS" && bought.some(b => b.price >= 500 && b.groups.some(g => ["pace","spin","all-rounder"].includes(g)));
  return h.valueOnly.includes(d) || (marqueeCovered && groups.some(g => ["pace","spin","all-rounder"].includes(g))) ? Math.min(cap,market) : cap;
}

export interface PaceOption { id: number; name: string; overseas: boolean; price: number; main: string[]; also: string[] }
/** Complementary phase coverage, not a sum of player ranks. Secondary roles stay conditional. */
export function paceCombinations(options: PaceOption[], budget: number, overseasSlots: number) {
  const out: {players: number[]; names: string[]; cost: number; evidence: "demonstrated" | "conditional"; reason: string}[] = [];
  for (let i=0;i<options.length;i++) for (let j=i+1;j<options.length;j++) {
    const a=options[i], b=options[j];
    if (a.overseas === b.overseas || Number(a.overseas)+Number(b.overseas)>overseasSlots || a.price+b.price>budget) continue;
    const main = new Set([...a.main,...b.main]);
    const all = new Set([...main,...a.also,...b.also]);
    if (!all.has("New ball") || !all.has("Death")) continue;
    const evidence = main.has("New ball") && main.has("Death") ? "demonstrated" : "conditional";
    out.push({players:[a.id,b.id],names:[a.name,b.name],cost:a.price+b.price,evidence,
      reason:`${a.name} + ${b.name}: new-ball and death coverage, one overseas slot; ${evidence === "conditional" ? "secondary-phase deployment needs confirmation" : "both phases supported by primary roles"}. Leaves ${budget-a.price-b.price}L for remaining recruitment.`});
  }
  return out.sort((a,b)=>Number(a.evidence === "conditional")-Number(b.evidence === "conditional") || a.cost-b.cost);
}

export type RecallProximity = "R1" | "R2" | "R3" | "R4" | "R5";

export interface RecallEvidence {
  originalFirstChoice: boolean;
  // Current role remains open and the evidence still supports this deployment.
  credibleExact: boolean;
  credibleAdjacent: boolean;
  viableReconstructedXi: boolean;
  emergencyCover: boolean;
  affordable: boolean;
  availableForSelection: boolean;
}

/** Classification for one franchise and open department. Round eligibility is a separate gate. */
export function recallProximity(candidate: RecallEvidence): RecallProximity | null {
  if (!candidate.affordable || !candidate.availableForSelection) return null;
  if (candidate.originalFirstChoice && candidate.credibleExact) return "R1";
  if (candidate.credibleExact) return "R2";
  if (candidate.credibleAdjacent) return "R3";
  if (candidate.viableReconstructedXi) return "R4";
  if (candidate.emergencyCover) return "R5";
  return null;
}
