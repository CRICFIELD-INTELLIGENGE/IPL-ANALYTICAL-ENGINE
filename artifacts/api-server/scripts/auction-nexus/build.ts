// Usage: tsx scripts/auction-nexus/build.ts [runs] [seed]
import { buildNexus, writeNexus } from "../../src/services/auction-nexus/build";
import { writeReplay } from "../../src/services/auction-nexus/replay-2026";
import { writeOrderBaseline } from "../../src/services/auction-plan/order";
const runs = Number(process.argv[2] ?? 10000), seed = Number(process.argv[3] ?? 2027);
const out = buildNexus({ runs, seed });
writeNexus(out);
console.log(JSON.stringify({ version: out.version, status: out.status, runs: out.runs, market: out.market, roleTargets: out.roleTargets, backtest: { ...out.backtest, byYear: undefined } }, null, 1));
// Validation: replay the 2026 auction from pre-auction information; its gates decide what the site may show.
const rp = writeReplay();
console.log(JSON.stringify({ replay2026: { sale: rp.sale, price: rp.price, range: rp.range, buyer: rp.buyer, gates: rp.gates } }, null, 1));
// Order-scenario baselines (needs the nexus.json written above).
writeOrderBaseline();
