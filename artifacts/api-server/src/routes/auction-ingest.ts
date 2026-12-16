import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin, adminEnabled } from "../lib/admin-auth";
import { feedStatus, ingest, ledgerLotUpdates, liveFeedView, pollOnce, providerIds } from "../services/auction-ingest/hub";
import { registerEnvProviders } from "../services/auction-ingest/providers";
import { discoverNews } from "../services/auction-ingest/news-discovery";
import { OFFICIAL_ID, officialReconciliation, registerOfficialProvider } from "../services/auction-ingest/official-ipl";
import { expectedXi } from "../services/auction-plan/expected-xi";
import { isTeam } from "../services/auction-plan/plan";
import { planVsActual } from "../services/auction-plan/plan-vs-actual";
import { FAN_TRACKER_ID, registerFanTrackerProvider } from "../services/auction-ingest/fan-tracker";
import { refreshLedger } from "../services/auction-ingest/store";
import { getRegistry } from "../services/auction-2027/registry";

// The only write path into the official auction ledger (the older admin routes delegate here):
//   GET  /api/auction-plan/live-feed        public, edge-cached 2 s: lot on the block, bids, source, provenance, freshness
//   GET  /api/auction-plan/operator/session admin (x-admin-token): confirms the token and returns the live view
//   POST /api/auction-plan/ingest/events    admin: operator entries, validated exactly like feed events
//   POST /api/auction-plan/ingest/poll      admin: poll configured feeds once (for a cron on serverless hosts)
const router: IRouter = Router();
/** Lots that already have a hammer result in the ledger. */
const liveFeedSettled = () => ledgerLotUpdates().filter((x) => x.status === "sold" || x.status === "unsold").map((x) => x.lot);

// Read-through refresh: no visitor ever calls the upstream site itself. At most one poll per provider interval (15 s) per server
// instance, and every result goes through the same validated, idempotent ledger, so several instances cannot double-count a sale.
let polling: Promise<void> | null = null;
function refreshSources(): Promise<void> {
  registerOfficialProvider();
  registerFanTrackerProvider();
  polling ??= Promise.all([pollOnce(OFFICIAL_ID), pollOnce(FAN_TRACKER_ID)]).then(() => undefined).catch(() => undefined).finally(() => { polling = null; });
  return polling;
}

router.get("/auction-plan/live-feed", async (_req, res) => {
  await refreshLedger();
  await refreshSources();
  await refreshLedger(); // a poll that wrote something already refreshed the cache, so no forced second read
  // Asks the CDN for a 2 s shared copy. Measured on production this is NOT honoured behind the /api rewrite (MISS), so do not rely on it; the 2 s ledger refresh cache is what protects the store.
  res.setHeader("Cache-Control", "public, s-maxage=2, stale-while-revalidate=4");
  res.json({ ...liveFeedView(), officialSource: officialReconciliation(), operatorFallback: adminEnabled() });
});

// Article discovery only (Tier 3). Candidates are suggestions for the operator; nothing here writes to the ledger.
router.get("/auction-plan/news-discovery", async (_req, res) => {
  const out = await discoverNews();
  res.setHeader("Cache-Control", "public, max-age=30");
  res.json({ ...out, label: "Media reports: not official results" });
});

router.get("/auction-plan/operator/session", requireAdmin, async (_req, res) => {
  await refreshLedger(0);
  res.setHeader("Cache-Control", "no-store");
  // The lot list lets the console show names for lot numbers (operator-only, so the public feed stays small).
  const lots = (getRegistry()?.players ?? []).map((p) => ({ srNo: p.listSrNo, name: p.displayName, setCode: p.setCode, reserveLakh: p.reservePriceLakh, overseas: p.overseas }));
  res.json({ ok: true, serverTime: new Date().toISOString(), view: liveFeedView(), lots });
});

// One-click confirmation list: media-reported results not yet in the ledger. Confirming goes through /ingest/events.
router.get("/auction-plan/operator/suggestions", requireAdmin, async (_req, res) => {
  await refreshLedger();
  const { candidates, fetchedAt, errors } = await discoverNews();
  const done = new Set(liveFeedSettled());
  res.setHeader("Cache-Control", "no-store");
  res.json({ suggestions: candidates.filter((c) => !done.has(c.srNo)), fetchedAt, errors, officialSource: officialReconciliation() });
});

router.post("/auction-plan/ingest/events", requireAdmin, async (req, res) => {
  const body = z.object({ events: z.array(z.unknown()).min(1).max(50) }).safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "invalid_request" });
  const results = [];
  for (const e of body.data.events) results.push(await ingest(e, { via: "operator", provenance: "observed" }));
  const down = results.some((r) => r.reason === "ledger_not_writable" || r.reason === "ledger_unavailable");
  res.setHeader("Cache-Control", "no-store");
  res.status(down ? 503 : 200).json({ results, view: liveFeedView() });
});

router.get("/auction-plan/plan-vs-actual", async (_req, res) => {
  await refreshLedger();
  await refreshSources();
  res.setHeader("Cache-Control", "no-store");
  res.json(planVsActual());
});

router.get("/auction-plan/expected-xi/:team", async (req, res) => {
  const team = req.params.team.toUpperCase();
  if (!isTeam(team)) return void res.status(404).json({ error: "team_not_found" });
  await refreshLedger();
  await refreshSources();
  res.setHeader("Cache-Control", "no-store");
  res.json(expectedXi(team));
});

router.post("/auction-plan/ingest/poll", requireAdmin, async (_req, res) => {
  registerEnvProviders();
  registerOfficialProvider();
  registerFanTrackerProvider();
  for (const id of providerIds()) await pollOnce(id);
  res.setHeader("Cache-Control", "no-store");
  res.json({ feed: feedStatus() });
});

export default router;
