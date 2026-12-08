// Player Utilization: every retained player of the franchise, each opening a full dossier
// (roles, batting/bowling splits, matchups, deployment history) for the chosen seasons.
import { useState } from "react";
import { panel, Title } from "../hq-shared";
import type { DnaEntry, DnaFile } from "@/lib/squad-hq-model";
import PlayerDossier from "./player-dossier";
import { readParam, writeParams } from "./evidence";


export default function RetainedDossiers({ team, dna, since, until }: { team: string; dna?: DnaFile; since: number; until: number }) {
  const players = Object.entries(dna?.players ?? {})
    .filter(([, p]) => p.team === team && p.matched)
    .sort(([, a], [, b]) => (b.batBalls ?? 0) + (b.bowlBalls ?? 0) - (a.batBalls ?? 0) - (a.bowlBalls ?? 0));
  const [open, setOpen] = useState<string | null>(() => readParam("player"));
  const pick = (id: string | null) => { setOpen(id); writeParams({ player: id }); };
  const keyOf = (id: string, p: DnaEntry) => (id.startsWith("sq:") ? p.name : id.replace(/^cs:/, ""));
  const sel = players.find(([id, p]) => keyOf(id, p) === open);
  return (
    <section className={panel} aria-label="Player utilization">
      <Title>
        Player utilization · 2027 retained squad
      </Title>
      <p className="mt-1 text-[11px] text-white/55">How each player has been used, where he has done best, and the role he projects into for 2027. Pick a player; the season control at the top sets the years.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {players.map(([id, p]) => {
          const key = keyOf(id, p);
          return (
            <button key={id} type="button" aria-pressed={open === key} onClick={() => pick(open === key ? null : key)}
              className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-bold ${open === key ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#cfdaea] hover:text-white"}`}>
              {p.name}
              <span className="block text-[9px] font-medium text-white/50">{(p.jobs?.main ?? []).join(" · ") || "New to the IPL"}</span>
            </button>
          );
        })}
        {!players.length && <p className="text-xs text-white/55">Loading the retained squad…</p>}
      </div>
      {sel && (
        <div className="mt-4 border-t border-[#1d3456] pt-3">
          <PlayerDossier playerKey={keyOf(sel[0], sel[1])} framed={false} since={since} until={until} profile={sel[1]} />
        </div>
      )}
    </section>
  );
}
