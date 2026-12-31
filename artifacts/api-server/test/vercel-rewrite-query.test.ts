// vercel.json rewrites append ?__warehouseRoute=…&path=…; strict query schemas must not see them.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import app from "../src/app";

async function withServer(handler: http.RequestListener, fn: (base: string) => Promise<void>) {
  const server = http.createServer(handler).listen(0);
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auction-2027/scout/candidates`);
  } finally {
    server.close();
  }
}

test("rewrite params in the URL are stripped; unknown keys still rejected", () =>
  withServer(app, async (base) => {
    assert.equal((await fetch(`${base}?team=CSK&pageSize=5&__warehouseRoute=/x&path=candidates&section=auction-2027`)).status, 200);
    assert.equal((await fetch(`${base}?team=CSK&pageSize=5&bogus=1`)).status, 400);
  }));

test("rewrite params only in a pre-set req.query (as on Vercel) are stripped", () =>
  withServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    Object.defineProperty(req, "query", { value: { ...Object.fromEntries(url.searchParams), __warehouseRoute: "/x", path: "candidates" }, writable: true, configurable: true, enumerable: true });
    app(req as any, res as any);
  }, async (base) => {
    assert.equal((await fetch(`${base}?team=CSK&pageSize=5`)).status, 200);
  }));

test("home, player and team pages' endpoints are on the function allowlist", async () => {
  const { analystMethod } = await import("../src/lib/analytics-routes");
  for (const p of ["/api/wpa/chase", "/api/wpa/leaderboard", "/api/wpa/player", "/api/impact/player", "/api/impact/team", "/api/impact/leaderboard", "/api/player-hub", "/api/team-hub", "/api/ganjoo-ipl", "/api/ipl/matchup-opponents"]) assert.equal(analystMethod(p), "GET", p);
});

test("pages that 404ed on production are on the function allowlist", async () => {
  const { analystMethod } = await import("../src/lib/analytics-routes");
  for (const p of ["/api/tactics/matchup", "/api/dugout/franchise", "/api/dugout/squad", "/api/retention/2027/players/cs:f29185a1"]) assert.equal(analystMethod(p), "GET", p);
});
