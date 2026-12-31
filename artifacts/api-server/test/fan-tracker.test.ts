import { test } from "node:test";
import assert from "node:assert/strict";
import { trackerEvents } from "../src/services/auction-ingest/fan-tracker";

const fresh = { status: new Map<number, string>(), onBlock: null };
const lots = { "1": { attempts: [{ res: "sold", ts: 1, bids: [{ t: "CSK", p: 200 }, { t: "MI", p: 225 }] }] }, "2": { attempts: [{ res: "unsold", ts: 2 }] }, "3": { attempts: [{ bids: { a: { t: "DC", p: 100 } } }] }, "1001": { attempts: [{ res: "sold", bids: [{ t: "DC", p: 30 }] }] } };

test("tracker lots become ledger events once", () => {
  const ev = trackerEvents(lots, { pid: 3 }, fresh);
  assert.deepEqual(ev.map((e) => [e.srNo, e.eventType, e.team, e.priceLakh]), [[1, "PLAYER_SOLD", "MI", 225], [2, "PLAYER_UNSOLD", undefined, undefined], [3, "PLAYER_ON_BLOCK", undefined, undefined], [3, "BID_UPDATED", "DC", 100]]);
  const held = { status: new Map([[1, "sold"], [2, "unsold"]]), onBlock: { srNo: 3, currentBidLakh: 100 } };
  assert.deepEqual(trackerEvents(lots, { pid: 3 }, held), []);
  assert.deepEqual(trackerEvents(null, null, fresh), []);
  const late = trackerEvents({ "1001": { attempts: [{ res: "sold", bids: [{ t: "DC", p: 30 }] }] } }, null, fresh, { "1001": { name: "Late Player", os: false } });
  assert.deepEqual(late.map((e) => [e.srNo, e.eventType, e.team, e.priceLakh]), [[1001, "PLAYER_SOLD", "DC", 30]]);
});
