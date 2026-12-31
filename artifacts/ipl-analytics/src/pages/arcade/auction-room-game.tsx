import {
  acceptsLiveSnapshot,
  serverClockOffset,
} from "@/lib/arcade/live-snapshot";
import { useEffect, useMemo, useRef, useState } from "react";
import { auction as A } from "@workspace/arcade-rules";
import { GameShell } from "@/components/arcade/kit";
import { api } from "@/lib/arcade/client";
import "./auction-workspace.css";
import { useSearch } from "wouter";
import { Link } from "@/components/site-link";
import { OfficialAuctionReadiness } from "@/components/retention/auction-readiness";
import { TEAM_REGISTRY, type TeamCode } from "@/lib/team-context";
import { ArrowRight, BarChart3, Binoculars, ChevronRight, ClipboardList, Copy, Eye, FastForward, Gavel, Link2, Maximize2, Pause, Play, Target, Users, Volume2, VolumeX } from "lucide-react";
import "./auction-arena.css";

const ROLE_LABEL: Record<A.Role, string> = { BAT: "Batter", WK: "Wicketkeeper", AR: "All-rounder", BOWL: "Bowler" };

/** Circular countdown for the live lot. */
function BidRing({ deadline, paused, pauseLeft, offset, total }: { deadline: number; paused: boolean; pauseLeft: number; offset: number; total: number }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => redraw((v) => v + 1), 200);
    return () => clearInterval(timer);
  }, [paused, deadline]);
  const ms = Math.max(0, paused ? pauseLeft : deadline - Date.now() - offset);
  const seconds = Math.ceil(ms / 1000);
  const r = 58, c = 2 * Math.PI * r, frac = Math.min(1, ms / 1000 / Math.max(1, total));
  return (
    <div className="ar-ring" role="timer" aria-label={paused ? "Auction paused" : `${seconds} seconds remaining`}>
      <svg viewBox="0 0 140 140">
        <circle cx="70" cy="70" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="9" />
        <circle cx="70" cy="70" r={r} fill="none" stroke={seconds <= 5 ? "#f43f5e" : "#facc15"} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 70 70)" />
      </svg>
      <div><b>{paused ? "II" : `00:${String(seconds).padStart(2, "0")}`}</b><small>{paused ? "PAUSED" : "SECONDS"}</small></div>
    </div>
  );
}
type Player = {
  id: string;
  name: string;
  team: string | null;
  role: A.Role;
  overseas: boolean;
  country: string | null;
  age: number | null;
  photo: string | null;
  contractCr: number | null;
  marketCr: number;
  marketLow: number;
  marketHigh: number;
  rating: number;
  baseCr: number;
  confidence: string;
  availability: string;
  /** IPL 2027 mode: position, set and status on the official BCCI list. */
  listSrNo?: number;
  setNo?: number;
  setCode?: string;
  coverage?: string;
  bowlingType: string;
  phase: {
    powerplay: number | null;
    middle: number | null;
    death: number | null;
  };
  seasons: {
    season: number;
    matches: number;
    batRuns: number;
    batBalls: number;
    wickets: number;
    bowlBalls: number;
    bowlRuns: number;
  }[];
};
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
  checkpoint?: string;
  revision: number;
  solo: boolean;
  spectator?: boolean;
  spectatorCount?: number;
  seasonMode?: A.SeasonMode;
  visibility?: A.VisibilityMode;
  difficulty?: A.DifficultyMode;
  rtmEnabled?: boolean;
  rtmLeft?: Record<string, number>;
  passed?: string[];
  events?: { id: string; at: number; kind: string; text: string }[];
  evaluation?: A.FranchiseEvaluation[] | null;
  tournament?: A.TournamentSimulation | null;
  matches?: A.SimulatedMatchResult[];
  archetypes?: Record<string, { archetype: A.AiArchetype; label: string; description: string }>;
  reports?: Record<
    string,
    {
      feasible: boolean;
      xi: { id: string; name: string }[];
      battingValue: number;
      bowlingValue: number;
      coverage: { powerplay: number; middle: number; death: number };
      gaps: string[];
    }
  > | null;
  code: string;
  token?: string;
  host: boolean;
  you: string;
  owners: { name: string; team: string; retained: string[]; you: boolean }[];
  rules: Rules;
  state: A.AuctionState | null;
  price: number;
  leader: string | null;
  deadline: number;
  serverNow: number;
  paused: boolean;
  pauseLeft: number;
  bids: { team: string; price: number; at: number }[];
  log: {
    lotId: string;
    winner: string | null;
    priceCr: number;
    bids: { team: string; price: number; at: number }[];
  }[];
  affordable: Record<string, number> | null;
  nominator: string;
  meta: { ratedThrough: number | null; dataCutoff: string | null };
};
function playAuctionSound(kind: "bid" | "sold" | "unsold") {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === "bid") {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(680, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else if (kind === "sold") {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } else {
      osc.frequency.setValueAtTime(240, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    }
  } catch { /* audio optional */ }
}
const money = (v: number) => `â‚¹${v.toFixed(2)} Cr`;
const LOGO: Record<string, string> = {
  CSK: "csk logo.png",
  MI: "mi logo.jpg",
  RCB: "rcb logo.png",
  KKR: "kkr logo.png",
  SRH: "srh logo.jpg",
  RR: "rr logo.png",
  DC: "dc logo.jpg",
  GT: "gt logo.png",
  LSG: "lsg logo.jpg",
  PBKS: "pbks logo.png",
};
function BidClock({
  deadline,
  paused,
  pauseLeft,
  offset,
}: {
  deadline: number;
  paused: boolean;
  pauseLeft: number;
  offset: number;
}) {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => redraw((value) => value + 1), 200);
    return () => clearInterval(timer);
  }, [paused, deadline]);
  const seconds = Math.max(
    0,
    Math.ceil((paused ? pauseLeft : deadline - Date.now() - offset) / 1000),
  );
  return (
    <div
      className="aw-clock"
      role="timer"
      aria-label={paused ? "Auction paused" : `${seconds} seconds remaining`}
    >
      {paused ? "Pause" : seconds}
      <small>seconds</small>
    </div>
  );
}

export default function AuctionRoomGame() {
  const params = new URLSearchParams(useSearch());
  const teamParam = (params.get("team") ?? "CSK").toUpperCase();
  const codeParam = (params.get("code") ?? "").toUpperCase();
  if (params.get("readiness") === "2027") {
    return <OfficialAuctionReadiness team={teamParam} />;
  }
  return <HistoricalAuctionRoom initialTeam={teamParam} initialCode={codeParam} />;
}

function HistoricalAuctionRoom({ initialTeam, initialCode }: { initialTeam: string; initialCode: string }) {
  const [selectedTeam, setSelectedTeam] = useState(A.FRANCHISES.some(({ code }) => code === initialTeam) ? initialTeam : "CSK");
  const [draft, setDraft] = useState<Draft | null>(null),
    [token, setToken] = useState(""),
    [pool, setPool] = useState<Player[]>([]),
    [poolLoading, setPoolLoading] = useState(false),
    [entering, setEntering] = useState<"solo" | "create" | "join" | "spectate" | null>(null),
    [name, setName] = useState(""),
    [code, setCode] = useState(initialCode),
    [seasonMode, setSeasonMode] = useState<A.SeasonMode>("ipl-2027"),
    [visibility, setVisibility] = useState<A.VisibilityMode>("competitive"),
    [difficulty, setDifficulty] = useState<A.DifficultyMode>("pro"),
    [muted, setMuted] = useState(true),
    [banner, setBanner] = useState<{ kind: "sold" | "unsold"; title: string; sub: string } | null>(null),
    [simOpponent, setSimOpponent] = useState("MI"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [offset, setOffset] = useState(0),
    [query, setQuery] = useState(""),
    [role, setRole] = useState("All"),
    [nation, setNation] = useState("All"),
    [status, setStatus] = useState("All"),
    [tab, setTab] = useState("Pool"),
    [detail, setDetail] = useState("Overview"),
    [watch, setWatch] = useState<string[]>([]),
    [scout, setScout] = useState<string | null>(null),
    [maxBase, setMaxBase] = useState("All"),
    [retentionOpen, setRetentionOpen] = useState(false),
    [allSetsOpen, setAllSetsOpen] = useState(false),
    [expandedSet, setExpandedSet] = useState<string | null>(null),
    [liveFeedMode, setLiveFeedMode] = useState<"sse" | "polling">("polling"),
    [side, setSide] = useState("Live Activity");
  const openBoard = (t: string) => {
    setTab(t);
    document.getElementById("ar-board")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const checkpoint = useRef<string | undefined>(undefined);
  const generation = useRef(0),
    lock = useRef(false),
    latest = useRef<Draft | null>(null);
  const poolRequest = useRef<Promise<Player[]> | null>(null),
    poolCacheKey = useRef<string>("");
  const poolVis = draft?.state?.done ? "analyst" : (draft?.visibility ?? visibility);
  const poolSeason = (draft?.seasonMode ?? seasonMode) === "ipl-2027" ? "ipl-2027" : "";
  function loadPool(force = false): Promise<Player[]> {
    const cacheKey = `${poolVis}|${poolSeason}`;
    if (!force && poolCacheKey.current === cacheKey && pool.length) return Promise.resolve(pool);
    if (poolRequest.current) return poolRequest.current;
    setPoolLoading(true);
    poolRequest.current = api<{ players: Player[] }>(`/draft/pool?visibility=${encodeURIComponent(poolVis)}${poolSeason ? `&season=${poolSeason}` : ""}`, {
      timeoutMs: 30000,
    })
      .then((r) => {
        if (!Array.isArray(r.players) || !r.players.length)
          throw new Error(
            "The player pool is unavailable. Please retry loading players.",
          );
        poolCacheKey.current = cacheKey;
        setPool(r.players);
        return r.players;
      })
      .finally(() => {
        poolRequest.current = null;
        setPoolLoading(false);
      });
    return poolRequest.current;
  }
  useEffect(() => {
    if (draft?.code) void loadPool().catch((e) => setError(e.message));
  }, [draft?.code, poolVis, poolSeason]);
  function receive(r: Draft, sentAt: number, epoch: number) {
    if (epoch !== generation.current) return;
    if (
      latest.current?.code === r.code &&
      !acceptsLiveSnapshot(latest.current, r)
    )
      return;
    const prev = latest.current;
    const changed =
      prev?.code !== r.code ||
      prev?.revision !== r.revision;
    if (prev && r.log.length > prev.log.length) {
      const settled = r.log[r.log.length - 1];
      const pName = pool.find((x) => x.id === settled.lotId)?.name ?? settled.lotId;
      if (settled.winner) {
        if (!muted) playAuctionSound("sold");
        setBanner({ kind: "sold", title: `SOLD TO ${settled.winner}`, sub: `${pName} Â· ${money(settled.priceCr)}` });
      } else {
        if (!muted) playAuctionSound("unsold");
        setBanner({ kind: "unsold", title: "UNSOLD", sub: pName });
      }
      setTimeout(() => setBanner(null), 3200);
    } else if (prev && r.bids.length > prev.bids.length && !muted) {
      playAuctionSound("bid");
    }
    checkpoint.current = r.checkpoint;
    try {
      if (r.checkpoint) localStorage.setItem("cricfield-solo-draft", JSON.stringify({ code: r.code, token: r.token ?? (JSON.parse(localStorage.getItem("cricfield-solo-draft") ?? "null")?.token || token), checkpoint: r.checkpoint }));
    } catch { /* Games remain playable when browser storage is unavailable. */ }
    latest.current = r;
    if (changed) setDraft(r);
    const nextOffset = serverClockOffset(r.serverNow, sentAt, Date.now());
    setOffset((previous) =>
      Math.abs(previous - nextOffset) > 20 ? nextOffset : previous,
    );
  }
  useEffect(() => {
    let alive = true;
    const ctl = new AbortController(),
      epoch = generation.current;
    try {
      const saved = JSON.parse(
        localStorage.getItem("cricfield-solo-draft") ?? sessionStorage.getItem("cricfield-live-draft") ?? "null",
      );
      if (saved) {
        const sentAt = Date.now();
        setToken(saved.token);
        api<Draft>(
          "/draft/resume",
          { signal: ctl.signal, body: { code: saved.code, token: saved.token, checkpoint: saved.checkpoint } },
        )
          .then((r) => {
            if (alive) receive(r, sentAt, epoch);
          })
          .catch((e) => {
            if (alive) setError((e as Error).message);
            try {
              localStorage.removeItem("cricfield-solo-draft");
              sessionStorage.removeItem("cricfield-live-draft");
            } catch {}
          });
      }
    } catch {
      /* Storage is optional. */
    }
    return () => {
      alive = false;
      ctl.abort();
    };
  }, []);
  useEffect(() => {
    if (!draft || !token) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout> | undefined;
    const epoch = generation.current,
      ctl = new AbortController();
    const refresh = async () => {
      if (lock.current) { timer = setTimeout(() => void refresh(), 1200); return; }
      lock.current = true;
      const sentAt = Date.now();
      try {
        const r = await api<Draft>(
          "/draft/resume",
          { signal: ctl.signal, body: { code: draft.code, token, checkpoint: checkpoint.current } },
        );
        if (alive) receive(r, sentAt, epoch);
      } catch (e) {
        if (alive && (e as Error).name !== "AbortError")
          setError((e as Error).message);
      } finally {
        lock.current = false;
        if (alive) timer = setTimeout(() => void refresh(), 2200);
      }
    };

    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      try {
        es = new EventSource(`/api/arcade/draft/${encodeURIComponent(draft.code)}/events?token=${encodeURIComponent(token)}`);
        es.onopen = () => {
          if (alive) setLiveFeedMode("sse");
        };
        es.onmessage = (ev) => {
          if (!alive) return;
          try {
            const parsed = JSON.parse(ev.data) as Draft;
            receive(parsed, Date.now(), epoch);
          } catch {
            /* ignore malformed SSE frame */
          }
        };
        es.onerror = () => {
          if (!alive) return;
          setLiveFeedMode("polling");
          es?.close();
          es = null;
          if (!timer) void refresh();
        };
      } catch {
        setLiveFeedMode("polling");
        void refresh();
      }
    } else {
      void refresh();
    }

    return () => {
      alive = false;
      es?.close();
      ctl.abort();
      clearTimeout(timer);
    };
  }, [draft?.code, token]);
  async function enter(kind: "solo" | "create" | "join" | "spectate") {
    if (lock.current) return;
    lock.current = true;
    const epoch = ++generation.current;
    setEntering(kind);
    setBusy(true);
    setError("");
    const sentAt = Date.now();
    const isJoin = kind === "join" || kind === "spectate";
    try {
      const r = await api<Draft>(
        isJoin ? "/draft/join" : "/draft/create",
        {
          body: {
            name: name.trim() || "Cricket fan",
            ...(isJoin
              ? { code: code.trim().toUpperCase(), spectator: kind === "spectate" }
              : { solo: kind === "solo", seasonMode, visibility, difficulty, team: selectedTeam }),
          },
        },
      );
      if (epoch !== generation.current) return;
      setToken(r.token!);
      receive(r, sentAt, epoch);
      try {
        sessionStorage.setItem(
          "cricfield-live-draft",
          JSON.stringify({ code: r.code, token: r.token }),
        );
      } catch {}
    } catch (e) {
      if (epoch === generation.current) setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
      setEntering(null);
    }
  }
  async function act(type: string, body: Record<string, unknown> = {}) {
    if (!draft || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const sentAt = Date.now(),
      epoch = generation.current;
    try {
      if (type === "start") await loadPool();
      const r = await api<Draft>(`/draft/${draft.code}/action`, {
        body: { token, type, checkpoint: checkpoint.current, ...body },
      });
      receive(r, sentAt, epoch);
    } catch (e) {
      if (epoch === generation.current) setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const state = draft?.state,
    me = state?.bidders.find((b) => b.code === draft?.you),
    owner = draft?.owners.find((o) => o.you),
    lot = state && !state.done ? state.lots[state.index] : null;
  const player = pool.find((p) => p.id === (scout ?? lot?.id)) ?? null,
    byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const selected = pool.filter((p) => owner?.retained.includes(p.id)),
    retainedCost = selected.reduce((s, p) => s + (p.contractCr ?? 0), 0);
  const safe = me && draft?.affordable ? draft.affordable[me.code] : 0;
  const need =
    player && me && state
      ? Math.max(0, state.config.plan[player.role] - me.roles[player.role])
      : 0;
  const franchiseValue = player ? player.marketCr * (need > 0 ? 1.2 : 0.75) : 0;
  const safeAdvice =
    player &&
    me &&
    state &&
    A.canBid(
      me,
      { ...player, valueCr: player.marketCr },
      state.config,
      player.baseCr,
    )
      ? Math.min(safe, franchiseValue)
      : 0;
  const nextBid = lot && draft ? (draft.leader ? A.nextPrice(draft.price) : lot.baseCr) : null;
  const canAffordNextBid = !!(lot && me && state && nextBid != null && A.canBid(me, lot, state.config, nextBid));
  const advisor = !draft || !lot || !me || !state || draft.spectator ? null
    : draft.paused ? { action: "WAIT", reason: "The auction is paused." }
    : draft.passed?.includes(draft.you) ? { action: "PASS", reason: "You have passed on this player." }
    : draft.leader === draft.you ? { action: "WAIT", reason: "You already lead the bidding." }
    : !canAffordNextBid ? { action: "PASS", reason: "The next bid exceeds your available budget or squad capacity." }
    : Math.max(0, state.config.plan[lot.role] - me.roles[lot.role]) === 0
      ? { action: "WAIT", reason: "Your squad already covers this role." }
      : draft.visibility === "analyst" && player?.id === lot.id && nextBid != null && nextBid <= safeAdvice
        ? { action: "BID", reason: "This fills an open role within your current bid ceiling." }
        : { action: "WAIT", reason: "This role is open. Check the price and alternatives before bidding." };
  const hidden = draft?.visibility === "mystery" && !state?.done && (!scout || scout === lot?.id);
  const retainedIds = new Set(draft?.owners.flatMap((o) => o.retained) ?? []);
  const availableIds = new Set(
    state?.lots.slice(state.index + (state.done ? 0 : 1)).map((l) => l.id) ??
      [],
  );
  const resultById = new Map(state?.results.map((r) => [r.lotId, r]) ?? []);
  const setSummaries = useMemo(() => {
    if (!state) return [];
    const groups = new Map<string, { code: string; lots: A.AuctionState["lots"]; sold: number; unsold: number; active: boolean }>();
    state.lots.forEach((l, idx) => {
      const pMeta = byId.get(l.id);
      const setCode = pMeta?.setCode ?? (l.role || "POOL");
      const cur = groups.get(setCode) ?? { code: setCode, lots: [], sold: 0, unsold: 0, active: false };
      cur.lots.push(l);
      const res = resultById.get(l.id);
      if (res?.winner) cur.sold++;
      else if (res) cur.unsold++;
      if (!state.done && idx === state.index) cur.active = true;
      groups.set(setCode, cur);
    });
    return [...groups.values()];
  }, [state, byId, resultById]);
  const auctioneerCallout = !lot || state?.done
    ? "Auction room ready."
    : draft?.paused
      ? "Auctioneer paused the clock."
      : draft?.leader
        ? `${money(draft.price)} with ${A.FRANCHISES.find((f) => f.code === draft.leader)?.name ?? draft.leader}. ${nextBid != null ? `${money(nextBid)}, anyone?` : ""}`
        : `Opening at ${money(lot.baseCr)} — waiting for opening bid.`;
  const filtered = pool.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) &&
      (role === "All" || p.role === role) &&
      (nation === "All" || p.country === nation) &&
      (maxBase === "All" || p.baseCr <= Number(maxBase)) &&
      (tab !== "Watchlist" || watch.includes(p.id)) &&
      (tab !== "Purchased" || resultById.get(p.id)?.winner === me?.code) &&
      (status === "All" ||
        (status === "Bidding"
          ? lot?.id === p.id
          : status === "Sold"
            ? Boolean(resultById.get(p.id)?.winner)
            : status === "Unsold"
              ? resultById.has(p.id) && !resultById.get(p.id)?.winner
              : availableIds.has(p.id))),
  );
  const summary = (b: A.Bidder) => {
    const ps = b.squad
      .map((id) => byId.get(id))
      .filter((p): p is Player => Boolean(p));
    return {
      rating: ps.length
        ? Math.round(ps.reduce((s, p) => s + p.rating, 0) / ps.length)
        : 0,
      spin: ps.filter((p) => /spin/i.test(p.bowlingType)).length,
      pace: ps.filter((p) => /pace|fast|medium/i.test(p.bowlingType)).length,
      death: ps.filter((p) => p.phase.death != null && p.phase.death > 0)
        .length,
      bat: ps.filter((p) => p.role !== "BOWL").length,
      issues: A.squadValid(state!, b.code).issues,
    };
  };
  return (
    <GameShell game="auction-room" theme="theme-auction aw-page" wide>
      <header className="aw-banner ar-hero">
        <Gavel className="ar-hero-gavel" aria-hidden="true" />
        <div>
          <h1>THE <em>AUCTION ARENA</em></h1>
          <p>Your Franchise. Your Purse. Your Legacy.</p>
        </div>
        <div className="ar-hero-right">
          {draft?.state && !draft.state.done && <span className={`ar-live${draft.paused ? " paused" : ""}`}><i />{draft.paused ? "PAUSED" : "LIVE AUCTION"}</span>}
          {draft?.state?.done && <span className="ar-live paused">AUCTION COMPLETE</span>}
          <small>{draft?.seasonMode === "ipl-2027" || (!draft && seasonMode === "ipl-2027") ? `IPL 2027 Â· Mock Auction${draft?.state ? ` (${draft.state.lots.length} lots)` : ""}` : "Mock Auction"}</small>
          {draft && !draft.state && (
            <div className="aw-room-code">
              ROOM <strong>{draft.code}</strong>
              <button onClick={() => navigator.clipboard?.writeText(draft.code)}>Copy code</button>
            </div>
          )}
        </div>
      </header>
      {error && (
        <div className="aw-error" role="alert">
          {error.replaceAll("_", " ")}
          {pool.length === 0 && (
            <button
              onClick={() => {
                setError("");
                loadPool()
                  .then(() => undefined)
                  .catch((e) => setError(e.message));
              }}
            >
              Retry loading players
            </button>
          )}
        </div>
      )}
      {!draft ? (
        <section className="aw-entry">
          <div className="aw-entry-head">
            <span className="aw-eyebrow">CRICFIELD AUCTION ARENA</span>
            <h2>Your franchise. Your strategy. Your auction.</h2>
            <p>
              Take control of an IPL franchise and compete against nine recruitment teams.
            </p>
          </div>
          <div className="aw-mode-grid" role="group" aria-label="Select auction mode">
            {([
              ["ipl-2027", "IPL 2027 Mock", "Official revised auction list in set order with official reserve prices, real retained cores & purses. Bids are simulated"],
              ["mega", "Mega Auction", "Equal â‚¹120 Cr purse, fresh pool, 2 RTM cards per franchise"],
              ["quick", "Auction Sprint", "Curated 75-player fast draft for 15-minute sessions"],
              ["mystery", "Mystery Auction", "Hidden identities during bidding â€” scout by stats alone"],
              ["historical", "Historical Replay", "Replay historical IPL auction pools with era cutoffs"],
              ["custom", "Custom Rules", "Configure custom purse, squad limits, timer & RTM"],
            ] as const).map(([id, title, desc]) => (
              <button
                key={id}
                type="button"
                className={`aw-mode-card ${seasonMode === id ? "active" : ""}`}
                aria-pressed={seasonMode === id}
                onClick={() => {
                  setSeasonMode(id);
                  if (id === "mystery") setVisibility("mystery");
                  else if (visibility === "mystery") setVisibility("competitive");
                }}
              >
                <strong>{title}</strong>
                <span>{desc}</span>
              </button>
            ))}
          </div>
          <fieldset className="ar-franchise-picker" id="arena-franchise">
            <legend>Choose your franchise</legend>
            <div>
              {A.FRANCHISES.map(({ code }) => (
                <label key={code} style={{ "--tc": TEAM_REGISTRY[code as TeamCode]?.accent ?? "#facc15" } as React.CSSProperties}>
                  <input type="radio" name="arena-franchise" value={code} checked={selectedTeam === code} onChange={() => setSelectedTeam(code)} />
                  <span><img src={`/${LOGO[code]}`} alt="" />{code}</span>
                </label>
              ))}
            </div>
            {seasonMode === "ipl-2027" && <Link href={`/mock-auction?readiness=2027&team=${selectedTeam}`}>
              Inspect {selectedTeam} retained squad and purse
            </Link>}
          </fieldset>
          <div className="aw-lobby-options">
            <label>
              Your name
              <input
                value={name}
                maxLength={24}
                placeholder="Franchise Owner"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Intelligence Visibility
              <select
                value={visibility}
                disabled={seasonMode === "mystery"}
                onChange={(e) => setVisibility(e.target.value as A.VisibilityMode)}
              >
                <option value="competitive">Competitive (Hidden Ratings)</option>
                <option value="analyst">Analyst (Full Scout Ranges)</option>
                <option value="mystery">Mystery (Hidden Identity)</option>
              </select>
            </label>
            <label>
              AI Difficulty
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as A.DifficultyMode)}
              >
                <option value="casual">Casual</option>
                <option value="pro">Pro</option>
                <option value="championship">Championship</option>
              </select>
            </label>
          </div>
          <div className="aw-actions">
            <button disabled={busy} onClick={() => void enter("solo")}>
              {entering === "solo" ? "Preparing Arena..." : `Play Now Â· ${selectedTeam}`}
            </button>
            <button disabled title="Multiplayer shared storage is being prepared" onClick={() => void enter("create")}>
              {entering === "create"
                ? "Creating room..."
                : "Multiplayer · Coming soon"}
            </button>
          </div>
          <form
            className="aw-join-form"
            onSubmit={(e) => {
              e.preventDefault();
              void enter("join");
            }}
          >
            <input
              aria-label="Eight-character room code"
              placeholder="8-char Room Code"
              required
              pattern="[A-Fa-f0-9]{8}"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button disabled title="Multiplayer shared storage is being prepared">
              {entering === "join" ? "Joining..." : "Join as Franchise"}
            </button>
            <button
              type="button"
              className="aw-ghost"
              disabled
              onClick={() => void enter("spectate")}
            >
              {entering === "spectate" ? "Joining..." : "Spectate"}
            </button>
          </form>
          <p className="aw-note">
            IPL 2027 uses the available auction registry and retention baseline. Every bid and result in the Arena is simulated.
          </p>
        </section>
      ) : !state ? (
        <section className="aw-setup">
          <div className="aw-steps">
            <b>01 Choose</b>
            <b>02 Retain</b>
            <span>03 Auction</span>
            <span>04 Review</span>
          </div>
          <h2>Claim your franchise</h2>
          <div className="aw-franchises">
            {A.FRANCHISES.map((f) => (
              <button
                key={f.code}
                disabled={
                  busy || draft.owners.some((o) => !o.you && o.team === f.code)
                }
                aria-pressed={draft.you === f.code}
                onClick={() => void act("setup", { team: f.code })}
              >
                <img src={`/${LOGO[f.code]}`} alt="" />
                <strong>{f.code}</strong>
                <small>
                  {draft.owners.find((o) => o.team === f.code)?.name ??
                    "Bot franchise"}
                </small>
              </button>
            ))}
          </div>
          <div className="aw-setup-grid">
            <section className="aw-panel">
              <h2>
                Retain your core <small>{selected.length}/6</small>
              </h2>
              <p>
                Retain up to six players from the current snapshot franchise.
                Their recorded contracts are deducted from your game purse.
              </p>
              {poolLoading && (
                <p role="status">
                  Loading player data. You can choose your franchise while it
                  loads.
                </p>
              )}
              <div className="aw-retention-list">
                {pool
                  .filter((p) => p.team === draft.you)
                  .map((p) => (
                    <label key={p.id}>
                      <input
                        type="checkbox"
                        disabled={
                          busy ||
                          p.contractCr == null ||
                          (!owner?.retained.includes(p.id) &&
                            selected.length >= 6)
                        }
                        checked={owner?.retained.includes(p.id) ?? false}
                        onChange={() =>
                          void act("setup", {
                            retained: owner?.retained.includes(p.id)
                              ? owner.retained.filter((id) => id !== p.id)
                              : [...(owner?.retained ?? []), p.id],
                          })
                        }
                      />
                      {p.photo && <img src={p.photo} alt="" />}
                      <span>
                        {p.name}
                        <small>
                          {p.role} Â· {p.overseas ? "Overseas" : "Indian"}
                        </small>
                      </span>
                      <strong>
                        {p.contractCr == null
                          ? "No contract"
                          : money(p.contractCr)}
                      </strong>
                    </label>
                  ))}
              </div>
            </section>
            <section className="aw-panel">
              <h2>Auction rules</h2>
              <p>
                Data snapshot:{" "}
                {draft.meta.ratedThrough ?? "Loads when the auction starts"}.
                Unsupported auction years are not offered.
              </p>
              {(
                [
                  ["purse", "Starting purse (Cr)", 40, 200],
                  ["slots", "Maximum squad", 11, 25],
                  ["minSlots", "Minimum squad", 11, 25],
                  ["maxOverseas", "Overseas cap", 0, 8],
                ] as const
              ).map(([key, label, min, max]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min={min}
                    max={max}
                    disabled={!draft.host || busy}
                    key={draft.rules[key]}
                    defaultValue={draft.rules[key]}
                    onBlur={(e) =>
                      void act("setup", {
                        rules: {
                          ...draft.rules,
                          [key]: Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
              <label>
                Bidding timer
                <select
                  disabled={!draft.host || busy}
                  value={draft.rules.seconds}
                  onChange={(e) =>
                    void act("setup", {
                      rules: {
                        ...draft.rules,
                        seconds: Number(e.target.value),
                      },
                    })
                  }
                >
                  {[15, 20, 25, 30].map((v) => (
                    <option key={v} value={v}>
                      {v} seconds
                    </option>
                  ))}
                </select>
              </label>
              <div className="aw-budget">
                <small>After retentions</small>
                <strong>{money(draft.rules.purse - retainedCost)}</strong>
              </div>
              <p>
                Late bids extend the clock to five seconds. Keep â‚¹0.30 Cr for
                each remaining minimum slot. Bid ladder: â‚¹0.10 / â‚¹0.20 / â‚¹0.25
                Cr.
              </p>
              <h3>At your table</h3>
              {draft.owners.map((o) => (
                <p key={o.team}>
                  {o.team} Â· {o.name} Â· {o.retained.length} retained
                </p>
              ))}
              {draft.host ? (
                <button disabled={busy} onClick={() => void act("start")}>
                  {busy ? "Preparing auction..." : "Start live auction"}
                </button>
              ) : (
                <p>Waiting for the host to start.</p>
              )}
            </section>
          </div>
        </section>
      ) : (
        <>
          <div className="ar-bar">
            <span className="ar-chip">Room: <b>{draft.code}</b>
              <button className="ar-icon-btn" aria-label="Copy room code" onClick={() => navigator.clipboard?.writeText(draft.code)}><Copy size={13} /></button>
            </span>
            <span className="ar-chip">Mode: <b>{draft.seasonMode === "ipl-2027" ? "IPL 2027 Mock" : (draft.seasonMode ?? "mega").toUpperCase()}</b></span>
            <span className="ar-chip"><Users size={13} /> Humans: <b>{draft.owners.length}/10</b></span>
            {draft.spectatorCount ? <span className="ar-chip"><Eye size={13} /> Spectators: <b>{draft.spectatorCount}</b></span> : null}
            <span className="ar-chip">{(draft.visibility ?? "competitive").toUpperCase()}</span>
            <span className="ar-chip ar-stream-chip">
              <span className="ar-dot" />
              {liveFeedMode === "sse" ? "SSE LIVE" : "LIVE SYNC"}
            </span>
            <span className="ar-grow" />
            {draft.host && !state.done && (
              <>
                <button className="ar-btn" onClick={() => void act(draft.paused ? "resume" : "pause")}>{draft.paused ? <Play size={14} /> : <Pause size={14} />}{draft.paused ? "Resume" : "Pause"}</button>
                <button className="ar-btn" onClick={() => void act("accelerate")}><FastForward size={14} />Accelerate</button>
                <button className="ar-btn" onClick={() => { if (window.confirm("End the auction and review the squads?")) void act("finish"); }}>End & review</button>
              </>
            )}
            <button className="ar-btn" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/arcade/auction-room?code=${draft.code}`)}><Link2 size={14} />Invite</button>
            <button className="ar-btn ar-sq" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute auction sounds" : "Mute auction sounds"}>{muted ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>
            <button className="ar-btn ar-sq" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}><Maximize2 size={15} /></button>
          </div>
          {banner && (
            <div className={`aw-gavel-banner ${banner.kind}`} role="status">
              <strong>{banner.title}</strong>
              <span>{banner.sub}</span>
            </div>
          )}
          {!state.done && me && <div className="ar-mobile-status" aria-label="Your franchise status">
            <strong>{me.code}</strong><span>{money(me.purseCr)}</span>
            <span>{Math.max(0, draft.rules.slots - me.squad.length)} vacancies</span>
            <span>{Math.max(0, draft.rules.maxOverseas - me.overseas)} overseas</span>
          </div>}
          <div className="ar-teams">
            {state.bidders.map((b) => {
              const t = TEAM_REGISTRY[b.code as TeamCode];
              return (
                <div key={b.code} className={`ar-team${b.code === draft.you ? " mine" : ""}${b.code === draft.leader ? " leading" : ""}`} style={{ "--tc": t?.accent ?? "#3aa8ff" } as React.CSSProperties}>
                  <img src={`/${LOGO[b.code]}`} alt="" />
                  <div>
                    <strong>{b.code}</strong>
                    <b>{money(b.purseCr)}</b>
                    <small>({b.squad.length}/{draft.rules.slots} · OS {b.overseas}/{draft.rules.maxOverseas})</small>
                    <span className="ar-purse-bar" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, Math.max(0, Math.round((b.purseCr / Math.max(1, draft.rules.purse)) * 100)))}%`, background: t?.accent ?? "#dfc28a" }} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {setSummaries.length > 1 && (
            <div className="ar-set-strip" aria-label="Auction sets">
              <button
                type="button"
                className="ar-btn ar-allsets-btn"
                onClick={() => {
                  const active = setSummaries.find((s) => s.active);
                  setExpandedSet(active?.code ?? setSummaries[0]?.code ?? null);
                  setAllSetsOpen(true);
                }}
              >
                All sets ({setSummaries.length})
              </button>
              <div className="ar-set-pills">
                {setSummaries.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    className={`ar-set-pill${s.active ? " active" : ""}`}
                    onClick={() => {
                      setExpandedSet(s.code);
                      setAllSetsOpen(true);
                    }}
                  >
                    <strong>{s.code}</strong>
                    <small>{s.sold + s.unsold}/{s.lots.length}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          {allSetsOpen && (
            <div className="ar-modal-backdrop" role="dialog" aria-modal="true" aria-label="All auction sets">
              <div className="ar-modal">
                <div className="ar-modal-head">
                  <div>
                    <h3>All sets &amp; lots</h3>
                    <small>{state.lots.length} players across {setSummaries.length} sets</small>
                  </div>
                  <button type="button" className="ar-btn" onClick={() => setAllSetsOpen(false)}>Close</button>
                </div>
                <div className="ar-modal-body">
                  {setSummaries.map((s) => {
                    const isOpen = expandedSet === s.code;
                    return (
                      <div key={s.code} className={`ar-set-group${s.active ? " active" : ""}`}>
                        <button
                          type="button"
                          className="ar-set-group-head"
                          aria-expanded={isOpen}
                          onClick={() => setExpandedSet(isOpen ? null : s.code)}
                        >
                          <span>
                            <strong>{s.code}</strong>
                            {s.active && <em className="ar-tag warn">Live Set</em>}
                          </span>
                          <small>{s.sold} sold · {s.unsold} unsold · {s.lots.length - s.sold - s.unsold} left</small>
                        </button>
                        {isOpen && (
                          <div className="ar-set-lot-list">
                            {s.lots.map((l) => {
                              const res = resultById.get(l.id);
                              const onBlock = !state.done && lot?.id === l.id;
                              const pName = byId.get(l.id)?.name ?? l.name;
                              return (
                                <div key={l.id} className="ar-set-lot-row">
                                  <span>{pName} <small>({ROLE_LABEL[l.role]})</small></span>
                                  <strong className={res?.winner ? "ar-green" : res ? "ar-muted" : onBlock ? "ar-gold" : ""}>
                                    {res?.winner ? `${res.winner} ${money(res.priceCr)}` : res ? "Unsold" : onBlock ? "On the block" : `Base ${money(l.baseCr)}`}
                                  </strong>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
          <div className="ar-grid">
            <aside className="ar-card ar-mine">
              <div className="ar-mine-head">
                <img src={`/${LOGO[draft.you]}`} alt="" />
                <div><small>MY FRANCHISE</small><strong>{A.FRANCHISES.find((f) => f.code === draft.you)?.name} ({draft.you})</strong></div>
              </div>
              <div className="ar-mine-stats">
                <div><small>Purse Remaining</small><b className="ar-gold">{money(me?.purseCr ?? 0)}</b></div>
                <div><small>Squad</small><b>{me?.squad.length ?? 0}/{draft.rules.slots}</b></div>
                <div><small>Overseas</small><b>{me?.overseas ?? 0}/{draft.rules.maxOverseas}</b></div>
              </div>
              <p className="ar-safe">Safe max bid <b>{money(safe)}</b></p>
              <h3 className="ar-h">SQUAD REQUIREMENTS</h3>
              <div className="ar-reqs">
                {me && Object.entries(state.config.plan).map(([r, n]) => {
                  const open = Math.max(0, n - me.roles[r as A.Role]);
                  const tag = open === 0 ? ["Covered", "ok"] : open === 1 ? ["Required", "warn"] : [`Critical Â· ${open}`, "bad"];
                  return <p key={r}><span>{ROLE_LABEL[r as A.Role]}</span><em className={`ar-tag ${tag[1]}`}>{tag[0]}</em></p>;
                })}
              </div>
              <button className="ar-row" onClick={() => setRetentionOpen(!retentionOpen)}><Users size={16} />My Squad ({me?.squad.length ?? 0})<ChevronRight size={16} /></button>
              {retentionOpen && (
                <div className="ar-squad">
                  {(["WK", "BAT", "AR", "BOWL"] as A.Role[]).map((rKey) => {
                    const rolePlayers = (me?.squad ?? []).filter((id) => (byId.get(id)?.role ?? "BAT") === rKey);
                    const needCount = me ? Math.max(0, state.config.plan[rKey] - me.roles[rKey]) : 0;
                    return (
                      <div key={rKey} className="ar-squad-group">
                        <div className="ar-squad-group-head">
                          <span>{ROLE_LABEL[rKey]} ({rolePlayers.length})</span>
                          <em className={`ar-tag ${needCount === 0 ? "ok" : "warn"}`}>
                            {needCount === 0 ? "✓ done" : `${needCount} to buy`}
                          </em>
                        </div>
                        {rolePlayers.map((id) => (
                          <p key={id}>
                            {byId.get(id)?.name ?? id}
                            <small>{resultById.has(id) ? money(resultById.get(id)!.priceCr) : "Kept"}</small>
                          </p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
              <button className="ar-row" onClick={() => openBoard("Watchlist")}><Target size={16} />Target List <span className="ar-blue">({watch.length})</span><ChevronRight size={16} /></button>
              <button className="ar-row" onClick={() => openBoard("Purchased")}><Gavel size={16} />Recent Purchases<ChevronRight size={16} /></button>
            </aside>

            <section className="ar-card ar-lot">
              {player ? (
                <>
                  <div className="ar-lot-top">
                    <span className="ar-lotno">ROOM ORDER {Math.min(state.index + 1, state.lots.length)} / {state.lots.length}</span>
                    {player.listSrNo != null && <span className="ar-set">OFFICIAL SERIAL {player.listSrNo}</span>}
                    {player.setCode && <span className="ar-set">SET {player.setCode}</span>}
                    {player.rating > 0 && !(draft.visibility === "competitive" && !state.done) && (
                      <span className="ar-form-pill">FORM {Math.min(99, Math.round(player.rating))}</span>
                    )}
                    {scout && scout !== lot?.id && <button type="button" className="ar-btn" onClick={() => setScout(null)}>Back to live player</button>}
                    {player.overseas && <span className="ar-os">OVERSEAS</span>}
                  </div>
                  <div className="ar-lot-body">
                    {banner && (
                      <div className={`ar-stamp ${banner.kind}`} aria-hidden="true">
                        <strong>{banner.title}</strong>
                      </div>
                    )}
                    <div className="ar-photo">
                      {hidden ? <span>?</span> : player.photo ? <img src={player.photo} alt={player.name} /> : <span>{player.name.split(" ").map((n) => n[0]).join("")}</span>}
                    </div>
                    <div className="ar-lot-copy">
                      <h2>{hidden ? (lot?.name ?? "Mystery Lot") : <>{player.name.split(" ")[0]}<br /><em>{player.name.split(" ").slice(1).join(" ")}</em></>}</h2>
                      <p className="ar-meta">{player.country ?? "Country unverified"} Â· {ROLE_LABEL[player.role]}{player.team && !hidden ? ` Â· Prev: ${player.team}` : ""}</p>
                      <div className="ar-price-row">
                        <div><small>Base Price</small><b className="ar-gold">{money(player.baseCr)}</b></div>
                        <div className="ar-ratings">
                          <small>CricField Ratings</small>
                          {draft.visibility === "competitive" && !state.done ? (
                            <p className="ar-hidden">Hidden until the hammer (Competitive)</p>
                          ) : (
                            <>
                              <p><b>{player.rating}</b><span>Scout rating</span></p>
                              <p><b className="ar-sm">{money(player.marketLow)}â€“{money(player.marketHigh)}</b><span>Model range</span></p>
                            </>
                          )}
                          <p><span>Evidence</span><b className="ar-green ar-sm">{player.confidence}</b></p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="ar-tabs">
                    {["Overview", "Three-year form", "Phase value"].map((t) => (
                      <button key={t} aria-pressed={detail === t} onClick={() => setDetail(t)}>{t}</button>
                    ))}
                  </div>
                  {detail === "Overview" ? (
                    <div className="ar-stats">
                      {(() => {
                        const s = player.seasons;
                        const runs = s.reduce((a, x) => a + x.batRuns, 0), balls = s.reduce((a, x) => a + x.batBalls, 0);
                        const wk = s.reduce((a, x) => a + x.wickets, 0), bb = s.reduce((a, x) => a + x.bowlBalls, 0), br = s.reduce((a, x) => a + x.bowlRuns, 0);
                        const games = s.reduce((a, x) => a + x.matches, 0);
                        if (!games) return <p className="ar-muted" style={{ gridColumn: "1 / -1", padding: "14px 0" }}>No IPL record in the last three seasons.</p>;
                        return (
                          <>
                            <div><small>Batting (last {s.length || 3} seasons)</small><b>{runs}</b><span>Runs Â· SR {balls ? ((runs / balls) * 100).toFixed(1) : "â€”"}</span></div>
                            <div><small>Bowling</small><b>{wk}</b><span>Wkts Â· Econ {bb ? ((br / bb) * 6).toFixed(1) : "â€”"}</span></div>
                            <div><small>IPL games</small><b>{games}</b><span>Matches</span></div>
                          </>
                        );
                      })()}
                    </div>
                  ) : detail === "Three-year form" ? (
                    <table className="ar-table">
                      <thead><tr><th>Season</th><th>Games</th><th>Runs</th><th>Wickets</th></tr></thead>
                      <tbody>{player.seasons.map((s) => <tr key={s.season}><td>{s.season}</td><td>{s.matches}</td><td>{s.batRuns}</td><td>{s.wickets}</td></tr>)}</tbody>
                    </table>
                  ) : (
                    <div className="ar-stats">
                      {Object.entries(player.phase).map(([phase, value]) => (
                        <div key={phase}><small>{phase}</small><b className="ar-sm">{value == null ? "No evidence" : value.toFixed(2)}</b><span>model contribution</span></div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <h2 className="ar-done">Auction finished. Review your squad below.</h2>
              )}
            </section>

            <section className="ar-card ar-bid">
              <h3 className="ar-h"><span className="ar-dot" />{state.done ? "AUCTION COMPLETE" : draft.paused ? "PAUSED" : "LIVE BID"}</h3>
              {lot && !state.done ? (
                <>
                  <BidRing deadline={draft.deadline} paused={draft.paused} pauseLeft={draft.pauseLeft} offset={offset} total={draft.rules.seconds} />
                  <p className="ar-callout" aria-live="polite">{auctioneerCallout}</p>
                  <small className="ar-muted">Current Bid</small>
                  <strong className="ar-bidval">{money(draft.price)}</strong>
                  <p className="ar-leading">Leading: {draft.leader ? <><img src={`/${LOGO[draft.leader]}`} alt="" /><b>{draft.leader}</b></> : <b>No bids yet</b>}</p>
                  {advisor && <p className="ar-advisor"><strong>{advisor.action}</strong> {advisor.reason}</p>}
                  {!draft.spectator && (() => {
                    const next = nextBid ?? lot.baseCr;
                    const canBid = (!scout || scout === lot.id) && !busy && !draft.paused && draft.leader !== draft.you && !draft.passed?.includes(draft.you) && canAffordNextBid;
                    return (
                      <div className="ar-bid-actions" aria-label="Bidding controls">
                        <button className="ar-bid-btn" disabled={!canBid} onClick={() => void act("bid", { expectedLot: lot.id, expectedPrice: draft.price })}>
                          <Gavel size={20} /><span>Bid {money(next)}<small>{draft.leader ? `(+${money(next - draft.price)})` : "(opening bid)"}</small></span>
                        </button>
                        {draft.rtmEnabled && lot.team === draft.you && draft.leader && draft.leader !== draft.you && (draft.rtmLeft?.[draft.you] ?? 0) > 0 && (
                          <button className="ar-pass-btn" disabled={!!(scout && scout !== lot.id) || busy || draft.paused || !me || !A.canBid(me, lot, state.config, draft.price)} onClick={() => void act("rtm")}>Use RTM ({draft.rtmLeft?.[draft.you]} left)</button>
                        )}
                        <button className="ar-pass-btn" disabled={!!(scout && scout !== lot.id) || busy || draft.paused || draft.passed?.includes(draft.you)} onClick={() => { setScout(null); void act("pass"); }}>
                          {draft.passed?.includes(draft.you) ? "Passed" : "Pass"}
                        </button>
                      </div>
                    );
                  })()}
                </>
              ) : <p className="ar-muted">No lot on the podium.</p>}
            </section>

            <aside className="ar-card ar-side">
              <div className="ar-side-tabs">
                {["Live Activity", "Standings", "Insight"].map((t) => (
                  <button key={t} aria-pressed={side === t} onClick={() => setSide(t)}>{t}</button>
                ))}
              </div>
              {side === "Live Activity" ? (
                <div className="ar-feed">
                  {(draft.events ?? []).slice(0, 10).map((ev) => {
                    const code = A.FRANCHISES.find((f) => ev.text.startsWith(f.code))?.code;
                    return <p key={ev.id}>{code ? <img src={`/${LOGO[code]}`} alt="" /> : <span className={`aw-ev-dot ${ev.kind}`} />}<span>{ev.text}</span></p>;
                  })}
                  {(!draft.events || draft.events.length === 0) && draft.bids.slice(-8).reverse().map((b, i) => (
                    <p key={i}><img src={`/${LOGO[b.team]}`} alt="" /><span>{b.team} bid {money(b.price)}</span></p>
                  ))}
                  {!draft.events?.length && !draft.bids.length && <p className="ar-muted">Bids will appear here.</p>}
                </div>
              ) : side === "Standings" ? (
                <div className="ar-feed">
                  {state.bidders.slice().sort((a, b) => b.purseCr - a.purseCr).map((b) => (
                    <p key={b.code} className={b.code === draft.you ? "mine" : ""}><img src={`/${LOGO[b.code]}`} alt="" /><span>{b.code}</span><b>{money(b.purseCr)}</b><small>{b.squad.length}/{draft.rules.slots}</small></p>
                  ))}
                </div>
              ) : player && draft.visibility === "competitive" && !state.done ? (
                <p className="ar-muted">Competitive mode: ratings, valuations and bid ceilings stay hidden until the auction ends.</p>
              ) : player ? (
                <div className="ar-insight">
                  <p><span>Market model</span><b>{money(player.marketCr)}</b></p>
                  <p><span>Franchise value</span><b>{money(franchiseValue)}</b></p>
                  <p><span>Safe bid ceiling</span><b className="ar-gold">{money(safeAdvice)}</b></p>
                  <small>{need > 0 ? `${need} ${ROLE_LABEL[player.role]} slot${need > 1 ? "s" : ""} open in your plan.` : "This role is already covered."}{player.overseas && me && me.overseas >= draft.rules.maxOverseas ? " Overseas quota is full." : ""}</small>
                </div>
              ) : null}
            </aside>
          </div>

          <div className="ar-card ar-progress">
            <strong>AUCTION PROGRESS</strong>
            <div className="ar-track"><div style={{ width: `${Math.round(((state.done ? state.lots.length : state.index) / Math.max(1, state.lots.length)) * 100)}%` }} /></div>
            <span>Lot {Math.min(state.index + 1, state.lots.length)} of {state.lots.length}</span>
            {player?.setCode && <span>Set: {player.setCode}</span>}
            <span>{Math.round(((state.done ? state.lots.length : state.index) / Math.max(1, state.lots.length)) * 100)}% Complete</span>
          </div>

          <div className="ar-links">
            <a className="ar-link" href="/scout"><Binoculars size={22} /><span><b>Scout Insights</b><small>Deep analysis in Scout Lab</small></span><ArrowRight size={16} /></a>
            <a className="ar-link" href={`/squad-hq/${draft.you}`}><Users size={22} /><span><b>My Squad</b><small>View & manage your squad</small></span><ArrowRight size={16} /></a>
            <button className="ar-link" onClick={() => openBoard("Watchlist")}><Target size={22} /><span><b>Upcoming Targets</b><small>Your watchlist</small></span><ArrowRight size={16} /></button>
            <button className="ar-link" onClick={() => openBoard("Pool")}><ClipboardList size={22} /><span><b>Full Auction Board</b><small>All sold & unsold players</small></span><ArrowRight size={16} /></button>
            <button className="ar-link" onClick={() => setSide("Standings")}><BarChart3 size={22} /><span><b>Room Standings</b><small>Purse & squad status</small></span><ArrowRight size={16} /></button>
          </div>

          <div className="ar-board-wrap" id="ar-board">
            <main>
              <section className="aw-panel aw-pool">
                <div className="aw-tabs">
                  {["Pool", "Watchlist", "Purchased", "Replay"].map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => setTab(t)}
                    >
                      {t} {t === "Watchlist" ? `(${watch.length})` : ""}
                    </button>
                  ))}
                </div>
                {tab === "Replay" ? (
                  <div className="aw-replay">
                    {draft.log.map((r, i) => (
                      <details key={r.lotId}>
                        <summary>
                          {i + 1}. {byId.get(r.lotId)?.name} Â·{" "}
                          {r.winner ?? "Unsold"} Â· {money(r.priceCr)}
                        </summary>
                        {r.bids.map((b, j) => (
                          <p key={j}>
                            {b.team} Â· {money(b.price)}
                          </p>
                        ))}
                      </details>
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="aw-filters">
                      <input
                        aria-label="Search pool"
                        placeholder="Search playersâ€¦"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                      <select
                        aria-label="Role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                      >
                        {["All", "BAT", "WK", "AR", "BOWL"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      <select
                        aria-label="Country"
                        value={nation}
                        onChange={(e) => setNation(e.target.value)}
                      >
                        <option>All</option>
                        {[
                          ...new Set(
                            pool.map((p) => p.country).filter(Boolean),
                          ),
                        ]
                          .sort()
                          .map((v) => (
                            <option key={v!}>{v}</option>
                          ))}
                      </select>
                      <select
                        aria-label="Maximum base price"
                        value={maxBase}
                        onChange={(e) => setMaxBase(e.target.value)}
                      >
                        <option>All</option>
                        {[0.3, 0.5, 1, 2].map((v) => (
                          <option key={v} value={v}>
                            Base â‰¤ {v} Cr
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Auction status"
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        {["All", "Available", "Bidding", "Sold", "Unsold"].map(
                          (v) => (
                            <option key={v}>{v}</option>
                          ),
                        )}
                      </select>
                    </div>
                    <small className="aw-note">
                      {filtered.length} players Â· age and current availability
                      are unverified and excluded from filters.
                    </small>
                    <div className="aw-table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>Role</th>
                            <th>Country</th>
                            <th>Base</th>
                            <th>Model range</th>
                            <th>Status</th>
                            <th>â˜†</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filtered.map((p) => (
                            <tr
                              key={p.id}
                              className={lot?.id === p.id ? "active" : ""}
                            >
                              <td>
                                <button
                                  className="aw-player-link"
                                  onClick={() => {
                                    setScout(p.id);
                                    setDetail("Overview");
                                  }}
                                >
                                  {p.photo && (
                                    <img src={p.photo} alt="" loading="lazy" />
                                  )}
                                  {p.name}
                                </button>
                              </td>
                              <td>{p.role}</td>
                              <td>{p.country ?? "â€”"}</td>
                              <td>{money(p.baseCr)}</td>
                              <td>
                                {money(p.marketLow)}â€“{money(p.marketHigh)}
                              </td>
                              <td>
                                {lot?.id === p.id
                                  ? "Bidding"
                                  : resultById.has(p.id)
                                    ? (resultById.get(p.id)?.winner ?? "Unsold")
                                    : retainedIds.has(p.id)
                                      ? "Retained"
                                      : "Available"}
                                {!state.done &&
                                  draft.nominator === draft.you &&
                                  !draft.leader &&
                                  !draft.paused &&
                                  state.lots
                                    .slice(state.index + 1)
                                    .some((l) => l.id === p.id) && (
                                    <button
                                      className="aw-ghost"
                                      onClick={() =>
                                        void act("nominate", { lotId: p.id })
                                      }
                                    >
                                      Nominate
                                    </button>
                                  )}
                              </td>
                              <td>
                                <button
                                  aria-label={`Watch ${p.name}`}
                                  aria-pressed={watch.includes(p.id)}
                                  onClick={() =>
                                    setWatch((w) =>
                                      w.includes(p.id)
                                        ? w.filter((id) => id !== p.id)
                                        : [...w, p.id],
                                    )
                                  }
                                >
                                  {watch.includes(p.id) ? "â˜…" : "â˜†"}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            </main>
          </div>
          {state.done && (
            <section className="aw-panel aw-report">
              <div className="aw-report-head">
                <div>
                  <h2>Post-Auction Evaluation &amp; Simulation</h2>
                  <p>
                    Weighted 6-factor franchise scoring (Best XI 35%, Phase Coverage 20%, Role Balance 15%, Depth 10%, Adaptability 10%, Value Efficiency 10%) plus seeded T20 match &amp; tournament simulation.
                  </p>
                </div>
                <div className="aw-sim-controls">
                  <select
                    aria-label="Select match simulation opponent"
                    value={simOpponent}
                    onChange={(e) => setSimOpponent(e.target.value)}
                  >
                    {A.FRANCHISES.filter((f) => f.code !== draft.you).map((f) => (
                      <option key={f.code} value={f.code}>
                        vs {f.code}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={busy}
                    onClick={() => void act("simulate-match", { opponent: simOpponent })}
                  >
                    Simulate Match
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void act("simulate-tournament")}
                  >
                    Simulate IPL Season
                  </button>
                </div>
              </div>

              {draft.tournament && (
                <div className="aw-sim-box">
                  <div className="aw-sim-banner">
                    <span>SIMULATED IPL CHAMPION</span>
                    <strong>{draft.tournament.champion}</strong>
                    <small>Runner-up: {draft.tournament.runnerUp} Â· {draft.tournament.note}</small>
                  </div>
                  <div className="aw-sim-grid">
                    <div className="aw-table-wrap">
                      <h3>Simulated Points Table</h3>
                      <table>
                        <thead>
                          <tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>L</th><th>Pts</th><th>NRR</th></tr>
                        </thead>
                        <tbody>
                          {draft.tournament.standings.map((s, idx) => (
                            <tr key={s.team} className={s.team === draft.you ? "active" : ""}>
                              <td>{idx + 1}</td>
                              <td>{s.team}</td>
                              <td>{s.played}</td>
                              <td>{s.won}</td>
                              <td>{s.lost}</td>
                              <td><strong>{s.points}</strong></td>
                              <td>{s.nrr >= 0 ? `+${s.nrr.toFixed(2)}` : s.nrr.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="aw-playoffs">
                      <h3>Playoffs (Simulated)</h3>
                      {draft.tournament.playoffs.map((m, i) => (
                        <div key={i} className="aw-match-card">
                          <small>{["Qualifier 1", "Eliminator", "Qualifier 2", "Final"][i]}</small>
                          <strong>{m.winner} won by {m.margin}</strong>
                          <span>{m.innings1.team} {m.innings1.runs}/{m.innings1.wickets} ({m.innings1.overs}) vs {m.innings2.team} {m.innings2.runs}/{m.innings2.wickets} ({m.innings2.overs})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {draft.matches && draft.matches.length > 0 && (
                <div className="aw-matches-strip">
                  {draft.matches.slice(0, 4).map((m, i) => (
                    <div key={i} className="aw-match-card">
                      <small>Simulated T20 Â· Toss: {m.tossWinner} ({m.tossDecision})</small>
                      <strong>{m.winner} won by {m.margin}</strong>
                      <span>{m.innings1.team} {m.innings1.runs}/{m.innings1.wickets} ({m.innings1.overs}) Â· {m.innings2.team} {m.innings2.runs}/{m.innings2.wickets} ({m.innings2.overs})</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="aw-eval-grid">
                {(draft.evaluation ?? state.bidders.map((b, i) => ({
                  team: b.code,
                  overallScore: summary(b).rating,
                  rank: i + 1,
                  components: { bestXiQuality: summary(b).rating, phaseCoverage: 70, roleBalance: 70, squadDepth: 70, adaptability: 70, valueEfficiency: 70 },
                  purseLeftCr: b.purseCr,
                  squadCount: b.squad.length,
                  overseasCount: b.overseas,
                  feasible: draft.reports?.[b.code]?.feasible ?? true,
                  bestValueBuy: null,
                  overpayAlert: null,
                  strengths: [],
                  weaknesses: summary(b).issues,
                }))).map((ev) => {
                  const b = state.bidders.find((x) => x.code === ev.team)!;
                  const rep = draft.reports?.[ev.team];
                  return (
                    <article key={ev.team} className={ev.team === draft.you ? "aw-eval-mine" : ""}>
                      <h3>
                        <span>#{ev.rank} {ev.team}</span>
                        <strong>{ev.overallScore}/100</strong>
                      </h3>
                      <p>
                        {ev.squadCount} players Â· {ev.overseasCount} OS Â· {money(ev.purseLeftCr)} left
                      </p>
                      <div className="aw-comp-bars">
                        <span>XI {ev.components.bestXiQuality}</span>
                        <span>Phase {ev.components.phaseCoverage}</span>
                        <span>Bal {ev.components.roleBalance}</span>
                        <span>Val {ev.components.valueEfficiency}</span>
                      </div>
                      {ev.bestValueBuy && (
                        <p className="aw-good">Best Value: {ev.bestValueBuy.name} ({money(ev.bestValueBuy.paidCr)} vs {money(ev.bestValueBuy.valueCr)})</p>
                      )}
                      {ev.overpayAlert && (
                        <p className="aw-warn">Overpay: {ev.overpayAlert.name} ({money(ev.overpayAlert.paidCr)} vs {money(ev.overpayAlert.valueCr)})</p>
                      )}
                      {rep && (
                        <>
                          <h4>Optimized Playing XI</h4>
                          <p>
                            {rep.feasible
                              ? rep.xi.map((p) => p.name).join(", ")
                              : "No feasible XI from this squad."}
                          </p>
                          <p>
                            Phase coverage: PP {rep.coverage.powerplay}% Â· Mid {rep.coverage.middle}% Â· Death {rep.coverage.death}%
                          </p>
                        </>
                      )}
                      {ev.weaknesses.length > 0 && <p className="aw-warn">{ev.weaknesses.join(" Â· ")}</p>}
                      {b.code === draft.you && watch.length > 0 && (
                        <p>
                          Missed watchlist:{" "}
                          {watch
                            .filter((id) => !b.squad.includes(id))
                            .map((id) => byId.get(id)?.name)
                            .join(", ") || "All signed!"}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
      {draft && (
        <button
          className="aw-exit"
          onClick={() => {
            generation.current++;
            latest.current = null;
            try {
              sessionStorage.removeItem("cricfield-live-draft");
            } catch {}
            setDraft(null);
            setToken("");
            setScout(null);
            setError("");
          }}
        >
          Exit to auction lobby
        </button>
      )}
      <p className="aw-note">
        Data: CRICFIELD canonical registry and intelligence snapshot. All bids
        are simulated. Solo games saved in this browser recover after refresh or server restart;
        they expire after two hours of inactivity.
      </p>
    </GameShell>
  );
}
