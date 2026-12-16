import type { OfficialRoom } from "./retention-official-api";

export type Signed = { purseLakh: number; signings: { srNo: number; name: string; priceLakh: number; overseas: boolean; country: string; canonicalId: string | null; group: string }[] };

/** The published room holds retained players; add what the franchise bought at auction. */
export function withSignings(room: OfficialRoom, live: Signed): OfficialRoom {
  // Only the current squad counts as a duplicate: a player released and bought back is a signing.
  const have = new Set(room.players.filter((p) => p.decision === "retained" || p.decision === "traded_in").map((p) => p.canonicalId ?? p.name));
  const bought = live.signings.filter((b) => !have.has(b.canonicalId ?? b.name)).map((b): OfficialRoom["players"][number] => ({
    id: room.players.some((p) => p.id === b.canonicalId) ? `lot:${b.srNo}` : b.canonicalId ?? `lot:${b.srNo}`, canonicalId: b.canonicalId, name: b.name, identityStatus: "matched", team: room.team,
    decision: "bought", verification: "verified", announcedOn: room.announcedOn, sources: [], role: null, group: b.group, country: b.country, overseas: b.overseas,
    contractLakh: b.priceLakh, contractStatus: "auction", historicalContractLakh: null, trade: null,
    availability: { status: "unknown", note: "", verification: "unverified", sources: [] }, performance: null,
    scoutUrl: `/scout-lab?q=${encodeURIComponent(b.name)}`, auctionEligibility: "signed",
  }));
  const players = [...room.players, ...bought];
  const active = players.filter((p) => p.decision === "retained" || p.decision === "traded_in" || p.decision === "bought");
  const overseas = active.filter((p) => p.overseas === true).length;
  const overseasSlots = Math.max(0, 8 - overseas);
  return {
    ...room, players,
    summary: { ...room.summary, indian: active.filter((p) => p.overseas === false).length, overseas, slots: Math.max(0, 25 - active.length), overseasSlots, reportedOverseasSlots: overseasSlots },
    purse: { ...room.purse, valueLakh: live.purseLakh, status: "verified", claims: [], hasDisagreement: false },
  };
}
