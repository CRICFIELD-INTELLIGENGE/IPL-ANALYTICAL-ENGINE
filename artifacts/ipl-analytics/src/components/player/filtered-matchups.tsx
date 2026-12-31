// Matchups tab header: who this player has faced (or bowled to) most under the shared filter bar.
import { useEffect } from "react";
import { useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { PLAYER_FILTER_KEYS } from "./player-filters";

interface Mu {
  matchups: {
    vsBowlers: { id: number; player: string; type: string; balls: number; runs: number; outs: number; strikeRate: number | null; dotPct: number | null }[];
    vsBatters: { id: number; player: string; balls: number; runs: number; wickets: number; strikeRate: number | null; dotPct: number | null }[];
  };
}
const API_KEY: Record<string, string> = { from: "from", to: "to", inn: "innings", phase: "phase", opp: "opponent", venue: "venue" };
const tile = "rounded-2xl border border-white/5 bg-white/[0.02] p-4";
const f1 = (n: number | null) => (n == null ? "–" : n.toFixed(1));

export function FilteredMatchups({ player, onPick, onNames }: { player: string | undefined; onPick: (name: string) => void; onNames?: (bowlersFaced: string[], battersBowled: string[]) => void }) {
  const search = new URLSearchParams(useSearch());
  const qs = PLAYER_FILTER_KEYS.filter((k) => search.get(k)).map((k) => `${API_KEY[k]}=${encodeURIComponent(search.get(k)!)}`).join("&");
  const url = `/api/player-hub?player=${encodeURIComponent(player ?? "")}${qs ? `&${qs}` : ""}`;
  const q = useQuery({ queryKey: ["player-hub", url], queryFn: () => apiGet<Mu>(url), enabled: !!player, staleTime: 300_000, placeholderData: (p) => p });
  const m = q.data?.matchups;
  // Tells the page who is on top under these filters, so the duel below opens on the same person.
  useEffect(() => { onNames?.(m?.vsBowlers.map((x) => x.player) ?? [], m?.vsBatters.map((x) => x.player) ?? []); }, [m]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null;
  const bat = m.vsBowlers.slice(0, 10), bowl = m.vsBatters.slice(0, 10);
  if (!bat.length && !bowl.length) return null;
  const maxB = Math.max(1, ...bat.map((x) => x.balls)), maxW = Math.max(1, ...bowl.map((x) => x.balls));
  const row = "grid w-full grid-cols-[8.5rem_1fr_11rem] items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[11px] hover:bg-white/5";
  return (
    <div className={`grid gap-4 ${bat.length && bowl.length ? "lg:grid-cols-2" : ""}`}>
      {bat.length > 0 && (
        <div className={tile}>
          <h3 className="text-xs font-black uppercase tracking-wider text-white/80"><span className="mr-2 inline-block h-3 w-1 rounded-sm bg-primary align-middle" />Bowlers faced most</h3>
          <p className="mb-3 mt-0.5 text-[10px] text-white/35">Bar length is balls faced. Red marks the ones who got him out often. Click one to open the duel below.</p>
          {bat.map((x) => (
            <button key={x.id} type="button" onClick={() => onPick(x.player)} className={row} title={x.type}>
              <span className="truncate font-bold text-white/85">{x.player}<span className="ml-1 font-normal text-white/30">{x.type}</span></span>
              <span className="h-2 rounded-full bg-white/5"><span className={`block h-2 rounded-full ${x.outs >= 2 ? "bg-rose-400/70" : "bg-sky-400/60"}`} style={{ width: `${(x.balls / maxB) * 100}%` }} /></span>
              <span className="text-right text-white/50"><b className="text-white">{x.runs}</b> off {x.balls} · SR {f1(x.strikeRate)} · {x.outs} out</span>
            </button>))}
        </div>
      )}
      {bowl.length > 0 && (
        <div className={tile}>
          <h3 className="text-xs font-black uppercase tracking-wider text-white/80"><span className="mr-2 inline-block h-3 w-1 rounded-sm bg-primary align-middle" />Batters bowled to most</h3>
          <p className="mb-3 mt-0.5 text-[10px] text-white/35">Bar length is balls bowled. Green marks the ones he dismissed more than once.</p>
          {bowl.map((x) => (
            <button key={x.id} type="button" onClick={() => onPick(x.player)} className={row}>
              <span className="truncate font-bold text-white/85">{x.player}</span>
              <span className="h-2 rounded-full bg-white/5"><span className={`block h-2 rounded-full ${x.wickets >= 2 ? "bg-emerald-400/70" : "bg-sky-400/60"}`} style={{ width: `${(x.balls / maxW) * 100}%` }} /></span>
              <span className="text-right text-white/50"><b className="text-white">{x.runs}</b> off {x.balls} · SR {f1(x.strikeRate)} · {x.wickets} wkt</span>
            </button>))}
        </div>
      )}
    </div>
  );
}
