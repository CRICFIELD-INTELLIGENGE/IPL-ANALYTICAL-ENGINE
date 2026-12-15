import fs from "node:fs";
import path from "node:path";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { registryPath } from "../services/auction-2027/registry";
import { buildInputs, readObserved, simulate } from "../services/auction-nexus/build";
import { DEFAULT_CONFIG } from "../services/auction-nexus/engine";
import { openGaps } from "../services/auction-plan/plan";
import { AUCTION_AVAILABILITY_OVERRIDES } from "../services/auction-plan/baseline";

// Auction Nexus — precomputed Monte Carlo of the 2027 auction (built by `pnpm nexus:build`).
//   GET /api/auction-nexus            the published snapshot (10,000 runs)
//   GET /api/auction-nexus/simulate   a small fresh run: ?runs=50..500&seed=int (bounded, cached)
const router: IRouter = Router();
let cached: { mtime: number; body: string } | null = null;

router.get("/auction-nexus", (_req, res) => {
  const fp = path.join(path.dirname(registryPath()), "nexus.json");
  if (!fs.existsSync(fp)) return res.status(503).json({ error: "Auction Nexus has not been built yet" });
  const mtime = fs.statSync(fp).mtimeMs;
  if (!cached || cached.mtime !== mtime) {
    // Role gaps come from the curated P0-P2 mandates (same as Auction Strategy), not the frozen league-norm counts.
    const body = JSON.parse(fs.readFileSync(fp, "utf8")) as {
      teams: { team: string; need: Record<string, number> }[];
      players?: { id: number; reserve?: number; sold: number; unsold: number; price?: { p10: number; p50: number; p90: number; mean: number } | null; tier?: string; note?: string }[];
    };
    try { const g = openGaps(); for (const t of body.teams) if (g[t.team as keyof typeof g]) t.need = g[t.team as keyof typeof g]; } catch { /* plan unavailable: keep the snapshot */ }
    if (Array.isArray(body.players)) {
      for (const pl of body.players) {
        const ov = AUCTION_AVAILABILITY_OVERRIDES[pl.id];
        if (!ov) continue;
        if (ov.status === "pulled_out") {
          pl.sold = 0;
          pl.unsold = 1;
          pl.price = null;
          pl.tier = "Withdrawn";
        } else if (ov.factor < 1) {
          const scaleSold = ov.factor <= 0.15 ? 0.15 : 0.7;
          const scalePrice = ov.factor <= 0.15 ? 0.25 : 0.78;
          pl.sold = +Math.min(0.95, pl.sold * scaleSold).toFixed(3);
          pl.unsold = +(1 - pl.sold).toFixed(3);
          if (pl.price) {
            const res = pl.reserve ?? 75;
            const adj = (v: number) => Math.max(res, Math.round(res + (v - res) * scalePrice));
            pl.price = { p10: adj(pl.price.p10), p50: adj(pl.price.p50), p90: adj(pl.price.p90), mean: adj(pl.price.mean) };
          }
          if (ov.factor <= 0.15) pl.tier = "Low demand";
        }
      }
    }
    cached = { mtime, body: JSON.stringify(body) };
  }
  return res.type("json").set("Cache-Control", "public, max-age=300").send(cached.body);
});

const simQuery = z.object({ runs: z.coerce.number().int().min(50).max(500).default(200), seed: z.coerce.number().int().min(0).max(2 ** 31 - 1).default(1) });
const runsCache = new Map<string, unknown>();
router.get("/auction-nexus/simulate", (req, res) => {
  const p = simQuery.safeParse(req.query);
  if (!p.success) return res.status(400).json({ error: "runs must be 50–500 and seed a non-negative integer" });
  const key = `${p.data.runs}:${p.data.seed}`;
  if (!runsCache.has(key)) {
    const { lots, teams } = buildInputs();
    const sim = simulate(lots, teams, { ...DEFAULT_CONFIG, runs: p.data.runs, seed: p.data.seed }, readObserved());
    if (runsCache.size > 50) runsCache.delete(runsCache.keys().next().value!);
    runsCache.set(key, { runs: sim.runs, market: sim.market, teams: sim.teams, players: sim.players.map((x) => ({ id: x.id, sold: x.sold, price: x.price, buyers: x.buyers.slice(0, 2), heat: x.heat })) });
  }
  return res.json({ seed: p.data.seed, ...(runsCache.get(key) as object) });
});

export default router;
