// Client for /api/league. Released for the IPL only: the other warehouse competitions are not shown anywhere yet.
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";

export interface Competition { code: string; name: string; region: string | null; format: string; matches: number; seasons: number; first_year: number; last_year: number; through: string }
export interface LeaderBat { key: number; name: string; matches: number; innings: number; balls: number; runs: number; fours: number; sixes: number; dismissals: number; avg: number | null; sr: number | null; dotPct: number | null }
export interface LeaderBowl { key: number; name: string; matches: number; innings: number; balls: number; runs: number; wickets: number; econ: number | null; avg: number | null; sr: number | null; dotPct: number | null }
export interface BatRow { season: string; phase: string; matches: number; innings: number; balls: number; runs: number; fours: number; sixes: number; dots: number; dismissals: number }
export interface BowlRow { season: string; phase: string; matches: number; innings: number; balls: number; runs: number; wickets: number; dots: number; fours: number; sixes: number }

export function useLeaders<R extends "bat" | "bowl">(code: string, role: R, o: { season?: string; phase?: string; sort?: string; q?: string; limit?: number; team?: string | null } = {}) {
  const qs = new URLSearchParams({ role, limit: String(o.limit ?? 25) });
  if (o.season) qs.set("season", o.season);
  if (o.phase && o.phase !== "all") qs.set("phase", o.phase);
  if (o.sort) qs.set("sort", o.sort);
  if (o.q) qs.set("q", o.q);
  if (o.team) qs.set("team", o.team);
  return useQuery({
    queryKey: ["league-leaders", code, qs.toString()],
    queryFn: () => apiGet<{ leaders: (R extends "bat" ? LeaderBat : LeaderBowl)[]; minBalls: number }>(`/api/league/${code}/leaders?${qs}`),
    staleTime: 3_600_000,
    placeholderData: (prev) => prev,
  });
}

export const usePlayerRows = (code: string, key: number | null) =>
  useQuery({
    queryKey: ["league-player", code, key],
    queryFn: () => apiGet<{ player: { key: number; name: string }; batting: BatRow[]; bowling: BowlRow[] }>(`/api/league/${code}/player/${key}`),
    enabled: key != null,
    staleTime: 3_600_000,
  });

export const IPL = "ipl";
/** The home accent: cyan on desktop (same as the Latest Insights tag); the phone home sets --home-accent to its team accent. */
export const IPL_ACCENT = "var(--home-accent, #00D2FF)";
/** For SVG fills, which cannot take var(). */
export const IPL_ACCENT_HEX = "#00D2FF";

/** True when a live match is an IPL match (the feed is tagged by series name). */
export const isIplLive = (m: { seriesName: string }): boolean => /indian premier league/i.test(m.seriesName);

/** Chart tones for the home sections: shades of the selected franchise's colour (light, deep, blended with its secondary), so the page recolours with the team (red for RCB, blue for MI, yellow for CSK). */
const A = "var(--home-accent, #00D2FF)";
export const TONES = [
  A,
  `color-mix(in srgb, ${A} 62%, white)`,
  `color-mix(in srgb, ${A} 78%, black)`,
  `color-mix(in srgb, ${A} 55%, var(--team-secondary, #ffffff))`,
  `color-mix(in srgb, ${A} 38%, white)`,
  "var(--team-secondary, #f2c14e)",
];
