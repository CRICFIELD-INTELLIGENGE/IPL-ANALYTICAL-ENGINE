// Which filters narrow the stats query. Shared by mobile and desktop so both decide "career view or filtered query"
// the same way: a filter with a non-"all" value always narrows, and a narrowed view never shows career totals.
import type { AnalyticsFilters } from "./store";

/** Values the filter controls use to mean "no restriction" (mobile and desktop spell some differently). */
const ALL_VALUES = new Set([
  "", "all", "All", "All Seasons", "All Teams", "All Opponents", "All Venues", "All Innings", "Innings", "All Phases",
  "All Batters", "All Bowlers", "All Matches", "Standard", "Scoring Area", "All Areas", "All Positions", "overall",
]);

/** Filters the mobile query does not send (no mobile control); they must not narrow the mobile view either. */
const MOBILE_UNSENT = new Set<keyof AnalyticsFilters>([
  "batter", "bowler", "seasonFrom", "seasonTo", "dateFrom", "dateTo", "battingPosition", "matchResult", "bowlStyle", "overRange",
]);

export function activeFilterKeys(filters: AnalyticsFilters, mobile: boolean): (keyof AnalyticsFilters)[] {
  return (Object.keys(filters) as (keyof AnalyticsFilters)[]).filter(
    (k) => !(mobile && MOBILE_UNSENT.has(k)) && !ALL_VALUES.has(String(filters[k] ?? "")),
  );
}
