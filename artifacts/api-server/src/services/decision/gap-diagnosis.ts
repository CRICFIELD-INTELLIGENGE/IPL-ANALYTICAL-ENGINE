// Tactical Playbook — Gap & Recruitment Diagnosis (the conclusion of Squad HQ › Tactical Intelligence).
//
// For every phase where the season showed a weakness, six questions are answered from evidence before anything is
// called a recruitment need: (1) can a retained player execute better, (2) can one be redeployed, (3) does another
// pairing already in the squad work, (4) is there a retained backup, (5) did a departure remove the capability,
// (6) is an acquisition genuinely required. Each finding gets one of seven classes. Only structural and
// departure-related gaps produce mandates. The curated franchise plan is shown next to the evidence: where they
// disagree, both are shown and neither is overwritten.

import releaseJson from "../../../data/retention/official-2027.json";
import planJson from "../../../data/retention/franchise-intelligence-2027.json";
import { F_FACED, F_LEGAL, getBallColumns } from "./ball-context";
import { warehouseIdByCricsheet } from "./db";
import { playerName } from "./innings-snapshot";
import { getPlayerMeta } from "./player-profiles";
import { getProfiles, bowlerPhaseLine, batterPhaseLine, phaseOf } from "./match-model";
import { bowlingCombinations, warehouseVersion, type TacticalMeta } from "./combinations";
import { seasonReview, DIM_LABEL, type DimKey } from "./season-review";
import { allInnings, archetypeOf, franchiseOrThrow, isSpinArchetype, leaguePar, r1, squad2027 } from "./tactical-common";

export const CLASSES = ["Execution weakness", "Deployment weakness", "Matchup weakness", "Availability risk", "Combination weakness", "Departure-related gap", "Structural recruitment gap"] as const;
export type GapClass = (typeof CLASSES)[number];

const MIN_BALLS = 120; // career phase sample for a retained player to count as an option
const MAIN_SHARE = 0.15; // share of the season's phase workload that makes a player a main contributor

const JOB: Record<DimKey, { job: string; xi: string; archetypeHint: string }> = {
  bat0: { job: "Top order", xi: "No. 1–3", archetypeHint: "Powerplay top-order batter" },
  bat1: { job: "Middle order", xi: "No. 4–5", archetypeHint: "Middle-overs batter (spin and pace)" },
  bat2: { job: "Finisher", xi: "No. 6–7", archetypeHint: "Finisher" },
  bowl0: { job: "New ball", xi: "New-ball bowler", archetypeHint: "New-ball bowler" },
  bowl1: { job: "Middle overs", xi: "Middle-overs bowler", archetypeHint: "Middle-overs bowler" },
  bowl2: { job: "Death", xi: "Death bowler", archetypeHint: "Death bowler" },
};

type Release = { teams: { team: string; retained: string[]; released: string[]; overseasSlots?: number }[]; identities: Record<string, { canonicalId?: string | null; overseas?: boolean }>; aliases: Record<string, string> };
const release = releaseJson as unknown as Release;
type Mandate = { id: string; role: string; nationality: string; priority: string; replacing: string; deployment: string; gapType: string };
const plans = (planJson as unknown as { teams: { team: string; mandates: Mandate[] }[] }).teams;

/** Which phase a curated mandate addresses, read from its wording (null when it names none). */
function dimOfMandate(m: Mandate): DimKey | null {
  const t = `${m.role} ${m.deployment}`.toLowerCase();
  if (/death/.test(t)) return "bowl2";
  if (/powerplay|new.ball/.test(t) && /pace|seam|bowl/.test(t)) return "bowl0";
  if (/spin/.test(t)) return "bowl1";
  if (/finish|lower.order/.test(t)) return "bat2";
  if (/opener|top.order/.test(t)) return "bat0";
  if (/middle.order|wk.batter/.test(t)) return "bat1";
  return null;
}

function iplIdOf(name: string, byCs: Map<string, number>): number | null {
  const cid = release.identities[name]?.canonicalId ?? release.aliases[name];
  return cid?.startsWith("cs:") ? byCs.get(cid.slice(3)) ?? null : null;
}

export function gapDiagnosis(team: string, season: number) {
  const f = franchiseOrThrow(team);
  const us = new Set(f.teamIds);
  const review = seasonReview(f.short, season);
  const rel = release.teams.find((t) => t.team === f.short);
  const byCs = warehouseIdByCricsheet();
  const departed = new Map((rel?.released ?? []).map((n) => [iplIdOf(n, byCs), n] as const).filter((x): x is [number, string] => x[0] !== null));
  const squad = squad2027(f.teamIds);
  const retainedIds = new Set(squad?.ids ?? []);
  const meta = getPlayerMeta();
  const prof = getProfiles();

  // Season workload per phase: who batted/bowled the balls, and how they did against par.
  const c = getBallColumns();
  const seasonInn = new Set(allInnings().filter((r) => r.season === season && r.number <= 2 && (us.has(r.batTeam) || us.has(r.bowlTeam))).map((r) => r.id));
  const work = new Map<string, { balls: number; runs: number; par: number }>(); // `${dim}:${pid}`
  const totals = new Map<string, number>();
  const vsType = new Map<string, { runs: number; balls: number; par: number }>(); // batting dims: spin vs pace
  for (let i = 0; i < c.n; i++) {
    if (!seasonInn.has(c.innings[i])) continue;
    const ph = phaseOf(c.over[i]), fl = c.flags[i], par = leaguePar(season, ph);
    if (us.has(c.battingTeam[i]) && (fl & F_FACED)) {
      const k = `bat${ph}`, key = `${k}:${c.batter[i]}`;
      const s = work.get(key) ?? { balls: 0, runs: 0, par: 0 }; s.balls++; s.runs += c.batterRuns[i]; s.par += par.batPerBall; work.set(key, s);
      totals.set(k, (totals.get(k) ?? 0) + 1);
      const t = isSpinArchetype(archetypeOf(c.bowler[i])) ? "spin" : "pace";
      const v = vsType.get(`${k}:${t}`) ?? { runs: 0, balls: 0, par: 0 }; v.balls++; v.runs += c.batterRuns[i]; v.par += par.batPerBall; vsType.set(`${k}:${t}`, v);
    }
    if (us.has(c.bowlingTeam[i])) {
      const k = `bowl${ph}`, key = `${k}:${c.bowler[i]}`;
      const s = work.get(key) ?? { balls: 0, runs: 0, par: 0 };
      s.runs += c.conceded[i];
      if (fl & F_LEGAL) { s.balls++; s.par += par.concededPerBall; totals.set(k, (totals.get(k) ?? 0) + 1); }
      work.set(key, s);
    }
  }
  const contributors = (dim: DimKey) => [...work].filter(([k]) => k.startsWith(`${dim}:`)).map(([k, s]) => {
    const id = Number(k.split(":")[1]);
    const bowl = dim.startsWith("bowl");
    return { id, name: playerName(id), share: s.balls / (totals.get(dim) || 1), balls: s.balls, vsPar: r1(bowl ? s.par - s.runs : s.runs - s.par), retained: retainedIds.has(id), departed: departed.has(id), overseas: meta.get(id)?.overseas ?? false };
  }).sort((a, b) => b.balls - a.balls);

  const careerLine = (id: number, dim: DimKey) => {
    const ph = Number(dim.slice(-1));
    const par = leaguePar(season, ph);
    if (dim.startsWith("bowl")) { const l = bowlerPhaseLine(prof, id, ph); return l.balls >= MIN_BALLS && l.economy !== null ? { balls: l.balls, value: r1(l.economy), atPar: l.economy <= par.concededPerBall * 6, metric: "economy" } : null; }
    const l = batterPhaseLine(prof, id, ph); return l.balls >= MIN_BALLS && l.strikeRate !== null ? { balls: l.balls, value: r1(l.strikeRate), atPar: l.strikeRate >= par.batPerBall * 100, metric: "strike rate" } : null;
  };

  const problems = review.recurring.filter((r) => r.recurring || (r.seasonRpo !== null && r.league !== null && (r.key.startsWith("bat") ? r.league - r.seasonRpo : r.seasonRpo - r.league) >= 0.3));
  const findings = problems.map((p) => {
    const dim = p.key as DimKey;
    const contrib = contributors(dim);
    const retainedOpts = (squad?.ids ?? []).map((id) => ({ id, name: playerName(id), overseas: meta.get(id)?.overseas ?? false, career: careerLine(id, dim), seasonShare: contrib.find((x) => x.id === id)?.share ?? 0, seasonVsPar: contrib.find((x) => x.id === id)?.vsPar ?? null }))
      .filter((o) => o.career);
    const atPar = retainedOpts.filter((o) => o.career!.atPar);
    // 1. Execution: retained main contributors below par this season whose career line is at par.
    const execution = retainedOpts.filter((o) => o.seasonShare >= MAIN_SHARE && (o.seasonVsPar ?? 0) < 0 && o.career!.atPar);
    // 2. Redeployment: at-par career line, little of this season's phase workload.
    const redeploy = atPar.filter((o) => o.seasonShare > 0 && o.seasonShare < 0.1);
    // 4. Backup: at-par career line, no balls in this phase this season.
    const backup = atPar.filter((o) => o.seasonShare === 0);
    // 5. Departure: released main contributors who were at or above par.
    const lost = contrib.filter((x) => x.departed && x.share >= MAIN_SHARE && x.vsPar >= 0);
    // 3. Combination (bowling): a pair of retained bowlers that held this phase at par this season.
    let combination: { label: string; rpo: number; balls: number } | null = null;
    if (dim.startsWith("bowl")) {
      const ph = Number(dim.slice(-1)) as 0 | 1 | 2;
      const rows = bowlingCombinations({ team: f.short, seasonFrom: season, seasonTo: season, phase: ph, limit: 40 }).rows;
      const par = leaguePar(season, ph).concededPerBall * 6;
      const ok = rows.filter((r) => r.balls >= 24 && r.runsPerOver <= par && (r.bowlers ?? []).every((b) => retainedIds.has(b.id))).sort((a, b) => a.runsPerOver - b.runsPerOver)[0];
      if (ok) combination = { label: ok.label, rpo: ok.runsPerOver, balls: ok.balls };
    }
    // Matchup (batting): shortfall against one bowling type only.
    let matchup: { type: string; vsPar: number; balls: number } | null = null;
    if (dim.startsWith("bat")) {
      const sp = vsType.get(`${dim}:spin`), pc = vsType.get(`${dim}:pace`);
      const spGap = sp && sp.balls >= 60 ? (sp.runs - sp.par) / sp.balls : 0, pcGap = pc && pc.balls >= 60 ? (pc.runs - pc.par) / pc.balls : 0;
      if (spGap < -0.05 && pcGap >= 0) matchup = { type: "spin", vsPar: r1(sp!.runs - sp!.par), balls: sp!.balls };
      else if (pcGap < -0.05 && spGap >= 0) matchup = { type: "pace", vsPar: r1(pc!.runs - pc!.par), balls: pc!.balls };
    }
    const onlyOverseas = atPar.length > 0 && atPar.every((o) => o.overseas);

    const cls: GapClass = lost.length && !atPar.length ? "Departure-related gap"
      : !atPar.length ? "Structural recruitment gap"
      : onlyOverseas ? "Availability risk"
      : matchup ? "Matchup weakness"
      : redeploy.length || backup.length ? "Deployment weakness"
      : combination ? "Combination weakness"
      : "Execution weakness";
    const needsAcquisition = cls === "Departure-related gap" || cls === "Structural recruitment gap";
    const opponents = [...new Set(review.league.concat(review.playoffs).filter((m) => m.problems.includes(dim)).map((m) => m.opponent))];
    const slots = rel?.overseasSlots ?? null;
    const job = JOB[dim];
    // Archetype that held this phase best across the league this season (bowling), with enough balls.
    let archetype = job.archetypeHint;
    if (dim.startsWith("bowl")) {
      const ph = Number(dim.slice(-1)) as 0 | 1 | 2;
      const best = bowlingCombinations({ seasonFrom: season, seasonTo: season, phase: ph, groupBy: "archetypes", limit: 30 }).rows.filter((r) => r.enoughSample).sort((a, b) => b.runsPreventedAboveExpected / b.balls - a.runsPreventedAboveExpected / a.balls)[0];
      if (best) archetype = `${job.archetypeHint} — league's best-performing ${["new-ball", "middle-overs", "death"][ph]} pairing this season: ${best.label}`;
    }
    return {
      dimension: DIM_LABEL[dim], key: dim, class: cls,
      problem: { matches: p.matches, lostOfThose: p.lostOfThose, seasonRpo: p.seasonRpo, league: p.league, recurring: p.recurring, matchIds: p.matchIds },
      questions: [
        { q: "Can an existing player improve execution?", answer: execution.length ? `Yes: ${execution.map((o) => `${o.name} (career ${o.career!.metric} ${o.career!.value})`).join(", ")}` : "No retained main contributor has an at-par career line here." },
        { q: "Can an existing player be redeployed?", answer: redeploy.length ? `Yes: ${redeploy.map((o) => `${o.name} (${o.career!.value}, ${Math.round(o.seasonShare * 100)}% of the phase)`).join(", ")}` : "No." },
        { q: "Can a different combination solve it?", answer: combination ? `A retained pair held it this season: ${combination.label} (${combination.rpo} rpo, ${combination.balls} balls).` : dim.startsWith("bowl") ? "No retained pair held this phase at par this season." : matchup ? `The shortfall is against ${matchup.type} (${matchup.vsPar} runs vs par, ${matchup.balls} balls): a matchup, not the whole phase.` : "Not applicable." },
        { q: "Can an existing backup provide it?", answer: backup.length ? `Yes: ${backup.map((o) => `${o.name} (career ${o.career!.metric} ${o.career!.value}, ${o.career!.balls} balls)`).join(", ")}` : "No unused retained player with an at-par record." },
        { q: "Has a departed player removed it?", answer: lost.length ? `Yes: ${lost.map((x) => `${x.name} (${Math.round(x.share * 100)}% of the phase, ${x.vsPar >= 0 ? "+" : ""}${x.vsPar} vs par)`).join(", ")}` : "No departed main contributor was at par." },
        { q: "Does the squad need an auction acquisition?", answer: needsAcquisition ? "Yes — no retained player has an at-par record in this phase." : onlyOverseas ? "Not strictly: the only at-par options are overseas, which competes for overseas slots." : "No — an internal option exists (see above)." },
      ],
      internalOptions: retainedOpts.sort((a, b) => Number(b.career!.atPar) - Number(a.career!.atPar) || b.career!.balls - a.career!.balls).slice(0, 6).map((o) => ({ name: o.name, overseas: o.overseas, career: o.career, seasonSharePct: Math.round(o.seasonShare * 100) })),
      contributors: contrib.slice(0, 6).map((x) => ({ ...x, share: Math.round(x.share * 100) })),
      mandate: needsAcquisition ? {
        capability: `${DIM_LABEL[dim]} at or better than league par`,
        archetype, xiPosition: job.xi,
        nationality: slots === 0 ? "Indian (no overseas slots left)" : `Indian or overseas (${slots ?? "?"} overseas slot${slots === 1 ? "" : "s"} left)`,
        priority: p.recurring && p.lostOfThose >= 3 ? "P0" : p.recurring ? "P1" : "P2",
        opponents,
        scout: `/scout?team=${f.short}&mode=roles&job=${encodeURIComponent(job.job)}${slots === 0 ? "&origin=indian" : ""}`,
      } : null,
    };
  });

  // Curated plan vs evidence: shown side by side, never overwritten.
  const plan = plans.find((t) => t.team === f.short)?.mandates ?? [];
  const planCompare = plan.map((m) => {
    const dim = dimOfMandate(m);
    const fd = dim ? findings.find((x) => x.key === dim) : undefined;
    const status = !dim ? "Not phase-specific — no statistical test" : !fd ? "No season weakness found in this phase" : fd.mandate ? "Evidence agrees" : `Evidence points to an internal fix (${fd.class})`;
    return { ...m, phase: dim ? DIM_LABEL[dim] : null, evidence: status, agrees: status === "Evidence agrees" };
  });
  const evidenceOnly = findings.filter((x) => x.mandate && !plan.some((m) => dimOfMandate(m) === x.key)).map((x) => x.dimension);

  return {
    team: f.short, season,
    findings,
    curatedPlan: planCompare,
    evidenceOnlyGaps: evidenceOnly,
    departed: [...departed].map(([id, name]) => ({ id, name })),
    unratedRetained: squad?.unrated ?? [],
    filters: { team: f.short, season },
    sample: { matches: review.sample.matches, problemsTested: findings.length },
    matchIds: review.matchIds,
    meta: {
      source: "CricField IPL warehouse (Cricsheet ball-by-ball); official 2027 retention release; curated franchise plan",
      warehouseVersion: warehouseVersion(),
      definitions: {
        problem: "A phase that was a problem in 4+ matches, or whose season rate was 0.3+ runs per over worse than league par.",
        atPar: `A retained player's IPL career line in the phase (${MIN_BALLS}+ balls) at or better than this season's league par.`,
        mainContributor: `${Math.round(MAIN_SHARE * 100)}%+ of the side's balls in the phase this season.`,
        classes: CLASSES.join(" · "),
        curatedPlan: "CricField's curated 2027 plan is never changed by this analysis; disagreements are listed.",
      },
    } satisfies TacticalMeta,
  };
}
