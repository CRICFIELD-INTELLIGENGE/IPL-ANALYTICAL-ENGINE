import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowUpRight, Flame, Globe, Shield, Target, Trophy, Zap } from "lucide-react";
import type { ScoutPlayerProfileResponse, SeasonLine } from "@/lib/scout-api";

const COMP_LABEL: Record<string, string> = {
  ipl: "IPL",
  t20i: "T20I",
  smat: "SMAT",
  bbl: "BBL",
  sa20: "SA20",
  cpl: "CPL",
  ilt20: "ILT20",
  psl: "PSL",
  mlc: "MLC",
  bpl: "BPL",
  lpl: "LPL",
  blast: "T20 Blast",
  hundred: "Hundred",
};

const compLabel = (code: string) => COMP_LABEL[code.toLowerCase()] ?? code.toUpperCase();

interface AllLeaguesCardProps {
  profile: ScoutPlayerProfileResponse;
  showAsBatter: boolean;
}

export function AllLeaguesCard({ profile, showAsBatter }: AllLeaguesCardProps) {
  const competitions = profile.contextSummary.competitionsPlayed ?? [];
  const [selectedComp, setSelectedComp] = useState<string>("ALL");

  const filteredLines = useMemo<SeasonLine[]>(() => {
    if (selectedComp === "ALL") return profile.seasonLines;
    return profile.seasonLines.filter((l) => l.competition.toLowerCase() === selectedComp.toLowerCase());
  }, [profile.seasonLines, selectedComp]);

  const agg = useMemo(() => {
    let batInns = 0;
    let runs = 0;
    let batBalls = 0;
    let batAvgWeightedSum = 0;
    let batAvgInns = 0;

    let bowlInns = 0;
    let wickets = 0;
    let legalBalls = 0;
    let runsConceded = 0;

    const teams = new Set<string>();
    const seasons = new Set<string>();

    for (const line of filteredLines) {
      if (line.team) teams.add(line.team);
      if (line.season) seasons.add(line.season);
      if (line.bat && (line.bat.innings > 0 || line.bat.balls > 0)) {
        batInns += line.bat.innings;
        runs += line.bat.runs;
        batBalls += line.bat.balls;
        if (line.bat.avg != null && line.bat.innings > 0) {
          batAvgWeightedSum += line.bat.avg * line.bat.innings;
          batAvgInns += line.bat.innings;
        }
      }
      if (line.bowl && (line.bowl.innings > 0 || line.bowl.legal > 0)) {
        bowlInns += line.bowl.innings;
        wickets += line.bowl.wickets;
        legalBalls += line.bowl.legal;
        if (line.bowl.economy != null && line.bowl.legal > 0) {
          runsConceded += (line.bowl.economy * line.bowl.legal) / 6;
        }
      }
    }

    const sr = batBalls > 0 ? (runs / batBalls) * 100 : null;
    const avg = batAvgInns > 0 ? batAvgWeightedSum / batAvgInns : null;
    const econ = legalBalls > 0 ? (runsConceded / legalBalls) * 6 : null;
    const bowlSr = wickets > 0 ? legalBalls / wickets : null;
    const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

    return {
      batInns,
      runs,
      batBalls,
      sr,
      avg,
      bowlInns,
      wickets,
      legalBalls,
      econ,
      bowlSr,
      overs,
      teams: Array.from(teams),
      seasonsCount: seasons.size,
    };
  }, [filteredLines]);

  const useBat = (showAsBatter && agg.batBalls > 0) || (agg.legalBalls === 0 && agg.batBalls > 0);

  return (
    <div className="space-y-2.5">
      {/* League Scope Control */}
      <div className="px-2.5 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 shadow-xs space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[8.5px] font-mono font-bold uppercase tracking-wider text-cyan-300">
            <Globe className="w-3 h-3 shrink-0" />
            {selectedComp === "ALL"
              ? `All T20 Leagues (${competitions.length})`
              : `${compLabel(selectedComp)} (${agg.seasonsCount} ${agg.seasonsCount === 1 ? "season" : "seasons"})`}
          </span>
          <Link
            href={`/pressurelab/player/${encodeURIComponent(profile.player.cricsheet_id)}`}
            className="inline-flex items-center gap-0.5 text-[8px] font-mono font-bold uppercase tracking-wider text-sky-300 hover:text-white"
          >
            <span>Dossier</span>
            <ArrowUpRight className="w-2.5 h-2.5" />
          </Link>
        </div>
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedComp("ALL")}
            className={`px-2 py-0.5 rounded-md text-[8px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
              selectedComp === "ALL"
                ? "bg-cyan-400 text-slate-950 shadow-xs"
                : "bg-white/5 text-white/60 hover:text-white hover:bg-white/10"
            }`}
          >
            All ({competitions.length})
          </button>
          {competitions.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setSelectedComp(c)}
              className={`px-2 py-0.5 rounded-md text-[8px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer shrink-0 ${
                selectedComp.toLowerCase() === c.toLowerCase()
                  ? "bg-cyan-400 text-slate-950 shadow-xs"
                  : "bg-white/5 text-white/60 hover:text-white hover:bg-white/10"
              }`}
            >
              {compLabel(c)}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Stat HUD Cards (2x2 Grid) */}
      <div className="grid grid-cols-2 gap-2.5">
        {useBat ? (
          <>
            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Flame className="w-2.5 h-2.5 text-amber-400" />
                    Runs
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[7px] font-mono font-bold">
                    {selectedComp === "ALL" ? "GLOBAL" : compLabel(selectedComp)}
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-white tracking-tight block">
                  {agg.runs.toLocaleString()}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  {agg.batInns} Inns · {agg.batBalls.toLocaleString()} Balls
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Zap className="w-2.5 h-2.5 text-cyan-400" />
                    Strike Rate
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 text-[7px] font-mono font-bold">
                    {agg.sr != null && agg.sr >= 145 ? "ELITE" : agg.sr != null && agg.sr >= 130 ? "HIGH INTENT" : "TEMPO"}
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-cyan-300 tracking-tight block">
                  {agg.sr != null ? agg.sr.toFixed(1) : "—"}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  Cross-League Rate
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Target className="w-2.5 h-2.5 text-sky-400" />
                    Average
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 text-[7px] font-mono font-bold">
                    T20
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-white/90 tracking-tight block">
                  {agg.avg != null ? agg.avg.toFixed(2) : "—"}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  {agg.seasonsCount} {agg.seasonsCount === 1 ? "Season" : "Seasons"}
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Trophy className="w-2.5 h-2.5 text-amber-400" />
                    Teams
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[7px] font-mono font-bold">
                    {competitions.length} LEAGUES
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-amber-300 tracking-tight block">
                  {agg.teams.length}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate" title={agg.teams.join(", ")}>
                  {agg.teams.slice(0, 3).join(", ") || "—"}
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Flame className="w-2.5 h-2.5 text-emerald-400" />
                    Wickets
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[7px] font-mono font-bold">
                    {selectedComp === "ALL" ? "GLOBAL" : compLabel(selectedComp)}
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-white tracking-tight block">
                  {agg.wickets.toLocaleString()}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  {agg.bowlInns} Inns · {agg.overs} Overs
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Shield className="w-2.5 h-2.5 text-cyan-400" />
                    Economy
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 text-[7px] font-mono font-bold">
                    {agg.econ != null && agg.econ <= 7.5 ? "ELITE" : "CONTROL"}
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-cyan-300 tracking-tight block">
                  {agg.econ != null ? agg.econ.toFixed(2) : "—"}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  Cross-League Econ
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Zap className="w-2.5 h-2.5 text-primary" />
                    Bowl SR
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-primary/10 text-primary border border-primary/20 text-[7px] font-mono font-bold">
                    T20
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-primary tracking-tight block">
                  {agg.bowlSr != null ? agg.bowlSr.toFixed(1) : "—"}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate">
                  Balls / Wicket
                </span>
              </div>
            </div>

            <div className="bg-gradient-to-br from-[#12182c]/90 to-[#070b18]/95 border border-white/10 hover:border-cyan-400/40 rounded-2xl p-3 flex flex-col justify-between transition-all shadow-lg">
              <div>
                <div className="flex items-center justify-between text-[8px] font-black uppercase tracking-widest text-white/40 mb-1">
                  <span className="flex items-center gap-1 text-white/70">
                    <Trophy className="w-2.5 h-2.5 text-amber-400" />
                    Teams
                  </span>
                  <span className="px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[7px] font-mono font-bold">
                    {competitions.length} LEAGUES
                  </span>
                </div>
                <span className="text-2xl xl:text-3xl font-black font-mono text-amber-300 tracking-tight block">
                  {agg.teams.length}
                </span>
              </div>
              <div className="mt-2 pt-1.5 border-t border-white/5">
                <span className="text-[7.5px] font-mono text-white/40 uppercase block truncate" title={agg.teams.join(", ")}>
                  {agg.teams.slice(0, 3).join(", ") || "—"}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
