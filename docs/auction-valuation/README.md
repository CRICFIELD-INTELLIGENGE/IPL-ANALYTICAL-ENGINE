# IPL 2027 auction valuation and budget audit

Date: 10 December 2026. Branch `fix/auction-valuation-audit`.
Scope: the existing engines (Player Intelligence price model, Auction Nexus, Squad HQ Auction Strategy, Scout Lab, the
official 282-player registry). No new engine was built.

## Summary

- **Every page now reads one price.** `market.ts › canonicalPrice` gives each player one price-if-sold: the price
  model's value where it has one, otherwise the (unverified) editorial research value, otherwise the Nexus simulation.
  A reserve is shown only as a reserve, never as a forecast. Squad HQ, Scout Lab, the registry dossier and the Nexus
  output all call `marketFor` / `valuationFor`.
- **Shah Rukh Khan's ₹9 Cr is gone.** It was the Nexus simulated median, 1.8× his model value of ₹4.96 Cr. The
  simulated median moved away from the model value because of the mandate and fit multipliers, which were never
  tested against the 2026 replay.
- **Ben Stokes now sells.** With no T20 since April 2023 he had no phase record, which kept his mandate suitability
  under 50, so no franchise "needed" him and he went unsold at reserve in 71% of runs. Proven-but-inactive players are
  now scored as neutral fits. Inactivity is shown as an availability note and does not cut his price.
- **Budget splits (90:10 / 80:20 / 70:30 / custom) are one rule** (`auction-plan/policy.ts`). Squad HQ and the Nexus
  bidders both use it. Every franchise has a feasible recommended split.
- **The revised price model did not pass its gate, so it is not used.** The published model is unchanged. Details below.

## 1 · Audit of the 282 players

The scan is in `artifacts/api-server/scripts/auction-2027/valuation-audit.ts` and needs no hand edits. It writes one row
per player with: shown price, sale chance, prior source, form percentile, evidence coverage, flags and causes.

- Before (live, `main`): [`audit-nexus27.c956d923da.csv`](audit-nexus27.c956d923da.csv)
- After (this branch): [`audit-nexus27.d4fa6e8405.csv`](audit-nexus27.d4fa6e8405.csv)

| Flag | Before | After | Reading |
|---|---:|---:|---|
| High price, weak recent form | 6 | 7 | SRK leaves this list (₹9 Cr → ₹4.96 Cr); model-valued players with stale prices join |
| Low price, strong recent form | 24 | 22 | Mostly uncapped players with no model value, so only reserve or simulation |
| International priced below ≥3 less-proven players | 8 | 9 | |
| All-rounder label not borne out by the last 10 T20s | 69 | 69 | Label kept, now shown as "unverified" in the explanation |
| Range above any spendable purse | 0 | 0 | |
| Price shown but rarely sold in simulation | 1 | 23 | Expected: the page now shows **price if sold** next to the sale chance, not a blend |
| Reserve shown as the forecast | 41 | 30 | The remaining 30 are labelled "reserve · no estimate" |
| Simulated median ≥1.5× or ≤0.4× its own value prior | 38 | 37 | Still in the simulation output, but no longer the displayed price for model/editorial players |
| Similar role and form, priced ≥3× apart | 22 | 28 | More model values in use; most gaps come from previous-price anchoring (see SRK) |

Prior sources for the 282 players: model 65, editorial 15, history (reserve-band cells) 202. Most of the list has no
player-specific value. That is the biggest limit on any price shown.

## 2 · Backtest (no leakage)

### Price model (expanding window, held-out auctions 2024–2026, n = 328 sold)

Script: `artifacts/api-server/scripts/intelligence/valuation-backtest.py`; results in
`artifacts/api-server/data/auction-2027/valuation-backtest.json`.

| Model | MAE (₹ Cr) | Median AE (₹ Cr) | Rank corr. | 80% interval coverage |
|---|---:|---:|---:|---:|
| Published blend (reproduced exactly) | 2.154 | 0.605 | 0.703 | 0.847 |
| Revised (identity repair + decayed anchor + reserve + profile) | 2.146 | 0.687 | 0.720 | 0.820 |

The adoption gate was set before the run: lower MAE **and** median error no worse **and** coverage between 0.75 and
0.88. The revised model has a lower MAE but a worse median error, so it **failed and was not adopted**.
Ablation (MAE / median AE): identity repair alone 2.222 / 0.649; + decayed anchor 2.218 / 0.637; + reserve 2.157 / 0.713.

### Auction replay (2026 auction, 2000 runs, 77 sold players)

Script: `artifacts/api-server/src/services/auction-nexus/replay-2026.ts` (priors = the published model trained on
seasons before 2026 only).

| Price shown | MAE (₹ L) | Median AE (₹ L) | 80% coverage |
|---|---:|---:|---:|
| Old: simulated median | 193 | 55 | 0.71 |
| New: canonical price (prior, else simulation) | 181 | 32 | 0.83 |
| Value prior alone | 184 | 32 | 0.82 |
| Reserve | 189 | 0 | – |

By band (simulated → canonical, MAE in ₹ L): under ₹1 Cr 24 → 22; ₹1–5 Cr 132 → 128; over ₹5 Cr 810 → 752.
This is the only evidence that the canonical price is better than the old one. It comes from **one auction and 77
players**, so read it as a direction, not proof.

**Sale chance is not validated.** The replay AUC is 0.511 (Brier 0.298 vs 0.251 for a constant), which is no better
than chance. Every sale chance on the site is labelled as unvalidated.

## 3 · Focus players

**Shah Rukh Khan:** reserve ₹0.30 Cr, price if sold **₹4.96 Cr** (80% band ₹1.80–20.40 Cr), sale chance 100%,
IPL-established, form index 18, ability index 48.
- The model's two largest factors are IPL experience (+172%) and previous price (+103%).
- The previous-price factor rests on his 2022 PBKS ₹9 Cr sale. His 2021 (₹5.25 Cr), 2024 (GT ₹7.4 Cr) and 2025 contract
  sit under a second squad-name identity in the intelligence snapshot.
- We tested an identity repair (it merges only when the names match and the player played for the buying franchise
  that season). It did not pass the gate, so the published value stands. The explanation says so on the page.
- The old ₹9 Cr was the Nexus median and was not part of the model.

**Ben Stokes:** reserve ₹2 Cr, price if sold **₹12.65 Cr** (band ₹10–16 Cr), and that figure is **editorial and
unverified**. The price model has no value for him because he has no IPL record in its window.
- Profile: comeback, inactive (no T20 since 3 April 2023, 1344 days), evidence reliability low.
- Past sales: 2017 RPS ₹14.5 Cr, 2018 RR ₹12.5 Cr, 2023 CSK ₹16.25 Cr.
- Simulated buyers: LSG 27%, SRH 23%, CSK 14%.
- He is not "premium" in our data because there is no recent cricket to rank, and his availability is unknown. Both
  points are shown next to the price and are not folded into it.

**Indian finishers (reserve ₹0.30 Cr each):**

| Player | Price if sold | Basis | Sale chance | Ability / form index | Note |
|---|---:|---|---:|---|---|
| Shah Rukh Khan | ₹4.96 Cr | model | 100% | 48 / 18 | previous-price anchoring |
| Ashwin Hebbar | ₹1.22 Cr | editorial (unverified) | 75% | 87 / 83 | strongest recent form of the four, no model value |
| Abhinav Manohar | ₹0.66 Cr | model | 0% | 4 / – | 3 T20s in 12 months; last sold ₹3.20 Cr (SRH 2025) |
| Sanvir Singh | reserve | none | 0% | – / – | no estimate; listed AR but bowls 0.4 overs/match |

Hebbar sits below SRK only because he has no IPL sale history for the model to anchor on. This is the clearest
remaining gap, and the audit lists it as "low price, strong recent form".

## 4 · Budget splits by franchise

`policy.ts` works in three layers, and no rupee is counted twice:
- **Protected squad reserve:** the base price for each slot below 18 that the mandates won't fill.
- **Priority:** split share × the spendable purse.
- **Flexibility:** the rest.

A split is infeasible if its priority budget can't pay the essential (P0) mandates at their cheapest credible price.
The recommendation is the most flexible feasible split that still pays every P0/P1 Plan A price. Purse size does not
decide it.

| Team | Purse | Essentials (P0 floor) | Plan A wanted | 90:10 | 80:20 | 70:30 | Recommended | Hypothesis | Supported? |
|---|---:|---:|---:|:-:|:-:|:-:|:-:|:-:|:-:|
| CSK | ₹28.05 Cr | ₹3.30 Cr | ₹7.68 Cr | ✓ | ✓ | ✓ | 70:30 | 90:10 | No |
| DC | ₹39.50 Cr | ₹3.30 Cr | ₹16.56 Cr | ✓ | ✓ | ✓ | 70:30 | 90:10 | No |
| GT | ₹9.05 Cr | ₹0.75 Cr | ₹1.79 Cr | ✓ | ✓ | ✓ | 70:30 | 90:10 | No (Nexus priors: 90:10) |
| KKR | ₹41.65 Cr | ₹1.40 Cr | ₹12.29 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |
| LSG | ₹47.45 Cr | ₹1.05 Cr | ₹15.34 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |
| MI | ₹30.25 Cr | ₹1.30 Cr | ₹13.70 Cr | ✓ | ✓ | ✓ | 70:30 | 90:10 | No |
| PBKS | ₹18.30 Cr | ₹3.00 Cr | ₹9.92 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |
| RCB | ₹14.15 Cr | ₹0 | ₹2.10 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |
| RR | ₹27.05 Cr | ₹2.75 Cr | ₹16.44 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |
| SRH | ₹40.15 Cr | ₹1.05 Cr | ₹7.90 Cr | ✓ | ✓ | ✓ | 70:30 | 80:20 | No |

✓ = feasible and covers Plan A. The CSK purse of ₹28.05 Cr matches the hypothesis.

On current prices every franchise's essentials fit easily inside even 70% of its purse. **The data does not support
the 90:10 / 80:20 hypotheses.** A franchise can still choose them in the Budget split selector. Every option shows its
priority money, flexibility money, feasibility and any shortfall.

The Nexus simulation runs the same rule on its pre-auction value priors instead of market prices. There, GT comes out
90:10: its wanted ₹8.65 Cr is above even the 90:10 priority money (₹8.15 Cr), so the rule picks the feasible split
with the smallest shortfall. The rule is the same; the inputs
differ by design, because the simulation can't use its own outputs.

Set budgets (`plan.ts › setBudgets`): each open mandate's money is committed once, in the set of its Plan A. Plan B
and C appear in their own sets as "only if Plan A missed" and add nothing to the total.

The simulation (2000 runs): 64 of 66 slots filled, league spend median ₹218.8 Cr of ₹295.6 Cr.

## 5 · Where it shows

- **Squad HQ › Auction Strategy:**
  - Budget split selector next to Strategy.
  - 02 Budget Planning: Budget strategy overview (protected reserve, spendable, essentials, wanted), comparison of the
    splits, requirement budget table and set-wise budget table.
  - 04 Alternative Opportunities is unchanged.
  - Plan rows show the price basis (model value / market buzz, unverified / simulated / reserve).
- **Scout Lab:** new sorts by Ability (3 years), Expected price and Upside, plus the existing Form and FFI per crore.
  The price column shows the canonical price if sold and the sale chance; hovering shows the first explanation line.
- **Registry dossier API** (`/api/auction-2027/registry/:srNo`) and the Scout dossier carry the full `pricing` record:
  reserve, ability, form, price if sold, sale chance (marked unvalidated), upside, profile, availability, evidence
  reliability and explanation.

## 6 · Missing or unvalidated

- **List A, first-class and U19 evidence are not in the data this work uses.** Players with no recent T20 get no
  ability or form index. They are not penalised; the index reads "n/a".
- **No player-specific value for 202 of 282 players.** Their price comes from the simulation or the reserve.
- **Editorial values (15 players, including Stokes and Hebbar) are unverified** market research from 9 December 2026.
- **Sale chances are not validated** (AUC 0.511).
- **The mandate pull (0.5) and the 1.3× fit multiplier in the simulation are untested.** The canonical price no
  longer uses them, but sale chances and buyers still do.
- **The range widening came from the same 2026 replay it is scored on** (it was fitted on that data), so the 0.83
  coverage is optimistic.
- **The SRK identity split stays in the intelligence snapshot**, because the repair failed the gate.
- **This work was not tuned against the 2026 retention holdout.**
