// The private what-if scenario: results entered in the Live War Room, kept in this browser. Every auction tab reads the
// same events so plans, the ledger, Competition Index and prices describe one scenario. Official results stay on the server.
import { useSyncExternalStore } from "react";

export type ScenarioEvent = { type: "sold"; srNo: number; team: string; priceLakh: number } | { type: "unsold" | "withdrawn" | "deferred"; srNo: number };
export const SCENARIO_KEY = "cricfield-war-room-events";
const CHANGED = "cf-scenario";
const EMPTY: ScenarioEvent[] = [];
let cache: { raw: string; events: ScenarioEvent[] } = { raw: "[]", events: EMPTY };

export function readScenario(): ScenarioEvent[] {
  let raw = "[]";
  try { raw = localStorage.getItem(SCENARIO_KEY) ?? "[]"; } catch { /* storage blocked: no scenario */ }
  if (raw !== cache.raw) {
    let events: ScenarioEvent[] = EMPTY;
    try { const v = JSON.parse(raw); if (Array.isArray(v)) events = v.filter((e) => e && typeof e.srNo === "number" && ["sold", "unsold", "withdrawn", "deferred"].includes(e.type)); } catch { /* bad JSON: no scenario */ }
    cache = { raw, events };
  }
  return cache.events;
}
/** Save and tell every open tab on this page (the storage event only reaches other windows). */
/** Mock phase/nomination markers may ride along for the Live room; readScenario keeps only player results. */
export function writeScenario(events: readonly (ScenarioEvent | { type: "phase" | "nominated" })[]) {
  try { localStorage.setItem(SCENARIO_KEY, JSON.stringify(events)); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(CHANGED));
}
const subscribe = (cb: () => void) => { window.addEventListener("storage", cb); window.addEventListener(CHANGED, cb); return () => { window.removeEventListener("storage", cb); window.removeEventListener(CHANGED, cb); }; };
export const useScenarioEvents = () => useSyncExternalStore(subscribe, readScenario, () => EMPTY);
