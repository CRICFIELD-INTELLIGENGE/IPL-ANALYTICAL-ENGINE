import briefing from "../../data/auction-2027/pre-auction-briefing.json";
import { valuationFor } from "../services/auction-2027/valuation";
import { readLedger } from "../services/retention/ledger";
import { buildOfficialRoom, officialRelease } from "../services/retention/official";
import franchiseIntelligenceJson from "../../data/retention/franchise-intelligence-2027.json";
import tacticalDnaJson from "../../data/retention/tactical-dna-2027.json";
import seasonDnaJson from "../../data/retention/player-season-dna.json";
import digitalTwinJson from "../../data/retention/auction-digital-twin-2027.json";
import impactPlayerJson from "../../data/retention/impact-player-2027.json";
import fs from "node:fs";
import path from "node:path";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin } from "../lib/admin-auth";
import { ingest, ledgerLotUpdates } from "../services/auction-ingest/hub";
import { dossier, getRegistry, queryRegistry, registryBySrNo } from "../services/auction-2027/registry";
import { normName } from "../services/intelligence/identity";
import * as scoutLab from "../services/scout-lab/service";
import { targetsBySr } from "../services/auction-plan/plan";
import { classificationSnapshot } from "../services/auction-2027/classification";
import { franchiseDnaSnapshot } from "../services/auction-2027/franchise-dna";
import { competitionAt, competitionSnapshot } from "../services/auction-2027/competition-index";
import { ScenarioError, type AuctionEvent } from "../services/auction-plan/plan";
import { navigatorSnapshot } from "../services/auction-2027/navigator";

// IPL 2027 desk: an append-only, server-timestamped log of admin updates — official announcements,
// retention decisions, verified purses and auction lots. Pulse, Feed and the retentions list all read it.
//
//   GET  /api/auction-2027          public; announcements, retentions, lots, team spend/purse, last update time
//   POST /api/auction-2027/updates  admin only (x-admin-token), body = one update below
//
// A later update for the same lot replaces the earlier one (corrections), but nothing is ever deleted,
// so the log is the audit trail. Example:
//   curl -X POST $API/api/auction-2027/updates -H "x-admin-token: $ADMIN_API_TOKEN" -H "content-type: application/json" \
//     -d '{"kind":"lot","lot":1,"player":"Player Name","role":"batter","basePriceLakhs":200,"status":"sold","team":"RCB","priceLakhs":1450,"sourceUrl":"https://..."}'

const TEAMS = ["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "PBKS", "GT", "LSG"] as const;
const lakhs = z.number().int().min(0).max(100_000);
const sourceUrl = z.string().url().max(500).refine(value => /^https?:\/\//i.test(value), {
  message: "sourceUrl must be an HTTP(S) source",
});

const updateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("lot"),
    lot: z.number().int().min(1).max(2000),
    player: z.string().trim().min(1).max(80),
    role: z.string().trim().max(30).optional(),
    basePriceLakhs: lakhs.optional(),
    status: z.enum(["registered", "shortlisted", "pending", "on-block", "sold", "unsold", "withdrawn"]),
    team: z.enum(TEAMS).optional(),
    priceLakhs: lakhs.optional(),
    sourceUrl,
  }).strict(),
  // Verified purse available to a team when the auction opens.
  z.object({ kind: z.literal("purse"), team: z.enum(TEAMS), purseLakhs: lakhs, sourceUrl }).strict(),
  // Official news items (breaking strip / bulletin). A source is mandatory: nothing unsourced is published.
  z.object({
    kind: z.literal("announcement"),
    id: z.string().regex(/^[a-z0-9-]{3,60}$/), // re-post the same id to correct an item
    headline: z.string().trim().min(5).max(250),
    team: z.enum(TEAMS).optional(),
    verification: z.enum(["Official Announcement", "Credible Report", "Analyst Prediction", "Rumor", "confirmed", "reported"]),
    sourceUrl,
    publishedOn: z.string().optional(),
    eventDate: z.string().optional(),
    context: z.string().optional(),
  }).strict(),
  z.object({
    kind: z.literal("retention"),
    team: z.enum(TEAMS),
    player: z.string().trim().min(1).max(80),
    decision: z.enum(["retained", "released"]),
    priceLakhs: lakhs.optional(),
    verification: z.enum(["verified", "reported"]).optional(),
    sourceUrl,
  }).strict(),
]).superRefine((u, ctx) => {
  if (u.kind !== "lot") return;
  if (u.status === "sold" && (!u.team || u.priceLakhs == null || u.priceLakhs <= 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "sold lots need team and a positive priceLakhs" });
  }
  if (u.status === "sold" && u.priceLakhs != null && u.basePriceLakhs != null && u.priceLakhs < u.basePriceLakhs) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priceLakhs"], message: "sale price cannot be below base price" });
  }
  if (u.status !== "sold" && u.status !== "on-block" && (u.team != null || u.priceLakhs != null)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "only sold or on-block lots may have a team or price" });
  }
});
type Update = z.infer<typeof updateSchema> & { recordedAt: string };

const logPath = () => process.env["AUCTION_LOG_PATH"] ?? path.resolve(process.cwd(), "data", "auction-2027-updates.json");

function readLog(): Update[] {
  try {
    return JSON.parse(fs.readFileSync(logPath(), "utf8")) as Update[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err; // a corrupt log must not be silently replaced by an empty one
  }
}

/** The log file also holds ledger events (kind "official_event") in file mode; the desk summary only wants desk entries. */
const readDesk = (): Update[] => readLog().filter((u) => ["lot", "purse", "announcement", "retention"].includes(u.kind));

function appendLog(u: Update): void {
  const file = logPath();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify([...readLog(), u], null, 1));
  fs.renameSync(tmp, file); // atomic swap, so a crash mid-write never truncates the log
}

export function summarise(log: Update[]) {
  const lots = new Map<number, Extract<Update, { kind: "lot" }>>();
  const purse = new Map<string, number>();
  const announcements = new Map<string, Extract<Update, { kind: "announcement" }> & { firstRecordedAt: string }>();
  const retentions = new Map<string, Extract<Update, { kind: "retention" }>>();
  for (const u of log) {
    if (u.kind === "lot") lots.set(u.lot, u);
    else if (u.kind === "purse") purse.set(u.team, u.purseLakhs);
    else if (u.kind === "announcement") announcements.set(u.id, { ...u, firstRecordedAt: announcements.get(u.id)?.firstRecordedAt ?? u.recordedAt });
    else retentions.set(`${u.team}|${u.player.toLowerCase()}`, u);
  }
  const current = [...lots.values()].sort((a, b) => a.lot - b.lot);
  const teams = TEAMS.map((team) => {
    const bought = current.filter((l) => l.status === "sold" && l.team === team);
    const spentLakhs = bought.reduce((s, l) => s + (l.priceLakhs ?? 0), 0);
    const startPurseLakhs = purse.get(team) ?? null;
    return {
      team,
      players: bought.length,
      spentLakhs,
      startPurseLakhs,
      remainingLakhs: startPurseLakhs == null ? null : startPurseLakhs - spentLakhs,
    };
  });
  return {
    updatedAt: log.at(-1)?.recordedAt ?? null,
    updates: log.length,
    // Newest first; firstRecordedAt is first publication, recordedAt the latest correction.
    announcements: [...announcements.values()].sort((a, b) => b.firstRecordedAt.localeCompare(a.firstRecordedAt)),
    retentions: [...retentions.values()].sort((a, b) => a.team.localeCompare(b.team) || a.player.localeCompare(b.player)),
    lots: current,
    teams,
  };
}

const briefingAt = "2026-12-15T12:00:00.000Z";
const briefingLotUpdates: Update[] = briefing.withdrawnLots.map(({ lot, name }) => ({
  kind: "lot", lot, player: name, status: "withdrawn", sourceUrl: briefing.sourceUrl, recordedAt: briefingAt,
}));

export function getAuctionDeskSnapshot() {
  return summarise([...briefingLotUpdates, ...readDesk(), ...ledgerLotUpdates()].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)));
}

const router: IRouter = Router();

router.get("/auction-2027", (_req, res) => {
  const baseline: Update[] = [];
  const recordedAt = officialRelease.reviewedAt;
  const ledger = readLedger().entries;
  for (const team of TEAMS) {
    const room = buildOfficialRoom(team, officialRelease, ledger, null);
    for (const p of room.players) {
      if (p.decision !== "retained" && p.decision !== "released") continue;
      if (briefing.retainedWithdrawals.some(item => item.team === team && item.name === p.name)) continue;
      const source = p.sources.find(s => s.official) ?? p.sources[0];
      if (source) {
        baseline.push({
          kind: "retention",
          team,
          player: p.name,
          decision: p.decision,
          verification: p.verification === "verified" ? "verified" : "reported",
          sourceUrl: source.url,
          recordedAt,
        });
      }
    }
    const purse = room.purse;
    if ((purse.status === "verified" || purse.status === "reported") && purse.valueLakh !== null) {
      const claim = purse.claims.find(c => c.source.official && c.valueLakh === purse.valueLakh)
        ?? purse.claims.find(c => c.valueLakh === purse.valueLakh);
      if (claim) {
        baseline.push({ kind: "purse", team, purseLakhs: purse.valueLakh, sourceUrl: claim.source.url, recordedAt });
      }
    }
  }
  baseline.push(...briefingLotUpdates);
  for (const team of TEAMS) {
    const purseLakhs = (briefing.pursesLakh as Partial<Record<typeof team, number>>)[team];
    if (purseLakhs !== undefined) baseline.push({ kind: "purse", team, purseLakhs, sourceUrl: briefing.sourceUrl, recordedAt: briefingAt });
  }
  baseline.push({
    kind: "announcement", id: "dec-15-auction-briefing",
    headline: "IPL 2027 auction briefing confirms revised purses and changes to player availability.",
    context: "Out: Jake Fraser-McGurk, Kusal Mendis, Michael Bracewell, David Wiese, Mitchell Marsh and Marco Jansen. In: Mayank Agarwal, Rahmanullah Gurbaz and Devon Conway.",
    publishedOn: briefing.date, verification: "Credible Report", sourceUrl: briefing.sourceUrl, recordedAt: briefingAt,
  });
  const updates = [...baseline, ...readDesk(), ...ledgerLotUpdates()].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  res.set("cache-control", "no-store").json({ ...summarise(updates), retentionVersion: officialRelease.version, briefing });
});

// ── Official auction registry (282 shortlisted players, recent form, identity review) ──
//   GET /api/auction-2027/registry?q&set&role&country&overseas&capped&coverage&identity&need&minMatches&pressure&sort&page&pageSize
//   GET /api/auction-2027/registry/:listSrNo   full dossier: identity evidence, form windows, match log, pressure, model valuation
const registryQuery = z.object({
  q: z.string().trim().max(60).optional(),
  set: z.string().regex(/^[A-Z0-9]{1,6}$/).optional(),
  role: z.enum(["BAT", "WK", "AR", "BOWL"]).optional(),
  country: z.string().max(40).optional(),
  overseas: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  capped: z.enum(["Capped", "Uncapped", "Associate"]).optional(),
  coverage: z.enum(["current", "partial", "no_records", "identity_review", "unavailable"]).optional(),
  identity: z.enum(["matched", "review", "ambiguous", "unmatched"]).optional(),
  need: z.enum(["batter", "wicketkeeper", "all-rounder", "pace", "spin", "bowler"]).optional(),
  minMatches: z.coerce.number().int().min(0).max(500).optional(),
  pressure: z.enum(["batting", "bowling"]).optional(),
  sort: z.enum(["list", "reserve", "runs", "wickets", "pressure", "recent", "value", "fit", "age", "showcase", "showcaseForm", "youngTalent", "stalwarts"]).optional(),
  roles: z.string().max(400).optional(),
  cohort: z.string().max(200).optional(),
  job: z.enum(["Top order", "Middle order", "Finisher", "New ball", "Middle overs", "Death"]).optional(),
  bowling: z.enum(["pace", "spin"]).optional(),
  batHand: z.enum(["LHB", "RHB"]).optional(),
  bowlArm: z.enum(["left", "right"]).optional(),
  maxExpected: z.coerce.number().int().positive().max(5000).optional(),
  fitTeam: z.enum(["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"]).optional(),
  page: z.coerce.number().int().min(1).max(100).optional(),
  pageSize: z.coerce.number().int().min(1).max(400).optional(),
}).strict();

/** Desk results for list entries: a lot counts only when its number and player name both match the list. */
export function lotStatuses() {
  const out = new Map<number, { status: string; team: string | null; priceLakhs: number | null; sourceUrl: string; conflict?: string }>();
  for (const l of getAuctionDeskSnapshot().lots) {
    const p = registryBySrNo(l.lot);
    if (!p) continue;
    out.set(l.lot, normName(p.displayName) === normName(l.player)
      ? { status: l.status, team: l.team ?? null, priceLakhs: l.priceLakhs ?? null, sourceUrl: l.sourceUrl }
      : { status: "conflict", team: null, priceLakhs: null, sourceUrl: l.sourceUrl, conflict: `Lot ${l.lot} is recorded as ${l.player}, the official list has ${p.displayName}.` });
  }
  return out;
}

router.get("/auction-2027/registry", (req, res) => {
  const parsed = registryQuery.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "invalid_request", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }); return; }
  const result = queryRegistry(parsed.data);
  if (!result) { res.status(503).json({ error: "The official IPL 2027 auction registry has not been built on this server." }); return; }
  const lots = lotStatuses(), targets = targetsBySr();
  res.set("cache-control", "public, max-age=60").json({ ...result, rows: result.rows.map((r) => ({ ...r, auction: lots.get(r.listSrNo) ?? { status: "shortlisted" }, targets: (targets.get(r.listSrNo) ?? []).slice(0, 3) })) });
});

// Recruitment Navigator: every tactical position, franchise-free fits, tiers and timing advice; static copy at /data/auction-navigator.json.
router.get("/auction-2027/navigator", (_req, res) => {
  const snap = navigatorSnapshot();
  if (!snap) { res.status(503).json({ error: "Recruitment navigator has not been built on this server." }); return; }
  res.set("cache-control", "public, max-age=300").json(snap);
});

// Recruitment Competition Index: role, player and set × franchise demand levels; static copy at /data/auction-competition.json.
router.get("/auction-2027/competition", (_req, res) => {
  const snap = competitionSnapshot();
  if (!snap) { res.status(503).json({ error: "Competition index has not been built on this server." }); return; }
  res.set("cache-control", "public, max-age=300").json(snap);
});
// Same index for a private what-if scenario (events kept in the browser): scenario prices and bidder affordability.
const scenarioEvents = z.object({ events: z.array(z.discriminatedUnion("type", [
  z.object({ type: z.literal("sold"), srNo: z.number().int().min(1).max(400), team: z.string().max(5), priceLakh: z.number().int().positive().max(5000) }),
  z.object({ type: z.enum(["unsold", "withdrawn", "deferred"]), srNo: z.number().int().min(1).max(400) }),
])).max(400) });
router.post("/auction-2027/competition", (req, res) => {
  const p = scenarioEvents.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: "Invalid scenario" }); return; }
  try {
    const snap = competitionAt(p.data.events as AuctionEvent[]);
    if (!snap) { res.status(503).json({ error: "Competition index has not been built on this server." }); return; }
    res.json(snap);
  } catch (e) { if (e instanceof ScenarioError) { res.status(400).json({ error: e.message }); return; } throw e; }
});

// Franchise Recruitment DNA + Core Protection: connections per player, bidding history and core cover per franchise; static copy at /data/franchise-dna.json.
router.get("/auction-2027/franchise-dna", (_req, res) => {
  const snap = franchiseDnaSnapshot();
  if (!snap) { res.status(503).json({ error: "Franchise DNA has not been built on this server." }); return; }
  res.setHeader("Cache-Control", "public, max-age=300");
  res.json(snap);
});

// Detailed classification + player × franchise role matrix (all 282); static copy at /data/auction-classification.json.
router.get("/auction-2027/classification", (_req, res) => {
  const snap = classificationSnapshot();
  if (!snap) { res.status(503).json({ error: "Player classification has not been built on this server." }); return; }
  res.set("cache-control", "public, max-age=300").json(snap);
});

router.get("/auction-2027/registry/:listSrNo", (req, res) => {
  const n = Number(req.params.listSrNo);
  const d = Number.isInteger(n) ? dossier(n) : null;
  if (!d) { res.status(getRegistry() ? 404 : 503).json({ error: getRegistry() ? "No player with that list number." : "The official IPL 2027 auction registry has not been built on this server." }); return; }
  const auction = lotStatuses().get(n) ?? { status: "shortlisted" };
  const targets = auction.status === "withdrawn" ? [] : targetsBySr().get(n) ?? [];
  res.set("cache-control", "public, max-age=60").json({ ...d, pricing: valuationFor(d.player), targets, auction });
});

// ── Scout Lab 3.0 (recruitment intelligence over the same registry) ──
//   GET /api/auction-2027/scout/overview?team=      counts, franchise gaps, scarcity, set roadmap, method
//   GET /api/auction-2027/scout/candidates?team=&…  registry filters + identityClass, feasible, minFfi; sort list|ffi|form|pressure|value|reserve|model|recent|ability|price|upside
//   GET /api/auction-2027/scout/player/:n?team=     dossier: FFI for all 10 teams, feasibility, verdict, value, alternatives
//   GET /api/auction-2027/scout/strategy?team=      Plan A/B/C per departed role group
//   GET /api/auction-2027/scout/heatmap             FFI for all 282 × 10 pairs
//   GET /api/auction-2027/scout/report              identity and form-coverage reports
const teamParam = z.object({ team: z.enum(scoutLab.TEAMS).default("CSK") });
const scoutQuery = registryQuery.omit({ sort: true }).extend({
  team: z.enum(scoutLab.TEAMS).default("CSK"),
  sort: z.enum(["list", "ffi", "form", "pressure", "value", "reserve", "model", "recent", "ability", "price", "upside"]).optional(),
  identityClass: z.enum(["verified", "high_confidence", "ambiguous", "unmatched"]).optional(),
  feasible: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  minFfi: z.coerce.number().int().min(0).max(100).optional(),
  pageSize: z.coerce.number().int().min(1).max(300).optional(),
}).strict();
const scoutSend = (res: import("express").Response, body: unknown) => {
  if (!body) { res.status(503).json({ error: "The official IPL 2027 auction registry has not been built on this server." }); return; }
  res.set("cache-control", "public, max-age=60").json(body);
};
const bad = (res: import("express").Response, e: z.ZodError) => res.status(400).json({ error: "invalid_request", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
router.get("/auction-2027/scout/overview", (req, res) => { const q = teamParam.safeParse(req.query); if (!q.success) return void bad(res, q.error); scoutSend(res, scoutLab.overview(q.data.team, lotStatuses())); });
router.get("/auction-2027/scout/candidates", (req, res) => { const q = scoutQuery.safeParse(req.query); if (!q.success) return void bad(res, q.error); const { team, ...rest } = q.data; scoutSend(res, scoutLab.candidates(team, rest, lotStatuses())); });
router.get("/auction-2027/scout/strategy", (req, res) => { const q = teamParam.safeParse(req.query); if (!q.success) return void bad(res, q.error); scoutSend(res, scoutLab.strategy(q.data.team, lotStatuses())); });
router.get("/auction-2027/scout/heatmap", (_req, res) => scoutSend(res, scoutLab.heatmap()));
router.get("/auction-2027/scout/report", (_req, res) => scoutSend(res, scoutLab.report()));
router.get("/auction-2027/scout/player/:listSrNo", (req, res) => {
  const q = teamParam.safeParse(req.query); if (!q.success) return void bad(res, q.error);
  const n = Number(req.params.listSrNo);
  const d = Number.isInteger(n) ? scoutLab.playerDossier(n, q.data.team, lotStatuses()) : null;
  if (!d) { res.status(getRegistry() ? 404 : 503).json({ error: getRegistry() ? "No player with that list number." : "The official IPL 2027 auction registry has not been built on this server." }); return; }
  scoutSend(res, d);
});

router.post("/auction-2027/updates", requireAdmin, async (req, res) => {
  const parsed = updateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_request", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) });
    return;
  }
  if (parsed.data.kind === "lot") {
    if (!getRegistry()) {
      res.status(503).json({ error: "auction_registry_unavailable" });
      return;
    }
    // Lot numbers follow the official list order; a lot must name the player the list has at that number.
    const { lot } = parsed.data;
    const listed = registryBySrNo(lot);
    if (parsed.data.status !== "withdrawn" && briefingLotUpdates.some(row => row.kind === "lot" && row.lot === lot)) {
      res.status(409).json({ error: "lot_withdrawn_in_official_briefing" });
      return;
    }
    if (!listed || normName(listed.displayName) !== normName(parsed.data.player)) {
      res.status(400).json({ error: "invalid_request", issues: [{ path: "player", message: listed ? `Lot ${parsed.data.lot} is ${listed.displayName} on the official list.` : `Lot ${parsed.data.lot} is not on the official list.` }] });
      return;
    }
  }
  if (parsed.data.kind === "lot" && parsed.data.status === "sold") {
    const listed = registryBySrNo(parsed.data.lot);
    if (listed && parsed.data.priceLakhs! < listed.reservePriceLakh) {
      res.status(400).json({ error: "sale_below_official_reserve" });
      return;
    }
  }
  if (parsed.data.kind === "lot") {
    // Auction results share the one validated pipeline; this file only keeps editorial entries (announcements, purses, retentions).
    const map = { sold: "PLAYER_SOLD", unsold: "PLAYER_UNSOLD", withdrawn: "PLAYER_WITHDRAWN", "on-block": "PLAYER_ON_BLOCK" } as const;
    const eventType = map[parsed.data.status as keyof typeof map];
    if (!eventType) return void res.status(400).json({ error: "lot_status_not_an_auction_event" });
    const out = await ingest({ eventId: `desk-${parsed.data.lot}-${parsed.data.status}-${Date.now()}`, eventType, srNo: parsed.data.lot, player: parsed.data.player, team: parsed.data.team, priceLakh: parsed.data.priceLakhs }, { via: "operator", provenance: "observed" });
    if (out.status === "rejected") return void res.status(out.reason === "ledger_not_writable" || out.reason === "ledger_unavailable" ? 503 : 409).json({ error: out.reason });
    return void res.status(201).json({ ...parsed.data, recordedAt: new Date().toISOString(), result: out });
  }
  const update: Update = { ...parsed.data, recordedAt: new Date().toISOString() };
  appendLog(update);
  res.status(201).json(update);
});

router.get("/auction-2027/franchise-intelligence", (req, res) => {
  const teamParam = typeof req.query["team"] === "string" ? req.query["team"].toUpperCase() : null;
  if (teamParam) {
    const teamData = franchiseIntelligenceJson.teams.find((t) => t.team === teamParam);
    if (!teamData) {
      res.status(404).json({ error: "team_not_found" });
      return;
    }
    res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json({
      version: franchiseIntelligenceJson.version,
      season: franchiseIntelligenceJson.season,
      updatedAt: franchiseIntelligenceJson.updatedAt,
      scenarios: franchiseIntelligenceJson.scenarios,
      biddingRivalries: franchiseIntelligenceJson.biddingRivalries.filter((r) => r.teams.includes(teamParam)),
      team: teamData,
    });
    return;
  }
  res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json(franchiseIntelligenceJson);
});

router.get("/auction-2027/tactical-dna", (req, res) => {
  const teamParam = typeof req.query["team"] === "string" ? req.query["team"].toUpperCase() : null;
  if (teamParam) {
    const windows: Record<string, unknown> = {};
    for (const [w, teams] of Object.entries(tacticalDnaJson.windows)) {
      const t = (teams as Record<string, unknown>)[teamParam];
      if (t) windows[w] = t;
    }
    const deployment: Record<string, unknown> = {};
    for (const [w, teams] of Object.entries(tacticalDnaJson.deployment)) {
      const t = (teams as Record<string, unknown>)[teamParam];
      if (t) deployment[w] = t;
    }
    const counterstrategyByWindow: Record<string, unknown> = {};
    const rawByWin = (tacticalDnaJson as Record<string, unknown>).counterstrategyByWindow as Record<string, Record<string, unknown>> | undefined;
    if (rawByWin) {
      for (const [w, teams] of Object.entries(rawByWin)) {
        if (teams?.[teamParam]) counterstrategyByWindow[w] = teams[teamParam];
      }
    }
    res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json({
      version: tacticalDnaJson.version,
      sourceDb: tacticalDnaJson.sourceDb,
      team: teamParam,
      windows,
      deployment,
      departureImpact: (tacticalDnaJson.departureImpact as Record<string, unknown>)[teamParam] ?? [],
      matchTimeline2026: ((tacticalDnaJson as Record<string, unknown>).matchTimeline2026 as Record<string, unknown> | undefined)?.[teamParam] ?? [],
      counterstrategy: ((tacticalDnaJson as Record<string, unknown>).counterstrategy as Record<string, unknown> | undefined)?.[teamParam] ?? null,
      counterstrategyByWindow,
      brainMap: ((tacticalDnaJson as Record<string, unknown>).brainMap as Record<string, unknown> | undefined)?.[teamParam] ?? null,
    });
    return;
  }
  res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json(tacticalDnaJson);
});

router.get("/auction-2027/impact-player", (req, res) => {
  const teamParam = typeof req.query["team"] === "string" ? req.query["team"].toUpperCase() : null;
  if (teamParam) {
    // The rule began in 2023: clamp the requested seasons to 2023–2026; a range wholly before 2023 has no Impact data.
    const to = Math.min(2026, Number(req.query["to"]) || 2026);
    const from = Math.max(2023, Math.min(to, Number(req.query["from"]) || 2023));
    const block = to < 2023 ? null : (impactPlayerJson.byRange as Record<string, { teams: Record<string, unknown>; leagueComparison: unknown }>)[from === to ? `${from}` : `${from}_${to}`];
    res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json({
      version: impactPlayerJson.version,
      source: impactPlayerJson.source,
      team: teamParam,
      range: block ? { from, to } : null,
      iplEvolution: impactPlayerJson.iplEvolution,
      leagueComparison: block?.leagueComparison ?? [],
      teamData: block?.teams[teamParam] ?? null,
    });
    return;
  }
  res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json(impactPlayerJson);
});

router.get("/auction-2027/digital-twin", (_req, res) => {
  res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json(digitalTwinJson);
});

function samePlayer(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (na === nb) return true;
  const pa = na.split(/\s+/);
  const pb = nb.split(/\s+/);
  if (pa.length >= 2 && pb.length >= 2 && pa[pa.length - 1] === pb[pb.length - 1]) {
    return pa[0][0] === pb[0][0];
  }
  return false;
}

router.get("/auction-2027/player-dna", (req, res) => {
  const name = typeof req.query["name"] === "string" ? req.query["name"].trim() : "";
  if (!name) {
    res.status(400).json({ error: "missing_name" });
    return;
  }
  const seasons: Record<string, { team: string; batting: unknown | null; bowling: unknown | null }[]> = {};
  for (const [w, teams] of Object.entries(tacticalDnaJson.deployment)) {
    const entries: { team: string; batting: unknown | null; bowling: unknown | null }[] = [];
    for (const [team, dep] of Object.entries(teams as Record<string, { batters: { name: string }[]; bowlers: { name: string }[] }>)) {
      const bat = dep.batters.find((b) => samePlayer(b.name, name)) ?? null;
      const bowl = dep.bowlers.find((b) => samePlayer(b.name, name)) ?? null;
      if (bat || bowl) entries.push({ team, batting: bat, bowling: bowl });
    }
    seasons[w] = entries;
  }
  const departures: { team: string; impact: unknown }[] = [];
  for (const [team, list] of Object.entries(tacticalDnaJson.departureImpact as Record<string, { player: string }[]>)) {
    const hit = list.find((d) => samePlayer(d.player, name));
    if (hit) departures.push({ team, impact: hit });
  }
  const auctionProfile = digitalTwinJson.pool.find((p) => samePlayer(p.name, name)) ?? null;
  // Every IPL season he played (raw sums; the card adds up the seasons picked). Exact name first, else a unique initials match.
  const histNames = Object.keys(seasonDnaJson.players);
  const exact = histNames.find((n) => n.toLowerCase() === name.toLowerCase());
  const fuzzy = exact ? [] : histNames.filter((n) => samePlayer(n, name));
  const histName = exact ?? (fuzzy.length === 1 ? fuzzy[0] : null);
  const history = histName ? (seasonDnaJson.players as Record<string, unknown[]>)[histName] : [];
  res.set("cache-control", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400").json({
    name,
    sourceDb: tacticalDnaJson.sourceDb,
    seasons,
    departures,
    auctionProfile,
    history,
    historySource: seasonDnaJson.source,
  });
});

export default router;
