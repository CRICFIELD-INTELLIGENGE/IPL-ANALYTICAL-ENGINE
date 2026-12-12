import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import historical from "../../../../ipl-analytics/src/data/auction-2026-lots.json";
import manifest from "../../../data/auction-2027/research/manifest.json";
import { registryPath } from "./registry";

type Deliberation = {
  source: number;
  startLine: number;
  endLine: number;
  heading: string;
  classification: "provisional-discussion" | "identity-review";
  text: string;
};
type ResearchLot = { id: number; set: number; name: string; reserveLakh: number;
  regularForecast: number | null; deliberations: Deliberation[] };

const normalize = (name: string) => name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
const previous = new Map<string, typeof historical.lots>();
for (const lot of historical.lots) {
  const key = normalize(lot.player);
  const group = previous.get(key) ?? [];
  group.push(lot);
  previous.set(key, group);
}

/** Missing in the compiled result table means unknown, never "not presented". */
export function historicalAuction(name: string, country: string) {
  const matches = previous.get(normalize(name))?.filter(lot => lot.country?.toLowerCase() === country.toLowerCase());
  const row = matches?.length === 1 ? matches[0] : null;
  if (!row) return null;
  return {
    season: historical.season,
    outcome: row.status,
    baseLakh: row.baseLakh,
    hammerLakh: row.soldLakh,
    team: row.team,
    source: historical.sources[row.status === "sold" ? "sold" : "unsold"],
    presentationOrder: null,
    recall: null,
  };
}

const buckets = new Map<string, Map<number, ResearchLot>>();
export function lotResearch(player: { listSrNo: number; setNo: number; displayName: string; reservePriceLakh: number }) {
  const start = Math.floor((player.setNo - 1) / 5) * 5 + 1;
  if (start < 1 || start > 39) return null;
  const filename = join(dirname(registryPath()), "research", `sets-${start}-${Math.min(39, start + 4)}.json`);
  let bucket = buckets.get(filename);
  if (!bucket) {
    try {
      const rows = JSON.parse(readFileSync(filename, "utf8")) as ResearchLot[];
      bucket = new Map(rows.map(row => [row.id, row]));
      buckets.set(filename, bucket);
    } catch {
      return null;
    }
  }
  const row = bucket.get(player.listSrNo);
  if (!row || row.set !== player.setNo || row.reserveLakh !== player.reservePriceLakh ||
      normalize(row.name) !== normalize(player.displayName)) return null;
  const usable = row.deliberations.filter(entry => entry.classification === "provisional-discussion");
  return {
    version: manifest.version,
    classification: manifest.classification,
    regularForecast: row.regularForecast,
    identityReview: row.deliberations.length !== usable.length,
    deliberations: usable.map(entry => ({ ...entry, document: manifest.sources.find(source => source.id === entry.source)?.name ?? null })),
  };
}
