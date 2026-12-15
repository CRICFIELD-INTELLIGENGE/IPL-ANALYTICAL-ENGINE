// Conditional budget routes for every franchise, taken from docs/auction-2027/specs/{TEAM}_MASTER_SPEC.md.
// Players are referenced by official list lot number (stable ID), never by a guessed fallback.
// A route either buys one player (price from the spec where it states one, otherwise the war room's
// expected market price) or marks the named early targets as lost to rivals.

export type RouteStep = { code: string; title: string; detail: string };
export type StrategyRoute = {
  id: string;
  label: string;
  /** Lot bought by this franchise. */
  buy?: { lot: number; name: string; priceLakh?: number };
  /** Lots lost to rivals (the "missed" branches). */
  missed?: { lot: number; name: string }[];
  steps: RouteStep[];
  /** Availability toggles the war room understands. */
  options?: Record<string, boolean>;
};

const s = (...x: [string, string][]): RouteStep[] => x.map(([title, detail], i) => ({ code: `S${i + 1}`, title, detail }));

// Official lots used below (official-list.json): Jacobs 1, Mitchell 2, Nissanka 5, Hetmyer 6, Stokes 8, Forrester 10,
// Duan Jansen 11, Nathan Smith 12, Rachin 13, Springer 14, Hasaranga 15, Kusal Mendis 17, Nortje 21, Avesh 22,
// Deepak 23, Pathirana 25, Boult 26, Tushar 27, Himmat 32, Khilan 40, Prashant Veer 45, Raju 63, Yeswanth 65, Chadha 67.
const P = {
  jacobs: { lot: 1, name: "Bevon Jacobs" }, mitchell: { lot: 2, name: "Daryl Mitchell" }, nissanka: { lot: 5, name: "Pathum Nissanka" },
  hetmyer: { lot: 6, name: "Shimron Hetmyer" }, stokes: { lot: 8, name: "Ben Stokes" }, forrester: { lot: 10, name: "Dian Forrester" },
  duan: { lot: 11, name: "Duan Jansen" }, nathan: { lot: 12, name: "Nathan Smith" }, rachin: { lot: 13, name: "Rachin Ravindra" },
  springer: { lot: 14, name: "Shamar Springer" }, hasaranga: { lot: 15, name: "Wanindu Hasaranga" }, mendis: { lot: 17, name: "Kusal Mendis" },
  nortje: { lot: 21, name: "Anrich Nortje" }, avesh: { lot: 22, name: "Avesh Khan" }, deepak: { lot: 23, name: "Deepak Chahar" },
  pathirana: { lot: 25, name: "Matheesha Pathirana" }, boult: { lot: 26, name: "Trent Boult" }, tushar: { lot: 27, name: "Tushar Deshpande" },
  khilan: { lot: 40, name: "Khilan Patel" }, veer: { lot: 45, name: "Prashant Veer" }, raju: { lot: 63, name: "Satyanarayana Raju" },
  yeswanth: { lot: 65, name: "Bailapudi Yeswanth" }, chadha: { lot: 67, name: "Kartik Chadha" },
} as const;

export const STRATEGY_ROUTES: Record<string, StrategyRoute[]> = {
  CSK: [
    { id: "avesh", label: "Avesh Route", buy: { ...P.avesh, priceLakh: 1200 }, steps: s(["Target Avesh (Set 4)", "Buy up to ₹10–12 Cr"], ["Lock OS PP Partner", "₹4.0 Cr partner cap"], ["Set 7 Indian Spin AR", "Protect ₹6–8 Cr (Khilan/Veer)"], ["Close Regular Window", "Preserve ₹2 Cr LHB + ₹2 Cr OS"]) },
    { id: "deepak", label: "Deepak Route", buy: { ...P.deepak, priceLakh: 1000 }, steps: s(["Target Deepak (Set 4)", "Buy at ₹10 Cr (PP + bat depth)"], ["Lock OS Death Partner", "₹4.0 Cr (Baartman / Gleeson)"], ["Boost Spin AR to ₹8 Cr", "Attack Khilan Patel in Set 7"], ["Close Regular Window", "Keep ₹2 Cr seam + ₹2 Cr flex"]) },
    { id: "boult", label: "Boult Route", buy: { ...P.boult, priceLakh: 500 }, steps: s(["Boult-First Cap", "Hard cap ₹5.0 Cr unless overridden"], ["If won ≤ ₹5–6 Cr", "₹8 Cr Indian death partner"], ["Promote IND Death", "Sakariya / Shelar / Safvan"], ["Set 7 Indian ARs", "₹8 Cr Spin AR + ₹2 Cr Seam AR"]) },
    { id: "tushar", label: "Tushar Route", buy: { ...P.tushar, priceLakh: 600 }, steps: s(["Value IND Pacer (Set 4)", "Tushar Deshpande at ₹6.0 Cr"], ["₹8 Cr OS PP Partner", "Baker / Muzarabani / Madushanka"], ["Attack Set 7 Spin AR", "Full ₹8.0 Cr Khilan/Veer pot"], ["Close Regular Window", "Strongest remaining balance"]) },
    { id: "all_missed", label: "All-Missed Recovery", missed: [P.deepak, P.avesh, P.boult, P.tushar], steps: s(["Set 4 Targets Missed", "Purse untouched"], ["Set 6 Bargain Check", "Rana / Lomror only if cheap"], ["Set 7 Scarcity Attack", "Joint AR ceiling up to ₹12 Cr"], ["Set 9/12 Pace Recovery", "Raju / Tiwari / Baker / Beardman"]) },
  ],
  SRH: [], // SRH routes depend on department targets and availability toggles; kept in strategy-overview.tsx.
  KKR: [
    { id: "avesh", label: "Avesh Route", buy: P.avesh, steps: s(["Indian death filled", "Avesh in Set 4"], ["Promote OS PP / dual-phase", "Boult if still available"], ["Set 12 OS recovery", "Baker / Meredith / Johnson"], ["Set 19 insurance", "Farooqi / Muzarabani / Milne / Baartman"]) },
    { id: "boult", label: "Boult Route", buy: P.boult, steps: s(["OS PP filled", "Boult in Set 4"], ["Promote Indian death / dual-phase", "Tushar if available"], ["Set 9 Indian pace", "Raju / Izhar / Limbani / Pratyush"], ["Later Indian cover", "Shelar / Sakariya / Sayan Ghosh / Bhaskar"]) },
    { id: "pathirana", label: "Pathirana Route", buy: P.pathirana, steps: s(["OS death filled", "Pathirana in Set 4"], ["Reassess Indian pace", "Existing PP may allow a cheaper backup"], ["Promote Tushar", "Or affordable PP / dual-phase partner"], ["Protect middle order", "₹8 Cr No. 4–5 bracket intact"]) },
    { id: "tushar", label: "Tushar Route", buy: P.tushar, steps: s(["Indian dual-phase filled", "Tushar in Set 4"], ["Promote OS frontline quality", "By remaining PP / death gap"], ["Set 6 middle order", "Rana / Lomror / Wadhera"], ["Set 12 OS fallback", "Baker / Meredith / Johnson"]) },
    { id: "nortje", label: "Nortje Route", buy: P.nortje, steps: s(["OS dual-phase filled", "Nortje, subject to fitness"], ["Prioritise dependable Indian pace", "Avesh / Tushar / Set 9"], ["Availability insurance", "Keep a second OS pace option alive"], ["Protect middle order", "₹8 Cr No. 4–5 bracket intact"]) },
    { id: "set4_missed", label: "Set 4 Missed", missed: [P.nortje, P.avesh, P.pathirana, P.boult, P.tushar], steps: s(["Keep pace budgets", "Requirement still open, not savings"], ["Sets 6–8 Indian batting", "Middle-order starter first"], ["Set 9 Indian pace", "Raju / Limbani / Tiwari"], ["Set 12 + Set 19 OS pace", "Protect nomination pathways"]) },
  ],
  MI: [
    { id: "stokes", label: "Stokes @ ₹12 Cr", buy: { ...P.stokes, priceLakh: 1200 }, steps: s(["Route A: batting-first pace AR", "Stokes ~₹12 Cr · ₹18.25 Cr left, 8 slots, 1 OS"], ["Protect wrist-spin + pace AR", "Sets 7 and 10 stay funded"], ["Second OS only if affordable", "Strategically cheap options"], ["Domestic value buys", "Several Sets 6–10 assurance buys"]) },
    { id: "forrester", label: "Forrester @ ₹3 Cr", buy: { ...P.forrester, priceLakh: 300 }, steps: s(["Route A at value", "Forrester ~₹3 Cr · ₹27.25 Cr left"], ["More room for Indian wrist-spin", "Set 10 can stretch"], ["Second OS specialist spinner", "Now affordable"], ["Indian pace AR", "Bowling-first or dual-skill"]) },
    { id: "springer", label: "Springer Route", buy: P.springer, steps: s(["Springer acquired", "Batting-first AR not automatically filled"], ["Strengthen Indian batting", "And finishing"], ["Protect wrist-spin", "Set 10"], ["Set 11 AR check", "If batting AR still open"]) },
    { id: "nathan", label: "Nathan Smith Route", buy: P.nathan, steps: s(["Route B: bowling-first AR", "PP / death flexibility improves"], ["Promote Indian finishing", "Sets 6–7"], ["Promote spin", "Set 10 wrist-spin"], ["Pace depth at value", "Set 9"]) },
    { id: "duan", label: "Duan Jansen Route", buy: P.duan, steps: s(["Route B: left-arm new ball", "Reassess overlap with Arshdeep"], ["Keep middle-order batting need", "Sets 6–8"], ["Protect wrist-spin", "Set 10"], ["Indian pace AR", "Set 7 Manvanth"]) },
    { id: "hasaranga", label: "Hasaranga Route", buy: P.hasaranga, steps: s(["Route C: OS wrist-spin", "Subject to fitness and availability"], ["Lower Indian spin urgency", "Set 10 becomes value-only"], ["Promote Indian pace AR", "Set 7"], ["OS batting AR", "Set 11 if a slot remains"]) },
    { id: "set2_missed", label: "Set 2 Missed", missed: [P.stokes, P.forrester, P.springer, P.nathan, P.duan, P.hasaranga], steps: s(["Hardik gap still open", "Not money saved"], ["Set 5 OS spin check", "Route C fallback"], ["Set 7 Manvanth", "Protect Set 10 wrist-spin"], ["Keep OS capacity", "Set 11 or accelerated AR"]) },
  ],
  RCB: [
    { id: "rachin", label: "Rachin Route", buy: P.rachin, steps: s(["Rachin acquired", "Overseas batting demand drops"], ["Reassess spin needs", "Not an exact Krunal replacement"], ["Set 7 spin AR", "Veer / Khilan / Wadhera"], ["Set 9–10 pace and spin", "Raju · Yeswanth / Chadha"]) },
    { id: "forrester", label: "Forrester Route", buy: P.forrester, steps: s(["Forrester acquired", "Lower-order batting improves"], ["Prioritise Indian spin", "Sets 7 and 10"], ["Complementary pace", "Raju in Set 9"], ["Set 11 only if OS slot open", "Overseas batting AR recovery"]) },
    { id: "khilan", label: "Khilan Route", buy: P.khilan, steps: s(["Krunal succession eased", "Khilan in Set 7"], ["Keep bowling AR need", "Lomror is batting-first"], ["Set 9 dual-phase pace", "Raju or exact fit"], ["Set 10 wrist-spin", "Yeswanth / Chadha"]) },
    { id: "veer", label: "Veer Route", buy: P.veer, steps: s(["Krunal succession eased", "Veer in Set 7"], ["Keep bowling AR need", "Wadhera fills batting, not spin AR"], ["Set 9 dual-phase pace", "Raju or exact fit"], ["Set 10 wrist-spin", "Yeswanth / Chadha"]) },
    { id: "raju", label: "Raju Route", buy: P.raju, steps: s(["Dual-phase pace filled", "Raju in Set 9"], ["Shift pace surplus", "To Set 10 spin"], ["Set 12 value pace only", "Depth, not premium"], ["Set 11 OS check", "If overseas slot unresolved"]) },
    { id: "spin_missed", label: "Yeswanth & Chadha Missed", missed: [P.yeswanth, P.chadha], steps: s(["Set 10 wrist-spin missed", "Requirement stays open"], ["Protect later spin pathways", "Jishan / Jhathavedh / Karthik Nair"], ["Nomination card", "Accelerated spin options"], ["Keep budget ring-fenced", "Do not divert to batting"]) },
  ],
  DC: [
    { id: "avesh", label: "Avesh Route", buy: P.avesh, steps: s(["Indian death filled", "Avesh in Set 4"], ["Promote OS multi-phase pace", "Pathirana / Boult still to come"], ["Set 12 OS recovery", "If Set 4 OS missed"], ["Set 19 insurance", "Protect nomination pathway"]) },
    { id: "nortje", label: "Nortje Route", buy: P.nortje, steps: s(["OS dual-phase filled", "Nortje first in Set 4 order"], ["Promote Avesh", "Or dependable Indian death"], ["Set 9 Indian pace", "Izhar / Limbani / Raju"], ["Fitness insurance", "Keep an OS backup path"]) },
    { id: "pathirana", label: "Pathirana Route", buy: P.pathirana, steps: s(["OS death filled", "Pathirana in Set 4"], ["Promote Indian dual-phase", "Tushar later in Set 4"], ["OS multi-phase insurance", "Set 12 / Set 19"], ["Protect batting budget", "Miller decision pending"]) },
    { id: "boult", label: "Boult Route", buy: P.boult, steps: s(["OS new ball filled", "Boult in Set 4"], ["Both death needs still open", "Protect both"], ["Tushar or Set 9 death", "Pratyush / Mangesh / Shelar"], ["Set 12 OS death", "If budget allows"]) },
    { id: "tushar", label: "Tushar Route", buy: P.tushar, steps: s(["Indian dual-phase filled", "Tushar (last Set 4 premium)"], ["Promote OS death / multi-phase", "Set 12 recovery"], ["Set 19 insurance", "Farooqi / Muzarabani class"], ["Protect batting budget", "Miller decision pending"]) },
    { id: "set4_missed", label: "Set 4 Missed", missed: [P.nortje, P.avesh, P.pathirana, P.boult, P.tushar], steps: s(["Keep pace recovery funds", "Requirement open, not savings"], ["Set 9 Indian pace", "Izhar / Limbani / Raju / Pratyush"], ["Set 12 OS pace", "Mavi / Baker class"], ["Set 19 nominations", "Protect pathway"]) },
  ],
  LSG: [
    { id: "nissanka", label: "Nissanka Route", buy: P.nissanka, steps: s(["OS opener filled", "Nissanka in Set 1"], ["Promote Indian middle order", "Sets 6–8"], ["Protect frontline pace funds", "Set 4"], ["No more premium OS batting", "Avoid redundancy"]) },
    { id: "mendis", label: "Mendis Route", buy: P.mendis, steps: s(["OS opener + keeper", "Kusal Mendis in Set 3"], ["Promote Indian middle order", "Sets 6–8"], ["Protect frontline pace funds", "Set 4"], ["No more premium OS batting", "Avoid redundancy"]) },
    { id: "rachin", label: "Rachin Route", buy: P.rachin, steps: s(["Opening + spin utility", "Rachin in Set 2"], ["Keep genuine seam need", "Rachin does not fill it"], ["Complementary Indian batting", "Sets 6–8"], ["Set 4 pace", "Frontline priority"]) },
    { id: "stokes", label: "Stokes Route", buy: P.stokes, steps: s(["Stokes acquired", "Not a full bowling replacement"], ["Opening construction", "Markram / Inglis or Indian opener"], ["Re-slot around Badoni / Pooran", "Middle order"], ["Protect frontline pace", "Set 4"]) },
    { id: "forrester", label: "Forrester Route", buy: P.forrester, steps: s(["Lower-middle batting improves", "Forrester in Set 2"], ["Keep opening insurance", "Existing resources"], ["Frontline pace flexibility", "Set 4"], ["Domestic batting", "Sets 6–8"]) },
    { id: "early_missed", label: "Early OS Missed", missed: [P.nissanka, P.rachin, P.stokes, P.forrester, P.mendis], steps: s(["Use existing openers", "Route B"], ["Promote Set 4 pace", "Frontline priority"], ["Sets 6–8 domestic batting", "Priority up"], ["Keep Set 11/12 recovery", "Recalls only if eligible"]) },
  ],
  RR: [
    { id: "jacobs", label: "Jacobs Route", buy: P.jacobs, steps: s(["Middle order provisionally filled", "Jacobs in Set 1"], ["Stokes or Forrester by price", "Set 2"], ["Protect pace budget", "Specialist pace"], ["Protect Indian buys", "PP + Jadeja succession"]) },
    { id: "hetmyer", label: "Hetmyer Route", buy: P.hetmyer, steps: s(["Finishing secured", "Hetmyer in Set 1"], ["Lower Stokes ceiling", "Prefer Forrester or bowling-led AR"], ["Protect last OS pace slot", "Specialist pace"], ["Indian PP + spin AR", "Keep funded"]) },
    { id: "mitchell", label: "Mitchell Route", buy: P.mitchell, steps: s(["Middle-order stability", "Mitchell in Set 1"], ["Prioritise finishing", "Natural No. 6–7 batting AR"], ["Set 2 batting AR", "Forrester / Stokes"], ["Protect pace budget", "Specialist pace"]) },
    { id: "stokes", label: "Stokes Route", buy: P.stokes, steps: s(["Middle order reshaped", "Stokes in Set 2"], ["Not dependable 4 overs", "Bowling still open"], ["No more premium OS spend", "Cap remaining OS"], ["Protect structural needs", "Indian PP + spin AR"]) },
    { id: "forrester", label: "Forrester Route", buy: P.forrester, steps: s(["Lower-middle batting improves", "Forrester in Set 2"], ["More for Indian PP", "And Jadeja succession"], ["OS pace", "Funded"], ["Check supplementary seam", "Is it adequate?"]) },
    { id: "set1_missed", label: "Set 1 Missed", missed: [P.jacobs, P.mitchell, P.hetmyer], steps: s(["Set 1 batting missed", "Requirement open"], ["Set 2 batting-first AR", "Importance up"], ["Existing alternatives", "Ferreira / Lhuan"], ["Protect Set 11", "Recovery pathway"]) },
    { id: "both_missed", label: "Both Windows Missed", missed: [P.jacobs, P.mitchell, P.hetmyer, P.stokes, P.forrester], steps: s(["No panic buys", "Unsuitable players stay off"], ["Set 11 batting AR", "Preserve"], ["Ferreira / Shanaka", "Where viable"], ["Indian finishing", "Or batting restructure"]) },
  ],
  PBKS: [
    { id: "duan", label: "Duan Jansen Route", buy: P.duan, steps: s(["Left-arm PP AR secured", "Duan in Set 2"], ["Promote death / dual-phase", "Set 4 and Set 12"], ["Protect off-spin", "Complementary spin"], ["Keep purse discipline", "Confirmed purse only"]) },
    { id: "nathan", label: "Nathan Smith Route", buy: P.nathan, steps: s(["PP / death flexibility", "Nathan in Set 2"], ["Validate bowling quality", "Current form"], ["Left-arm pace alternatives", "If needed"], ["Protect off-spin", "Complementary spin"]) },
    { id: "springer", label: "Springer Route", buy: P.springer, steps: s(["Middle / death bowling", "Springer in Set 2"], ["Promote new-ball bowling", "Set 4 / Set 12"], ["Protect off-spin", "Complementary spin"], ["Keep purse discipline", "Confirmed purse only"]) },
    { id: "forrester", label: "Forrester Route", buy: P.forrester, steps: s(["Lower-middle batting improves", "Bowling still open"], ["Set 4 specialist pace", "Priority up"], ["Set 12 specialist pace", "Recovery"], ["Protect off-spin", "Complementary spin"]) },
    { id: "stokes", label: "Stokes Route", buy: P.stokes, steps: s(["Batting order reshaped", "Stokes in Set 2"], ["Frontline bowling still open", "Do not assume four overs"], ["Protect bowling needs", "Sets 4 / 11 / 12"], ["Protect off-spin", "Complementary spin"]) },
    { id: "set2_missed", label: "Set 2 Missed", missed: [P.duan, P.nathan, P.springer, P.forrester, P.stokes], steps: s(["Keep AR recovery", "Set 11 and Set 18"], ["Evaluate Set 4 pace", "Specialist route"], ["Indian AR construction", "Where viable"], ["Requirement open", "Not money saved"]) },
  ],
  GT: [
    { id: "jacobs", label: "Jacobs @ ₹2.5 Cr", buy: { ...P.jacobs, priceLakh: 250 }, steps: s(["Jacobs ~₹2.5 Cr", "₹6.25 Cr left"], ["Do not chase Forrester by default", "Only if Holder insurance still essential"], ["Indian finishing", "Priority"], ["Second OS only if XII fits", "And an Indian department merges"]) },
    { id: "forrester", label: "Forrester @ ₹3 Cr", buy: { ...P.forrester, priceLakh: 300 }, steps: s(["Forrester ~₹3 Cr", "₹5.75 Cr left"], ["Indian finishing", "Priority"], ["Young Indian batter", "Keep"], ["Less OS batting demand", "Check Holder bowling need separately"]) },
    { id: "bowling_ar", label: "Bowling AR Route", buy: P.nathan, steps: s(["Bowling AR (Nathan / Duan / Springer)", "Bowling insurance improves"], ["Indian finishing", "Still a major priority"], ["Batting depth not resolved", "Keep developmental batter"], ["No premium domestic wars", "Two affordable buys"]) },
    { id: "both_missed", label: "Both Windows Missed", missed: [P.jacobs, P.forrester, P.nathan, P.duan, P.springer], steps: s(["Keep OS allocation", "Not savings"], ["Indian finishing", "Sets 6–8"], ["Set 11 OS AR recovery", "Protect"], ["Eligible recalls", "Maintain"]) },
  ],
};

/** Lots named by any route, for identity tests. */
export const ROUTE_PLAYERS = Object.values(P);
