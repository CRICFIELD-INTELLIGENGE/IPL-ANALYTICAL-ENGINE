// Strategy playbook: WHEN to bid. Five answers, a Plan A–D switch, and every open role's target placed in auction order.
import { useEffect, useState } from "react";
import { assurance as A } from "@workspace/arcade-rules";
import { cr, useTeamAuctionPlan, type Candidate, type MandatePlan } from "@/lib/auction-plan-api";

const PLANS = [["A", "First choices"], ["B", "Second choices"], ["C", "Third choices"], ["D", "Fallback"]] as const;
const CUTOFF = A.DEFAULT_CONFIG.regularCutoff; // working assumption: players 1–87 are all called

type Card = { m: MandatePlan; c: Candidate; next?: Candidate; kind: "target" | "backup"; nominate: boolean };

export default function PlaybookTimeline({ team, teamName }: { team: string; teamName: string }) {
  const [k, setK] = useState(0);
  useEffect(() => setK(0), [team]);
  const { data, error } = useTeamAuctionPlan(team, "balanced");
  if (!data) return <section className="strategy-card"><p className="strategy-muted">{error ? "The playbook is unavailable right now." : `Loading ${team} playbook…`}</p></section>;

  const { plan } = data;
  const setNo = new Map(data.roadmap.map((s) => [s.code, s.setNo]));
  const setLabel = (c: Candidate) => `Set ${setNo.get(c.set) ?? "?"} · ${c.set}`;
  // Plan A prices come from the budget plan (same numbers as Auction Strategy); other plans use each player's own estimate.
  const price = (m: MandatePlan, c: Candidate) => k === 0 && m.budget
    ? `Plan ${cr(m.budget.recommended)} · stop ${cr(m.budget.maximum)}`
    : `Expected ${cr(c.market.p50)}${c.maxBidLakh ? ` · stop ${cr(c.maxBidLakh)}` : ""}`;
  const cardPrice = (x: Card) => x.kind === "backup" ? `Buy here if ${x.next!.name}'s nomination looks unlikely` : price(x.m, x.c);

  const open = plan.mandates.filter((m) => m.status === "open");
  const filled = plan.mandates.filter((m) => m.status === "filled");
  const cards: Card[] = [];
  const missing: MandatePlan[] = [];
  for (const m of open) {
    const c = m.plans[k];
    if (!c) { missing.push(m); continue; }
    const next = m.plans[k + 1];
    const late = c.srNo > CUTOFF;
    cards.push({ m, c, next, kind: "target", nominate: late });
    // A late target whose backup is sold earlier: the backup is the real decision point.
    if (late && next && next.srNo < c.srNo) cards.push({ m, c: next, next: c, kind: "backup", nominate: false });
  }
  cards.sort((a, b) => a.c.srNo - b.c.srNo);
  const early = cards.filter((x) => x.c.srNo <= CUTOFF), lateCards = cards.filter((x) => x.c.srNo > CUTOFF);
  const lateTargets = cards.filter((x) => x.kind === "target" && x.nominate);

  // Five-second answers: the most expensive open must-have (else any open role).
  const top = [...open].filter((m) => m.plans[k]).sort((a, b) => (a.req.priority === "P0" ? 0 : 1) - (b.req.priority === "P0" ? 0 : 1) || (b.budget?.recommended ?? 0) - (a.budget?.recommended ?? 0))[0];
  const tc = top?.plans[k], tn = top?.plans[k + 1];
  const flexible = plan.budgetPolicy?.selected.flexibilityLakh ?? plan.purse.alternativesReserveLakh;

  return (
    <div className="strategy-overview playbook space-y-4">
      <header className="playbook-head">
        <p className="strategy-eyebrow">Playbook · {teamName}</p>
        <h3>When to bid, and what to do if we lose a target</h3>
        <p className="strategy-muted">Auction Strategy says what to buy and how much. This page says when, in auction order.</p>
      </header>

      {top && tc && (
        <dl className="playbook-five" aria-label="Five-second answers">
          <div><dt>Biggest need</dt><dd>{top.req.role}</dd><small>{top.req.priority}</small></div>
          <div><dt>{PLANS[k][1].replace(/s$/, "")}</dt><dd>{tc.name}</dd><small>{setLabel(tc)}</small></div>
          <div><dt>Can spend</dt><dd>{price(top, tc).split(" · ")[0]}</dd><small className="strategy-stop">{price(top, tc).split(" · ")[1] ?? ""}</small></div>
          <div><dt>When</dt><dd>{tc.srNo <= CUTOFF ? `Set ${setNo.get(tc.set) ?? "?"}` : "Accelerated round"}</dd><small>{tc.srNo <= CUTOFF ? `Player ${tc.srNo} of the first ${CUTOFF}, always called` : `Player ${tc.srNo}: only if a team nominates him`}</small></div>
          <div><dt>If we lose him</dt><dd>{tn?.name ?? "No backup listed"}</dd><small>{tn ? (tn.set === tc.set ? "Same set" : setLabel(tn)) : "Rethink the role"}</small></div>
        </dl>
      )}

      <div className="playbook-plans">
        <div className="strategy-seg" role="group" aria-label="Plan">
          {PLANS.map(([key, label], i) => (
            <button key={key} type="button" aria-pressed={i === k} onClick={() => setK(i)}>Plan {key}<small>{label}</small></button>
          ))}
        </div>
        <span className="strategy-muted">Switching the plan moves every target on the timeline.</span>
      </div>

      {lateTargets.length > 0 && (
        <p className="playbook-warn" role="note">
          {lateTargets.length} of {open.length} Plan {PLANS[k][0]} targets ({lateTargets.map((x) => x.c.name).join(", ")}) come after player {CUTOFF}. They only come up if a team nominates them, so {team} must nominate them or buy the backup that comes earlier.
        </p>
      )}

      <div className="playbook-timeline">
        <Phase no="01" title="Regular window" sub={`Players 1–${CUTOFF} · every player is called (working assumption)`}>
          {early.map((x) => <Event key={x.kind + x.c.srNo + x.m.req.mandateId} x={x} label={setLabel(x.c)} price={cardPrice(x)} lostLabel={x.next ? `${x.next.name} (${x.next.set === x.c.set ? "same set" : setLabel(x.next)})` : undefined} />)}
          {!early.length && <p className="strategy-muted">No Plan {PLANS[k][0]} target comes up here.</p>}
        </Phase>
        <Phase no="02" title="Accelerated round" sub={`Players ${CUTOFF + 1}–282 · only players a team nominates`}>
          {lateCards.map((x) => <Event key={x.kind + x.c.srNo + x.m.req.mandateId} x={x} label={setLabel(x.c)} price={cardPrice(x)} lostLabel={x.kind === "target" && x.next && x.next.srNo > x.c.srNo ? `${x.next.name} (${setLabel(x.next)})` : undefined} />)}
          {!lateCards.length && <p className="strategy-muted">Nothing to chase here: every Plan {PLANS[k][0]} target comes up earlier.</p>}
        </Phase>
        <Phase no="03" title="Unsold recalls" sub="Players no one bought, brought back at the end">
          <p className="playbook-note">Use the {cr(flexible)} kept free for any role still empty, then fill the squad with the cheapest players who fit.</p>
        </Phase>
      </div>

      {(filled.length > 0 || missing.length > 0) && (
        <p className="strategy-muted">
          {filled.length > 0 && <>Already filled: {filled.map((m) => `${m.req.role} (${m.filledBy?.name})`).join(", ")}. </>}
          {missing.length > 0 && <>No Plan {PLANS[k][0]} for: {missing.map((m) => m.req.role).join(", ")}.</>}
        </p>
      )}
    </div>
  );
}

function Phase({ no, title, sub, children }: { no: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="playbook-phase" aria-label={title}>
      <h4><span>{no}</span>{title}</h4>
      <p className="strategy-muted">{sub}</p>
      {children}
    </section>
  );
}

function Event({ x, label, price, lostLabel }: { x: Card; label: string; price: string; lostLabel?: string }) {
  return (
    <article className="playbook-event">
      <p>
        <span className="strategy-muted">{label}</span>
        <span className={`strategy-pill p-${x.m.req.priority}`}>{x.m.req.priority}</span>
        {x.kind === "backup" && <span className="strategy-pill p-P1">Backup comes first</span>}
        {x.nominate && <span className="strategy-pill p-P2">Nominate</span>}
      </p>
      <b>{x.c.name}</b>
      <span className="strategy-muted">{x.kind === "backup" ? `Backup for: ${x.m.req.role}` : x.m.req.role}</span>
      <span className="strategy-stop">{price}</span>
      {lostLabel && <span>If lost → {lostLabel}</span>}
    </article>
  );
}
