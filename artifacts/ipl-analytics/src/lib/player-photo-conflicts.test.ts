// Auction pages must not show another cricketer's photo for a namesake lot; every other page keeps the stored photo.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { AUCTION_2027_PHOTO_CONFLICTS, auctionPhotoConflict, normalizePlayerSlug } from "./player-photo-registry";

test("Lalit Yadav (lot 237, Odisha pacer) is flagged; spelling variants resolve the same", () => {
  assert.ok(auctionPhotoConflict("Lalit Yadav"));
  assert.ok(auctionPhotoConflict("  lalit  yadav "));
  assert.equal(auctionPhotoConflict("Virat Kohli"), null);
});

test("every conflict names a real, unique auction-pool player", () => {
  const list = JSON.parse(readFileSync(new URL("../data/auction-2027-official-list.json", import.meta.url), "utf8"));
  const pool = (Array.isArray(list) ? list : list.players) as { name: string }[];
  for (const slug of Object.keys(AUCTION_2027_PHOTO_CONFLICTS)) {
    assert.equal(pool.filter((p) => normalizePlayerSlug(p.name) === slug).length, 1, slug);
  }
});
