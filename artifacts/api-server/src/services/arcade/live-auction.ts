import { deflateSync, inflateSync } from "node:zlib";
import { isWithdrawn } from "../auction-2027/late-additions";
import {
  loadLiveState,
  saveLiveState,
  pruneLiveStates,
} from "./live-state-store";
import { bestSide, type SquadCandidate } from "../intelligence/squad-optimizer";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { auction as A, seeded } from "@workspace/arcade-rules";
import { squadPool, snapshotMeta } from "./squads";
import { arcadePlayer } from "./arcade-data";
import { getProjectRoot } from "../decision/db";
import { officialRelease, buildOfficialRoom } from "../retention/official";
import { readLedger } from "../retention/ledger";
import { TEAMS } from "../intelligence/schema";
import { getRegistry, ROLE_OF, bowlingGroup } from "../auction-2027/registry";
// RTM cards exist only at mega auctions; IPL 2027 is a mini auction in the 2025-27 cycle.
const rtmDefault = (mode: A.SeasonMode) => mode === "mega";
const fail = (s: string): never => {
  throw new Error(`bad_request:${s}`);
};
type Owner = { token: string; name: string; team: string; retained: string[] };
type Spectator = { token: string; name: string };
type Rules = {
  purse: number;
  slots: number;
  minSlots: number;
  maxOverseas: number;
  seconds: number;
  seasonMode?: A.SeasonMode;
  visibility?: A.VisibilityMode;
  difficulty?: A.DifficultyMode;
  rtmEnabled?: boolean;
};
type Draft = {
  solo: boolean;
  revision: number;
  lastActive: number;
  persistedAt: number;
  nominatedIndex: number;
  code: string;
  created: number;
  host: string;
  owners: Owner[];
  spectators: Spectator[];
  rules: Rules;
  seasonMode: A.SeasonMode;
  visibility: A.VisibilityMode;
  difficulty: A.DifficultyMode;
  rtmEnabled: boolean;
  rtmLeft: Record<string, number>;
  passed: string[];
  events: { id: string; at: number; kind: string; text: string }[];
  tournament: A.TournamentSimulation | null;
  matches: A.SimulatedMatchResult[];
  state: A.AuctionState | null;
  price: number;
  leader: string | null;
  deadline: number;
  nextBot: number;
  paused: boolean;
  pauseLeft: number;
  bids: { team: string; price: number; at: number }[];
  log: {
    lotId: string;
    winner: string | null;
    priceCr: number;
    bids: { team: string; price: number; at: number }[];
  }[];
  nominator: number;
};
const drafts = new Map<string, Draft>();
function persist(d: Draft) {
  d.persistedAt = Date.now();
  d.revision++;
  saveLiveState("auction", d.code, d, d.lastActive + 7200000);
}
function locate(code: string) {
  const key = code.toUpperCase();
  const d = drafts.get(key) ?? loadLiveState<Draft>("auction", key);
  if (d) drafts.set(key, d);
  return d;
}
function fingerprint(d: Draft) {
  return `${d.state?.index}|${d.price}|${d.deadline}|${d.leader}`;
}
const round = (n: number) => Math.round(n * 100) / 100;
let photos: Record<string, string> | null = null;
function picture(name: string) {
  try {
    photos ??= JSON.parse(
      fs.readFileSync(
        path.join(
          getProjectRoot(),
          "artifacts/api-server/data/player-images.json",
        ),
        "utf8",
      ),
    );
    return photos![name] ?? photos![name.toLowerCase()] ?? null;
  } catch {
    return null;
  }
}
export function pool(visibility?: A.VisibilityMode) {
  const rows = squadPool()
    .players.filter((p) => p.evidence)
    .map((p) => {
      const ap = arcadePlayer(p.id);
      const matches = ap?.matches ?? 0;
      const attributes = A.computePlayerAttributes({
        id: p.id,
        role: p.role,
        rating: p.rating,
        rar: p.rar,
        matches,
        bowlingType: p.bowlingType,
        phase: p.phase,
      });
      const baseCr =
        p.marketCr >= 12
          ? 2
          : p.marketCr >= 6
            ? 1
            : p.marketCr >= 2
              ? 0.5
              : 0.3;
      const base = {
        ...p,
        photo: picture(p.name),
        country: ap?.country ?? null,
        age: null,
        availability: "Auction Pool",
        seasons: ap?.seasons.slice(-3) ?? [],
        matches,
        confidence: attributes.sampleLabel,
        baseCr,
        attributes,
      };
      if (visibility === "competitive") {
        return {
          ...base,
          rating: 0,
          rar: 0,
          marketCr: 0,
          marketLow: 0,
          marketHigh: 0,
          attributes: undefined,
        };
      }
      return base;
    });
  return rows;
}
/**
 * IPL 2027 mode: the official BCCI shortlist, in list order, at official reserve prices.
 * Players with an IPL intelligence record keep their model rating and estimate; the rest get the
 * squad pool's "no IPL record" floor and their reserve as value, so bots never invent a price for them.
 */
export function official2027Pool(visibility?: A.VisibilityMode) {
  const reg = getRegistry();
  if (!reg) fail("official_pool_unavailable");
  const known = new Map(pool(visibility).map((p) => [p.id, p]));
  // Revised list: withdrawn lots are gone and set order, not serial, is the auction order.
  return reg!.players.filter((p) => !isWithdrawn(p.listSrNo)).sort((a, b) => a.setNo - b.setNo || a.listSrNo - b.listSrNo).map((rp) => {
    const role = ROLE_OF[rp.specialism];
    const baseCr = rp.reservePriceLakh / 100;
    const official = {
      name: rp.displayName, role, overseas: rp.overseas, country: rp.country, age: rp.age, team: rp.team2026, baseCr,
      listSrNo: rp.listSrNo, setNo: rp.setNo, setCode: rp.setCode, cappedStatus: rp.cappedStatus, identityStatus: rp.identity.status, coverage: rp.coverage.status,
      availability: `Official 2027 shortlist · Set ${rp.setNo} (${rp.setCode})`,
    };
    const s = rp.identity.canonicalId ? known.get(rp.identity.canonicalId) : undefined;
    if (s) return { ...s, ...official };
    const id = rp.identity.canonicalId ?? `ipl27:${rp.listSrNo}`;
    const hidden = visibility === "competitive";
    return {
      id, keeper: role === "WK", bowlingType: bowlingGroup(rp) ?? "none", hand: rp.battingHand === "LHB" ? ("L" as const) : rp.battingHand === "RHB" ? ("R" as const) : null,
      rar: 0, rating: hidden ? 0 : 35, contractCr: null, marketCr: hidden ? 0 : baseCr, marketLow: hidden ? 0 : baseCr, marketHigh: hidden ? 0 : baseCr, evidence: false,
      phase: { powerplay: null, middle: null, death: null }, photo: picture(rp.displayName), seasons: [] as number[], matches: 0,
      confidence: "No IPL record", attributes: hidden ? undefined : A.computePlayerAttributes({ id, role, rating: 35, matches: 0 }),
      ...official,
    };
  });
}
/** Players a draft can show: the official pool plus retained squads in IPL 2027 mode, the model pool otherwise. */
function poolFor(d: Draft) {
  if (d.seasonMode !== "ipl-2027") return pool();
  const off = official2027Pool();
  const ids = new Set(off.map((p) => p.id));
  return [...off, ...pool().filter((p) => !ids.has(p.id))];
}
function addEvent(d: Draft, kind: string, text: string) {
  d.events.unshift({ id: randomUUID().slice(0, 8), at: Date.now(), kind, text });
  if (d.events.length > 60) d.events.length = 60;
}
export function create(
  name: string,
  solo: boolean,
  opts?: { seasonMode?: A.SeasonMode; visibility?: A.VisibilityMode; difficulty?: A.DifficultyMode; team?: string },
) {
  if (process.env.VERCEL && !solo) fail("multiplayer_unavailable");
  pruneLiveStates();
  for (const [k, r] of drafts)
    if (Date.now() - r.lastActive > 7200000) drafts.delete(k);
  if (drafts.size >= 500) fail("rooms_busy");
  let code: string;
  do {
    code = randomBytes(4).toString("hex").toUpperCase();
  } while (drafts.has(code) || loadLiveState<Draft>("auction", code));
  const token = randomUUID();
  const seasonMode: A.SeasonMode = opts?.seasonMode ?? "mega";
  const visibility: A.VisibilityMode = seasonMode === "mystery" ? "mystery" : (opts?.visibility ?? "competitive");
  const difficulty: A.DifficultyMode = opts?.difficulty ?? "pro";
  const initialTeam = opts?.team && A.FRANCHISES.some((f) => f.code === opts.team) ? opts.team : "CSK";
  const d: Draft = {
    solo,
    revision: 0,
    lastActive: Date.now(),
    persistedAt: 0,
    nominatedIndex: -1,
    code,
    created: Date.now(),
    host: token,
    owners: [
      { token, name: name.slice(0, 24) || "Host", team: initialTeam, retained: [] },
    ],
    spectators: [],
    rules: {
      purse: 120,
      slots: 25,
      minSlots: seasonMode === "quick" ? 11 : 18,
      maxOverseas: 8,
      seconds: 20,
      seasonMode,
      visibility,
      difficulty,
      rtmEnabled: rtmDefault(seasonMode),
    },
    seasonMode,
    visibility,
    difficulty,
    rtmEnabled: rtmDefault(seasonMode),
    rtmLeft: Object.fromEntries(A.FRANCHISES.map((f) => [f.code, 2])),
    passed: [],
    events: [],
    tournament: null,
    matches: [],
    state: null,
    price: 0,
    leader: null,
    deadline: 0,
    nextBot: 0,
    paused: false,
    pauseLeft: 0,
    bids: [],
    log: [],
    nominator: 0,
  };
  addEvent(d, "lobby", `${d.owners[0].name} created room ${code} (${seasonMode.toUpperCase()} · ${visibility}).`);
  drafts.set(code, d);
  persist(d);
  return { token, ...view(d, token) };
}
function hydrateDefaults(d: Draft) {
  d.spectators ??= [];
  d.seasonMode ??= d.rules.seasonMode ?? "mega";
  d.visibility ??= d.rules.visibility ?? "competitive";
  d.difficulty ??= d.rules.difficulty ?? "pro";
  d.rtmEnabled ??= d.rules.rtmEnabled ?? false;
  d.rtmLeft ??= Object.fromEntries(A.FRANCHISES.map((f) => [f.code, 2]));
  d.passed ??= [];
  d.events ??= [];
  d.tournament ??= null;
  d.matches ??= [];
  return d;
}
function room(code: string, token: string) {
  const d = locate(code);
  if (!d || Date.now() - d.lastActive > 7200000) fail("room_expired");
  hydrateDefaults(d!);
  const isOwner = d!.owners.some((o) => o.token === token);
  const isSpectator = d!.spectators.some((s) => s.token === token);
  if (!isOwner && !isSpectator) fail("membership_required");
  d!.lastActive = Date.now();
  return d!;
}
export function join(code: string, name: string, spectator = false) {
  const d = locate(code);
  if (!d || Date.now() - d.lastActive > 7200000) fail("room_expired");
  hydrateDefaults(d!);
  if (d!.solo) fail("solo_room_is_private");
  const token = randomUUID();
  if (spectator || d!.state || d!.owners.length >= 10) {
    if (!spectator && d!.state) fail("auction_started");
    if (!spectator && d!.owners.length >= 10) fail("room_full");
    d!.spectators.push({ token, name: name.slice(0, 24) || "Spectator" });
    addEvent(d!, "lobby", `${name.slice(0, 24) || "Spectator"} joined as spectator.`);
    d!.lastActive = Date.now();
    persist(d!);
    return { token, ...view(d!, token) };
  }
  const team = A.FRANCHISES.find(
    (f) => !d!.owners.some((o) => o.team === f.code),
  )!.code;
  d!.owners.push({
    token,
    name: name.slice(0, 24) || "Guest",
    team,
    retained: [],
  });
  addEvent(d!, "lobby", `${name.slice(0, 24) || "Guest"} claimed ${team}.`);
  d!.lastActive = Date.now();
  persist(d!);
  return { token, ...view(d!, token) };
}
export function read(code: string, token: string) {
  const d = room(code, token);
  const before = fingerprint(d);
  tick(d);
  if (before !== fingerprint(d) || Date.now() - d.persistedAt > 60000)
    persist(d);
  return view(d, token);
}
function config(d: Draft): A.AuctionConfig {
  const n = d.rules.slots,
    WK = Math.max(1, Math.round(n * 0.08)),
    AR = Math.max(2, Math.round(n * 0.24)),
    BAT = Math.max(3, Math.round(n * 0.28));
  return {
    mode: "full",
    slots: n,
    minSlots: d.rules.minSlots,
    maxOverseas: d.rules.maxOverseas,
    plan: { BAT, WK, AR, BOWL: n - BAT - WK - AR },
  };
}
function maxBid(d: Draft, b: A.Bidder) {
  return Math.max(
    0,
    round(b.purseCr - Math.max(0, d.rules.minSlots - b.squad.length - 1) * 0.3),
  );
}
function open(d: Draft) {
  const s = d.state!;
  if (s.done) return;
  d.price = s.lots[s.index].baseCr;
  d.leader = null;
  d.bids = [];
  d.passed = [];
  d.deadline = Date.now() + d.rules.seconds * 1000;
  d.nextBot = Date.now() + (d.difficulty === "championship" ? 1800 : 2800);
  if (d.paused) d.pauseLeft = d.rules.seconds * 1000;
}
function settle(d: Draft) {
  const s = d.state!,
    lot = s.lots[s.index];
  const winner = s.bidders.find((b) => b.code === d.leader);
  if (winner) {
    winner.purseCr = round(winner.purseCr - d.price);
    winner.squad.push(lot.id);
    winner.roles[lot.role]++;
    winner.overseas += Number(lot.overseas);
    addEvent(d, "sold", `${lot.name} SOLD to ${winner.code} for ₹${d.price.toFixed(2)} Cr`);
  } else {
    addEvent(d, "unsold", `${lot.name} went UNSOLD (Base ₹${lot.baseCr.toFixed(2)} Cr)`);
  }
  const result = {
    lotId: lot.id,
    winner: winner?.code ?? null,
    priceCr: winner ? d.price : 0,
    bids: d.bids.map((b) => ({ code: b.team, priceCr: b.price })),
    reason: winner
      ? "Sold at the final accepted live bid."
      : "Unsold: no valid bids.",
  };
  s.results.push(result);
  d.log.push({ ...result, bids: [...d.bids] });
  s.index++;
  s.done =
    s.index >= s.lots.length ||
    s.bidders.every((b) => b.squad.length >= s.config.slots);
  d.nominator = (d.nominator + 1) % d.owners.length;
  if (s.done) addEvent(d, "done", "Auction completed! Squad evaluations unlocked.");
  open(d);
}
function tick(d: Draft) {
  if (!d.state || d.state.done || d.paused) return;
  const now = Date.now();
  if (now >= d.deadline) {
    settle(d);
    return;
  }
  if (now < d.nextBot) return;
  d.nextBot = now + (d.difficulty === "championship" ? 1100 : 1500);
  const s = d.state!,
    lot = s.lots[s.index],
    price = d.leader ? A.nextPrice(d.price) : lot.baseCr;
  const rivals = s.bidders
    .filter((b) => !b.human && b.code !== d.leader)
    .map((b) => ({ code: b.code, limit: A.archetypeRivalLimit(s, b, lot, d.difficulty) }))
    .filter(
      (r) =>
        r.limit >= price - 1e-9 &&
        A.canBid(s.bidders.find((b) => b.code === r.code)!, lot, s.config, price),
    );
  if (rivals.length) {
    const r =
      rivals[
        Math.floor(
          seeded(`${d.code}|${s.index}|${d.bids.length}`)() * rivals.length,
        )
      ];
    place(d, r.code, price);
  } else if (d.owners.every((o) => d.passed.includes(o.team))) {
    // All human owners passed and no AI rival wants the next increment -> settle immediately
    settle(d);
  }
}
function place(d: Draft, team: string, price: number) {
  d.price = price;
  d.leader = team;
  d.passed = [];
  d.bids.push({ team, price, at: Date.now() });
  const lot = d.state?.lots[d.state.index];
  if (lot) addEvent(d, "bid", `${team} bid ₹${price.toFixed(2)} Cr`);
  if (d.deadline - Date.now() < 5000) d.deadline = Date.now() + 5000;
}
export function action(
  code: string,
  token: string,
  b: {
    type: string;
    team?: string;
    retained?: string[];
    rules?: Rules;
    lotId?: string;
    expectedLot?: string;
    expectedPrice?: number;
    opponent?: string;
  },
) {
  const d = room(code, token),
    me = d.owners.find((o) => o.token === token);
  const before = fingerprint(d);
  tick(d);
  if (before !== fingerprint(d)) persist(d);
  if (!me && !["simulate-match", "simulate-tournament"].includes(b.type)) {
    fail("spectator_read_only");
  }
  if (b.type === "setup") {
    if (d.state) fail("auction_started");
    const team = b.team ?? me!.team;
    if (
      !A.FRANCHISES.some((f) => f.code === team) ||
      d.owners.some((o) => o !== me && o.team === team)
    )
      fail("franchise_taken");
    if (b.rules && token !== d.host) fail("host_only");
    const rules = b.rules ?? d.rules;
    if (
      ![15, 20, 25, 30].includes(rules.seconds) ||
      rules.purse < 40 ||
      rules.purse > 200 ||
      rules.slots < 11 ||
      rules.slots > 25 ||
      rules.minSlots < 11 ||
      rules.minSlots > rules.slots ||
      rules.maxOverseas < 0 ||
      rules.maxOverseas > 8
    )
      fail("invalid_rules");
    if (rules.seasonMode) d.seasonMode = rules.seasonMode;
    if (rules.visibility) d.visibility = d.seasonMode === "mystery" ? "mystery" : rules.visibility;
    if (rules.difficulty) d.difficulty = rules.difficulty;
    if (typeof rules.rtmEnabled === "boolean") d.rtmEnabled = rules.rtmEnabled;
    const retained = b.retained ?? (team === me!.team ? me!.retained : []),
      ps = pool();
    if (new Set(retained).size !== retained.length || retained.length > 6)
      fail("retain_up_to_six_unique");
    for (const id of retained) {
      const p = ps.find((p) => p.id === id);
      if (!p || p.team !== team || p.contractCr == null)
        fail("invalid_retention");
    }
    for (const o of d.owners) {
      const ids = o === me ? retained : o.retained;
      const own = ids.map((id) => ps.find((p) => p.id === id)!);
      const cost = own.reduce((sum, p) => sum + p.contractCr!, 0);
      if (cost + Math.max(0, rules.minSlots - ids.length) * 0.3 > rules.purse)
        fail("retention_breaks_slot_reserve");
      if (own.filter((p) => p.overseas).length > rules.maxOverseas)
        fail("retention_breaks_overseas_cap");
    }
    me!.team = team;
    me!.retained = retained;
    d.rules = { ...rules, seasonMode: d.seasonMode, visibility: d.visibility, difficulty: d.difficulty, rtmEnabled: d.rtmEnabled };
    addEvent(d, "setup", `${me!.name} locked ${team} (${d.seasonMode.toUpperCase()} · ${d.visibility}).`);
  } else if (b.type === "start") {
    if (token !== d.host) fail("host_only");
    if (d.state) fail("already_started");
    const ps = pool();
    const byName = new Map(ps.map((p) => [p.name.toLowerCase(), p]));
    const retainedByTeam = new Map<string, typeof ps>();
    if (d.seasonMode === "ipl-2027") {
      const ledger = readLedger().entries;
      for (const teamCode of TEAMS) {
        const officialRoom = buildOfficialRoom(teamCode, officialRelease, ledger, null);
        const retainedPlayers = officialRoom.players
          .filter((p) => p.decision === "retained" || p.decision === "traded_in")
          .map((p) => ps.find((x) => x.id === p.canonicalId) ?? byName.get(p.name.toLowerCase()))
          .filter((x): x is (typeof ps)[number] => Boolean(x));
        retainedByTeam.set(teamCode, retainedPlayers);
      }
    }
    const allRetainedIds = new Set<string>([
      ...d.owners.flatMap((o) => o.retained),
      ...[...retainedByTeam.values()].flatMap((list) => list.map((p) => p.id)),
    ]);
    // IPL 2027: only officially shortlisted players are auctioned, in list order.
    let lots: A.Lot[] = (d.seasonMode === "ipl-2027" ? official2027Pool() : ps)
      .filter((p) => !allRetainedIds.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        overseas: p.overseas,
        baseCr: p.baseCr,
        valueCr: p.marketCr,
        rating: p.rating,
        team: p.team,
      }));
    if (d.seasonMode === "quick") {
      lots = lots.slice(0, 75);
    }
    const s = A.newAuction(d.code, "full", me!.team, lots);
    s.lots = lots;
    s.config = config(d);
    const ledger = d.seasonMode === "ipl-2027" ? readLedger().entries : [];
    for (const bidder of s.bidders) {
      const owner = d.owners.find((o) => o.team === bidder.code);
      bidder.human = Boolean(owner);
      if (d.seasonMode === "ipl-2027" && TEAMS.includes(bidder.code as (typeof TEAMS)[number])) {
        const off = buildOfficialRoom(bidder.code as (typeof TEAMS)[number], officialRelease, ledger, null);
        bidder.purseCr = off.purse.valueLakh != null ? round(off.purse.valueLakh / 100) : d.rules.purse;
        bidder.squad = [];
        bidder.roles = { BAT: 0, WK: 0, AR: 0, BOWL: 0 };
        bidder.overseas = 0;
        for (const p of retainedByTeam.get(bidder.code) ?? []) {
          bidder.squad.push(p.id);
          bidder.roles[p.role]++;
          bidder.overseas += Number(p.overseas);
        }
      } else {
        bidder.purseCr = d.rules.purse;
        bidder.squad = [];
        bidder.roles = { BAT: 0, WK: 0, AR: 0, BOWL: 0 };
        bidder.overseas = 0;
        for (const id of owner?.retained ?? []) {
          const p = ps.find((p) => p.id === id)!;
          bidder.purseCr = round(bidder.purseCr - p.contractCr!);
          bidder.squad.push(id);
          bidder.roles[p.role]++;
          bidder.overseas += Number(p.overseas);
        }
      }
      if (bidder.purseCr < 0 || bidder.overseas > d.rules.maxOverseas)
        fail("retention_breaks_rules");
    }
    d.state = s;
    addEvent(d, "start", `Auction started (${d.seasonMode.toUpperCase()} · ${lots.length} lots).`);
    open(d);
  } else if (b.type === "simulate-tournament") {
    if (!d.state || !d.state.done) fail("auction_not_finished");
    const { cands } = squadPool();
    const teams = d.state!.bidders.map((bidder) => {
      const side = bestSide(
        bidder.squad.map((id) => cands.get(id)).filter((c): c is SquadCandidate => Boolean(c)),
        11,
      );
      return { code: bidder.code, strength: side.feasible ? Math.min(95, Math.max(40, Math.round(50 + side.strength * 4))) : 42 };
    });
    d.tournament = A.simulateIplTournament(`${d.code}|tourney|${d.revision}`, teams);
    addEvent(d, "sim", `Tournament simulated: ${d.tournament.champion} won the championship!`);
  } else if (b.type === "simulate-match") {
    if (!d.state || !d.state.done) fail("auction_not_finished");
    const myTeam = me?.team ?? d.owners[0].team;
    const oppCode = b.opponent && A.FRANCHISES.some((f) => f.code === b.opponent && f.code !== myTeam)
      ? b.opponent
      : d.state!.bidders.find((x) => x.code !== myTeam)!.code;
    const { cands } = squadPool();
    const strOf = (codeStr: string) => {
      const bidder = d.state!.bidders.find((x) => x.code === codeStr)!;
      const side = bestSide(
        bidder.squad.map((id) => cands.get(id)).filter((c): c is SquadCandidate => Boolean(c)),
        11,
      );
      return side.feasible ? Math.min(95, Math.max(40, Math.round(50 + side.strength * 4))) : 42;
    };
    const match = A.simulateT20Match(`${d.code}|m|${d.matches.length}`, { code: myTeam, strength: strOf(myTeam) }, { code: oppCode, strength: strOf(oppCode) });
    d.matches.unshift(match);
    if (d.matches.length > 20) d.matches.length = 20;
    addEvent(d, "sim", `Simulated match: ${match.winner} beat ${match.winner === match.teamA ? match.teamB : match.teamA} by ${match.margin}.`);
  } else {
    if (!d.state || d.state.done) fail("auction_not_active");
    const s = d.state!,
      lot = s.lots[s.index],
      bidder = s.bidders.find((x) => x.code === me!.team)!;
    if (b.type === "bid") {
      if (d.paused) fail("auction_paused");
      if (b.expectedLot !== lot.id || b.expectedPrice !== d.price)
        fail("bid_changed_retry");
      if (d.leader === me!.team) fail("already_highest_bidder");
      const price = d.leader ? A.nextPrice(d.price) : lot.baseCr;
      if (!A.canBid(bidder, lot, s.config, price))
        fail("bid_breaks_budget_or_slots");
      place(d, me!.team, price);
    } else if (b.type === "pass") {
      if (d.paused) fail("auction_paused");
      if (!d.passed.includes(me!.team)) d.passed.push(me!.team);
      addEvent(d, "pass", `${me!.team} passed on ${d.visibility === "mystery" ? "Mystery Lot" : lot.name}.`);
      tick(d);
    } else if (b.type === "rtm") {
      if (!d.rtmEnabled) fail("rtm_disabled");
      if ((d.rtmLeft[me!.team] ?? 0) <= 0) fail("no_rtm_left");
      if (lot.team !== me!.team || !d.leader || d.leader === me!.team) fail("rtm_not_eligible");
      if (!A.canBid(bidder, lot, s.config, d.price)) fail("bid_breaks_budget_or_slots");
      d.rtmLeft[me!.team]--;
      place(d, me!.team, d.price);
      addEvent(d, "rtm", `${me!.team} exercised RTM at ₹${d.price.toFixed(2)} Cr!`);
      settle(d);
    } else if (b.type === "accelerate") {
      if (token !== d.host) fail("host_only");
      // Keep top 20 remaining lots by market value for rapid accelerated round
      const head = s.lots.slice(0, s.index + 1);
      const tail = s.lots.slice(s.index + 1).sort((a, c) => c.valueCr - a.valueCr).slice(0, 15);
      s.lots = [...head, ...tail];
      addEvent(d, "accelerate", `Host triggered Accelerated Auction (${tail.length} marquee/high-value lots remaining).`);
    } else if (b.type === "pause") {
      if (token !== d.host) fail("host_only");
      if (!d.paused) {
        d.pauseLeft = Math.max(0, d.deadline - Date.now());
        d.paused = true;
      }
    } else if (b.type === "resume") {
      if (token !== d.host) fail("host_only");
      if (d.paused) {
        d.deadline = Date.now() + d.pauseLeft;
        d.nextBot = Date.now() + 1500;
        d.paused = false;
      }
    } else if (b.type === "nominate") {
      if (d.owners[d.nominator].token !== token) fail("not_your_nomination");
      if (d.leader || d.bids.length) fail("bidding_already_open");
      if (d.nominatedIndex === s.index) fail("already_nominated");
      const index = s.lots.findIndex(
        (l, i) => i >= s.index && l.id === b.lotId,
      );
      if (index <= s.index) fail("player_not_available");
      d.nominatedIndex = s.index;
      [s.lots[s.index], s.lots[index]] = [s.lots[index], s.lots[s.index]];
      open(d);
    } else if (b.type === "finish") {
      if (token !== d.host) fail("host_only");
      s.done = true;
      addEvent(d, "done", "Host concluded the auction. Squad evaluations unlocked.");
    } else fail("unknown_action");
  }
  persist(d);
  return view(d, token);
}
function view(d: Draft, token: string) {
  hydrateDefaults(d);
  const s = d.state;
  const hideRatings = Boolean(s && !s.done && d.visibility === "competitive");
  const hideIdentity = Boolean(s && !s.done && d.visibility === "mystery");
  const ps = poolFor(d);
  const byId = new Map(ps.map((p) => [p.id, p]));
  const paidByLot = new Map(d.log.map((l) => [l.lotId, l.priceCr]));

  const reports = s?.done
    ? Object.fromEntries(
        s.bidders.map((b) => {
          const { cands } = squadPool();
          const side = bestSide(
            b.squad
              .map((id) => cands.get(id))
              .filter((c): c is SquadCandidate => Boolean(c)),
            11,
          );
          return [
            b.code,
            {
              feasible: side.feasible,
              xi: side.xii.map((p) => ({ id: p.id, name: p.name })),
              battingValue: side.battingValue,
              bowlingValue: side.bowlingValue,
              coverage: side.composition.phaseCoverage,
              gaps: side.gaps,
            },
          ];
        }),
      )
    : null;

  const evaluation = s?.done
    ? A.evaluateAuctionSquads(
        s.bidders,
        new Map(
          ps.map((p) => [
            p.id,
            {
              id: p.id,
              name: p.name,
              role: p.role,
              overseas: p.overseas,
              rating: p.rating,
              valueCr: p.marketCr,
              paidCr: paidByLot.get(p.id) ?? 0,
              phase: p.phase,
            },
          ]),
        ),
        reports,
      )
    : null;

  const publicState = s
    ? {
        ...s,
        lots: s.lots.map((l, idx) => {
          const maskIdentity = hideIdentity && idx >= s.index;
          return {
            ...l,
            name: maskIdentity ? `Mystery Lot #${idx + 1}` : l.name,
            team: maskIdentity ? null : l.team,
            rating: hideRatings ? 0 : l.rating,
            valueCr: hideRatings ? 0 : l.valueCr,
          };
        }),
      }
    : null;

  const owner = d.owners.find((o) => o.token === token);
  return {
    revision: d.revision,
    solo: d.solo,
    spectator: !owner,
    seasonMode: d.seasonMode,
    visibility: d.visibility,
    difficulty: d.difficulty,
    rtmEnabled: d.rtmEnabled,
    rtmLeft: d.rtmLeft,
    passed: d.passed,
    events: d.events,
    reports,
    evaluation,
    tournament: d.tournament,
    matches: d.matches,
    code: d.code,
    host: token === d.host,
    you: owner?.team ?? "SPEC",
    owners: d.owners.map((o) => ({
      name: o.name,
      team: o.team,
      retained: o.retained,
      you: o.token === token,
    })),
    spectatorCount: d.spectators.length,
    rules: d.rules,
    state: publicState,
    price: d.price,
    leader: d.leader,
    deadline: d.deadline,
    serverNow: Date.now(),
    paused: d.paused,
    pauseLeft: d.pauseLeft,
    bids: d.bids,
    log: d.log,
    nominator: d.owners[d.nominator]?.team ?? d.owners[0].team,
    meta: s ? snapshotMeta() : { version: "pending", ratedThrough: null, dataCutoff: null },
    affordable: s
      ? Object.fromEntries(s.bidders.map((b) => [b.code, maxBid(d, b)]))
      : null,
    archetypes: A.FRANCHISE_ARCHETYPES,
    revealedAttributes: s?.done
      ? Object.fromEntries(ps.map((p) => [p.id, p.attributes]))
      : undefined,
  };
}

// Advance bidding even while every client is briefly backgrounded.
const auctionClock = setInterval(() => {
  for (const [code, draft] of drafts) {
    if (Date.now() - draft.lastActive > 7200000) {
      drafts.delete(code);
      continue;
    }
    try {
      const before = fingerprint(draft);
      tick(draft);
      if (before !== fingerprint(draft)) persist(draft);
    } catch (error) {
      console.error("Auction timer failed", error);
    }
  }
}, 500);
auctionClock.unref();

// Solo checkpoints travel encrypted with the owner, avoiding server-instance affinity.
function checkpointKey() {
  const secret =
    process.env.ADMIN_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "cricfield-solo-checkpoint-default-v1";
  return createHash("sha256").update("cricfield-solo-checkpoint-v1|" + secret).digest();
}
export function checkpoint(code: string): string | undefined {
  const d = locate(code);
  if (!d?.solo || !process.env.VERCEL) return undefined;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", checkpointKey(), iv);
  const data = Buffer.concat([cipher.update(deflateSync(Buffer.from(JSON.stringify(d)))), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
export function restoreCheckpoint(value: string, code: string, token: string) {
  if (value.length > 1500000) fail("invalid_checkpoint");
  let d: Draft;
  try {
    const bytes = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", checkpointKey(), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    d = JSON.parse(inflateSync(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]), { maxOutputLength: 2000000 }).toString());
  } catch { return fail("invalid_checkpoint"); }
  if (!d.solo || d.code !== code.toUpperCase() || !d.owners.some(o => o.token === token))
    fail("invalid_checkpoint");
  if (Date.now() - d.lastActive > 7200000) fail("room_expired");
  drafts.set(d.code, d);
  saveLiveState("auction", d.code, d, d.lastActive + 7200000);
}
