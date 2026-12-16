// "Our list vs what they bought": for every franchise role, the pre-auction approved-board order and where each actual purchase sat on it.
import { buildState, ctx, TEAMS, type State, type Team } from "./plan";
import { departmentEligibility } from "./mandate-pool";
import { NOT_RECOMMENDED } from "./not-recommended";
import { fitsSlot, slotSize } from "./slot-fit";
import { computeDynamicBudget } from "./war-room-engine";

const TIER = { exact: 0, secondary: 1, alternative: 2 } as const;
const lists = new Map<string, number[]>();

/** The list we had before the auction: approved boards first, never reordered by what has sold since. */
function expectedList(team: Team, id: string, label: string): number[] {
  const key = `${ctx().version}|${team}|${id}|${label}`;
  let list = lists.get(key);
  if (!list) {
    list = ctx().players
      .filter((p) => !NOT_RECOMMENDED.has(p.listSrNo) && fitsSlot(label, { ...p, arOrientation: p.tactical?.arOrientation }))
      .map((p) => ({ sr: p.listSrNo, hit: departmentEligibility(team, id, label, "P1", p.listSrNo) }))
      .filter((x) => x.hit)
      .sort((a, b) => TIER[a.hit!.tier] - TIER[b.hit!.tier] || (a.hit!.approvedRank ?? 1e9) - (b.hit!.approvedRank ?? 1e9) || b.hit!.fit - a.hit!.fit)
      .map((x) => x.sr);
    lists.set(key, list);
  }
  return list;
}

export function planVsActual(st: State = buildState()) {
  const name = (sr: number) => ctx().bySr.get(sr)!.displayName;
  const buyer = (sr: number) => {
    for (const t of TEAMS) { const b = st.teams[t].bought.find((x) => x.srNo === sr); if (b) return { team: t, priceLakh: b.priceLakh }; }
    return null;
  };
  return {
    officialHash: st.officialHash,
    teams: TEAMS.map((team) => {
      const budget = computeDynamicBudget(team, st);
      const roles = budget.departments.map((d) => {
        const list = expectedList(team, d.id, d.label);
        const size = slotSize(d.label);
        return {
          id: d.id, label: d.label,
          expected: list.slice(0, Math.max(2, size)).map((sr, i) => ({ srNo: sr, name: name(sr), rank: i + 1, soldTo: buyer(sr), unsold: st.status.get(sr) === "unsold" })),
          bought: d.filledBy.map((f) => ({ srNo: f.srNo, name: name(f.srNo), priceLakh: f.priceLakh, rank: list.indexOf(f.srNo) + 1 || null })),
        };
      });
      const t = st.teams[team];
      return { team, purseLakh: t.purse, slots: t.slots, overseasSlots: t.overseasSlots, signed: t.bought.length, roles,
        signings: t.bought.map((b) => {
          const p = ctx().bySr.get(b.srNo)!;
          const group = p.specialism === "BOWLER" ? (/fast|medium/i.test(p.bowlingStyle ?? "") ? "pace" : p.bowlingStyle ? "spin" : "bowler") : p.specialism.toLowerCase();
          return { srNo: b.srNo, name: p.displayName, priceLakh: b.priceLakh, overseas: p.overseas, country: p.country, canonicalId: p.identity.canonicalId, group };
        }), otherSignings: budget.otherSignings ?? [] };
    }),
  };
}
