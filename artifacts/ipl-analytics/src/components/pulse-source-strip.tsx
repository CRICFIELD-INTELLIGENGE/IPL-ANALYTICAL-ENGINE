import { useEffect, useState } from "react";
import { useLiveFeed } from "@/lib/live-auction-sync";

const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`;
};
const label = (p: "verified" | "observed" | null | undefined) =>
  p === "verified" ? "Officially verified" : p === "observed" ? "CricField-observed" : "Awaiting confirmation";
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const kind = (t: string) => t.replace(/[_-]+/g, " ").toLowerCase();

/** Compact source-status strip for the live 2027 Pulse view; every value comes from the live-feed payload. */
export function PulseSourceStrip() {
  const { data, dataUpdatedAt, isError } = useLiveFeed(true);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);
  if (!data) return isError ? <div className="text-[11px] text-white/50 px-1">Source status unavailable right now.</div> : null;

  const official = data.feed.providers.find((p) => p.id === "ipl-official");
  const officialState = !official ? "Not connected" : official.delayed ? "Delayed" : "Connected";
  const okAt = official?.lastOkAt ? Date.parse(official.lastOkAt) : dataUpdatedAt || null;
  const age = okAt ? now - okAt : null;
  const stale = !!official?.delayed || age == null || age > 60_000;
  const verified = data.recentEvents.find((e) => e.provenance === "verified" && !e.voided);
  const last = data.lastEvent;
  const unresolved = data.officialSource?.unresolved.length ?? 0;
  const purseGaps = Object.values(data.officialSource?.purseDeltaLakh ?? {}).filter((d) => d !== 0).length;
  const tone = officialState === "Connected" ? "text-emerald-400" : officialState === "Delayed" ? "text-amber-400" : "text-white/60";

  return (
    <div className="rounded-xl border border-white/10 bg-[#081222] px-3 py-2 text-[11px] text-white/70 space-y-1" data-testid="pulse-source-strip" aria-label="Live source status">
      <div className="flex flex-wrap gap-x-4 gap-y-0.5">
        <span>Official IPL source: <b className={tone}>{officialState}</b></span>
        <span>Secondary reporting: <b className="text-white/60">Operator-checked only</b></span>
        <span>
          Last refresh: <b className="text-white">{age == null ? "unknown" : ago(age)}</b>
          {stale && <b className="ml-1.5 text-amber-400">Data may be stale</b>}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-0.5">
        <span>
          Last verified event:{" "}
          <b className="text-white">{verified ? `${kind(verified.type)} at ${clock(verified.at)}` : "None yet"}</b>
          {verified && <span className="ml-1.5 text-emerald-400">{label("verified")}</span>}
        </span>
        {last ? (
          last.eventId !== verified?.eventId && <span>Latest: {kind(last.type)} <span className="text-yellow-400">{label(last.provenance)}</span></span>
        ) : (
          <span>{data.auctionStarted ? "No events recorded yet" : "No auction events yet"}</span>
        )}
      </div>
      {unresolved > 0 && (
        <div className="text-amber-400 font-bold">{unresolved} official result{unresolved === 1 ? "" : "s"} need reconciliation</div>
      )}
      {purseGaps > 0 && (
        <div className="text-amber-400">Official purse differs from confirmed results for {purseGaps} team{purseGaps === 1 ? "" : "s"}</div>
      )}
      <div className="text-white/40">Projections are marked CricField prediction.</div>
    </div>
  );
}
