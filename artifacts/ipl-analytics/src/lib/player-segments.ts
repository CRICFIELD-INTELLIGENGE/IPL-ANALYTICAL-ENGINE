// One player segmentation for every page (public/data/player-segments.json, built by
// api-server/scripts/compute-player-segments.py from IPL ball-by-ball usage, not from free-text listings).
import { useQuery } from "@tanstack/react-query";

export type SegmentRole = "Batter" | "Wicketkeeper-batter" | "Batting all-rounder" | "All-rounder" | "Bowling all-rounder" | "Bowler";
export interface Segment {
  name: string; csName: string | null; role: SegmentRole | null; evidence: "matches" | "listed" | "none";
  window: [number, number]; matches: number;
  battingHand: "Left" | "Right" | null; battingSlot: string | null; position: number | null;
  ballsPerMatch: number | null; oversPerMatch: number | null;
  bowlingType: "pace" | "spin" | null; bowlingStyle: string | null; bowlingPhase: string | null; phaseOvers: [number, number, number];
  keeper: boolean; listedKeeper: boolean; stumpings: number; age: number | null; country: string | null;
}
interface SegmentFile { source: string; rules: Record<string, unknown>; players: Record<string, Segment>; byBio: Record<string, string> }

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z]/g, "");

export function usePlayerSegments() {
  return useQuery({
    queryKey: ["player-segments"],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/player-segments.json`);
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json")) throw new Error("player segments unavailable");
      const f = (await res.json()) as SegmentFile;
      const byName = new Map<string, Segment>();
      const clash = new Set<string>();
      for (const s of Object.values(f.players)) for (const k of [norm(s.name), norm(s.csName)]) {
        if (!k) continue;
        if (byName.has(k) && byName.get(k) !== s) clash.add(k); else byName.set(k, s);
      }
      for (const k of clash) byName.delete(k); // two players share the name: no guess
      return { file: f, byName };
    },
    staleTime: Infinity,
  });
}

/** The segment for a player by Cricsheet id, bio key or any of his names; null when unknown or ambiguous. */
export function findSegment(data: ReturnType<typeof usePlayerSegments>["data"], ...keys: (string | null | undefined)[]): Segment | null {
  if (!data) return null;
  for (const k of keys) {
    if (!k) continue;
    const byId = data.file.players[k] ?? data.file.players[data.file.byBio[k] ?? ""];
    if (byId) return byId;
    const byName = data.byName.get(norm(k));
    if (byName) return byName;
  }
  return null;
}

/** Coarse group used by role filters across the site. */
export const roleGroup = (r: SegmentRole | null): "batter" | "all-rounder" | "bowler" | null =>
  !r ? null : r === "Batter" || r === "Wicketkeeper-batter" ? "batter" : r === "Bowler" ? "bowler" : "all-rounder";

/** Short descriptors in reading order: role, batting slot, bowling style, bowling phase. */
export function segmentTags(s: Segment): string[] {
  const out: string[] = [];
  if (s.role) out.push(s.role);
  if (s.battingSlot && s.role !== "Bowler") out.push(`${s.battingSlot}${s.battingHand ? ` · ${s.battingHand[0]}HB` : ""}`);
  if (s.bowlingStyle && s.role !== "Batter" && s.role !== "Wicketkeeper-batter") out.push(s.bowlingStyle);
  if (s.bowlingPhase && s.role !== "Batter" && s.role !== "Wicketkeeper-batter") out.push(s.bowlingPhase);
  return out;
}
