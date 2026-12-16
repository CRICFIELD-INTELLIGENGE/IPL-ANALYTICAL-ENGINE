// Centralised V10 Universal Tactical Ranking & Classification Override Service
// Imports CricField_Vacancy_Preferences_V10_Teams.json (24 approved boards, 558 entries,
// 266 unique players, 73 additions, 73 removals, 150 classification overrides).
import v10Json from "../../../data/auction-2027/vacancy-preferences-v10.json";
import type { Requirement } from "../auction-plan/requirement";

export type V10BoardKey =
  | "open-IND" | "open-OS"
  | "three-IND" | "three-OS"
  | "middle-IND" | "middle-OS"
  | "finish-IND" | "finish-OS"
  | "pp-IND" | "pp-OS"
  | "midpace-IND" | "midpace-OS"
  | "death-IND" | "death-OS"
  | "spin-IND" | "spin-OS"
  | "pbat-IND" | "pbat-OS"
  | "pbowl-IND" | "pbowl-OS"
  | "sbat-IND" | "sbat-OS"
  | "sbowl-IND" | "sbowl-OS";

export interface V10BoardEntry {
  lot: number;
  rank: number;
  isUserAdded: boolean;
  overrideLabel: string | null;
}

export interface V10Board {
  key: V10BoardKey;
  role: string;
  nationality: "IND" | "OS";
  entries: V10BoardEntry[];
  rankByLot: Map<number, number>;
  addedSet: Set<number>;
  removedSet: Set<number>;
  classificationOverrides: Record<string, string>;
}

export interface PlayerV10Membership {
  boardKey: V10BoardKey;
  role: string;
  nationality: "IND" | "OS";
  rank: number;
  totalInBoard: number;
  isUserAdded: boolean;
  overrideLabel: string | null;
}

export interface PlayerV10Profile {
  lot: number;
  memberships: PlayerV10Membership[];
  removedFrom: { boardKey: V10BoardKey; role: string }[];
  bestRank: number | null;
}

export interface V10Meta {
  version: string;
  sourceWorkbook: string;
  exportedAt: string;
  boardsCount: number;
  entriesCount: number;
  uniquePlayersCount: number;
  addedCount: number;
  removedCount: number;
  overridesCount: number;
}

interface RawV10File {
  version: string;
  sourceWorkbook: string;
  exportedAt: string;
  orders: Record<string, number[]>;
  boards: Record<string, {
    role: string;
    nationality: "IND" | "OS";
    added?: number[];
    removed?: number[];
    classificationOverrides?: Record<string, string>;
    ranks?: Record<string, number>;
  }>;
}

const RAW = v10Json as unknown as RawV10File;
const BOARDS = new Map<V10BoardKey, V10Board>();
const BY_LOT = new Map<number, PlayerV10Profile>();
let META: V10Meta;

function init() {
  const boardKeys = Object.keys(RAW.boards) as V10BoardKey[];
  let entriesCount = 0;
  let addedCount = 0;
  let removedCount = 0;
  let overridesCount = 0;
  const uniquePlayers = new Set<number>();

  for (const key of boardKeys) {
    const rawB = RAW.boards[key];
    const order = RAW.orders[key] ?? [];
    const addedSet = new Set<number>(rawB.added ?? []);
    const removedSet = new Set<number>(rawB.removed ?? []);
    const ov = rawB.classificationOverrides ?? {};
    const rankByLot = new Map<number, number>();

    addedCount += addedSet.size;
    removedCount += removedSet.size;
    overridesCount += Object.keys(ov).length;

    const entries: V10BoardEntry[] = [];
    order.forEach((lot, idx) => {
      if (removedSet.has(lot)) return;
      const rank = idx + 1;
      rankByLot.set(lot, rank);
      uniquePlayers.add(lot);
      entriesCount += 1;
      const overrideLabel = ov[String(lot)] ?? null;
      const isUserAdded = addedSet.has(lot) || /added by you/i.test(overrideLabel ?? "");
      entries.push({ lot, rank, isUserAdded, overrideLabel });
    });

    const board: V10Board = {
      key,
      role: rawB.role,
      nationality: rawB.nationality,
      entries,
      rankByLot,
      addedSet,
      removedSet,
      classificationOverrides: ov,
    };
    BOARDS.set(key, board);

    for (const e of entries) {
      let prof = BY_LOT.get(e.lot);
      if (!prof) {
        prof = { lot: e.lot, memberships: [], removedFrom: [], bestRank: null };
        BY_LOT.set(e.lot, prof);
      }
      prof.memberships.push({
        boardKey: key,
        role: board.role,
        nationality: board.nationality,
        rank: e.rank,
        totalInBoard: entries.length,
        isUserAdded: e.isUserAdded,
        overrideLabel: e.overrideLabel,
      });
      if (prof.bestRank == null || e.rank < prof.bestRank) {
        prof.bestRank = e.rank;
      }
    }

    for (const remLot of removedSet) {
      let prof = BY_LOT.get(remLot);
      if (!prof) {
        prof = { lot: remLot, memberships: [], removedFrom: [], bestRank: null };
        BY_LOT.set(remLot, prof);
      }
      prof.removedFrom.push({ boardKey: key, role: board.role });
    }
  }

  META = {
    version: RAW.version,
    sourceWorkbook: RAW.sourceWorkbook,
    exportedAt: RAW.exportedAt,
    boardsCount: boardKeys.length,
    entriesCount,
    uniquePlayersCount: uniquePlayers.size,
    addedCount,
    removedCount,
    overridesCount,
  };
}

init();

export function getV10Meta(): V10Meta {
  return META;
}

export function getAllV10Boards(): V10Board[] {
  return [...BOARDS.values()];
}

export function getV10Board(key: V10BoardKey): V10Board | null {
  return BOARDS.get(key) ?? null;
}

export function getPlayerV10Profile(lot: number): PlayerV10Profile {
  return BY_LOT.get(lot) ?? { lot, memberships: [], removedFrom: [], bestRank: null };
}

export function getV10Rank(lot: number, key: V10BoardKey): number | null {
  return BOARDS.get(key)?.rankByLot.get(lot) ?? null;
}

export function isV10Removed(lot: number, key: V10BoardKey): boolean {
  return BOARDS.get(key)?.removedSet.has(lot) ?? false;
}

export function isV10Added(lot: number, key: V10BoardKey): boolean {
  return BOARDS.get(key)?.addedSet.has(lot) ?? false;
}

/** Maps a franchise Recruitment Requirement to its primary V10 universal ranking board(s). */
type BoardQ = Pick<Requirement, "overseas" | "discipline" | "bat" | "bowl" | "phase" | "role">;
/**
 * The boards a mandate draws from. For all-rounder mandates the board of the lean the mandate names is PRIMARY and the
 * other lean's board of the same bowling type is SECONDARY (an acceptable alternative, never mixed into the primary order).
 * Every other mandate has one primary board and no secondary.
 */
export function boardSplitForRequirement(q: BoardQ): { primary: V10BoardKey[]; secondary: V10BoardKey[] } {
  if (q.discipline === "ar") {
    const nat = q.overseas ? "OS" : "IND";
    const low = (q.role ?? "").toLowerCase();
    const bowlFirst = /bowling[- ]first|jansen|holder|death|pp|powerplay/.test(low) && !/batting[- ]first|finish/.test(low);
    const batFirst = !bowlFirst && /batting|batter|finish/.test(low);
    const types = q.bowl === "pace" ? ["p"] : q.bowl === "spin" ? ["s"] : ["p", "s"];
    const mk = (kinds: string[]) => kinds.flatMap((kd) => types.map((t) => `${t}${kd}-${nat}` as V10BoardKey));
    if (bowlFirst) return { primary: mk(["bowl"]), secondary: mk(["bat"]) };
    if (batFirst) return { primary: mk(["bat"]), secondary: mk(["bowl"]) };
    return { primary: mk(["bat", "bowl"]), secondary: [] };
  }
  return { primary: singleBoardKeys(q), secondary: [] };
}
export function boardKeysForRequirement(q: BoardQ): V10BoardKey[] {
  const s = boardSplitForRequirement(q);
  return [...s.primary, ...s.secondary];
}
function singleBoardKeys(q: BoardQ): V10BoardKey[] {
  const nat = q.overseas ? "OS" : "IND";
  if (q.discipline === "bat" || q.discipline === "wk") {
    if (q.bat === "opener") return [`open-${nat}` as V10BoardKey];
    if (q.bat === "top") return [`three-${nat}` as V10BoardKey];
    if (q.bat === "middle") return [`middle-${nat}` as V10BoardKey];
    if (q.bat === "finisher") return [`finish-${nat}` as V10BoardKey];
    return [`middle-${nat}` as V10BoardKey, `open-${nat}` as V10BoardKey];
  }
  if (q.bowl === "spin") return [`spin-${nat}` as V10BoardKey];
  if (q.phase === "pp") return [`pp-${nat}` as V10BoardKey];
  if (q.phase === "death") return [`death-${nat}` as V10BoardKey];
  if (q.phase === "mid") return [`midpace-${nat}` as V10BoardKey];
  return [`death-${nat}` as V10BoardKey, `pp-${nat}` as V10BoardKey, `midpace-${nat}` as V10BoardKey];
}
