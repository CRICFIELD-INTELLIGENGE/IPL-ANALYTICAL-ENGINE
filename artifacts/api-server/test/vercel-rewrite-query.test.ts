// vercel.json rewrites append ?__warehouseRoute=…&path=…; strict query schemas must not see them.
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import app from "../src/app";

test("Vercel rewrite params are stripped before strict query validation", async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address() as AddressInfo;
    const base = `http://127.0.0.1:${port}/api/auction-2027/scout/candidates?team=CSK&pageSize=5`;
    const ok = await fetch(`${base}&__warehouseRoute=/api/auction-2027/scout/candidates&path=candidates`);
    assert.equal(ok.status, 200);
    const bad = await fetch(`${base}&bogus=1`);
    assert.equal(bad.status, 400, "unknown keys are still rejected");
  } finally {
    server.close();
  }
});
