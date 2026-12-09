import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { fetchOfficialRoom, formatPurse, roleLabel } from "@/lib/retention-official-api";
import { SegmentText } from "@/components/player/segment-tags";

/** The franchise's 2027 pre-auction squad (retained and traded in), from the same official file as Squad HQ. */
export function Squad2027({ team, accent }: { team: string; accent: string }) {
  const q = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 5 * 60_000, retry: 1 });
  if (q.isLoading) return <p className="text-xs text-white/50">Loading the 2027 squad…</p>;
  const t = q.data;
  if (!t) return <p className="text-xs text-white/50">The 2027 retention list is unavailable right now.</p>;
  const kept = t.players.filter((p) => p.decision === "retained" || p.decision === "traded_in");
  const released = t.players.filter((p) => p.decision === "released" || p.decision === "traded_out");
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-white/70">
        {kept.length} in the pre-auction squad · {released.length} released or traded out · {t.summary.slots} slots to fill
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
        <Link href={`/squad-hq/${team}`} className="underline">Plan the auction in Squad HQ →</Link>
      </p>
    </div>
  );
}
