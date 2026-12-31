import { FALLBACK_ACCENT, paletteForCode, withAlpha } from "@/lib/team-palette";
import React from "react";
import { Link } from "@/components/site-link";
import { TeamLogo } from "@/components/team-logo";
import {
  teamShort,
  venueHref,
  normalizeVenueName,
  playerSlug,
  type MatchSummary,
} from "@/lib/aggregates";
import { MapPin, Trophy, Award, Play, Users, ChevronRight } from "lucide-react";

export interface TeamTheme {
  /** Franchise accent: header band, prices, winner highlight and the button. */
  primary: string;
  /** Soft glow behind the card. */
  glow: string;
}

const THEME_CODES = ["RCB", "CSK", "MI", "KKR", "SRH", "RR", "DC", "PBKS", "GT", "LSG"] as const;

export const TEAM_THEMES: Record<string, TeamTheme> = Object.fromEntries(
  THEME_CODES.map((code) => {
    const accent = paletteForCode(code)?.accent ?? FALLBACK_ACCENT;
    return [code, { primary: accent, glow: withAlpha(accent, 0.35) }];
  }),
);

/** Helper to generate standard URL slug for a team */
const teamSlug = (team?: string | null): string =>
  (team || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export interface FixtureTicketCardProps {
  match: MatchSummary;
}

/** Formats score lines into clean score (runs/wkts) and overs e.g. "155/8" and "(20.0)" */
function parseScore(scoreStr?: string | null): { runsWkts: string | null; overs: string | null } {
  if (!scoreStr) return { runsWkts: null, overs: null };
  const str = scoreStr.trim();
  const m = str.match(/^([0-9]+\/?[0-9]*)\s*(\([0-9.]+\))?$/);
  if (m) {
    return {
      runsWkts: m[1],
      overs: m[2] || null,
    };
  }
  return { runsWkts: str, overs: null };
}

export function FixtureTicketCard({ match }: FixtureTicketCardProps) {
  const homeCode = teamShort(match.team1);
  const awayCode = teamShort(match.team2);
  const winnerCode = match.winner ? teamShort(match.winner) : null;

  // Active theme driven by winner (if completed) or home team
  const activeCode = winnerCode || homeCode;
  const theme = TEAM_THEMES[activeCode] || TEAM_THEMES[homeCode] || TEAM_THEMES.SRH;

  const t1Slug = teamSlug(match.team1);
  const t2Slug = teamSlug(match.team2);
  const canonicalVenue = normalizeVenueName(match.venue);

  const matchDate = new Date(match.date);
  const month = isNaN(matchDate.getTime())
    ? "IPL"
    : matchDate.toLocaleDateString("en-IN", { month: "short" }).toUpperCase();
  const day = isNaN(matchDate.getTime())
    ? `#${match.id}`
    : matchDate.toLocaleDateString("en-IN", { day: "2-digit" });
  const weekday = isNaN(matchDate.getTime())
    ? match.season
    : matchDate.toLocaleDateString("en-IN", { weekday: "short" }).toUpperCase();

  const isT1Winner = !!match.winner && (match.winner === match.team1 || match.winner.includes(match.team1));
  const isT2Winner = !!match.winner && (match.winner === match.team2 || match.winner.includes(match.team2));

  const t1Theme = TEAM_THEMES[homeCode] || theme;
  const t2Theme = TEAM_THEMES[awayCode] || theme;

  const t1ScoreParsed = parseScore(match.team1Score);
  const t2ScoreParsed = parseScore(match.team2Score);

  // Winner metadata for Right section (as specified by UI/UX requirements)
  const winnerFullName = isT1Winner
    ? match.team1
    : isT2Winner
    ? match.team2
    : match.winner || (match.margin === "tie" ? "Match Tied" : match.team2);

  const winnerDisplayCode = isT1Winner
    ? homeCode
    : isT2Winner
    ? awayCode
    : match.winner
    ? teamShort(match.winner)
    : awayCode;

  const winnerSlug = teamSlug(winnerFullName);
  const winnerTheme = TEAM_THEMES[winnerDisplayCode] || theme;

  const winningScoreParsed = isT1Winner
    ? t1ScoreParsed
    : isT2Winner
    ? t2ScoreParsed
    : null;

  return (
    <div className="relative w-full max-w-4xl mx-auto my-2 group">
      {/* Outer franchise ambient glow ring */}
      <div
        className="absolute -inset-1 rounded-3xl blur-xl opacity-20 pointer-events-none transition-opacity duration-300 group-hover:opacity-35"
        style={{ backgroundColor: theme.primary }}
      />

      {/*
        Mobile Compact Ticket Card (<768px): dense scoreboard + single action row
      */}
      <div
        className="md:hidden relative w-full rounded-2xl bg-white dark:bg-[#090d16] border border-slate-200 dark:border-white/10 backdrop-blur-xl shadow-md dark:shadow-2xl p-3 flex flex-col gap-2.5"
        style={{
          boxShadow: `0 6px 24px -8px rgba(0,0,0,0.12), 0 0 16px -6px ${theme.glow}`,
        }}
      >
        {/* Top Meta Strip: Date/Time + Venue */}
        <div className="flex items-center justify-between gap-2 min-w-0 text-[10px] font-mono">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-black text-slate-900 dark:text-white uppercase tracking-wide">
              {month} {day}
            </span>
            <span className="text-slate-400 dark:text-slate-500">· {weekday}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)] ml-0.5" />
            <span className="text-slate-500 dark:text-slate-400 font-semibold">19:30</span>
          </div>

          <Link
            href={venueHref(match.venue)}
            className="flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors min-w-0"
            title={`View Venue Profile: ${canonicalVenue}`}
          >
            <MapPin className="w-2.5 h-2.5 shrink-0 text-slate-400 dark:text-slate-500" />
            <span className="truncate font-medium">{canonicalVenue}</span>
          </Link>
        </div>

        {/* Scoreboard Row: Team 1 vs Team 2 */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-2 border-y border-slate-200 dark:border-white/10">
          {/* Team 1 */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/teams/${t1Slug}`}
              className={`w-9 h-9 rounded-xl flex items-center justify-center p-1 shrink-0 transition-transform active:scale-95 ${
                isT1Winner
                  ? "border-2 bg-slate-100 dark:bg-slate-900/80 shadow-sm"
                  : "border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0d1424]/80"
              }`}
              style={
                isT1Winner
                  ? { borderColor: t1Theme.primary, boxShadow: `0 0 12px ${t1Theme.glow}` }
                  : undefined
              }
              title={match.team1}
            >
              <TeamLogo team={match.team1} size="w-7 h-7" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Link
                  href={`/teams/${t1Slug}`}
                  className={`font-mono text-xs font-black uppercase tracking-tight leading-none ${
                    isT1Winner ? "" : "text-slate-900 dark:text-white"
                  }`}
                  style={isT1Winner ? { color: t1Theme.primary } : undefined}
                >
                  {homeCode}
                </Link>
                {isT1Winner && (
                  <span className="font-mono text-[8px] font-black uppercase px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 leading-none">
                    WIN
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1 mt-1 whitespace-nowrap">
                {t1ScoreParsed.runsWkts ? (
                  <>
                    <span className="font-mono text-sm font-black text-cyan-600 dark:text-cyan-400 tabular-nums leading-none">
                      {t1ScoreParsed.runsWkts}
                    </span>
                    {t1ScoreParsed.overs && (
                      <span className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-none">
                        {t1ScoreParsed.overs}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="font-mono text-[9.5px] text-slate-500 font-semibold uppercase">
                    Upcoming
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* VS */}
          <span className="text-[9px] font-mono font-bold text-slate-400 uppercase px-1">
            VS
          </span>

          {/* Team 2 */}
          <div className="flex items-center justify-end gap-2 min-w-0 text-right">
            <div className="min-w-0">
              <div className="flex items-center justify-end gap-1">
                {isT2Winner && (
                  <span className="font-mono text-[8px] font-black uppercase px-1 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 leading-none">
                    WIN
                  </span>
                )}
                <Link
                  href={`/teams/${t2Slug}`}
                  className={`font-mono text-xs font-black uppercase tracking-tight leading-none ${
                    isT2Winner ? "" : "text-slate-900 dark:text-white"
                  }`}
                  style={isT2Winner ? { color: t2Theme.primary } : undefined}
                >
                  {awayCode}
                </Link>
              </div>
              <div className="flex items-baseline justify-end gap-1 mt-1 whitespace-nowrap">
                {t2ScoreParsed.runsWkts ? (
                  <>
                    <span className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-none">
                      {t2ScoreParsed.runsWkts}
                    </span>
                    {t2ScoreParsed.overs && (
                      <span className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400 tabular-nums leading-none">
                        {t2ScoreParsed.overs}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="font-mono text-[9.5px] text-slate-500 font-semibold uppercase">
                    Upcoming
                  </span>
                )}
              </div>
            </div>
            <Link
              href={`/teams/${t2Slug}`}
              className={`w-9 h-9 rounded-xl flex items-center justify-center p-1 shrink-0 transition-transform active:scale-95 ${
                isT2Winner
                  ? "border-2 bg-slate-100 dark:bg-slate-900/80 shadow-sm"
                  : "border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0d1424]/80"
              }`}
              style={
                isT2Winner
                  ? { borderColor: t2Theme.primary, boxShadow: `0 0 12px ${t2Theme.glow}` }
                  : undefined
              }
              title={match.team2}
            >
              <TeamLogo team={match.team2} size="w-7 h-7" />
            </Link>
          </div>
        </div>

        {/* Result + POTM compact bar */}
        <div className="flex items-center justify-between gap-2 min-w-0 text-[10px]">
          <div className="flex items-center gap-1 min-w-0 font-black uppercase tracking-tight">
            <Trophy className="w-3 h-3 shrink-0" style={{ color: theme.primary }} />
            {match.winner ? (
              <span className="truncate">
                <span style={{ color: theme.primary }}>{winnerCode}</span>{" "}
                <span className="text-slate-800 dark:text-white">WON BY {match.margin}</span>
              </span>
            ) : match.margin === "tie" ? (
              <span className="text-amber-500 dark:text-amber-400 truncate">MATCH TIED</span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400 font-mono truncate">
                {match.margin || "SCHEDULED"}
              </span>
            )}
          </div>

          {match.mom && (
            <Link
              href={`/players/${playerSlug(match.mom)}`}
              className="flex items-center gap-1 font-mono text-[10px] text-cyan-600 dark:text-cyan-400 font-bold shrink-0 max-w-[44%] truncate"
              title={`POTM: ${match.mom}`}
            >
              <Award className="w-3 h-3 shrink-0" />
              <span className="truncate">{match.mom}</span>
            </Link>
          )}
        </div>

        {/* Single-Line Action Bar */}
        <div className="grid grid-cols-[1.35fr_1fr_1fr] gap-1.5 w-full">
          <Link
            href={`/match/${match.id}`}
            style={{ backgroundColor: winnerTheme.primary, color: "#FFFFFF" }}
            className="h-8 px-2 rounded-lg text-[10px] font-mono font-black uppercase tracking-wide shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-1 forced-white whitespace-nowrap"
          >
            <Play className="w-2.5 h-2.5 fill-current shrink-0" />
            <span>{match.winner || match.margin ? "Match Center" : "Preview"}</span>
          </Link>
          <Link
            href={`/match/${match.id}?tab=scorecard`}
            className="h-8 px-2 rounded-lg text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 transition-all active:scale-[0.98] flex items-center justify-center gap-0.5 whitespace-nowrap"
          >
            <span>Scorecard</span>
            <ChevronRight className="w-2.5 h-2.5 text-slate-400 shrink-0" />
          </Link>
          <Link
            href={`/match/${match.id}?tab=squads`}
            className="h-8 px-2 rounded-lg text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 transition-all active:scale-[0.98] flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Users className="w-2.5 h-2.5 text-slate-400 shrink-0" />
            <span>Squads</span>
          </Link>
        </div>
      </div>

      {/* 
        Desktop Ticket Shell with Perforated Fish-Tail Cutout Notches (>=768px)
      */}
      <div
        className="hidden md:grid relative w-full rounded-2xl bg-white dark:bg-[#090d16] border border-slate-200 dark:border-white/10 backdrop-blur-xl shadow-md dark:shadow-2xl p-4 sm:p-5 grid-cols-[minmax(0,1.15fr)_minmax(0,1.5fr)_minmax(0,1.25fr)] gap-0 items-center transition-all duration-300 hover:border-slate-300 dark:hover:border-white/20"
        style={{
          boxShadow: `0 8px 32px -8px rgba(0,0,0,0.12), 0 0 20px -6px ${theme.glow}`,
        }}
      >
        {/* ─── TICKET PERFORATION FISH/NOTCH CUTOUTS (Desktop & Mobile) ─── */}
        {/* Notch at Divider 1 (Top & Bottom) */}
        <div className="hidden md:block absolute top-0 left-[30.5%] -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-50 dark:bg-[#050816] border-b border-slate-200 dark:border-white/15 z-20 pointer-events-none" />
        <div className="hidden md:block absolute bottom-0 left-[30.5%] -translate-x-1/2 translate-y-1/2 w-5 h-5 rounded-full bg-slate-50 dark:bg-[#050816] border-t border-slate-200 dark:border-white/15 z-20 pointer-events-none" />

        {/* Notch at Divider 2 (Top & Bottom) */}
        <div className="hidden md:block absolute top-0 left-[70.5%] -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-50 dark:bg-[#050816] border-b border-slate-200 dark:border-white/15 z-20 pointer-events-none" />
        <div className="hidden md:block absolute bottom-0 left-[70.5%] -translate-x-1/2 translate-y-1/2 w-5 h-5 rounded-full bg-slate-50 dark:bg-[#050816] border-t border-slate-200 dark:border-white/15 z-20 pointer-events-none" />

        {/* Left & Right Edge Ticket Crimp/Fish-tails */}
        <div className="hidden md:block absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-7 rounded-r-full bg-slate-50 dark:bg-[#050816] border-r border-y border-slate-200 dark:border-white/15 z-20 pointer-events-none" />
        <div className="hidden md:block absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-4 h-7 rounded-l-full bg-slate-50 dark:bg-[#050816] border-l border-y border-slate-200 dark:border-white/15 z-20 pointer-events-none" />

        {/* ═══════════════════════════════════════════════════════════
            LEFT SECTION: Month, Date, Day, Team 1, Score, Overs, Match #
            ═══════════════════════════════════════════════════════════ */}
        <div className="flex flex-col items-start justify-center min-w-0 pr-0 md:pr-4 md:border-r border-slate-200 dark:border-white/10 relative">
          {/* Month */}
          <span className="font-mono text-[11px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-bold leading-tight">
            {month}
          </span>

          {/* Large Day Number & Weekday */}
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight leading-none tabular-nums">
              {day}
            </span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              {weekday}
            </span>
          </div>

          {/* Team 1 Full Name - Never truncated */}
          <Link
            href={`/teams/${t1Slug}`}
            className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 mt-2 line-clamp-2 max-w-full hover:text-primary transition-colors leading-tight"
            title={`View ${match.team1} profile`}
          >
            {match.team1}
          </Link>

          {/* Team 1 Score & Overs */}
          <div className="flex items-baseline gap-1.5 mt-1 flex-wrap min-w-0">
            {t1ScoreParsed.runsWkts ? (
              <>
                <span className="font-mono text-lg sm:text-xl font-black text-cyan-600 dark:text-cyan-400 tabular-nums leading-none tracking-tight">
                  {t1ScoreParsed.runsWkts}
                </span>
                {t1ScoreParsed.overs && (
                  <span className="font-mono text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-none tabular-nums">
                    {t1ScoreParsed.overs}
                  </span>
                )}
              </>
            ) : (
              <span className="font-mono text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                Upcoming
              </span>
            )}
          </div>

          {/* Time & Live Status */}
          <div className="flex items-center gap-2 mt-2.5 flex-wrap">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse shrink-0" />
              <span className="tabular-nums font-semibold">07:30 PM IST</span>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            CENTER SECTION: Team 1 Abbr, Logo, VS, Logo, Team 2 Abbr, Result
            ═══════════════════════════════════════════════════════════ */}
        <div className="flex flex-col items-center justify-center min-w-0 px-0 md:px-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-white/10 md:border-r relative">
          {/* Matchup Clash Tiles */}
          <div className="flex items-center justify-center gap-3 sm:gap-4 w-full">
            {/* Team 1 Abbreviation & Logo */}
            <div className="flex flex-col items-center min-w-0">
              <span
                className={`font-mono text-xs sm:text-sm font-black tracking-wider uppercase mb-1.5 ${
                  isT1Winner ? "" : "text-slate-900 dark:text-white"
                }`}
                style={isT1Winner ? { color: t1Theme.primary } : undefined}
              >
                {homeCode}
              </span>
              <Link
                href={`/teams/${t1Slug}`}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center p-1.5 transition-all duration-300 hover:scale-105 shrink-0 ${
                  isT1Winner
                    ? "border-2 bg-slate-100 dark:bg-slate-900/80 shadow-md"
                    : "border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0d1424]/80 shadow-sm"
                }`}
                style={
                  isT1Winner
                    ? {
                        borderColor: t1Theme.primary,
                        boxShadow: `0 0 16px ${t1Theme.glow}`,
                      }
                    : undefined
                }
                title={match.team1}
              >
                <TeamLogo team={match.team1} size="w-10 h-10 sm:w-11 sm:h-11" />
              </Link>
            </div>

            {/* Symmetrical VS Divider */}
            <div className="flex flex-col items-center justify-center px-1 shrink-0 mt-5">
              <span className="text-[10px] font-mono font-bold text-slate-400 tracking-widest uppercase">
                VS
              </span>
              <div className="w-5 h-[1px] bg-slate-300 dark:bg-slate-700/80 mt-1" />
            </div>

            {/* Team 2 Abbreviation & Logo */}
            <div className="flex flex-col items-center min-w-0">
              <span
                className={`font-mono text-xs sm:text-sm font-black tracking-wider uppercase mb-1.5 ${
                  isT2Winner ? "" : "text-slate-900 dark:text-white"
                }`}
                style={isT2Winner ? { color: t2Theme.primary } : undefined}
              >
                {awayCode}
              </span>
              <Link
                href={`/teams/${t2Slug}`}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center p-1.5 transition-all duration-300 hover:scale-105 shrink-0 ${
                  isT2Winner
                    ? "border-2 bg-slate-100 dark:bg-slate-900/80 shadow-md"
                    : "border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0d1424]/80 shadow-sm"
                }`}
                style={
                  isT2Winner
                    ? {
                        borderColor: t2Theme.primary,
                        boxShadow: `0 0 16px ${t2Theme.glow}`,
                      }
                    : undefined
                }
                title={match.team2}
              >
                <TeamLogo team={match.team2} size="w-10 h-10 sm:w-11 sm:h-11" />
              </Link>
            </div>
          </div>

          {/* Outcome / Result Banner */}
          <div className="w-full mt-3 pt-2.5 border-t border-slate-200 dark:border-white/10 flex flex-col items-center gap-1.5">
            {match.winner || match.margin ? (
              <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-tight text-center max-w-full">
                <Trophy
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: theme.primary }}
                />
                <span className="leading-tight">
                  {match.winner ? (
                    <>
                      <span style={{ color: theme.primary }}>{winnerCode}</span>{" "}
                      <span className="text-slate-800 dark:text-white">WON BY {match.margin}</span>
                    </>
                  ) : match.margin === "tie" ? (
                    <span className="text-amber-500 dark:text-amber-400">MATCH TIED · SUPER OVER</span>
                  ) : (
                    <span className="text-slate-600 dark:text-slate-300">{match.margin}</span>
                  )}
                </span>
              </div>
            ) : (
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                SCHEDULED MATCH
              </div>
            )}

            {/* POTM */}
            {match.mom ? (
              <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300 max-w-full">
                <Award className="w-3 h-3 text-cyan-500 dark:text-cyan-400 shrink-0" />
                <span className="text-slate-500 dark:text-slate-400 font-medium">POTM:</span>
                <Link
                  href={`/players/${playerSlug(match.mom)}`}
                  className="font-bold text-cyan-600 dark:text-cyan-400 hover:text-cyan-500 dark:hover:text-cyan-300 hover:underline transition-colors truncate"
                  title={`View ${match.mom} profile`}
                >
                  {match.mom}
                </Link>
              </div>
            ) : null}

            {/* Venue */}
            <Link
              href={venueHref(match.venue)}
              className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors max-w-full group/vlink text-center"
              title={`View Venue Profile: ${canonicalVenue}`}
            >
              <MapPin className="w-3 h-3 text-slate-400 dark:text-slate-500 group-hover/vlink:text-cyan-500 dark:group-hover/vlink:text-cyan-400 transition-colors shrink-0" />
              <span className="truncate font-medium">{canonicalVenue}</span>
            </Link>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            RIGHT SECTION: Winning Team Abbr, Full Name, Winning Score, Match Center Button
            ═══════════════════════════════════════════════════════════ */}
        <div className="flex flex-col items-start justify-center min-w-0 pl-0 md:pl-4 pt-3 md:pt-0 border-t md:border-t-0 border-slate-200 dark:border-white/10 relative">
          {/* Winner Abbreviation */}
          <div className="flex items-center gap-2">
            <Link
              href={`/teams/${winnerSlug}`}
              className="font-mono text-xl sm:text-2xl font-black uppercase tracking-tight leading-none hover:opacity-90 transition-opacity"
              style={{ color: winnerTheme.primary }}
              title={`View ${winnerFullName} profile`}
            >
              {winnerDisplayCode}
            </Link>
            {match.winner && (
              <span className="font-mono text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                WINNER
              </span>
            )}
          </div>

          {/* Full Team Name - No truncate, clean wrapping */}
          <Link
            href={`/teams/${winnerSlug}`}
            className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 font-bold line-clamp-2 max-w-full mt-1.5 hover:text-primary transition-colors leading-tight"
            title={`View ${winnerFullName} profile`}
          >
            {winnerFullName}
          </Link>

          {/* Winning Score & Overs */}
          <div className="flex items-baseline gap-1 mt-1 flex-wrap min-w-0">
            {winningScoreParsed && winningScoreParsed.runsWkts ? (
              <>
                <span className="font-mono text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-none tracking-tight">
                  {winningScoreParsed.runsWkts}
                </span>
                {winningScoreParsed.overs && (
                  <span className="font-mono text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                    {winningScoreParsed.overs}
                  </span>
                )}
              </>
            ) : match.margin === "tie" ? (
              <span className="font-mono text-xs font-bold text-amber-500 dark:text-amber-400 uppercase tracking-wider">
                Scores Level
              </span>
            ) : (
              <span className="font-mono text-[10px] text-slate-500 font-semibold uppercase tracking-wider">
                Upcoming
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-2 w-full mt-3">
            {/* Primary Action Button: MATCH CENTER > */}
            <Link
              href={`/match/${match.id}`}
              style={{ backgroundColor: winnerTheme.primary, color: "#FFFFFF" }}
              className="w-full py-2 px-3 rounded-xl text-[11px] font-mono font-black uppercase tracking-wider shadow-md transition-all duration-200 hover:brightness-110 active:scale-[0.98] flex items-center justify-center gap-1.5 forced-white"
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              <span>{match.winner || match.margin ? "MATCH CENTER" : "MATCH PREVIEW"}</span>
              <ChevronRight className="w-3 h-3 stroke-[3] shrink-0" />
            </Link>

            {/* Secondary Action Buttons: Scorecard, Commentary & Squads */}
            <div className="grid grid-cols-2 gap-1.5 w-full">
              <Link
                href={`/match/${match.id}?tab=scorecard`}
                className="py-1.5 px-2 rounded-xl text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20 transition-all active:scale-[0.98] flex items-center justify-center gap-1"
              >
                <span>Scorecard</span>
                <ChevronRight className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400 shrink-0" />
              </Link>
              <Link
                href={`/match/${match.id}?tab=squads`}
                className="py-1.5 px-2 rounded-xl text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20 transition-all active:scale-[0.98] flex items-center justify-center gap-1"
              >
                <Users className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>Squads</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
