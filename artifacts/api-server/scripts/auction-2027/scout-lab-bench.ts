// HTTP latency benchmark for the Scout Lab 3.0 API against a running server.
//   node --import tsx scripts/auction-2027/scout-lab-bench.ts http://localhost:5000 [runs]
// Targets: cached rankings p95 < 500 ms, filtered query p95 < 1 s, dossier p95 < 1 s.
const base = process.argv[2] ?? "http://localhost:5000";
const runs = Number(process.argv[3] ?? 60);
const B = `${base}/api/auction-2027/scout`;
const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"];
const cases: [string, number, (i: number) => string][] = [
  ["cached rankings (sort=ffi, all 282)", 500, (i) => `${B}/candidates?team=${TEAMS[i % 10]}&sort=ffi&pageSize=300`],
  ["filtered query (role+origin+capped+coverage+sort)", 1000, (i) => `${B}/candidates?team=${TEAMS[i % 10]}&role=${["BAT", "AR", "BOWL", "WK"][i % 4]}&overseas=${i % 2 ? "true" : "false"}&capped=Capped&coverage=current&sort=pressure&pageSize=300`],
  ["dossier", 1000, (i) => `${B}/player/${1 + ((i * 37) % 282)}?team=${TEAMS[i % 10]}`],
  ["overview", 1000, (i) => `${B}/overview?team=${TEAMS[i % 10]}`],
  ["strategy", 1000, (i) => `${B}/strategy?team=${TEAMS[i % 10]}`],
  ["heatmap (282 × 10)", 1000, () => `${B}/heatmap`],
];
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
const rows: string[] = ["| Endpoint | Runs | p50 ms | p95 ms | Max ms | Target | Pass |", "|---|---|---|---|---|---|---|"];
for (const [name, target, url] of cases) {
  await fetch(url(0)); // warm: first call builds the per-version cache
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const s = performance.now();
    const r = await fetch(url(i));
    if (!r.ok) throw new Error(`${name}: HTTP ${r.status} for ${url(i)}`);
    await r.arrayBuffer();
    t.push(performance.now() - s);
  }
  const p95 = pct(t, 0.95);
  rows.push(`| ${name} | ${runs} | ${pct(t, 0.5).toFixed(1)} | ${p95.toFixed(1)} | ${Math.max(...t).toFixed(1)} | < ${target} | ${p95 < target ? "yes" : "NO"} |`);
}
console.log(rows.join("\n"));
