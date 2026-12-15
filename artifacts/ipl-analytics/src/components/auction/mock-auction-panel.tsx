// Mock auction game: you bid for one franchise against nine AI franchises. AI bidders use the same franchise ceilings as
// Price Lab (mandate fit, protected budgets, purse, caps) with seeded variation; they never see your ceiling. The timer
// closes the bidding, the hammer settles automatically, then the next lot comes up: regular window, then accelerated
// nominations from every franchise, with one recall per earlier unsold player. Events stay in this browser only.
import { useEffect, useMemo, useRef, useState } from "react";
import { Gavel, Pause, Play, RotateCcw } from "lucide-react";
import { TeamLogo } from "@/components/team-logo";
import { cr, type NexusPlayer } from "@/lib/auction-nexus";
import { apiPost } from "@/lib/discovery-api";
import { canPresent, mergeNominations, nextLot, phaseOf, raiseFrom, settle, type MockEv } from "@/lib/mock-auction";

interface StepRes {
  srNo: number; nextBidLakh: number; highestAiBidder: string | null; activeAiBidders: string[]; overseas: boolean; regularThroughLot: number;
  humanStates: { team: string; purseLakh: number; slots: number; overseasSlots: number; maxBidLakh: number }[];
}
interface NomRes { nominations: { team: string; srNos: number[] }[] }

export default function MockAuctionPanel({ team, players, events, setEvents, srNo, choose }: {
  team: string; players: NexusPlayer[]; events: MockEv[]; setEvents: (e: MockEv[]) => void; srNo: number; choose: (id: number) => void;
}) {
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const lots = useMemo(() => [...players].sort((a, b) => a.setNo - b.setNo || a.id - b.id).map((p) => p.id), [players]);
  const reserve = byId.get(srNo)?.reserve ?? 0;
  const [running, setRunning] = useState(false);
  const [timerSec, setTimerSec] = useState(6);
  const [seed, setSeed] = useState(2027);
  const [holder, setHolder] = useState<string | null>(null);
  const [bid, setBid] = useState<number | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [log, setLog] = useState<string[]>([]);
  const [hammer, setHammer] = useState<MockEv | null>(null);
  const [me, setMe] = useState<StepRes["humanStates"][number] | null>(null);
  const [overseas, setOverseas] = useState(false);
  const [presentation, setPresentation] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Every async result carries the sequence number it was started with; anything older than the latest is dropped.
  const seq = useRef(0);
  const cutoff = useRef<number | null>(null);
  const live = useRef({ srNo, events, running, timerSec, seed });
  live.current = { srNo, events, running, timerSec, seed };
  const say = (s: string) => setLog((xs) => [s, ...xs].slice(0, 10));
  const phase = phaseOf(events);

  const aiTurn = (curBid: number | null, curHolder: string | null) => {
    const my = ++seq.current;
    const { srNo: sr, events: evs, seed: sd } = live.current;
    apiPost<StepRes>("/api/auction-plan/mock/step", { humanTeams: [team], srNo: sr, currentBidLakh: curBid, currentHolder: curHolder, seed: sd, events: evs })
      .then((res) => {
        if (my !== seq.current || res.srNo !== live.current.srNo) return; // a newer bid or another lot took over
        setError(null);
        cutoff.current = res.regularThroughLot;
        setMe(res.humanStates.find((h) => h.team === team) ?? null);
        setOverseas(res.overseas);
        const close = Date.now() + live.current.timerSec * 1000;
        if (res.highestAiBidder) {
          const by = res.highestAiBidder;
          setHolder(by); setBid(res.nextBidLakh); setDeadline(close);
          say(`${by} ${cr(res.nextBidLakh)}${res.activeAiBidders.length > 1 ? ` · ${res.activeAiBidders.length} AI still in` : ""}`);
          setTimeout(() => { if (my === seq.current && live.current.running) aiTurn(res.nextBidLakh, by); }, 700);
        } else {
          setDeadline((d) => d ?? close); // nobody raises: the clock already running decides it
          if (curHolder == null) say(`No AI opening at ${cr(curBid ?? byId.get(sr)?.reserve ?? 0)}.`);
        }
      })
      .catch((e: unknown) => { if (my === seq.current) { setError(e instanceof Error ? e.message : String(e)); setRunning(false); } });
  };

  // New lot (or a recall of the same lot): clear every bid-level field, then let the AI open if the game is running.
  useEffect(() => {
    seq.current++;
    setHolder(null); setBid(null); setDeadline(null); setLog([]); setHammer(null);
    if (live.current.running) aiTurn(null, null);
  }, [srNo, presentation]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (deadline == null || hammer) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [deadline, hammer]);

  // Hammer: the clock ran out with no further raise. Settle to the holder at the standing bid, or unsold.
  useEffect(() => {
    if (!running || hammer || deadline == null || now < deadline) return;
    seq.current++;
    const ev = settle(srNo, holder, bid);
    setHammer(ev);
    setDeadline(null);
    setEvents([...events, ev]);
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hammer) return;
    const id = setTimeout(() => { setHammer(null); void advance(); }, 1800);
    return () => clearTimeout(id);
  }, [hammer]); // eslint-disable-line react-hooks/exhaustive-deps

  const present = (id: number) => { if (id === live.current.srNo) setPresentation((n) => n + 1); else choose(id); };

  async function advance(evs: MockEv[] = live.current.events): Promise<void> {
    if (cutoff.current == null) return;
    const nx = nextLot(lots, evs, new Set(players.filter((p) => p.setNo <= 12).map((p) => p.id)));
    if ("srNo" in nx) { if (nx.recall) say(`Recall: ${byId.get(nx.srNo)?.name}`); present(nx.srNo); return; }
    if (nx.advanceTo === "accelerated") {
      const withPhase: MockEv[] = [...evs, { type: "phase", phase: "accelerated" }];
      setBusy("Franchises are submitting accelerated nominations…");
      try {
        const r = await apiPost<NomRes>("/api/auction-plan/mock/nominations", { events: withPhase });
        const mine = r.nominations.find((n) => n.team === team);
        const queue = mergeNominations([...(mine ? [mine] : []), ...r.nominations.filter((n) => n.team !== team)]);
        const next: MockEv[] = [...withPhase, { type: "nominated", srNos: queue }];
        setEvents(next);
        say(`Accelerated round: ${queue.length} lots nominated (${mine?.srNos.length ?? 0} from your plan).`);
        live.current.events = next;
        return advance(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e)); setRunning(false);
      } finally { setBusy(null); }
      return;
    }
    setEvents([...evs, { type: "phase", phase: "complete" }]);
    setRunning(false);
    say("Auction complete.");
  }

  const toggle = async () => {
    const on = !running;
    setRunning(on); live.current.running = on;
    if (!on) { seq.current++; setDeadline(null); return; }
    if (holder || bid != null) return aiTurn(bid, holder); // resume the lot in progress
    if (canPresent(events, srNo, phase)) return aiTurn(null, null);
    if (cutoff.current == null) {
      try { cutoff.current = (await apiPost<StepRes>("/api/auction-plan/mock/step", { humanTeams: [team], srNo, events })).regularThroughLot; }
      catch (e) { setError(e instanceof Error ? e.message : String(e)); setRunning(false); return; }
    }
    void advance();
  };

  const myNext = raiseFrom(holder ? bid : null, reserve);
  const cantBid = !running || !!hammer || holder === team || !me || me.slots <= 0 || (overseas && me.overseasSlots <= 0) || myNext > me.maxBidLakh;
  const placeBid = () => {
    seq.current++;
    const my = seq.current;
    setHolder(team); setBid(myNext); setDeadline(Date.now() + timerSec * 1000);
    say(`${team} (you) ${cr(myNext)}`);
    setTimeout(() => { if (my === seq.current) aiTurn(myNext, team); }, 600);
  };
  const left = deadline != null ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
  const sold = events.filter((e): e is Extract<MockEv, { type: "sold" }> => e.type === "sold");
  const myBuys = sold.filter((e) => e.team === team);

  return (
    <div className="relative mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-100">Mock auction · {team} vs 9 AI franchises</span>
        <span className="rounded border border-slate-300 dark:border-white/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">
          {phase === "regular" ? "Regular window" : phase === "accelerated" ? "Accelerated round" : "Complete"}
        </span>
        <span className="text-[10px] text-slate-500">Private session · never changes official results or Pulse</span>
        <div className="ml-auto flex items-center gap-2">
          <label className="text-[11px] text-slate-500">Timer
            <select value={timerSec} onChange={(e) => setTimerSec(Number(e.target.value))} className="ml-1 rounded border border-slate-300 dark:border-white/15 bg-transparent px-1 py-0.5">
              {[4, 6, 8, 10, 15].map((s) => <option key={s} value={s}>{s}s</option>)}
            </select></label>
          <span className="text-[10px] text-slate-500" title="AI variation is reproducible for the same seed">seed {seed}</span>
          {phase !== "complete" && (
            <button type="button" onClick={toggle}
              className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2.5 py-1 font-semibold text-black">
              {running ? <><Pause className="w-3 h-3" />Pause</> : <><Play className="w-3 h-3" />{events.length ? "Resume" : "Start auction"}</>}
            </button>
          )}
          <button type="button" onClick={() => { if (!events.length || confirm("Start a new mock session? This clears the current one.")) { seq.current++; setRunning(false); setEvents([]); setSeed((s) => s + 1); setHolder(null); setBid(null); setDeadline(null); setLog([]); setHammer(null); } }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-white/15 px-2 py-1"><RotateCcw className="w-3 h-3" />New session</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[180px]">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">On the block</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">{byId.get(srNo)?.name ?? `#${srNo}`}</div>
          <div className="text-[11px] text-slate-500">{byId.get(srNo)?.set} · reserve {cr(reserve)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Current bid</div>
          <div className="flex items-center gap-1.5 text-lg font-black tabular-nums text-amber-500">
            {holder && <TeamLogo team={holder} size="w-5 h-5" />}{bid != null ? cr(bid) : "—"}
            <span className="text-xs font-semibold text-slate-500">{holder ? holder === team ? "you" : holder : "no bid"}</span>
          </div>
        </div>
        <div aria-live="polite">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Hammer in</div>
          <div className={`text-lg font-black tabular-nums ${left != null && left <= 2 ? "text-rose-500" : "text-slate-800 dark:text-slate-100"}`}>{left != null ? `${left}s` : "—"}</div>
        </div>
        <button type="button" disabled={cantBid} onClick={placeBid}
          title={me && myNext > me.maxBidLakh ? `Above your legal maximum ${cr(me.maxBidLakh)}` : undefined}
          className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-2 text-sm font-bold text-black disabled:opacity-40">
          <Gavel className="w-4 h-4" />Bid {cr(myNext)}
        </button>
        {me && <span className="text-[11px] text-slate-500">Your purse {cr(me.purseLakh)} · {me.slots} slots ({me.overseasSlots} OS) · legal max {cr(me.maxBidLakh)}</span>}
      </div>

      {busy && <p className="text-[11px] text-amber-500">{busy}</p>}
      {error && <p className="text-[11px] text-rose-500">Bidding paused: {error}</p>}
      {log.length > 0 && <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">{log.map((l, i) => <li key={i}>• {l}</li>)}</ul>}
      <p className="text-[11px] text-slate-500">{sold.length} sold · {events.filter((e) => e.type === "unsold").length} unsold · your buys: {myBuys.length ? myBuys.map((e) => `${byId.get(e.srNo)?.name ?? `#${e.srNo}`} ${cr(e.priceLakh)}`).join(", ") : "none yet"}</p>

      {hammer && (
        <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-black/60 animate-in fade-in duration-200" role="status">
          <div className={`animate-in zoom-in-50 duration-300 rounded-xl border-2 px-8 py-5 text-center ${hammer.type === "sold" ? "border-amber-400 bg-[#0b1220]" : "border-slate-400 bg-[#0b1220]"}`}>
            <Gavel className={`mx-auto mb-1 w-8 h-8 ${hammer.type === "sold" ? "text-amber-400" : "text-slate-400"} animate-bounce`} />
            {hammer.type === "sold"
              ? <><div className="text-2xl font-black tracking-widest text-amber-400">SOLD</div><div className="mt-1 flex items-center justify-center gap-2 text-sm font-semibold text-white"><TeamLogo team={hammer.team} size="w-5 h-5" />{hammer.team} · {cr(hammer.priceLakh)}</div></>
              : <div className="text-2xl font-black tracking-widest text-slate-300">UNSOLD</div>}
          </div>
        </div>
      )}
    </div>
  );
}
