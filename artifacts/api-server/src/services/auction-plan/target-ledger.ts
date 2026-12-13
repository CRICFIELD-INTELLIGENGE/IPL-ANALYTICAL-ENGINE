// Target ledger: the one ranking every auction tab reads. For each team and each open role, the full ranked list of
// players who could do the job (not only Plan A-C), and for each of the 282 players, where he sits in every team's
// lists, with the simulated chance that team buys him. Rank order = the plan engine's ladder; Plan letters = the same
// A (league-wide clash fix) and B/C (pre-auction plan) shown in Auction Strategy, Live room and Playbook.
import { baselinePlans } from "./playbook";
import { outlookOf, type Outlook } from "./timing";
import { navPos } from "../auction-2027/benchmark";
import { competitionAt, competitionSnapshot } from "../auction-2027/competition-index";
import { buildState, buyNow, ctx, marketAt, marketOf, presentationAt, presentationOf, rankedFor, resolvedPlanA, teamPlan, type Advice, type AuctionEvent, type State, type Team } from "./plan";

export const GOOD = 50, POSSIBLE = 40;
export type Band = "Plan A" | "Plan B" | "Plan C" | "Shortlist" | "Possible option";
export interface Entry { team: Team; roleId: string; role: string; priority: string; rank: number; of: number; band: Band; fit: number; chance: number; buyNow: Advice }

export function ledger(scenario: AuctionEvent[] = []) {
  const st: State = buildState(scenario), c = ctx(), planA = resolvedPlanA(st), base = baselinePlans();
  const roles: { team: Team; roleId: string; role: string; priority: string; overseas: boolean; pos: string; list: { srNo: number; rank: number; band: Band; fit: number; chance: number; buyNow: Advice }[] }[] = [];
  const byPlayer = new Map<number, Entry[]>();
  for (const [team, reqs] of c.reqs) for (const q of reqs) {
    if (st.teams[team].filled[q.mandateId] != null) continue;
    const ladder = rankedFor(st, q).filter(([, s]) => s.score >= POSSIBLE);
    const a = planA.get(q.mandateId), bc = base[q.mandateId] ?? [];
    // Plan A-C first (same letters as the other tabs), then everyone else in ladder order.
    const letter = (sr: number) => sr === a ? "A" : (bc.find((p) => p.srNo === sr && p.plan !== "A")?.plan ?? null);
    const ordered = [...ladder].sort((x, y) => (letter(x[0]) ?? "Z").localeCompare(letter(y[0]) ?? "Z"));
    const mp = teamPlan(team, st).mandates.find((m) => m.req.mandateId === q.mandateId);
    const list = ordered.map(([sr, s], i) => {
      const l = letter(sr), fit = Math.round(s.score);
      const band: Band = l ? (`Plan ${l}` as Band) : fit >= GOOD ? "Shortlist" : "Possible option";
      return { srNo: sr, rank: i + 1, band, fit, chance: marketOf(c.bySr.get(sr)!).buyers.find((b) => b.team === team)?.share ?? 0, buyNow: buyNow(team, st, q, sr, s, mp).advice };
    });
    roles.push({ team, roleId: q.mandateId, role: q.role, priority: q.priority, overseas: q.overseas, pos: navPos(q), list });
    for (const e of list) (byPlayer.get(e.srNo) ?? byPlayer.set(e.srNo, []).get(e.srNo)!).push({ team, roleId: q.mandateId, role: q.role, priority: q.priority, rank: e.rank, of: list.length, band: e.band, fit: e.fit, chance: e.chance, buyNow: e.buyNow });
  }
  const pr = (p: string) => ({ P0: 0, P1: 1, P2: 2 })[p as "P0"] ?? 3;
  // All ten franchise assessments per player (Competition Index levels, same state), so no player is missing a verdict.
  const comp = scenario.length ? competitionAt(scenario) : competitionSnapshot();
  const assess = new Map((comp?.players ?? []).map((x) => [x.listSrNo, x.byTeam.map((b) => ({ team: b.team, level: b.level, reason: b.reason }))]));
  const players = c.players.map((p) => {
    const m = marketAt(st, p), pres = presentationAt(st)?.odds.get(p.listSrNo) ?? null, base = presentationOf(p.listSrNo), all = (byPlayer.get(p.listSrNo) ?? []).sort((x, y) => x.rank - y.rank || pr(x.priority) - pr(y.priority));
    // One row per team: his best place across that team's roles (a player can sit on two of a team's lists).
    const seen = new Set<string>(), teams = all.filter((e) => !seen.has(e.team) && !!seen.add(e.team)); // first = best (a Map would keep the last)
    return { srNo: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo, overseas: p.overseas, p50: m.p50, sold: m.sold ?? null,
      outlook: outlookOf(st, p.listSrNo).outlook as Outlook, teams, roles: all.length, assessments: assess.get(p.listSrNo) ?? [],
      // Pre-auction simulated odds for accelerated-window players: the three outcomes add to 1.
      // Current = this state (scenario re-simulated); baseline = before the auction. Kept apart.
      presentation: pres?.accelerated || pres?.recalled ? { presented: pres.presented, soldIfPresented: pres.soldIfPresented, sold: pres.sold, presentedUnsold: pres.presentedUnsold, notPresented: pres.notPresented, recalled: pres.recalled, nominationIntent: pres.nominationIntent, baselinePresented: base?.presented ?? null } : null };
  });
  return {
    builtAt: new Date().toISOString(),
    bands: { "Plan A": "First choice", "Plan B": "Second choice", "Plan C": "Third choice", Shortlist: `Good fit (${GOOD}+), lower in the order`, "Possible option": `Can do the job (fit ${POSSIBLE}-${GOOD - 1}): an outside option` },
    notes: [
      "Rank is the player's place in that team's list for that role. Plan A-C are the same as in Auction Strategy, the Live room and the Playbook.",
      "Chance is the share of 10,000 simulated auctions in which that team buys him. It is a model estimate and has not been validated (the 2026 replay's buyer guess was weak).",
      "A low rank is still an option: if the first choices go early or get expensive, the team moves down its list.",
      "Buy now is the team's call at this opportunity (Must pursue … Pass). It never changes the rank: a lower-ranked player can be the better buy now.",
      "Presentation odds for players after the regular rounds come from simulated nominations (reported format, not confirmed rules): model frequencies, not calibrated.",
    ],
    roles, players,
  };
}
