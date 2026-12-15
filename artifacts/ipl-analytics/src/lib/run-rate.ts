// Run rate from scorecard strings such as "180/6 (20)" or "151 (19.4)". Overs use cricket notation: 19.4 = 118 legal balls.

/** Legal balls in an overs figure written in cricket notation; null when the figure is not valid notation (e.g. 19.7). */
export function oversToBalls(overs: string | number): number | null {
  const m = /^(\d+)(?:\.([0-5]))?$/.exec(String(overs).trim());
  return m ? Number(m[1]) * 6 + Number(m[2] ?? 0) : null;
}

/** Runs and legal balls from a scorecard string; null when the overs are missing, so no rate is invented. */
export function parseInningsScore(score: string | null | undefined): { runs: number; balls: number } | null {
  const m = /^(\d+)(?:\/\d+)?\s+\(([\d.]+)(?:\s*ov(?:ers)?)?\)$/.exec((score ?? "").trim());
  const balls = m ? oversToBalls(m[2]) : null;
  return m && balls ? { runs: Number(m[1]), balls } : null;
}

/** Combined run rate = total runs × 6 ÷ total legal balls. Innings without a valid overs figure are left out. */
export function combinedRunRate(scores: (string | null | undefined)[]): { runs: number; balls: number; runRate: number | null } {
  let runs = 0, balls = 0;
  for (const s of scores) { const x = parseInningsScore(s); if (x) { runs += x.runs; balls += x.balls; } }
  return { runs, balls, runRate: balls ? (runs * 6) / balls : null };
}
