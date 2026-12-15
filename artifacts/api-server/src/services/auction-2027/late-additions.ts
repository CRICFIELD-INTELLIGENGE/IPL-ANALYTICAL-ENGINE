// The official revised auction list of 15 Dec 2026 applied over the published 282-player registry:
// 18 added players (official serials 283-300) and four players moved to later sets. Their registration is
// official; their board placements are CricField's, provisional, unranked and apart from the approved rankings.
import data from "../../../data/auction-2027/official-revision-2026-12-15.json";
import type { Registry, RegistryPlayer } from "./registry";
import type { V10BoardKey } from "./v10-rankings";

export const REVISION = data;
export type LateAddition = (typeof data.added)[number];
export const LATE_ADDITIONS: LateAddition[] = data.added;
const boards = data.provisionalBoards as Record<string, string[]>;
const aliases = data.aliases as Record<string, string[]>;

/** Added players provisionally placed on a board, to be listed after the approved ranks. */
export const provisionalFor = (key: V10BoardKey): number[] => LATE_ADDITIONS.filter((p) => boards[p.listSrNo]?.includes(key)).map((p) => p.listSrNo);
/** Lots on the first register that the revised list no longer carries. */
export const isWithdrawn = (srNo: number) => data.withdrawnSrNos.includes(srNo);
export const aliasesOf = (srNo: number): string[] => aliases[srNo] ?? [];

export function applyOfficialRevision(registry: Registry): void {
  for (const m of data.moved) {
    const p = registry.players.find((x) => x.listSrNo === m.listSrNo);
    if (!p) continue;
    p.setNo = m.setNo; p.setCode = m.setCode;
    if (p.tactical) { p.tactical.setNo = m.setNo; p.tactical.setCode = m.setCode; }
  }
  registry.version = `${registry.version}+r20261215`;
  registry.source = { ...registry.source, title: data.title, pdfUrl: data.sourceUrl, retrievedAt: data.retrievedAt };
  const ids = registry.summary.identity as Record<string, number> | undefined;
  if (ids) ids.unmatched = (ids.unmatched ?? 0) + data.added.length;
  registry.players.push(...LATE_ADDITIONS.map((a): RegistryPlayer => ({
    ...a, displayName: `${a.firstName} ${a.surname}`, overseas: a.country !== "India", page: 0,
    identity: { status: "unmatched", method: "official_revision", cricsheetId: null, canonicalId: null, registerName: null, evidence: [], candidates: [], note: "Official revised list; match records not yet linked." },
    retentionConflict: null,
    coverage: { status: "unavailable", ballByBall: false, scorecardOnlyMatches: 0, daysSinceLastMatch: null, gaps: ["Match records not yet linked; tactical assessment is provisional"] },
    form: null,
    pressure: { status: "unavailable", reason: "No linked match records" },
    late: a,
  })));
}
