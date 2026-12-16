import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LiveFeedView } from "@/lib/live-auction-sync";

// Operator console for the live auction: the writer when no authorised feed exists. Everything entered here is a
// CricField-observed event; it goes through the same server validation as a provider feed and is published at once.
// The token lives in sessionStorage only (cleared when the tab closes) and is sent only to this site's own API.
const TEAMS = ["CSK", "MI", "RCB", "KKR", "SRH", "DC", "PBKS", "RR", "GT", "LSG"] as const;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const TOKEN_KEY = "cf-operator-token";
type Lot = { srNo: number; name: string; setCode: string; reserveLakh: number; overseas: boolean };
type Suggestion = { kind: "sold" | "unsold"; srNo: number; player: string; team: string | null; priceLakh: number | null; link: string; source: string | null; corroboratingSources: string[]; label: string };
type Suggestions = { suggestions: Suggestion[]; errors: string[]; officialSource?: LiveFeedView["officialSource"] };
type Result = { eventId: string; status: string; reason?: string; warnings?: string[] };
const cr = (l: number) => `₹${(l / 100).toFixed(2).replace(/\.?0+$/, "")} Cr`;

/** Standard IPL increments: +5 L up to 1 Cr, +10 L up to 2 Cr, +20 L up to 5 Cr, +25 L above (editable per press). */
function nextBid(current: number | null, reserve: number, step: number | null): number {
  if (current == null) return reserve;
  if (step) return current + step;
  return current + (current < 100 ? 5 : current < 200 ? 10 : current < 500 ? 20 : 25);
}

export default function AdminAuctionOperator() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? "");
  const [draft, setDraft] = useState("");
  const [view, setView] = useState<LiveFeedView | null>(null);
  const [lots, setLots] = useState<Lot[]>([]);
  const [lotInput, setLotInput] = useState("");
  const [step, setStep] = useState<number | null>(null);
  const [direct, setDirect] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [conn, setConn] = useState<"idle" | "ok" | "error" | "unauthorised">("idle");
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<Suggestions | null>(null);
  const [lastPublished, setLastPublished] = useState<string | null>(null);
  const seq = useRef(0);
  const sessionId = useRef(Math.random().toString(36).slice(2, 8));

  const call = useCallback(async (path: string, init?: RequestInit) => {
    const res = await fetch(`/api/auction-plan/${path}`, { ...init, headers: { "content-type": "application/json", "x-admin-token": token }, signal: AbortSignal.timeout(10_000) });
    return res;
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const res = await call("operator/session");
      if (res.status === 401 || res.status === 404) { setConn("unauthorised"); return; }
      const body = (await res.json()) as { view: LiveFeedView; lots: Lot[] };
      setView(body.view); setLots((l) => (l.length ? l : body.lots)); setConn("ok");
    } catch { setConn("error"); }
  }, [token, call]);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 3000); return () => clearInterval(t); }, [refresh]);

  // Slower than the ledger poll: the server caches the feeds for 90 s anyway.
  useEffect(() => {
    if (!token) return;
    const load = () => void call("operator/suggestions").then(async (r) => { if (r.ok) setMedia((await r.json()) as Suggestions); }).catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [token, call]);

  const lotNo = Number(lotInput) || view?.onBlock?.srNo || null;
  const lot = useMemo(() => lots.find((l) => l.srNo === lotNo) ?? null, [lots, lotNo]);
  const onBlock = view?.onBlock ?? null;
  const leader = onBlock?.currentBidder ?? null;

  const send = useCallback(async (event: Record<string, unknown>, label: string) => {
    if (busy) return;
    setBusy(true);
    // Unique per press: a double-click is two real events; a network retry of the same press reuses this id.
    const eventId = `${sessionId.current}-${Date.now()}-${++seq.current}`;
    try {
      let res: Response | null = null;
      for (let i = 0; i < 2 && !res?.ok; i++) {
        try { res = await call("ingest/events", { method: "POST", body: JSON.stringify({ events: [{ eventId, observedAt: new Date().toISOString(), ...event }] }) }); } catch { /* retry once with the same id */ }
      }
      if (!res) { setConn("error"); setLog((l) => [`✗ ${label}: no connection`, ...l].slice(0, 30)); return; }
      const body = (await res.json()) as { results?: Result[]; view?: LiveFeedView };
      const r = body.results?.[0];
      if (body.view) setView(body.view);
      if (r?.status === "accepted" || r?.status === "duplicate") { setLastPublished(new Date().toLocaleTimeString()); setConn("ok"); }
      setLog((l) => [`${r?.status === "rejected" ? "✗" : "✓"} ${label}${r?.reason ? ` — ${r.reason}` : ""}${r?.warnings?.length ? ` (${r.warnings.join(", ")})` : ""}`, ...l].slice(0, 30));
    } finally { setBusy(false); }
  }, [busy, call]);

  const price = direct ? Math.round(Number(direct) * 100) : null; // typed in crore
  const bid = (team: string) => {
    if (!lotNo || !lot) return;
    const p = price ?? nextBid(onBlock?.srNo === lotNo ? onBlock.currentBidLakh : null, lot.reserveLakh, step);
    setDirect("");
    void send({ eventType: "BID_UPDATED", srNo: lotNo, team, priceLakh: p }, `${team} ${cr(p)} · lot ${lotNo}`);
  };
  const lotEvent = (eventType: string, extra: Record<string, unknown> = {}) => lotNo && void send({ eventType, srNo: lotNo, ...extra }, `${eventType.replace("PLAYER_", "").toLowerCase()} · lot ${lotNo}`);
  const sold = () => leader && onBlock?.currentBidLakh != null && lotEvent("PLAYER_SOLD", { team: leader, priceLakh: onBlock.currentBidLakh });
  const confirmSuggestion = (s: Suggestion) => {
    const what = s.kind === "sold" ? `${s.player} → ${s.team} ${cr(s.priceLakh!)}` : `${s.player} unsold`;
    if (!window.confirm(`Record ${what}? Check the source first.`)) return;
    void send({ eventType: s.kind === "sold" ? "PLAYER_SOLD" : "PLAYER_UNSOLD", srNo: s.srNo, ...(s.kind === "sold" ? { team: s.team, priceLakh: s.priceLakh } : {}), note: `Confirmed from ${s.source ?? "media report"}: ${s.link}`.slice(0, 280) }, what);
  };
  const undo = () => {
    const e = view?.recentEvents.find((x) => !x.voided && x.type !== "EVENT_VOIDED");
    if (!e) return;
    if (!window.confirm(`Undo last event (${e.type.replace("PLAYER_", "")}${e.srNo ? ` #${e.srNo}` : ""}${e.team ? ` ${e.team}` : ""})?`)) return;
    void send({ eventType: "EVENT_VOIDED", targetEventId: e.eventId }, `undo ${e.type} ${e.team ?? ""}`);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") { if (e.key === "Escape") t.blur(); return; }
      const i = KEYS.indexOf(e.key);
      if (i >= 0) bid(TEAMS[i]!);
      else if (e.key === "s" || e.key === "S") sold();
      else if (e.key === "u" || e.key === "U") lotEvent("PLAYER_UNSOLD");
      else if (e.key === "z" || e.key === "Z") undo();
      else if (e.key === "/") { e.preventDefault(); document.getElementById("lot-input")?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!token || conn === "unauthorised") {
    return (
      <div className="mx-auto max-w-md p-6 text-white">
        <h1 className="text-xl font-black">Live Auction Operator</h1>
        <p className="mt-2 text-sm text-white/60">{conn === "unauthorised" ? "That token was refused, or the operator console is not enabled on this server." : "Enter the operator token. It stays in this tab only."}</p>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); sessionStorage.setItem(TOKEN_KEY, draft.trim()); setToken(draft.trim()); setConn("idle"); }}>
          <input type="password" autoComplete="off" value={draft} onChange={(e) => setDraft(e.target.value)} className="flex-1 rounded-lg border border-white/20 bg-[#0B1020] px-3 py-2" aria-label="Operator token" />
          <button className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-black">Connect</button>
        </form>
      </div>
    );
  }

  const dot = conn === "ok" ? "bg-emerald-400" : conn === "error" ? "bg-red-500" : "bg-amber-400";
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B1020] px-4 py-2 text-xs">
        <span className="flex items-center gap-2 font-bold"><span className={`h-2 w-2 rounded-full ${dot}`} />
          {conn === "ok" ? "Connected" : conn === "error" ? "Connection lost: retrying" : "Connecting"} · store: {view?.ledger.mode ?? "?"}
          {view?.ledger.mode === "file" && <span className="text-red-400"> (NOT durable: set Upstash on Vercel)</span>}
          {view?.ledger.lastError && <span className="text-red-400"> · {view.ledger.lastError}</span>}</span>
        <span className="text-white/60">Last published: {lastPublished ?? "—"} · CricField-observed data, not an official BCCI feed</span>
        <button className="text-white/50 underline" onClick={() => { sessionStorage.removeItem(TOKEN_KEY); setToken(""); }}>Sign out</button>
      </div>

      <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
        <section className="space-y-3 rounded-2xl border border-white/10 bg-[#0B1020] p-3 sm:p-4 min-w-0">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Select player"
              value={lotNo ?? ""}
              onChange={(e) => setLotInput(e.target.value)}
              className="w-full sm:flex-1 min-h-[44px] rounded-lg border border-white/20 bg-[#070c16] px-3 py-2 text-sm"
            >
              <option value="">Select player…</option>
              {lots.map((l) => (
                <option key={l.srNo} value={l.srNo}>#{l.srNo} · {l.name} ({l.setCode})</option>
              ))}
            </select>
            <input id="lot-input" inputMode="numeric" placeholder="Lot no." value={lotInput} onChange={(e) => setLotInput(e.target.value.replace(/\D/g, ""))} className="w-24 min-h-[44px] rounded-lg border border-white/20 bg-transparent px-3 py-2 text-sm" aria-label="Lot number" />
            <button disabled={!lot || busy} onClick={() => lotEvent("PLAYER_ON_BLOCK", { player: lot?.name })} className="min-h-[44px] rounded-lg bg-amber-400 px-4 py-2 font-bold text-black disabled:opacity-40">Put on block</button>
            <button disabled={!lotNo || busy} onClick={() => setLotInput(String((lotNo ?? 0) + 1))} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Next ▸</button>
          </div>
          <div className="rounded-xl bg-white/5 p-3">
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">{onBlock ? "On the block" : "Nothing on the block"}</div>
            <div className="text-xl font-black">{onBlock ? `#${onBlock.srNo} ${onBlock.name}` : lot ? `#${lot.srNo} ${lot.name} (selected)` : "—"}</div>
            <div className="text-sm text-white/70">{onBlock ? `${onBlock.setCode} · reserve ${cr(onBlock.reserveLakh)}${onBlock.overseas ? " · overseas" : ""}` : lot ? `${lot.setCode} · reserve ${cr(lot.reserveLakh)}` : ""}</div>
            <div className="mt-1 text-2xl font-black text-emerald-400">{onBlock?.currentBidLakh != null ? `${cr(onBlock.currentBidLakh)} · ${leader}` : "No bid reported"}</div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="group" aria-label="Franchise bid buttons">
            {TEAMS.map((t, i) => (
              <button key={t} disabled={busy || !lot} onClick={() => bid(t)} aria-keyshortcuts={KEYS[i]} className={`min-h-[44px] rounded-xl border px-2 py-2.5 text-sm font-black disabled:opacity-40 ${leader === t ? "border-emerald-400 bg-emerald-400/20" : "border-white/15 bg-white/5"}`}>
                {t}<span className="hidden sm:block text-[10px] font-normal text-white/50">[{KEYS[i]}]</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">Step
              <select value={step ?? ""} onChange={(e) => setStep(e.target.value ? Number(e.target.value) : null)} className="min-h-[40px] rounded border border-white/20 bg-[#0B1020] px-2 py-1">
                <option value="">Auto (5/10/20/25 L)</option>{[5, 10, 20, 25, 50, 100].map((s) => <option key={s} value={s}>+{s} L</option>)}
              </select></label>
            <label className="flex items-center gap-1.5">Direct ₹Cr
              <input inputMode="decimal" value={direct} onChange={(e) => setDirect(e.target.value.replace(/[^\d.]/g, ""))} placeholder="e.g. 7.5" className="w-24 min-h-[40px] rounded border border-white/20 bg-transparent px-2 py-1" /></label>
            <span className="text-white/50">Next bid: {lot ? cr(price ?? nextBid(onBlock?.srNo === lotNo ? onBlock.currentBidLakh : null, lot.reserveLakh, step)) : "—"}</span>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            <button disabled={busy || !leader} onClick={sold} className="min-h-[44px] rounded-lg bg-emerald-500 px-4 py-2 font-black text-black disabled:opacity-40">Sold <span className="hidden sm:inline">[S]</span></button>
            <button disabled={busy || !lotNo} onClick={() => lotEvent("PLAYER_UNSOLD")} className="min-h-[44px] rounded-lg bg-red-500 px-4 py-2 font-black disabled:opacity-40">Unsold <span className="hidden sm:inline">[U]</span></button>
            <button disabled={busy || !lotNo} onClick={() => lotEvent("PLAYER_WITHDRAWN")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Withdrawn</button>
            <button disabled={busy || !lotNo} onClick={() => lotEvent("PLAYER_DEFERRED")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Deferred</button>
            <button disabled={busy || !lotNo} onClick={() => lotEvent("PLAYER_RECALLED")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Recall</button>
            <button disabled={busy} onClick={undo} className="min-h-[44px] rounded-lg border border-amber-400 px-3 py-2 text-amber-400">Undo last <span className="hidden sm:inline">[Z]</span></button>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-t border-white/10 pt-3 text-sm">
            <button disabled={busy || view?.auctionStarted} onClick={() => void send({ eventType: "AUCTION_STARTED" }, "auction started")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2 disabled:opacity-40">Start auction</button>
            <button disabled={busy} onClick={() => void send({ eventType: "ROUND_CHANGED", phase: "accelerated" }, "accelerated round")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Accelerated round</button>
            <button disabled={busy} onClick={() => void send({ eventType: "ROUND_CHANGED", phase: "regular" }, "regular round")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Back to regular</button>
            <button disabled={busy} onClick={() => window.confirm("Mark the auction complete?") && void send({ eventType: "AUCTION_COMPLETED", phase: "complete" }, "auction completed")} className="min-h-[44px] rounded-lg border border-white/20 px-3 py-2">Auction complete</button>
          </div>
        </section>

        <section className="space-y-3">
          {!!view?.discrepancies.length && (
            <div className="rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-xs">
              <b>Needs reconciliation</b> — a confirmed result does not fit our purse/squad model:
              {view.discrepancies.map((d) => <div key={d.srNo}>Lot {d.srNo} → {d.team} {cr(d.priceLakh)}: {d.issues.join(", ")}</div>)}
            </div>
          )}
          {!!media?.officialSource?.unresolved.length && (
            <div className="rounded-xl border border-amber-400/50 p-3 text-xs">
              <b>Official page rows not applied</b>
              {media.officialSource.unresolved.map((u, i) => <div key={i}>{u.name}: {u.reason.replace(/_/g, " ")}</div>)}
            </div>
          )}
          <div className="rounded-2xl border border-white/10 bg-[#0B1020] p-4">
            <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-amber-400">Media reports to check</div>
            <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
              {media?.suggestions.map((s) => (
                <div key={`${s.srNo}-${s.team}-${s.priceLakh}`} className="flex items-start justify-between gap-2">
                  <span><b>{s.player}</b> {s.kind === "sold" ? `${s.team} ${cr(s.priceLakh!)}` : "unsold"}
                    <span className="block text-white/50">{s.label} · <a href={s.link} target="_blank" rel="noreferrer noopener" className="underline">{s.corroboratingSources.join(", ") || "source"}</a></span></span>
                  <button disabled={busy} onClick={() => confirmSuggestion(s)} className="rounded-lg border border-amber-400 px-2 py-1 font-bold text-amber-400 disabled:opacity-40">Confirm</button>
                </div>
              ))}
              {!media?.suggestions.length && <div className="text-white/50">{media ? "No completed results found in headlines." : "Loading…"}</div>}
              {!!media?.errors.length && <div className="text-amber-400">Some feeds failed: {media.errors.join("; ")}</div>}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0B1020] p-4">
            <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-amber-400">Bid history (this lot)</div>
            {onBlock?.bids.length ? [...onBlock.bids].reverse().map((b, i) => <div key={i} className="flex justify-between text-sm"><span>{b.team}</span><span>{cr(b.priceLakh)}</span></div>) : <div className="text-sm text-white/50">No bids recorded. Gaps in the feed stay gaps.</div>}
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0B1020] p-4">
            <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-amber-400">This session</div>
            <div className="max-h-48 space-y-1 overflow-y-auto text-xs">{log.length ? log.map((l, i) => <div key={i}>{l}</div>) : <span className="text-white/50">Nothing sent yet.</span>}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0B1020] p-4">
            <div className="mb-2 text-[10px] font-black uppercase tracking-widest text-amber-400">Ledger (latest first)</div>
            <div className="max-h-48 space-y-1 overflow-y-auto text-xs">
              {view?.recentEvents.map((e) => <div key={e.eventId} className={e.voided ? "text-white/30 line-through" : ""}>{e.type.replace("PLAYER_", "")} {e.srNo ?? ""} {e.team ?? ""} {e.priceLakh != null ? cr(e.priceLakh) : ""}</div>)}
            </div>
          </div>
        </section>
      </div>
      <p className="text-xs text-white/40">Keys: 1–9,0 = CSK, MI, RCB, KKR, SRH, DC, PBKS, RR, GT, LSG bid the next increment · S sold to the leader · U unsold · Z undo · / lot box.</p>
    </div>
  );
}
