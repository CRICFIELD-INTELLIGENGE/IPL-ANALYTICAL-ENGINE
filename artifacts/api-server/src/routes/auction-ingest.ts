import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin, adminEnabled } from "../lib/admin-auth";
import { feedStatus, ingest, liveFeedView, pollOnce, providerIds } from "../services/auction-ingest/hub";
import { registerEnvProviders } from "../services/auction-ingest/providers";
import { refreshLedger } from "../services/auction-ingest/store";
import { getRegistry } from "../services/auction-2027/registry";

// The only write path into the official auction ledger (the older admin routes delegate here):
//   GET  /api/auction-plan/live-feed        public, edge-cached 2 s: lot on the block, bids, source, provenance, freshness
//   GET  /api/auction-plan/operator/session admin (x-admin-token): confirms the token and returns the live view
//   POST /api/auction-plan/ingest/events    admin: operator entries, validated exactly like feed events
//   POST /api/auction-plan/ingest/poll      admin: poll configured feeds once (for a cron on serverless hosts)
const router: IRouter = Router();

router.get("/auction-plan/live-feed", async (_req, res) => {
  await refreshLedger();
  // Asks the CDN for a 2 s shared copy. Measured on production this is NOT honoured behind the /api rewrite (MISS), so do not rely on it; the 2 s ledger refresh cache is what protects the store.
  res.setHeader("Cache-Control", "public, s-maxage=2, stale-while-revalidate=4");
  res.json({ ...liveFeedView(), operatorFallback: adminEnabled() });
});

router.get("/auction-plan/operator/session", requireAdmin, async (_req, res) => {
  await refreshLedger(0);
  res.setHeader("Cache-Control", "no-store");
  // The lot list lets the console show names for lot numbers (operator-only, so the public feed stays small).
  const lots = (getRegistry()?.players ?? []).map((p) => ({ srNo: p.listSrNo, name: p.displayName, setCode: p.setCode, reserveLakh: p.reservePriceLakh, overseas: p.overseas }));
  res.json({ ok: true, serverTime: new Date().toISOString(), view: liveFeedView(), lots });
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

router.post("/auction-plan/ingest/poll", requireAdmin, async (_req, res) => {
  registerEnvProviders();
  for (const id of providerIds()) await pollOnce(id);
  res.setHeader("Cache-Control", "no-store");
  res.json({ feed: feedStatus() });
});

export default router;
