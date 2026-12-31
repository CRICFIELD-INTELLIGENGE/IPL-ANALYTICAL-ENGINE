import { Link } from "wouter";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/discovery-api";
import { withSignings, type Signed } from "@/lib/with-signings";
import { fetchOfficialRoom, formatPurse, roleLabel } from "@/lib/retention-official-api";
import { SegmentText } from "@/components/player/segment-tags";

/** The franchise's current 2027 squad (retained, traded in and bought at the auction), from the same official file as Squad HQ. */
export function Squad2027({ team, accent }: { team: string; accent: string }) {
  const q = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 5 * 60_000, retry: 1 });
  // same merge Squad HQ uses, so this list and the Squad Roster above it hold the same players
  const signed = useQuery({ queryKey: ["auction", "plan-vs-actual"], queryFn: () => apiGet<{ teams: (Signed & { team: string })[] }>("/api/auction-plan/plan-vs-actual"), refetchInterval: 60_000 });
  const mine = signed.data?.teams.find((x) => x.team === team);
  const t = useMemo(() => (q.data && mine?.signings?.length ? withSignings(q.data, mine) : q.data), [q.data, mine]);
  if (q.isLoading) return <p className="text-xs text-white/50">Loading the 2027 squad…</p>;
  if (!t) return <p className="text-xs text-white/50">The 2027 retention list is unavailable right now.</p>;
  const kept = t.players.filter((p) => p.decision === "retained" || p.decision === "traded_in" || p.decision === "bought");
  const released = t.players.filter((p) => p.decision === "released" || p.decision === "traded_out");
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-white/70">
        {kept.length} in the 2027 squad (retained, traded in and auction buys) · {released.length} released or traded out · {t.summary.slots} slots to fill
        {t.summary.overseasSlots != null ? ` (${t.summary.overseasSlots} overseas)` : ""} · purse {formatPurse(t.purse.valueLakh)}
        {t.purse.status !== "verified" ? ` (${t.purse.status})` : ""}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {kept.map((p) => (
          <li key={p.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <div className="flex items-baseline justify-between gap-2">
              <strong className="truncate text-sm text-white">{p.name}{p.overseas ? " ✈" : ""}</strong>
              <span className="shrink-0 font-mono text-[11px]" style={{ color: accent }}>{p.contractLakh != null ? formatPurse(p.contractLakh) : "—"}</span>
            </div>
            <div className="text-[11px] text-white/55">
              <SegmentText names={[p.name]} fallback={roleLabel(p.group)} />
              {p.decision === "traded_in" && p.trade ? ` · traded in from ${p.trade.from}` : ""}
              {p.verification === "reported" ? " · reported" : ""}
            </div>
          </li>
        ))}
      </ul>
      {released.length > 0 && (
        <details className="text-[11px] text-white/55">
          <summary className="cursor-pointer">Released or traded out ({released.length})</summary>
          <p className="mt-1">{released.map((p) => p.name).join(" · ")}</p>
        </details>
      )}
      <p className="text-[10px] text-white/40">
        {t.status === "verified" ? "Decisions verified with primary sources." : "Partly verified; reported entries are marked."}{" "}
        <Link href={`/team/${team}?view=squad`} className="underline">Plan the auction in the Squad tab →</Link>
      </p>
    </div>
  );
}
