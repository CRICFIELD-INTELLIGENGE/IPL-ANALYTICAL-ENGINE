// Writes Squad HQ's post-auction XIs as a static file (production has no player database).
// Signings come from the live site; rerun after more sales.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expectedXi } from "../../src/services/auction-plan/expected-xi";
import { buildState, type State } from "../../src/services/auction-plan/plan";

type Buy = { srNo: number; priceLakh: number };
const live = (await (await fetch("https://www.cricfield.in/api/auction-plan/plan-vs-actual")).json()) as { teams: { team: keyof State["teams"]; roles: { bought: Buy[] }[]; otherSignings: Buy[] }[] };
const events = live.teams.flatMap((t) => [...t.roles.flatMap((r) => r.bought), ...t.otherSignings].map((b) => ({ type: "sold" as const, srNo: b.srNo, team: t.team, priceLakh: b.priceLakh })));
const st = buildState(events);
const teams = Object.fromEntries(live.teams.map((t) => [t.team, expectedXi(t.team, st)]));
writeFileSync(resolve(import.meta.dirname, "../../../ipl-analytics/public/data/expected-xi.json"), JSON.stringify({ builtAt: new Date().toISOString(), signings: events.length, teams }));
console.log(`signings ${events.length}`);
for (const [t, x] of Object.entries(teams)) console.log(t, x?.xi.map((c) => c.name + (c.signed ? "*" : "")).join(", "), "| IP", x?.impactPlayer);
