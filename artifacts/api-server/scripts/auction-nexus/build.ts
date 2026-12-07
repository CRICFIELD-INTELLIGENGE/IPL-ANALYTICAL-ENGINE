// Usage: tsx scripts/auction-nexus/build.ts [runs] [seed]
import { buildNexus, writeNexus } from "../../src/services/auction-nexus/build";
const runs = Number(process.argv[2] ?? 10000), seed = Number(process.argv[3] ?? 2027);
const out = buildNexus({ runs, seed });
writeNexus(out);
console.log(JSON.stringify({ version: out.version, status: out.status, runs: out.runs, market: out.market, roleTargets: out.roleTargets, backtest: { ...out.backtest, byYear: undefined } }, null, 1));
