// Compares the 2026 replay with the old reserve-band priors and with the model priors the 2027 build uses.
//   node --import tsx scripts/auction-nexus/replay-compare.ts [runs]
import { replay2026 } from "../../src/services/auction-nexus/replay-2026";
const runs = Number(process.argv[2] ?? 2000);
for (const priors of ["history", "model"] as const) {
  const r = replay2026(runs, 2026, { priors });
  console.log(JSON.stringify({ priors, sale: r.sale, price: r.price, methods: r.methods, gates: r.gates }, null, 1));
}
