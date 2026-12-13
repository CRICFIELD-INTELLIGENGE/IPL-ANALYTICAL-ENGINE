/**
 * Joint target selection for one team and one plan: choose one player per open role (or leave it to the auction) so the
 * whole set is affordable, fits the overseas slots and uses nobody twice, maximising expected squad value.
 *
 * Value of a target = priority weight x his fit x reach x plan adjustments, where reach = sqrt(chance he is called) x
 * an affordability weight (both from the plan engine). So the better cricketer wins whenever he is affordable and will
 * be called; a player who may never be called counts for little; price only decides between equal fits.
 * Bounded beam search over roles (P0 first), so the cost is roles x beam x candidates, never the full product.
 */
export interface ComboCand { srNo: number; score: number; p50: number; overseas: boolean; reach: number; penalty?: number }
export interface ComboRole { id: string; priority: string; cands: ComboCand[] }
export interface ComboInput { roles: ComboRole[]; budgetLakh: number; overseasSlots: number; beam?: number }
export interface ComboResult { picks: Map<string, number | null>; value: number; spendLakh: number; overseas: number; nodes: number }

export const PRIO_VALUE: Record<string, number> = { P0: 1.6, P1: 1.3, P2: 1, P3: 0.7 };
export const roleValue = (role: ComboRole, c: ComboCand) => (PRIO_VALUE[role.priority] ?? 1) * c.score * c.reach * (c.penalty ?? 1);

interface Node { picks: (number | null)[]; used: Set<number>; spend: number; os: number; value: number }
export function optimiseCombo({ roles, budgetLakh, overseasSlots, beam = 300 }: ComboInput): ComboResult {
  // Highest priority first; within a priority, the role with the fewest options first.
  const order = roles.map((_, i) => i).sort((a, b) => (PRIO_VALUE[roles[b].priority] ?? 1) - (PRIO_VALUE[roles[a].priority] ?? 1) || roles[a].cands.length - roles[b].cands.length);
  let frontier: Node[] = [{ picks: roles.map(() => null), used: new Set(), spend: 0, os: 0, value: 0 }];
  let nodes = 0;
  for (const i of order) {
    const r = roles[i], next: Node[] = [];
    for (const n of frontier) {
      next.push(n); // leave this role to the auction
      for (const c of r.cands) {
        if (n.used.has(c.srNo) || n.spend + c.p50 > budgetLakh || (c.overseas && n.os >= overseasSlots)) continue;
        const picks = n.picks.slice(); picks[i] = c.srNo;
        next.push({ picks, used: new Set(n.used).add(c.srNo), spend: n.spend + c.p50, os: n.os + (c.overseas ? 1 : 0), value: n.value + roleValue(r, c) });
      }
    }
    nodes += next.length;
    next.sort((a, b) => b.value - a.value || a.spend - b.spend);
    frontier = next.slice(0, beam);
  }
  const best = frontier[0];
  return { picks: new Map(roles.map((r, i) => [r.id, best.picks[i]])), value: Math.round(best.value * 10) / 10, spendLakh: best.spend, overseas: best.os, nodes };
}
