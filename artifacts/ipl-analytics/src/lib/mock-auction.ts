// Mock auction rules shared by the Live room: lot order, accelerated nominations, one recall per unsold player,
// the bid ladder and hammer settlement. Mock events live only in this browser and never reach official state.
export type MockEv =
  | { type: "sold"; srNo: number; team: string; priceLakh: number }
  | { type: "unsold"; srNo: number }
  | { type: "phase"; phase: "regular" | "accelerated" | "complete" }
  | { type: "nominated"; srNos: number[] };

export type Phase = "regular" | "accelerated" | "complete";

/** Same ladder as the server's mock engine (bidIncrementLakh). */
export const incrementLakh = (bid: number) => (bid < 100 ? 5 : bid < 200 ? 10 : bid < 500 ? 20 : 25);
export const raiseFrom = (bid: number | null, reserve: number) => (bid == null ? reserve : bid + incrementLakh(bid));

export const phaseOf = (events: MockEv[]): Phase => {
  let ph: Phase = "regular";
  for (const e of events) if (e.type === "phase") ph = e.phase;
  return ph;
};

const results = (events: MockEv[], srNo: number) =>
  events.filter((e): e is Extract<MockEv, { srNo: number }> => "srNo" in e && e.srNo === srNo);

/** A lot can come up if never presented, or once in the accelerated round as a recall of an earlier (pre-accelerated) unsold. */
export function canPresent(events: MockEv[], srNo: number, phase: Phase): boolean {
  const r = results(events, srNo);
  if (r.length === 0) return true;
  if (phase !== "accelerated" || r.length !== 1 || r[0].type !== "unsold") return false;
  const accelAt = events.findIndex((e) => e.type === "phase" && e.phase === "accelerated");
  return accelAt >= 0 && events.indexOf(r[0]) < accelAt;
}

export type NextLot = { srNo: number; recall: boolean } | { advanceTo: "accelerated" | "complete" };

/** Regular window: lots up to the cutoff in order. Accelerated: the nominated queue, fresh lots and recalls alike. */
export function nextLot(lotsInOrder: number[], events: MockEv[], regular: number | ReadonlySet<number>): NextLot {
  const inRegular = (id: number) => (typeof regular === "number" ? id <= regular : regular.has(id));
  const phase = phaseOf(events);
  if (phase === "regular") {
    const n = lotsInOrder.find((id) => inRegular(id) && results(events, id).length === 0);
    return n != null ? { srNo: n, recall: false } : { advanceTo: "accelerated" };
  }
  if (phase === "accelerated") {
    const queue = [...new Set(events.flatMap((e) => (e.type === "nominated" ? e.srNos : [])))];
    const n = queue.find((id) => canPresent(events, id, phase));
    return n != null ? { srNo: n, recall: results(events, n).length > 0 } : { advanceTo: "complete" };
  }
  return { advanceTo: "complete" };
}

/** Round-robin across franchises so no team's requests crowd out the others; duplicates kept once. */
export function mergeNominations(byTeam: { team: string; srNos: number[] }[]): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; byTeam.some((t) => i < t.srNos.length); i++)
    for (const t of byTeam) { const sr = t.srNos[i]; if (sr != null && !seen.has(sr)) { seen.add(sr); out.push(sr); } }
  return out;
}

export const settle = (srNo: number, holder: string | null, bidLakh: number | null): MockEv =>
  holder && bidLakh != null ? { type: "sold", srNo, team: holder, priceLakh: bidLakh } : { type: "unsold", srNo };
