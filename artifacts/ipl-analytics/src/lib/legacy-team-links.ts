// Old team-scoped pages (Dugout, Squad HQ, Teams, Opposition Map, Squad DNA, Tactics) now live inside /team/:code.
// This maps an old URL to its tab there, or returns null when the URL is not about one current team.
import { TEAM_CODE_TO_SLUG, TEAM_REGISTRY, type TeamCode } from "@/lib/team-context";

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "");
const CODES = Object.keys(TEAM_REGISTRY) as TeamCode[];

/** "RCB", "royal-challengers-bengaluru" or "Royal Challengers Bengaluru" -> "RCB"; anything else -> null. */
export function teamCodeOf(value: string | null | undefined): TeamCode | null {
  if (!value) return null;
  const n = norm(value);
  return CODES.find((c) => norm(c) === n || norm(TEAM_REGISTRY[c].name) === n || norm(TEAM_CODE_TO_SLUG[c]) === n) ?? null;
}

const keep = (src: URLSearchParams, out: URLSearchParams, keys: string[]) => keys.forEach((k) => src.get(k) && out.set(k, src.get(k)!));

export function legacyTeamHref(pathname: string, search: string): string | null {
  const q = new URLSearchParams(search);
  const seg = pathname.replace(/\/+$/, "").split("/").filter(Boolean); // e.g. ["squad-hq", "RCB"]
  const out = new URLSearchParams();
  let code: TeamCode | null = null;

  if (seg[0] === "dugout" && seg.length === 2 && seg[1] !== "articles") {
    code = teamCodeOf(seg[1]);
    const tab = (q.get("tab") ?? "").toLowerCase();
    out.set("view", tab === "squad" ? "squad" : tab === "analysis" ? "tactics" : ["history", "memories", "stories"].includes(tab) ? "history" : "overview");
  } else if (seg[0] === "squad-hq" && seg.length === 2) {
    code = teamCodeOf(seg[1]);
    const tactical = ["tactical", "tactics"].includes((q.get("tab") ?? "").toLowerCase());
    out.set("view", tactical ? "tactics" : "squad");
    if (tactical) keep(q, out, ["sec", "match"]);
  } else if (seg[0] === "teams" && seg.length === 2) {
    code = teamCodeOf(seg[1]);
    out.set("view", "overview");
  } else if (seg[0] === "ai-analyst" && (seg[1] === "opposition-map" || seg[1] === "squad-dna") && seg.length === 2) {
    code = teamCodeOf(q.get("team"));
    out.set("view", "ai");
    out.set("ai", seg[1] === "opposition-map" ? "map" : "dna");
    keep(q, out, ["opp", "season"]);
  } else if (seg[0] === "tactics" && seg.length === 1) {
    code = teamCodeOf(q.get("team"));
    out.set("view", "tactics");
    keep(q, out, ["sec", "match"]);
  }
  return code ? `/team/${code}?${out}` : null;
}
