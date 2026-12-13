// Owner-supplied evidence for the 17 players Cricsheet does not cover (external/player-evidence-17/evidence.json, 11 Dec 2026).
// Display and the has-data label only: nothing here feeds form, role phases, fit, price or pressure, so supplementary
// evidence can never inflate a score. Each record keeps its evidence id, source URL, format and the file's own policy.
import fs from "node:fs";
import path from "node:path";
import type { RegistryPlayer } from "./registry";

type FileRecord = {
  evidence_id: string; kind: string; format: string | null; competition: string; match_date: string | null; season: string | null;
  team: string | null; opponent: string | null; metrics: Record<string, number | boolean | null>; source_url: string;
  identity_status: "supported" | "probable" | "conflicting"; source_type: string; notes: string | null; as_of: string;
  within_original_window: boolean | null; ingestion_policy: "staging_only" | "context_only" | "aggregate_or_partial_only" | "hold_identity";
};
type FilePlayer = { auction_serial: number; player: string; auction_set: string; dob: string; official_bowling_style: string | null; notes: string[]; evidence: FileRecord[] };
export type EvidenceFile = { created_date: string; original_record_window: { start: string; end: string }; players: FilePlayer[] };

/** numbers: a numeric observation shown in its own competition and format. context: no numbers. held: identity or cutoff unresolved. */
export type SourcedRecord = FileRecord & { status: "numbers" | "context" | "held"; reason: string | null };
export type SourcedEvidence = { source: string; asOf: string; windowEnd: string; records: SourcedRecord[]; flags: string[]; notes: string[]; hasNumbers: boolean };

export const SOURCED_FILE = path.join("external", "player-evidence-17", "evidence.json");

export function classifyRecord(r: FileRecord, windowEnd: string): SourcedRecord {
  const numeric = Object.values(r.metrics).some((v) => typeof v === "number");
  const reason = r.ingestion_policy === "hold_identity" || r.identity_status !== "supported" ? `identity ${r.identity_status}: held until manually resolved`
    : r.match_date && r.match_date > windowEnd ? `after the ${windowEnd} record cutoff: needs an explicitly updated window`
    : null;
  return { ...r, status: reason ? "held" : numeric ? "numbers" : "context", reason };
}

/** Joins on list number, set code, DOB and listed name (never name alone). Returns the serials that did not join. */
export function attachSourced(players: RegistryPlayer[], registryFile: string): number[] {
  const fp = path.join(path.dirname(registryFile), SOURCED_FILE);
  if (!fs.existsSync(fp)) return [];
  const f = JSON.parse(fs.readFileSync(fp, "utf8")) as EvidenceFile;
  const windowEnd = f.original_record_window.end;
  const bySr = new Map(players.map((p) => [p.listSrNo, p]));
  const missed: number[] = [];
  for (const x of f.players) {
    const p = bySr.get(x.auction_serial);
    const dob = p?.dob?.split("/").reverse().join("-"); // registry keeps the official list's dd/mm/yyyy
    if (!p || p.setCode !== x.auction_set || dob !== x.dob || p.displayName !== x.player) { missed.push(x.auction_serial); continue; }
    const records = x.evidence.map((r) => classifyRecord(r, windowEnd));
    // Conflicts reported by an identity-supported source (e.g. a registry giving another bowling style than the official list).
    const flags = [...new Set(records.filter((r) => r.identity_status === "supported" && /conflict/i.test(r.notes ?? "")).map((r) => `${r.source_type.replace(/_/g, " ")}: ${r.notes}`))];
    p.sourced = { source: SOURCED_FILE.replace(/\\/g, "/"), asOf: f.created_date, windowEnd, records, flags, notes: x.notes, hasNumbers: records.some((r) => r.status === "numbers") };
  }
  return missed;
}
