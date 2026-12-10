import { test } from "node:test";
import assert from "node:assert/strict";
import { dnaWindow, dnaWindowExact, dnaWindowLabel } from "./season-scope";

test("every season preset maps to its own precomputed window", () => {
  assert.equal(dnaWindow({ from: 2026, to: 2026 }), "2026");
  assert.equal(dnaWindow({ from: 2025, to: 2025 }), "2025");
  assert.equal(dnaWindow({ from: 2024, to: 2024 }), "2024");
  assert.equal(dnaWindow({ from: 2024, to: 2026 }), "2024_2026");
  assert.equal(dnaWindow({ from: 2022, to: 2026 }), "2022_2026");
  assert.equal(dnaWindow({ from: 2008, to: 2026 }), "2008_2026");
});

test("a custom range uses the shortest window that covers it, and says so", () => {
  assert.equal(dnaWindow({ from: 2023, to: 2025 }), "2022_2026");
  assert.equal(dnaWindow({ from: 2015, to: 2015 }), "2008_2026");
  assert.equal(dnaWindowExact({ from: 2023, to: 2025 }), false);
  assert.equal(dnaWindowExact({ from: 2025, to: 2025 }), true);
  assert.equal(dnaWindowLabel("2022_2026"), "2022–2026");
});
