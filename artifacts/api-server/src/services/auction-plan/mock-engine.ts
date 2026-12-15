// AI-Controlled Mock Auction Engine: simulates realistic 10-franchise bidding using each franchise's
// conditional strategy, tactical eligibility gates, purse/overseas constraints, and seeded variation.
// Mock sessions are strictly isolated and never mutate confirmed official auction state.
import { buildState, ctx, TEAMS, type AuctionEvent, type Team } from "./plan";
import { evaluateWithdrawal } from "./withdrawal-engine";
import { priceLabCollectiveProfile } from "./collective-intel";

export interface AiBidderDecision {
  team: Team;
  willing: boolean;
  maxBidLakh: number;
  reason: string;
}

export interface MockStepResult {
  srNo: number;
  playerName: string;
  setCode: string;
  currentBidLakh: number;
  nextBidLakh: number;
  incrementLakh: number;
  highestAiBidder: Team | null;
  activeAiBidders: Team[];
  status: "ai_bid" | "no_ai_bid" | "unavailable";
  decisions: AiBidderDecision[];
}

export function bidIncrementLakh(bidLakh: number): number {
  if (bidLakh < 100) return 5;   // ₹5 L steps under ₹1 Cr
  if (bidLakh < 200) return 10;  // ₹10 L steps ₹1–2 Cr
  if (bidLakh < 500) return 20;  // ₹20 L steps ₹2–5 Cr
  return 25;                     // ₹25 L steps ₹5 Cr+
}

function seededFactor(seed: number, srNo: number, team: Team): number {
  let h = (seed ^ (srNo * 2654435761)) >>> 0;
  for (let i = 0; i < team.length; i++) {
    h = ((h << 5) - h + team.charCodeAt(i)) >>> 0;
  }
  // Controlled variation in [0.92, 1.06] so AI franchises don't behave identically or artificially randomly
  return 0.92 + ((h % 141) / 1000);
}

export function evaluateAiMockStep(params: {
  humanTeams: Team[];
  events: AuctionEvent[];
  srNo: number;
  currentBidLakh: number | null;
  currentHolder: Team | null;
  seed?: number;
}): MockStepResult {
  const { humanTeams, events, srNo, currentHolder, seed = 2027 } = params;
  const st = buildState(events);
  const c = ctx();
  const p = c.bySr.get(srNo);
  if (!p) {
    return {
      srNo,
      playerName: `#${srNo}`,
      setCode: "—",
      currentBidLakh: 0,
      nextBidLakh: 0,
      incrementLakh: 0,
      highestAiBidder: null,
      activeAiBidders: [],
      status: "unavailable",
      decisions: [],
    };
  }

  const bidLakh = params.currentBidLakh && params.currentBidLakh > 0 ? params.currentBidLakh : p.reservePriceLakh;
  const inc = currentHolder ? bidIncrementLakh(bidLakh) : 0;
  const targetBid = currentHolder ? bidLakh + inc : bidLakh;
  const priceLab = priceLabCollectiveProfile(st, srNo);
  const humanSet = new Set<Team>(humanTeams);

  const decisions: AiBidderDecision[] = [];
  for (const team of TEAMS) {
    if (humanSet.has(team)) continue;
    const ts = st.teams[team];
    if (ts.slots <= 0) {
      decisions.push({ team, willing: false, maxBidLakh: 0, reason: "Squad full" });
      continue;
    }
    if (p.overseas && ts.overseasSlots <= 0) {
      decisions.push({ team, willing: false, maxBidLakh: 0, reason: "Overseas slots exhausted" });
      continue;
    }
    if (team === currentHolder) {
      decisions.push({ team, willing: false, maxBidLakh: bidLakh, reason: "Currently holds highest bid" });
      continue;
    }

    const w = evaluateWithdrawal(team, st, srNo, targetBid);
    const plEntry = priceLab?.bidders.find((b) => b.team === team);
    const rawCap = Math.min(w.maxFeasibleBidLakh, Math.max(w.recommendedWithdrawalThresholdLakh, plEntry?.strategicCeilingLakh ?? 0));
    const adjustedCap = Math.round(rawCap * seededFactor(seed, srNo, team));
    const hardPurseCap = Math.max(0, ts.purse - Math.max(0, ts.slots - 1) * 30);
    const finalCap = Math.min(adjustedCap, hardPurseCap);

    const willing = finalCap >= targetBid && w.recommendedAction !== "Withdraw and wait for alternative" && (plEntry?.demandLevel !== "eliminated");
    decisions.push({
      team,
      willing,
      maxBidLakh: finalCap,
      reason: willing
        ? `Bids ₹${(targetBid / 100).toFixed(2)} Cr (ceiling ₹${(finalCap / 100).toFixed(2)} Cr)`
        : `Passes at ₹${(targetBid / 100).toFixed(2)} Cr (ceiling ₹${(finalCap / 100).toFixed(2)} Cr)`,
    });
  }

  const activeAiBidders = decisions.filter((d) => d.willing).sort((a, b) => b.maxBidLakh - a.maxBidLakh).map((d) => d.team);
  const highestAiBidder = activeAiBidders[0] ?? null;

  return {
    srNo,
    playerName: p.displayName,
    setCode: p.setCode,
    currentBidLakh: bidLakh,
    nextBidLakh: highestAiBidder ? targetBid : bidLakh,
    incrementLakh: inc,
    highestAiBidder,
    activeAiBidders,
    status: highestAiBidder ? "ai_bid" : "no_ai_bid",
    decisions,
  };
}
