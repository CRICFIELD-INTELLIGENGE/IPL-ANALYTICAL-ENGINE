import { findSegment, segmentTags, usePlayerSegments } from "@/lib/player-segments";

/** Evidence-based role descriptors for a player, or the given fallback when we have no match record. */
export function SegmentText({ names, fallback, className }: { names: (string | null | undefined)[]; fallback: string; className?: string }) {
  const q = usePlayerSegments();
  const s = findSegment(q.data, ...names);
  const tags = s && s.evidence === "matches" ? segmentTags(s) : [];
  return <span className={className} title={s && tags.length ? `IPL ${s.window[0]}–${s.window[1]}, ${s.matches} matches` : undefined}>{tags.length ? tags.join(" · ") : fallback}</span>;
}

/** Chips for the player card header. */
export function SegmentChips({ names, fallback }: { names: (string | null | undefined)[]; fallback?: string | null }) {
  const q = usePlayerSegments();
  const s = findSegment(q.data, ...names);
  const tags = s && s.evidence === "matches" ? segmentTags(s) : fallback ? [fallback] : [];
  return (
    <>
      {tags.map((t) => (
        <span key={t} className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-white/5 border border-white/10 text-white/80"
          title={s ? `From IPL ${s.window[0]}–${s.window[1]} (${s.matches} matches)` : undefined}>{t}</span>
      ))}
    </>
  );
}
