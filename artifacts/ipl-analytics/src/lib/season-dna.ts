import type { SeasonDnaRow, BatterDeployment, BowlerDeployment } from "./franchise-intelligence-api";

export type Entry = { team: string; batting: BatterDeployment | null; bowling: BowlerDeployment | null };
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Add up raw season rows (bat/bowl column order: scripts/compute-player-season-dna.py) into one entry per team. */
export function sumSeasons(rows: SeasonDnaRow[], from: number, to: number): Entry[] {
  const by = new Map<string, { bat: number[] | null; bowl: number[] | null; ov: number[] }>();
  for (const [yr, team, bat, bowl] of rows) {
    if (yr < from || yr > to) continue;
    const t = by.get(team) ?? { bat: null, bowl: null, ov: Array(20).fill(0) };
    if (bat) t.bat = t.bat ? t.bat.map((v, i) => v + bat[i]) : [...bat];
    if (bowl) {
      const flat = bowl.slice(0, 10) as number[];
      t.bowl = t.bowl ? t.bowl.map((v, i) => v + flat[i]) : [...flat];
      (bowl[10] as number[]).forEach((v, i) => (t.ov[i] += v));
    }
    by.set(team, t);
  }
  const sr = (r: number, b: number) => (b >= 6 ? r1((r / b) * 100) : null);
  return [...by].map(([team, t]) => {
    const b = t.bat, w = t.bowl;
    return {
      team,
      batting: b && b[2] > 0 ? { name: "", innings: b[0], runs: b[1], balls: b[2], sr: r1((b[1] / b[2]) * 100), avgEntryOver: r1(b[5] / b[0]), ppSR: sr(b[6], b[7]), midSR: sr(b[8], b[9]), deathSR: sr(b[10], b[11]), bndPct: r1((b[3] / b[2]) * 100) } : null,
      bowling: w && w[1] > 0 ? { name: "", innings: w[0], overs: r1(w[1] / 6), wickets: w[3], econ: Math.round((w[2] / w[1]) * 600) / 100, avgFirstOver: r1(w[6] / w[0]), ppOvers: r1(w[7] / 6), midOvers: r1(w[8] / 6), deathOvers: r1(w[9] / 6), overHeatmap: t.ov.map((v) => r1(v / 6)) } : null,
    } as Entry;
  }).sort((a, b) => (b.batting?.balls ?? 0) + (b.bowling?.overs ?? 0) * 6 - (a.batting?.balls ?? 0) - (a.bowling?.overs ?? 0) * 6);
}
