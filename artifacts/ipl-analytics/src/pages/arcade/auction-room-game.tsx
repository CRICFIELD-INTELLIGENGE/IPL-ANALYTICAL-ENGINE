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
import { OfficialAuctionReadiness } from "@/components/retention/auction-readiness";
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
const money = (v: number) => `₹${v.toFixed(2)} Cr`;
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
    [muted, setMuted] = useState(false),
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
    [retentionOpen, setRetentionOpen] = useState(true);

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
        setBanner({ kind: "sold", title: `SOLD TO ${settled.winner}`, sub: `${pName} · ${money(settled.priceCr)}` });
      } else {
        if (!muted) playAuctionSound("unsold");
        setBanner({ kind: "unsold", title: "UNSOLD", sub: pName });
      }
      setTimeout(() => setBanner(null), 3200);
    } else if (prev && r.bids.length > prev.bids.length && !muted) {
      playAuctionSound("bid");
    }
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
        sessionStorage.getItem("cricfield-live-draft") ?? "null",
      );
      if (saved) {
        const sentAt = Date.now();
        setToken(saved.token);
        api<Draft>(
          `/draft/${saved.code}?token=${encodeURIComponent(saved.token)}`,
          { signal: ctl.signal },
        )
          .then((r) => {
            if (alive) receive(r, sentAt, epoch);
          })
          .catch(() => {
            try {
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
      const sentAt = Date.now();
      try {
        const r = await api<Draft>(
          `/draft/${draft.code}?token=${encodeURIComponent(token)}`,
          { signal: ctl.signal },
        );
        if (alive) receive(r, sentAt, epoch);
      } catch (e) {
        if (alive && (e as Error).name !== "AbortError")
          setError((e as Error).message);
      } finally {
        if (alive) timer = setTimeout(() => void refresh(), 1000);
      }
    };
    void refresh();
    return () => {
      alive = false;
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
              : { solo: kind === "solo", seasonMode, visibility, difficulty, team: initialTeam }),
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
        body: { token, type, ...body },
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
  const retainedIds = new Set(draft?.owners.flatMap((o) => o.retained) ?? []);
  const availableIds = new Set(
    state?.lots.slice(state.index + (state.done ? 0 : 1)).map((l) => l.id) ??
      [],
  );
  const resultById = new Map(state?.results.map((r) => [r.lotId, r]) ?? []);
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
      <header className="aw-banner">
        <span>🔨</span>
        <div>
          <small>CRICFIELD · FRANCHISE STRATEGY</small>
          <h1>IPL MEGA AUCTION ROOM</h1>
          <p>Choose. Retain. Bid. Build your legacy.</p>
        </div>
        {draft && (
          <div className="aw-room-code">
            ROOM <strong>{draft.code}</strong>
            <button onClick={() => navigator.clipboard?.writeText(draft.code)}>
              Copy code
            </button>
          </div>
        )}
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
            <h2>Command the Auction Table.</h2>
            <p>
              Take on nine archetype-driven AI franchises or invite friends to a real-time multiplayer bidding warhead.
            </p>
          </div>
          <div className="aw-mode-grid" role="radiogroup" aria-label="Select auction mode">
            {([
              ["ipl-2027", "IPL 2027 Mock", "Official 282-player shortlist in list order with official reserve prices, real retained cores & purses. Bids are simulated"],
              ["mega", "Mega Auction", "Equal ₹120 Cr purse, fresh pool, 2 RTM cards per franchise"],
              ["quick", "Quick Auction", "Curated 75-player fast draft for 15-minute sessions"],
              ["mystery", "Mystery Auction", "Hidden identities during bidding — scout by stats alone"],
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
              {entering === "solo" ? "Preparing Arena..." : `Play Solo (${initialTeam})`}
            </button>
            <button disabled={busy} onClick={() => void enter("create")}>
              {entering === "create"
                ? "Creating room..."
                : "Create Multiplayer Room"}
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
              placeholder="8-char Room Code"
              required
              pattern="[A-Fa-f0-9]{8}"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button disabled={busy}>
              {entering === "join" ? "Joining..." : "Join as Franchise"}
            </button>
            <button
              type="button"
              className="aw-ghost"
              disabled={busy || !/^[A-Fa-f0-9]{8}$/.test(code.trim())}
              onClick={() => void enter("spectate")}
            >
              {entering === "spectate" ? "Joining..." : "Spectate"}
            </button>
          </form>
          <p className="aw-note">
            Competitive mode enforces server-side rating hiding until the auction concludes. IPL 2027 Mock auctions only the official BCCI shortlist (3 Dec 2026) in official order at reserve prices, with retained squads and purses from the official retention release. No RTM (mini auction). Every bid, price and result is simulated.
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
                          {p.role} · {p.overseas ? "Overseas" : "Indian"}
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
                Late bids extend the clock to five seconds. Keep ₹0.30 Cr for
                each remaining minimum slot. Bid ladder: ₹0.10 / ₹0.20 / ₹0.25
                Cr.
              </p>
              <h3>At your table</h3>
              {draft.owners.map((o) => (
                <p key={o.team}>
                  {o.team} · {o.name} · {o.retained.length} retained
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
          <div className="aw-toolbar">
            <span className="aw-live">
              {state.done
                ? "AUCTION COMPLETE"
                : draft.paused
                  ? "PAUSED"
                  : "● LIVE AUCTION"}
            </span>
            <span className="aw-pill">{(draft.seasonMode ?? "mega").toUpperCase()}</span>
            {draft.seasonMode === "ipl-2027" && <span className="aw-pill" title="Eligibility, order and reserve prices are official; bids, prices and results are simulated.">Official list · simulated bids</span>}
            <span className="aw-pill">{(draft.visibility ?? "competitive").toUpperCase()}</span>
            <span>
              Lot {Math.min(state.index + 1, state.lots.length)} /{" "}
              {state.lots.length}
            </span>
            <span>
              {draft.owners.length} human · {10 - draft.owners.length} AI
              {draft.spectatorCount ? ` · ${draft.spectatorCount} watching` : ""}
            </span>
            <button
              className="aw-ghost"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? "Unmute auction sounds" : "Mute auction sounds"}
            >
              {muted ? "Sound: OFF" : "Sound: ON"}
            </button>
            <button
              className="aw-ghost"
              onClick={() => {
                const url = `${window.location.origin}/arcade/auction-room?code=${draft.code}`;
                navigator.clipboard?.writeText(url);
              }}
            >
              Copy Invite Link
            </button>
            {draft.host && !state.done && (
              <>
                <button
                  onClick={() => void act(draft.paused ? "resume" : "pause")}
                >
                  {draft.paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="aw-ghost"
                  onClick={() => void act("accelerate")}
                >
                  Accelerate
                </button>
                <button
                  onClick={() => {
                    if (
                      window.confirm("End the auction and review the squads?")
                    )
                      void act("finish");
                  }}
                >
                  End & review
                </button>
              </>
            )}
          </div>
          {banner && (
            <div className={`aw-gavel-banner ${banner.kind}`} role="status">
              <strong>{banner.title}</strong>
              <span>{banner.sub}</span>
            </div>
          )}
          <div className="aw-layout">
            <aside className="aw-panel aw-mine">
              <h2>Your Franchise</h2>
              <div className="aw-team">
                <img src={`/${LOGO[draft.you]}`} alt="" />
                <strong>
                  {A.FRANCHISES.find((f) => f.code === draft.you)?.name}
                </strong>
              </div>
              <div className="aw-budget">
                <small>Purse remaining</small>
                <strong>{money(me?.purseCr ?? 0)}</strong>
              </div>
              <div className="aw-mini-stats">
                <span>
                  Squad{" "}
                  <b>
                    {me?.squad.length}/{draft.rules.slots}
                  </b>
                </span>
                <span>
                  Overseas{" "}
                  <b>
                    {me?.overseas}/{draft.rules.maxOverseas}
                  </b>
                </span>
                <span>
                  Safe max <b>{money(safe)}</b>
                </span>
              </div>
              {me && (
                <div className="aw-strength">
                  <h3>Squad strength</h3>
                  {[
                    ["Batting", summary(me).bat / 7],
                    ["Pace", summary(me).pace / 4],
                    ["Spin", summary(me).spin / 2],
                    ["Death-phase options", summary(me).death / 2],
                  ].map(([label, value]) => (
                    <label key={String(label)}>
                      {label}
                      <meter
                        min={0}
                        max={1}
                        value={Math.min(1, Number(value))}
                      />
                    </label>
                  ))}
                  <small>
                    Composition indicators. Finishing specialization needs
                    stronger role evidence.
                  </small>
                </div>
              )}
              <h3>Squad needs</h3>
              {me &&
                Object.entries(state.config.plan).map(([r, n]) => (
                  <p key={r}>
                    {r}
                    <b>{Math.max(0, n - me.roles[r as A.Role])} open roles</b>
                  </p>
                ))}
              <button
                className="aw-ghost"
                onClick={() => setRetentionOpen(!retentionOpen)}
              >
                Your squad ({me?.squad.length})
              </button>
              {retentionOpen && (
                <div className="aw-squad">
                  {me?.squad.map((id) => (
                    <p key={id}>
                      {byId.get(id)?.name ?? id}
                      <small>
                        {resultById.has(id)
                          ? money(resultById.get(id)!.priceCr)
                          : "Retained"}
                      </small>
                    </p>
                  ))}
                </div>
              )}
            </aside>
            <main className="aw-center">
              <section className="aw-panel aw-player-stage">
                {player ? (
                  <>
                    <div className="aw-player">
                      <div className="aw-photo">
                        {draft.visibility === "mystery" && !state.done && (!scout || scout === lot?.id) ? (
                          <span>?</span>
                        ) : player.photo ? (
                          <img src={player.photo} alt={player.name} />
                        ) : (
                          <span>
                            {player.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")}
                          </span>
                        )}
                      </div>
                      <div className="aw-player-copy">
                        <span className="aw-note">
                          {scout && scout !== lot?.id
                            ? "SCOUTING PLAYER"
                            : draft.visibility === "mystery" && !state.done
                              ? "MYSTERY LOT · IDENTITY HIDDEN"
                              : "ON THE PODIUM"}
                        </span>
                        <h2>
                          {draft.visibility === "mystery" && !state.done && (!scout || scout === lot?.id)
                            ? (lot?.name ?? "Mystery Lot")
                            : player.name}
                        </h2>
                        <p>
                          {player.country ?? "Country unverified"} ·{" "}
                          {player.role} ·{" "}
                          {player.overseas ? "Overseas" : "Indian"}
                          {player.team && draft.visibility !== "mystery" ? ` · Prev: ${player.team}` : ""}
                        </p>
                        <div className="aw-tabs">
                          {["Overview", "Three-year form", "Phase value"].map(
                            (t) => (
                              <button
                                key={t}
                                aria-pressed={detail === t}
                                onClick={() => setDetail(t)}
                              >
                                {t}
                              </button>
                            ),
                          )}
                        </div>
                        {detail === "Overview" ? (
                          <div className="aw-player-metrics">
                            {draft.visibility === "competitive" && !state.done ? (
                              <>
                                <div>
                                  Base price<strong>{money(player.baseCr)}</strong>
                                </div>
                                <div>
                                  Intelligence<strong>Hidden (Competitive)</strong>
                                </div>
                                <div>
                                  Evidence<strong>{player.confidence}</strong>
                                </div>
                              </>
                            ) : (
                              <>
                                <div>
                                  Scout rating<strong>{player.rating}/100</strong>
                                </div>
                                <div>
                                  Model range
                                  <strong>
                                    {money(player.marketLow)}–
                                    {money(player.marketHigh)}
                                  </strong>
                                </div>
                                <div>
                                  Evidence<strong>{player.confidence}</strong>
                                </div>
                              </>
                            )}
                          </div>
                        ) : detail === "Three-year form" ? (
                          <table>
                            <thead>
                              <tr>
                                <th>Season</th>
                                <th>Games</th>
                                <th>Runs</th>
                                <th>Wickets</th>
                              </tr>
                            </thead>
                            <tbody>
                              {player.seasons.map((s) => (
                                <tr key={s.season}>
                                  <td>{s.season}</td>
                                  <td>{s.matches}</td>
                                  <td>{s.batRuns}</td>
                                  <td>{s.wickets}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <div className="aw-player-metrics">
                            {Object.entries(player.phase).map(
                              ([phase, value]) => (
                                <div key={phase}>
                                  {phase}
                                  <strong>
                                    {value == null
                                      ? "No evidence"
                                      : value.toFixed(2)}
                                  </strong>
                                </div>
                              ),
                            )}
                            <small>
                              Phase values are snapshot model contributions, not
                              economy rates.
                            </small>
                          </div>
                        )}
                      </div>
                    </div>
                    {lot && !state.done && (
                      <div className="aw-bid-panel">
                        <small>Current bid · {draft.visibility === "mystery" ? lot.name : byId.get(lot.id)?.name}</small>
                        <strong>{money(draft.price)}</strong>
                        <BidClock
                          deadline={draft.deadline}
                          paused={draft.paused}
                          pauseLeft={draft.pauseLeft}
                          offset={offset}
                        />
                        <p>Highest bidder: {draft.leader ?? "None"}</p>
                        {!draft.spectator && (
                          <>
                            <button
                              disabled={
                                busy ||
                                draft.paused ||
                                draft.leader === draft.you ||
                                !me ||
                                !A.canBid(
                                  me,
                                  lot,
                                  state.config,
                                  draft.leader
                                    ? A.nextPrice(draft.price)
                                    : lot.baseCr,
                                )
                              }
                              onClick={() =>
                                void act("bid", {
                                  expectedLot: lot.id,
                                  expectedPrice: draft.price,
                                })
                              }
                            >
                              BID{" "}
                              {money(
                                draft.leader
                                  ? A.nextPrice(draft.price)
                                  : lot.baseCr,
                              )}
                            </button>
                            {draft.rtmEnabled &&
                              lot.team === draft.you &&
                              draft.leader &&
                              draft.leader !== draft.you &&
                              (draft.rtmLeft?.[draft.you] ?? 0) > 0 && (
                                <button
                                  className="aw-rtm-btn"
                                  disabled={busy || draft.paused || !me || !A.canBid(me, lot, state.config, draft.price)}
                                  onClick={() => void act("rtm")}
                                >
                                  Use RTM ({draft.rtmLeft?.[draft.you]} left)
                                </button>
                              )}
                            <button
                              className="aw-ghost"
                              disabled={busy || draft.paused || draft.passed?.includes(draft.you)}
                              onClick={() => {
                                setScout(null);
                                void act("pass");
                              }}
                            >
                              {draft.passed?.includes(draft.you) ? "Passed" : "Pass Lot"}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <h2>Auction finished. Review your squad below.</h2>
                )}
              </section>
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
                          {i + 1}. {byId.get(r.lotId)?.name} ·{" "}
                          {r.winner ?? "Unsold"} · {money(r.priceCr)}
                        </summary>
                        {r.bids.map((b, j) => (
                          <p key={j}>
                            {b.team} · {money(b.price)}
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
                        placeholder="Search players…"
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
                            Base ≤ {v} Cr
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
                      {filtered.length} players · age and current availability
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
                            <th>☆</th>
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
                              <td>{p.country ?? "—"}</td>
                              <td>{money(p.baseCr)}</td>
                              <td>
                                {money(p.marketLow)}–{money(p.marketHigh)}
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
                                  {watch.includes(p.id) ? "★" : "☆"}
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
            <aside className="aw-right">
              <section className="aw-panel">
                <h2>Franchises & Purse</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Team</th>
                      <th>Purse</th>
                      <th>Squad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.bidders.map((b) => (
                      <tr
                        key={b.code}
                        className={b.code === draft.you ? "active" : ""}
                      >
                        <td>
                          <img
                            className="aw-logo"
                            src={`/${LOGO[b.code]}`}
                            alt=""
                          />
                          {b.code}
                        </td>
                        <td>{money(b.purseCr)}</td>
                        <td>
                          {b.squad.length}/{draft.rules.slots}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className="aw-panel aw-advisor">
                <h2>CRICFIELD Insight</h2>
                {player && (
                  draft.visibility === "competitive" && !state.done ? (
                    <p className="aw-note">
                      Competitive Mode active: Hidden player ratings, valuations, and bid ceilings are locked server-side until the auction concludes.
                    </p>
                  ) : (
                    <>
                      <h3>{draft.visibility === "mystery" && !state.done ? "Mystery Lot Clues" : player.name}</h3>
                      <div className="aw-player-metrics">
                        <div>
                          Market model<strong>{money(player.marketCr)}</strong>
                        </div>
                        <div>
                          Franchise value<strong>{money(franchiseValue)}</strong>
                        </div>
                        <div>
                          Safe bid ceiling<strong>{money(safeAdvice)}</strong>
                        </div>
                      </div>
                      <p>
                        {need > 0
                          ? `${need} ${player.role} roles remain in your plan.`
                          : "This role is already covered."}{" "}
                        {player.overseas &&
                        me &&
                        me.overseas >= draft.rules.maxOverseas
                          ? "Your overseas quota is full."
                          : ""}
                      </p>
                      <p className="aw-note">
                        Advisor heuristic: market model × role need, capped by
                        your mandatory-slot reserve. This is a game estimate.
                      </p>
                    </>
                  )
                )}
                <h3>Live Activity Feed</h3>
                <div className="aw-feed">
                  {(draft.events ?? []).slice(0, 8).map((ev) => (
                    <p key={ev.id}>
                      <span className={`aw-ev-dot ${ev.kind}`} />
                      {ev.text}
                    </p>
                  ))}
                  {(!draft.events || draft.events.length === 0) && draft.bids
                    .slice(-6)
                    .reverse()
                    .map((b, i) => (
                      <p key={i}>
                        {b.team}
                        <b>{money(b.price)}</b>
                      </p>
                    ))}
                </div>
              </section>
            </aside>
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
                    <small>Runner-up: {draft.tournament.runnerUp} · {draft.tournament.note}</small>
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
                      <small>Simulated T20 · Toss: {m.tossWinner} ({m.tossDecision})</small>
                      <strong>{m.winner} won by {m.margin}</strong>
                      <span>{m.innings1.team} {m.innings1.runs}/{m.innings1.wickets} ({m.innings1.overs}) · {m.innings2.team} {m.innings2.runs}/{m.innings2.wickets} ({m.innings2.overs})</span>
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
                        {ev.squadCount} players · {ev.overseasCount} OS · {money(ev.purseLeftCr)} left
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
                            Phase coverage: PP {rep.coverage.powerplay}% · Mid {rep.coverage.middle}% · Death {rep.coverage.death}%
                          </p>
                        </>
                      )}
                      {ev.weaknesses.length > 0 && <p className="aw-warn">{ev.weaknesses.join(" · ")}</p>}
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
        are simulated. Private rooms recover after refresh or server restart;
        they expire after two hours of inactivity.
      </p>
    </GameShell>
  );
}
