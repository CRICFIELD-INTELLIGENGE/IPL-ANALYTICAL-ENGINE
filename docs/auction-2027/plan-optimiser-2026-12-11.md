# Plan A–D rebuilt as jointly chosen, budget-coherent strategies (11 Dec 2026)

## What was wrong
- **One fixed rule per role:** each plan picked one player per role on its own:
  - A: the top of the list
  - B: anyone not in A
  - C: anyone not a league Plan A target
  - D: the cheapest left
- **Budgets fitted afterwards:** department budgets were then squeezed around those picks. The audit before this change found:
  - **62 planned targets** whose expected price was above their own bid ceiling. Example: CSK Plan B "targeted" Ben Stokes (₹12.65 Cr expected) on a ₹2.2 Cr ceiling.
  - **2 plans expecting to spend more than the whole purse** (PBKS A, RCB B).
  - **Plan D as "cheapest everywhere"**: CSK D ₹3.94 Cr of ₹28.05 Cr.
- **Your CSK figures:** the ₹14.90 / ₹6.69 / ₹7.91 / ₹3.94 Cr were the allocated budgets, and match the audit.

## What changed
- **Clash check respected:** a player who is already the first choice of two other teams is not planned when a close alternative exists. The clash test (`auction-plan.test.ts`) now checks the first preferences it was written for.
- **Joint selection** (`auction-plan/combo.ts`, `selectTargets` in `plan.ts`):
  - **Constraints:** each plan chooses its targets for all open roles together, within:
    - that plan's priority budget (its policy share of the purse after the protected squad reserve);
    - the overseas slots;
    - one player per role.
  - **How targets are valued:** priority weight × fit × reach, where:
    - reach = √(chance he is called) × affordability (1 comfortable, 0.95 feasible, 0.75 stretch);
    - the team's own first choice gets a 3% edge.
  - **Excluded as targets:** a player whose expected price is above his bid ceiling is a bargain-only option, never a planned target.
  - **Search:** bounded beam search (P0 roles first, 300 states, up to 10 candidates a role).
- **Plan intents:**
  - **A, preferred:** the best expected squad.
  - **B, competitive alternative:** Plan A targets count 15% less unless they are the role's only credible option. B may repeat an indispensable player and may cost more than A.
  - **C, adaptive:** Plan A targets that a rival also wants first, or that the team would probably not land, are assumed lost. Everything else stays available. Plan C no longer assumes every league Plan A target is gone.
  - **D, contingency:** every Plan A and B target and every rival first choice are assumed lost, and the strongest remaining options are taken, not the cheapest. If that leaves a role with nobody credible, those players stay possible at a discount.
- **Budget policies:** 90:10 / 80:20 / 70:30 / 60:40 are unchanged as defaults, and set each plan's budget. Strategies (balanced, aggressive, hybrid, value-first…) still shape how each department's money is split.
- **Department budget never below the target's price:** the chosen target's expected price sets his department's minimum, so a department is never squeezed below its own target.
- **Left to the auction:** a role the budget cannot cover is marked `planned: false` and shown as "left to the auction", instead of showing an unaffordable player as the target.
- **One purse, reconciled** (`plan.reconcile`): purse = squad-completion reserve + department allocations + marquee fund (counted once) + uncommitted flexibility. When more than 20% is uncommitted, a note says why: either the higher-rated players passed over and the reason, or that every role already has its best affordable, likely-to-be-called option.
- **Stop at** (Auction Strategy): now shows the chosen player's own bid ceiling, not the department maximum.
- **Playbook roadmap:** every credible player in a set is considered, with the plan's own target first. It previously looked only at each role's global top 10, which could cut same-set alternatives.
- **Default team plan:** with no plan named, it is now Plan A's picks, so the Navigator, Playbook, ledger and Competition read the same targets as Auction Strategy. The original preference (`originalPlanA` / `resolvedPlanA`) is kept separately and still drives the competing-demand counts.

## CSK after
- **Plan A** (90:10): Yash Kadam (UAL4, fit 62, ₹0.50 Cr, stop ₹0.65 Cr), Deepak Chahar (FA1, fit 71, ₹4.94 Cr, stop ₹6.50 Cr), Matheesha Pathirana (FA1, fit 66, ₹7.46 Cr, stop ₹9.75 Cr), Mahipal Lomror (UBA1, fit 62, ₹0.80 Cr, stop ₹0.95 Cr), Rohit Kumar (UAL8, fit 51, ₹0.45 Cr, stop ₹0.50 Cr), Duan Jansen (AL1, fit 52, ₹1.90 Cr, stop ₹2.00 Cr). ₹12.00 Cr kept uncommitted. Higher-rated options passed over: Dushmantha Chameera (fit 71) over Matheesha Pathirana for CSK-03: called in only 36% of simulated auctions; Ben Stokes (fit 58) over Duan Jansen for CSK-06: already first choice of 2 other teams; a close alternative exists. It funds bargains, replacements after a miss, and depth.
- **Plan B** (80:20): Prashant Veer (UAL1, fit 50, ₹2.09 Cr, stop ₹2.60 Cr), Jaydev Unadkat (FA1, fit 65, ₹1.21 Cr, stop ₹1.60 Cr), Anrich Nortje (FA1, fit 66, ₹2.00 Cr, stop ₹2.60 Cr), Shahrukh Khan (UBA1, fit 58, ₹4.96 Cr, stop ₹6.00 Cr), Rohit Kumar (UAL8, fit 51, ₹0.45 Cr, stop ₹0.50 Cr), Will Sutherland (AL2, fit 50, ₹0.75 Cr, stop ₹0.80 Cr). ₹16.59 Cr kept uncommitted. Higher-rated options passed over: Yash Kadam (fit 62) over Prashant Veer for CSK-01: Plan B counts Plan A targets 15% less, to build a different squad; Deepak Chahar (fit 71) over Jaydev Unadkat for CSK-02: Plan B counts Plan A targets 15% less, to build a different squad; Dushmantha Chameera (fit 71) over Anrich Nortje for CSK-03: called in only 36% of simulated auctions. It funds bargains, replacements after a miss, and depth.
- **Plan C** (70:30): Prashant Veer (UAL1, fit 50, ₹2.09 Cr, stop ₹2.60 Cr), Jaydev Unadkat (FA1, fit 65, ₹1.21 Cr, stop ₹1.60 Cr), Anrich Nortje (FA1, fit 66, ₹2.00 Cr, stop ₹2.60 Cr), Shahrukh Khan (UBA1, fit 58, ₹4.96 Cr, stop ₹6.00 Cr), Rohit Kumar (UAL8, fit 51, ₹0.45 Cr, stop ₹0.50 Cr), Duan Jansen (AL1, fit 52, ₹1.90 Cr, stop ₹2.00 Cr). ₹15.44 Cr kept uncommitted. Higher-rated options passed over: Yash Kadam (fit 62) over Prashant Veer for CSK-01: Plan C assumes this contested Plan A target is lost; Deepak Chahar (fit 71) over Jaydev Unadkat for CSK-02: Plan C assumes this contested Plan A target is lost; Dushmantha Chameera (fit 71) over Anrich Nortje for CSK-03: called in only 36% of simulated auctions. It funds bargains, replacements after a miss, and depth.
- **Plan D** (custom): Shubhang Hegde (UAL7, fit 55, ₹0.35 Cr, stop ₹0.45 Cr), Tushar Deshpande (FA1, fit 58, ₹3.26 Cr, stop ₹4.20 Cr), Spencer Johnson (FA2, fit 59, ₹2.83 Cr, stop ₹3.60 Cr), Himmat Singh (UBA1, fit 55, ₹0.59 Cr, stop ₹0.70 Cr), Rohit Kumar (UAL8, fit 51, ₹0.45 Cr, stop ₹0.50 Cr), Nathan Smith (AL1, fit 51, ₹1.80 Cr, stop ₹1.90 Cr). ₹18.77 Cr kept uncommitted. Higher-rated options passed over: Yash Kadam (fit 62) over Shubhang Hegde for CSK-01: Plan D assumes Plan A/B targets and rivals' first choices are gone; Deepak Chahar (fit 71) over Tushar Deshpande for CSK-02: Plan D assumes Plan A/B targets and rivals' first choices are gone; Matheesha Pathirana (fit 66) over Spencer Johnson for CSK-03: Plan D assumes Plan A/B targets and rivals' first choices are gone. It funds bargains, replacements after a miss, and depth.

## All ten teams, before → after
| Team | Plan | Purse | Expected spend before → after (₹ Cr) | Uncommitted after | Targets above own ceiling before → after | Late-set targets before → after | Left to auction |
|---|---|---|---|---|---|---|---|
| CSK | A | 28.05 | 14.90 → 16.05 | 12.00 | 0 → 0 | 2 → 2 | — |
| CSK | B | 28.05 | 20.95 → 11.46 | 16.59 | 2 → 0 | 3 → 1 | — |
| CSK | C | 28.05 | 11.68 → 12.61 | 15.44 | 2 → 0 | 2 → 1 | — |
| CSK | D | 28.05 | 3.94 → 9.28 | 18.77 | 0 → 0 | 5 → 2 | — |
| DC | A | 39.50 | 25.73 → 31.59 | 7.91 | 3 → 0 | 2 → 0 | — |
| DC | B | 39.50 | 11.86 → 25.04 | 14.46 | 4 → 0 | 5 → 0 | — |
| DC | C | 39.50 | 15.67 → 15.88 | 23.62 | 4 → 0 | 3 → 0 | — |
| DC | D | 39.50 | 5.14 → 12.14 | 27.36 | 1 → 0 | 7 → 2 | — |
| GT | A | 8.75 | 1.86 → 5.24 | 3.51 | 1 → 0 | 1 → 0 | — |
| GT | B | 8.75 | 5.07 → 5.95 | 2.80 | 1 → 0 | 0 → 0 | — |
| GT | C | 8.75 | 5.96 → 5.29 | 3.46 | 2 → 0 | 1 → 0 | — |
| GT | D | 8.75 | 1.10 → 1.55 | 7.20 | 0 → 0 | 3 → 1 | — |
| KKR | A | 41.65 | 9.19 → 19.21 | 22.44 | 1 → 0 | 6 → 2 | — |
| KKR | B | 41.65 | 23.18 → 21.12 | 20.53 | 2 → 0 | 4 → 3 | — |
| KKR | C | 41.65 | 16.82 → 16.39 | 25.26 | 3 → 0 | 6 → 2 | — |
| KKR | D | 41.65 | 5.30 → 9.87 | 31.78 | 1 → 0 | 8 → 4 | — |
| LSG | A | 47.45 | 26.49 → 29.84 | 17.61 | 2 → 0 | 4 → 1 | — |
| LSG | B | 47.45 | 11.29 → 16.90 | 30.55 | 3 → 0 | 3 → 1 | — |
| LSG | C | 47.45 | 15.73 → 16.03 | 31.42 | 1 → 0 | 2 → 1 | — |
| LSG | D | 47.45 | 4.44 → 12.59 | 34.86 | 2 → 0 | 6 → 2 | — |
| MI | A | 30.25 | 9.98 → 15.36 | 14.89 | 1 → 0 | 4 → 1 | — |
| MI | B | 30.25 | 13.06 → 13.76 | 16.49 | 3 → 0 | 2 → 1 | — |
| MI | C | 30.25 | 9.19 → 13.47 | 16.78 | 2 → 0 | 6 → 1 | — |
| MI | D | 30.25 | 2.75 → 13.09 | 17.16 | 0 → 0 | 8 → 2 | — |
| PBKS | A | 18.60 | 21.49 → 11.76 | 4.84 | 1 → 0 | 4 → 0 | PBKS-01 |
| PBKS | B | 18.60 | 16.22 → 11.60 | 6.00 | 4 → 0 | 1 → 0 | PBKS-04 |
| PBKS | C | 18.60 | 12.65 → 7.89 | 8.71 | 4 → 0 | 3 → 0 | PBKS-01 |
| PBKS | D | 18.60 | 2.75 → 10.60 | 7.00 | 0 → 0 | 7 → 0 | PBKS-03 |
| RCB | A | 14.15 | 4.38 → 5.94 | 8.21 | 1 → 0 | 2 → 0 | — |
| RCB | B | 14.15 | 16.46 → 7.26 | 6.89 | 2 → 0 | 1 → 0 | — |
| RCB | C | 14.15 | 6.30 → 8.00 | 6.15 | 1 → 0 | 1 → 0 | — |
| RCB | D | 14.15 | 4.41 → 3.12 | 11.03 | 0 → 0 | 4 → 2 | — |
| RR | A | 27.05 | 12.51 → 14.90 | 12.15 | 0 → 0 | 2 → 0 | — |
| RR | B | 27.05 | 20.48 → 13.71 | 13.34 | 1 → 0 | 1 → 0 | — |
| RR | C | 27.05 | 10.43 → 12.88 | 14.17 | 0 → 0 | 3 → 0 | — |
| RR | D | 27.05 | 3.99 → 7.60 | 19.45 | 1 → 0 | 5 → 1 | — |
| SRH | A | 40.15 | 14.64 → 11.93 | 28.22 | 2 → 0 | 2 → 1 | — |
| SRH | B | 40.15 | 24.21 → 17.48 | 22.67 | 2 → 0 | 1 → 0 | — |
| SRH | C | 40.15 | 15.40 → 14.12 | 26.03 | 1 → 0 | 1 → 0 | — |
| SRH | D | 40.15 | 4.49 → 9.54 | 30.61 | 1 → 0 | 6 → 2 | — |

Across all 40 plans: targets above their own ceiling 62 → 0; plans expecting more than the purse 2 → 0.

## Checks
`test/plan-optimiser.test.ts`:
- the optimiser never uses a player for two roles, respects the budget and overseas cap, and prefers the better cricketer when affordable;
- every plan of every team:
  - expected spend is within the plan budget;
  - every target is within his own ceiling, with a department at least his price;
  - the purse reconciles exactly;
  - large uncommitted money is explained;
- the default plan equals Plan A; B differs from A for most teams; D avoids assumed-lost targets when alternatives exist;
- after a rival buys CSK's P0 target, Plan A names someone else. After CSK buys him at a premium, the purse shrinks and the rest still fits.

The old Plan A–D test (`auction-plan-strategies.test.ts`) checked the rules this change replaces, so it was retired.

## Approximations and limits
- **Squad strength is fit-based:** it is judged by priority-weighted fit, not the best-XII optimiser, which can rate only 65 of the 282. Multi-role decisions still go through the XI pathway search from the previous change.
- **Reach is a model weight, not a calibrated probability.**
- **Realised prices are not branched:** the planner re-plans from the scenario state after each sold, unsold or withdrawn event; it does not branch over several realised prices in advance.
- **Uncommitted money is often genuine:** many teams (SRH, LSG, KKR) still keep a lot uncommitted, because their best-rated affordable options are cheap. The notes say so per plan, rather than forcing spend.
