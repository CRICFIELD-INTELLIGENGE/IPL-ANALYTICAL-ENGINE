import archive from "../../../../../docs/auction-nexus/regular-window-12.9.json";
import reference from "../../../../../docs/auction-nexus/reference-branch-12.9.json";

const lots = new Map(archive.regularLots.map(lot => [lot.srNo, lot]));
const routes = new Map(reference.strategicRoutes.map(team => [team.team, team.routes]));
const checkpoints = new Map<string, typeof archive.teamSnapshots>();
for (const row of archive.teamSnapshots) {
  const key = `${row.team}:${row.srNo}`;
  const previous = checkpoints.get(key) ?? [];
  previous.push(row);
  checkpoints.set(key, previous);
}

export function handoffForecast(lot: { listSrNo: number; setNo?: number; displayName?: string; reservePriceLakh: number }) {
  const entry = lots.get(lot.listSrNo);
  const normalize = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!entry || entry.reserveLakh !== lot.reservePriceLakh ||
      (lot.setNo != null && entry.setNo !== lot.setNo) ||
      (lot.displayName != null && normalize(entry.name) !== normalize(lot.displayName))) return null;
  return { ...entry, checkpoint: archive.checkpoint, classification: archive.classification };
}

type Claim = { srNo: number; mandateId: string | null };
type Route = "A" | "B" | "C" | "D";
export function handoffRoute(team: string, bought: readonly Claim[]) {
  const descriptions = routes.get(team);
  if (!descriptions) return null;
  const has = (srNo: number) => bought.some(p => p.srNo === srNo);
  let active: Route | null = null;
  let priorityMandate: string | null = null;
  let retiredMandates: string[] = [];
  if (team === "MI") {
    // The four specialist-spin lots, excluding Hasaranga's separate spin-AR route.
    if (bought.some(b => [28, 29, 30, 31].includes(b.srNo))) {
      active = "B";
      priorityMandate = "MI-05";
      retiredMandates = ["MI-02", "MI-01"];
    } else if (bought.some(b => b.srNo === 8 && b.mandateId === "MI-02")) {
      active = "A";
      priorityMandate = "MI-01";
    }
  }
  if (team === "DC" && bought.some(b => b.mandateId === "DC-01")) {
    active = "A";
    retiredMandates = ["DC-02"];
  }
  if (team === "CSK") {
    if (has(23) && has(25)) active = "A";
    else if (has(26) && has(22)) active = "B";
    else if (has(27) && has(21)) active = "C";
    if (active) retiredMandates = ["CSK-02", "CSK-03"];
  }
  return { active, description: active ? descriptions[active] : null, priorityMandate, retiredMandates, alternatives: descriptions, checkpoint: archive.checkpoint };
}

export function handoffBid(team: string, srNo: number, bought: readonly Claim[], available: boolean, status?: string, rivalPurchases: ReadonlySet<number> = new Set()) {
  const history = checkpoints.get(`${team}:${srNo}`) ?? [];
  const baseline = history.filter(row => row.metric === "bidPct").at(-1)?.value ?? null;
  if (status === "sold" || status === "withdrawn") return { baseline, bidPct: null, scenarioPct: null, recallInterestPct: null, sourcePage: null };
  const owns = (id: number, mandate?: string) => bought.some(p => p.srNo === id && (!mandate || p.mandateId === mandate));
  let scenarios: Record<number, number> = {};
  if (team === "DC") {
    if (owns(65, "DC-06")) scenarios = { 67: 5, 69: 8, 71: 5, 64: 8 };
    else if (owns(28)) scenarios = { 67: 15, 65: 18, 69: 12 };
  }
  if (team === "MI") {
    if (owns(67, "MI-01")) scenarios = { 65: 5, 69: 5, 71: 8 };
    else if (handoffRoute(team, bought)?.active === "A") scenarios = { 67: 65, 65: 55 };
  }
  if (team === "MI" && rivalPurchases.has(8) && rivalPurchases.has(14)) {
    scenarios = { ...scenarios, 77: 50, 79: 40 };
  }
  if (team === "DC" && rivalPurchases.has(26)) scenarios = { ...scenarios, 86: 55 };
  if (team === "CSK" && owns(25) && rivalPurchases.has(23)) scenarios = { ...scenarios, 84: 35 };
  const scenarioPct = scenarios[srNo] ?? null;
  return {
    baseline,
    bidPct: status === "unsold" ? null : !available ? 0 : scenarioPct ?? baseline,
    scenarioPct,
    recallInterestPct: status === "unsold" && available ? scenarioPct : null,
    sourcePage: scenarioPct != null ? 29 : history.at(-1)?.sourcePage ?? null,
  };
}
