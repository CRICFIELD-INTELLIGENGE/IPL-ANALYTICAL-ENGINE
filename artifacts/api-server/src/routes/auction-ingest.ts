import { Router, type IRouter } from "express";
import { z } from "zod";
import { requireAdmin, adminEnabled } from "../lib/admin-auth";
import { ingest, liveFeedView } from "../services/auction-ingest/hub";

// GET  /api/auction-plan/live-feed        public: lot on the block, reported bids, source, provenance and freshness
// POST /api/auction-plan/ingest/events    admin (x-admin-token): operator entry, validated like any feed event
const router: IRouter = Router();

router.get("/auction-plan/live-feed", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ ...liveFeedView(), operatorFallback: adminEnabled() });
});

router.post("/auction-plan/ingest/events", requireAdmin, (req, res) => {
  const body = z.object({ events: z.array(z.unknown()).min(1).max(50) }).safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "invalid_request" });
  const results = body.data.events.map((e) => ingest(e, { via: "operator", provenance: "observed" }));
  const unwritable = results.some((r) => r.reason === "ledger_not_writable");
  res.status(unwritable ? 503 : 200).json({ results, view: liveFeedView() });
});

export default router;
