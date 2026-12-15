import { Router, type IRouter } from "express";
import { z } from "zod";
import {
  STRATEGIES, TEAMS, ScenarioError, ctx, scenarioIntel, validation, recallComparison, acceleratedShortlist, buildState, insights, isTeam, ripple, roadmap, setView, setsOverview, stateSummary, teamPlan,
  PLAN_KEYS, type AuctionEvent, type PlanKey, type PolicyChoice, type Strategy, type Team,
} from "../services/auction-plan/plan";
import { POLICY_SHARES } from "../services/auction-plan/policy";
import { orderScenario } from "../services/auction-plan/order";
import { alternatives, opportunisticFor } from "../services/auction-plan/alternatives";
import { buildWarRoomState } from "../services/auction-plan/war-room-engine";
import { evaluateWithdrawal } from "../services/auction-plan/withdrawal-engine";
import { aiMockNominations, evaluateAiMockStep } from "../services/auction-plan/mock-engine";
import { AUCTION_PROCEDURE } from "../services/auction-plan/auction-procedure";
import { liveCalls, LiveCallError } from "../services/auction-plan/war-room";
import { playbook } from "../services/auction-plan/playbook";
import { assurance as Assurance } from "@workspace/arcade-rules";
import { assuranceInput, toAssuranceEvents } from "../services/auction-plan/assurance";
import { ledger } from "../services/auction-plan/target-ledger";
import { getTacticalMasterVersion } from "../services/auction-2027/tactical-master";
import { requireAdmin } from "../lib/admin-auth";
import { ingest } from "../services/auction-ingest/hub";
import { buildPulseIntelligence, createEngineContext, queryTacticalMatches } from "../services/auction-plan/intelligence-engine";
import { matchTacticalCandidates, type TacticalTag } from "../services/auction-plan/tactical-matcher";
import { buildStateVersionMeta, classifyTenTeamCompetition, priceLabCollectiveProfile, rankFranchiseCandidates } from "../services/auction-plan/collective-intel";

// Dynamic auction planning on top of the official 2027 registry, Nexus prices and franchise mandates.
//   GET  /api/auction-plan/state                 official state (verified results only)
//   GET  /api/auction-plan/team/:team?strategy=&plan=A|B|C|D&policy=90:10|80:20|70:30|custom&share=  budget policy + feasibility, set budgets, Plan A/B/C per role, set roadmap, accelerated shortlist, insights
//   GET  /api/auction-plan/sets                  every set with battles, bargains and interested teams
//   GET  /api/auction-plan/sets/:code            franchise x player demand matrix for one set
//   POST /api/auction-plan/scenario              what-if: { events, team?, strategy? } → plan + ripple. Never touches official state.
//   POST /api/auction-plan/order                 nomination-order what-if: { team, setOrder?, early?, late? } → price ranges vs official order
import { franchiseSetOpportunities, playerAssessments } from "../services/auction-plan/set-opportunities";
const router: IRouter = Router();
// Official-state reads must reflect live auction updates within seconds without stale CDN caching.
router.use("/auction-plan", (req, res, next) => {
  if (req.method === "GET") res.set("Cache-Control", "no-store");
  next();
});

const strategyOf = (s: unknown): Strategy => ((STRATEGIES as readonly string[]).includes(String(s)) ? (s as Strategy) : "balanced");
/** ?policy=90:10|80:20|70:30|custom&share=0.85 ; anything else = the recommended policy. */
const policyOf = (k: unknown, share: unknown): PolicyChoice => {
  const key = String(k ?? "");
  if (key in POLICY_SHARES) return { key: key as keyof typeof POLICY_SHARES };
  const s = Number(share);
  return key === "custom" && Number.isFinite(s) && s > 0 && s <= 1 ? { key: "custom", share: Math.round(s * 100) / 100 } : null;
};
/** ?plan=A|B|C|D ; anything else = none (Plan A ladder with the recommended policy). */
const planOf = (p: unknown): PlanKey | null => ((PLAN_KEYS as readonly string[]).includes(String(p)) ? (p as PlanKey) : null);
const teamBody = (team: Team, st: ReturnType<typeof buildState>, strategy: Strategy, policy: PolicyChoice = null, planKey: PlanKey | null = null) => {
  const plan = teamPlan(team, st, strategy, policy, planKey), si = scenarioIntel(st);
  // intel: the versioned scenario result every module read for this state (prices, demand, presentation).
  return { tacticalMasterVersion: getTacticalMasterVersion(), intel: { version: si.version, scenarioEvents: si.scenarioEvents, iterations: si.iterations, converged: si.converged, ms: si.ms }, assurance: Assurance.evaluate({ ...assuranceInput(), officialEvents: toAssuranceEvents(st.events) }, team), plan, roadmap: roadmap(team, st, plan), accelerated: acceleratedShortlist(team, st, plan), recallComparison: recallComparison(team, st, plan), insights: insights(st, team), gates: validation().gates, alternatives: alternatives(team, st, strategy) };
};

// Same pure input/evaluator powers official results, private scenarios and Arena replays.
router.get("/auction-plan/assurance/input", (_req, res) => res.set("Cache-Control", "no-store").json(assuranceInput()));
const assuranceConfig = z.object({
  regularCutoff: z.number().int().min(0).max(1000).optional(),
  essentialTarget: z.number().min(0).max(1).optional(),
  planATarget: z.number().min(0).max(1).optional(),
  scarcityPremium: z.number().min(0).max(1).optional(),
  comparableGap: z.number().min(0).max(100).optional(),
}).strict();
router.post("/auction-plan/assurance", (req, res) => {
  const parsed = z.object({ team: z.enum(TEAMS), events: z.array(z.unknown()).max(500).default([]), config: assuranceConfig.optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({error:"Invalid assurance request"});
  // The shared evaluator validates event identities, finance, slots and assignments.
  try {
    const events = z.array(z.discriminatedUnion("type", [
      z.object({type:z.literal("sold"),id:z.number().int().positive(),team:z.enum(TEAMS),priceLakh:z.number().int().positive(),departmentId:z.string().optional()}),
      z.object({type:z.enum(["unsold","withdrawn","skipped"]),id:z.number().int().positive()}),
      z.object({type:z.literal("nominated"),ids:z.array(z.number().int().positive()).max(1000)}),
      z.object({type:z.literal("set_closed"),setNo:z.number().int().min(0).max(100)}),
      z.object({type:z.literal("phase"),phase:z.enum(["regular","accelerated","complete"])}),
    ])).parse(parsed.data.events);
    return res.json(Assurance.evaluate(assuranceInput(),parsed.data.team,events as Assurance.Event[],parsed.data.config));
  } catch(error) { return res.status(400).json({error:error instanceof Error?error.message:"Invalid auction state"}); }
});
router.get("/auction-plan/state", (_req, res) => {
  const st = buildState();
  res.json({ tacticalMasterVersion: getTacticalMasterVersion(), stateMeta: buildStateVersionMeta(st), ...stateSummary(st), insights: insights(st) });
});

router.get("/auction-plan/collective/player/:srNo", (req, res) => {
  const srNo = Number(req.params.srNo);
  if (!Number.isInteger(srNo) || srNo < 1 || !ctx().bySr.has(srNo)) return res.status(400).json({ error: "Invalid player srNo" });
  const st = buildState();
  const profile = priceLabCollectiveProfile(st, srNo);
  if (!profile) return res.status(404).json({ error: `Player #${srNo} not found` });
  return res.json({ stateMeta: buildStateVersionMeta(st), ...profile });
});

router.post("/auction-plan/collective/player/:srNo", (req, res) => {
  const srNo = Number(req.params.srNo);
  if (!Number.isInteger(srNo) || srNo < 1 || !ctx().bySr.has(srNo)) return res.status(400).json({ error: "Invalid player srNo" });
  const parsed = z.object({
    events: z.array(event).max(300).default([]),
    contingencies: warRoomOptions.shape.contingencies,
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid collective query" });
  try {
    const st = buildState(parsed.data.events as AuctionEvent[], parsed.data.contingencies);
    const profile = priceLabCollectiveProfile(st, srNo);
    if (!profile) return res.status(404).json({ error: `Player #${srNo} not found` });
    return res.json({ stateMeta: buildStateVersionMeta(st), competition: classifyTenTeamCompetition(st, srNo), ...profile });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

router.get("/auction-plan/collective/team/:team", (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return res.status(404).json({ error: `Unknown team. Use one of ${TEAMS.join(", ")}` });
  const mandateId = typeof req.query.mandateId === "string" ? req.query.mandateId : undefined;
  const st = buildState();
  return res.json({
    team,
    stateMeta: buildStateVersionMeta(st),
    candidates: rankFranchiseCandidates(team, st, mandateId),
  });
});

router.post("/auction-plan/collective/team/:team", (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return res.status(404).json({ error: `Unknown team. Use one of ${TEAMS.join(", ")}` });
  const parsed = z.object({
    events: z.array(event).max(300).default([]),
    mandateId: z.string().optional(),
    contingencies: warRoomOptions.shape.contingencies,
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid collective team query" });
  try {
    const st = buildState(parsed.data.events as AuctionEvent[], parsed.data.contingencies);
    return res.json({
      team,
      stateMeta: buildStateVersionMeta(st),
      candidates: rankFranchiseCandidates(team, st, parsed.data.mandateId),
    });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

// The same team plan on a private what-if scenario (Strategy, Price Lab and Franchise tabs read this when one is saved).
router.post("/auction-plan/team/:team", (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return res.status(404).json({ error: `Unknown team. Use one of ${TEAMS.join(", ")}` });
  const p = z.object({ events: z.array(event).max(400), strategy: z.string().optional(), policy: z.string().optional(), plan: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid scenario" });
  try { return res.json(teamBody(team, buildState(p.data.events as AuctionEvent[]), strategyOf(p.data.strategy), policyOf(p.data.policy, undefined), planOf(p.data.plan))); }
  catch (e) { if (e instanceof ScenarioError) return res.status(400).json({ error: e.message }); throw e; }
});
router.get("/auction-plan/team/:team", (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return res.status(404).json({ error: `Unknown team. Use one of ${TEAMS.join(", ")}` });
  return res.json(teamBody(team, buildState(), strategyOf(req.query.strategy), policyOf(req.query.policy, req.query.share), planOf(req.query.plan)));
});

router.get("/auction-plan/sets", (_req, res) => res.json({ sets: setsOverview(buildState()) }));

router.get("/auction-plan/sets/:code", (req, res) => {
  const v = setView(req.params.code.toUpperCase(), buildState());
  return v ? res.json(v) : res.status(404).json({ error: "Unknown set" });
});

const sr = z.number().int().positive();
const event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("sold"), srNo: sr, team: z.enum(TEAMS), priceLakh: z.number().int().positive().max(5000) }),
  z.object({ type: z.literal("unsold"), srNo: sr }),
  z.object({ type: z.literal("withdrawn"), srNo: sr }),
  z.object({ type: z.literal("deferred"), srNo: sr }),
  z.object({ type: z.literal("nominated"), srNos: z.array(sr).max(400) }),
  z.object({ type: z.literal("phase"), phase: z.enum(["regular", "accelerated", "complete"]) }),
]);
const liveBody = z.object({ events: z.array(event).max(400), srNo: sr, bidLakh: z.number().int().positive().max(5000).nullable().optional() });
// Live War Room: one call per franchise for a nominated player, on official + entered events.
router.post("/auction-plan/live-call", (req, res) => {
  const p = liveBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid live call", issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) });
  try {
    const result = liveCalls(p.data.events as AuctionEvent[], p.data.srNo, p.data.bidLakh ?? null);
    const input = assuranceInput(), events = toAssuranceEvents(p.data.events as AuctionEvent[]);
    const calls = result.calls.map(call => {
      const report = Assurance.evaluate(input, call.team, events, {}, p.data.srNo, p.data.bidLakh ?? undefined);
      const decisions = report.departments.flatMap(d => d.recommendations.filter(x => x.id === p.data.srNo).map(x => ({...x, priority:d.priority})));
      const best = decisions.sort((a,b) => a.priority.localeCompare(b.priority) || b.quality-a.quality)[0];
      const decision = best?.action.startsWith("Withdraw") ? "Skip" : best?.action.startsWith("Secure") ? "Attack" : best?.action.startsWith("Wait") ? "Wait" : best ? "Selective bid" : call.call;
      return {...call, call:decision, maxBidLakh:best?.ceilingLakh ?? call.maxBidLakh,
        reason:best ? best.action + ". Frozen Plan " + best.preference + "; " + report.status + ". " + call.reason : call.reason,
        assurance:{summary:report.summary,status:report.status,decision:best??null}};
    });
    return res.json({...result,calls});
  }
  catch (e) { if (e instanceof ScenarioError || e instanceof LiveCallError) return res.status(400).json({ error: e.message }); throw e; }
});

// Strategy Playbook: feasible recruitment strategies per franchise. GET = official state (static copy at
// /data/auction-playbook.json); POST re-plans after entered events, so infeasible strategies drop out.
let pbMemo: { key: string; body: ReturnType<typeof playbook> } | null = null;
router.get("/auction-plan/playbook", (_req, res) => {
  const st = buildState(), key = buildStateVersionMeta(st).stateVersion;
  if (pbMemo?.key !== key) pbMemo = { key, body: playbook() };
  res.json(pbMemo.body);
});
const playbookBody = z.object({ events: z.array(event).max(400), team: z.enum(TEAMS).optional() });
router.post("/auction-plan/playbook", (req, res) => {
  const p = playbookBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid playbook request" });
  try { return res.json(playbook(p.data.events as AuctionEvent[], p.data.team ? [p.data.team] : TEAMS)); }
  catch (e) { if (e instanceof ScenarioError) return res.status(400).json({ error: e.message }); throw e; }
});

// Target ledger: every player's place in every team's ranked lists (the ranking all auction tabs read).
// GET = official state (static copy /data/auction-ledger.json); POST applies Live room events.
let ldMemo: { key: string; body: ReturnType<typeof ledger> } | null = null;
router.get("/auction-plan/ledger", (_req, res) => {
  const key = buildStateVersionMeta(buildState()).stateVersion;
  if (ldMemo?.key !== key) ldMemo = { key, body: ledger() };
  res.json(ldMemo.body);
});
router.post("/auction-plan/ledger", (req, res) => {
  const p = z.object({ events: z.array(event).max(400) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid ledger request" });
  try { return res.json(ledger(p.data.events as AuctionEvent[])); }
  catch (e) { if (e instanceof ScenarioError) return res.status(400).json({ error: e.message }); throw e; }
});

const scenarioBody = z.object({ events: z.array(event).max(300), team: z.enum(TEAMS).optional(), strategy: z.enum(STRATEGIES).optional() });

router.post("/auction-plan/scenario", (req, res) => {
  const p = scenarioBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid scenario", issues: p.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`) });
  let after;
  try { after = buildState(p.data.events as AuctionEvent[]); }
  catch (e) { if (e instanceof ScenarioError) return res.status(400).json({ error: e.message }); throw e; }
  const before = buildState();
  return res.json({
    simulated: true,
    state: stateSummary(after),
    ripple: ripple(before, after),
    // Unsold or deferred players are cheaper later: which franchises list them as an alternative pick.
    opportunities: p.data.events.filter((e) => e.type === "unsold" || e.type === "deferred").slice(0, 20).map((e) => ({ srNo: (e as { srNo: number }).srNo, teams: opportunisticFor(after, (e as { srNo: number }).srNo) })),
    insights: insights(after, p.data.team),
    ...(p.data.team ? teamBody(p.data.team, after, p.data.strategy ?? "balanced") : {}),
  });
});

const orderBody = z.object({
  team: z.enum(TEAMS),
  setOrder: z.array(z.string().max(8)).max(60).optional(),
  early: z.array(sr).max(20).optional(),
  late: z.array(sr).max(20).optional(),
});
router.post("/auction-plan/order", (req, res) => {
  const p = orderBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid order scenario" });
  try { return res.json(orderScenario(p.data)); }
  catch (e) { if (e instanceof ScenarioError) return res.status(400).json({ error: e.message }); throw e; }
});

const warRoomOptions = z.object({
  overrideBoultCap: z.boolean().optional(),
  set4Missed: z.boolean().optional(),
  set6Missed: z.boolean().optional(),
  spinTargetsMissed: z.boolean().optional(),
  regularCutoff: z.number().int().min(1).max(1000).optional(),
  nominationAllowance: z.number().int().min(0).max(20).optional(),
  withCarse: z.boolean().optional(),
  cumminsAvailable: z.boolean().optional(),
  ellisAvailable: z.boolean().optional(),
  malingaAvailable: z.boolean().optional(),
  playerSrNo: z.number().int().min(1).max(1000).optional(),
  contingencies: z.object({
    marshAvailable: z.boolean().optional(),
    marshRefundApproved: z.boolean().optional(),
    marshSlotReleased: z.boolean().optional(),
    millerAvailable: z.boolean().optional(),
    millerRefundApproved: z.boolean().optional(),
    millerSlotReleased: z.boolean().optional(),
    fraserMcGurkAvailable: z.boolean().optional(),
    darylMitchellAvailable: z.boolean().optional(),
    kusalMendisIncluded: z.boolean().optional(),
    livingstoneAvailable: z.boolean().optional(),
    livingstoneRefundApproved: z.boolean().optional(),
    livingstoneSlotReleased: z.boolean().optional(),
    cumminsAvailable: z.boolean().optional(),
    jansenAvailable: z.boolean().optional(),
    rileyMeredithAvailable: z.boolean().optional(),
  }).optional(),
});

function withActiveWithdrawal(team: Team, st: ReturnType<typeof buildState>, wr: ReturnType<typeof buildWarRoomState>, playerSrNo?: number) {
  const targetSr = playerSrNo ?? wr.assuranceReport.departments.find((d) => d.status !== "Filled" && d.topFive.length > 0)?.topFive[0]?.srNo;
  if (!targetSr) return { ...wr, activeWithdrawal: null };
  try {
    const p = ctx().bySr.get(targetSr);
    const bid = p ? Math.max(p.reservePriceLakh, wr.assuranceReport.departments.flatMap((d) => d.topFive).find((x) => x.srNo === targetSr)?.expectedAcquisitionLakh ?? p.reservePriceLakh) : 200;
    return { ...wr, activeWithdrawal: evaluateWithdrawal(team, st, targetSr, bid) };
  } catch {
    return { ...wr, activeWithdrawal: null };
  }
}

router.get("/auction-plan/war-room/:team", (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return res.status(404).json({ error: `Unknown team. Use one of ${TEAMS.join(", ")}` });
  const opts = warRoomOptions.safeParse({
    overrideBoultCap: req.query.overrideBoultCap === "true",
    set4Missed: req.query.set4Missed === "true",
    set6Missed: req.query.set6Missed === "true",
    spinTargetsMissed: req.query.spinTargetsMissed === "true",
    regularCutoff: req.query.regularCutoff ? Number(req.query.regularCutoff) : undefined,
    nominationAllowance: req.query.nominationAllowance ? Number(req.query.nominationAllowance) : undefined,
    withCarse: req.query.withCarse != null ? req.query.withCarse !== "false" : undefined,
    cumminsAvailable: req.query.cumminsAvailable != null ? req.query.cumminsAvailable !== "false" : undefined,
    ellisAvailable: req.query.ellisAvailable != null ? req.query.ellisAvailable !== "false" : undefined,
    malingaAvailable: req.query.malingaAvailable != null ? req.query.malingaAvailable !== "false" : undefined,
    playerSrNo: req.query.playerSrNo ? Number(req.query.playerSrNo) : undefined,
  });
  const parsed = opts.success ? opts.data : {};
  const st = buildState([], parsed.contingencies);
  const wr = buildWarRoomState(team, st, parsed);
  return res.json({ tacticalMasterVersion: getTacticalMasterVersion(), simulated: false, ...withActiveWithdrawal(team, st, wr, parsed.playerSrNo) });
});

const warRoomScenarioBody = z.object({
  team: z.enum(TEAMS),
  events: z.array(event).max(300).default([]),
  options: warRoomOptions.optional(),
});

router.post("/auction-plan/war-room/scenario", (req, res) => {
  const p = warRoomScenarioBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid war-room scenario" });
  try {
    const st = buildState(p.data.events as AuctionEvent[], p.data.options?.contingencies);
    const wr = buildWarRoomState(p.data.team, st, p.data.options ?? {});
    return res.json({ tacticalMasterVersion: getTacticalMasterVersion(), simulated: p.data.events.length > 0, ...withActiveWithdrawal(p.data.team, st, wr, p.data.options?.playerSrNo) });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

const withdrawalBody = z.object({
  team: z.enum(TEAMS),
  srNo: sr,
  currentBidLakh: z.number().int().min(30).max(5000),
  events: z.array(event).max(300).default([]),
  options: warRoomOptions.optional(),
});

router.post("/auction-plan/war-room/withdrawal", (req, res) => {
  const p = withdrawalBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid withdrawal evaluation request" });
  try {
    const st = buildState(p.data.events as AuctionEvent[], p.data.options?.contingencies);
    return res.json({ simulated: p.data.events.length > 0, ...evaluateWithdrawal(p.data.team, st, p.data.srNo, p.data.currentBidLakh, p.data.options ?? {}) });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

const liveAdvisorBody = z.object({
  team: z.enum(TEAMS),
  srNo: sr.optional(),
  currentBidLakh: z.number().int().min(0).max(5000).optional(),
  question: z.string().trim().min(1).max(600),
  events: z.array(event).max(300).default([]),
  options: warRoomOptions.optional(),
});

const opportunityBody = z.object({
  team: z.enum(TEAMS),
  setNo: z.number().int().positive().optional(),
  srNo: sr.optional(),
  events: z.array(event).max(300).default([]),
  options: warRoomOptions.optional(),
});
// Set-by-set buy / wait / pass for one franchise; with srNo, all ten franchises on that player. Loaded one set at a time.
router.post("/auction-plan/opportunities", (req, res) => {
  const p = opportunityBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid opportunities request" });
  try {
    const st = buildState(p.data.events as AuctionEvent[], p.data.options?.contingencies);
    const body = p.data.srNo != null ? { assessments: playerAssessments(st, p.data.srNo) } : franchiseSetOpportunities(p.data.team, st, p.data.setNo);
    return res.json({ ...body, stateMeta: buildStateVersionMeta(st) });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

router.post("/auction-plan/live/advisor", (req, res) => {
  const p = liveAdvisorBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid live advisor request" });
  try {
    const { team, question, events, options } = p.data;
    const st = buildState(events as AuctionEvent[], options?.contingencies);
    const wr = buildWarRoomState(team, st, options ?? {});
    const c = ctx();
    const qLower = question.toLowerCase();

    const matchedPlayer = p.data.srNo != null
      ? c.bySr.get(p.data.srNo)
      : c.players.find((pl) => qLower.includes(pl.displayName.toLowerCase()));

    const targetSr = matchedPlayer?.listSrNo;
    const bidLakh = p.data.currentBidLakh && p.data.currentBidLakh > 0
      ? p.data.currentBidLakh
      : (matchedPlayer?.reservePriceLakh ?? 30);

    const withdrawal = targetSr != null ? evaluateWithdrawal(team, st, targetSr, bidLakh, options ?? {}) : null;
    const priceProfile = targetSr != null ? priceLabCollectiveProfile(st, targetSr) : null;
    const openDepts = wr.assuranceReport.departments.filter((d) => d.status !== "Filled");
    const topCands = rankFranchiseCandidates(team, st).slice(0, 5);

    const crFmt = (lakh: number) => `₹${(lakh / 100).toFixed(2)} Cr`;
    const facts: { label: string; value: string }[] = [
      { label: "Remaining purse", value: crFmt(wr.budget.actualRemainingPurseLakh) },
      { label: "Vacancies", value: `${wr.budget.remainingVacancies} (${wr.budget.remainingOverseasVacancies} OS)` },
      { label: "Open mandates", value: `${openDepts.length} unresolved` },
    ];
    if (matchedPlayer && priceProfile && withdrawal) {
      facts.push(
        { label: "Player", value: `${matchedPlayer.displayName} (${matchedPlayer.setCode}, ${matchedPlayer.overseas ? "OS" : "IND"})` },
        { label: "Market p50 (p10–p90)", value: `${crFmt(priceProfile.centralEstimateLakh)} (${crFmt(priceProfile.expectedRangeLakh[0])}–${crFmt(priceProfile.expectedRangeLakh[1])})` },
        { label: "Walk-away ceiling", value: crFmt(withdrawal.recommendedWithdrawalThresholdLakh) },
        { label: "Recommendation", value: withdrawal.recommendedAction },
      );
    }

    const parts: string[] = [];
    if (matchedPlayer && withdrawal && priceProfile) {
      parts.push(
        `For ${team} on ${matchedPlayer.displayName} at ${crFmt(bidLakh)}: ${withdrawal.recommendedAction} (walk-away ceiling ${crFmt(withdrawal.recommendedWithdrawalThresholdLakh)}, model p50 ${crFmt(priceProfile.centralEstimateLakh)}).`,
      );
      parts.push(withdrawal.explanation);
      const all = playerAssessments(st, matchedPlayer.listSrNo);
      const mine = all.find((a) => a.team === team)!;
      const keen = all.filter((a) => a.team !== team && a.maxBidLakh > 0).map((a) => `${a.team} (${a.action.toLowerCase()})`);
      facts.push({ label: "Set call", value: mine.action });
      parts.push(`Recruitment call: ${mine.action}. ${mine.reason}${keen.length ? ` Also interested: ${keen.join(", ")}.` : ""}`);
      if (qLower.includes("rival") || qLower.includes("compet") || qLower.includes("who")) {
        const rivals = priceProfile.bidders
          .filter((r) => r.team !== team && (r.demandLevel === "active_bidding" || r.demandLevel === "feasible_bidding"))
          .slice(0, 3)
          .map((r) => `${r.team} (${r.demandLevel.replace(/_/g, " ")}, ceiling ${crFmt(r.strategicCeilingLakh)})`);
        parts.push(rivals.length ? `Active rivals: ${rivals.join("; ")}.` : `No strong rival demand detected at current constraints.`);
      }
      if (qLower.includes("alt") || qLower.includes("miss") || qLower.includes("plan b") || qLower.includes("lose")) {
        parts.push(`Fallback route: ${withdrawal.revisedRecruitmentRoute}`);
      }
      if (qLower.includes("why") && qLower.includes("price")) {
        parts.push(`Price drivers: ${priceProfile.principalFactors.slice(0, 3).join("; ") || "demand and set scarcity"}.`);
      }
    } else if (qLower.includes("nominat")) {
      const noms = wr.nominations.flatMap((n) => n.candidates.filter((c2) => c2.requested)).slice(0, 6);
      parts.push(
        noms.length
          ? `Recommended accelerated nominations for ${team} (${noms.length}): ${noms.map((x) => `${x.name} (${x.set}, reserve ${crFmt(x.reserveLakh)})`).join(", ")}.`
          : `No accelerated nominations needed for ${team} at current mandate coverage.`,
      );
    } else if (qLower.includes("left") || qLower.includes("middle") || qLower.includes("opener") || qLower.includes("pace") || qLower.includes("spin") || qLower.includes("keeper") || qLower.includes("finisher") || qLower.includes("indian") || qLower.includes("overseas")) {
      const tags: TacticalTag[] = [];
      if (qLower.includes("left")) tags.push("left_handed");
      if (qLower.includes("middle")) tags.push("middle_order");
      if (qLower.includes("opener")) tags.push("opener");
      if (qLower.includes("finisher")) tags.push("finisher");
      if (qLower.includes("keeper") || qLower.includes("wk")) tags.push("wicketkeeper");
      if (qLower.includes("powerplay") && qLower.includes("pace")) tags.push("powerplay_pace");
      if (qLower.includes("death") && qLower.includes("pace")) tags.push("death_pace");
      if (qLower.includes("spin")) tags.push("spin_all_rounder");
      const nat = qLower.includes("indian") ? "IND" : qLower.includes("overseas") ? "OS" : "ALL";
      const matched = matchTacticalCandidates(st, { team, tags, nationality: nat, availability: "available", matchMode: "any", limit: 5 });
      parts.push(
        matched.length
          ? `Top matching available candidates for ${team}: ${matched.map((m) => `${m.name} (${m.setCode}, est ${crFmt(m.expectedMarketLakh)}, Tactical #${m.approvedTacticalRank ?? "—"})`).join("; ")}.`
          : `No available candidates matched those constraints for ${team}.`,
      );
    } else {
      const deptSummary = openDepts.slice(0, 3).map((d) => `${d.priority} ${d.departmentLabel} (${d.attainability}, alloc ${crFmt(d.currentAllocationLakh)})`).join("; ");
      parts.push(`${team} has ${crFmt(wr.budget.actualRemainingPurseLakh)} across ${wr.budget.remainingVacancies} slots (${wr.budget.remainingOverseasVacancies} OS). Priority open mandates: ${deptSummary || "All primary mandates filled"}.`);
      if (topCands.length) {
        parts.push(`Top dynamic targets right now: ${topCands.map((x) => `${x.name} (${x.setCode}, max ${crFmt(x.strategicCeilingLakh)})`).join(", ")}.`);
      }
    }

    return res.json({
      simulated: events.length > 0,
      team,
      action: withdrawal?.recommendedAction ?? "MONITOR",
      answer: parts.join(" "),
      facts,
      alternatives: topCands.map((x) => ({ srNo: x.srNo, name: x.name, setCode: x.setCode, maxBidLakh: x.strategicCeilingLakh })),
      stateMeta: buildStateVersionMeta(st),
    });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

const mockStepBody = z.object({
  humanTeams: z.array(z.enum(TEAMS)).min(1).max(10),
  srNo: sr,
  currentBidLakh: z.number().int().min(0).max(5000).nullable().optional(),
  currentHolder: z.enum(TEAMS).nullable().optional(),
  seed: z.number().int().optional(),
  events: z.array(event).max(400).default([]),
});

router.post("/auction-plan/mock/step", (req, res) => {
  const p = mockStepBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid mock step request" });
  try {
    return res.json(evaluateAiMockStep({
      humanTeams: p.data.humanTeams,
      events: p.data.events as AuctionEvent[],
      srNo: p.data.srNo,
      currentBidLakh: p.data.currentBidLakh ?? null,
      currentHolder: p.data.currentHolder ?? null,
      seed: p.data.seed,
    }));
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

const mockNomBody = z.object({ humanTeams: z.array(z.enum(TEAMS)).max(10).default([]), events: z.array(event).max(400).default([]) });
router.post("/auction-plan/mock/nominations", (req, res) => {
  const p = mockNomBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid mock nomination request" });
  try {
    return res.json({ regularThroughLot: AUCTION_PROCEDURE.regularThroughLot, nominations: aiMockNominations({ humanTeams: p.data.humanTeams, events: p.data.events as AuctionEvent[] }) });
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

router.get("/auction-plan/pulse-coverage", (_req, res) => {
  const st = buildState([]); // Canonical official state only — never mock/scenario events
  const c = ctx();
  const soldEvents = st.events.filter(e => e.type === "sold");
  const unsoldEvents = st.events.filter(e => e.type === "unsold");
  const totalSpentLakh = soldEvents.reduce((a, e) => a + e.priceLakh, 0);
  const totalRemainingPurseLakh = TEAMS.reduce((a, t) => a + st.teams[t].purse, 0);
  const totalVacancies = TEAMS.reduce((a, t) => a + st.teams[t].slots, 0);

  const franchises = TEAMS.map((t) => {
    const ts = st.teams[t];
    const reqs = c.reqs.get(t) ?? [];
    const fulfilledRoles = reqs.filter((r) => ts.filled[r.mandateId] != null).map((r) => r.role);
    const unresolvedRoles = reqs.filter((r) => ts.filled[r.mandateId] == null).map((r) => `${r.priority} ${r.role}`);
    const spentLakh = ts.bought.reduce((a, b) => a + b.priceLakh, 0);
    return {
      team: t,
      startingPurseLakh: ts.purse + spentLakh,
      spentLakh,
      remainingPurseLakh: ts.purse,
      acquiredCount: ts.bought.length,
      remainingSlots: ts.slots,
      remainingOverseasSlots: ts.overseasSlots,
      fulfilledRoles,
      unresolvedRoles,
    };
  });

  const feed = st.events.filter(e => "srNo" in e).reverse().slice(0, 30).map(e => {
    const p = c.bySr.get(e.srNo);
    return {
      seq: e.seq,
      type: e.type,
      srNo: e.srNo,
      playerName: p?.displayName ?? `#${e.srNo}`,
      setCode: p?.setCode ?? "",
      team: e.type === "sold" ? e.team : null,
      priceLakh: e.type === "sold" ? e.priceLakh : null,
      source: "Official Canonical State",
    };
  });

  const scarceTeams = franchises.filter((f) => f.remainingOverseasSlots === 0 || f.remainingPurseLakh < 500).map((f) => f.team);
  const insights = [
    {
      label: "CricField Analysis · Collective Purse",
      text: `${soldEvents.length} player${soldEvents.length === 1 ? "" : "s"} sold (${(totalSpentLakh / 100).toFixed(2)} Cr total spent). ${(totalRemainingPurseLakh / 100).toFixed(2)} Cr remains across ${totalVacancies} league vacancies.`,
    },
    {
      label: "CricField Analysis · Purse & Slot Constraints",
      text: scarceTeams.length ? `Tightest purse/overseas constraints right now: ${scarceTeams.join(", ")}.` : "All 10 franchises retain active purse and overseas flexibility.",
    },
  ];

  return res.json({
    status: st.auctionCompleted || st.phase === "complete" ? "Complete" : st.phase === "accelerated" ? "Accelerated Round" : soldEvents.length || unsoldEvents.length || st.onBlock || st.auctionStarted ? "Live Regular Window" : "Pre-Auction Ready",
    phase: st.phase,
    lastConfirmedAt: st.lastConfirmedUpdate ?? st.baseline.sourceDate,
    onBlock: st.onBlock,
    sourceStatus: "Official Canonical Ledger",
    totals: {
      sold: soldEvents.length,
      unsold: unsoldEvents.length,
      totalSpentLakh,
      totalRemainingPurseLakh,
      totalVacancies,
    },
    franchises,
    feed,
    insights,
    // Every player whose official state is no longer "not presented", keyed by lot (official list srNo).
    players: (() => {
      const sale = new Map<number, { team: string; priceLakh: number }>();
      for (const e of st.events) if (e.type === "sold") sale.set(e.srNo, { team: e.team, priceLakh: e.priceLakh });
      return [...st.status].filter(([, s]) => s !== "not_presented").map(([srNo, status]) => ({ srNo, status, team: sale.get(srNo)?.team ?? null, priceLakh: sale.get(srNo)?.priceLakh ?? null }));
    })(),
    stateMeta: buildStateVersionMeta(st),
  });
});

// Public Auction Pulse Intelligence: strictly official mode, returns on-block analysis,
// post-sale assessments, 10-franchise next targets, and live market scarcity.
router.get("/auction-plan/pulse-intel", (_req, res) => {
  res.set("Cache-Control", "no-store");
  return res.json(buildPulseIntelligence());
});

// Shared Tactical Recruitment Matching endpoint (used by Live Room, Navigator, Role Matrix, Playbook).
const tacticalMatchBody = z.object({
  mode: z.enum(["official", "scenario"]).default("official"),
  events: z.array(event).max(400).default([]),
  tags: z.array(z.string()).max(20).optional(),
  matchMode: z.enum(["all", "any"]).optional(),
  nationality: z.enum(["IND", "OS", "ASSOC", "ALL"]).optional(),
  capped: z.enum(["Capped", "Uncapped", "ALL"]).optional(),
  minAge: z.number().int().min(14).max(60).optional(),
  maxAge: z.number().int().min(14).max(60).optional(),
  maxBaseLakh: z.number().int().min(0).max(5000).optional(),
  maxExpectedLakh: z.number().int().min(0).max(5000).optional(),
  withinTeamMaxBid: z.boolean().optional(),
  team: z.enum(TEAMS).optional(),
  mandateId: z.string().optional(),
  openMandatesOnly: z.boolean().optional(),
  availability: z.enum(["available", "regular_upcoming", "accelerated", "recall_eligible", "all"]).optional(),
  setNo: z.number().int().min(1).max(100).optional(),
  fitMode: z.enum(["primary", "secondary", "all"]).optional(),
  evidenceQuality: z.enum(["record", "profile", "owner", "all"]).optional(),
  search: z.string().max(80).optional(),
  limit: z.number().int().min(1).max(500).optional(),
  respectFranchiseConstraints: z.boolean().optional(),
});

router.post("/auction-plan/match", (req, res) => {
  const p = tacticalMatchBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid tactical match query" });
  try {
    const engine = createEngineContext(p.data.mode, p.data.events as AuctionEvent[]);
    return res.json(queryTacticalMatches(engine, {
      ...p.data,
      tags: p.data.tags as TacticalTag[] | undefined,
    }));
  } catch (e) {
    if (e instanceof ScenarioError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

// Authenticated official auction event ingestion (writes to canonical official log).
const officialEventBody = z.object({
  eventId: z.string().trim().min(3).max(100),
  eventType: z.enum([
    "AUCTION_STARTED",
    "PLAYER_ON_BLOCK",
    "BID_UPDATED",
    "PLAYER_SOLD",
    "PLAYER_UNSOLD",
    "PLAYER_WITHDRAWN",
    "PLAYER_ADDED",
    "PLAYER_DEFERRED",
    "PLAYER_NOMINATED",
    "PLAYER_RECALLED",
    "ROUND_CHANGED",
    "RESULT_CORRECTED",
    "EVENT_VOIDED",
    "AUCTION_COMPLETED",
  ]),
  targetEventId: z.string().max(140).optional(),
  srNo: sr.optional(),
  srNos: z.array(sr).max(500).optional(),
  team: z.enum(TEAMS).optional(),
  priceLakh: z.number().int().min(0).max(5000).optional(),
  phase: z.enum(["regular", "accelerated", "complete"]).optional(),
  source: z.string().trim().min(1).max(120),
  confirmed: z.boolean().default(true),
  note: z.string().max(300).optional(),
});

// Kept for existing callers: it no longer writes on its own, it goes through the same validated pipeline as
// /auction-plan/ingest/events (operator provenance, validation, durable store).
router.post("/auction-plan/official/event", requireAdmin, async (req, res) => {
  const p = officialEventBody.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid official event" });
  const { source: _source, confirmed: _confirmed, ...raw } = p.data;
  const out = await ingest(raw, { via: "operator", provenance: "observed" });
  if (out.status === "rejected") return res.status(out.reason === "ledger_not_writable" || out.reason === "ledger_unavailable" ? 503 : 409).json({ error: out.reason, result: out });
  const st = buildState([]);
  return res.status(out.status === "accepted" ? 201 : 200).json({ ok: true, result: out, officialHash: st.officialHash, lastConfirmedUpdate: st.lastConfirmedUpdate, stateMeta: buildStateVersionMeta(st) });
});

export default router;
