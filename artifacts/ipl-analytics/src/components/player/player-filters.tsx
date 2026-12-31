// Player filter bar: same look and URL params as the team page (from, to, inn, opp, venue) plus phase.
// Numbers come from /api/player-hub, so every figure is filtered by the real ball-by-ball store.
import { useQuery } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { apiGet } from "@/lib/discovery-api";

export const PLAYER_FILTER_KEYS = ["from", "to", "inn", "phase", "opp", "venue"] as const;
const API_KEY: Record<(typeof PLAYER_FILTER_KEYS)[number], string> = { from: "from", to: "to", inn: "innings", phase: "phase", opp: "opponent", venue: "venue" };

export interface PlayerHubData {
  matches: number; totalMatches: number;
  options: { seasons: number[]; opponents: { short: string; name: string }[]; venues: { key: string; name: string }[] };
  batting: null | { summary: { innings: number; notOuts: number; runs: number; balls: number; avg: number | null; strikeRate: number | null; highest: number; highestNotOut: boolean; fifties: number; hundreds: number; fours: number; sixes: number } };
  bowling: null | { summary: { innings: number; wickets: number; overs: number; economy: number | null; average: number | null; strikeRate: number | null; best: string | null; fourW: number; fiveW: number } };
}

export const filtersActive = (s: URLSearchParams) => PLAYER_FILTER_KEYS.some((k) => s.get(k));

export function usePlayerHub(player: string | undefined, search: URLSearchParams) {
  const qs = PLAYER_FILTER_KEYS.filter((k) => search.get(k)).map((k) => `${API_KEY[k]}=${encodeURIComponent(search.get(k)!)}`).join("&");
  const url = `/api/player-hub?player=${encodeURIComponent(player ?? "")}${qs ? `&${qs}` : ""}`;
  return useQuery({ queryKey: ["player-hub", url], queryFn: () => apiGet<PlayerHubData>(url), enabled: !!player, staleTime: 300_000, placeholderData: (p) => p });
}

export function PlayerFilters({ player, side = false }: { player: string | undefined; side?: boolean }) {
  const search = new URLSearchParams(useSearch());
  const [loc, setLocation] = useLocation();
  const d = usePlayerHub(player, search).data;
  const filtered = filtersActive(search);
  const go = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(search);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    setLocation(`${loc}?${n}`, { replace: true });
  };
  const sel = "h-9 w-full rounded-lg border border-white/5 bg-white/[0.02] px-2 text-[13px] font-bold text-white/80 [color-scheme:dark] focus:border-white/20 focus:outline-none";
  const lab = "text-[9px] font-black uppercase tracking-widest text-white/30";
  const years = d?.options.seasons.map((s) => <option key={s} value={s}>{s}</option>);
  const one = search.get("from") && search.get("from") === search.get("to") ? search.get("from")! : "";
  const ranged = (search.get("from") || search.get("to")) && !one;
  return (
    <div>
      <div className={`team-filters grid gap-x-3 gap-y-2.5 rounded-2xl border border-white/5 bg-white/[0.02] px-3 py-3 ${side ? "grid-cols-2 lg:grid-cols-1" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-7"}`} role="group" aria-label="Filters">
        {side && <p className="col-span-2 text-[10px] font-black uppercase tracking-widest text-white/50 lg:col-span-1">Filters <span className="font-medium normal-case tracking-normal text-white/30">· apply to every tab</span></p>}
        <label className={lab}>Season
          <select className={`${sel} mt-1`} value={one} onChange={(e) => go({ from: e.target.value || null, to: e.target.value || null })}>
            <option value="">{ranged ? "Custom range" : "All seasons"}</option>{years}
          </select>
        </label>
        <div className={side ? "col-span-2 grid grid-cols-2 gap-2 lg:col-span-1" : "contents"}>
        <label className={lab}>Range from<select className={`${sel} mt-1`} value={search.get("from") ?? ""} onChange={(e) => go({ from: e.target.value || null })}><option value="">Any</option>{years}</select></label>
        <label className={lab}>Range to<select className={`${sel} mt-1`} value={search.get("to") ?? ""} onChange={(e) => go({ to: e.target.value || null })}><option value="">Any</option>{years}</select></label>
        </div>
        <label className={lab}>Innings<select className={`${sel} mt-1`} value={search.get("inn") ?? ""} onChange={(e) => go({ inn: e.target.value || null })}><option value="">Both</option><option value="1">Batting first</option><option value="2">Chasing</option></select></label>
        <label className={lab}>Phase<select className={`${sel} mt-1`} value={search.get("phase") ?? ""} onChange={(e) => go({ phase: e.target.value || null })}><option value="">Whole innings</option><option value="powerplay">Powerplay (1–6)</option><option value="middle">Middle (7–15)</option><option value="death">Death (16–20)</option></select></label>
        <label className={lab}>Opposition<select className={`${sel} mt-1`} value={search.get("opp") ?? ""} onChange={(e) => go({ opp: e.target.value || null })}><option value="">Any team</option>{d?.options.opponents.map((o) => <option key={o.short} value={o.short}>{o.name}</option>)}</select></label>
        <label className={lab}>Ground<select className={`${sel} mt-1`} value={search.get("venue") ?? ""} onChange={(e) => go({ venue: e.target.value || null })}><option value="">Any ground</option>{d?.options.venues.map((v) => <option key={v.key} value={v.key}>{v.name}</option>)}</select></label>
      </div>
      <p className="mt-2 text-[10px] font-medium leading-snug text-white/35">
        {d ? `${d.matches} of ${d.totalMatches} matches ${filtered ? "fit your filters" : "in the record"}` : "Loading…"}
        {filtered && <button type="button" onClick={() => go({ from: null, to: null, inn: null, phase: null, opp: null, venue: null })} className="ml-2 text-primary underline">Clear</button>}
        <span className="mt-1 block">Performance, Matchups and Fielding use every filter. Pressure uses the season range. Scouting stays career-wide.</span>
      </p>
    </div>
  );
}
