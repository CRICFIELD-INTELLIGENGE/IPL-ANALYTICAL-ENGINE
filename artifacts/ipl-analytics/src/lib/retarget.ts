// Maps an old internal URL to where it lives now, so links point straight at the new page instead of bouncing through a redirect.
// Bare landing pages (/dugout, /squad-hq, /teams) are left alone: the router sends them to the visitor's last team.
import { legacyTeamHref, teamCodeOf } from "@/lib/legacy-team-links";

const STATIC: Record<string, string> = {
  "/feed": "/editorials", "/storylines": "/editorials", "/analyze": "/stats",
  "/retentions": "/pulse", "/auction-strategy": "/pulse", "/auction/live": "/pulse",
};

export function retarget(href: string): string {
  if (!href || !href.startsWith("/")) return href;
  const h = href.indexOf("#"), hash = h < 0 ? "" : href.slice(h), noHash = h < 0 ? href : href.slice(0, h);
  const q = noHash.indexOf("?"), path = (q < 0 ? noHash : noHash.slice(0, q)).replace(/\/+$/, "") || "/", search = q < 0 ? "" : noHash.slice(q);
  const team = (v: string | null) => teamCodeOf(v);

  const rr = path.match(/^\/(?:retention-room|squad-hq)\/([^/]+)$/);
  if (path.startsWith("/retention-room/") && rr) { const c = team(rr[1]); if (c) return `/team/${c}?view=squad${hash}`; }
  if (path === "/feed/squad" || path === "/squad") { const c = team(new URLSearchParams(search).get("team")); if (c) return `/team/${c}?view=squad${hash}`; }
  const t = legacyTeamHref(path, search);
  if (t) return t + hash;
  if (path.startsWith("/feed/ipl-2027")) return "/pulse" + hash;
  const f = path.match(/^\/feed\/([^/]+)$/);
  if (f) return (f[1] === "venues" ? "/venues" : "/editorials") + hash;
  if (STATIC[path]) return STATIC[path] + hash;
  return href;
}
